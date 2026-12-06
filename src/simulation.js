import {
  WORLD_WIDTH,
  WORLD_HEIGHT,
  STRUCTURE_CATALOG,
  getLevelConfig
} from './levels.js';
import {
  clampToEllipseBoundary,
  resolvePlayerObstacleCollisions
} from './collision.js';

/**
 * Deterministic-friendly PRNG for reproducible tests and balanced map layouts.
 */
export function createRng(seed = 1337) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export class GameSimulation {
  constructor(levelId = 1, options = {}) {
    this.levelId = Number(levelId);
    this.config = getLevelConfig(this.levelId);
    this.rng = createRng(options.seed ?? (this.levelId * 7919 + 42));
    this.callbacks = options.callbacks || {};

    this.centerX = WORLD_WIDTH / 2;
    this.centerY = WORLD_HEIGHT / 2;
    this.islandRx = 465 * this.config.islandScale;
    this.islandRy = 280 * this.config.islandScale;
    this.highGroundRx = 195;
    this.highGroundRy = 128;

    this.status = 'playing'; // 'playing' | 'victory' | 'defeat'
    this.defeatReason = '';
    this.elapsed = 0;
    this.victorySequenceTime = 0;

    this.player = {
      x: this.centerX,
      y: this.centerY + 42,
      vx: 0,
      vy: 0,
      radius: 16,
      speed: 225,
      facingX: 0,
      facingY: 1,
      health: this.config.startingVitals.health,
      maxHealth: 100,
      hunger: this.config.startingVitals.hunger,
      thirst: this.config.startingVitals.thirst,
      inShelter: false,
      inPuddle: false,
      inFlood: false,
      nearestGatherableId: null,
      gatherTargetId: null,
      gatherProgress: 0,
      isGathering: false,
      gatherSwingPhase: 0,
      walkPhase: 0,
      buildAnimTimer: 0,
      actionAnimTimer: 0,
      usedVitalItem: false,
      distanceMoved: 0
    };

    this.inventory = { stone: 0, ...this.config.startingInventory };
    this.stats = {
      collected: { wood: 0, stone: 0, food: 0, water: 0 },
      structuresBuilt: 0,
      repairs: 0,
      damageTaken: 0,
      lightningGrounded: 0,
      wavesBlocked: 0
    };

    this.weather = {
      phaseLabel: this.config.weather.phases[0].label,
      wind: this.config.weather.baseWind,
      windDirX: -0.92,
      windDirY: 0.38,
      rain: this.config.weather.phases[0].rain,
      darkness: this.config.weather.phases[0].darkness,
      isClimax: false,
      gustActive: false,
      gustTimer: this.config.weather.gustInterval * 0.6,
      gustRemaining: 0,
      floodRatio: 0,
      lightningFlash: 0
    };

    this.timers = {
      debris: this.config.weather.debrisInterval > 0 ? this.config.weather.debrisInterval * 0.7 : 9999,
      lightning: this.config.weather.lightningInterval > 0 ? this.config.weather.lightningInterval * 0.75 : 9999,
      wave: this.config.weather.waveInterval > 0 ? this.config.weather.waveInterval * 0.8 : 9999,
      flotsam: this.config.resources.flotsamInterval > 0 ? this.config.resources.flotsamInterval * 0.6 : 9999
    };

    this.nextId = 1;
    this.resources = [];
    this.structures = [];
    this.puddles = [];
    this.hazards = []; // falling debris & lightning telegraphs
    this.waves = []; // incoming ocean surge waves
    this.floatingTexts = [];
    this.particles = [];
    this.alerts = [];
    this.screenShake = 0;

    this._initWorld();
  }

  _genId(prefix) {
    return `${prefix}_${this.nextId++}`;
  }

  /**
   * Normalized elliptical distance from island center (<= 1.0 is dry/beach at flood=0).
   */
  getIslandNormDist(x, y) {
    const dx = (x - this.centerX) / this.islandRx;
    const dy = (y - this.centerY) / this.islandRy;
    return Math.hypot(dx, dy);
  }

  isOnHighGround(x, y) {
    const dx = (x - this.centerX) / this.highGroundRx;
    const dy = (y - this.centerY) / this.highGroundRy;
    return Math.hypot(dx, dy) <= 1.0;
  }

  getEffectiveShoreRatio() {
    // At floodRatio = 0, shore is 1.0. At maxFloodRatio (0.34), shore shrinks inward toward high ground (~0.66)
    return 1.0 - this.weather.floodRatio;
  }

  _randomPointOnRing(minNorm, maxNorm) {
    for (let attempt = 0; attempt < 30; attempt++) {
      const angle = this.rng() * Math.PI * 2;
      const r = minNorm + this.rng() * (maxNorm - minNorm);
      const x = this.centerX + Math.cos(angle) * this.islandRx * r;
      const y = this.centerY + Math.sin(angle) * this.islandRy * r;
      const tooClose = this.resources.some((node) => dist(node.x, node.y, x, y) < 58);
      if (!tooClose && dist(x, y, this.centerX, this.centerY + 42) > 65) {
        return { x, y };
      }
    }
    const angle = this.rng() * Math.PI * 2;
    const r = (minNorm + maxNorm) * 0.5;
    return {
      x: this.centerX + Math.cos(angle) * this.islandRx * r,
      y: this.centerY + Math.sin(angle) * this.islandRy * r
    };
  }

  _initWorld() {
    const resCfg = this.config.resources;

    for (let i = 0; i < resCfg.woodNodes; i++) {
      const pos = this._randomPointOnRing(0.32, 0.86);
      this.resources.push({
        id: this._genId('wood'),
        type: 'wood',
        x: pos.x,
        y: pos.y,
        radius: 22,
        available: true,
        respawnTimer: 0,
        isFlotsam: false
      });
    }

    for (let i = 0; i < (resCfg.stoneNodes || 0); i++) {
      const pos = this._randomPointOnRing(0.26, 0.82);
      this.resources.push({
        id: this._genId('stone'),
        type: 'stone',
        x: pos.x,
        y: pos.y,
        radius: 20,
        available: true,
        respawnTimer: 0,
        isFlotsam: false
      });
    }

    for (let i = 0; i < resCfg.foodNodes; i++) {
      const pos = this._randomPointOnRing(0.28, 0.8);
      this.resources.push({
        id: this._genId('food'),
        type: 'food',
        x: pos.x,
        y: pos.y,
        radius: 19,
        available: true,
        respawnTimer: 0,
        isFlotsam: false
      });
    }

    for (let i = 0; i < resCfg.waterNodes; i++) {
      const pos = this._randomPointOnRing(0.25, 0.7);
      this.resources.push({
        id: this._genId('water'),
        type: 'water',
        x: pos.x,
        y: pos.y,
        radius: 21,
        available: true,
        respawnTimer: 0,
        isFlotsam: false
      });
    }

    for (let i = 0; i < this.config.weather.puddleCount; i++) {
      const angle = (i / Math.max(1, this.config.weather.puddleCount)) * Math.PI * 2 + this.rng() * 0.6;
      const r = 0.48 + this.rng() * 0.25;
      this.puddles.push({
        id: this._genId('puddle'),
        x: this.centerX + Math.cos(angle) * this.islandRx * r,
        y: this.centerY + Math.sin(angle) * this.islandRy * r,
        rx: 34 + this.rng() * 14,
        ry: 22 + this.rng() * 10
      });
    }
  }

  _emit(event, payload = {}) {
    if (this.callbacks[event]) {
      this.callbacks[event](payload);
    }
  }

  addFloatingText(x, y, text, color = '#ffffff') {
    this.floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 1.25,
      maxLife: 1.25
    });
  }

  addAlert(text, severity = 'info') {
    this.alerts.unshift({
      id: this._genId('alert'),
      text,
      severity,
      life: 4.0
    });
    if (this.alerts.length > 4) this.alerts.pop();
  }

  getShelter() {
    return this.structures.find((s) => s.type === 'shelter') || null;
  }

  getStructureCount(type) {
    return this.structures.filter((s) => s.type === type && s.hp > 0).length;
  }

  _hasCost(cost) {
    const labelMap = { wood: 'Wood', stone: 'Stone', food: 'Food', water: 'Water' };
    for (const [resource, amount] of Object.entries(cost)) {
      if ((this.inventory[resource] || 0) < amount) {
        return {
          ok: false,
          reason: `Need ${amount} ${labelMap[resource] || resource}`
        };
      }
    }
    return { ok: true };
  }

  _spendCost(cost) {
    for (const [resource, amount] of Object.entries(cost)) {
      this.inventory[resource] = Math.max(0, (this.inventory[resource] || 0) - amount);
    }
  }

  canBuild(type) {
    if (!this.config.allowedStructures.includes(type)) {
      return { ok: false, reason: 'Locked in this level' };
    }
    const spec = STRUCTURE_CATALOG[type];
    if (!spec) return { ok: false, reason: 'Unknown structure' };

    if (type === 'shelter') {
      const existing = this.getShelter();
      if (existing) {
        if (!this.config.allowShelterUpgrade) {
          return { ok: false, reason: 'Shelter already built' };
        }
        if (existing.upgraded) {
          return { ok: false, reason: 'Shelter already reinforced' };
        }
        const afford = this._hasCost(spec.upgradeCost);
        if (!afford.ok) {
          return { ok: false, reason: `${afford.reason} to reinforce` };
        }
        return { ok: true, isUpgrade: true, cost: spec.upgradeCost };
      }
    }

    const afford = this._hasCost(spec.cost);
    if (!afford.ok) return afford;
    return { ok: true, isUpgrade: false, cost: spec.cost };
  }

  _computePlacementSpot(type, customX = null, customY = null) {
    let placeX = customX;
    let placeY = customY;

    if (placeX === null || placeY === null) {
      if (type === 'shelter') {
        placeX = this.centerX;
        placeY = this.centerY - 12;
      } else {
        const offset = 46;
        placeX = this.player.x + this.player.facingX * offset;
        placeY = this.player.y + this.player.facingY * offset;
      }
    }

    const norm = this.getIslandNormDist(placeX, placeY);
    if (norm > 0.85) {
      const scale = 0.85 / norm;
      placeX = this.centerX + (placeX - this.centerX) * scale;
      placeY = this.centerY + (placeY - this.centerY) * scale;
    }

    for (let attempt = 0; attempt < 8; attempt++) {
      const overlap = this.structures.some((s) => dist(s.x, s.y, placeX, placeY) < 42);
      if (!overlap) break;
      const angle = (attempt / 8) * Math.PI * 2;
      placeX += Math.cos(angle) * 34;
      placeY += Math.sin(angle) * 34;
    }
    return { x: placeX, y: placeY };
  }

  getPlacementPreview(type, customX = null, customY = null) {
    const spec = STRUCTURE_CATALOG[type];
    if (!spec) return null;
    const check = this.canBuild(type);
    const existingShelter = type === 'shelter' ? this.getShelter() : null;

    if (type === 'shelter' && existingShelter) {
      return {
        type,
        name: spec.upgradedName || spec.name,
        x: existingShelter.x,
        y: existingShelter.y,
        radius: spec.radius,
        protectionRadius: spec.safeRadius,
        isUpgrade: true,
        valid: check.ok,
        reason: check.reason || ''
      };
    }

    const spot = this._computePlacementSpot(type, customX, customY);
    return {
      type,
      name: spec.name,
      x: spot.x,
      y: spot.y,
      radius: spec.radius,
      protectionRadius: spec.protectionRadius || spec.safeRadius || 0,
      isUpgrade: false,
      valid: check.ok,
      reason: check.reason || ''
    };
  }

  buildStructure(type, customX = null, customY = null) {
    if (this.status !== 'playing') return { ok: false, reason: 'Game ended' };
    const check = this.canBuild(type);
    if (!check.ok) {
      this.addFloatingText(this.player.x, this.player.y - 26, check.reason, '#fca5a5');
      this.addAlert(`Cannot build: ${check.reason}`, 'warning');
      return check;
    }

    const spec = STRUCTURE_CATALOG[type];

    if (type === 'shelter' && check.isUpgrade) {
      const shelter = this.getShelter();
      this._spendCost(check.cost);
      shelter.upgraded = true;
      shelter.maxHp = spec.upgradedMaxHp;
      shelter.hp = spec.upgradedMaxHp;
      this.player.actionAnimTimer = 0.3;
      this.player.buildAnimTimer = 0.45;
      this.addFloatingText(shelter.x, shelter.y - 36, 'Shelter Reinforced!', '#93c5fd');
      this.addAlert('Shelter reinforced for heavy storm resistance!', 'success');
      this._emit('build', { type, upgraded: true });
      return { ok: true, structure: shelter, upgraded: true };
    }

    const { x: placeX, y: placeY } = this._computePlacementSpot(type, customX, customY);

    this._spendCost(check.cost);
    const structure = {
      id: this._genId(type),
      type,
      name: spec.name,
      x: placeX,
      y: placeY,
      radius: spec.radius,
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      upgraded: false,
      flashTimer: 0
    };
    this.structures.push(structure);
    this.stats.structuresBuilt += 1;
    this.player.actionAnimTimer = 0.3;
    this.player.buildAnimTimer = 0.45;

    this.addFloatingText(placeX, placeY - 28, `Built ${spec.name}!`, '#fde047');
    this.addAlert(`Built ${spec.name}!`, 'success');
    this._emit('build', { type, upgraded: false });
    return { ok: true, structure };
  }

  repairNearest() {
    if (this.status !== 'playing') return { ok: false, reason: 'Game ended' };
    if (this.inventory.wood < 1) {
      this.addFloatingText(this.player.x, this.player.y - 26, 'Need 1 Wood to repair', '#fca5a5');
      this.addAlert('Need 1 Wood to repair structures.', 'warning');
      return { ok: false, reason: 'Need 1 Wood' };
    }

    // Prefer most critically damaged structure within 220px
    let best = null;
    let bestRatio = Infinity;
    for (const s of this.structures) {
      if (s.hp >= s.maxHp) continue;
      const d = dist(this.player.x, this.player.y, s.x, s.y);
      const ratio = s.hp / s.maxHp;
      if (d <= 220 && ratio < bestRatio) {
        best = s;
        bestRatio = ratio;
      }
    }

    if (!best) {
      this.addFloatingText(this.player.x, this.player.y - 26, 'No damaged structure nearby', '#cbd5e1');
      return { ok: false, reason: 'No damaged structure nearby' };
    }

    this.inventory.wood -= 1;
    const heal = Math.min(best.maxHp - best.hp, 45);
    best.hp = Math.min(best.maxHp, best.hp + 45);
    this.stats.repairs += 1;
    this.player.actionAnimTimer = 0.25;
    this.player.buildAnimTimer = 0.35;
    this._spawnChips(best.x, best.y, '#86efac', 6);
    this.addFloatingText(best.x, best.y - 28, `+${Math.round(heal)} HP Repaired`, '#86efac');
    this._emit('repair', { structure: best });
    return { ok: true, structure: best, repairedAmount: heal };
  }

  consumeFood() {
    if (this.status !== 'playing') return false;
    if (this.inventory.food <= 0) {
      this.addFloatingText(this.player.x, this.player.y - 26, 'No Food!', '#fca5a5');
      return false;
    }
    this.inventory.food -= 1;
    this.player.usedVitalItem = true;
    this.player.hunger = clamp(this.player.hunger + 34, 0, 100);
    this.player.health = clamp(this.player.health + 7, 0, 100);
    this.addFloatingText(this.player.x, this.player.y - 28, '+34 Hunger  +7 HP', '#86efac');
    this._emit('consume', { resource: 'food' });
    return true;
  }

  consumeWater() {
    if (this.status !== 'playing') return false;
    if (this.inventory.water <= 0) {
      this.addFloatingText(this.player.x, this.player.y - 26, 'No Water!', '#fca5a5');
      return false;
    }
    this.inventory.water -= 1;
    this.player.usedVitalItem = true;
    this.player.thirst = clamp(this.player.thirst + 38, 0, 100);
    this.player.health = clamp(this.player.health + 5, 0, 100);
    this.addFloatingText(this.player.x, this.player.y - 28, '+38 Thirst  +5 HP', '#7dd3fc');
    this._emit('consume', { resource: 'water' });
    return true;
  }

  _spawnChips(x, y, color, count = 5) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 85;
      this.particles.push({
        kind: 'chip',
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        radius: 2.5 + Math.random() * 2.5,
        color,
        life: 0.35 + Math.random() * 0.2,
        maxLife: 0.55
      });
    }
  }

  _findNearestGatherable(maxDist = 72) {
    let best = null;
    let bestDist = maxDist;
    for (const node of this.resources) {
      if (!node.available) continue;
      const d = dist(this.player.x, this.player.y, node.x, node.y);
      if (d < bestDist) {
        best = node;
        bestDist = d;
      }
    }
    return best;
  }

  _completeGather(node) {
    const range = this.config.resources.yieldRange[node.type] || [1, 1];
    const amount = node.isFlotsam
      ? 2
      : Math.floor(range[0] + this.rng() * (range[1] - range[0] + 0.999));

    this.inventory[node.type] += amount;
    this.stats.collected[node.type] += amount;
    this.player.actionAnimTimer = 0.25;

    const colorMap = { wood: '#fbbf24', stone: '#cbd5e1', food: '#86efac', water: '#67e8f9' };
    const labelMap = { wood: 'Wood', stone: 'Stone', food: 'Food', water: 'Water' };
    this._spawnChips(node.x, node.y, colorMap[node.type], 7);
    this.addFloatingText(
      node.x,
      node.y - 24,
      `+${amount} ${labelMap[node.type]}`,
      colorMap[node.type]
    );
    this._emit('gather', { resource: node.type, amount });

    if (node.isFlotsam) {
      this.resources = this.resources.filter((r) => r.id !== node.id);
    } else {
      node.available = false;
      node.respawnTimer = this.config.resources.respawnSeconds;
    }
  }

  getWeatherProgress() {
    return clamp(this.elapsed / this.config.durationSeconds, 0, 1);
  }

  _updateWeather(dt) {
    const progress = this.getWeatherProgress();
    const phases = this.config.weather.phases;
    let current = phases[0];
    for (const p of phases) {
      if (progress >= p.atProgress) current = p;
    }

    const wCfg = this.config.weather;
    if (this.weather.gustRemaining > 0) {
      this.weather.gustRemaining -= dt;
      this.weather.gustActive = this.weather.gustRemaining > 0;
    } else {
      this.weather.gustActive = false;
      this.weather.gustTimer -= dt;
      if (this.weather.gustTimer <= 0) {
        this.weather.gustRemaining = wCfg.gustDuration;
        this.weather.gustActive = true;
        this.weather.gustTimer = wCfg.gustInterval;
        const angle = (0.65 + this.rng() * 0.7) * Math.PI;
        this.weather.windDirX = Math.cos(angle);
        this.weather.windDirY = Math.sin(angle) * 0.55;
        if (this.levelId >= 2) {
          this.addAlert('Fierce wind gust incoming!', 'warning');
        }
      }
    }

    const gustBoost = this.weather.gustActive ? 0.35 : 0;
    const targetWind = current.wind + gustBoost;
    this.weather.wind += (targetWind - this.weather.wind) * Math.min(1, dt * 2.5);
    this.weather.rain += (current.rain - this.weather.rain) * Math.min(1, dt * 2.0);
    this.weather.darkness += (current.darkness - this.weather.darkness) * Math.min(1, dt * 1.8);
    this.weather.phaseLabel = current.label;
    this.weather.isClimax = Boolean(current.isClimax);

    // Rising floodwater in Level 2 (slight) and Level 3 (dramatic)
    if (wCfg.maxFloodRatio > 0) {
      const floodTarget = current.label === 'Eye of the Storm'
        ? wCfg.maxFloodRatio * 0.55
        : wCfg.maxFloodRatio * Math.min(1, progress * 1.15);
      this.weather.floodRatio += (floodTarget - this.weather.floodRatio) * Math.min(1, dt * 0.8);
    }

    if (this.weather.lightningFlash > 0) {
      this.weather.lightningFlash = Math.max(0, this.weather.lightningFlash - dt * 2.6);
    }
  }

  _damageStructure(structure, amount, source = 'storm') {
    if (!structure || structure.hp <= 0 || amount <= 0) return;
    structure.hp = Math.max(0, structure.hp - amount);
    if (amount >= 1.5) {
      structure.flashTimer = 0.24;
      this._spawnChips(structure.x, structure.y, '#fbbf24', 5);
    }
    if (amount >= 4) {
      this.addFloatingText(structure.x, structure.y - 24, `-${Math.round(amount)} HP`, '#fca5a5');
    }
    if (structure.hp === 0) {
      this._spawnChips(structure.x, structure.y, '#f87171', 10);
      this.addAlert(`${structure.name} collapsed from ${source}!`, 'danger');
      this.addFloatingText(structure.x, structure.y - 30, 'DESTROYED!', '#ef4444');
      this.structures = this.structures.filter((s) => s.id !== structure.id);
    }
  }

  _damagePlayer(amount, label = '') {
    if (amount <= 0 || this.status !== 'playing') return;
    this.player.health = Math.max(0, this.player.health - amount);
    this.stats.damageTaken += amount;
    this.screenShake = Math.max(this.screenShake, 7);
    if (label) {
      this.addFloatingText(this.player.x, this.player.y - 26, `-${Math.round(amount)} ${label}`, '#f87171');
    }
    this._emit('damage', { amount });
  }

  _countActiveBarricadesNear(x, y) {
    const range = STRUCTURE_CATALOG.barricade.protectionRadius;
    return this.structures.filter(
      (s) => s.type === 'barricade' && s.hp > 0 && dist(s.x, s.y, x, y) <= range
    ).length;
  }

  _updateHazards(dt) {
    const wCfg = this.config.weather;
    const climaxMult = this.weather.isClimax ? 0.65 : 1.0;

    // 1. Storm wear on structures (Level 2 & 3)
    if (wCfg.shelterDamagePerSec > 0) {
      const intensity = this.weather.wind / Math.max(0.4, wCfg.peakWind);
      for (const s of [...this.structures]) {
        if (s.flashTimer > 0) s.flashTimer = Math.max(0, s.flashTimer - dt);
        let wear = wCfg.shelterDamagePerSec * intensity * dt;
        if (s.type === 'shelter') {
          const nearbyBarricades = this._countActiveBarricadesNear(s.x, s.y);
          const mitigation = Math.min(0.68, nearbyBarricades * 0.24) + (s.upgraded ? 0.25 : 0);
          wear *= Math.max(0.18, 1 - mitigation);
        } else if (s.type === 'barricade') {
          wear *= 0.22;
        } else {
          // Stone-anchored breakwaters & lightning rods only take hazard impact damage
          wear = 0;
        }
        this._damageStructure(s, wear, 'storm winds');
      }
    }

    // 2. Falling debris / coconuts (Level 2 & 3)
    if (wCfg.debrisInterval > 0) {
      this.timers.debris -= dt;
      if (this.timers.debris <= 0) {
        this.timers.debris = wCfg.debrisInterval * climaxMult * (0.8 + this.rng() * 0.4);
        const shelter = this.getShelter();
        const target = shelter && this.rng() < 0.35 ? shelter : this.player;
        const hx = clamp(target.x + (this.rng() - 0.5) * 240, 140, WORLD_WIDTH - 140);
        const hy = clamp(target.y + (this.rng() - 0.5) * 190, 110, WORLD_HEIGHT - 110);
        this.hazards.push({
          id: this._genId('debris'),
          kind: 'debris',
          x: hx,
          y: hy,
          radius: 36,
          fuse: 1.45,
          maxFuse: 1.45
        });
      }
    }

    // 3. Lightning strikes (Level 3)
    if (wCfg.lightningInterval > 0) {
      this.timers.lightning -= dt;
      if (this.timers.lightning <= 0) {
        this.timers.lightning = wCfg.lightningInterval * climaxMult * (0.75 + this.rng() * 0.45);
        const target = this.rng() < 0.55 ? this.player : { x: this.centerX, y: this.centerY };
        const lx = clamp(target.x + (this.rng() - 0.5) * 170, 150, WORLD_WIDTH - 150);
        const ly = clamp(target.y + (this.rng() - 0.5) * 130, 120, WORLD_HEIGHT - 120);
        this.hazards.push({
          id: this._genId('lightning'),
          kind: 'lightning',
          x: lx,
          y: ly,
          radius: 48,
          fuse: 1.65,
          maxFuse: 1.65
        });
        this.addAlert('Lightning crackling overhead!', 'danger');
      }
    }

    // Resolve active hazard telegraphs
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.fuse -= dt;
      if (h.fuse > 0) continue;

      if (h.kind === 'debris') {
        if (dist(this.player.x, this.player.y, h.x, h.y) <= h.radius) {
          const shelter = this.getShelter();
          const dmg = this.player.inShelter ? (shelter?.upgraded ? 3 : 6) : 14;
          this._damagePlayer(dmg, 'Debris');
        }
        // Barricades intercept incoming debris near camp; otherwise hit closest exposed structure
        const interceptBarricade = this.structures.find(
          (s) =>
            s.type === 'barricade' &&
            s.hp > 0 &&
            dist(s.x, s.y, h.x, h.y) <= STRUCTURE_CATALOG.barricade.protectionRadius
        );
        if (interceptBarricade) {
          this._damageStructure(interceptBarricade, 4, 'flying debris');
        } else {
          const hitStruct = this.structures.find(
            (s) => s.hp > 0 && dist(s.x, s.y, h.x, h.y) <= h.radius + s.radius * 0.5
          );
          if (hitStruct) {
            this._damageStructure(hitStruct, 14, 'flying debris');
          }
        }
      } else if (h.kind === 'lightning') {
        this.weather.lightningFlash = 1.0;
        this.screenShake = Math.max(this.screenShake, 12);
        this._emit('thunder', {});

        // Check if grounded by an active Lightning Rod
        const rod = this.structures.find(
          (s) =>
            s.type === 'lightning_rod' &&
            s.hp > 0 &&
            dist(s.x, s.y, h.x, h.y) <= STRUCTURE_CATALOG.lightning_rod.protectionRadius
        );

        if (rod) {
          this.stats.lightningGrounded += 1;
          this.addFloatingText(rod.x, rod.y - 34, 'Lightning Grounded!', '#fde047');
          this._damageStructure(rod, 5, 'lightning surge');
          this.particles.push({ kind: 'bolt', x: rod.x, y: rod.y, life: 0.32, maxLife: 0.32, grounded: true });
        } else {
          this.particles.push({ kind: 'bolt', x: h.x, y: h.y, life: 0.32, maxLife: 0.32, grounded: false });
          if (dist(this.player.x, this.player.y, h.x, h.y) <= h.radius) {
            this._damagePlayer(this.player.inShelter ? 18 : 28, 'Lightning');
          }
          for (const s of [...this.structures]) {
            if (dist(s.x, s.y, h.x, h.y) <= h.radius + s.radius * 0.6) {
              this._damageStructure(s, 36, 'lightning');
            }
          }
        }
      }

      this.hazards.splice(i, 1);
    }

    // 4. Ocean Waves / Storm Surges (Level 3)
    if (wCfg.waveInterval > 0) {
      this.timers.wave -= dt;
      if (this.timers.wave <= 0) {
        this.timers.wave = wCfg.waveInterval * (this.weather.isClimax ? 0.72 : 1.0);
        const sides = ['left', 'right', 'top', 'bottom'];
        const side = sides[Math.floor(this.rng() * sides.length)];
        this.waves.push({
          id: this._genId('wave'),
          side,
          telegraph: 2.0,
          active: false,
          progress: 0,
          hitPlayer: false,
          hitStructures: new Set()
        });
        this.addAlert(`Huge ocean wave surging from the ${side.toUpperCase()}!`, 'danger');
      }
    }

    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      if (!w.active) {
        w.telegraph -= dt;
        if (w.telegraph <= 0) {
          w.active = true;
          this._emit('wave', {});
          this.screenShake = Math.max(this.screenShake, 8);
        }
        continue;
      }

      w.progress += dt * 0.72;
      const waveLine = this._getWaveFrontBounds(w);

      // Check Breakwaters blocking this side
      const breakwaters = this.structures.filter((s) => s.type === 'breakwater' && s.hp > 0);
      const blockingBreakwater = breakwaters.find((b) => this._isPointInWave(b.x, b.y, w, waveLine));
      if (blockingBreakwater && !w.hitStructures.has(blockingBreakwater.id)) {
        w.hitStructures.add(blockingBreakwater.id);
        this.stats.wavesBlocked += 1;
        this._damageStructure(blockingBreakwater, 14, 'ocean wave');
        this.addFloatingText(blockingBreakwater.x, blockingBreakwater.y - 30, 'Wave Blunted!', '#7dd3fc');
      }

      const damageScale = blockingBreakwater ? 0.3 : 1.0;

      if (!w.hitPlayer && this._isPointInWave(this.player.x, this.player.y, w, waveLine)) {
        if (!this.isOnHighGround(this.player.x, this.player.y)) {
          w.hitPlayer = true;
          this._damagePlayer(Math.round(22 * damageScale), 'Ocean Wave');
          // Push player toward island center
          const angle = Math.atan2(this.centerY - this.player.y, this.centerX - this.player.x);
          this.player.x += Math.cos(angle) * 38 * damageScale;
          this.player.y += Math.sin(angle) * 38 * damageScale;
        }
      }

      for (const s of [...this.structures]) {
        if (s.type === 'breakwater' || w.hitStructures.has(s.id)) continue;
        if (!this.isOnHighGround(s.x, s.y) && this._isPointInWave(s.x, s.y, w, waveLine)) {
          w.hitStructures.add(s.id);
          this._damageStructure(s, 28 * damageScale, 'ocean surge');
        }
      }

      if (w.progress >= 1.0) {
        this.waves.splice(i, 1);
      }
    }

    // 5. Storm Flotsam Crates (Level 2 & 3)
    if (this.config.resources.flotsamInterval > 0) {
      this.timers.flotsam -= dt;
      if (this.timers.flotsam <= 0) {
        this.timers.flotsam = this.config.resources.flotsamInterval;
        const flotsamCount = this.resources.filter((r) => r.isFlotsam).length;
        if (flotsamCount < 3) {
          const types = ['wood', 'stone', 'food', 'water'];
          const rType = types[Math.floor(this.rng() * types.length)];
          const pos = this._randomPointOnRing(0.62, 0.85);
          this.resources.push({
            id: this._genId('flotsam'),
            type: rType,
            x: pos.x,
            y: pos.y,
            radius: 20,
            available: true,
            respawnTimer: 0,
            isFlotsam: true
          });
          this.addAlert(`Storm flotsam (${rType}) washed ashore!`, 'info');
        }
      }
    }
  }

  _getWaveFrontBounds(wave) {
    const reach = 0.44 * wave.progress; // sweeps ~44% across the world from that edge
    if (wave.side === 'left') return { x1: 0, x2: WORLD_WIDTH * reach, y1: 0, y2: WORLD_HEIGHT };
    if (wave.side === 'right') return { x1: WORLD_WIDTH * (1 - reach), x2: WORLD_WIDTH, y1: 0, y2: WORLD_HEIGHT };
    if (wave.side === 'top') return { x1: 0, x2: WORLD_WIDTH, y1: 0, y2: WORLD_HEIGHT * reach };
    return { x1: 0, x2: WORLD_WIDTH, y1: WORLD_HEIGHT * (1 - reach), y2: WORLD_HEIGHT };
  }

  _isPointInWave(x, y, wave, bounds) {
    return x >= bounds.x1 && x <= bounds.x2 && y >= bounds.y1 && y <= bounds.y2;
  }

  getObjectivesStatus() {
    const shelter = this.getShelter();
    return this.config.objectives.map((obj) => {
      let current = 0;
      let done = false;

      if (obj.type === 'moved') {
        current = this.player.distanceMoved >= 55 ? 1 : 0;
        done = current >= obj.target;
      } else if (obj.type === 'collected') {
        current = Math.min(obj.target, this.stats.collected[obj.resource] || 0);
        done = current >= obj.target;
      } else if (obj.type === 'structure_count') {
        current = Math.min(obj.target, this.getStructureCount(obj.structure));
        done = current >= obj.target;
      } else if (obj.type === 'shelter_upgraded') {
        current = shelter && shelter.upgraded && shelter.hp > 0 ? 1 : 0;
        done = current >= obj.target;
      } else if (obj.type === 'repairs') {
        current = Math.min(obj.target, this.stats.repairs);
        done = current >= obj.target;
      } else if (obj.type === 'survive_time') {
        const pct = Math.floor(this.getWeatherProgress() * 100);
        current = pct;
        const shelterOk = Boolean(shelter && shelter.hp > 0);
        done = this.elapsed >= this.config.durationSeconds && shelterOk;
      }

      return {
        ...obj,
        current,
        done
      };
    });
  }

  allNonTimeObjectivesDone() {
    const list = this.getObjectivesStatus();
    return list.filter((o) => o.type !== 'survive_time').every((o) => o.done);
  }

  getActiveTutorialHint() {
    const steps = this.config.tutorialSteps || [];
    if (steps.length === 0) return '';
    if (this.levelId === 1) {
      if (this.player.distanceMoved < 55) return steps[0].text;
      if (
        this.stats.collected.wood < 4 ||
        this.stats.collected.stone < 2 ||
        this.stats.collected.food < 2 ||
        this.stats.collected.water < 2
      ) {
        return steps[1].text;
      }
      if (!this.getShelter()) return steps[2].text;
      if (
        steps[3] &&
        !this.player.usedVitalItem &&
        (this.player.hunger < 85 || this.player.thirst < 85) &&
        (this.inventory.food > 0 || this.inventory.water > 0)
      ) {
        return steps[3].text;
      }
      return (steps[4] || steps[3]).text;
    }
    if (this.levelId === 2) {
      if (this.getStructureCount('barricade') < 2 || this.getStructureCount('breakwater') < 1) {
        return steps[0].text;
      }
      return steps[1].text;
    }
    if (this.getStructureCount('breakwater') < 2 || this.getStructureCount('lightning_rod') < 1) {
      return steps[0].text;
    }
    return steps[1].text;
  }

  step(dt, input = {}) {
    const clampedDt = Math.min(0.1, Math.max(0, dt));

    if (this.status === 'victory') {
      this.victorySequenceTime += clampedDt;
      this.weather.rain = Math.max(0, this.weather.rain - clampedDt * 0.6);
      this.weather.darkness = Math.max(0, this.weather.darkness - clampedDt * 0.5);
      this.weather.wind = Math.max(0.08, this.weather.wind - clampedDt * 0.4);
      this.weather.floodRatio = Math.max(0, this.weather.floodRatio - clampedDt * 0.12);
      return;
    }
    if (this.status === 'defeat') return;

    this.elapsed += clampedDt;
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - clampedDt * 22);
    if (this.player.actionAnimTimer > 0) {
      this.player.actionAnimTimer = Math.max(0, this.player.actionAnimTimer - clampedDt);
    }
    if (this.player.buildAnimTimer > 0) {
      this.player.buildAnimTimer = Math.max(0, this.player.buildAnimTimer - clampedDt);
    }

    // Update Weather & Hazards
    this._updateWeather(clampedDt);
    this._updateHazards(clampedDt);

    // Resource respawn timers & anti-softlock supply safeguard
    const needsResources = !this.allNonTimeObjectivesDone();
    const availWood = this.resources.filter((r) => r.available && r.type === 'wood').length;
    const availStone = this.resources.filter((r) => r.available && r.type === 'stone').length;
    const boostRespawn = needsResources && this.elapsed >= this.config.durationSeconds * 0.45 && (availWood < 2 || availStone < 2);

    for (const node of this.resources) {
      if (!node.available && !node.isFlotsam) {
        const rate = boostRespawn && (node.type === 'wood' || node.type === 'stone') ? 2.5 : 1.0;
        node.respawnTimer -= clampedDt * rate;
        if (node.respawnTimer <= 0) {
          node.available = true;
          node.respawnTimer = 0;
        }
      }
    }

    if (needsResources && this.elapsed >= this.config.durationSeconds * 0.75) {
      const hasSupplyFlotsam = this.resources.some((r) => r.isFlotsam && (r.type === 'wood' || r.type === 'stone'));
      if (!hasSupplyFlotsam && (availWood === 0 || availStone === 0)) {
        const type = availWood === 0 ? 'wood' : 'stone';
        const angle = this.elapsed * 0.7;
        this.resources.push({
          id: this._genId('flotsam'),
          type,
          x: this.centerX + Math.cos(angle) * this.islandRx * 0.72,
          y: this.centerY + Math.sin(angle) * this.islandRy * 0.72,
          radius: 20,
          available: true,
          respawnTimer: 0,
          isFlotsam: true
        });
        this.addAlert(`Emergency ${type} supplies washed ashore!`, 'info');
      }
    }

    if (needsResources && this.elapsed >= this.config.durationSeconds && !this._holdingPeakAlertShown) {
      this._holdingPeakAlertShown = true;
      this.addAlert('Storm holding at peak — complete remaining objectives to survive!', 'warning');
    }

    // Shelter proximity & puddle/flood checks
    const shelter = this.getShelter();
    this.player.inShelter = Boolean(
      shelter &&
      shelter.hp > 0 &&
      dist(this.player.x, this.player.y, shelter.x, shelter.y) <= STRUCTURE_CATALOG.shelter.safeRadius
    );
    this.player.inPuddle = this.puddles.some(
      (p) => Math.hypot((this.player.x - p.x) / p.rx, (this.player.y - p.y) / p.ry) <= 1.0
    );
    this.player.inFlood = this.getIslandNormDist(this.player.x, this.player.y) > this.getEffectiveShoreRatio();

    // Movement
    let mx = Number(input.moveX || 0);
    let my = Number(input.moveY || 0);
    const mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
    }

    if (mag > 0.05) {
      this.player.facingX = mx;
      this.player.facingY = my;
    }

    let speedMult = 1.0;
    if (this.player.inPuddle) speedMult *= 0.58;
    if (this.player.inFlood) speedMult *= 0.68;

    const targetVx = mx * this.player.speed * speedMult;
    const targetVy = my * this.player.speed * speedMult;
    const accelBlend = Math.min(1, 18 * clampedDt);
    this.player.vx += (targetVx - this.player.vx) * accelBlend;
    this.player.vy += (targetVy - this.player.vy) * accelBlend;
    if (mag === 0 && Math.hypot(this.player.vx, this.player.vy) < 1) {
      this.player.vx = 0;
      this.player.vy = 0;
    }

    let pushX = 0;
    let pushY = 0;
    if (this.levelId >= 2 && !this.player.inShelter) {
      const blockedByBarricade = this._countActiveBarricadesNear(this.player.x, this.player.y) > 0;
      const windForce = Math.max(0, this.weather.wind - 0.35) * (blockedByBarricade ? 24 : 78);
      pushX = this.weather.windDirX * windForce;
      pushY = this.weather.windDirY * windForce;
    }

    const prevX = this.player.x;
    const prevY = this.player.y;
    this.player.x += (this.player.vx + pushX) * clampedDt;
    this.player.y += (this.player.vy + pushY) * clampedDt;

    // Resolve solid obstacle collisions (structures & tree trunks)
    const collisionRes = resolvePlayerObstacleCollisions(this.player, this.structures, this.resources);
    this.player.x = collisionRes.x;
    this.player.y = collisionRes.y;

    // Keep player on walkable island + shallow surf margin
    const clampedPos = clampToEllipseBoundary(
      this.player.x,
      this.player.y,
      this.centerX,
      this.centerY,
      this.islandRx,
      this.islandRy,
      0.98
    );
    this.player.x = clampedPos.x;
    this.player.y = clampedPos.y;
    const movedStep = dist(prevX, prevY, this.player.x, this.player.y);
    this.player.distanceMoved += movedStep;
    if (movedStep > 0.25) {
      this.player.walkPhase += clampedDt * 12;
      if ((this.player.inFlood || this.player.inPuddle) && Math.random() < 0.25) {
        this._spawnChips(this.player.x, this.player.y + 10, '#bae6fd', 2);
      }
    }

    // Gathering & proximity interaction
    const nearbyNode = this._findNearestGatherable();
    this.player.nearestGatherableId = nearbyNode ? nearbyNode.id : null;

    if (input.gather && nearbyNode) {
      const target = nearbyNode;
      if (this.player.gatherTargetId !== target.id) {
        this.player.gatherTargetId = target.id;
        this.player.gatherProgress = 0;
      }
      this.player.isGathering = true;
      this.player.gatherSwingPhase += clampedDt * 12;
      this.player.facingX = (target.x - this.player.x) / Math.max(1, dist(this.player.x, this.player.y, target.x, target.y));
      this.player.facingY = (target.y - this.player.y) / Math.max(1, dist(this.player.x, this.player.y, target.x, target.y));
      const gatherDuration = target.type === 'wood' ? 0.68 : target.type === 'stone' ? 0.62 : 0.48;
      this.player.gatherProgress += clampedDt / gatherDuration;
      if (this.player.gatherProgress >= 1) {
        this._completeGather(target);
        this.player.gatherProgress = 0;
        this.player.gatherTargetId = null;
        this.player.isGathering = false;
      }
    } else {
      this.player.isGathering = false;
      this.player.gatherTargetId = null;
      this.player.gatherProgress = 0;
    }

    // Vitals drain & exposure
    this.player.hunger = Math.max(0, this.player.hunger - this.config.hungerDrainPerSec * clampedDt);
    this.player.thirst = Math.max(0, this.player.thirst - this.config.thirstDrainPerSec * clampedDt);

    if (this.player.hunger <= 0) {
      this.player.health = Math.max(0, this.player.health - 3.2 * clampedDt);
    }
    if (this.player.thirst <= 0) {
      this.player.health = Math.max(0, this.player.health - 3.8 * clampedDt);
    }

    // Exposure during storms if outside shelter
    if (this.levelId >= 2 && !this.player.inShelter && this.weather.rain > 0.65) {
      const exposureDmg = (this.levelId === 3 && this.weather.isClimax ? 2.4 : 0.9) * clampedDt;
      this.player.health = Math.max(0, this.player.health - exposureDmg);
    } else if (this.player.inShelter && this.player.hunger > 30 && this.player.thirst > 30) {
      this.player.health = Math.min(this.player.maxHealth, this.player.health + 1.8 * clampedDt);
    }

    // Floating texts, particles & alerts
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      this.floatingTexts[i].y -= 24 * clampedDt;
      this.floatingTexts[i].life -= clampedDt;
      if (this.floatingTexts[i].life <= 0) this.floatingTexts.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const part = this.particles[i];
      if (part.kind === 'chip') {
        part.x += part.vx * clampedDt;
        part.y += part.vy * clampedDt;
        part.vy += 120 * clampedDt;
      }
      part.life -= clampedDt;
      if (part.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.alerts.length - 1; i >= 0; i--) {
      this.alerts[i].life -= clampedDt;
      if (this.alerts[i].life <= 0) this.alerts.splice(i, 1);
    }

    // Defeat check
    if (this.player.health <= 0) {
      this.player.health = 0;
      this.status = 'defeat';
      if (this.player.hunger <= 0) {
        this.defeatReason = 'You succumbed to starvation during the storm.';
      } else if (this.player.thirst <= 0) {
        this.defeatReason = 'You succumbed to dehydration during the storm.';
      } else {
        this.defeatReason = `Overwhelmed by the ${this.config.title} hazards.`;
      }
      this._emit('defeat', { reason: this.defeatReason });
      return;
    }

    // Victory check: all objectives completed!
    const objectives = this.getObjectivesStatus();
    if (objectives.every((o) => o.done)) {
      this.status = 'victory';
      this.victorySequenceTime = 0;
      this._emit('victory', this.getSummaryStats());
    }
  }

  getSummaryStats() {
    const shelter = this.getShelter();
    const shelterIntegrity = shelter ? Math.round((shelter.hp / shelter.maxHp) * 100) : 0;
    return {
      levelId: this.levelId,
      elapsedTime: Math.round(this.elapsed),
      healthRemaining: Math.round(this.player.health),
      shelterIntegrity,
      structuresBuilt: this.stats.structuresBuilt,
      repairs: this.stats.repairs,
      lightningGrounded: this.stats.lightningGrounded,
      wavesBlocked: this.stats.wavesBlocked
    };
  }

  exportState() {
    return {
      version: 1,
      levelId: this.levelId,
      elapsed: this.elapsed,
      nextId: this.nextId,
      player: { ...this.player },
      inventory: { ...this.inventory },
      stats: {
        ...this.stats,
        collected: { ...this.stats.collected }
      },
      weather: { ...this.weather },
      timers: { ...this.timers },
      resources: this.resources.map((r) => ({ ...r })),
      structures: this.structures.map((s) => ({ ...s })),
      puddles: this.puddles.map((p) => ({ ...p }))
    };
  }

  static fromSnapshot(snapshot, options = {}) {
    const sim = new GameSimulation(snapshot.levelId, options);
    sim.elapsed = Number(snapshot.elapsed || 0);
    sim.nextId = Number(snapshot.nextId || sim.nextId);
    sim.player = { ...sim.player, ...(snapshot.player || {}) };
    sim.inventory = { ...sim.inventory, ...(snapshot.inventory || {}) };
    if (snapshot.stats) {
      sim.stats = {
        ...sim.stats,
        ...snapshot.stats,
        collected: { ...sim.stats.collected, ...(snapshot.stats.collected || {}) }
      };
    }
    sim.weather = { ...sim.weather, ...(snapshot.weather || {}) };
    sim.timers = { ...sim.timers, ...(snapshot.timers || {}) };
    if (Array.isArray(snapshot.resources)) sim.resources = snapshot.resources.map((r) => ({ ...r }));
    if (Array.isArray(snapshot.structures)) sim.structures = snapshot.structures.map((s) => ({ ...s }));
    if (Array.isArray(snapshot.puddles)) sim.puddles = snapshot.puddles.map((p) => ({ ...p }));
    return sim;
  }
}

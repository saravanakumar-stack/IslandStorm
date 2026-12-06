import { WORLD_WIDTH, WORLD_HEIGHT, STRUCTURE_CATALOG } from './levels.js';

export class CanvasRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.time = 0;
    this.scaleX = 1;
    this.scaleY = 1;
    this.rainDrops = Array.from({ length: 180 }, () => ({
      x: Math.random() * WORLD_WIDTH,
      y: Math.random() * WORLD_HEIGHT,
      len: 12 + Math.random() * 14,
      speed: 520 + Math.random() * 280
    }));
    this.confetti = Array.from({ length: 70 }, () => ({
      x: Math.random() * WORLD_WIDTH,
      y: Math.random() * WORLD_HEIGHT,
      r: 3 + Math.random() * 4,
      vy: 30 + Math.random() * 55,
      phase: Math.random() * Math.PI * 2,
      color: ['#fde047', '#38bdf8', '#4ade80', '#f472b6', '#fb923c'][Math.floor(Math.random() * 5)]
    }));
    this.resize();
  }

  resize() {
    const clientW = this.canvas.clientWidth || WORLD_WIDTH;
    const clientH = this.canvas.clientHeight || WORLD_HEIGHT;
    const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
    const targetW = Math.max(1, Math.round(clientW * dpr));
    const targetH = Math.max(1, Math.round(clientH * dpr));

    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    this.scaleX = targetW / WORLD_WIDTH;
    this.scaleY = targetH / WORLD_HEIGHT;
  }

  viewportToWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: 0, y: 0 };
    return {
      x: ((clientX - rect.left) / rect.width) * WORLD_WIDTH,
      y: ((clientY - rect.top) / rect.height) * WORLD_HEIGHT
    };
  }

  render(sim, dt = 0.016) {
    const ctx = this.ctx;
    this.time += Math.max(0, dt);

    ctx.save();
    ctx.setTransform(this.scaleX, 0, 0, this.scaleY, 0, 0);
    ctx.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    if (sim.screenShake > 0.2) {
      const sx = (Math.random() - 0.5) * sim.screenShake;
      const sy = (Math.random() - 0.5) * sim.screenShake;
      ctx.translate(sx, sy);
    }

    this._drawOcean(ctx, sim);
    this._drawIsland(ctx, sim);
    this._drawPuddles(ctx, sim);
    this._drawWaves(ctx, sim);
    this._drawResources(ctx, sim);
    this._drawStructures(ctx, sim);
    this._drawHazards(ctx, sim);
    this._drawPlayer(ctx, sim);
    this._drawBolts(ctx, sim);
    this._drawWeatherOverlay(ctx, sim);
    this._drawFloatingTexts(ctx, sim);

    if (sim.status === 'victory' && sim.levelId === 3) {
      this._drawEpicVictorySequence(ctx, sim, dt);
    }

    ctx.restore();
  }

  _drawOcean(ctx, sim) {
    const isStormy = sim.weather.darkness;
    const grad = ctx.createRadialGradient(
      sim.centerX,
      sim.centerY,
      180,
      sim.centerX,
      sim.centerY,
      740
    );
    if (sim.status === 'victory' && sim.levelId === 3) {
      grad.addColorStop(0, '#0ea5e9');
      grad.addColorStop(1, '#0369a1');
    } else if (isStormy > 0.45) {
      grad.addColorStop(0, '#0f3d56');
      grad.addColorStop(1, '#071b2b');
    } else {
      grad.addColorStop(0, '#0284c7');
      grad.addColorStop(1, '#0c4a6e');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Animated ocean swells
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.16)';
    ctx.lineWidth = 2;
    for (let ring = 0; ring < 4; ring++) {
      const pulse = Math.sin(this.time * (1.2 + sim.weather.wind) + ring * 1.4) * 8;
      ctx.beginPath();
      ctx.ellipse(
        sim.centerX,
        sim.centerY,
        sim.islandRx + 36 + ring * 45 + pulse,
        sim.islandRy + 28 + ring * 34 + pulse,
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }
  }

  _drawIsland(ctx, sim) {
    const shoreScale = sim.getEffectiveShoreRatio();

    // Shallow turquoise coastal lagoon halo
    ctx.fillStyle = sim.weather.darkness > 0.45 ? 'rgba(14, 116, 144, 0.35)' : 'rgba(45, 212, 191, 0.28)';
    ctx.beginPath();
    ctx.ellipse(
      sim.centerX,
      sim.centerY,
      sim.islandRx * shoreScale + 26,
      sim.islandRy * shoreScale + 20,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Submerged / wet beach ring when flooded
    if (sim.weather.floodRatio > 0.01) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.beginPath();
      ctx.ellipse(sim.centerX, sim.centerY, sim.islandRx + 6, sim.islandRy + 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wet shoreline sand band
    ctx.fillStyle = '#c8a66a';
    ctx.beginPath();
    ctx.ellipse(
      sim.centerX,
      sim.centerY,
      sim.islandRx * shoreScale,
      sim.islandRy * shoreScale,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Shoreline foam rim
    ctx.strokeStyle = 'rgba(240, 249, 255, 0.58)';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Warm dry beach sand (inner rim)
    ctx.fillStyle = '#e7c98f';
    ctx.beginPath();
    ctx.ellipse(
      sim.centerX,
      sim.centerY,
      sim.islandRx * Math.max(0.5, shoreScale - 0.045),
      sim.islandRy * Math.max(0.5, shoreScale - 0.045),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Lush tropical grass
    const grassScale = Math.min(0.78, shoreScale * 0.84);
    ctx.fillStyle = sim.weather.darkness > 0.45 ? '#2f6f46' : '#3d8b54';
    ctx.beginPath();
    ctx.ellipse(
      sim.centerX,
      sim.centerY,
      sim.islandRx * grassScale,
      sim.islandRy * grassScale,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // High ground plateau
    ctx.fillStyle = sim.weather.darkness > 0.45 ? '#3a8453' : '#4fa367';
    ctx.beginPath();
    ctx.ellipse(sim.centerX, sim.centerY, sim.highGroundRx, sim.highGroundRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.28)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    if (sim.levelId === 3) {
      ctx.fillStyle = 'rgba(254, 249, 195, 0.45)';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('HIGH GROUND', sim.centerX, sim.centerY - sim.highGroundRy + 18);
    }
  }

  _drawPuddles(ctx, sim) {
    for (const p of sim.puddles) {
      ctx.fillStyle = 'rgba(71, 85, 105, 0.65)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  _drawResources(ctx, sim) {
    for (const node of sim.resources) {
      ctx.save();
      const isTarget = sim.player.gatherTargetId === node.id && sim.player.isGathering;
      const shakeX = isTarget ? Math.sin(sim.player.gatherSwingPhase * 2) * 2.5 : 0;
      ctx.translate(node.x + shakeX, node.y);

      if (!node.available) {
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = node.type === 'stone' ? '#64748b' : '#5c4033';
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }

      if (sim.player.nearestGatherableId === node.id && !isTarget) {
        const pulse = 24 + Math.sin(this.time * 6) * 2.5;
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (node.isFlotsam) {
        const bob = Math.sin(this.time * 4 + node.x) * 2.5;
        ctx.translate(0, bob);
        ctx.fillStyle = '#b45309';
        ctx.fillRect(-14, -12, 28, 24);
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2;
        ctx.strokeRect(-14, -12, 28, 24);
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(node.type[0].toUpperCase(), 0, 4);
      } else if (node.type === 'wood') {
        const sway = Math.sin(this.time * (2.5 + sim.weather.wind * 4) + node.x) * (3 + sim.weather.wind * 9);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.ellipse(2, 12, 16, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        // Trunk
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(0, 10);
        ctx.quadraticCurveTo(sway * 0.4, -4, sway, -18);
        ctx.stroke();
        // Fronds
        ctx.fillStyle = '#15803d';
        for (let a = 0; a < 5; a++) {
          const ang = (a / 5) * Math.PI * 2 + this.time * 0.25;
          ctx.beginPath();
          ctx.ellipse(sway + Math.cos(ang) * 11, -18 + Math.sin(ang) * 8, 13, 5, ang, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (node.type === 'stone') {
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.ellipse(2, 10, 17, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        // Granite boulder cluster
        ctx.fillStyle = '#64748b';
        ctx.beginPath();
        ctx.moveTo(-15, 7);
        ctx.lineTo(-11, -10);
        ctx.lineTo(3, -14);
        ctx.lineTo(15, -4);
        ctx.lineTo(14, 9);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(-3, -4, 6, 0, Math.PI * 2);
        ctx.fill();
      } else if (node.type === 'food') {
        ctx.fillStyle = '#166534';
        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f97316';
        for (const [bx, by] of [[-6, -4], [6, -3], [0, 5], [-4, 4]]) {
          ctx.beginPath();
          ctx.arc(bx, by, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (node.type === 'water') {
        ctx.fillStyle = '#0ea5e9';
        ctx.beginPath();
        ctx.ellipse(0, 0, 19, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#bae6fd';
        ctx.lineWidth = 2;
        const r = Math.max(1, 6 + (((this.time * 12) % 10) + 10) % 10);
        ctx.beginPath();
        ctx.ellipse(0, 0, r, r * 0.65, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Active gather progress ring
      if (sim.player.gatherTargetId === node.id && sim.player.gatherProgress > 0) {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 26, -Math.PI / 2, -Math.PI / 2 + sim.player.gatherProgress * Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  _drawStructures(ctx, sim) {
    for (const s of sim.structures) {
      ctx.save();
      ctx.translate(s.x, s.y);

      if (s.type === 'shelter') {
        // Warm safety aura
        ctx.strokeStyle = sim.player.inShelter
          ? 'rgba(253, 224, 71, 0.42)'
          : 'rgba(253, 224, 71, 0.14)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, STRUCTURE_CATALOG.shelter.safeRadius, 0, Math.PI * 2);
        ctx.stroke();

        // Shelter body
        ctx.fillStyle = s.upgraded ? '#475569' : '#92400e';
        ctx.beginPath();
        ctx.moveTo(0, -34);
        ctx.lineTo(34, 16);
        ctx.lineTo(-34, 16);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = s.upgraded ? '#e2e8f0' : '#fcd34d';
        ctx.lineWidth = 3;
        ctx.stroke();

        // Campfire doorway glow
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.arc(0, 8, 9 + Math.sin(this.time * 9) * 1.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (s.type === 'barricade') {
        ctx.fillStyle = '#78350f';
        ctx.fillRect(-24, -10, 48, 20);
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 3;
        ctx.strokeRect(-24, -10, 48, 20);
        ctx.beginPath();
        ctx.moveTo(-20, -14);
        ctx.lineTo(20, 14);
        ctx.moveTo(20, -14);
        ctx.lineTo(-20, 14);
        ctx.stroke();
      } else if (s.type === 'breakwater') {
        ctx.fillStyle = '#334155';
        ctx.fillRect(-30, -13, 60, 26);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        ctx.strokeRect(-30, -13, 60, 26);
      } else if (s.type === 'lightning_rod') {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, STRUCTURE_CATALOG.lightning_rod.protectionRadius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#475569';
        ctx.fillRect(-10, -4, 20, 18);
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, 4);
        ctx.lineTo(0, -34);
        ctx.stroke();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(0, -36, 6 + Math.sin(this.time * 8) * 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hit flash
      if (s.flashTimer > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.arc(0, 0, s.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Health bar if damaged
      if (s.hp < s.maxHp) {
        const pct = Math.max(0, s.hp / s.maxHp);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(-24, -44, 48, 7);
        ctx.fillStyle = pct > 0.5 ? '#4ade80' : pct > 0.25 ? '#facc15' : '#ef4444';
        ctx.fillRect(-23, -43, 46 * pct, 5);
      }

      ctx.restore();
    }
  }

  _drawHazards(ctx, sim) {
    for (const h of sim.hazards) {
      const pct = 1 - Math.max(0, h.fuse / h.maxFuse);
      ctx.save();
      ctx.translate(h.x, h.y);
      if (h.kind === 'debris') {
        ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
        ctx.beginPath();
        ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, h.radius * pct, 0, Math.PI * 2);
        ctx.stroke();
      } else if (h.kind === 'lightning') {
        ctx.fillStyle = 'rgba(168, 85, 247, 0.2)';
        ctx.beginPath();
        ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(0, 0, h.radius * pct, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawWaves(ctx, sim) {
    for (const w of sim.waves) {
      ctx.save();
      if (!w.active) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
        if (w.side === 'left') ctx.fillRect(0, 0, 48, WORLD_HEIGHT);
        if (w.side === 'right') ctx.fillRect(WORLD_WIDTH - 48, 0, 48, WORLD_HEIGHT);
        if (w.side === 'top') ctx.fillRect(0, 0, WORLD_WIDTH, 48);
        if (w.side === 'bottom') ctx.fillRect(0, WORLD_HEIGHT - 48, WORLD_WIDTH, 48);
      } else {
        const reach = 0.44 * w.progress;
        ctx.fillStyle = 'rgba(14, 165, 233, 0.46)';
        ctx.strokeStyle = 'rgba(240, 249, 255, 0.85)';
        ctx.lineWidth = 6;
        if (w.side === 'left') {
          const x = WORLD_WIDTH * reach;
          ctx.fillRect(0, 0, x, WORLD_HEIGHT);
          ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, WORLD_HEIGHT); ctx.stroke();
        } else if (w.side === 'right') {
          const x = WORLD_WIDTH * (1 - reach);
          ctx.fillRect(x, 0, WORLD_WIDTH - x, WORLD_HEIGHT);
          ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, WORLD_HEIGHT); ctx.stroke();
        } else if (w.side === 'top') {
          const y = WORLD_HEIGHT * reach;
          ctx.fillRect(0, 0, WORLD_WIDTH, y);
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WORLD_WIDTH, y); ctx.stroke();
        } else {
          const y = WORLD_HEIGHT * (1 - reach);
          ctx.fillRect(0, y, WORLD_WIDTH, WORLD_HEIGHT - y);
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WORLD_WIDTH, y); ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  _drawPlayer(ctx, sim) {
    const p = sim.player;
    ctx.save();
    ctx.translate(p.x, p.y);

    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.beginPath();
    ctx.ellipse(0, 14, 14, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Body
    ctx.fillStyle = p.inShelter ? '#fde047' : '#38bdf8';
    ctx.beginPath();
    ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Facing visor / hat accent
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(p.facingX * 7, p.facingY * 7, 4.5, 0, Math.PI * 2);
    ctx.fill();

    if (p.isGathering || p.actionAnimTimer > 0) {
      const swing = p.isGathering ? Math.sin(p.gatherSwingPhase) * 0.65 : 0;
      const baseAngle = Math.atan2(p.facingY, p.facingX) + swing;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 9, baseAngle - 0.55, baseAngle + 0.55);
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawBolts(ctx, sim) {
    for (const part of sim.particles) {
      if (part.kind === 'chip') {
        ctx.save();
        ctx.globalAlpha = Math.max(0, part.life / part.maxLife);
        ctx.fillStyle = part.color;
        ctx.beginPath();
        ctx.arc(part.x, part.y, part.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }
      if (part.kind !== 'bolt') continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, part.life / part.maxLife);
      ctx.strokeStyle = part.grounded ? '#38bdf8' : '#fef08a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      let cx = part.x + (Math.random() - 0.5) * 40;
      let cy = 0;
      ctx.moveTo(cx, cy);
      for (let seg = 1; seg <= 6; seg++) {
        cy = (part.y * seg) / 6;
        cx = part.x + (seg === 6 ? 0 : (Math.random() - 0.5) * 42);
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawWeatherOverlay(ctx, sim) {
    // Storm darkness tint
    if (sim.weather.darkness > 0.01) {
      ctx.fillStyle = sim.weather.isClimax
        ? `rgba(15, 23, 42, ${sim.weather.darkness * 0.72})`
        : `rgba(12, 24, 38, ${sim.weather.darkness * 0.62})`;
      ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    }

    // Rain & wind streaks
    const rainCount = Math.floor(this.rainDrops.length * Math.min(1, sim.weather.rain));
    if (rainCount > 0) {
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
      ctx.lineWidth = 1.5;
      const windOffset = sim.weather.windDirX * (16 + sim.weather.wind * 26);
      ctx.beginPath();
      for (let i = 0; i < rainCount; i++) {
        const d = this.rainDrops[i];
        d.x = (d.x + windOffset * 0.2 + WORLD_WIDTH) % WORLD_WIDTH;
        d.y = (d.y + d.speed * 0.016) % WORLD_HEIGHT;
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + windOffset * 0.35, d.y + d.len);
      }
      ctx.stroke();
    }

    // Lightning flash
    if (sim.weather.lightningFlash > 0.02) {
      ctx.fillStyle = `rgba(241, 245, 249, ${sim.weather.lightningFlash * 0.55})`;
      ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    }
  }

  _drawFloatingTexts(ctx, sim) {
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const ft of sim.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.fillStyle = '#0f172a';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  _drawEpicVictorySequence(ctx, sim, dt) {
    const t = Math.min(1, sim.victorySequenceTime / 2.4);
    ctx.save();

    // Golden sunbeams from top-right
    ctx.globalAlpha = t * 0.34;
    const sunGrad = ctx.createRadialGradient(WORLD_WIDTH - 120, 80, 20, WORLD_WIDTH - 120, 80, 700);
    sunGrad.addColorStop(0, '#fef08a');
    sunGrad.addColorStop(0.5, 'rgba(253, 224, 71, 0.25)');
    sunGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Rainbow arc over island
    const rainbowColors = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#38bdf8', '#818cf8'];
    ctx.globalAlpha = t * 0.42;
    ctx.lineWidth = 7;
    rainbowColors.forEach((col, i) => {
      ctx.strokeStyle = col;
      ctx.beginPath();
      ctx.arc(sim.centerX, sim.centerY + 110, 320 - i * 8, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    });

    // Celebratory sparkles
    ctx.globalAlpha = t * 0.92;
    for (const c of this.confetti) {
      c.y = (c.y + c.vy * dt) % WORLD_HEIGHT;
      c.x += Math.sin(this.time * 2 + c.phase) * 28 * dt;
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

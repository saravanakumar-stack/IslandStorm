import test from 'node:test';
import assert from 'node:assert/strict';

import { GameSimulation } from '../src/simulation.js';
import { SaveManager, createMemoryStorage } from '../src/storage.js';

/**
 * Autonomous survivor bot that plays a level strictly from startingInventory
 * without injecting any extra resources: walks to island nodes, gathers,
 * builds required structures, repairs storm damage, and manages vitals.
 */
function runAutonomousPlaythrough(levelId, buildPlan, seed) {
  const sim = new GameSimulation(levelId, { seed });
  let stepCount = 0;

  while (sim.status === 'playing' && stepCount < 2400) {
    stepCount += 1;

    // 1. Vital management
    if (sim.player.hunger < 52 && sim.inventory.food > 0) sim.consumeFood();
    if (sim.player.thirst < 52 && sim.inventory.water > 0) sim.consumeWater();

    // 2. Execute next pending build step if affordable
    for (const step of buildPlan) {
      if (step.done(sim)) continue;
      if (sim.canBuild(step.type).ok) {
        const res = sim.buildStructure(step.type, step.x ?? null, step.y ?? null);
        if (res.ok) break;
      }
      break;
    }

    // 3. Repair damaged structures when nearby & carrying spare wood
    if (
      sim.allNonTimeObjectivesDone() &&
      sim.inventory.wood > 0 &&
      sim.structures.some((s) => s.hp < s.maxHp * 0.6)
    ) {
      sim.repairNearest();
    } else if (
      sim.levelId === 2 &&
      sim.stats.repairs === 0 &&
      sim.inventory.wood > 0 &&
      sim.structures.some((s) => s.hp < s.maxHp - 5)
    ) {
      sim.repairNearest();
    }

    // 4. Determine what resource to gather next
    let wantedType = null;
    if (sim.player.hunger < 45 && sim.inventory.food === 0) wantedType = 'food';
    else if (sim.player.thirst < 45 && sim.inventory.water === 0) wantedType = 'water';
    else if (!sim.allNonTimeObjectivesDone()) {
      const pending = buildPlan.find((s) => !s.done(sim));
      if (pending) {
        if (sim.inventory.wood < (pending.needWood || 0)) wantedType = 'wood';
        else if (sim.inventory.stone < (pending.needStone || 0)) wantedType = 'stone';
      }
      if (!wantedType && sim.levelId === 1) {
        if (sim.stats.collected.wood < 4) wantedType = 'wood';
        else if (sim.stats.collected.stone < 2) wantedType = 'stone';
        else if (sim.stats.collected.food < 2) wantedType = 'food';
        else if (sim.stats.collected.water < 2) wantedType = 'water';
      }
      if (!wantedType && sim.levelId === 2 && sim.stats.repairs === 0 && sim.inventory.wood < 1) {
        wantedType = 'wood';
      }
    } else if (sim.inventory.wood < 3 && !sim.weather.isClimax) {
      wantedType = 'wood';
    }

    // 5. Move toward wanted resource node or return to shelter safety
    let target = null;
    if (wantedType) {
      let bestDist = Infinity;
      for (const node of sim.resources) {
        if (!node.available || node.type !== wantedType) continue;
        const d = Math.hypot(node.x - sim.player.x, node.y - sim.player.y);
        if (d < bestDist) {
          bestDist = d;
          target = node;
        }
      }
    }

    if (target) {
      const dx = target.x - sim.player.x;
      const dy = target.y - sim.player.y;
      const d = Math.hypot(dx, dy);
      if (d <= 48) {
        sim.step(0.1, { gather: true });
      } else {
        sim.step(0.1, { moveX: dx / d, moveY: dy / d });
      }
    } else {
      const shelter = sim.getShelter();
      if (shelter) {
        const dx = shelter.x - sim.player.x;
        const dy = shelter.y - sim.player.y;
        const d = Math.hypot(dx, dy);
        sim.step(0.1, d > 18 ? { moveX: dx / d, moveY: dy / d } : {});
      } else {
        sim.step(0.1, { moveX: 0.4, moveY: 0 });
      }
    }
  }

  return sim;
}

test('Phase 4: Level 1 autonomous end-to-end playthrough with tutorial & unlock progression', () => {
  const save = new SaveManager(createMemoryStorage());
  assert.equal(save.isLevelUnlocked(1), true);
  assert.equal(save.isLevelUnlocked(2), false);

  const sim = runAutonomousPlaythrough(
    1,
    [
      { type: 'shelter', needWood: 4, needStone: 1, done: (s) => Boolean(s.getShelter()) }
    ],
    1001
  );

  assert.equal(sim.status, 'victory');
  assert.ok(sim.getObjectivesStatus().every((o) => o.done));

  const res = save.recordVictory(1, sim.getSummaryStats());
  assert.equal(res.nextLevel, 2);
  assert.equal(save.isLevelUnlocked(2), true);
  assert.equal(save.isLevelUnlocked(3), false);
});

test('Phase 4: Level 2 autonomous end-to-end playthrough with breakwater, barricades, repair & unlock', () => {
  const save = new SaveManager(createMemoryStorage());
  save.recordVictory(1, { elapsedTime: 75, healthRemaining: 90, shelterIntegrity: 100 });
  assert.equal(save.isLevelUnlocked(2), true);

  const sim = runAutonomousPlaythrough(
    2,
    [
      { type: 'shelter', needWood: 4, needStone: 1, done: (s) => Boolean(s.getShelter()) },
      { type: 'shelter', needWood: 4, needStone: 3, done: (s) => Boolean(s.getShelter()?.upgraded) },
      { type: 'barricade', needWood: 3, needStone: 1, x: 540, y: 380, done: (s) => s.getStructureCount('barricade') >= 1 },
      { type: 'barricade', needWood: 3, needStone: 1, x: 660, y: 380, done: (s) => s.getStructureCount('barricade') >= 2 },
      { type: 'breakwater', needWood: 3, needStone: 3, x: 600, y: 500, done: (s) => s.getStructureCount('breakwater') >= 1 }
    ],
    2002
  );

  assert.equal(sim.status, 'victory');
  assert.ok(sim.getObjectivesStatus().every((o) => o.done));
  assert.ok(sim.stats.repairs >= 1);

  const res = save.recordVictory(2, sim.getSummaryStats());
  assert.equal(res.nextLevel, 3);
  assert.equal(save.isLevelUnlocked(3), true);
});

test('Phase 4: Level 3 autonomous end-to-end playthrough with scarce resources & Epic Victory', () => {
  const save = new SaveManager(createMemoryStorage());
  save.recordVictory(1, { elapsedTime: 75, healthRemaining: 90, shelterIntegrity: 100 });
  save.recordVictory(2, { elapsedTime: 105, healthRemaining: 80, shelterIntegrity: 85 });
  assert.equal(save.isLevelUnlocked(3), true);

  const sim = runAutonomousPlaythrough(
    3,
    [
      { type: 'shelter', needWood: 4, needStone: 1, done: (s) => Boolean(s.getShelter()) },
      { type: 'shelter', needWood: 4, needStone: 3, done: (s) => Boolean(s.getShelter()?.upgraded) },
      { type: 'lightning_rod', needWood: 3, needStone: 3, x: 600, y: 340, done: (s) => s.getStructureCount('lightning_rod') >= 1 },
      { type: 'barricade', needWood: 3, needStone: 1, x: 540, y: 380, done: (s) => s.getStructureCount('barricade') >= 1 },
      { type: 'barricade', needWood: 3, needStone: 1, x: 660, y: 380, done: (s) => s.getStructureCount('barricade') >= 2 },
      { type: 'breakwater', needWood: 3, needStone: 3, x: 420, y: 380, done: (s) => s.getStructureCount('breakwater') >= 1 },
      { type: 'breakwater', needWood: 3, needStone: 3, x: 780, y: 380, done: (s) => s.getStructureCount('breakwater') >= 2 }
    ],
    3003
  );

  assert.equal(sim.status, 'victory');
  assert.ok(sim.getObjectivesStatus().every((o) => o.done));

  const res = save.recordVictory(3, sim.getSummaryStats());
  assert.equal(res.campaignCompleted, true);
  assert.equal(res.nextLevel, null);
});

test('Phase 4: anti-softlock safeguard boosts respawn and delivers emergency supplies', () => {
  const sim = new GameSimulation(3, { seed: 4004 });
  // Deplete all wood nodes late in level while objectives remain incomplete
  for (const r of sim.resources) {
    if (r.type === 'wood') {
      r.available = false;
      r.respawnTimer = 20;
    }
  }
  sim.elapsed = sim.config.durationSeconds * 0.8;
  sim.step(0.1, {});

  const hasWoodFlotsam = sim.resources.some((r) => r.isFlotsam && r.type === 'wood');
  assert.equal(hasWoodFlotsam, true);
});

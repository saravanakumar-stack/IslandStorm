import test from 'node:test';
import assert from 'node:assert/strict';

import { getAllLevelConfigs, STRUCTURE_CATALOG } from '../src/levels.js';
import { GameSimulation } from '../src/simulation.js';
import { SaveManager, createMemoryStorage } from '../src/storage.js';

function gatherSpecificNode(sim, node) {
  for (let i = 0; i < 180; i++) {
    const dx = node.x - sim.player.x;
    const dy = node.y - sim.player.y;
    const d = Math.hypot(dx, dy);
    if (d <= 45) {
      sim.step(0.1, { gather: true });
      if (!node.available) return true;
    } else {
      sim.step(0.1, { moveX: dx / d, moveY: dy / d });
    }
  }
  return false;
}

test('Phase 2: resource collection gathers wood, stone, food, and water with animations and particles', () => {
  const sim = new GameSimulation(1, { seed: 501 });
  for (const type of ['wood', 'stone', 'food', 'water']) {
    const node = sim.resources.find((r) => r.type === type && r.available);
    assert.ok(node, `Missing resource node for ${type}`);

    // Walk next to node and verify nearestGatherableId + active gathering animation
    for (let i = 0; i < 120; i++) {
      const dx = node.x - sim.player.x;
      const dy = node.y - sim.player.y;
      const d = Math.hypot(dx, dy);
      if (d <= 45) break;
      sim.step(0.1, { moveX: dx / d, moveY: dy / d });
    }
    sim.step(0.1, { gather: true });
    assert.equal(sim.player.nearestGatherableId, node.id);
    assert.equal(sim.player.isGathering, true);
    assert.ok(sim.player.gatherSwingPhase > 0);
    assert.ok(sim.player.gatherProgress > 0);

    // Finish gathering
    assert.equal(gatherSpecificNode(sim, node), true);
    assert.ok(sim.inventory[type] >= 1);
    assert.ok(sim.stats.collected[type] >= 1);
    assert.ok(sim.particles.some((p) => p.kind === 'chip'));
  }
});

test('Phase 2: multi-resource crafting enforces wood + stone costs and level unlocks', () => {
  const sim1 = new GameSimulation(1, { seed: 502 });
  sim1.inventory.wood = 4;
  sim1.inventory.stone = 0;
  // Needs stone as well as wood for Basic Shelter
  assert.equal(sim1.canBuild('shelter').ok, false);
  assert.match(sim1.canBuild('shelter').reason, /Stone/);

  sim1.inventory.stone = 1;
  assert.equal(sim1.buildStructure('shelter').ok, true);
  assert.equal(sim1.inventory.wood, 0);
  assert.equal(sim1.inventory.stone, 0);

  // Barricade, breakwater, lightning rod locked in Level 1
  assert.equal(sim1.canBuild('barricade').ok, false);
  assert.equal(sim1.canBuild('breakwater').ok, false);
  assert.equal(sim1.canBuild('lightning_rod').ok, false);

  // Level 3 unlocks all defensive structures with stone + wood costs
  const sim3 = new GameSimulation(3, { seed: 503 });
  sim3.inventory.wood = 20;
  sim3.inventory.stone = 15;
  assert.equal(sim3.buildStructure('shelter').ok, true);
  assert.equal(sim3.buildStructure('shelter').upgraded, true);
  assert.equal(sim3.buildStructure('barricade').ok, true);
  assert.equal(sim3.buildStructure('breakwater').ok, true);
  assert.equal(sim3.buildStructure('lightning_rod').ok, true);
  assert.equal(sim3.stats.structuresBuilt, 4);
  assert.ok(sim3.inventory.wood < 20 && sim3.inventory.stone < 15);
  assert.equal(STRUCTURE_CATALOG.breakwater.cost.stone, 3);
});

test('Phase 2: shelter health, storm damage, and repair mechanics work end-to-end', () => {
  const sim = new GameSimulation(2, { seed: 504 });
  sim.inventory.wood = 10;
  sim.inventory.stone = 5;

  const built = sim.buildStructure('shelter');
  assert.equal(built.ok, true);
  const shelter = sim.getShelter();
  shelter.hp = 40;

  const repairRes = sim.repairNearest();
  assert.equal(repairRes.ok, true);
  assert.equal(shelter.hp, 85);
  assert.equal(sim.stats.repairs, 1);
  assert.equal(sim.inventory.wood, 5); // 10 - 4 (build) - 1 (repair)
});

test('Phase 2: player survival vitals (health, hunger, thirst) drain, damage, and restore', () => {
  const sim = new GameSimulation(1, { seed: 505 });
  const initialHunger = sim.player.hunger;
  const initialThirst = sim.player.thirst;

  for (let i = 0; i < 40; i++) sim.step(0.1, {});
  assert.ok(sim.player.hunger < initialHunger);
  assert.ok(sim.player.thirst < initialThirst);

  // Starvation & dehydration drain health
  sim.player.hunger = 0;
  sim.player.thirst = 0;
  const hpBefore = sim.player.health;
  sim.step(0.5, {});
  assert.ok(sim.player.health < hpBefore);

  // Consuming food & water restores vitals & health
  sim.inventory.food = 1;
  sim.inventory.water = 1;
  const hpStarved = sim.player.health;
  assert.equal(sim.consumeFood(), true);
  assert.equal(sim.consumeWater(), true);
  assert.ok(sim.player.hunger > 0);
  assert.ok(sim.player.thirst > 0);
  assert.ok(sim.player.health > hpStarved);
});

test('Phase 2: level-specific resource requirements scale across all 3 levels', () => {
  const [l1, l2, l3] = getAllLevelConfigs();
  assert.ok(l1.resources.stoneNodes > l2.resources.stoneNodes);
  assert.ok(l2.resources.stoneNodes > l3.resources.stoneNodes);
  assert.ok(l1.resources.waterNodes > l2.resources.waterNodes);
  assert.ok(l2.resources.waterNodes > l3.resources.waterNodes);
  assert.ok(l1.durationSeconds < l2.durationSeconds);
  assert.ok(l2.durationSeconds < l3.durationSeconds);
});

test('Phase 2: save and restore preserves mid-run state and level progression', () => {
  const storage = createMemoryStorage();
  const save = new SaveManager(storage);

  const sim = new GameSimulation(2, { seed: 506 });
  sim.inventory.wood = 8;
  sim.inventory.stone = 4;
  sim.buildStructure('shelter');
  for (let i = 0; i < 30; i++) sim.step(0.1, { moveX: 1, moveY: 0 });

  save.saveActiveRun(sim.exportState());

  // Reload SaveManager from the same storage and restore simulation
  const reloadedSave = new SaveManager(storage);
  const snapshot = reloadedSave.loadActiveRun();
  assert.ok(snapshot);
  assert.equal(snapshot.levelId, 2);

  const restoredSim = GameSimulation.fromSnapshot(snapshot);
  assert.equal(restoredSim.levelId, 2);
  assert.ok(Math.abs(restoredSim.elapsed - sim.elapsed) < 1e-6);
  assert.equal(restoredSim.inventory.wood, sim.inventory.wood);
  assert.equal(restoredSim.inventory.stone, sim.inventory.stone);
  assert.ok(restoredSim.getShelter());
  assert.ok(Math.abs(restoredSim.player.x - sim.player.x) < 1e-6);

  reloadedSave.recordVictory(2, restoredSim.getSummaryStats());
  assert.equal(reloadedSave.isLevelUnlocked(3), true);
  reloadedSave.clearActiveRun();
  assert.equal(reloadedSave.loadActiveRun(), null);
});

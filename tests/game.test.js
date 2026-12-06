import test from 'node:test';
import assert from 'node:assert/strict';

import { getAllLevelConfigs, getLevelConfig } from '../src/levels.js';
import { GameSimulation } from '../src/simulation.js';
import { SaveManager, createMemoryStorage, computeStars } from '../src/storage.js';

function moveAndGatherNode(sim, node) {
  for (let i = 0; i < 180; i++) {
    const dx = node.x - sim.player.x;
    const dy = node.y - sim.player.y;
    const d = Math.hypot(dx, dy);
    if (d <= 45) {
      sim.step(0.1, { moveX: 0, moveY: 0, gather: true });
      if (!node.available || !sim.resources.includes(node)) return true;
    } else {
      sim.step(0.1, { moveX: dx / d, moveY: dy / d, gather: false });
    }
  }
  return false;
}

test('progressive difficulty configuration across levels 1, 2, 3', () => {
  const levels = getAllLevelConfigs();
  assert.equal(levels.length, 3);

  const [l1, l2, l3] = levels;
  assert.equal(l1.difficulty, 'EASY');
  assert.equal(l2.difficulty, 'MEDIUM');
  assert.equal(l3.difficulty, 'HARD');

  // Increasing weather severity & vital drain
  assert.ok(l1.weather.peakWind < l2.weather.peakWind);
  assert.ok(l2.weather.peakWind < l3.weather.peakWind);
  assert.ok(l1.hungerDrainPerSec < l2.hungerDrainPerSec);
  assert.ok(l2.hungerDrainPerSec < l3.hungerDrainPerSec);

  // Increasing resource scarcity
  assert.ok(l1.resources.woodNodes > l2.resources.woodNodes);
  assert.ok(l2.resources.woodNodes > l3.resources.woodNodes);

  // Progressive defensive structure unlocks
  assert.deepEqual(l1.allowedStructures, ['shelter']);
  assert.deepEqual(l2.allowedStructures, ['shelter', 'barricade', 'breakwater']);
  assert.deepEqual(l3.allowedStructures, ['shelter', 'barricade', 'breakwater', 'lightning_rod']);
});

test('Level 1 (Island Survival) independent playthrough and victory', () => {
  const sim = new GameSimulation(1, { seed: 101 });
  assert.equal(sim.levelId, 1);
  assert.equal(sim.status, 'playing');

  // Barricades locked in Level 1
  assert.equal(sim.canBuild('barricade').ok, false);

  // Gather wood, stones, food, and water
  for (const type of ['wood', 'wood', 'stone', 'stone', 'food', 'water']) {
    const node = sim.resources.find((r) => r.type === type && r.available);
    assert.ok(node, `Expected available ${type} node`);
    assert.equal(moveAndGatherNode(sim, node), true);
  }

  assert.ok(sim.stats.collected.wood >= 4);
  assert.ok(sim.stats.collected.stone >= 2);
  assert.ok(sim.stats.collected.food >= 2);
  assert.ok(sim.stats.collected.water >= 2);

  // Build basic shelter
  const built = sim.buildStructure('shelter');
  assert.equal(built.ok, true);
  assert.ok(sim.getShelter());

  // Move to shelter and survive the remaining duration
  for (let i = 0; i < 800 && sim.status === 'playing'; i++) {
    const shelter = sim.getShelter();
    const dx = shelter.x - sim.player.x;
    const dy = shelter.y - sim.player.y;
    const d = Math.hypot(dx, dy);
    sim.step(0.1, d > 10 ? { moveX: dx / d, moveY: dy / d } : {});
    if (sim.player.hunger < 45 && sim.inventory.food > 0) sim.consumeFood();
    if (sim.player.thirst < 45 && sim.inventory.water > 0) sim.consumeWater();
  }

  assert.equal(sim.status, 'victory');
  assert.ok(sim.getObjectivesStatus().every((o) => o.done));
});

test('Level 2 (Storm Approaching) shelter damage, barricades, repair, and victory', () => {
  const sim = new GameSimulation(2, { seed: 202 });
  assert.equal(sim.levelId, 2);

  // Grant wood & stone budget matching island nodes + flotsam
  sim.inventory.wood = 24;
  sim.inventory.stone = 10;
  sim.inventory.food = 5;
  sim.inventory.water = 5;

  // Build and reinforce shelter + 2 wooden barricades + 1 sea breakwater
  assert.equal(sim.buildStructure('shelter').ok, true);
  assert.equal(sim.buildStructure('shelter').upgraded, true);
  assert.equal(sim.buildStructure('barricade', sim.centerX - 65, sim.centerY).ok, true);
  assert.equal(sim.buildStructure('barricade', sim.centerX + 65, sim.centerY).ok, true);
  assert.equal(sim.buildStructure('breakwater', sim.centerX, sim.centerY + 135).ok, true);

  // Simulate storm ticks so shelter takes storm damage, then repair
  for (let i = 0; i < 60; i++) {
    sim.step(0.1, {});
  }
  const shelter = sim.getShelter();
  assert.ok(shelter.hp < shelter.maxHp, 'Expected storm wear to damage shelter in Level 2');

  const repaired = sim.repairNearest();
  assert.equal(repaired.ok, true);
  assert.ok(sim.stats.repairs >= 1);

  // Survive until storm ends, keeping vitals & shelter repaired
  for (let i = 0; i < 1200 && sim.status === 'playing'; i++) {
    sim.step(0.1, {});
    if (sim.player.hunger < 45 && sim.inventory.food > 0) sim.consumeFood();
    if (sim.player.thirst < 45 && sim.inventory.water > 0) sim.consumeWater();
    if (sim.structures.some((s) => s.hp < s.maxHp * 0.55) && sim.inventory.wood > 0) {
      sim.repairNearest();
    }
  }

  assert.equal(sim.status, 'victory');
  assert.ok(sim.getObjectivesStatus().every((o) => o.done));
});

test('Level 3 (Ultimate Hurricane) lightning rod, breakwater, climax, and epic victory sequence', () => {
  const sim = new GameSimulation(3, { seed: 303 });
  assert.equal(sim.levelId, 3);

  sim.inventory.wood = 42;
  sim.inventory.stone = 20;
  sim.inventory.food = 8;
  sim.inventory.water = 8;

  // Build all defensive structures
  assert.equal(sim.buildStructure('shelter').ok, true);
  assert.equal(sim.buildStructure('shelter').upgraded, true);
  assert.equal(sim.buildStructure('barricade', sim.centerX - 60, sim.centerY).ok, true);
  assert.equal(sim.buildStructure('barricade', sim.centerX + 60, sim.centerY).ok, true);
  assert.equal(sim.buildStructure('breakwater', sim.centerX - 205, sim.centerY).ok, true);
  assert.equal(sim.buildStructure('breakwater', sim.centerX + 205, sim.centerY).ok, true);
  assert.equal(sim.buildStructure('lightning_rod', sim.centerX, sim.centerY - 40).ok, true);

  // Move player inside shelter on high ground
  const shelter = sim.getShelter();
  sim.player.x = shelter.x;
  sim.player.y = shelter.y;

  let sawClimax = false;
  let sawFlooding = false;

  for (let i = 0; i < 1500 && sim.status === 'playing'; i++) {
    sim.step(0.1, {});
    if (sim.weather.isClimax) sawClimax = true;
    if (sim.weather.floodRatio > 0.1) sawFlooding = true;
    if (sim.player.hunger < 45 && sim.inventory.food > 0) sim.consumeFood();
    if (sim.player.thirst < 45 && sim.inventory.water > 0) sim.consumeWater();
    if (sim.structures.some((s) => s.hp < s.maxHp * 0.55) && sim.inventory.wood > 0) {
      sim.repairNearest();
    }
  }

  assert.equal(sawClimax, true, 'Expected Final Hurricane Climax phase in Level 3');
  assert.equal(sawFlooding, true, 'Expected rising floodwater in Level 3');
  assert.ok(sim.stats.lightningGrounded >= 1, 'Expected Lightning Rod to ground strikes');
  assert.equal(sim.status, 'victory');

  // Step post-victory sequence to verify epic celebration timer & calming weather
  const rainBefore = sim.weather.rain;
  for (let i = 0; i < 20; i++) sim.step(0.1, {});
  assert.ok(sim.victorySequenceTime >= 1.9);
  assert.ok(sim.weather.rain < rainBefore);
});

test('defeat condition triggers when player health reaches 0', () => {
  const sim = new GameSimulation(1, { seed: 404 });
  sim.player.hunger = 0;
  sim.player.thirst = 0;
  sim.player.health = 2;

  for (let i = 0; i < 20 && sim.status === 'playing'; i++) {
    sim.step(0.1, {});
  }

  assert.equal(sim.status, 'defeat');
  assert.ok(sim.defeatReason.length > 0);
});

test('SaveManager handles progression, level unlocks, test mode, stars, and persistence', () => {
  const storage = createMemoryStorage();
  const save = new SaveManager(storage);

  assert.equal(save.isLevelUnlocked(1), true);
  assert.equal(save.isLevelUnlocked(2), false);
  assert.equal(save.isLevelUnlocked(3), false);

  // Independent test mode unlocks all levels
  save.setTestModeUnlockAll(true);
  assert.equal(save.isLevelUnlocked(2), true);
  assert.equal(save.isLevelUnlocked(3), true);

  save.setTestModeUnlockAll(false);
  assert.equal(save.isLevelUnlocked(2), false);

  // Victory progression unlocks next level and persists to storage
  const res1 = save.recordVictory(1, { elapsedTime: 76, healthRemaining: 85, shelterIntegrity: 100 });
  assert.equal(res1.stars, 3);
  assert.equal(res1.nextLevel, 2);
  assert.equal(save.isLevelUnlocked(2), true);
  assert.equal(save.isLevelUnlocked(3), false);

  const reloaded = new SaveManager(storage);
  assert.equal(reloaded.isLevelUnlocked(2), true);
  assert.equal(reloaded.data.levels[1].stars, 3);

  reloaded.recordVictory(2, { elapsedTime: 108, healthRemaining: 50, shelterIntegrity: 55 });
  assert.equal(reloaded.isLevelUnlocked(3), true);

  const res3 = reloaded.recordVictory(3, { elapsedTime: 138, healthRemaining: 75, shelterIntegrity: 80 });
  assert.equal(res3.nextLevel, null);
  assert.equal(res3.campaignCompleted, true);
  assert.equal(reloaded.getTotalStars(), 8);

  assert.equal(computeStars({ healthRemaining: 20, shelterIntegrity: 20 }), 1);

  reloaded.reset();
  assert.equal(reloaded.isLevelUnlocked(2), false);
  assert.equal(reloaded.getTotalStars(), 0);
});

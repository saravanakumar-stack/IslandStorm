import test from 'node:test';
import assert from 'node:assert/strict';

import { GameSimulation } from '../src/simulation.js';
import { CanvasRenderer } from '../src/renderer.js';
import {
  LEVEL_ATMOSPHERES,
  getLevelAtmosphere,
  coastFactor,
  createIslandDecor
} from '../src/render/environment.js';
import { createWeatherPools } from '../src/render/weather.js';

function createMockContext2D() {
  const noop = () => {};
  const grad = { addColorStop: noop };
  return {
    save: noop,
    restore: noop,
    setTransform: noop,
    clearRect: noop,
    translate: noop,
    rotate: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    arc: noop,
    ellipse: noop,
    roundRect: noop,
    fillRect: noop,
    strokeRect: noop,
    fill: noop,
    stroke: noop,
    fillText: noop,
    drawImage: noop,
    setLineDash: noop,
    createRadialGradient: () => grad,
    globalAlpha: 1,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    font: '12px sans-serif',
    textAlign: 'left'
  };
}

function createMockCanvas(width = 1200, height = 760) {
  const ctx = createMockContext2D();
  return {
    width,
    height,
    clientWidth: width,
    clientHeight: height,
    getContext: () => ctx,
    getBoundingClientRect: () => ({ left: 0, top: 0, width, height })
  };
}

test('Phase 3: distinct visual atmospheres exist for all 3 levels and victory state', () => {
  const s1 = new GameSimulation(1);
  const s2 = new GameSimulation(2);
  const s3 = new GameSimulation(3);

  const a1 = getLevelAtmosphere(s1);
  const a2 = getLevelAtmosphere(s2);
  const a3 = getLevelAtmosphere(s3);

  assert.notEqual(a1.oceanInner, a2.oceanInner);
  assert.notEqual(a2.oceanInner, a3.oceanInner);
  assert.ok(a1.cloudAlpha < a2.cloudAlpha);
  assert.ok(a2.cloudAlpha < a3.cloudAlpha);

  s3.status = 'victory';
  assert.deepEqual(getLevelAtmosphere(s3), LEVEL_ATMOSPHERES[1]);
});

test('Phase 3: organic coastline, decor, and pooled weather particles initialize cleanly', () => {
  const f1 = coastFactor(0);
  const f2 = coastFactor(1.1);
  assert.ok(f1 > 0.9 && f1 < 1.1);
  assert.notEqual(f1, f2);

  const sim = new GameSimulation(1);
  const decor = createIslandDecor(sim);
  assert.equal(decor.tufts.length, 42);
  assert.equal(decor.pebbles.length, 28);

  const pools = createWeatherPools();
  assert.equal(pools.rainDrops.length, 240);
  assert.equal(pools.splashes.length, 28);
  assert.equal(pools.leaves.length, 30);
  assert.equal(pools.clouds.length, 7);
  assert.equal(pools.confetti.length, 75);
});

test('Phase 3: player walkPhase and buildAnimTimer animate during movement and construction', () => {
  const sim = new GameSimulation(2, { seed: 901 });
  sim.inventory.wood = 12;
  sim.inventory.stone = 6;

  assert.equal(sim.player.walkPhase, 0);
  sim.step(0.1, { moveX: 1, moveY: 0 });
  assert.ok(sim.player.walkPhase > 0);

  const built = sim.buildStructure('shelter');
  assert.equal(built.ok, true);
  assert.ok(sim.player.buildAnimTimer > 0);

  const shelter = sim.getShelter();
  shelter.hp -= 20;
  sim.repairNearest();
  assert.ok(sim.player.buildAnimTimer > 0);
});

test('Phase 3: CanvasRenderer renders all 3 levels, structures, lightning, and victory cleanly', () => {
  const canvas = createMockCanvas(960, 608);
  const renderer = new CanvasRenderer(canvas);

  const world = renderer.viewportToWorld(480, 304);
  assert.ok(Math.abs(world.x - 600) < 1e-6);
  assert.ok(Math.abs(world.y - 380) < 1e-6);

  for (const levelId of [1, 2, 3]) {
    const sim = new GameSimulation(levelId, { seed: levelId * 111 });
    sim.inventory.wood = 25;
    sim.inventory.stone = 15;
    sim.buildStructure('shelter');
    if (levelId >= 2) sim.buildStructure('barricade');
    if (levelId === 3) {
      sim.buildStructure('breakwater');
      sim.buildStructure('lightning_rod');
      sim.particles.push({ kind: 'bolt', x: 600, y: 360, life: 0.2, maxLife: 0.3, grounded: true });
      sim.weather.lightningFlash = 0.8;
    }

    const start = performance.now();
    for (let f = 0; f < 30; f++) {
      sim.step(0.016, { moveX: 0.5, moveY: 0.2 });
      renderer.render(sim, 0.016);
    }
    const elapsedMs = performance.now() - start;
    assert.ok(elapsedMs < 500, `Render loop took too long for level ${levelId}: ${elapsedMs}ms`);
  }

  // Test Level 3 Epic Victory render path
  const s3 = new GameSimulation(3);
  s3.status = 'victory';
  s3.victorySequenceTime = 1.5;
  renderer.render(s3, 0.016);
});

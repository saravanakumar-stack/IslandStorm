import test from 'node:test';
import assert from 'node:assert/strict';

import { GameSimulation } from '../src/simulation.js';
import { AudioManager } from '../src/audio.js';
import { SaveManager, createMemoryStorage } from '../src/storage.js';
import { CanvasRenderer } from '../src/renderer.js';

function createMockCanvas(width = 1200, height = 760) {
  const noop = () => {};
  const grad = { addColorStop: noop };
  const ctx = {
    save: noop,
    restore: noop,
    setTransform: noop,
    clearRect: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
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
  return {
    width,
    height,
    clientWidth: width,
    clientHeight: height,
    getContext: () => ctx,
    getBoundingClientRect: () => ({ left: 0, top: 0, width, height })
  };
}

test('Phase 5: structure placement previews validate affordability and shelter upgrade', () => {
  const sim = new GameSimulation(2, { seed: 601 });
  sim.inventory.wood = 2;
  sim.inventory.stone = 0;

  const invalidPreview = sim.getPlacementPreview('shelter');
  assert.equal(invalidPreview.valid, false);
  assert.match(invalidPreview.reason, /Need/);

  const failBuild = sim.buildStructure('shelter');
  assert.equal(failBuild.ok, false);
  assert.ok(sim.alerts.some((a) => a.severity === 'warning'));

  sim.inventory.wood = 10;
  sim.inventory.stone = 6;
  const validPreview = sim.getPlacementPreview('shelter');
  assert.equal(validPreview.valid, true);
  assert.equal(validPreview.isUpgrade, false);

  assert.equal(sim.buildStructure('shelter').ok, true);
  const upgradePreview = sim.getPlacementPreview('shelter');
  assert.equal(upgradePreview.isUpgrade, true);
  assert.equal(upgradePreview.valid, true);
});

test('Phase 5: structure damage emits flash, impact chips, and floating damage text', () => {
  const sim = new GameSimulation(2, { seed: 602 });
  sim.inventory.wood = 10;
  sim.inventory.stone = 5;
  sim.buildStructure('shelter');
  const shelter = sim.getShelter();

  sim._damageStructure(shelter, 15, 'flying debris');
  assert.ok(shelter.flashTimer > 0);
  assert.ok(sim.particles.some((p) => p.kind === 'chip'));
  assert.ok(sim.floatingTexts.some((ft) => ft.text.includes('-15 HP')));
});

test('Phase 5: AudioManager supports level music, SFX, mute, volume, and SaveManager persistence', () => {
  const storage = createMemoryStorage();
  const save = new SaveManager(storage);
  assert.equal(save.data.volume, 0.7);
  save.setVolume(0.35);
  save.setMuted(true);

  const reloaded = new SaveManager(storage);
  assert.equal(reloaded.data.volume, 0.35);
  assert.equal(reloaded.data.muted, true);

  const audio = new AudioManager(reloaded.data.muted, reloaded.data.volume);
  assert.equal(audio.muted, true);
  assert.equal(audio.volume, 0.35);

  audio.setVolume(0.85);
  audio.setMuted(false);
  assert.equal(audio.volume, 0.85);
  assert.equal(audio.muted, false);

  // Verify all procedural music & SFX methods execute safely without AudioContext in Node
  audio.startMusic(1);
  assert.equal(audio.musicLevel, 1);
  audio.setMusicPaused(true);
  assert.equal(audio.musicPaused, true);
  audio.startMusic(2);
  assert.equal(audio.musicLevel, 2);
  audio.startMusic(3);
  assert.equal(audio.musicLevel, 3);
  audio.stopMusic();
  assert.equal(audio.musicLevel, null);

  for (const res of ['wood', 'stone', 'food', 'water']) audio.playGather(res);
  audio.playConsume('food');
  audio.playConsume('water');
  audio.playBuild(false);
  audio.playBuild(true);
  audio.playRepair();
  audio.playDamage();
  audio.playThunder();
  audio.playWave();
  audio.playDefeat();
  audio.playLevelComplete();
  audio.playEpicVictory();
});

test('Phase 5: CanvasRenderer renders wind gusts, hazard warnings, damaged structures, and build previews', () => {
  const renderer = new CanvasRenderer(createMockCanvas(1200, 760));
  const sim = new GameSimulation(3, { seed: 603 });
  sim.inventory.wood = 20;
  sim.inventory.stone = 15;
  sim.buildStructure('shelter');
  sim.getShelter().hp = 30; // triggers cracks & smoke wisps
  sim.weather.gustActive = true;
  sim.weather.wind = 1.1;
  sim.weather.rain = 0.95;
  sim.weather.floodRatio = 0.25;
  sim.hazards.push({ id: 'h1', kind: 'debris', x: 500, y: 360, radius: 36, fuse: 0.7, maxFuse: 1.45 });
  sim.hazards.push({ id: 'h2', kind: 'lightning', x: 640, y: 340, radius: 48, fuse: 0.8, maxFuse: 1.65 });
  sim.waves.push({ id: 'w1', side: 'left', telegraph: 1.0, active: false, progress: 0, hitPlayer: false, hitStructures: new Set() });
  sim.waves.push({ id: 'w2', side: 'right', telegraph: 0, active: true, progress: 0.5, hitPlayer: false, hitStructures: new Set() });

  renderer.render(sim, 0.016, { previewType: 'barricade', previewX: 540, previewY: 380 });
  renderer.render(sim, 0.016, { previewType: 'lightning_rod' });
  assert.ok(renderer.time > 0);
});

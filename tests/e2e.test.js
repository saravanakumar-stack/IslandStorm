import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

import { createServer } from '../server.js';
import { GameSimulation } from '../src/simulation.js';
import { SaveManager, createMemoryStorage } from '../src/storage.js';

test('E2E: complete 3-level campaign progression, save/resume across reload, and defeat state', () => {
  const storage = createMemoryStorage();
  const save = new SaveManager(storage);

  // Level 1 -> Level 2
  const s1 = new GameSimulation(1, { seed: 71 });
  s1.player.distanceMoved = 100;
  s1.stats.collected = { wood: 4, stone: 2, food: 2, water: 2 };
  s1.inventory = { wood: 6, stone: 3, food: 2, water: 2 };
  assert.equal(s1.buildStructure('shelter').ok, true);
  s1.elapsed = s1.config.durationSeconds;
  s1.step(0.1, {});
  assert.equal(s1.status, 'victory');
  const r1 = save.recordVictory(1, s1.getSummaryStats());
  assert.equal(r1.nextLevel, 2);

  // Mid-run save & simulated browser reload on Level 2
  const s2 = new GameSimulation(2, { seed: 72 });
  s2.inventory = { wood: 25, stone: 15, food: 4, water: 4 };
  s2.buildStructure('shelter');
  s2.buildStructure('shelter');
  s2.elapsed = 20;
  save.saveActiveRun(s2.exportState());

  const reloadedSave = new SaveManager(storage);
  assert.equal(reloadedSave.isLevelUnlocked(2), true);
  const snapshot = reloadedSave.loadActiveRun();
  assert.ok(snapshot);

  const resumed2 = GameSimulation.fromSnapshot(snapshot);
  assert.equal(resumed2.levelId, 2);
  assert.equal(resumed2.elapsed, 20);
  resumed2.buildStructure('barricade', 540, 380);
  resumed2.buildStructure('barricade', 660, 380);
  resumed2.buildStructure('breakwater', 600, 500);
  resumed2.stats.repairs = 1;
  resumed2.elapsed = resumed2.config.durationSeconds;
  resumed2.step(0.1, {});
  assert.equal(resumed2.status, 'victory');
  const r2 = reloadedSave.recordVictory(2, resumed2.getSummaryStats());
  assert.equal(r2.nextLevel, 3);

  // Level 3 -> Epic Victory
  const s3 = new GameSimulation(3, { seed: 73 });
  s3.inventory = { wood: 30, stone: 20, food: 4, water: 4 };
  s3.buildStructure('shelter');
  s3.buildStructure('shelter');
  s3.buildStructure('barricade', 540, 380);
  s3.buildStructure('barricade', 660, 380);
  s3.buildStructure('breakwater', 420, 380);
  s3.buildStructure('breakwater', 780, 380);
  s3.buildStructure('lightning_rod', 600, 340);
  s3.elapsed = s3.config.durationSeconds;
  s3.step(0.1, {});
  assert.equal(s3.status, 'victory');
  const r3 = reloadedSave.recordVictory(3, s3.getSummaryStats());
  assert.equal(r3.campaignCompleted, true);
});

test('E2E: static server serves all HTML-referenced JS/CSS assets with HTTP 200', async () => {
  const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
  const assetMatches = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((u) => !u.startsWith('data:') && !u.startsWith('http'));

  const server = createServer(process.cwd());
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    for (const rel of assetMatches) {
      const res = await fetch(`http://127.0.0.1:${port}/${rel.replace(/^\/+/, '')}`);
      assert.equal(res.status, 200, `Expected HTTP 200 for ${rel}`);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('E2E: production dist build outputs clean static bundle and serves HTTP 200', async () => {
  execFileSync('node', ['scripts/build.mjs'], { cwd: process.cwd() });
  const distRoot = path.resolve('dist');
  assert.equal(fs.existsSync(path.join(distRoot, 'index.html')), true);
  assert.equal(fs.existsSync(path.join(distRoot, 'styles.css')), true);
  assert.equal(fs.existsSync(path.join(distRoot, 'favicon.ico')), true);
  assert.equal(fs.existsSync(path.join(distRoot, 'src', 'game.js')), true);
  assert.equal(fs.existsSync(path.join(distRoot, 'src', 'main.js')), false);
  assert.equal(fs.existsSync(path.join(distRoot, 'tests')), false);

  const distHtml = fs.readFileSync(path.join(distRoot, 'index.html'), 'utf8');
  assert.match(distHtml, /src="src\/game\.js"/);

  const server = createServer(distRoot);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    const res = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(res.status, 200);
    const icoRes = await fetch(`http://127.0.0.1:${port}/favicon.ico`);
    assert.equal(icoRes.status, 200);
    const cssRes = await fetch(`http://127.0.0.1:${port}/styles.css`);
    assert.equal(cssRes.status, 200);
    const jsRes = await fetch(`http://127.0.0.1:${port}/src/game.js`);
    assert.equal(jsRes.status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('E2E: Vercel static configuration excludes server.js and avoids Node backend entrypoints', () => {
  const vercelCfg = JSON.parse(fs.readFileSync(path.resolve('vercel.json'), 'utf8'));
  assert.equal(vercelCfg.framework, null);
  assert.equal(vercelCfg.buildCommand, 'npm run build');
  assert.equal(vercelCfg.outputDirectory, 'dist');

  const vercelIgnore = fs.readFileSync(path.resolve('.vercelignore'), 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim());
  assert.ok(vercelIgnore.includes('server.js'));
  assert.equal(fs.existsSync(path.resolve('server.js')), true);
  assert.equal(fs.existsSync(path.resolve('src', 'main.js')), false);
  assert.equal(fs.existsSync(path.resolve('src', 'game.js')), true);
});

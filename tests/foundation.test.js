import test from 'node:test';
import assert from 'node:assert/strict';

import { InputController } from '../src/input.js';
import {
  circlesOverlap,
  resolveCirclePushOut,
  clampToEllipseBoundary,
  resolvePlayerObstacleCollisions
} from '../src/collision.js';
import { GameSimulation } from '../src/simulation.js';
import { createServer } from '../server.js';

test('InputController normalizes diagonal movement, handles actions, and resets on blur', () => {
  const actions = [];
  let prevented = false;
  const input = new InputController({
    window: null,
    isGameplayActive: () => true,
    onAction: (code) => actions.push(code)
  });

  input.handleKeyDown({ code: 'KeyD', repeat: false, preventDefault: () => { prevented = true; } });
  input.handleKeyDown({ code: 'KeyW', repeat: false });
  const diag = input.getMovementVector();
  assert.ok(Math.abs(Math.hypot(diag.moveX, diag.moveY) - 1) < 1e-6);
  assert.ok(diag.moveX > 0 && diag.moveY < 0);

  input.handleKeyDown({ code: 'Space', repeat: false, preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(input.isGatherHeld(), true);

  input.handleKeyDown({ code: 'Digit1', repeat: false });
  input.handleKeyDown({ code: 'Digit1', repeat: true });
  assert.deepEqual(actions, ['KeyD', 'KeyW', 'Space', 'Digit1']);

  input.reset();
  assert.deepEqual(input.getMovementVector(), { moveX: 0, moveY: 0 });
  assert.equal(input.isGatherHeld(), false);
});

test('collision helpers detect overlaps, push out circles, and clamp to island ellipse', () => {
  assert.equal(circlesOverlap(0, 0, 10, 15, 0, 10), true);
  assert.equal(circlesOverlap(0, 0, 10, 25, 0, 10), false);

  const pushed = resolveCirclePushOut(12, 0, 10, 0, 0, 10);
  assert.equal(pushed.collided, true);
  assert.ok(Math.abs(pushed.x - 20) < 1e-6);
  assert.ok(Math.abs(pushed.y) < 1e-6);

  const clamped = clampToEllipseBoundary(1200, 380, 600, 380, 465, 280, 0.98);
  assert.equal(clamped.clamped, true);
  assert.ok(Math.abs(clamped.x - (600 + 465 * 0.98)) < 1e-6);
});

test('GameSimulation applies smooth velocity interpolation and solid obstacle collision', () => {
  const sim = new GameSimulation(1, { seed: 777 });
  sim.inventory.wood = 10;
  sim.inventory.stone = 4;
  const built = sim.buildStructure('shelter');
  assert.equal(built.ok, true);

  // Smooth acceleration from rest: velocity starts below max speed and ramps up
  sim.step(0.05, { moveX: 1, moveY: 0 });
  const vEarly = sim.player.vx;
  assert.ok(vEarly > 0 && vEarly < sim.player.speed);

  for (let i = 0; i < 10; i++) sim.step(0.05, { moveX: 1, moveY: 0 });
  assert.ok(sim.player.vx > vEarly);

  // Solid collision against built shelter hearth
  const shelter = sim.getShelter();
  const res = resolvePlayerObstacleCollisions(
    { x: shelter.x + 5, y: shelter.y, radius: sim.player.radius },
    sim.structures,
    sim.resources
  );
  assert.ok(res.hits >= 1);
  assert.ok(Math.hypot(res.x - shelter.x, res.y - shelter.y) >= sim.player.radius + 18 - 1e-5);
});

test('server.js serves HTML, ES modules, CSS, and 404s cleanly', async () => {
  const server = createServer(process.cwd().replace(/\\/g, '/'));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const htmlRes = await fetch(`${base}/`);
    assert.equal(htmlRes.status, 200);
    assert.match(htmlRes.headers.get('content-type') || '', /text\/html/);

    const jsRes = await fetch(`${base}/src/collision.js`);
    assert.equal(jsRes.status, 200);
    assert.match(jsRes.headers.get('content-type') || '', /javascript/);

    const cssRes = await fetch(`${base}/styles.css`);
    assert.equal(cssRes.status, 200);
    assert.match(cssRes.headers.get('content-type') || '', /text\/css/);

    const missingRes = await fetch(`${base}/does-not-exist.js`);
    assert.equal(missingRes.status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

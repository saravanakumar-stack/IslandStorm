import { WORLD_WIDTH, WORLD_HEIGHT } from '../levels.js';

export const LEVEL_ATMOSPHERES = {
  1: {
    oceanInner: '#0ea5e9',
    oceanMid: '#0284c7',
    oceanOuter: '#0c4a6e',
    lagoon: 'rgba(45, 212, 191, 0.34)',
    wetSand: '#caa669',
    drySand: '#edd39c',
    grassOuter: '#35884f',
    grassInner: '#48a464',
    plateau: '#58b470',
    ambientTint: 'rgba(254, 240, 138, 0.06)',
    cloudAlpha: 0.42,
    cloudColor: '#f8fafc',
    shadowAlpha: 0.14
  },
  2: {
    oceanInner: '#0b698b',
    oceanMid: '#074e6d',
    oceanOuter: '#06283d',
    lagoon: 'rgba(20, 148, 140, 0.28)',
    wetSand: '#b2915b',
    drySand: '#d2b47c',
    grassOuter: '#2d6a45',
    grassInner: '#397c52',
    plateau: '#458b5d',
    ambientTint: 'rgba(51, 65, 85, 0.18)',
    cloudAlpha: 0.58,
    cloudColor: '#94a3b8',
    shadowAlpha: 0.2
  },
  3: {
    oceanInner: '#0a4362',
    oceanMid: '#072c46',
    oceanOuter: '#041424',
    lagoon: 'rgba(14, 116, 144, 0.26)',
    wetSand: '#987c52',
    drySand: '#b99c6d',
    grassOuter: '#22523a',
    grassInner: '#2b6346',
    plateau: '#347150',
    ambientTint: 'rgba(15, 23, 42, 0.28)',
    cloudAlpha: 0.72,
    cloudColor: '#475569',
    shadowAlpha: 0.26
  }
};

export function getLevelAtmosphere(sim) {
  if (sim.status === 'victory' && sim.levelId === 3) {
    return LEVEL_ATMOSPHERES[1];
  }
  return LEVEL_ATMOSPHERES[sim.levelId] || LEVEL_ATMOSPHERES[1];
}

export function coastFactor(angle) {
  return (
    1 +
    0.032 * Math.sin(angle * 5 + 0.4) +
    0.02 * Math.cos(angle * 8 - 0.7) +
    0.012 * Math.sin(angle * 13 + 1.1)
  );
}

export function traceOrganicIsland(ctx, cx, cy, rx, ry, steps = 72) {
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const f = coastFactor(a);
    const x = cx + Math.cos(a) * rx * f;
    const y = cy + Math.sin(a) * ry * f;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function createIslandDecor(sim) {
  // Deterministic coastal stones, shells, and swaying grass tufts
  const decor = { tufts: [], pebbles: [] };
  let seed = sim.levelId * 9187 + 17;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 42; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 0.22 + rnd() * 0.48;
    decor.tufts.push({
      x: sim.centerX + Math.cos(a) * sim.islandRx * r,
      y: sim.centerY + Math.sin(a) * sim.islandRy * r,
      scale: 0.75 + rnd() * 0.65,
      phase: rnd() * Math.PI * 2
    });
  }

  for (let i = 0; i < 28; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 0.76 + rnd() * 0.19;
    decor.pebbles.push({
      x: sim.centerX + Math.cos(a) * sim.islandRx * r,
      y: sim.centerY + Math.sin(a) * sim.islandRy * r,
      rx: 3 + rnd() * 4.5,
      ry: 2 + rnd() * 3,
      rot: rnd() * Math.PI,
      isShell: rnd() < 0.35
    });
  }
  return decor;
}

export function drawOceanAndSwells(ctx, sim, time, atmo) {
  const grad = ctx.createRadialGradient(sim.centerX, sim.centerY, 160, sim.centerX, sim.centerY, 760);
  grad.addColorStop(0, atmo.oceanInner);
  grad.addColorStop(0.55, atmo.oceanMid);
  grad.addColorStop(1, atmo.oceanOuter);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  // Parallax deep-sea wave bands
  const swellSpeed = 0.9 + sim.weather.wind * 1.4;
  ctx.save();
  ctx.lineWidth = 2;
  for (let row = 0; row < 10; row++) {
    const baseY = ((row * 86 + time * 10 * (0.4 + sim.weather.wind)) % (WORLD_HEIGHT + 60)) - 30;
    ctx.strokeStyle = row % 2 === 0 ? 'rgba(186, 230, 253, 0.11)' : 'rgba(125, 211, 252, 0.08)';
    ctx.beginPath();
    for (let x = 0; x <= WORLD_WIDTH; x += 40) {
      const y = baseY + Math.sin(x * 0.015 + time * swellSpeed + row) * (4 + sim.weather.wind * 5);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Concentric shoreline swell ripples
  for (let ring = 0; ring < 3; ring++) {
    const pulse = Math.sin(time * (1.4 + sim.weather.wind) + ring * 1.9) * 7;
    ctx.strokeStyle = `rgba(224, 242, 254, ${0.18 - ring * 0.04})`;
    ctx.lineWidth = 2.5 - ring * 0.5;
    traceOrganicIsland(
      ctx,
      sim.centerX,
      sim.centerY,
      sim.islandRx + 28 + ring * 38 + pulse,
      sim.islandRy + 22 + ring * 28 + pulse,
      56
    );
    ctx.stroke();
  }
  ctx.restore();
}

export function drawIslandTerrain(ctx, sim, time, atmo, decor, cacheState) {
  const shoreScale = sim.getEffectiveShoreRatio();

  // Coastal turquoise lagoon halo
  ctx.fillStyle = atmo.lagoon;
  traceOrganicIsland(ctx, sim.centerX, sim.centerY, sim.islandRx * shoreScale + 26, sim.islandRy * shoreScale + 20);
  ctx.fill();

  // Submerged shoal ring during flooding
  if (sim.weather.floodRatio > 0.01) {
    ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
    traceOrganicIsland(ctx, sim.centerX, sim.centerY, sim.islandRx + 8, sim.islandRy + 8);
    ctx.fill();
  }

  // Animated breaking surf foam along shoreline
  const foamPulse = 1 + Math.sin(time * (2.2 + sim.weather.wind)) * 0.012;
  ctx.strokeStyle = 'rgba(240, 249, 255, 0.62)';
  ctx.lineWidth = 5;
  traceOrganicIsland(
    ctx,
    sim.centerX,
    sim.centerY,
    sim.islandRx * shoreScale * foamPulse + 3,
    sim.islandRy * shoreScale * foamPulse + 3
  );
  ctx.stroke();

  // Static terrain layers cached per shore bucket for performance
  const bucket = Math.round(shoreScale * 50);
  const cacheKey = `${sim.levelId}_${bucket}_${sim.status === 'victory' ? 'v' : 'p'}`;
  if (typeof document !== 'undefined') {
    if (!cacheState.canvas || cacheState.key !== cacheKey) {
      if (!cacheState.canvas) {
        cacheState.canvas = document.createElement('canvas');
        cacheState.canvas.width = WORLD_WIDTH;
        cacheState.canvas.height = WORLD_HEIGHT;
      }
      const cctx = cacheState.canvas.getContext('2d');
      cctx.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
      _paintStaticIslandLayers(cctx, sim, atmo, decor, shoreScale);
      cacheState.key = cacheKey;
    }
    ctx.drawImage(cacheState.canvas, 0, 0);
  } else {
    _paintStaticIslandLayers(ctx, sim, atmo, decor, shoreScale);
  }

  // Swaying ambient grass tufts (animated with wind)
  const windBend = sim.weather.windDirX * (2 + sim.weather.wind * 7);
  ctx.strokeStyle = atmo.grassInner;
  ctx.lineWidth = 1.8;
  for (const t of decor.tufts) {
    if (sim.getIslandNormDist(t.x, t.y) > shoreScale * 0.78) continue;
    const sway = windBend + Math.sin(time * (2.8 + sim.weather.wind * 3) + t.phase) * (2 + sim.weather.wind * 3);
    ctx.beginPath();
    ctx.moveTo(t.x - 3 * t.scale, t.y);
    ctx.quadraticCurveTo(t.x - 2 + sway * 0.5, t.y - 6 * t.scale, t.x - 4 + sway, t.y - 10 * t.scale);
    ctx.moveTo(t.x + 2 * t.scale, t.y);
    ctx.quadraticCurveTo(t.x + 3 + sway * 0.5, t.y - 7 * t.scale, t.x + 4 + sway, t.y - 11 * t.scale);
    ctx.stroke();
  }

  // Mud puddles with reflective rim
  for (const p of sim.puddles) {
    const pGrad = ctx.createRadialGradient(p.x - 4, p.y - 3, 4, p.x, p.y, p.rx);
    pGrad.addColorStop(0, 'rgba(100, 116, 139, 0.72)');
    pGrad.addColorStop(1, 'rgba(51, 65, 85, 0.78)');
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function _paintStaticIslandLayers(ctx, sim, atmo, decor, shoreScale) {
  // Wet shoreline sand
  ctx.fillStyle = atmo.wetSand;
  traceOrganicIsland(ctx, sim.centerX, sim.centerY, sim.islandRx * shoreScale, sim.islandRy * shoreScale);
  ctx.fill();

  // Warm dry beach sand
  const dryScale = Math.max(0.48, shoreScale - 0.05);
  ctx.fillStyle = atmo.drySand;
  traceOrganicIsland(ctx, sim.centerX, sim.centerY, sim.islandRx * dryScale, sim.islandRy * dryScale);
  ctx.fill();

  // Coastal pebbles and shells on beach
  for (const p of decor.pebbles) {
    if (sim.getIslandNormDist(p.x, p.y) > shoreScale * 0.94) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.isShell ? 'rgba(255, 241, 242, 0.72)' : 'rgba(120, 113, 108, 0.55)';
    ctx.beginPath();
    ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Outer jungle grass ring
  const grassScale = Math.min(0.78, shoreScale * 0.84);
  ctx.fillStyle = atmo.grassOuter;
  traceOrganicIsland(ctx, sim.centerX, sim.centerY, sim.islandRx * grassScale, sim.islandRy * grassScale);
  ctx.fill();

  // Inner meadow gradient
  const meadowScale = Math.min(0.64, grassScale * 0.86);
  ctx.fillStyle = atmo.grassInner;
  traceOrganicIsland(ctx, sim.centerX, sim.centerY, sim.islandRx * meadowScale, sim.islandRy * meadowScale);
  ctx.fill();

  // Elevated plateau rim shadow + sunlit high ground
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  traceOrganicIsland(ctx, sim.centerX + 4, sim.centerY + 7, sim.highGroundRx + 4, sim.highGroundRy + 4, 48);
  ctx.fill();

  ctx.fillStyle = atmo.plateau;
  traceOrganicIsland(ctx, sim.centerX, sim.centerY, sim.highGroundRx, sim.highGroundRy, 48);
  ctx.fill();
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.34)';
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 6]);
  ctx.stroke();
  ctx.setLineDash([]);

  if (sim.levelId === 3) {
    ctx.fillStyle = 'rgba(254, 249, 195, 0.62)';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SAFE HIGH GROUND', sim.centerX, sim.centerY - sim.highGroundRy + 18);
  }
}

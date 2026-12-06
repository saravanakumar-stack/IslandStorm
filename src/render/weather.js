import { WORLD_WIDTH, WORLD_HEIGHT } from '../levels.js';

export function createWeatherPools() {
  const rainLayer0 = Array.from({ length: 110 }, () => ({
    x: Math.random() * WORLD_WIDTH,
    y: Math.random() * WORLD_HEIGHT,
    len: 9 + Math.random() * 8,
    speed: 440 + Math.random() * 180,
    layer: 0
  }));
  const rainLayer1 = Array.from({ length: 130 }, () => ({
    x: Math.random() * WORLD_WIDTH,
    y: Math.random() * WORLD_HEIGHT,
    len: 15 + Math.random() * 14,
    speed: 620 + Math.random() * 260,
    layer: 1
  }));
  return {
    rainLayer0,
    rainLayer1,
    rainDrops: [...rainLayer0, ...rainLayer1],
    splashes: Array.from({ length: 28 }, () => ({
      x: 200 + Math.random() * 800,
      y: 140 + Math.random() * 480,
      phase: Math.random(),
      rate: 1.8 + Math.random() * 1.4
    })),
    leaves: Array.from({ length: 30 }, () => ({
      x: Math.random() * WORLD_WIDTH,
      y: Math.random() * WORLD_HEIGHT,
      size: 3 + Math.random() * 3.5,
      rot: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 6,
      speedMult: 0.7 + Math.random() * 0.7,
      color: Math.random() < 0.7 ? '#4ade80' : '#fbbf24'
    })),
    clouds: Array.from({ length: 7 }, (_, i) => ({
      x: (i / 7) * WORLD_WIDTH,
      y: 75 + ((i * 97) % (WORLD_HEIGHT - 160)),
      scale: 0.85 + (i % 3) * 0.35,
      speed: 14 + (i % 4) * 6
    })),
    windStreaks: Array.from({ length: 24 }, () => ({
      x: Math.random() * WORLD_WIDTH,
      y: Math.random() * WORLD_HEIGHT,
      len: 48 + Math.random() * 68,
      speed: 360 + Math.random() * 240,
      alpha: 0.14 + Math.random() * 0.22
    })),
    confetti: Array.from({ length: 75 }, () => ({
      x: Math.random() * WORLD_WIDTH,
      y: Math.random() * WORLD_HEIGHT,
      r: 3 + Math.random() * 4,
      vy: 32 + Math.random() * 55,
      phase: Math.random() * Math.PI * 2,
      color: ['#fde047', '#38bdf8', '#4ade80', '#f472b6', '#fb923c'][Math.floor(Math.random() * 5)]
    }))
  };
}

export function drawSurgeWaves(ctx, sim, time) {
  // Flood tide ripples over inundated shoreline when floodRatio > 0
  if (sim.weather.floodRatio > 0.02) {
    ctx.save();
    ctx.strokeStyle = `rgba(186, 230, 253, ${0.18 + Math.sin(time * 3) * 0.06})`;
    ctx.lineWidth = 2;
    const shore = sim.getEffectiveShoreRatio();
    for (let ring = 0; ring < 2; ring++) {
      const rScale = shore + 0.03 + ring * 0.06 + Math.sin(time * 2.5 + ring) * 0.012;
      ctx.beginPath();
      ctx.ellipse(sim.centerX, sim.centerY, sim.islandRx * rScale, sim.islandRy * rScale, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  for (const w of sim.waves) {
    ctx.save();
    if (!w.active) {
      const pulse = 0.24 + Math.sin(time * 11) * 0.12;
      ctx.fillStyle = `rgba(56, 189, 248, ${pulse})`;
      if (w.side === 'left') ctx.fillRect(0, 0, 60, WORLD_HEIGHT);
      if (w.side === 'right') ctx.fillRect(WORLD_WIDTH - 60, 0, 60, WORLD_HEIGHT);
      if (w.side === 'top') ctx.fillRect(0, 0, WORLD_WIDTH, 60);
      if (w.side === 'bottom') ctx.fillRect(0, WORLD_HEIGHT - 60, WORLD_WIDTH, 60);

      // Surge warning label
      ctx.fillStyle = '#e0f2fe';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      if (w.side === 'left') ctx.fillText('SURGE ▶', 34, WORLD_HEIGHT / 2);
      if (w.side === 'right') ctx.fillText('◀ SURGE', WORLD_WIDTH - 34, WORLD_HEIGHT / 2);
      if (w.side === 'top') ctx.fillText('▼ OCEAN SURGE ▼', WORLD_WIDTH / 2, 34);
      if (w.side === 'bottom') ctx.fillText('▲ OCEAN SURGE ▲', WORLD_WIDTH / 2, WORLD_HEIGHT - 24);
    } else {
      const reach = 0.44 * w.progress;
      ctx.fillStyle = 'rgba(14, 165, 233, 0.46)';
      ctx.strokeStyle = 'rgba(240, 249, 255, 0.92)';
      ctx.lineWidth = 6;

      if (w.side === 'left' || w.side === 'right') {
        const edgeX = w.side === 'left' ? WORLD_WIDTH * reach : WORLD_WIDTH * (1 - reach);
        const startX = w.side === 'left' ? 0 : edgeX;
        const width = w.side === 'left' ? edgeX : WORLD_WIDTH - edgeX;
        ctx.fillRect(startX, 0, width, WORLD_HEIGHT);

        // Secondary trailing foam line
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        const dir = w.side === 'left' ? -18 : 18;
        for (let y = 0; y <= WORLD_HEIGHT; y += 24) {
          const offset = Math.sin(y * 0.04 + time * 9) * 8;
          if (y === 0) ctx.moveTo(edgeX + dir + offset, y);
          else ctx.lineTo(edgeX + dir + offset, y);
        }
        ctx.stroke();

        // Main churning sinusoidal foam crest
        ctx.strokeStyle = 'rgba(240, 249, 255, 0.92)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        for (let y = 0; y <= WORLD_HEIGHT; y += 24) {
          const offset = Math.sin(y * 0.04 + time * 9) * 8;
          if (y === 0) ctx.moveTo(edgeX + offset, y);
          else ctx.lineTo(edgeX + offset, y);
        }
        ctx.stroke();
      } else {
        const edgeY = w.side === 'top' ? WORLD_HEIGHT * reach : WORLD_HEIGHT * (1 - reach);
        const startY = w.side === 'top' ? 0 : edgeY;
        const height = w.side === 'top' ? edgeY : WORLD_HEIGHT - edgeY;
        ctx.fillRect(0, startY, WORLD_WIDTH, height);

        ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        const dir = w.side === 'top' ? -16 : 16;
        for (let x = 0; x <= WORLD_WIDTH; x += 28) {
          const offset = Math.sin(x * 0.035 + time * 9) * 8;
          if (x === 0) ctx.moveTo(x, edgeY + dir + offset);
          else ctx.lineTo(x, edgeY + dir + offset);
        }
        ctx.stroke();

        ctx.strokeStyle = 'rgba(240, 249, 255, 0.92)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        for (let x = 0; x <= WORLD_WIDTH; x += 28) {
          const offset = Math.sin(x * 0.035 + time * 9) * 8;
          if (x === 0) ctx.moveTo(x, edgeY + offset);
          else ctx.lineTo(x, edgeY + offset);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

export function drawHazardWarnings(ctx, sim, time) {
  for (const h of sim.hazards) {
    const pct = 1 - Math.max(0, h.fuse / h.maxFuse);
    ctx.save();
    ctx.translate(h.x, h.y);
    if (h.kind === 'debris') {
      // Warning fill + target reticle + growing airborne shadow
      ctx.fillStyle = `rgba(245, 158, 11, ${0.14 + pct * 0.22})`;
      ctx.beginPath();
      ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2, h.radius * pct), 0, Math.PI * 2);
      ctx.stroke();

      // Falling coconut/branch descending shadow
      const dropY = (1 - pct) * -64;
      ctx.fillStyle = 'rgba(120, 53, 15, 0.85)';
      ctx.beginPath();
      ctx.arc(0, dropY, 7 + pct * 3, 0, Math.PI * 2);
      ctx.fill();

      // Pulsing exclamation warning badge
      const pulseScale = 1 + Math.sin(time * 16) * 0.14;
      ctx.save();
      ctx.scale(pulseScale, pulseScale);
      ctx.fillStyle = '#fef08a';
      ctx.font = '900 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', 0, 5);
      ctx.restore();
    } else if (h.kind === 'lightning') {
      ctx.fillStyle = `rgba(168, 85, 247, ${0.16 + pct * 0.24})`;
      ctx.beginPath();
      ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, h.radius, time * 2, time * 2 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2, h.radius * pct), 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('⚡', 0, 6);
    }
    ctx.restore();
  }
}

export function drawParticlesAndLightning(ctx, sim) {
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
    const alpha = Math.max(0, part.life / part.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;

    // Ground shockwave ring
    ctx.strokeStyle = part.grounded ? '#38bdf8' : '#fde047';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(part.x, part.y, (1 - alpha) * 46 + 8, 0, Math.PI * 2);
    ctx.stroke();

    // Outer glow + bright core jagged bolt
    const points = [{ x: part.x + (Math.random() - 0.5) * 44, y: 0 }];
    for (let seg = 1; seg <= 6; seg++) {
      points.push({
        x: part.x + (seg === 6 ? 0 : (Math.random() - 0.5) * 44),
        y: (part.y * seg) / 6
      });
    }

    ctx.strokeStyle = part.grounded ? 'rgba(56, 189, 248, 0.7)' : 'rgba(192, 132, 252, 0.75)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    points.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.stroke();

    ctx.strokeStyle = '#fef9c3';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Secondary branch
    if (points.length > 3) {
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(points[2].x, points[2].y);
      ctx.lineTo(points[2].x + 28, points[2].y + 52);
      ctx.lineTo(points[2].x + 18, points[2].y + 84);
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function drawDynamicLightingAndAtmosphere(ctx, sim, pools, atmo, dt) {
  // 1. Moving clouds & ground shadows (parallax layer)
  const windPush = 1 + sim.weather.wind * 2.4;
  for (const c of pools.clouds) {
    c.x = (c.x + c.speed * windPush * dt) % (WORLD_WIDTH + 280);
    const drawX = c.x - 140;

    // Ground cloud shadow
    ctx.save();
    ctx.fillStyle = `rgba(2, 6, 23, ${atmo.shadowAlpha})`;
    ctx.beginPath();
    ctx.ellipse(drawX + 35, c.y + 42, 85 * c.scale, 34 * c.scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Multi-puff cloud silhouette
    ctx.globalAlpha = Math.min(0.85, atmo.cloudAlpha + sim.weather.darkness * 0.25);
    ctx.fillStyle = atmo.cloudColor;
    for (const [ox, oy, rx, ry] of [
      [0, 0, 52, 24],
      [-36, 8, 34, 18],
      [38, 6, 38, 20]
    ]) {
      ctx.beginPath();
      ctx.ellipse(drawX + ox * c.scale, c.y + oy * c.scale, rx * c.scale, ry * c.scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 2. Ambient level tint & storm darkness
  ctx.fillStyle = atmo.ambientTint;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  if (sim.weather.darkness > 0.01) {
    ctx.fillStyle = sim.weather.isClimax
      ? `rgba(10, 15, 32, ${sim.weather.darkness * 0.68})`
      : `rgba(12, 24, 38, ${sim.weather.darkness * 0.56})`;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  }

  // 3. Dynamic campfire & lightning rod lighting pools
  const shelter = sim.getShelter();
  if (shelter && shelter.hp > 0) {
    const glowR = shelter.upgraded ? 120 : 98;
    const fireGlow = ctx.createRadialGradient(shelter.x, shelter.y + 8, 6, shelter.x, shelter.y + 8, glowR);
    fireGlow.addColorStop(0, 'rgba(251, 146, 60, 0.34)');
    fireGlow.addColorStop(0.5, 'rgba(253, 224, 71, 0.14)');
    fireGlow.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = fireGlow;
    ctx.beginPath();
    ctx.arc(shelter.x, shelter.y + 8, glowR, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const s of sim.structures) {
    if (s.type !== 'lightning_rod' || s.hp <= 0) continue;
    const rodGlow = ctx.createRadialGradient(s.x, s.y - 34, 2, s.x, s.y - 34, 48);
    rodGlow.addColorStop(0, 'rgba(125, 211, 252, 0.35)');
    rodGlow.addColorStop(1, 'rgba(125, 211, 252, 0)');
    ctx.fillStyle = rodGlow;
    ctx.beginPath();
    ctx.arc(s.x, s.y - 34, 48, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Windblown leaves & sea spray particles
  const leafCount = Math.floor(pools.leaves.length * Math.min(1, 0.2 + sim.weather.wind * 0.8));
  for (let i = 0; i < leafCount; i++) {
    const lf = pools.leaves[i];
    lf.x = (lf.x + sim.weather.windDirX * (90 + sim.weather.wind * 210) * lf.speedMult * dt + WORLD_WIDTH) % WORLD_WIDTH;
    lf.y = (lf.y + (sim.weather.windDirY * 95 + 18) * lf.speedMult * dt + WORLD_HEIGHT) % WORLD_HEIGHT;
    lf.rot += lf.spin * dt;
    ctx.save();
    ctx.translate(lf.x, lf.y);
    ctx.rotate(lf.rot);
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = lf.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, lf.size, lf.size * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4.5 Convincing sweeping wind-gust ribbons
  if (sim.weather.gustActive || sim.weather.wind > 0.42) {
    const streakCount = Math.floor(
      pools.windStreaks.length * Math.min(1, (sim.weather.gustActive ? 0.55 : 0.15) + sim.weather.wind * 0.45)
    );
    const gustMult = sim.weather.gustActive ? 1.85 : 1.0;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = sim.weather.gustActive ? 2.2 : 1.4;
    for (let i = 0; i < streakCount; i++) {
      const ws = pools.windStreaks[i];
      ws.x = (ws.x + sim.weather.windDirX * ws.speed * gustMult * dt + WORLD_WIDTH) % WORLD_WIDTH;
      ws.y = (ws.y + sim.weather.windDirY * ws.speed * gustMult * dt + WORLD_HEIGHT) % WORLD_HEIGHT;
      ctx.strokeStyle = `rgba(224, 242, 254, ${ws.alpha * (sim.weather.gustActive ? 1.35 : 0.8)})`;
      ctx.beginPath();
      ctx.moveTo(ws.x, ws.y);
      ctx.quadraticCurveTo(
        ws.x + sim.weather.windDirX * ws.len * 0.5,
        ws.y + sim.weather.windDirY * ws.len * 0.5 - 5,
        ws.x + sim.weather.windDirX * ws.len,
        ws.y + sim.weather.windDirY * ws.len
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  // 5. Two-layer realistic rain + ground splashes (scales with storm progression)
  const rainRatio = Math.min(1, sim.weather.rain);
  if (rainRatio > 0.01) {
    const climaxRainBoost = sim.weather.isClimax ? 1.25 : 1.0;
    const windOffset = sim.weather.windDirX * (16 + sim.weather.wind * 32);
    const layers = [
      { arr: pools.rainLayer0, layer: 0, drift: 0.15 },
      { arr: pools.rainLayer1, layer: 1, drift: 0.26 }
    ];
    for (const { arr, layer, drift } of layers) {
      const count = Math.floor(arr.length * rainRatio);
      const alpha = (layer === 0 ? 0.22 : 0.42) + sim.weather.rain * 0.14;
      ctx.strokeStyle = `rgba(210, 238, 255, ${Math.min(0.65, alpha)})`;
      ctx.lineWidth = layer === 0 ? 1 : 1.5 + sim.weather.rain * 0.5;
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const d = arr[i];
        d.x = (d.x + windOffset * drift * climaxRainBoost + WORLD_WIDTH) % WORLD_WIDTH;
        d.y = (d.y + d.speed * climaxRainBoost * Math.max(0.012, dt)) % WORLD_HEIGHT;
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + windOffset * 0.36, d.y + d.len * (0.85 + sim.weather.rain * 0.35));
      }
      ctx.stroke();
    }

    // Rain ground splashes
    const splashCount = Math.floor(pools.splashes.length * Math.min(1, sim.weather.rain));
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.34)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < splashCount; i++) {
      const sp = pools.splashes[i];
      sp.phase += sp.rate * dt;
      if (sp.phase >= 1) {
        sp.phase %= 1;
        sp.x = 180 + Math.random() * 840;
        sp.y = 130 + Math.random() * 500;
      }
      const r = 2 + sp.phase * 7;
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, r, r * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // 6. Cinematic storm vignette
  if (sim.weather.darkness > 0.15) {
    const vig = ctx.createRadialGradient(
      sim.centerX,
      sim.centerY,
      260,
      sim.centerX,
      sim.centerY,
      720
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(2, 6, 23, ${Math.min(0.65, sim.weather.darkness * 0.72)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  }

  // 7. Lightning sky flash
  if (sim.weather.lightningFlash > 0.02) {
    ctx.fillStyle = `rgba(241, 245, 249, ${sim.weather.lightningFlash * 0.56})`;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  }
}

export function drawEpicVictoryVisuals(ctx, sim, pools, time, dt) {
  const t = Math.min(1, sim.victorySequenceTime / 2.4);
  ctx.save();

  ctx.globalAlpha = t * 0.38;
  const sunGrad = ctx.createRadialGradient(WORLD_WIDTH - 120, 80, 20, WORLD_WIDTH - 120, 80, 720);
  sunGrad.addColorStop(0, '#fef08a');
  sunGrad.addColorStop(0.5, 'rgba(253, 224, 71, 0.28)');
  sunGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  const rainbowColors = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#38bdf8', '#818cf8'];
  ctx.globalAlpha = t * 0.45;
  ctx.lineWidth = 7;
  rainbowColors.forEach((col, i) => {
    ctx.strokeStyle = col;
    ctx.beginPath();
    ctx.arc(sim.centerX, sim.centerY + 110, 325 - i * 8, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
  });

  ctx.globalAlpha = t * 0.94;
  for (const c of pools.confetti) {
    c.y = (c.y + c.vy * dt) % WORLD_HEIGHT;
    c.x += Math.sin(time * 2 + c.phase) * 28 * dt;
    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

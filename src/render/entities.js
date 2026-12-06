import { STRUCTURE_CATALOG } from '../levels.js';

export function drawResourcesArtwork(ctx, sim, time) {
  for (const node of sim.resources) {
    ctx.save();
    const isTarget = sim.player.gatherTargetId === node.id && sim.player.isGathering;
    const shakeX = isTarget ? Math.sin(sim.player.gatherSwingPhase * 2) * 2.5 : 0;
    ctx.translate(node.x + shakeX, node.y);

    if (!node.available) {
      _drawDepletedNode(ctx, node);
      ctx.restore();
      continue;
    }

    if (sim.player.nearestGatherableId === node.id && !isTarget) {
      const pulse = 25 + Math.sin(time * 6) * 2.5;
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.78)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (node.isFlotsam) {
      _drawFlotsamCrate(ctx, node, time);
    } else if (node.type === 'wood') {
      _drawPalmTree(ctx, node, sim, time);
    } else if (node.type === 'stone') {
      _drawRockCluster(ctx);
    } else if (node.type === 'food') {
      _drawBerryBush(ctx, time, node.x);
    } else if (node.type === 'water') {
      _drawFreshwaterSpring(ctx, time);
    }

    if (sim.player.gatherTargetId === node.id && sim.player.gatherProgress > 0) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 27, -Math.PI / 2, -Math.PI / 2 + sim.player.gatherProgress * Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }
}

function _drawDepletedNode(ctx, node) {
  ctx.globalAlpha = 0.45;
  if (node.type === 'wood') {
    ctx.fillStyle = '#5c4033';
    ctx.beginPath();
    ctx.ellipse(0, 4, 10, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.ellipse(0, 2, 7, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (node.type === 'stone') {
    ctx.fillStyle = '#64748b';
    for (const [px, py, r] of [[-5, 2, 4], [4, -1, 3.5], [1, 5, 3]]) {
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (node.type === 'water') {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#14532d';
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
  }
}

function _drawFlotsamCrate(ctx, node, time) {
  const bob = Math.sin(time * 4 + node.x) * 2.5;
  const tilt = Math.sin(time * 2.5 + node.y) * 0.08;

  // Water ripple around crate
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(0, 6, 20 + Math.sin(time * 3) * 2, 11, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.translate(0, bob);
  ctx.rotate(tilt);

  // Wooden plank base with notched frame & rope straps
  ctx.fillStyle = '#92400e';
  ctx.beginPath();
  ctx.roundRect(-14, -12, 28, 24, 4);
  ctx.fill();
  ctx.fillStyle = '#b45309';
  ctx.beginPath();
  ctx.roundRect(-11, -9, 22, 18, 2);
  ctx.fill();

  // Diagonal timber brace & rope binding
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-11, -9);
  ctx.lineTo(11, 9);
  ctx.moveTo(-14, 0);
  ctx.lineTo(14, 0);
  ctx.stroke();

  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(node.type[0].toUpperCase(), 0, 4);
  ctx.restore();
}

export function drawPlacementPreview(ctx, preview, time) {
  if (!preview) return;
  ctx.save();
  ctx.translate(preview.x, preview.y);

  const color = preview.valid ? 'rgba(74, 222, 128, 0.88)' : 'rgba(248, 113, 113, 0.88)';
  const fill = preview.valid ? 'rgba(74, 222, 128, 0.16)' : 'rgba(248, 113, 113, 0.16)';

  if (preview.protectionRadius > 0) {
    ctx.strokeStyle = preview.valid ? 'rgba(56, 189, 248, 0.45)' : 'rgba(248, 113, 113, 0.35)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, preview.protectionRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const pulse = 1 + Math.sin(time * 7) * 0.04;
  ctx.scale(pulse, pulse);
  ctx.fillStyle = fill;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, preview.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const label = preview.valid ? preview.name : preview.reason;
  ctx.fillText(label, 1, -preview.radius - 9);
  ctx.fillStyle = preview.valid ? '#86efac' : '#fca5a5';
  ctx.fillText(label, 0, -preview.radius - 10);

  ctx.restore();
}

function _drawPalmTree(ctx, node, sim, time) {
  const windPush = sim.weather.windDirX * sim.weather.wind * 15;
  const sway = windPush + Math.sin(time * (2.4 + sim.weather.wind * 4) + node.x * 0.1) * (2.5 + sim.weather.wind * 7);

  // Directional soft ground shadow
  ctx.fillStyle = 'rgba(2, 6, 23, 0.24)';
  ctx.beginPath();
  ctx.ellipse(8 + sway * 0.35, 11, 18, 8, 0.15, 0, Math.PI * 2);
  ctx.fill();

  // Segmented curved coconut palm trunk
  const crownX = sway;
  const crownY = -22;
  ctx.strokeStyle = '#6b3a1e';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 11);
  ctx.quadraticCurveTo(crownX * 0.45, -4, crownX, crownY);
  ctx.stroke();

  ctx.strokeStyle = '#92542b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-1, 10);
  ctx.quadraticCurveTo(crownX * 0.45 - 1, -4, crownX - 1, crownY);
  ctx.stroke();

  // Coconuts nestled beneath fronds
  ctx.fillStyle = '#451a03';
  for (const [cx, cy] of [[-4, 3], [4, 3], [0, 6]]) {
    ctx.beginPath();
    ctx.arc(crownX + cx, crownY + cy, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Layered curved palm fronds with central ribs
  for (let a = 0; a < 6; a++) {
    const baseAng = (a / 6) * Math.PI * 2 + 0.3;
    const flutter = Math.sin(time * (3.2 + sim.weather.wind * 5) + a + node.y) * (0.08 + sim.weather.wind * 0.18);
    const ang = baseAng + flutter;
    ctx.save();
    ctx.translate(crownX, crownY);
    ctx.rotate(ang);

    ctx.fillStyle = a % 2 === 0 ? '#15803d' : '#16a34a';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(10, -7, 21, -2);
    ctx.quadraticCurveTo(11, 5, 0, 0);
    ctx.fill();

    ctx.strokeStyle = '#86efac';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(1, 0);
    ctx.quadraticCurveTo(10, -2, 18, -1);
    ctx.stroke();
    ctx.restore();
  }
}

function _drawRockCluster(ctx) {
  // Ground shadow & moss tufts
  ctx.fillStyle = 'rgba(2, 6, 23, 0.24)';
  ctx.beginPath();
  ctx.ellipse(4, 10, 19, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Main shaded granite boulder
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.moveTo(-16, 8);
  ctx.lineTo(-13, -8);
  ctx.lineTo(1, -15);
  ctx.lineTo(15, -5);
  ctx.lineTo(16, 9);
  ctx.lineTo(0, 12);
  ctx.closePath();
  ctx.fill();

  // Sunlit top facet
  ctx.fillStyle = '#94a3b8';
  ctx.beginPath();
  ctx.moveTo(-11, -6);
  ctx.lineTo(1, -14);
  ctx.lineTo(12, -5);
  ctx.lineTo(1, 0);
  ctx.closePath();
  ctx.fill();

  // Secondary side stone
  ctx.fillStyle = '#64748b';
  ctx.beginPath();
  ctx.moveTo(4, 1);
  ctx.lineTo(16, -2);
  ctx.lineTo(18, 9);
  ctx.lineTo(5, 11);
  ctx.closePath();
  ctx.fill();

  // Highlight & crack
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-9, -6);
  ctx.lineTo(1, -13);
  ctx.lineTo(10, -6);
  ctx.stroke();

  // Mossy base tuft
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.ellipse(-9, 9, 5, 2.5, -0.2, 0, Math.PI * 2);
  ctx.fill();
}

function _drawBerryBush(ctx, time, seedX) {
  const sway = Math.sin(time * 2.6 + seedX) * 1.4;
  ctx.fillStyle = 'rgba(2, 6, 23, 0.22)';
  ctx.beginPath();
  ctx.ellipse(3, 10, 18, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Multi-lobe dark foliage base
  ctx.fillStyle = '#14532d';
  for (const [lx, ly, lr] of [[-7, 2, 10], [7, 2, 10], [0, -5, 11]]) {
    ctx.beginPath();
    ctx.arc(lx + sway * 0.5, ly, lr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sunlit mid-foliage lobes
  ctx.fillStyle = '#16a34a';
  for (const [lx, ly, lr] of [[-5, -2, 8], [5, -1, 8], [0, -6, 9]]) {
    ctx.beginPath();
    ctx.arc(lx + sway, ly, lr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glossy coral-orange berries
  for (const [bx, by] of [[-7, -3], [6, -4], [0, 4], [-3, 5], [7, 3]]) {
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.arc(bx + sway, by, 3.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fed7aa';
    ctx.beginPath();
    ctx.arc(bx + sway - 1, by - 1, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

function _drawFreshwaterSpring(ctx, time) {
  // Stone rim
  ctx.fillStyle = '#64748b';
  ctx.beginPath();
  ctx.ellipse(0, 0, 22, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  // Crystal pool gradient
  const poolGrad = ctx.createRadialGradient(-4, -3, 2, 0, 0, 19);
  poolGrad.addColorStop(0, '#67e8f9');
  poolGrad.addColorStop(0.65, '#0ea5e9');
  poolGrad.addColorStop(1, '#0369a1');
  ctx.fillStyle = poolGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, 18, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Animated concentric ripple
  const r = Math.max(1, 5 + (((time * 11) % 11) + 11) % 11);
  ctx.strokeStyle = `rgba(224, 242, 254, ${Math.max(0.1, 1 - r / 17)})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * 0.65, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Lilypad accent
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.arc(-11, -5, 4, 0.3, Math.PI * 1.85);
  ctx.lineTo(-11, -5);
  ctx.closePath();
  ctx.fill();
}

export function drawStructuresArtwork(ctx, sim, time) {
  for (const s of sim.structures) {
    ctx.save();
    ctx.translate(s.x, s.y);

    // Ground contact shadow
    ctx.fillStyle = 'rgba(2, 6, 23, 0.28)';
    ctx.beginPath();
    ctx.ellipse(4, 13, s.radius * 0.9, s.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();

    if (s.type === 'shelter') {
      _drawShelter(ctx, s, sim, time);
    } else if (s.type === 'barricade') {
      _drawBarricade(ctx);
    } else if (s.type === 'breakwater') {
      _drawBreakwater(ctx);
    } else if (s.type === 'lightning_rod') {
      _drawLightningRod(ctx, time);
    }

    if (s.flashTimer > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.48)';
      ctx.beginPath();
      ctx.arc(0, 0, s.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Structural damage cracks & smoke wisps when damaged
    const hpRatio = s.hp / s.maxHp;
    if (hpRatio < 0.7) {
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-8, -12);
      ctx.lineTo(-2, -3);
      ctx.lineTo(-7, 6);
      if (hpRatio < 0.45) {
        ctx.moveTo(9, -8);
        ctx.lineTo(4, 2);
        ctx.lineTo(10, 10);
      }
      ctx.stroke();
    }
    if (hpRatio < 0.45) {
      const smokeY = -26 - ((time * 18) % 18);
      const smokeX = Math.sin(time * 4 + s.x) * 4;
      ctx.fillStyle = 'rgba(100, 116, 139, 0.45)';
      ctx.beginPath();
      ctx.arc(smokeX, smokeY, 6, 0, Math.PI * 2);
      ctx.arc(smokeX - 5, smokeY - 7, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    if (s.hp < s.maxHp) {
      const pct = Math.max(0, s.hp / s.maxHp);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.beginPath();
      ctx.roundRect(-25, -47, 50, 7, 3);
      ctx.fill();
      ctx.fillStyle = pct > 0.5 ? '#4ade80' : pct > 0.25 ? '#facc15' : '#ef4444';
      ctx.beginPath();
      ctx.roundRect(-24, -46, 48 * pct, 5, 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

function _drawShelter(ctx, s, sim, time) {
  // Safety perimeter ring
  ctx.strokeStyle = sim.player.inShelter ? 'rgba(253, 224, 71, 0.45)' : 'rgba(253, 224, 71, 0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, STRUCTURE_CATALOG.shelter.safeRadius, 0, Math.PI * 2);
  ctx.stroke();

  if (s.upgraded) {
    // Stone plinth & reinforced slate-timber bunker
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.roundRect(-36, 4, 72, 16, 4);
    ctx.fill();

    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(0, -36);
    ctx.lineTo(36, 12);
    ctx.lineTo(-36, 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Cross-braced timber beams
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-18, -11);
    ctx.lineTo(18, -11);
    ctx.moveTo(0, -36);
    ctx.lineTo(0, 12);
    ctx.stroke();
  } else {
    // Thatched palm-leaf A-frame hut
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.moveTo(0, -35);
    ctx.lineTo(35, 16);
    ctx.lineTo(-35, 16);
    ctx.closePath();
    ctx.fill();

    // Layered thatch stripes
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2.5;
    for (const rowY of [-16, -4, 8]) {
      const halfW = ((rowY + 35) / 51) * 32;
      ctx.beginPath();
      ctx.moveTo(-halfW, rowY);
      ctx.lineTo(halfW, rowY);
      ctx.stroke();
    }

    ctx.strokeStyle = '#fcd34d';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -35);
    ctx.lineTo(35, 16);
    ctx.lineTo(-35, 16);
    ctx.closePath();
    ctx.stroke();
  }

  // Arched doorway + crackling campfire
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(0, 15, 11, Math.PI, 0);
  ctx.closePath();
  ctx.fill();

  const flicker = Math.sin(time * 12) * 1.6;
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.arc(0, 11, 8 + flicker * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(0, 12, 4.5 + flicker * 0.3, 0, Math.PI * 2);
  ctx.fill();
}

function _drawBarricade(ctx) {
  // Stone anchor cairns
  ctx.fillStyle = '#64748b';
  for (const sx of [-19, 19]) {
    ctx.beginPath();
    ctx.ellipse(sx, 8, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crossed sharpened timber stakes
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  for (const sx of [-16, -5, 6, 17]) {
    ctx.beginPath();
    ctx.moveTo(sx - 4, 10);
    ctx.lineTo(sx + 5, -15);
    ctx.stroke();
  }

  // Horizontal lashed rail
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-24, -1);
  ctx.lineTo(24, -1);
  ctx.stroke();

  // Rope lashings
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 2;
  for (const lx of [-15, 0, 15]) {
    ctx.beginPath();
    ctx.moveTo(lx - 3, -5);
    ctx.lineTo(lx + 3, 3);
    ctx.stroke();
  }
}

function _drawBreakwater(ctx) {
  // Interlocking stone gabion blocks + timber seawall pilings
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.roundRect(-30, -10, 60, 22, 6);
  ctx.fill();

  ctx.fillStyle = '#64748b';
  for (let i = -24; i <= 14; i += 13) {
    ctx.beginPath();
    ctx.roundRect(i, -8, 11, 16, 3);
    ctx.fill();
  }

  // Heavy timber cap beam & cyan wave-shield trim
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-30, -11);
  ctx.lineTo(30, -11);
  ctx.stroke();
}

function _drawLightningRod(ctx, time) {
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, STRUCTURE_CATALOG.lightning_rod.protectionRadius, 0, Math.PI * 2);
  ctx.stroke();

  // Tripod stone & iron base
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.moveTo(-14, 12);
  ctx.lineTo(0, -6);
  ctx.lineTo(14, 12);
  ctx.closePath();
  ctx.fill();

  // Copper spire + coil rings
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.lineTo(0, -35);
  ctx.stroke();

  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 2;
  for (const ry of [-12, -20]) {
    ctx.beginPath();
    ctx.moveTo(-5, ry);
    ctx.lineTo(5, ry);
    ctx.stroke();
  }

  // Crackling corona orb
  const pulse = 5.5 + Math.sin(time * 9) * 1.8;
  ctx.fillStyle = 'rgba(125, 211, 252, 0.38)';
  ctx.beginPath();
  ctx.arc(0, -37, pulse + 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(0, -37, pulse, 0, Math.PI * 2);
  ctx.fill();
}

export function drawPlayerCharacter(ctx, sim, time) {
  const p = sim.player;
  const speedMag = Math.hypot(p.vx, p.vy);
  const isWalking = speedMag > 14;
  const bob = isWalking ? Math.abs(Math.sin(p.walkPhase)) * 2.5 : Math.sin(time * 3) * 0.9;
  const stride = isWalking ? Math.sin(p.walkPhase) * 5 : 0;

  ctx.save();
  ctx.translate(p.x, p.y);

  // Ground shadow
  ctx.fillStyle = 'rgba(2, 6, 23, 0.34)';
  ctx.beginPath();
  ctx.ellipse(2, 15, 14, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, -bob);
  const angle = Math.atan2(p.facingY, p.facingX);
  ctx.rotate(angle);

  // Animated boots / feet
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.ellipse(stride, -8, 5, 3.5, 0, 0, Math.PI * 2);
  ctx.ellipse(-stride, 8, 5, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Explorer backpack
  ctx.fillStyle = '#92400e';
  ctx.beginPath();
  ctx.roundRect(-15, -9, 7, 18, 3);
  ctx.fill();

  // Poncho / torso
  ctx.fillStyle = p.inShelter ? '#eab308' : '#0284c7';
  ctx.beginPath();
  ctx.ellipse(0, 0, 13, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Tool / hand animation (gather axe swing or build hammer)
  if (p.isGathering || p.buildAnimTimer > 0 || p.actionAnimTimer > 0) {
    const swing = p.isGathering
      ? Math.sin(p.gatherSwingPhase) * 0.75
      : Math.sin(time * 24) * 0.55;
    ctx.save();
    ctx.rotate(swing);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(8, 7);
    ctx.lineTo(22, 3);
    ctx.stroke();
    ctx.fillStyle = p.buildAnimTimer > 0 ? '#fde047' : '#cbd5e1';
    ctx.beginPath();
    ctx.roundRect(19, -1, 6, 8, 2);
    ctx.fill();
    ctx.restore();
  }

  // Wide-brimmed tropical explorer hat
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(2, 0, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#d97706';
  ctx.beginPath();
  ctx.arc(3, 0, 5.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function drawPlacementPreview(ctx, preview, time) {
  if (!preview) return;
  ctx.save();
  ctx.translate(preview.x, preview.y);

  const color = preview.valid ? 'rgba(74, 222, 128, 0.88)' : 'rgba(248, 113, 113, 0.88)';
  const fill = preview.valid ? 'rgba(74, 222, 128, 0.16)' : 'rgba(248, 113, 113, 0.16)';

  if (preview.protectionRadius > 0) {
    ctx.strokeStyle = preview.valid ? 'rgba(56, 189, 248, 0.45)' : 'rgba(248, 113, 113, 0.35)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, preview.protectionRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const pulse = 1 + Math.sin(time * 7) * 0.04;
  ctx.scale(pulse, pulse);
  ctx.fillStyle = fill;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, preview.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const label = preview.valid ? preview.name : preview.reason;
  ctx.fillText(label, 1, -preview.radius - 9);
  ctx.fillStyle = preview.valid ? '#86efac' : '#fca5a5';
  ctx.fillText(label, 0, -preview.radius - 10);

  ctx.restore();
}

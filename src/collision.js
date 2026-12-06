/**
 * Collision detection & spatial boundary helpers for IslandStorm.
 * Handles circle-to-circle solid obstacle resolution, elliptical island
 * shoreline containment, and radius proximity checks.
 */

const STRUCTURE_COLLISION_RADII = {
  shelter: 18,
  barricade: 20,
  breakwater: 24,
  lightning_rod: 14
};

export function circlesOverlap(ax, ay, ar, bx, by, br) {
  const dx = ax - bx;
  const dy = ay - by;
  const minDist = ar + br;
  return dx * dx + dy * dy < minDist * minDist;
}

export function resolveCirclePushOut(entityX, entityY, entityRadius, obsX, obsY, obsRadius) {
  const dx = entityX - obsX;
  const dy = entityY - obsY;
  const minDist = entityRadius + obsRadius;
  const distSq = dx * dx + dy * dy;

  if (distSq >= minDist * minDist) {
    return { collided: false, x: entityX, y: entityY };
  }

  const d = Math.sqrt(distSq);
  if (d < 1e-5) {
    return { collided: true, x: obsX + minDist, y: obsY };
  }

  const nx = dx / d;
  const ny = dy / d;
  return {
    collided: true,
    x: obsX + nx * minDist,
    y: obsY + ny * minDist
  };
}

export function clampToEllipseBoundary(x, y, centerX, centerY, rx, ry, maxNorm = 0.98) {
  const dx = (x - centerX) / rx;
  const dy = (y - centerY) / ry;
  const norm = Math.hypot(dx, dy);
  if (norm <= maxNorm) {
    return { clamped: false, x, y, norm };
  }
  const scale = maxNorm / norm;
  return {
    clamped: true,
    x: centerX + (x - centerX) * scale,
    y: centerY + (y - centerY) * scale,
    norm: maxNorm
  };
}

export function resolvePlayerObstacleCollisions(player, structures = [], resources = []) {
  let x = player.x;
  let y = player.y;
  let hits = 0;

  for (const s of structures) {
    if (s.hp <= 0) continue;
    const obsRadius = STRUCTURE_COLLISION_RADII[s.type] ?? 18;
    const res = resolveCirclePushOut(x, y, player.radius, s.x, s.y, obsRadius);
    if (res.collided) {
      x = res.x;
      y = res.y;
      hits += 1;
    }
  }

  for (const node of resources) {
    if (!node.available || node.isFlotsam) continue;
    if (node.type !== 'wood' && node.type !== 'stone') continue;
    const obsRadius = node.type === 'stone' ? 12 : 11;
    const res = resolveCirclePushOut(x, y, player.radius, node.x, node.y, obsRadius);
    if (res.collided) {
      x = res.x;
      y = res.y;
      hits += 1;
    }
  }

  return { x, y, hits };
}


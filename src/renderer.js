import { WORLD_WIDTH, WORLD_HEIGHT, STRUCTURE_CATALOG } from './levels.js';
import {
  getLevelAtmosphere,
  createIslandDecor,
  drawOceanAndSwells,
  drawIslandTerrain
} from './render/environment.js';
import {
  drawResourcesArtwork,
  drawStructuresArtwork,
  drawPlayerCharacter
} from './render/entities.js';

export class CanvasRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.time = 0;
    this.scaleX = 1;
    this.scaleY = 1;
    this._decor = null;
    this._decorLevel = null;
    this._terrainCache = { canvas: null, key: null };
    this.rainDrops = Array.from({ length: 180 }, () => ({
      x: Math.random() * WORLD_WIDTH,
      y: Math.random() * WORLD_HEIGHT,
      len: 12 + Math.random() * 14,
      speed: 520 + Math.random() * 280
    }));
    this.confetti = Array.from({ length: 70 }, () => ({
      x: Math.random() * WORLD_WIDTH,
      y: Math.random() * WORLD_HEIGHT,
      r: 3 + Math.random() * 4,
      vy: 30 + Math.random() * 55,
      phase: Math.random() * Math.PI * 2,
      color: ['#fde047', '#38bdf8', '#4ade80', '#f472b6', '#fb923c'][Math.floor(Math.random() * 5)]
    }));
    this.resize();
  }

  resize() {
    const clientW = this.canvas.clientWidth || WORLD_WIDTH;
    const clientH = this.canvas.clientHeight || WORLD_HEIGHT;
    const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
    const targetW = Math.max(1, Math.round(clientW * dpr));
    const targetH = Math.max(1, Math.round(clientH * dpr));

    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    this.scaleX = targetW / WORLD_WIDTH;
    this.scaleY = targetH / WORLD_HEIGHT;
  }

  viewportToWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: 0, y: 0 };
    return {
      x: ((clientX - rect.left) / rect.width) * WORLD_WIDTH,
      y: ((clientY - rect.top) / rect.height) * WORLD_HEIGHT
    };
  }

  render(sim, dt = 0.016) {
    const ctx = this.ctx;
    this.time += Math.max(0, dt);

    ctx.save();
    ctx.setTransform(this.scaleX, 0, 0, this.scaleY, 0, 0);
    ctx.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    if (sim.screenShake > 0.2) {
      const sx = (Math.random() - 0.5) * sim.screenShake;
      const sy = (Math.random() - 0.5) * sim.screenShake;
      ctx.translate(sx, sy);
    }

    const atmo = getLevelAtmosphere(sim);
    if (!this._decor || this._decorLevel !== sim.levelId) {
      this._decor = createIslandDecor(sim);
      this._decorLevel = sim.levelId;
    }

    drawOceanAndSwells(ctx, sim, this.time, atmo);
    drawIslandTerrain(ctx, sim, this.time, atmo, this._decor, this._terrainCache);
    this._drawWaves(ctx, sim);
    drawResourcesArtwork(ctx, sim, this.time);
    drawStructuresArtwork(ctx, sim, this.time);
    this._drawHazards(ctx, sim);
    drawPlayerCharacter(ctx, sim, this.time);
    this._drawBolts(ctx, sim);
    this._drawWeatherOverlay(ctx, sim);
    this._drawFloatingTexts(ctx, sim);

    if (sim.status === 'victory' && sim.levelId === 3) {
      this._drawEpicVictorySequence(ctx, sim, dt);
    }

    ctx.restore();
  }

  _drawHazards(ctx, sim) {
    for (const h of sim.hazards) {
      const pct = 1 - Math.max(0, h.fuse / h.maxFuse);
      ctx.save();
      ctx.translate(h.x, h.y);
      if (h.kind === 'debris') {
        ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
        ctx.beginPath();
        ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, h.radius * pct, 0, Math.PI * 2);
        ctx.stroke();
      } else if (h.kind === 'lightning') {
        ctx.fillStyle = 'rgba(168, 85, 247, 0.2)';
        ctx.beginPath();
        ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(0, 0, h.radius * pct, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawWaves(ctx, sim) {
    for (const w of sim.waves) {
      ctx.save();
      if (!w.active) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
        if (w.side === 'left') ctx.fillRect(0, 0, 48, WORLD_HEIGHT);
        if (w.side === 'right') ctx.fillRect(WORLD_WIDTH - 48, 0, 48, WORLD_HEIGHT);
        if (w.side === 'top') ctx.fillRect(0, 0, WORLD_WIDTH, 48);
        if (w.side === 'bottom') ctx.fillRect(0, WORLD_HEIGHT - 48, WORLD_WIDTH, 48);
      } else {
        const reach = 0.44 * w.progress;
        ctx.fillStyle = 'rgba(14, 165, 233, 0.46)';
        ctx.strokeStyle = 'rgba(240, 249, 255, 0.85)';
        ctx.lineWidth = 6;
        if (w.side === 'left') {
          const x = WORLD_WIDTH * reach;
          ctx.fillRect(0, 0, x, WORLD_HEIGHT);
          ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, WORLD_HEIGHT); ctx.stroke();
        } else if (w.side === 'right') {
          const x = WORLD_WIDTH * (1 - reach);
          ctx.fillRect(x, 0, WORLD_WIDTH - x, WORLD_HEIGHT);
          ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, WORLD_HEIGHT); ctx.stroke();
        } else if (w.side === 'top') {
          const y = WORLD_HEIGHT * reach;
          ctx.fillRect(0, 0, WORLD_WIDTH, y);
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WORLD_WIDTH, y); ctx.stroke();
        } else {
          const y = WORLD_HEIGHT * (1 - reach);
          ctx.fillRect(0, y, WORLD_WIDTH, WORLD_HEIGHT - y);
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WORLD_WIDTH, y); ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  _drawBolts(ctx, sim) {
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
      ctx.save();
      ctx.globalAlpha = Math.max(0, part.life / part.maxLife);
      ctx.strokeStyle = part.grounded ? '#38bdf8' : '#fef08a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      let cx = part.x + (Math.random() - 0.5) * 40;
      let cy = 0;
      ctx.moveTo(cx, cy);
      for (let seg = 1; seg <= 6; seg++) {
        cy = (part.y * seg) / 6;
        cx = part.x + (seg === 6 ? 0 : (Math.random() - 0.5) * 42);
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawWeatherOverlay(ctx, sim) {
    // Storm darkness tint
    if (sim.weather.darkness > 0.01) {
      ctx.fillStyle = sim.weather.isClimax
        ? `rgba(15, 23, 42, ${sim.weather.darkness * 0.72})`
        : `rgba(12, 24, 38, ${sim.weather.darkness * 0.62})`;
      ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    }

    // Rain & wind streaks
    const rainCount = Math.floor(this.rainDrops.length * Math.min(1, sim.weather.rain));
    if (rainCount > 0) {
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
      ctx.lineWidth = 1.5;
      const windOffset = sim.weather.windDirX * (16 + sim.weather.wind * 26);
      ctx.beginPath();
      for (let i = 0; i < rainCount; i++) {
        const d = this.rainDrops[i];
        d.x = (d.x + windOffset * 0.2 + WORLD_WIDTH) % WORLD_WIDTH;
        d.y = (d.y + d.speed * 0.016) % WORLD_HEIGHT;
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + windOffset * 0.35, d.y + d.len);
      }
      ctx.stroke();
    }

    // Lightning flash
    if (sim.weather.lightningFlash > 0.02) {
      ctx.fillStyle = `rgba(241, 245, 249, ${sim.weather.lightningFlash * 0.55})`;
      ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    }
  }

  _drawFloatingTexts(ctx, sim) {
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const ft of sim.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.fillStyle = '#0f172a';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  _drawEpicVictorySequence(ctx, sim, dt) {
    const t = Math.min(1, sim.victorySequenceTime / 2.4);
    ctx.save();

    // Golden sunbeams from top-right
    ctx.globalAlpha = t * 0.34;
    const sunGrad = ctx.createRadialGradient(WORLD_WIDTH - 120, 80, 20, WORLD_WIDTH - 120, 80, 700);
    sunGrad.addColorStop(0, '#fef08a');
    sunGrad.addColorStop(0.5, 'rgba(253, 224, 71, 0.25)');
    sunGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Rainbow arc over island
    const rainbowColors = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#38bdf8', '#818cf8'];
    ctx.globalAlpha = t * 0.42;
    ctx.lineWidth = 7;
    rainbowColors.forEach((col, i) => {
      ctx.strokeStyle = col;
      ctx.beginPath();
      ctx.arc(sim.centerX, sim.centerY + 110, 320 - i * 8, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    });

    // Celebratory sparkles
    ctx.globalAlpha = t * 0.92;
    for (const c of this.confetti) {
      c.y = (c.y + c.vy * dt) % WORLD_HEIGHT;
      c.x += Math.sin(this.time * 2 + c.phase) * 28 * dt;
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

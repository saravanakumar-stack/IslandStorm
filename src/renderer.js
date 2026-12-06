import { WORLD_WIDTH, WORLD_HEIGHT } from './levels.js';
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
import {
  createWeatherPools,
  drawSurgeWaves,
  drawParticlesAndLightning,
  drawDynamicLightingAndAtmosphere,
  drawEpicVictoryVisuals
} from './render/weather.js';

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
    this._weatherPools = createWeatherPools();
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
    drawSurgeWaves(ctx, sim, this.time);
    drawResourcesArtwork(ctx, sim, this.time);
    drawStructuresArtwork(ctx, sim, this.time);
    this._drawHazards(ctx, sim);
    drawPlayerCharacter(ctx, sim, this.time);
    drawParticlesAndLightning(ctx, sim);
    drawDynamicLightingAndAtmosphere(ctx, sim, this._weatherPools, atmo, Math.max(0, dt));
    this._drawFloatingTexts(ctx, sim);

    if (sim.status === 'victory' && sim.levelId === 3) {
      drawEpicVictoryVisuals(ctx, sim, this._weatherPools, this.time, Math.max(0, dt));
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
}

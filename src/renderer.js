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
  drawPlacementPreview,
  drawPlayerCharacter
} from './render/entities.js';
import {
  createWeatherPools,
  drawSurgeWaves,
  drawHazardWarnings,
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

  render(sim, dt = 0.016, uiState = null) {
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
    if (uiState && uiState.previewType && sim.status === 'playing') {
      const preview = sim.getPlacementPreview(uiState.previewType, uiState.previewX ?? null, uiState.previewY ?? null);
      drawPlacementPreview(ctx, preview, this.time);
    }
    drawHazardWarnings(ctx, sim, this.time);
    drawPlayerCharacter(ctx, sim, this.time);
    drawParticlesAndLightning(ctx, sim);
    drawDynamicLightingAndAtmosphere(ctx, sim, this._weatherPools, atmo, Math.max(0, dt));
    this._drawFloatingTexts(ctx, sim);

    if (sim.status === 'victory' && sim.levelId === 3) {
      drawEpicVictoryVisuals(ctx, sim, this._weatherPools, this.time, Math.max(0, dt));
    }

    ctx.restore();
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

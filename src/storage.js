/**
 * Persistent progression and save-state management.
 * Supports browser localStorage and custom/in-memory storage for automated tests.
 */

const STORAGE_KEY = 'island_storm_save_v1';
const RUN_STORAGE_KEY = 'island_storm_active_run_v1';

export function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    }
  };
}

export function defaultSaveData() {
  return {
    version: 1,
    unlockedLevel: 1,
    testModeUnlockAll: false,
    muted: false,
    volume: 0.7,
    levels: {
      1: { completed: false, bestTime: null, stars: 0, bestHealth: 0 },
      2: { completed: false, bestTime: null, stars: 0, bestHealth: 0 },
      3: { completed: false, bestTime: null, stars: 0, bestHealth: 0 }
    }
  };
}

export function computeStars(stats) {
  const health = stats.healthRemaining ?? 0;
  const shelterIntegrity = stats.shelterIntegrity ?? 0;
  if (health >= 70 && shelterIntegrity >= 65) return 3;
  if (health >= 35 && shelterIntegrity >= 30) return 2;
  return 1;
}

export class SaveManager {
  constructor(storage = null) {
    if (storage) {
      this.storage = storage;
    } else if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      this.storage = globalThis.localStorage;
    } else {
      this.storage = createMemoryStorage();
    }
    this.data = this.load();
  }

  load() {
    const fallback = defaultSaveData();
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return {
        ...fallback,
        ...parsed,
        unlockedLevel: Math.min(3, Math.max(1, Number(parsed.unlockedLevel || 1))),
        testModeUnlockAll: Boolean(parsed.testModeUnlockAll),
        muted: Boolean(parsed.muted),
        volume: parsed.volume === undefined ? 0.7 : Math.min(1, Math.max(0, Number(parsed.volume))),
        levels: {
          1: { ...fallback.levels[1], ...(parsed.levels?.[1] || {}) },
          2: { ...fallback.levels[2], ...(parsed.levels?.[2] || {}) },
          3: { ...fallback.levels[3], ...(parsed.levels?.[3] || {}) }
        }
      };
    } catch {
      return fallback;
    }
  }

  save() {
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota errors in restricted environments
    }
  }

  isLevelUnlocked(levelId) {
    const id = Number(levelId);
    if (id < 1 || id > 3) return false;
    if (this.data.testModeUnlockAll) return true;
    return id <= this.data.unlockedLevel;
  }

  setTestModeUnlockAll(enabled) {
    this.data.testModeUnlockAll = Boolean(enabled);
    this.save();
  }

  setMuted(muted) {
    this.data.muted = Boolean(muted);
    this.save();
  }

  setVolume(volume) {
    const clamped = Math.min(1, Math.max(0, Number(volume)));
    this.data.volume = Number.isFinite(clamped) ? clamped : 0.7;
    this.save();
  }

  recordVictory(levelId, stats = {}) {
    const id = Number(levelId);
    if (id < 1 || id > 3) return this.data;

    const prev = this.data.levels[id];
    const stars = computeStars(stats);
    const elapsed = Number(stats.elapsedTime ?? 0);
    const health = Math.round(Number(stats.healthRemaining ?? 0));

    this.data.levels[id] = {
      completed: true,
      bestTime: prev.bestTime === null ? elapsed : Math.min(prev.bestTime, elapsed),
      stars: Math.max(prev.stars || 0, stars),
      bestHealth: Math.max(prev.bestHealth || 0, health)
    };

    if (id < 3 && this.data.unlockedLevel < id + 1) {
      this.data.unlockedLevel = id + 1;
    }

    this.save();
    return {
      stars,
      nextLevel: id < 3 ? id + 1 : null,
      campaignCompleted: this.isCampaignCompleted()
    };
  }

  isCampaignCompleted() {
    return Boolean(
      this.data.levels[1].completed &&
      this.data.levels[2].completed &&
      this.data.levels[3].completed
    );
  }

  getTotalStars() {
    return (
      (this.data.levels[1].stars || 0) +
      (this.data.levels[2].stars || 0) +
      (this.data.levels[3].stars || 0)
    );
  }

  saveActiveRun(snapshot) {
    if (!snapshot || !snapshot.levelId) return;
    try {
      this.storage.setItem(RUN_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // Ignore storage quota errors
    }
  }

  loadActiveRun() {
    try {
      const raw = this.storage.getItem(RUN_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.levelId) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  clearActiveRun() {
    try {
      this.storage.removeItem(RUN_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  reset() {
    this.data = defaultSaveData();
    this.save();
    this.clearActiveRun();
  }
}

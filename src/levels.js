/**
 * Declarative configurations for all three playable levels of IslandStorm.
 * Each level increases weather intensity, resource scarcity, hazard variety,
 * defensive building requirements, and survival objective complexity.
 */

export const WORLD_WIDTH = 1200;
export const WORLD_HEIGHT = 760;

export const STRUCTURE_CATALOG = {
  shelter: {
    id: 'shelter',
    name: 'Basic Shelter',
    upgradedName: 'Reinforced Shelter',
    cost: { wood: 4, stone: 1 },
    upgradeCost: { wood: 4, stone: 3 },
    maxHp: 100,
    upgradedMaxHp: 180,
    radius: 38,
    safeRadius: 72,
    hotkey: '1',
    description: 'Protects against rain, wind, and restores warmth/stamina.'
  },
  barricade: {
    id: 'barricade',
    name: 'Wooden Barricade',
    cost: { wood: 3, stone: 1 },
    maxHp: 90,
    radius: 26,
    protectionRadius: 115,
    hotkey: '2',
    description: 'Blocks fierce wind gusts and flying storm debris near camp.'
  },
  breakwater: {
    id: 'breakwater',
    name: 'Sea Breakwater',
    cost: { wood: 3, stone: 3 },
    maxHp: 130,
    radius: 30,
    protectionRadius: 150,
    hotkey: '3',
    description: 'Heavy stone-and-timber wall that blunts ocean waves and slows flooding.'
  },
  lightning_rod: {
    id: 'lightning_rod',
    name: 'Lightning Rod',
    cost: { wood: 3, stone: 3 },
    maxHp: 110,
    radius: 22,
    protectionRadius: 190,
    hotkey: '4',
    description: 'Stone-anchored spire that grounds nearby lightning strikes safely.'
  }
};

export const LEVEL_CONFIGS = {
  1: {
    id: 1,
    code: 'LEVEL 1',
    title: 'Island Survival',
    subtitle: 'Learn the ropes, gather essentials, and build your first shelter.',
    difficulty: 'EASY',
    difficultyRank: 1,
    durationSeconds: 75,
    islandScale: 1.0,
    hungerDrainPerSec: 0.45,
    thirstDrainPerSec: 0.55,
    startingInventory: { wood: 0, stone: 0, food: 0, water: 0 },
    startingVitals: { health: 100, hunger: 88, thirst: 86 },
    allowedStructures: ['shelter'],
    allowShelterUpgrade: false,
    resources: {
      woodNodes: 9,
      stoneNodes: 7,
      foodNodes: 6,
      waterNodes: 4,
      yieldRange: { wood: [2, 3], stone: [1, 2], food: [2, 2], water: [2, 2] },
      respawnSeconds: 16,
      flotsamInterval: 0
    },
    weather: {
      baseWind: 0.18,
      peakWind: 0.42,
      rainIntensity: 0.35,
      gustInterval: 18,
      gustDuration: 4,
      shelterDamagePerSec: 0,
      lightningInterval: 0,
      debrisInterval: 0,
      puddleCount: 0,
      waveInterval: 0,
      maxFloodRatio: 0,
      phases: [
        { atProgress: 0, label: 'Sunlit Breeze', wind: 0.15, rain: 0.0, darkness: 0.0 },
        { atProgress: 0.35, label: 'Gathering Clouds', wind: 0.25, rain: 0.15, darkness: 0.12 },
        { atProgress: 0.6, label: 'Passing Rain Squall', wind: 0.42, rain: 0.48, darkness: 0.24 },
        { atProgress: 0.88, label: 'Clearing Skies', wind: 0.2, rain: 0.1, darkness: 0.06 }
      ]
    },
    tutorialSteps: [
      { id: 'move', text: 'Use WASD or Arrow Keys to move around the island.' },
      { id: 'gather', text: 'Hold Space / F (or Click) near trees, boulders, bushes, and springs to gather Wood, Stones, Food, and Water.' },
      { id: 'build', text: 'Press [1] or click Build Basic Shelter once you have 4 Wood & 1 Stone.' },
      { id: 'vitals', text: 'Keep Hunger & Thirst up with [Q] Eat and [E] Drink, and shelter inside camp!' },
      { id: 'survive', text: 'Stay near your Basic Shelter and weather the passing rain squall!' }
    ],
    objectives: [
      { id: 'move_player', label: 'Explore the island beach', type: 'moved', target: 1 },
      { id: 'collect_wood', label: 'Collect Wood (4)', type: 'collected', resource: 'wood', target: 4 },
      { id: 'collect_stone', label: 'Collect Stones (2)', type: 'collected', resource: 'stone', target: 2 },
      { id: 'collect_food', label: 'Collect Food (2)', type: 'collected', resource: 'food', target: 2 },
      { id: 'collect_water', label: 'Collect Water (2)', type: 'collected', resource: 'water', target: 2 },
      { id: 'build_shelter', label: 'Build a Basic Shelter', type: 'structure_count', structure: 'shelter', target: 1 },
      { id: 'survive_squall', label: 'Survive the passing squall', type: 'survive_time', target: 1 }
    ],
    victoryQuote: 'You mastered the basics of island survival and weathered your first tropical squall!'
  },

  2: {
    id: 2,
    code: 'LEVEL 2',
    title: 'Storm Approaching',
    subtitle: 'Resources are tighter, winds batter your camp, and hazards close in.',
    difficulty: 'MEDIUM',
    difficultyRank: 2,
    durationSeconds: 105,
    islandScale: 0.94,
    hungerDrainPerSec: 0.72,
    thirstDrainPerSec: 0.85,
    startingInventory: { wood: 2, stone: 2, food: 1, water: 1 },
    startingVitals: { health: 100, hunger: 82, thirst: 80 },
    allowedStructures: ['shelter', 'barricade', 'breakwater'],
    allowShelterUpgrade: true,
    resources: {
      woodNodes: 7,
      stoneNodes: 5,
      foodNodes: 4,
      waterNodes: 3,
      yieldRange: { wood: [1, 2], stone: [1, 2], food: [1, 2], water: [1, 2] },
      respawnSeconds: 22,
      flotsamInterval: 20
    },
    weather: {
      baseWind: 0.45,
      peakWind: 0.85,
      rainIntensity: 0.82,
      gustInterval: 12,
      gustDuration: 4.5,
      shelterDamagePerSec: 0.75,
      lightningInterval: 0,
      debrisInterval: 6.5,
      puddleCount: 4,
      waveInterval: 22,
      maxFloodRatio: 0.14,
      phases: [
        { atProgress: 0, label: 'Rising Gale', wind: 0.45, rain: 0.45, darkness: 0.25 },
        { atProgress: 0.3, label: 'Heavy Downpour', wind: 0.64, rain: 0.75, darkness: 0.42 },
        { atProgress: 0.65, label: 'Squall Line Battering', wind: 0.85, rain: 0.92, darkness: 0.52 },
        { atProgress: 0.9, label: 'Storm Front Passing', wind: 0.55, rain: 0.5, darkness: 0.32 }
      ]
    },
    tutorialSteps: [
      { id: 'barricades', text: 'Reinforce Shelter [1], build Wooden Barricades [2], and place a Sea Breakwater [3]!' },
      { id: 'repair', text: 'Press [R] near damaged structures to repair storm wear using Wood.' }
    ],
    objectives: [
      { id: 'build_shelter', label: 'Build a Shelter', type: 'structure_count', structure: 'shelter', target: 1 },
      { id: 'upgrade_shelter', label: 'Reinforce Shelter ([1] again)', type: 'shelter_upgraded', target: 1 },
      { id: 'build_barricades', label: 'Build Wooden Barricades (2)', type: 'structure_count', structure: 'barricade', target: 2 },
      { id: 'build_breakwater', label: 'Build a Sea Breakwater (1)', type: 'structure_count', structure: 'breakwater', target: 1 },
      { id: 'repair_once', label: 'Repair storm damage (1+)', type: 'repairs', target: 1 },
      { id: 'survive_storm', label: 'Keep Shelter intact through the storm', type: 'survive_time', target: 1 }
    ],
    victoryQuote: 'Your barricades held firm against the squall line. Brace yourself—a hurricane is forming offshore!'
  },

  3: {
    id: 3,
    code: 'LEVEL 3',
    title: 'Ultimate Hurricane',
    subtitle: 'Scarce supplies, lightning, flooding waves, and a Category-5 finale.',
    difficulty: 'HARD',
    difficultyRank: 3,
    durationSeconds: 135,
    islandScale: 0.88,
    hungerDrainPerSec: 0.95,
    thirstDrainPerSec: 1.05,
    startingInventory: { wood: 4, stone: 3, food: 1, water: 1 },
    startingVitals: { health: 100, hunger: 78, thirst: 78 },
    allowedStructures: ['shelter', 'barricade', 'breakwater', 'lightning_rod'],
    allowShelterUpgrade: true,
    resources: {
      woodNodes: 6,
      stoneNodes: 4,
      foodNodes: 3,
      waterNodes: 2,
      yieldRange: { wood: [1, 2], stone: [1, 2], food: [1, 2], water: [1, 2] },
      respawnSeconds: 24,
      flotsamInterval: 12
    },
    weather: {
      baseWind: 0.68,
      peakWind: 1.25,
      rainIntensity: 1.0,
      gustInterval: 8.5,
      gustDuration: 4.5,
      shelterDamagePerSec: 1.05,
      lightningInterval: 7.2,
      debrisInterval: 6.4,
      puddleCount: 6,
      waveInterval: 11.5,
      maxFloodRatio: 0.34,
      phases: [
        { atProgress: 0, label: 'Outer Hurricane Bands', wind: 0.68, rain: 0.78, darkness: 0.45 },
        { atProgress: 0.28, label: 'Eyewall Surge & Lightning', wind: 0.96, rain: 0.95, darkness: 0.62 },
        { atProgress: 0.56, label: 'Eye of the Storm', wind: 0.26, rain: 0.18, darkness: 0.22 },
        { atProgress: 0.68, label: 'FINAL HURRICANE CLIMAX', wind: 1.25, rain: 1.0, darkness: 0.72, isClimax: true }
      ]
    },
    tutorialSteps: [
      { id: 'defenses', text: 'Build Breakwaters [3] against waves & a Lightning Rod [4] to ground strikes!' },
      { id: 'high_ground', text: 'Stay on high ground during surging waves and survive the Final Hurricane Climax!' }
    ],
    objectives: [
      { id: 'build_shelter', label: 'Build & Reinforce Shelter', type: 'shelter_upgraded', target: 1 },
      { id: 'build_barricades', label: 'Build Wooden Barricades (2)', type: 'structure_count', structure: 'barricade', target: 2 },
      { id: 'build_breakwaters', label: 'Build Sea Breakwaters (2)', type: 'structure_count', structure: 'breakwater', target: 2 },
      { id: 'build_rod', label: 'Build a Lightning Rod (1)', type: 'structure_count', structure: 'lightning_rod', target: 1 },
      { id: 'survive_hurricane', label: 'Survive the Ultimate Hurricane', type: 'survive_time', target: 1 }
    ],
    victoryQuote: 'Against impossible odds, you conquered the Ultimate Hurricane and emerged as a true Island Survivor!'
  }
};

export function getLevelConfig(levelId) {
  const id = Number(levelId);
  return LEVEL_CONFIGS[id] || LEVEL_CONFIGS[1];
}

export function getAllLevelConfigs() {
  return [LEVEL_CONFIGS[1], LEVEL_CONFIGS[2], LEVEL_CONFIGS[3]];
}

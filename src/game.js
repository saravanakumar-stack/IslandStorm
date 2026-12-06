import { getAllLevelConfigs, getLevelConfig, STRUCTURE_CATALOG } from './levels.js';
import { SaveManager } from './storage.js';
import { AudioManager } from './audio.js';
import { GameSimulation } from './simulation.js';
import { CanvasRenderer } from './renderer.js';
import { InputController } from './input.js';

const saveManager = new SaveManager();
const audio = new AudioManager(saveManager.data.muted, saveManager.data.volume);
audio.attachAutoplayUnlock();

const menuScreen = document.getElementById('menu-screen');
const gameScreen = document.getElementById('game-screen');
const levelCardsEl = document.getElementById('level-cards');
const campaignStarsEl = document.getElementById('campaign-stars');
const btnResumeRun = document.getElementById('btn-resume-run');
const testUnlockToggle = document.getElementById('test-unlock-toggle');
const resetSaveBtn = document.getElementById('btn-reset-save');

const canvas = document.getElementById('game-canvas');
const renderer = new CanvasRenderer(canvas);

// HUD elements
const hudLevelCode = document.getElementById('hud-level-code');
const hudLevelTitle = document.getElementById('hud-level-title');
const hudDifficulty = document.getElementById('hud-difficulty');
const hudWeatherPhase = document.getElementById('hud-weather-phase');
const hudTimer = document.getElementById('hud-timer');
const hudStormProgress = document.getElementById('hud-storm-progress');
const canvasStage = document.querySelector('.canvas-stage');
const btnTouchToggle = document.getElementById('btn-touch-toggle');
const btnPause = document.getElementById('btn-pause');
const volumeSlider = document.getElementById('volume-slider');
const btnMute = document.getElementById('btn-mute');
const btnBackMenu = document.getElementById('btn-back-menu');
const pauseModal = document.getElementById('pause-modal');
const btnResume = document.getElementById('btn-resume');
const btnPauseRetry = document.getElementById('btn-pause-retry');
const btnPauseMenu = document.getElementById('btn-pause-menu');

const valHealth = document.getElementById('val-health');
const valHunger = document.getElementById('val-hunger');
const valThirst = document.getElementById('val-thirst');
const barHealth = document.getElementById('bar-health');
const barHunger = document.getElementById('bar-hunger');
const barThirst = document.getElementById('bar-thirst');

const invWood = document.getElementById('inv-wood');
const invStone = document.getElementById('inv-stone');
const invFood = document.getElementById('inv-food');
const invWater = document.getElementById('inv-water');
const lowHealthVignette = document.getElementById('low-health-vignette');
const shelterStatusEl = document.getElementById('shelter-status');
const barShelter = document.getElementById('bar-shelter');
const campDurabilityEl = document.getElementById('camp-durability');
const tutorialBox = document.getElementById('tutorial-box');
const tutorialText = document.getElementById('tutorial-text');
const objectivesList = document.getElementById('objectives-list');
const alertsFeed = document.getElementById('alerts-feed');

const btnEat = document.getElementById('btn-eat');
const btnDrink = document.getElementById('btn-drink');
const btnGather = document.getElementById('btn-gather');
const btnShelter = document.getElementById('btn-build-shelter');
const labelShelter = document.getElementById('label-shelter');
const costShelter = document.getElementById('cost-shelter');
const btnBarricade = document.getElementById('btn-build-barricade');
const costBarricade = document.getElementById('cost-barricade');
const btnBreakwater = document.getElementById('btn-build-breakwater');
const costBreakwater = document.getElementById('cost-breakwater');
const btnRod = document.getElementById('btn-build-rod');
const costRod = document.getElementById('cost-rod');
const btnRepair = document.getElementById('btn-repair');
const touchJoystick = document.getElementById('touch-joystick');
const joystickKnob = document.getElementById('joystick-knob');
const mobGather = document.getElementById('mob-gather');
const mobEat = document.getElementById('mob-eat');
const mobDrink = document.getElementById('mob-drink');
const mobRepair = document.getElementById('mob-repair');
const mobPause = document.getElementById('mob-pause');

// Outcome modal
const outcomeModal = document.getElementById('outcome-modal');
const outcomeCard = document.getElementById('outcome-card');
const outcomeBadge = document.getElementById('outcome-badge');
const outcomeTitle = document.getElementById('outcome-title');
const outcomeQuote = document.getElementById('outcome-quote');
const outcomeStars = document.getElementById('outcome-stars');
const outcomeStats = document.getElementById('outcome-stats');
const btnNextLevel = document.getElementById('btn-next-level');
const btnRetryLevel = document.getElementById('btn-retry-level');
const btnModalMenu = document.getElementById('btn-modal-menu');
const levelTransition = document.getElementById('level-transition');
const transCode = document.getElementById('trans-code');
const transTitle = document.getElementById('trans-title');
const transSubtitle = document.getElementById('trans-subtitle');

let sim = null;
let animFrameId = null;
let lastFrameTime = 0;
let outcomeShown = false;
let paused = false;
let autoSaveTimer = 0;
let transitionTimer = null;
let victoryRevealTimer = null;
let previewType = null;
let previewX = null;
let previewY = null;
let prevInvCounts = { wood: -1, stone: -1, food: -1, water: -1 };
let completedObjectiveIds = new Set();
let lastObjectivesHtml = '';
let lastAlertsHtml = '';

const input = new InputController({
  isGameplayActive: () => gameScreen.classList.contains('active'),
  onAction: (code) => {
    if (!sim) return;
    if ((code === 'Escape' || code === 'KeyP' || code === 'F8') && sim.status === 'playing' && !outcomeShown) {
      togglePause();
      return;
    }
    if (paused || sim.status !== 'playing') return;
    if (code === 'Digit1' || code === 'F1') tryBuild('shelter', btnShelter);
    if (code === 'Digit2' || code === 'F2') tryBuild('barricade', btnBarricade);
    if (code === 'Digit3' || code === 'F3') tryBuild('breakwater', btnBreakwater);
    if (code === 'Digit4' || code === 'F4') tryBuild('lightning_rod', btnRod);
    if (code === 'KeyR' || code === 'F5') {
      const res = sim.repairNearest();
      triggerActionBtnFeedback(btnRepair, res.ok);
    }
    if (code === 'KeyQ' || code === 'F6') sim.consumeFood();
    if (code === 'KeyE' || code === 'F7') sim.consumeWater();
  }
});
input.attach();

function formatSeconds(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function formatCost(cost) {
  const short = { wood: 'W', stone: 'S', food: 'F', water: 'Wa' };
  return Object.entries(cost)
    .map(([k, v]) => `${v}${short[k] || k}`)
    .join(' · ');
}

function renderStars(count) {
  return '★'.repeat(count) + '☆'.repeat(3 - count);
}

function renderMenu() {
  campaignStarsEl.textContent = `Campaign Stars: ${saveManager.getTotalStars()} / 9 ★`;
  testUnlockToggle.checked = saveManager.data.testModeUnlockAll;

  const savedRun = saveManager.loadActiveRun();
  if (savedRun && saveManager.isLevelUnlocked(savedRun.levelId)) {
    const cfg = getLevelConfig(savedRun.levelId);
    const left = Math.max(0, cfg.durationSeconds - Number(savedRun.elapsed || 0));
    btnResumeRun.textContent = `▶ Resume ${cfg.code} (${formatSeconds(left)} left)`;
    btnResumeRun.classList.remove('hidden');
  } else {
    btnResumeRun.classList.add('hidden');
  }

  levelCardsEl.innerHTML = '';
  const featuresByLevel = {
    1: ['Tutorial & 4-resource gathering', 'Basic Shelter & vital management', 'Gentle wind & passing rain squall'],
    2: ['Stronger winds, rain & debris hazards', 'Reinforced Shelter, Barricades & Breakwater', 'Shelter damage & repair survival'],
    3: ['Extreme hurricane winds, lightning & floods', 'Full defense network & scarce supplies', 'Final Hurricane & Epic Victory Sequence']
  };

  for (const lvl of getAllLevelConfigs()) {
    const unlocked = saveManager.isLevelUnlocked(lvl.id);
    const prog = saveManager.data.levels[lvl.id];

    const card = document.createElement('article');
    card.className = `level-card${unlocked ? '' : ' locked'}`;
    card.innerHTML = `
      <div class="card-top">
        <span class="level-code">${lvl.code}</span>
        <span class="diff-badge diff-${lvl.difficulty.toLowerCase()}">${lvl.difficulty}</span>
      </div>
      <h2>${lvl.title}</h2>
      <p>${lvl.subtitle}</p>
      <ul class="level-features">
        ${featuresByLevel[lvl.id].map((f) => `<li>• ${f}</li>`).join('')}
      </ul>
      <div class="card-meta">
        <span>${prog.completed ? renderStars(prog.stars) : unlocked ? 'Ready to Play' : '🔒 Locked'}</span>
        <span>${prog.bestTime !== null ? `Best: ${formatSeconds(prog.bestTime)}` : `${lvl.durationSeconds}s Storm`}</span>
      </div>
      <button class="btn-primary" type="button" ${unlocked ? '' : 'disabled'} data-play-level="${lvl.id}">
        ${unlocked ? (prog.completed ? `Replay ${lvl.code}` : `Play ${lvl.code}`) : 'Complete Previous Level'}
      </button>
    `;
    levelCardsEl.appendChild(card);
  }
}

function persistActiveRun() {
  if (sim && sim.status === 'playing') {
    saveManager.saveActiveRun(sim.exportState());
  }
}

function togglePause(forceState = null) {
  if (!sim || sim.status !== 'playing') return;
  paused = forceState === null ? !paused : Boolean(forceState);
  pauseModal.classList.toggle('hidden', !paused);
  btnPause.textContent = paused ? '▶ Resume' : '⏸ Pause';
  audio.setMusicPaused(paused);
  if (paused) {
    persistActiveRun();
    input.reset();
    audio.updateStormAmbience(0, 0, false);
  }
}

function showMenu() {
  if (animFrameId) {
    cancelAnimationFrame(animFrameId);
    animFrameId = null;
  }
  if (victoryRevealTimer) {
    clearTimeout(victoryRevealTimer);
    victoryRevealTimer = null;
  }
  if (transitionTimer) {
    clearTimeout(transitionTimer);
    transitionTimer = null;
  }
  persistActiveRun();
  paused = false;
  pauseModal.classList.add('hidden');
  audio.stopMusic();
  audio.updateStormAmbience(0, 0, false);
  outcomeModal.classList.add('hidden');
  gameScreen.classList.remove('active');
  menuScreen.classList.add('active');
  renderMenu();
}

function createSimCallbacks() {
  return {
    gather: ({ resource }) => audio.playGather(resource),
    consume: ({ resource }) => audio.playConsume(resource),
    build: ({ upgraded }) => audio.playBuild(upgraded),
    repair: () => audio.playRepair(),
    damage: () => audio.playDamage(),
    thunder: () => audio.playThunder(),
    wave: () => audio.playWave(),
    victory: (stats) => handleVictory(stats),
    defeat: ({ reason }) => handleDefeat(reason)
  };
}

function playLevelTransition(cfg) {
  if (transitionTimer) clearTimeout(transitionTimer);
  transCode.textContent = `${cfg.code} · ${cfg.difficulty}`;
  transTitle.textContent = cfg.title;
  transSubtitle.textContent = cfg.subtitle;
  levelTransition.classList.remove('hidden');
  // Restart CSS animation cleanly
  levelTransition.style.animation = 'none';
  void levelTransition.offsetWidth;
  levelTransition.style.animation = '';
  transitionTimer = setTimeout(() => {
    levelTransition.classList.add('hidden');
  }, 1350);
}

function startLevel(levelId, snapshot = null) {
  if (victoryRevealTimer) {
    clearTimeout(victoryRevealTimer);
    victoryRevealTimer = null;
  }
  const cfg = getLevelConfig(snapshot ? snapshot.levelId : levelId);
  menuScreen.classList.remove('active');
  gameScreen.classList.add('active');
  outcomeModal.classList.add('hidden');
  pauseModal.classList.add('hidden');
  outcomeCard.classList.remove('epic-victory');
  outcomeShown = false;
  paused = false;
  autoSaveTimer = 0;
  prevInvCounts = { wood: -1, stone: -1, food: -1, water: -1 };
  completedObjectiveIds = new Set();
  lastObjectivesHtml = '';
  lastAlertsHtml = '';
  btnPause.textContent = '⏸ Pause';
  input.reset();

  audio.startAmbient();
  audio.startMusic(cfg.id);
  updateMuteButton();

  sim = snapshot
    ? GameSimulation.fromSnapshot(snapshot, { callbacks: createSimCallbacks() })
    : new GameSimulation(cfg.id, { callbacks: createSimCallbacks() });

  hudLevelCode.textContent = cfg.code;
  hudLevelTitle.textContent = cfg.title;
  hudDifficulty.textContent = cfg.difficulty;
  hudDifficulty.className = `diff-badge diff-${cfg.difficulty.toLowerCase()}`;

  renderer.resize();
  playLevelTransition(cfg);
  lastFrameTime = performance.now();
  if (animFrameId) cancelAnimationFrame(animFrameId);
  animFrameId = requestAnimationFrame(gameLoop);
}

function handleVictory(stats) {
  saveManager.clearActiveRun();
  const result = saveManager.recordVictory(sim.levelId, stats);

  if (sim.levelId === 3) {
    audio.playEpicVictory();
    // Let the sunrise/rainbow/confetti celebration play briefly before modal
    victoryRevealTimer = setTimeout(() => {
      victoryRevealTimer = null;
      if (sim && sim.levelId === 3 && sim.status === 'victory' && gameScreen.classList.contains('active')) {
        showVictoryModal(stats, result, true);
      }
    }, 1650);
  } else {
    audio.playLevelComplete();
    showVictoryModal(stats, result, false);
  }
}

function showVictoryModal(stats, result, isEpic) {
  if (outcomeShown) return;
  outcomeShown = true;
  outcomeCard.classList.toggle('epic-victory', isEpic);
  outcomeBadge.textContent = isEpic ? 'ULTIMATE VICTORY' : 'LEVEL COMPLETE';
  outcomeBadge.className = `outcome-badge${isEpic ? ' epic' : ''}`;
  outcomeTitle.textContent = isEpic
    ? 'You Survived the Ultimate Hurricane!'
    : `${sim.config.code}: ${sim.config.title} Cleared!`;
  outcomeQuote.textContent = sim.config.victoryQuote;
  outcomeStars.textContent = renderStars(result.stars);

  outcomeStats.innerHTML = `
    <div><strong>Time Survived:</strong> ${formatSeconds(stats.elapsedTime)}</div>
    <div><strong>Health Left:</strong> ${stats.healthRemaining}%</div>
    <div><strong>Shelter Integrity:</strong> ${stats.shelterIntegrity}%</div>
    <div><strong>Structures Built:</strong> ${stats.structuresBuilt}</div>
    <div><strong>Repairs Made:</strong> ${stats.repairs}</div>
    <div><strong>${isEpic ? 'Campaign Stars' : 'Next Level'}:</strong> ${
      isEpic ? `${saveManager.getTotalStars()} / 9 ★` : `Level ${result.nextLevel} Unlocked`
    }</div>
  `;

  if (result.nextLevel) {
    btnNextLevel.style.display = 'inline-block';
    btnNextLevel.textContent = `Continue to Level ${result.nextLevel} →`;
    btnNextLevel.onclick = () => startLevel(result.nextLevel);
  } else {
    btnNextLevel.style.display = 'none';
  }

  outcomeModal.classList.remove('hidden');
}

function handleDefeat(reason) {
  if (outcomeShown) return;
  saveManager.clearActiveRun();
  audio.playDefeat();
  outcomeShown = true;
  outcomeCard.classList.remove('epic-victory');
  outcomeBadge.textContent = 'SURVIVAL FAILED';
  outcomeBadge.className = 'outcome-badge defeat';
  outcomeTitle.textContent = `${sim.config.code} Failed`;
  outcomeQuote.textContent = reason;
  outcomeStars.textContent = '☆☆☆';
  const stats = sim.getSummaryStats();
  outcomeStats.innerHTML = `
    <div><strong>Time Lasted:</strong> ${formatSeconds(stats.elapsedTime)}</div>
    <div><strong>Structures Built:</strong> ${stats.structuresBuilt}</div>
  `;
  btnNextLevel.style.display = 'none';
  outcomeModal.classList.remove('hidden');
}

function updateHud() {
  if (!sim) return;

  const progressPct = Math.round(sim.getWeatherProgress() * 100);
  const remainingSec = Math.max(0, sim.config.durationSeconds - sim.elapsed);
  hudWeatherPhase.textContent = sim.weather.phaseLabel;
  hudWeatherPhase.parentElement.classList.toggle('climax', sim.weather.isClimax);
  hudTimer.textContent = `${formatSeconds(remainingSec)} left (${formatSeconds(sim.elapsed)}/${formatSeconds(sim.config.durationSeconds)})`;
  hudStormProgress.style.width = `${progressPct}%`;

  const hp = Math.round(sim.player.health);
  const hu = Math.round(sim.player.hunger);
  const th = Math.round(sim.player.thirst);
  valHealth.textContent = `${hp}%`;
  valHunger.textContent = `${hu}%`;
  valThirst.textContent = `${th}%`;
  valHealth.parentElement.classList.toggle('vital-low', hp < 35);
  valHunger.parentElement.classList.toggle('vital-low', hu < 25);
  valThirst.parentElement.classList.toggle('vital-low', th < 25);
  barHealth.style.width = `${hp}%`;
  barHunger.style.width = `${hu}%`;
  barThirst.style.width = `${th}%`;
  barHealth.classList.toggle('bar-low', hp < 35);
  barHunger.classList.toggle('bar-low', hu < 25);
  barThirst.classList.toggle('bar-low', th < 25);
  lowHealthVignette.classList.toggle('hidden', hp >= 35 || sim.status !== 'playing');

  const invPairs = [
    ['wood', invWood],
    ['stone', invStone],
    ['food', invFood],
    ['water', invWater]
  ];
  for (const [key, el] of invPairs) {
    const val = sim.inventory[key];
    el.textContent = val;
    if (prevInvCounts[key] !== -1 && prevInvCounts[key] !== val) {
      const card = el.closest('.inv-item');
      if (card) {
        card.classList.remove('inv-pop');
        void card.offsetWidth;
        card.classList.add('inv-pop');
        setTimeout(() => card.classList.remove('inv-pop'), 260);
      }
    }
    prevInvCounts[key] = val;
  }

  if (sim.structures.length === 0) {
    campDurabilityEl.textContent = 'Defenses: 0 standing';
  } else {
    const damagedCount = sim.structures.filter((s) => s.hp < s.maxHp * 0.75).length;
    const avgPct = Math.round(
      (sim.structures.reduce((acc, s) => acc + s.hp / s.maxHp, 0) / sim.structures.length) * 100
    );
    campDurabilityEl.textContent = damagedCount > 0
      ? `Structures: ${avgPct}% avg (${damagedCount} need repair)`
      : `Structures: ${sim.structures.length} standing (${avgPct}%)`;
  }
  const shelter = sim.getShelter();
  if (!shelter) {
    shelterStatusEl.textContent = 'No shelter built yet';
    barShelter.style.width = '0%';
  } else {
    const label = shelter.upgraded ? 'Reinforced Shelter' : 'Basic Shelter';
    shelterStatusEl.textContent = `${label}: ${Math.round(shelter.hp)}/${shelter.maxHp} HP${
      sim.player.inShelter ? ' (Sheltered)' : ''
    }`;
    barShelter.style.width = `${Math.round((shelter.hp / shelter.maxHp) * 100)}%`;
  }

  const hint = sim.getActiveTutorialHint();
  tutorialBox.style.display = hint ? 'flex' : 'none';
  tutorialText.textContent = hint;

  // Objectives & completion notifications
  const objs = sim.getObjectivesStatus();
  for (const o of objs) {
    if (o.done && !completedObjectiveIds.has(o.id)) {
      completedObjectiveIds.add(o.id);
      if (sim.elapsed > 0.2) {
        sim.addAlert(`✓ Objective Complete: ${o.label}`, 'success');
      }
    }
  }
  const nextObjHtml = objs
    .map((o) => {
      const progressText = o.type === 'survive_time' ? `${o.current}%` : `${o.current}/${o.target}`;
      return `<li class="${o.done ? 'done' : ''}"><span>${o.done ? '✓' : '○'} ${o.label}</span><strong>${progressText}</strong></li>`;
    })
    .join('');
  if (nextObjHtml !== lastObjectivesHtml) {
    lastObjectivesHtml = nextObjHtml;
    objectivesList.innerHTML = nextObjHtml;
  }

  // Alerts (DOM-diffed)
  const nextAlertsHtml = sim.alerts
    .map((a) => `<div class="alert-toast ${a.severity}">${a.text}</div>`)
    .join('');
  if (nextAlertsHtml !== lastAlertsHtml) {
    lastAlertsHtml = nextAlertsHtml;
    alertsFeed.innerHTML = nextAlertsHtml;
  }

  // Build dock availability
  const shelterCheck = sim.canBuild('shelter');
  if (shelter && sim.config.allowShelterUpgrade) {
    labelShelter.textContent = shelter.upgraded ? 'Shelter Maxed' : 'Reinforce';
    costShelter.textContent = shelter.upgraded
      ? 'Reinforced'
      : formatCost(STRUCTURE_CATALOG.shelter.upgradeCost);
  } else {
    labelShelter.textContent = 'Basic Shelter';
    costShelter.textContent = formatCost(STRUCTURE_CATALOG.shelter.cost);
  }
  btnShelter.disabled = !shelterCheck.ok;

  btnBarricade.disabled = !sim.canBuild('barricade').ok;
  costBarricade.textContent = formatCost(STRUCTURE_CATALOG.barricade.cost);
  btnBarricade.title = sim.config.allowedStructures.includes('barricade')
    ? STRUCTURE_CATALOG.barricade.description
    : 'Unlocked in Level 2';

  btnBreakwater.disabled = !sim.canBuild('breakwater').ok;
  costBreakwater.textContent = formatCost(STRUCTURE_CATALOG.breakwater.cost);
  btnBreakwater.title = sim.config.allowedStructures.includes('breakwater')
    ? STRUCTURE_CATALOG.breakwater.description
    : 'Unlocked in Level 2';

  btnRod.disabled = !sim.canBuild('lightning_rod').ok;
  costRod.textContent = formatCost(STRUCTURE_CATALOG.lightning_rod.cost);
  btnRod.title = sim.config.allowedStructures.includes('lightning_rod')
    ? STRUCTURE_CATALOG.lightning_rod.description
    : 'Unlocked in Level 3';

  const hasDamaged = sim.structures.some((s) => s.hp < s.maxHp);
  const needsUrgentRepair = sim.structures.some((s) => s.hp < s.maxHp * 0.6);
  const repairDisabled = !hasDamaged || sim.inventory.wood < 1;
  btnRepair.disabled = repairDisabled;
  btnRepair.classList.toggle('urgent', needsUrgentRepair && sim.inventory.wood >= 1);
  btnEat.disabled = sim.inventory.food <= 0;
  btnDrink.disabled = sim.inventory.water <= 0;

  if (mobEat) mobEat.disabled = btnEat.disabled;
  if (mobDrink) mobDrink.disabled = btnDrink.disabled;
  if (mobRepair) mobRepair.disabled = repairDisabled;

  const nearNode = sim.player.nearestGatherableId
    ? sim.resources.find((r) => r.id === sim.player.nearestGatherableId)
    : null;
  const gatherSmall = btnGather.querySelector('small');
  if (gatherSmall) {
    gatherSmall.textContent = nearNode ? `Gather ${nearNode.type}` : 'Hold near node';
  }
  btnGather.classList.toggle('ready', Boolean(nearNode));
  if (mobGather) {
    mobGather.classList.toggle('ready', Boolean(nearNode));
  }
}

function gameLoop(now) {
  const dt = Math.max(0, Math.min(0.05, (now - lastFrameTime) / 1000));
  lastFrameTime = now;

  if (sim) {
    if (!paused) {
      const { moveX, moveY } = input.getMovementVector();
      const gather = input.isGatherHeld();

      sim.step(dt, { moveX, moveY, gather });
      autoSaveTimer += dt;
      if (autoSaveTimer >= 5) {
        autoSaveTimer = 0;
        persistActiveRun();
      }
      audio.updateStormAmbience(sim.weather.wind, sim.weather.rain, sim.status === 'playing');
      renderer.render(sim, dt, { previewType, previewX, previewY });
      updateHud();
    } else {
      renderer.render(sim, 0, null);
    }
  }

  animFrameId = requestAnimationFrame(gameLoop);
}

function updateMuteButton() {
  btnMute.textContent = audio.muted ? '🔇 Muted' : '🔊 Sound';
  if (volumeSlider) {
    volumeSlider.value = String(Math.round(audio.volume * 100));
  }
}

// Event bindings
levelCardsEl.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-play-level]');
  if (!btn) return;
  const levelId = Number(btn.getAttribute('data-play-level'));
  if (saveManager.isLevelUnlocked(levelId)) {
    startLevel(levelId);
  }
});

btnResumeRun.addEventListener('click', () => {
  const savedRun = saveManager.loadActiveRun();
  if (savedRun && saveManager.isLevelUnlocked(savedRun.levelId)) {
    startLevel(savedRun.levelId, savedRun);
  }
});

testUnlockToggle.addEventListener('change', () => {
  saveManager.setTestModeUnlockAll(testUnlockToggle.checked);
  renderMenu();
});

resetSaveBtn.addEventListener('click', () => {
  saveManager.reset();
  renderMenu();
});

btnTouchToggle.addEventListener('click', () => {
  const active = canvasStage.classList.toggle('force-touch');
  btnTouchToggle.textContent = active ? '🎮 Touch ON' : '🎮 Touch';
});

btnPause.addEventListener('click', () => togglePause());
btnResume.addEventListener('click', () => togglePause(false));
btnPauseRetry.addEventListener('click', () => sim && startLevel(sim.levelId));
btnPauseMenu.addEventListener('click', showMenu);
btnBackMenu.addEventListener('click', showMenu);
btnModalMenu.addEventListener('click', showMenu);
btnRetryLevel.addEventListener('click', () => sim && startLevel(sim.levelId));

btnMute.addEventListener('click', () => {
  audio.setMuted(!audio.muted);
  saveManager.setMuted(audio.muted);
  updateMuteButton();
});

volumeSlider.addEventListener('input', () => {
  const vol = Number(volumeSlider.value) / 100;
  audio.setVolume(vol);
  if (vol > 0 && audio.muted) {
    audio.setMuted(false);
    saveManager.setMuted(false);
  }
  saveManager.setVolume(vol);
  updateMuteButton();
});

function triggerActionBtnFeedback(btn, ok) {
  const cls = ok ? 'crafted-pop' : 'shake-warn';
  btn.classList.remove('crafted-pop', 'shake-warn');
  void btn.offsetWidth;
  btn.classList.add(cls);
}

function tryBuild(type, btn) {
  if (!sim) return;
  const res = sim.buildStructure(type, previewType === type ? previewX : null, previewType === type ? previewY : null);
  if (btn) triggerActionBtnFeedback(btn, res.ok);
  if (res.ok) {
    previewType = null;
    previewX = null;
    previewY = null;
  }
}

btnEat.addEventListener('click', () => sim && sim.consumeFood());
btnDrink.addEventListener('click', () => sim && sim.consumeWater());
btnShelter.addEventListener('click', () => tryBuild('shelter', btnShelter));
btnBarricade.addEventListener('click', () => tryBuild('barricade', btnBarricade));
btnBreakwater.addEventListener('click', () => tryBuild('breakwater', btnBreakwater));
btnRod.addEventListener('click', () => tryBuild('lightning_rod', btnRod));
btnRepair.addEventListener('click', () => {
  if (!sim) return;
  const res = sim.repairNearest();
  triggerActionBtnFeedback(btnRepair, res.ok);
});

for (const btn of [btnShelter, btnBarricade, btnBreakwater, btnRod]) {
  const sType = btn.getAttribute('data-structure');
  btn.addEventListener('pointerenter', () => {
    previewType = sType;
    previewX = null;
    previewY = null;
  });
  btn.addEventListener('pointerleave', () => {
    if (previewType === sType) previewType = null;
  });
}

btnGather.addEventListener('pointerdown', () => input.setGatherHeld(true));

// Mobile function buttons & analog virtual joystick
if (mobGather) {
  mobGather.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    input.setGatherHeld(true);
    mobGather.classList.add('active-hold');
  });
  const releaseMobGather = () => {
    input.setGatherHeld(false);
    mobGather.classList.remove('active-hold');
  };
  mobGather.addEventListener('pointerup', releaseMobGather);
  mobGather.addEventListener('pointercancel', releaseMobGather);
  window.addEventListener('pointerup', releaseMobGather);
}
if (mobEat) mobEat.addEventListener('click', () => sim && sim.consumeFood());
if (mobDrink) mobDrink.addEventListener('click', () => sim && sim.consumeWater());
if (mobRepair) {
  mobRepair.addEventListener('click', () => {
    if (!sim) return;
    const res = sim.repairNearest();
    triggerActionBtnFeedback(btnRepair, res.ok);
  });
}
if (mobPause) mobPause.addEventListener('click', () => togglePause());

for (const btn of document.querySelectorAll('.dpad-btn[data-dir]')) {
  const dir = btn.getAttribute('data-dir');
  const startDir = (e) => {
    e.preventDefault();
    input.setDirectionHeld(dir, true);
  };
  const stopDir = () => input.setDirectionHeld(dir, false);
  btn.addEventListener('pointerdown', startDir);
  btn.addEventListener('pointerup', stopDir);
  btn.addEventListener('pointercancel', stopDir);
  btn.addEventListener('pointerleave', stopDir);
}

if (touchJoystick && joystickKnob) {
  let joyPointerId = null;
  const maxRadius = 30;
  const updateJoystick = (clientX, clientY) => {
    const rect = touchJoystick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    input.setTouchMove(dx / maxRadius, dy / maxRadius);
  };
  const resetJoystick = () => {
    joyPointerId = null;
    joystickKnob.style.transform = 'translate(0px, 0px)';
    input.setTouchMove(0, 0);
  };
  touchJoystick.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    joyPointerId = e.pointerId;
    touchJoystick.setPointerCapture?.(e.pointerId);
    updateJoystick(e.clientX, e.clientY);
  });
  touchJoystick.addEventListener('pointermove', (e) => {
    if (joyPointerId !== e.pointerId) return;
    updateJoystick(e.clientX, e.clientY);
  });
  touchJoystick.addEventListener('pointerup', (e) => {
    if (joyPointerId === e.pointerId) resetJoystick();
  });
  touchJoystick.addEventListener('pointercancel', (e) => {
    if (joyPointerId === e.pointerId) resetJoystick();
  });
}
canvas.addEventListener('pointerdown', (e) => {
  if (!sim || sim.status !== 'playing' || paused) return;
  const world = renderer.viewportToWorld(e.clientX, e.clientY);
  const near = sim.resources.find(
    (r) =>
      r.available &&
      Math.hypot(r.x - world.x, r.y - world.y) <= 44 &&
      Math.hypot(r.x - sim.player.x, r.y - sim.player.y) <= 72
  );
  if (near) {
    input.setGatherHeld(true);
  }
});

window.addEventListener('beforeunload', persistActiveRun);
window.addEventListener('resize', () => renderer.resize());
if (typeof ResizeObserver !== 'undefined') {
  const ro = new ResizeObserver(() => renderer.resize());
  ro.observe(canvas);
}

// Expose clean debug/test hook for automated browser verification
window.__ISLAND_STORM__ = {
  get sim() { return sim; },
  saveManager,
  startLevel,
  showMenu
};

// Initialize menu & optional URL query test launch (?level=1|2|3&unlockAll=1)
const params = new URLSearchParams(window.location.search);
if (params.get('unlockAll') === '1') {
  saveManager.setTestModeUnlockAll(true);
}
updateMuteButton();
renderMenu();

const requestedLevel = Number(params.get('level'));
if (requestedLevel >= 1 && requestedLevel <= 3 && saveManager.isLevelUnlocked(requestedLevel)) {
  startLevel(requestedLevel);
}

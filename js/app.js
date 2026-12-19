const STORAGE_KEYS = {
  THEME: 'wq_theme',
  STATS: 'wq_stats_v1',
  SCORE_FMT: 'wq_score_fmt',
  SHOW_LABELS: 'wq_show_labels',
  SHOW_LOCS: 'wq_show_locs',
  AUTO_PAN: 'wq_auto_pan',
};

const STOP_WORDS = new Set(['the', 'and', 'a', 'an']);

const CONTINENT_ORDER = [
  'Europe',
  'Asia',
  'Africa',
  'North America',
  'South America',
  'Oceania',
];

const SCOPE_DEFAULT_SECONDS = {
  all: 900, // 15:00 — exact Sporcle Countries of the World timer
  Africa: 600,
  Asia: 540,
  Europe: 480,
  'North America': 300,
  Oceania: 240,
  'South America': 180,
};

const CAMERA_PRESETS = {
  world: [0, 0, 1600, 840],
  europe: [735, 118, 990, 295],
  asia: [910, 165, 1445, 555],
  africa: [675, 270, 1085, 665],
  namerica: [185, 95, 600, 445],
  caribbean: [442, 330, 568, 430],
  samerica: [415, 410, 665, 765],
  oceania: [1215, 405, 1595, 745],
};

const SCOPE_TO_CAMERA = {
  all: 'world',
  Europe: 'europe',
  Asia: 'asia',
  Africa: 'africa',
  'North America': 'namerica',
  'South America': 'samerica',
  Oceania: 'oceania',
};

// Ambiguous short queries that novices often type without specifying which country
const AMBIGUOUS_HINTS = {
  congo: 'Specify: "DRC" / "Dem. Rep. of the Congo" or "Republic of the Congo"',
  korea: 'Specify: "North Korea" or "South Korea"',
  'virgin islands': 'Territories are not separate sovereign states in the 197 list',
  england: 'Part of "United Kingdom" (UK)',
  scotland: 'Part of "United Kingdom" (UK)',
  wales: 'Part of "United Kingdom" (UK)',
  'northern ireland': 'Part of "United Kingdom" (UK)',
  greenland: 'Constituent territory of "Denmark"',
  'puerto rico': 'Territory of "United States"',
};

function normalizeAnswer(raw) {
  if (!raw) return '';
  const folded = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’‘`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  if (!folded) return '';
  const tokens = folded
    .split(/\s+/)
    .map((t) => (t === 'saint' ? 'st' : t))
    .filter((t) => !STOP_WORDS.has(t));

  return tokens.join(' ');
}

function formatSeconds(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

// ================= APPLICATION STATE =================
const state = {
  worldData: null,
  countriesById: new Map(),
  autoAliasMap: new Map(),
  enterAliasMap: new Map(),

  // Game lifecycle: 'idle' | 'playing' | 'paused' | 'ended'
  phase: 'idle',
  mode: 'timer', // 'timer' | 'stopwatch'
  scope: 'all', // 'all' | continent | 'missed'
  activeIds: new Set(),
  guessedIds: new Set(),
  lastMissedIds: [],

  totalSeconds: 900,
  remainingSeconds: 900,
  elapsedSeconds: 0,
  timerInterval: null,
  lastTickMs: 0,

  scoreFormat: 'numeric', // 'numeric' | 'percent' | 'both'
  checklistFilter: 'all', // 'all' | 'guessed' | 'missed'

  showLabels: true,
  showLocations: true,
  autoPan: false,

  giveUpConfirmTimer: null,
  recentAccepted: null, // { id, timeMs }
  toastTimer: null,

  // SVG Camera state (1600 x 840 coordinate space)
  cam: {
    k: 1,
    tx: 0,
    ty: 0,
    animFrame: null,
  },
};

// ================= DOM REFERENCES =================
const dom = {
  quizSubtitle: document.getElementById('quizSubtitle'),
  statsBtn: document.getElementById('statsBtn'),
  helpBtn: document.getElementById('helpBtn'),
  themeToggleBtn: document.getElementById('themeToggleBtn'),
  themeLabel: document.getElementById('themeLabel'),

  pregameControls: document.getElementById('pregameControls'),
  playBtn: document.getElementById('playBtn'),
  modeSelect: document.getElementById('modeSelect'),
  scopeSelect: document.getElementById('scopeSelect'),

  activeInputGroup: document.getElementById('activeInputGroup'),
  inputShell: document.getElementById('inputShell'),
  countryInput: document.getElementById('countryInput'),
  clearInputBtn: document.getElementById('clearInputBtn'),
  inputFeedback: document.getElementById('inputFeedback'),

  postgameHud: document.getElementById('postgameHud'),
  replayHudBtn: document.getElementById('replayHudBtn'),
  practiceMissedHudBtn: document.getElementById('practiceMissedHudBtn'),
  shareHudBtn: document.getElementById('shareHudBtn'),

  scoreCard: document.getElementById('scoreCard'),
  scoreFormatBtn: document.getElementById('scoreFormatBtn'),
  scoreDisplay: document.getElementById('scoreDisplay'),
  timerLabel: document.getElementById('timerLabel'),
  timerDisplay: document.getElementById('timerDisplay'),
  hudGameBtns: document.getElementById('hudGameBtns'),
  pauseBtn: document.getElementById('pauseBtn'),
  giveUpBtn: document.getElementById('giveUpBtn'),

  progressBarTrack: document.getElementById('progressBarTrack'),
  progressFill: document.getElementById('progressFill'),

  summaryBanner: document.getElementById('summaryBanner'),
  summaryBadge: document.getElementById('summaryBadge'),
  summaryHeadline: document.getElementById('summaryHeadline'),
  summarySubtext: document.getElementById('summarySubtext'),
  summaryStatsRow: document.getElementById('summaryStatsRow'),

  regionTabs: document.getElementById('regionTabs'),
  zoomInBtn: document.getElementById('zoomInBtn'),
  zoomOutBtn: document.getElementById('zoomOutBtn'),
  zoomResetBtn: document.getElementById('zoomResetBtn'),

  mapViewport: document.getElementById('mapViewport'),
  worldSvg: document.getElementById('worldSvg'),
  cameraGroup: document.getElementById('cameraGroup'),
  oceanSphere: document.getElementById('oceanSphere'),
  graticuleLayer: document.getElementById('graticuleLayer'),
  neutralLayer: document.getElementById('neutralLayer'),
  countriesLayer: document.getElementById('countriesLayer'),
  microstatesLayer: document.getElementById('microstatesLayer'),
  markersLayer: document.getElementById('markersLayer'),
  labelsLayer: document.getElementById('labelsLayer'),

  loadingOverlay: document.getElementById('loadingOverlay'),
  pauseOverlay: document.getElementById('pauseOverlay'),
  resumeBtn: document.getElementById('resumeBtn'),
  mapTooltip: document.getElementById('mapTooltip'),
  recentToast: document.getElementById('recentToast'),

  toggleLabels: document.getElementById('toggleLabels'),
  toggleLocations: document.getElementById('toggleLocations'),
  toggleAutoPan: document.getElementById('toggleAutoPan'),
  legendMissed: document.getElementById('legendMissed'),

  checklistFilters: document.getElementById('checklistFilters'),
  filterMissedBtn: document.getElementById('filterMissedBtn'),
  continentsGrid: document.getElementById('continentsGrid'),

  statsModal: document.getElementById('statsModal'),
  statsModalBody: document.getElementById('statsModalBody'),
  helpModal: document.getElementById('helpModal'),
};

// Per-country SVG & checklist DOM cache for O(1) updates
const countryDom = new Map();

// ================= PREFERENCES & LOCAL STATS =================
function loadPreferences() {
  try {
    const theme = localStorage.getItem(STORAGE_KEYS.THEME) === 'light' ? 'light' : 'dark';
    applyTheme(theme);

    const fmt = localStorage.getItem(STORAGE_KEYS.SCORE_FMT);
    if (fmt === 'numeric' || fmt === 'percent' || fmt === 'both') {
      state.scoreFormat = fmt;
    }

    const lbl = localStorage.getItem(STORAGE_KEYS.SHOW_LABELS);
    if (lbl !== null) state.showLabels = lbl === '1';
    dom.toggleLabels.checked = state.showLabels;

    const loc = localStorage.getItem(STORAGE_KEYS.SHOW_LOCS);
    if (loc !== null) state.showLocations = loc === '1';
    dom.toggleLocations.checked = state.showLocations;

    const pan = localStorage.getItem(STORAGE_KEYS.AUTO_PAN);
    if (pan !== null) state.autoPan = pan === '1';
    dom.toggleAutoPan.checked = state.autoPan;
  } catch (_) {
    applyTheme('dark');
  }
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  dom.themeLabel.textContent = theme === 'dark' ? 'Dark' : 'Light';
  try {
    localStorage.setItem(STORAGE_KEYS.THEME, theme);
  } catch (_) {}
}

function loadStats() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.STATS);
    if (raw) return JSON.parse(raw);
  } catch (_) {}
  return {
    gamesPlayed: 0,
    worldGamesPlayed: 0,
    bestWorldScore: 0,
    bestWorldTimeSec: null,
    totalWorldPctSum: 0,
    perfectRuns: 0,
  };
}

function saveStats(stats) {
  try {
    localStorage.setItem(STORAGE_KEYS.STATS, JSON.stringify(stats));
  } catch (_) {}
}

// ================= INITIALIZATION & MAP RENDERING =================
async function init() {
  loadPreferences();
  bindEvents();

  try {
    const resp = await fetch('./data/world-197.json');
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    state.worldData = data;

    for (const c of data.countries) {
      state.countriesById.set(c.id, c);
      for (const alias of c.aliases) {
        const key = normalizeAnswer(alias);
        if (key) {
          state.autoAliasMap.set(key, c.id);
          state.enterAliasMap.set(key, c.id);
        }
      }
      for (const eAlias of c.enterAliases || []) {
        const key = normalizeAnswer(eAlias);
        if (key && !state.enterAliasMap.has(key)) {
          state.enterAliasMap.set(key, c.id);
        }
      }
    }

    buildMapSvg(data);
    applyScopeSelection('all');
    syncTogglesUI();
    dom.loadingOverlay.classList.add('hidden');
  } catch (err) {
    console.error('Failed to load map data:', err);
    dom.loadingOverlay.innerHTML = `<p style="color:#f87171;font-weight:700">Failed to load world map data. Please refresh.</p>`;
  }
}

function buildMapSvg(data) {
  const ns = 'http://www.w3.org/2000/svg';
  dom.oceanSphere.setAttribute('d', data.spherePath);
  dom.graticuleLayer.setAttribute('d', data.graticulePath);
  dom.neutralLayer.setAttribute('d', data.neutralPath);

  const countriesFrag = document.createDocumentFragment();
  const microFrag = document.createDocumentFragment();
  const markersFrag = document.createDocumentFragment();
  const labelsFrag = document.createDocumentFragment();

  for (const c of data.countries) {
    // 1. Main country geographic path
    const pathEl = document.createElementNS(ns, 'path');
    pathEl.setAttribute('d', c.path);
    pathEl.setAttribute('class', 'country-path');
    pathEl.dataset.id = c.id;
    countriesFrag.appendChild(pathEl);

    // 2. Microstate / small island ring node so tiny islands/microstates are visible at 1x zoom
    let microEl = null;
    if (c.isSmall) {
      microEl = document.createElementNS(ns, 'circle');
      microEl.setAttribute('cx', c.cx);
      microEl.setAttribute('cy', c.cy);
      microEl.setAttribute('r', '4.2');
      microEl.setAttribute('class', 'micro-node');
      microEl.dataset.id = c.id;
      microFrag.appendChild(microEl);
    }

    // 3. ? Location marker pin (hidden once country is guessed)
    const markerG = document.createElementNS(ns, 'g');
    markerG.setAttribute('class', 'loc-marker');
    markerG.setAttribute('transform', `translate(${c.cx}, ${c.cy})`);
    const pinCircle = document.createElementNS(ns, 'circle');
    pinCircle.setAttribute('r', c.isSmall ? '2.5' : '2.8');
    markerG.appendChild(pinCircle);
    markersFrag.appendChild(markerG);

    // 4. Country name text label (shown when guessed or post-game missed)
    const labelEl = document.createElementNS(ns, 'text');
    labelEl.setAttribute('x', c.cx);
    labelEl.setAttribute('y', c.cy);
    labelEl.setAttribute('class', 'map-label hidden');
    labelEl.textContent = c.name;
    labelsFrag.appendChild(labelEl);

    countryDom.set(c.id, {
      pathEl,
      microEl,
      pinCircle,
      markerG,
      labelEl,
      slotEl: null,
      slotNameEl: null,
    });
  }

  dom.countriesLayer.appendChild(countriesFrag);
  dom.microstatesLayer.appendChild(microFrag);
  dom.markersLayer.appendChild(markersFrag);
  dom.labelsLayer.appendChild(labelsFrag);

  buildChecklistDOM();
  updateZoomDependentSizes();
}

function buildChecklistDOM() {
  dom.continentsGrid.innerHTML = '';
  const frag = document.createDocumentFragment();

  for (const continent of CONTINENT_ORDER) {
    const list = state.worldData.countries
      .filter((c) => c.continent === continent)
      .sort((a, b) => a.name.localeCompare(b.name));

    const card = document.createElement('div');
    card.className = 'continent-card';
    card.dataset.continent = continent;

    card.innerHTML = `
      <div class="continent-card-header">
        <div class="continent-title-row">
          <h3 class="continent-name">${continent}</h3>
          <span class="continent-count" data-cont-count="${continent}">0 / ${list.length}</span>
        </div>
        <div class="continent-bar">
          <div class="continent-bar-fill" data-cont-bar="${continent}" style="width: 0%"></div>
        </div>
      </div>
      <div class="slots-grid"></div>
    `;

    const slotsGrid = card.querySelector('.slots-grid');
    list.forEach((c, idx) => {
      const slot = document.createElement('div');
      slot.className = 'country-slot';
      slot.dataset.id = c.id;
      slot.innerHTML = `
        <span class="slot-num">${idx + 1}.</span>
        <span class="slot-name">&bull; &bull; &bull;</span>
      `;
      slot.addEventListener('click', () => handleCountryFocusClick(c.id));
      slotsGrid.appendChild(slot);

      const refs = countryDom.get(c.id);
      if (refs) {
        refs.slotEl = slot;
        refs.slotNameEl = slot.querySelector('.slot-name');
      }
    });

    frag.appendChild(card);
  }

  dom.continentsGrid.appendChild(frag);
}

// ================= SCOPE, TIMER & SCORE DISPLAY =================
function applyScopeSelection(scopeVal, customIds = null) {
  state.scope = scopeVal;
  state.activeIds.clear();

  if (customIds && customIds.length > 0) {
    customIds.forEach((id) => state.activeIds.add(id));
  } else if (scopeVal === 'all') {
    for (const c of state.worldData.countries) state.activeIds.add(c.id);
  } else {
    for (const c of state.worldData.countries) {
      if (c.continent === scopeVal) state.activeIds.add(c.id);
    }
  }

  const totalCount = state.activeIds.size;
  if (scopeVal === 'missed') {
    state.totalSeconds = Math.max(120, Math.min(900, totalCount * 12));
    dom.quizSubtitle.textContent = `Practice Missed Mode — ${totalCount} countries`;
  } else if (scopeVal === 'all') {
    state.totalSeconds = SCOPE_DEFAULT_SECONDS.all;
    dom.quizSubtitle.textContent = 'Can you name all 197 sovereign countries?';
  } else {
    state.totalSeconds = SCOPE_DEFAULT_SECONDS[scopeVal] || 480;
    dom.quizSubtitle.textContent = `${scopeVal} Region Quiz — ${totalCount} countries`;
  }

  state.remainingSeconds = state.totalSeconds;
  state.elapsedSeconds = 0;

  // Dim non-active countries & hide their ? markers
  for (const [id, refs] of countryDom.entries()) {
    const active = state.activeIds.has(id);
    refs.pathEl.style.opacity = active ? '1' : '0.32';
    if (refs.microEl) refs.microEl.style.opacity = active ? '1' : '0.15';
    refs.markerG.classList.toggle('hidden-marker', !active);
    if (refs.slotEl) {
      refs.slotEl.classList.toggle('hidden', !active);
    }
  }

  // Hide continent cards that have 0 active countries
  document.querySelectorAll('.continent-card').forEach((card) => {
    const cont = card.dataset.continent;
    const anyActive = state.worldData.countries.some(
      (c) => c.continent === cont && state.activeIds.has(c.id)
    );
    card.classList.toggle('hidden', !anyActive);
  });

  if (SCOPE_TO_CAMERA[scopeVal]) {
    animateCameraToPreset(SCOPE_TO_CAMERA[scopeVal]);
  }

  updateScoreUI();
  updateTimerUI();
  updateContinentHeadersUI();
}

function updateScoreUI() {
  const got = state.guessedIds.size;
  const total = state.activeIds.size || 197;
  const pct = total > 0 ? Math.round((got / total) * 100) : 0;

  if (state.scoreFormat === 'numeric') {
    dom.scoreDisplay.textContent = `${got} / ${total}`;
  } else if (state.scoreFormat === 'percent') {
    dom.scoreDisplay.textContent = `${pct}%`;
  } else {
    dom.scoreDisplay.textContent = `${got}/${total} (${pct}%)`;
  }

  const pctExact = total > 0 ? (got / total) * 100 : 0;
  dom.progressFill.style.width = `${pctExact.toFixed(2)}%`;
  dom.progressBarTrack.setAttribute('aria-valuemax', String(total));
  dom.progressBarTrack.setAttribute('aria-valuenow', String(got));
}

function updateTimerUI() {
  const isStopwatch = state.mode === 'stopwatch';
  dom.timerLabel.textContent = isStopwatch ? 'Stopwatch' : 'Timer';

  if (isStopwatch) {
    dom.timerDisplay.textContent = formatSeconds(state.elapsedSeconds);
    dom.timerDisplay.classList.remove('low-time');
  } else {
    dom.timerDisplay.textContent = formatSeconds(state.remainingSeconds);
    const isLow = state.phase === 'playing' && state.remainingSeconds <= 60;
    dom.timerDisplay.classList.toggle('low-time', isLow);
  }
}

function updateContinentHeadersUI() {
  for (const continent of CONTINENT_ORDER) {
    const activeInCont = state.worldData.countries.filter(
      (c) => c.continent === continent && state.activeIds.has(c.id)
    );
    const guessedInCont = activeInCont.filter((c) => state.guessedIds.has(c.id));
    const countEl = document.querySelector(`[data-cont-count="${continent}"]`);
    const barEl = document.querySelector(`[data-cont-bar="${continent}"]`);
    if (countEl) countEl.textContent = `${guessedInCont.length} / ${activeInCont.length}`;
    if (barEl) {
      const w = activeInCont.length > 0 ? (guessedInCont.length / activeInCont.length) * 100 : 0;
      barEl.style.width = `${w.toFixed(1)}%`;
    }
  }
}

// ================= GAME LIFECYCLE =================
function startGame(customScope = null, customIds = null) {
  clearInterval(state.timerInterval);
  resetGiveUpConfirm();

  state.mode = dom.modeSelect.value;
  const targetScope = customScope || dom.scopeSelect.value;

  // Reset board visual classes
  state.guessedIds.clear();
  state.checklistFilter = 'all';
  setChecklistFilter('all');

  for (const [, refs] of countryDom.entries()) {
    refs.pathEl.classList.remove('guessed', 'missed', 'just-guessed');
    if (refs.microEl) refs.microEl.classList.remove('guessed', 'missed', 'just-guessed');
    refs.labelEl.classList.add('hidden');
    refs.labelEl.classList.remove('missed-label');
    if (refs.slotEl) {
      refs.slotEl.classList.remove('slot-guessed', 'slot-missed');
      refs.slotNameEl.textContent = '• • •';
    }
  }

  applyScopeSelection(targetScope, customIds);

  state.phase = 'playing';
  document.body.classList.remove('is-paused');
  dom.pauseOverlay.classList.add('hidden');
  dom.summaryBanner.classList.add('hidden');
  dom.legendMissed.classList.add('hidden');
  dom.filterMissedBtn.classList.add('hidden');

  dom.pregameControls.classList.add('hidden');
  dom.postgameHud.classList.add('hidden');
  dom.activeInputGroup.classList.remove('hidden');
  dom.hudGameBtns.classList.remove('hidden');

  dom.countryInput.value = '';
  dom.clearInputBtn.classList.add('hidden');
  setFeedback('', '');
  dom.countryInput.focus();

  state.lastTickMs = performance.now();
  state.timerInterval = setInterval(onTimerTick, 200);
}

function onTimerTick() {
  if (state.phase !== 'playing') return;
  const now = performance.now();
  const dt = (now - state.lastTickMs) / 1000;
  if (dt < 0.25) return;

  const wholeSecs = Math.floor(dt);
  if (wholeSecs >= 1) {
    state.lastTickMs += wholeSecs * 1000;
    if (state.mode === 'stopwatch') {
      state.elapsedSeconds += wholeSecs;
      updateTimerUI();
    } else {
      state.remainingSeconds = Math.max(0, state.remainingSeconds - wholeSecs);
      updateTimerUI();
      if (state.remainingSeconds <= 0) {
        endGame('timeout');
      }
    }
  }
}

function pauseGame() {
  if (state.phase !== 'playing') return;
  state.phase = 'paused';
  document.body.classList.add('is-paused');
  dom.pauseOverlay.classList.remove('hidden');
  dom.mapTooltip.classList.add('hidden');
}

function resumeGame() {
  if (state.phase !== 'paused') return;
  state.phase = 'playing';
  state.lastTickMs = performance.now();
  document.body.classList.remove('is-paused');
  dom.pauseOverlay.classList.add('hidden');
  dom.countryInput.focus();
}

function handleGiveUpClick() {
  if (state.phase !== 'playing' && state.phase !== 'paused') return;
  if (!dom.giveUpBtn.classList.contains('confirming')) {
    dom.giveUpBtn.classList.add('confirming');
    dom.giveUpBtn.textContent = 'Confirm Give Up?';
    state.giveUpConfirmTimer = setTimeout(resetGiveUpConfirm, 3000);
    return;
  }
  resetGiveUpConfirm();
  endGame('giveup');
}

function resetGiveUpConfirm() {
  clearTimeout(state.giveUpConfirmTimer);
  dom.giveUpBtn.classList.remove('confirming');
  dom.giveUpBtn.textContent = 'Give Up';
}

function endGame(reason) {
  clearInterval(state.timerInterval);
  state.phase = 'ended';
  document.body.classList.remove('is-paused');
  dom.pauseOverlay.classList.add('hidden');

  const missed = [];
  for (const id of state.activeIds) {
    if (!state.guessedIds.has(id)) {
      missed.push(id);
      const c = state.countriesById.get(id);
      const refs = countryDom.get(id);
      if (refs && c) {
        refs.pathEl.classList.add('missed');
        if (refs.microEl) refs.microEl.classList.add('missed');
        refs.markerG.classList.add('hidden-marker');
        refs.labelEl.classList.remove('hidden');
        refs.labelEl.classList.add('missed-label');
        if (refs.slotEl) {
          refs.slotEl.classList.add('slot-missed');
          refs.slotNameEl.textContent = `${c.flag} ${c.name}`;
        }
      }
    }
  }

  state.lastMissedIds = missed;

  dom.activeInputGroup.classList.add('hidden');
  dom.hudGameBtns.classList.add('hidden');
  dom.postgameHud.classList.remove('hidden');

  if (missed.length > 0) {
    dom.legendMissed.classList.remove('hidden');
    dom.filterMissedBtn.classList.remove('hidden');
    dom.filterMissedBtn.textContent = `Missed (${missed.length})`;
    dom.practiceMissedHudBtn.classList.remove('hidden');
    dom.practiceMissedHudBtn.textContent = `Practice Missed (${missed.length})`;
  } else {
    dom.practiceMissedHudBtn.classList.add('hidden');
  }

  state.recentAccepted = null;
  updateZoomDependentSizes();
  recordAndRenderSummary(reason, missed.length);
}

function recordAndRenderSummary(reason, missedCount) {
  const got = state.guessedIds.size;
  const total = state.activeIds.size;
  const pct = total > 0 ? Math.round((got / total) * 100) : 0;
  const timeSpent =
    state.mode === 'stopwatch'
      ? state.elapsedSeconds
      : state.totalSeconds - state.remainingSeconds;

  const stats = loadStats();
  stats.gamesPlayed += 1;
  let isNewBest = false;

  if (state.scope === 'all' && total === 197) {
    stats.worldGamesPlayed += 1;
    stats.totalWorldPctSum += pct;
    if (got > stats.bestWorldScore) {
      stats.bestWorldScore = got;
      isNewBest = true;
    }
    if (got === 197) {
      stats.perfectRuns += 1;
      if (stats.bestWorldTimeSec === null || timeSpent < stats.bestWorldTimeSec) {
        stats.bestWorldTimeSec = timeSpent;
        isNewBest = true;
      }
    }
  }
  saveStats(stats);

  if (reason === 'win') {
    dom.summaryBadge.textContent = isNewBest ? 'Perfect Score • Personal Best!' : 'Perfect Score!';
  } else if (reason === 'timeout') {
    dom.summaryBadge.textContent = "Time's Up";
  } else {
    dom.summaryBadge.textContent = 'Quiz Ended';
  }

  dom.summaryHeadline.textContent = `You named ${got} of ${total} countries (${pct}%)`;
  dom.summarySubtext.textContent =
    missedCount === 0
      ? `Incredible! You completed the entire map in ${formatSeconds(timeSpent)}.`
      : `${missedCount} missed ${missedCount === 1 ? 'country is' : 'countries are'} now highlighted in red on the map and continent list below.`;

  dom.summaryStatsRow.innerHTML = `
    <div class="mini-stat">
      <div class="mini-stat-label">Score</div>
      <div class="mini-stat-val">${got}/${total}</div>
    </div>
    <div class="mini-stat">
      <div class="mini-stat-label">Accuracy</div>
      <div class="mini-stat-val">${pct}%</div>
    </div>
    <div class="mini-stat">
      <div class="mini-stat-label">Time Used</div>
      <div class="mini-stat-val">${formatSeconds(timeSpent)}</div>
    </div>
    ${
      state.scope === 'all'
        ? `<div class="mini-stat">
            <div class="mini-stat-label">Best (197)</div>
            <div class="mini-stat-val">${stats.bestWorldScore}/197</div>
          </div>`
        : ''
    }
  `;

  dom.summaryBanner.classList.remove('hidden');
}

// ================= TYPING & AUTO-ACCEPT ENGINE =================
function handleInputEvent() {
  if (state.phase !== 'playing') return;

  const raw = dom.countryInput.value;
  dom.clearInputBtn.classList.toggle('hidden', raw.length === 0);

  const norm = normalizeAnswer(raw);
  if (!norm) {
    setFeedback('', '');
    return;
  }

  // Guard against fast-typist trailing word right after auto-accepting "Vatican" or "St. Vincent"
  if (state.recentAccepted && performance.now() - state.recentAccepted.timeMs < 1400) {
    if (state.recentAccepted.id === 'VA' && norm === 'city') {
      dom.countryInput.value = '';
      dom.clearInputBtn.classList.add('hidden');
      return;
    }
    if (state.recentAccepted.id === 'VC' && norm === 'grenadines') {
      dom.countryInput.value = '';
      dom.clearInputBtn.classList.add('hidden');
      return;
    }
  }

  const matchedId = state.autoAliasMap.get(norm);
  if (matchedId && state.activeIds.has(matchedId)) {
    if (!state.guessedIds.has(matchedId)) {
      acceptCountry(matchedId);
      return;
    }
    // Already guessed! Keep text intact so prefixes like "Niger" -> "Nigeria" or "Guinea" -> "Guinea-Bissau" work seamlessly
    const c = state.countriesById.get(matchedId);
    setFeedback(`✓ Already found: ${c.flag} ${c.name}`, 'fb-warn');
    return;
  }

  if (AMBIGUOUS_HINTS[norm]) {
    setFeedback(AMBIGUOUS_HINTS[norm], 'fb-hint');
    return;
  }

  setFeedback('', '');
}

function handleInputKeyDown(e) {
  if (e.key === 'Escape') {
    dom.countryInput.value = '';
    dom.clearInputBtn.classList.add('hidden');
    setFeedback('', '');
    return;
  }

  if (e.key === 'Enter') {
    e.preventDefault();
    if (state.phase !== 'playing') return;
    const norm = normalizeAnswer(dom.countryInput.value);
    if (!norm) return;

    const matchedId = state.enterAliasMap.get(norm);
    if (matchedId && state.activeIds.has(matchedId)) {
      if (!state.guessedIds.has(matchedId)) {
        acceptCountry(matchedId);
      } else {
        const c = state.countriesById.get(matchedId);
        dom.countryInput.value = '';
        dom.clearInputBtn.classList.add('hidden');
        flashInputShell('flash-duplicate');
        setFeedback(`✓ Already found: ${c.flag} ${c.name}`, 'fb-warn');
      }
      return;
    }

    if (AMBIGUOUS_HINTS[norm]) {
      setFeedback(AMBIGUOUS_HINTS[norm], 'fb-hint');
    }
  }
}

function acceptCountry(id) {
  const c = state.countriesById.get(id);
  if (!c) return;

  state.guessedIds.add(id);
  state.recentAccepted = { id, timeMs: performance.now() };

  // Clear input immediately
  dom.countryInput.value = '';
  dom.clearInputBtn.classList.add('hidden');
  flashInputShell('flash-correct');
  setFeedback(`+1 ${c.flag} ${c.name} (${c.continent})`, 'fb-success');
  showRecentMapToast(`${c.flag} ${c.name}`);

  // Update map & checklist elements in O(1)
  const refs = countryDom.get(id);
  if (refs) {
    refs.pathEl.classList.remove('just-guessed');
    void refs.pathEl.getBoundingClientRect(); // restart CSS keyframe if needed
    refs.pathEl.classList.add('guessed', 'just-guessed');

    if (refs.microEl) {
      refs.microEl.classList.add('guessed', 'just-guessed');
    }
    refs.markerG.classList.add('hidden-marker');
    refs.labelEl.classList.remove('hidden');

    if (refs.slotEl) {
      refs.slotEl.classList.add('slot-guessed');
      refs.slotNameEl.textContent = `${c.flag} ${c.name}`;
    }
  }

  applyChecklistFilterVisibility();
  updateScoreUI();
  updateContinentHeadersUI();
  updateZoomDependentSizes();

  if (state.autoPan && c.bbox) {
    panCameraToCountry(c);
  }

  // Check victory!
  if (state.guessedIds.size >= state.activeIds.size) {
    endGame('win');
  }
}

function flashInputShell(cls) {
  dom.inputShell.classList.remove('flash-correct', 'flash-duplicate');
  void dom.inputShell.offsetWidth;
  dom.inputShell.classList.add(cls);
  setTimeout(() => dom.inputShell.classList.remove(cls), 320);
}

function setFeedback(msg, cls) {
  dom.inputFeedback.textContent = msg;
  dom.inputFeedback.className = `input-feedback ${cls || ''}`.trim();
}

function showRecentMapToast(text) {
  clearTimeout(state.toastTimer);
  dom.recentToast.textContent = `✓ ${text}`;
  dom.recentToast.classList.remove('hidden');
  state.toastTimer = setTimeout(() => {
    dom.recentToast.classList.add('hidden');
  }, 2200);
}

// ================= MAP ZOOM, PAN & CAMERA =================
function applyCameraTransform() {
  const { k, tx, ty } = state.cam;
  dom.cameraGroup.setAttribute('transform', `translate(${tx.toFixed(2)}, ${ty.toFixed(2)}) scale(${k.toFixed(4)})`);
  updateZoomDependentSizes();
}

function updateZoomDependentSizes() {
  const k = state.cam.k;
  const labelFontPx = (9.5 / Math.pow(k, 0.72)).toFixed(2);
  const labelStrokePx = (2.6 / Math.pow(k, 0.75)).toFixed(2);
  const pinRadius = (2.7 / Math.pow(k, 0.68)).toFixed(2);
  const microRadius = (4.1 / Math.pow(k, 0.62)).toFixed(2);
  const recentId = state.recentAccepted?.id || null;

  for (const [id, refs] of countryDom.entries()) {
    const c = state.countriesById.get(id);
    const area = c ? c.area : 100;
    const minZoomForLabel = area >= 55 ? 1.0 : area >= 12 ? 1.75 : 2.9;
    const shouldHideLod = k < minZoomForLabel && id !== recentId;

    refs.labelEl.classList.toggle('lod-hidden', shouldHideLod);
    refs.labelEl.style.fontSize = `${labelFontPx}px`;
    refs.labelEl.style.strokeWidth = `${labelStrokePx}px`;
    refs.pinCircle.setAttribute('r', pinRadius);
    if (refs.microEl) {
      refs.microEl.setAttribute('r', microRadius);
    }
  }
}

function clampCamera(k, tx, ty) {
  const clampedK = Math.max(1, Math.min(14, k));
  const minTx = 1600 - 1600 * clampedK;
  const minTy = 840 - 840 * clampedK;
  return {
    k: clampedK,
    tx: Math.min(0, Math.max(minTx, tx)),
    ty: Math.min(0, Math.max(minTy, ty)),
  };
}

function zoomAtSvgPoint(factor, svgX, svgY) {
  cancelAnimationFrame(state.cam.animFrame);
  const oldK = state.cam.k;
  const newK = Math.max(1, Math.min(14, oldK * factor));
  const ratio = newK / oldK;
  const nextTx = svgX - (svgX - state.cam.tx) * ratio;
  const nextTy = svgY - (svgY - state.cam.ty) * ratio;
  const clamped = clampCamera(newK, nextTx, nextTy);
  state.cam.k = clamped.k;
  state.cam.tx = clamped.tx;
  state.cam.ty = clamped.ty;
  applyCameraTransform();
}

function animateCameraToBox(box, maxZoom = 7.5) {
  const [x0, y0, x1, y1] = box;
  const bw = Math.max(20, x1 - x0);
  const bh = Math.max(20, y1 - y0);
  const targetK = Math.max(1, Math.min(maxZoom, Math.min(1600 / (bw * 1.25), 840 / (bh * 1.25))));
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const rawTx = 800 - cx * targetK;
  const rawTy = 420 - cy * targetK;
  const target = clampCamera(targetK, rawTx, rawTy);

  cancelAnimationFrame(state.cam.animFrame);
  const startK = state.cam.k;
  const startTx = state.cam.tx;
  const startTy = state.cam.ty;
  const startTime = performance.now();
  const duration = 320;

  function step(now) {
    const t = Math.min(1, (now - startTime) / duration);
    const ease = 1 - Math.pow(1 - t, 3);
    state.cam.k = startK + (target.k - startK) * ease;
    state.cam.tx = startTx + (target.tx - startTx) * ease;
    state.cam.ty = startTy + (target.ty - startTy) * ease;
    applyCameraTransform();
    if (t < 1) {
      state.cam.animFrame = requestAnimationFrame(step);
    }
  }
  state.cam.animFrame = requestAnimationFrame(step);
}

function animateCameraToPreset(presetName) {
  const box = CAMERA_PRESETS[presetName] || CAMERA_PRESETS.world;
  document.querySelectorAll('.region-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.cam === presetName);
  });
  if (presetName === 'world') {
    animateCameraToBox([0, 0, 1600, 840], 1);
  } else {
    animateCameraToBox(box, 8);
  }
}

function panCameraToCountry(c) {
  if (!c.bbox) return;
  document.querySelectorAll('.region-tab').forEach((btn) => btn.classList.remove('active'));
  animateCameraToBox(c.bbox, 6.2);
}

function clientToSvgCoords(clientX, clientY) {
  const rect = dom.worldSvg.getBoundingClientRect();
  if (!rect.width || !rect.height) return [800, 420];
  // Account for preserveAspectRatio="xMidYMid meet"
  const scale = Math.min(rect.width / 1600, rect.height / 840);
  const offsetX = (rect.width - 1600 * scale) / 2;
  const offsetY = (rect.height - 840 * scale) / 2;
  const sx = (clientX - rect.left - offsetX) / scale;
  const sy = (clientY - rect.top - offsetY) / scale;
  return [sx, sy];
}

// ================= INTERACTIONS, TOOLTIPS & MODALS =================
function isCountryRevealed(id) {
  return state.guessedIds.has(id) || state.phase === 'ended';
}

function handleCountryFocusClick(id) {
  if (!isCountryRevealed(id)) return;
  const c = state.countriesById.get(id);
  if (!c) return;
  dom.mapViewport.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  panCameraToCountry(c);
  showRecentMapToast(`${c.flag} ${c.name} — Capital: ${c.capital}`);
}

function syncTogglesUI() {
  dom.labelsLayer.classList.toggle('hide-all', !state.showLabels);
  dom.markersLayer.classList.toggle('hide-all', !state.showLocations);
}

function setChecklistFilter(filterVal) {
  state.checklistFilter = filterVal;
  dom.checklistFilters.querySelectorAll('.filter-pill').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.filter === filterVal);
  });
  applyChecklistFilterVisibility();
}

function applyChecklistFilterVisibility() {
  for (const [id, refs] of countryDom.entries()) {
    if (!refs.slotEl) continue;
    if (!state.activeIds.has(id)) {
      refs.slotEl.classList.add('hidden');
      continue;
    }
    const isGuessed = state.guessedIds.has(id);
    if (state.checklistFilter === 'guessed') {
      refs.slotEl.classList.toggle('hidden', !isGuessed);
    } else if (state.checklistFilter === 'missed') {
      refs.slotEl.classList.toggle('hidden', isGuessed);
    } else {
      refs.slotEl.classList.remove('hidden');
    }
  }
}

function openStatsModal() {
  const s = loadStats();
  const avgPct =
    s.worldGamesPlayed > 0 ? Math.round(s.totalWorldPctSum / s.worldGamesPlayed) : 0;
  const bestTimeStr =
    s.bestWorldTimeSec !== null ? formatSeconds(s.bestWorldTimeSec) : '—';

  dom.statsModalBody.innerHTML = `
    <div class="stats-grid">
      <div class="stat-box">
        <div class="stat-box-val">${s.bestWorldScore} / 197</div>
        <div class="stat-box-lbl">Best World Score</div>
      </div>
      <div class="stat-box">
        <div class="stat-box-val">${avgPct}%</div>
        <div class="stat-box-lbl">Average World Score</div>
      </div>
      <div class="stat-box">
        <div class="stat-box-val">${s.gamesPlayed}</div>
        <div class="stat-box-lbl">Total Quizzes Played</div>
      </div>
      <div class="stat-box">
        <div class="stat-box-val">${bestTimeStr}</div>
        <div class="stat-box-lbl">Fastest 197/197 Time</div>
      </div>
    </div>
    <p style="margin:0;font-size:0.8rem;color:var(--text-muted);text-align:center;">
      Stats are stored locally in your browser. Perfect 197/197 runs: <strong>${s.perfectRuns}</strong>
    </p>
  `;
  dom.statsModal.classList.remove('hidden');
}

async function copyShareScore() {
  const got = state.guessedIds.size;
  const total = state.activeIds.size;
  const pct = total > 0 ? Math.round((got / total) * 100) : 0;
  const timeSpent =
    state.mode === 'stopwatch'
      ? state.elapsedSeconds
      : state.totalSeconds - state.remainingSeconds;
  const label = state.scope === 'all' ? 'World (197)' : state.scope;
  const text = `🌍 Countries of the World Quiz [${label}]: ${got}/${total} (${pct}%) in ${formatSeconds(timeSpent)}!\n${window.location.href}`;

  try {
    await navigator.clipboard.writeText(text);
    const orig = dom.shareHudBtn.textContent;
    dom.shareHudBtn.textContent = 'Copied!';
    setTimeout(() => {
      dom.shareHudBtn.textContent = orig;
    }, 1800);
  } catch (_) {
    showRecentMapToast('Score copied!');
  }
}

// ================= EVENT BINDINGS =================
function bindEvents() {
  // Theme toggle
  dom.themeToggleBtn.addEventListener('click', () => {
    const curr = document.documentElement.getAttribute('data-theme');
    applyTheme(curr === 'dark' ? 'light' : 'dark');
  });

  // Start / Replay / Practice Missed / Share
  dom.playBtn.addEventListener('click', () => startGame());
  dom.replayHudBtn.addEventListener('click', () => {
    if (state.scope === 'missed') {
      startGame('all');
    } else {
      startGame(state.scope);
    }
  });
  dom.practiceMissedHudBtn.addEventListener('click', () => {
    if (state.lastMissedIds.length > 0) {
      startGame('missed', [...state.lastMissedIds]);
    }
  });
  dom.shareHudBtn.addEventListener('click', copyShareScore);

  // Pre-game setup dropdowns update preview immediately
  dom.modeSelect.addEventListener('change', () => {
    if (state.phase === 'idle') {
      state.mode = dom.modeSelect.value;
      updateTimerUI();
    }
  });
  dom.scopeSelect.addEventListener('change', () => {
    if (state.phase === 'idle' && state.worldData) {
      applyScopeSelection(dom.scopeSelect.value);
    }
  });

  // Typing input
  dom.countryInput.addEventListener('input', handleInputEvent);
  dom.countryInput.addEventListener('keydown', handleInputKeyDown);
  dom.clearInputBtn.addEventListener('click', () => {
    dom.countryInput.value = '';
    dom.clearInputBtn.classList.add('hidden');
    setFeedback('', '');
    dom.countryInput.focus();
  });

  // Score format toggle
  dom.scoreCard.addEventListener('click', () => {
    const order = ['numeric', 'percent', 'both'];
    const next = order[(order.indexOf(state.scoreFormat) + 1) % order.length];
    state.scoreFormat = next;
    try {
      localStorage.setItem(STORAGE_KEYS.SCORE_FMT, next);
    } catch (_) {}
    updateScoreUI();
  });

  // Pause / Resume / Give Up
  dom.pauseBtn.addEventListener('click', pauseGame);
  dom.resumeBtn.addEventListener('click', resumeGame);
  dom.giveUpBtn.addEventListener('click', handleGiveUpClick);

  // Map toggles (Answer Labels, Answer Locations, Follow Guesses)
  dom.toggleLabels.addEventListener('change', () => {
    state.showLabels = dom.toggleLabels.checked;
    try {
      localStorage.setItem(STORAGE_KEYS.SHOW_LABELS, state.showLabels ? '1' : '0');
    } catch (_) {}
    syncTogglesUI();
  });
  dom.toggleLocations.addEventListener('change', () => {
    state.showLocations = dom.toggleLocations.checked;
    try {
      localStorage.setItem(STORAGE_KEYS.SHOW_LOCS, state.showLocations ? '1' : '0');
    } catch (_) {}
    syncTogglesUI();
  });
  dom.toggleAutoPan.addEventListener('change', () => {
    state.autoPan = dom.toggleAutoPan.checked;
    try {
      localStorage.setItem(STORAGE_KEYS.AUTO_PAN, state.autoPan ? '1' : '0');
    } catch (_) {}
  });

  // Checklist filters
  dom.checklistFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('.filter-pill');
    if (btn && btn.dataset.filter) {
      setChecklistFilter(btn.dataset.filter);
    }
  });

  // Region camera tabs & zoom buttons
  dom.regionTabs.addEventListener('click', (e) => {
    const tab = e.target.closest('.region-tab');
    if (tab && tab.dataset.cam) {
      animateCameraToPreset(tab.dataset.cam);
    }
  });
  dom.zoomInBtn.addEventListener('click', () => zoomAtSvgPoint(1.45, 800, 420));
  dom.zoomOutBtn.addEventListener('click', () => zoomAtSvgPoint(1 / 1.45, 800, 420));
  dom.zoomResetBtn.addEventListener('click', () => animateCameraToPreset('world'));

  // Wheel zoom on map
  dom.mapViewport.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const [sx, sy] = clientToSvgCoords(e.clientX, e.clientY);
      const factor = e.deltaY < 0 ? 1.22 : 1 / 1.22;
      document.querySelectorAll('.region-tab').forEach((b) => b.classList.remove('active'));
      zoomAtSvgPoint(factor, sx, sy);
    },
    { passive: false }
  );

  // Pointer drag pan on map + country hover tooltip
  let isDragging = false;
  let dragStartClient = [0, 0];
  let dragStartCam = [0, 0];
  let movedPx = 0;

  dom.mapViewport.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    isDragging = true;
    movedPx = 0;
    dragStartClient = [e.clientX, e.clientY];
    dragStartCam = [state.cam.tx, state.cam.ty];
    dom.mapViewport.classList.add('dragging');
    dom.mapViewport.setPointerCapture(e.pointerId);
  });

  dom.mapViewport.addEventListener('pointermove', (e) => {
    if (isDragging) {
      const dxClient = e.clientX - dragStartClient[0];
      const dyClient = e.clientY - dragStartClient[1];
      movedPx = Math.hypot(dxClient, dyClient);

      const rect = dom.worldSvg.getBoundingClientRect();
      const scale = Math.min(rect.width / 1600, rect.height / 840) || 1;
      const next = clampCamera(
        state.cam.k,
        dragStartCam[0] + dxClient / scale,
        dragStartCam[1] + dyClient / scale
      );
      state.cam.tx = next.tx;
      state.cam.ty = next.ty;
      applyCameraTransform();
      dom.mapTooltip.classList.add('hidden');
      return;
    }

    // Hover tooltip for revealed countries (never spoils unguessed countries!)
    const hit = e.target.closest('[data-id]');
    const cid = hit ? hit.dataset.id : null;
    if (cid && isCountryRevealed(cid) && state.phase !== 'paused') {
      const c = state.countriesById.get(cid);
      if (c) {
        const statusBadge = state.guessedIds.has(cid)
          ? '<span style="color:var(--primary)">✓ Guessed</span>'
          : '<span style="color:var(--danger)">✗ Missed</span>';
        dom.mapTooltip.innerHTML = `
          <div class="tooltip-title">${c.flag} ${c.name}</div>
          <div class="tooltip-meta">${c.continent} &bull; Capital: ${c.capital} &bull; ${statusBadge}</div>
        `;
        const vpRect = dom.mapViewport.getBoundingClientRect();
        dom.mapTooltip.style.left = `${e.clientX - vpRect.left}px`;
        dom.mapTooltip.style.top = `${e.clientY - vpRect.top}px`;
        dom.mapTooltip.classList.remove('hidden');
        return;
      }
    }
    dom.mapTooltip.classList.add('hidden');
  });

  const endDrag = (e) => {
    if (!isDragging) return;
    isDragging = false;
    dom.mapViewport.classList.remove('dragging');
    if (movedPx < 5) {
      const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-id]');
      if (hit && hit.dataset.id && isCountryRevealed(hit.dataset.id)) {
        handleCountryFocusClick(hit.dataset.id);
      }
    }
  };
  dom.mapViewport.addEventListener('pointerup', endDrag);
  dom.mapViewport.addEventListener('pointercancel', endDrag);
  dom.mapViewport.addEventListener('pointerleave', () => {
    dom.mapTooltip.classList.add('hidden');
  });

  // Modals
  dom.statsBtn.addEventListener('click', openStatsModal);
  dom.helpBtn.addEventListener('click', () => dom.helpModal.classList.remove('hidden'));
  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById(btn.dataset.close)?.classList.add('hidden');
    });
  });
  [dom.statsModal, dom.helpModal].forEach((modal) => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.add('hidden');
    });
  });

  // Global keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      dom.statsModal.classList.add('hidden');
      dom.helpModal.classList.add('hidden');
    }
    if (e.key === '/' && state.phase === 'playing' && document.activeElement !== dom.countryInput) {
      e.preventDefault();
      dom.countryInput.focus();
    }
  });
}

init();

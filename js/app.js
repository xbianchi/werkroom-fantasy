import {
  POINT_MAP,
  drawSeasonMiniChallenges,
  pickMiniChallengeWinner,
  pickRandomLipSyncSong,
  getSignatureStyle,
  getChallengePoolForMode,
  getPerformerArchetype,
  evaluateChallengePlacements,
  resolveLipSyncOutcome,
  simulateStaggeredFinale
} from './engine.js';
import { exportTrackRecordPng, buildTextSummary } from './export.js';
import { buildSpecialModePlan } from './special-mode.js';
import { flipReorderRows, transitionScreen } from './broadcast-fx.js';
import {
  renderHubSections,
  mountQueenAutocomplete,
  getControlConfig,
  renderInteractiveLipSync,
  renderMiniChallengeScreen,
  animateCounter
} from './ux-upgrades.js';
const STORAGE_KEYS = {
  CATALOG: 'wf_queen_catalog_v6',
  STATE: 'wf_season_state_v6',
  PRESETS: 'wf_cast_presets_v1'
};

const STAT_KEYS = ['acting', 'comedy', 'design', 'dance', 'singing', 'lipsync', 'talent', 'improv'];

const MODE_LABELS = {
  gauntlet: 'Points Gauntlet & Finale',
  regular: 'Regular Season',
  legacy: 'Lip Sync for Your Legacy',
  assassin: 'Lip Sync Assassin',
  beaver: 'Golden Beaver',
  nonelim: 'All-Winners Points',
  lalaparuza: 'Lip Sync LaLaPaRuZa',
  teams: 'Teams / Pairs Mode',
  smackdown: 'Lip Sync Smackdown',
  rudemption: 'Rudemption Season',
  'comedy-circuit': 'Comedy & Improv Circuit',
  'design-ball': 'Design & Ball Extravaganza',
 'survival-points': 'Points + Elimination Hybrid',
  special: 'Werkroom Gauntlet & Divisions'
};

const ELIMINATION_MODES = new Set([
  'regular',
  'legacy',
  'special',
  'assassin',
  'beaver',
  'lalaparuza',
  'teams',
  'smackdown',
  'rudemption',
  'comedy-circuit',
  'design-ball',
  'survival-points'
]);

let catalog = [];
let presets = [];
let editingSeasonQueenId = null;
let lipSyncIntervalId = null;

let state = {
  mode: 'gauntlet',
  screen: 'hub',
  cast: [],
  config: {
    seasonName: 'Werkroom Fantasy: All-Universe Season 1',
    judgingMode: 'auto',
    premiereType: 'regular',
    finaleType: 'gauntlet',
    miniChallenges: true,
    morale: false,
    doubleTwists: true,
    midSeasonStats: true,
    returningQueen: false,
    numChallenges: 8
  },
  stepIndex: 0,
  steps: [],
  finished: false
};

function clearLipSyncTimer() {
  if (lipSyncIntervalId) {
    clearInterval(lipSyncIntervalId);
    lipSyncIntervalId = null;
  }
}

function clampStat(val) {
  return Math.max(1, Math.min(15, Number(val) || 8));
}

function getInitials(name = '') {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || 'WF';
}

function renderAvatar(queen, sizeClass = '', ringClass = '') {
  const initials = getInitials(queen.name);
  const src = queen.image || '';
  if (src) {
    return `<div class="queen-avatar ${sizeClass} ${ringClass}">
      <img src="${src}" alt="${queen.name}" onerror="this.remove(); this.parentElement.textContent='${initials}';" />
    </div>`;
  }
  return `<div class="queen-avatar ${sizeClass} ${ringClass}">${initials}</div>`;
}

function renderPerformerSilhouette(queen) {
  const arch = getPerformerArchetype(queen);
  const bodyAnimClass = arch.kind === 'dance' ? 'sil-dance' : arch.kind === 'comedy' ? 'sil-comedy' : 'sil-vocal';
  return `
    <div class="sil-spotlight-card">
      <svg class="sil-svg ${bodyAnimClass}" viewBox="0 0 120 146" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <!-- Flowing hair strands -->
        <g class="sil-hair-group">
          <path d="M56 26C38 14 22 24 14 44C24 38 35 36 44 42C30 44 20 56 18 72C29 62 39 56 48 58" fill="#090207" />
          <path d="M65 26C84 12 102 22 108 42C96 36 85 36 76 42C90 45 100 57 102 74C91 63 80 57 71 59" fill="#090207" />
          <path d="M48 24C52 10 68 10 72 24C75 33 70 40 60 40C50 40 45 33 48 24Z" fill="#090207" />
        </g>
        <!-- Head & neck -->
        <circle cx="60" cy="31" r="9.5" fill="#090207" />
        <path d="M56 39H64L65 47H55L56 39Z" fill="#090207" />
        <!-- Hourglass torso & fitted silhouette -->
        <path d="M46 49C53 47 67 47 74 49L70 66C64 71 64 77 72 84L76 98H44L48 84C56 77 56 71 50 66L46 49Z" fill="#090207" />
        <!-- Expressive arms -->
        ${
          arch.kind === 'dance'
            ? `<path d="M47 51C32 45 22 30 16 20" stroke="#090207" stroke-width="6.5" stroke-linecap="round" />
               <path d="M73 51C86 58 94 74 98 88" stroke="#090207" stroke-width="6.5" stroke-linecap="round" />`
            : arch.kind === 'comedy'
              ? `<path d="M47 51C31 58 22 72 18 86" stroke="#090207" stroke-width="6.5" stroke-linecap="round" />
                 <path d="M73 51C88 42 98 28 104 16" stroke="#090207" stroke-width="6.5" stroke-linecap="round" />`
              : `<path d="M47 51C34 62 28 74 26 86" stroke="#090207" stroke-width="6.5" stroke-linecap="round" />
                 <path d="M73 51C86 38 92 22 95 10" stroke="#090207" stroke-width="6.5" stroke-linecap="round" />`
        }
        <!-- Hip-out / split / heeled legs -->
        ${
          arch.kind === 'dance'
            ? `<path d="M49 98L24 134L14 138" stroke="#090207" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round" />
               <path d="M71 98L94 132L106 136" stroke="#090207" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round" />`
            : `<path d="M50 98L42 135L32 139" stroke="#090207" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round" />
               <path d="M70 98L84 135L96 139" stroke="#090207" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round" />`
        }
      </svg>
      <span class="perf-move-tag">${arch.label}</span>
    </div>
  `;
}

function renderChallengeBanner(epNum, challengeName, subText = '') {
  return `
    <div class="stage-challenge-banner anim-pop">
      <span class="stage-ep-label">EPISODE ${epNum} · CHALLENGE</span>
      <div class="stage-main-title">${challengeName}</div>
      ${subText ? `<span class="stage-sub-pill">${subText}</span>` : ''}
    </div>
  `;
}

async function loadCatalog() {
  let savedList = [];
  const saved = localStorage.getItem(STORAGE_KEYS.CATALOG);
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) savedList = parsed;
    } catch (_) {}
  }

  try {
    const res = await fetch(`data/queens.json?v=${Date.now()}`, { cache: 'no-store' });
    const freshJson = await res.json();
    if (Array.isArray(freshJson) && freshJson.length > 0) {
      const freshIds = new Set(freshJson.map((q) => q.id));
      const customAdded = savedList.filter((q) => q.isCustom && !freshIds.has(q.id));
      catalog = [...customAdded, ...freshJson];
      saveCatalog();
      return;
    }
  } catch (err) {
    console.error('Could not load data/queens.json:', err);
  }

  catalog = savedList;
}

function loadPresets() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PRESETS);
    presets = raw ? JSON.parse(raw) : [];
  } catch (_) {
    presets = [];
  }
}

function savePresets() {
  localStorage.setItem(STORAGE_KEYS.PRESETS, JSON.stringify(presets));
}

function saveCatalog() {
  localStorage.setItem(STORAGE_KEYS.CATALOG, JSON.stringify(catalog));
}

function saveState() {
  localStorage.setItem(STORAGE_KEYS.STATE, JSON.stringify(state));
}

function showScreen(screenId) {
  clearLipSyncTimer();
  state.screen = screenId;
  document.querySelectorAll('.screen').forEach((el) => el.classList.remove('active'));
  const target = document.getElementById(`screen-${screenId}`);
  if (target) target.classList.add('active');

  document.querySelectorAll('.nav-pill').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.screen === screenId);
  });

  if (screenId === 'roster') renderRosterScreen();
  if (screenId === 'cast') renderCastScreen();
  if (screenId === 'config') renderConfigScreen();
  if (screenId === 'stage') renderStageStep();
  if (screenId === 'track') renderTrackRecord();
  saveState();
}

/* ---------------- ROSTER DATABASE ---------------- */
function renderRosterScreen() {
  const query = (document.getElementById('dbSearchInput').value || '').toLowerCase().trim();
  const filtered = catalog.filter(
    (q) => q.name.toLowerCase().includes(query) || (q.franchise || '').toLowerCase().includes(query)
  );
  document.getElementById('dbCountBadge').textContent = `${catalog.length} Queens`;

  const listEl = document.getElementById('dbQueensList');
  listEl.innerHTML = filtered
    .map((q) => {
      const st = q.stats || {};
      const preview = STAT_KEYS.map((k) => `${k.slice(0, 3).toUpperCase()}:${clampStat(st[k])}`).join(' ');
      return `
      <div class="db-item anim-pop">
        <div class="db-item-info">
          ${renderAvatar(q, 'small')}
          <div>
            <strong>${q.name}</strong>
            <div class="muted" style="font-size:0.76rem;">${q.franchise || 'Custom'} · ${q.image || 'No image'}</div>
            <div class="mini-stats-line">${preview}</div>
          </div>
        </div>
        <div class="header-actions">
          <button class="btn small secondary" data-edit-db="${q.id}">Edit</button>
          <button class="btn small ghost" data-del-db="${q.id}">Delete</button>
        </div>
      </div>`;
    })
    .join('');

  listEl.querySelectorAll('[data-edit-db]').forEach((btn) => {
    btn.addEventListener('click', () => populateQueenForm(btn.dataset.editDb));
  });
  listEl.querySelectorAll('[data-del-db]').forEach((btn) => {
    btn.addEventListener('click', () => {
      catalog = catalog.filter((item) => item.id !== btn.dataset.delDb);
      saveCatalog();
      renderRosterScreen();
    });
  });
}

function populateQueenForm(id) {
  const q = catalog.find((item) => item.id === id);
  if (!q) return;
  document.getElementById('dbQueenId').value = q.id;
  document.getElementById('dbQueenName').value = q.name;
  document.getElementById('dbQueenFranchise').value = q.franchise || '';
  document.getElementById('dbQueenImage').value = q.image || '';
  STAT_KEYS.forEach((k) => {
    document.getElementById(`stat-${k}`).value = clampStat((q.stats && q.stats[k]) ?? 8);
  });
}

function resetQueenForm() {
  document.getElementById('addQueenForm').reset();
  document.getElementById('dbQueenId').value = '';
  STAT_KEYS.forEach((k) => {
    document.getElementById(`stat-${k}`).value = 8;
  });
}

/* ---------------- BUILD CAST & PRESETS ---------------- */
function renderPresetsBar() {
  const box = document.getElementById('savedPresetsList');
  if (!presets.length) {
    box.innerHTML = `<span class="muted" style="font-size:0.78rem;">No saved presets yet.</span>`;
    return;
  }
  box.innerHTML = presets
    .map(
      (p, idx) => `
      <span class="preset-chip">
        <button data-load-preset="${idx}">${p.name} (${p.queenIds.length})</button>
        <button data-del-preset="${idx}" title="Delete preset">×</button>
      </span>`
    )
    .join('');

  box.querySelectorAll('[data-load-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = presets[Number(btn.dataset.loadPreset)];
      if (!preset) return;
      state.cast = [];
      preset.queenIds.forEach((qId) => addQueenToCast(qId));
      saveState();
      renderCastScreen();
    });
  });

  box.querySelectorAll('[data-del-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      presets.splice(Number(btn.dataset.delPreset), 1);
      savePresets();
      renderPresetsBar();
    });
  });
}

function renderCastScreen() {
  document.getElementById('selectedModeLabel').textContent = MODE_LABELS[state.mode] || state.mode;
  document.getElementById('castCount').textContent = state.cast.length;
  renderPresetsBar();

  const selectedGrid = document.getElementById('selectedCastGrid');
  selectedGrid.innerHTML = state.cast
    .map((q) => {
      const st = q.seasonStats || q.stats || {};
      const mini = `C:${clampStat(st.comedy)} D:${clampStat(st.dance)} DS:${clampStat(st.design)} LS:${clampStat(st.lipsync)}`;
      return `
      <div class="cast-member-card anim-pop">
        <div class="cast-actions-float">
          <button class="circle-mini-btn" title="Edit season stats (1-15)" data-edit-season-stats="${q.id}">✎</button>
          <button class="circle-mini-btn" title="Remove from cast" data-remove-cast="${q.id}">×</button>
        </div>
        ${renderAvatar(q, '')}
        <span class="cast-name-tag">${q.name}</span>
        <span class="cast-style-tag">${getSignatureStyle(q)}</span>
        <span class="mini-stats-line">${mini}</span>
      </div>`;
    })
    .join('');

  selectedGrid.querySelectorAll('[data-remove-cast]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.cast = state.cast.filter((item) => item.id !== btn.dataset.removeCast);
      saveState();
      renderCastScreen();
    });
  });

  selectedGrid.querySelectorAll('[data-edit-season-stats]').forEach((btn) => {
    btn.addEventListener('click', () => openSeasonStatsModal(btn.dataset.editSeasonStats, false));
  });

  const filterSelect = document.getElementById('castFranchiseFilter');
  const currentFilter = filterSelect.value;
  const franchises = ['ALL', ...new Set(catalog.map((q) => q.franchise).filter(Boolean))];
  filterSelect.innerHTML = franchises.map((f) => `<option value="${f}">${f === 'ALL' ? 'All Franchises' : f}</option>`).join('');
  filterSelect.value = franchises.includes(currentFilter) ? currentFilter : 'ALL';

  const search = (document.getElementById('castSearchInput').value || '').toLowerCase().trim();
  const sortStat = document.getElementById('castSortSelect').value;
  const inCastIds = new Set(state.cast.map((c) => c.id));

  const suggestions = catalog
    .filter((q) => {
      if (inCastIds.has(q.id)) return false;
      const matchesSearch = !search || q.name.toLowerCase().includes(search) || (q.franchise || '').toLowerCase().includes(search);
      const matchesFranchise = filterSelect.value === 'ALL' || q.franchise === filterSelect.value;
      return matchesSearch && matchesFranchise;
    })
    .sort((a, b) => {
      if (sortStat === 'default') return 0;
      return clampStat(b.stats && b.stats[sortStat]) - clampStat(a.stats && a.stats[sortStat]);
    });

  const suggGrid = document.getElementById('suggestedQueensGrid');
  suggGrid.innerHTML = suggestions
    .map((q) => {
      const statBadge = sortStat !== 'default' ? ` (${clampStat(q.stats && q.stats[sortStat])})` : '';
      return `
      <button class="suggested-chip" data-add-cast="${q.id}">
        ${renderAvatar(q, 'small')}
        <span>${q.name}${statBadge}</span>
        <strong>+</strong>
      </button>`;
    })
    .join('');

  suggGrid.querySelectorAll('[data-add-cast]').forEach((btn) => {
    btn.addEventListener('click', () => addQueenToCast(btn.dataset.addCast));
  });
}

function addQueenToCast(id) {
  if (state.cast.some((q) => q.id === id)) return;
  const baseQueen = catalog.find((q) => q.id === id);
  if (!baseQueen) return;
  state.cast.push({
    ...JSON.parse(JSON.stringify(baseQueen)),
    seasonStats: { ...baseQueen.stats },
    points: 0,
    morale: 0,
    history: [],
    miniWins: [],
    eliminated: false
  });
  saveState();
  renderCastScreen();
}

function openSeasonStatsModal(queenId, allowSwitchQueen = false) {
  const pickerWrap = document.getElementById('modalQueenPickerWrap');
  const pickerSelect = document.getElementById('modalQueenSelect');

  if (allowSwitchQueen && state.cast.length > 0) {
    pickerWrap.classList.remove('hidden');
    pickerSelect.innerHTML = state.cast.map((q) => `<option value="${q.id}" ${q.id === queenId ? 'selected' : ''}>${q.name}</option>`).join('');
    pickerSelect.onchange = () => openSeasonStatsModal(pickerSelect.value, true);
  } else {
    pickerWrap.classList.add('hidden');
  }

  const queen = state.cast.find((q) => q.id === queenId) || state.cast[0];
  if (!queen) return;
  editingSeasonQueenId = queen.id;
  document.getElementById('modalQueenTitle').textContent = `Season Stats (1–15) — ${queen.name}`;
  const container = document.getElementById('modalStatsInputs');
  container.innerHTML = STAT_KEYS.map(
    (k) => `<label>${k[0].toUpperCase() + k.slice(1)}
      <input type="number" id="mstat-${k}" min="1" max="15" value="${clampStat((queen.seasonStats && queen.seasonStats[k]) ?? queen.stats[k] ?? 8)}" />
    </label>`
  ).join('');
  document.getElementById('statsModal').classList.remove('hidden');
}

/* ---------------- CONFIGURE & START SEASON ---------------- */
function renderConfigScreen() {
  document.getElementById('configCastCount').textContent = state.cast.length;
  document.getElementById('cfgSeasonName').value = state.config.seasonName;
  document.querySelectorAll('input[name="judgingMode"]').forEach((r) => {
    r.checked = r.value === state.config.judgingMode;
  });
  document.getElementById('cfgPremiereType').value = state.config.premiereType;
  document.getElementById('cfgFinaleType').value = state.config.finaleType;
  document.getElementById('optMiniChallenges').checked = Boolean(state.config.miniChallenges);
  document.getElementById('optMorale').checked = Boolean(state.config.morale);
  document.getElementById('optDoubleTwists').checked = Boolean(state.config.doubleTwists);
  document.getElementById('optMidSeasonStats').checked = Boolean(state.config.midSeasonStats);
  document.getElementById('optReturningQueen').checked = Boolean(state.config.returningQueen);
  document.getElementById('cfgNumChallenges').value = state.config.numChallenges;
}

function buildEpisodePlan() {
  clearLipSyncTimer();
  state.config.seasonName = document.getElementById('cfgSeasonName').value.trim() || 'Werkroom Fantasy Season';
  const checkedJudge = document.querySelector('input[name="judgingMode"]:checked');
  state.config.judgingMode = checkedJudge ? checkedJudge.value : 'auto';
  state.config.premiereType = document.getElementById('cfgPremiereType').value;
  state.config.finaleType = document.getElementById('cfgFinaleType').value;
  state.config.miniChallenges = document.getElementById('optMiniChallenges').checked;
  state.config.morale = document.getElementById('optMorale').checked;
  state.config.doubleTwists = document.getElementById('optDoubleTwists').checked;
  state.config.midSeasonStats = document.getElementById('optMidSeasonStats').checked;
  state.config.returningQueen = document.getElementById('optReturningQueen').checked;
  state.config.numChallenges = Math.max(3, Math.min(20, Number(document.getElementById('cfgNumChallenges').value) || 8));

  state.cast.forEach((q) => {
    q.points = 0;
    q.morale = 0;
    q.history = [];
    q.miniWins = [];
    q.eliminated = false;
    const base = q.seasonStats || q.stats || {};
    q.seasonStats = {};
    STAT_KEYS.forEach((k) => {
      q.seasonStats[k] = clampStat(base[k]);
    });
  });

  const pool = getChallengePoolForMode(state.mode);
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  const selectedChallenges = [];
  for (let i = 0; i < state.config.numChallenges; i++) {
    selectedChallenges.push(shuffled[i % shuffled.length]);
  }

  const miniPool = state.config.miniChallenges ? drawSeasonMiniChallenges(selectedChallenges.length) : [];
  const manualOrHybrid = state.config.judgingMode === 'manual' || state.config.judgingMode === 'hybrid';

  const steps = [];
  selectedChallenges.forEach((ch, idx) => {
    const epNum = idx + 1;
    const miniTitle = miniPool[idx] || null;
    steps.push({ type: 'intro', episode: epNum, challenge: ch, miniTitle, miniWinnerId: null });
    steps.push({ type: 'tops', episode: epNum, challenge: ch });
    steps.push({ type: 'bottoms', episode: epNum, challenge: ch });

    if (manualOrHybrid) {
      steps.push({ type: 'pick-winner', episode: epNum, challenge: ch, pickedWinnerId: null });
      steps.push({ type: 'pick-bottoms', episode: epNum, challenge: ch, pickedBottomIds: [] });
    }

    steps.push({ type: 'outcome', episode: epNum, challenge: ch, evaluated: false });
    if (ELIMINATION_MODES.has(state.mode)) {
      steps.push({ type: 'lipsync', episode: epNum, challenge: ch, evaluated: false });
    }
  });

  if (state.config.finaleType === 'gauntlet') {
    steps.push({ type: 'gauntlet-finale', episode: selectedChallenges.length + 1, simulated: false });
  } else {
    steps.push({ type: 'standard-finale', episode: selectedChallenges.length + 1, simulated: false });
  }

  state.steps = steps;
  state.stepIndex = 0;
  state.finished = false;
  saveState();
  showScreen('stage');
}

/* ---------------- SUSPENSE STAGE RENDERER ---------------- */
function renderStageStep() {
  clearLipSyncTimer();
  const midEditBtn = document.getElementById('btnMidEditStats');
  if (midEditBtn) {
    midEditBtn.style.display = state.config.midSeasonStats && !state.finished ? 'inline-flex' : 'none';
  }

  document.getElementById('stageSeasonBadge').textContent = `${state.config.seasonName} · ${MODE_LABELS[state.mode] || state.mode}`;
  const container = document.getElementById('stageContainer');
  const step = state.steps[state.stepIndex];

  if (!step) {
    renderFinalSummary(container);
    return;
  }

  const activeQueens = state.cast.filter((q) => !q.eliminated);

  // 1. EPISODE INTRO + MINI CHALLENGE
  if (step.type === 'intro') {
    let miniBlockHtml = '';
    if (state.config.miniChallenges && step.miniTitle) {
      if (!step.miniWinnerId) {
        const mw = pickMiniChallengeWinner(activeQueens, step.miniTitle);
        step.miniWinnerId = mw ? mw.id : null;
        if (mw) {
          mw.miniWins = mw.miniWins || [];
          mw.miniWins.push(step.episode);
          if (state.config.morale) mw.morale = Math.min(3, (mw.morale || 0) + 1);
        }
        saveState();
      }
      const miniWinner = state.cast.find((q) => q.id === step.miniWinnerId);
      miniBlockHtml = `
        <div class="mini-banner-box anim-pop">
          <div style="font-size:0.72rem; font-weight:800; color:var(--cyan);">MINI CHALLENGE (0 PTS)</div>
          <div style="font-weight:800; font-size:0.98rem; margin:0.2rem 0;">${step.miniTitle}</div>
          ${miniWinner ? `<div style="font-size:0.84rem; color:var(--gold); font-weight:800;">Mini Challenge Winner: ${miniWinner.name}</div>` : ''}
        </div>`;
    }

    container.innerHTML = `
      ${renderChallengeBanner(step.episode, step.challenge.name, 'Main Challenge')}
      ${miniBlockHtml}
      <div class="stage-queens-row">
        ${activeQueens
          .map(
            (q) => `<div class="stage-queen-slot anim-pop">
              ${renderAvatar(q, '')}
              <span class="name-pill">${q.name}</span>
              <span class="pts-pill">${q.points || 0} pts</span>
            </div>`
          )
          .join('')}
      </div>
      <button class="btn gold large anim-pop" id="btnNextStep">Start Challenge &rarr;</button>
    `;
    document.getElementById('btnNextStep').addEventListener('click', () => {
      state.stepIndex++;
      saveState();
      renderStageStep();
    });
    return;
  }

  // 2. TOPS / BOTTOMS REVEAL
  if (step.type === 'tops' || step.type === 'bottoms') {
    if (!step.placements) {
      step.placements = evaluateChallengePlacements(activeQueens, step.challenge, state.config.morale);
    }
    const isTops = step.type === 'tops';
    const filteredQueens = activeQueens.filter((q) => {
      const p = step.placements[q.id];
      return isTops ? p === 'WIN' || p === 'HIGH' : p === 'BTM' || p === 'LOW';
    });

    container.innerHTML = `
      ${renderChallengeBanner(step.episode, step.challenge.name, isTops ? 'Top Queens' : 'Bottom Queens')}
      <div class="stage-queens-row">
        ${filteredQueens
          .map(
            (q, i) => `<div class="stage-queen-slot anim-pop" style="animation-delay:${i * 80}ms;">
              ${renderAvatar(q, 'large', `${isTops ? 'ring-top anim-pulse' : 'ring-btm anim-btm'}`)}
              <span class="name-pill">${q.name}</span>
            </div>`
          )
          .join('')}
      </div>
      <button class="btn gold large anim-pop" id="btnNextStep">${isTops ? 'Reveal Bottom Queens &rarr;' : 'Proceed to Judging &rarr;'}</button>
    `;
    document.getElementById('btnNextStep').addEventListener('click', () => {
      state.stepIndex++;
      saveState();
      renderStageStep();
    });
    return;
  }

  // 3. SEPARATE SCREEN: PICK CHALLENGE WINNER BY CLICKING TOP CIRCLES
  if (step.type === 'pick-winner') {
    const topsStep = [...state.steps.slice(0, state.stepIndex)].reverse().find((s) => s.placements);
    const placements = topsStep ? topsStep.placements : evaluateChallengePlacements(activeQueens, step.challenge, state.config.morale);
    const topCandidates = activeQueens.filter((q) => placements[q.id] === 'WIN' || placements[q.id] === 'HIGH');
    const choices = topCandidates.length > 0 ? topCandidates : activeQueens;

    if (!step.pickedWinnerId && choices[0]) {
      step.pickedWinnerId = choices[0].id;
    }

    const renderWinnerCircles = () => {
      container.innerHTML = `
        ${renderChallengeBanner(step.episode, step.challenge.name, 'Step 1/2: Click a Top Queen to Crown Winner')}
        <div class="stage-queens-row">
          ${choices
            .map((q) => {
              const isSel = step.pickedWinnerId === q.id;
              return `
              <button type="button" class="pick-circle-btn anim-pop ${isSel ? 'selected-win' : ''}" data-pick-win="${q.id}">
                ${renderAvatar(q, 'large', isSel ? 'ring-win' : 'ring-top')}
                <span class="name-pill">${q.name}</span>
                <span class="pick-status-tag">${isSel ? 'WINNER (+4)' : 'TOP'}</span>
              </button>`;
            })
            .join('')}
        </div>
        <button class="btn gold large anim-pop" id="btnConfirmWinnerPick">Next: Choose Bottom Queens &rarr;</button>
      `;

      container.querySelectorAll('[data-pick-win]').forEach((btn) => {
        btn.addEventListener('click', () => {
          step.pickedWinnerId = btn.dataset.pickWin;
          saveState();
          renderWinnerCircles();
        });
      });

      document.getElementById('btnConfirmWinnerPick').addEventListener('click', () => {
        saveState();
        state.stepIndex++;
        renderStageStep();
      });
    };

    renderWinnerCircles();
    return;
  }

  // 4. SEPARATE SCREEN: PICK BOTTOM QUEENS BY CLICKING LOW/BTM CIRCLES (EXCLUDING WINNER)
  if (step.type === 'pick-bottoms') {
    const winnerStep = [...state.steps.slice(0, state.stepIndex)].reverse().find((s) => s.pickedWinnerId);
    const winnerId = winnerStep ? winnerStep.pickedWinnerId : null;

    const topsStep = [...state.steps.slice(0, state.stepIndex)].reverse().find((s) => s.placements);
    const placements = topsStep ? topsStep.placements : evaluateChallengePlacements(activeQueens, step.challenge, state.config.morale);

    const pool = activeQueens.filter((q) => q.id !== winnerId && (placements[q.id] === 'BTM' || placements[q.id] === 'LOW'));
    const choices = pool.length >= 2 ? pool : activeQueens.filter((q) => q.id !== winnerId);

    if (!Array.isArray(step.pickedBottomIds) || step.pickedBottomIds.length === 0) {
      step.pickedBottomIds = choices.slice(0, 2).map((q) => q.id);
    }

    const renderBottomCircles = () => {
      container.innerHTML = `
        ${renderChallengeBanner(step.episode, step.challenge.name, 'Step 2/2: Click 2 Queens for the Bottom')}
        <div class="stage-queens-row">
          ${choices
            .map((q) => {
              const idx = step.pickedBottomIds.indexOf(q.id);
              const isSel = idx !== -1;
              return `
              <button type="button" class="pick-circle-btn anim-pop ${isSel ? 'selected-btm' : ''}" data-pick-btm="${q.id}">
                ${renderAvatar(q, 'large', isSel ? 'ring-btm' : '')}
                <span class="name-pill">${q.name}</span>
                <span class="pick-status-tag">${isSel ? `BOTTOM #${idx + 1}` : 'CANDIDATE'}</span>
              </button>`;
            })
            .join('')}
        </div>
        <button class="btn gold large anim-pop" id="btnConfirmBottomsPick">Apply Episode Results &rarr;</button>
      `;

      container.querySelectorAll('[data-pick-btm]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const clickedId = btn.dataset.pickBtm;
          if (step.pickedBottomIds.includes(clickedId)) {
            if (step.pickedBottomIds.length > 1) {
              step.pickedBottomIds = step.pickedBottomIds.filter((id) => id !== clickedId);
            }
          } else {
            if (step.pickedBottomIds.length >= 2) step.pickedBottomIds.shift();
            step.pickedBottomIds.push(clickedId);
          }
          saveState();
          renderBottomCircles();
        });
      });

      document.getElementById('btnConfirmBottomsPick').addEventListener('click', () => {
        const outcomeStep = state.steps.slice(state.stepIndex + 1).find((s) => s.type === 'outcome');
        if (outcomeStep) {
          outcomeStep.manualWinnerId = winnerId;
          outcomeStep.manualBottomIds = [...step.pickedBottomIds];
        }
        saveState();
        state.stepIndex++;
        renderStageStep();
      });
    };

    renderBottomCircles();
    return;
  }

  // 5. CHALLENGE WINNER OUTCOME
  if (step.type === 'outcome') {
    const topsStep = [...state.steps.slice(0, state.stepIndex)].reverse().find((s) => s.placements);
    const placements = topsStep ? { ...topsStep.placements } : evaluateChallengePlacements(activeQueens, step.challenge, state.config.morale);

    if (!step.evaluated) {
      if (step.manualWinnerId) {
        Object.keys(placements).forEach((qId) => {
          if (placements[qId] === 'WIN') placements[qId] = 'HIGH';
          if (placements[qId] === 'BTM') placements[qId] = 'SAFE';
        });
        placements[step.manualWinnerId] = 'WIN';
        if (Array.isArray(step.manualBottomIds)) {
          step.manualBottomIds.forEach((bId) => {
            if (bId && bId !== step.manualWinnerId) placements[bId] = 'BTM';
          });
        }
      }
      finalizeOutcomeStep(step, activeQueens, placements);
    }

    const winnerQueen = activeQueens.find((q) => step.placements[q.id] === 'WIN') || activeQueens[0];
    container.innerHTML = `
      ${renderChallengeBanner(step.episode, step.challenge.name, 'Challenge Winner (+4 pts)')}
      <div class="stage-queens-row">
        <div class="stage-queen-slot anim-pop">
          ${renderAvatar(winnerQueen, 'large', 'ring-win anim-pulse')}
          <span class="name-pill">${winnerQueen.name}</span>
          <span class="pts-pill">Total: ${winnerQueen.points} pts</span>
        </div>
      </div>
      <button class="btn gold large anim-pop" id="btnNextStep">Continue &rarr;</button>
    `;
    document.getElementById('btnNextStep').addEventListener('click', () => {
      state.stepIndex++;
      saveState();
      renderStageStep();
    });
    return;
  }

  // 6. LIP SYNC FOR YOUR LIFE (7s SILHOUETTE PERFORMANCE + CLEAN WINNER / TWIST PANEL)
  if (step.type === 'lipsync') {
    const outcomeStep = [...state.steps.slice(0, state.stepIndex)].reverse().find((s) => s.type === 'outcome');
    if (!step.lsPairIds) {
      const btmIds = outcomeStep && Array.isArray(outcomeStep.manualBottomIds) && outcomeStep.manualBottomIds.length >= 2
        ? outcomeStep.manualBottomIds
        : activeQueens
            .filter((q) => outcomeStep && outcomeStep.placements && outcomeStep.placements[q.id] === 'BTM')
            .map((q) => q.id);

      const pA = activeQueens.find((q) => q.id === btmIds[0]) || activeQueens[activeQueens.length - 2] || activeQueens[0];
      const pB =
        activeQueens.find((q) => q.id === btmIds[1] && q.id !== pA.id) ||
        activeQueens.find((q) => q.id !== pA.id) ||
        pA;
      step.lsPairIds = [pA.id, pB.id];
      step.lsSong = pickRandomLipSyncSong();
      saveState();
    }

    const qA = state.cast.find((q) => q.id === step.lsPairIds[0]) || activeQueens[0];
    const qB = state.cast.find((q) => q.id === step.lsPairIds[1]) || activeQueens[activeQueens.length - 1];
    const song = step.lsSong || pickRandomLipSyncSong();

    if (activeQueens.length <= 3 || !qA || !qB || qA.id === qB.id) {
      state.stepIndex++;
      saveState();
      renderStageStep();
      return;
    }

    if (!step.evaluated && (state.config.judgingMode === 'manual' || state.config.judgingMode === 'hybrid')) {
      let selectedLsWinnerId = qA.id;

      container.innerHTML = `
        ${renderChallengeBanner(step.episode, step.challenge.name, `Lip Sync · "${song.title}" (${song.vibe.toUpperCase()})`)}
        <div class="ls-timer-bar"><div class="ls-timer-fill" id="lsTimerFill"></div></div>

        <div class="sil-stage-wrap anim-pop">
          ${renderPerformerSilhouette(qA)}
          ${renderPerformerSilhouette(qB)}
        </div>

        <div class="stage-queens-row">
          <div class="stage-queen-slot anim-pop">
            ${renderAvatar(qA, '', 'ring-top')}
            <span class="name-pill">${qA.name}</span>
          </div>
          <div class="stage-queen-slot anim-pop">
            ${renderAvatar(qB, '', 'ring-btm')}
            <span class="name-pill">${qB.name}</span>
          </div>
        </div>

        <div class="clean-decision-panel anim-pop">
          <strong>Who Wins the Lip Sync? (<span id="lsSecondsLeft">7</span>s)</strong>
          <div class="ls-pick-row">
            <button type="button" class="ls-choice-btn active" data-ls-win="${qA.id}">${qA.name}</button>
            <button type="button" class="ls-choice-btn" data-ls-win="${qB.id}">${qB.name}</button>
          </div>
          ${
            state.config.doubleTwists
              ? `<div class="twist-checks">
                  <label class="twist-check-item"><input type="checkbox" id="chkDoubleSave" /> Double Shantay (Save Both)</label>
                  <label class="twist-check-item"><input type="checkbox" id="chkDoubleElim" /> Double Sashay (Eliminate Both)</label>
                </div>`
              : ''
          }
          <div class="center-cta">
            <button class="btn pink" id="btnConfirmLipSync">Confirm Lip Sync</button>
          </div>
        </div>
      `;

      container.querySelectorAll('[data-ls-win]').forEach((btn) => {
        btn.addEventListener('click', () => {
          selectedLsWinnerId = btn.dataset.lsWin;
          container.querySelectorAll('[data-ls-win]').forEach((b) => {
            b.classList.toggle('active', b.dataset.lsWin === selectedLsWinnerId);
          });
        });
      });

      let remaining = 7;
      const timerFill = document.getElementById('lsTimerFill');
      const secLabel = document.getElementById('lsSecondsLeft');
      if (secLabel) secLabel.textContent = String(remaining);
      if (timerFill) timerFill.style.width = '100%';

      lipSyncIntervalId = setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          remaining = 0;
          clearLipSyncTimer();
        }
        if (secLabel) secLabel.textContent = String(remaining);
        if (timerFill) timerFill.style.width = `${(remaining / 7) * 100}%`;
      }, 1000);

      const chkSave = document.getElementById('chkDoubleSave');
      const chkElim = document.getElementById('chkDoubleElim');
      if (chkSave && chkElim) {
        chkSave.addEventListener('change', () => {
          if (chkSave.checked) chkElim.checked = false;
        });
        chkElim.addEventListener('change', () => {
          if (chkElim.checked) chkSave.checked = false;
        });
      }

      document.getElementById('btnConfirmLipSync').addEventListener('click', () => {
        clearLipSyncTimer();
        const dSave = chkSave ? chkSave.checked : false;
        const dElim = chkElim ? chkElim.checked : false;
        const res = resolveLipSyncOutcome(qA, qB, { winnerId: selectedLsWinnerId, doubleSave: dSave, doubleElim: dElim, song });
        applyLipSyncResult(step, qA, qB, res);
        renderStageStep();
      });
      return;
    }

    if (!step.evaluated) {
      const res = resolveLipSyncOutcome(qA, qB, { song });
      applyLipSyncResult(step, qA, qB, res);
    }

    container.innerHTML = `
      ${renderChallengeBanner(step.episode, step.challenge.name, `${step.lsModeLabel} · "${song.title}"`)}
      <div class="stage-queens-row">
        ${step.lsWinner
          ? `<div class="stage-queen-slot anim-pop">
              ${renderAvatar(step.lsWinner, 'large', 'ring-top anim-pulse')}
              <span class="name-pill">Shantay: ${step.lsWinner.name}</span>
            </div>`
          : ''}
        ${(step.lsEliminated || []).map(
          (el) => `<div class="stage-queen-slot anim-pop">
            ${renderAvatar(el, 'large', 'ring-btm anim-btm')}
            <span class="name-pill">Sashay Away: ${el.name}</span>
          </div>`
        ).join('')}
      </div>
      <button class="btn gold large anim-pop" id="btnNextStep">Next Episode &rarr;</button>
    `;
    document.getElementById('btnNextStep').addEventListener('click', () => {
      state.stepIndex++;
      saveState();
      renderStageStep();
    });
    return;
  }

  // 7. FINALE
  if (step.type === 'gauntlet-finale' || step.type === 'standard-finale') {
    if (!step.simulated) {
      step.simulated = true;
      const contenders = state.cast.filter((q) => !q.eliminated);
      if (step.type === 'gauntlet-finale') {
        simulateStaggeredFinale(contenders).forEach(({ queen, bonus, badge }) => {
          queen.points = (queen.points || 0) + bonus;
          queen.history.push(`${badge}(+${bonus})`);
        });
      } else {
        const sorted = [...contenders].sort((a, b) => (b.points || 0) - (a.points || 0));
        sorted.forEach((q, idx) => {
          q.history.push(idx === 0 ? 'WINNER' : 'RUNNER-UP');
        });
      }
      state.finished = true;
      saveState();
    }
    renderFinalSummary(container);
  }
}

function finalizeOutcomeStep(step, activeQueens, placements) {
  step.evaluated = true;
  step.placements = placements;
  activeQueens.forEach((q) => {
    const code = placements[q.id] || 'SAFE';
    const pts = POINT_MAP[code] ?? 2;
    q.points = (q.points || 0) + pts;
    if (state.config.morale) {
      if (code === 'WIN' || code === 'HIGH') q.morale = Math.min(3, (q.morale || 0) + 1);
      else if (code === 'BTM') q.morale = Math.max(-3, (q.morale || 0) - 1);
    }
    q.history.push(`${code}(+${pts})`);
  });
  saveState();
}

function applyLipSyncResult(step, qA, qB, res) {
  step.evaluated = true;
  step.lsWinner = res.winner;
  step.lsEliminated = res.eliminated;
  step.lsModeLabel = res.modeLabel;

  if (state.config.morale && res.winner) {
    const winTarget = state.cast.find((q) => q.id === res.winner.id);
    if (winTarget) winTarget.morale = Math.min(3, (winTarget.morale || 0) + 1);
  }

  (res.eliminated || []).forEach((elimQueen) => {
    const target = state.cast.find((q) => q.id === elimQueen.id);
    if (target) {
      target.eliminated = true;
      if (target.history.length > 0) {
        target.history[target.history.length - 1] = 'ELIM(+0)';
      } else {
        target.history.push('ELIM(+0)');
      }
    }
  });
  saveState();
}

function renderFinalSummary(container) {
  const ranked = [...state.cast].sort((a, b) => (b.points || 0) - (a.points || 0));
  const champion = ranked[0];

  container.innerHTML = `
    ${renderChallengeBanner('FINALE', 'Crowned Winner', state.config.seasonName)}
    <div class="stage-queens-row">
      ${champion
        ? `<div class="stage-queen-slot anim-pop">
            ${renderAvatar(champion, 'large', 'ring-win anim-pulse')}
            <span class="name-pill" style="font-size:1.1rem;">${champion.name}</span>
            <span class="pts-pill">${champion.points || 0} pts</span>
          </div>`
        : ''}
    </div>
    <div style="display:flex; gap:0.75rem; justify-content:center; flex-wrap:wrap; margin-top:1rem;">
      <button class="btn gold large" id="btnGoTrackRecord">View Full Track Record &amp; Export</button>
      <button class="btn pink large" id="btnReplayFromFinale">Play Again</button>
    </div>
  `;
  document.getElementById('btnGoTrackRecord').addEventListener('click', () => showScreen('track'));
  document.getElementById('btnReplayFromFinale').addEventListener('click', buildEpisodePlan);
}

/* ---------------- WIKI TRACK RECORD ---------------- */
function renderTrackRecord() {
  document.getElementById('trackSeasonTitle').textContent = `${state.config.seasonName} — Track Record`;
  const backEpBtn = document.getElementById('btnBackToCurrentEp');
  if (backEpBtn) {
    backEpBtn.style.display = state.steps && state.steps.length > 0 && !state.finished ? 'inline-flex' : 'none';
  }

  const table = document.getElementById('wikiTrackTable');
  const epCount = Math.max(0, ...(state.cast.map((q) => (q.history ? q.history.length : 0))));
  const sorted = [...state.cast].sort((a, b) => (b.points || 0) - (a.points || 0));

  let thead = '<tr><th>Queen</th><th>Franchise</th>';
  for (let i = 1; i <= epCount; i++) thead += `<th>Ep ${i}</th>`;
  thead += '<th>Total Pts</th></tr>';

  const tbody = sorted
    .map((q) => {
      const miniSet = new Set(q.miniWins || []);
      const cells = [];
      for (let i = 0; i < epCount; i++) {
        const raw = (q.history && q.history[i]) || '-';
        const code = raw.split('(')[0];
        let cls = 'cell-OUT';
        if (code.startsWith('WIN')) cls = 'cell-WIN';
        else if (code.startsWith('HIGH') || code.startsWith('MON')) cls = 'cell-HIGH';
        else if (code.startsWith('SAFE') || code.startsWith('RMX')) cls = 'cell-SAFE';
        else if (code.startsWith('LOW') || code.startsWith('BD')) cls = 'cell-LOW';
        else if (code.startsWith('BTM')) cls = 'cell-BTM';
        else if (code.startsWith('ELIM')) cls = 'cell-ELIM';
        else if (code === 'WINNER') cls = 'cell-WINNER';
        else if (code === 'RUNNER-UP') cls = 'cell-RUNNER';

        const hasMini = miniSet.has(i + 1);
        const miniBadge = hasMini ? `<span class="mini-sub-tag">MINI-WIN</span>` : '';
        cells.push(`<td class="${cls}">${raw}${miniBadge}</td>`);
      }
      return `<tr>
        <td class="queen-col">${q.name}</td>
        <td>${q.franchise || ''}</td>
        ${cells.join('')}
        <td>${q.points || 0}</td>
      </tr>`;
    })
    .join('');

  table.innerHTML = `<thead>${thead}</thead><tbody>${tbody}</tbody>`;
}

/* ---------------- EVENTS & INIT ---------------- */
function bindEvents() {
  document.querySelectorAll('.nav-pill').forEach((btn) => {
    btn.addEventListener('click', () => showScreen(btn.dataset.screen));
  });
  document.getElementById('btnHome').addEventListener('click', () => showScreen('hub'));

  document.querySelectorAll('.mode-card').forEach((card) => {
    card.addEventListener('click', () => {
      state.mode = card.dataset.mode;
      if (state.mode === 'gauntlet') {
        state.config.finaleType = 'gauntlet';
      } else if (state.mode === 'nonelim') {
        state.config.finaleType = 'top3';
      } else if (ELIMINATION_MODES.has(state.mode) && state.config.finaleType === 'gauntlet') {
        state.config.finaleType = 'top4lsftc';
      }
      saveState();
      showScreen('cast');
    });
  });

  document.getElementById('addQueenForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const existingId = document.getElementById('dbQueenId').value;
    const name = document.getElementById('dbQueenName').value.trim();
    const franchise = document.getElementById('dbQueenFranchise').value.trim();
    const image = document.getElementById('dbQueenImage').value.trim() || `assets/queens/${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.jpg`;
    const stats = {};
    STAT_KEYS.forEach((k) => {
      stats[k] = clampStat(document.getElementById(`stat-${k}`).value);
    });

    if (existingId) {
      const idx = catalog.findIndex((q) => q.id === existingId);
      if (idx !== -1) catalog[idx] = { ...catalog[idx], name, franchise, image, stats };
    } else {
      const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString().slice(-4)}`;
      catalog.unshift({ id: slug, name, franchise, image, stats, isCustom: true });
    }
    saveCatalog();
    resetQueenForm();
    renderRosterScreen();
  });

  document.getElementById('btnResetQueenForm').addEventListener('click', resetQueenForm);
  document.getElementById('dbSearchInput').addEventListener('input', renderRosterScreen);

  document.getElementById('btnSavePreset').addEventListener('click', () => {
    const input = document.getElementById('presetNameInput');
    const name = input.value.trim() || `Cast Preset ${presets.length + 1}`;
    if (!state.cast.length) return;
    presets.unshift({ name, queenIds: state.cast.map((q) => q.id) });
    savePresets();
    input.value = '';
    renderPresetsBar();
  });

  document.getElementById('btnExportQueensJson').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(catalog, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'queens.json';
    a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById('inputImportQueensJson').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (Array.isArray(parsed)) {
          catalog = parsed;
          saveCatalog();
          renderRosterScreen();
        }
      } catch (_) {
        alert('Invalid JSON file.');
      }
    };
    reader.readAsText(file);
  });

  document.getElementById('btnLoadSignature13').addEventListener('click', () => {
    state.cast = [];
    catalog.slice(0, 13).forEach((q) => addQueenToCast(q.id));
  });

  document.getElementById('btnRandomCast').addEventListener('click', () => {
    state.cast = [];
    const pool = [...catalog].sort(() => Math.random() - 0.5).slice(0, Math.min(10, catalog.length));
    pool.forEach((q) => addQueenToCast(q.id));
  });

  document.getElementById('btnClearCast').addEventListener('click', () => {
    state.cast = [];
    saveState();
    renderCastScreen();
  });

  document.getElementById('castSearchInput').addEventListener('input', renderCastScreen);
  document.getElementById('castFranchiseFilter').addEventListener('change', renderCastScreen);
  document.getElementById('castSortSelect').addEventListener('change', renderCastScreen);

  document.getElementById('btnGoConfigure').addEventListener('click', () => {
    if (state.cast.length < 3) {
      alert('Please select at least 3 queens to start a season.');
      return;
    }
    showScreen('config');
  });

  document.getElementById('btnBackToCast').addEventListener('click', () => showScreen('cast'));
  document.getElementById('btnStartSeason').addEventListener('click', buildEpisodePlan);

  document.getElementById('btnMidEditStats').addEventListener('click', () => {
    const active = state.cast.filter((q) => !q.eliminated);
    const first = active[0] || state.cast[0];
    if (first) openSeasonStatsModal(first.id, true);
  });

  document.getElementById('btnCloseModalStats').addEventListener('click', () => {
    document.getElementById('statsModal').classList.add('hidden');
  });
  document.getElementById('btnSaveModalStats').addEventListener('click', () => {
    const queen = state.cast.find((q) => q.id === editingSeasonQueenId);
    if (queen) {
      queen.seasonStats = queen.seasonStats || { ...queen.stats };
      STAT_KEYS.forEach((k) => {
        queen.seasonStats[k] = clampStat(document.getElementById(`mstat-${k}`).value);
      });
      saveState();
      if (state.screen === 'cast') renderCastScreen();
    }
    document.getElementById('statsModal').classList.add('hidden');
  });

  document.getElementById('btnViewTrackMid').addEventListener('click', () => showScreen('track'));
  document.getElementById('btnBackToCurrentEp').addEventListener('click', () => showScreen('stage'));

  document.getElementById('btnSkipToFinale').addEventListener('click', () => {
    clearLipSyncTimer();
    while (state.stepIndex < state.steps.length) {
      const step = state.steps[state.stepIndex];
      const active = state.cast.filter((q) => !q.eliminated);
      if (step.type === 'intro' && state.config.miniChallenges && step.miniTitle && !step.miniWinnerId) {
        const mw = pickMiniChallengeWinner(active, step.miniTitle);
        step.miniWinnerId = mw ? mw.id : null;
        if (mw) {
          mw.miniWins = mw.miniWins || [];
          mw.miniWins.push(step.episode);
        }
      } else if (step.type === 'outcome' && !step.evaluated) {
        const placements = evaluateChallengePlacements(active, step.challenge, state.config.morale);
        finalizeOutcomeStep(step, active, placements);
      } else if (step.type === 'lipsync' && !step.evaluated && ELIMINATION_MODES.has(state.mode) && active.length > 3) {
        const qA = active[active.length - 2];
        const qB = active[active.length - 1];
        if (qA && qB && qA.id !== qB.id) {
          step.lsPairIds = [qA.id, qB.id];
          step.lsSong = step.lsSong || pickRandomLipSyncSong();
          const res = resolveLipSyncOutcome(qA, qB, { song: step.lsSong });
          applyLipSyncResult(step, qA, qB, res);
        }
      }
      state.stepIndex++;
    }
    const contenders = state.cast.filter((q) => !q.eliminated);
    if (state.config.finaleType === 'gauntlet' && !state.finished) {
      simulateStaggeredFinale(contenders).forEach(({ queen, bonus, badge }) => {
        queen.points = (queen.points || 0) + bonus;
        queen.history.push(`${badge}(+${bonus})`);
      });
      state.finished = true;
    }
    saveState();
    showScreen('track');
  });

  document.getElementById('btnDownloadPng').addEventListener('click', () => {
    exportTrackRecordPng('exportCaptureArea', `${state.config.seasonName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`);
  });

  document.getElementById('btnCopySummary').addEventListener('click', () => {
    navigator.clipboard.writeText(buildTextSummary(state)).then(() => {
      alert('Track record summary copied to clipboard!');
    });
  });

  document.getElementById('btnReplaySame').addEventListener('click', buildEpisodePlan);
  document.getElementById('btnReplayConfig').addEventListener('click', () => showScreen('config'));
  document.getElementById('btnReplayCast').addEventListener('click', () => showScreen('cast'));
}

async function init() {
  await loadCatalog();
  loadPresets();
  const savedState = localStorage.getItem(STORAGE_KEYS.STATE);
  if (savedState) {
    try {
      const parsed = JSON.parse(savedState);
      state = { ...state, ...parsed, config: { ...state.config, ...(parsed.config || {}) } };
    } catch (_) {}
  }
  bindEvents();
  showScreen(state.screen || 'hub');
}

init();

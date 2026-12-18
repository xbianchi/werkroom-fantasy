import {
  POINT_MAP,
  drawSeasonMiniChallenges,
  pickMiniChallengeWinner,
  pickRandomLipSyncSong,
  getSignatureStyle,
  getChallengePoolForMode,
  evaluateChallengePlacements,
  resolveLipSyncOutcome,
  simulateStaggeredFinale
} from './engine.js';
import { exportTrackRecordPng, buildTextSummary } from './export.js';
import { buildSpecialModePlan } from './special-mode.js';
import { flipReorderRows, transitionScreen } from './broadcast-fx.js';
import {
  renderInteractiveLipSync,
  renderMiniChallengeScreen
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
let eliminationCounter = 0;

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

  const current = document.querySelector('.screen.active');
  const target = document.getElementById(`screen-${screenId}`);
  if (current && target && current !== target) {
    transitionScreen(current, target, () => {
      current.classList.remove('active');
      target.classList.add('active');
    });
  } else if (target) {
    document.querySelectorAll('.screen').forEach((el) => el.classList.remove('active'));
    target.classList.add('active');
  }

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
  if (!search) {
    suggGrid.innerHTML = `<span class="muted" style="font-size:0.84rem;">Escribí un nombre o franquicia arriba para ver sugerencias...</span>`;
  } else {
    suggGrid.innerHTML = suggestions
      .slice(0, 8)
      .map((q) => {
        const statBadge = sortStat !== 'default' ? ` (${clampStat(q.stats && q.stats[sortStat])})` : '';
        return `
        <button class="suggested-chip anim-pop" data-add-cast="${q.id}">
          ${renderAvatar(q, 'small')}
          <span>${q.name}${statBadge}</span>
          <strong>+</strong>
        </button>`;
      })
      .join('');

    suggGrid.querySelectorAll('[data-add-cast]').forEach((btn) => {
      btn.addEventListener('click', () => {
        addQueenToCast(btn.dataset.addCast);
        document.getElementById('castSearchInput').value = '';
        renderCastScreen();
      });
    });
  }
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
    challengeNames: [],
    miniWins: [],
    eliminated: false,
    eliminatedOrder: null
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
  eliminationCounter = 0;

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
    q.challengeNames = [];
    q.miniWins = [];
    q.eliminated = false;
    q.eliminatedOrder = null;
    const base = q.seasonStats || q.stats || {};
    q.seasonStats = {};
    STAT_KEYS.forEach((k) => {
      q.seasonStats[k] = clampStat(base[k]);
    });
  });

  if (state.mode === 'special') {
    state.steps = buildSpecialModePlan(state.cast, {
      groupSize: state.cast.length >= 24 ? 10 : 6,
      advanceRatio: 0.6,
      callbackCount: 3,
      callbackMethod: 'lipsync',
      includeMini: state.config.miniChallenges
    });
    state.stepIndex = 0;
    state.finished = false;
    saveState();
    showScreen('stage');
    return;
  }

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
    steps.push({ type: 'intro', episode: epNum, challenge: ch, miniTitle, miniWinnerId: null, miniShown: false });

    if (manualOrHybrid) {
      steps.push({
        type: 'judge-unified',
        episode: epNum,
        challenge: ch,
        placements: null,
        pickedWinnerId: null,
        pickedBottomIds: [],
        confirmed: false
      });
    } else {
      steps.push({ type: 'tops', episode: epNum, challenge: ch });
      steps.push({ type: 'bottoms', episode: epNum, challenge: ch });
    }

    steps.push({ type: 'outcome', episode: epNum, challenge: ch, evaluated: false });
    if (ELIMINATION_MODES.has(state.mode)) {
      steps.push({ type: 'lipsync', episode: epNum, challenge: ch, evaluated: false });
    }
  });

  // Final de RuPaul con reto real (Finale Rumix / Verses & Choreography) + Lip Sync for the Crown
  const finaleEp = selectedChallenges.length + 1;
  const finaleChallenge = { name: 'Finale Rumix & Choreography', weights: { dance: 0.4, singing: 0.35, lipsync: 0.25 } };
  steps.push({ type: 'finale-challenge', episode: finaleEp, challenge: finaleChallenge, evaluated: false });
  steps.push({ type: 'finale-lipsync', episode: finaleEp, challenge: finaleChallenge, evaluated: false });

  if (state.config.finaleType === 'gauntlet') {
    steps.push({ type: 'gauntlet-finale', episode: finaleEp, simulated: false });
  } else {
    steps.push({ type: 'standard-finale', episode: finaleEp, simulated: false });
  }

  state.steps = steps;
  state.stepIndex = 0;
  state.finished = false;
  saveState();
  showScreen('stage');
}

function getBottomChoicesMin3(activeQueens, placements, winnerId) {
  const candidates = activeQueens.filter((q) => q.id !== winnerId);
  const preferred = candidates.filter((q) => placements[q.id] === 'BTM' || placements[q.id] === 'LOW');
  const rest = [...candidates]
    .filter((q) => !preferred.some((p) => p.id === q.id))
    .sort((a, b) => (a.points || 0) - (b.points || 0));

  const combined = [...preferred];
  for (const q of rest) {
    if (combined.length >= Math.min(3, candidates.length)) break;
    combined.push(q);
  }
  return combined;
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

  // 1. EPISODE INTRO + MINI CHALLENGE COMO ACTO PROPIO
  if (step.type === 'intro') {
    if (state.config.miniChallenges && step.miniTitle && !step.miniShown) {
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
      const miniWinner = state.cast.find((q) => q.id === step.miniWinnerId) || activeQueens[0];
      renderMiniChallengeScreen({
        container,
        episode: step.episode,
        challengeName: step.miniTitle,
        contenders: activeQueens,
        winner: miniWinner,
        onNext: () => {
          step.miniShown = true;
          saveState();
          renderStageStep();
        }
      });
      return;
    }

    container.innerHTML = `
      ${renderChallengeBanner(step.episode, step.challenge.name, 'Main Challenge')}
      <div class="stage-queens-row">
        ${activeQueens
          .map(
            (q, i) => `<div class="stage-queen-slot anim-pop" style="animation-delay:${i * 70}ms;">
              ${renderAvatar(q, '', 'queen-orb is-revealed')}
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

  // 1B. UNIFIED MANUAL/HYBRID TOPS & BOTTOMS (1 SOLA PANTALLA + SALIDA DE SAFE + MIN 3 BTM)
  if (step.type === 'judge-unified') {
    if (!step.placements) {
      step.placements = evaluateChallengePlacements(activeQueens, step.challenge, state.config.morale);
    }
    const topCandidates = activeQueens.filter((q) => step.placements[q.id] === 'WIN' || step.placements[q.id] === 'HIGH');
    const topChoices = topCandidates.length > 0 ? topCandidates : activeQueens;
    if (!step.pickedWinnerId && topChoices[0]) step.pickedWinnerId = topChoices[0].id;

    const btmChoices = getBottomChoicesMin3(activeQueens, step.placements, step.pickedWinnerId);
    if (!Array.isArray(step.pickedBottomIds) || step.pickedBottomIds.length < 2) {
      step.pickedBottomIds = btmChoices.slice(0, Math.min(2, btmChoices.length)).map((q) => q.id);
    }

    const safeQueens = activeQueens.filter(
      (q) => !topChoices.some((t) => t.id === q.id) && !btmChoices.some((b) => b.id === q.id)
    );

    const paintUnified = (leavingSafe = false) => {
      container.innerHTML = `
        ${renderChallengeBanner(step.episode, step.challenge.name, 'Elegí Ganadora (Top) y Bottoms (mín. 3 opciones)')}
        <div class="stage-queens-row">
          ${topChoices
            .map((q) => {
              const isWin = step.pickedWinnerId === q.id;
              return `<button type="button" class="pick-circle-btn anim-pop ${isWin ? 'selected-win' : ''}" data-pick-win="${q.id}">
                ${renderAvatar(q, 'large', isWin ? 'ring-win' : 'ring-top')}
                <span class="name-pill">${q.name}</span>
                <span class="pick-status-tag">${isWin ? 'WINNER (+4)' : 'TOP'}</span>
              </button>`;
            })
            .join('')}
        </div>
        <div class="stage-queens-row" style="margin-top:0.75rem;">
          ${btmChoices
            .map((q) => {
              const idx = step.pickedBottomIds.indexOf(q.id);
              const isBtm = idx !== -1;
              return `<button type="button" class="pick-circle-btn anim-pop ${isBtm ? 'selected-btm' : ''}" data-pick-btm="${q.id}">
                ${renderAvatar(q, 'large', isBtm ? 'ring-btm' : '')}
                <span class="name-pill">${q.name}</span>
                <span class="pick-status-tag">${isBtm ? `BOTTOM #${idx + 1}` : 'CANDIDATE'}</span>
              </button>`;
            })
            .join('')}
        </div>
        ${
          safeQueens.length
            ? `<div class="stage-queens-row" style="margin-top:0.5rem;">
                ${safeQueens
                  .map(
                    (q) => `<div class="stage-queen-slot ${leavingSafe ? 'safe-exit-slot' : ''}">
                      ${renderAvatar(q, 'small', 'queen-orb')}
                      <span class="name-pill">SAFE: ${q.name}</span>
                    </div>`
                  )
                  .join('')}
              </div>`
            : ''
        }
        <button class="btn-broadcast-next" id="btnConfirmUnified" style="margin-top:1rem;">Confirmar Resultados &rarr;</button>
      `;

      container.querySelectorAll('[data-pick-win]').forEach((btn) => {
        btn.addEventListener('click', () => {
          step.pickedWinnerId = btn.dataset.pickWin;
          step.pickedBottomIds = step.pickedBottomIds.filter((id) => id !== step.pickedWinnerId);
          saveState();
          paintUnified(false);
        });
      });

      container.querySelectorAll('[data-pick-btm]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.pickBtm;
          if (step.pickedBottomIds.includes(id)) {
            if (step.pickedBottomIds.length > 1) step.pickedBottomIds = step.pickedBottomIds.filter((x) => x !== id);
          } else {
            if (step.pickedBottomIds.length >= 2) step.pickedBottomIds.shift();
            step.pickedBottomIds.push(id);
          }
          saveState();
          paintUnified(false);
        });
      });

      document.getElementById('btnConfirmUnified').addEventListener('click', () => {
        const outcomeStep = state.steps.slice(state.stepIndex + 1).find((s) => s.type === 'outcome');
        if (outcomeStep) {
          outcomeStep.manualWinnerId = step.pickedWinnerId;
          outcomeStep.manualBottomIds = [...step.pickedBottomIds];
        }
        paintUnified(true);
        setTimeout(() => {
          step.confirmed = true;
          saveState();
          state.stepIndex++;
          renderStageStep();
        }, 520);
      });
    };

    paintUnified(false);
    return;
  }

  // 2. TOPS / BOTTOMS REVEAL (MODO AUTO)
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
            (q, i) => `<div class="stage-queen-slot anim-pop" style="animation-delay:${i * 90}ms;">
              ${renderAvatar(q, 'large', `queen-orb is-revealed ${isTops ? 'ring-top anim-pulse' : 'ring-btm anim-btm'}`)}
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

  // 5. CHALLENGE WINNER OUTCOME
  if (step.type === 'outcome') {
    const prevStep = [...state.steps.slice(0, state.stepIndex)].reverse().find((s) => s.placements);
    const placements = prevStep ? { ...prevStep.placements } : evaluateChallengePlacements(activeQueens, step.challenge, state.config.morale);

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
          ${renderAvatar(winnerQueen, 'large', 'ring-win queen-orb is-win')}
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

  // 6. LIP SYNC FOR YOUR LIFE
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
      renderInteractiveLipSync({
        container,
        songTitle: song.title,
        queenA: qA,
        queenB: qB,
        onResolve: ({ winnerId, doubleShantay, doubleSashay }) => {
          const res = resolveLipSyncOutcome(qA, qB, {
            winnerId,
            doubleSave: doubleShantay,
            doubleElim: doubleSashay,
            song
          });
          applyLipSyncResult(step, qA, qB, res);
          renderStageStep();
        }
      });
      return;
    }

    if (!step.evaluated) {
      const res = resolveLipSyncOutcome(qA, qB, { song });
      applyLipSyncResult(step, qA, qB, res);
    }

    container.innerHTML = `
      ${renderChallengeBanner(step.episode, step.challenge.name, `${step.lsModeLabel} · "${song.title}"`)}
      <div class="stage-queens-row outcome-stage">
        ${step.lsWinner
          ? `<div class="stage-queen-slot anim-pop">
              ${renderAvatar(step.lsWinner, 'large', 'ring-top queen-orb is-win')}
              <span class="name-pill">Shantay: ${step.lsWinner.name}</span>
            </div>`
          : ''}
        ${(step.lsEliminated || []).map(
          (el) => `<div class="stage-queen-slot anim-pop">
            ${renderAvatar(el, 'large', 'ring-btm queen-orb is-elim is-sashay')}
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

  // 6B. FINALE CHALLENGE (RETO FINAL PUNTUABLE)
  if (step.type === 'finale-challenge') {
    if (!step.evaluated) {
      const placements = evaluateChallengePlacements(activeQueens, step.challenge, state.config.morale);
      finalizeOutcomeStep(step, activeQueens, placements);
    }
    const ranked = [...activeQueens].sort((a, b) => (b.points || 0) - (a.points || 0));
    container.innerHTML = `
      ${renderChallengeBanner(step.episode, step.challenge.name, 'Final Challenge · Rumix & Choreography')}
      <div class="stage-queens-row">
        ${ranked
          .map(
            (q, i) => `<div class="stage-queen-slot anim-pop" style="animation-delay:${i * 90}ms;">
              ${renderAvatar(q, 'large', i === 0 ? 'ring-win queen-orb is-win' : 'ring-top queen-orb is-revealed')}
              <span class="name-pill">#${i + 1} ${q.name}</span>
              <span class="pts-pill">${q.points || 0} pts</span>
            </div>`
          )
          .join('')}
      </div>
      <button class="btn-broadcast-next" id="btnNextStep">Lip Sync for the Crown &rarr;</button>
    `;
    document.getElementById('btnNextStep').addEventListener('click', () => {
      state.stepIndex++;
      saveState();
      renderStageStep();
    });
    return;
  }

  // 6C. FINALE LIP SYNC FOR THE CROWN
  if (step.type === 'finale-lipsync') {
    const finalists = [...activeQueens].sort((a, b) => (b.points || 0) - (a.points || 0));
    const qA = finalists[0];
    const qB = finalists[1] || finalists[0];
    const song = step.lsSong || pickRandomLipSyncSong();
    step.lsSong = song;

    if (!step.evaluated && (state.config.judgingMode === 'manual' || state.config.judgingMode === 'hybrid') && qA && qB && qA.id !== qB.id) {
      renderInteractiveLipSync({
        container,
        songTitle: `FINALE: ${song.title}`,
        queenA: qA,
        queenB: qB,
        onResolve: ({ winnerId }) => {
          step.evaluated = true;
          step.crownedId = winnerId;
          const crownTarget = state.cast.find((q) => q.id === winnerId);
          if (crownTarget) crownTarget.points = (crownTarget.points || 0) + 5;
          saveState();
          renderStageStep();
        }
      });
      return;
    }

    if (!step.evaluated && qA && qB) {
      const res = resolveLipSyncOutcome(qA, qB, { song });
      step.evaluated = true;
      step.crownedId = (res.winner && res.winner.id) || qA.id;
      const crownTarget = state.cast.find((q) => q.id === step.crownedId);
      if (crownTarget) crownTarget.points = (crownTarget.points || 0) + 5;
      saveState();
    }

    state.stepIndex++;
    saveState();
    renderStageStep();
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
          queen.challengeNames.push('Finale Gauntlet');
        });
      }
      const lipStep = [...state.steps].reverse().find((s) => s.type === 'finale-lipsync' && s.crownedId);
      const sorted = [...contenders].sort((a, b) => {
        if (lipStep) {
          if (a.id === lipStep.crownedId) return -1;
          if (b.id === lipStep.crownedId) return 1;
        }
        return (b.points || 0) - (a.points || 0);
      });
      sorted.forEach((q, idx) => {
        q.history.push(idx === 0 ? 'WINNER' : 'RUNNER-UP');
        q.challengeNames.push('Finale');
      });
      state.finished = true;
      saveState();
    }
    renderFinalSummary(container);
  }
}

function finalizeOutcomeStep(step, activeQueens, placements) {
  step.evaluated = true;
  step.placements = placements;
  const chName = (step.challenge && step.challenge.name) || `Ep ${step.episode}`;
  activeQueens.forEach((q) => {
    const code = placements[q.id] || 'SAFE';
    const pts = POINT_MAP[code] ?? 2;
    q.points = (q.points || 0) + pts;
    if (state.config.morale) {
      if (code === 'WIN' || code === 'HIGH') q.morale = Math.min(3, (q.morale || 0) + 1);
      else if (code === 'BTM') q.morale = Math.max(-3, (q.morale || 0) - 1);
    }
    q.history.push(`${code}(+${pts})`);
    q.challengeNames.push(chName);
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
      eliminationCounter += 1;
      target.eliminatedOrder = eliminationCounter;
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
  const lipStep = [...state.steps].reverse().find((s) => s.type === 'finale-lipsync' && s.crownedId);
  const ranked = [...state.cast].sort((a, b) => {
    if (lipStep) {
      if (a.id === lipStep.crownedId) return -1;
      if (b.id === lipStep.crownedId) return 1;
    }
    return (b.points || 0) - (a.points || 0);
  });
  const champion = ranked[0];

  container.innerHTML = `
    ${renderChallengeBanner('FINALE', 'Crowned Winner', state.config.seasonName)}
    <div class="stage-queens-row">
      ${champion
        ? `<div class="stage-queen-slot anim-pop">
            ${renderAvatar(champion, 'large', 'ring-win queen-orb is-win')}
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

  const sorted = [...state.cast].sort((a, b) => {
    const aOut = a.eliminated ? (a.eliminatedOrder ?? 0) : 999999;
    const bOut = b.eliminated ? (b.eliminatedOrder ?? 0) : 999999;
    if (bOut !== aOut) return bOut - aOut;
    return (b.points || 0) - (a.points || 0);
  });

  const challengeTitles = [];
  for (let i = 0; i < epCount; i++) {
    const found = state.cast.find((q) => q.challengeNames && q.challengeNames[i]);
    challengeTitles.push(found ? found.challengeNames[i] : `Challenge ${i + 1}`);
  }

  let thead = '<tr><th rowspan="2">Queen</th><th rowspan="2">Franchise</th>';
  for (let i = 1; i <= epCount; i++) thead += `<th>Ep ${i}</th>`;
  thead += '<th rowspan="2">Total Pts</th></tr>';
  thead += `<tr class="wiki-subhead">${challengeTitles.map((t) => `<th>${t}</th>`).join('')}</tr>`;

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
        const miniBadge = hasMini ? `<span class="tr-flag">MINI-WIN</span>` : '';
        cells.push(`<td class="${cls}">${raw}${miniBadge}</td>`);
      }
      return `<tr class="tr-row" data-queen-id="${q.id}">
        <td class="queen-col">${q.name}</td>
        <td>${q.franchise || ''}</td>
        ${cells.join('')}
        <td>${q.points || 0}</td>
      </tr>`;
    })
    .join('');

  flipReorderRows(table, () => {
    table.innerHTML = `<thead>${thead}</thead><tbody>${tbody}</tbody>`;
  });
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
      } else if ((step.type === 'outcome' || step.type === 'finale-challenge') && !step.evaluated) {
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
      } else if (step.type === 'finale-lipsync' && !step.evaluated && active.length >= 2) {
        const ranked = [...active].sort((a, b) => (b.points || 0) - (a.points || 0));
        const res = resolveLipSyncOutcome(ranked[0], ranked[1], { song: step.lsSong || pickRandomLipSyncSong() });
        step.evaluated = true;
        step.crownedId = (res.winner && res.winner.id) || ranked[0].id;
      }
      state.stepIndex++;
    }
    const contenders = state.cast.filter((q) => !q.eliminated);
    if (state.config.finaleType === 'gauntlet' && !state.finished) {
      simulateStaggeredFinale(contenders).forEach(({ queen, bonus, badge }) => {
        queen.points = (queen.points || 0) + bonus;
        queen.history.push(`${badge}(+${bonus})`);
        queen.challengeNames.push('Finale Gauntlet');
      });
      const ranked = [...contenders].sort((a, b) => (b.points || 0) - (a.points || 0));
      ranked.forEach((q, idx) => {
        q.history.push(idx === 0 ? 'WINNER' : 'RUNNER-UP');
        q.challengeNames.push('Finale');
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
      eliminationCounter = state.cast.reduce((max, q) => Math.max(max, q.eliminatedOrder || 0), 0);
    } catch (_) {}
  }
  bindEvents();
  showScreen(state.screen || 'hub');
}

init();

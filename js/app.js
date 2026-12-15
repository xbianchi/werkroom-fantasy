import {
  CHALLENGE_POOL,
  POINT_MAP,
  evaluateChallengePlacements,
  resolveLipSyncBattle,
  simulateStaggeredFinale
} from './engine.js';
import { exportTrackRecordPng, buildTextSummary } from './export.js';

const STORAGE_KEYS = {
  CATALOG: 'wf_queen_catalog_v2',
  STATE: 'wf_season_state_v2'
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
  rudemption: 'Rudemption Season'
};

const ELIMINATION_MODES = new Set(['regular', 'legacy', 'assassin', 'beaver', 'lalaparuza', 'smackdown', 'rudemption']);

let catalog = [];
let editingSeasonQueenId = null;

let state = {
  mode: 'gauntlet',
  screen: 'hub',
  cast: [],
  config: {
    seasonName: 'Werkroom Fantasy: All-Universe Season 1',
    judgingMode: 'auto',
    premiereType: 'regular',
    finaleType: 'gauntlet',
    doubleTwists: 'enabled',
    returningQueen: 'enabled',
    numChallenges: 8
  },
  stepIndex: 0,
  steps: [],
  finished: false
};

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
  const src = queen.previewDataUrl || queen.image || '';
  if (src) {
    return `<div class="queen-avatar ${sizeClass} ${ringClass}">
      <img src="${src}" alt="${queen.name}" onerror="this.remove(); this.parentElement.textContent='${initials}';" />
    </div>`;
  }
  return `<div class="queen-avatar ${sizeClass} ${ringClass}">${initials}</div>`;
}

async function loadCatalog() {
  const saved = localStorage.getItem(STORAGE_KEYS.CATALOG);
  if (saved) {
    try {
      catalog = JSON.parse(saved);
      if (Array.isArray(catalog) && catalog.length > 0) return;
    } catch (_) {}
  }
  try {
    const res = await fetch('data/queens.json');
    catalog = await res.json();
    saveCatalog();
  } catch (err) {
    console.error('Could not load data/queens.json:', err);
    catalog = [];
  }
}

function saveCatalog() {
  localStorage.setItem(STORAGE_KEYS.CATALOG, JSON.stringify(catalog));
}

function saveState() {
  localStorage.setItem(STORAGE_KEYS.STATE, JSON.stringify(state));
}

function showScreen(screenId) {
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
    .map(
      (q) => `
      <div class="db-item anim-pop">
        <div class="db-item-info">
          ${renderAvatar(q, 'small')}
          <div>
            <strong>${q.name}</strong>
            <div class="muted" style="font-size:0.78rem;">${q.franchise || 'Custom'} · ${q.image || 'No image'}</div>
          </div>
        </div>
        <div class="header-actions">
          <button class="btn small secondary" data-edit-db="${q.id}">Edit</button>
          <button class="btn small ghost" data-del-db="${q.id}">Delete</button>
        </div>
      </div>`
    )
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

/* ---------------- BUILD CAST ---------------- */
function renderCastScreen() {
  document.getElementById('selectedModeLabel').textContent = MODE_LABELS[state.mode] || state.mode;
  document.getElementById('castCount').textContent = state.cast.length;

  const selectedGrid = document.getElementById('selectedCastGrid');
  selectedGrid.innerHTML = state.cast
    .map(
      (q) => `
      <div class="cast-member-card anim-pop">
        <div class="cast-actions-float">
          <button class="circle-mini-btn" title="Edit season stats (1-15)" data-edit-season-stats="${q.id}">✎</button>
          <button class="circle-mini-btn" title="Remove from cast" data-remove-cast="${q.id}">×</button>
        </div>
        ${renderAvatar(q, '')}
        <span class="cast-name-tag">${q.name}</span>
      </div>`
    )
    .join('');

  selectedGrid.querySelectorAll('[data-remove-cast]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.cast = state.cast.filter((item) => item.id !== btn.dataset.removeCast);
      saveState();
      renderCastScreen();
    });
  });

  selectedGrid.querySelectorAll('[data-edit-season-stats]').forEach((btn) => {
    btn.addEventListener('click', () => openSeasonStatsModal(btn.dataset.editSeasonStats));
  });

  const filterSelect = document.getElementById('castFranchiseFilter');
  const currentFilter = filterSelect.value;
  const franchises = ['ALL', ...new Set(catalog.map((q) => q.franchise).filter(Boolean))];
  filterSelect.innerHTML = franchises.map((f) => `<option value="${f}">${f === 'ALL' ? 'All Franchises' : f}</option>`).join('');
  filterSelect.value = franchises.includes(currentFilter) ? currentFilter : 'ALL';

  const search = (document.getElementById('castSearchInput').value || '').toLowerCase().trim();
  const inCastIds = new Set(state.cast.map((c) => c.id));

  const suggestions = catalog.filter((q) => {
    if (inCastIds.has(q.id)) return false;
    const matchesSearch = !search || q.name.toLowerCase().includes(search) || (q.franchise || '').toLowerCase().includes(search);
    const matchesFranchise = filterSelect.value === 'ALL' || q.franchise === filterSelect.value;
    return matchesSearch && matchesFranchise;
  });

  const suggGrid = document.getElementById('suggestedQueensGrid');
  suggGrid.innerHTML = suggestions
    .map(
      (q) => `
      <button class="suggested-chip" data-add-cast="${q.id}">
        ${renderAvatar(q, 'small')}
        <span>${q.name}</span>
        <strong>+</strong>
      </button>`
    )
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
    history: [],
    eliminated: false
  });
  saveState();
  renderCastScreen();
}

function openSeasonStatsModal(queenId) {
  const queen = state.cast.find((q) => q.id === queenId);
  if (!queen) return;
  editingSeasonQueenId = queenId;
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
  document.getElementById('cfgDoubleTwists').value = state.config.doubleTwists;
  document.getElementById('cfgReturningQueen').value = state.config.returningQueen;
  document.getElementById('cfgNumChallenges').value = state.config.numChallenges;
}

function buildEpisodePlan() {
  state.config.seasonName = document.getElementById('cfgSeasonName').value.trim() || 'Werkroom Fantasy Season';
  const checkedJudge = document.querySelector('input[name="judgingMode"]:checked');
  state.config.judgingMode = checkedJudge ? checkedJudge.value : 'auto';
  state.config.premiereType = document.getElementById('cfgPremiereType').value;
  state.config.finaleType = document.getElementById('cfgFinaleType').value;
  state.config.doubleTwists = document.getElementById('cfgDoubleTwists').value;
  state.config.returningQueen = document.getElementById('cfgReturningQueen').value;
  state.config.numChallenges = Math.max(3, Math.min(25, Number(document.getElementById('cfgNumChallenges').value) || 8));

  state.cast.forEach((q) => {
    q.points = 0;
    q.history = [];
    q.eliminated = false;
    const base = q.seasonStats || q.stats || {};
    q.seasonStats = {};
    STAT_KEYS.forEach((k) => {
      q.seasonStats[k] = clampStat(base[k]);
    });
  });

  const shuffled = [...CHALLENGE_POOL].sort(() => Math.random() - 0.5);
  const selectedChallenges = [];
  for (let i = 0; i < state.config.numChallenges; i++) {
    selectedChallenges.push(shuffled[i % shuffled.length]);
  }

  const steps = [];
  selectedChallenges.forEach((ch, idx) => {
    steps.push({ type: 'intro', episode: idx + 1, challenge: ch });
    steps.push({ type: 'tops', episode: idx + 1, challenge: ch });
    steps.push({ type: 'bottoms', episode: idx + 1, challenge: ch });
    steps.push({ type: 'outcome', episode: idx + 1, challenge: ch, evaluated: false });
    if (ELIMINATION_MODES.has(state.mode)) {
      steps.push({ type: 'lipsync', episode: idx + 1, challenge: ch, evaluated: false });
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
  document.getElementById('stageSeasonBadge').textContent = `${state.config.seasonName} · ${MODE_LABELS[state.mode] || state.mode}`;
  const container = document.getElementById('stageContainer');
  const step = state.steps[state.stepIndex];

  if (!step) {
    renderFinalSummary(container);
    return;
  }

  const activeQueens = state.cast.filter((q) => !q.eliminated);

  if (step.type === 'intro') {
    container.innerHTML = `
      <div class="episode-banner-box anim-pop">
        <div class="ep-tag">${step.episode === 1 && state.config.premiereType === 'split' ? 'Split Premiere' : 'Episode'}</div>
        <div class="ep-title-card">Episode ${step.episode}</div>
        <div class="ep-sub-card">${step.challenge.name}</div>
      </div>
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
      <button class="btn gold large" id="btnNextStep">Start Challenge &rarr;</button>
    `;
    document.getElementById('btnNextStep').addEventListener('click', () => {
      state.stepIndex++;
      saveState();
      renderStageStep();
    });
    return;
  }

  if (step.type === 'tops' || step.type === 'bottoms') {
    if (!step.placements) {
      step.placements = evaluateChallengePlacements(activeQueens, step.challenge);
    }
    const isTops = step.type === 'tops';
    const filteredQueens = activeQueens.filter((q) => {
      const p = step.placements[q.id];
      return isTops ? p === 'WIN' || p === 'HIGH' : p === 'BTM' || p === 'LOW';
    });

    container.innerHTML = `
      <div class="episode-banner-box anim-pop">
        <div class="ep-title-card" style="font-size:1.55rem;">Episode ${step.episode} · ${step.challenge.name}</div>
      </div>
      <h2 class="anim-pop" style="font-family:var(--font-display); font-size:2rem; text-shadow:0 2px 6px rgba(0,0,0,0.45);">
        ${isTops ? 'Top Queens' : 'Bottom Queens'}
      </h2>
      <div class="stage-queens-row">
        ${filteredQueens
          .map(
            (q) => `<div class="stage-queen-slot anim-pop">
              ${renderAvatar(q, 'large', `${isTops ? 'ring-top anim-pulse' : 'ring-btm anim-shake'}`)}
              <span class="name-pill">${q.name}</span>
            </div>`
          )
          .join('')}
      </div>
      <button class="btn gold large" id="btnNextStep">${isTops ? 'Reveal Bottom Queens &rarr;' : 'Judge Challenge &rarr;'}</button>
    `;
    document.getElementById('btnNextStep').addEventListener('click', () => {
      state.stepIndex++;
      saveState();
      renderStageStep();
    });
    return;
  }

  if (step.type === 'outcome') {
    const prevStep = state.steps[state.stepIndex - 1];
    const placements = prevStep && prevStep.placements ? prevStep.placements : evaluateChallengePlacements(activeQueens, step.challenge);

    // Manual or Hybrid selection UI before finalizing outcome
    if (!step.evaluated && (state.config.judgingMode === 'manual' || state.config.judgingMode === 'hybrid')) {
      const defaultWin = activeQueens.find((q) => placements[q.id] === 'WIN') || activeQueens[0];
      const defaultBtm = activeQueens.filter((q) => placements[q.id] === 'BTM');
      const btm1 = defaultBtm[0] || activeQueens[activeQueens.length - 1];
      const btm2 = defaultBtm[1] || activeQueens[Math.max(0, activeQueens.length - 2)];

      container.innerHTML = `
        <div class="episode-banner-box anim-pop">
          <div class="ep-title-card" style="font-size:1.55rem;">Your Judging Panel — Ep ${step.episode}</div>
        </div>
        <div class="manual-box anim-pop">
          <strong>Choose Challenge Winner &amp; Bottom Queens:</strong>
          <div class="manual-grid">
            <label>Challenge Winner (WIN)
              <select id="pickWinnerSelect">
                ${activeQueens.map((q) => `<option value="${q.id}" ${q.id === defaultWin.id ? 'selected' : ''}>${q.name}</option>`).join('')}
              </select>
            </label>
            <label>Bottom Queen #1
              <select id="pickBtm1Select" ${state.config.judgingMode === 'hybrid' ? 'disabled' : ''}>
                ${activeQueens.map((q) => `<option value="${q.id}" ${q.id === btm1.id ? 'selected' : ''}>${q.name}</option>`).join('')}
              </select>
            </label>
            <label>Bottom Queen #2
              <select id="pickBtm2Select" ${state.config.judgingMode === 'hybrid' ? 'disabled' : ''}>
                ${activeQueens.map((q) => `<option value="${q.id}" ${q.id === btm2.id ? 'selected' : ''}>${q.name}</option>`).join('')}
              </select>
            </label>
          </div>
          <div class="center-cta">
            <button class="btn gold" id="btnConfirmManualOutcome">Confirm Decision &rarr;</button>
          </div>
        </div>
      `;

      document.getElementById('btnConfirmManualOutcome').addEventListener('click', () => {
        const chosenWinId = document.getElementById('pickWinnerSelect').value;
        const chosenBtm1 = document.getElementById('pickBtm1Select').value;
        const chosenBtm2 = document.getElementById('pickBtm2Select').value;

        Object.keys(placements).forEach((qId) => {
          if (placements[qId] === 'WIN') placements[qId] = 'HIGH';
          if (placements[qId] === 'BTM') placements[qId] = 'SAFE';
        });
        placements[chosenWinId] = 'WIN';
        placements[chosenBtm1] = 'BTM';
        if (chosenBtm2 !== chosenBtm1) placements[chosenBtm2] = 'BTM';
        step.customBtmIds = [chosenBtm1, chosenBtm2].filter((v, i, arr) => arr.indexOf(v) === i);
        finalizeOutcomeStep(step, activeQueens, placements);
        renderStageStep();
      });
      return;
    }

    if (!step.evaluated) {
      finalizeOutcomeStep(step, activeQueens, placements);
    }

    const winnerQueen = activeQueens.find((q) => placements[q.id] === 'WIN') || activeQueens[0];
    container.innerHTML = `
      <div class="episode-banner-box anim-pop">
        <div class="ep-title-card" style="font-size:1.55rem;">Episode ${step.episode} Results</div>
      </div>
      <h2 class="anim-pop" style="font-family:var(--font-display); font-size:2rem; color:#fff; text-shadow:0 2px 6px rgba(0,0,0,0.5);">Challenge Winner (+4 pts)</h2>
      <div class="stage-queens-row">
        <div class="stage-queen-slot anim-pop">
          ${renderAvatar(winnerQueen, 'large', 'ring-win anim-pulse')}
          <span class="name-pill">${winnerQueen.name}</span>
          <span class="pts-pill">Total: ${winnerQueen.points} pts</span>
        </div>
      </div>
      <button class="btn gold large" id="btnNextStep">Continue &rarr;</button>
    `;
    document.getElementById('btnNextStep').addEventListener('click', () => {
      state.stepIndex++;
      saveState();
      renderStageStep();
    });
    return;
  }

  if (step.type === 'lipsync') {
    const outcomeStep = state.steps[state.stepIndex - 1];
    const btmCandidates =
      outcomeStep && outcomeStep.customBtmIds && outcomeStep.customBtmIds.length >= 2
        ? activeQueens.filter((q) => outcomeStep.customBtmIds.includes(q.id))
        : activeQueens.slice(-2);

    const qA = btmCandidates[0] || activeQueens[0];
    const qB = btmCandidates[1] || activeQueens[activeQueens.length - 1];

    if (activeQueens.length <= 3 || !qA || !qB || qA.id === qB.id) {
      state.stepIndex++;
      saveState();
      renderStageStep();
      return;
    }

    if (!step.evaluated && (state.config.judgingMode === 'manual' || state.config.judgingMode === 'hybrid')) {
      container.innerHTML = `
        <div class="episode-banner-box anim-pop">
          <div class="ep-tag">LIP SYNC FOR YOUR LIFE</div>
          <div class="ep-title-card" style="font-size:1.55rem;">${qA.name} vs. ${qB.name}</div>
        </div>
        <div class="manual-box anim-pop">
          <strong>Choose Lip Sync Winner &amp; Who Sashays Away:</strong>
          <div class="manual-grid">
            <label>Lip Sync Winner (Shantay)
              <select id="lsWinnerSelect">
                <option value="${qA.id}">${qA.name}</option>
                <option value="${qB.id}">${qB.name}</option>
              </select>
            </label>
            <label>Eliminated Queen (Sashay Away)
              <select id="lsElimSelect">
                <option value="${qB.id}">${qB.name}</option>
                <option value="${qA.id}">${qA.name}</option>
              </select>
            </label>
          </div>
          <div class="center-cta">
            <button class="btn pink" id="btnConfirmLipSync">Reveal Lip Sync Result</button>
          </div>
        </div>
      `;
      document.getElementById('btnConfirmLipSync').addEventListener('click', () => {
        const wId = document.getElementById('lsWinnerSelect').value;
        const eId = document.getElementById('lsElimSelect').value;
        const res = resolveLipSyncBattle(qA, qB, wId, eId);
        applyLipSyncResult(step, res.winner, res.eliminated);
        renderStageStep();
      });
      return;
    }

    if (!step.evaluated) {
      const res = resolveLipSyncBattle(qA, qB);
      applyLipSyncResult(step, res.winner, res.eliminated);
    }

    container.innerHTML = `
      <div class="episode-banner-box anim-pop">
        <div class="ep-tag">LIP SYNC RESULT</div>
        <div class="ep-title-card" style="font-size:1.55rem;">${qA.name} vs. ${qB.name}</div>
      </div>
      <div class="stage-queens-row">
        <div class="stage-queen-slot anim-pop">
          ${renderAvatar(step.lsWinner, 'large', 'ring-top anim-pulse')}
          <span class="name-pill">Shantay: ${step.lsWinner.name}</span>
        </div>
        <div class="stage-queen-slot anim-pop">
          ${renderAvatar(step.lsEliminated, 'large', 'ring-btm anim-shake')}
          <span class="name-pill">Sashay Away: ${step.lsEliminated.name}</span>
        </div>
      </div>
      <button class="btn gold large" id="btnNextStep">Next Episode &rarr;</button>
    `;
    document.getElementById('btnNextStep').addEventListener('click', () => {
      state.stepIndex++;
      saveState();
      renderStageStep();
    });
    return;
  }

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
    q.history.push(`${code}(+${pts})`);
  });
  saveState();
}

function applyLipSyncResult(step, winner, eliminated) {
  step.evaluated = true;
  step.lsWinner = winner;
  step.lsEliminated = eliminated;
  if (eliminated && eliminated.id !== winner.id) {
    eliminated.eliminated = true;
    if (eliminated.history.length > 0) {
      eliminated.history[eliminated.history.length - 1] = 'ELIM(+0)';
    } else {
      eliminated.history.push('ELIM(+0)');
    }
  }
  saveState();
}

function renderFinalSummary(container) {
  const ranked = [...state.cast].sort((a, b) => (b.points || 0) - (a.points || 0));
  const champion = ranked[0];

  container.innerHTML = `
    <div class="episode-banner-box anim-pop">
      <div class="ep-tag">GRAND FINALE</div>
      <div class="ep-title-card">CROWNED WINNER</div>
    </div>
    <div class="stage-queens-row">
      ${champion
        ? `<div class="stage-queen-slot anim-pop">
            ${renderAvatar(champion, 'large', 'ring-win anim-pulse')}
            <span class="name-pill" style="font-size:1.15rem;">${champion.name}</span>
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
  const table = document.getElementById('wikiTrackTable');
  const epCount = Math.max(0, ...(state.cast.map((q) => (q.history ? q.history.length : 0))));
  const sorted = [...state.cast].sort((a, b) => (b.points || 0) - (a.points || 0));

  let thead = '<tr><th>Queen</th><th>Franchise</th>';
  for (let i = 1; i <= epCount; i++) thead += `<th>Ep ${i}</th>`;
  thead += '<th>Total Pts</th></tr>';

  const tbody = sorted
    .map((q) => {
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
        cells.push(`<td class="${cls}">${raw}</td>`);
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
      catalog.unshift({ id: slug, name, franchise, image, stats });
    }
    saveCatalog();
    resetQueenForm();
    renderRosterScreen();
  });

  document.getElementById('btnResetQueenForm').addEventListener('click', resetQueenForm);
  document.getElementById('dbSearchInput').addEventListener('input', renderRosterScreen);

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

  document.getElementById('btnGoConfigure').addEventListener('click', () => {
    if (state.cast.length < 3) {
      alert('Please select at least 3 queens to start a season.');
      return;
    }
    showScreen('config');
  });

  document.getElementById('btnBackToCast').addEventListener('click', () => showScreen('cast'));
  document.getElementById('btnStartSeason').addEventListener('click', buildEpisodePlan);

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
    }
    document.getElementById('statsModal').classList.add('hidden');
  });

  document.getElementById('btnViewTrackMid').addEventListener('click', () => showScreen('track'));
  document.getElementById('btnSkipToFinale').addEventListener('click', () => {
    while (state.stepIndex < state.steps.length) {
      const step = state.steps[state.stepIndex];
      const active = state.cast.filter((q) => !q.eliminated);
      if (step.type === 'outcome' && !step.evaluated) {
        const placements = evaluateChallengePlacements(active, step.challenge);
        finalizeOutcomeStep(step, active, placements);
      } else if (step.type === 'lipsync' && !step.evaluated && ELIMINATION_MODES.has(state.mode) && active.length > 3) {
        const qA = active[active.length - 2];
        const qB = active[active.length - 1];
        if (qA && qB && qA.id !== qB.id) {
          const res = resolveLipSyncBattle(qA, qB);
          applyLipSyncResult(step, res.winner, res.eliminated);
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

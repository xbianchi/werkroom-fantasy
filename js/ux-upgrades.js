import { animateCounter, applyStaggerReveal } from './broadcast-fx.js';

// 1) Inicio ordenado por categorías
export const HUB_SECTIONS = [
  {
    title: 'Modos Especiales & Firma',
    modes: ['special', 'points-gauntlet']
  },
  {
    title: 'Clásicos & Puntos',
    modes: ['regular', 'all-winners', 'hybrid']
  },
  {
    title: 'Eliminación, Twists & Duelos',
    modes: ['legacy', 'assassin', 'golden-beaver', 'lalaparuza', 'teams', 'smackdown', 'rudemption', 'comedy', 'design']
  }
];

export function renderHubSections(container, modeDefs, onSelectMode) {
  container.innerHTML = '';
  HUB_SECTIONS.forEach((sec) => {
    const sectionEl = document.createElement('section');
    sectionEl.className = 'hub-category';
    sectionEl.innerHTML = `<h3 class="hub-category-title">${sec.title}</h3><div class="hub-grid"></div>`;
    const grid = sectionEl.querySelector('.hub-grid');

    sec.modes
      .map((id) => modeDefs[id])
      .filter(Boolean)
      .forEach((m) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'mode-card';
        card.innerHTML = `
          <span class="mode-badge">${m.badge || 'MODE'}</span>
          <strong>${m.name}</strong>
          <p>${m.desc}</p>
        `;
        card.addEventListener('click', () => onSelectMode(m.id));
        grid.appendChild(card);
      });

    container.appendChild(sectionEl);
  });
}

// 2) Buscador de reinas: sin muro de botones, solo sugerencias al buscar/enfocar
export function mountQueenAutocomplete({ inputEl, listEl, queens, onAdd }) {
  function renderSuggestions() {
    const q = inputEl.value.trim().toLowerCase();
    if (!q) {
      listEl.hidden = true;
      listEl.innerHTML = '';
      return;
    }
    const matches = queens
      .filter((queen) => queen.name.toLowerCase().includes(q) || queen.franchise.toLowerCase().includes(q))
      .slice(0, 7);

    listEl.innerHTML = '';
    if (!matches.length) {
      listEl.hidden = true;
      return;
    }
    matches.forEach((queen) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cast-suggestion-item';
      btn.innerHTML = `
        <img src="${queen.image}" alt="${queen.name}" width="32" height="32" style="border-radius:50%;object-fit:cover;" />
        <span>${queen.name}</span>
        <small style="margin-left:auto;opacity:.7;">${queen.franchise}</small>
      `;
      btn.addEventListener('click', () => {
        onAdd(queen);
        inputEl.value = '';
        listEl.hidden = true;
      });
      listEl.appendChild(btn);
    });
    listEl.hidden = false;
  }

  inputEl.addEventListener('input', renderSuggestions);
  inputEl.addEventListener('focus', renderSuggestions);
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.cast-search-wrap')) listEl.hidden = true;
  });
}

// 3) Control manual: full | hybrid | auto
export function getControlConfig(controlMode) {
  if (controlMode === 'full') {
    return { pickTops: true, pickWinner: true, pickBottoms: true, pickLow: true, pickLipSync: true };
  }
  if (controlMode === 'hybrid') {
    return { pickTops: false, pickWinner: true, pickBottoms: true, pickLow: false, pickLipSync: true };
  }
  return { pickTops: false, pickWinner: false, pickBottoms: false, pickLow: false, pickLipSync: false };
}

// 4, 5 & 6) Lip Sync táctil (sin siluetas tipo Sonic) + freeze-frame 350ms + B&W en salida
export function renderInteractiveLipSync({
  container,
  songTitle,
  queenA,
  queenB,
  onResolve,
  durationMs = 7000
}) {
  let pickedId = null;
  let doubleShantay = false;
  let doubleSashay = false;
  let focusIndex = 0;

  container.innerHTML = `
    <div class="lipsync-header">
      <div class="badge">LIP SYNC FOR YOUR LIFE</div>
      <h3>"${songTitle}"</h3>
      <small>Tocá el redondel de la reina que gana</small>
    </div>
    <div class="lipsync-arena">
      <div class="lipsync-lane is-focus is-leading" data-lane="0">
        <div class="lipsync-sparks"></div>
        <button type="button" class="queen-orb lipsync-orb" data-pick="${queenA.id}" style="background-image:url('${queenA.image}');background-size:cover;background-position:center;"></button>
        <strong>${queenA.name}</strong>
      </div>
      <div class="lipsync-lane is-dim" data-lane="1">
        <button type="button" class="queen-orb lipsync-orb" data-pick="${queenB.id}" style="background-image:url('${queenB.image}');background-size:cover;background-position:center;"></button>
        <strong>${queenB.name}</strong>
      </div>
    </div>
    <div class="lipsync-twists">
      <label><input type="checkbox" data-twist="shantay" /> Double Shantay</label>
      <label><input type="checkbox" data-twist="sashay" /> Double Sashay</label>
      <button type="button" class="btn-primary" data-confirm-ls>Confirmar</button>
    </div>
  `;

  const lanes = [...container.querySelectorAll('.lipsync-lane')];
  const cameraTimer = setInterval(() => {
    focusIndex = focusIndex === 0 ? 1 : 0;
    lanes.forEach((lane, i) => {
      lane.classList.toggle('is-focus', i === focusIndex);
      lane.classList.toggle('is-dim', i !== focusIndex);
    });
  }, 650);

  container.querySelectorAll('[data-pick]').forEach((orb) => {
    orb.addEventListener('click', () => {
      pickedId = orb.dataset.pick;
      container.querySelectorAll('.lipsync-lane').forEach((lane) => {
        const id = lane.querySelector('[data-pick]')?.dataset.pick;
        lane.classList.toggle('is-picked', id === pickedId);
      });
    });
  });

  container.querySelector('[data-twist="shantay"]').addEventListener('change', (e) => {
    doubleShantay = e.target.checked;
  });
  container.querySelector('[data-twist="sashay"]').addEventListener('change', (e) => {
    doubleSashay = e.target.checked;
  });

  container.querySelector('[data-confirm-ls]').addEventListener('click', () => {
    clearInterval(cameraTimer);
    const arena = container.querySelector('.lipsync-arena');
    arena.classList.add('is-freeze');

    const winnerId = pickedId || queenA.id;
    const loserId = winnerId === queenA.id ? queenB.id : queenA.id;

    container.querySelectorAll('[data-pick]').forEach((orb) => {
      const id = orb.dataset.pick;
      if (!doubleShantay && (doubleSashay || id === loserId)) {
        orb.classList.add('is-elim', 'is-sashay');
      }
      if (!doubleSashay && (doubleShantay || id === winnerId)) {
        orb.classList.add('is-win');
      }
    });

    setTimeout(() => {
      onResolve({ winnerId, loserId, doubleShantay, doubleSashay });
    }, 350);
  });

  setTimeout(() => {
    if (container.querySelector('[data-confirm-ls]')) {
      lanes.forEach((l, i) => l.classList.toggle('is-leading', i === (Math.random() > 0.5 ? 0 : 1)));
    }
  }, Math.min(durationMs, 3500));
}

// 7) Mini Challenge en pantalla propia con suspenso
export function renderMiniChallengeScreen({ container, episode, challengeName, contenders, winner, onNext }) {
  container.innerHTML = `
    <div class="mini-stage">
      <div class="badge">EPISODIO ${episode} · MINI CHALLENGE</div>
      <h2>${challengeName}</h2>
      <div class="outcome-stage" data-mini-orbs></div>
      <div class="mini-suspense" data-suspense>Calculando veredicto del jurado...</div>
      <button type="button" class="btn-primary" data-next hidden>Siguiente → Main Challenge</button>
    </div>
  `;

  const orbsWrap = container.querySelector('[data-mini-orbs]');
  contenders.forEach((q) => {
    const orb = document.createElement('div');
    orb.className = 'queen-orb';
    orb.dataset.qid = q.id;
    orb.style.cssText = `width:96px;height:96px;background-image:url('${q.image}');background-size:cover;background-position:center;`;
    orbsWrap.appendChild(orb);
  });
  applyStaggerReveal(orbsWrap, '.queen-orb', 70);

  setTimeout(() => {
    const suspense = container.querySelector('[data-suspense]');
    suspense.classList.remove('mini-suspense');
    suspense.innerHTML = `Ganadora del Mini Challenge: <strong>${winner.name}</strong>`;
    const winOrb = orbsWrap.querySelector(`[data-qid="${winner.id}"]`);
    winOrb?.classList.add('is-win');
    container.querySelector('[data-next]').hidden = false;
  }, 1600);

  container.querySelector('[data-next]').addEventListener('click', onNext);
}

export { animateCounter };

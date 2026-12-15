export const MINI_CHALLENGES_20 = [
  'Reading Is Fundamental (Library)',
  'Puppet Show',
  'Photoshoot in the Rain',
  'Extreme Drag Makeover in 15 Minutes',
  'Quick Drag & Makeover',
  'She Done Already Done Had Herses Trivia',
  'Snatch Game Warm-Up Pitch',
  'Pit Crew Photoshoot',
  'Mugshot / Jailhouse Glamour Shoot',
  'Drag Baby / Toddler Photoshoot',
  'Underwater / Poolside Glamour Shot',
  'Tucking & Padding Speed Challenge',
  'Lip Sync Warm-Up Battle',
  'Ballet / Pointe Shoe Balance Test',
  'Stand-Up One-Liner Roast Battle',
  'Wig Styling Speed Test',
  'RuPaul Trivia Face-Off',
  'High-Heel Runway Walk-Off',
  'Improv Commercial Pitch',
  'Werkroom Dance-Off'
];

export const LIPSYNC_SONGS = [
  { title: 'Supernova Hyperdrive', artist: 'Werkroom Diva', vibe: 'dance', bonusStats: ['dance', 'lipsync'] },
  { title: 'Splits & Velvet Kicks', artist: 'Neon Runway', vibe: 'dance', bonusStats: ['dance', 'lipsync'] },
  { title: 'Midnight Ballroom Rush', artist: 'House of Beats', vibe: 'dance', bonusStats: ['dance', 'lipsync'] },
  { title: 'Bimbo Glamour Extravaganza', artist: 'Camp Collective', vibe: 'comedy', bonusStats: ['comedy', 'improv'] },
  { title: 'Sashay & Punchline', artist: 'Drag Cabaret', vibe: 'comedy', bonusStats: ['comedy', 'improv'] },
  { title: 'Tucking on a Tuesday', artist: 'Werkroom Comedy', vibe: 'comedy', bonusStats: ['comedy', 'improv'] },
  { title: 'Spotlight Heartbreak', artist: 'Velvet Torch', vibe: 'vocal', bonusStats: ['singing', 'talent'] },
  { title: 'Crown on the High Note', artist: 'Stage Anthem', vibe: 'vocal', bonusStats: ['singing', 'talent'] },
  { title: 'After Hours Diva', artist: 'Soul Lounge', vibe: 'vocal', bonusStats: ['singing', 'talent'] },
  { title: 'Main Stage Showstopper', artist: 'Pop Royalty', vibe: 'pop', bonusStats: ['lipsync', 'talent'] },
  { title: 'Gold Sequins & Encore', artist: 'Glitz Band', vibe: 'pop', bonusStats: ['lipsync', 'dance'] },
  { title: 'Iconic Werkroom Anthem', artist: 'All-Star Mix', vibe: 'pop', bonusStats: ['lipsync', 'comedy'] }
];

export const CHALLENGE_POOL = [
  { id: 'snatch-game', name: 'Snatch Game', category: 'comedy', weights: { improv: 0.5, comedy: 0.35, acting: 0.15 } },
  { id: 'ball', name: 'Ball (3 Looks)', category: 'design', weights: { design: 0.55, talent: 0.25, dance: 0.2 } },
  { id: 'design', name: 'Design Challenge', category: 'design', weights: { design: 0.75, talent: 0.25 } },
  { id: 'rusical', name: 'Rusical', category: 'performance', weights: { singing: 0.45, dance: 0.3, acting: 0.25 } },
  { id: 'girl-groups', name: 'Girl Groups', category: 'performance', weights: { singing: 0.35, dance: 0.4, talent: 0.25 } },
  { id: 'rumix', name: 'Rumix', category: 'performance', weights: { singing: 0.35, talent: 0.35, dance: 0.3 } },
  { id: 'makeover', name: 'Makeover', category: 'design', weights: { design: 0.4, acting: 0.3, comedy: 0.3 } },
  { id: 'roast', name: 'Roast', category: 'comedy', weights: { comedy: 0.65, improv: 0.35 } },
  { id: 'stand-up', name: 'Stand-Up Comedy', category: 'comedy', weights: { comedy: 0.65, improv: 0.35 } },
  { id: 'acting', name: 'Acting Challenge', category: 'comedy', weights: { acting: 0.65, improv: 0.35 } },
  { id: 'improv', name: 'Improv Challenge', category: 'comedy', weights: { improv: 0.7, comedy: 0.3 } },
  { id: 'commercial', name: 'Commercial / Advert', category: 'comedy', weights: { comedy: 0.45, acting: 0.35, improv: 0.2 } },
  { id: 'branding', name: 'Branding Challenge', category: 'design', weights: { comedy: 0.35, design: 0.35, talent: 0.3 } },
  { id: 'talent-show', name: 'Talent Show', category: 'performance', weights: { talent: 0.6, lipsync: 0.2, dance: 0.2 } },
  { id: 'lalaparuza', name: 'Lip Sync LaLaPaRuZa', category: 'performance', weights: { lipsync: 0.7, dance: 0.3 } },
  { id: 'political-debate', name: 'Political / Debate', category: 'comedy', weights: { improv: 0.5, comedy: 0.5 } },
  { id: 'rapping', name: 'Rapping / Lyric Writing', category: 'performance', weights: { talent: 0.45, comedy: 0.3, lipsync: 0.25 } },
  { id: 'choreography', name: 'Choreography / Dance', category: 'performance', weights: { dance: 0.75, lipsync: 0.25 } },
  { id: 'photoshoot', name: 'Photoshoot Challenge', category: 'design', weights: { design: 0.45, acting: 0.3, talent: 0.25 } },
  { id: 'reading', name: 'Reading Challenge', category: 'comedy', weights: { comedy: 0.6, improv: 0.4 } }
];

export const POINT_MAP = {
  WIN: 4,
  HIGH: 3,
  SAFE: 2,
  LOW: 1,
  BTM: 0,
  ELIM: 0
};

export function getEffectiveStat(queen, statKey) {
  const base = (queen.seasonStats && queen.seasonStats[statKey]) ?? (queen.stats && queen.stats[statKey]) ?? 8;
  return Math.max(1, Math.min(15, Number(base)));
}

export function getSignatureStyle(queen) {
  const scores = [
    { label: 'Comedy & Improv Queen', val: getEffectiveStat(queen, 'comedy') + getEffectiveStat(queen, 'improv') },
    { label: 'Dance & Lip Sync Assassin', val: getEffectiveStat(queen, 'dance') + getEffectiveStat(queen, 'lipsync') },
    { label: 'Design & Runway Visionary', val: getEffectiveStat(queen, 'design') + getEffectiveStat(queen, 'talent') },
    { label: 'Vocal & Performance Star', val: getEffectiveStat(queen, 'singing') + getEffectiveStat(queen, 'acting') }
  ].sort((a, b) => b.val - a.val);
  return scores[0].label;
}

export function getPerformerArchetype(queen) {
  const comedyScore = getEffectiveStat(queen, 'comedy') + getEffectiveStat(queen, 'improv');
  const danceScore = getEffectiveStat(queen, 'dance') + getEffectiveStat(queen, 'lipsync');
  const vocalScore = getEffectiveStat(queen, 'singing') + getEffectiveStat(queen, 'talent');

  if (comedyScore >= danceScore && comedyScore >= vocalScore) {
    return { kind: 'comedy', animClass: 'perf-comedy', label: 'Comedy Bits & Antics' };
  }
  if (danceScore >= vocalScore) {
    return { kind: 'dance', animClass: 'perf-dance', label: 'Spins, Splits & Kicks' };
  }
  return { kind: 'vocal', animClass: 'perf-vocal', label: 'Stage Presence & High Notes' };
}

export function drawSeasonMiniChallenges(count) {
  const shuffled = [...MINI_CHALLENGES_20].sort(() => Math.random() - 0.5);
  const picked = [];
  for (let i = 0; i < count && i < MINI_CHALLENGES_20.length; i++) {
    picked.push(shuffled[i]);
  }
  return picked;
}

export function pickMiniChallengeWinner(activeQueens, miniTitle) {
  const lower = miniTitle.toLowerCase();
  const statKey = lower.includes('comedy') || lower.includes('roast') || lower.includes('reading') || lower.includes('trivia')
    ? 'comedy'
    : lower.includes('dance') || lower.includes('walk') || lower.includes('ballet') || lower.includes('lip sync')
      ? 'dance'
      : lower.includes('photoshoot') || lower.includes('makeover') || lower.includes('wig') || lower.includes('tucking')
        ? 'design'
        : 'improv';

  const ranked = [...activeQueens]
    .map((q) => ({ q, score: getEffectiveStat(q, statKey) + (Math.random() - 0.5) * 4 }))
    .sort((a, b) => b.score - a.score);
  return ranked[0] ? ranked[0].q : activeQueens[0];
}

export function pickRandomLipSyncSong() {
  return LIPSYNC_SONGS[Math.floor(Math.random() * LIPSYNC_SONGS.length)];
}

export function getChallengePoolForMode(mode) {
  if (mode === 'comedy-circuit') {
    return CHALLENGE_POOL.filter((c) => c.category === 'comedy');
  }
  if (mode === 'design-ball') {
    return CHALLENGE_POOL.filter((c) => c.category === 'design');
  }
  return CHALLENGE_POOL;
}

export function scoreQueenForChallenge(queen, challenge, moraleEnabled = false) {
  let weighted = 0;
  for (const [stat, weight] of Object.entries(challenge.weights)) {
    weighted += getEffectiveStat(queen, stat) * weight;
  }
  const moraleMod = moraleEnabled ? (Number(queen.morale) || 0) * 0.45 : 0;
  const rng = (Math.random() - 0.5) * 4.2;
  return weighted + moraleMod + rng;
}

export function evaluateChallengePlacements(activeQueens, challenge, moraleEnabled = false) {
  const scored = activeQueens
    .map((q) => ({ queen: q, score: scoreQueenForChallenge(q, challenge, moraleEnabled) }))
    .sort((a, b) => b.score - a.score);

  const n = scored.length;
  const placements = {};
  if (n === 0) return placements;

  placements[scored[0].queen.id] = 'WIN';

  const btmCount = n >= 5 ? 2 : Math.max(1, Math.min(2, n - 1));
  const btmStartIndex = n - btmCount;
  const highCount = n >= 7 ? 3 : n >= 4 ? 2 : 0;
  const lowCount = n >= 8 && btmStartIndex - (1 + highCount) >= 2 ? 1 : 0;

  for (let i = 1; i < n; i++) {
    const qId = scored[i].queen.id;
    if (i >= btmStartIndex) {
      placements[qId] = 'BTM';
    } else if (i <= highCount) {
      placements[qId] = 'HIGH';
    } else if (i >= btmStartIndex - lowCount) {
      placements[qId] = 'LOW';
    } else {
      placements[qId] = 'SAFE';
    }
  }

  return placements;
}

export function resolveLipSyncOutcome(queenA, queenB, options = {}) {
  const { winnerId = null, doubleSave = false, doubleElim = false, song = null } = options;

  if (doubleSave) {
    return { winner: null, eliminated: [], modeLabel: 'DOUBLE SHANTAY (BOTH SAVED)' };
  }
  if (doubleElim) {
    return { winner: null, eliminated: [queenA, queenB], modeLabel: 'DOUBLE SASHAY (BOTH ELIMINATED)' };
  }

  let winner = queenA;
  if (winnerId === queenB.id) {
    winner = queenB;
  } else if (!winnerId) {
    const bonusStats = song && Array.isArray(song.bonusStats) ? song.bonusStats : ['lipsync', 'dance'];
    const calcSongEdge = (q) => {
      const base = getEffectiveStat(q, 'lipsync') * 1.1;
      const extra = bonusStats.reduce((acc, s) => acc + getEffectiveStat(q, s) * 0.35, 0);
      return base + extra + (Math.random() - 0.5) * 4;
    };
    winner = calcSongEdge(queenA) >= calcSongEdge(queenB) ? queenA : queenB;
  }

  const loser = winner.id === queenA.id ? queenB : queenA;
  return { winner, eliminated: [loser], modeLabel: `${winner.name} SHANTAYS` };
}

export function simulateStaggeredFinale(contenders) {
  const ranked = [...contenders].sort((a, b) => {
    const aScore = (a.points || 0) + (Math.random() - 0.5) * 4;
    const bScore = (b.points || 0) + (Math.random() - 0.5) * 4;
    return bScore - aScore;
  });

  return ranked.map((queen, idx) => {
    if (idx < 4) return { queen, stage: 'Monologue (Lip Sync)', bonus: 4, badge: 'MON-4' };
    if (idx < 7) return { queen, stage: 'Rumix Verse', bonus: 3, badge: 'RMX-3' };
    if (idx < 10) return { queen, stage: 'Best Drag Runway', bonus: 2, badge: 'BD-2' };
    return { queen, stage: 'Final Cut (No Exit Points)', bonus: 0, badge: 'FIN-0' };
  });
}

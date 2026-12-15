export const CHALLENGE_POOL = [
  { id: 'snatch-game', name: 'Snatch Game', weights: { improv: 0.5, comedy: 0.35, acting: 0.15 } },
  { id: 'ball', name: 'Ball (3 Looks)', weights: { design: 0.55, talent: 0.25, dance: 0.2 } },
  { id: 'design', name: 'Design Challenge', weights: { design: 0.75, talent: 0.25 } },
  { id: 'rusical', name: 'Rusical', weights: { singing: 0.45, dance: 0.3, acting: 0.25 } },
  { id: 'girl-groups', name: 'Girl Groups', weights: { singing: 0.35, dance: 0.4, talent: 0.25 } },
  { id: 'rumix', name: 'Rumix', weights: { singing: 0.35, talent: 0.35, dance: 0.3 } },
  { id: 'makeover', name: 'Makeover', weights: { design: 0.4, acting: 0.3, comedy: 0.3 } },
  { id: 'roast', name: 'Roast', weights: { comedy: 0.65, improv: 0.35 } },
  { id: 'stand-up', name: 'Stand-Up Comedy', weights: { comedy: 0.65, improv: 0.35 } },
  { id: 'acting', name: 'Acting Challenge', weights: { acting: 0.65, improv: 0.35 } },
  { id: 'improv', name: 'Improv Challenge', weights: { improv: 0.7, comedy: 0.3 } },
  { id: 'commercial', name: 'Commercial / Advert', weights: { comedy: 0.45, acting: 0.35, improv: 0.2 } },
  { id: 'branding', name: 'Branding Challenge', weights: { comedy: 0.35, design: 0.35, talent: 0.3 } },
  { id: 'talent-show', name: 'Talent Show', weights: { talent: 0.6, lipsync: 0.2, dance: 0.2 } },
  { id: 'lalaparuza', name: 'Lip Sync LaLaPaRuZa', weights: { lipsync: 0.7, dance: 0.3 } },
  { id: 'political-debate', name: 'Political / Debate', weights: { improv: 0.5, comedy: 0.5 } },
  { id: 'rapping', name: 'Rapping / Lyric Writing', weights: { talent: 0.45, comedy: 0.3, lipsync: 0.25 } },
  { id: 'choreography', name: 'Choreography / Dance', weights: { dance: 0.75, lipsync: 0.25 } },
  { id: 'photoshoot', name: 'Photoshoot Challenge', weights: { design: 0.45, acting: 0.3, talent: 0.25 } },
  { id: 'reading', name: 'Reading Challenge', weights: { comedy: 0.6, improv: 0.4 } }
];

export const POINT_MAP = {
  WIN: 4,
  HIGH: 3,
  SAFE: 2,
  LOW: 1,
  BTM: 0,
  ELIM: 0
};

function getEffectiveStat(queen, statKey) {
  const base = (queen.seasonStats && queen.seasonStats[statKey]) ?? (queen.stats && queen.stats[statKey]) ?? 8;
  return Math.max(1, Math.min(15, Number(base)));
}

export function scoreQueenForChallenge(queen, challenge) {
  let weighted = 0;
  for (const [stat, weight] of Object.entries(challenge.weights)) {
    weighted += getEffectiveStat(queen, stat) * weight;
  }
  const rng = (Math.random() - 0.5) * 4.2;
  return weighted + rng;
}

export function evaluateChallengePlacements(activeQueens, challenge, manualOverrides = null) {
  if (manualOverrides && manualOverrides.placements) {
    return manualOverrides.placements;
  }

  const scored = activeQueens
    .map((q) => ({ queen: q, score: scoreQueenForChallenge(q, challenge) }))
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

export function resolveLipSyncBattle(queenA, queenB, forcedWinnerId = null, forcedEliminatedId = null) {
  let winner = queenA;
  if (forcedWinnerId === queenB.id) winner = queenB;
  else if (!forcedWinnerId) {
    const scoreA = getEffectiveStat(queenA, 'lipsync') * 1.15 + getEffectiveStat(queenA, 'dance') * 0.35 + (Math.random() - 0.5) * 4;
    const scoreB = getEffectiveStat(queenB, 'lipsync') * 1.15 + getEffectiveStat(queenB, 'dance') * 0.35 + (Math.random() - 0.5) * 4;
    winner = scoreA >= scoreB ? queenA : queenB;
  }

  let eliminated = winner.id === queenA.id ? queenB : queenA;
  if (forcedEliminatedId && (forcedEliminatedId === queenA.id || forcedEliminatedId === queenB.id)) {
    eliminated = forcedEliminatedId === queenA.id ? queenA : queenB;
  }

  return { winner, eliminated };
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

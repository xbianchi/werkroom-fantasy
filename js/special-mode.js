const CHALLENGE_FAMILIES = {
  comedy: ['Snatch Game', 'Roast', 'Improv News', 'Stand-Up'],
  design: ['Ball Extravaganza', 'Unconventional Design', 'Makeover'],
  dance: ['Rusical', 'Girl Groups', 'Rumix Choreography']
};

export const GAUNTLET_POINTS = {
  WIN: 5,
  HIGH: 3,
  SAFE: 2,
  LOW: 1,
  BTM: 0,
  MINI_WIN: 1
};

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function splitIntoGroups(queens, targetGroupSize = 10) {
  const list = shuffle(queens);
  const groupCount = Math.max(1, Math.round(list.length / targetGroupSize));
  const groups = Array.from({ length: groupCount }, () => []);
  list.forEach((q, idx) => groups[idx % groupCount].push(q));
  return groups;
}

export function pickVariedGroupChallenges() {
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  return shuffle([
    { name: pick(CHALLENGE_FAMILIES.comedy), category: 'comedy' },
    { name: pick(CHALLENGE_FAMILIES.design), category: 'design' },
    { name: pick(CHALLENGE_FAMILIES.dance), category: 'dance' }
  ]);
}

export function buildSpecialModePlan(cast, options = {}) {
  const {
    groupSize = cast.length >= 24 ? 10 : 6,
    advanceRatio = 0.6,
    callbackCount = 3,
    callbackMethod = 'lipsync', // 'lipsync' | 'points'
    includeMini = true
  } = options;

  const groups = splitIntoGroups(cast, groupSize);
  const steps = [];
  let ep = 1;

  // Acto I: 3 retos variados por grupo + corte del ~60%
  groups.forEach((members, gIdx) => {
    const challenges = pickVariedGroupChallenges();
    challenges.forEach((challenge, rIdx) => {
      steps.push({
        type: 'special-group-round',
        act: 1,
        episode: ep++,
        groupIndex: gIdx,
        roundInGroup: rIdx + 1,
        memberIds: members.map((q) => q.id),
        challenge,
        includeMini,
        evaluated: false
      });
    });

    const keepCount = Math.min(
      members.length,
      Math.max(2, Math.ceil(members.length * advanceRatio))
    );
    steps.push({
      type: 'special-group-cut',
      act: 1,
      episode: ep++,
      groupIndex: gIdx,
      memberIds: members.map((q) => q.id),
      keepCount,
      evaluated: false
    });
  });

  // Acto II: Comeback de 2-3 eliminadas
  steps.push({
    type: 'special-comeback',
    act: 2,
    episode: ep++,
    callbackCount,
    callbackMethod,
    evaluated: false
  });

  // Acto III: Pods de 4 -> Duelos de 2
  steps.push({
    type: 'special-funnel',
    act: 3,
    episode: ep++,
    evaluated: false
  });

  // Acto IV: Cierre por puntaje + Lip Sync final
  steps.push({
    type: 'special-finale',
    act: 4,
    episode: ep++,
    simulated: false
  });

  return steps;
}

export function buildFunnelPods(activeQueens) {
  const pool = shuffle(activeQueens);
  if (pool.length <= 6) {
    const pairs = [];
    for (let i = 0; i + 1 < pool.length; i += 2) {
      pairs.push({ kind: 'duel', members: [pool[i], pool[i + 1]] });
    }
    if (pool.length % 2 === 1) {
      pairs.push({ kind: 'bye', members: [pool[pool.length - 1]] });
    }
    return pairs;
  }

  const pods = [];
  for (let i = 0; i < pool.length; i += 4) {
    pods.push({ kind: 'pod4', members: pool.slice(i, i + 4) });
  }
  return pods;
}

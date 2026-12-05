const STORAGE_KEY = 'domino_brasil_rank_v1';

const DEFAULT_BOTS = [
  { id: 'bot-carlinhos', name: 'Mestre Carlinhos', avatar: '🎩', wins: 24, losses: 10, rankPoints: 680, isHuman: false },
  { id: 'bot-ana', name: 'Ana Estratégia', avatar: '🧠', wins: 19, losses: 11, rankPoints: 490, isHuman: false },
  { id: 'bot-ze', name: 'Seu Zé da Praça', avatar: '☕', wins: 14, losses: 13, rankPoints: 320, isHuman: false },
  { id: 'bot-lucas', name: 'Lucas "Bucha"', avatar: '🔥', wins: 9, losses: 12, rankPoints: 185, isHuman: false },
  { id: 'bot-maria', name: 'Dona Maria', avatar: '🌸', wins: 6, losses: 10, rankPoints: 110, isHuman: false }
];

const DEFAULT_STATE = {
  human: {
    id: 'human',
    name: 'Você',
    avatar: '😎',
    wins: 0,
    losses: 0,
    rankPoints: 0,
    carrocaWins: 0,
    laELoWins: 0,
    isHuman: true
  },
  bots: DEFAULT_BOTS
};

export function getRankTier(points) {
  if (points >= 1000) return { title: 'Lenda do Dominó', icon: '👑' };
  if (points >= 600) return { title: 'Estrategista do Trancado', icon: '♟️' };
  if (points >= 300) return { title: 'Mestre da Carroça', icon: '⚡' };
  if (points >= 100) return { title: 'Jogador de Boteco', icon: '🍺' };
  return { title: 'Novato da Praça', icon: '🌱' };
}

export function loadRankState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return {
      human: { ...DEFAULT_STATE.human, ...(parsed.human || {}) },
      bots: Array.isArray(parsed.bots) && parsed.bots.length ? parsed.bots : structuredClone(DEFAULT_BOTS)
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

export function saveRankState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function updateHumanName(name) {
  const state = loadRankState();
  const clean = (name || '').trim().slice(0, 16) || 'Você';
  state.human.name = clean;
  saveRankState(state);
  return state;
}

export function recordMatchOutcome({ humanWon, difficulty, hadCarroca, hadLaELo, botNamesInMatch = [] }) {
  const state = loadRankState();

  if (humanWon) {
    state.human.wins += 1;
    let gain = difficulty === 'pro' ? 35 : 25;
    if (hadCarroca) {
      gain += 10;
      state.human.carrocaWins += 1;
    }
    if (hadLaELo) {
      gain += 15;
      state.human.laELoWins += 1;
    }
    state.human.rankPoints += gain;
  } else {
    state.human.losses += 1;
    state.human.rankPoints = Math.max(0, state.human.rankPoints - 10);
  }

  // Slightly update bots that participated so the leaderboard feels alive
  state.bots.forEach((bot) => {
    if (botNamesInMatch.includes(bot.name)) {
      if (humanWon) {
        bot.losses += 1;
      } else {
        bot.wins += 1;
        bot.rankPoints += 18;
      }
    }
  });

  saveRankState(state);
  return state;
}

export function resetHumanRank() {
  const state = loadRankState();
  state.human = {
    ...DEFAULT_STATE.human,
    name: state.human.name
  };
  saveRankState(state);
  return state;
}

export function getLeaderboard() {
  const state = loadRankState();
  const all = [state.human, ...state.bots];
  return all.sort((a, b) => b.rankPoints - a.rankPoints || b.wins - a.wins);
}

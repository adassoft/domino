import {
  createDeck,
  shuffle,
  getBoardEnds,
  getPlayableTiles,
  placeTileOnBoard,
  determineFirstStarter,
  sumHandPoints,
  resolveBatida,
  resolveTrancado
} from './domino.js';
import { chooseAIMove } from './ai.js';
import { audioEngine } from './audio.js';
import {
  loadRankState,
  updateHumanName,
  recordMatchOutcome,
  resetHumanRank,
  getLeaderboard,
  getRankTier
} from './rank.js';
import { createDominoTileElement, renderBoardChain } from './board.js';

const BOT_PROFILES = [
  { name: 'Lucas "Bucha"', avatar: '🔥' },
  { name: 'Ana Estratégia', avatar: '🧠' },
  { name: 'Seu Zé da Praça', avatar: '☕' }
];

const config = {
  playerMode: '2', // '2' | '4-teams' | '3' | '4-solo'
  drawMode: 'monte', // 'monte' | 'tradicional'
  targetScore: 50,
  difficulty: 'pro'
};

let match = null;
let aiTimeout = null;
let toastTimeout = null;
let selectedTileId = null;

// DOM Elements
const screenLobby = document.getElementById('screen-lobby');
const screenGame = document.getElementById('screen-game');
const btnLeaveMatch = document.getElementById('btn-leave-match');
const btnMusic = document.getElementById('btn-music');
const musicIcon = document.getElementById('music-icon');
const btnAudio = document.getElementById('btn-audio');
const audioIcon = document.getElementById('audio-icon');
const tensionIndicator = document.getElementById('tension-indicator');
const tensionText = document.getElementById('tension-text');

const playerNameInput = document.getElementById('player-name-input');
const lobbyRankBadge = document.getElementById('lobby-rank-badge');
const statWins = document.getElementById('stat-wins');
const statMatches = document.getElementById('stat-matches');
const statWinrate = document.getElementById('stat-winrate');

const scoreboardBar = document.getElementById('scoreboard-bar');
const seatTop = document.getElementById('seat-top');
const seatLeft = document.getElementById('seat-left');
const seatRight = document.getElementById('seat-right');
const boardStage = document.getElementById('board-stage');
const btnDrawMonte = document.getElementById('btn-draw-monte');
const monteCountEl = document.getElementById('monte-count');
const playerHandEl = document.getElementById('player-hand');
const humanTurnBadge = document.getElementById('human-turn-badge');
const humanHandPoints = document.getElementById('human-hand-points');
const btnPass = document.getElementById('btn-pass');
const tableToast = document.getElementById('table-toast');

const sideChoiceBanner = document.getElementById('side-choice-banner');
const btnPlayLeft = document.getElementById('btn-play-left');
const btnPlayRight = document.getElementById('btn-play-right');
const btnCancelChoice = document.getElementById('btn-cancel-choice');
const leftValLabel = document.getElementById('left-val-label');
const rightValLabel = document.getElementById('right-val-label');

const modalRoundEnd = document.getElementById('modal-round-end');
const summaryBadge = document.getElementById('summary-badge');
const summaryTitle = document.getElementById('summary-title');
const summarySubtitle = document.getElementById('summary-subtitle');
const summaryBreakdown = document.getElementById('summary-breakdown');
const btnNextRound = document.getElementById('btn-next-round');
const btnBackLobby = document.getElementById('btn-back-lobby');

const modalRank = document.getElementById('modal-rank');
const rankTableBody = document.getElementById('rank-table-body');
const modalRules = document.getElementById('modal-rules');

// --- INITIALIZATION ---
function init() {
  bindLobbyOptions();
  refreshLobbyProfile();
  window.addEventListener('resize', () => {
    if (match && !screenGame.classList.contains('hidden')) {
      renderBoardChain(boardStage, match.board, match.anchorTileId, match.latestTileId);
    }
  });
}

function bindLobbyOptions() {
  setupSegmented('opt-players', (val) => { config.playerMode = val; });
  setupSegmented('opt-draw-mode', (val) => { config.drawMode = val; });
  setupSegmented('opt-target-score', (val) => { config.targetScore = Number(val); });
  setupSegmented('opt-difficulty', (val) => { config.difficulty = val; });

  playerNameInput.addEventListener('change', () => {
    updateHumanName(playerNameInput.value);
    refreshLobbyProfile();
  });

  document.getElementById('btn-start-game').addEventListener('click', () => {
    audioEngine.unlock();
    startNewMatch();
  });

  btnMusic.addEventListener('click', () => {
    const on = audioEngine.toggleMusic();
    musicIcon.textContent = on ? '🎵' : '🔇';
    btnMusic.style.opacity = on ? '1' : '0.6';
  });

  btnAudio.addEventListener('click', () => {
    const on = audioEngine.toggleSfx();
    audioIcon.textContent = on ? '🔊' : '🔈';
    btnAudio.style.opacity = on ? '1' : '0.6';
  });

  document.getElementById('btn-rank').addEventListener('click', openRankModal);
  document.getElementById('btn-rules').addEventListener('click', () => modalRules.classList.remove('hidden'));

  document.querySelectorAll('.close-modal').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById(btn.dataset.close).classList.add('hidden');
    });
  });

  document.getElementById('btn-reset-rank').addEventListener('click', () => {
    resetHumanRank();
    refreshLobbyProfile();
    openRankModal();
  });

  btnLeaveMatch.addEventListener('click', exitToLobby);
  btnBackLobby.addEventListener('click', exitToLobby);
  btnNextRound.addEventListener('click', () => {
    modalRoundEnd.classList.add('hidden');
    if (match.isMatchOver) {
      startNewMatch();
    } else {
      startRound();
    }
  });

  btnDrawMonte.addEventListener('click', handleHumanDrawMonte);
  btnPass.addEventListener('click', handleHumanPass);
  btnCancelChoice.addEventListener('click', cancelSideChoice);
}

function setupSegmented(containerId, onChange) {
  const container = document.getElementById(containerId);
  container.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      audioEngine.unlock();
      container.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      onChange(btn.dataset.value);
    });
  });
}

function refreshLobbyProfile() {
  const state = loadRankState();
  const h = state.human;
  playerNameInput.value = h.name;
  const tier = getRankTier(h.rankPoints);
  lobbyRankBadge.textContent = `${tier.icon} ${tier.title} • ${h.rankPoints} pts`;

  const total = h.wins + h.losses;
  const wr = total > 0 ? Math.round((h.wins / total) * 100) : 0;
  statWins.textContent = h.wins;
  statMatches.textContent = total;
  statWinrate.textContent = `${wr}%`;
}

function openRankModal() {
  const list = getLeaderboard();
  rankTableBody.innerHTML = '';
  list.forEach((entry, idx) => {
    const tr = document.createElement('tr');
    if (entry.isHuman) tr.classList.add('is-human');
    const tier = getRankTier(entry.rankPoints);
    tr.innerHTML = `
      <td><strong>${idx + 1}º</strong></td>
      <td>${entry.avatar} ${escapeHtml(entry.name)}</td>
      <td>${tier.icon} ${tier.title}</td>
      <td>${entry.wins} / ${entry.losses}</td>
      <td><strong>${entry.rankPoints}</strong></td>
    `;
    rankTableBody.appendChild(tr);
  });
  modalRank.classList.remove('hidden');
}

// --- MATCH LIFECYCLE ---
function startNewMatch() {
  const rankState = loadRankState();
  const humanName = rankState.human.name;
  const isTeams = config.playerMode === '4-teams';
  const count = config.playerMode === '2' ? 2 : config.playerMode === '3' ? 3 : 4;

  const players = [
    {
      id: 0,
      name: humanName,
      avatar: rankState.human.avatar,
      isHuman: true,
      team: 0,
      score: 0,
      hand: []
    }
  ];

  for (let i = 1; i < count; i++) {
    const prof = BOT_PROFILES[(i - 1) % BOT_PROFILES.length];
    players.push({
      id: i,
      name: prof.name,
      avatar: prof.avatar,
      isHuman: false,
      team: isTeams ? i % 2 : i,
      score: 0,
      hand: []
    });
  }

  match = {
    players,
    isTeams,
    teamScores: [0, 0],
    roundNumber: 0,
    lastWinnerIndex: null,
    board: [],
    monte: [],
    anchorTileId: null,
    latestTileId: null,
    forcedTileId: null,
    currentTurn: 0,
    consecutivePasses: 0,
    passedNumbers: players.map(() => new Set()),
    isRoundOver: false,
    isMatchOver: false,
    hadCarroca: false,
    hadLaELo: false
  };

  screenLobby.classList.add('hidden');
  screenGame.classList.remove('hidden');
  btnLeaveMatch.classList.remove('hidden');

  const modeLabel = `${isTeams ? 'Duplas 2x2' : `${count} Jogadores`} • ${
    config.drawMode === 'monte' ? 'Pegar no Monte' : 'Tradicional'
  } • Meta ${config.targetScore} pts`;
  document.getElementById('header-mode-label').textContent = modeLabel;

  audioEngine.setMatchActive(true);
  startRound();
}

function exitToLobby() {
  clearTimeout(aiTimeout);
  audioEngine.setMatchActive(false);
  audioEngine.setTension('calm');
  updateTensionUI('calm');
  modalRoundEnd.classList.add('hidden');
  screenGame.classList.add('hidden');
  screenLobby.classList.remove('hidden');
  btnLeaveMatch.classList.add('hidden');
  refreshLobbyProfile();
}

function startRound() {
  clearTimeout(aiTimeout);
  selectedTileId = null;
  sideChoiceBanner.classList.add('hidden');

  match.roundNumber += 1;
  match.board = [];
  match.anchorTileId = null;
  match.latestTileId = null;
  match.consecutivePasses = 0;
  match.passedNumbers = match.players.map(() => new Set());
  match.isRoundOver = false;

  const deck = shuffle(createDeck());
  match.players.forEach((p, idx) => {
    p.hand = deck.slice(idx * 7, (idx + 1) * 7);
  });

  const dealtCount = match.players.length * 7;
  match.monte = config.drawMode === 'monte' ? deck.slice(dealtCount) : [];

  if (match.roundNumber === 1 || match.lastWinnerIndex === null) {
    const starter = determineFirstStarter(match.players);
    match.currentTurn = starter.starterIndex;
    match.forcedTileId = starter.forcedTileId;
    showToast(`Rodada 1: ${match.players[match.currentTurn].name} sai com ${match.forcedTileId.replace('-', '–')}!`);
  } else {
    match.currentTurn = match.lastWinnerIndex;
    match.forcedTileId = null;
    showToast(`Rodada ${match.roundNumber}: ${match.players[match.currentTurn].name} inicia a mão!`);
  }

  audioEngine.playShuffle();
  renderAll();
  scheduleNextTurn();
}

function scheduleNextTurn() {
  if (match.isRoundOver) return;
  const current = match.players[match.currentTurn];
  if (!current.isHuman) {
    aiTimeout = setTimeout(() => runAITurn(), 780);
  }
}

// --- HUMAN ACTIONS ---
function onHumanTileClick(tile) {
  if (!match || match.isRoundOver || match.currentTurn !== 0) return;

  const playable = getPlayableTiles(match.players[0].hand, match.board, match.forcedTileId);
  const entry = playable.find((p) => p.tile.id === tile.id);
  if (!entry) return;

  const ends = getBoardEnds(match.board);
  const distinctEnds = ends && ends.left !== ends.right && entry.sides.length === 2;

  if (distinctEnds) {
    selectedTileId = tile.id;
    leftValLabel.textContent = ends.left;
    rightValLabel.textContent = ends.right;
    sideChoiceBanner.classList.remove('hidden');

    btnPlayLeft.onclick = () => {
      sideChoiceBanner.classList.add('hidden');
      executePlay(0, tile, 'left');
    };
    btnPlayRight.onclick = () => {
      sideChoiceBanner.classList.add('hidden');
      executePlay(0, tile, 'right');
    };
    renderPlayerHand();
    return;
  }

  executePlay(0, tile, entry.sides[0]);
}

function cancelSideChoice() {
  selectedTileId = null;
  sideChoiceBanner.classList.add('hidden');
  renderPlayerHand();
}

function handleHumanDrawMonte() {
  if (!match || match.isRoundOver || match.currentTurn !== 0) return;
  if (config.drawMode !== 'monte' || match.monte.length === 0) return;

  const human = match.players[0];
  const playableBefore = getPlayableTiles(human.hand, match.board, match.forcedTileId);
  if (playableBefore.length > 0) return;

  const drawn = match.monte.pop();
  human.hand.push(drawn);
  audioEngine.playDraw();
  showToast(`Você comprou [${drawn.a} | ${drawn.b}] do monte.`);
  renderAll();
}

function handleHumanPass() {
  if (!match || match.isRoundOver || match.currentTurn !== 0) return;
  executePass(0);
}

// --- AI TURN ---
function runAITurn() {
  if (!match || match.isRoundOver) return;
  const idx = match.currentTurn;
  const bot = match.players[idx];

  const move = chooseAIMove({
    player: bot,
    playerIndex: idx,
    players: match.players,
    board: match.board,
    forcedTileId: match.forcedTileId,
    difficulty: config.difficulty,
    isTeams: match.isTeams,
    passedNumbers: match.passedNumbers
  });

  if (move) {
    executePlay(idx, move.tile, move.side);
    return;
  }

  // No playable move: draw from monte if allowed and available
  if (config.drawMode === 'monte' && match.monte.length > 0) {
    const drawn = match.monte.pop();
    bot.hand.push(drawn);
    audioEngine.playDraw();
    showToast(`${bot.name} comprou do monte (${match.monte.length} restantes).`);
    renderAll();
    aiTimeout = setTimeout(() => runAITurn(), 480);
    return;
  }

  executePass(idx);
}

// --- CORE MOVE EXECUTION ---
function executePlay(playerIndex, tile, side) {
  const player = match.players[playerIndex];
  player.hand = player.hand.filter((t) => t.id !== tile.id);
  selectedTileId = null;

  const { nextBoard, wasLaELo } = placeTileOnBoard(match.board, tile, side, player.id);
  if (match.board.length === 0) {
    match.anchorTileId = tile.id;
  }
  match.board = nextBoard;
  match.latestTileId = tile.id;
  match.forcedTileId = null;
  match.consecutivePasses = 0;

  audioEngine.playTileClack(tile.isDouble);

  // Check Batida!
  if (player.hand.length === 0) {
    const result = resolveBatida({
      winnerIndex: playerIndex,
      players: match.players,
      isTeams: match.isTeams,
      winningTile: tile,
      wasLaELo
    });
    if (result.winnerIndex === 0 || (match.isTeams && result.winningTeam === 0)) {
      if (tile.isDouble) match.hadCarroca = true;
      if (wasLaELo) match.hadLaELo = true;
    }
    finishRound(result);
    return;
  }

  advanceTurn();
}

function executePass(playerIndex) {
  const player = match.players[playerIndex];
  audioEngine.playPass();
  showToast(`${player.name} passou a vez!`);

  const ends = getBoardEnds(match.board);
  if (ends) {
    match.passedNumbers[playerIndex].add(ends.left);
    match.passedNumbers[playerIndex].add(ends.right);
  }

  match.consecutivePasses += 1;

  // Check Jogo Trancado
  const monteEmpty = config.drawMode === 'tradicional' || match.monte.length === 0;
  if (monteEmpty && match.consecutivePasses >= match.players.length) {
    const result = resolveTrancado({
      players: match.players,
      isTeams: match.isTeams
    });
    finishRound(result);
    return;
  }

  advanceTurn();
}

function advanceTurn() {
  match.currentTurn = (match.currentTurn + 1) % match.players.length;
  renderAll();
  scheduleNextTurn();
}

// --- ROUND / MATCH END ---
function finishRound(result) {
  match.isRoundOver = true;
  clearTimeout(aiTimeout);

  if (!result.isDraw) {
    match.lastWinnerIndex = result.winnerIndex;
    if (match.isTeams) {
      match.teamScores[result.winningTeam] += result.pointsAwarded;
    } else {
      match.players[result.winnerIndex].score += result.pointsAwarded;
    }
  }

  const humanWonRound =
    !result.isDraw &&
    (result.winnerIndex === 0 || (match.isTeams && result.winningTeam === 0));

  // Check if targetScore reached
  let matchWinnerLabel = null;
  let humanWonMatch = false;

  if (match.isTeams) {
    if (match.teamScores[0] >= config.targetScore) {
      match.isMatchOver = true;
      humanWonMatch = true;
      matchWinnerLabel = 'Sua Dupla Venceu a Partida!';
    } else if (match.teamScores[1] >= config.targetScore) {
      match.isMatchOver = true;
      humanWonMatch = false;
      matchWinnerLabel = 'A Dupla Adversária Venceu!';
    }
  } else {
    const winnerPlayer = match.players.find((p) => p.score >= config.targetScore);
    if (winnerPlayer) {
      match.isMatchOver = true;
      humanWonMatch = winnerPlayer.isHuman;
      matchWinnerLabel = winnerPlayer.isHuman
        ? 'Você é o Campeão da Mesa!'
        : `${winnerPlayer.name} venceu a partida!`;
    }
  }

  renderAll();

  if (result.isDraw) {
    audioEngine.playPass();
  } else if (humanWonRound) {
    audioEngine.playVictory();
  } else {
    audioEngine.playDefeat();
  }

  if (match.isMatchOver) {
    audioEngine.setTension('calm');
    updateTensionUI('calm');
    recordMatchOutcome({
      humanWon: humanWonMatch,
      difficulty: config.difficulty,
      hadCarroca: match.hadCarroca,
      hadLaELo: match.hadLaELo,
      botNamesInMatch: match.players.filter((p) => !p.isHuman).map((p) => p.name)
    });
  }

  // Populate summary modal
  if (match.isMatchOver) {
    summaryBadge.textContent = humanWonMatch ? '🏆 VITÓRIA NA MESA!' : 'FIM DE PARTIDA';
    summaryTitle.textContent = matchWinnerLabel;
    summarySubtitle.textContent = humanWonMatch
      ? 'Seus pontos foram adicionados ao Ranking oficial.'
      : 'Não desanime! Analise as jogadas e tente a revanche.';
    btnNextRound.textContent = 'Jogar Novamente';
    btnBackLobby.classList.remove('hidden');
  } else {
    summaryBadge.textContent = result.bonusLabel || (result.type === 'batida' ? 'BATIDA!' : 'TRANCADO');
    if (result.isDraw) {
      summaryTitle.textContent = 'Mão Empatada!';
      summarySubtitle.textContent = 'Ninguém pontuou nesta rodada.';
    } else {
      const winnerName = match.isTeams
        ? result.winningTeam === 0
          ? 'Sua Dupla'
          : 'Dupla Adversária'
        : match.players[result.winnerIndex].name;
      summaryTitle.textContent = `${winnerName} levou +${result.pointsAwarded} pts!`;
      summarySubtitle.textContent =
        result.multiplier > 1
          ? `Pontuação dobrada (${result.bonusLabel})!`
          : 'Soma das pedras restantes dos adversários.';
    }
    btnNextRound.textContent = 'Próxima Rodada →';
    btnBackLobby.classList.add('hidden');
  }

  summaryBreakdown.innerHTML = '';
  match.players.forEach((p) => {
    const row = document.createElement('div');
    row.className = 'breakdown-row';
    const ptsLeft = sumHandPoints(p.hand);
    row.innerHTML = `
      <span>${p.avatar} ${escapeHtml(p.name)}</span>
      <span>${p.hand.length} pedras (${ptsLeft} pts)</span>
    `;
    summaryBreakdown.appendChild(row);
  });

  modalRoundEnd.classList.remove('hidden');
}

// --- RENDERING ---
function renderAll() {
  renderScoreboard();
  renderOpponents();
  renderBoardChain(boardStage, match.board, match.anchorTileId, match.latestTileId);
  renderMonteWidget();
  renderPlayerHand();
  updateTension();
}

function renderScoreboard() {
  scoreboardBar.innerHTML = '';
  if (match.isTeams) {
    const teams = [
      { label: `${match.players[0].name} & ${match.players[2].name}`, score: match.teamScores[0], active: match.currentTurn % 2 === 0 },
      { label: `${match.players[1].name} & ${match.players[3].name}`, score: match.teamScores[1], active: match.currentTurn % 2 === 1 }
    ];
    teams.forEach((t) => {
      const chip = document.createElement('div');
      chip.className = `score-chip ${t.active ? 'active-turn' : ''}`;
      chip.innerHTML = `<span>${escapeHtml(t.label)}</span><span class="score-val">${t.score} / ${config.targetScore}</span>`;
      scoreboardBar.appendChild(chip);
    });
  } else {
    match.players.forEach((p, idx) => {
      const chip = document.createElement('div');
      chip.className = `score-chip ${match.currentTurn === idx ? 'active-turn' : ''}`;
      chip.innerHTML = `<span>${p.avatar} ${escapeHtml(p.name)}</span><span class="score-val">${p.score} / ${config.targetScore}</span>`;
      scoreboardBar.appendChild(chip);
    });
  }
}

function renderOpponents() {
  seatTop.innerHTML = '';
  seatLeft.innerHTML = '';
  seatRight.innerHTML = '';

  const count = match.players.length;
  if (count === 2) {
    seatTop.appendChild(createOpponentCard(match.players[1], 1));
  } else if (count === 3) {
    seatRight.appendChild(createOpponentCard(match.players[1], 1));
    seatLeft.appendChild(createOpponentCard(match.players[2], 2));
  } else {
    seatRight.appendChild(createOpponentCard(match.players[1], 1));
    seatTop.appendChild(createOpponentCard(match.players[2], 2));
    seatLeft.appendChild(createOpponentCard(match.players[3], 3));
  }
}

function createOpponentCard(player, idx) {
  const card = document.createElement('div');
  const isTurn = match.currentTurn === idx && !match.isRoundOver;
  const isOneLeft = player.hand.length === 1;
  card.className = `opponent-card ${isTurn ? 'is-turn' : ''} ${isOneLeft ? 'one-tile-alert' : ''}`;

  const teamTag =
    match.isTeams && player.team === 0 ? '<span class="opp-team-tag">Parceiro</span>' : '';

  const backsHtml = player.hand.map(() => '<span class="opp-mini-back"></span>').join('');
  const countText = isOneLeft ? '⚠️ 1 PEDRA!' : `${player.hand.length} pedras`;

  card.innerHTML = `
    <div class="opp-header">
      <span>${player.avatar}</span>
      <span>${escapeHtml(player.name)}</span>
      ${teamTag}
    </div>
    <div class="opp-tiles-mini">${backsHtml}</div>
    <div class="opp-count-badge ${isOneLeft ? 'danger' : ''}">${countText}</div>
  `;
  return card;
}

function renderMonteWidget() {
  if (config.drawMode !== 'monte') {
    btnDrawMonte.classList.add('hidden');
    return;
  }
  btnDrawMonte.classList.remove('hidden');
  monteCountEl.textContent = match.monte.length;

  const human = match.players[0];
  const isMyTurn = match.currentTurn === 0 && !match.isRoundOver;
  const playable = getPlayableTiles(human.hand, match.board, match.forcedTileId);
  const canDraw = isMyTurn && playable.length === 0 && match.monte.length > 0;

  btnDrawMonte.disabled = !canDraw;
  btnDrawMonte.classList.toggle('can-draw', canDraw);
}

function renderPlayerHand() {
  const human = match.players[0];
  const isMyTurn = match.currentTurn === 0 && !match.isRoundOver;
  const playable = isMyTurn ? getPlayableTiles(human.hand, match.board, match.forcedTileId) : [];
  const playableIds = new Set(playable.map((p) => p.tile.id));

  humanTurnBadge.textContent = isMyTurn
    ? 'Sua Vez!'
    : `Vez de ${match.players[match.currentTurn].name}`;
  humanTurnBadge.classList.toggle('my-turn', isMyTurn);
  humanHandPoints.textContent = `${sumHandPoints(human.hand)} pts na mão`;

  // Show Pass button only when it's human's turn, no playable tiles, and cannot draw
  const mustPass =
    isMyTurn &&
    playable.length === 0 &&
    (config.drawMode === 'tradicional' || match.monte.length === 0);
  btnPass.classList.toggle('hidden', !mustPass);

  playerHandEl.innerHTML = '';
  human.hand.forEach((tile) => {
    const canPlay = playableIds.has(tile.id);
    const tileEl = createDominoTileElement(tile.a, tile.b, {
      orientation: 'vertical',
      playable: canPlay,
      selected: selectedTileId === tile.id
    });
    tileEl.classList.add('hand-tile');
    if (canPlay) {
      tileEl.addEventListener('click', () => onHumanTileClick(tile));
    }
    playerHandEl.appendChild(tileEl);
  });
}

function updateTension() {
  if (!match || match.isRoundOver) {
    audioEngine.setTension('calm');
    updateTensionUI('calm');
    return;
  }

  const minHand = Math.min(...match.players.map((p) => p.hand.length));
  let level = 'calm';
  if (minHand <= 1) {
    level = 'high';
  } else if (minHand === 2 || (config.drawMode === 'monte' && match.monte.length <= 2 && match.board.length > 8)) {
    level = 'medium';
  }

  audioEngine.setTension(level);
  updateTensionUI(level);
}

function updateTensionUI(level) {
  tensionIndicator.classList.remove('medium', 'high');
  if (level === 'high') {
    tensionIndicator.classList.add('high');
    tensionText.textContent = 'TENSÃO MÁXIMA!';
  } else if (level === 'medium') {
    tensionIndicator.classList.add('medium');
    tensionText.textContent = 'Clima Esquentando';
  } else {
    tensionText.textContent = 'Clima Tranquilo';
  }
}

function showToast(msg) {
  clearTimeout(toastTimeout);
  tableToast.textContent = msg;
  tableToast.classList.remove('hidden');
  toastTimeout = setTimeout(() => {
    tableToast.classList.add('hidden');
  }, 2400);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

init();

import {
  createDeck,
  shuffle,
  getBoardEnds,
  getPlayableTiles,
  getValidMovesForTile,
  placeTileOnBoard,
  determineFirstStarter,
  sumHandPoints,
  resolveBatida,
  resolveTrancado
} from './domino.js';
import { chooseAIMove } from './ai.js';

const BOT_PROFILES = [
  { name: 'Lucas "Bucha"', avatar: '🔥' },
  { name: 'Ana Estratégia', avatar: '🧠' },
  { name: 'Seu Zé da Praça', avatar: '☕' }
];

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export class RoomManager {
  constructor() {
    this.rooms = new Map();
    this.clientMeta = new WeakMap();
  }

  handleConnection(ws) {
    this.clientMeta.set(ws, { roomCode: null, seatIndex: null });

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw);
      } catch {
        return;
      }
      this._onMessage(ws, msg);
    });

    ws.on('close', () => {
      this._leaveCurrentRoom(ws, false);
    });
  }

  _send(ws, payload) {
    ws.send(JSON.stringify(payload));
  }

  _generateCode() {
    let code = '';
    do {
      code = Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
    } while (this.rooms.has(code));
    return code;
  }

  _onMessage(ws, msg) {
    switch (msg.type) {
      case 'create_room':
        this._createRoom(ws, msg);
        break;
      case 'join_room':
        this._joinRoom(ws, msg);
        break;
      case 'rejoin_room':
        this._rejoinRoom(ws, msg);
        break;
      case 'get_room_state':
        this._handleGetRoomState(ws);
        break;
      case 'ping':
        this._send(ws, { type: 'pong' });
        break;
      case 'leave_room':
        this._leaveCurrentRoom(ws, true);
        break;
      case 'start_match':
        this._startMatch(ws);
        break;
      case 'play_tile':
        this._handlePlayTile(ws, msg);
        break;
      case 'draw_monte':
        this._handleDrawMonte(ws, msg);
        break;
      case 'pass_turn':
        this._handlePassTurn(ws, msg);
        break;
      case 'next_round':
        this._handleNextRound(ws, msg);
        break;
      default:
        break;
    }
  }

  _createRoom(ws, msg) {
    this._leaveCurrentRoom(ws, true);
    const code = this._generateCode();
    const cfg = msg.config || {};
    const playerMode = cfg.playerMode || '2';
    const maxPlayers = playerMode === '2' ? 2 : playerMode === '3' ? 3 : 4;
    const isTeams = playerMode === '4-teams';
    const clientId = String(msg.clientId || Math.random().toString(36).slice(2));

    const room = {
      code,
      status: 'lobby', // 'lobby' | 'playing'
      config: {
        playerMode,
        drawMode: cfg.drawMode || 'monte',
        targetScore: Number(cfg.targetScore || 50),
        difficulty: cfg.difficulty || 'pro'
      },
      maxPlayers,
      isTeams,
      seats: [
        {
          seatIndex: 0,
          clientId,
          name: String(msg.playerName || 'Anfitrião').slice(0, 16),
          avatar: msg.avatar || '😎',
          isHuman: true,
          disconnectedAt: null,
          ws
        }
      ],
      match: null,
      aiTimer: null
    };

    this.rooms.set(code, room);
    this.clientMeta.set(ws, { roomCode: code, seatIndex: 0, clientId });
    this._broadcastLobby(room);
  }

  _joinRoom(ws, msg) {
    this._leaveCurrentRoom(ws, true);
    const code = String(msg.code || '').trim().toUpperCase();
    const room = this.rooms.get(code);
    const clientId = String(msg.clientId || Math.random().toString(36).slice(2));

    if (!room) {
      this._send(ws, { type: 'error', message: `Sala "${code}" não encontrada.` });
      return;
    }

    // If same clientId is already in this room, rejoin seamlessly
    const existing = room.seats.find((s) => s.clientId && s.clientId === clientId);
    if (existing) {
      existing.ws = ws;
      existing.disconnectedAt = null;
      this.clientMeta.set(ws, { roomCode: code, seatIndex: existing.seatIndex, clientId });
      if (room.status === 'lobby') this._broadcastLobby(room);
      else this._broadcastMatch(room, null);
      return;
    }

    if (room.status !== 'lobby') {
      this._send(ws, { type: 'error', message: 'Esta partida já começou.' });
      return;
    }
    if (room.seats.length >= room.maxPlayers) {
      this._send(ws, { type: 'error', message: 'A sala já está cheia.' });
      return;
    }

    const seatIndex = room.seats.length;
    room.seats.push({
      seatIndex,
      clientId,
      name: String(msg.playerName || `Jogador ${seatIndex + 1}`).slice(0, 16),
      avatar: msg.avatar || '🙂',
      isHuman: true,
      disconnectedAt: null,
      ws
    });

    this.clientMeta.set(ws, { roomCode: code, seatIndex, clientId });
    this._broadcastLobby(room);
  }

  _rejoinRoom(ws, msg) {
    const code = String(msg.code || '').trim().toUpperCase();
    const clientId = String(msg.clientId || '');
    const room = this.rooms.get(code);
    if (!room || !clientId) return;

    const existing = room.seats.find((s) => s.clientId === clientId);
    if (!existing) return;

    existing.ws = ws;
    existing.disconnectedAt = null;
    existing.isHuman = true;
    if (room.match && room.match.players[existing.seatIndex]) {
      room.match.players[existing.seatIndex].isHuman = true;
      room.match.players[existing.seatIndex].name = existing.name;
    }
    this.clientMeta.set(ws, { roomCode: code, seatIndex: existing.seatIndex, clientId });

    if (room.status === 'lobby') {
      this._broadcastLobby(room);
    } else {
      this._broadcastMatch(room, null);
    }
  }

  _handleGetRoomState(ws) {
    const meta = this.clientMeta.get(ws);
    if (!meta || !meta.roomCode) return;
    const room = this.rooms.get(meta.roomCode);
    if (!room) return;
    if (room.status === 'lobby') {
      this._broadcastLobby(room);
    } else if (room.match) {
      this._broadcastMatch(room, null);
    }
  }

  _leaveCurrentRoom(ws, explicit = false) {
    const meta = this.clientMeta.get(ws);
    if (!meta || !meta.roomCode) return;
    const room = this.rooms.get(meta.roomCode);
    this.clientMeta.set(ws, { roomCode: null, seatIndex: null, clientId: meta.clientId });
    if (!room) return;

    if (room.status === 'lobby') {
      if (!explicit) {
        // Mobile backgrounding grace period (e.g. switching to WhatsApp to send link)
        const seat = room.seats[meta.seatIndex];
        if (seat && seat.ws === ws) {
          seat.ws = null;
          seat.disconnectedAt = Date.now();
          setTimeout(() => {
            if (room.status === 'lobby' && seat.ws === null && seat.disconnectedAt && Date.now() - seat.disconnectedAt >= 55000) {
              room.seats = room.seats.filter((s) => s !== seat);
              if (room.seats.length === 0) {
                this.rooms.delete(room.code);
                return;
              }
              room.seats.forEach((s, idx) => {
                s.seatIndex = idx;
                if (s.ws) this.clientMeta.set(s.ws, { roomCode: room.code, seatIndex: idx, clientId: s.clientId });
              });
              this._broadcastLobby(room);
            }
          }, 60000);
        }
        return;
      }

      room.seats = room.seats.filter((s) => s.ws !== ws);
      if (room.seats.length === 0) {
        this.rooms.delete(room.code);
        return;
      }
      room.seats.forEach((s, idx) => {
        s.seatIndex = idx;
        if (s.ws) this.clientMeta.set(s.ws, { roomCode: room.code, seatIndex: idx, clientId: s.clientId });
      });
      this._broadcastLobby(room);
    } else if (room.match) {
      // Mid-match disconnect: convert seat to AI bot only if explicit leave or after grace
      const seat = room.seats[meta.seatIndex];
      if (!explicit && seat && seat.ws === ws) {
        seat.ws = null;
        seat.disconnectedAt = Date.now();
        return;
      }
      if (seat) {
        seat.isHuman = false;
        seat.ws = null;
      }
      const player = room.match.players[meta.seatIndex];
      if (player) {
        player.isHuman = false;
        player.name = `${player.name} (Bot)`;
      }
      const anyHumanLeft = room.seats.some((s) => s.isHuman && s.ws);
      if (!anyHumanLeft) {
        clearTimeout(room.aiTimer);
        this.rooms.delete(room.code);
        return;
      }
      this._broadcastMatch(room, { type: 'toast', text: `${player?.name || 'Jogador'} saiu e virou Bot.` });
      if (room.match.currentTurn === meta.seatIndex && !room.match.isRoundOver) {
        this._scheduleAI(room);
      }
    }
  }

  _broadcastLobby(room) {
    const payload = {
      type: 'room_state',
      code: room.code,
      config: room.config,
      maxPlayers: room.maxPlayers,
      isTeams: room.isTeams,
      seats: room.seats.map((s) => ({
        seatIndex: s.seatIndex,
        name: s.name,
        avatar: s.avatar,
        isHuman: s.isHuman
      }))
    };

    room.seats.forEach((s) => {
      if (s.ws) {
        this._send(s.ws, { ...payload, mySeat: s.seatIndex, isHost: s.seatIndex === 0 });
      }
    });
  }

  _startMatch(ws) {
    const meta = this.clientMeta.get(ws);
    if (!meta || !meta.roomCode) return;
    const room = this.rooms.get(meta.roomCode);
    if (!room || meta.seatIndex !== 0) return;

    room.status = 'playing';

    // Fill remaining seats with Bots
    const fullSeats = [...room.seats];
    let botIdx = 0;
    while (fullSeats.length < room.maxPlayers) {
      const prof = BOT_PROFILES[botIdx % BOT_PROFILES.length];
      fullSeats.push({
        seatIndex: fullSeats.length,
        name: prof.name,
        avatar: prof.avatar,
        isHuman: false,
        ws: null
      });
      botIdx++;
    }
    room.seats = fullSeats;

    const players = fullSeats.map((s) => ({
      id: s.seatIndex,
      name: s.name,
      avatar: s.avatar,
      isHuman: s.isHuman,
      team: room.isTeams ? s.seatIndex % 2 : s.seatIndex,
      score: 0,
      hand: []
    }));

    room.match = {
      players,
      isTeams: room.isTeams,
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
      lastResult: null,
      hadCarrocaBySeat: players.map(() => false),
      hadLaELoBySeat: players.map(() => false)
    };

    this._startRound(room);
  }

  _startRound(room) {
    clearTimeout(room.aiTimer);
    const m = room.match;
    m.roundNumber += 1;
    m.board = [];
    m.anchorTileId = null;
    m.latestTileId = null;
    m.consecutivePasses = 0;
    m.passedNumbers = m.players.map(() => new Set());
    m.isRoundOver = false;
    m.lastResult = null;

    const deck = shuffle(createDeck());
    m.players.forEach((p, idx) => {
      p.hand = deck.slice(idx * 7, (idx + 1) * 7);
    });

    const dealtCount = m.players.length * 7;
    m.monte = room.config.drawMode === 'monte' ? deck.slice(dealtCount) : [];

    let toastText;
    if (m.roundNumber === 1 || m.lastWinnerIndex === null) {
      const starter = determineFirstStarter(m.players);
      m.currentTurn = starter.starterIndex;
      m.forcedTileId = starter.forcedTileId;
      toastText = `Rodada 1: ${m.players[m.currentTurn].name} sai com ${m.forcedTileId.replace('-', '–')}!`;
    } else {
      m.currentTurn = m.lastWinnerIndex;
      m.forcedTileId = null;
      toastText = `Rodada ${m.roundNumber}: ${m.players[m.currentTurn].name} inicia a mão!`;
    }

    this._broadcastMatch(room, { type: 'shuffle', text: toastText });
    this._scheduleAI(room);
  }

  _scheduleAI(room) {
    clearTimeout(room.aiTimer);
    const m = room.match;
    if (!m || m.isRoundOver) return;
    const current = m.players[m.currentTurn];
    if (!current.isHuman) {
      room.aiTimer = setTimeout(() => this._runAITurn(room), 780);
    }
  }

  _runAITurn(room) {
    const m = room.match;
    if (!m || m.isRoundOver) return;
    const idx = m.currentTurn;
    const bot = m.players[idx];

    const move = chooseAIMove({
      player: bot,
      playerIndex: idx,
      players: m.players,
      board: m.board,
      forcedTileId: m.forcedTileId,
      difficulty: room.config.difficulty,
      isTeams: m.isTeams,
      passedNumbers: m.passedNumbers
    });

    if (move) {
      this._executePlay(room, idx, move.tile, move.side);
      return;
    }

    if (room.config.drawMode === 'monte' && m.monte.length > 0) {
      const drawn = m.monte.pop();
      bot.hand.push(drawn);
      this._broadcastMatch(room, {
        type: 'draw',
        text: `${bot.name} comprou do monte (${m.monte.length} restantes).`
      });
      room.aiTimer = setTimeout(() => this._runAITurn(room), 480);
      return;
    }

    this._executePass(room, idx);
  }

  _resolveMeta(ws, msg) {
    let meta = this.clientMeta.get(ws);
    if ((!meta || !meta.roomCode) && msg && msg.roomCode && msg.clientId) {
      const code = String(msg.roomCode).trim().toUpperCase();
      const room = this.rooms.get(code);
      const seat = room?.seats.find((s) => s.clientId === msg.clientId);
      if (room && seat) {
        seat.ws = ws;
        seat.disconnectedAt = null;
        seat.isHuman = true;
        if (room.match && room.match.players[seat.seatIndex]) {
          room.match.players[seat.seatIndex].isHuman = true;
          room.match.players[seat.seatIndex].name = seat.name;
        }
        meta = { roomCode: code, seatIndex: seat.seatIndex, clientId: msg.clientId };
        this.clientMeta.set(ws, meta);
      }
    }
    return meta;
  }

  _handlePlayTile(ws, msg) {
    const meta = this._resolveMeta(ws, msg);
    if (!meta || !meta.roomCode) return;
    const room = this.rooms.get(meta.roomCode);
    if (!room || !room.match || room.match.isRoundOver) return;

    const m = room.match;
    if (m.currentTurn !== meta.seatIndex) return;

    const player = m.players[meta.seatIndex];
    const tile = player.hand.find((t) => t.id === msg.tileId);
    if (!tile) return;

    const validSides = getValidMovesForTile(tile, m.board, m.forcedTileId);
    if (!validSides.includes(msg.side)) return;

    this._executePlay(room, meta.seatIndex, tile, msg.side);
  }

  _handleDrawMonte(ws, msg) {
    const meta = this._resolveMeta(ws, msg);
    if (!meta || !meta.roomCode) return;
    const room = this.rooms.get(meta.roomCode);
    if (!room || !room.match || room.match.isRoundOver) return;

    const m = room.match;
    if (m.currentTurn !== meta.seatIndex) return;
    if (room.config.drawMode !== 'monte' || m.monte.length === 0) return;

    const player = m.players[meta.seatIndex];
    const playable = getPlayableTiles(player.hand, m.board, m.forcedTileId);
    if (playable.length > 0) return;

    const drawn = m.monte.pop();
    player.hand.push(drawn);
    this._broadcastMatch(room, {
      type: 'draw',
      actorSeat: meta.seatIndex,
      drawnTile: drawn,
      text: `${player.name} comprou do monte.`
    });
  }

  _handlePassTurn(ws, msg) {
    const meta = this._resolveMeta(ws, msg);
    if (!meta || !meta.roomCode) return;
    const room = this.rooms.get(meta.roomCode);
    if (!room || !room.match || room.match.isRoundOver) return;

    const m = room.match;
    if (m.currentTurn !== meta.seatIndex) return;

    const player = m.players[meta.seatIndex];
    const playable = getPlayableTiles(player.hand, m.board, m.forcedTileId);
    if (playable.length > 0) return;
    if (room.config.drawMode === 'monte' && m.monte.length > 0) return;

    this._executePass(room, meta.seatIndex);
  }

  _handleNextRound(ws, msg) {
    const meta = this._resolveMeta(ws, msg);
    if (!meta || !meta.roomCode) return;
    const room = this.rooms.get(meta.roomCode);
    if (!room || !room.match || !room.match.isRoundOver) return;

    if (room.match.isMatchOver) {
      // Reset scores for rematch
      room.match.players.forEach((p) => { p.score = 0; });
      room.match.teamScores = [0, 0];
      room.match.roundNumber = 0;
      room.match.lastWinnerIndex = null;
      room.match.isMatchOver = false;
      room.match.hadCarrocaBySeat.fill(false);
      room.match.hadLaELoBySeat.fill(false);
    }

    this._startRound(room);
  }

  _executePlay(room, playerIndex, tile, side) {
    const m = room.match;
    const player = m.players[playerIndex];
    player.hand = player.hand.filter((t) => t.id !== tile.id);

    const { nextBoard, wasLaELo } = placeTileOnBoard(m.board, tile, side, player.id);
    if (m.board.length === 0) {
      m.anchorTileId = tile.id;
    }
    m.board = nextBoard;
    m.latestTileId = tile.id;
    m.forcedTileId = null;
    m.consecutivePasses = 0;

    if (player.hand.length === 0) {
      const result = resolveBatida({
        winnerIndex: playerIndex,
        players: m.players,
        isTeams: m.isTeams,
        winningTile: tile,
        wasLaELo
      });
      if (tile.isDouble) m.hadCarrocaBySeat[playerIndex] = true;
      if (wasLaELo) m.hadLaELoBySeat[playerIndex] = true;
      this._finishRound(room, result, tile.isDouble);
      return;
    }

    m.currentTurn = (m.currentTurn + 1) % m.players.length;
    this._broadcastMatch(room, { type: 'play', isDouble: tile.isDouble });
    this._scheduleAI(room);
  }

  _executePass(room, playerIndex) {
    const m = room.match;
    const player = m.players[playerIndex];
    const ends = getBoardEnds(m.board);
    if (ends) {
      m.passedNumbers[playerIndex].add(ends.left);
      m.passedNumbers[playerIndex].add(ends.right);
    }
    m.consecutivePasses += 1;

    const monteEmpty = room.config.drawMode === 'tradicional' || m.monte.length === 0;
    if (monteEmpty && m.consecutivePasses >= m.players.length) {
      const result = resolveTrancado({
        players: m.players,
        isTeams: m.isTeams
      });
      this._finishRound(room, result, false);
      return;
    }

    m.currentTurn = (m.currentTurn + 1) % m.players.length;
    this._broadcastMatch(room, { type: 'pass', text: `${player.name} passou a vez!` });
    this._scheduleAI(room);
  }

  _finishRound(room, result, isDouble) {
    clearTimeout(room.aiTimer);
    const m = room.match;
    m.isRoundOver = true;
    m.lastResult = result;

    if (!result.isDraw) {
      m.lastWinnerIndex = result.winnerIndex;
      if (m.isTeams) {
        m.teamScores[result.winningTeam] += result.pointsAwarded;
      } else {
        m.players[result.winnerIndex].score += result.pointsAwarded;
      }
    }

    const target = room.config.targetScore;
    if (m.isTeams) {
      if (m.teamScores[0] >= target || m.teamScores[1] >= target) {
        m.isMatchOver = true;
      }
    } else if (m.players.some((p) => p.score >= target)) {
      m.isMatchOver = true;
    }

    this._broadcastMatch(room, { type: 'round_end', isDouble });
  }

  _broadcastMatch(room, event = null) {
    const m = room.match;
    room.seats.forEach((seat) => {
      if (!seat.ws) return;
      const mySeat = seat.seatIndex;
      const sanitizedPlayers = m.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        isHuman: p.isHuman,
        team: p.team,
        score: p.score,
        handCount: p.hand.length,
        handPoints: sumHandPoints(p.hand),
        hand: p.id === mySeat || m.isRoundOver ? p.hand : []
      }));

      // Only reveal drawnTile to the player who drew it
      let safeEvent = event;
      if (event && event.type === 'draw' && event.actorSeat !== mySeat && event.drawnTile) {
        safeEvent = { type: 'draw', text: event.text };
      }

      this._send(seat.ws, {
        type: 'match_state',
        roomCode: room.code,
        mySeat,
        config: room.config,
        event: safeEvent,
        match: {
          players: sanitizedPlayers,
          isTeams: m.isTeams,
          teamScores: m.teamScores,
          roundNumber: m.roundNumber,
          board: m.board,
          monteCount: m.monte.length,
          anchorTileId: m.anchorTileId,
          latestTileId: m.latestTileId,
          forcedTileId: m.currentTurn === mySeat ? m.forcedTileId : null,
          currentTurn: m.currentTurn,
          isRoundOver: m.isRoundOver,
          isMatchOver: m.isMatchOver,
          lastResult: m.lastResult,
          hadCarroca: m.hadCarrocaBySeat[mySeat],
          hadLaELo: m.hadLaELoBySeat[mySeat]
        }
      });
    });
  }
}

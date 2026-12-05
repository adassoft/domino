export function createDeck() {
  const deck = [];
  for (let a = 0; a <= 6; a++) {
    for (let b = a; b <= 6; b++) {
      deck.push({
        id: `${a}-${b}`,
        a,
        b,
        isDouble: a === b,
        points: a + b
      });
    }
  }
  return deck;
}

export function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function getBoardEnds(board) {
  if (!board.length) return null;
  return {
    left: board[0].leftVal,
    right: board[board.length - 1].rightVal
  };
}

export function getValidMovesForTile(tile, board, forcedTileId = null) {
  if (board.length === 0) {
    if (forcedTileId && tile.id !== forcedTileId) {
      return [];
    }
    return ['center'];
  }
  const { left, right } = getBoardEnds(board);
  const sides = [];
  if (tile.a === left || tile.b === left) sides.push('left');
  if (tile.a === right || tile.b === right) sides.push('right');
  return sides;
}

export function getPlayableTiles(hand, board, forcedTileId = null) {
  return hand
    .map((tile) => ({
      tile,
      sides: getValidMovesForTile(tile, board, forcedTileId)
    }))
    .filter((entry) => entry.sides.length > 0);
}

export function placeTileOnBoard(board, tile, side, playerId) {
  const nextBoard = [...board];
  if (nextBoard.length === 0) {
    nextBoard.push({
      ...tile,
      leftVal: tile.a,
      rightVal: tile.b,
      playedBy: playerId
    });
    return { nextBoard, wasLaELo: false };
  }

  const { left, right } = getBoardEnds(nextBoard);
  const fitsLeft = tile.a === left || tile.b === left;
  const fitsRight = tile.a === right || tile.b === right;
  const wasLaELo = left !== right && fitsLeft && fitsRight;

  if (side === 'left') {
    const leftVal = tile.b === left ? tile.a : tile.b;
    const rightVal = left;
    nextBoard.unshift({
      ...tile,
      leftVal,
      rightVal,
      playedBy: playerId
    });
  } else {
    const leftVal = right;
    const rightVal = tile.a === right ? tile.b : tile.a;
    nextBoard.push({
      ...tile,
      leftVal,
      rightVal,
      playedBy: playerId
    });
  }

  return { nextBoard, wasLaELo };
}

export function determineFirstStarter(players) {
  // Brazilian rule: 6-6 starts; if missing (1v1 or 3p), highest double, then highest sum
  for (let d = 6; d >= 0; d--) {
    const targetId = `${d}-${d}`;
    for (let i = 0; i < players.length; i++) {
      const found = players[i].hand.find((t) => t.id === targetId);
      if (found) {
        return { starterIndex: i, forcedTileId: found.id };
      }
    }
  }
  let bestPlayer = 0;
  let bestTile = players[0].hand[0];
  for (let i = 0; i < players.length; i++) {
    for (const tile of players[i].hand) {
      if (tile.points > bestTile.points) {
        bestTile = tile;
        bestPlayer = i;
      }
    }
  }
  return { starterIndex: bestPlayer, forcedTileId: bestTile.id };
}

export function sumHandPoints(hand) {
  return hand.reduce((acc, t) => acc + t.points, 0);
}

export function resolveBatida({ winnerIndex, players, isTeams, winningTile, wasLaELo }) {
  const winner = players[winnerIndex];
  const isCarroca = winningTile.isDouble;
  const multiplier = isCarroca || wasLaELo ? 2 : 1;

  let rawPoints = 0;
  if (isTeams) {
    const winningTeam = winner.team;
    rawPoints = players
      .filter((p) => p.team !== winningTeam)
      .reduce((sum, p) => sum + sumHandPoints(p.hand), 0);
  } else {
    rawPoints = players
      .filter((_, idx) => idx !== winnerIndex)
      .reduce((sum, p) => sum + sumHandPoints(p.hand), 0);
  }

  // Minimum 1 point if opponents only had 0-0
  const basePoints = Math.max(1, rawPoints);
  const totalPoints = basePoints * multiplier;

  let bonusLabel = null;
  if (isCarroca) bonusLabel = 'Batida de Carroça (2x)';
  else if (wasLaELo) bonusLabel = 'Batida de Lá e Ló (2x)';

  return {
    type: 'batida',
    isDraw: false,
    winnerIndex,
    winningTeam: winner.team,
    pointsAwarded: totalPoints,
    multiplier,
    bonusLabel
  };
}

export function resolveTrancado({ players, isTeams }) {
  if (isTeams) {
    const team0Pts = players
      .filter((p) => p.team === 0)
      .reduce((sum, p) => sum + sumHandPoints(p.hand), 0);
    const team1Pts = players
      .filter((p) => p.team === 1)
      .reduce((sum, p) => sum + sumHandPoints(p.hand), 0);

    if (team0Pts === team1Pts) {
      return {
        type: 'trancado',
        isDraw: true,
        winnerIndex: null,
        winningTeam: null,
        pointsAwarded: 0,
        bonusLabel: 'Empate no Trancado'
      };
    }

    const winningTeam = team0Pts < team1Pts ? 0 : 1;
    const loserPts = winningTeam === 0 ? team1Pts : team0Pts;
    const winnerIndex = players.findIndex((p) => p.team === winningTeam);

    return {
      type: 'trancado',
      isDraw: false,
      winnerIndex,
      winningTeam,
      pointsAwarded: Math.max(1, loserPts),
      bonusLabel: 'Jogo Trancado'
    };
  }

  const scores = players.map((p, idx) => ({ idx, pts: sumHandPoints(p.hand) }));
  const minPts = Math.min(...scores.map((s) => s.pts));
  const winners = scores.filter((s) => s.pts === minPts);

  if (winners.length > 1) {
    return {
      type: 'trancado',
      isDraw: true,
      winnerIndex: null,
      winningTeam: null,
      pointsAwarded: 0,
      bonusLabel: 'Empate no Trancado'
    };
  }

  const winnerIndex = winners[0].idx;
  const loserPts = scores
    .filter((s) => s.idx !== winnerIndex)
    .reduce((sum, s) => sum + s.pts, 0);

  return {
    type: 'trancado',
    isDraw: false,
    winnerIndex,
    winningTeam: players[winnerIndex].team,
    pointsAwarded: Math.max(1, loserPts),
    bonusLabel: 'Jogo Trancado'
  };
}

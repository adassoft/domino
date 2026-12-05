import { getPlayableTiles, getBoardEnds, sumHandPoints } from './domino.js';

export function chooseAIMove({
  player,
  playerIndex,
  players,
  board,
  forcedTileId,
  difficulty,
  isTeams,
  passedNumbers
}) {
  const playable = getPlayableTiles(player.hand, board, forcedTileId);
  if (playable.length === 0) return null;

  // If only 1 option with 1 side, return immediately
  if (playable.length === 1 && playable[0].sides.length === 1) {
    return { tile: playable[0].tile, side: playable[0].sides[0] };
  }

  // Expand all (tile, side) candidates
  const candidates = [];
  for (const entry of playable) {
    for (const side of entry.sides) {
      candidates.push({ tile: entry.tile, side });
    }
  }

  if (difficulty === 'normal') {
    // Casual: slight preference for doubles and high point tiles
    candidates.sort((c1, c2) => {
      const s1 = (c1.tile.isDouble ? 8 : 0) + c1.tile.points;
      const s2 = (c2.tile.isDouble ? 8 : 0) + c2.tile.points;
      return s2 - s1 + (Math.random() * 6 - 3);
    });
    return candidates[0];
  }

  // Strategist ('pro') evaluation
  const ends = getBoardEnds(board);
  const numberCountsInHand = new Array(7).fill(0);
  for (const t of player.hand) {
    numberCountsInHand[t.a]++;
    if (t.a !== t.b) numberCountsInHand[t.b]++;
  }

  const playedCounts = new Array(7).fill(0);
  for (const bt of board) {
    playedCounts[bt.a]++;
    if (bt.a !== bt.b) playedCounts[bt.b]++;
  }

  let bestMove = candidates[0];
  let bestScore = -Infinity;

  for (const cand of candidates) {
    const { tile, side } = cand;
    let score = 0;

    // Immediate win!
    if (player.hand.length === 1) {
      score += 1000;
      if (tile.isDouble) score += 200;
    }

    // Shed doubles & high-point tiles
    if (tile.isDouble) score += 18 + tile.points * 0.8;
    score += tile.points * 1.1;

    // Predict resulting open end
    let newEndVal = null;
    if (board.length === 0) {
      newEndVal = tile.b;
    } else if (side === 'left') {
      newEndVal = tile.b === ends.left ? tile.a : tile.b;
    } else {
      newEndVal = tile.a === ends.right ? tile.b : tile.a;
    }

    // Prefer leaving an open end we still hold copies of
    const remainingCopiesInHand =
      numberCountsInHand[newEndVal] - (tile.a === newEndVal || tile.b === newEndVal ? 1 : 0);
    score += remainingCopiesInHand * 7;

    // If hand points are low, locking (leaving rare numbers) is good; otherwise keep game flowing
    const myRemainingPts = sumHandPoints(player.hand) - tile.points;
    const totalVisibleOfEnd = playedCounts[newEndVal] + remainingCopiesInHand;
    if (myRemainingPts <= 10 && totalVisibleOfEnd >= 5) {
      score += 12;
    }

    // Team / Opponent pass awareness
    if (passedNumbers) {
      players.forEach((other, idx) => {
        if (idx === playerIndex) return;
        const otherPassed = passedNumbers[idx];
        if (!otherPassed) return;
        if (otherPassed.has(newEndVal)) {
          if (isTeams && other.team === player.team) {
            score -= 16; // Don't force partner to pass
          } else {
            score += 15; // Force opponent to pass / draw
          }
        }
      });
    }

    // Tiny jitter to avoid robotic determinism on equal moves
    score += Math.random() * 1.5;

    if (score > bestScore) {
      bestScore = score;
      bestMove = cand;
    }
  }

  return bestMove;
}

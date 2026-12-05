const PIP_MAP_VERTICAL = {
  0: [],
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8]
};

const PIP_MAP_HORIZONTAL = {
  0: [],
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 1, 2, 6, 7, 8]
};

function createHalfEl(val, orientation) {
  const half = document.createElement('div');
  half.className = 'tile-half';
  const activeIndices =
    orientation === 'horizontal' ? PIP_MAP_HORIZONTAL[val] : PIP_MAP_VERTICAL[val];

  for (let i = 0; i < 9; i++) {
    const cell = document.createElement('span');
    if (activeIndices.includes(i)) {
      cell.className = `pip-dot pip-${val}`;
    }
    half.appendChild(cell);
  }
  return half;
}

export function createDominoTileElement(
  firstVal,
  secondVal,
  {
    orientation = 'vertical',
    isBoardTile = false,
    isLatest = false,
    playable = false,
    selected = false
  } = {}
) {
  const el = document.createElement('div');
  el.className = `domino-tile ${orientation}`;
  if (isBoardTile) el.classList.add('board-tile');
  if (isLatest) el.classList.add('is-latest');
  if (playable) el.classList.add('playable');
  if (selected) el.classList.add('selected');

  el.appendChild(createHalfEl(firstVal, orientation));

  const divider = document.createElement('div');
  divider.className = 'tile-divider';
  el.appendChild(divider);

  el.appendChild(createHalfEl(secondVal, orientation));
  return el;
}

export function renderBoardChain(stageEl, board, anchorTileId, latestTileId) {
  stageEl.innerHTML = '';

  if (!board || board.length === 0) {
    const hint = document.createElement('div');
    hint.className = 'empty-board-hint';
    hint.textContent = 'Aguardando primeira pedra...';
    stageEl.appendChild(hint);
    return;
  }

  const container = stageEl.parentElement || stageEl;
  const stageW = Math.max(container.clientWidth || stageEl.clientWidth || 320, 220);
  const stageH = Math.max(container.clientHeight || stageEl.clientHeight || 260, 180);
  // Use wide span so chains stay straight as long as possible before turning
  const maxHalfSpan = stageW < 450
    ? Math.max(115, stageW * 0.42)
    : Math.max(220, Math.min(400, stageW * 0.44));

  let anchorIdx = board.findIndex((t) => t.id === anchorTileId);
  if (anchorIdx === -1) anchorIdx = Math.floor(board.length / 2);

  const placements = [];
  const GAP = 3;
  const ROW_STEP = 73; // 18 + 3 + 70 - 18 = 73px vertical step for clean 90° corners

  function tileSize(orientation) {
    return orientation === 'vertical' ? { w: 36, h: 70 } : { w: 70, h: 36 };
  }

  // Anchor at (0, 0)
  const anchor = board[anchorIdx];
  const anchorOrient = anchor.isDouble ? 'vertical' : 'horizontal';
  const anchorSz = tileSize(anchorOrient);
  placements.push({
    tile: anchor,
    cx: 0,
    cy: 0,
    w: anchorSz.w,
    h: anchorSz.h,
    orientation: anchorOrient,
    firstVal: anchor.leftVal,
    secondVal: anchor.rightVal
  });

  // --- RIGHT ARM (anchorIdx + 1 -> board.length - 1), turns DOWN when hitting edge ---
  let rEdgeX = anchorSz.w / 2;
  let rY = 0;
  let rDir = 1; // +1 right, -1 left
  let rJustTurned = false;

  for (let i = anchorIdx + 1; i < board.length; i++) {
    const tile = board[i];
    const wouldExceedRight = rDir === 1 && rEdgeX + GAP + 70 > maxHalfSpan;
    const wouldExceedLeft = rDir === -1 && rEdgeX - GAP - 70 < -maxHalfSpan;

    // Corner turn: place non-double vertically going down
    if (!tile.isDouble && !rJustTurned && (wouldExceedRight || wouldExceedLeft)) {
      const cx = rDir === 1 ? rEdgeX - 18 : rEdgeX + 18;
      const cy = rY + 18 + GAP + 35; // touches bottom of previous tile's outer half
      placements.push({
        tile,
        cx,
        cy,
        w: 36,
        h: 70,
        orientation: 'vertical',
        firstVal: tile.leftVal,  // top connects to previous rightVal
        secondVal: tile.rightVal // bottom is new open end
      });
      rDir = rDir === 1 ? -1 : 1;
      rY += ROW_STEP;
      rEdgeX = rDir === -1 ? cx - 18 : cx + 18;
      rJustTurned = true;
      continue;
    }

    rJustTurned = false;
    const orient = tile.isDouble ? 'vertical' : 'horizontal';
    const sz = tileSize(orient);
    const cx = rDir === 1 ? rEdgeX + GAP + sz.w / 2 : rEdgeX - GAP - sz.w / 2;
    rEdgeX = rDir === 1 ? cx + sz.w / 2 : cx - sz.w / 2;

    placements.push({
      tile,
      cx,
      cy: rY,
      w: sz.w,
      h: sz.h,
      orientation: orient,
      firstVal: rDir === 1 ? tile.leftVal : tile.rightVal,
      secondVal: rDir === 1 ? tile.rightVal : tile.leftVal
    });
  }

  // --- LEFT ARM (anchorIdx - 1 -> 0), turns UP when hitting edge ---
  let lEdgeX = -anchorSz.w / 2;
  let lY = 0;
  let lDir = -1; // -1 left, +1 right
  let lJustTurned = false;

  for (let i = anchorIdx - 1; i >= 0; i--) {
    const tile = board[i];
    const wouldExceedLeft = lDir === -1 && lEdgeX - GAP - 70 < -maxHalfSpan;
    const wouldExceedRight = lDir === 1 && lEdgeX + GAP + 70 > maxHalfSpan;

    // Corner turn: place non-double vertically going up
    if (!tile.isDouble && !lJustTurned && (wouldExceedLeft || wouldExceedRight)) {
      const cx = lDir === -1 ? lEdgeX + 18 : lEdgeX - 18;
      const cy = lY - 18 - GAP - 35; // touches top of previous tile's outer half
      placements.push({
        tile,
        cx,
        cy,
        w: 36,
        h: 70,
        orientation: 'vertical',
        firstVal: tile.leftVal,  // top is new open end
        secondVal: tile.rightVal // bottom connects to previous leftVal
      });
      lDir = lDir === -1 ? 1 : -1;
      lY -= ROW_STEP;
      lEdgeX = lDir === 1 ? cx + 18 : cx - 18;
      lJustTurned = true;
      continue;
    }

    lJustTurned = false;
    const orient = tile.isDouble ? 'vertical' : 'horizontal';
    const sz = tileSize(orient);
    const cx = lDir === -1 ? lEdgeX - GAP - sz.w / 2 : lEdgeX + GAP + sz.w / 2;
    lEdgeX = lDir === -1 ? cx - sz.w / 2 : cx + sz.w / 2;

    placements.push({
      tile,
      cx,
      cy: lY,
      w: sz.w,
      h: sz.h,
      orientation: orient,
      firstVal: lDir === -1 ? tile.leftVal : tile.rightVal,
      secondVal: lDir === -1 ? tile.rightVal : tile.leftVal
    });
  }

  // Compute bounding box & auto-fit inside stage
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of placements) {
    minX = Math.min(minX, p.cx - p.w / 2);
    maxX = Math.max(maxX, p.cx + p.w / 2);
    minY = Math.min(minY, p.cy - p.h / 2);
    maxY = Math.max(maxY, p.cy + p.h / 2);
  }

  const bw = maxX - minX;
  const bh = maxY - minY;
  const pad = stageW < 450 ? 14 : 28;
  const scale = Math.min(1.05, (stageW - pad) / Math.max(bw, 1), (stageH - pad) / Math.max(bh, 1));
  const boxCenterX = (minX + maxX) / 2;
  const boxCenterY = (minY + maxY) / 2;

  const wrapper = document.createElement('div');
  wrapper.style.position = 'absolute';
  wrapper.style.left = '50%';
  wrapper.style.top = '50%';
  wrapper.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(3)})`;
  wrapper.style.transformOrigin = 'center center';
  wrapper.style.width = '0px';
  wrapper.style.height = '0px';

  for (const p of placements) {
    const el = createDominoTileElement(p.firstVal, p.secondVal, {
      orientation: p.orientation,
      isBoardTile: true,
      isLatest: p.tile.id === latestTileId
    });
    el.style.left = `${p.cx - boxCenterX - p.w / 2}px`;
    el.style.top = `${p.cy - boxCenterY - p.h / 2}px`;
    wrapper.appendChild(el);
  }

  // Subtle open-end badges on the two tips so the player never loses track of the ends
  if (board.length >= 2) {
    const leftTip = placements.find((p) => p.tile.id === board[0].id);
    const rightTip = placements.find((p) => p.tile.id === board[board.length - 1].id);
    if (leftTip) {
      wrapper.appendChild(createEndBadge(board[0].leftVal, leftTip.cx - boxCenterX, leftTip.cy - boxCenterY - leftTip.h / 2 - 14));
    }
    if (rightTip) {
      wrapper.appendChild(createEndBadge(board[board.length - 1].rightVal, rightTip.cx - boxCenterX, rightTip.cy - boxCenterY + rightTip.h / 2 + 14));
    }
  }

  stageEl.appendChild(wrapper);
}

function createEndBadge(val, x, y) {
  const badge = document.createElement('div');
  badge.className = 'open-end-badge';
  badge.textContent = val;
  badge.style.left = `${x}px`;
  badge.style.top = `${y}px`;
  return badge;
}

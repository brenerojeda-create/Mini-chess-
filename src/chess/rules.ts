import {
  BOARD_SIZE,
  CASTLE_B,
  CASTLE_W,
  Color,
  DEFAULT_RULES,
  EMPTY,
  FILES,
  Move,
  PIECE_SPANISH_LETTER,
  PIECE_UCI_LETTER,
  Position,
  RANKS,
  RuleOptions,
  SQUARES,
} from './types';

// Standard Gardner's Minichess 5x5 starting FEN
export const INITIAL_FEN = 'rnbqk/ppppp/5/PPPPP/RNBQK w Qq - 0 1';

export function squareToCoord(sq: number): string {
  const row = Math.floor(sq / BOARD_SIZE);
  const col = sq % BOARD_SIZE;
  return `${FILES[col]}${RANKS[row]}`;
}

export function coordToSquare(coord: string): number {
  const col = FILES.indexOf(coord[0] as (typeof FILES)[number]);
  const row = RANKS.indexOf(coord[1] as (typeof RANKS)[number]);
  if (col < 0 || row < 0) return -1;
  return row * BOARD_SIZE + col;
}

export function pieceColor(piece: number): Color | null {
  if (piece > 0) return 'w';
  if (piece < 0) return 'b';
  return null;
}

export function isOwnPiece(piece: number, color: Color): boolean {
  return color === 'w' ? piece > 0 : piece < 0;
}

export function isEnemyPiece(piece: number, color: Color): boolean {
  return color === 'w' ? piece < 0 : piece > 0;
}

export function oppositeColor(color: Color): Color {
  return color === 'w' ? 'b' : 'w';
}

export function createInitialPosition(rules: RuleOptions = DEFAULT_RULES): Position {
  const pos = parseFen(INITIAL_FEN);
  if (!rules.allowCastling) {
    pos.castling = 0;
  }
  return pos;
}

export function clonePosition(pos: Position): Position {
  return {
    board: new Int8Array(pos.board),
    turn: pos.turn,
    castling: pos.castling,
    epSquare: pos.epSquare,
    halfMoveClock: pos.halfMoveClock,
    fullMoveNumber: pos.fullMoveNumber,
  };
}

export function parseFen(fen: string): Position {
  const parts = fen.trim().split(/\s+/);
  const board = new Int8Array(SQUARES);
  const rows = (parts[0] || '').split('/');

  for (let r = 0; r < BOARD_SIZE; r++) {
    const rowStr = rows[r] || '';
    let c = 0;
    for (let i = 0; i < rowStr.length && c < BOARD_SIZE; i++) {
      const ch = rowStr[i];
      const digit = Number(ch);
      if (!Number.isNaN(digit) && digit > 0) {
        c += digit;
      } else {
        const lower = ch.toLowerCase();
        const isWhite = ch === ch.toUpperCase();
        let val = 0;
        switch (lower) {
          case 'p':
            val = 1;
            break;
          case 'n':
            val = 2;
            break;
          case 'b':
            val = 3;
            break;
          case 'r':
            val = 4;
            break;
          case 'q':
            val = 5;
            break;
          case 'k':
            val = 6;
            break;
          default:
            val = 0;
        }
        board[r * BOARD_SIZE + c] = isWhite ? val : -val;
        c++;
      }
    }
  }

  const turn: Color = parts[1] === 'b' ? 'b' : 'w';
  const castleStr = parts[2] || '-';
  let castling = 0;
  if (castleStr.includes('Q') || castleStr.includes('K')) castling |= CASTLE_W;
  if (castleStr.includes('q') || castleStr.includes('k')) castling |= CASTLE_B;

  const epStr = parts[3] || '-';
  const epSquare = epStr !== '-' ? coordToSquare(epStr) : -1;
  const halfMoveClock = Number(parts[4] || '0') || 0;
  const fullMoveNumber = Number(parts[5] || '1') || 1;

  return { board, turn, castling, epSquare, halfMoveClock, fullMoveNumber };
}

export function positionToFen(pos: Position): string {
  const rowStrings: string[] = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    let emptyCount = 0;
    let s = '';
    for (let c = 0; c < BOARD_SIZE; c++) {
      const p = pos.board[r * BOARD_SIZE + c];
      if (p === EMPTY) {
        emptyCount++;
      } else {
        if (emptyCount > 0) {
          s += String(emptyCount);
          emptyCount = 0;
        }
        const ch = PIECE_UCI_LETTER[Math.abs(p)] || '';
        s += p > 0 ? ch.toUpperCase() : ch;
      }
    }
    if (emptyCount > 0) s += String(emptyCount);
    rowStrings.push(s);
  }

  let castleStr = '';
  if (pos.castling & CASTLE_W) castleStr += 'Q';
  if (pos.castling & CASTLE_B) castleStr += 'q';
  if (!castleStr) castleStr = '-';

  const epStr = pos.epSquare >= 0 ? squareToCoord(pos.epSquare) : '-';
  return `${rowStrings.join('/')} ${pos.turn} ${castleStr} ${epStr} ${pos.halfMoveClock} ${pos.fullMoveNumber}`;
}

// Position key for threefold repetition (piece placement, turn, castling, en passant)
export function positionKey(pos: Position): string {
  let s = '';
  for (let i = 0; i < SQUARES; i++) {
    s += String.fromCharCode(pos.board[i] + 75);
  }
  const ep = pos.epSquare >= 0 ? String(pos.epSquare) : '-';
  return `${s}|${pos.turn}|${pos.castling}|${ep}`;
}

const KNIGHT_OFFSETS: Array<[number, number]> = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
];

const BISHOP_DIRS: Array<[number, number]> = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

const ROOK_DIRS: Array<[number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

const KING_OFFSETS: Array<[number, number]> = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];

export function findKing(board: Int8Array, color: Color): number {
  const target = color === 'w' ? 6 : -6;
  for (let i = 0; i < SQUARES; i++) {
    if (board[i] === target) return i;
  }
  return -1;
}

export function isSquareAttacked(board: Int8Array, sq: number, byColor: Color): boolean {
  const r = Math.floor(sq / BOARD_SIZE);
  const c = sq % BOARD_SIZE;
  const sign = byColor === 'w' ? 1 : -1;

  // Pawn attacks
  // White pawns attack from row+1 (moving up towards row 0)
  // Black pawns attack from row-1 (moving down towards row 4)
  const pawnRow = byColor === 'w' ? r + 1 : r - 1;
  if (pawnRow >= 0 && pawnRow < BOARD_SIZE) {
    if (c - 1 >= 0 && board[pawnRow * BOARD_SIZE + (c - 1)] === sign * 1) return true;
    if (c + 1 < BOARD_SIZE && board[pawnRow * BOARD_SIZE + (c + 1)] === sign * 1) return true;
  }

  // Knight attacks
  for (let i = 0; i < KNIGHT_OFFSETS.length; i++) {
    const nr = r + KNIGHT_OFFSETS[i][0];
    const nc = c + KNIGHT_OFFSETS[i][1];
    if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE) {
      if (board[nr * BOARD_SIZE + nc] === sign * 2) return true;
    }
  }

  // King attacks
  for (let i = 0; i < KING_OFFSETS.length; i++) {
    const nr = r + KING_OFFSETS[i][0];
    const nc = c + KING_OFFSETS[i][1];
    if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE) {
      if (board[nr * BOARD_SIZE + nc] === sign * 6) return true;
    }
  }

  // Diagonal sliders (Bishop / Queen)
  for (let d = 0; d < BISHOP_DIRS.length; d++) {
    let nr = r + BISHOP_DIRS[d][0];
    let nc = c + BISHOP_DIRS[d][1];
    while (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE) {
      const p = board[nr * BOARD_SIZE + nc];
      if (p !== EMPTY) {
        if (p === sign * 3 || p === sign * 5) return true;
        break;
      }
      nr += BISHOP_DIRS[d][0];
      nc += BISHOP_DIRS[d][1];
    }
  }

  // Orthogonal sliders (Rook / Queen)
  for (let d = 0; d < ROOK_DIRS.length; d++) {
    let nr = r + ROOK_DIRS[d][0];
    let nc = c + ROOK_DIRS[d][1];
    while (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE) {
      const p = board[nr * BOARD_SIZE + nc];
      if (p !== EMPTY) {
        if (p === sign * 4 || p === sign * 5) return true;
        break;
      }
      nr += ROOK_DIRS[d][0];
      nc += ROOK_DIRS[d][1];
    }
  }

  return false;
}

export function isInCheck(board: Int8Array, color: Color): boolean {
  const kingSq = findKing(board, color);
  if (kingSq < 0) return false;
  return isSquareAttacked(board, kingSq, oppositeColor(color));
}

function generatePseudoLegalMoves(pos: Position, rules: RuleOptions): Move[] {
  const moves: Move[] = [];
  const { board, turn } = pos;
  const sign = turn === 'w' ? 1 : -1;
  const enemy = oppositeColor(turn);
  const forward = turn === 'w' ? -1 : 1;
  const startRow = turn === 'w' ? 3 : 1;
  const promoRow = turn === 'w' ? 0 : 4;
  const promoTypes = [5, 4, 3, 2]; // Q, R, B, N

  for (let sq = 0; sq < SQUARES; sq++) {
    const piece = board[sq];
    if (!isOwnPiece(piece, turn)) continue;
    const type = Math.abs(piece);
    const r = Math.floor(sq / BOARD_SIZE);
    const c = sq % BOARD_SIZE;

    if (type === 1) {
      // Single forward step
      const nr = r + forward;
      if (nr >= 0 && nr < BOARD_SIZE) {
        const to = nr * BOARD_SIZE + c;
        if (board[to] === EMPTY) {
          if (nr === promoRow) {
            for (const pt of promoTypes) {
              moves.push({ from: sq, to, piece, captured: EMPTY, promotion: sign * pt });
            }
          } else {
            moves.push({ from: sq, to, piece, captured: EMPTY });
            // Double step on first move if both squares ahead are empty
            if (rules.allowDoubleStep && r === startRow) {
              const nr2 = r + forward * 2;
              if (nr2 >= 0 && nr2 < BOARD_SIZE) {
                const to2 = nr2 * BOARD_SIZE + c;
                if (board[to2] === EMPTY) {
                  moves.push({
                    from: sq,
                    to: to2,
                    piece,
                    captured: EMPTY,
                    isDoubleStep: true,
                  });
                }
              }
            }
          }
        }

        // Diagonal captures & en passant
        for (const dc of [-1, 1]) {
          const nc = c + dc;
          if (nc < 0 || nc >= BOARD_SIZE) continue;
          const capSq = nr * BOARD_SIZE + nc;
          const target = board[capSq];
          if (isEnemyPiece(target, turn)) {
            if (nr === promoRow) {
              for (const pt of promoTypes) {
                moves.push({ from: sq, to: capSq, piece, captured: target, promotion: sign * pt });
              }
            } else {
              moves.push({ from: sq, to: capSq, piece, captured: target });
            }
          } else if (rules.allowDoubleStep && capSq === pos.epSquare) {
            const epPawnSq = r * BOARD_SIZE + nc;
            const epPawn = board[epPawnSq];
            if (epPawn === -sign * 1) {
              moves.push({
                from: sq,
                to: capSq,
                piece,
                captured: epPawn,
                isEnPassant: true,
              });
            }
          }
        }
      }
    } else if (type === 2) {
      for (let i = 0; i < KNIGHT_OFFSETS.length; i++) {
        const nr = r + KNIGHT_OFFSETS[i][0];
        const nc = c + KNIGHT_OFFSETS[i][1];
        if (nr < 0 || nr >= BOARD_SIZE || nc < 0 || nc >= BOARD_SIZE) continue;
        const to = nr * BOARD_SIZE + nc;
        const target = board[to];
        if (!isOwnPiece(target, turn)) {
          moves.push({ from: sq, to, piece, captured: target });
        }
      }
    } else if (type === 3 || type === 4 || type === 5) {
      const dirs =
        type === 3 ? BISHOP_DIRS : type === 4 ? ROOK_DIRS : [...BISHOP_DIRS, ...ROOK_DIRS];
      for (let d = 0; d < dirs.length; d++) {
        let nr = r + dirs[d][0];
        let nc = c + dirs[d][1];
        while (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE) {
          const to = nr * BOARD_SIZE + nc;
          const target = board[to];
          if (target === EMPTY) {
            moves.push({ from: sq, to, piece, captured: EMPTY });
          } else {
            if (isEnemyPiece(target, turn)) {
              moves.push({ from: sq, to, piece, captured: target });
            }
            break;
          }
          nr += dirs[d][0];
          nc += dirs[d][1];
        }
      }
    } else if (type === 6) {
      for (let i = 0; i < KING_OFFSETS.length; i++) {
        const nr = r + KING_OFFSETS[i][0];
        const nc = c + KING_OFFSETS[i][1];
        if (nr < 0 || nr >= BOARD_SIZE || nc < 0 || nc >= BOARD_SIZE) continue;
        const to = nr * BOARD_SIZE + nc;
        const target = board[to];
        if (!isOwnPiece(target, turn)) {
          moves.push({ from: sq, to, piece, captured: target });
        }
      }

      // 5x5 Castling (e-file king moves 2 squares to c-file, a-file rook jumps to d-file)
      if (rules.allowCastling) {
        if (
          turn === 'w' &&
          sq === 24 &&
          (pos.castling & CASTLE_W) !== 0 &&
          board[20] === 4 &&
          board[21] === EMPTY &&
          board[22] === EMPTY &&
          board[23] === EMPTY &&
          !isSquareAttacked(board, 24, enemy) &&
          !isSquareAttacked(board, 23, enemy) &&
          !isSquareAttacked(board, 22, enemy)
        ) {
          moves.push({
            from: 24,
            to: 22,
            piece,
            captured: EMPTY,
            isCastle: true,
          });
        } else if (
          turn === 'b' &&
          sq === 4 &&
          (pos.castling & CASTLE_B) !== 0 &&
          board[0] === -4 &&
          board[1] === EMPTY &&
          board[2] === EMPTY &&
          board[3] === EMPTY &&
          !isSquareAttacked(board, 4, enemy) &&
          !isSquareAttacked(board, 3, enemy) &&
          !isSquareAttacked(board, 2, enemy)
        ) {
          moves.push({
            from: 4,
            to: 2,
            piece,
            captured: EMPTY,
            isCastle: true,
          });
        }
      }
    }
  }

  return moves;
}

export function applyMoveMutate(
  board: Int8Array,
  move: Move,
): { epRemovedSq: number; castleRookFrom: number; castleRookTo: number } {
  let epRemovedSq = -1;
  let castleRookFrom = -1;
  let castleRookTo = -1;

  board[move.from] = EMPTY;
  if (move.isEnPassant) {
    const r = Math.floor(move.from / BOARD_SIZE);
    const c = move.to % BOARD_SIZE;
    epRemovedSq = r * BOARD_SIZE + c;
    board[epRemovedSq] = EMPTY;
  }
  board[move.to] = move.promotion ?? move.piece;

  if (move.isCastle) {
    if (move.from === 24) {
      castleRookFrom = 20;
      castleRookTo = 23;
      board[20] = EMPTY;
      board[23] = 4;
    } else if (move.from === 4) {
      castleRookFrom = 0;
      castleRookTo = 3;
      board[0] = EMPTY;
      board[3] = -4;
    }
  }

  return { epRemovedSq, castleRookFrom, castleRookTo };
}

export function undoMoveMutate(
  board: Int8Array,
  move: Move,
  meta: { epRemovedSq: number; castleRookFrom: number; castleRookTo: number },
): void {
  if (meta.castleRookFrom >= 0) {
    board[meta.castleRookFrom] = board[meta.castleRookTo];
    board[meta.castleRookTo] = EMPTY;
  }
  board[move.from] = move.piece;
  if (meta.epRemovedSq >= 0) {
    board[move.to] = EMPTY;
    board[meta.epRemovedSq] = move.captured;
  } else {
    board[move.to] = move.captured;
  }
}

export function makeMove(pos: Position, move: Move, rules: RuleOptions = DEFAULT_RULES): Position {
  const next = clonePosition(pos);
  applyMoveMutate(next.board, move);

  // Update castling rights
  if (move.piece === 6 || move.from === 20 || move.to === 20) {
    next.castling &= ~CASTLE_W;
  }
  if (move.piece === -6 || move.from === 0 || move.to === 0) {
    next.castling &= ~CASTLE_B;
  }
  if (!rules.allowCastling) {
    next.castling = 0;
  }

  // En passant square — only record if an enemy pawn can actually capture it next turn
  next.epSquare = -1;
  if (rules.allowDoubleStep && move.isDoubleStep) {
    const midSq = (move.from + move.to) >> 1;
    const landRow = Math.floor(move.to / BOARD_SIZE);
    const landCol = move.to % BOARD_SIZE;
    const enemyPawn = move.piece > 0 ? -1 : 1;
    const hasLeft = landCol > 0 && next.board[landRow * BOARD_SIZE + (landCol - 1)] === enemyPawn;
    const hasRight =
      landCol < BOARD_SIZE - 1 && next.board[landRow * BOARD_SIZE + (landCol + 1)] === enemyPawn;
    if (hasLeft || hasRight) {
      next.epSquare = midSq;
    }
  }

  // Half-move clock
  if (Math.abs(move.piece) === 1 || move.captured !== EMPTY) {
    next.halfMoveClock = 0;
  } else {
    next.halfMoveClock++;
  }

  if (next.turn === 'b') {
    next.fullMoveNumber++;
  }
  next.turn = oppositeColor(next.turn);
  return next;
}

export function generateLegalMoves(pos: Position, rules: RuleOptions = DEFAULT_RULES): Move[] {
  const pseudo = generatePseudoLegalMoves(pos, rules);
  const legal: Move[] = [];
  const board = pos.board;
  const turn = pos.turn;

  for (let i = 0; i < pseudo.length; i++) {
    const m = pseudo[i];
    const meta = applyMoveMutate(board, m);
    if (!isInCheck(board, turn)) {
      legal.push(m);
    }
    undoMoveMutate(board, m, meta);
  }

  return legal;
}

export function moveToUci(move: Move): string {
  let uci = `${squareToCoord(move.from)}${squareToCoord(move.to)}`;
  if (move.promotion) {
    uci += PIECE_UCI_LETTER[Math.abs(move.promotion)];
  }
  return uci;
}

export function moveToSan(
  pos: Position,
  move: Move,
  legalMoves: Move[],
  rules: RuleOptions = DEFAULT_RULES,
): { san: string; isCheck: boolean; isCheckmate: boolean } {
  const next = makeMove(pos, move, rules);
  const nextLegal = generateLegalMoves(next, rules);
  const givesCheck = isInCheck(next.board, next.turn);
  const isMate = givesCheck && nextLegal.length === 0;
  const suffix = isMate ? '#' : givesCheck ? '+' : '';

  if (move.isCastle) {
    return { san: `O-O-O${suffix}`, isCheck: givesCheck, isCheckmate: isMate };
  }

  const type = Math.abs(move.piece);
  const isCapture = move.captured !== EMPTY;
  let body = '';

  if (type === 1) {
    if (isCapture) {
      body = `${FILES[move.from % BOARD_SIZE]}×${squareToCoord(move.to)}`;
    } else {
      body = squareToCoord(move.to);
    }
    if (move.promotion) {
      body += `=${PIECE_SPANISH_LETTER[Math.abs(move.promotion)]}`;
    }
  } else {
    const letter = PIECE_SPANISH_LETTER[type];
    const ambig = legalMoves.filter(
      (m) => m.piece === move.piece && m.to === move.to && m.from !== move.from,
    );
    let disambig = '';
    if (ambig.length > 0) {
      const fromFile = move.from % BOARD_SIZE;
      const fromRank = Math.floor(move.from / BOARD_SIZE);
      const sameFile = ambig.some((m) => m.from % BOARD_SIZE === fromFile);
      const sameRank = ambig.some((m) => Math.floor(m.from / BOARD_SIZE) === fromRank);
      if (!sameFile) {
        disambig = FILES[fromFile];
      } else if (!sameRank) {
        disambig = RANKS[fromRank];
      } else {
        disambig = squareToCoord(move.from);
      }
    }
    body = `${letter}${disambig}${isCapture ? '×' : ''}${squareToCoord(move.to)}`;
  }

  return { san: `${body}${suffix}`, isCheck: givesCheck, isCheckmate: isMate };
}

export function isInsufficientMaterial(board: Int8Array): boolean {
  const whiteMinors: Array<{ type: number; sq: number }> = [];
  const blackMinors: Array<{ type: number; sq: number }> = [];

  for (let sq = 0; sq < SQUARES; sq++) {
    const p = board[sq];
    if (p === EMPTY) continue;
    const t = Math.abs(p);
    if (t === 6) continue;
    // Pawns, rooks, or queens can always mate
    if (t === 1 || t === 4 || t === 5) return false;
    if (p > 0) whiteMinors.push({ type: t, sq });
    else blackMinors.push({ type: t, sq });
  }

  const wCount = whiteMinors.length;
  const bCount = blackMinors.length;

  // K vs K
  if (wCount === 0 && bCount === 0) return true;
  // K+minor vs K
  if ((wCount === 1 && bCount === 0) || (wCount === 0 && bCount === 1)) return true;
  // K+B vs K+B on same color square
  if (
    wCount === 1 &&
    bCount === 1 &&
    whiteMinors[0].type === 3 &&
    blackMinors[0].type === 3
  ) {
    const sqColorW = (Math.floor(whiteMinors[0].sq / BOARD_SIZE) + (whiteMinors[0].sq % BOARD_SIZE)) % 2;
    const sqColorB = (Math.floor(blackMinors[0].sq / BOARD_SIZE) + (blackMinors[0].sq % BOARD_SIZE)) % 2;
    if (sqColorW === sqColorB) return true;
  }

  return false;
}

export function hasSufficientMatingMaterial(board: Int8Array, color: Color): boolean {
  const sign = color === 'w' ? 1 : -1;
  let minors = 0;
  for (let i = 0; i < SQUARES; i++) {
    const p = board[i];
    if (p * sign <= 0) continue;
    const t = Math.abs(p);
    if (t === 1 || t === 4 || t === 5) return true;
    if (t === 2 || t === 3) minors++;
  }
  return minors >= 2;
}

export function getMaterialSummary(board: Int8Array): {
  whiteCaptured: number[];
  blackCaptured: number[];
  balance: number; // positive = white advantage in pawns
} {
  // Initial counts per side: 5P, 1N, 1B, 1R, 1Q
  const initial: Record<number, number> = { 1: 5, 2: 1, 3: 1, 4: 1, 5: 1 };
  const wCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const bCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const vals: Record<number, number> = { 1: 1, 2: 3, 3: 3, 4: 5, 5: 9 };

  let wScore = 0;
  let bScore = 0;

  for (let i = 0; i < SQUARES; i++) {
    const p = board[i];
    if (p === EMPTY) continue;
    const t = Math.abs(p);
    if (t === 6) continue;
    if (p > 0) {
      wCounts[t] = (wCounts[t] || 0) + 1;
      wScore += vals[t] || 0;
    } else {
      bCounts[t] = (bCounts[t] || 0) + 1;
      bScore += vals[t] || 0;
    }
  }

  const order = [5, 4, 3, 2, 1];
  const whiteCaptured: number[] = [];
  const blackCaptured: number[] = [];

  for (const t of order) {
    const missingBlack = Math.max(0, initial[t] - (bCounts[t] || 0));
    for (let i = 0; i < missingBlack; i++) whiteCaptured.push(-t);
    const missingWhite = Math.max(0, initial[t] - (wCounts[t] || 0));
    for (let i = 0; i < missingWhite; i++) blackCaptured.push(t);
  }

  return {
    whiteCaptured,
    blackCaptured,
    balance: wScore - bScore,
  };
}

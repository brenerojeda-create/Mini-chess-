import {
  Color,
  DEFAULT_RULES,
  EMPTY,
  EngineLevelConfig,
  JUMBO_FILES,
  JUMBO_RANKS,
  JUMBO_SIZE,
  JUMBO_SQUARES,
  Move,
  PIECE_SPANISH_LETTER,
  PIECE_UCI_LETTER,
  PLAY_STYLES,
  PlayStyleConfig,
  Position,
  RuleOptions,
} from './types';
import { SearchOutput } from './ai';

// Castling rights bitmask for Jumbo 16x16 (2 royal kings, each with a flanking rook)
// Left wing: King e (col 4) <-> Rook a (col 0) -> King lands c (col 2), Rook lands d (col 3)
// Right wing: King l (col 11) <-> Rook p (col 15) -> King lands n (col 13), Rook lands m (col 12)
export const J_CASTLE_WL = 1;
export const J_CASTLE_WR = 2;
export const J_CASTLE_BL = 4;
export const J_CASTLE_BR = 8;
export const J_CASTLE_ALL = J_CASTLE_WL | J_CASTLE_WR | J_CASTLE_BL | J_CASTLE_BR;

// Symmetric double army (4 Rooks, 4 Knights, 4 Bishops, 2 Queens, 2 Kings, 16 Pawns per side)
// Edge-to-edge across files a..p with zero empty corner columns:
//   a  b  c  d  e  f  g  h  i  j  k  l  m  n  o  p
//   r  n  b  q  k  b  n  r  r  n  b  k  q  b  n  r
// Bishops sit on c(2), f(5), k(10), n(13) -> 2 light + 2 dark bishops!
export const JUMBO_INITIAL_FEN =
  'rnbqkbnrrnbkqbnr/pppppppppppppppp/16/16/16/16/16/16/16/16/16/16/16/16/PPPPPPPPPPPPPPPP/RNBQKBNRRNBKQBNR w KQkq - 0 1';

const KNIGHT_OFFSETS: Array<[number, number]> = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1],
];
const BISHOP_DIRS: Array<[number, number]> = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ROOK_DIRS: Array<[number, number]> = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const KING_OFFSETS: Array<[number, number]> = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
];

const PIECE_VALUES = [0, 100, 320, 340, 520, 960, 1400];
const DOUBLE_KING_BONUS = 250;
const MATE_SCORE = 30000;

export function jumboSqToCoord(sq: number): string {
  const r = Math.floor(sq / JUMBO_SIZE);
  const c = sq % JUMBO_SIZE;
  return `${JUMBO_FILES[c]}${JUMBO_RANKS[r]}`;
}

export function jumboCoordToSq(coord: string): number {
  if (!coord || coord.length < 2) return -1;
  const col = JUMBO_FILES.indexOf(coord[0] as (typeof JUMBO_FILES)[number]);
  const rankStr = coord.slice(1);
  const row = JUMBO_RANKS.indexOf(rankStr as (typeof JUMBO_RANKS)[number]);
  if (col < 0 || row < 0) return -1;
  return row * JUMBO_SIZE + col;
}

export function createJumboInitialPosition(rules: RuleOptions = DEFAULT_RULES): Position {
  const board = new Int8Array(JUMBO_SQUARES);
  const backPieces = [4, 2, 3, 5, 6, 3, 2, 4, 4, 2, 3, 6, 5, 3, 2, 4];

  for (let c = 0; c < JUMBO_SIZE; c++) {
    const p = backPieces[c];
    if (p !== 0) {
      board[0 * JUMBO_SIZE + c] = -p; // Rank 16 Black
      board[1 * JUMBO_SIZE + c] = -1; // Rank 15 Black pawn
      board[14 * JUMBO_SIZE + c] = 1; // Rank 2 White pawn
      board[15 * JUMBO_SIZE + c] = p; // Rank 1 White
    }
  }

  return {
    board,
    turn: 'w',
    castling: rules.allowCastling ? J_CASTLE_ALL : 0,
    epSquare: -1,
    halfMoveClock: 0,
    fullMoveNumber: 1,
  };
}

export function cloneJumboPosition(pos: Position): Position {
  return {
    board: new Int8Array(pos.board),
    turn: pos.turn,
    castling: pos.castling,
    epSquare: pos.epSquare,
    halfMoveClock: pos.halfMoveClock,
    fullMoveNumber: pos.fullMoveNumber,
  };
}

export function jumboPositionToFen(pos: Position): string {
  const rows: string[] = [];
  for (let r = 0; r < JUMBO_SIZE; r++) {
    let empty = 0;
    let s = '';
    for (let c = 0; c < JUMBO_SIZE; c++) {
      const p = pos.board[r * JUMBO_SIZE + c];
      if (p === EMPTY) {
        empty++;
      } else {
        if (empty > 0) {
          s += String(empty);
          empty = 0;
        }
        const ch = PIECE_UCI_LETTER[Math.abs(p)] || '';
        s += p > 0 ? ch.toUpperCase() : ch;
      }
    }
    if (empty > 0) s += String(empty);
    rows.push(s);
  }
  let castle = '';
  if (pos.castling & J_CASTLE_WR) castle += 'K';
  if (pos.castling & J_CASTLE_WL) castle += 'Q';
  if (pos.castling & J_CASTLE_BR) castle += 'k';
  if (pos.castling & J_CASTLE_BL) castle += 'q';
  if (!castle) castle = '-';
  const ep = pos.epSquare >= 0 ? jumboSqToCoord(pos.epSquare) : '-';
  return `${rows.join('/')} ${pos.turn} ${castle} ${ep} ${pos.halfMoveClock} ${pos.fullMoveNumber}`;
}

export function jumboPositionKey(pos: Position): string {
  let s = '';
  for (let i = 0; i < JUMBO_SQUARES; i++) {
    s += String.fromCharCode(pos.board[i] + 75);
  }
  return `${s}|${pos.turn}|${pos.castling}|${pos.epSquare}`;
}

export function findJumboKings(board: Int8Array, color: Color): number[] {
  const target = color === 'w' ? 6 : -6;
  const kings: number[] = [];
  for (let i = 0; i < JUMBO_SQUARES; i++) {
    if (board[i] === target) kings.push(i);
  }
  return kings;
}

export function isJumboSquareAttacked(board: Int8Array, sq: number, byColor: Color): boolean {
  const r = Math.floor(sq / JUMBO_SIZE);
  const c = sq % JUMBO_SIZE;
  const sign = byColor === 'w' ? 1 : -1;

  // Pawn attacks
  const pr = byColor === 'w' ? r + 1 : r - 1;
  if (pr >= 0 && pr < JUMBO_SIZE) {
    if (c - 1 >= 0 && board[pr * JUMBO_SIZE + c - 1] === sign) return true;
    if (c + 1 < JUMBO_SIZE && board[pr * JUMBO_SIZE + c + 1] === sign) return true;
  }

  // Knight attacks
  for (let i = 0; i < KNIGHT_OFFSETS.length; i++) {
    const nr = r + KNIGHT_OFFSETS[i][0];
    const nc = c + KNIGHT_OFFSETS[i][1];
    if (nr >= 0 && nr < JUMBO_SIZE && nc >= 0 && nc < JUMBO_SIZE) {
      if (board[nr * JUMBO_SIZE + nc] === sign * 2) return true;
    }
  }

  // King attacks
  for (let i = 0; i < KING_OFFSETS.length; i++) {
    const nr = r + KING_OFFSETS[i][0];
    const nc = c + KING_OFFSETS[i][1];
    if (nr >= 0 && nr < JUMBO_SIZE && nc >= 0 && nc < JUMBO_SIZE) {
      if (board[nr * JUMBO_SIZE + nc] === sign * 6) return true;
    }
  }

  // Diagonal sliders (Bishop / Queen)
  for (let d = 0; d < BISHOP_DIRS.length; d++) {
    let nr = r + BISHOP_DIRS[d][0];
    let nc = c + BISHOP_DIRS[d][1];
    while (nr >= 0 && nr < JUMBO_SIZE && nc >= 0 && nc < JUMBO_SIZE) {
      const p = board[nr * JUMBO_SIZE + nc];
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
    while (nr >= 0 && nr < JUMBO_SIZE && nc >= 0 && nc < JUMBO_SIZE) {
      const p = board[nr * JUMBO_SIZE + nc];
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

// Dual-King rule: return list of ALL own kings currently attacked
export function getCheckedJumboKings(board: Int8Array, color: Color): number[] {
  const enemy: Color = color === 'w' ? 'b' : 'w';
  const kings = findJumboKings(board, color);
  const checked: number[] = [];
  for (let i = 0; i < kings.length; i++) {
    if (isJumboSquareAttacked(board, kings[i], enemy)) {
      checked.push(kings[i]);
    }
  }
  return checked;
}

export function isJumboInCheck(board: Int8Array, color: Color): boolean {
  const enemy: Color = color === 'w' ? 'b' : 'w';
  const kings = findJumboKings(board, color);
  for (let i = 0; i < kings.length; i++) {
    if (isJumboSquareAttacked(board, kings[i], enemy)) return true;
  }
  return false;
}

function generatePseudoLegalJumboMoves(pos: Position, rules: RuleOptions): Move[] {
  const moves: Move[] = [];
  const { board, turn } = pos;
  const sign = turn === 'w' ? 1 : -1;
  const enemy: Color = turn === 'w' ? 'b' : 'w';
  const forward = turn === 'w' ? -1 : 1;
  const startRow = turn === 'w' ? 14 : 1;
  const promoRow = turn === 'w' ? 0 : 15;
  const promoTypes = [5, 4, 3, 2];

  const isOwn = (p: number) => (turn === 'w' ? p > 0 : p < 0);
  // True Dual-King rule: an enemy king CAN be captured as long as the enemy still has 2 kings!
  // Only the last remaining king is immune to direct capture and must be checkmated.
  const enemyKingCount = findJumboKings(board, enemy).length;
  const canCaptureEnemyKing = enemyKingCount >= 2;
  const isEnemyCapturable = (p: number) => {
    if (turn === 'w') {
      return p < 0 && (canCaptureEnemyKing || p !== -6);
    }
    return p > 0 && (canCaptureEnemyKing || p !== 6);
  };

  for (let sq = 0; sq < JUMBO_SQUARES; sq++) {
    const piece = board[sq];
    if (!isOwn(piece)) continue;
    const type = Math.abs(piece);
    const r = Math.floor(sq / JUMBO_SIZE);
    const c = sq % JUMBO_SIZE;

    if (type === 1) {
      const nr = r + forward;
      if (nr >= 0 && nr < JUMBO_SIZE) {
        const to = nr * JUMBO_SIZE + c;
        if (board[to] === EMPTY) {
          if (nr === promoRow) {
            for (const pt of promoTypes) {
              moves.push({ from: sq, to, piece, captured: EMPTY, promotion: sign * pt });
            }
          } else {
            moves.push({ from: sq, to, piece, captured: EMPTY });
            if (rules.allowDoubleStep && r === startRow) {
              const nr2 = r + forward * 2;
              const to2 = nr2 * JUMBO_SIZE + c;
              if (board[to2] === EMPTY) {
                moves.push({ from: sq, to: to2, piece, captured: EMPTY, isDoubleStep: true });
              }
            }
          }
        }
        // Diagonal captures (can capture enemy king only while enemy has 2 kings)
        for (const dc of [-1, 1]) {
          const nc = c + dc;
          if (nc < 0 || nc >= JUMBO_SIZE) continue;
          const capSq = nr * JUMBO_SIZE + nc;
          const target = board[capSq];
          if (isEnemyCapturable(target)) {
            if (nr === promoRow) {
              for (const pt of promoTypes) {
                moves.push({ from: sq, to: capSq, piece, captured: target, promotion: sign * pt });
              }
            } else {
              moves.push({ from: sq, to: capSq, piece, captured: target });
            }
          } else if (rules.allowDoubleStep && capSq === pos.epSquare) {
            const epPawn = board[r * JUMBO_SIZE + nc];
            if (epPawn === -sign) {
              moves.push({ from: sq, to: capSq, piece, captured: epPawn, isEnPassant: true });
            }
          }
        }
      }
    } else if (type === 2) {
      for (let i = 0; i < KNIGHT_OFFSETS.length; i++) {
        const nr = r + KNIGHT_OFFSETS[i][0];
        const nc = c + KNIGHT_OFFSETS[i][1];
        if (nr < 0 || nr >= JUMBO_SIZE || nc < 0 || nc >= JUMBO_SIZE) continue;
        const to = nr * JUMBO_SIZE + nc;
        const target = board[to];
        if (target === EMPTY || isEnemyCapturable(target)) {
          moves.push({ from: sq, to, piece, captured: target });
        }
      }
    } else if (type === 3 || type === 4 || type === 5) {
      const dirs =
        type === 3 ? BISHOP_DIRS : type === 4 ? ROOK_DIRS : [...BISHOP_DIRS, ...ROOK_DIRS];
      for (let d = 0; d < dirs.length; d++) {
        let nr = r + dirs[d][0];
        let nc = c + dirs[d][1];
        while (nr >= 0 && nr < JUMBO_SIZE && nc >= 0 && nc < JUMBO_SIZE) {
          const to = nr * JUMBO_SIZE + nc;
          const target = board[to];
          if (target === EMPTY) {
            moves.push({ from: sq, to, piece, captured: EMPTY });
          } else {
            if (isEnemyCapturable(target)) {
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
        if (nr < 0 || nr >= JUMBO_SIZE || nc < 0 || nc >= JUMBO_SIZE) continue;
        const to = nr * JUMBO_SIZE + nc;
        const target = board[to];
        if (target === EMPTY || isEnemyCapturable(target)) {
          moves.push({ from: sq, to, piece, captured: target });
        }
      }

      // Dual-wing castling on 16x16:
      // Left king e (col 4) -> c (col 2), Rook a (col 0) -> d (col 3)
      // Right king l (col 11) -> n (col 13), Rook p (col 15) -> m (col 12)
      if (rules.allowCastling) {
        const rowBase = r * JUMBO_SIZE;
        if (turn === 'w' && r === 15) {
          if (
            c === 4 &&
            (pos.castling & J_CASTLE_WL) !== 0 &&
            board[rowBase + 0] === 4 &&
            board[rowBase + 1] === EMPTY &&
            board[rowBase + 2] === EMPTY &&
            board[rowBase + 3] === EMPTY &&
            !isJumboSquareAttacked(board, rowBase + 4, enemy) &&
            !isJumboSquareAttacked(board, rowBase + 3, enemy) &&
            !isJumboSquareAttacked(board, rowBase + 2, enemy)
          ) {
            moves.push({ from: rowBase + 4, to: rowBase + 2, piece, captured: EMPTY, isCastle: true });
          }
          if (
            c === 11 &&
            (pos.castling & J_CASTLE_WR) !== 0 &&
            board[rowBase + 15] === 4 &&
            board[rowBase + 12] === EMPTY &&
            board[rowBase + 13] === EMPTY &&
            board[rowBase + 14] === EMPTY &&
            !isJumboSquareAttacked(board, rowBase + 11, enemy) &&
            !isJumboSquareAttacked(board, rowBase + 12, enemy) &&
            !isJumboSquareAttacked(board, rowBase + 13, enemy)
          ) {
            moves.push({ from: rowBase + 11, to: rowBase + 13, piece, captured: EMPTY, isCastle: true });
          }
        } else if (turn === 'b' && r === 0) {
          if (
            c === 4 &&
            (pos.castling & J_CASTLE_BL) !== 0 &&
            board[rowBase + 0] === -4 &&
            board[rowBase + 1] === EMPTY &&
            board[rowBase + 2] === EMPTY &&
            board[rowBase + 3] === EMPTY &&
            !isJumboSquareAttacked(board, rowBase + 4, enemy) &&
            !isJumboSquareAttacked(board, rowBase + 3, enemy) &&
            !isJumboSquareAttacked(board, rowBase + 2, enemy)
          ) {
            moves.push({ from: rowBase + 4, to: rowBase + 2, piece, captured: EMPTY, isCastle: true });
          }
          if (
            c === 11 &&
            (pos.castling & J_CASTLE_BR) !== 0 &&
            board[rowBase + 15] === -4 &&
            board[rowBase + 12] === EMPTY &&
            board[rowBase + 13] === EMPTY &&
            board[rowBase + 14] === EMPTY &&
            !isJumboSquareAttacked(board, rowBase + 11, enemy) &&
            !isJumboSquareAttacked(board, rowBase + 12, enemy) &&
            !isJumboSquareAttacked(board, rowBase + 13, enemy)
          ) {
            moves.push({ from: rowBase + 11, to: rowBase + 13, piece, captured: EMPTY, isCastle: true });
          }
        }
      }
    }
  }

  return moves;
}

function applyJumboMutate(
  board: Int8Array,
  move: Move,
): { epRemovedSq: number; rookFrom: number; rookTo: number; rookPiece: number } {
  let epRemovedSq = -1;
  let rookFrom = -1;
  let rookTo = -1;
  let rookPiece = 0;

  board[move.from] = EMPTY;
  if (move.isEnPassant) {
    const r = Math.floor(move.from / JUMBO_SIZE);
    const c = move.to % JUMBO_SIZE;
    epRemovedSq = r * JUMBO_SIZE + c;
    board[epRemovedSq] = EMPTY;
  }
  board[move.to] = move.promotion ?? move.piece;

  if (move.isCastle) {
    const r = Math.floor(move.from / JUMBO_SIZE);
    const fromC = move.from % JUMBO_SIZE;
    const toC = move.to % JUMBO_SIZE;
    const base = r * JUMBO_SIZE;
    if (fromC === 4 && toC === 2) {
      rookFrom = base + 0;
      rookTo = base + 3;
    } else if (fromC === 11 && toC === 13) {
      rookFrom = base + 15;
      rookTo = base + 12;
    }
    if (rookFrom >= 0) {
      rookPiece = board[rookFrom];
      board[rookFrom] = EMPTY;
      board[rookTo] = rookPiece;
    }
  }

  return { epRemovedSq, rookFrom, rookTo, rookPiece };
}

function undoJumboMutate(
  board: Int8Array,
  move: Move,
  meta: { epRemovedSq: number; rookFrom: number; rookTo: number; rookPiece: number },
): void {
  if (meta.rookFrom >= 0) {
    board[meta.rookFrom] = meta.rookPiece;
    board[meta.rookTo] = EMPTY;
  }
  board[move.from] = move.piece;
  if (meta.epRemovedSq >= 0) {
    board[move.to] = EMPTY;
    board[meta.epRemovedSq] = move.captured;
  } else {
    board[move.to] = move.captured;
  }
}

export function generateJumboLegalMoves(pos: Position, rules: RuleOptions = DEFAULT_RULES): Move[] {
  const pseudo = generatePseudoLegalJumboMoves(pos, rules);
  const legal: Move[] = [];
  const board = pos.board;
  const turn = pos.turn;
  const ownKingCount = findJumboKings(board, turn).length;

  // True Dual-King rule:
  // - With 2 kings alive, losing 1 king is allowed (game continues with the last king!).
  // - With 1 king alive, classic strict check legality applies to that final king.
  if (ownKingCount >= 2) {
    return pseudo;
  }

  for (let i = 0; i < pseudo.length; i++) {
    const m = pseudo[i];
    const meta = applyJumboMutate(board, m);
    if (!isJumboInCheck(board, turn)) {
      legal.push(m);
    }
    undoJumboMutate(board, m, meta);
  }
  return legal;
}

export function makeJumboMove(pos: Position, move: Move, rules: RuleOptions = DEFAULT_RULES): Position {
  const next = cloneJumboPosition(pos);
  applyJumboMutate(next.board, move);

  // Update dual-wing castling rights
  const wLeftKingSq = 15 * JUMBO_SIZE + 4;
  const wLeftRookSq = 15 * JUMBO_SIZE + 0;
  const wRightKingSq = 15 * JUMBO_SIZE + 11;
  const wRightRookSq = 15 * JUMBO_SIZE + 15;
  const bLeftKingSq = 0 * JUMBO_SIZE + 4;
  const bLeftRookSq = 0 * JUMBO_SIZE + 0;
  const bRightKingSq = 0 * JUMBO_SIZE + 11;
  const bRightRookSq = 0 * JUMBO_SIZE + 15;

  if (move.from === wLeftKingSq || move.from === wLeftRookSq || move.to === wLeftRookSq) {
    next.castling &= ~J_CASTLE_WL;
  }
  if (move.from === wRightKingSq || move.from === wRightRookSq || move.to === wRightRookSq) {
    next.castling &= ~J_CASTLE_WR;
  }
  if (move.from === bLeftKingSq || move.from === bLeftRookSq || move.to === bLeftRookSq) {
    next.castling &= ~J_CASTLE_BL;
  }
  if (move.from === bRightKingSq || move.from === bRightRookSq || move.to === bRightRookSq) {
    next.castling &= ~J_CASTLE_BR;
  }
  if (!rules.allowCastling) next.castling = 0;

  next.epSquare = -1;
  if (rules.allowDoubleStep && move.isDoubleStep) {
    const mid = (move.from + move.to) >> 1;
    const landR = Math.floor(move.to / JUMBO_SIZE);
    const landC = move.to % JUMBO_SIZE;
    const enemyPawn = move.piece > 0 ? -1 : 1;
    const hasL = landC > 0 && next.board[landR * JUMBO_SIZE + landC - 1] === enemyPawn;
    const hasR = landC < JUMBO_SIZE - 1 && next.board[landR * JUMBO_SIZE + landC + 1] === enemyPawn;
    if (hasL || hasR) next.epSquare = mid;
  }

  if (Math.abs(move.piece) === 1 || move.captured !== EMPTY) next.halfMoveClock = 0;
  else next.halfMoveClock++;

  if (next.turn === 'b') next.fullMoveNumber++;
  next.turn = next.turn === 'w' ? 'b' : 'w';
  return next;
}

export function jumboMoveToUci(move: Move): string {
  let s = `${jumboSqToCoord(move.from)}${jumboSqToCoord(move.to)}`;
  if (move.promotion) s += PIECE_UCI_LETTER[Math.abs(move.promotion)];
  return s;
}

export function jumboMoveToSan(
  pos: Position,
  move: Move,
  legalMoves: Move[],
  rules: RuleOptions = DEFAULT_RULES,
): { san: string; isCheck: boolean; isCheckmate: boolean } {
  const next = makeJumboMove(pos, move, rules);
  const nextKings = findJumboKings(next.board, next.turn);
  const nextLegal = generateJumboLegalMoves(next, rules);
  const checkedKings = getCheckedJumboKings(next.board, next.turn);
  const isCheck = checkedKings.length > 0;
  // Checkmate ONLY occurs when the last remaining king is checkmated (or both kings are gone)
  const isMate = nextKings.length === 0 || (nextKings.length === 1 && isCheck && nextLegal.length === 0);
  const suffix = isMate ? '#' : checkedKings.length >= 2 ? '++' : isCheck ? '+' : '';

  if (move.isCastle) {
    const toC = move.to % JUMBO_SIZE;
    return { san: `${toC === 2 ? 'O-O-O' : 'O-O'}${suffix}`, isCheck, isCheckmate: isMate };
  }

  const type = Math.abs(move.piece);
  const isCap = move.captured !== EMPTY;
  if (type === 1) {
    let body = isCap
      ? `${JUMBO_FILES[move.from % JUMBO_SIZE]}×${jumboSqToCoord(move.to)}`
      : jumboSqToCoord(move.to);
    if (move.promotion) body += `=${PIECE_SPANISH_LETTER[Math.abs(move.promotion)]}`;
    return { san: `${body}${suffix}`, isCheck, isCheckmate: isMate };
  }

  const letter = PIECE_SPANISH_LETTER[type];
  const ambig = legalMoves.filter(
    (m) => m.piece === move.piece && m.to === move.to && m.from !== move.from,
  );
  let dis = '';
  if (ambig.length > 0) {
    const fc = move.from % JUMBO_SIZE;
    const fr = Math.floor(move.from / JUMBO_SIZE);
    const sameFile = ambig.some((m) => m.from % JUMBO_SIZE === fc);
    const sameRank = ambig.some((m) => Math.floor(m.from / JUMBO_SIZE) === fr);
    if (!sameFile) dis = JUMBO_FILES[fc];
    else if (!sameRank) dis = JUMBO_RANKS[fr];
    else dis = jumboSqToCoord(move.from);
  }
  return {
    san: `${letter}${dis}${isCap ? '×' : ''}${jumboSqToCoord(move.to)}${suffix}`,
    isCheck,
    isCheckmate: isMate,
  };
}

export function isJumboInsufficientMaterial(board: Int8Array): boolean {
  let wMinors = 0;
  let bMinors = 0;
  for (let i = 0; i < JUMBO_SQUARES; i++) {
    const p = board[i];
    if (p === EMPTY) continue;
    const t = Math.abs(p);
    if (t === 6) continue;
    if (t === 1 || t === 4 || t === 5) return false;
    if (p > 0) wMinors++;
    else bMinors++;
  }
  return wMinors <= 1 && bMinors <= 1;
}

export function hasJumboSufficientMaterial(board: Int8Array, color: Color): boolean {
  const sign = color === 'w' ? 1 : -1;
  let minors = 0;
  for (let i = 0; i < JUMBO_SQUARES; i++) {
    const p = board[i];
    if (p * sign <= 0) continue;
    const t = Math.abs(p);
    if (t === 1 || t === 4 || t === 5) return true;
    if (t === 2 || t === 3) minors++;
  }
  return minors >= 2;
}

export function getJumboMaterialSummary(board: Int8Array): {
  whiteCaptured: number[];
  blackCaptured: number[];
  balance: number;
} {
  // Initial per side: 16P, 4N, 4B, 4R, 2Q, 2K (captured first king appears in tray without skewing balance)
  const initial: Record<number, number> = { 1: 16, 2: 4, 3: 4, 4: 4, 5: 2, 6: 2 };
  const wCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  const bCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  const vals: Record<number, number> = { 1: 1, 2: 3, 3: 3, 4: 5, 5: 9, 6: 0 };
  let wScore = 0;
  let bScore = 0;

  for (let i = 0; i < JUMBO_SQUARES; i++) {
    const p = board[i];
    if (p === EMPTY) continue;
    const t = Math.abs(p);
    if (p > 0) {
      wCounts[t] = (wCounts[t] || 0) + 1;
      wScore += vals[t] || 0;
    } else {
      bCounts[t] = (bCounts[t] || 0) + 1;
      bScore += vals[t] || 0;
    }
  }

  const order = [6, 5, 4, 3, 2, 1];
  const whiteCaptured: number[] = [];
  const blackCaptured: number[] = [];
  for (const t of order) {
    for (let i = 0; i < Math.max(0, initial[t] - (bCounts[t] || 0)); i++) whiteCaptured.push(-t);
    for (let i = 0; i < Math.max(0, initial[t] - (wCounts[t] || 0)); i++) blackCaptured.push(t);
  }
  return { whiteCaptured, blackCaptured, balance: wScore - bScore };
}

// 64-bit Zobrist tables (using BigInt masked to 64 bits for fast exact collisions)
const Z_MASK = (1n << 64n) - 1n;
function makeRng(seed: bigint): () => bigint {
  let x = seed;
  return () => {
    x = (x + 0x9e3779b97f4a7c15n) & Z_MASK;
    let z = x;
    z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & Z_MASK;
    z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & Z_MASK;
    return (z ^ (z >> 31n)) & Z_MASK;
  };
}
const zRand = makeRng(0x1818d00bc0ffeed1n);
const Z_PIECE: bigint[][] = Array.from({ length: 13 }, () =>
  Array.from({ length: JUMBO_SQUARES }, () => zRand()),
);
const Z_CASTLE: bigint[] = Array.from({ length: 16 }, () => zRand());
const Z_EP: bigint[] = Array.from({ length: JUMBO_SIZE + 1 }, () => zRand());
const Z_SIDE: bigint = zRand();

function computeJumboZobrist(pos: Position): bigint {
  let h = 0n;
  const b = pos.board;
  for (let s = 0; s < JUMBO_SQUARES; s++) {
    const p = b[s];
    if (p !== EMPTY) h ^= Z_PIECE[p + 6][s];
  }
  h ^= Z_CASTLE[pos.castling & 15];
  h ^= Z_EP[pos.epSquare >= 0 ? pos.epSquare % JUMBO_SIZE : JUMBO_SIZE];
  if (pos.turn === 'b') h ^= Z_SIDE;
  return h;
}

const FLAG_EXACT = 0;
const FLAG_LOWER = 1;
const FLAG_UPPER = 2;

interface JumboTTEntry {
  depth: number;
  score: number;
  flag: number;
  bestUci: string;
}

// Upgraded dual-king tapered evaluator tuned for 18x18 chess
export function evaluateJumboPosition(
  pos: Position,
  playStyle: PlayStyleConfig = PLAY_STYLES[0],
): number {
  const board = pos.board;
  let mg = 0;
  let eg = 0;
  let phase = 0;
  let wBish = 0;
  let bBish = 0;
  const wPawnsFile = new Int8Array(JUMBO_SIZE);
  const bPawnsFile = new Int8Array(JUMBO_SIZE);
  const wKings: number[] = [];
  const bKings: number[] = [];
  const rooks: Array<{ sq: number; c: number; isWhite: boolean }> = [];

  for (let i = 0; i < JUMBO_SQUARES; i++) {
    const p = board[i];
    if (p === EMPTY) continue;
    const t = Math.abs(p);
    const isWhite = p > 0;
    const r = Math.floor(i / JUMBO_SIZE);
    const c = i % JUMBO_SIZE;
    const adv = isWhite ? 15 - r : r;
    const distC = Math.abs(r - 7.5) + Math.abs(c - 7.5);
    const center = Math.max(0, 14 - distC);
    const edgePen = c === 0 || c === 15 ? -10 : 0;

    let mgV = PIECE_VALUES[t];
    let egV = t === 1 ? 115 : t === 2 ? 305 : t === 3 ? 345 : t === 4 ? 560 : t === 5 ? 1010 : t === 6 ? 1600 : PIECE_VALUES[t];

    if (t === 1) {
      mgV += adv * 7 + center * 1.6 + (adv >= 10 ? (adv - 9) * 18 : 0);
      egV += adv * 12 + (adv >= 9 ? (adv - 8) * 28 : 0);
      if (isWhite) wPawnsFile[c]++;
      else bPawnsFile[c]++;
    } else if (t === 2) {
      mgV += Math.round(center * 3.8 * playStyle.attackWeight) + edgePen;
      egV += Math.round(center * 2.8) + edgePen;
      phase += 1;
    } else if (t === 3) {
      const diag = Math.max(0, 11 - Math.abs(Math.abs(c - 7.5) - Math.abs(r - 7.5)) * 2);
      mgV += Math.round((center * 2.8 + diag * 1.8) * playStyle.attackWeight);
      egV += Math.round(center * 2.8 + diag * 1.8);
      if (isWhite) wBish++;
      else bBish++;
      phase += 1;
    } else if (t === 4) {
      const rCent = Math.max(0, 7.5 - Math.abs(c - 7.5));
      mgV += Math.round((adv * 1.8 + rCent * 2 + (adv === 14 ? 26 : 0)) * playStyle.attackWeight);
      egV += Math.round(adv * 2.6 + rCent * 2 + (adv === 14 ? 30 : 0));
      rooks.push({ sq: i, c, isWhite });
      phase += 2;
    } else if (t === 5) {
      mgV += Math.round(center * 1.8 * playStyle.attackWeight);
      egV += Math.round(center * 2.6);
      phase += 4;
    } else if (t === 6) {
      const wing = (c >= 1 && c <= 5) || (c >= 10 && c <= 14) ? 18 : 0;
      mgV += Math.round((-adv * 11 + wing) * playStyle.kingSafetyWeight);
      egV += Math.round(center * 3.5);
      if (isWhite) wKings.push(i);
      else bKings.push(i);
    }

    if (isWhite) {
      mg += mgV;
      eg += egV;
    } else {
      mg -= mgV;
      eg -= egV;
    }
  }

  // Bishop pair bonuses (scaled for 4 bishops per side)
  if (wBish >= 2) { mg += 38; eg += 52; }
  if (wBish >= 3) { mg += 22; eg += 30; }
  if (bBish >= 2) { mg -= 38; eg -= 52; }
  if (bBish >= 3) { mg -= 22; eg -= 30; }

  // Open & semi-open files for rooks
  for (let i = 0; i < rooks.length; i++) {
    const rk = rooks[i];
    const ownP = rk.isWhite ? wPawnsFile[rk.c] : bPawnsFile[rk.c];
    const oppP = rk.isWhite ? bPawnsFile[rk.c] : wPawnsFile[rk.c];
    if (ownP === 0) {
      const bonus = oppP === 0 ? 28 : 14;
      if (rk.isWhite) { mg += bonus; eg += bonus; }
      else { mg -= bonus; eg -= bonus; }
    }
  }

  // Independent pawn-shield safety for BOTH royal kings of each side
  const scoreShield = (kings: number[], sign: number): number => {
    const dir = sign > 0 ? -1 : 1;
    let sum = 0;
    for (let k = 0; k < kings.length; k++) {
      const kSq = kings[k];
      const kr = Math.floor(kSq / JUMBO_SIZE);
      const kc = kSq % JUMBO_SIZE;
      const pr = kr + dir;
      if (pr >= 0 && pr < JUMBO_SIZE) {
        for (let dc = -1; dc <= 1; dc++) {
          const nc = kc + dc;
          if (nc >= 0 && nc < JUMBO_SIZE) {
            if (board[pr * JUMBO_SIZE + nc] === sign) sum += 14;
            else sum -= 8;
          }
        }
      }
    }
    return Math.round(sum * playStyle.kingSafetyWeight);
  };
  mg += scoreShield(wKings, 1);
  mg -= scoreShield(bKings, -1);

  if (wKings.length === 0) return pos.turn === 'w' ? -MATE_SCORE + 50 : MATE_SCORE - 50;
  if (bKings.length === 0) return pos.turn === 'b' ? -MATE_SCORE + 50 : MATE_SCORE - 50;

  // Reward keeping BOTH kings alive (extra safety buffer against losing the first king)
  if (wKings.length >= 2) { mg += DOUBLE_KING_BONUS; eg += DOUBLE_KING_BONUS; }
  if (bKings.length >= 2) { mg -= DOUBLE_KING_BONUS; eg -= DOUBLE_KING_BONUS; }

  const maxPhase = 48;
  const mgW = Math.min(phase, maxPhase);
  const egW = maxPhase - mgW;
  const tapered = Math.round((mg * mgW + eg * egW) / maxPhase);
  const score = tapered + (pos.turn === 'w' ? 14 : -14);
  return (pos.turn === 'w' ? score : -score) + Math.round(playStyle.contempt / 4);
}

function scoreJumboMove(
  move: Move,
  ttBest: string,
  killer0: string,
  killer1: string,
  history: Map<string, number>,
): number {
  const uci = jumboMoveToUci(move);
  if (ttBest && uci === ttBest) return 10000000;
  if (move.promotion) return 9000000 + PIECE_VALUES[Math.abs(move.promotion)] * 10;
  if (move.captured !== EMPTY) {
    return 8000000 + PIECE_VALUES[Math.abs(move.captured)] * 16 - PIECE_VALUES[Math.abs(move.piece)];
  }
  if (killer0 && uci === killer0) return 7000000;
  if (killer1 && uci === killer1) return 6900000;
  if (move.isCastle) return 6500000;
  const r = Math.floor(move.to / JUMBO_SIZE);
  const c = move.to % JUMBO_SIZE;
  const center = Math.max(0, 15 - (Math.abs(r - 7.5) + Math.abs(c - 7.5)));
  return (history.get(uci) || 0) + center * 4;
}

export function searchJumboBestMove(
  rootPos: Position,
  rules: RuleOptions,
  level: EngineLevelConfig,
  repetitionCounts: Record<string, number>,
  timeBudgetMs?: number,
  playStyle: PlayStyleConfig = PLAY_STYLES[0],
): SearchOutput {
  const startMs = performance.now();
  const baseBudget = (timeBudgetMs ?? Math.min(2600, level.maxTimeMs)) * playStyle.timeScale;
  const maxTime = Math.max(220, Math.min(3400, baseBudget));
  const deadline = startMs + maxTime;
  const targetDepth = Math.min(
    6,
    Math.max(1, level.id === 'principiante' ? 2 : level.id === 'tactico' ? 3 : level.id === 'maestro' ? 4 : 5),
  );

  const tt = new Map<bigint, JumboTTEntry>();
  const killers: Array<[string, string]> = Array.from({ length: 32 }, () => ['', '']);
  const history = new Map<string, number>();
  let nodes = 0;
  let aborted = false;

  const checkTime = () => {
    if ((nodes & 255) === 0 && performance.now() >= deadline) aborted = true;
  };

  const quiesce = (pos: Position, alpha: number, beta: number, qDepth: number): number => {
    nodes++;
    checkTime();
    if (aborted) return 0;

    const standPat = evaluateJumboPosition(pos, playStyle);
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;
    if (qDepth <= 0) return standPat;

    const moves = generateJumboLegalMoves(pos, rules).filter(
      (m) => m.captured !== EMPTY || m.promotion !== undefined,
    );
    moves.sort((a, b) => scoreJumboMove(b, '', '', '', history) - scoreJumboMove(a, '', '', '', history));

    for (let i = 0; i < Math.min(22, moves.length); i++) {
      const m = moves[i];
      const next = makeJumboMove(pos, m, rules);
      const sc = -quiesce(next, -beta, -alpha, qDepth - 1);
      if (aborted) return 0;
      if (sc >= beta) return beta;
      if (sc > alpha) alpha = sc;
    }
    return alpha;
  };

  const negamax = (
    pos: Position,
    depth: number,
    alpha: number,
    beta: number,
    ply: number,
    allowNull: boolean,
  ): number => {
    nodes++;
    checkTime();
    if (aborted) return 0;

    if (ply > 0) {
      if (pos.halfMoveClock >= 100) return 0;
      if (pos.fullMoveNumber >= 50) {
        const repKey = jumboPositionKey(pos);
        if ((repetitionCounts[repKey] || 0) >= 2) return 0;
      }
    }

    const ownKingCount = findJumboKings(pos.board, pos.turn).length;
    if (ownKingCount === 0) return -MATE_SCORE + ply;

    const inChk = isJumboInCheck(pos.board, pos.turn);
    const fatalChk = inChk && ownKingCount === 1;
    if (fatalChk && ply < 12) depth++;

    if (depth <= 0) {
      return quiesce(pos, alpha, beta, 3);
    }

    const isPv = beta - alpha > 1;
    const origAlpha = alpha;
    const zKey = computeJumboZobrist(pos);
    const ttHit = tt.get(zKey);

    if (ttHit && !isPv && ply > 0 && ttHit.depth >= depth) {
      let s = ttHit.score;
      if (s > MATE_SCORE - 200) s -= ply;
      else if (s < -MATE_SCORE + 200) s += ply;
      if (ttHit.flag === FLAG_EXACT) return s;
      if (ttHit.flag === FLAG_LOWER && s >= beta) return s;
      if (ttHit.flag === FLAG_UPPER && s <= alpha) return s;
    }

    // Null-move pruning
    if (allowNull && !isPv && !inChk && depth >= 3 && ply > 0) {
      const nullPos: Position = {
        board: pos.board,
        turn: pos.turn === 'w' ? 'b' : 'w',
        castling: pos.castling,
        epSquare: -1,
        halfMoveClock: pos.halfMoveClock,
        fullMoveNumber: pos.fullMoveNumber,
      };
      const R = depth >= 5 ? 3 : 2;
      const sc = -negamax(nullPos, depth - 1 - R, -beta, -beta + 1, ply + 1, false);
      if (aborted) return 0;
      if (sc >= beta && sc < MATE_SCORE - 200) return beta;
    }

    const legal = generateJumboLegalMoves(pos, rules);
    if (legal.length === 0) {
      return fatalChk ? -MATE_SCORE + ply : 0;
    }

    const ttBest = ttHit?.bestUci || '';
    const k0 = ply < 32 ? killers[ply][0] : '';
    const k1 = ply < 32 ? killers[ply][1] : '';
    legal.sort(
      (a, b) =>
        scoreJumboMove(b, ttBest, k0, k1, history) - scoreJumboMove(a, ttBest, k0, k1, history),
    );

    const limit = depth >= 3 ? Math.min(legal.length, 38) : Math.min(legal.length, 52);
    let bestScore = -Infinity;
    let bestUci = '';

    for (let i = 0; i < limit; i++) {
      const m = legal[i];
      const uci = jumboMoveToUci(m);
      const isQuiet = m.captured === EMPTY && !m.promotion;
      const next = makeJumboMove(pos, m, rules);

      let sc: number;
      if (i === 0) {
        sc = -negamax(next, depth - 1, -beta, -alpha, ply + 1, true);
      } else {
        // Late Move Reductions (LMR) for quiet late moves
        const red =
          depth >= 3 && i >= 6 && isQuiet && !inChk && !isJumboInCheck(next.board, next.turn)
            ? i >= 16
              ? 2
              : 1
            : 0;
        sc = -negamax(next, depth - 1 - red, -alpha - 1, -alpha, ply + 1, true);
        if (sc > alpha && red > 0) {
          sc = -negamax(next, depth - 1, -alpha - 1, -alpha, ply + 1, true);
        }
        if (sc > alpha && sc < beta) {
          sc = -negamax(next, depth - 1, -beta, -alpha, ply + 1, true);
        }
      }

      if (aborted) break;
      if (sc > bestScore) {
        bestScore = sc;
        bestUci = uci;
      }
      if (sc > alpha) alpha = sc;
      if (alpha >= beta) {
        if (isQuiet && ply < 32) {
          if (killers[ply][0] !== uci) {
            killers[ply][1] = killers[ply][0];
            killers[ply][0] = uci;
          }
          history.set(uci, (history.get(uci) || 0) + depth * depth * 12);
        }
        break;
      }
    }

    if (!aborted) {
      if (tt.size > 90000) tt.clear();
      const flag = bestScore <= origAlpha ? FLAG_UPPER : bestScore >= beta ? FLAG_LOWER : FLAG_EXACT;
      let storeScore = bestScore;
      if (storeScore > MATE_SCORE - 200) storeScore += ply;
      else if (storeScore < -MATE_SCORE + 200) storeScore -= ply;
      tt.set(zKey, { depth, score: storeScore, flag, bestUci });
    }
    return bestScore;
  };

  const extractPv = (pos: Position, first: Move, maxLen = 6): string[] => {
    const pv: string[] = [jumboMoveToUci(first)];
    let cur = makeJumboMove(pos, first, rules);
    for (let i = 1; i < maxLen; i++) {
      const hit = tt.get(computeJumboZobrist(cur));
      if (!hit || !hit.bestUci) break;
      const legal = generateJumboLegalMoves(cur, rules);
      const matched = legal.find((m) => jumboMoveToUci(m) === hit.bestUci);
      if (!matched) break;
      pv.push(hit.bestUci);
      cur = makeJumboMove(cur, matched, rules);
    }
    return pv;
  };

  const rootMoves = generateJumboLegalMoves(rootPos, rules);
  if (rootMoves.length === 0) {
    return {
      bestMove: null,
      scoreCp: 0,
      isMate: false,
      mateIn: null,
      depth: 0,
      nodes: 0,
      nps: 0,
      pv: [],
      elapsedMs: Math.round(performance.now() - startMs),
    };
  }

  let bestMove = rootMoves[0];
  let bestScoreTurn = evaluateJumboPosition(rootPos, playStyle);
  let completedDepth = 0;
  const rootKey = computeJumboZobrist(rootPos);

  for (let depth = 1; depth <= targetDepth; depth++) {
    const ttBest = tt.get(rootKey)?.bestUci || jumboMoveToUci(bestMove);
    rootMoves.sort(
      (a, b) =>
        scoreJumboMove(b, ttBest, killers[0][0], killers[0][1], history) -
        scoreJumboMove(a, ttBest, killers[0][0], killers[0][1], history),
    );
    const scored: Array<{ move: Move; score: number }> = [];
    let alpha = -Infinity;
    let iterBest = bestMove;
    let iterScore = -Infinity;

    for (let i = 0; i < rootMoves.length; i++) {
      const m = rootMoves[i];
      const next = makeJumboMove(rootPos, m, rules);
      let sc: number;
      if (i === 0) {
        sc = -negamax(next, depth - 1, -Infinity, -alpha, 1, true);
      } else {
        sc = -negamax(next, depth - 1, -alpha - 1, -alpha, 1, true);
        if (sc > alpha) {
          sc = -negamax(next, depth - 1, -Infinity, -alpha, 1, true);
        }
      }
      if (aborted) break;
      scored.push({ move: m, score: sc });
      if (sc > iterScore) {
        iterScore = sc;
        iterBest = m;
      }
      if (sc > alpha) alpha = sc;
    }
    if (aborted) break;

    bestMove = iterBest;
    bestScoreTurn = iterScore;
    completedDepth = depth;
    tt.set(rootKey, {
      depth,
      score: iterScore,
      flag: FLAG_EXACT,
      bestUci: jumboMoveToUci(iterBest),
    });

    const jitter = level.randomness + playStyle.randomnessBonus;
    if (jitter > 0 && depth === targetDepth && scored.length > 1) {
      scored.sort((a, b) => b.score - a.score);
      const top = scored[0].score;
      if (top < MATE_SCORE - 500) {
        const pool = scored.filter((s) => top - s.score <= jitter);
        const pick = pool[Math.floor(Math.random() * pool.length)];
        bestMove = pick.move;
        bestScoreTurn = pick.score;
      }
    }

    if (Math.abs(bestScoreTurn) >= MATE_SCORE - 100) break;
    if (performance.now() - startMs > maxTime * 0.52 && depth >= 2) break;
  }

  const elapsedMs = Math.max(1, Math.round(performance.now() - startMs));
  const whiteScore = rootPos.turn === 'w' ? bestScoreTurn : -bestScoreTurn;
  const isMate = Math.abs(whiteScore) >= MATE_SCORE - 200;
  const mateIn = isMate
    ? (whiteScore > 0 ? 1 : -1) * Math.max(1, Math.ceil((MATE_SCORE - Math.abs(whiteScore)) / 2))
    : null;

  return {
    bestMove,
    scoreCp: whiteScore,
    isMate,
    mateIn,
    depth: Math.max(1, completedDepth),
    nodes,
    nps: Math.round((nodes / elapsedMs) * 1000),
    pv: extractPv(rootPos, bestMove, 6),
    elapsedMs,
  };
}


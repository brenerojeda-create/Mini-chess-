import {
  applyMoveMutate,
  generateLegalMoves,
  isInCheck,
  makeMove,
  moveToUci,
  positionKey,
  undoMoveMutate,
} from './rules';
import {
  BOARD_SIZE,
  EMPTY,
  EngineLevelConfig,
  Move,
  PLAY_STYLES,
  PlayStyleConfig,
  Position,
  RuleOptions,
  SQUARES,
} from './types';

// Material values tuned for 5x5 Gardner Minichess
// Pawns are significantly stronger on a 5-rank board due to quick promotion
const PIECE_VALUES = [0, 125, 325, 330, 500, 920, 20000];

// Piece-square tables from White's perspective (row 0 = rank 5, row 4 = rank 1)
// Mirrored vertically for Black
const PST_PAWN = [
  0, 0, 0, 0, 0,
  95, 110, 125, 110, 95,
  40, 58, 72, 58, 40,
  12, 22, 32, 22, 12,
  0, 0, 0, 0, 0,
];

const PST_KNIGHT = [
  -24, -10, -4, -10, -24,
  -8, 12, 22, 12, -8,
  -2, 20, 32, 20, -2,
  -8, 10, 20, 10, -8,
  -24, -12, -6, -12, -24,
];

const PST_BISHOP = [
  -12, -4, 0, -4, -12,
  -4, 14, 18, 14, -4,
  0, 18, 28, 18, 0,
  -4, 12, 16, 12, -4,
  -12, -4, -2, -4, -12,
];

const PST_ROOK = [
  14, 22, 24, 22, 14,
  10, 14, 16, 14, 10,
  2, 8, 10, 8, 2,
  0, 4, 6, 4, 0,
  -4, 2, 6, 4, -2,
];

const PST_QUEEN = [
  -8, 0, 4, 0, -8,
  -2, 12, 16, 12, -2,
  0, 14, 22, 14, 0,
  -2, 10, 14, 10, -2,
  -8, 0, 4, 0, -8,
];

const PST_KING_MID = [
  -30, -24, -20, -24, -30,
  -20, -14, -10, -14, -20,
  -12, -8, -4, -8, -12,
  -4, 2, 0, -2, 0,
  8, 12, 16, 4, 6,
];

const PST_KING_END = [
  -12, -4, 0, -4, -12,
  -4, 10, 16, 10, -4,
  0, 16, 24, 16, 0,
  -4, 10, 16, 10, -4,
  -12, -4, 0, -4, -12,
];

const PST_BY_TYPE = [
  PST_PAWN,
  PST_PAWN,
  PST_KNIGHT,
  PST_BISHOP,
  PST_ROOK,
  PST_QUEEN,
  PST_KING_MID,
];

const MATE_SCORE = 30000;
const TT_EXACT = 0;
const TT_LOWER = 1;
const TT_UPPER = 2;

interface TTEntry {
  depth: number;
  score: number;
  flag: number;
  bestUci: string;
}

export interface SearchOutput {
  bestMove: Move | null;
  scoreCp: number; // from White's perspective
  isMate: boolean;
  mateIn: number | null;
  depth: number;
  nodes: number;
  nps: number;
  pv: string[];
  elapsedMs: number;
}

function mirrorSq(sq: number): number {
  const r = Math.floor(sq / BOARD_SIZE);
  const c = sq % BOARD_SIZE;
  return (BOARD_SIZE - 1 - r) * BOARD_SIZE + c;
}

export function evaluatePosition(
  pos: Position,
  playStyle: PlayStyleConfig = PLAY_STYLES[0],
): number {
  const board = pos.board;
  let score = 0;
  let nonPawnMaterial = 0;
  let wBishop = 0;
  let bBishop = 0;

  for (let i = 0; i < SQUARES; i++) {
    const p = board[i];
    if (p === EMPTY) continue;
    const t = Math.abs(p);
    if (t >= 2 && t <= 5) nonPawnMaterial += PIECE_VALUES[t];
    if (p === 3) wBishop++;
    if (p === -3) bBishop++;
  }

  const isEndgame = nonPawnMaterial < 1500;

  for (let i = 0; i < SQUARES; i++) {
    const p = board[i];
    if (p === EMPTY) continue;
    const t = Math.abs(p);
    const isWhite = p > 0;
    const pstSq = isWhite ? i : mirrorSq(i);
    let val = PIECE_VALUES[t];

    if (t === 6) {
      const kPst = isEndgame ? PST_KING_END[pstSq] : PST_KING_MID[pstSq];
      val += Math.round(kPst * playStyle.kingSafetyWeight);
    } else {
      const pPst = PST_BY_TYPE[t][pstSq];
      // Scale attacking/positional activity bonus for active non-king pieces
      val += Math.round(pPst * (t >= 2 && t <= 5 ? playStyle.attackWeight : 1));
    }

    // Small bonus for passed pawns on 5x5
    if (t === 1) {
      const r = Math.floor(i / BOARD_SIZE);
      const c = i % BOARD_SIZE;
      let passed = true;
      if (isWhite) {
        for (let rr = r - 1; rr >= 0 && passed; rr--) {
          for (let cc = Math.max(0, c - 1); cc <= Math.min(BOARD_SIZE - 1, c + 1); cc++) {
            if (board[rr * BOARD_SIZE + cc] === -1) {
              passed = false;
              break;
            }
          }
        }
        if (passed) val += (BOARD_SIZE - 1 - r) * 24;
      } else {
        for (let rr = r + 1; rr < BOARD_SIZE && passed; rr++) {
          for (let cc = Math.max(0, c - 1); cc <= Math.min(BOARD_SIZE - 1, c + 1); cc++) {
            if (board[rr * BOARD_SIZE + cc] === 1) {
              passed = false;
              break;
            }
          }
        }
        if (passed) val += r * 24;
      }
    }

    score += isWhite ? val : -val;
  }

  // Slight compensation for keeping bishop active in open 5x5 positions
  if (wBishop > bBishop) score += 10;
  else if (bBishop > wBishop) score -= 10;

  // Small tempo bonus
  score += pos.turn === 'w' ? 12 : -12;

  return pos.turn === 'w' ? score : -score;
}

function scoreMove(
  move: Move,
  ttBestUci: string,
  killers: string[],
  history: Map<string, number>,
): number {
  const uci = moveToUci(move);
  if (ttBestUci && uci === ttBestUci) return 1000000;
  if (move.promotion) {
    return 900000 + PIECE_VALUES[Math.abs(move.promotion)] * 10;
  }
  if (move.captured !== EMPTY) {
    // MVV-LVA
    const victim = PIECE_VALUES[Math.abs(move.captured)];
    const attacker = PIECE_VALUES[Math.abs(move.piece)];
    return 500000 + victim * 10 - attacker;
  }
  if (move.isCastle) return 450000;
  if (killers[0] === uci) return 400000;
  if (killers[1] === uci) return 390000;
  return history.get(uci) || 0;
}

export function searchBestMove(
  rootPos: Position,
  rules: RuleOptions,
  level: EngineLevelConfig,
  repetitionCounts: Record<string, number>,
  timeBudgetMs?: number,
  playStyle: PlayStyleConfig = PLAY_STYLES[0],
): SearchOutput {
  const startMs = performance.now();
  const baseBudget = (timeBudgetMs ?? level.maxTimeMs) * playStyle.timeScale;
  const maxTime = Math.max(80, Math.min(level.maxTimeMs * 1.3, baseBudget));
  const deadline = startMs + maxTime;

  const tt = new Map<string, TTEntry>();
  const killers: string[][] = Array.from({ length: 24 }, () => ['', '']);
  const history = new Map<string, number>();

  let nodes = 0;
  let aborted = false;

  const checkTime = () => {
    if ((nodes & 1023) === 0 && performance.now() >= deadline) {
      aborted = true;
    }
  };

  const quiesce = (pos: Position, alpha: number, beta: number, qDepth: number): number => {
    nodes++;
    checkTime();
    if (aborted) return 0;

    const inChk = isInCheck(pos.board, pos.turn);
    if (!inChk) {
      const standPat = evaluatePosition(pos, playStyle);
      if (standPat >= beta) return beta;
      if (standPat > alpha) alpha = standPat;
    }

    if (qDepth <= 0) {
      return evaluatePosition(pos, playStyle);
    }

    const moves = generateLegalMoves(pos, rules);
    if (moves.length === 0) {
      return inChk ? -MATE_SCORE : 0;
    }

    const filtered = inChk
      ? moves
      : moves.filter((m) => m.captured !== EMPTY || m.promotion !== undefined);

    filtered.sort(
      (a, b) => scoreMove(b, '', ['', ''], history) - scoreMove(a, '', ['', ''], history),
    );

    for (let i = 0; i < filtered.length; i++) {
      const m = filtered[i];
      const next = makeMove(pos, m, rules);
      const score = -quiesce(next, -beta, -alpha, qDepth - 1);
      if (aborted) return 0;
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }

    return alpha;
  };

  const negamax = (
    pos: Position,
    depth: number,
    alpha: number,
    beta: number,
    ply: number,
    pathCounts: Map<string, number>,
  ): number => {
    nodes++;
    checkTime();
    if (aborted) return 0;

    const key = positionKey(pos);
    if (ply > 0) {
      const seenBefore = (repetitionCounts[key] || 0) + (pathCounts.get(key) || 0);
      if (seenBefore >= 2 || pos.halfMoveClock >= 100) {
        return 0;
      }
    }

    const origAlpha = alpha;
    const ttEntry = tt.get(key);
    if (ttEntry && ttEntry.depth >= depth && ply > 0) {
      if (ttEntry.flag === TT_EXACT) return ttEntry.score;
      if (ttEntry.flag === TT_LOWER && ttEntry.score >= beta) return ttEntry.score;
      if (ttEntry.flag === TT_UPPER && ttEntry.score <= alpha) return ttEntry.score;
    }

    const inChk = isInCheck(pos.board, pos.turn);
    const effectiveDepth = inChk && depth <= 1 ? depth + 1 : depth;

    if (effectiveDepth <= 0) {
      return quiesce(pos, alpha, beta, 5);
    }

    const legal = generateLegalMoves(pos, rules);
    if (legal.length === 0) {
      if (inChk) return -MATE_SCORE + ply;
      return 0;
    }

    const ttBest = ttEntry?.bestUci || '';
    const plyKillers = killers[ply] || ['', ''];
    legal.sort((a, b) => scoreMove(b, ttBest, plyKillers, history) - scoreMove(a, ttBest, plyKillers, history));

    let bestScore = -Infinity;
    let bestUci = '';

    pathCounts.set(key, (pathCounts.get(key) || 0) + 1);

    for (let i = 0; i < legal.length; i++) {
      const m = legal[i];
      const next = makeMove(pos, m, rules);
      const score = -negamax(next, effectiveDepth - 1, -beta, -alpha, ply + 1, pathCounts);
      if (aborted) break;

      if (score > bestScore) {
        bestScore = score;
        bestUci = moveToUci(m);
      }
      if (score > alpha) {
        alpha = score;
      }
      if (alpha >= beta) {
        if (m.captured === EMPTY && !m.promotion) {
          const uci = moveToUci(m);
          if (ply < killers.length && killers[ply][0] !== uci) {
            killers[ply][1] = killers[ply][0];
            killers[ply][0] = uci;
          }
          history.set(uci, (history.get(uci) || 0) + effectiveDepth * effectiveDepth);
        }
        break;
      }
    }

    const remaining = (pathCounts.get(key) || 1) - 1;
    if (remaining <= 0) pathCounts.delete(key);
    else pathCounts.set(key, remaining);

    if (!aborted) {
      let flag = TT_EXACT;
      if (bestScore <= origAlpha) flag = TT_UPPER;
      else if (bestScore >= beta) flag = TT_LOWER;
      if (tt.size > 120000) tt.clear();
      tt.set(key, { depth: effectiveDepth, score: bestScore, flag, bestUci });
    }

    return bestScore;
  };

  const extractPv = (pos: Position, maxLen: number): string[] => {
    const pv: string[] = [];
    let cur = pos;
    const seen = new Set<string>();
    for (let i = 0; i < maxLen; i++) {
      const key = positionKey(cur);
      if (seen.has(key)) break;
      seen.add(key);
      const entry = tt.get(key);
      if (!entry || !entry.bestUci) break;
      const legal = generateLegalMoves(cur, rules);
      const found = legal.find((m) => moveToUci(m) === entry.bestUci);
      if (!found) break;
      pv.push(entry.bestUci);
      cur = makeMove(cur, found, rules);
    }
    return pv;
  };

  const rootMoves = generateLegalMoves(rootPos, rules);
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
  let bestScoreFromTurn = evaluatePosition(rootPos);
  let completedDepth = 0;
  let pv: string[] = [moveToUci(bestMove)];

  // Quick check if only 1 legal move
  if (rootMoves.length === 1) {
    const meta = applyMoveMutate(rootPos.board, bestMove);
    const inChk = isInCheck(rootPos.board, rootPos.turn);
    undoMoveMutate(rootPos.board, bestMove, meta);
    const whiteScore = rootPos.turn === 'w' ? bestScoreFromTurn : -bestScoreFromTurn;
    return {
      bestMove,
      scoreCp: inChk ? 0 : whiteScore,
      isMate: false,
      mateIn: null,
      depth: 1,
      nodes: 1,
      nps: 1000,
      pv: [moveToUci(bestMove)],
      elapsedMs: Math.round(performance.now() - startMs),
    };
  }

  for (let depth = 1; depth <= level.maxDepth; depth++) {
    const rootScores: Array<{ move: Move; score: number }> = [];
    const ttEntry = tt.get(positionKey(rootPos));
    const ttBest = ttEntry?.bestUci || moveToUci(bestMove);
    rootMoves.sort((a, b) => scoreMove(b, ttBest, killers[0], history) - scoreMove(a, ttBest, killers[0], history));

    let alpha = -Infinity;
    const beta = Infinity;
    let iterBestMove = bestMove;
    let iterBestScore = -Infinity;
    const pathCounts = new Map<string, number>();

    for (let i = 0; i < rootMoves.length; i++) {
      const m = rootMoves[i];
      const next = makeMove(rootPos, m, rules);
      const score = -negamax(next, depth - 1, -beta, -alpha, 1, pathCounts);
      if (aborted) break;
      rootScores.push({ move: m, score });
      if (score > iterBestScore) {
        iterBestScore = score;
        iterBestMove = m;
      }
      if (score > alpha) alpha = score;
    }

    if (aborted) break;

    bestMove = iterBestMove;
    bestScoreFromTurn = iterBestScore;
    completedDepth = depth;

    tt.set(positionKey(rootPos), {
      depth,
      score: iterBestScore,
      flag: TT_EXACT,
      bestUci: moveToUci(iterBestMove),
    });
    pv = extractPv(rootPos, 6);

    // For lower levels or aggressive/blitz styles, apply controlled variety on final depth
    const totalRandomness = level.randomness + playStyle.randomnessBonus;
    if (totalRandomness > 0 && depth === level.maxDepth && rootScores.length > 1) {
      rootScores.sort((a, b) => b.score - a.score);
      const topScore = rootScores[0].score;
      // Avoid hanging a mate
      if (topScore < MATE_SCORE - 500) {
        const candidates = rootScores.filter((item) => topScore - item.score <= totalRandomness);
        const picked = candidates[Math.floor(Math.random() * candidates.length)];
        bestMove = picked.move;
        bestScoreFromTurn = picked.score;
      }
    }

    // Stop early if forced mate found
    if (Math.abs(bestScoreFromTurn) >= MATE_SCORE - 100) {
      break;
    }

    // Stop early if >55% of time budget consumed
    if (performance.now() - startMs > maxTime * 0.55 && depth >= 2) {
      break;
    }
  }

  const elapsedMs = Math.max(1, Math.round(performance.now() - startMs));
  const whiteScore = rootPos.turn === 'w' ? bestScoreFromTurn : -bestScoreFromTurn;
  const isMate = Math.abs(whiteScore) >= MATE_SCORE - 200;
  let mateIn: number | null = null;
  if (isMate) {
    const pliesToMate = MATE_SCORE - Math.abs(whiteScore);
    const fullMoves = Math.max(1, Math.ceil(pliesToMate / 2));
    mateIn = whiteScore > 0 ? fullMoves : -fullMoves;
  }

  return {
    bestMove,
    scoreCp: whiteScore,
    isMate,
    mateIn,
    depth: Math.max(1, completedDepth),
    nodes,
    nps: Math.round((nodes / elapsedMs) * 1000),
    pv,
    elapsedMs,
  };
}

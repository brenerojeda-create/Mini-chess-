import { SearchOutput } from './ai';
import { generateJumboLegalMoves, jumboMoveToUci, jumboPositionToFen } from './jumbo';
import { generateLegalMoves, moveToUci, positionToFen } from './rules';
import {
  DEFAULT_FAIRY_UCI_CONFIG,
  EngineLevelConfig,
  FairyUciConfig,
  Move,
  MultiPvLine,
  Position,
  RuleOptions,
} from './types';

interface NativeFairySearchResponse {
  bestmove: string;
  depth: number;
  nodes: number;
  nps: number;
  scoreCp: number;
  isMate: boolean;
  mateIn: number | null;
  pv: string[];
  multiPvLines?: MultiPvLine[];
  elapsedMs: number;
}

interface NativeFairyPlugin {
  isAvailable: () => Promise<{ available: boolean; engineName?: string; path?: string }>;
  newGame: () => Promise<{ ok: boolean }>;
  stop: () => Promise<{ ok: boolean }>;
  clearHash: () => Promise<{ ok: boolean }>;
  search: (options: {
    fen: string;
    variant: string;
    threads: number;
    hashMb: number;
    ponder: boolean;
    multiPv: number;
    contempt: number;
    moveOverheadMs: number;
    slowMover: number;
    minThinkingTimeMs: number;
    skillLevel: number;
    limitStrength: boolean;
    uciElo: number;
    useNnue: boolean;
    moveTimeMs: number;
    maxDepth?: number;
  }) => Promise<NativeFairySearchResponse>;
}

export interface ExtendedSearchOutput extends SearchOutput {
  multiPvLines?: MultiPvLine[];
}

function getNativePlugin(): NativeFairyPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as {
    Capacitor?: { Plugins?: { FairyStockfish?: NativeFairyPlugin } };
  }).Capacitor;
  return cap?.Plugins?.FairyStockfish || null;
}

export function getVariantNameForRules(rules: RuleOptions): string {
  if (rules.allowCastling && rules.allowDoubleStep) return 'gardner5x5_cc';
  if (rules.allowCastling && !rules.allowDoubleStep) return 'gardner5x5_c0';
  if (!rules.allowCastling && rules.allowDoubleStep) return 'gardner5x5_0d';
  return 'gardner5x5_00';
}

export function getSkillLevelForConfig(level: EngineLevelConfig): number {
  switch (level.id) {
    case 'principiante':
      return -8;
    case 'tactico':
      return 4;
    case 'maestro':
      return 13;
    case 'gran_maestro':
    default:
      return 20;
  }
}

export async function checkFairyStockfishAvailable(): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin) return false;
  try {
    const res = await plugin.isAvailable();
    return Boolean(res?.available);
  } catch {
    return false;
  }
}

export async function resetFairyStockfish(): Promise<void> {
  const plugin = getNativePlugin();
  if (!plugin) return;
  try {
    await plugin.newGame();
  } catch {
    // ignore if unavailable
  }
}

export async function clearFairyStockfishHash(): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin) return false;
  try {
    const res = await plugin.clearHash();
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export async function stopFairyStockfish(): Promise<void> {
  const plugin = getNativePlugin();
  if (!plugin) return;
  try {
    await plugin.stop();
  } catch {
    // ignore
  }
}

function matchUciToLegalMove(pos: Position, rules: RuleOptions, uci: string): Move | null {
  if (!uci || uci === '(none)') return null;
  const clean = uci.trim().toLowerCase();
  const legal = generateLegalMoves(pos, rules);

  // Exact UCI match (e.g., e2e3, d4d5q, e1c1)
  const exact = legal.find((m) => moveToUci(m) === clean);
  if (exact) return exact;

  // Handle Chess960 / alternative rook-target castling notation (e1a1 / e5a5)
  if (clean === 'e1a1' || clean === 'e1c1') {
    const castleW = legal.find((m) => m.isCastle && m.from === 24);
    if (castleW) return castleW;
  }
  if (clean === 'e5a5' || clean === 'e5c5') {
    const castleB = legal.find((m) => m.isCastle && m.from === 4);
    if (castleB) return castleB;
  }

  // Fallback promotion defaulting to queen if engine omitted letter
  if (clean.length === 4) {
    const base = legal.find(
      (m) => moveToUci(m).startsWith(clean) && (m.promotion === undefined || Math.abs(m.promotion) === 5),
    );
    if (base) return base;
  }

  return null;
}

export async function searchWithFairyStockfish(
  pos: Position,
  rules: RuleOptions,
  level: EngineLevelConfig,
  timeBudgetMs: number,
  uciConfig: FairyUciConfig = DEFAULT_FAIRY_UCI_CONFIG,
): Promise<ExtendedSearchOutput | null> {
  const plugin = getNativePlugin();
  if (!plugin) return null;

  const variant = getVariantNameForRules(rules);
  const fen = positionToFen(pos);
  const skillLevel = uciConfig.useSkillOverride
    ? uciConfig.skillLevel
    : getSkillLevelForConfig(level);

  const effectiveMoveTime =
    uciConfig.fixedMoveTimeMs > 0
      ? Math.max(100, Math.min(60000, uciConfig.fixedMoveTimeMs))
      : Math.max(100, Math.round(timeBudgetMs));

  const effectiveDepth =
    uciConfig.fixedDepth > 0
      ? uciConfig.fixedDepth
      : level.id === 'gran_maestro'
        ? 0
        : Math.min(20, level.maxDepth + 4);

  const res = await plugin.search({
    fen,
    variant,
    threads: uciConfig.threads,
    hashMb: uciConfig.hashMb,
    ponder: uciConfig.ponder,
    multiPv: uciConfig.multiPv,
    contempt: uciConfig.contempt,
    moveOverheadMs: uciConfig.moveOverheadMs,
    slowMover: uciConfig.slowMover,
    minThinkingTimeMs: uciConfig.minThinkingTimeMs,
    skillLevel,
    limitStrength: uciConfig.limitStrength,
    uciElo: uciConfig.uciElo,
    useNnue: uciConfig.useNnue,
    moveTimeMs: effectiveMoveTime,
    maxDepth: effectiveDepth,
  });

  const matched = matchUciToLegalMove(pos, rules, res.bestmove);
  if (!matched) {
    return null;
  }

  // UCI scores are relative to side to move; normalize to White's perspective
  const whiteScore = pos.turn === 'w' ? res.scoreCp : -res.scoreCp;
  const whiteMateIn =
    res.mateIn === null ? null : pos.turn === 'w' ? res.mateIn : -res.mateIn;

  const multiPvLines = Array.isArray(res.multiPvLines)
    ? res.multiPvLines.map((line) => ({
        ...line,
        scoreCp: pos.turn === 'w' ? line.scoreCp : -line.scoreCp,
        mateIn: line.mateIn === null ? null : pos.turn === 'w' ? line.mateIn : -line.mateIn,
      }))
    : undefined;

  return {
    bestMove: matched,
    scoreCp: whiteScore,
    isMate: res.isMate,
    mateIn: whiteMateIn,
    depth: res.depth,
    nodes: res.nodes,
    nps: res.nps,
    pv: Array.isArray(res.pv) ? res.pv : [],
    multiPvLines,
    elapsedMs: res.elapsedMs,
  };
}

// ============================================================
// Native JumboEngine 18x18 bridge (arm64-v8a libjumboengine.so)
// ============================================================

interface NativeJumboPlugin {
  isAvailable: () => Promise<{ available: boolean; engineName?: string }>;
  newGame: () => Promise<{ ok: boolean }>;
  stop: () => Promise<{ ok: boolean }>;
  clearHash: () => Promise<{ ok: boolean }>;
  search: (options: {
    fen: string;
    threads: number;
    hashMb: number;
    contempt: number;
    moveTimeMs: number;
    maxDepth?: number;
  }) => Promise<NativeFairySearchResponse>;
}

function getNativeJumboPlugin(): NativeJumboPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as {
    Capacitor?: { Plugins?: { JumboEngine?: NativeJumboPlugin } };
  }).Capacitor;
  return cap?.Plugins?.JumboEngine || null;
}

export async function checkJumboEngineAvailable(): Promise<boolean> {
  const plugin = getNativeJumboPlugin();
  if (!plugin) return false;
  try {
    const res = await plugin.isAvailable();
    return Boolean(res?.available);
  } catch {
    return false;
  }
}

export async function resetJumboEngine(): Promise<void> {
  const plugin = getNativeJumboPlugin();
  if (!plugin) return;
  try { await plugin.newGame(); } catch { /* ignore */ }
}

export async function clearJumboEngineHash(): Promise<boolean> {
  const plugin = getNativeJumboPlugin();
  if (!plugin) return false;
  try {
    const res = await plugin.clearHash();
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export async function stopJumboEngine(): Promise<void> {
  const plugin = getNativeJumboPlugin();
  if (!plugin) return;
  try { await plugin.stop(); } catch { /* ignore */ }
}

export async function searchWithJumboEngine(
  pos: Position,
  rules: RuleOptions,
  level: EngineLevelConfig,
  timeBudgetMs: number,
  uciConfig: FairyUciConfig = DEFAULT_FAIRY_UCI_CONFIG,
): Promise<ExtendedSearchOutput | null> {
  const plugin = getNativeJumboPlugin();
  if (!plugin) return null;

  const fen = jumboPositionToFen(pos);
  const effectiveMoveTime =
    uciConfig.fixedMoveTimeMs > 0
      ? Math.max(150, Math.min(30000, uciConfig.fixedMoveTimeMs))
      : Math.max(200, Math.round(timeBudgetMs));

  const res = await plugin.search({
    fen,
    threads: Math.max(1, Math.min(4, uciConfig.threads)),
    hashMb: Math.max(16, Math.min(512, uciConfig.hashMb)),
    contempt: uciConfig.contempt,
    moveTimeMs: effectiveMoveTime,
    maxDepth: uciConfig.fixedDepth > 0 ? uciConfig.fixedDepth : level.id === 'principiante' ? 3 : 0,
  });

  if (!res.bestmove || res.bestmove === '0000') return null;
  const legal = generateJumboLegalMoves(pos, rules);
  const matched = legal.find((m) => jumboMoveToUci(m) === res.bestmove.trim().toLowerCase());
  if (!matched) return null;

  const whiteScore = pos.turn === 'w' ? res.scoreCp : -res.scoreCp;
  const whiteMateIn = res.mateIn === null ? null : pos.turn === 'w' ? res.mateIn : -res.mateIn;
  return {
    bestMove: matched,
    scoreCp: whiteScore,
    isMate: res.isMate,
    mateIn: whiteMateIn,
    depth: res.depth,
    nodes: res.nodes,
    nps: res.nps,
    pv: Array.isArray(res.pv) ? res.pv : [],
    elapsedMs: res.elapsedMs,
  };
}


export type Color = 'w' | 'b';

export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

// Numeric piece codes stored inside Int8Array(25)
// Positive = White, Negative = Black, 0 = empty
export const EMPTY = 0;
export const W_PAWN = 1;
export const W_KNIGHT = 2;
export const W_BISHOP = 3;
export const W_ROOK = 4;
export const W_QUEEN = 5;
export const W_KING = 6;
export const B_PAWN = -1;
export const B_KNIGHT = -2;
export const B_BISHOP = -3;
export const B_ROOK = -4;
export const B_QUEEN = -5;
export const B_KING = -6;

// Castling rights bitmask (5x5 Gardner only has a-file rook + e-file king)
export const CASTLE_W = 1; // White e1->c1, a1->d1
export const CASTLE_B = 2; // Black e5->c5, a5->d5

export const BOARD_SIZE = 5;
export const SQUARES = 25;

export const FILES = ['a', 'b', 'c', 'd', 'e'] as const;
export const RANKS = ['5', '4', '3', '2', '1'] as const;

export interface RuleOptions {
  allowCastling: boolean;
  allowDoubleStep: boolean;
}

export interface Move {
  from: number; // 0..24
  to: number; // 0..24
  piece: number; // signed piece code moving
  captured: number; // signed piece code captured (0 if none, or enemy pawn if en passant)
  promotion?: number; // signed piece code promoted to
  isCastle?: boolean;
  isEnPassant?: boolean;
  isDoubleStep?: boolean;
}

export interface Position {
  board: Int8Array; // length 25
  turn: Color;
  castling: number; // bitmask CASTLE_W | CASTLE_B
  epSquare: number; // -1 if none, else 0..24 (square skipped over by double step)
  halfMoveClock: number;
  fullMoveNumber: number;
}

export interface HistoryEntry {
  move: Move;
  san: string; // e.g. "Cd3", "e×d3", "O-O-O", "d5=D+"
  uci: string; // e.g. "b1c3", "e1c1", "d4d5q"
  pieceCode: number;
  isCheck: boolean;
  isCheckmate: boolean;
  fenAfter: string;
  positionKeyAfter: string;
  positionAfter: Position;
  evalAfter?: number; // centipawns from White perspective
  timeSpentMs?: number;
}

export type GameStatus =
  | 'idle'
  | 'playing'
  | 'paused'
  | 'checkmate'
  | 'stalemate'
  | 'draw_repetition'
  | 'draw_fifty'
  | 'draw_insufficient'
  | 'draw_agreement'
  | 'timeout'
  | 'resigned';

export type GameMode = 'human_vs_engine' | 'engine_vs_engine' | 'human_vs_human';

export type EngineLevelId = 'principiante' | 'tactico' | 'maestro' | 'gran_maestro';

export interface EngineLevelConfig {
  id: EngineLevelId;
  name: string;
  subtitle: string;
  maxDepth: number;
  maxTimeMs: number;
  randomness: number; // centipawn jitter for lower levels
}

export const ENGINE_LEVELS: EngineLevelConfig[] = [
  {
    id: 'principiante',
    name: 'Principiante',
    subtitle: 'Prof. 2 · Rápido y relajado',
    maxDepth: 2,
    maxTimeMs: 300,
    randomness: 95,
  },
  {
    id: 'tactico',
    name: 'Táctico',
    subtitle: 'Prof. 4 · Busca combinaciones',
    maxDepth: 4,
    maxTimeMs: 850,
    randomness: 18,
  },
  {
    id: 'maestro',
    name: 'Maestro',
    subtitle: 'Prof. 6 · Sólido y preciso',
    maxDepth: 6,
    maxTimeMs: 1800,
    randomness: 0,
  },
  {
    id: 'gran_maestro',
    name: 'Gran Maestro',
    subtitle: 'Prof. 8 · Adaptado al reloj',
    maxDepth: 8,
    maxTimeMs: 3600,
    randomness: 0,
  },
];

export interface TimeControlConfig {
  enabled: boolean;
  label: string;
  baseSeconds: number;
  incrementSeconds: number;
}

export const TIME_PRESETS: TimeControlConfig[] = [
  { enabled: false, label: 'Sin reloj', baseSeconds: 0, incrementSeconds: 0 },
  { enabled: true, label: 'Bala 1+0', baseSeconds: 60, incrementSeconds: 0 },
  { enabled: true, label: 'Blitz 3+2', baseSeconds: 180, incrementSeconds: 2 },
  { enabled: true, label: 'Rápida 5+3', baseSeconds: 300, incrementSeconds: 3 },
  { enabled: true, label: 'Clásica 10+5', baseSeconds: 600, incrementSeconds: 5 },
];

export type RhythmStyle = 'off' | 'wood' | 'bossa' | 'clock';

export interface AudioSettings {
  sfxEnabled: boolean;
  rhythmStyle: RhythmStyle;
  bpm: number; // 60..140
  volume: number; // 0..1
}

export interface SearchTelemetry {
  depth: number;
  nodes: number;
  nps: number;
  scoreCp: number; // always from White's perspective
  isMate: boolean;
  mateIn: number | null; // positive = White mates, negative = Black mates
  pv: string[];
  elapsedMs: number;
}

export interface ScoreboardStats {
  whiteWins: number;
  blackWins: number;
  draws: number;
  totalGames: number;
}

export const PIECE_VALUE_DISPLAY: Record<number, number> = {
  1: 1,
  2: 3,
  3: 3,
  4: 5,
  5: 9,
  6: 0,
};

export const PIECE_SPANISH_LETTER: Record<number, string> = {
  1: '',
  2: 'C',
  3: 'A',
  4: 'T',
  5: 'D',
  6: 'R',
};

export const PIECE_UCI_LETTER: Record<number, string> = {
  1: 'p',
  2: 'n',
  3: 'b',
  4: 'r',
  5: 'q',
  6: 'k',
};

export const PIECE_SPANISH_NAME: Record<number, string> = {
  1: 'Peón',
  2: 'Caballo',
  3: 'Alfil',
  4: 'Torre',
  5: 'Dama',
  6: 'Rey',
};

export const DEFAULT_RULES: RuleOptions = {
  allowCastling: true,
  allowDoubleStep: true,
};

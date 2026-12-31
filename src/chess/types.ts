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

export type BoardVariant = 'mini5' | 'jumbo16';

export const BOARD_SIZE = 5;
export const SQUARES = 25;

export const FILES = ['a', 'b', 'c', 'd', 'e'] as const;
export const RANKS = ['5', '4', '3', '2', '1'] as const;

export const JUMBO_SIZE = 16;
export const JUMBO_SQUARES = 256;
export const JUMBO_FILES = [
  'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h',
  'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p',
] as const;
export const JUMBO_RANKS = [
  '16', '15', '14', '13', '12', '11', '10', '9',
  '8', '7', '6', '5', '4', '3', '2', '1',
] as const;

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

export type EngineBackend = 'auto' | 'fairy' | 'builtin';

export interface FairyUciConfig {
  threads: number; // 1..8
  hashMb: number; // 16..512
  ponder: boolean; // default false
  multiPv: number; // 1..4
  contempt: number; // -100..100
  moveOverheadMs: number; // 10..500
  slowMover: number; // 10..200
  minThinkingTimeMs: number; // 20..1000
  useSkillOverride: boolean;
  skillLevel: number; // -20..20
  limitStrength: boolean;
  uciElo: number; // 500..2850
  useNnue: boolean;
  fixedDepth: number; // 0 = auto, else 1..24
  fixedMoveTimeMs: number; // 0 = auto from clock, else ms
}

export const DEFAULT_FAIRY_UCI_CONFIG: FairyUciConfig = {
  threads: 2,
  hashMb: 128,
  ponder: false,
  multiPv: 1,
  contempt: 0,
  moveOverheadMs: 50,
  slowMover: 100,
  minThinkingTimeMs: 20,
  useSkillOverride: false,
  skillLevel: 20,
  limitStrength: false,
  uciElo: 2000,
  useNnue: false,
  fixedDepth: 0,
  fixedMoveTimeMs: 0,
};

export type PlayStyleId = 'equilibrado' | 'agresivo' | 'posicional' | 'relampago' | 'defensivo';

export interface PlayStyleConfig {
  id: PlayStyleId;
  name: string;
  desc: string;
  contempt: number;
  slowMover: number;
  randomnessBonus: number;
  kingSafetyWeight: number;
  attackWeight: number;
  timeScale: number;
}

export const PLAY_STYLES: PlayStyleConfig[] = [
  {
    id: 'equilibrado',
    name: 'Equilibrado',
    desc: 'Juego natural y preciso',
    contempt: 0,
    slowMover: 100,
    randomnessBonus: 0,
    kingSafetyWeight: 1,
    attackWeight: 1,
    timeScale: 1,
  },
  {
    id: 'agresivo',
    name: 'Agresivo',
    desc: 'Busca ataque y evita tablas',
    contempt: 60,
    slowMover: 85,
    randomnessBonus: 10,
    kingSafetyWeight: 0.75,
    attackWeight: 1.65,
    timeScale: 0.95,
  },
  {
    id: 'posicional',
    name: 'Posicional',
    desc: 'Control central y paciencia',
    contempt: -10,
    slowMover: 125,
    randomnessBonus: 0,
    kingSafetyWeight: 1.25,
    attackWeight: 0.9,
    timeScale: 1.15,
  },
  {
    id: 'relampago',
    name: 'Relámpago',
    desc: 'Rápido, táctico e intuitivo',
    contempt: 25,
    slowMover: 65,
    randomnessBonus: 16,
    kingSafetyWeight: 0.9,
    attackWeight: 1.2,
    timeScale: 0.65,
  },
  {
    id: 'defensivo',
    name: 'Defensivo',
    desc: 'Sólido y seguro con el rey',
    contempt: -40,
    slowMover: 115,
    randomnessBonus: 0,
    kingSafetyWeight: 1.6,
    attackWeight: 0.75,
    timeScale: 1.05,
  },
];

export type BoardThemeId = 'clasica' | 'clara' | 'oscura';

export interface BoardThemeConfig {
  id: BoardThemeId;
  name: string;
  desc: string;
  lightSwatch: string;
  darkSwatch: string;
  frameSwatch: string;
}

export const BOARD_THEMES: BoardThemeConfig[] = [
  {
    id: 'clasica',
    name: 'Nogal y arce',
    desc: 'Mesa clásica de madera',
    lightSwatch: '#e9d9be',
    darkSwatch: '#7c583c',
    frameSwatch: '#2a1f16',
  },
  {
    id: 'clara',
    name: 'Mármol claro',
    desc: 'Mesa clara de piedra y lino',
    lightSwatch: '#f4f0e8',
    darkSwatch: '#b9b2a4',
    frameSwatch: '#cfc7b9',
  },
  {
    id: 'oscura',
    name: 'Pizarra oscura',
    desc: 'Mesa oscura de noche',
    lightSwatch: '#6b6762',
    darkSwatch: '#2b2a29',
    frameSwatch: '#181716',
  },
];

export type PieceSetId = 'clasico' | 'rojas' | 'pastel';

export interface PieceSetConfig {
  id: PieceSetId;
  name: string;
  desc: string;
  whiteSwatch: string;
  blackSwatch: string;
}

export const PIECE_SETS: PieceSetConfig[] = [
  {
    id: 'clasico',
    name: 'Blancas vs Negras',
    desc: 'Marfil y ébano clásico',
    whiteSwatch: '#f7f1e5',
    blackSwatch: '#24201c',
  },
  {
    id: 'rojas',
    name: 'Blancas vs Rojas',
    desc: 'Marfil y carmesí',
    whiteSwatch: '#f7f4ee',
    blackSwatch: '#b52f37',
  },
  {
    id: 'pastel',
    name: 'Rosa vs Celeste',
    desc: 'Contraste suave y alegre',
    whiteSwatch: '#f28bb2',
    blackSwatch: '#4aaee8',
  },
];

export interface AppearanceSettings {
  boardTheme: BoardThemeId;
  pieceSet: PieceSetId;
  autoRotate: boolean;
  rotateIntervalMinutes: number; // 1, 5, 10
}

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  boardTheme: 'clasica',
  pieceSet: 'clasico',
  autoRotate: false,
  rotateIntervalMinutes: 5,
};

export interface MultiPvLine {
  rank: number;
  depth: number;
  scoreCp: number;
  isMate: boolean;
  mateIn: number | null;
  pv: string[];
}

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

export type RhythmStyle = 'off' | 'ambient' | 'wood' | 'bossa' | 'clock';

export interface AudioSettings {
  sfxEnabled: boolean;
  rhythmStyle: RhythmStyle;
  bpm: number; // 60..140
  volume: number; // 0..1
}

export enum VoiceTeamFilter {
  SOLO_MI_LADO = 'SOLO_MI_LADO',
  BANDO_GANADOR = 'BANDO_GANADOR',
  AMBOS_BANDOS = 'AMBOS_BANDOS',
}

export enum VoiceContext {
  MOVE = 'MOVE',
  CAPTURE = 'CAPTURE',
  CHECK_OR_MATE = 'CHECK_OR_MATE',
}

export interface VoiceSettings {
  enabled: boolean;
  filter: VoiceTeamFilter;
  preferredSide: Color; // Side used for SOLO_MI_LADO in EvE/HvH/Autoplay and fallback for BANDO_GANADOR
  volume: number; // 0..1
}

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  enabled: true,
  filter: VoiceTeamFilter.SOLO_MI_LADO,
  preferredSide: 'w',
  volume: 0.9,
};

export interface SearchTelemetry {
  depth: number;
  nodes: number;
  nps: number;
  scoreCp: number; // always from White's perspective
  isMate: boolean;
  mateIn: number | null; // positive = White mates, negative = Black mates
  pv: string[];
  elapsedMs: number;
  multiPvLines?: MultiPvLine[];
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

export interface SavedGameMove {
  san: string;
  uci: string;
  fenAfter: string;
  pieceCode: number;
  isCheck: boolean;
  isCheckmate: boolean;
  from: number;
  to: number;
  promotion?: number;
  isCastle?: boolean;
  isEnPassant?: boolean;
  isDoubleStep?: boolean;
  captured: number;
}

export interface SavedGameRecord {
  id: string;
  title: string;
  variant: BoardVariant;
  mode: GameMode;
  whiteName: string;
  blackName: string;
  resultLabel: string;
  winner: Color | null;
  rules: RuleOptions;
  createdAt: number;
  moves: SavedGameMove[];
}


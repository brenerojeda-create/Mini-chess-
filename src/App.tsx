import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Flag,
  Handshake,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Pause,
  Play,
  RotateCw,
  Save,
  SkipForward,
  SlidersHorizontal,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { pieceVoice, shouldPlayVoice, VoiceSubtitleEvent } from './audio/pieceVoices';
import { rhythmAudio } from './audio/rhythmAudio';
import { evaluatePosition, searchBestMove, SearchOutput } from './chess/ai';
import {
  createJumboInitialPosition,
  evaluateJumboPosition,
  generateJumboLegalMoves,
  getJumboMaterialSummary,
  hasJumboSufficientMaterial,
  isJumboInCheck,
  isJumboInsufficientMaterial,
  JUMBO_INITIAL_FEN,
  jumboCoordToSq,
  jumboMoveToSan,
  jumboMoveToUci,
  jumboPositionKey,
  jumboPositionToFen,
  makeJumboMove,
  searchJumboBestMove,
} from './chess/jumbo';
import {
  checkFairyStockfishAvailable,
  checkJumboEngineAvailable,
  clearFairyStockfishHash,
  clearJumboEngineHash,
  resetFairyStockfish,
  resetJumboEngine,
  searchWithFairyStockfish,
  searchWithJumboEngine,
  stopFairyStockfish,
  stopJumboEngine,
} from './chess/nativeEngine';
import {
  coordToSquare,
  createInitialPosition,
  generateLegalMoves,
  getMaterialSummary,
  hasSufficientMatingMaterial,
  INITIAL_FEN,
  isInCheck,
  isInsufficientMaterial,
  makeMove,
  moveToSan,
  moveToUci,
  oppositeColor,
  positionKey,
  positionToFen,
} from './chess/rules';
import {
  AppearanceSettings,
  AudioSettings,
  BOARD_THEMES,
  BoardVariant,
  Color,
  DEFAULT_APPEARANCE,
  DEFAULT_FAIRY_UCI_CONFIG,
  DEFAULT_RULES,
  DEFAULT_VOICE_SETTINGS,
  ENGINE_LEVELS,
  EngineBackend,
  EngineLevelId,
  FairyUciConfig,
  GameMode,
  GameStatus,
  HistoryEntry,
  Move,
  PIECE_SETS,
  PLAY_STYLES,
  PlayStyleId,
  Position,
  RuleOptions,
  SavedGameRecord,
  ScoreboardStats,
  SearchTelemetry,
  TIME_PRESETS,
  TimeControlConfig,
  VoiceSettings,
} from './chess/types';
import { ChessBoard } from './components/ChessBoard';
import { ControlPanel, PanelTab } from './components/ControlPanel';
import { OexGuideView } from './components/OexGuideView';
import { PlayerBar } from './components/PlayerBar';
import { RulesView } from './components/RulesView';

type AppView = 'board' | 'rules' | 'oex';

const STORAGE_KEY_PREFS = 'gardner_5x5_prefs_v1';
const STORAGE_KEY_SCORE = 'gardner_5x5_score_v1';
const STORAGE_KEY_GAMES = 'gardner_saved_games_v1';

function loadSavedGames(): SavedGameRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_GAMES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Filter out legacy 18x18 games whose square indices (0..323) don't match 16x16 (0..255)
    return parsed.filter((g) => g && (g.variant === 'mini5' || g.variant === 'jumbo16'));
  } catch {
    return [];
  }
}

function parseUciToSquares(
  uci: string | undefined,
  variant: BoardVariant,
): { from: number; to: number } | null {
  if (!uci || uci.length < 4) return null;
  const clean = uci.trim().toLowerCase();
  const match = clean.match(/^([a-p][0-9]{1,2})([a-p][0-9]{1,2})/);
  if (!match) return null;
  const from = variant === 'jumbo16' ? jumboCoordToSq(match[1]) : coordToSquare(match[1]);
  const to = variant === 'jumbo16' ? jumboCoordToSq(match[2]) : coordToSquare(match[2]);
  if (from < 0 || to < 0 || from === to) return null;
  return { from, to };
}

interface SavedPrefs {
  variant: BoardVariant;
  mode: GameMode;
  humanColor: Color;
  whiteLevel: EngineLevelId;
  blackLevel: EngineLevelId;
  whiteBackend: EngineBackend;
  blackBackend: EngineBackend;
  playStyle: PlayStyleId;
  fairyUci: FairyUciConfig;
  appearance: AppearanceSettings;
  engineDelayMs: number;
  timeControl: TimeControlConfig;
  customMin: number;
  customSec: number;
  customInc: number;
  rules: RuleOptions;
  audioSettings: AudioSettings;
  voiceSettings: VoiceSettings;
}

const DEFAULT_PREFS: SavedPrefs = {
  variant: 'mini5',
  mode: 'human_vs_engine',
  humanColor: 'w',
  whiteLevel: 'maestro',
  blackLevel: 'tactico',
  whiteBackend: 'auto',
  blackBackend: 'auto',
  playStyle: 'equilibrado',
  fairyUci: DEFAULT_FAIRY_UCI_CONFIG,
  appearance: DEFAULT_APPEARANCE,
  engineDelayMs: 650,
  timeControl: TIME_PRESETS[2], // Blitz 3+2
  customMin: 3,
  customSec: 0,
  customInc: 2,
  rules: DEFAULT_RULES,
  audioSettings: {
    sfxEnabled: true,
    rhythmStyle: 'ambient',
    bpm: 74,
    volume: 0.5,
  },
  voiceSettings: DEFAULT_VOICE_SETTINGS,
};

const DEFAULT_SCORE: ScoreboardStats = {
  whiteWins: 0,
  blackWins: 0,
  draws: 0,
  totalGames: 0,
};

function loadPrefs(): SavedPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PREFS);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<SavedPrefs>;
    const mergedFairy: FairyUciConfig = {
      ...DEFAULT_FAIRY_UCI_CONFIG,
      ...(parsed.fairyUci || {}),
    };
    mergedFairy.hashMb = Math.min(512, Math.max(16, mergedFairy.hashMb || 128));
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      variant:
        (parsed.variant as string) === 'jumbo16' || (parsed.variant as string) === 'jumbo18'
          ? 'jumbo16'
          : 'mini5',
      rules: { ...DEFAULT_RULES, ...(parsed.rules || {}) },
      fairyUci: mergedFairy,
      appearance: { ...DEFAULT_APPEARANCE, ...(parsed.appearance || {}) },
      audioSettings: { ...DEFAULT_PREFS.audioSettings, ...(parsed.audioSettings || {}) },
      voiceSettings: { ...DEFAULT_VOICE_SETTINGS, ...(parsed.voiceSettings || {}) },
      timeControl: parsed.timeControl || DEFAULT_PREFS.timeControl,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function loadScore(): ScoreboardStats {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SCORE);
    if (!raw) return DEFAULT_SCORE;
    return { ...DEFAULT_SCORE, ...(JSON.parse(raw) as Partial<ScoreboardStats>) };
  } catch {
    return DEFAULT_SCORE;
  }
}

function getLevelConfig(id: EngineLevelId) {
  return ENGINE_LEVELS.find((l) => l.id === id) || ENGINE_LEVELS[1];
}

function isTerminalStatus(status: GameStatus): boolean {
  return status !== 'idle' && status !== 'playing' && status !== 'paused';
}

export default function App() {
  const initialPrefs = useMemo(() => loadPrefs(), []);
  const [view, setView] = useState<AppView>('board');
  const [panelTab, setPanelTab] = useState<PanelTab>('setup');

  // Persisted settings
  const [variant, setVariant] = useState<BoardVariant>(initialPrefs.variant);
  const [mode, setMode] = useState<GameMode>(initialPrefs.mode);
  const [humanColor, setHumanColor] = useState<Color>(initialPrefs.humanColor);
  const [whiteLevel, setWhiteLevel] = useState<EngineLevelId>(initialPrefs.whiteLevel);
  const [blackLevel, setBlackLevel] = useState<EngineLevelId>(initialPrefs.blackLevel);
  const [whiteBackend, setWhiteBackend] = useState<EngineBackend>(initialPrefs.whiteBackend);
  const [blackBackend, setBlackBackend] = useState<EngineBackend>(initialPrefs.blackBackend);
  const [playStyle, setPlayStyle] = useState<PlayStyleId>(initialPrefs.playStyle);
  const [fairyUci, setFairyUci] = useState<FairyUciConfig>(initialPrefs.fairyUci);
  const [appearance, setAppearance] = useState<AppearanceSettings>(initialPrefs.appearance);
  const [fairyAvailable, setFairyAvailable] = useState<boolean>(false);
  const [jumboAvailable, setJumboAvailable] = useState<boolean>(false);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [savedGames, setSavedGames] = useState<SavedGameRecord[]>(() => loadSavedGames());
  const [autoplaySpeedSec, setAutoplaySpeedSec] = useState<number>(1.7);
  const [isAutoplaying, setIsAutoplaying] = useState<boolean>(false);
  const [replayNotice, setReplayNotice] = useState<string | null>(null);
  const [engineDelayMs, setEngineDelayMs] = useState<number>(initialPrefs.engineDelayMs);
  const [timeControl, setTimeControl] = useState<TimeControlConfig>(initialPrefs.timeControl);
  const [customMin, setCustomMin] = useState<number>(initialPrefs.customMin);
  const [customSec, setCustomSec] = useState<number>(initialPrefs.customSec);
  const [customInc, setCustomInc] = useState<number>(initialPrefs.customInc);
  const [rules, setRules] = useState<RuleOptions>(initialPrefs.rules);
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(initialPrefs.audioSettings);
  const [voiceSettings, setVoiceSettings] = useState<VoiceSettings>(initialPrefs.voiceSettings);
  const [voiceSubtitle, setVoiceSubtitle] = useState<VoiceSubtitleEvent | null>(null);
  const [scoreboard, setScoreboard] = useState<ScoreboardStats>(() => loadScore());

  // Game state
  const [position, setPosition] = useState<Position>(() =>
    initialPrefs.variant === 'jumbo16'
      ? createJumboInitialPosition(initialPrefs.rules)
      : createInitialPosition(initialPrefs.rules),
  );
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [repetitionCounts, setRepetitionCounts] = useState<Record<string, number>>(() => {
    const init =
      initialPrefs.variant === 'jumbo16'
        ? createJumboInitialPosition(initialPrefs.rules)
        : createInitialPosition(initialPrefs.rules);
    const key = initialPrefs.variant === 'jumbo16' ? jumboPositionKey(init) : positionKey(init);
    return { [key]: 1 };
  });
  const [status, setStatus] = useState<GameStatus>('playing');
  const [winner, setWinner] = useState<Color | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [flipped, setFlipped] = useState<boolean>(initialPrefs.mode === 'human_vs_engine' && initialPrefs.humanColor === 'b');
  const [selectedSquare, setSelectedSquare] = useState<number | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<Move[] | null>(null);
  const [viewIndex, setViewIndex] = useState<number>(-1); // -1 = live board
  const [isThinking, setIsThinking] = useState<boolean>(false);
  const [telemetry, setTelemetry] = useState<SearchTelemetry | null>(null);
  const [evalCp, setEvalCp] = useState<number>(0);
  const [isMateEval, setIsMateEval] = useState<boolean>(false);
  const [mateInEval, setMateInEval] = useState<number | null>(null);
  const [drawNotice, setDrawNotice] = useState<string | null>(null);
  const pauseAfterStepRef = useRef<boolean>(false);

  // Clocks (ms)
  const initialMs = timeControl.enabled ? timeControl.baseSeconds * 1000 : 0;
  const [whiteTimeMs, setWhiteTimeMs] = useState<number>(initialMs);
  const [blackTimeMs, setBlackTimeMs] = useState<number>(initialMs);
  const lastTickRef = useRef<number | null>(null);
  const lastLowSecRef = useRef<number>(-1);

  // Worker refs
  const workerRef = useRef<Worker | null>(null);
  const jumboWorkerRef = useRef<Worker | null>(null);
  const searchReqIdRef = useRef<number>(0);
  const engineTimerRef = useRef<number | null>(null);
  const scoredGameRef = useRef<boolean>(false);
  const gameIdRef = useRef<number>(1);
  const activeSearchGameIdRef = useRef<number>(0);
  const isReplayRef = useRef<boolean>(false);
  const subtitleTimerRef = useRef<number | null>(null);

  // Keep fresh refs for worker callback
  const stateRef = useRef({
    variant,
    position,
    history,
    repetitionCounts,
    rules,
    status,
    mode,
    humanColor,
    whiteLevel,
    blackLevel,
    whiteBackend,
    blackBackend,
    playStyle,
    fairyUci,
    fairyAvailable,
    jumboAvailable,
    timeControl,
    whiteTimeMs,
    blackTimeMs,
    engineDelayMs,
    voiceSettings,
    winner,
  });

  stateRef.current = {
    variant,
    position,
    history,
    repetitionCounts,
    rules,
    status,
    mode,
    humanColor,
    whiteLevel,
    blackLevel,
    whiteBackend,
    blackBackend,
    playStyle,
    fairyUci,
    fairyAvailable,
    jumboAvailable,
    timeControl,
    whiteTimeMs,
    blackTimeMs,
    engineDelayMs,
    voiceSettings,
    winner,
  };

  // Pick a random different board theme & piece set combo
  const randomizeAppearance = useCallback(() => {
    setAppearance((prev) => {
      const combos: Array<{ boardTheme: AppearanceSettings['boardTheme']; pieceSet: AppearanceSettings['pieceSet'] }> = [];
      for (const b of BOARD_THEMES) {
        for (const p of PIECE_SETS) {
          if (b.id !== prev.boardTheme || p.id !== prev.pieceSet) {
            combos.push({ boardTheme: b.id, pieceSet: p.id });
          }
        }
      }
      const chosen = combos[Math.floor(Math.random() * combos.length)];
      return chosen ? { ...prev, ...chosen } : prev;
    });
  }, []);

  // Automatic random rotation timer (default 5 minutes when enabled)
  useEffect(() => {
    if (!appearance.autoRotate) return;
    const intervalMs = Math.max(1, appearance.rotateIntervalMinutes) * 60 * 1000;
    const id = window.setInterval(() => {
      randomizeAppearance();
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [appearance.autoRotate, appearance.rotateIntervalMinutes, randomizeAppearance]);

  // Detect native Fairy-Stockfish (5x5) & JumboEngine (18x18) plugins inside Android APK
  useEffect(() => {
    let mounted = true;
    checkFairyStockfishAvailable().then((ok) => {
      if (mounted) setFairyAvailable(ok);
    });
    checkJumboEngineAvailable().then((ok) => {
      if (mounted) setJumboAvailable(ok);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Persist saved games
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_GAMES, JSON.stringify(savedGames.slice(0, 50)));
    } catch {
      // ignore storage errors
    }
  }, [savedGames]);

  // Listen to browser fullscreen changes
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) setIsFullscreen(false);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const next = !isFullscreen;
    setIsFullscreen(next);
    try {
      if (next && document.documentElement.requestFullscreen && !document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else if (!next && document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    } catch {
      // fallback to CSS maximized layout
    }
  }, [isFullscreen]);

  // Unlock Web Audio on first touch/click anywhere (critical for Android WebView)
  useEffect(() => {
    const unlockOnce = () => {
      rhythmAudio.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce);
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
  }, []);

  // Sync piece voice mute state & subtitle listener
  useEffect(() => {
    pieceVoice.setMuted(!voiceSettings.enabled);
    if (!voiceSettings.enabled) {
      setVoiceSubtitle(null);
    }
  }, [voiceSettings.enabled]);

  useEffect(() => {
    pieceVoice.setSubtitleListener((evt) => {
      setVoiceSubtitle(evt);
      if (subtitleTimerRef.current !== null) {
        window.clearTimeout(subtitleTimerRef.current);
      }
      subtitleTimerRef.current = window.setTimeout(() => {
        setVoiceSubtitle(null);
      }, 2200);
    });
    return () => {
      pieceVoice.setSubtitleListener(null);
      if (subtitleTimerRef.current !== null) {
        window.clearTimeout(subtitleTimerRef.current);
      }
    };
  }, []);

  // Play tactile SFX & epic piece voice on each Autoplay step
  useEffect(() => {
    if (!isAutoplaying || viewIndex < 0 || viewIndex >= history.length) return;
    const entry = history[viewIndex];
    if (entry.isCheck) rhythmAudio.play('check');
    else if (entry.move.promotion) rhythmAudio.play('promote');
    else if (entry.move.isCastle) rhythmAudio.play('castle');
    else if (entry.move.captured !== 0) rhythmAudio.play('capture');
    else rhythmAudio.play('move');

    const cur = stateRef.current;
    const moveColor: Color = entry.pieceCode > 0 ? 'w' : 'b';
    if (
      shouldPlayVoice({
        enabled: cur.voiceSettings.enabled,
        filter: cur.voiceSettings.filter,
        moveColor,
        mode: cur.mode,
        humanColor: cur.humanColor,
        preferredSide: cur.voiceSettings.preferredSide,
        isReplay: isReplayRef.current || cur.status !== 'playing',
        winningSide: cur.winner,
      })
    ) {
      pieceVoice.speakMove({
        pieceCode: entry.pieceCode,
        isCheck: entry.isCheck,
        isCheckmate: entry.isCheckmate,
        captured: entry.move.captured,
        volume: cur.voiceSettings.volume,
      });
    }
  }, [isAutoplaying, viewIndex, history]);

  // Autoplay saved/reviewed game moves at configurable interval (default 1.7s)
  useEffect(() => {
    if (!isAutoplaying || history.length === 0) return;
    const intervalMs = Math.max(400, Math.round(autoplaySpeedSec * 1000));
    const timer = window.setInterval(() => {
      setViewIndex((prev) => {
        if (prev === -1) return 0;
        if (prev >= history.length - 1) {
          setIsAutoplaying(false);
          return history.length - 1;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isAutoplaying, autoplaySpeedSec, history.length]);

  // Persist prefs
  useEffect(() => {
    try {
      const toSave: SavedPrefs = {
        variant,
        mode,
        humanColor,
        whiteLevel,
        blackLevel,
        whiteBackend,
        blackBackend,
        playStyle,
        fairyUci,
        appearance,
        engineDelayMs,
        timeControl,
        customMin,
        customSec,
        customInc,
        rules,
        audioSettings,
        voiceSettings,
      };
      localStorage.setItem(STORAGE_KEY_PREFS, JSON.stringify(toSave));
    } catch {
      // ignore storage errors
    }
  }, [
    variant,
    mode,
    humanColor,
    whiteLevel,
    blackLevel,
    whiteBackend,
    blackBackend,
    playStyle,
    fairyUci,
    appearance,
    engineDelayMs,
    timeControl,
    customMin,
    customSec,
    customInc,
    rules,
    audioSettings,
    voiceSettings,
  ]);

  // Persist scoreboard
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_SCORE, JSON.stringify(scoreboard));
    } catch {
      // ignore
    }
  }, [scoreboard]);

  // Record finished game in scoreboard & saved games history once
  const finalizeGame = useCallback((nextStatus: GameStatus, nextWinner: Color | null, msg: string) => {
    setStatus(nextStatus);
    setWinner(nextWinner);
    setStatusMessage(msg);
    setIsThinking(false);
    setPendingPromotion(null);
    setSelectedSquare(null);
    lastTickRef.current = null;

    if (engineTimerRef.current !== null) {
      window.clearTimeout(engineTimerRef.current);
      engineTimerRef.current = null;
    }
    stopFairyStockfish();
    stopJumboEngine();

    if (!scoredGameRef.current) {
      scoredGameRef.current = true;
      setScoreboard((prev) => ({
        whiteWins: prev.whiteWins + (nextWinner === 'w' ? 1 : 0),
        blackWins: prev.blackWins + (nextWinner === 'b' ? 1 : 0),
        draws: prev.draws + (nextWinner === null ? 1 : 0),
        totalGames: prev.totalGames + 1,
      }));
      const cur = stateRef.current;
      if (cur.history.length > 0) {
        const wLabel = cur.mode === 'human_vs_engine' && cur.humanColor === 'w' ? 'Jugador' : `Motor ${getLevelConfig(cur.whiteLevel).name}`;
        const bLabel = cur.mode === 'human_vs_engine' && cur.humanColor === 'b' ? 'Jugador' : `Motor ${getLevelConfig(cur.blackLevel).name}`;
        const rec: SavedGameRecord = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          title: `${cur.variant === 'jumbo16' ? 'Jumbo 16×16' : 'Mini 5×5'}`,
          variant: cur.variant,
          mode: cur.mode,
          whiteName: cur.mode === 'human_vs_human' ? 'Blancas' : wLabel,
          blackName: cur.mode === 'human_vs_human' ? 'Negras' : bLabel,
          resultLabel: msg,
          winner: nextWinner,
          rules: cur.rules,
          createdAt: Date.now(),
          moves: cur.history.map((h) => ({
            san: h.san,
            uci: h.uci,
            fenAfter: h.fenAfter,
            pieceCode: h.pieceCode,
            isCheck: h.isCheck,
            isCheckmate: h.isCheckmate,
            from: h.move.from,
            to: h.move.to,
            promotion: h.move.promotion,
            isCastle: h.move.isCastle,
            isEnPassant: h.move.isEnPassant,
            isDoubleStep: h.move.isDoubleStep,
            captured: h.move.captured,
          })),
        };
        setSavedGames((prev) => [rec, ...prev].slice(0, 50));
      }
    }

    if (nextWinner) {
      rhythmAudio.play('gameover');
    } else {
      rhythmAudio.play('draw');
    }
  }, []);

  // Configure rhythmic audio engine
  useEffect(() => {
    const activeTurnTime = position.turn === 'w' ? whiteTimeMs : blackTimeMs;
    const isUrgent =
      timeControl.enabled && status === 'playing' && history.length > 0 && activeTurnTime < 15000;
    const grooveRunning = status === 'playing' && view === 'board';
    rhythmAudio.configure(audioSettings, grooveRunning, isUrgent);
    return () => {
      if (status !== 'playing') {
        rhythmAudio.stopLoop();
      }
    };
  }, [audioSettings, status, view, timeControl.enabled, position.turn, whiteTimeMs, blackTimeMs, history.length]);

  useEffect(() => {
    return () => {
      rhythmAudio.stopLoop();
      pieceVoice.stop();
      workerRef.current?.terminate();
      jumboWorkerRef.current?.terminate();
      if (engineTimerRef.current !== null) window.clearTimeout(engineTimerRef.current);
      if (subtitleTimerRef.current !== null) window.clearTimeout(subtitleTimerRef.current);
    };
  }, []);

  // Execute a legal move on live position
  const commitMove = useCallback(
    (move: Move, elapsedThinkMs?: number, evalFromEngine?: number) => {
      const cur = stateRef.current;
      if (cur.status !== 'playing') return;
      const isJumbo = cur.variant === 'jumbo16';

      const legal = isJumbo
        ? generateJumboLegalMoves(cur.position, cur.rules)
        : generateLegalMoves(cur.position, cur.rules);
      const exactMove = legal.find(
        (m) =>
          m.from === move.from &&
          m.to === move.to &&
          (m.promotion ?? 0) === (move.promotion ?? 0),
      );
      if (!exactMove) return;

      const { san, isCheck, isCheckmate } = isJumbo
        ? jumboMoveToSan(cur.position, exactMove, legal, cur.rules)
        : moveToSan(cur.position, exactMove, legal, cur.rules);
      const nextPos = isJumbo
        ? makeJumboMove(cur.position, exactMove, cur.rules)
        : makeMove(cur.position, exactMove, cur.rules);
      const fenAfter = isJumbo ? jumboPositionToFen(nextPos) : positionToFen(nextPos);
      const keyAfter = isJumbo ? jumboPositionKey(nextPos) : positionKey(nextPos);

      const newRepCounts = {
        ...cur.repetitionCounts,
        [keyAfter]: (cur.repetitionCounts[keyAfter] || 0) + 1,
      };

      const entry: HistoryEntry = {
        move: exactMove,
        san,
        uci: isJumbo ? jumboMoveToUci(exactMove) : moveToUci(exactMove),
        pieceCode: exactMove.piece,
        isCheck,
        isCheckmate,
        fenAfter,
        positionKeyAfter: keyAfter,
        positionAfter: nextPos,
        evalAfter: evalFromEngine,
        timeSpentMs: elapsedThinkMs,
      };

      // Add Fischer increment to the player who just moved
      if (cur.timeControl.enabled && cur.timeControl.incrementSeconds > 0) {
        const incMs = cur.timeControl.incrementSeconds * 1000;
        if (cur.position.turn === 'w') {
          setWhiteTimeMs((t) => t + incMs);
        } else {
          setBlackTimeMs((t) => t + incMs);
        }
      }

      setPosition(nextPos);
      setHistory((prev) => [...prev, entry]);
      setRepetitionCounts(newRepCounts);
      setSelectedSquare(null);
      setPendingPromotion(null);
      setViewIndex(-1);
      setDrawNotice(null);
      lastTickRef.current = performance.now();
      lastLowSecRef.current = -1;

      if (evalFromEngine !== undefined) {
        setEvalCp(evalFromEngine);
      } else {
        const staticEval = isJumbo ? evaluateJumboPosition(nextPos) : evaluatePosition(nextPos);
        setEvalCp(nextPos.turn === 'w' ? staticEval : -staticEval);
        setIsMateEval(false);
        setMateInEval(null);
      }

      // Check game termination
      const nextLegal = isJumbo
        ? generateJumboLegalMoves(nextPos, cur.rules)
        : generateLegalMoves(nextPos, cur.rules);
      // Play sound effect & epic piece voice
      const speakCurrentMove = (winningSideOverride: Color | null) => {
        const moveColor: Color = exactMove.piece > 0 ? 'w' : 'b';
        if (
          shouldPlayVoice({
            enabled: cur.voiceSettings.enabled,
            filter: cur.voiceSettings.filter,
            moveColor,
            mode: cur.mode,
            humanColor: cur.humanColor,
            preferredSide: cur.voiceSettings.preferredSide,
            isReplay: false,
            winningSide: winningSideOverride,
          })
        ) {
          pieceVoice.speakMove({
            pieceCode: exactMove.piece,
            isCheck,
            isCheckmate,
            captured: exactMove.captured,
            volume: cur.voiceSettings.volume,
          });
        }
      };

      if (isCheckmate) {
        const winColor = cur.position.turn;
        const winLabel = winColor === 'w' ? 'Blancas' : 'Negras';
        rhythmAudio.play('check');
        speakCurrentMove(winColor);
        finalizeGame(
          'checkmate',
          winColor,
          isJumbo
            ? `¡2 reyes derrotados! · Ganan ${winLabel}`
            : `Jaque mate · Ganan ${winLabel}`,
        );
        return;
      }

      if (nextLegal.length === 0) {
        speakCurrentMove(null);
        finalizeGame('stalemate', null, 'Tablas por ahogado');
        return;
      }

      if (
        isJumbo
          ? isJumboInsufficientMaterial(nextPos.board)
          : isInsufficientMaterial(nextPos.board)
      ) {
        speakCurrentMove(null);
        finalizeGame('draw_insufficient', null, 'Tablas por material insuficiente');
        return;
      }

      if ((newRepCounts[keyAfter] || 0) >= 3 && (!isJumbo || nextPos.fullMoveNumber >= 50)) {
        speakCurrentMove(null);
        finalizeGame('draw_repetition', null, 'Tablas por triple repetición');
        return;
      }

      if (nextPos.halfMoveClock >= 100) {
        speakCurrentMove(null);
        finalizeGame('draw_fifty', null, 'Tablas por la regla de las 50 jugadas');
        return;
      }

      if (isJumbo && Math.abs(exactMove.captured) === 6) {
        setDrawNotice('¡1 rey capturado! Aún queda 1 rey en pie — la partida continúa.');
      }
      if (isCheck) {
        rhythmAudio.play('check');
      } else if (exactMove.promotion) {
        rhythmAudio.play('promote');
      } else if (exactMove.isCastle) {
        rhythmAudio.play('castle');
      } else if (exactMove.captured !== 0) {
        rhythmAudio.play('capture');
      } else {
        rhythmAudio.play('move');
      }
      speakCurrentMove(null);
    },
    [finalizeGame],
  );

  // Initialize Web Workers (5x5 Gardner and 18x18 Jumbo)
  useEffect(() => {
    const handleWorkerMessage = (event: MessageEvent<{ requestId: number; result: SearchOutput }>) => {
      const { requestId, result } = event.data;
      if (requestId !== searchReqIdRef.current) return;
      if (activeSearchGameIdRef.current !== gameIdRef.current) return;
      const stepping = pauseAfterStepRef.current;
      if (stateRef.current.status !== 'playing' && !stepping) return;

      setIsThinking(false);
      setTelemetry({
        depth: result.depth,
        nodes: result.nodes,
        nps: result.nps,
        scoreCp: result.scoreCp,
        isMate: result.isMate,
        mateIn: result.mateIn,
        pv: result.pv,
        elapsedMs: result.elapsedMs,
      });
      setIsMateEval(result.isMate);
      setMateInEval(result.mateIn);

      if (result.bestMove) {
        commitMove(result.bestMove, result.elapsedMs, result.scoreCp);
        if (stepping) {
          pauseAfterStepRef.current = false;
          setStatus((cur) => (cur === 'playing' ? 'paused' : cur));
        }
      }
    };

    try {
      const worker = new Worker(new URL('./chess/engineWorker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = handleWorkerMessage;
      workerRef.current = worker;
    } catch {
      workerRef.current = null;
    }

    try {
      const jWorker = new Worker(new URL('./chess/jumboWorker.ts', import.meta.url), {
        type: 'module',
      });
      jWorker.onmessage = handleWorkerMessage;
      jumboWorkerRef.current = jWorker;
    } catch {
      jumboWorkerRef.current = null;
    }

    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
      jumboWorkerRef.current?.terminate();
      jumboWorkerRef.current = null;
    };
  }, [commitMove]);

  // Helper to determine if current turn belongs to an engine
  const isEngineTurn = useCallback(
    (turn: Color) => {
      if (mode === 'engine_vs_engine') return true;
      if (mode === 'human_vs_engine') return turn !== humanColor;
      return false;
    },
    [mode, humanColor],
  );

  // Trigger engine move when appropriate
  useEffect(() => {
    if (engineTimerRef.current !== null) {
      window.clearTimeout(engineTimerRef.current);
      engineTimerRef.current = null;
    }

    if (viewIndex !== -1) return;
    if (status !== 'playing') return;
    if (pauseAfterStepRef.current) return;
    if (!isEngineTurn(position.turn)) return;

    const currentGameId = gameIdRef.current;
    const delay = mode === 'engine_vs_engine' ? engineDelayMs : history.length === 0 ? 350 : 280;

    engineTimerRef.current = window.setTimeout(() => {
      const cur = stateRef.current;
      if (cur.status !== 'playing' || gameIdRef.current !== currentGameId) return;

      const levelId = cur.position.turn === 'w' ? cur.whiteLevel : cur.blackLevel;
      const level = getLevelConfig(levelId);

      // Compute dynamic time budget from clock if enabled
      let budgetMs = level.maxTimeMs;
      if (cur.timeControl.enabled) {
        const remaining = cur.position.turn === 'w' ? cur.whiteTimeMs : cur.blackTimeMs;
        const inc = cur.timeControl.incrementSeconds * 1000;
        const dynamicBudget = Math.max(120, remaining / 14 + inc * 0.7);
        budgetMs = Math.min(level.maxTimeMs, dynamicBudget);
      }

      const reqId = ++searchReqIdRef.current;
      activeSearchGameIdRef.current = currentGameId;
      setIsThinking(true);

      const isJumbo = cur.variant === 'jumbo16';
      const selectedBackend = cur.position.turn === 'w' ? cur.whiteBackend : cur.blackBackend;
      // Fairy-Stockfish bitboards cap at 12x10, so Jumbo 16x16 always uses the dedicated 16x16 engine
      const shouldUseFairy =
        !isJumbo &&
        cur.fairyAvailable &&
        (selectedBackend === 'auto' || selectedBackend === 'fairy');
      const styleCfg = PLAY_STYLES.find((s) => s.id === cur.playStyle) || PLAY_STYLES[0];

      const runFallbackWorker = () => {
        const targetWorker = isJumbo ? jumboWorkerRef.current : workerRef.current;
        if (targetWorker) {
          targetWorker.postMessage({
            requestId: reqId,
            board: Array.from(cur.position.board),
            turn: cur.position.turn,
            castling: cur.position.castling,
            epSquare: cur.position.epSquare,
            halfMoveClock: cur.position.halfMoveClock,
            fullMoveNumber: cur.position.fullMoveNumber,
            rules: cur.rules,
            level,
            playStyle: styleCfg,
            repetitionCounts: cur.repetitionCounts,
            timeBudgetMs: budgetMs,
          });
        } else {
          const result = isJumbo
            ? searchJumboBestMove(
                cur.position,
                cur.rules,
                level,
                cur.repetitionCounts,
                budgetMs,
                styleCfg,
              )
            : searchBestMove(
                cur.position,
                cur.rules,
                level,
                cur.repetitionCounts,
                budgetMs,
                styleCfg,
              );
          if (reqId === searchReqIdRef.current && currentGameId === gameIdRef.current) {
            setIsThinking(false);
            setTelemetry({
              depth: result.depth,
              nodes: result.nodes,
              nps: result.nps,
              scoreCp: result.scoreCp,
              isMate: result.isMate,
              mateIn: result.mateIn,
              pv: result.pv,
              elapsedMs: result.elapsedMs,
            });
            setIsMateEval(result.isMate);
            setMateInEval(result.mateIn);
            if (result.bestMove) commitMove(result.bestMove, result.elapsedMs, result.scoreCp);
          }
        }
      };

      if (shouldUseFairy) {
        searchWithFairyStockfish(cur.position, cur.rules, level, budgetMs, cur.fairyUci)
          .then((result) => {
            if (reqId !== searchReqIdRef.current || currentGameId !== gameIdRef.current) return;
            if (!result || !result.bestMove) {
              runFallbackWorker();
              return;
            }
            setIsThinking(false);
            setTelemetry({
              depth: result.depth,
              nodes: result.nodes,
              nps: result.nps,
              scoreCp: result.scoreCp,
              isMate: result.isMate,
              mateIn: result.mateIn,
              pv: result.pv,
              multiPvLines: result.multiPvLines,
              elapsedMs: result.elapsedMs,
            });
            setIsMateEval(result.isMate);
            setMateInEval(result.mateIn);
            commitMove(result.bestMove, result.elapsedMs, result.scoreCp);
          })
          .catch(() => {
            if (reqId === searchReqIdRef.current && currentGameId === gameIdRef.current) {
              runFallbackWorker();
            }
          });
      } else if (isJumbo && cur.jumboAvailable) {
        searchWithJumboEngine(cur.position, cur.rules, level, budgetMs, cur.fairyUci)
          .then((result) => {
            if (reqId !== searchReqIdRef.current || currentGameId !== gameIdRef.current) return;
            if (!result || !result.bestMove) {
              runFallbackWorker();
              return;
            }
            setIsThinking(false);
            setTelemetry({
              depth: result.depth,
              nodes: result.nodes,
              nps: result.nps,
              scoreCp: result.scoreCp,
              isMate: result.isMate,
              mateIn: result.mateIn,
              pv: result.pv,
              elapsedMs: result.elapsedMs,
            });
            setIsMateEval(result.isMate);
            setMateInEval(result.mateIn);
            commitMove(result.bestMove, result.elapsedMs, result.scoreCp);
          })
          .catch(() => {
            if (reqId === searchReqIdRef.current && currentGameId === gameIdRef.current) {
              runFallbackWorker();
            }
          });
      } else {
        runFallbackWorker();
      }
    }, delay);

    return () => {
      if (engineTimerRef.current !== null) {
        window.clearTimeout(engineTimerRef.current);
        engineTimerRef.current = null;
      }
    };
  }, [
    position,
    status,
    mode,
    humanColor,
    engineDelayMs,
    viewIndex,
    isEngineTurn,
    history.length,
    commitMove,
  ]);

  // Accurate clock loop
  useEffect(() => {
    if (!timeControl.enabled || status !== 'playing') {
      lastTickRef.current = null;
      return;
    }

    // Start clock immediately for Engine vs Engine; for human wait until first move is made
    const clockShouldRun = mode === 'engine_vs_engine' || history.length > 0;
    if (!clockShouldRun) {
      lastTickRef.current = null;
      return;
    }

    lastTickRef.current = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const prev = lastTickRef.current ?? now;
      const dt = Math.max(0, Math.min(500, now - prev));
      lastTickRef.current = now;

      const cur = stateRef.current;
      if (cur.status !== 'playing') return;

      if (cur.position.turn === 'w') {
        const next = Math.max(0, cur.whiteTimeMs - dt);
        setWhiteTimeMs(next);
        if (next < 10000 && next > 0) {
          const sec = Math.floor(next / 1000);
          if (sec !== lastLowSecRef.current) {
            lastLowSecRef.current = sec;
            rhythmAudio.play('tick');
          }
        }
        if (next <= 0) {
          const suff =
            cur.variant === 'jumbo16'
              ? hasJumboSufficientMaterial(cur.position.board, 'b')
              : hasSufficientMatingMaterial(cur.position.board, 'b');
          if (suff) {
            finalizeGame('timeout', 'b', 'Tiempo agotado · Ganan Negras');
          } else {
            finalizeGame('draw_insufficient', null, 'Tiempo agotado · Tablas por falta de material');
          }
        }
      } else {
        const next = Math.max(0, cur.blackTimeMs - dt);
        setBlackTimeMs(next);
        if (next < 10000 && next > 0) {
          const sec = Math.floor(next / 1000);
          if (sec !== lastLowSecRef.current) {
            lastLowSecRef.current = sec;
            rhythmAudio.play('tick');
          }
        }
        if (next <= 0) {
          const suff =
            cur.variant === 'jumbo16'
              ? hasJumboSufficientMaterial(cur.position.board, 'w')
              : hasSufficientMatingMaterial(cur.position.board, 'w');
          if (suff) {
            finalizeGame('timeout', 'w', 'Tiempo agotado · Ganan Blancas');
          } else {
            finalizeGame('draw_insufficient', null, 'Tiempo agotado · Tablas por falta de material');
          }
        }
      }
    }, 80);

    return () => window.clearInterval(id);
  }, [timeControl.enabled, status, mode, history.length, finalizeGame]);

  // Start a new game
  const startNewGame = useCallback(
    (override?: {
      variant?: BoardVariant;
      mode?: GameMode;
      humanColor?: Color;
      rules?: RuleOptions;
      timeControl?: TimeControlConfig;
    }) => {
      rhythmAudio.unlock();
      pieceVoice.stop();
      isReplayRef.current = false;
      setVoiceSubtitle(null);
      gameIdRef.current++;
      searchReqIdRef.current++;
      scoredGameRef.current = false;
      pauseAfterStepRef.current = false;

      if (engineTimerRef.current !== null) {
        window.clearTimeout(engineTimerRef.current);
        engineTimerRef.current = null;
      }
      resetFairyStockfish();
      resetJumboEngine();

      const nextVariant = override?.variant ?? variant;
      const nextMode = override?.mode ?? mode;
      const nextColor = override?.humanColor ?? humanColor;
      const nextRules = override?.rules ?? rules;
      const nextTc = override?.timeControl ?? timeControl;
      const isJumbo = nextVariant === 'jumbo16';

      const initPos = isJumbo
        ? createJumboInitialPosition(nextRules)
        : createInitialPosition(nextRules);
      const initKey = isJumbo ? jumboPositionKey(initPos) : positionKey(initPos);
      setPosition(initPos);
      setHistory([]);
      setRepetitionCounts({ [initKey]: 1 });
      setStatus('playing');
      setWinner(null);
      setStatusMessage('');
      setSelectedSquare(null);
      setPendingPromotion(null);
      setViewIndex(-1);
      setIsThinking(false);
      setTelemetry(null);
      setEvalCp(0);
      setIsMateEval(false);
      setMateInEval(null);
      setDrawNotice(null);

      const ms = nextTc.enabled ? nextTc.baseSeconds * 1000 : 0;
      setWhiteTimeMs(ms);
      setBlackTimeMs(ms);
      lastTickRef.current = null;
      lastLowSecRef.current = -1;

      if (nextMode === 'human_vs_engine') {
        setFlipped(nextColor === 'b');
      } else if (nextMode === 'human_vs_human') {
        setFlipped(false);
      }
      setView('board');
    },
    [variant, mode, humanColor, rules, timeControl],
  );

  // Manual step forward for Motor vs Motor when paused
  const handleStepEngine = () => {
    if (mode !== 'engine_vs_engine' || isTerminalStatus(status)) return;
    rhythmAudio.unlock();
    const cur = stateRef.current;
    const isJumbo = cur.variant === 'jumbo16';
    const levelId = cur.position.turn === 'w' ? cur.whiteLevel : cur.blackLevel;
    const level = getLevelConfig(levelId);
    const reqId = ++searchReqIdRef.current;
    activeSearchGameIdRef.current = gameIdRef.current;
    pauseAfterStepRef.current = true;
    setStatus('playing');
    setIsThinking(true);
    const selectedBackend = cur.position.turn === 'w' ? cur.whiteBackend : cur.blackBackend;
    const shouldUseFairy =
      !isJumbo &&
      cur.fairyAvailable &&
      (selectedBackend === 'auto' || selectedBackend === 'fairy');
    const styleCfg = PLAY_STYLES.find((s) => s.id === cur.playStyle) || PLAY_STYLES[0];

    const finishStep = (res: (SearchOutput & { multiPvLines?: SearchTelemetry['multiPvLines'] }) | null) => {
      if (reqId !== searchReqIdRef.current) return;
      setIsThinking(false);
      if (res && res.bestMove) {
        setTelemetry({
          depth: res.depth,
          nodes: res.nodes,
          nps: res.nps,
          scoreCp: res.scoreCp,
          isMate: res.isMate,
          mateIn: res.mateIn,
          pv: res.pv,
          multiPvLines: res.multiPvLines,
          elapsedMs: res.elapsedMs,
        });
        setIsMateEval(res.isMate);
        setMateInEval(res.mateIn);
        commitMove(res.bestMove, res.elapsedMs, res.scoreCp);
      }
      pauseAfterStepRef.current = false;
      setStatus((c) => (c === 'playing' ? 'paused' : c));
    };

    const targetWorker = isJumbo ? jumboWorkerRef.current : workerRef.current;

    if (shouldUseFairy) {
      searchWithFairyStockfish(
        cur.position,
        cur.rules,
        level,
        Math.min(level.maxTimeMs, 800),
        cur.fairyUci,
      )
        .then((res) => {
          if (res && res.bestMove) {
            if (res.multiPvLines) {
              setTelemetry((prev) => (prev ? { ...prev, multiPvLines: res.multiPvLines } : prev));
            }
            finishStep(res);
          } else {
            finishStep(searchBestMove(cur.position, cur.rules, level, cur.repetitionCounts, 450));
          }
        })
        .catch(() =>
          finishStep(searchBestMove(cur.position, cur.rules, level, cur.repetitionCounts, 450)),
        );
    } else if (isJumbo && cur.jumboAvailable) {
      searchWithJumboEngine(
        cur.position,
        cur.rules,
        level,
        Math.min(level.maxTimeMs, 800),
        cur.fairyUci,
      )
        .then((res) => {
          if (res && res.bestMove) {
            finishStep(res);
          } else {
            finishStep(searchJumboBestMove(cur.position, cur.rules, level, cur.repetitionCounts, 450, styleCfg));
          }
        })
        .catch(() =>
          finishStep(searchJumboBestMove(cur.position, cur.rules, level, cur.repetitionCounts, 450, styleCfg)),
        );
    } else if (targetWorker) {
      targetWorker.postMessage({
        requestId: reqId,
        board: Array.from(cur.position.board),
        turn: cur.position.turn,
        castling: cur.position.castling,
        epSquare: cur.position.epSquare,
        halfMoveClock: cur.position.halfMoveClock,
        fullMoveNumber: cur.position.fullMoveNumber,
        rules: cur.rules,
        level,
        playStyle: styleCfg,
        repetitionCounts: cur.repetitionCounts,
        timeBudgetMs: Math.min(level.maxTimeMs, 800),
      });
    } else {
      const res = isJumbo
        ? searchJumboBestMove(cur.position, cur.rules, level, cur.repetitionCounts, 450, styleCfg)
        : searchBestMove(cur.position, cur.rules, level, cur.repetitionCounts, 450, styleCfg);
      finishStep(res);
    }
  };

  // Undo last move (2 plies vs engine, 1 ply in 2-player)
  const handleUndo = () => {
    if (history.length === 0 || isThinking) return;
    if (isTerminalStatus(status)) return;
    const isJumbo = variant === 'jumbo16';
    const pliesToUndo = mode === 'human_vs_engine' && history.length >= 2 ? 2 : 1;
    const targetLen = Math.max(0, history.length - pliesToUndo);
    const nextHistory = history.slice(0, targetLen);
    const initPos = isJumbo ? createJumboInitialPosition(rules) : createInitialPosition(rules);
    const nextPos = targetLen === 0 ? initPos : nextHistory[targetLen - 1].positionAfter;

    const initKey = isJumbo ? jumboPositionKey(initPos) : positionKey(initPos);
    const rep: Record<string, number> = { [initKey]: 1 };
    for (const h of nextHistory) {
      rep[h.positionKeyAfter] = (rep[h.positionKeyAfter] || 0) + 1;
    }

    searchReqIdRef.current++;
    pieceVoice.stop();
    setVoiceSubtitle(null);
    stopFairyStockfish();
    stopJumboEngine();
    setHistory(nextHistory);
    setPosition(nextPos);
    setRepetitionCounts(rep);
    setSelectedSquare(null);
    setPendingPromotion(null);
    setViewIndex(-1);
    setDrawNotice(null);
    const stEval = isJumbo ? evaluateJumboPosition(nextPos) : evaluatePosition(nextPos);
    setEvalCp(nextPos.turn === 'w' ? stEval : -stEval);
  };

  const handleOfferDraw = () => {
    if (status !== 'playing') return;
    if (mode === 'human_vs_human') {
      finalizeGame('draw_agreement', null, 'Tablas por acuerdo');
      return;
    }
    if (mode === 'human_vs_engine') {
      const engineEval = humanColor === 'w' ? -evalCp : evalCp;
      if (history.length >= 8 && engineEval <= 45) {
        finalizeGame('draw_agreement', null, 'El motor acepta tablas');
      } else {
        setDrawNotice('El motor rechazó las tablas por ahora.');
        window.setTimeout(() => setDrawNotice(null), 2600);
      }
    }
  };

  const handleResign = () => {
    if (status !== 'playing' && status !== 'paused') return;
    if (mode === 'human_vs_engine') {
      const winColor = oppositeColor(humanColor);
      finalizeGame(
        'resigned',
        winColor,
        `Rendición · Ganan ${winColor === 'w' ? 'Blancas' : 'Negras'}`,
      );
    } else {
      const winColor = oppositeColor(position.turn);
      finalizeGame(
        'resigned',
        winColor,
        `Rendición · Ganan ${winColor === 'w' ? 'Blancas' : 'Negras'}`,
      );
    }
  };

  // Board interaction
  const liveLegalMoves = useMemo(
    () =>
      variant === 'jumbo16'
        ? generateJumboLegalMoves(position, rules)
        : generateLegalMoves(position, rules),
    [variant, position, rules],
  );
  const isHumanTurn =
    status === 'playing' && viewIndex === -1 && !isEngineTurn(position.turn) && !isThinking;

  const handleSelectSquare = (sq: number) => {
    if (!isHumanTurn) return;
    rhythmAudio.unlock();
    const piece = position.board[sq];
    const isOwn = position.turn === 'w' ? piece > 0 : piece < 0;
    if (isOwn) {
      setSelectedSquare((prev) => (prev === sq ? null : sq));
    } else if (selectedSquare !== null) {
      handleTryMove(selectedSquare, sq);
    }
  };

  const handleTryMove = (from: number, to: number) => {
    if (!isHumanTurn) return;
    rhythmAudio.unlock();
    const matches = liveLegalMoves.filter((m) => m.from === from && m.to === to);
    if (matches.length === 0) {
      setSelectedSquare(null);
      return;
    }
    if (matches.length > 1 && matches[0].promotion !== undefined) {
      setPendingPromotion(matches);
      return;
    }
    commitMove(matches[0]);
  };

  // Keyboard navigation for reviewing moves
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (view !== 'board') return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      if (e.key === 'Escape') {
        setSelectedSquare(null);
        setPendingPromotion(null);
      } else if (e.key === 'ArrowLeft' && history.length > 0) {
        e.preventDefault();
        setViewIndex((prev) => {
          if (prev === -1) return Math.max(-1, history.length - 2);
          return Math.max(0, prev - 1);
        });
      } else if (e.key === 'ArrowRight' && history.length > 0) {
        e.preventDefault();
        setViewIndex((prev) => {
          if (prev === -1) return -1;
          if (prev >= history.length - 1) return -1;
          return prev + 1;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view, history.length]);

  // Displayed position (supports move history review)
  const displayedPosition =
    viewIndex >= 0 && viewIndex < history.length ? history[viewIndex].positionAfter : position;
  const displayedLastMove =
    viewIndex >= 0 && viewIndex < history.length
      ? history[viewIndex].move
      : history.length > 0
        ? history[history.length - 1].move
        : null;
  const displayedFen =
    viewIndex >= 0 && viewIndex < history.length
      ? history[viewIndex].fenAfter
      : history.length > 0
        ? variant === 'jumbo16'
          ? jumboPositionToFen(position)
          : positionToFen(position)
        : variant === 'jumbo16'
          ? JUMBO_INITIAL_FEN
          : INITIAL_FEN;

  const material = useMemo(
    () =>
      variant === 'jumbo16'
        ? getJumboMaterialSummary(displayedPosition.board)
        : getMaterialSummary(displayedPosition.board),
    [variant, displayedPosition],
  );

  const isWhiteEngine =
    mode === 'engine_vs_engine' || (mode === 'human_vs_engine' && humanColor === 'b');
  const isBlackEngine =
    mode === 'engine_vs_engine' || (mode === 'human_vs_engine' && humanColor === 'w');
  const whiteUsesFairy =
    variant === 'mini5' && fairyAvailable && (whiteBackend === 'auto' || whiteBackend === 'fairy');
  const blackUsesFairy =
    variant === 'mini5' && fairyAvailable && (blackBackend === 'auto' || blackBackend === 'fairy');

  const whiteName = isWhiteEngine
    ? `${whiteUsesFairy ? 'Fairy-Stockfish' : variant === 'jumbo16' ? (jumboAvailable ? 'JumboEngine C++' : 'Motor 16×16') : 'Motor'} ${getLevelConfig(whiteLevel).name}`
    : 'Blancas';
  const blackName = isBlackEngine
    ? `${blackUsesFairy ? 'Fairy-Stockfish' : variant === 'jumbo16' ? (jumboAvailable ? 'JumboEngine C++' : 'Motor 16×16') : 'Motor'} ${getLevelConfig(blackLevel).name}`
    : 'Negras';

  const whiteRole =
    mode === 'engine_vs_engine' || (mode === 'human_vs_engine' && humanColor === 'b')
      ? getLevelConfig(whiteLevel).subtitle.split('·')[0].trim()
      : 'Jugador';
  const blackRole =
    mode === 'engine_vs_engine' || (mode === 'human_vs_engine' && humanColor === 'w')
      ? getLevelConfig(blackLevel).subtitle.split('·')[0].trim()
      : 'Jugador';

  const topColor: Color = flipped ? 'w' : 'b';
  const bottomColor: Color = flipped ? 'b' : 'w';

  const renderPlayerBar = (side: Color) => {
    const isWhite = side === 'w';
    const inChk =
      variant === 'jumbo16'
        ? isJumboInCheck(displayedPosition.board, side)
        : isInCheck(displayedPosition.board, side);
    return (
      <PlayerBar
        label={isWhite ? whiteName : blackName}
        roleDetail={isWhite ? whiteRole : blackRole}
        color={side}
        pieceSet={appearance.pieceSet}
        isActive={status === 'playing' && viewIndex === -1 && position.turn === side}
        isThinking={isThinking && position.turn === side && viewIndex === -1}
        capturedPieces={isWhite ? material.whiteCaptured : material.blackCaptured}
        materialAdvantage={isWhite ? Math.max(0, material.balance) : Math.max(0, -material.balance)}
        clockEnabled={timeControl.enabled}
        timeRemainingMs={isWhite ? whiteTimeMs : blackTimeMs}
        inCheck={inChk}
        isWinner={gameEnded && winner === side}
      />
    );
  };

  const gameEnded = isTerminalStatus(status);

  const handleSaveCurrentGame = useCallback(() => {
    if (history.length === 0) return;
    const rec: SavedGameRecord = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: variant === 'jumbo16' ? 'Jumbo 16×16' : 'Mini 5×5',
      variant,
      mode,
      whiteName,
      blackName,
      resultLabel: gameEnded ? statusMessage : 'Partida guardada en curso',
      winner: gameEnded ? winner : null,
      rules,
      createdAt: Date.now(),
      moves: history.map((h) => ({
        san: h.san,
        uci: h.uci,
        fenAfter: h.fenAfter,
        pieceCode: h.pieceCode,
        isCheck: h.isCheck,
        isCheckmate: h.isCheckmate,
        from: h.move.from,
        to: h.move.to,
        promotion: h.move.promotion,
        isCastle: h.move.isCastle,
        isEnPassant: h.move.isEnPassant,
        isDoubleStep: h.move.isDoubleStep,
        captured: h.move.captured,
      })),
    };
    setSavedGames((prev) => [rec, ...prev].slice(0, 50));
    setReplayNotice('Partida guardada en Historial.');
    window.setTimeout(() => setReplayNotice(null), 2200);
  }, [history, variant, mode, whiteName, blackName, gameEnded, statusMessage, winner, rules]);

  const handlePlaySavedGame = useCallback(
    (game: SavedGameRecord, autoStart: boolean) => {
      gameIdRef.current++;
      searchReqIdRef.current++;
      if (engineTimerRef.current !== null) {
        window.clearTimeout(engineTimerRef.current);
        engineTimerRef.current = null;
      }
      stopFairyStockfish();
      stopJumboEngine();

      const isJumbo = game.variant === 'jumbo16';
      let curPos = isJumbo ? createJumboInitialPosition(game.rules) : createInitialPosition(game.rules);
      const rebuilt: HistoryEntry[] = [];
      const rep: Record<string, number> = {
        [isJumbo ? jumboPositionKey(curPos) : positionKey(curPos)]: 1,
      };
      for (const sm of game.moves) {
        const mv: Move = {
          from: sm.from,
          to: sm.to,
          piece: sm.pieceCode,
          captured: sm.captured,
          promotion: sm.promotion,
          isCastle: sm.isCastle,
          isEnPassant: sm.isEnPassant,
          isDoubleStep: sm.isDoubleStep,
        };
        const nextPos = isJumbo ? makeJumboMove(curPos, mv, game.rules) : makeMove(curPos, mv, game.rules);
        const keyAfter = isJumbo ? jumboPositionKey(nextPos) : positionKey(nextPos);
        rep[keyAfter] = (rep[keyAfter] || 0) + 1;
        rebuilt.push({
          move: mv,
          san: sm.san,
          uci: sm.uci,
          pieceCode: sm.pieceCode,
          isCheck: sm.isCheck,
          isCheckmate: sm.isCheckmate,
          fenAfter: sm.fenAfter,
          positionKeyAfter: keyAfter,
          positionAfter: nextPos,
        });
        curPos = nextPos;
      }
      isReplayRef.current = true;
      pieceVoice.stop();
      setVoiceSubtitle(null);
      setVariant(game.variant);
      setRules(game.rules);
      setPosition(curPos);
      setHistory(rebuilt);
      setRepetitionCounts(rep);
      setStatus('paused');
      setWinner(game.winner);
      setStatusMessage(game.resultLabel);
      setSelectedSquare(null);
      setPendingPromotion(null);
      setTelemetry(null);
      setIsThinking(false);
      setViewIndex(0);
      setIsAutoplaying(autoStart);
      setDrawerOpen(false);
      setView('board');
    },
    [],
  );

  // Suggested move arrow shown exclusively in Engine vs Engine live view
  const suggestedMoveArrow = useMemo(() => {
    if (mode !== 'engine_vs_engine' || viewIndex !== -1 || !telemetry?.pv?.length) return null;
    return parseUciToSquares(telemetry.pv[0], variant);
  }, [mode, viewIndex, telemetry, variant]);

  const evalSummaryText = useMemo(() => {
    if (isMateEval && mateInEval !== null) return `M${Math.abs(mateInEval)}`;
    const v = (evalCp / 100).toFixed(1);
    return evalCp > 0 ? `+${v}` : evalCp === 0 ? '0.0' : v;
  }, [evalCp, isMateEval, mateInEval]);

  // Responsive board dimension: maximize edge-to-edge in BOTH portrait and landscape
  const maxBoardWidthStyle: React.CSSProperties = isFullscreen
    ? { width: 'min(calc(100vw - 8px), calc(100dvh - 150px))' }
    : { width: 'min(calc(100vw - 10px), calc(100dvh - 208px))' };

  return (
    <div className="min-h-dvh flex flex-col bg-[#13110f] text-[#f2ece2]">
      {/* Compact Header (hidden in fullscreen for maximum board space) */}
      {!isFullscreen && (
        <header className="border-b border-[#26211c] bg-[#161310]/95 backdrop-blur-sm sticky top-0 z-30">
          <div className="max-w-[1440px] mx-auto px-3 sm:px-5 h-12 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setView('board')}
              className="text-base sm:text-lg font-semibold tracking-tight text-[#f2ece2] whitespace-nowrap shrink-0 cursor-pointer"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {variant === 'jumbo16' ? 'Jumbo 16×16' : 'Gardner 5×5'}
            </button>

            <nav className="hidden sm:flex items-center gap-5 text-xs font-medium">
              {(
                [
                  { id: 'board', label: 'Tablero' },
                  { id: 'rules', label: 'Reglas' },
                  { id: 'oex', label: 'Motores' },
                ] as Array<{ id: AppView; label: string }>
              ).map((navItem) => (
                <button
                  key={navItem.id}
                  type="button"
                  onClick={() => setView(navItem.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    view === navItem.id
                      ? 'border-[#c89b54] text-[#f2ece2]'
                      : 'border-transparent text-[#9b8e7b] hover:text-[#dfd5c5]'
                  }`}
                >
                  {navItem.label}
                </button>
              ))}
            </nav>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const nextEnabled = !voiceSettings.enabled;
                  if (!nextEnabled) pieceVoice.stop();
                  setVoiceSettings((v) => ({ ...v, enabled: nextEnabled }));
                }}
                className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                  voiceSettings.enabled
                    ? 'bg-[#2a231c] border-[#c89b54]/70 text-[#d9b06b]'
                    : 'bg-[#1b1815] border-[#2c2620] text-[#7c705f] hover:text-[#dfd5c5]'
                }`}
                title={voiceSettings.enabled ? 'Silenciar voces épicas' : 'Activar voces épicas'}
                aria-label={voiceSettings.enabled ? 'Silenciar voces épicas' : 'Activar voces épicas'}
              >
                {voiceSettings.enabled ? (
                  <Mic className="w-3.5 h-3.5" />
                ) : (
                  <MicOff className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={toggleFullscreen}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1b1815] hover:bg-[#26211c] border border-[#2c2620] text-xs font-medium text-[#dfd5c5] cursor-pointer"
                title="Pantalla completa"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Pantalla</span>
              </button>
              <button
                type="button"
                onClick={() => setDrawerOpen((o) => !o)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#221e1a] hover:bg-[#2c2620] border border-[#3d352c] text-xs font-semibold text-[#f2ece2] cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#c89b54]" />
                <span>Opciones</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsAutoplaying(false);
                  startNewGame();
                }}
                className="px-3 py-1.5 rounded-lg bg-[#c89b54] hover:bg-[#d9b06b] text-[#13110f] text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                Nueva
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Main Content */}
      <main className="flex-1 flex flex-col">
        {view === 'rules' && (
          <RulesView
            onBackToBoard={() => setView('board')}
            boardTheme={appearance.boardTheme}
            pieceSet={appearance.pieceSet}
          />
        )}
        {view === 'oex' && (
          <OexGuideView
            onBackToBoard={() => setView('board')}
            fairyAvailable={fairyAvailable}
          />
        )}

        {view === 'board' && (
          <div className={`w-full flex-1 flex flex-col items-center justify-center px-1 sm:px-2 ${isFullscreen ? 'py-1.5' : 'py-2 sm:py-2.5'}`}>
            {/* Maximized edge-to-edge board column */}
            <section className="flex flex-col gap-1.5 mx-auto" style={maxBoardWidthStyle}>
              {/* Slim inline bar ABOVE top player clock (zero overlap in fullscreen!) */}
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="inline-flex items-center bg-[#1b1815] border border-[#2c2620] p-0.5 rounded-lg shrink-0">
                  {(
                    [
                      { id: 'mini5', label: 'Mini 5×5' },
                      { id: 'jumbo16', label: 'Jumbo 16×16' },
                    ] as Array<{ id: BoardVariant; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        if (opt.id !== variant) {
                          setIsAutoplaying(false);
                          setVariant(opt.id);
                          startNewGame({ variant: opt.id });
                        }
                      }}
                      className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        variant === opt.id
                          ? 'bg-[#c89b54] text-[#13110f]'
                          : 'text-[#9b8e7b] hover:text-[#f2ece2]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {isFullscreen ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const nextEnabled = !voiceSettings.enabled;
                        if (!nextEnabled) pieceVoice.stop();
                        setVoiceSettings((v) => ({ ...v, enabled: nextEnabled }));
                      }}
                      className={`p-1.5 rounded-lg border cursor-pointer ${
                        voiceSettings.enabled
                          ? 'bg-[#2a231c] border-[#c89b54]/70 text-[#d9b06b]'
                          : 'bg-[#1b1815] border-[#3d352c] text-[#7c705f]'
                      }`}
                      title={voiceSettings.enabled ? 'Silenciar voces épicas' : 'Activar voces épicas'}
                    >
                      {voiceSettings.enabled ? (
                        <Mic className="w-3.5 h-3.5" />
                      ) : (
                        <MicOff className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrawerOpen((o) => !o)}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#221e1a] border border-[#3d352c] text-[11px] font-semibold text-[#f2ece2] cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3 h-3 text-[#c89b54]" />
                      <span>Opciones</span>
                    </button>
                    <button
                      type="button"
                      onClick={toggleFullscreen}
                      className="p-1.5 rounded-lg bg-[#1b1815] border border-[#3d352c] text-[#dfd5c5] cursor-pointer"
                      title="Salir de pantalla completa"
                    >
                      <Minimize2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <span className="text-[10.5px] font-mono text-[#8d806c] truncate">
                    {variant === 'jumbo16'
                      ? jumboAvailable
                        ? 'JumboEngine C++ · 2 reyes'
                        : '16×16 · 2 reyes'
                      : fairyAvailable
                        ? 'Fairy-Stockfish arm64'
                        : '5×5 · Gardner'}
                  </span>
                )}
              </div>

              {/* Top Player Strip */}
              {renderPlayerBar(topColor)}

              {/* Result / Review / Autoplay banner */}
              {gameEnded && !isAutoplaying && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#241e18] border border-[#c89b54]/55 text-xs">
                  <span className="font-semibold text-[#f2ece2] truncate">{statusMessage}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {history.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setViewIndex(0);
                          setIsAutoplaying(true);
                        }}
                        className="px-2 py-1 rounded bg-[#2c2620] hover:bg-[#3a3128] text-[#dfd5c5] text-[11px] font-medium cursor-pointer"
                      >
                        Autoplay
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => startNewGame()}
                      className="px-2.5 py-1 rounded bg-[#c89b54] hover:bg-[#d9b06b] text-[#13110f] text-[11px] font-semibold cursor-pointer"
                    >
                      Otra
                    </button>
                  </div>
                </div>
              )}

              {(viewIndex !== -1 || isAutoplaying) && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#1b1815] border border-[#3d352c] text-xs text-[#dfd5c5]">
                  <span className="truncate font-mono tabular-nums">
                    {isAutoplaying ? 'Autoplay' : 'Revisión'} ·{' '}
                    {viewIndex >= 0
                      ? `${viewIndex + 1}/${history.length} (${history[viewIndex]?.san || ''})`
                      : 'Inicio'}{' '}
                    · {autoplaySpeedSec.toFixed(1)}s
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsAutoplaying((a) => !a)}
                      className="px-2 py-0.5 rounded bg-[#c89b54] text-[#13110f] text-[11px] font-semibold cursor-pointer"
                    >
                      {isAutoplaying ? 'Pausa' : 'Seguir'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAutoplaying(false);
                        setViewIndex(-1);
                      }}
                      className="text-[#d9b06b] hover:underline text-[11px] font-semibold cursor-pointer"
                    >
                      Directo
                    </button>
                  </div>
                </div>
              )}

              {replayNotice && (
                <div className="px-3 py-1.5 rounded-lg bg-[#1b1815] border border-[#3d352c] text-xs text-[#8fb892] text-center">
                  {replayNotice}
                </div>
              )}

              {!gameEnded && drawNotice && (
                <div className="px-3 py-1.5 rounded-lg bg-[#1b1815] border border-[#3d352c] text-xs text-[#dfd5c5] text-center">
                  {drawNotice}
                </div>
              )}

              {/* Maximized Chessboard with Last-Move & Suggested-Move Arrows */}
              <div className="relative">
                <ChessBoard
                  variant={variant}
                  position={displayedPosition}
                  flipped={flipped}
                  interactive={isHumanTurn}
                  legalMoves={liveLegalMoves}
                  selectedSquare={selectedSquare}
                  lastMove={displayedLastMove}
                  suggestedMove={suggestedMoveArrow}
                  evalCp={evalCp}
                  isMate={isMateEval}
                  mateIn={mateInEval}
                  pendingPromotion={pendingPromotion}
                  onSelectSquare={handleSelectSquare}
                  onTryMove={handleTryMove}
                  onChoosePromotion={(m) => commitMove(m)}
                  onCancelPromotion={() => setPendingPromotion(null)}
                  boardTheme={appearance.boardTheme}
                  pieceSet={appearance.pieceSet}
                />
                {voiceSubtitle && (
                  <div
                    className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-20 max-w-[92%] px-3 py-1.5 rounded-lg bg-[#120f0c]/88 border border-[#c89b54]/55 shadow-lg backdrop-blur-[2px] flex items-center gap-2"
                    aria-live="polite"
                  >
                    <span className="text-[10.5px] font-semibold uppercase tracking-wide text-[#d9b06b] shrink-0">
                      {voiceSubtitle.pieceName}:
                    </span>
                    <span className="text-xs sm:text-sm font-medium italic text-[#f8f3ea] truncate">
                      “{voiceSubtitle.text}”
                    </span>
                  </div>
                )}
              </div>

              {/* Bottom Player Strip */}
              {renderPlayerBar(bottomColor)}

              {/* Engine vs Engine: ONLY suggested line readout */}
              {mode === 'engine_vs_engine' && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#161a17] border border-[#244236] text-xs font-mono">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-[#34d399] shrink-0" aria-hidden="true" />
                    <span className="text-[#9ee6c7] shrink-0">Línea:</span>
                    <span className="text-[#f2ece2] truncate">
                      {telemetry?.pv?.length ? telemetry.pv.join(' · ') : 'Calculando...'}
                    </span>
                  </div>
                  <span className="text-[#34d399] font-semibold tabular-nums shrink-0">
                    {evalSummaryText}
                  </span>
                </div>
              )}

              {/* Compact Quick Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-[#26211c]">
                <div className="flex items-center gap-1">
                  {mode === 'engine_vs_engine' ? (
                    <>
                      <button
                        type="button"
                        disabled={gameEnded}
                        onClick={() => {
                          rhythmAudio.unlock();
                          setStatus((s) => (s === 'playing' ? 'paused' : 'playing'));
                        }}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#221e1a] hover:bg-[#2c2620] disabled:opacity-40 border border-[#3d352c] text-xs font-medium text-[#f2ece2] cursor-pointer"
                      >
                        {status === 'playing' ? (
                          <Pause className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                        <span className="hidden sm:inline">{status === 'playing' ? 'Pausar' : 'Reanudar'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={gameEnded || isThinking}
                        onClick={handleStepEngine}
                        className="p-1.5 rounded-lg bg-[#1b1815] hover:bg-[#26211c] disabled:opacity-40 border border-[#2c2620] text-[#dfd5c5] cursor-pointer"
                        title="Siguiente jugada"
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={history.length === 0 || isThinking || gameEnded}
                      onClick={handleUndo}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1b1815] hover:bg-[#26211c] disabled:opacity-35 border border-[#2c2620] text-xs text-[#dfd5c5] cursor-pointer"
                      title="Deshacer jugada"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setFlipped((f) => !f)}
                    className="p-1.5 rounded-lg bg-[#1b1815] hover:bg-[#26211c] border border-[#2c2620] text-[#dfd5c5] cursor-pointer"
                    title="Girar tablero"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    disabled={history.length === 0}
                    onClick={handleSaveCurrentGame}
                    className="p-1.5 rounded-lg bg-[#1b1815] hover:bg-[#26211c] disabled:opacity-35 border border-[#2c2620] text-[#dfd5c5] cursor-pointer"
                    title="Guardar partida en historial"
                  >
                    <Save className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      rhythmAudio.unlock();
                      setAudioSettings((s) => ({
                        ...s,
                        sfxEnabled: !s.sfxEnabled,
                        rhythmStyle: s.sfxEnabled ? 'off' : s.rhythmStyle,
                      }));
                    }}
                    className="p-1.5 rounded-lg bg-[#1b1815] hover:bg-[#26211c] border border-[#2c2620] text-[#dfd5c5] cursor-pointer"
                    title={audioSettings.sfxEnabled ? 'Silenciar audio' : 'Activar audio'}
                  >
                    {audioSettings.sfxEnabled ? (
                      <Volume2 className="w-3.5 h-3.5 text-[#c89b54]" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5 text-[#7c705f]" />
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <div className="flex items-center">
                    <button
                      type="button"
                      disabled={history.length === 0 || viewIndex === 0}
                      onClick={() => {
                        setIsAutoplaying(false);
                        setViewIndex((prev) =>
                          prev === -1 ? Math.max(0, history.length - 2) : Math.max(0, prev - 1),
                        );
                      }}
                      className="p-1.5 rounded-l-lg bg-[#1b1815] hover:bg-[#26211c] disabled:opacity-30 border border-[#2c2620] text-[#dfd5c5] cursor-pointer"
                      aria-label="Jugada anterior"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={history.length === 0 || viewIndex === -1}
                      onClick={() => {
                        setIsAutoplaying(false);
                        setViewIndex((prev) =>
                          prev === -1 || prev >= history.length - 1 ? -1 : prev + 1,
                        );
                      }}
                      className="p-1.5 rounded-r-lg bg-[#1b1815] hover:bg-[#26211c] disabled:opacity-30 border-y border-r border-[#2c2620] text-[#dfd5c5] cursor-pointer"
                      aria-label="Jugada siguiente"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {mode !== 'engine_vs_engine' && !gameEnded && (
                    <>
                      <button
                        type="button"
                        onClick={handleOfferDraw}
                        className="p-1.5 rounded-lg bg-[#1b1815] hover:bg-[#26211c] border border-[#2c2620] text-[#dfd5c5] cursor-pointer"
                        title="Ofrecer tablas"
                      >
                        <Handshake className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={handleResign}
                        className="p-1.5 rounded-lg bg-[#1b1815] hover:bg-[#35201e] border border-[#2c2620] text-[#e09d97] cursor-pointer"
                        title="Rendirse"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Collapsible Slide-Over Options Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex justify-end"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="w-full max-w-[390px] h-full bg-[#161310] border-l border-[#2c2620] shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#26211c]">
              <span className="text-sm font-semibold text-[#f2ece2]">Opciones y menú</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setView('rules');
                    setDrawerOpen(false);
                  }}
                  className="text-[11px] text-[#9b8e7b] hover:text-[#f2ece2] sm:hidden cursor-pointer"
                >
                  Reglas
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setView('oex');
                    setDrawerOpen(false);
                  }}
                  className="text-[11px] text-[#9b8e7b] hover:text-[#f2ece2] sm:hidden cursor-pointer"
                >
                  Motores
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="p-1.5 rounded-lg bg-[#221e1a] hover:bg-[#2c2620] text-[#dfd5c5] cursor-pointer"
                  aria-label="Cerrar opciones"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto thin-scroll p-2">
              <ControlPanel
                activeTab={panelTab}
                onTabChange={setPanelTab}
                variant={variant}
                onVariantChange={(nextVariant) => {
                  setIsAutoplaying(false);
                  setVariant(nextVariant);
                  startNewGame({ variant: nextVariant });
                }}
                mode={mode}
                onModeChange={(nextMode) => {
                  setIsAutoplaying(false);
                  setMode(nextMode);
                  if (nextMode === 'engine_vs_engine') {
                    setFairyUci((prev) => ({
                      ...prev,
                      hashMb: Math.min(512, Math.max(256, prev.hashMb)),
                    }));
                  }
                  startNewGame({ mode: nextMode });
                }}
                humanColor={humanColor}
                onHumanColorChange={(nextColor) => {
                  setHumanColor(nextColor);
                  startNewGame({ humanColor: nextColor });
                }}
                whiteLevel={whiteLevel}
                onWhiteLevelChange={setWhiteLevel}
                blackLevel={blackLevel}
                onBlackLevelChange={setBlackLevel}
                whiteBackend={whiteBackend}
                onWhiteBackendChange={setWhiteBackend}
                blackBackend={blackBackend}
                onBlackBackendChange={setBlackBackend}
                playStyle={playStyle}
                onPlayStyleChange={(nextStyle) => {
                  setPlayStyle(nextStyle);
                  const preset = PLAY_STYLES.find((s) => s.id === nextStyle);
                  if (preset) {
                    setFairyUci((prev) => ({
                      ...prev,
                      contempt: preset.contempt,
                      slowMover: preset.slowMover,
                    }));
                  }
                }}
                fairyAvailable={fairyAvailable}
                fairyUci={fairyUci}
                onFairyUciChange={(nextCfg) =>
                  setFairyUci({
                    ...nextCfg,
                    hashMb: Math.min(512, Math.max(16, nextCfg.hashMb)),
                  })
                }
                onClearHash={() => {
                  clearFairyStockfishHash();
                  clearJumboEngineHash();
                }}
                appearance={appearance}
                onAppearanceChange={setAppearance}
                onRandomizeAppearance={randomizeAppearance}
                engineDelayMs={engineDelayMs}
                onEngineDelayChange={setEngineDelayMs}
                timeControl={timeControl}
                onTimeControlChange={(tc) => {
                  setTimeControl(tc);
                  if (tc.enabled) {
                    setCustomMin(Math.floor(tc.baseSeconds / 60));
                    setCustomSec(tc.baseSeconds % 60);
                    setCustomInc(tc.incrementSeconds);
                  }
                  if (history.length === 0) {
                    const ms = tc.enabled ? tc.baseSeconds * 1000 : 0;
                    setWhiteTimeMs(ms);
                    setBlackTimeMs(ms);
                  }
                }}
                customMin={customMin}
                customSec={customSec}
                customInc={customInc}
                onCustomTimeChange={(min, sec, inc) => {
                  setCustomMin(min);
                  setCustomSec(sec);
                  setCustomInc(inc);
                  const total = Math.max(10, min * 60 + sec);
                  const label = `${min}${sec > 0 ? `:${String(sec).padStart(2, '0')}` : ''}+${inc}`;
                  const customTc: TimeControlConfig = {
                    enabled: true,
                    label,
                    baseSeconds: total,
                    incrementSeconds: inc,
                  };
                  setTimeControl(customTc);
                  if (history.length === 0) {
                    setWhiteTimeMs(total * 1000);
                    setBlackTimeMs(total * 1000);
                  }
                }}
                rules={rules}
                onRulesChange={(nextRules) => {
                  setRules(nextRules);
                  if (history.length === 0) {
                    startNewGame({ rules: nextRules });
                  }
                }}
                audioSettings={audioSettings}
                onAudioSettingsChange={(next) => {
                  rhythmAudio.unlock();
                  setAudioSettings(next);
                }}
                voiceSettings={voiceSettings}
                onVoiceSettingsChange={(next) => {
                  if (!next.enabled) pieceVoice.stop();
                  setVoiceSettings(next);
                }}
                onPreviewPieceVoice={(absPieceCode, ctx) => {
                  pieceVoice.previewPiece(absPieceCode, ctx, voiceSettings.volume);
                }}
                onPreviewBeat={() => {
                  rhythmAudio.unlock();
                  rhythmAudio.previewBeat(
                    audioSettings.rhythmStyle,
                    audioSettings.bpm,
                    audioSettings.volume,
                  );
                }}
                history={history}
                viewIndex={viewIndex}
                onSelectHistoryIndex={(idx) => {
                  setIsAutoplaying(false);
                  setViewIndex(idx);
                }}
                currentFen={displayedFen}
                telemetry={telemetry}
                scoreboard={scoreboard}
                onResetScoreboard={() => setScoreboard(DEFAULT_SCORE)}
                onStartNewGame={() => {
                  setIsAutoplaying(false);
                  setDrawerOpen(false);
                  startNewGame();
                }}
                savedGames={savedGames}
                canSaveCurrent={history.length > 0}
                onSaveCurrentGame={handleSaveCurrentGame}
                onPlaySavedGame={handlePlaySavedGame}
                onDeleteSavedGame={(id) => setSavedGames((prev) => prev.filter((g) => g.id !== id))}
                autoplaySpeedSec={autoplaySpeedSec}
                onAutoplaySpeedChange={setAutoplaySpeedSec}
                onStartAutoplayCurrent={() => {
                  if (history.length === 0) return;
                  setDrawerOpen(false);
                  setViewIndex(0);
                  setIsAutoplaying(true);
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

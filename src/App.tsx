import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Flag,
  Handshake,
  Pause,
  Play,
  RotateCw,
  SkipForward,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { rhythmAudio } from './audio/rhythmAudio';
import { evaluatePosition, searchBestMove, SearchOutput } from './chess/ai';
import {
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
  AudioSettings,
  Color,
  DEFAULT_RULES,
  ENGINE_LEVELS,
  EngineLevelId,
  GameMode,
  GameStatus,
  HistoryEntry,
  Move,
  Position,
  RuleOptions,
  ScoreboardStats,
  SearchTelemetry,
  TIME_PRESETS,
  TimeControlConfig,
} from './chess/types';
import { ChessBoard } from './components/ChessBoard';
import { ControlPanel, PanelTab } from './components/ControlPanel';
import { OexGuideView } from './components/OexGuideView';
import { PlayerBar } from './components/PlayerBar';
import { RulesView } from './components/RulesView';

type AppView = 'board' | 'rules' | 'oex';

const STORAGE_KEY_PREFS = 'gardner_5x5_prefs_v1';
const STORAGE_KEY_SCORE = 'gardner_5x5_score_v1';

interface SavedPrefs {
  mode: GameMode;
  humanColor: Color;
  whiteLevel: EngineLevelId;
  blackLevel: EngineLevelId;
  engineDelayMs: number;
  timeControl: TimeControlConfig;
  customMin: number;
  customSec: number;
  customInc: number;
  rules: RuleOptions;
  audioSettings: AudioSettings;
}

const DEFAULT_PREFS: SavedPrefs = {
  mode: 'human_vs_engine',
  humanColor: 'w',
  whiteLevel: 'maestro',
  blackLevel: 'tactico',
  engineDelayMs: 650,
  timeControl: TIME_PRESETS[2], // Blitz 3+2
  customMin: 3,
  customSec: 0,
  customInc: 2,
  rules: DEFAULT_RULES,
  audioSettings: {
    sfxEnabled: true,
    rhythmStyle: 'off',
    bpm: 88,
    volume: 0.55,
  },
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
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      rules: { ...DEFAULT_RULES, ...(parsed.rules || {}) },
      audioSettings: { ...DEFAULT_PREFS.audioSettings, ...(parsed.audioSettings || {}) },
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
  const [mode, setMode] = useState<GameMode>(initialPrefs.mode);
  const [humanColor, setHumanColor] = useState<Color>(initialPrefs.humanColor);
  const [whiteLevel, setWhiteLevel] = useState<EngineLevelId>(initialPrefs.whiteLevel);
  const [blackLevel, setBlackLevel] = useState<EngineLevelId>(initialPrefs.blackLevel);
  const [engineDelayMs, setEngineDelayMs] = useState<number>(initialPrefs.engineDelayMs);
  const [timeControl, setTimeControl] = useState<TimeControlConfig>(initialPrefs.timeControl);
  const [customMin, setCustomMin] = useState<number>(initialPrefs.customMin);
  const [customSec, setCustomSec] = useState<number>(initialPrefs.customSec);
  const [customInc, setCustomInc] = useState<number>(initialPrefs.customInc);
  const [rules, setRules] = useState<RuleOptions>(initialPrefs.rules);
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(initialPrefs.audioSettings);
  const [scoreboard, setScoreboard] = useState<ScoreboardStats>(() => loadScore());

  // Game state
  const [position, setPosition] = useState<Position>(() => createInitialPosition(initialPrefs.rules));
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [repetitionCounts, setRepetitionCounts] = useState<Record<string, number>>(() => {
    const init = createInitialPosition(initialPrefs.rules);
    return { [positionKey(init)]: 1 };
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
  const searchReqIdRef = useRef<number>(0);
  const engineTimerRef = useRef<number | null>(null);
  const scoredGameRef = useRef<boolean>(false);
  const gameIdRef = useRef<number>(1);
  const activeSearchGameIdRef = useRef<number>(0);

  // Keep fresh refs for worker callback
  const stateRef = useRef({
    position,
    history,
    repetitionCounts,
    rules,
    status,
    mode,
    humanColor,
    whiteLevel,
    blackLevel,
    timeControl,
    whiteTimeMs,
    blackTimeMs,
    engineDelayMs,
  });

  stateRef.current = {
    position,
    history,
    repetitionCounts,
    rules,
    status,
    mode,
    humanColor,
    whiteLevel,
    blackLevel,
    timeControl,
    whiteTimeMs,
    blackTimeMs,
    engineDelayMs,
  };

  // Persist prefs
  useEffect(() => {
    try {
      const toSave: SavedPrefs = {
        mode,
        humanColor,
        whiteLevel,
        blackLevel,
        engineDelayMs,
        timeControl,
        customMin,
        customSec,
        customInc,
        rules,
        audioSettings,
      };
      localStorage.setItem(STORAGE_KEY_PREFS, JSON.stringify(toSave));
    } catch {
      // ignore storage errors
    }
  }, [
    mode,
    humanColor,
    whiteLevel,
    blackLevel,
    engineDelayMs,
    timeControl,
    customMin,
    customSec,
    customInc,
    rules,
    audioSettings,
  ]);

  // Persist scoreboard
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_SCORE, JSON.stringify(scoreboard));
    } catch {
      // ignore
    }
  }, [scoreboard]);

  // Record finished game in scoreboard once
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

    if (!scoredGameRef.current) {
      scoredGameRef.current = true;
      setScoreboard((prev) => ({
        whiteWins: prev.whiteWins + (nextWinner === 'w' ? 1 : 0),
        blackWins: prev.blackWins + (nextWinner === 'b' ? 1 : 0),
        draws: prev.draws + (nextWinner === null ? 1 : 0),
        totalGames: prev.totalGames + 1,
      }));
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
      workerRef.current?.terminate();
      if (engineTimerRef.current !== null) window.clearTimeout(engineTimerRef.current);
    };
  }, []);

  // Execute a legal move on live position
  const commitMove = useCallback(
    (move: Move, elapsedThinkMs?: number, evalFromEngine?: number) => {
      const cur = stateRef.current;
      if (cur.status !== 'playing') return;

      const legal = generateLegalMoves(cur.position, cur.rules);
      const exactMove = legal.find(
        (m) =>
          m.from === move.from &&
          m.to === move.to &&
          (m.promotion ?? 0) === (move.promotion ?? 0),
      );
      if (!exactMove) return;

      const { san, isCheck, isCheckmate } = moveToSan(cur.position, exactMove, legal, cur.rules);
      const nextPos = makeMove(cur.position, exactMove, cur.rules);
      const fenAfter = positionToFen(nextPos);
      const keyAfter = positionKey(nextPos);

      const newRepCounts = {
        ...cur.repetitionCounts,
        [keyAfter]: (cur.repetitionCounts[keyAfter] || 0) + 1,
      };

      const entry: HistoryEntry = {
        move: exactMove,
        san,
        uci: moveToUci(exactMove),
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
        const staticEval = evaluatePosition(nextPos);
        setEvalCp(nextPos.turn === 'w' ? staticEval : -staticEval);
        setIsMateEval(false);
        setMateInEval(null);
      }

      // Check game termination
      const nextLegal = generateLegalMoves(nextPos, cur.rules);
      if (isCheckmate) {
        const winColor = cur.position.turn;
        const winLabel = winColor === 'w' ? 'Blancas' : 'Negras';
        rhythmAudio.play('check');
        finalizeGame('checkmate', winColor, `Jaque mate · Ganan ${winLabel}`);
        return;
      }

      if (nextLegal.length === 0) {
        finalizeGame('stalemate', null, 'Tablas por ahogado');
        return;
      }

      if (isInsufficientMaterial(nextPos.board)) {
        finalizeGame('draw_insufficient', null, 'Tablas por material insuficiente');
        return;
      }

      if ((newRepCounts[keyAfter] || 0) >= 3) {
        finalizeGame('draw_repetition', null, 'Tablas por triple repetición');
        return;
      }

      if (nextPos.halfMoveClock >= 100) {
        finalizeGame('draw_fifty', null, 'Tablas por la regla de las 50 jugadas');
        return;
      }

      // Play sound effect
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
    },
    [finalizeGame],
  );

  // Initialize Web Worker
  useEffect(() => {
    try {
      const worker = new Worker(new URL('./chess/engineWorker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = (event: MessageEvent<{ requestId: number; result: SearchOutput }>) => {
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
      workerRef.current = worker;
    } catch {
      workerRef.current = null;
    }
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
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

      if (workerRef.current) {
        workerRef.current.postMessage({
          requestId: reqId,
          board: Array.from(cur.position.board),
          turn: cur.position.turn,
          castling: cur.position.castling,
          epSquare: cur.position.epSquare,
          halfMoveClock: cur.position.halfMoveClock,
          fullMoveNumber: cur.position.fullMoveNumber,
          rules: cur.rules,
          level,
          repetitionCounts: cur.repetitionCounts,
          timeBudgetMs: budgetMs,
        });
      } else {
        // Fallback sync search
        const result = searchBestMove(
          cur.position,
          cur.rules,
          level,
          cur.repetitionCounts,
          budgetMs,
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
          if (hasSufficientMatingMaterial(cur.position.board, 'b')) {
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
          if (hasSufficientMatingMaterial(cur.position.board, 'w')) {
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
      mode?: GameMode;
      humanColor?: Color;
      rules?: RuleOptions;
      timeControl?: TimeControlConfig;
    }) => {
      rhythmAudio.unlock();
      gameIdRef.current++;
      searchReqIdRef.current++;
      scoredGameRef.current = false;
      pauseAfterStepRef.current = false;

      if (engineTimerRef.current !== null) {
        window.clearTimeout(engineTimerRef.current);
        engineTimerRef.current = null;
      }

      const nextMode = override?.mode ?? mode;
      const nextColor = override?.humanColor ?? humanColor;
      const nextRules = override?.rules ?? rules;
      const nextTc = override?.timeControl ?? timeControl;

      const initPos = createInitialPosition(nextRules);
      setPosition(initPos);
      setHistory([]);
      setRepetitionCounts({ [positionKey(initPos)]: 1 });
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
    [mode, humanColor, rules, timeControl],
  );

  // Manual step forward for Motor vs Motor when paused
  const handleStepEngine = () => {
    if (mode !== 'engine_vs_engine' || isTerminalStatus(status)) return;
    rhythmAudio.unlock();
    const cur = stateRef.current;
    const levelId = cur.position.turn === 'w' ? cur.whiteLevel : cur.blackLevel;
    const level = getLevelConfig(levelId);
    const reqId = ++searchReqIdRef.current;
    activeSearchGameIdRef.current = gameIdRef.current;
    pauseAfterStepRef.current = true;
    setStatus('playing');
    setIsThinking(true);
    if (workerRef.current) {
      workerRef.current.postMessage({
        requestId: reqId,
        board: Array.from(cur.position.board),
        turn: cur.position.turn,
        castling: cur.position.castling,
        epSquare: cur.position.epSquare,
        halfMoveClock: cur.position.halfMoveClock,
        fullMoveNumber: cur.position.fullMoveNumber,
        rules: cur.rules,
        level,
        repetitionCounts: cur.repetitionCounts,
        timeBudgetMs: Math.min(level.maxTimeMs, 800),
      });
    } else {
      const res = searchBestMove(cur.position, cur.rules, level, cur.repetitionCounts, 450);
      if (reqId === searchReqIdRef.current && res.bestMove) {
        setIsThinking(false);
        commitMove(res.bestMove, res.elapsedMs, res.scoreCp);
        pauseAfterStepRef.current = false;
        setStatus((c) => (c === 'playing' ? 'paused' : c));
      }
    }
  };

  // Undo last move (2 plies vs engine, 1 ply in 2-player)
  const handleUndo = () => {
    if (history.length === 0 || isThinking) return;
    if (isTerminalStatus(status)) return;
    const pliesToUndo = mode === 'human_vs_engine' && history.length >= 2 ? 2 : 1;
    const targetLen = Math.max(0, history.length - pliesToUndo);
    const nextHistory = history.slice(0, targetLen);
    const initPos = createInitialPosition(rules);
    const nextPos = targetLen === 0 ? initPos : nextHistory[targetLen - 1].positionAfter;

    const rep: Record<string, number> = { [positionKey(initPos)]: 1 };
    for (const h of nextHistory) {
      rep[h.positionKeyAfter] = (rep[h.positionKeyAfter] || 0) + 1;
    }

    searchReqIdRef.current++;
    setHistory(nextHistory);
    setPosition(nextPos);
    setRepetitionCounts(rep);
    setSelectedSquare(null);
    setPendingPromotion(null);
    setViewIndex(-1);
    setDrawNotice(null);
    const stEval = evaluatePosition(nextPos);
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
  const liveLegalMoves = useMemo(() => generateLegalMoves(position, rules), [position, rules]);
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
        ? positionToFen(position)
        : INITIAL_FEN;

  const material = useMemo(
    () => getMaterialSummary(displayedPosition.board),
    [displayedPosition],
  );

  const whiteName =
    mode === 'engine_vs_engine'
      ? `Motor ${getLevelConfig(whiteLevel).name}`
      : mode === 'human_vs_engine' && humanColor === 'b'
        ? `Motor ${getLevelConfig(whiteLevel).name}`
        : 'Blancas';
  const blackName =
    mode === 'engine_vs_engine'
      ? `Motor ${getLevelConfig(blackLevel).name}`
      : mode === 'human_vs_engine' && humanColor === 'w'
        ? `Motor ${getLevelConfig(blackLevel).name}`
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
    const inChk = isInCheck(displayedPosition.board, side);
    return (
      <PlayerBar
        label={isWhite ? whiteName : blackName}
        roleDetail={isWhite ? whiteRole : blackRole}
        color={side}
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

  return (
    <div className="min-h-screen flex flex-col bg-[#13110f] text-[#f2ece2]">
      {/* Clean 3-zone Top Bar */}
      <header className="border-b border-[#26211c] bg-[#161310]/95 backdrop-blur-sm sticky top-0 z-30">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Wordmark */}
          <button
            type="button"
            onClick={() => setView('board')}
            className="text-xl font-semibold tracking-tight text-[#f2ece2] whitespace-nowrap shrink-0 cursor-pointer"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Gardner 5×5
          </button>

          {/* Zone 2: Clean nav links */}
          <nav className="flex items-center gap-5 sm:gap-7 text-sm font-medium">
            {(
              [
                { id: 'board', label: 'Tablero' },
                { id: 'rules', label: 'Reglas' },
                { id: 'oex', label: 'Motores OEX' },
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

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => startNewGame()}
              className="px-3.5 sm:px-4 py-2 rounded-lg bg-[#c89b54] hover:bg-[#d9b06b] text-[#13110f] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Nueva partida
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {view === 'rules' && <RulesView onBackToBoard={() => setView('board')} />}
        {view === 'oex' && <OexGuideView onBackToBoard={() => setView('board')} />}

        {view === 'board' && (
          <div className="max-w-[1160px] mx-auto px-4 sm:px-6 py-5 sm:py-7">
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_370px] gap-6 lg:gap-8 items-start">
              {/* Left Column: Board & Clocks */}
              <section className="flex flex-col gap-2 max-w-[580px] w-full mx-auto">
                {/* Top Player Strip */}
                {renderPlayerBar(topColor)}

                {/* Result or review notice bar */}
                {gameEnded && (
                  <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-[#241e18] border border-[#c89b54]/55 text-sm">
                    <span className="font-semibold text-[#f2ece2]">{statusMessage}</span>
                    <button
                      type="button"
                      onClick={() => startNewGame()}
                      className="px-3 py-1 rounded-md bg-[#c89b54] hover:bg-[#d9b06b] text-[#13110f] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Jugar otra
                    </button>
                  </div>
                )}

                {!gameEnded && viewIndex !== -1 && (
                  <div className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-lg bg-[#1b1815] border border-[#3d352c] text-xs text-[#dfd5c5]">
                    <span>
                      Revisando jugada {Math.floor(viewIndex / 2) + 1} ({history[viewIndex]?.san})
                    </span>
                    <button
                      type="button"
                      onClick={() => setViewIndex(-1)}
                      className="text-[#d9b06b] hover:underline font-semibold whitespace-nowrap cursor-pointer"
                    >
                      Volver al directo
                    </button>
                  </div>
                )}

                {!gameEnded && drawNotice && (
                  <div className="px-3.5 py-2 rounded-lg bg-[#1b1815] border border-[#3d352c] text-xs text-[#dfd5c5] text-center">
                    {drawNotice}
                  </div>
                )}

                {/* 5x5 Chessboard */}
                <ChessBoard
                  position={displayedPosition}
                  flipped={flipped}
                  interactive={isHumanTurn}
                  legalMoves={liveLegalMoves}
                  selectedSquare={selectedSquare}
                  lastMove={displayedLastMove}
                  evalCp={evalCp}
                  isMate={isMateEval}
                  mateIn={mateInEval}
                  pendingPromotion={pendingPromotion}
                  onSelectSquare={handleSelectSquare}
                  onTryMove={handleTryMove}
                  onChoosePromotion={(m) => commitMove(m)}
                  onCancelPromotion={() => setPendingPromotion(null)}
                />

                {/* Bottom Player Strip */}
                {renderPlayerBar(bottomColor)}

                {/* Tactile Quick Action Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#26211c]">
                  <div className="flex items-center gap-1.5">
                    {mode === 'engine_vs_engine' ? (
                      <>
                        <button
                          type="button"
                          disabled={gameEnded}
                          onClick={() => {
                            rhythmAudio.unlock();
                            setStatus((s) => (s === 'playing' ? 'paused' : 'playing'));
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#221e1a] hover:bg-[#2c2620] disabled:opacity-40 border border-[#3d352c] text-xs font-medium text-[#f2ece2] transition-colors cursor-pointer"
                        >
                          {status === 'playing' ? (
                            <>
                              <Pause className="w-3.5 h-3.5" />
                              Pausar
                            </>
                          ) : (
                            <>
                              <Play className="w-3.5 h-3.5" />
                              Reanudar
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={gameEnded || isThinking}
                          onClick={handleStepEngine}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1b1815] hover:bg-[#26211c] disabled:opacity-40 border border-[#2c2620] text-xs text-[#dfd5c5] transition-colors cursor-pointer"
                          title="Avanzar una jugada del motor"
                        >
                          <SkipForward className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={history.length === 0 || isThinking || gameEnded}
                        onClick={handleUndo}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1b1815] hover:bg-[#26211c] disabled:opacity-35 border border-[#2c2620] text-xs text-[#dfd5c5] transition-colors cursor-pointer"
                        title="Deshacer jugada"
                      >
                        <Undo2 className="w-3.5 h-3.5" />
                        Deshacer
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setFlipped((f) => !f)}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1b1815] hover:bg-[#26211c] border border-[#2c2620] text-xs text-[#dfd5c5] transition-colors cursor-pointer"
                      title="Girar tablero"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      Girar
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
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1b1815] hover:bg-[#26211c] border border-[#2c2620] text-xs text-[#dfd5c5] transition-colors cursor-pointer"
                      title={audioSettings.sfxEnabled ? 'Silenciar audio' : 'Activar audio'}
                    >
                      {audioSettings.sfxEnabled ? (
                        <Volume2 className="w-3.5 h-3.5 text-[#c89b54]" />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5 text-[#7c705f]" />
                      )}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {/* History step arrows */}
                    <div className="flex items-center">
                      <button
                        type="button"
                        disabled={history.length === 0 || viewIndex === 0}
                        onClick={() =>
                          setViewIndex((prev) =>
                            prev === -1 ? Math.max(0, history.length - 2) : Math.max(0, prev - 1),
                          )
                        }
                        className="p-1.5 rounded-l-lg bg-[#1b1815] hover:bg-[#26211c] disabled:opacity-30 border border-[#2c2620] text-[#dfd5c5] cursor-pointer"
                        aria-label="Jugada anterior"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={history.length === 0 || viewIndex === -1}
                        onClick={() =>
                          setViewIndex((prev) =>
                            prev === -1 || prev >= history.length - 1 ? -1 : prev + 1,
                          )
                        }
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
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1b1815] hover:bg-[#26211c] border border-[#2c2620] text-xs text-[#dfd5c5] transition-colors cursor-pointer"
                          title="Ofrecer tablas"
                        >
                          <Handshake className="w-3.5 h-3.5" />
                          Tablas
                        </button>
                        <button
                          type="button"
                          onClick={handleResign}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1b1815] hover:bg-[#35201e] border border-[#2c2620] hover:border-[#c7534a]/50 text-xs text-[#e09d97] transition-colors cursor-pointer"
                          title="Rendirse"
                        >
                          <Flag className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </section>

              {/* Right Column: Controls Studio */}
              <ControlPanel
                activeTab={panelTab}
                onTabChange={setPanelTab}
                mode={mode}
                onModeChange={(nextMode) => {
                  setMode(nextMode);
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
                onSelectHistoryIndex={(idx) => setViewIndex(idx)}
                currentFen={displayedFen}
                telemetry={telemetry}
                scoreboard={scoreboard}
                onResetScoreboard={() => setScoreboard(DEFAULT_SCORE)}
                onStartNewGame={() => startNewGame()}
              />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

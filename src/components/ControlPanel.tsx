import React from 'react';
import { Check, Copy, Mic, MicOff, Music2, Play, Save, Shuffle, Trash2, Volume2, VolumeX } from 'lucide-react';
import {
  PIECE_VOICE_LINES,
  PIECE_VOICE_PROFILES,
} from '../audio/pieceVoices';
import {
  AppearanceSettings,
  AudioSettings,
  BOARD_THEMES,
  BoardVariant,
  Color,
  DEFAULT_FAIRY_UCI_CONFIG,
  ENGINE_LEVELS,
  EngineBackend,
  EngineLevelId,
  FairyUciConfig,
  GameMode,
  HistoryEntry,
  PIECE_SETS,
  PLAY_STYLES,
  PlayStyleId,
  RhythmStyle,
  RuleOptions,
  SavedGameRecord,
  ScoreboardStats,
  SearchTelemetry,
  TIME_PRESETS,
  TimeControlConfig,
  VoiceContext,
  VoiceSettings,
  VoiceTeamFilter,
} from '../chess/types';
import { ChessPiece } from './ChessPiece';

export type PanelTab = 'setup' | 'moves' | 'history' | 'uci' | 'options';

interface ControlPanelProps {
  activeTab: PanelTab;
  onTabChange: (tab: PanelTab) => void;
  variant: BoardVariant;
  onVariantChange: (variant: BoardVariant) => void;
  mode: GameMode;
  onModeChange: (mode: GameMode) => void;
  humanColor: Color;
  onHumanColorChange: (color: Color) => void;
  whiteLevel: EngineLevelId;
  onWhiteLevelChange: (level: EngineLevelId) => void;
  blackLevel: EngineLevelId;
  onBlackLevelChange: (level: EngineLevelId) => void;
  whiteBackend: EngineBackend;
  onWhiteBackendChange: (backend: EngineBackend) => void;
  blackBackend: EngineBackend;
  onBlackBackendChange: (backend: EngineBackend) => void;
  playStyle: PlayStyleId;
  onPlayStyleChange: (style: PlayStyleId) => void;
  fairyAvailable: boolean;
  fairyUci: FairyUciConfig;
  onFairyUciChange: (cfg: FairyUciConfig) => void;
  onClearHash: () => void;
  engineDelayMs: number;
  onEngineDelayChange: (ms: number) => void;
  timeControl: TimeControlConfig;
  onTimeControlChange: (tc: TimeControlConfig) => void;
  customMin: number;
  customSec: number;
  customInc: number;
  onCustomTimeChange: (min: number, sec: number, inc: number) => void;
  rules: RuleOptions;
  onRulesChange: (rules: RuleOptions) => void;
  appearance: AppearanceSettings;
  onAppearanceChange: (next: AppearanceSettings) => void;
  onRandomizeAppearance: () => void;
  audioSettings: AudioSettings;
  onAudioSettingsChange: (settings: AudioSettings) => void;
  voiceSettings: VoiceSettings;
  onVoiceSettingsChange: (settings: VoiceSettings) => void;
  onPreviewPieceVoice: (absPieceCode: number, context: VoiceContext) => void;
  onPreviewBeat: () => void;
  history: HistoryEntry[];
  viewIndex: number; // -1 = live end, else 0..history.length-1
  onSelectHistoryIndex: (idx: number) => void;
  currentFen: string;
  telemetry: SearchTelemetry | null;
  scoreboard: ScoreboardStats;
  onResetScoreboard: () => void;
  onStartNewGame: () => void;
  savedGames: SavedGameRecord[];
  canSaveCurrent: boolean;
  onSaveCurrentGame: () => void;
  onPlaySavedGame: (game: SavedGameRecord, autoStart: boolean) => void;
  onDeleteSavedGame: (id: string) => void;
  autoplaySpeedSec: number;
  onAutoplaySpeedChange: (sec: number) => void;
  onStartAutoplayCurrent: () => void;
}

const HASH_PRESETS = [32, 64, 128, 256, 512];
const THREAD_PRESETS = [1, 2, 3, 4];

const RHYTHM_OPTIONS: Array<{ id: RhythmStyle; title: string; desc: string }> = [
  { id: 'off', title: 'Apagado', desc: 'Solo efectos de piezas' },
  { id: 'ambient', title: 'Pulso zen', desc: 'Ritmo suave y cálido que no cansa' },
  { id: 'wood', title: 'Pulso de madera', desc: 'Ritmo sutil tipo club clásico' },
  { id: 'bossa', title: 'Bossa sutil', desc: 'Marimba cálida y escobilla' },
  { id: 'clock', title: 'Latido reloj', desc: 'Cadencia mecánica de torneo' },
];

const VOICE_FILTER_OPTIONS: Array<{ id: VoiceTeamFilter; label: string; desc: string }> = [
  {
    id: VoiceTeamFilter.SOLO_MI_LADO,
    label: 'Solo mi lado',
    desc: 'Solo hablan las piezas de tu bando',
  },
  {
    id: VoiceTeamFilter.BANDO_GANADOR,
    label: 'Bando ganador',
    desc: 'En partidas guardadas habla quien ganó',
  },
  {
    id: VoiceTeamFilter.AMBOS_BANDOS,
    label: 'Ambos bandos',
    desc: 'Ideal para Motor vs Motor, Autoplay o empates',
  },
];

const PIECE_PREVIEW_CODES = [1, 2, 3, 4, 5, 6] as const;

export const ControlPanel: React.FC<ControlPanelProps> = ({
  activeTab,
  onTabChange,
  variant,
  onVariantChange,
  mode,
  onModeChange,
  humanColor,
  onHumanColorChange,
  whiteLevel,
  onWhiteLevelChange,
  blackLevel,
  onBlackLevelChange,
  whiteBackend,
  onWhiteBackendChange,
  blackBackend,
  onBlackBackendChange,
  playStyle,
  onPlayStyleChange,
  fairyAvailable,
  fairyUci,
  onFairyUciChange,
  onClearHash,
  engineDelayMs,
  onEngineDelayChange,
  timeControl,
  onTimeControlChange,
  customMin,
  customSec,
  customInc,
  onCustomTimeChange,
  rules,
  onRulesChange,
  appearance,
  onAppearanceChange,
  onRandomizeAppearance,
  audioSettings,
  onAudioSettingsChange,
  voiceSettings,
  onVoiceSettingsChange,
  onPreviewPieceVoice,
  onPreviewBeat,
  history,
  viewIndex,
  onSelectHistoryIndex,
  currentFen,
  telemetry,
  scoreboard,
  onResetScoreboard,
  onStartNewGame,
  savedGames,
  canSaveCurrent,
  onSaveCurrentGame,
  onPlaySavedGame,
  onDeleteSavedGame,
  autoplaySpeedSec,
  onAutoplaySpeedChange,
  onStartAutoplayCurrent,
}) => {
  const [copiedFen, setCopiedFen] = React.useState(false);
  const [copiedPgn, setCopiedPgn] = React.useState(false);
  const [hashClearedMsg, setHashClearedMsg] = React.useState(false);
  const moveListEndRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (activeTab === 'moves' && viewIndex === -1) {
      moveListEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [history.length, activeTab, viewIndex]);

  const moveRows = React.useMemo(() => {
    const rows: Array<{
      num: number;
      white?: HistoryEntry;
      whiteIdx?: number;
      black?: HistoryEntry;
      blackIdx?: number;
    }> = [];
    for (let i = 0; i < history.length; i += 2) {
      rows.push({
        num: Math.floor(i / 2) + 1,
        white: history[i],
        whiteIdx: i,
        black: history[i + 1],
        blackIdx: i + 1 < history.length ? i + 1 : undefined,
      });
    }
    return rows;
  }, [history]);

  const handleCopyFen = () => {
    navigator.clipboard?.writeText(currentFen).then(() => {
      setCopiedFen(true);
      window.setTimeout(() => setCopiedFen(false), 1600);
    });
  };

  const handleCopyMoves = () => {
    const text = moveRows
      .map((r) => `${r.num}. ${r.white?.san || ''}${r.black ? ` ${r.black.san}` : ''}`)
      .join(' ');
    navigator.clipboard?.writeText(text || 'Sin jugadas').then(() => {
      setCopiedPgn(true);
      window.setTimeout(() => setCopiedPgn(false), 1600);
    });
  };

  const isCustomActive = !TIME_PRESETS.some(
    (p) =>
      p.enabled === timeControl.enabled &&
      p.baseSeconds === timeControl.baseSeconds &&
      p.incrementSeconds === timeControl.incrementSeconds,
  );

  const effectiveActiveIdx = viewIndex === -1 ? history.length - 1 : viewIndex;

  return (
    <aside className="bg-[#1b1815] border border-[#2c2620] rounded-xl flex flex-col overflow-hidden">
      {/* Segmented Tabs */}
      <div className="grid grid-cols-5 border-b border-[#2c2620] bg-[#161310] p-1 gap-0.5">
        {(
          [
            { id: 'setup', label: 'Partida' },
            { id: 'moves', label: `Jug. (${history.length})` },
            { id: 'history', label: `Hist. (${savedGames.length})` },
            { id: 'uci', label: 'UCI' },
            { id: 'options', label: 'Mesa' },
          ] as Array<{ id: PanelTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onTabChange(tab.id)}
            className={`py-2 px-1 text-[10.5px] font-semibold rounded-lg transition-colors whitespace-nowrap truncate cursor-pointer ${
              activeTab === tab.id
                ? 'bg-[#2a231c] text-[#f2ece2] shadow-sm'
                : 'text-[#9b8e7b] hover:text-[#dfd5c5]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Panel Body */}
      <div className="p-4 sm:p-5 flex-1 overflow-y-auto thin-scroll space-y-5">
        {activeTab === 'setup' && (
          <>
            {/* Board Variant Selector */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#b8ab96] block">Variante del tablero</label>
              <div className="grid grid-cols-2 gap-1 bg-[#13110f] p-1 rounded-lg border border-[#26211c]">
                {(
                  [
                    { id: 'mini5', label: 'Mini 5×5 (Gardner)' },
                    { id: 'jumbo16', label: 'Jumbo 16×16 (2 reyes)' },
                  ] as Array<{ id: BoardVariant; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onVariantChange(item.id)}
                    className={`py-1.5 px-2 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap truncate cursor-pointer ${
                      variant === item.id
                        ? 'bg-[#c89b54] text-[#13110f]'
                        : 'text-[#b8ab96] hover:text-[#f2ece2]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              {variant === 'jumbo16' && (
                <p className="text-[11px] text-[#a9987f] leading-snug">
                  4T, 4A, 4C, 2D, 2R y 16P por bando en 256 casillas sin bordes vacíos. Jumbo usa
                  el motor nativo 16×16.
                </p>
              )}
            </div>

            {/* Mode Selector */}
            <div className="space-y-2 border-t border-[#26211c] pt-4">
              <label className="text-xs font-semibold text-[#b8ab96] block">Modo de juego</label>
              <div className="grid grid-cols-3 gap-1 bg-[#13110f] p-1 rounded-lg border border-[#26211c]">
                {(
                  [
                    { id: 'human_vs_engine', label: 'vs Motor' },
                    { id: 'engine_vs_engine', label: 'Motor vs Motor' },
                    { id: 'human_vs_human', label: '2 Jugadores' },
                  ] as Array<{ id: GameMode; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onModeChange(item.id)}
                    className={`py-1.5 px-1.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap truncate cursor-pointer ${
                      mode === item.id
                        ? 'bg-[#c89b54] text-[#13110f]'
                        : 'text-[#b8ab96] hover:text-[#f2ece2]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Color selector for Human vs Engine */}
            {mode === 'human_vs_engine' && (
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[#b8ab96] block">Jugar con</label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { color: 'w', label: 'Blancas', code: 6 },
                      { color: 'b', label: 'Negras', code: -6 },
                    ] as Array<{ color: Color; label: string; code: number }>
                  ).map((opt) => (
                    <button
                      key={opt.color}
                      type="button"
                      onClick={() => onHumanColorChange(opt.color)}
                      className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                        humanColor === opt.color
                          ? 'bg-[#2a231c] border-[#c89b54] text-[#f2ece2]'
                          : 'bg-[#13110f] border-[#2c2620] text-[#9b8e7b] hover:text-[#dfd5c5]'
                      }`}
                    >
                      <div className="w-5 h-5">
                        <ChessPiece code={opt.code} pieceSet={appearance.pieceSet} />
                      </div>
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Engine level & play style selectors */}
            {mode !== 'human_vs_human' && (
              <div className="space-y-3 border-t border-[#26211c] pt-4">
                <div className="flex items-center justify-between text-[11px] text-[#9b8e7b]">
                  <span>Núcleo de cálculo</span>
                  <span
                    className={
                      variant === 'mini5' && fairyAvailable
                        ? 'text-[#8fb892] font-medium'
                        : 'text-[#8d806c]'
                    }
                  >
                    {variant === 'jumbo16'
                      ? `JumboEngine 16×16 · doble rey`
                      : fairyAvailable
                        ? `Fairy-Stockfish · ${fairyUci.hashMb} MB · ${fairyUci.threads}T`
                        : `${fairyUci.hashMb} MB · ${fairyUci.threads}T · sin ponder`}
                  </span>
                </div>

                {/* Play Style selector */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#b8ab96] block">
                    Estilo de juego
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {PLAY_STYLES.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => onPlayStyleChange(st.id)}
                        title={st.desc}
                        className={`py-1.5 px-2.5 rounded-md text-[11px] font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                          playStyle === st.id
                            ? 'bg-[#2a231c] border-[#c89b54] text-[#f2ece2]'
                            : 'bg-[#13110f] border-[#26211c] text-[#9b8e7b] hover:text-[#dfd5c5]'
                        }`}
                      >
                        {st.name}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-[#8d806c]">
                    {PLAY_STYLES.find((s) => s.id === playStyle)?.desc}
                  </p>
                </div>

                {(mode === 'engine_vs_engine' || humanColor === 'b') && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="white-level-select"
                      className="text-xs font-semibold text-[#b8ab96] flex items-center justify-between"
                    >
                      <span>{mode === 'engine_vs_engine' ? 'Motor Blancas' : 'Nivel del motor'}</span>
                      <span className="font-mono text-[11px] text-[#7c705f]">
                        {ENGINE_LEVELS.find((l) => l.id === whiteLevel)?.subtitle.split('·')[0]}
                      </span>
                    </label>
                    {variant === 'mini5' ? (
                      <select
                        id="white-backend-select"
                        value={whiteBackend}
                        onChange={(e) => onWhiteBackendChange(e.target.value as EngineBackend)}
                        className="w-full bg-[#13110f] border border-[#3d352c] rounded-lg px-3 py-1.5 text-xs text-[#dfd5c5] focus:outline-none focus:border-[#c89b54] cursor-pointer"
                      >
                        <option value="auto">
                          Auto ({fairyAvailable ? 'Fairy-Stockfish arm64' : 'Motor integrado 5×5'})
                        </option>
                        <option value="fairy">
                          Fairy-Stockfish nativo {fairyAvailable ? '' : '(al compilar APK)'}
                        </option>
                        <option value="builtin">Motor integrado 5×5</option>
                      </select>
                    ) : (
                      <p className="text-[11px] text-[#8d806c] bg-[#13110f] border border-[#26211c] rounded-lg px-3 py-1.5">
                        Motor nativo 16×16 (Fairy-Stockfish soporta hasta 12×10)
                      </p>
                    )}
                    <select
                      id="white-level-select"
                      value={whiteLevel}
                      onChange={(e) => onWhiteLevelChange(e.target.value as EngineLevelId)}
                      className="w-full bg-[#13110f] border border-[#3d352c] rounded-lg px-3 py-2 text-sm text-[#f2ece2] focus:outline-none focus:border-[#c89b54] cursor-pointer"
                    >
                      {ENGINE_LEVELS.map((lvl) => (
                        <option key={lvl.id} value={lvl.id}>
                          {lvl.name} — {lvl.subtitle}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {(mode === 'engine_vs_engine' || humanColor === 'w') && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="black-level-select"
                      className="text-xs font-semibold text-[#b8ab96] flex items-center justify-between"
                    >
                      <span>{mode === 'engine_vs_engine' ? 'Motor Negras' : 'Nivel del motor'}</span>
                      <span className="font-mono text-[11px] text-[#7c705f]">
                        {ENGINE_LEVELS.find((l) => l.id === blackLevel)?.subtitle.split('·')[0]}
                      </span>
                    </label>
                    {variant === 'mini5' ? (
                      <select
                        id="black-backend-select"
                        value={blackBackend}
                        onChange={(e) => onBlackBackendChange(e.target.value as EngineBackend)}
                        className="w-full bg-[#13110f] border border-[#3d352c] rounded-lg px-3 py-1.5 text-xs text-[#dfd5c5] focus:outline-none focus:border-[#c89b54] cursor-pointer"
                      >
                        <option value="auto">
                          Auto ({fairyAvailable ? 'Fairy-Stockfish arm64' : 'Motor integrado 5×5'})
                        </option>
                        <option value="fairy">
                          Fairy-Stockfish nativo {fairyAvailable ? '' : '(al compilar APK)'}
                        </option>
                        <option value="builtin">Motor integrado 5×5</option>
                      </select>
                    ) : (
                      <p className="text-[11px] text-[#8d806c] bg-[#13110f] border border-[#26211c] rounded-lg px-3 py-1.5">
                        Motor nativo 16×16 (Fairy-Stockfish soporta hasta 12×10)
                      </p>
                    )}
                    <select
                      id="black-level-select"
                      value={blackLevel}
                      onChange={(e) => onBlackLevelChange(e.target.value as EngineLevelId)}
                      className="w-full bg-[#13110f] border border-[#3d352c] rounded-lg px-3 py-2 text-sm text-[#f2ece2] focus:outline-none focus:border-[#c89b54] cursor-pointer"
                    >
                      {ENGINE_LEVELS.map((lvl) => (
                        <option key={lvl.id} value={lvl.id}>
                          {lvl.name} — {lvl.subtitle}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {mode === 'engine_vs_engine' && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#b8ab96] font-medium">Pausa entre jugadas</span>
                      <span className="font-mono text-[#d9b06b] tabular-nums">
                        {(engineDelayMs / 1000).toFixed(1)} s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={150}
                      max={2000}
                      step={50}
                      value={engineDelayMs}
                      onChange={(e) => onEngineDelayChange(Number(e.target.value))}
                      className="w-full brass-slider"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Time Control */}
            <div className="space-y-2.5 border-t border-[#26211c] pt-4">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[#b8ab96]">Control de tiempo</label>
                <span className="font-mono text-[11px] text-[#d9b06b] tabular-nums">
                  {timeControl.enabled ? timeControl.label : 'Libre'}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {TIME_PRESETS.map((preset) => {
                  const selected =
                    timeControl.enabled === preset.enabled &&
                    timeControl.baseSeconds === preset.baseSeconds &&
                    timeControl.incrementSeconds === preset.incrementSeconds;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => onTimeControlChange(preset)}
                      className={`py-1.5 px-2.5 rounded-md text-[11px] font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                        selected
                          ? 'bg-[#2a231c] border-[#c89b54] text-[#f2ece2]'
                          : 'bg-[#13110f] border-[#26211c] text-[#9b8e7b] hover:text-[#dfd5c5]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {/* Custom time control inputs */}
              <div className="pt-1 space-y-1.5">
                <p className="text-[11px] text-[#8d806c]">
                  Personalizado {isCustomActive ? '(activo)' : '(ajusta para aplicar)'}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label htmlFor="tc-min" className="text-[10px] text-[#8d806c] block mb-1">
                      Minutos
                    </label>
                    <input
                      id="tc-min"
                      type="number"
                      min={0}
                      max={60}
                      value={customMin}
                      onChange={(e) =>
                        onCustomTimeChange(
                          Math.max(0, Math.min(60, Number(e.target.value) || 0)),
                          customSec,
                          customInc,
                        )
                      }
                      className="w-full bg-[#13110f] border border-[#3d352c] rounded-md px-2 py-1.5 font-mono text-xs text-[#f2ece2] tabular-nums focus:outline-none focus:border-[#c89b54]"
                    />
                  </div>
                  <div>
                    <label htmlFor="tc-sec" className="text-[10px] text-[#8d806c] block mb-1">
                      Segundos
                    </label>
                    <input
                      id="tc-sec"
                      type="number"
                      min={0}
                      max={59}
                      value={customSec}
                      onChange={(e) =>
                        onCustomTimeChange(
                          customMin,
                          Math.max(0, Math.min(59, Number(e.target.value) || 0)),
                          customInc,
                        )
                      }
                      className="w-full bg-[#13110f] border border-[#3d352c] rounded-md px-2 py-1.5 font-mono text-xs text-[#f2ece2] tabular-nums focus:outline-none focus:border-[#c89b54]"
                    />
                  </div>
                  <div>
                    <label htmlFor="tc-inc" className="text-[10px] text-[#8d806c] block mb-1">
                      +Inc (s)
                    </label>
                    <input
                      id="tc-inc"
                      type="number"
                      min={0}
                      max={60}
                      value={customInc}
                      onChange={(e) =>
                        onCustomTimeChange(
                          customMin,
                          customSec,
                          Math.max(0, Math.min(60, Number(e.target.value) || 0)),
                        )
                      }
                      className="w-full bg-[#13110f] border border-[#3d352c] rounded-md px-2 py-1.5 font-mono text-xs text-[#f2ece2] tabular-nums focus:outline-none focus:border-[#c89b54]"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Special Rules */}
            <div className="space-y-2 border-t border-[#26211c] pt-4">
              <p className="text-xs font-semibold text-[#b8ab96]">Reglas clásicas adaptadas</p>
              <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                <span className="text-xs text-[#dfd5c5]">
                  {variant === 'jumbo16'
                    ? 'Enroque doble (e↔a y l↔p)'
                    : 'Enroque 5×5 (e1→c1 / a1→d1)'}
                </span>
                <input
                  type="checkbox"
                  checked={rules.allowCastling}
                  onChange={(e) =>
                    onRulesChange({ ...rules, allowCastling: e.target.checked })
                  }
                  className="accent-[#c89b54] w-4 h-4 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                <span className="text-xs text-[#dfd5c5]">Doble paso y captura al paso</span>
                <input
                  type="checkbox"
                  checked={rules.allowDoubleStep}
                  onChange={(e) =>
                    onRulesChange({ ...rules, allowDoubleStep: e.target.checked })
                  }
                  className="accent-[#c89b54] w-4 h-4 cursor-pointer"
                />
              </label>
            </div>

            {/* Start / Apply */}
            <button
              type="button"
              onClick={onStartNewGame}
              className="w-full py-2.5 px-4 rounded-lg bg-[#c89b54] hover:bg-[#d9b06b] text-[#13110f] text-sm font-semibold transition-colors cursor-pointer"
            >
              Iniciar nueva partida
            </button>

            {/* Scoreboard summary */}
            {scoreboard.totalGames > 0 && (
              <div className="border-t border-[#26211c] pt-3 flex items-center justify-between text-xs text-[#9b8e7b]">
                <div className="flex items-center gap-2 font-mono tabular-nums">
                  <span>B {scoreboard.whiteWins}</span>
                  <span aria-hidden="true">·</span>
                  <span>T {scoreboard.draws}</span>
                  <span aria-hidden="true">·</span>
                  <span>N {scoreboard.blackWins}</span>
                </div>
                <button
                  type="button"
                  onClick={onResetScoreboard}
                  className="text-[11px] hover:text-[#dfd5c5] underline underline-offset-2 cursor-pointer"
                >
                  Reiniciar marcador
                </button>
              </div>
            )}
          </>
        )}

        {activeTab === 'moves' && (
          <div className="space-y-4">
            {/* Engine analysis readout */}
            {telemetry && (
              <div className="pb-3 border-b border-[#26211c] space-y-2">
                <div className="flex items-center justify-between text-xs text-[#9b8e7b]">
                  <span>Análisis del motor</span>
                  <span className="font-mono tabular-nums text-[#dfd5c5]">
                    Prof. {telemetry.depth} · {Math.round(telemetry.nps / 1000)}k n/s
                  </span>
                </div>

                {telemetry.multiPvLines && telemetry.multiPvLines.length > 1 ? (
                  <div className="space-y-1.5">
                    {telemetry.multiPvLines.map((line) => {
                      const label =
                        line.isMate && line.mateIn !== null
                          ? `M${Math.abs(line.mateIn)}`
                          : `${line.scoreCp > 0 ? '+' : ''}${(line.scoreCp / 100).toFixed(2)}`;
                      return (
                        <div
                          key={line.rank}
                          className="flex items-baseline gap-2 text-[11px] font-mono bg-[#13110f] border border-[#26211c] rounded px-2 py-1"
                        >
                          <span className="text-[#7c705f] shrink-0">#{line.rank}</span>
                          <span className="text-[#d9b06b] font-semibold shrink-0 tabular-nums w-12">
                            {label}
                          </span>
                          <span className="text-[#dfd5c5] truncate">{line.pv.join(' ')}</span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  telemetry.pv.length > 0 && (
                    <p className="font-mono text-[11px] text-[#d9b06b] truncate">
                      Línea: {telemetry.pv.join(' ')}
                    </p>
                  )
                )}
              </div>
            )}

            {/* Move list */}
            <div className="space-y-1 max-h-[340px] overflow-y-auto thin-scroll pr-1">
              {moveRows.length === 0 ? (
                <p className="text-sm text-[#8d806c] py-8 text-center">
                  Aún no hay jugadas registradas.
                </p>
              ) : (
                moveRows.map((row) => (
                  <div
                    key={row.num}
                    className="grid grid-cols-[32px_1fr_1fr] items-center gap-1 text-xs font-mono"
                  >
                    <span className="text-[#7c705f] tabular-nums">{row.num}.</span>
                    <button
                      type="button"
                      onClick={() => row.whiteIdx !== undefined && onSelectHistoryIndex(row.whiteIdx)}
                      className={`text-left px-2 py-1 rounded transition-colors cursor-pointer ${
                        effectiveActiveIdx === row.whiteIdx
                          ? 'bg-[#c89b54]/25 text-[#f8f3ea] font-semibold'
                          : 'text-[#dfd5c5] hover:bg-[#26211c]'
                      }`}
                    >
                      {row.white?.san}
                    </button>
                    {row.black ? (
                      <button
                        type="button"
                        onClick={() =>
                          row.blackIdx !== undefined && onSelectHistoryIndex(row.blackIdx)
                        }
                        className={`text-left px-2 py-1 rounded transition-colors cursor-pointer ${
                          effectiveActiveIdx === row.blackIdx
                            ? 'bg-[#c89b54]/25 text-[#f8f3ea] font-semibold'
                            : 'text-[#dfd5c5] hover:bg-[#26211c]'
                        }`}
                      >
                        {row.black.san}
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>
                ))
              )}
              <div ref={moveListEndRef} />
            </div>

            {/* Export / FEN */}
            <div className="border-t border-[#26211c] pt-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleCopyMoves}
                  className="flex items-center gap-1.5 text-xs font-medium text-[#dfd5c5] hover:text-[#d9b06b] transition-colors cursor-pointer"
                >
                  {copiedPgn ? <Check className="w-3.5 h-3.5 text-[#8fb892]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedPgn ? 'Jugadas copiadas' : 'Copiar jugadas'}
                </button>
                <button
                  type="button"
                  onClick={handleCopyFen}
                  className="flex items-center gap-1.5 text-xs font-medium text-[#dfd5c5] hover:text-[#d9b06b] transition-colors cursor-pointer"
                >
                  {copiedFen ? <Check className="w-3.5 h-3.5 text-[#8fb892]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedFen ? 'FEN copiado' : 'Copiar FEN'}
                </button>
              </div>
              <p className="font-mono text-[10px] text-[#8d806c] bg-[#13110f] border border-[#26211c] rounded-md px-2.5 py-2 break-all">
                {currentFen}
              </p>
            </div>
          </div>
        )}

        {activeTab === 'history' && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#f2ece2]">Autoplay e historial</p>
                <span className="font-mono text-xs text-[#d9b06b] tabular-nums">
                  {autoplaySpeedSec.toFixed(1)} s / jugada
                </span>
              </div>
              <div className="grid grid-cols-6 gap-1">
                {[0.8, 1.5, 2.5, 4.0, 6.0, 8.0].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onAutoplaySpeedChange(sec)}
                    className={`py-1 rounded text-[10px] font-mono font-semibold border transition-colors cursor-pointer ${
                      Math.abs(autoplaySpeedSec - sec) < 0.05
                        ? 'bg-[#c89b54] border-[#c89b54] text-[#13110f]'
                        : 'bg-[#13110f] border-[#2c2620] text-[#b8ab96] hover:text-[#f2ece2]'
                    }`}
                  >
                    {sec.toFixed(sec % 1 === 0 ? 0 : 1)}s
                  </button>
                ))}
              </div>
              <input
                type="range"
                min={0.4}
                max={8.0}
                step={0.1}
                value={autoplaySpeedSec}
                onChange={(e) => onAutoplaySpeedChange(Number(e.target.value))}
                className="w-full brass-slider"
              />

              {/* Quick VoiceTeamFilter selector for Autoplay / PGN replay */}
              <div className="pt-2 space-y-1.5 border-t border-[#26211c]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#b8ab96]">
                    Voces en Autoplay
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onVoiceSettingsChange({ ...voiceSettings, enabled: !voiceSettings.enabled })
                    }
                    className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border cursor-pointer ${
                      voiceSettings.enabled
                        ? 'bg-[#2a231c] border-[#c89b54] text-[#d9b06b]'
                        : 'bg-[#13110f] border-[#2c2620] text-[#7c705f]'
                    }`}
                  >
                    {voiceSettings.enabled ? (
                      <>
                        <Mic className="w-3 h-3" />
                        Activas
                      </>
                    ) : (
                      <>
                        <MicOff className="w-3 h-3" />
                        Silencio
                      </>
                    )}
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {VOICE_FILTER_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onVoiceSettingsChange({ ...voiceSettings, filter: opt.id })
                      }
                      className={`py-1.5 px-1 rounded text-[10px] font-semibold border transition-colors whitespace-nowrap truncate cursor-pointer ${
                        voiceSettings.filter === opt.id
                          ? 'bg-[#c89b54] border-[#c89b54] text-[#13110f]'
                          : 'bg-[#13110f] border-[#26211c] text-[#9b8e7b] hover:text-[#dfd5c5]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!canSaveCurrent}
                onClick={onSaveCurrentGame}
                className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg bg-[#26211c] hover:bg-[#352d25] disabled:opacity-40 border border-[#3d352c] text-xs font-medium text-[#f2ece2] cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-[#c89b54]" />
                Guardar actual
              </button>
              <button
                type="button"
                disabled={!canSaveCurrent}
                onClick={onStartAutoplayCurrent}
                className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg bg-[#c89b54] hover:bg-[#d9b06b] disabled:opacity-40 text-xs font-semibold text-[#13110f] cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Autoplay actual
              </button>
            </div>

            <div className="border-t border-[#26211c] pt-3 space-y-2">
              <p className="text-[11px] font-semibold text-[#9b8e7b]">
                Partidas guardadas ({savedGames.length})
              </p>
              {savedGames.length === 0 ? (
                <p className="text-xs text-[#8d806c] py-6 text-center leading-relaxed">
                  Las partidas terminadas se guardan automáticamente aquí para verlas en autoplay.
                </p>
              ) : (
                <div className="space-y-2 max-h-[380px] overflow-y-auto thin-scroll pr-1">
                  {savedGames.map((g) => (
                    <div
                      key={g.id}
                      className="p-2.5 rounded-lg bg-[#13110f] border border-[#26211c] space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#f2ece2] truncate">
                            {g.whiteName} vs {g.blackName}
                          </p>
                          <p className="text-[11px] text-[#9b8e7b] font-mono tabular-nums">
                            {g.variant === 'jumbo16' ? '16×16' : '5×5'} · {g.moves.length} jug. ·{' '}
                            {new Date(g.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteSavedGame(g.id)}
                          className="p-1 text-[#7c705f] hover:text-[#e09d97] cursor-pointer shrink-0"
                          title="Eliminar partida"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#d9b06b] truncate">{g.resultLabel}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onPlaySavedGame(g, false)}
                            className="px-2 py-1 rounded bg-[#221e1a] hover:bg-[#2c2620] border border-[#3d352c] text-[10px] font-semibold text-[#dfd5c5] cursor-pointer"
                          >
                            Ver
                          </button>
                          <button
                            type="button"
                            onClick={() => onPlaySavedGame(g, true)}
                            className="flex items-center gap-1 px-2 py-1 rounded bg-[#c89b54] hover:bg-[#d9b06b] text-[10px] font-semibold text-[#13110f] cursor-pointer"
                          >
                            <Play className="w-2.5 h-2.5" />
                            Autoplay
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'uci' && (
          <div className="space-y-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#f2ece2]">
                Configuración Fairy-Stockfish (UCI)
              </p>
              <p className="text-[11px] text-[#9b8e7b] leading-relaxed">
                {fairyAvailable
                  ? 'Los cambios se aplican automáticamente en la siguiente jugada del motor.'
                  : 'Se guardan localmente y se aplican automáticamente al abrir el APK Android.'}
              </p>
            </div>

            {/* Hash */}
            <div className="space-y-2 border-t border-[#26211c] pt-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#b8ab96] font-medium">Hash (memoria tabla)</span>
                <span className="font-mono text-[#d9b06b] tabular-nums">{fairyUci.hashMb} MB</span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {HASH_PRESETS.map((mb) => (
                  <button
                    key={mb}
                    type="button"
                    onClick={() => onFairyUciChange({ ...fairyUci, hashMb: mb })}
                    className={`py-1 rounded text-[10px] font-mono font-semibold border transition-colors cursor-pointer ${
                      fairyUci.hashMb === mb
                        ? 'bg-[#c89b54] border-[#c89b54] text-[#13110f]'
                        : 'bg-[#13110f] border-[#2c2620] text-[#b8ab96] hover:text-[#f2ece2]'
                    }`}
                  >
                    {mb}
                  </button>
                ))}
              </div>
              <input
                type="range"
                min={16}
                max={512}
                step={16}
                value={Math.min(512, fairyUci.hashMb)}
                onChange={(e) => onFairyUciChange({ ...fairyUci, hashMb: Number(e.target.value) })}
                className="w-full brass-slider"
              />
              <p className="text-[10px] text-[#8d806c]">
                Máximo 512 MB · en Motor vs Motor se sugiere 256 MB.
              </p>
            </div>

            {/* Threads */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#b8ab96] font-medium">Threads (núcleos CPU)</span>
                <span className="font-mono text-[#d9b06b] tabular-nums">
                  {fairyUci.threads} {fairyUci.threads === 1 ? 'núcleo' : 'núcleos'}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {THREAD_PRESETS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => onFairyUciChange({ ...fairyUci, threads: n })}
                    className={`py-1.5 rounded text-xs font-mono font-semibold border transition-colors cursor-pointer ${
                      fairyUci.threads === n
                        ? 'bg-[#c89b54] border-[#c89b54] text-[#13110f]'
                        : 'bg-[#13110f] border-[#2c2620] text-[#b8ab96] hover:text-[#f2ece2]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <input
                type="range"
                min={1}
                max={8}
                step={1}
                value={fairyUci.threads}
                onChange={(e) => onFairyUciChange({ ...fairyUci, threads: Number(e.target.value) })}
                className="w-full brass-slider"
              />
            </div>

            {/* MultiPV */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#b8ab96] font-medium">MultiPV (líneas candidatas)</span>
                <span className="font-mono text-[#d9b06b] tabular-nums">{fairyUci.multiPv}</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[1, 2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => onFairyUciChange({ ...fairyUci, multiPv: n })}
                    className={`py-1.5 rounded text-xs font-mono font-semibold border transition-colors cursor-pointer ${
                      fairyUci.multiPv === n
                        ? 'bg-[#2a231c] border-[#c89b54] text-[#f2ece2]'
                        : 'bg-[#13110f] border-[#26211c] text-[#9b8e7b] hover:text-[#dfd5c5]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            {/* Contempt */}
            <div className="space-y-1.5 border-t border-[#26211c] pt-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#b8ab96] font-medium">Contempt (evitar tablas)</span>
                <span className="font-mono text-[#d9b06b] tabular-nums">
                  {fairyUci.contempt > 0 ? `+${fairyUci.contempt}` : fairyUci.contempt}
                </span>
              </div>
              <input
                type="range"
                min={-100}
                max={100}
                step={5}
                value={fairyUci.contempt}
                onChange={(e) => onFairyUciChange({ ...fairyUci, contempt: Number(e.target.value) })}
                className="w-full brass-slider"
              />
            </div>

            {/* Time tuning */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="uci-overhead" className="text-[11px] text-[#b8ab96] block">
                  Move Overhead (ms)
                </label>
                <input
                  id="uci-overhead"
                  type="number"
                  min={10}
                  max={500}
                  step={10}
                  value={fairyUci.moveOverheadMs}
                  onChange={(e) =>
                    onFairyUciChange({
                      ...fairyUci,
                      moveOverheadMs: Math.max(10, Math.min(500, Number(e.target.value) || 10)),
                    })
                  }
                  className="w-full bg-[#13110f] border border-[#3d352c] rounded-md px-2 py-1.5 font-mono text-xs text-[#f2ece2] tabular-nums focus:outline-none focus:border-[#c89b54]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="uci-slowmover" className="text-[11px] text-[#b8ab96] block">
                  Slow Mover (%)
                </label>
                <input
                  id="uci-slowmover"
                  type="number"
                  min={10}
                  max={200}
                  step={5}
                  value={fairyUci.slowMover}
                  onChange={(e) =>
                    onFairyUciChange({
                      ...fairyUci,
                      slowMover: Math.max(10, Math.min(200, Number(e.target.value) || 100)),
                    })
                  }
                  className="w-full bg-[#13110f] border border-[#3d352c] rounded-md px-2 py-1.5 font-mono text-xs text-[#f2ece2] tabular-nums focus:outline-none focus:border-[#c89b54]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="uci-minthink" className="text-[11px] text-[#b8ab96] block">
                  Min. Think (ms)
                </label>
                <input
                  id="uci-minthink"
                  type="number"
                  min={20}
                  max={1000}
                  step={10}
                  value={fairyUci.minThinkingTimeMs}
                  onChange={(e) =>
                    onFairyUciChange({
                      ...fairyUci,
                      minThinkingTimeMs: Math.max(20, Math.min(1000, Number(e.target.value) || 20)),
                    })
                  }
                  className="w-full bg-[#13110f] border border-[#3d352c] rounded-md px-2 py-1.5 font-mono text-xs text-[#f2ece2] tabular-nums focus:outline-none focus:border-[#c89b54]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="uci-depth" className="text-[11px] text-[#b8ab96] block">
                  Prof. fija (0=auto)
                </label>
                <input
                  id="uci-depth"
                  type="number"
                  min={0}
                  max={24}
                  value={fairyUci.fixedDepth}
                  onChange={(e) =>
                    onFairyUciChange({
                      ...fairyUci,
                      fixedDepth: Math.max(0, Math.min(24, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-full bg-[#13110f] border border-[#3d352c] rounded-md px-2 py-1.5 font-mono text-xs text-[#f2ece2] tabular-nums focus:outline-none focus:border-[#c89b54]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="uci-movetime" className="text-[11px] text-[#b8ab96] block">
                Tiempo fijo por jugada en ms (0 = usar reloj)
              </label>
              <input
                id="uci-movetime"
                type="number"
                min={0}
                max={30000}
                step={100}
                value={fairyUci.fixedMoveTimeMs}
                onChange={(e) =>
                  onFairyUciChange({
                    ...fairyUci,
                    fixedMoveTimeMs: Math.max(0, Math.min(30000, Number(e.target.value) || 0)),
                  })
                }
                className="w-full bg-[#13110f] border border-[#3d352c] rounded-md px-2 py-1.5 font-mono text-xs text-[#f2ece2] tabular-nums focus:outline-none focus:border-[#c89b54]"
              />
            </div>

            {/* Skill & Elo overrides */}
            <div className="space-y-2.5 border-t border-[#26211c] pt-3">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-xs text-[#dfd5c5]">Skill Level manual (-20 a 20)</span>
                <input
                  type="checkbox"
                  checked={fairyUci.useSkillOverride}
                  onChange={(e) =>
                    onFairyUciChange({ ...fairyUci, useSkillOverride: e.target.checked })
                  }
                  className="accent-[#c89b54] w-4 h-4 cursor-pointer"
                />
              </label>
              {fairyUci.useSkillOverride && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-mono text-[#d9b06b] tabular-nums">
                    <span>Skill Level</span>
                    <span>{fairyUci.skillLevel}</span>
                  </div>
                  <input
                    type="range"
                    min={-20}
                    max={20}
                    step={1}
                    value={fairyUci.skillLevel}
                    onChange={(e) =>
                      onFairyUciChange({ ...fairyUci, skillLevel: Number(e.target.value) })
                    }
                    className="w-full brass-slider"
                  />
                </div>
              )}

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-xs text-[#dfd5c5]">Limitar por Elo (UCI_LimitStrength)</span>
                <input
                  type="checkbox"
                  checked={fairyUci.limitStrength}
                  onChange={(e) =>
                    onFairyUciChange({ ...fairyUci, limitStrength: e.target.checked })
                  }
                  className="accent-[#c89b54] w-4 h-4 cursor-pointer"
                />
              </label>
              {fairyUci.limitStrength && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-mono text-[#d9b06b] tabular-nums">
                    <span>UCI_Elo</span>
                    <span>{fairyUci.uciElo}</span>
                  </div>
                  <input
                    type="range"
                    min={500}
                    max={2850}
                    step={25}
                    value={fairyUci.uciElo}
                    onChange={(e) =>
                      onFairyUciChange({ ...fairyUci, uciElo: Number(e.target.value) })
                    }
                    className="w-full brass-slider"
                  />
                </div>
              )}
            </div>

            {/* Toggles: Ponder & NNUE */}
            <div className="space-y-2 border-t border-[#26211c] pt-3">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <span className="text-xs text-[#dfd5c5] block">Ponder</span>
                  <span className="text-[10px] text-[#8d806c]">
                    Apagado por defecto (ahorra batería y calor)
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={fairyUci.ponder}
                  onChange={(e) => onFairyUciChange({ ...fairyUci, ponder: e.target.checked })}
                  className="accent-[#c89b54] w-4 h-4 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <span className="text-xs text-[#dfd5c5] block">Use NNUE</span>
                  <span className="text-[10px] text-[#8d806c]">
                    Opcional (en 5×5 la evaluación clásica va genial)
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={fairyUci.useNnue}
                  onChange={(e) => onFairyUciChange({ ...fairyUci, useNnue: e.target.checked })}
                  className="accent-[#c89b54] w-4 h-4 cursor-pointer"
                />
              </label>
            </div>

            {/* Utility buttons */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onClearHash();
                  setHashClearedMsg(true);
                  window.setTimeout(() => setHashClearedMsg(false), 1500);
                }}
                className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg bg-[#26211c] hover:bg-[#352d25] border border-[#3d352c] text-xs font-medium text-[#dfd5c5] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {hashClearedMsg ? 'Hash limpio' : 'Clear Hash'}
              </button>
              <button
                type="button"
                onClick={() => onFairyUciChange(DEFAULT_FAIRY_UCI_CONFIG)}
                className="py-2 px-2 rounded-lg bg-[#13110f] hover:bg-[#26211c] border border-[#2c2620] text-xs font-medium text-[#b8ab96] hover:text-[#f2ece2] cursor-pointer"
              >
                Por defecto
              </button>
            </div>
          </div>
        )}

        {activeTab === 'options' && (
          <div className="space-y-5">
            {/* 3 Board Themes (Mesas) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#b8ab96]">Mesas (3 tableros)</p>
                <button
                  type="button"
                  onClick={onRandomizeAppearance}
                  className="flex items-center gap-1 text-[11px] font-medium text-[#d9b06b] hover:text-[#f0d096] cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  Cambiar azar
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {BOARD_THEMES.map((theme) => {
                  const selected = appearance.boardTheme === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() =>
                        onAppearanceChange({ ...appearance, boardTheme: theme.id })
                      }
                      className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#2a231c] border-[#c89b54]'
                          : 'bg-[#13110f] border-[#26211c] hover:border-[#3d352c]'
                      }`}
                    >
                      <div
                        className="w-full h-9 rounded-md overflow-hidden grid grid-cols-2 grid-rows-2 mb-1.5 border border-black/30"
                        style={{ outlineColor: theme.frameSwatch }}
                      >
                        <div style={{ backgroundColor: theme.lightSwatch }} />
                        <div style={{ backgroundColor: theme.darkSwatch }} />
                        <div style={{ backgroundColor: theme.darkSwatch }} />
                        <div style={{ backgroundColor: theme.lightSwatch }} />
                      </div>
                      <p className="text-[11px] font-semibold text-[#f2ece2] leading-tight truncate">
                        {theme.name}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3 Piece Sets */}
            <div className="space-y-2 border-t border-[#26211c] pt-4">
              <p className="text-xs font-semibold text-[#b8ab96]">Sets de piezas (3 colores)</p>
              <div className="space-y-1.5">
                {PIECE_SETS.map((set) => {
                  const selected = appearance.pieceSet === set.id;
                  return (
                    <button
                      key={set.id}
                      type="button"
                      onClick={() =>
                        onAppearanceChange({ ...appearance, pieceSet: set.id })
                      }
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#2a231c] border-[#c89b54]'
                          : 'bg-[#13110f] border-[#26211c] hover:border-[#3d352c]'
                      }`}
                    >
                      <div>
                        <p className="text-xs font-semibold text-[#f2ece2]">{set.name}</p>
                        <p className="text-[11px] text-[#9b8e7b]">{set.desc}</p>
                      </div>
                      <div className="flex items-center -space-x-1 shrink-0">
                        <div className="w-7 h-7">
                          <ChessPiece code={5} pieceSet={set.id} />
                        </div>
                        <div className="w-7 h-7">
                          <ChessPiece code={-5} pieceSet={set.id} />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Auto-rotate every 5 minutes */}
            <div className="space-y-2 border-t border-[#26211c] pt-4">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <span className="text-xs font-medium text-[#f2ece2] block">
                    Cambio aleatorio automático
                  </span>
                  <span className="text-[11px] text-[#8d806c]">
                    Rota mesa y piezas automáticamente
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={appearance.autoRotate}
                  onChange={(e) =>
                    onAppearanceChange({ ...appearance, autoRotate: e.target.checked })
                  }
                  className="accent-[#c89b54] w-4 h-4 cursor-pointer"
                />
              </label>

              {appearance.autoRotate && (
                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  {[1, 5, 10].map((min) => (
                    <button
                      key={min}
                      type="button"
                      onClick={() =>
                        onAppearanceChange({ ...appearance, rotateIntervalMinutes: min })
                      }
                      className={`py-1.5 rounded text-[11px] font-semibold border transition-colors cursor-pointer ${
                        appearance.rotateIntervalMinutes === min
                          ? 'bg-[#2a231c] border-[#c89b54] text-[#f2ece2]'
                          : 'bg-[#13110f] border-[#26211c] text-[#9b8e7b] hover:text-[#dfd5c5]'
                      }`}
                    >
                      Cada {min} min
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Piece sound effects */}
            <div className="flex items-center justify-between gap-3 border-t border-[#26211c] pt-4">
              <div className="flex items-center gap-2.5">
                {audioSettings.sfxEnabled ? (
                  <Volume2 className="w-4 h-4 text-[#c89b54]" />
                ) : (
                  <VolumeX className="w-4 h-4 text-[#8d806c]" />
                )}
                <div>
                  <p className="text-sm font-medium text-[#f2ece2]">Sonidos de piezas</p>
                  <p className="text-xs text-[#8d806c]">Madera, captura, jaque y mate</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={audioSettings.sfxEnabled}
                onChange={(e) =>
                  onAudioSettingsChange({ ...audioSettings, sfxEnabled: e.target.checked })
                }
                className="accent-[#c89b54] w-4 h-4 cursor-pointer"
              />
            </div>

            {/* Rhythmic pulse options */}
            <div className="space-y-2.5 border-t border-[#26211c] pt-4">
              <div className="flex items-center gap-2">
                <Music2 className="w-4 h-4 text-[#c89b54]" />
                <p className="text-xs font-semibold text-[#b8ab96]">Acompañamiento rítmico opcional</p>
              </div>
              <div className="space-y-1.5">
                {RHYTHM_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onAudioSettingsChange({ ...audioSettings, rhythmStyle: opt.id })
                    }
                    className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                      audioSettings.rhythmStyle === opt.id
                        ? 'bg-[#2a231c] border-[#c89b54]'
                        : 'bg-[#13110f] border-[#26211c] hover:border-[#3d352c]'
                    }`}
                  >
                    <p className="text-xs font-semibold text-[#f2ece2]">{opt.title}</p>
                    <p className="text-[11px] text-[#9b8e7b]">{opt.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* BPM */}
            <div className="space-y-2 border-t border-[#26211c] pt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#b8ab96] font-medium">Tempo del ritmo</span>
                <span className="font-mono text-[#d9b06b] tabular-nums">{audioSettings.bpm} BPM</span>
              </div>
              <input
                type="range"
                min={60}
                max={140}
                step={2}
                value={audioSettings.bpm}
                onChange={(e) =>
                  onAudioSettingsChange({ ...audioSettings, bpm: Number(e.target.value) })
                }
                className="w-full brass-slider"
              />
            </div>

            {/* Volume */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#b8ab96] font-medium">Volumen general</span>
                <span className="font-mono text-[#d9b06b] tabular-nums">
                  {Math.round(audioSettings.volume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={audioSettings.volume}
                onChange={(e) =>
                  onAudioSettingsChange({ ...audioSettings, volume: Number(e.target.value) })
                }
                className="w-full brass-slider"
              />
            </div>

            <button
              type="button"
              onClick={onPreviewBeat}
              className="w-full py-2 px-3 rounded-lg bg-[#26211c] hover:bg-[#352d25] border border-[#3d352c] text-xs font-semibold text-[#f2ece2] transition-colors cursor-pointer"
            >
              Probar pulso rítmico
            </button>

            {/* Voces Épicas de Piezas */}
            <div className="space-y-3 border-t border-[#26211c] pt-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {voiceSettings.enabled ? (
                    <Mic className="w-4 h-4 text-[#c89b54]" />
                  ) : (
                    <MicOff className="w-4 h-4 text-[#8d806c]" />
                  )}
                  <div>
                    <p className="text-sm font-medium text-[#f2ece2]">Voces épicas de piezas</p>
                    <p className="text-xs text-[#8d806c]">Frases cortas sin saturación</p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={voiceSettings.enabled}
                  onChange={(e) =>
                    onVoiceSettingsChange({ ...voiceSettings, enabled: e.target.checked })
                  }
                  className="accent-[#c89b54] w-4 h-4 cursor-pointer"
                />
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#b8ab96]">Quién habla</p>
                <div className="space-y-1.5">
                  {VOICE_FILTER_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onVoiceSettingsChange({ ...voiceSettings, filter: opt.id })
                      }
                      className={`w-full text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                        voiceSettings.filter === opt.id
                          ? 'bg-[#2a231c] border-[#c89b54]'
                          : 'bg-[#13110f] border-[#26211c] hover:border-[#3d352c]'
                      }`}
                    >
                      <p className="text-xs font-semibold text-[#f2ece2]">{opt.label}</p>
                      <p className="text-[11px] text-[#9b8e7b]">{opt.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {voiceSettings.filter !== VoiceTeamFilter.AMBOS_BANDOS && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-[#b8ab96]">
                    Bando preferido (Motor vs Motor / 2 jugadores / empates)
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { color: 'w', label: 'Blancas', code: 6 },
                        { color: 'b', label: 'Negras', code: -6 },
                      ] as Array<{ color: Color; label: string; code: number }>
                    ).map((opt) => (
                      <button
                        key={opt.color}
                        type="button"
                        onClick={() =>
                          onVoiceSettingsChange({ ...voiceSettings, preferredSide: opt.color })
                        }
                        className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                          voiceSettings.preferredSide === opt.color
                            ? 'bg-[#2a231c] border-[#c89b54] text-[#f2ece2]'
                            : 'bg-[#13110f] border-[#26211c] text-[#9b8e7b] hover:text-[#dfd5c5]'
                        }`}
                      >
                        <div className="w-4 h-4">
                          <ChessPiece code={opt.code} pieceSet={appearance.pieceSet} />
                        </div>
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#b8ab96] font-medium">Volumen de voces</span>
                  <span className="font-mono text-[#d9b06b] tabular-nums">
                    {Math.round(voiceSettings.volume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={voiceSettings.volume}
                  onChange={(e) =>
                    onVoiceSettingsChange({ ...voiceSettings, volume: Number(e.target.value) })
                  }
                  className="w-full brass-slider"
                />
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-[#b8ab96]">
                  Probar voces (toque rápido)
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {PIECE_PREVIEW_CODES.map((code) => {
                    const prof = PIECE_VOICE_PROFILES[code];
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => onPreviewPieceVoice(code, VoiceContext.CHECK_OR_MATE)}
                        className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-[#13110f] hover:bg-[#26211c] border border-[#2c2620] text-left cursor-pointer"
                        title={PIECE_VOICE_LINES[code][VoiceContext.CHECK_OR_MATE]}
                      >
                        <div className="w-5 h-5 shrink-0">
                          <ChessPiece code={code} pieceSet={appearance.pieceSet} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-[#f2ece2] leading-tight">
                            {prof.name}
                          </p>
                          <p className="text-[9.5px] font-mono text-[#8d806c] truncate">
                            p:{prof.pitch.toFixed(2)} r:{prof.rate.toFixed(2)}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[10px] text-[#8d806c] leading-snug">
                  Usa TTS nativo con corte instantáneo. Opcional: si agregas clips en{' '}
                  <span className="font-mono text-[#b8ab96]">res/raw/</span> (ej.{' '}
                  <span className="font-mono text-[#b8ab96]">pawn_move.ogg</span>,{' '}
                  <span className="font-mono text-[#b8ab96]">knight_capture.ogg</span>,{' '}
                  <span className="font-mono text-[#b8ab96]">queen_check.ogg</span>), se usan con
                  latencia cero.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};

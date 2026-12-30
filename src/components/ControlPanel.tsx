import React from 'react';
import { Check, Copy, Music2, Volume2, VolumeX } from 'lucide-react';
import {
  AudioSettings,
  Color,
  ENGINE_LEVELS,
  EngineLevelId,
  GameMode,
  HistoryEntry,
  RhythmStyle,
  RuleOptions,
  ScoreboardStats,
  SearchTelemetry,
  TIME_PRESETS,
  TimeControlConfig,
} from '../chess/types';
import { ChessPiece } from './ChessPiece';

export type PanelTab = 'setup' | 'moves' | 'audio';

interface ControlPanelProps {
  activeTab: PanelTab;
  onTabChange: (tab: PanelTab) => void;
  mode: GameMode;
  onModeChange: (mode: GameMode) => void;
  humanColor: Color;
  onHumanColorChange: (color: Color) => void;
  whiteLevel: EngineLevelId;
  onWhiteLevelChange: (level: EngineLevelId) => void;
  blackLevel: EngineLevelId;
  onBlackLevelChange: (level: EngineLevelId) => void;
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
  audioSettings: AudioSettings;
  onAudioSettingsChange: (settings: AudioSettings) => void;
  onPreviewBeat: () => void;
  history: HistoryEntry[];
  viewIndex: number; // -1 = live end, else 0..history.length-1
  onSelectHistoryIndex: (idx: number) => void;
  currentFen: string;
  telemetry: SearchTelemetry | null;
  scoreboard: ScoreboardStats;
  onResetScoreboard: () => void;
  onStartNewGame: () => void;
}

const RHYTHM_OPTIONS: Array<{ id: RhythmStyle; title: string; desc: string }> = [
  { id: 'off', title: 'Apagado', desc: 'Solo efectos de piezas' },
  { id: 'wood', title: 'Pulso de madera', desc: 'Ritmo sutil tipo club clásico' },
  { id: 'bossa', title: 'Bossa sutil', desc: 'Marimba cálida y escobilla' },
  { id: 'clock', title: 'Latido reloj', desc: 'Cadencia mecánica de torneo' },
];

export const ControlPanel: React.FC<ControlPanelProps> = ({
  activeTab,
  onTabChange,
  mode,
  onModeChange,
  humanColor,
  onHumanColorChange,
  whiteLevel,
  onWhiteLevelChange,
  blackLevel,
  onBlackLevelChange,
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
  audioSettings,
  onAudioSettingsChange,
  onPreviewBeat,
  history,
  viewIndex,
  onSelectHistoryIndex,
  currentFen,
  telemetry,
  scoreboard,
  onResetScoreboard,
  onStartNewGame,
}) => {
  const [copiedFen, setCopiedFen] = React.useState(false);
  const [copiedPgn, setCopiedPgn] = React.useState(false);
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
      <div className="grid grid-cols-3 border-b border-[#2c2620] bg-[#161310] p-1 gap-1">
        {(
          [
            { id: 'setup', label: 'Partida' },
            { id: 'moves', label: `Jugadas (${history.length})` },
            { id: 'audio', label: 'Ritmo' },
          ] as Array<{ id: PanelTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onTabChange(tab.id)}
            className={`py-2 px-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap truncate cursor-pointer ${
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
      <div className="p-4 sm:p-5 flex-1 overflow-y-auto thin-scroll max-h-[620px] space-y-5">
        {activeTab === 'setup' && (
          <>
            {/* Mode Selector */}
            <div className="space-y-2">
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
                        <ChessPiece code={opt.code} />
                      </div>
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Engine level selectors */}
            {mode !== 'human_vs_human' && (
              <div className="space-y-3 border-t border-[#26211c] pt-4">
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
                <span className="text-xs text-[#dfd5c5]">Enroque 5×5 (e1→c1 / a1→d1)</span>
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
              <div className="pb-3 border-b border-[#26211c] space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[#9b8e7b]">
                  <span>Análisis del motor</span>
                  <span className="font-mono tabular-nums text-[#dfd5c5]">
                    Prof. {telemetry.depth} · {Math.round(telemetry.nps / 1000)}k n/s
                  </span>
                </div>
                {telemetry.pv.length > 0 && (
                  <p className="font-mono text-[11px] text-[#d9b06b] truncate">
                    Línea: {telemetry.pv.join(' ')}
                  </p>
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

        {activeTab === 'audio' && (
          <div className="space-y-5">
            {/* Piece sound effects */}
            <div className="flex items-center justify-between gap-3">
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
          </div>
        )}
      </div>
    </aside>
  );
};

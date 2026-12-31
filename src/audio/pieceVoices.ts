import { Color, GameMode, VoiceContext, VoiceTeamFilter } from '../chess/types';

export interface PieceVoiceProfile {
  absPieceCode: number; // 1=P, 2=N, 3=B, 4=R, 5=Q, 6=K
  name: string;
  rawPrefix: string; // res/raw/<rawPrefix>_<move|capture|check>.ogg
  pitch: number;
  rate: number;
}

export const PIECE_VOICE_PROFILES: Record<number, PieceVoiceProfile> = {
  1: { absPieceCode: 1, name: 'Peón', rawPrefix: 'pawn', pitch: 1.15, rate: 1.1 },
  2: { absPieceCode: 2, name: 'Caballo', rawPrefix: 'knight', pitch: 1.05, rate: 1.15 },
  3: { absPieceCode: 3, name: 'Alfil', rawPrefix: 'bishop', pitch: 0.95, rate: 1.0 },
  4: { absPieceCode: 4, name: 'Torre', rawPrefix: 'rook', pitch: 0.75, rate: 0.95 },
  5: { absPieceCode: 5, name: 'Dama', rawPrefix: 'queen', pitch: 1.1, rate: 0.95 },
  6: { absPieceCode: 6, name: 'Rey', rawPrefix: 'king', pitch: 0.7, rate: 0.88 },
};

export const PIECE_VOICE_LINES: Record<number, Record<VoiceContext, string>> = {
  1: {
    [VoiceContext.MOVE]: '¡Un paso más!',
    [VoiceContext.CAPTURE]: '¡Cayó!',
    [VoiceContext.CHECK_OR_MATE]: '¡Por la corona!',
  },
  2: {
    [VoiceContext.MOVE]: 'Por las sombras.',
    [VoiceContext.CAPTURE]: '¡Sorpresa!',
    [VoiceContext.CHECK_OR_MATE]: '¡No lo viste venir!',
  },
  3: {
    [VoiceContext.MOVE]: 'Línea despejada.',
    [VoiceContext.CAPTURE]: '¡Blanco exacto!',
    [VoiceContext.CHECK_OR_MATE]: 'Sentencia diagonal.',
  },
  4: {
    [VoiceContext.MOVE]: 'Abran paso.',
    [VoiceContext.CAPTURE]: '¡Aplastado!',
    [VoiceContext.CHECK_OR_MATE]: '¡Muro de hierro!',
  },
  5: {
    [VoiceContext.MOVE]: 'Es mi turno.',
    [VoiceContext.CAPTURE]: '¡Fuera de mi camino!',
    [VoiceContext.CHECK_OR_MATE]: '¡Se acabó el juego!',
  },
  6: {
    [VoiceContext.MOVE]: 'Mantengan la línea.',
    [VoiceContext.CAPTURE]: '¡Yo mismo me encargo!',
    [VoiceContext.CHECK_OR_MATE]: '¡Mi trono no cae!',
  },
};

export interface VoiceSubtitleEvent {
  absPieceCode: number;
  pieceName: string;
  color: Color;
  context: VoiceContext;
  text: string;
  clipName: string;
  timestamp: number;
}

export interface VoiceSpeakRequest {
  pieceCode: number; // signed: positive=White, negative=Black
  context: VoiceContext;
  volume: number; // 0..1
}

export interface PieceVoiceEngine {
  speak(req: VoiceSpeakRequest): void;
  stop(): void;
  setMuted(muted: boolean): void;
}

interface NativePieceVoicePlugin {
  isAvailable: () => Promise<{ available: boolean; mode?: string }>;
  speak: (options: {
    clipName: string;
    text: string;
    pitch: number;
    rate: number;
    volume: number;
  }) => Promise<{ ok: boolean }>;
  stop: () => Promise<{ ok: boolean }>;
  setMuted: (options: { muted: boolean }) => Promise<{ ok: boolean }>;
}

function getNativePieceVoicePlugin(): NativePieceVoicePlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as {
    Capacitor?: { Plugins?: { PieceVoice?: NativePieceVoicePlugin } };
  }).Capacitor;
  return cap?.Plugins?.PieceVoice || null;
}

export function resolveVoiceContext(
  isCheck: boolean,
  isCheckmate: boolean,
  captured: number,
): VoiceContext {
  if (isCheck || isCheckmate) return VoiceContext.CHECK_OR_MATE;
  if (captured !== 0) return VoiceContext.CAPTURE;
  return VoiceContext.MOVE;
}

export function getVoiceClipName(absPieceCode: number, context: VoiceContext): string {
  const profile = PIECE_VOICE_PROFILES[absPieceCode] || PIECE_VOICE_PROFILES[1];
  const suffix =
    context === VoiceContext.CHECK_OR_MATE
      ? 'check'
      : context === VoiceContext.CAPTURE
        ? 'capture'
        : 'move';
  return `${profile.rawPrefix}_${suffix}`;
}

export function getVoiceLine(absPieceCode: number, context: VoiceContext): string {
  const dict = PIECE_VOICE_LINES[absPieceCode] || PIECE_VOICE_LINES[1];
  return dict[context];
}

export function shouldPlayVoice(params: {
  enabled: boolean;
  filter: VoiceTeamFilter;
  moveColor: Color;
  mode: GameMode;
  humanColor: Color;
  preferredSide: Color;
  isReplay: boolean;
  winningSide: Color | null;
}): boolean {
  if (!params.enabled) return false;
  if (params.filter === VoiceTeamFilter.AMBOS_BANDOS) return true;

  if (params.filter === VoiceTeamFilter.BANDO_GANADOR) {
    if (params.winningSide) return params.moveColor === params.winningSide;
    const fallback =
      !params.isReplay && params.mode === 'human_vs_engine'
        ? params.humanColor
        : params.preferredSide;
    return params.moveColor === fallback;
  }

  // SOLO_MI_LADO
  const targetSide =
    !params.isReplay && params.mode === 'human_vs_engine'
      ? params.humanColor
      : params.preferredSide;
  return params.moveColor === targetSide;
}

class NativePieceVoiceEngine implements PieceVoiceEngine {
  private muted = false;

  speak(req: VoiceSpeakRequest): void {
    if (this.muted) return;
    const plugin = getNativePieceVoicePlugin();
    if (!plugin) return;
    const abs = Math.abs(req.pieceCode);
    const profile = PIECE_VOICE_PROFILES[abs];
    if (!profile) return;
    const text = getVoiceLine(abs, req.context);
    const clipName = getVoiceClipName(abs, req.context);
    const volume = Math.max(0, Math.min(1, req.volume));
    plugin
      .speak({
        clipName,
        text,
        pitch: profile.pitch,
        rate: profile.rate,
        volume,
      })
      .catch(() => {
        // Ignore transient native bridge errors
      });
  }

  stop(): void {
    const plugin = getNativePieceVoicePlugin();
    plugin?.stop().catch(() => {});
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    const plugin = getNativePieceVoicePlugin();
    plugin?.setMuted({ muted }).catch(() => {});
    if (muted) this.stop();
  }
}

class WebSpeechPieceVoiceEngine implements PieceVoiceEngine {
  private muted = false;
  private cachedEsVoice: SpeechSynthesisVoice | null = null;

  private pickSpanishVoice(): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return null;
    if (this.cachedEsVoice && voices.some((v) => v.voiceURI === this.cachedEsVoice?.voiceURI)) {
      return this.cachedEsVoice;
    }
    const preferred =
      voices.find((v) => v.lang.toLowerCase() === 'es-es') ||
      voices.find((v) => v.lang.toLowerCase() === 'es-mx') ||
      voices.find((v) => v.lang.toLowerCase() === 'es-us') ||
      voices.find((v) => v.lang.toLowerCase().startsWith('es'));
    this.cachedEsVoice = preferred || null;
    return this.cachedEsVoice;
  }

  speak(req: VoiceSpeakRequest): void {
    if (this.muted) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const abs = Math.abs(req.pieceCode);
    const profile = PIECE_VOICE_PROFILES[abs];
    if (!profile) return;
    const text = getVoiceLine(abs, req.context);

    try {
      // QUEUE_FLUSH equivalent: cut any previous phrase immediately
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'es-ES';
      const voice = this.pickSpanishVoice();
      if (voice) utterance.voice = voice;
      utterance.pitch = profile.pitch;
      utterance.rate = profile.rate;
      utterance.volume = Math.max(0, Math.min(1, req.volume));
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore browsers restricting speech synthesis
    }
  }

  stop(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.stop();
  }
}

class CompositePieceVoiceController {
  private readonly nativeEngine = new NativePieceVoiceEngine();
  private readonly webEngine = new WebSpeechPieceVoiceEngine();
  private subtitleListener: ((evt: VoiceSubtitleEvent) => void) | null = null;
  private muted = false;

  private getActiveEngine(): PieceVoiceEngine {
    return getNativePieceVoicePlugin() ? this.nativeEngine : this.webEngine;
  }

  setSubtitleListener(listener: ((evt: VoiceSubtitleEvent) => void) | null): void {
    this.subtitleListener = listener;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.nativeEngine.setMuted(muted);
    this.webEngine.setMuted(muted);
  }

  stop(): void {
    this.nativeEngine.stop();
    this.webEngine.stop();
  }

  speakMove(params: {
    pieceCode: number;
    isCheck: boolean;
    isCheckmate: boolean;
    captured: number;
    volume: number;
  }): VoiceSubtitleEvent | null {
    if (this.muted) return null;
    const abs = Math.abs(params.pieceCode);
    const profile = PIECE_VOICE_PROFILES[abs];
    if (!profile) return null;

    const context = resolveVoiceContext(params.isCheck, params.isCheckmate, params.captured);
    const text = getVoiceLine(abs, context);
    const clipName = getVoiceClipName(abs, context);
    const color: Color = params.pieceCode > 0 ? 'w' : 'b';

    this.getActiveEngine().speak({
      pieceCode: params.pieceCode,
      context,
      volume: params.volume,
    });

    const event: VoiceSubtitleEvent = {
      absPieceCode: abs,
      pieceName: profile.name,
      color,
      context,
      text,
      clipName,
      timestamp: Date.now(),
    };
    this.subtitleListener?.(event);
    return event;
  }

  previewPiece(absPieceCode: number, context: VoiceContext, volume: number): VoiceSubtitleEvent | null {
    const profile = PIECE_VOICE_PROFILES[absPieceCode];
    if (!profile) return null;
    const text = getVoiceLine(absPieceCode, context);
    const clipName = getVoiceClipName(absPieceCode, context);

    // Allow manual preview even if live voices are muted; live moves still guard on this.muted
    const engine = this.getActiveEngine();
    if (this.muted) engine.setMuted(false);
    engine.speak({ pieceCode: absPieceCode, context, volume });

    const event: VoiceSubtitleEvent = {
      absPieceCode,
      pieceName: profile.name,
      color: 'w',
      context,
      text,
      clipName,
      timestamp: Date.now(),
    };
    this.subtitleListener?.(event);
    return event;
  }
}

export const pieceVoice = new CompositePieceVoiceController();

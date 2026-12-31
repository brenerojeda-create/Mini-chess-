package com.gardner5x5.chess;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.SoundPool;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;

@CapacitorPlugin(name = "PieceVoice")
public class PieceVoicePlugin extends Plugin {

    public interface PieceVoiceEngine {
        void speak(String clipName, String text, float pitch, float rate, float volume);
        void stop();
        void setMuted(boolean muted);
        void shutdown();
    }

    /**
     * Default implementation: Native Android TextToSpeech with QUEUE_FLUSH
     * to immediately interrupt any prior phrase during rapid play.
     */
    private static class TtsPieceVoiceEngine implements PieceVoiceEngine, TextToSpeech.OnInitListener {
        private TextToSpeech tts;
        private volatile boolean ready = false;
        private volatile boolean muted = false;
        private final AtomicInteger utteranceSeq = new AtomicInteger(1);

        TtsPieceVoiceEngine(Context context) {
            try {
                tts = new TextToSpeech(context.getApplicationContext(), this);
            } catch (Exception ignored) {
                tts = null;
            }
        }

        @Override
        public void onInit(int status) {
            if (status != TextToSpeech.SUCCESS || tts == null) {
                ready = false;
                return;
            }
            try {
                Locale[] candidates = new Locale[] {
                    new Locale("es", "ES"),
                    new Locale("es", "MX"),
                    new Locale("es", "US"),
                    new Locale("es")
                };
                boolean localeSet = false;
                for (Locale loc : candidates) {
                    int res = tts.setLanguage(loc);
                    if (res != TextToSpeech.LANG_MISSING_DATA && res != TextToSpeech.LANG_NOT_SUPPORTED) {
                        localeSet = true;
                        break;
                    }
                }
                if (!localeSet) {
                    tts.setLanguage(Locale.getDefault());
                }

                AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_GAME)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build();
                tts.setAudioAttributes(attrs);
                ready = true;
            } catch (Exception ignored) {
                ready = false;
            }
        }

        @Override
        public void speak(String clipName, String text, float pitch, float rate, float volume) {
            if (muted || !ready || tts == null || text == null || text.isEmpty()) return;
            try {
                float clampedVol = Math.max(0.0f, Math.min(1.0f, volume));
                float clampedPitch = Math.max(0.5f, Math.min(2.0f, pitch));
                float clampedRate = Math.max(0.5f, Math.min(2.0f, rate));

                tts.setPitch(clampedPitch);
                tts.setSpeechRate(clampedRate);

                Bundle params = new Bundle();
                params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, clampedVol);
                String utteranceId = "pv_" + utteranceSeq.incrementAndGet();
                tts.speak(text, TextToSpeech.QUEUE_FLUSH, params, utteranceId);
            } catch (Exception ignored) {
                // Keep UI responsive even if TTS service restarts
            }
        }

        @Override
        public void stop() {
            if (tts == null) return;
            try {
                tts.stop();
            } catch (Exception ignored) {
                // ignore
            }
        }

        @Override
        public void setMuted(boolean muted) {
            this.muted = muted;
            if (muted) stop();
        }

        @Override
        public void shutdown() {
            ready = false;
            if (tts != null) {
                try {
                    tts.stop();
                    tts.shutdown();
                } catch (Exception ignored) {
                    // ignore
                }
                tts = null;
            }
        }
    }

    /**
     * Optional zero-latency SoundPool engine for custom voice clips in res/raw/
     * Naming convention (no extension in identifier lookup):
     *   pawn_move.ogg, knight_capture.ogg, queen_check.ogg, etc.
     * Automatically falls back to TtsPieceVoiceEngine whenever a clip is missing.
     */
    private static class SoundPoolPieceVoiceEngine implements PieceVoiceEngine {
        private final Context appContext;
        private final PieceVoiceEngine fallbackTts;
        private final SoundPool soundPool;
        private final Map<String, Integer> clipToSoundId = new HashMap<>();
        private final Map<Integer, String> soundIdToClip = new HashMap<>();
        private final Set<Integer> loadedSoundIds = new HashSet<>();
        private final Map<String, Integer> resIdCache = new HashMap<>();
        private final Map<String, PendingPlay> pendingPlays = new HashMap<>();
        private volatile boolean muted = false;
        private volatile int activeStreamId = 0;
        private volatile String latestClipRequested = "";

        private static class PendingPlay {
            final String text;
            final float pitch;
            final float rate;
            final float volume;

            PendingPlay(String text, float pitch, float rate, float volume) {
                this.text = text;
                this.pitch = pitch;
                this.rate = rate;
                this.volume = volume;
            }
        }

        SoundPoolPieceVoiceEngine(Context context, PieceVoiceEngine fallbackTts) {
            this.appContext = context.getApplicationContext();
            this.fallbackTts = fallbackTts;

            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_GAME)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build();

            this.soundPool = new SoundPool.Builder()
                .setMaxStreams(1)
                .setAudioAttributes(attrs)
                .build();

            this.soundPool.setOnLoadCompleteListener((pool, sampleId, status) -> {
                String clip;
                PendingPlay pending;
                synchronized (this) {
                    clip = soundIdToClip.get(sampleId);
                    if (clip == null) return;
                    if (status == 0) {
                        loadedSoundIds.add(sampleId);
                    }
                    pending = pendingPlays.remove(clip);
                }

                if (pending == null || muted || !clip.equals(latestClipRequested)) return;

                if (status == 0) {
                    playLoadedStream(sampleId, pending.volume);
                } else {
                    fallbackTts.speak(clip, pending.text, pending.pitch, pending.rate, pending.volume);
                }
            });
        }

        private synchronized void playLoadedStream(int soundId, float volume) {
            if (activeStreamId != 0) {
                try {
                    soundPool.stop(activeStreamId);
                } catch (Exception ignored) {
                    // ignore
                }
                activeStreamId = 0;
            }
            fallbackTts.stop();
            float vol = Math.max(0.0f, Math.min(1.0f, volume));
            activeStreamId = soundPool.play(soundId, vol, vol, 1, 0, 1.0f);
        }

        private synchronized int resolveRawResId(String clipName) {
            if (clipName == null || clipName.isEmpty()) return 0;
            Integer cached = resIdCache.get(clipName);
            if (cached != null) return cached;
            int id = appContext.getResources().getIdentifier(
                clipName,
                "raw",
                appContext.getPackageName()
            );
            resIdCache.put(clipName, id);
            return id;
        }

        @Override
        public void speak(String clipName, String text, float pitch, float rate, float volume) {
            if (muted) return;
            latestClipRequested = clipName != null ? clipName : "";

            int resId = resolveRawResId(clipName);
            if (resId == 0) {
                // Stop any SoundPool clip and fall back seamlessly to TTS (QUEUE_FLUSH)
                stopSoundPoolOnly();
                fallbackTts.speak(clipName, text, pitch, rate, volume);
                return;
            }

            int soundId;
            boolean alreadyLoaded;
            synchronized (this) {
                Integer existing = clipToSoundId.get(clipName);
                if (existing != null) {
                    soundId = existing;
                    alreadyLoaded = loadedSoundIds.contains(soundId);
                } else {
                    soundId = soundPool.load(appContext, resId, 1);
                    clipToSoundId.put(clipName, soundId);
                    soundIdToClip.put(soundId, clipName);
                    alreadyLoaded = false;
                }
                if (!alreadyLoaded) {
                    pendingPlays.put(clipName, new PendingPlay(text, pitch, rate, volume));
                }
            }

            if (alreadyLoaded) {
                playLoadedStream(soundId, volume);
            } else {
                fallbackTts.stop();
            }
        }

        private synchronized void stopSoundPoolOnly() {
            if (activeStreamId != 0) {
                try {
                    soundPool.stop(activeStreamId);
                } catch (Exception ignored) {
                    // ignore
                }
                activeStreamId = 0;
            }
        }

        @Override
        public void stop() {
            latestClipRequested = "";
            synchronized (this) {
                pendingPlays.clear();
            }
            stopSoundPoolOnly();
            fallbackTts.stop();
        }

        @Override
        public void setMuted(boolean muted) {
            this.muted = muted;
            fallbackTts.setMuted(muted);
            if (muted) stop();
        }

        @Override
        public void shutdown() {
            stop();
            try {
                soundPool.release();
            } catch (Exception ignored) {
                // ignore
            }
            fallbackTts.shutdown();
        }
    }

    private PieceVoiceEngine voiceEngine;

    @Override
    public void load() {
        super.load();
        Context ctx = getContext();
        PieceVoiceEngine ttsEngine = new TtsPieceVoiceEngine(ctx);
        this.voiceEngine = new SoundPoolPieceVoiceEngine(ctx, ttsEngine);
    }

    @Override
    protected void handleOnDestroy() {
        if (voiceEngine != null) {
            voiceEngine.shutdown();
            voiceEngine = null;
        }
        super.handleOnDestroy();
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("available", voiceEngine != null);
        ret.put("mode", "soundpool_with_tts_fallback");
        call.resolve(ret);
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String clipName = call.getString("clipName", "");
        String text = call.getString("text", "");
        float pitch = call.getFloat("pitch", 1.0f);
        float rate = call.getFloat("rate", 1.0f);
        float volume = call.getFloat("volume", 0.9f);

        if (voiceEngine != null) {
            voiceEngine.speak(clipName, text, pitch, rate, volume);
        }

        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        if (voiceEngine != null) {
            voiceEngine.stop();
        }
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void setMuted(PluginCall call) {
        boolean muted = Boolean.TRUE.equals(call.getBoolean("muted", false));
        if (voiceEngine != null) {
            voiceEngine.setMuted(muted);
        }
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }
}

package com.gardner5x5.chess;

import android.content.Context;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.BufferedReader;
import java.io.BufferedWriter;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "FairyStockfish")
public class FairyStockfishPlugin extends Plugin {
    private static final String ENGINE_LIB_NAME = "libfairystockfish.so";
    private static final String VARIANTS_ASSET = "variants.ini";

    private Process process;
    private BufferedWriter writer;
    private BufferedReader reader;
    private boolean initialized = false;
    private String variantsPath = "";
    private final Map<String, String> lastOptions = new HashMap<>();
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    private File getEngineBinary() {
        Context ctx = getContext();
        String nativeDir = ctx.getApplicationInfo().nativeLibraryDir;
        return new File(nativeDir, ENGINE_LIB_NAME);
    }

    private String ensureVariantsFile() throws Exception {
        Context ctx = getContext();
        File outFile = new File(ctx.getFilesDir(), VARIANTS_ASSET);
        try (InputStream in = ctx.getAssets().open(VARIANTS_ASSET);
             FileOutputStream out = new FileOutputStream(outFile)) {
            byte[] buf = new byte[4096];
            int len;
            while ((len = in.read(buf)) > 0) {
                out.write(buf, 0, len);
            }
        }
        return outFile.getAbsolutePath();
    }

    private void setOptionIfChanged(String name, String value) throws Exception {
        String prev = lastOptions.get(name);
        if (value.equals(prev)) {
            return;
        }
        sendLine("setoption name " + name + " value " + value);
        lastOptions.put(name, value);
    }

    private synchronized void ensureStarted() throws Exception {
        if (initialized && process != null && isProcessAlive(process)) {
            return;
        }
        stopProcessQuietly();

        File engineFile = getEngineBinary();
        if (!engineFile.exists()) {
            throw new IllegalStateException("No se encontró " + ENGINE_LIB_NAME + " en nativeLibraryDir.");
        }
        if (!engineFile.canExecute()) {
            engineFile.setExecutable(true, true);
        }

        variantsPath = ensureVariantsFile();

        ProcessBuilder pb = new ProcessBuilder(engineFile.getAbsolutePath());
        pb.directory(getContext().getFilesDir());
        pb.redirectErrorStream(true);
        process = pb.start();
        writer = new BufferedWriter(new OutputStreamWriter(process.getOutputStream(), StandardCharsets.UTF_8));
        reader = new BufferedReader(new InputStreamReader(process.getInputStream(), StandardCharsets.UTF_8));

        sendLine("uci");
        waitForToken("uciok", 10000);

        lastOptions.clear();
        setOptionIfChanged("VariantPath", variantsPath);
        setOptionIfChanged("Hash", "128");
        setOptionIfChanged("Threads", "2");
        setOptionIfChanged("Ponder", "false");
        setOptionIfChanged("MultiPV", "1");
        sendLine("isready");
        waitForToken("readyok", 10000);

        initialized = true;
    }

    private boolean isProcessAlive(Process p) {
        try {
            p.exitValue();
            return false;
        } catch (IllegalThreadStateException e) {
            return true;
        }
    }

    private void sendLine(String cmd) throws Exception {
        writer.write(cmd);
        writer.newLine();
        writer.flush();
    }

    private void waitForToken(String token, long timeoutMs) throws Exception {
        long deadline = System.currentTimeMillis() + timeoutMs;
        while (System.currentTimeMillis() < deadline) {
            String line = reader.readLine();
            if (line == null) {
                throw new IllegalStateException("Fairy-Stockfish se cerró inesperadamente.");
            }
            if (line.trim().equals(token)) {
                return;
            }
        }
        throw new IllegalStateException("Tiempo agotado esperando: " + token);
    }

    private void stopProcessQuietly() {
        initialized = false;
        lastOptions.clear();
        try {
            if (writer != null) {
                writer.write("quit\n");
                writer.flush();
            }
        } catch (Exception ignored) {
        }
        try {
            if (writer != null) writer.close();
        } catch (Exception ignored) {
        }
        try {
            if (reader != null) reader.close();
        } catch (Exception ignored) {
        }
        if (process != null) {
            process.destroy();
            process = null;
        }
        writer = null;
        reader = null;
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        File engineFile = getEngineBinary();
        boolean exists = engineFile.exists();
        JSObject ret = new JSObject();
        ret.put("available", exists);
        ret.put("engineName", exists ? "Fairy-Stockfish (arm64-v8a)" : "");
        ret.put("path", engineFile.getAbsolutePath());
        call.resolve(ret);
    }

    @PluginMethod
    public void newGame(PluginCall call) {
        executor.execute(() -> {
            try {
                ensureStarted();
                sendLine("stop");
                sendLine("ucinewgame");
                sendLine("isready");
                waitForToken("readyok", 8000);
                JSObject ret = new JSObject();
                ret.put("ok", true);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Error al reiniciar Fairy-Stockfish: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        try {
            if (writer != null && process != null && isProcessAlive(process)) {
                sendLine("stop");
            }
        } catch (Exception ignored) {
        }
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void clearHash(PluginCall call) {
        executor.execute(() -> {
            try {
                ensureStarted();
                sendLine("setoption name Clear Hash");
                sendLine("isready");
                waitForToken("readyok", 8000);
                JSObject ret = new JSObject();
                ret.put("ok", true);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Error al limpiar Hash: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void search(PluginCall call) {
        final String fen = call.getString("fen", "");
        final String variant = call.getString("variant", "gardner5x5_cc");
        final int threads = Math.max(1, Math.min(8, call.getInt("threads", 2)));
        final int hashMb = Math.max(16, Math.min(512, call.getInt("hashMb", 128)));
        final boolean ponder = call.getBoolean("ponder", false);
        final int multiPv = Math.max(1, Math.min(4, call.getInt("multiPv", 1)));
        final int contempt = Math.max(-100, Math.min(100, call.getInt("contempt", 0)));
        final int moveOverhead = Math.max(10, Math.min(500, call.getInt("moveOverheadMs", 50)));
        final int slowMover = Math.max(10, Math.min(200, call.getInt("slowMover", 100)));
        final int minThink = Math.max(20, Math.min(1000, call.getInt("minThinkingTimeMs", 20)));
        final int skillLevel = Math.max(-20, Math.min(20, call.getInt("skillLevel", 20)));
        final boolean limitStrength = call.getBoolean("limitStrength", false);
        final int uciElo = Math.max(500, Math.min(2850, call.getInt("uciElo", 2000)));
        final boolean useNnue = call.getBoolean("useNnue", false);
        final int moveTimeMs = Math.max(80, Math.min(60000, call.getInt("moveTimeMs", 1000)));
        final int maxDepth = Math.max(0, Math.min(32, call.getInt("maxDepth", 0)));

        if (fen == null || fen.trim().isEmpty()) {
            call.reject("FEN vacío.");
            return;
        }

        executor.execute(() -> {
            long startNs = System.nanoTime();
            try {
                ensureStarted();

                setOptionIfChanged("UCI_Variant", variant);
                setOptionIfChanged("Threads", String.valueOf(threads));
                setOptionIfChanged("Hash", String.valueOf(hashMb));
                setOptionIfChanged("Ponder", ponder ? "true" : "false");
                setOptionIfChanged("MultiPV", String.valueOf(multiPv));
                setOptionIfChanged("Contempt", String.valueOf(contempt));
                setOptionIfChanged("Move Overhead", String.valueOf(moveOverhead));
                setOptionIfChanged("Slow Mover", String.valueOf(slowMover));
                setOptionIfChanged("Minimum Thinking Time", String.valueOf(minThink));
                setOptionIfChanged("UCI_LimitStrength", limitStrength ? "true" : "false");
                if (limitStrength) {
                    setOptionIfChanged("UCI_Elo", String.valueOf(uciElo));
                } else {
                    setOptionIfChanged("Skill Level", String.valueOf(skillLevel));
                }
                setOptionIfChanged("Use NNUE", useNnue ? "true" : "false");

                sendLine("isready");
                waitForToken("readyok", 10000);

                sendLine("position fen " + fen);
                if (maxDepth > 0 && moveTimeMs > 0) {
                    sendLine("go depth " + maxDepth + " movetime " + moveTimeMs);
                } else if (maxDepth > 0) {
                    sendLine("go depth " + maxDepth);
                } else {
                    sendLine("go movetime " + moveTimeMs);
                }

                int topDepth = 0;
                long topNodes = 0;
                long topNps = 0;
                int topScoreCp = 0;
                boolean topIsMate = false;
                Integer topMateIn = null;
                List<String> topPv = new ArrayList<>();
                Map<Integer, JSObject> multiPvMap = new TreeMap<>();
                String bestmove = "";

                while (true) {
                    String line = reader.readLine();
                    if (line == null) {
                        throw new IllegalStateException("Fairy-Stockfish se detuvo durante la búsqueda.");
                    }
                    line = line.trim();
                    if (line.startsWith("info ")) {
                        String[] parts = line.split("\\s+");
                        int lineDepth = 0;
                        int pvRank = 1;
                        int lineScoreCp = 0;
                        boolean lineIsMate = false;
                        Integer lineMateIn = null;
                        long lineNodes = 0;
                        long lineNps = 0;
                        List<String> pvList = new ArrayList<>();
                        boolean hasScore = false;

                        for (int i = 1; i < parts.length; i++) {
                            switch (parts[i]) {
                                case "depth":
                                    if (i + 1 < parts.length) {
                                        try { lineDepth = Integer.parseInt(parts[++i]); } catch (Exception ignored) {}
                                    }
                                    break;
                                case "multipv":
                                    if (i + 1 < parts.length) {
                                        try { pvRank = Integer.parseInt(parts[++i]); } catch (Exception ignored) {}
                                    }
                                    break;
                                case "nodes":
                                    if (i + 1 < parts.length) {
                                        try { lineNodes = Long.parseLong(parts[++i]); } catch (Exception ignored) {}
                                    }
                                    break;
                                case "nps":
                                    if (i + 1 < parts.length) {
                                        try { lineNps = Long.parseLong(parts[++i]); } catch (Exception ignored) {}
                                    }
                                    break;
                                case "score":
                                    if (i + 2 < parts.length) {
                                        String scoreType = parts[++i];
                                        String scoreValStr = parts[++i];
                                        try {
                                            int val = Integer.parseInt(scoreValStr);
                                            hasScore = true;
                                            if ("mate".equals(scoreType)) {
                                                lineIsMate = true;
                                                lineMateIn = val;
                                                lineScoreCp = val > 0 ? 29900 : -29900;
                                            } else if ("cp".equals(scoreType)) {
                                                lineIsMate = false;
                                                lineMateIn = null;
                                                lineScoreCp = val;
                                            }
                                        } catch (Exception ignored) {}
                                    }
                                    break;
                                case "pv":
                                    pvList = new ArrayList<>(Arrays.asList(parts).subList(i + 1, Math.min(parts.length, i + 7)));
                                    i = parts.length;
                                    break;
                                default:
                                    break;
                            }
                        }

                        if (hasScore && !pvList.isEmpty()) {
                            JSObject lineObj = new JSObject();
                            lineObj.put("rank", pvRank);
                            lineObj.put("depth", lineDepth);
                            lineObj.put("scoreCp", lineScoreCp);
                            lineObj.put("isMate", lineIsMate);
                            lineObj.put("mateIn", lineMateIn != null ? lineMateIn : JSObject.NULL);
                            JSArray pvArr = new JSArray();
                            for (String uci : pvList) pvArr.put(uci);
                            lineObj.put("pv", pvArr);
                            multiPvMap.put(pvRank, lineObj);

                            if (pvRank == 1) {
                                topDepth = lineDepth;
                                topScoreCp = lineScoreCp;
                                topIsMate = lineIsMate;
                                topMateIn = lineMateIn;
                                topPv = pvList;
                            }
                        }
                        if (lineNodes > topNodes) topNodes = lineNodes;
                        if (lineNps > 0) topNps = lineNps;
                    } else if (line.startsWith("bestmove ")) {
                        String[] parts = line.split("\\s+");
                        if (parts.length >= 2) {
                            bestmove = parts[1];
                        }
                        break;
                    }
                }

                long elapsedMs = Math.max(1L, (System.nanoTime() - startNs) / 1_000_000L);
                JSObject ret = new JSObject();
                ret.put("bestmove", bestmove);
                ret.put("depth", topDepth);
                ret.put("nodes", topNodes);
                ret.put("nps", topNps > 0 ? topNps : (topNodes * 1000L) / elapsedMs);
                ret.put("scoreCp", topScoreCp);
                ret.put("isMate", topIsMate);
                ret.put("mateIn", topMateIn != null ? topMateIn : JSObject.NULL);
                JSArray topPvArr = new JSArray();
                for (String uci : topPv) topPvArr.put(uci);
                ret.put("pv", topPvArr);

                JSArray multiArr = new JSArray();
                for (JSObject item : multiPvMap.values()) {
                    multiArr.put(item);
                }
                ret.put("multiPvLines", multiArr);
                ret.put("elapsedMs", elapsedMs);
                call.resolve(ret);
            } catch (Exception e) {
                stopProcessQuietly();
                call.reject("Error en Fairy-Stockfish: " + e.getMessage());
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        stopProcessQuietly();
        executor.shutdownNow();
        super.handleOnDestroy();
    }
}

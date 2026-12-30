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
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "JumboEngine")
public class JumboEnginePlugin extends Plugin {
    private static final String ENGINE_LIB_NAME = "libjumboengine.so";

    private Process process;
    private BufferedWriter writer;
    private BufferedReader reader;
    private boolean initialized = false;
    private final Map<String, String> lastOptions = new HashMap<>();
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    private File getEngineBinary() {
        Context ctx = getContext();
        String nativeDir = ctx.getApplicationInfo().nativeLibraryDir;
        return new File(nativeDir, ENGINE_LIB_NAME);
    }

    private void setOptionIfChanged(String name, String value) throws Exception {
        if (value.equals(lastOptions.get(name))) return;
        sendLine("setoption name " + name + " value " + value);
        lastOptions.put(name, value);
    }

    private synchronized void ensureStarted() throws Exception {
        if (initialized && process != null && isProcessAlive(process)) return;
        stopProcessQuietly();

        File engineFile = getEngineBinary();
        if (!engineFile.exists()) {
            throw new IllegalStateException("No se encontró " + ENGINE_LIB_NAME);
        }
        if (!engineFile.canExecute()) engineFile.setExecutable(true, true);

        ProcessBuilder pb = new ProcessBuilder(engineFile.getAbsolutePath());
        pb.directory(getContext().getFilesDir());
        pb.redirectErrorStream(true);
        process = pb.start();
        writer = new BufferedWriter(new OutputStreamWriter(process.getOutputStream(), StandardCharsets.UTF_8));
        reader = new BufferedReader(new InputStreamReader(process.getInputStream(), StandardCharsets.UTF_8));

        sendLine("uci");
        waitForToken("uciok", 8000);
        lastOptions.clear();
        setOptionIfChanged("Hash", "256");
        setOptionIfChanged("Threads", "2");
        sendLine("isready");
        waitForToken("readyok", 8000);
        initialized = true;
    }

    private boolean isProcessAlive(Process p) {
        try { p.exitValue(); return false; }
        catch (IllegalThreadStateException e) { return true; }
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
            if (line == null) throw new IllegalStateException("JumboEngine cerró inesperadamente.");
            if (line.trim().equals(token)) return;
        }
        throw new IllegalStateException("Timeout esperando " + token);
    }

    private void stopProcessQuietly() {
        initialized = false;
        try { if (writer != null) writer.close(); } catch (Exception ignored) {}
        try { if (reader != null) reader.close(); } catch (Exception ignored) {}
        try { if (process != null) process.destroy(); } catch (Exception ignored) {}
        process = null;
        writer = null;
        reader = null;
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        File f = getEngineBinary();
        JSObject ret = new JSObject();
        ret.put("available", f.exists());
        ret.put("engineName", "JumboEngine 1.1 (16x16 Dual-King)");
        call.resolve(ret);
    }

    @PluginMethod
    public void newGame(PluginCall call) {
        executor.execute(() -> {
            try {
                ensureStarted();
                sendLine("ucinewgame");
                sendLine("isready");
                waitForToken("readyok", 6000);
                JSObject ret = new JSObject();
                ret.put("ok", true);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject(e.getMessage(), e);
            }
        });
    }

    @PluginMethod
    public void clearHash(PluginCall call) {
        executor.execute(() -> {
            try {
                ensureStarted();
                sendLine("setoption name Clear Hash value true");
                sendLine("isready");
                waitForToken("readyok", 5000);
                JSObject ret = new JSObject();
                ret.put("ok", true);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject(e.getMessage(), e);
            }
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        try {
            if (writer != null && process != null && isProcessAlive(process)) {
                sendLine("stop");
            }
        } catch (Exception ignored) {}
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void search(PluginCall call) {
        final String fen = call.getString("fen", "");
        final int threads = Math.max(1, Math.min(4, call.getInt("threads", 2)));
        final int hashMb = Math.max(16, Math.min(512, call.getInt("hashMb", 256)));
        final int contempt = Math.max(-100, Math.min(100, call.getInt("contempt", 0)));
        final int moveTimeMs = Math.max(150, Math.min(30000, call.getInt("moveTimeMs", 1500)));
        final int maxDepth = call.getInt("maxDepth", 0);

        executor.execute(() -> {
            try {
                ensureStarted();
                long start = System.currentTimeMillis();
                setOptionIfChanged("Threads", String.valueOf(threads));
                setOptionIfChanged("Hash", String.valueOf(hashMb));
                setOptionIfChanged("Contempt", String.valueOf(contempt));
                sendLine("isready");
                waitForToken("readyok", 5000);

                sendLine("position fen " + fen);
                if (maxDepth > 0) {
                    sendLine("go depth " + maxDepth + " movetime " + moveTimeMs);
                } else {
                    sendLine("go movetime " + moveTimeMs);
                }

                String bestmove = "";
                int depth = 0, nodes = 0, nps = 0, scoreCp = 0;
                boolean isMate = false;
                Integer mateIn = null;
                List<String> pv = new ArrayList<>();

                String line;
                while ((line = reader.readLine()) != null) {
                    line = line.trim();
                    if (line.startsWith("info ")) {
                        String[] tok = line.split("\\s+");
                        for (int i = 1; i < tok.length; i++) {
                            if ("depth".equals(tok[i]) && i + 1 < tok.length) depth = Integer.parseInt(tok[++i]);
                            else if ("nodes".equals(tok[i]) && i + 1 < tok.length) nodes = Integer.parseInt(tok[++i]);
                            else if ("nps".equals(tok[i]) && i + 1 < tok.length) nps = Integer.parseInt(tok[++i]);
                            else if ("score".equals(tok[i]) && i + 2 < tok.length) {
                                String kind = tok[++i];
                                int v = Integer.parseInt(tok[++i]);
                                if ("mate".equals(kind)) { isMate = true; mateIn = v; scoreCp = v > 0 ? 30000 : -30000; }
                                else { isMate = false; mateIn = null; scoreCp = v; }
                            } else if ("pv".equals(tok[i])) {
                                pv = Arrays.asList(Arrays.copyOfRange(tok, i + 1, tok.length));
                                break;
                            }
                        }
                    } else if (line.startsWith("bestmove ")) {
                        String[] tok = line.split("\\s+");
                        if (tok.length >= 2) bestmove = tok[1];
                        break;
                    }
                }

                JSObject ret = new JSObject();
                ret.put("bestmove", bestmove);
                ret.put("depth", depth);
                ret.put("nodes", nodes);
                ret.put("nps", nps);
                ret.put("scoreCp", scoreCp);
                ret.put("isMate", isMate);
                ret.put("mateIn", mateIn != null ? mateIn : JSObject.NULL);
                ret.put("elapsedMs", System.currentTimeMillis() - start);
                JSArray pvArr = new JSArray();
                for (String m : pv) pvArr.put(m);
                ret.put("pv", pvArr);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject(e.getMessage(), e);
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

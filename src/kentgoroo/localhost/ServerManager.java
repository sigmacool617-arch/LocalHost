package kentgoroo.localhost;

import android.content.ContentResolver;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.AssetFileDescriptor;
import android.content.res.AssetManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.DocumentsContract;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.BindException;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Deque;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * Локальный статический HTTP-сервер и хранилище выбранного источника.
 * Один экземпляр на процесс; служебная служба лишь держит процесс живым.
 */
public final class ServerManager {

    public static final int MIN_PORT = 1024;
    public static final int MAX_PORT = 49151;
    public static final int MAX_LOGS = 200;
    public static final int MAX_FILES = 30000;

    private static final String PREFS = "localhost";
    private static final String K_STATE = "app_state";
    private static final String K_MODE = "source_mode";
    private static final String K_URI = "source_uri";
    private static final String K_NAME = "source_name";
    private static final String K_COUNT = "source_count";
    private static final String K_BAR_STATUS = "bar_status";
    private static final String K_BAR_NAV = "bar_nav";
    private static final String K_BAR_DARK = "bar_dark";
    private static final String K_LANG = "app_lang";

    private static ServerManager INSTANCE;

    private final Context app;
    private final SharedPreferences prefs;
    private final Object lock = new Object();
    private final Object stateLock = new Object();
    private volatile String lang = "ru";

    // Настройки, пришедшие из интерфейса (JSON).
    private String appStateJson = "";

    // Текущий источник (сохранённый).
    private String sourceMode = "demo";
    private String sourceUri = "";
    private String sourceName = "Демо-страница";
    private int sourceCount = 0;

    // Построенный индекс источника.
    private volatile Source activeSource;

    // Состояние сервера.
    private volatile boolean running = false;
    private int port = 0;
    private boolean lan = false;
    private long startedAt = 0;
    private ServerSocket serverSocket;
    private Thread acceptThread;
    private ExecutorService pool;
    private volatile int sessionId = 0;

    // Журнал и счётчики текущей сессии.
    private final ArrayDeque<JSONObject> logs = new ArrayDeque<>();
    private int nextLogId = 1;
    private int requestCount = 0;
    private long bytesSent = 0;

    private static final Map<String, String> MIME = new HashMap<>();

    static {
        MIME.put("html", "text/html");
        MIME.put("htm", "text/html");
        MIME.put("xhtml", "application/xhtml+xml");
        MIME.put("css", "text/css");
        MIME.put("js", "application/javascript");
        MIME.put("mjs", "application/javascript");
        MIME.put("cjs", "application/javascript");
        MIME.put("json", "application/json");
        MIME.put("map", "application/json");
        MIME.put("xml", "application/xml");
        MIME.put("txt", "text/plain");
        MIME.put("md", "text/markdown");
        MIME.put("csv", "text/csv");
        MIME.put("svg", "image/svg+xml");
        MIME.put("png", "image/png");
        MIME.put("jpg", "image/jpeg");
        MIME.put("jpeg", "image/jpeg");
        MIME.put("gif", "image/gif");
        MIME.put("webp", "image/webp");
        MIME.put("avif", "image/avif");
        MIME.put("ico", "image/x-icon");
        MIME.put("bmp", "image/bmp");
        MIME.put("woff", "font/woff");
        MIME.put("woff2", "font/woff2");
        MIME.put("ttf", "font/ttf");
        MIME.put("otf", "font/otf");
        MIME.put("eot", "application/vnd.ms-fontobject");
        MIME.put("mp3", "audio/mpeg");
        MIME.put("wav", "audio/wav");
        MIME.put("ogg", "audio/ogg");
        MIME.put("m4a", "audio/mp4");
        MIME.put("aac", "audio/aac");
        MIME.put("flac", "audio/flac");
        MIME.put("mp4", "video/mp4");
        MIME.put("m4v", "video/mp4");
        MIME.put("webm", "video/webm");
        MIME.put("ogv", "video/ogg");
        MIME.put("mov", "video/quicktime");
        MIME.put("wasm", "application/wasm");
        MIME.put("pdf", "application/pdf");
        MIME.put("zip", "application/zip");
        MIME.put("gz", "application/gzip");
        MIME.put("tar", "application/x-tar");
        MIME.put("manifest", "text/cache-manifest");
        MIME.put("webmanifest", "application/manifest+json");
    }

    private ServerManager(Context context) {
        app = context.getApplicationContext();
        prefs = app.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        sourceMode = prefs.getString(K_MODE, "demo");
        sourceUri = prefs.getString(K_URI, "");
        sourceName = prefs.getString(K_NAME, "Демо-страница");
        sourceCount = prefs.getInt(K_COUNT, 0);
        appStateJson = prefs.getString(K_STATE, "");
        if (!"demo".equals(sourceMode) && !"tree".equals(sourceMode) && !"file".equals(sourceMode)) {
            sourceMode = "demo";
            sourceUri = "";
            sourceName = "Демо-страница";
            sourceCount = 0;
        }
        String savedLang = prefs.getString(K_LANG, "");
        if ("ru".equals(savedLang) || "en".equals(savedLang)) {
            lang = savedLang;
        } else {
            lang = Locale.getDefault().getLanguage().toLowerCase(Locale.ROOT).startsWith("ru") ? "ru" : "en";
        }
    }

    public static synchronized ServerManager get(Context context) {
        if (INSTANCE == null) INSTANCE = new ServerManager(context);
        return INSTANCE;
    }

    public SharedPreferences prefs() {
        return prefs;
    }

    public void setLang(String l) {
        if ("ru".equals(l) || "en".equals(l)) {
            lang = l;
            prefs.edit().putString(K_LANG, l).apply();
        }
    }

    public String getLang() {
        return lang;
    }

    public boolean isEnglish() {
        return "en".equals(lang);
    }

    /** Возвращает строку на текущем языке приложения. */
    public String tr(String ru, String en) {
        return "en".equals(lang) ? en : ru;
    }

    // ---------------------------------------------------------------------
    // Источник
    // ---------------------------------------------------------------------

    public static final class Source {
        String mode;
        String uri = "";
        String name = "";
        int count = 0;
        final Map<String, Node> nodes = new LinkedHashMap<>();
    }

    public static final class Node {
        String name;
        String path;
        boolean dir;
        long size;
        String mime;
        String docUri;
        String assetPath;
        final List<Node> children = new ArrayList<>();

        Node(String name, String path, boolean dir) {
            this.name = name;
            this.path = path;
            this.dir = dir;
        }
    }

    static final class SourceException extends Exception {
        SourceException(String message) {
            super(message);
        }
    }

    private Source buildDemoSource() throws SourceException {
        Source s = new Source();
        s.mode = "demo";
        s.name = "Демо-сайт";
        Node root = new Node("", "", true);
        s.nodes.put("", root);
        try {
            listDemo(s, root, "", "demo");
        } catch (IOException e) {
            throw new SourceException(tr("Не удалось прочитать встроенную демо-страницу.",
                    "Could not read the built-in demo page."));
        }
        sortChildren(root);
        return s;
    }

    private void listDemo(Source s, Node parent, String relParent, String assetDir) throws IOException {
        AssetManager am = app.getAssets();
        String[] names = am.list(assetDir);
        if (names == null) return;
        for (String n : names) {
            String rel = relParent.isEmpty() ? n : relParent + "/" + n;
            String ap = assetDir + "/" + n;
            String[] sub = am.list(ap);
            boolean isDir = sub != null && sub.length > 0;
            Node node = new Node(n, rel, isDir);
            s.nodes.put(rel, node);
            parent.children.add(node);
            if (isDir) {
                listDemo(s, node, rel, ap);
            } else {
                node.assetPath = ap;
                node.size = assetSize(am, ap);
                s.count++;
            }
        }
    }

    private static long assetSize(AssetManager am, String path) {
        AssetFileDescriptor fd = null;
        try {
            fd = am.openFd(path);
            if (fd.getLength() >= 0) return fd.getLength();
        } catch (Exception ignored) {
        } finally {
            try {
                if (fd != null) fd.close();
            } catch (Exception ignored) {
            }
        }
        try (InputStream in = am.open(path)) {
            byte[] buf = new byte[8192];
            long total = 0;
            int n;
            while ((n = in.read(buf)) > 0) total += n;
            return total;
        } catch (IOException e) {
            return -1;
        }
    }

    private Source buildFileSource(Uri uri, String fallbackName) throws SourceException {
        ContentResolver cr = app.getContentResolver();
        String name = fallbackName;
        long size = -1;
        String mime = null;
        try (Cursor c = cr.query(uri, new String[]{
                DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                DocumentsContract.Document.COLUMN_SIZE,
                DocumentsContract.Document.COLUMN_MIME_TYPE}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                if (!c.isNull(0)) name = c.getString(0);
                if (!c.isNull(1)) size = c.getLong(1);
                if (!c.isNull(2)) mime = c.getString(2);
            }
        } catch (SecurityException e) {
            throw new SourceException(tr("Нет доступа к выбранному файлу. Выберите его заново.",
                    "No access to the selected file. Choose it again."));
        } catch (Exception ignored) {
        }
        if (name == null || name.trim().isEmpty()) {
            String last = uri.getLastPathSegment();
            name = last == null ? "index.html" : last.substring(last.lastIndexOf('/') + 1);
        }
        name = name.replace('/', '_').replace('\\', '_');
        // Проверяем, что файл действительно открывается.
        try (InputStream in = cr.openInputStream(uri)) {
            if (in == null) throw new IOException("empty stream");
        } catch (SecurityException e) {
            throw new SourceException(tr("Нет доступа к выбранному файлу. Выберите его заново.",
                    "No access to the selected file. Choose it again."));
        } catch (Exception e) {
            throw new SourceException(tr("Не удалось открыть выбранный файл.",
                    "Could not open the selected file."));
        }
        Source s = new Source();
        s.mode = "file";
        s.uri = uri.toString();
        s.name = name;
        Node node = new Node(name, name, false);
        node.docUri = uri.toString();
        node.size = size;
        node.mime = mime;
        s.nodes.put("", node);
        s.nodes.put(name, node);
        s.count = 1;
        return s;
    }

    private Source buildTreeSource(Uri treeUri) throws SourceException {
        ContentResolver cr = app.getContentResolver();
        Source s = new Source();
        s.mode = "tree";
        s.uri = treeUri.toString();
        String rootId;
        try {
            rootId = DocumentsContract.getTreeDocumentId(treeUri);
        } catch (Exception e) {
            throw new SourceException(tr("Не удалось открыть выбранную папку. Выберите её заново.",
                    "Could not open the selected folder. Choose it again."));
        }
        Uri rootDocUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, rootId);
        String rootName = queryName(cr, rootDocUri);
        if (rootName == null || rootName.trim().isEmpty()) {
            int colon = rootId.indexOf(':');
            String tail = colon >= 0 ? rootId.substring(colon + 1) : rootId;
            int slash = tail.lastIndexOf('/');
            rootName = slash >= 0 ? tail.substring(slash + 1) : tail;
            if (rootName == null || rootName.isEmpty()) rootName = "Папка";
        }
        Node root = new Node(rootName, "", true);
        s.nodes.put("", root);
        s.name = rootName;

        ArrayDeque<Object[]> queue = new ArrayDeque<>();
        queue.add(new Object[]{rootId, root});
        int guard = 0;
        try {
            while (!queue.isEmpty()) {
                Object[] item = queue.poll();
                String parentId = (String) item[0];
                Node parent = (Node) item[1];
                Uri childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, parentId);
                List<Node> kids = new ArrayList<>();
                try (Cursor c = cr.query(childrenUri, new String[]{
                        DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                        DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                        DocumentsContract.Document.COLUMN_MIME_TYPE,
                        DocumentsContract.Document.COLUMN_SIZE}, null, null, null)) {
                    if (c == null) continue;
                    while (c.moveToNext()) {
                        if (++guard > MAX_FILES + 5000) {
                            throw new SourceException(tr("В папке слишком много файлов (максимум " + MAX_FILES + ").",
                                    "The folder has too many files (limit " + MAX_FILES + ")."));
                        }
                        String docId = c.isNull(0) ? null : c.getString(0);
                        if (docId == null) continue;
                        String name = c.isNull(1) ? null : c.getString(1);
                        String mime = c.isNull(2) ? null : c.getString(2);
                        long size = c.isNull(3) ? -1 : c.getLong(3);
                        if (name == null || name.trim().isEmpty()) name = "file";
                        name = name.replace('/', '_').replace('\\', '_');
                        String rel = parent.path.isEmpty() ? name : parent.path + "/" + name;
                        if (s.nodes.containsKey(rel)) {
                            // Одинаковые имена в одном каталоге невозможны, но провайдеры бывают странными.
                            name = name + "_" + (guard % 97);
                            rel = parent.path.isEmpty() ? name : parent.path + "/" + name;
                            if (s.nodes.containsKey(rel)) continue;
                        }
                        boolean dir = DocumentsContract.Document.MIME_TYPE_DIR.equals(mime);
                        Node n = new Node(name, rel, dir);
                        n.mime = mime;
                        s.nodes.put(rel, n);
                        kids.add(n);
                        if (dir) {
                            queue.add(new Object[]{docId, n});
                        } else {
                            n.docUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, docId).toString();
                            n.size = size;
                            s.count++;
                            if (s.count > MAX_FILES) {
                                throw new SourceException(tr("В папке слишком много файлов (максимум " + MAX_FILES + ").",
                                        "The folder has too many files (limit " + MAX_FILES + ")."));
                            }
                        }
                    }
                }
                kids.sort(Comparator.comparing((Node a) -> !a.dir).thenComparing(a -> a.name.toLowerCase(Locale.ROOT)));
                parent.children.addAll(kids);
            }
        } catch (SourceException e) {
            throw e;
        } catch (SecurityException e) {
            throw new SourceException(tr("Нет доступа к папке «" + rootName + "». Выберите её заново.",
                    "No access to the folder “" + rootName + "”. Choose it again."));
        } catch (Exception e) {
            throw new SourceException(tr("Не удалось прочитать папку «" + rootName + "».",
                    "Could not read the folder “" + rootName + "”."));
        }
        return s;
    }

    private static String queryName(ContentResolver cr, Uri docUri) {
        try (Cursor c = cr.query(docUri, new String[]{DocumentsContract.Document.COLUMN_DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst() && !c.isNull(0)) return c.getString(0);
        } catch (Exception ignored) {
        }
        return null;
    }

    private Source buildSource(String mode, String uri, String name) throws SourceException {
        if ("demo".equals(mode)) return buildDemoSource();
        if (uri == null || uri.isEmpty()) throw new SourceException(tr("Источник не выбран.", "No source selected."));
        Uri u;
        try {
            u = Uri.parse(uri);
        } catch (Exception e) {
            throw new SourceException(tr("Некорректная ссылка на источник.", "Invalid source link."));
        }
        if ("tree".equals(mode)) return buildTreeSource(u);
        if ("file".equals(mode)) return buildFileSource(u, name);
        throw new SourceException(tr("Неизвестный тип источника.", "Unknown source type."));
    }

    private static void sortChildren(Node dir) {
        dir.children.sort(Comparator.comparing((Node a) -> !a.dir).thenComparing(a -> a.name.toLowerCase(Locale.ROOT)));
        for (Node c : dir.children) if (c.dir) sortChildren(c);
    }

    private void saveSourcePrefs(Source s) {
        sourceMode = s.mode;
        sourceUri = s.uri == null ? "" : s.uri;
        sourceName = s.name == null ? "" : s.name;
        sourceCount = s.count;
        prefs.edit().putString(K_MODE, sourceMode).putString(K_URI, sourceUri)
                .putString(K_NAME, sourceName).putInt(K_COUNT, sourceCount).apply();
    }

    private JSONObject sourceJson() {
        JSONObject o = new JSONObject();
        Source s = activeSource;
        if (s != null) {
            put(o, "mode", s.mode);
            put(o, "uri", s.uri == null ? "" : s.uri);
            put(o, "name", s.name);
            put(o, "count", s.count);
        } else {
            put(o, "mode", sourceMode);
            put(o, "uri", sourceUri);
            put(o, "name", sourceName);
            put(o, "count", sourceCount);
        }
        return o;
    }

    /** Строит источник, чтобы узнать имя и число файлов (для диалога пресета). */
    public JSONObject describeSource(String mode, String uri, String name) {
        JSONObject res = new JSONObject();
        try {
            Source s = buildSource(mode, uri, name);
            put(res, "ok", true);
            JSONObject so = new JSONObject();
            put(so, "mode", s.mode);
            put(so, "uri", s.uri == null ? "" : s.uri);
            put(so, "name", s.name);
            put(so, "count", s.count);
            put(res, "source", so);
        } catch (SourceException e) {
            put(res, "ok", false);
            put(res, "error", e.getMessage());
        } catch (Throwable t) {
            put(res, "ok", false);
            put(res, "error", tr("Не удалось прочитать выбранный источник.",
                    "Could not read the selected source."));
        }
        return res;
    }

    /**
     * Применяет новый источник. Если сервер запущен, перезапускает его
     * (на newPort, если newPort > 0, иначе на текущем порту).
     */
    public JSONObject applySource(String mode, String uri, String name, int newPort) {
        JSONObject res = new JSONObject();
        Source src;
        try {
            src = buildSource(mode, uri, name);
        } catch (SourceException e) {
            put(res, "ok", false);
            put(res, "error", e.getMessage());
            putObj(res, "snapshot", snapshotLocked());
            return res;
        }
        synchronized (stateLock) {
            boolean wasRunning = running;
            int oldPort = port;
            boolean oldLan = lan;
            activeSource = src;
            saveSourcePrefs(src);
            String restartError = null;
            String restartCode = null;
            if (wasRunning) {
                stopInternalLocked();
                int target = newPort > 0 ? newPort : oldPort;
                try {
                    startInternalLocked(target, oldLan, src);
                } catch (SourceException se) {
                    restartError = se.getMessage();
                    restartCode = "source";
                } catch (BindException be) {
                    restartError = tr("Порт " + target + " уже занят другим приложением.",
                            "Port " + target + " is already in use by another app.");
                    restartCode = "busy";
                } catch (Exception e) {
                    restartError = tr("Не удалось перезапустить сервер.", "Could not restart the server.");
                    restartCode = "error";
                }
            }
            put(res, "ok", true);
            put(res, "restarted", wasRunning && restartError == null);
            put(res, "wasRunning", wasRunning);
            put(res, "running", running);
            if (restartError != null) {
                put(res, "restartError", restartError);
                put(res, "restartCode", restartCode);
            }
            putObj(res, "source", srcJson(src));
            putObj(res, "snapshot", snapshotLocked());
        }
        return res;
    }

    // ---------------------------------------------------------------------
    // Запуск / остановка
    // ---------------------------------------------------------------------

    private static JSONObject srcJson(Source s) {
        JSONObject o = new JSONObject();
        put(o, "mode", s.mode);
        put(o, "uri", s.uri == null ? "" : s.uri);
        put(o, "name", s.name);
        put(o, "count", s.count);
        return o;
    }

    public JSONObject startServer(int reqPort, boolean reqLan) {
        JSONObject res = new JSONObject();
        if (reqPort < MIN_PORT || reqPort > MAX_PORT) {
            put(res, "ok", false);
            put(res, "code", "invalid");
            put(res, "error", tr("Порт должен быть от 1024 до 49151.", "Port must be from 1024 to 49151."));
            return res;
        }
        synchronized (stateLock) {
            Source src = activeSource;
            try {
                if (src == null || !src.mode.equals(sourceMode) || !(src.uri == null ? "" : src.uri).equals(sourceUri)) {
                    src = buildSource(sourceMode, sourceUri, sourceName);
                    activeSource = src;
                    saveSourcePrefs(src);
                }
                if (running) stopInternalLocked();
                startInternalLocked(reqPort, reqLan, src);
                put(res, "ok", true);
                putObj(res, "snapshot", snapshotLocked());
            } catch (SourceException se) {
                put(res, "ok", false);
                put(res, "code", "source");
                put(res, "error", se.getMessage());
            } catch (BindException be) {
                put(res, "ok", false);
                put(res, "code", "busy");
                put(res, "error", tr("Порт " + reqPort + " уже занят другим приложением.",
                        "Port " + reqPort + " is already in use by another app."));
            } catch (Exception e) {
                put(res, "ok", false);
                put(res, "code", "error");
                put(res, "error", tr("Не удалось запустить сервер. Попробуйте другой порт.",
                        "Could not start the server. Try another port."));
            }
        }
        return res;
    }

    private void startInternalLocked(int reqPort, boolean reqLan, final Source src) throws IOException, SourceException {
        boolean wildcard = reqLan;
        ServerSocket ss = new ServerSocket();
        ss.setReuseAddress(true);
        if (wildcard) {
            ss.bind(new InetSocketAddress(reqPort), 50);
        } else {
            ss.bind(new InetSocketAddress(InetAddress.getByName("127.0.0.1"), reqPort), 50);
        }
        serverSocket = ss;
        activeSource = src;
        port = reqPort;
        lan = reqLan;
        startedAt = System.currentTimeMillis();
        running = true;
        sessionId++;
        synchronized (lock) {
            logs.clear();
            nextLogId = 1;
            requestCount = 0;
            bytesSent = 0;
        }
        pool = Executors.newFixedThreadPool(8);
        acceptThread = new Thread(() -> acceptLoop(ss), "localhost-accept");
        acceptThread.setDaemon(true);
        acceptThread.start();
    }

    private void stopInternalLocked() {
        running = false;
        ServerSocket ss = serverSocket;
        serverSocket = null;
        if (ss != null) {
            try {
                ss.close();
            } catch (IOException ignored) {
            }
        }
        ExecutorService p = pool;
        pool = null;
        if (p != null) {
            p.shutdownNow();
            try {
                p.awaitTermination(400, TimeUnit.MILLISECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }
        Thread t = acceptThread;
        acceptThread = null;
        if (t != null) {
            try {
                t.join(400);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }
    }

    public JSONObject stopServer() {
        JSONObject res = new JSONObject();
        synchronized (stateLock) {
            stopInternalLocked();
            put(res, "ok", true);
            putObj(res, "snapshot", snapshotLocked());
        }
        return res;
    }

    public boolean isRunning() {
        return running;
    }

    public int getPort() {
        return port;
    }

    public JSONObject clearLogs() {
        JSONObject res = new JSONObject();
        synchronized (stateLock) {
            synchronized (lock) {
                logs.clear();
                nextLogId = 1;
                requestCount = 0;
                bytesSent = 0;
                sessionId++;
            }
            put(res, "ok", true);
            putObj(res, "snapshot", snapshotLocked());
        }
        return res;
    }

    // ---------------------------------------------------------------------
    // Снимок состояния и проверка порта
    // ---------------------------------------------------------------------

    public JSONObject snapshot() {
        synchronized (stateLock) {
            return snapshotLocked();
        }
    }

    private JSONObject snapshotLocked() {
        JSONObject o = new JSONObject();
        synchronized (lock) {
            boolean run = running;
            int p = port;
            boolean l = lan;
            put(o, "running", run);
            put(o, "port", p);
            put(o, "lan", l);
            put(o, "startedAt", startedAt);
            put(o, "sessionId", sessionId);
            put(o, "requestCount", requestCount);
            put(o, "bytesSent", bytesSent);
            put(o, "url", run ? "http://127.0.0.1:" + p : "");
            String ip = lanIpCached();
            put(o, "localIp", ip);
            put(o, "lanUrl", run && l && !ip.isEmpty() ? "http://" + ip + ":" + p : "");
            putObj(o, "source", sourceJson());
            JSONArray arr = new JSONArray();
            for (JSONObject e : logs) arr.put(e);
            putObj(o, "logs", arr);
        }
        return o;
    }

    /** Возвращает "free", "busy" или "invalid". */
    public String checkPort(int p, boolean wildcard) {
        if (p < MIN_PORT || p > MAX_PORT) return "invalid";
        ServerSocket ss = null;
        try {
            ss = new ServerSocket();
            ss.setReuseAddress(true);
            if (wildcard) ss.bind(new InetSocketAddress(p), 1);
            else ss.bind(new InetSocketAddress(InetAddress.getByName("127.0.0.1"), p), 1);
            return "free";
        } catch (BindException e) {
            return "busy";
        } catch (Exception e) {
            return "busy";
        } finally {
            if (ss != null) {
                try {
                    ss.close();
                } catch (IOException ignored) {
                }
            }
        }
    }

    private volatile String ipCache = null;
    private volatile long ipCacheAt = 0;

    /** Кэш адреса Wi‑Fi на 5 секунд: снимок запрашивается каждые 0,8 с. */
    private String lanIpCached() {
        long now = System.currentTimeMillis();
        String cached = ipCache;
        if (cached != null && now - ipCacheAt < 5000L) return cached;
        String ip = findLanIp();
        cached = ip == null ? "" : ip;
        ipCache = cached;
        ipCacheAt = now;
        return cached;
    }

    public String findLanIp() {
        try {
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            String fallback = null;
            while (ifaces != null && ifaces.hasMoreElements()) {
                NetworkInterface ni = ifaces.nextElement();
                if (!ni.isUp() || ni.isLoopback()) continue;
                String n = ni.getName() == null ? "" : ni.getName().toLowerCase(Locale.ROOT);
                if (n.startsWith("rmnet") || n.startsWith("tun") || n.startsWith("ppp") || n.startsWith("dummy")) continue;
                Enumeration<InetAddress> addrs = ni.getInetAddresses();
                while (addrs.hasMoreElements()) {
                    InetAddress a = addrs.nextElement();
                    if (!(a instanceof Inet4Address) || a.isLoopbackAddress()) continue;
                    String ip = a.getHostAddress();
                    if (ip == null || !ip.matches("\\d+\\.\\d+\\.\\d+\\.\\d+")) continue;
                    if (ip.startsWith("169.254.")) continue;
                    if (a.isSiteLocalAddress()) {
                        if (n.startsWith("wlan") || n.startsWith("swlan") || n.startsWith("ap") || n.startsWith("eth") || n.startsWith("wifi")) return ip;
                        if (fallback == null) fallback = ip;
                    } else if (fallback == null) {
                        fallback = ip;
                    }
                }
            }
            return fallback;
        } catch (Exception e) {
            return null;
        }
    }

    // ---------------------------------------------------------------------
    // Журнал
    // ---------------------------------------------------------------------

    private void addLog(String method, String path, int status, long bytes, long t0) {
        JSONObject e = new JSONObject();
        synchronized (lock) {
            put(e, "id", nextLogId++);
            put(e, "t", System.currentTimeMillis());
            put(e, "method", method);
            put(e, "path", path.length() > 220 ? path.substring(0, 219) + "…" : path);
            put(e, "status", status);
            put(e, "bytes", bytes);
            put(e, "ms", Math.max(0, System.currentTimeMillis() - t0));
            logs.addFirst(e);
            while (logs.size() > MAX_LOGS) logs.removeLast();
            requestCount++;
            bytesSent += bytes;
        }
    }

    // ---------------------------------------------------------------------
    // HTTP
    // ---------------------------------------------------------------------

    private void acceptLoop(ServerSocket ss) {
        while (!ss.isClosed() && running) {
            try {
                Socket sock = ss.accept();
                ExecutorService p = pool;
                Source src = activeSource;
                if (p == null || src == null) {
                    try {
                        sock.close();
                    } catch (IOException ignored) {
                    }
                    continue;
                }
                p.execute(() -> handleClient(sock, src));
            } catch (IOException e) {
                if (ss.isClosed() || !running) break;
            } catch (Exception ignored) {
            }
        }
    }

    private static final class BadRequest extends Exception {
        final int status;

        BadRequest(int status, String msg) {
            super(msg);
            this.status = status;
        }
    }

    private void handleClient(Socket sock, Source src) {
        long t0 = System.currentTimeMillis();
        try {
            sock.setSoTimeout(12000);
            sock.setTcpNoDelay(true);
            InputStream in = sock.getInputStream();
            OutputStream out = sock.getOutputStream();

            String reqLine = readLine(in, 8192);
            if (reqLine == null || reqLine.isEmpty()) return;
            String[] parts = reqLine.split(" ");
            if (parts.length < 3) {
                sendSimple(out, 400, "Bad Request", "text/plain; charset=utf-8",
                        tr("Некорректный запрос", "Bad request").getBytes(StandardCharsets.UTF_8), false, null);
                return;
            }
            String method = parts[0];
            String target = parts[1];
            String version = parts[2];
            if (!version.startsWith("HTTP/")) {
                sendSimple(out, 400, "Bad Request", "text/plain; charset=utf-8",
                        tr("Некорректный запрос", "Bad request").getBytes(StandardCharsets.UTF_8), false, null);
                return;
            }
            // Дочитываем заголовки.
            String rangeHeader = null;
            int headerBytes = 0;
            String line;
            while ((line = readLine(in, 16384)) != null && !line.isEmpty()) {
                headerBytes += line.length();
                if (headerBytes > 131072) {
                    sendSimple(out, 431, "Request Header Fields Too Large", "text/plain; charset=utf-8",
                            tr("Слишком большие заголовки", "Request headers too large").getBytes(StandardCharsets.UTF_8), false, null);
                    return;
                }
                int colon = line.indexOf(':');
                if (colon > 0) {
                    String hn = line.substring(0, colon).trim().toLowerCase(Locale.ROOT);
                    if ("range".equals(hn)) rangeHeader = line.substring(colon + 1).trim();
                }
            }

            boolean head = "HEAD".equals(method);
            long startClock = System.currentTimeMillis();
            // Абсолютная форма запроса (http://host/path) — берём только путь.
            if (target.startsWith("http://") || target.startsWith("https://")) {
                int slash = target.indexOf('/', target.indexOf("://") + 3);
                target = slash >= 0 ? target.substring(slash) : "/";
            }
            String rawPath = target;
            String rawQuery = null;
            int qi = target.indexOf('?');
            if (qi >= 0) {
                rawPath = target.substring(0, qi);
                rawQuery = target.substring(qi + 1);
            }
            int hi = rawPath.indexOf('#');
            if (hi >= 0) rawPath = rawPath.substring(0, hi);

            if (!"GET".equals(method) && !"HEAD".equals(method)) {
                String allow = "GET, HEAD";
                // Для методов без тела сразу отвечаем 405.
                sendSimple(out, 405, "Method Not Allowed", "text/plain; charset=utf-8",
                        tr("Поддерживаются только GET и HEAD", "Only GET and HEAD are supported").getBytes(StandardCharsets.UTF_8), false, allow);
                addLog(method, rawPath, 405, 0, startClock);
                return;
            }
            if (rawPath.length() > 4096) {
                sendSimple(out, 414, "URI Too Long", "text/plain; charset=utf-8",
                        tr("Слишком длинный адрес", "URI too long").getBytes(StandardCharsets.UTF_8), head, null);
                addLog(method, rawPath.substring(0, 200), 414, 0, startClock);
                return;
            }

            String decoded;
            try {
                decoded = percentDecode(rawPath);
            } catch (IllegalArgumentException e) {
                sendSimple(out, 400, "Bad Request", "text/plain; charset=utf-8",
                        tr("Некорректный путь", "Invalid path").getBytes(StandardCharsets.UTF_8), head, null);
                addLog(method, rawPath, 400, 0, startClock);
                return;
            }
            if (decoded.indexOf('\0') >= 0 || decoded.indexOf('\\') >= 0) {
                sendSimple(out, 400, "Bad Request", "text/plain; charset=utf-8",
                        tr("Некорректный путь", "Invalid path").getBytes(StandardCharsets.UTF_8), head, null);
                addLog(method, rawPath, 400, 0, startClock);
                return;
            }
            String rel;
            try {
                rel = normalizeRel(decoded);
            } catch (BadRequest br) {
                sendSimple(out, br.status, "Forbidden", "text/plain; charset=utf-8",
                        tr("Доступ запрещён", "Forbidden").getBytes(StandardCharsets.UTF_8), head, null);
                addLog(method, rawPath, br.status, 0, startClock);
                return;
            }
            boolean trailing = decoded.endsWith("/");
            String displayPath = "/" + rel + (rawQuery != null && !rawQuery.isEmpty() ? "?" + rawQuery : "");
            serve(out, method, head, rel, trailing, displayPath, rangeHeader, src, startClock);
        } catch (Throwable ignored) {
            // Обрыв соединения клиентом — нормальная ситуация.
        } finally {
            try {
                sock.close();
            } catch (IOException ignored) {
            }
        }
    }

    private void serve(OutputStream out, String method, boolean head, String rel, boolean trailing,
                       String displayPath, String rangeHeader, Source src, long t0) throws IOException {
        Node node = src.nodes.get(rel);
        if (node != null && node.dir) {
            String indexPath = rel.isEmpty() ? "index.html" : rel + "/index.html";
            Node idx = src.nodes.get(indexPath);
            if (idx != null && !idx.dir) {
                if (!trailing) {
                    redirect(out, "/" + encodePath(rel) + "/");
                    addLog(method, displayPath, 301, 0, t0);
                    return;
                }
                node = idx;
            } else {
                if (!trailing) {
                    redirect(out, "/" + encodePath(rel) + "/");
                    addLog(method, displayPath, 301, 0, t0);
                    return;
                }
                byte[] html = listingHtml(src, node);
                int sent = sendSimple(out, 200, "OK", "text/html; charset=utf-8", html, head, null);
                addLog(method, displayPath, 200, sent, t0);
                return;
            }
        }
        if (node == null) {
            if ("favicon.ico".equals(rel)) {
                // Тихо отвечаем браузеру, чтобы не засорять журнал и консоль.
                out.write(("HTTP/1.1 204 No Content\r\nConnection: close\r\nContent-Length: 0\r\n\r\n")
                        .getBytes(StandardCharsets.UTF_8));
                out.flush();
                return;
            }
            byte[] html = errorPage(404, tr("Страница не найдена", "Page not found"),
                    tr("В источнике нет файла <code>/" + esc(rel) + "</code>.",
                            "The source has no file <code>/" + esc(rel) + "</code>."));
            int sent = sendSimple(out, 404, "Not Found", "text/html; charset=utf-8", html, head, null);
            addLog(method, displayPath, 404, sent, t0);
            return;
        }
        if (!node.dir && trailing && !rel.isEmpty()) {
            byte[] html = errorPage(404, tr("Страница не найдена", "Page not found"),
                    tr("Файл запрошен как папка.", "A file was requested as a folder."));
            int sent = sendSimple(out, 404, "Not Found", "text/html; charset=utf-8", html, head, null);
            addLog(method, displayPath, 404, sent, t0);
            return;
        }
        String mime = mimeFor(node.path, node.mime);
        long total = node.size;
        if (total < 0) {
            // Размер неизвестен — читаем файл целиком.
            byte[] data;
            try (InputStream in = openNode(src, node)) {
                if (in == null) throw new FileNotFoundException();
                data = readAll(in);
            } catch (FileNotFoundException e) {
                byte[] html = errorPage(404, tr("Файл недоступен", "File unavailable"),
                        tr("Файл не найден в источнике.", "File not found in the source."));
                int sent = sendSimple(out, 404, "Not Found", "text/html; charset=utf-8", html, head, null);
                addLog(method, displayPath, 404, sent, t0);
                return;
            } catch (SecurityException e) {
                byte[] html = errorPage(403, tr("Нет доступа", "Access denied"),
                        tr("Приложение потеряло доступ к источнику. Выберите его заново.",
                                "The app lost access to the source. Choose it again."));
                int sent = sendSimple(out, 403, "Forbidden", "text/html; charset=utf-8", html, head, null);
                addLog(method, displayPath, 403, sent, t0);
                return;
            }
            long[] r = sendRangeableBytes(out, node.path, mime, data, rangeHeader, head);
            if (r == null) {
                addLog(method, displayPath, 416, 0, t0);
            } else {
                addLog(method, displayPath, (int) r[0], r[1], t0);
            }
            return;
        }
        // Известный размер: отдаём потоком, с поддержкой Range.
        Range rr = parseRange(rangeHeader, total);
        if (rr.present && !rr.valid) {
            String headers = "Content-Range: bytes */" + total + "\r\n";
            byte[] html = errorPage(416, tr("Диапазон недоступен", "Range not available"),
                    tr("Запрошенный фрагмент файла вне его размера.",
                            "The requested byte range is outside the file size."));
            writeHead(out, 416, "Range Not Satisfiable", mime, html.length, headers + "Cache-Control: no-cache\r\n");
            int sent = 0;
            if (!head) {
                out.write(html);
                sent = html.length;
            }
            out.flush();
            addLog(method, displayPath, 416, sent, t0);
            return;
        }
        long start = rr.present ? rr.start : 0;
        long length = rr.present ? rr.end - rr.start + 1 : total;
        int status = rr.present ? 206 : 200;
        String reason = rr.present ? "Partial Content" : "OK";
        String extra = (rr.present ? "Content-Range: bytes " + rr.start + "-" + rr.end + "/" + total + "\r\n" : "");
        long sent = 0;
        if (head) {
            writeHead(out, status, reason, mime, length, extra + "Accept-Ranges: bytes\r\n");
            out.flush();
            addLog(method, displayPath, status, 0, t0);
            return;
        }
        InputStream in = null;
        try {
            in = openNode(src, node);
            if (in == null) throw new FileNotFoundException();
            writeHead(out, status, reason, mime, length, extra + "Accept-Ranges: bytes\r\n");
            skipFully(in, start);
            sent = copyLimited(in, out, length);
            out.flush();
            addLog(method, displayPath, status, sent, t0);
        } catch (FileNotFoundException e) {
            if (sent == 0) {
                byte[] html = errorPage(404, tr("Файл недоступен", "File unavailable"),
                        tr("Файл не найден в источнике.", "File not found in the source."));
                int n = sendSimple(out, 404, "Not Found", "text/html; charset=utf-8", html, head, null);
                addLog(method, displayPath, 404, n, t0);
            } else {
                addLog(method, displayPath, status, sent, t0);
            }
        } catch (SecurityException e) {
            byte[] html = errorPage(403, tr("Нет доступа", "Access denied"),
                    tr("Приложение потеряло доступ к источнику. Выберите его заново.",
                            "The app lost access to the source. Choose it again."));
            int n = sendSimple(out, 403, "Forbidden", "text/html; charset=utf-8", html, head, null);
            addLog(method, displayPath, 403, n, t0);
        } finally {
            if (in != null) {
                try {
                    in.close();
                } catch (IOException ignored) {
                }
            }
        }
    }

    private InputStream openNode(Source src, Node node) throws IOException {
        if (node.assetPath != null) {
            return app.getAssets().open(node.assetPath, AssetManager.ACCESS_STREAMING);
        }
        if (node.docUri == null) throw new FileNotFoundException("no document");
        InputStream in = app.getContentResolver().openInputStream(Uri.parse(node.docUri));
        if (in == null) throw new FileNotFoundException("empty");
        return in;
    }

    // ---------------------------------------------------------------------
    // Ответы
    // ---------------------------------------------------------------------

    private static final class Range {
        boolean present;
        boolean valid;
        long start;
        long end;
    }

    private static Range parseRange(String header, long total) {
        Range r = new Range();
        if (header == null || header.isEmpty()) return r;
        String h = header.trim();
        if (!h.toLowerCase(Locale.ROOT).startsWith("bytes=")) return r;
        String spec = h.substring(6).trim();
        if (spec.contains(",")) return r; // несколько диапазонов не поддерживаем — отдаём файл целиком
        r.present = true;
        r.valid = false;
        int dash = spec.indexOf('-');
        if (dash < 0) return r;
        String a = spec.substring(0, dash).trim();
        String b = spec.substring(dash + 1).trim();
        try {
            if (total <= 0) return r;
            if (a.isEmpty()) {
                if (b.isEmpty()) return r;
                long suffix = Long.parseLong(b);
                if (suffix <= 0) return r;
                r.start = Math.max(0, total - suffix);
                r.end = total - 1;
                r.valid = true;
                return r;
            }
            long start = Long.parseLong(a);
            if (start < 0 || start >= total) return r;
            long end = b.isEmpty() ? total - 1 : Long.parseLong(b);
            if (end < start) return r;
            if (end >= total) end = total - 1;
            r.start = start;
            r.end = end;
            r.valid = true;
            return r;
        } catch (NumberFormatException e) {
            return r;
        }
    }

    /** Отдаёт byte[] с учётом Range. Возвращает {status, bytesSent} или null для 416. */
    private long[] sendRangeableBytes(OutputStream out, String path, String mime, byte[] data, String rangeHeader, boolean head) throws IOException {
        long total = data.length;
        Range rr = parseRange(rangeHeader, total);
        if (rr.present && !rr.valid) {
            String headers = "Content-Range: bytes */" + total + "\r\n";
            byte[] html = errorPage(416, tr("Диапазон недоступен", "Range not available"),
                    tr("Запрошенный фрагмент файла вне его размера.",
                            "The requested byte range is outside the file size."));
            writeHead(out, 416, "Range Not Satisfiable", mime, html.length, headers + "Cache-Control: no-cache\r\n");
            int sent = 0;
            if (!head) {
                out.write(html);
                sent = html.length;
            }
            out.flush();
            return null;
        }
        int status = rr.present ? 206 : 200;
        String reason = rr.present ? "Partial Content" : "OK";
        int off = rr.present ? (int) rr.start : 0;
        int len = rr.present ? (int) (rr.end - rr.start + 1) : data.length;
        String extra = (rr.present ? "Content-Range: bytes " + rr.start + "-" + rr.end + "/" + total + "\r\n" : "") + "Accept-Ranges: bytes\r\n";
        writeHead(out, status, reason, mime, len, extra);
        long sent = 0;
        if (!head) {
            if (len > 0) out.write(data, off, len);
            sent = len;
        }
        out.flush();
        return new long[]{status, sent};
    }

    private int sendSimple(OutputStream out, int status, String reason, String mime, byte[] body, boolean head, String allow) throws IOException {
        String extra = "Cache-Control: no-cache\r\n";
        if (allow != null) extra += "Allow: " + allow + "\r\n";
        writeHead(out, status, reason, mime, body.length, extra);
        int sent = 0;
        if (!head && body.length > 0) {
            out.write(body);
            sent = body.length;
        }
        out.flush();
        return sent;
    }

    private void redirect(OutputStream out, String location) throws IOException {
        String head = "HTTP/1.1 301 Moved Permanently\r\n"
                + "Location: " + location + "\r\n"
                + "Content-Length: 0\r\n"
                + "Cache-Control: no-cache\r\n"
                + "Connection: close\r\n\r\n";
        out.write(head.getBytes(StandardCharsets.UTF_8));
        out.flush();
    }

    private void writeHead(OutputStream out, int status, String reason, String mime, long length, String extra) throws IOException {
        String h = "HTTP/1.1 " + status + " " + reason + "\r\n"
                + "Content-Type: " + mime + "\r\n"
                + "Content-Length: " + length + "\r\n"
                + (extra == null ? "" : extra)
                + "Connection: close\r\n"
                + "Server: LocalHost\r\n"
                + "\r\n";
        out.write(h.getBytes(StandardCharsets.UTF_8));
    }

    private static String mimeFor(String path, String providerMime) {
        String name = path;
        int slash = name.lastIndexOf('/');
        if (slash >= 0) name = name.substring(slash + 1);
        int dot = name.lastIndexOf('.');
        if (dot >= 0 && dot < name.length() - 1) {
            String ext = name.substring(dot + 1).toLowerCase(Locale.ROOT);
            String m = MIME.get(ext);
            if (m != null) return withCharset(m);
        }
        if (providerMime != null && !providerMime.isEmpty() && !"application/octet-stream".equals(providerMime)) {
            return withCharset(providerMime);
        }
        return "application/octet-stream";
    }

    private static String withCharset(String mime) {
        String lower = mime.toLowerCase(Locale.ROOT);
        if (lower.contains("charset=")) return mime;
        if (lower.startsWith("text/") || lower.equals("application/javascript") || lower.equals("application/json")
                || lower.equals("image/svg+xml") || lower.equals("application/xml") || lower.equals("application/manifest+json")) {
            return mime + "; charset=utf-8";
        }
        return mime;
    }

    // ---------------------------------------------------------------------
    // Листинг каталога и страницы ошибок
    // ---------------------------------------------------------------------

    private byte[] listingHtml(Source src, Node dir) {
        boolean en = isEnglish();
        StringBuilder sb = new StringBuilder(4096);
        String title = dir.path.isEmpty() ? "/" : "/" + dir.path + "/";
        sb.append("<!doctype html><html lang=\"").append(en ? "en" : "ru").append("\"><head><meta charset=\"utf-8\">")
                .append("<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">")
                .append("<title>").append(en ? "Contents of " : "Содержимое ").append(esc(title)).append("</title>")
                .append("<style>:root{color-scheme:light dark;--bg:#f8f8fb;--card:#fff;--tx:#1b1b1f;--mut:#5d5f66;--pri:#4f5b92;--line:#e4e4ec}")
                .append("@media(prefers-color-scheme:dark){:root{--bg:#111216;--card:#1b1c22;--tx:#e7e1e6;--mut:#a9a5af;--pri:#b9c3ff;--line:#2c2d36}}")
                .append("*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tx);font:15px/1.45 system-ui,-apple-system,Roboto,sans-serif;padding:24px 16px 40px}")
                .append(".wrap{max-width:680px;margin:0 auto}.top{display:flex;align-items:center;gap:12px;margin-bottom:18px}.logo{width:44px;height:44px;border-radius:14px;background:var(--pri);color:var(--bg);display:grid;place-items:center;font-weight:700;font-size:18px;flex:none}")
                .append(".over{font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--mut)}h1{font-size:20px;font-weight:600;margin:2px 0 0;word-break:break-word}")
                .append(".list{background:var(--card);border:1px solid var(--line);border-radius:20px;overflow:hidden}a.row{display:flex;align-items:center;gap:12px;padding:13px 16px;color:inherit;text-decoration:none;border-bottom:1px solid var(--line)}a.row:last-child{border-bottom:0}a.row:active{background:rgba(127,127,140,.12)}")
                .append(".ic{width:38px;height:38px;border-radius:12px;display:grid;place-items:center;flex:none;background:rgba(127,127,140,.14);font-size:18px}.dir .ic{background:color-mix(in srgb,var(--pri) 18%,transparent)}.nm{flex:1;min-width:0;word-break:break-word}.sz{color:var(--mut);font-size:12px;flex:none}.empty{padding:34px 16px;text-align:center;color:var(--mut)}</style></head><body><div class=\"wrap\">")
                .append("<div class=\"top\"><div class=\"logo\">LH</div><div><div class=\"over\">")
                .append(tr("Локальный сервер · LocalHost", "Local server · LocalHost"))
                .append("</div><h1>").append(esc(title)).append("</h1></div></div>")
                .append("<div class=\"list\">");
        if (!dir.path.isEmpty()) {
            String parent = dir.path.contains("/") ? dir.path.substring(0, dir.path.lastIndexOf('/')) : "";
            sb.append("<a class=\"row dir\" href=\"/").append(encodePath(parent)).append(parent.isEmpty() ? "" : "/").append("\"><span class=\"ic\">↩</span><span class=\"nm\">")
                    .append(tr("На уровень выше", "Up one level")).append("</span></a>");
        }
        if (dir.children.isEmpty()) {
            sb.append("<div class=\"empty\">").append(tr("Папка пуста", "Folder is empty")).append("</div>");
        } else {
            for (Node c : dir.children) {
                String href = "/" + encodePath(c.path) + (c.dir ? "/" : "");
                sb.append("<a class=\"row").append(c.dir ? " dir" : "").append("\" href=\"").append(href).append("\">")
                        .append("<span class=\"ic\">").append(c.dir ? "📁" : fileGlyph(c.name)).append("</span>")
                        .append("<span class=\"nm\">").append(esc(c.name)).append(c.dir ? "/" : "").append("</span>")
                        .append(c.dir ? "<span class=\"sz\">" + tr("папка", "folder") + "</span>" : "<span class=\"sz\">" + humanSize(c.size) + "</span>")
                        .append("</a>");
            }
        }
        sb.append("</div></div></body></html>");
        return sb.toString().getBytes(StandardCharsets.UTF_8);
    }

    private static String fileGlyph(String name) {
        String n = name.toLowerCase(Locale.ROOT);
        if (n.endsWith(".html") || n.endsWith(".htm")) return "🌐";
        if (n.endsWith(".css")) return "🎨";
        if (n.endsWith(".js") || n.endsWith(".mjs")) return "⚙️";
        if (n.endsWith(".png") || n.endsWith(".jpg") || n.endsWith(".jpeg") || n.endsWith(".webp") || n.endsWith(".gif") || n.endsWith(".svg")) return "🖼";
        if (n.endsWith(".mp4") || n.endsWith(".webm") || n.endsWith(".mov")) return "🎬";
        if (n.endsWith(".mp3") || n.endsWith(".wav") || n.endsWith(".ogg")) return "🎵";
        return "📄";
    }

    private String humanSize(long n) {
        if (n < 0) return "";
        boolean en = isEnglish();
        if (n < 1024) return n + (en ? " B" : " Б");
        double v = n / 1024.0;
        if (v < 1024) return String.format(Locale.ROOT, v < 10 ? "%.1f " + (en ? "KB" : "КБ") : "%.0f " + (en ? "KB" : "КБ"), v);
        v /= 1024.0;
        if (v < 1024) return String.format(Locale.ROOT, v < 10 ? "%.1f " + (en ? "MB" : "МБ") : "%.0f " + (en ? "MB" : "МБ"), v);
        v /= 1024.0;
        return String.format(Locale.ROOT, "%.1f " + (en ? "GB" : "ГБ"), v);
    }

    private byte[] errorPage(int code, String title, String text) {
        return ("<!doctype html><html lang=\"" + (isEnglish() ? "en" : "ru") + "\"><head><meta charset=\"utf-8\">"
                + "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
                + "<title>" + code + " · " + esc(title) + "</title>"
                + "<style>:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f8f8fb;color:#1b1b1f;font:15px/1.5 system-ui,-apple-system,Roboto,sans-serif;padding:24px}"
                + "@media(prefers-color-scheme:dark){body{background:#111216;color:#e7e1e6}.card{background:#1b1c22!important;border-color:#2c2d36!important}.code{background:rgba(185,195,255,.16)!important;color:#b9c3ff!important}}"
                + ".card{max-width:420px;background:#fff;border:1px solid #e4e4ec;border-radius:28px;padding:28px 24px;text-align:center}"
                + ".code{display:inline-grid;place-items:center;width:72px;height:72px;border-radius:24px;background:rgba(79,91,146,.12);color:#4f5b92;font-size:24px;font-weight:700;margin-bottom:14px}"
                + "h1{font-size:21px;margin:0 0 8px}p{margin:0;opacity:.75}code{font-family:ui-monospace,monospace;font-size:.92em}</style></head><body>"
                + "<div class=\"card\"><div class=\"code\">" + code + "</div><h1>" + esc(title) + "</h1><p>" + text + "</p></div></body></html>").getBytes(StandardCharsets.UTF_8);
    }

    // ---------------------------------------------------------------------
    // Утилиты
    // ---------------------------------------------------------------------

    private static String readLine(InputStream in, int max) throws IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream(128);
        int c;
        while ((c = in.read()) != -1) {
            if (c == '\n') break;
            if (c != '\r') buf.write(c);
            if (buf.size() > max) throw new IOException("line too long");
        }
        if (c == -1 && buf.size() == 0) return null;
        return new String(buf.toByteArray(), StandardCharsets.UTF_8);
    }

    private static String percentDecode(String s) {
        ByteArrayOutputStream bos = new ByteArrayOutputStream(s.length());
        for (int i = 0; i < s.length(); ) {
            char c = s.charAt(i);
            if (c == '%') {
                if (i + 2 >= s.length()) throw new IllegalArgumentException("bad escape");
                int hi = Character.digit(s.charAt(i + 1), 16);
                int lo = Character.digit(s.charAt(i + 2), 16);
                if (hi < 0 || lo < 0) throw new IllegalArgumentException("bad escape");
                bos.write((hi << 4) | lo);
                i += 3;
            } else if (c < 0x80) {
                bos.write((byte) c);
                i++;
            } else {
                byte[] b = String.valueOf(c).getBytes(StandardCharsets.UTF_8);
                bos.write(b, 0, b.length);
                i++;
            }
        }
        return new String(bos.toByteArray(), StandardCharsets.UTF_8);
    }

    private static String normalizeRel(String decoded) throws BadRequest {
        String[] parts = decoded.split("/", -1);
        ArrayList<String> stack = new ArrayList<>();
        for (String p : parts) {
            if (p.isEmpty() || ".".equals(p)) continue;
            if ("..".equals(p)) {
                if (stack.isEmpty()) throw new BadRequest(403, "forbidden");
                stack.remove(stack.size() - 1);
            } else {
                stack.add(p);
            }
        }
        return String.join("/", stack);
    }

    private static final char[] HEX = "0123456789ABCDEF".toCharArray();

    private static String encodePath(String rel) {
        if (rel == null || rel.isEmpty()) return "";
        StringBuilder sb = new StringBuilder();
        for (String seg : rel.split("/")) {
            if (seg.isEmpty()) continue;
            if (sb.length() > 0) sb.append('/');
            for (byte bb : seg.getBytes(StandardCharsets.UTF_8)) {
                int c = bb & 0xFF;
                if ((c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9')
                        || c == '-' || c == '_' || c == '.' || c == '~') {
                    sb.append((char) c);
                } else {
                    sb.append('%').append(HEX[c >> 4]).append(HEX[c & 15]);
                }
            }
        }
        return sb.toString();
    }

    private static byte[] readAll(InputStream in) throws IOException {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
        return bos.toByteArray();
    }

    private static void skipFully(InputStream in, long n) throws IOException {
        long left = n;
        byte[] buf = new byte[8192];
        while (left > 0) {
            long skipped = in.skip(left);
            if (skipped <= 0) {
                int r = in.read(buf, 0, (int) Math.min(buf.length, left));
                if (r < 0) return;
                skipped = r;
            }
            left -= skipped;
        }
    }

    private static long copyLimited(InputStream in, OutputStream out, long limit) throws IOException {
        byte[] buf = new byte[16384];
        long left = limit;
        long sent = 0;
        while (left > 0) {
            int n = in.read(buf, 0, (int) Math.min(buf.length, left));
            if (n < 0) break;
            out.write(buf, 0, n);
            left -= n;
            sent += n;
        }
        return sent;
    }

    private static String esc(String s) {
        if (s == null) return "";
        StringBuilder sb = new StringBuilder(s.length() + 16);
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '&': sb.append("&amp;"); break;
                case '<': sb.append("&lt;"); break;
                case '>': sb.append("&gt;"); break;
                case '"': sb.append("&quot;"); break;
                case '\'': sb.append("&#39;"); break;
                default: sb.append(c);
            }
        }
        return sb.toString();
    }

    private static void put(JSONObject o, String k, Object v) {
        try {
            o.put(k, v);
        } catch (Exception ignored) {
        }
    }

    private static void putObj(JSONObject o, String k, Object v) {
        try {
            o.put(k, v);
        } catch (Exception ignored) {
        }
    }

    // ---------------------------------------------------------------------
    // Настройки интерфейса и начальные данные
    // ---------------------------------------------------------------------

    public String getAppState() {
        return appStateJson;
    }

    public void setAppState(String json) {
        appStateJson = json == null ? "" : json;
        prefs.edit().putString(K_STATE, appStateJson).apply();
    }
}

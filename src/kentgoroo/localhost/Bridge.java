package kentgoroo.localhost;

import android.app.Activity;
import android.app.WallpaperManager;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.webkit.JavascriptInterface;

import org.json.JSONObject;

import java.util.Locale;

/** Мост между интерфейсом (WebView) и нативным сервером. */
public final class Bridge {

    private final MainActivity activity;
    private final ServerManager sm;

    Bridge(MainActivity activity) {
        this.activity = activity;
        this.sm = ServerManager.get(activity);
    }

    private static String hex(int color) {
        return String.format("#%06X", 0xFFFFFF & color);
    }

    @JavascriptInterface
    public String bootstrap() {
        JSONObject out = new JSONObject();
        try {
            out.put("state", sm.getAppState());

            JSONObject dev = new JSONObject();
            dev.put("sdk", Build.VERSION.SDK_INT);
            dev.put("android", Build.VERSION.RELEASE == null ? "" : Build.VERSION.RELEASE);
            dev.put("version", "1.0.0");
            dev.put("lang", Locale.getDefault().getLanguage());
            dev.put("systemDark", activity.isSystemDark());
            String ip = sm.findLanIp();
            dev.put("localIp", ip == null ? "" : ip);

            // Цвета обоев для Material You (Android 12+).
            String seed = null, wp = null, ws = null, wt = null;
            if (Build.VERSION.SDK_INT >= 27) {
                try {
                    WallpaperManager wm = WallpaperManager.getInstance(activity);
                    android.app.WallpaperColors wc = wm.getWallpaperColors(WallpaperManager.FLAG_SYSTEM);
                    if (wc != null && wc.getPrimaryColor() != null) {
                        Color p = wc.getPrimaryColor();
                        seed = hex(p.toArgb());
                        wp = seed;
                        if (wc.getSecondaryColor() != null) ws = hex(wc.getSecondaryColor().toArgb());
                        if (wc.getTertiaryColor() != null) wt = hex(wc.getTertiaryColor().toArgb());
                    }
                } catch (Throwable ignored) {
                }
            }
            boolean daw = Build.VERSION.SDK_INT >= 31 && seed != null;
            dev.put("dynamicAvailable", daw);
            if (seed != null) {
                dev.put("wallpaperSeed", seed);
                dev.put("wallpaperPrimary", wp == null ? seed : wp);
                dev.put("wallpaperSecondary", ws == null ? seed : ws);
                dev.put("wallpaperTertiary", wt == null ? seed : wt);
            }
            out.put("device", dev);
            out.put("snapshot", sm.snapshot());

            SharedPreferences p = sm.prefs();
            JSONObject bars = new JSONObject();
            bars.put("status", p.getInt("bar_status", 0xFFFDF7FF));
            bars.put("nav", p.getInt("bar_nav", 0xFFF2ECF4));
            bars.put("dark", p.getBoolean("bar_dark", false));
            out.put("bars", bars);
        } catch (Throwable t) {
            // bootstrap всегда возвращает валидный JSON
        }
        return out.toString();
    }

    @JavascriptInterface
    public void saveState(String json) {
        try {
            sm.setAppState(json);
        } catch (Throwable ignored) {
        }
    }

    @JavascriptInterface
    public void setLang(final String lang) {
        try {
            sm.setLang(lang);
            if (sm.isRunning()) ServerService.start(activity);
        } catch (Throwable ignored) {
        }
    }

    @JavascriptInterface
    public String startServer(int port, boolean lan) {
        JSONObject r = sm.startServer(port, lan);
        try {
            if (r.optBoolean("ok", false)) {
                ServerService.start(activity);
                activity.maybeRequestNotifications();
            }
        } catch (Throwable ignored) {
        }
        return r.toString();
    }

    @JavascriptInterface
    public String stopServer() {
        JSONObject r = sm.stopServer();
        try {
            ServerService.stop(activity);
        } catch (Throwable ignored) {
        }
        return r.toString();
    }

    @JavascriptInterface
    public String checkPort(int port, boolean lan) {
        return sm.checkPort(port, lan);
    }

    @JavascriptInterface
    public String pickSource(String kind, String purpose) {
        activity.launchPicker(kind, purpose);
        return "started";
    }

    @JavascriptInterface
    public String applySource(final String mode, final String uri, final String name, final int newPort) {
        new Thread(() -> {
            JSONObject r;
            try {
                r = sm.applySource(mode, uri, name, newPort);
            } catch (Throwable t) {
                r = new JSONObject();
                try {
                    r.put("ok", false);
                    r.put("error", sm.tr("Не удалось применить источник.", "Could not apply the source."));
                } catch (Exception ignored) {
                }
            }
            try {
                boolean restartFailed = r.optBoolean("ok") && r.optBoolean("wasRunning") && r.has("restartError");
                if (sm.isRunning()) ServerService.start(activity);
                else if (restartFailed) ServerService.stop(activity);
            } catch (Throwable ignored) {
            }
            activity.emitEvent("sourceApplied", r.toString());
        }, "localhost-source").start();
        return "started";
    }

    @JavascriptInterface
    public void clearLogs() {
        sm.clearLogs();
    }

    @JavascriptInterface
    public String getSnapshot() {
        return sm.snapshot().toString();
    }

    @JavascriptInterface
    public String copyText(final String text) {
        try {
            activity.runOnUiThread(() -> {
                try {
                    ClipboardManager cm = (ClipboardManager) activity.getSystemService(Context.CLIPBOARD_SERVICE);
                    if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("LocalHost", text));
                } catch (Throwable ignored) {
                }
            });
            return "ok";
        } catch (Throwable t) {
            return "error";
        }
    }

    @JavascriptInterface
    public String openExternal(final String url) {
        if (url == null || !(url.startsWith("http://") || url.startsWith("https://"))) return "error";
        activity.runOnUiThread(() -> {
            try {
                Intent i = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(i);
            } catch (Throwable t) {
                emitToast(sm.tr("Не нашлось браузера для открытия адреса", "No browser found to open the address"));
            }
        });
        return "ok";
    }

    private void emitToast(final String text) {
        try {
            JSONObject o = new JSONObject();
            o.put("text", text);
            activity.emitEvent("toast", o.toString());
        } catch (Throwable ignored) {
        }
    }

    @JavascriptInterface
    public String openPreview(final String url, final String themeJson) {
        if (url == null || !url.startsWith("http://")) return "error";
        activity.runOnUiThread(() -> {
            try {
                Intent i = new Intent(activity, PreviewActivity.class);
                i.putExtra("url", url);
                JSONObject t = new JSONObject();
                try {
                    t = new JSONObject(themeJson == null ? "{}" : themeJson);
                } catch (Exception ignored) {
                }
                i.putExtra("c_primary", t.optString("primary", "#6750A4"));
                i.putExtra("c_surface", t.optString("surface", "#FDF7FF"));
                i.putExtra("c_onSurface", t.optString("onSurface", "#1D1B20"));
                i.putExtra("c_surfaceContainer", t.optString("surfaceContainer", "#F2ECF4"));
                i.putExtra("c_surfaceContainerHigh", t.optString("surfaceContainerHigh", "#ECE6EE"));
                i.putExtra("c_outlineVariant", t.optString("outlineVariant", "#CAC4CF"));
                i.putExtra("c_error", t.optString("error", "#BA1A1A"));
                i.putExtra("c_errorContainer", t.optString("errorContainer", "#FFDAD6"));
                i.putExtra("c_onErrorContainer", t.optString("onErrorContainer", "#93000A"));
                i.putExtra("c_inverseSurface", t.optString("inverseSurface", "#322F35"));
                i.putExtra("c_inverseOnSurface", t.optString("inverseOnSurface", "#F5EFF7"));
                i.putExtra("c_primaryContainer", t.optString("primaryContainer", "#E9DDFF"));
                i.putExtra("c_onPrimaryContainer", t.optString("onPrimaryContainer", "#4D3D75"));
                i.putExtra("dark", t.optBoolean("dark", false));
                String lang = t.optString("lang", "");
                if ("ru".equals(lang) || "en".equals(lang)) sm.setLang(lang);
                i.putExtra("lang", "en".equals(sm.getLang()) ? "en" : "ru");
                activity.startActivity(i);
            } catch (Throwable e) {
                emitToast(sm.tr("Не удалось открыть просмотр", "Could not open preview"));
            }
        });
        return "ok";
    }

    @JavascriptInterface
    public void setSystemBars(final String statusHex, final String navHex, final boolean dark) {
        activity.runOnUiThread(() -> {
            try {
                int s = Color.parseColor(statusHex);
                int n = Color.parseColor(navHex);
                Bars.apply(activity, s, n, dark);
                sm.prefs().edit().putInt("bar_status", s).putInt("bar_nav", n).putBoolean("bar_dark", dark).apply();
            } catch (Throwable ignored) {
            }
        });
    }

    @JavascriptInterface
    public void requestNotifications() {
        activity.maybeRequestNotifications();
    }

    @JavascriptInterface
    public boolean isSystemDark() {
        return activity.isSystemDark();
    }

    @JavascriptInterface
    public String appVersion() {
        return "1.0.0";
    }
}

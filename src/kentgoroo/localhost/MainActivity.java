package kentgoroo.localhost;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

public class MainActivity extends Activity {

    private static final int REQ_PICK = 4201;
    private static final int REQ_NOTIF = 4202;

    private WebView web;
    private ServerManager sm;
    private String pendingKind = "tree";
    private String pendingPurpose = "active";

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        sm = ServerManager.get(this);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);

        SharedPreferences p = getSharedPreferences("localhost", MODE_PRIVATE);
        int statusColor = p.getInt("bar_status", 0xFFFDF7FF);
        int navColor = p.getInt("bar_nav", 0xFFF2ECF4);
        boolean dark = p.getBoolean("bar_dark", false);
        Bars.apply(this, statusColor, navColor, dark);

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(true);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setLoadWithOverviewMode(false);
        s.setUseWideViewPort(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setTextZoom(100);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        if (Build.VERSION.SDK_INT >= 33) {
            try {
                s.setAlgorithmicDarkeningAllowed(false);
            } catch (Throwable ignored) {
            }
        }

        web.setBackgroundColor(statusColor);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                return u == null || !u.toString().startsWith("file:///android_asset/www/");
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return url == null || !url.startsWith("file:///android_asset/www/");
            }
        });
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Bridge(this), "Android");
        setContentView(web);
        web.loadUrl("file:///android_asset/www/index.html");
    }

    boolean isSystemDark() {
        int mode = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return mode == Configuration.UI_MODE_NIGHT_YES;
    }

    void emitEvent(String type, String payloadJson) {
        final String script = "(function(){try{if(window.__lsEvent)window.__lsEvent("
                + JSONObject.quote(type) + "," + JSONObject.quote(payloadJson) + ");}catch(e){}})()";
        runOnUiThread(() -> {
            if (web != null && !isFinishing() && !isDestroyed()) {
                try {
                    web.evaluateJavascript(script, null);
                } catch (Throwable ignored) {
                }
            }
        });
    }

    void launchPicker(final String kind, final String purpose) {
        runOnUiThread(() -> {
            pendingKind = "file".equals(kind) ? "file" : "tree";
            pendingPurpose = purpose == null ? "active" : purpose;
            try {
                Intent i;
                if ("file".equals(pendingKind)) {
                    i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("*/*");
                } else {
                    i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
                }
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                        | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
                        | (pendingKind.equals("tree") ? Intent.FLAG_GRANT_PREFIX_URI_PERMISSION : 0));
                startActivityForResult(i, REQ_PICK);
            } catch (Throwable t) {
                try {
                    JSONObject o = new JSONObject();
                    o.put("ok", false);
                    o.put("purpose", pendingPurpose);
                    o.put("error", sm.tr("На этом устройстве нет системного выбора файлов.",
                            "This device has no system file picker."));
                    emitEvent("picker", o.toString());
                } catch (Exception ignored) {
                }
            }
        });
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQ_PICK) return;
        final String kind = pendingKind;
        final String purpose = pendingPurpose;
        final Uri uri = (resultCode == RESULT_OK && data != null) ? data.getData() : null;
        if (uri == null) {
            try {
                JSONObject o = new JSONObject();
                o.put("ok", false);
                o.put("cancelled", true);
                o.put("purpose", purpose);
                o.put("mode", kind);
                emitEvent("picker", o.toString());
            } catch (Exception ignored) {
            }
            return;
        }
        try {
            getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (Throwable ignored) {
        }
        new Thread(() -> {
            JSONObject res = sm.describeSource(kind, uri.toString(), "");
            try {
                res.put("purpose", purpose);
                res.put("mode", kind);
                res.put("uri", uri.toString());
            } catch (Exception ignored) {
            }
            emitEvent("picker", res.toString());
        }, "localhost-pick").start();
    }

    void maybeRequestNotifications() {
        runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT < 33) return;
            try {
                if (checkSelfPermission("android.permission.POST_NOTIFICATIONS") == PackageManager.PERMISSION_GRANTED) return;
                SharedPreferences p = getSharedPreferences("localhost", MODE_PRIVATE);
                if (p.getBoolean("notif_asked", false)) return;
                p.edit().putBoolean("notif_asked", true).apply();
                requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, REQ_NOTIF);
            } catch (Throwable ignored) {
            }
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        emitEvent("resume", "{}");
    }

    @Override
    protected void onPause() {
        emitEvent("pause", "{}");
        super.onPause();
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        try {
            JSONObject o = new JSONObject();
            o.put("systemDark", isSystemDark());
            emitEvent("config", o.toString());
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onBackPressed() {
        if (web == null) {
            super.onBackPressed();
            return;
        }
        web.evaluateJavascript(
                "(function(){try{return !!(window.__lsBack&&window.__lsBack());}catch(e){return false}})()",
                value -> {
                    boolean handled = value != null && value.contains("true");
                    if (!handled) superBack();
                });
    }

    private void superBack() {
        super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            try {
                web.loadUrl("about:blank");
                web.removeJavascriptInterface("Android");
                web.destroy();
            } catch (Throwable ignored) {
            }
            web = null;
        }
        super.onDestroy();
    }
}

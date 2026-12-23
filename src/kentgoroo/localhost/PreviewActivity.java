package kentgoroo.localhost;

import android.app.Activity;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.Toast;

/** Встроенный просмотр страницы, которую отдаёт локальный сервер. */
public class PreviewActivity extends Activity {

    private static final int REQ_FILE = 7101;

    private WebView web;
    private ProgressBar progress;
    private ImageButton backBtn, forwardBtn, reloadBtn, externalBtn, closeBtn;
    private ValueCallback<Uri[]> fileCallback;
    private String initialUrl = "";
    private String currentUrl = "";
    private String lastFailedUrl = null;
    private boolean showingError = false;
    private String localIp = "";
    private boolean en = false;

    private String tr(String ru, String eng) {
        return en ? eng : ru;
    }

    private boolean dark;
    private int cPrimary, cSurface, cOnSurface, cSurfaceContainer, cSurfaceContainerHigh,
            cOutlineVariant, cError, cErrorContainer, cOnErrorContainer,
            cInverseSurface, cInverseOnSurface, cPrimaryContainer, cOnPrimaryContainer;

    private static int color(Intent i, String key, int fallback) {
        try {
            return Color.parseColor(i.getStringExtra(key));
        } catch (Throwable t) {
            return fallback;
        }
    }

    private int dp(float v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Intent intent = getIntent();
        initialUrl = intent == null ? "" : intent.getStringExtra("url");
        if (initialUrl == null || !initialUrl.startsWith("http://")) {
            finish();
            return;
        }
        String lang = intent.getStringExtra("lang");
        if (!"ru".equals(lang) && !"en".equals(lang)) lang = ServerManager.get(this).getLang();
        en = "en".equals(lang);
        dark = intent.getBooleanExtra("dark", false);
        cPrimary = color(intent, "c_primary", 0xFF6750A4);
        cSurface = color(intent, "c_surface", dark ? 0xFF141218 : 0xFFFDF7FF);
        cOnSurface = color(intent, "c_onSurface", dark ? 0xFFE6E0E9 : 0xFF1D1B20);
        cSurfaceContainer = color(intent, "c_surfaceContainer", dark ? 0xFF211F26 : 0xFFF2ECF4);
        cSurfaceContainerHigh = color(intent, "c_surfaceContainerHigh", dark ? 0xFF2B2930 : 0xFFECE6EE);
        cOutlineVariant = color(intent, "c_outlineVariant", dark ? 0xFF49454F : 0xFFCAC4CF);
        cError = color(intent, "c_error", 0xFFBA1A1A);
        cErrorContainer = color(intent, "c_errorContainer", dark ? 0xFF93000A : 0xFFFFDAD6);
        cOnErrorContainer = color(intent, "c_onErrorContainer", dark ? 0xFFFFDAD6 : 0xFF93000A);
        cInverseSurface = color(intent, "c_inverseSurface", dark ? 0xFFE6E0E9 : 0xFF322F35);
        cInverseOnSurface = color(intent, "c_inverseOnSurface", dark ? 0xFF322F35 : 0xFFF5EFF7);
        cPrimaryContainer = color(intent, "c_primaryContainer", dark ? 0xFF4D3D75 : 0xFFE9DDFF);
        cOnPrimaryContainer = color(intent, "c_onPrimaryContainer", dark ? 0xFFE9DDFF : 0xFF4D3D75);

        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        Bars.apply(this, cSurface, cSurfaceContainer, dark);

        String ip = ServerManager.get(this).findLanIp();
        localIp = ip == null ? "" : ip;

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(cSurface);

        web = new WebView(this);
        web.setBackgroundColor(cSurface);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowContentAccess(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setTextZoom(100);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        if (Build.VERSION.SDK_INT >= 33) {
            try {
                s.setAlgorithmicDarkeningAllowed(false);
            } catch (Throwable ignored) {
            }
        }
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return handleUrl(request.getUrl() == null ? null : request.getUrl().toString());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleUrl(url);
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                if (url != null && (url.startsWith("http://") || url.startsWith("https://"))) {
                    currentUrl = url;
                }
                progress.setVisibility(View.VISIBLE);
                updateButtons();
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                progress.setVisibility(View.GONE);
                updateButtons();
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request != null && request.isForMainFrame()) {
                    String failed = request.getUrl() == null ? currentUrl : request.getUrl().toString();
                    String desc = error == null || error.getDescription() == null ? "" : error.getDescription().toString();
                    showErrorPage(failed, desc);
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                if (newProgress >= 100) {
                    progress.setVisibility(View.GONE);
                } else {
                    progress.setVisibility(View.VISIBLE);
                    progress.setProgress(newProgress);
                }
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) {
                    fileCallback.onReceiveValue(null);
                }
                fileCallback = callback;
                try {
                    Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("*/*");
                    startActivityForResult(Intent.createChooser(i, tr("Выберите файл", "Choose a file")), REQ_FILE);
                    return true;
                } catch (Throwable t) {
                    fileCallback = null;
                    if (callback != null) callback.onReceiveValue(null);
                    return false;
                }
            }
        });
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));

        // Тонкий индикатор загрузки сверху.
        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        progress.setProgressTintList(ColorStateList.valueOf(cPrimary));
        progress.setProgressBackgroundTintList(ColorStateList.valueOf(Color.TRANSPARENT));
        progress.setVisibility(View.GONE);
        FrameLayout.LayoutParams pLp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(3));
        pLp.gravity = Gravity.TOP;
        root.addView(progress, pLp);

        // Плавающая панель управления в стиле Material 3.
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        GradientDrawable pill = new GradientDrawable();
        pill.setShape(GradientDrawable.RECTANGLE);
        pill.setCornerRadius(dp(30));
        pill.setColor(cSurfaceContainerHigh);
        pill.setStroke(Math.max(1, dp(1)), withAlpha(cOutlineVariant, 0.55f));
        bar.setBackground(pill);
        bar.setElevation(dp(8));
        bar.setPadding(dp(6), dp(6), dp(6), dp(6));

        backBtn = makeButton(R.drawable.ic_back, tr("Назад", "Back"));
        forwardBtn = makeButton(R.drawable.ic_forward, tr("Вперёд", "Forward"));
        reloadBtn = makeButton(R.drawable.ic_refresh, tr("Обновить", "Reload"));
        externalBtn = makeButton(R.drawable.ic_external, tr("Открыть в браузере", "Open in browser"));
        closeBtn = makeButton(R.drawable.ic_close, tr("Закрыть", "Close"));

        backBtn.setOnClickListener(v -> {
            if (web.canGoBack()) web.goBack();
            else finish();
        });
        forwardBtn.setOnClickListener(v -> {
            if (web.canGoForward()) web.goForward();
        });
        reloadBtn.setOnClickListener(v -> {
            if (showingError && lastFailedUrl != null) {
                showingError = false;
                web.loadUrl(lastFailedUrl);
            } else {
                web.reload();
            }
        });
        externalBtn.setOnClickListener(v -> openExternal(showingError && lastFailedUrl != null ? lastFailedUrl : currentUrl));
        closeBtn.setOnClickListener(v -> finish());

        addToBar(bar, backBtn);
        addToBar(bar, forwardBtn);
        addToBar(bar, reloadBtn);
        addToBar(bar, externalBtn);
        addToBar(bar, closeBtn);

        FrameLayout.LayoutParams bLp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT);
        bLp.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
        bLp.bottomMargin = dp(22);
        root.addView(bar, bLp);

        setContentView(root);

        currentUrl = initialUrl;
        web.loadUrl(initialUrl);
        updateButtons();
    }

    private ImageButton makeButton(int iconRes, String desc) {
        ImageButton b = new ImageButton(this);
        b.setImageResource(iconRes);
        b.setColorFilter(cOnSurface);
        b.setContentDescription(desc);
        b.setScaleType(ImageButton.ScaleType.CENTER_INSIDE);
        b.setPadding(dp(11), dp(11), dp(11), dp(11));
        RippleDrawable ripple = new RippleDrawable(
                ColorStateList.valueOf(withAlpha(cOnSurface, 0.14f)), null, new ColorDrawable(Color.WHITE));
        b.setBackground(ripple);
        return b;
    }

    private void addToBar(LinearLayout bar, ImageButton b) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(46), dp(46));
        lp.setMargins(dp(1), 0, dp(1), 0);
        bar.addView(b, lp);
    }

    private static int withAlpha(int color, float alpha) {
        return (color & 0x00FFFFFF) | (Math.round(alpha * 255f) << 24);
    }

    private boolean handleUrl(String url) {
        if (url == null) return true;
        Uri u;
        try {
            u = Uri.parse(url);
        } catch (Throwable t) {
            return true;
        }
        String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase(java.util.Locale.ROOT);
        if (scheme.equals("http") || scheme.equals("https")) {
            String host = u.getHost() == null ? "" : u.getHost();
            if ("127.0.0.1".equals(host) || "localhost".equalsIgnoreCase(host)
                    || (!localIp.isEmpty() && localIp.equals(host))) {
                showingError = false;
                return false;
            }
            openExternal(url);
            return true;
        }
        if (scheme.equals("about") || scheme.equals("data") || scheme.equals("blob")
                || scheme.equals("javascript") || scheme.equals("file")) {
            return false;
        }
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, u);
            startActivity(i);
        } catch (Throwable t) {
            Toast.makeText(this, tr("Нет приложения для этой ссылки", "No app can open this link"), Toast.LENGTH_SHORT).show();
        }
        return true;
    }

    private void openExternal(String url) {
        if (url == null || !(url.startsWith("http://") || url.startsWith("https://"))) return;
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Throwable t) {
            Toast.makeText(this, tr("Не нашлось браузера", "No browser found"), Toast.LENGTH_SHORT).show();
        }
    }

    private void updateButtons() {
        if (forwardBtn != null) {
            boolean canF = web != null && web.canGoForward();
            forwardBtn.setAlpha(canF ? 1f : 0.35f);
            forwardBtn.setEnabled(canF);
        }
        if (backBtn != null) {
            boolean canB = web != null && web.canGoBack();
            backBtn.setImageResource(R.drawable.ic_back);
            backBtn.setAlpha(1f);
            backBtn.setContentDescription(canB ? tr("Назад", "Back") : tr("Закрыть просмотр", "Close preview"));
        }
    }

    private static String esc(String s) {
        if (s == null) return "";
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '&': b.append("&amp;"); break;
                case '<': b.append("&lt;"); break;
                case '>': b.append("&gt;"); break;
                case '"': b.append("&quot;"); break;
                case '\'': b.append("&#39;"); break;
                default: b.append(c);
            }
        }
        return b.toString();
    }

    private static String hex(int c) {
        return String.format("#%06X", 0xFFFFFF & c);
    }

    private void showErrorPage(String failedUrl, String desc) {
        lastFailedUrl = failedUrl;
        currentUrl = failedUrl;
        showingError = true;
        progress.setVisibility(View.GONE);
        String html = "<!doctype html><html lang=\"" + (en ? "en" : "ru") + "\"><head><meta charset=\"utf-8\">"
                + "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
                + "<title>" + esc(tr("Страница недоступна", "Page unavailable")) + "</title><style>"
                + "html,body{margin:0;min-height:100%;background:" + hex(cSurface) + ";color:" + hex(cOnSurface)
                + ";font-family:Roboto,-apple-system,system-ui,sans-serif}"
                + "body{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box}"
                + ".card{max-width:360px;text-align:center}"
                + ".ic{width:88px;height:88px;border-radius:28px;margin:0 auto 20px;background:" + hex(cErrorContainer)
                + ";color:" + hex(cOnErrorContainer) + ";display:flex;align-items:center;justify-content:center}"
                + "h1{font-size:24px;line-height:1.25;font-weight:600;margin:0 0 10px;letter-spacing:-.2px}"
                + "p{font-size:15px;line-height:1.5;margin:0 0 22px;color:" + hex(cOnSurface) + ";opacity:.72}"
                + "a.btn{display:inline-flex;align-items:center;gap:8px;background:" + hex(cPrimary)
                + ";color:#fff;text-decoration:none;font-weight:600;font-size:14px;padding:13px 24px;border-radius:100px}"
                + "a.btn:active{opacity:.86}.hint{margin-top:16px;font-size:12px;opacity:.55;word-break:break-all}"
                + "</style></head><body><div class=\"card\">"
                + "<div class=\"ic\"><svg width=\"42\" height=\"42\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 9v4\"/><path d=\"M12 17h.01\"/><path d=\"M10.3 3.6 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.6a2 2 0 0 0-3.4 0Z\"/></svg></div>"
                + "<h1>" + esc(tr("Страница не открылась", "The page did not open")) + "</h1>"
                + "<p>" + esc(tr("Проверьте, что сервер LocalHost всё ещё запущен на этом устройстве, и попробуйте ещё раз.",
                "Check that the LocalHost server is still running on this device and try again.")) + "</p>"
                + "<a class=\"btn\" href=\"" + esc(failedUrl) + "\">" + esc(tr("Повторить", "Retry")) + "</a>"
                + "<div class=\"hint\">" + esc(failedUrl) + (desc == null || desc.isEmpty() ? "" : "<br>" + esc(desc)) + "</div>"
                + "</div></body></html>";
        web.loadDataWithBaseURL(failedUrl, html, "text/html", "utf-8", failedUrl);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_FILE) {
            ValueCallback<Uri[]> cb = fileCallback;
            fileCallback = null;
            if (cb != null) {
                Uri[] result = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
                cb.onReceiveValue(result);
            }
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override
    protected void onPause() {
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            try {
                web.stopLoading();
                web.loadUrl("about:blank");
                web.destroy();
            } catch (Throwable ignored) {
            }
            web = null;
        }
        super.onDestroy();
    }
}

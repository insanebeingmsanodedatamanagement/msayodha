package com.msayodha.game;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/** The game in a full screen window. Every file comes from inside the app; the internet is only used for rooms. */
public class MainActivity extends Activity {
    // An address Android keeps for apps' own files. It never goes out to the internet.
    private static final String HOST = "appassets.androidplatform.net", HOME = "https://" + HOST + "/";
    private static final Map<String, String> TYPES = new HashMap<>();
    static {
        String[] t = { "html", "text/html", "js", "text/javascript", "css", "text/css", "json", "application/json", "webmanifest", "application/manifest+json", "svg", "image/svg+xml",
            "png", "image/png", "jpg", "image/jpeg", "webp", "image/webp", "woff2", "font/woff2", "glb", "model/gltf-binary", "hdr", "application/octet-stream", "bin", "application/octet-stream", "mp3", "audio/mpeg" };
        for (int i = 0; i < t.length; i += 2) TYPES.put(t[i], t[i + 1]);
    }
    private WebView web;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        open();
    }

    private void open() {
        web = new WebView(this);
        web.setBackgroundColor(0xff060a12);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setLongClickable(false);
        web.setOnLongClickListener(v -> true);
        web.setHapticFeedbackEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        web.setWebViewClient(new Files());
        setContentView(web);
        web.loadUrl(HOME);
        full();
    }

    private class Files extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!HOST.equals(u.getHost())) return "https".equals(u.getScheme()) && !getString(R.string.server).isEmpty() && getString(R.string.server).equals(u.getHost()) ? null : "https".equals(u.getScheme()) || "http".equals(u.getScheme()) ? none(403, "Blocked") : null;
            return file(u.getPath(), r.getRequestHeaders());
        }
        // Links to other sites open in the phone's browser, never inside the game.
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (HOST.equals(u.getHost()) && "https".equals(u.getScheme())) return false;
            if ("https".equals(u.getScheme()) && r.hasGesture()) try { startActivity(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE)); } catch (Exception e) { /* no browser */ }
            return true;
        }
        // Android may take the page's memory away while the app is in the background. Start it again instead of closing.
        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            if (v == web) { v.destroy(); open(); }
            return true;
        }
    }

    private WebResourceResponse none(int code, String why) {
        return new WebResourceResponse("text/plain", "utf-8", code, why, new HashMap<>(), new ByteArrayInputStream(new byte[0]));
    }

    private WebResourceResponse file(String path, Map<String, String> asked) {
        if (path == null || path.contains("..") || path.contains("\\")) return none(404, "Not found");
        if (path.equals("/")) path = "/index.html";
        String type = TYPES.get(path.substring(path.lastIndexOf('.') + 1));
        if (type == null) return none(404, "Not found");
        try {
            InputStream in = getAssets().open("www" + path, android.content.res.AssetManager.ACCESS_RANDOM);
            Map<String, String> head = new HashMap<>();
            head.put("X-Content-Type-Options", "nosniff");
            head.put("Cache-Control", "no-cache");
            boolean text = type.startsWith("text/") || type.endsWith("json");
            if (path.equals("/index.html")) head.put("Content-Security-Policy", getString(R.string.policy));
            if (!type.equals("audio/mpeg")) return new WebResourceResponse(type, text ? "utf-8" : null, 200, "OK", head, in);
            // Music players ask for a slice of the file.
            int size = in.available(), from = 0, to = size - 1, code = 200;
            String range = null;
            for (Map.Entry<String, String> h : asked.entrySet()) if (h.getKey().equalsIgnoreCase("range")) range = h.getValue();
            if (range != null && range.matches("bytes=\\d{1,9}-\\d{0,9}")) {
                String[] p = range.substring(6).split("-", -1);
                from = Integer.parseInt(p[0]);
                if (!p[1].isEmpty()) to = Math.min(to, Integer.parseInt(p[1]));
                if (from > to) { in.close(); return none(416, "Range Not Satisfiable"); }
                code = 206;
                head.put("Content-Range", "bytes " + from + "-" + to + "/" + size);
            }
            head.put("Accept-Ranges", "bytes");
            byte[] part = new byte[to - from + 1];
            long left = from;
            while (left > 0) { long n = in.skip(left); if (n <= 0) break; left -= n; }
            int at = 0, n;
            while (at < part.length && (n = in.read(part, at, part.length - at)) > 0) at += n;
            in.close();
            head.put("Content-Length", String.valueOf(part.length));
            return new WebResourceResponse(type, null, code, code == 206 ? "Partial Content" : "OK", head, new ByteArrayInputStream(part));
        } catch (IOException e) {
            return none(404, "Not found");
        }
    }

    // The back button closes what's open or pauses the fight. On the front page it leaves the app.
    @Override public boolean onKeyDown(int key, KeyEvent e) {
        if (key != KeyEvent.KEYCODE_BACK) return super.onKeyDown(key, e);
        web.evaluateJavascript("!!(window.yodhaBack && yodhaBack())", done -> { if (!"true".equals(done)) moveTaskToBack(true); });
        return true;
    }

    private void full() {
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) { c.hide(WindowInsets.Type.systemBars()); c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }
    @Override public void onWindowFocusChanged(boolean on) { super.onWindowFocusChanged(on); if (on) full(); }
    @Override protected void onPause() { super.onPause(); web.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); full(); }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
}

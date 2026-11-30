package studio.northline.breakwater;

import android.app.Activity;
import android.os.Bundle;
import android.net.Uri;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;

public final class RoomActivity extends Activity {
    private WebView view;
    private String host;

    static boolean allowedHost(String host) {
        if (host == null || !host.matches("[0-9]{1,3}(\\.[0-9]{1,3}){3}")) return false;
        String[] octets = host.split("\\.");
        int first = Integer.parseInt(octets[0]), second = Integer.parseInt(octets[1]);
        for (String s : octets) {
            if (Integer.parseInt(s) > 255 || !s.equals(Integer.toString(Integer.parseInt(s)))) return false;
        }
        return first == 10 || first == 192 && second == 168
                || first == 172 && second >= 16 && second <= 31 || first == 127;
    }
    private boolean sameHost(Uri dest) {
        return "http".equals(dest.getScheme()) && host.equals(dest.getHost()) && dest.getPort() == 8787;
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        host = getIntent().getStringExtra("host");
        if (!allowedHost(host)) { finish(); return; }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        view = new WebView(this);
        view.getSettings().setJavaScriptEnabled(true);
        view.getSettings().setDomStorageEnabled(true);
        view.getSettings().setAllowFileAccess(false);
        view.getSettings().setAllowContentAccess(false);
        view.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                return !sameHost(req.getUrl());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                if (sameHost(req.getUrl())) return null;
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden", null, new ByteArrayInputStream(new byte[0]));
            }
        });
        setContentView(view);
        view.loadUrl("http://" + host + ":8787/operations.html");
    }
    @Override public void onBackPressed() {
        if (view == null) { finish(); return; }
        view.evaluateJavascript("window.breakwaterBack ? window.breakwaterBack() : false", handled -> {
            if (!"true".equals(handled)) finish();
        });
    }
    @Override protected void onPause() {
        if (view != null) {
            view.evaluateJavascript("window.breakwaterPause && window.breakwaterPause()", null);
            view.onPause();
        }
        super.onPause();
    }
    @Override protected void onResume() { super.onResume(); if (view != null) view.onResume(); }
    @Override protected void onDestroy() {
        if (view != null) { ((android.view.ViewGroup)view.getParent()).removeView(view); view.destroy(); }
        super.onDestroy();
    }
}

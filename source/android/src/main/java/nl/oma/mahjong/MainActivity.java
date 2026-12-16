package nl.oma.mahjong;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {
    private WebView web;
    private PassBilling pass;
    private AdsBridge ads;   // made only when the game first asks about ads
    private GoogleLogin google;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(0xFF0B4D3C);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(true);
        s.setTextZoom(100); // the game already uses big text; keep the layout intact
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if ("file".equals(u.getScheme())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { }
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "Android");
        pass = new PassBilling(this, web);
        google = new GoogleLogin(this, web);
        // Android 15+ draws every app edge to edge (and from targetSdk 36 that cannot be switched off):
        // keep the game out from under the status bar, the navigation bar, a camera cutout and the keyboard
        // by padding a green frame around the WebView. Older Android already does this itself.
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFF0B4D3C);
        root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
                @Override
                public WindowInsets onApplyWindowInsets(View v, WindowInsets in) {
                    android.graphics.Insets i = in.getInsets(WindowInsets.Type.systemBars()
                            | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                    v.setPadding(i.left, i.top, i.right, i.bottom);
                    return WindowInsets.CONSUMED;
                }
            });
        }
        setContentView(root);
        // From targetSdk 36 Android 16 no longer calls onBackPressed(): the back gesture comes through
        // this callback instead (Android 13+). Older phones still use onBackPressed() below.
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                new OnBackInvokedCallback() {
                    @Override
                    public void onBackInvoked() { askGameAboutBack(); }
                });
        }
        TestChannel.attach(this, web);   // the test app only: looks for new test builds (src/debug); the real app: nothing
        String code = inviteCode(getIntent());
        if (state != null) { web.restoreState(state); if (code != null) passInvite(code); }
        else web.loadUrl("file:///android_asset/www/index.html" + (code != null ? "?kring=" + code : ""));
    }

    // omajong://join?kring=CODE (the website's invite page): only letters and digits get through
    static String inviteCode(Intent i) {
        Uri u = i == null ? null : i.getData();
        if (u == null || !"omajong".equals(u.getScheme())) return null;
        String c = u.getQueryParameter("kring");
        if (c == null) return null;
        c = c.toUpperCase(java.util.Locale.ROOT).replaceAll("[^A-Z0-9]", "");
        return c.length() >= 4 && c.length() <= 12 ? c : null;
    }

    private void passInvite(String code) {
        web.evaluateJavascript("window.joinInvite && window.joinInvite('" + code + "')", null);
    }

    @Override
    protected void onNewIntent(Intent intent) {   // singleTask: an invite while the game is already open
        super.onNewIntent(intent);
        setIntent(intent);
        String code = inviteCode(intent);
        if (code != null && web != null) passInvite(code);
    }

    class Bridge {
        @JavascriptInterface
        public void vibrate(long ms) {
            try {
                Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (v == null || !v.hasVibrator()) return;
                long d = Math.max(1, Math.min(ms, 400));
                if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createOneShot(d, VibrationEffect.DEFAULT_AMPLITUDE));
                else v.vibrate(d);
            } catch (Exception e) { }
        }

        // Who installed the app: "com.android.vending" = Google Play. The game sells the Familiepas through Play only
        // then; the APK from the website pays on the website (circles/pass.js passFromPlay).
        @JavascriptInterface
        public String installer() {
            try {
                if (Build.VERSION.SDK_INT >= 30) {
                    String p = getPackageManager().getInstallSourceInfo(getPackageName()).getInstallingPackageName();
                    return p == null ? "" : p;
                }
                @SuppressWarnings("deprecation")
                String p = getPackageManager().getInstallerPackageName(getPackageName());
                return p == null ? "" : p;
            } catch (Exception e) { return ""; }
        }

        // The Familiepas (PassBilling.java): answers come back as window.passEvent(json)
        @JavascriptInterface
        public void passConnect() { runOnUiThread(() -> pass.connect()); }

        @JavascriptInterface
        public void passBuy(String cid, String account) { runOnUiThread(() -> pass.buy(cid, account)); }

        @JavascriptInterface
        public void passOwned() { runOnUiThread(() -> pass.owned()); }

        // the solo ad-free pass (same Play Billing connection; answers through window.passEvent too)
        @JavascriptInterface
        public void passBuySolo(String pid, String account) { runOnUiThread(() -> pass.buySolo(pid, account)); }

        // Ads (AdsBridge.java): the game decides when; answers come back as window.adEvent(json)
        @JavascriptInterface
        public void adConsent() { runOnUiThread(() -> adsBridge().askConsent()); }

        @JavascriptInterface
        public void adLoad(String unit) { runOnUiThread(() -> adsBridge().load(unit)); }

        @JavascriptInterface
        public void adShow() { runOnUiThread(() -> adsBridge().show()); }

        @JavascriptInterface
        public void adPrivacy() { runOnUiThread(() -> adsBridge().privacy()); }

        // the test app ("Omajong test", debug build, Google's test ads only): ads on right away, for trying them
        @JavascriptInterface
        public boolean adTest() { return BuildConfig.DEBUG; }

        // Google login (GoogleLogin.java): the answer comes back as window.googleEvent(json)
        @JavascriptInterface
        public void googleSignIn(String clientId, String mode) { runOnUiThread(() -> google.signIn(clientId, mode)); }
    }

    private AdsBridge adsBridge() {
        if (ads == null) ads = new AdsBridge(this, web);
        return ads;
    }

    @Override
    public void onBackPressed() { askGameAboutBack(); }

    // The game closes its own pop-up or screen when it can; otherwise the app goes to the background
    // (what back did before on Android 12+: the game keeps its state, nothing is closed).
    private void askGameAboutBack() {
        web.evaluateJavascript("(window.handleBack && window.handleBack()) ? 'yes' : 'no'", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String v) {
                if (v == null || !v.contains("yes")) moveTaskToBack(true);
            }
        });
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause();
        web.pauseTimers();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        web.resumeTimers();
    }

    @Override
    protected void onDestroy() {
        if (pass != null) pass.end();
        if (web != null) web.destroy();
        super.onDestroy();
    }
}

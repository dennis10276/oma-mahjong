package nl.oma.mahjong;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.SharedPreferences;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.os.VibrationEffect;
import android.provider.Settings;
import org.json.JSONObject;
import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;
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
    private static final String GAME = "file:///android_asset/www/index.html";
    private boolean clipPending;   // the very first start: look for an invite on the clipboard once the window has focus
    private boolean gameLoaded;    // (only used on that first start)
    static volatile boolean inFront;   // the game is on screen: a reminder that comes due now is not shown (Reminders.java)
    private static final int ASK_NOTIFY = 7100;   // the permission question for reminders (Android 13+)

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
        String code = inviteCode(getIntent()), door = familyDoor(getIntent());
        String[] remind = Reminders.fromIntent(getIntent());   // a tap on a reminder (used once: a recreated window must not count it again)
        if (remind != null) { getIntent().removeExtra("remindKind"); Log.i(Reminders.TAG, "opened from reminder: " + remind[0] + " (cold)"); }
        if (door != null) Log.i("OmajongInvite", "family link from cold: " + door);   // (Phone check reads this)
        String push = Extras.pushOpen(getIntent());
        if (push != null) getIntent().removeExtra("omaOpen");
        if (state != null) { web.restoreState(state); if (code != null) passInvite(code); else if (door != null) passDoor(door); else if (remind != null) passRemind(remind); else if (push != null) passPush(push); }
        else if (code != null) web.loadUrl(GAME + "?kring=" + code);
        else if (door != null) web.loadUrl(GAME + "?familie=" + door);
        else if (remind != null) web.loadUrl(GAME + "?remind=" + remind[0] + "&open=" + remind[1]);
        else if (push != null) web.loadUrl(GAME + "?push=" + push);
        else if (!prefs().getBoolean("clipChecked", false)) {
            // Installed from the website's invite page (the APK, no Play): the page put the invite link on the
            // clipboard. Android only lets an app read it once its window has focus, so the first start waits
            // for that and opens the game with the code. A slow phone may take longer than 2 s: then the game
            // starts anyway, and the check still runs as soon as the focus comes (reopening with the code).
            clipPending = true;
            new Handler(Looper.getMainLooper()).postDelayed(new Runnable() {
                @Override
                public void run() { if (!gameLoaded) { gameLoaded = true; web.loadUrl(GAME); } }
            }, 2000);
        }
        else web.loadUrl(GAME);
    }

    private SharedPreferences prefs() { return getSharedPreferences("omajong", MODE_PRIVATE); }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) firstLoad();
    }

    private void firstLoad() {
        if (!clipPending) return;
        clipPending = false;
        prefs().edit().putBoolean("clipChecked", true).apply();
        String code = clipboardInvite();
        Log.i("OmajongInvite", "first start, clipboard invite: " + (code == null ? "none" : code)
            + (gameLoaded ? " (after the game started)" : ""));   // (Phone check reads this)
        if (gameLoaded && code == null) return;
        gameLoaded = true;
        web.loadUrl(GAME + (code != null ? "?kring=" + code : ""));   // a few seconds in: nothing is lost by reopening
    }

    // Our own invite link on the clipboard (omasmahjong.nl or omajong.nl /uitnodiging/?c=CODE or /en/invite/?c=CODE): its code,
    // and the clipboard is cleared so it is used once. Anything else on the clipboard is left alone.
    private String clipboardInvite() {
        try {
            ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm == null || !cm.hasPrimaryClip()) return null;
            ClipData clip = cm.getPrimaryClip();
            if (clip == null || clip.getItemCount() == 0) return null;
            CharSequence text = clip.getItemAt(0).getText();
            String code = inviteFromText(text == null ? null : text.toString());
            if (code != null && Build.VERSION.SDK_INT >= 28) cm.clearPrimaryClip();
            return code;
        } catch (Exception e) { return null; }
    }

    static String inviteFromText(String t) {
        if (t == null || t.length() > 500) return null;
        java.util.regex.Matcher m = java.util.regex.Pattern
            .compile("(?:omasmahjong|omajong)\\.nl/(?:uitnodiging|en/invite)/?\\?c=([A-Za-z0-9]{8})(?![A-Za-z0-9])").matcher(t);
        return m.find() ? m.group(1).toUpperCase(java.util.Locale.ROOT) : null;
    }

    // omajong://join?kring=CODE (the website's invite page): only letters and digits get through
    static String inviteCode(Intent i) {
        Uri u = i == null ? null : i.getData();
        if (u == null) return null;
        String c;
        if ("omajong".equals(u.getScheme())) c = u.getQueryParameter("kring");
        else if (siteLink(u) && u.getPath() != null && u.getPath().matches("/(uitnodiging|en/invite)/?")) c = u.getQueryParameter("c");   // (.WebLinks, off for now)
        else return null;
        if (c == null) return null;
        c = c.toUpperCase(java.util.Locale.ROOT).replaceAll("[^A-Z0-9]", "");
        return c.length() == 8 ? c : null;   // Circles.CIRCLES.codeLen
    }

    private void passInvite(String code) {
        web.evaluateJavascript("window.joinInvite && window.joinInvite('" + code + "')", null);
    }

    // omajong://family?do=nieuw|code|open (the website's family buttons): make a family, type a code, or my families.
    // Only these three words get through.
    // a link on the website itself that Android hands to the app (the .WebLinks alias in the manifest, off for now)
    static boolean siteLink(Uri u) {
        return u != null && "https".equals(u.getScheme()) && ("omasmahjong.nl".equals(u.getHost()) || "omajong.nl".equals(u.getHost()));
    }

    static String familyDoor(Intent i) {
        Uri u = i == null ? null : i.getData();
        boolean site = siteLink(u) && u.getPath() != null && u.getPath().matches("/open/?");   // omajong.nl/open?do=nieuw|code|open
        if (u == null || !(site || ("omajong".equals(u.getScheme()) && "family".equals(u.getHost())))) return null;
        String d = u.getQueryParameter("do");
        return "nieuw".equals(d) || "code".equals(d) || "open".equals(d) ? d : null;
    }

    private void passDoor(String door) {
        web.evaluateJavascript("window.familyDoor && window.familyDoor('" + door + "')", null);
    }

    // a tap on a push message that says where to go (Extras.pushOpen; push sleeps until the game switches it on)
    private void passPush(String open) {
        web.evaluateJavascript("window.pushOpen && window.pushOpen('" + open + "')", null);
    }

    // a tap on a reminder while the game is in memory: the game counts it and opens the screen (features/remind)
    private void passRemind(String[] r) {
        web.evaluateJavascript("window.remindOpen && window.remindOpen('" + r[0] + "', '" + r[1] + "')", null);
    }

    @Override
    protected void onNewIntent(Intent intent) {   // singleTask: an invite while the game is already open
        super.onNewIntent(intent);
        setIntent(intent);
        String[] remind = Reminders.fromIntent(intent);
        if (remind != null) {
            intent.removeExtra("remindKind");
            Log.i(Reminders.TAG, "opened from reminder: " + remind[0] + " (while open)");
            if (web != null) passRemind(remind);
            return;
        }
        String code = inviteCode(intent);
        Log.i("OmajongInvite", "link while open: " + (code == null ? "none" : code));
        if (code != null && web != null) passInvite(code);
        String door = familyDoor(intent);
        if (door != null) Log.i("OmajongInvite", "family link while open: " + door);
        if (door != null && code == null && web != null) passDoor(door);
        String push = Extras.pushOpen(intent);
        if (push != null) { intent.removeExtra("omaOpen"); if (code == null && door == null && web != null) passPush(push); }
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

        // the test app ("Oma's Mahjong test", debug build, Google's test ads only): ads on right away, for trying them
        @JavascriptInterface
        public boolean adTest() { return BuildConfig.DEBUG; }

        // Google login (GoogleLogin.java): the answer comes back as window.googleEvent(json)
        @JavascriptInterface
        public void googleSignIn(String clientId, String mode) { runOnUiThread(() -> google.signIn(clientId, mode)); }

        // Reminders (Reminders.java, the game's features/remind): the game plans, Android shows them at their time.
        // Answers come back as window.remindEvent(json): { type: 'perm', granted } and { type: 'review' }.
        @JavascriptInterface
        public boolean remindSupported() { return true; }

        @JavascriptInterface
        public boolean remindAllowed() { return Reminders.allowed(MainActivity.this); }
        @JavascriptInterface
        public int remindCanAsk() { return notifyCanAsk(); }
        // is this kind of reminder ("daily", "week") switched on in the phone's settings for the app (a player can
        // switch one kind off there while notifications as a whole stay allowed)
        @JavascriptInterface
        public boolean remindChannelOn(String kind) { return Reminders.channelOn(MainActivity.this, kind); }

        @JavascriptInterface
        public void remindAsk() { runOnUiThread(() -> askNotify()); }

        @JavascriptInterface
        public void remindSet(String json) { Reminders.set(MainActivity.this, json); }

        @JavascriptInterface
        public void remindClear() { Reminders.clear(MainActivity.this); }

        // another look for the reminders (icon, colours, pictures), handed over by a later game update so that it
        // needs no new app; "" = the built-in look again (Reminders.look). The game does not call it yet.
        @JavascriptInterface
        public boolean remindLook(String json) { return Reminders.look(MainActivity.this, json); }

        @JavascriptInterface
        public void remindSettings() { runOnUiThread(() -> openNotifySettings()); }

        // Google's own in-app review box (Play only; the game asks once, after a PERFECT level past 10).
        // Google decides whether it really shows; the game hears back either way.
        @JavascriptInterface
        public void reviewAsk() { runOnUiThread(() -> askReview()); }

        // The app's own number (android:versionCode). The game asks for a newer app when this is too low
        // (www/js/core/update.js, the must-update screen); an app from before 1.0 has no shellCode at all.
        @JavascriptInterface
        public int shellCode() { return BuildConfig.VERSION_CODE; }

        // What this app can do, for the game to look at before it uses something: {"code":123,"caps":["share",...]}
        @JavascriptInterface
        public String caps() {
            try {
                JSONObject j = new JSONObject();
                j.put("code", BuildConfig.VERSION_CODE);
                j.put("caps", new org.json.JSONArray(java.util.Arrays.asList(Extras.CAPS)));
                // who made the phone ("xiaomi", "samsung", "google"): some makers draw notifications their own way,
                // so a later game update can pick a reminder look per maker (REMIND_RULES.look). Stays in the game.
                j.put("maker", String.valueOf(android.os.Build.MANUFACTURER).toLowerCase(java.util.Locale.ROOT));
                return j.toString();
            } catch (Exception e) { return "{}"; }
        }

        // "Autostart" on phones that stop a closed app for good (Extras.java): is it on (1, 0, -1 = the phone does
        // not say), and the screen where the player switches it on
        @JavascriptInterface
        public int autostart() { return Extras.autostartState(MainActivity.this); }
        @JavascriptInterface
        public void autostartOpen() { runOnUiThread(() -> Log.i("Omajong", "autostart screen: " + Extras.autostartOpen(MainActivity.this))); }
        // battery saving: is this app left out of it (1, 0, -1), the phone's list where the player sets that, and the
        // app's own page in the phone's settings (Extras.java; asleep until the game uses them)
        @JavascriptInterface
        public int battery() { return Extras.batteryState(MainActivity.this); }
        @JavascriptInterface
        public void batteryOpen() { runOnUiThread(() -> Log.i("Omajong", "battery screen: " + Extras.batteryOpen(MainActivity.this))); }
        @JavascriptInterface
        public void appSettingsOpen() { runOnUiThread(() -> Log.i("Omajong", "app settings: " + Extras.appSettingsOpen(MainActivity.this))); }

        // ---- asleep until the game uses them (Extras.java): ready for later, so new things need no new app ----
        @JavascriptInterface
        public void share(String text) { runOnUiThread(() -> Extras.shareText(MainActivity.this, text)); }

        @JavascriptInterface
        public void shareImage(String pngBase64, String text) { runOnUiThread(() -> Extras.shareImage(MainActivity.this, pngBase64, text)); }

        @JavascriptInterface
        public void webLinks(boolean on) { Extras.webLinks(MainActivity.this, on); }

        @JavascriptInterface
        public void pushOn(String appId, String apiKey, String projectId, String senderId) { runOnUiThread(() -> Extras.pushOn(MainActivity.this, web, appId, apiKey, projectId, senderId)); }

        @JavascriptInterface
        public void pushOff() { Extras.pushOff(MainActivity.this); }

        @JavascriptInterface
        public void playUpdate() { runOnUiThread(() -> Extras.playUpdate(MainActivity.this, web)); }
    }

    // the notification permission: Android 13+ asks the player; older phones have it already (unless switched off)
    private void askNotify() {
        if (Build.VERSION.SDK_INT < 33 || checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) == android.content.pm.PackageManager.PERMISSION_GRANTED) {
            remindEvent("perm", Reminders.allowed(this));
            return;
        }
        try { getSharedPreferences("omajong", MODE_PRIVATE).edit().putBoolean("notifyAsked", true).apply(); } catch (Throwable t) { }
        requestPermissions(new String[] { android.Manifest.permission.POST_NOTIFICATIONS }, ASK_NOTIFY);
    }

    /* Will Android still show its own question for notifications? 1 = yes; 0 = no: they are allowed already, or this
       Android has no such question (12 and older), or the player refused it for good (Android shows it at most twice).
       Then only the phone's settings can switch them on (openNotifySettings). The game asks more than once now (owner,
       2026-12-17: "Can we softforce to turn on permissions as much as possible?") and uses this to pick between asking
       and showing the way to the settings. (An app that asked before this version existed answers 1 once more; the
       question then comes back refused at once and the game shows the settings button.) */
    private int notifyCanAsk() {
        try {
            if (Build.VERSION.SDK_INT < 33) return 0;
            if (checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) == android.content.pm.PackageManager.PERMISSION_GRANTED) return 0;
            boolean asked = getSharedPreferences("omajong", MODE_PRIVATE).getBoolean("notifyAsked", false);
            return !asked || shouldShowRequestPermissionRationale(android.Manifest.permission.POST_NOTIFICATIONS) ? 1 : 0;
        } catch (Throwable t) { return 0; }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        if (code != ASK_NOTIFY) return;
        boolean ok = res.length > 0 && res[0] == android.content.pm.PackageManager.PERMISSION_GRANTED;
        Log.i(Reminders.TAG, "permission " + (ok ? "granted" : "denied"));
        remindEvent("perm", ok);
    }

    private void openNotifySettings() {
        try {
            Intent i = Build.VERSION.SDK_INT >= 26
                ? new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName())
                : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()));
            startActivity(i);
        } catch (Exception e) { }
    }

    private void askReview() {
        try {
            final ReviewManager rm = ReviewManagerFactory.create(this);
            rm.requestReviewFlow().addOnCompleteListener(t -> {
                if (!t.isSuccessful()) { remindEvent("review", false); return; }
                rm.launchReviewFlow(this, t.getResult()).addOnCompleteListener(f -> remindEvent("review", true));
            });
        } catch (Exception e) { remindEvent("review", false); }
    }

    private void remindEvent(String type, boolean ok) {
        try {
            JSONObject j = new JSONObject();
            j.put("type", type); j.put("perm".equals(type) ? "granted" : "ok", ok);
            final String js = "window.remindEvent && window.remindEvent(" + JSONObject.quote(j.toString()) + ")";
            runOnUiThread(() -> web.evaluateJavascript(js, null));
        } catch (Exception e) { }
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
        inFront = false;
        super.onPause();
        web.onPause();
        web.pauseTimers();
    }

    @Override
    protected void onResume() {
        super.onResume();
        inFront = true;
        Reminders.clearShown(this);   // the player is here: reminders in the shade have done their job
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

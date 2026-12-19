package nl.oma.mahjong;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.Application;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * The test app ("Oma's Mahjong test", nl.oma.mahjong.test) updates itself.
 *
 * The workflow "Test app" (source/tools/test-app.yml) builds it from the branch next and puts it on the GitHub
 * release "test-next" (until 17 Dec 2026: "test-app", from every branch) with a small test.json:
 * {"code": build number, "apk": file name, "branch", "msg", "sha", "shell"}.
 * Each time the app comes to the front (at most once a minute) it reads test.json; when the build there is newer
 * than its own, it asks "Nieuwe testversie ... installeren?", downloads it and installs it over itself (same key,
 * higher version code). Android asks once to allow installing from this app, and may ask to confirm the update.
 *
 * Most builds only change the game (www): those come in the background, like the real app's updates. The game asks
 * for the test build's version.json and bundle.json through the bridge OmaTest (a page cannot fetch them from GitHub
 * itself) and switches on the home screen (www/js/core/update.js). Only a build whose Android shell differs (test.json
 * "shell", a hash of source/android made by the workflow) is offered here as a whole app to install.
 *
 * The test app also marks its WebView (" OmaTestApp" in the user agent): the game then uses the test area of the
 * database and never the live game files.
 *
 * The real app has an empty TestChannel (src/release) and none of this.
 */
final class TestChannel {
    private TestChannel() { }

    private static final String MARK = " OmaTestApp";
    private static boolean watching;
    private static long lastCheck;
    private static boolean busy;
    private static int laterCode;        // "Later" was tapped for this build: ask again for a newer one or next start
    private static final Handler ui = new Handler(Looper.getMainLooper());

    static void attach(Activity activity, WebView web) {
        WebSettings s = web.getSettings();
        String ua = s.getUserAgentString();
        if (ua == null || !ua.contains(MARK)) s.setUserAgentString((ua == null ? "" : ua) + MARK);
        final String feed = feed(activity);
        if (feed.isEmpty()) return;    // a test build from the Phone check: no update channel
        web.addJavascriptInterface(new Bridge(web, feed, meta(activity, "omaTestShell")), "OmaTest");
        if (watching) return;
        watching = true;
        activity.getApplication().registerActivityLifecycleCallbacks(new Application.ActivityLifecycleCallbacks() {
            @Override public void onActivityResumed(Activity a) { if (a instanceof MainActivity) check(a); }
            @Override public void onActivityCreated(Activity a, Bundle b) { }
            @Override public void onActivityStarted(Activity a) { }
            @Override public void onActivityPaused(Activity a) { }
            @Override public void onActivityStopped(Activity a) { }
            @Override public void onActivitySaveInstanceState(Activity a, Bundle b) { }
            @Override public void onActivityDestroyed(Activity a) { }
        });
    }

    /** Where the test builds are (the release's download address, ending in /), from the build. */
    private static String feed(Activity a) {
        String f = meta(a, "omaTestFeed");
        return f.isEmpty() || f.endsWith("/") ? f : f + "/";
    }

    private static String meta(Activity a, String name) {
        try {
            ApplicationInfo ai = a.getPackageManager().getApplicationInfo(a.getPackageName(), PackageManager.GET_META_DATA);
            Object v = ai.metaData == null ? null : ai.metaData.get(name);
            return v == null ? "" : String.valueOf(v).trim();
        } catch (Exception e) {
            return "";
        }
    }

    /** For the game (www/js/core/update.js): this build's shell, and the test build's small files. */
    static final class Bridge {
        private final WebView web;
        private final String feed, shell;

        Bridge(WebView web, String feed, String shell) { this.web = web; this.feed = feed; this.shell = shell; }

        @JavascriptInterface
        public String shell() { return shell; }

        /** version.json or bundle.json of the newest test build; answers window.__omaTestDone(id, text or null). */
        @JavascriptInterface
        public void fetch(final int id, final String name) {
            if (!"version.json".equals(name) && !"bundle.json".equals(name)) { done(id, null); return; }
            new Thread(() -> {
                String text = null;
                try { text = new String(get(feed + name + "?t=" + System.currentTimeMillis()), "UTF-8"); } catch (Exception e) { }
                done(id, text);
            }).start();
        }

        private void done(final int id, final String text) {
            final String js = "window.__omaTestDone && window.__omaTestDone(" + id + "," + (text == null ? "null" : JSONObject.quote(text)) + ")";
            ui.post(() -> web.evaluateJavascript(js, null));
        }
    }

    @SuppressWarnings("deprecation")
    private static long ownCode(Activity a) {
        try {
            PackageInfo p = a.getPackageManager().getPackageInfo(a.getPackageName(), 0);
            return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode;
        } catch (Exception e) {
            return Long.MAX_VALUE;
        }
    }

    private static void check(final Activity a) {
        if (busy || System.currentTimeMillis() - lastCheck < 60 * 1000) return;
        lastCheck = System.currentTimeMillis();
        busy = true;
        final String feed = feed(a);
        final String shell = meta(a, "omaTestShell");
        final long own = ownCode(a);
        new Thread(() -> {
            try {
                final JSONObject j = new JSONObject(new String(get(feed + "test.json?t=" + System.currentTimeMillis()), "UTF-8"));
                final int code = j.optInt("code", 0);
                // the same shell: the game takes the new files itself, in the background (Bridge, update.js)
                boolean sameShell = !shell.isEmpty() && shell.equals(j.optString("shell", ""));
                if (code <= own || code == laterCode || sameShell) { busy = false; return; }
                ui.post(() -> ask(a, feed, j, code));
            } catch (Exception e) {
                busy = false;      // no network or no test.json yet: try again later
            }
        }).start();
    }

    private static void ask(final Activity a, final String feed, final JSONObject j, final int code) {
        if (a.isFinishing() || a.isDestroyed()) { busy = false; lastCheck = 0; return; }
        String msg = "Build " + code + " van " + j.optString("branch", "?");
        String what = j.optString("msg", "");
        if (!what.isEmpty()) msg += "\n\n" + what;
        msg += "\n\nDeze versie verandert de app zelf, dus Android moet hem installeren. Nu installeren? Je voortgang blijft bewaard.";
        new AlertDialog.Builder(a)
            .setTitle("Nieuwe testversie")
            .setMessage(msg)
            .setCancelable(false)
            .setPositiveButton("Installeren", (d, w) -> install(a, feed, j.optString("apk", "")))
            .setNegativeButton("Later", (d, w) -> { laterCode = code; busy = false; })
            .show();
    }

    private static void install(final Activity a, final String feed, final String apk) {
        if (apk.isEmpty()) { busy = false; return; }
        // Android 8+: this app must be allowed to install apps (asked once). Back in the app, the question comes again.
        if (Build.VERSION.SDK_INT >= 26 && !a.getPackageManager().canRequestPackageInstalls()) {
            Toast.makeText(a, "Zet 'Toestaan' aan voor Oma's Mahjong test en ga dan terug.", Toast.LENGTH_LONG).show();
            try {
                a.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + a.getPackageName())));
            } catch (Exception e) { }
            busy = false;
            lastCheck = 0;
            return;
        }
        Toast.makeText(a, "Testversie wordt geladen...", Toast.LENGTH_LONG).show();
        new Thread(() -> {
            String fail = null;
            try {
                byte[] bytes = get(feed + apk);
                PackageInstaller pi = a.getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                p.setAppPackageName(a.getPackageName());
                p.setSize(bytes.length);
                if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
                int id = pi.createSession(p);
                try (PackageInstaller.Session s = pi.openSession(id)) {
                    try (OutputStream out = s.openWrite("test.apk", 0, bytes.length)) {
                        out.write(bytes);
                        s.fsync(out);
                    }
                    Intent done = new Intent(a, TestInstall.class);
                    int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                    s.commit(PendingIntent.getActivity(a, 4711, done, flags).getIntentSender());
                }
            } catch (Exception e) {
                fail = String.valueOf(e.getMessage());
            }
            final String f = fail;
            ui.post(() -> {
                busy = false;
                if (f != null) { lastCheck = 0; Toast.makeText(a, "Testversie laden lukte niet: " + f, Toast.LENGTH_LONG).show(); }
            });
        }).start();
    }

    private static byte[] get(String url) throws Exception {
        for (int hop = 0; hop < 5; hop++) {       // GitHub sends release files on via a redirect
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setUseCaches(false);
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(15000);
            c.setReadTimeout(60000);
            int r = c.getResponseCode();
            if (r >= 300 && r < 400 && c.getHeaderField("Location") != null) {
                url = new URL(new URL(url), c.getHeaderField("Location")).toString();
                c.disconnect();
                continue;
            }
            if (r != 200) { c.disconnect(); throw new Exception("HTTP " + r); }
            try (InputStream in = c.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[65536];
                for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
                return out.toByteArray();
            } finally {
                c.disconnect();
            }
        }
        throw new Exception("too many redirects");
    }
}

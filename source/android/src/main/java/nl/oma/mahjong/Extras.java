package nl.oma.mahjong;

import android.app.Activity;
import android.content.ClipData;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.util.Base64;
import android.util.Log;
import android.webkit.WebView;
import androidx.core.content.FileProvider;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.appupdate.AppUpdateOptions;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.UpdateAvailability;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.messaging.FirebaseMessaging;
import java.io.File;
import java.io.FileOutputStream;
import org.json.JSONObject;

/* Things the app can do that the game does not use yet (the owner, 2026-12-17: "think about things we would want in the
   future that would need a new apk. We want it to be ready for it"). Every one of them sleeps: nothing here runs, asks a
   permission or sends anything until the game calls it through the bridge (MainActivity.Bridge), and the game only does
   that once its own switch in www/js/rules.js is on. So a later game update can start using them without a new app.
   Android.caps() tells the game which of these this app has. */
final class Extras {
    static final String TAG = "OmajongExtras";
    static final String[] CAPS = { "vibrate", "installer", "pass", "ads", "google", "remind", "remindLook", "remindArt", "remindFold", "remindOwnPic", "remindCanAsk", "remindChannel", "review",
        "shellCode", "share", "shareImage", "push", "pushRemind", "webLinks", "playUpdate", "autostart", "battery", "appSettings" };
    private Extras() { }

    /* "Autostart" (owner, 2026-12-17, on his own Xiaomi: "If I press seintje and then forcefully close the app it wont
       come. Other apps popups come up even with closed apps"). Xiaomi, Oppo, Vivo, Huawei and others stop an app for
       good when it is swiped away, planned work and all, unless the phone's "Autostart" switch is on for it; the big
       chat apps have that switch on from the factory. An app cannot flip the switch, only show the player where it
       is. autostartState: 1 = on, 0 = off (only a Xiaomi tells), -1 = this phone does not say. */
    static int autostartState(Context c) {
        try {
            Object r = Class.forName("android.miui.AppOpsUtils").getMethod("getApplicationAutoStart", Context.class, String.class)
                .invoke(null, c, c.getPackageName());
            if (r instanceof Integer) return ((Integer) r) == 0 ? 1 : 0;   // (0 = allowed, as in AppOpsManager)
        } catch (Throwable t) { }
        return -1;
    }
    // the makers' own screens with that switch, tried in turn
    private static final String[][] AUTOSTART = {
        { "com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity" },
        { "com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity" },
        { "com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity" },
        { "com.oppo.safe", "com.oppo.safe.permission.startup.StartupAppListActivity" },
        { "com.oplus.safecenter", "com.oplus.safecenter.startupapp.view.StartupAppListActivity" },
        { "com.oneplus.security", "com.oneplus.security.chainlaunch.view.ChainLaunchAppListActivity" },
        { "com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity" },
        { "com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.BgStartUpManager" },
        { "com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity" },
        { "com.huawei.systemmanager", "com.huawei.systemmanager.optimize.process.ProtectActivity" },
        { "com.hihonor.systemmanager", "com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity" },
        { "com.asus.mobilemanager", "com.asus.mobilemanager.autostart.AutoStartActivity" },
        { "com.meizu.safe", "com.meizu.safe.permission.SmartBGActivity" },
    };
    // opens the screen with the switch; when the phone has none of them, the app's own page in the phone's settings
    // (on a Xiaomi the switch is on that page too). Answers which one opened: "maker", "app" or "".
    static String autostartOpen(Activity a) {
        for (String[] t : AUTOSTART) {
            try {
                a.startActivity(new Intent().setComponent(new android.content.ComponentName(t[0], t[1])).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                return "maker";
            } catch (Throwable e) { }
        }
        try {
            a.startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                android.net.Uri.parse("package:" + a.getPackageName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            return "app";
        } catch (Throwable e) { return ""; }
    }

    /* Battery saving (owner, 2026-12-17: "Can we softforce to turn on permissions as much as possible?"). Google Play
       lets only chat, safety, automation and companion apps ask the player directly to be left out of battery saving
       (the REQUEST_IGNORE_BATTERY_OPTIMIZATIONS question); a game may only show the phone's own list, where the
       player does it herself. So: is this app left out (1, 0, -1 = unknown), and the screen with that list (when the
       phone has none, the app's own page in the phone's settings). Asleep until the game uses them. */
    static int batteryState(Context c) {
        try {
            android.os.PowerManager pm = (android.os.PowerManager) c.getSystemService(Context.POWER_SERVICE);
            return pm == null ? -1 : pm.isIgnoringBatteryOptimizations(c.getPackageName()) ? 1 : 0;
        } catch (Throwable t) { return -1; }
    }
    static String batteryOpen(Activity a) {
        try {
            a.startActivity(new Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            return "list";
        } catch (Throwable e) { }
        return appSettingsOpen(a) ? "app" : "";
    }
    // the app's own page in the phone's settings (permissions, notifications, battery: every switch a player can set)
    static boolean appSettingsOpen(Activity a) {
        try {
            a.startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:" + a.getPackageName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            return true;
        } catch (Throwable e) { return false; }
    }

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("omajong", Context.MODE_PRIVATE); }

    private static void tell(final Activity a, final WebView web, String fn, String type, boolean ok, String value) {
        try {
            JSONObject j = new JSONObject();
            j.put("type", type); j.put("ok", ok);
            if (value != null) j.put("value", value);
            final String js = "window." + fn + " && window." + fn + "(" + JSONObject.quote(j.toString()) + ")";
            a.runOnUiThread(() -> { try { web.evaluateJavascript(js, null); } catch (Exception e) { } });
        } catch (Exception e) { }
    }

    // ---------- sharing: Android's own share sheet, with words or with a picture and words ----------
    static void shareText(Activity a, String text) {
        try {
            if (text == null || text.isEmpty() || text.length() > 2000) return;
            Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
            a.startActivity(Intent.createChooser(i, null));
        } catch (Exception e) { Log.w(TAG, "share failed", e); }
    }

    // pngBase64: a PNG the game drew (a win, a figure), at most about 3 MB. It is kept in the app's own cache folder and
    // handed to the app the player picks, through a FileProvider (no storage permission).
    static void shareImage(Activity a, String pngBase64, String text) {
        try {
            if (pngBase64 == null || pngBase64.length() > 4200000) return;
            byte[] png = Base64.decode(pngBase64, Base64.DEFAULT);
            if (png.length < 8 || png[1] != 'P' || png[2] != 'N' || png[3] != 'G') return;
            File dir = new File(a.getCacheDir(), "share");
            if (!dir.exists() && !dir.mkdirs()) return;
            File f = new File(dir, "omajong.png");
            try (FileOutputStream out = new FileOutputStream(f)) { out.write(png); }
            Uri u = FileProvider.getUriForFile(a, a.getPackageName() + ".share", f);
            Intent i = new Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM, u);
            if (text != null && !text.isEmpty() && text.length() <= 2000) i.putExtra(Intent.EXTRA_TEXT, text);
            i.setClipData(ClipData.newRawUri(null, u));
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            a.startActivity(Intent.createChooser(i, null));
        } catch (Exception e) { Log.w(TAG, "share picture failed", e); }
    }

    // ---------- links on omajong.nl that open the app (Android App Links) ----------
    // The manifest holds them in an activity alias (.WebLinks) that is switched off. on = true switches it on for this
    // phone. Android only sends the links here once omajong.nl also publishes /.well-known/assetlinks.json with this
    // app's certificates; until then switching it on changes nothing on Android 12 and later.
    static void webLinks(Context c, boolean on) {
        try {
            c.getPackageManager().setComponentEnabledSetting(new ComponentName(c, c.getPackageName() + ".WebLinks"),
                on ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                PackageManager.DONT_KILL_APP);
        } catch (Exception e) { Log.w(TAG, "web links switch failed", e); }
    }

    // ---------- push messages (Firebase Cloud Messaging) ----------
    // Asleep until pushOn: no Firebase app exists, no token is made, nothing leaves the phone. pushOn gets the project's
    // public app settings from the game (they are not secrets), remembers them so a message can also wake the app after
    // a restart (OmaApp.onCreate -> wake), and answers window.pushEvent({ type: 'token', ok, value: <token> }).
    // The permission to show notifications is the same one the reminders ask (Android.remindAsk).
    static boolean wake(Context c) {
        try {
            SharedPreferences p = prefs(c);
            String app = p.getString("pushApp", "");
            if (app.isEmpty()) return false;
            if (FirebaseApp.getApps(c).isEmpty()) {
                FirebaseApp.initializeApp(c.getApplicationContext(), new FirebaseOptions.Builder()
                    .setApplicationId(app).setApiKey(p.getString("pushKey", ""))
                    .setProjectId(p.getString("pushProject", "")).setGcmSenderId(p.getString("pushSender", "")).build());
            }
            return true;
        } catch (Exception e) { Log.w(TAG, "push wake failed", e); return false; }
    }

    static void pushOn(final Activity a, final WebView web, String appId, String apiKey, String projectId, String senderId) {
        try {
            if (appId == null || apiKey == null || projectId == null || senderId == null || appId.isEmpty()) { tell(a, web, "pushEvent", "token", false, null); return; }
            prefs(a).edit().putString("pushApp", appId).putString("pushKey", apiKey).putString("pushProject", projectId).putString("pushSender", senderId).apply();
            if (!wake(a)) { tell(a, web, "pushEvent", "token", false, null); return; }
            FirebaseMessaging.getInstance().setAutoInitEnabled(true);
            FirebaseMessaging.getInstance().getToken().addOnCompleteListener(t -> {
                boolean ok = t.isSuccessful() && t.getResult() != null;
                Log.i(TAG, "push token " + (ok ? "made" : "failed"));
                tell(a, web, "pushEvent", "token", ok, ok ? t.getResult() : null);
            });
        } catch (Exception e) { Log.w(TAG, "push on failed", e); tell(a, web, "pushEvent", "token", false, null); }
    }

    static void pushOff(Context c) {
        try {
            boolean was = wake(c);
            prefs(c).edit().remove("pushApp").remove("pushKey").remove("pushProject").remove("pushSender").apply();
            if (!was) return;
            FirebaseMessaging.getInstance().setAutoInitEnabled(false);
            FirebaseMessaging.getInstance().deleteToken();
        } catch (Exception e) { Log.w(TAG, "push off failed", e); }
    }

    // a tap on a push message: its data may say where to go ("omaOpen": a short word); only small letters get through
    static String pushOpen(Intent i) {
        try {
            String o = i == null ? null : i.getStringExtra("omaOpen");
            return o != null && o.matches("[a-z]{1,16}") ? o : null;
        } catch (Exception e) { return null; }
    }

    // ---------- Google Play's own "update this app" screen (only does something in an app installed from Play) ----------
    static void playUpdate(final Activity a, final WebView web) {
        try {
            final AppUpdateManager m = AppUpdateManagerFactory.create(a);
            m.getAppUpdateInfo().addOnCompleteListener(t -> {
                try {
                    if (!t.isSuccessful() || t.getResult().updateAvailability() != UpdateAvailability.UPDATE_AVAILABLE
                            || !t.getResult().isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)) { tell(a, web, "playUpdateEvent", "update", false, null); return; }
                    m.startUpdateFlow(t.getResult(), a, AppUpdateOptions.newBuilder(AppUpdateType.IMMEDIATE).build());
                    tell(a, web, "playUpdateEvent", "update", true, null);
                } catch (Exception e) { tell(a, web, "playUpdateEvent", "update", false, null); }
            });
        } catch (Exception e) { tell(a, web, "playUpdateEvent", "update", false, null); }
    }
}

package nl.oma.mahjong;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.util.Log;

import androidx.work.Data;
import androidx.work.ExistingWorkPolicy;
import androidx.work.OneTimeWorkRequest;
import androidx.work.WorkManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.concurrent.TimeUnit;

/* Reminders the player asked for (2.02; the game's features/remind/remind.js plans them).

   The game hands over the whole plan as JSON (window.Android.remindSet), at most six items
   { id: 1..6, at: epoch ms, kind: daily|weekly|week, title, text, open: daily|ranking, go: the button's word }; this class replaces whatever was
   planned before with one WorkManager job per item (unique name "remind-<id>"). WorkManager keeps them over a restart
   of the phone without a boot receiver; the timing may be a little late, which is fine (no exact-alarm permission).
   When a job runs (RemindWorker) it shows exactly what was planned: nothing is checked online, nothing leaves the phone.
   It shows nothing while the game itself is on screen, or when Android has notifications for the app switched off.

   Two channels, so the player can switch each off in Android too: "Dagpuzzel" (daily and weekly) and "Familieweek".
   A tap opens the game (MainActivity) with the extras remindKind / remindOpen; the game counts it and opens the screen.

   The look (owner, 2026-12-17: "nicer logo also and the app colours and theme"): the small icon is a mahjong tile with a
   sunflower (ic_remind), the app logo sits on the right as the large icon, the accent is the colour of the button the
   tap leads to in the game (the daily puzzle's orange, the green of the family week; both dark enough that Android does
   not shift them: the first gold turned brown on a white card), and the button under it carries the game's own word
   ("Nu spelen"), in the game's language. From Android 12 the opened reminder shows a picture of sunflower tiles on the
   sunflower field (remind_pic, drawn from the real game); older Androids cut the text to one line beside a picture,
   so there the whole text stays (BigText). */
final class Reminders {
    static final String TAG = "OmajongRemind";   // (Phone check reads these log lines)
    static final int SLOTS = 6;
    private static final int NOTE_BASE = 7000;   // notification ids 7001..7006
    private static final long MAX_AHEAD = 45L * 24 * 3600 * 1000;

    private Reminders() { }

    // replace the plan; a bad item is dropped, never the whole plan
    static int set(Context ctx, String json) {
        WorkManager wm = WorkManager.getInstance(ctx.getApplicationContext());
        boolean[] used = new boolean[SLOTS + 1];
        int n = 0;
        try {
            JSONArray a = new JSONArray(json == null ? "[]" : json);
            long now = System.currentTimeMillis();
            for (int i = 0; i < a.length() && i < SLOTS; i++) {
                JSONObject o = a.optJSONObject(i);
                if (o == null) continue;
                int id = o.optInt("id", 0);
                long at = o.optLong("at", 0);
                String kind = pick(o.optString("kind"), "daily", "weekly", "week");
                String open = pick(o.optString("open"), "daily", "ranking");
                String title = clip(o.optString("title"), 60), text = clip(o.optString("text"), 200), go = clip(o.optString("go"), 30);
                if (id < 1 || id > SLOTS || used[id] || kind == null || text.isEmpty() || at <= now || at - now > MAX_AHEAD) continue;
                used[id] = true;
                Data d = new Data.Builder().putInt("id", id).putString("kind", kind).putString("open", open == null ? "" : open)
                    .putString("title", title).putString("text", text).putString("go", go).build();
                OneTimeWorkRequest req = new OneTimeWorkRequest.Builder(RemindWorker.class)
                    .setInitialDelay(at - now, TimeUnit.MILLISECONDS).setInputData(d).addTag("remind").build();
                wm.enqueueUniqueWork("remind-" + id, ExistingWorkPolicy.REPLACE, req);
                n++;
            }
        } catch (Exception e) {
            Log.w(TAG, "bad plan: " + e);
        }
        for (int id = 1; id <= SLOTS; id++) if (!used[id]) wm.cancelUniqueWork("remind-" + id);
        Log.i(TAG, "plan set: " + n);
        return n;
    }

    static void clear(Context ctx) {
        WorkManager wm = WorkManager.getInstance(ctx.getApplicationContext());
        for (int id = 1; id <= SLOTS; id++) wm.cancelUniqueWork("remind-" + id);
        Log.i(TAG, "plan cleared");
    }

    // the game is open: a reminder already in the notification shade has done its job
    static void clearShown(Context ctx) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        for (int id = 1; id <= SLOTS; id++) nm.cancel(NOTE_BASE + id);
    }

    static boolean allowed(Context ctx) {
        if (Build.VERSION.SDK_INT >= 33
            && ctx.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        return nm != null && nm.areNotificationsEnabled();
    }

    static void channels(Context ctx) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel daily = new NotificationChannel("daily", ctx.getString(R.string.remind_channel_daily), NotificationManager.IMPORTANCE_DEFAULT);
        daily.setDescription(ctx.getString(R.string.remind_channel_daily_info));
        NotificationChannel week = new NotificationChannel("week", ctx.getString(R.string.remind_channel_week), NotificationManager.IMPORTANCE_DEFAULT);
        week.setDescription(ctx.getString(R.string.remind_channel_week_info));
        nm.createNotificationChannel(daily);
        nm.createNotificationChannel(week);
    }

    // called by RemindWorker at the planned time
    static void show(Context ctx, int id, String kind, String open, String title, String text, String go) {
        if (MainActivity.inFront) { Log.i(TAG, "skipped " + kind + " " + id + ": the game is on screen"); return; }
        if (!allowed(ctx)) { Log.i(TAG, "not shown " + kind + " " + id + ": notifications are off for the app"); return; }
        channels(ctx);
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        Intent tap = new Intent(ctx, MainActivity.class)
            .putExtra("remindKind", kind).putExtra("remindOpen", open)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent pi = PendingIntent.getActivity(ctx, NOTE_BASE + id, tap, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String channel = "week".equals(kind) ? "week" : "daily";
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(ctx, channel) : legacyBuilder(ctx);
        b.setSmallIcon(R.drawable.ic_remind)
            .setColor("week".equals(kind) ? COLOR_WEEK : COLOR_DAILY)
            .setContentTitle(title)
            .setContentText(text)
            .setContentIntent(pi)
            .setAutoCancel(true)
            .setShowWhen(true);
        Bitmap logo = logo(ctx);
        if (logo != null) b.setLargeIcon(logo);
        Bitmap pic = Build.VERSION.SDK_INT >= 31 ? picture(ctx) : null;
        if (pic != null) b.setStyle(new Notification.BigPictureStyle().bigPicture(pic));
        else b.setStyle(new Notification.BigTextStyle().bigText(text));
        // the button does what a tap on the reminder does; its word comes from the game, so it is in the game's language
        if (go != null && !go.isEmpty()) b.addAction(new Notification.Action.Builder((android.graphics.drawable.Icon) null, go, pi).build());
        try {
            nm.notify(NOTE_BASE + id, b.build());
            Log.i(TAG, "shown " + kind + " " + id);
        } catch (SecurityException e) {
            Log.i(TAG, "not shown " + kind + " " + id + ": " + e.getMessage());
        }
    }

    private static final int COLOR_DAILY = 0xFFC2500A;   // the daily puzzle button's orange, a shade darker
    private static final int COLOR_WEEK = 0xFF14804B;    // the Play button's green, a shade darker

    // the app logo as a picture (the launcher icon is a layered drawable from Android 8, so it is drawn, not decoded)
    private static Bitmap logo(Context ctx) {
        try {
            Drawable d = ctx.getDrawable(R.mipmap.ic_launcher);
            if (d == null) return null;
            int s = Math.round(56 * ctx.getResources().getDisplayMetrics().density);
            Bitmap bm = Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888);
            d.setBounds(0, 0, s, s);
            d.draw(new Canvas(bm));
            return bm;
        } catch (Throwable e) { return null; }   // a reminder without the logo is better than none
    }

    private static Bitmap picture(Context ctx) {
        try { return BitmapFactory.decodeResource(ctx.getResources(), R.drawable.remind_pic); }
        catch (Throwable e) { return null; }
    }

    @SuppressWarnings("deprecation")
    private static Notification.Builder legacyBuilder(Context ctx) {
        return new Notification.Builder(ctx).setPriority(Notification.PRIORITY_DEFAULT);
    }

    // from a tap on a reminder: { kind, open } (only these words get through), else null
    static String[] fromIntent(Intent i) {
        if (i == null) return null;
        String kind = pick(i.getStringExtra("remindKind"), "daily", "weekly", "week");
        if (kind == null) return null;
        String open = pick(i.getStringExtra("remindOpen"), "daily", "ranking");
        return new String[] { kind, open == null ? "" : open };
    }

    private static String pick(String v, String... ok) {
        if (v == null) return null;
        for (String o : ok) if (o.equals(v)) return o;
        return null;
    }

    private static String clip(String s, int max) {
        if (s == null) return "";
        return s.length() > max ? s.substring(0, max) : s;
    }
}

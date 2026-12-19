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
import android.graphics.drawable.Icon;
import android.os.Build;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.widget.RemoteViews;

import androidx.work.Data;
import androidx.work.ExistingWorkPolicy;
import androidx.work.OneTimeWorkRequest;
import androidx.work.WorkManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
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

   The look (owner, 2026-12-17: "nicer logo also and the app colours and theme", then "The look can be better ... and
   more inapplike"): the small icon is a mahjong tile with a sunflower (ic_remind; Android draws that one in a single
   colour, whatever the app gives it), the accent is the colour of the button the tap leads to in the game (the daily
   puzzle's orange, the green of the family week; both dark enough that Android does not shift them: the first gold
   turned brown on a white card).
   From Android 12 the reminder is an Oma's Mahjong card (layout/remind_card.xml, closed: remind_row.xml): the picture of
   sunflower tiles on the sunflower field (remind_pic, drawn from the real game), the app logo in colour beside the
   title, the game's font (Nunito, drawn as pictures: Android cannot use an app's font there) and the game's own button with the game's own word ("Nu spelen"), on the cream of
   the game's pop-ups. A tap anywhere opens the game. It is a reminder from the app and looks like one: never dress it
   up as a chat message from a person (that is how a chat app gets a round photo on the left).
   The plain look (Android 7 to 11, and style "plain" below): the logo on the right as the large icon, Android's own
   button under it; from Android 12 with the picture (BigPicture), older Androids cut the text to one line beside a
   picture, so there the whole text stays (BigText).

   The look can change later without a new app (owner, same day: "Can always change it later right?"): the game may
   hand over another look (window.Android.remindLook -> look()): { daily: "#RRGGBB", week: "#RRGGBB", small, large, pic,
   picWeek, chat, chatWeek: pictures as base64 (PNG, JPEG or WebP; chat = the whole picture of the message, button
   and all, drawn by the game: owner, "use the dagpuzzle button and picture"), style: "plain" (no card: the plain look, also the way out should
   the card misbehave on some phone), "bare" (the plain look without the logo on the right: on phones that put the
   app's own icon top left themselves, such as Xiaomi, that leaves one logo; owner, 2026-12-17, on the chat style
   on his own phone: "remove the small logo on the big logo", which that phone draws itself), "chat" or "chat-text" }.
   "chat-bare" = the chat line with the picture in it, without a chat picture of its own (no shortcut): on such a
   phone the one logo, and the tiles still inside the message.
   The game hands over the picture with the player's own tiles as pic (remind.js, remindTilesPic).
   Style "chat" (owner: "I want the logo in the left corner just like whatsapp"): Android puts a picture in colour in
   the top left corner only for a chat (MessagingStyle with a lasting shortcut, Android 11 and up), so this style shows
   the reminder as a chat line from the game itself: the app logo as the picture, the reminder's title as the name.
   Android paints it in its own colours; the tiles and the game's button come inside the message as a picture
   (chatPicture; style "chat-text" leaves that out). It sits under Android's "Conversations" and adds "Dagpuzzel" to
   the menu of a long press on the app icon. The sender is always the game: never a person's name. small = the icon as a shape (only its see-through part counts:
   Android draws it in one colour), large = the logo on the right, pic / picWeek = the picture of the opened reminder.
   Every call replaces the whole look; "" goes back to the built-in one. Kept in the app's own files (remind-look/);
   whatever is missing or cannot be read falls back to the built-in part. The game sets it with REMIND_RULES.look (remind.js). */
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
                saveArt(ctx, id, "s", o.optString("art"));
                saveArt(ctx, id, "b", o.optString("artBig"));
                saveArt(ctx, id, "f", o.optString("fold"));
                saveArt(ctx, id, "c", o.optString("chat"));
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
        for (int id = 1; id <= SLOTS; id++) if (!used[id]) { wm.cancelUniqueWork("remind-" + id); saveArt(ctx, id, "s", ""); saveArt(ctx, id, "b", ""); saveArt(ctx, id, "f", ""); saveArt(ctx, id, "c", ""); }
        Log.i(TAG, "plan set: " + n);
        return n;
    }

    static void clear(Context ctx) {
        WorkManager wm = WorkManager.getInstance(ctx.getApplicationContext());
        for (int id = 1; id <= SLOTS; id++) { wm.cancelUniqueWork("remind-" + id); saveArt(ctx, id, "s", ""); saveArt(ctx, id, "b", ""); saveArt(ctx, id, "f", ""); saveArt(ctx, id, "c", ""); }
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

    static boolean channelOn(Context ctx, String kind) {
        try {
            if (!allowed(ctx)) return false;
            if (Build.VERSION.SDK_INT < 26) return true;
            channels(ctx);
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            NotificationChannel ch = nm == null ? null : nm.getNotificationChannel("week".equals(kind) ? "week" : "daily");
            return ch == null || ch.getImportance() != NotificationManager.IMPORTANCE_NONE;
        } catch (Throwable t) { return true; }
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

    private static final String[] LOOK_PICS = { "small", "large", "pic", "picWeek", "chat", "chatWeek" };

    /* "Art" (owner, 2026-12-17: "Lets make to APK so that we can switch to any popup but need no new app install.
       Only live updates"): a planned reminder may bring its own pictures, drawn by the game: art = the closed
       reminder, artBig = the opened one (base64 PNG, JPEG or WebP; one of them is enough). The reminder then IS that
       picture, as wide as the reminder (layout/remind_art.xml), under Android's own header line; the title and text
       still go along for the lock screen, a watch and a screen reader. So any look a later game update can draw
       needs no new app. Kept per reminder in the app's own files (remind-art/), gone with the plan.
       "fold" (same place, per reminder): a small picture for the chat styles, added as the LAST picture of the
       message. A folded reminder is one row, and there the phone itself shows the middle square of the last picture
       beside the words (a wide button was cut to "agpuz" there). Owner, on his phone: "Folded: small daily calendar
       button (with correct date). Opened: normal orange button from daily puzzle." So the game sends the calendar
       leaf of that reminder's own day as fold (a look's picture cannot know the day); opened, it lies under the
       orange button.
       "chat" (same place, per reminder): that reminder's own picture for the message, in place of the look's "chat"
       picture. The owner again, seeing the calendar under the button: "It can go in the button or next to it but
       under looks weird." So the game now sends ONE picture per reminder as chat, the orange button with the leaf
       of that day in its middle (the middle is what the folded row shows), and no fold. */
    private static File artFile(Context ctx, int id, String which) { return new File(new File(ctx.getFilesDir(), "remind-art"), id + "-" + which); }
    private static void saveArt(Context ctx, int id, String which, String b64) {
        File f = artFile(ctx, id, which);
        try {
            if (b64 == null || b64.isEmpty()) { f.delete(); return; }
            byte[] raw = Base64.decode(b64, Base64.DEFAULT);
            BitmapFactory.Options size = new BitmapFactory.Options();
            size.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(raw, 0, raw.length, size);
            if (raw.length > 800000 || size.outWidth < 8 || size.outHeight < 8 || size.outWidth > 2048 || size.outHeight > 2048)
                throw new IllegalArgumentException("not a picture of a usable size");
            f.getParentFile().mkdirs();
            try (FileOutputStream out = new FileOutputStream(f)) { out.write(raw); }
        } catch (Throwable t) {
            f.delete();
            Log.w(TAG, "art " + id + "-" + which + ": " + t);
        }
    }
    private static Bitmap art(Context ctx, int id, String which) {
        try {
            File f = artFile(ctx, id, which);
            if (!f.isFile()) return null;
            Bitmap bm = BitmapFactory.decodeFile(f.getPath());
            // (never wider than the screen: Android refuses a reminder whose pictures are too heavy)
            int max = ctx.getResources().getDisplayMetrics().widthPixels;
            if (bm != null && max > 0 && bm.getWidth() > max) bm = Bitmap.createScaledBitmap(bm, max, Math.max(1, Math.round(bm.getHeight() * (float) max / bm.getWidth())), true);
            return bm;
        } catch (Throwable t) { return null; }
    }

    private static File lookDir(Context ctx) { return new File(ctx.getFilesDir(), "remind-look"); }

    // another look from the game (see the top of this file); answers whether it was understood
    static boolean look(Context ctx, String json) {
        try {
            android.content.SharedPreferences.Editor e = ctx.getSharedPreferences("omajong", Context.MODE_PRIVATE).edit()
                .remove("remindDaily").remove("remindWeek").remove("remindStyle");
            File dir = lookDir(ctx);
            for (String name : LOOK_PICS) new File(dir, name).delete();
            int n = 0;
            boolean ok = true;
            if (json != null && !json.trim().isEmpty()) {
                if (json.length() > 3000000) throw new IllegalArgumentException("too large");
                JSONObject o = new JSONObject(json);
                for (String k : new String[] { "daily", "week" }) {
                    String c = o.optString(k);
                    if (!c.matches("#[0-9a-fA-F]{6}")) continue;
                    e.putInt("daily".equals(k) ? "remindDaily" : "remindWeek", 0xFF000000 | Integer.parseInt(c.substring(1), 16));
                    n++;
                }
                String style = o.optString("style");
                if ("plain".equals(style) || "bare".equals(style) || "chat".equals(style) || "chat-text".equals(style) || "chat-bare".equals(style)) { e.putString("remindStyle", style); n++; }
                for (String name : LOOK_PICS) {
                    String b64 = o.optString(name);
                    if (b64.isEmpty()) continue;
                    try {
                        byte[] raw = Base64.decode(b64, Base64.DEFAULT);
                        BitmapFactory.Options size = new BitmapFactory.Options();
                        size.inJustDecodeBounds = true;
                        BitmapFactory.decodeByteArray(raw, 0, raw.length, size);
                        if (raw.length > 800000 || size.outWidth < 8 || size.outHeight < 8 || size.outWidth > 2048 || size.outHeight > 2048)
                            throw new IllegalArgumentException("not a picture of a usable size");
                        dir.mkdirs();
                        try (FileOutputStream out = new FileOutputStream(new File(dir, name))) { out.write(raw); }
                        n++;
                    } catch (Exception bad) {
                        ok = false;
                        Log.w(TAG, "look " + name + ": " + bad);
                    }
                }
            }
            e.apply();
            Log.i(TAG, "look set: " + n);
            return ok;
        } catch (Throwable t) {
            Log.w(TAG, "look: " + t);
            return false;
        }
    }

    private static Bitmap lookPic(Context ctx, String name) {
        try {
            File f = new File(lookDir(ctx), name);
            return f.isFile() ? BitmapFactory.decodeFile(f.getPath()) : null;
        } catch (Throwable t) { return null; }
    }

    private static int lookColor(Context ctx, String key, int builtIn) {
        try { return ctx.getSharedPreferences("omajong", Context.MODE_PRIVATE).getInt(key, builtIn); }
        catch (Throwable t) { return builtIn; }
    }

    // called by RemindWorker at the planned time
    static void show(Context ctx, int id, String kind, String open, String title, String text, String go) { show(ctx, id, kind, open, title, text, go, true); }

    // planned = one of the game's planned reminders (it may have its own pictures); a push message has none
    static void show(Context ctx, int id, String kind, String open, String title, String text, String go, boolean planned) {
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
        boolean week = "week".equals(kind);
        int color = week ? lookColor(ctx, "remindWeek", COLOR_WEEK) : lookColor(ctx, "remindDaily", COLOR_DAILY);
        Bitmap small = lookPic(ctx, "small"), large = lookPic(ctx, "large"), own = null;
        if (Build.VERSION.SDK_INT >= 31) {
            if (week) own = lookPic(ctx, "picWeek");
            if (own == null) own = lookPic(ctx, "pic");
        }
        // the whole picture of the message, drawn by the game (the player's tiles and the real button of the home screen)
        Bitmap whole = lookPic(ctx, week ? "chatWeek" : "chat");
        Bitmap fold = planned ? art(ctx, id, "f") : null;
        Bitmap itsOwn = planned ? art(ctx, id, "c") : null;
        if (itsOwn != null) whole = itsOwn;
        String style = "";
        try { style = ctx.getSharedPreferences("omajong", Context.MODE_PRIVATE).getString("remindStyle", ""); } catch (Throwable t) { }
        boolean bare = "bare".equals(style);   // (the plain look without the logo on the right)
        boolean plain = "plain".equals(style) || bare;
        boolean ownLook = !style.isEmpty() || small != null || large != null || own != null || whole != null || fold != null || color != (week ? COLOR_WEEK : COLOR_DAILY);
        // the chat style without a small icon from the game: an empty one (owner, 2026-12-17, on the bell on the corner
        // of the chat picture: "Show no notification icon only the app icon here"). Android demands a small icon and
        // still draws its little circle there, and the status bar then shows nothing for the reminder; phones that put
        // the app's own icon in that spot (Xiaomi, Samsung) are not touched by this. The game can bring a sign back
        // with the look's "small".
        // With a large picture from the game (the player's own avatar; owner, later that evening: "Then in B make the
        // big icon your own avatar and the small the app icon") nothing of the app is in the big picture, so the small
        // one is the bell again; those phones draw the app's icon there instead.
        boolean chatStyle = ("chat".equals(style) || "chat-text".equals(style)) && Build.VERSION.SDK_INT >= 30 && large == null;
        if (small != null) b.setSmallIcon(Icon.createWithBitmap(small)); else b.setSmallIcon(chatStyle ? R.drawable.ic_remind_none : R.drawable.ic_remind);
        b.setColor(color)
            .setContentTitle(title)
            .setContentText(text)
            .setContentIntent(pi)
            .setAutoCancel(true)
            .setShowWhen(true);
        Bitmap logo = large != null ? large : logo(ctx);
        Bitmap pic = own != null ? own : Build.VERSION.SDK_INT >= 31 ? picture(ctx) : null;
        boolean art = false;
        if (planned) {
            try {
                Bitmap artS = art(ctx, id, "s"), artB = art(ctx, id, "b");
                if (artS != null || artB != null) {
                    String says = (title == null || title.isEmpty() ? "" : title + ". ") + text;
                    RemoteViews row = new RemoteViews(ctx.getPackageName(), R.layout.remind_art), big = new RemoteViews(ctx.getPackageName(), R.layout.remind_art);
                    row.setImageViewBitmap(R.id.rm_art, artS != null ? artS : artB);
                    big.setImageViewBitmap(R.id.rm_art, artB != null ? artB : artS);
                    row.setContentDescription(R.id.rm_art, says);
                    big.setContentDescription(R.id.rm_art, says);
                    b.setStyle(new Notification.DecoratedCustomViewStyle()).setCustomContentView(row).setCustomBigContentView(big);
                    art = true;
                }
            } catch (Throwable t) {
                Log.w(TAG, "art: " + t);
            }
        }
        boolean chat = false, chatPic = false, chatFold = false;
        // "chat-bare": the message with the picture in it, but not as a chat with a picture of its own top left: on
        // phones that put the app's own icon there (Xiaomi) that leaves one logo, and the tiles stay in the message
        boolean chatBare = "chat-bare".equals(style);
        if (!art && ("chat".equals(style) || "chat-text".equals(style) || chatBare)) {
            try {
                int c = chat(ctx, b, week, title, text, go, logo, !"chat-text".equals(style) ? own != null ? own : picture(ctx) : null, chatBare, "chat-text".equals(style) ? null : whole, large != null, "chat-text".equals(style) ? null : fold);
                chatFold = c > 2;
                chat = c > 0;
                chatPic = c > 1;
            } catch (Throwable t) {
                Log.w(TAG, "chat: " + t);
            }
            // (with the picture, the button drawn in it says where a tap leads; Android's own word would say it twice)
            if (chat && !chatPic && go != null && !go.isEmpty()) b.addAction(new Notification.Action.Builder((android.graphics.drawable.Icon) null, go, pi).build());
        }
        if (chatStyle && !chat && small == null) b.setSmallIcon(R.drawable.ic_remind);   // (no chat on this phone after all: the bell)
        boolean card = !art && !chat && Build.VERSION.SDK_INT >= 31 && !plain;
        if (card) {
            try {
                card(ctx, b, week, title, text, go, large, logo(ctx), pic);
            } catch (Throwable t) {
                Log.w(TAG, "card: " + t);
                card = false;
            }
        }
        if (!card && !chat && !art) {
            if (logo != null && !bare) b.setLargeIcon(logo);
            // (the game's whole picture has the button drawn in it: then no second word of Android's under it)
            boolean drawn = whole != null && Build.VERSION.SDK_INT >= 31;
            if (drawn) b.setStyle(new Notification.BigPictureStyle().bigPicture(whole));
            else if (pic != null) b.setStyle(new Notification.BigPictureStyle().bigPicture(pic));
            else b.setStyle(new Notification.BigTextStyle().bigText(text));
            // the button does what a tap on the reminder does; its word comes from the game, so it is in the game's language
            if (!drawn && go != null && !go.isEmpty()) b.addAction(new Notification.Action.Builder((android.graphics.drawable.Icon) null, go, pi).build());
        }
        try {
            // one reminder at a time: an older one that was never opened is out of date, and Android bundles several
            // into a group that a tap only unfolds
            for (int i = 1; i <= SLOTS; i++) if (i != id) nm.cancel(NOTE_BASE + i);
            nm.notify(NOTE_BASE + id, b.build());
            Log.i(TAG, "shown " + kind + " " + id + (ownLook ? " (own look)" : "") + (art ? " art" : chat ? (chatBare ? large != null ? " chat bare me" : " chat bare" : " chat") + (chatPic ? itsOwn != null ? " pic own" : " pic" : "") + (chatFold ? " fold" : "") : card ? " card" : bare ? " bare" : " plain"));
        } catch (SecurityException e) {
            Log.i(TAG, "not shown " + kind + " " + id + ": " + e.getMessage());
        }
    }

    // the reminder as a chat line from the game (style "chat", see the top of this file); 0 = not on this phone, 1 = shown,
    // 2 = shown with the Oma's Mahjong picture in the message, 3 = and with the reminder's own small picture after it (fold,
    // see "Art"). pic = the tiles picture for it (null = none, style "chat-text")
    private static int chat(Context ctx, Notification.Builder b, boolean week, String title, String text, String go, Bitmap logo, Bitmap pic, boolean bare, Bitmap whole, boolean sender, Bitmap fold) {
        if (Build.VERSION.SDK_INT < 30 || logo == null) return 0;
        android.content.pm.ShortcutManager sm = ctx.getSystemService(android.content.pm.ShortcutManager.class);
        if (sm == null) return 0;
        String sid = week ? "remind-week" : "remind-daily";
        Icon icon = Icon.createWithBitmap(round(logo, 0));   // (a chat picture is round; Android leaves a square one square)
        android.app.Person.Builder who = new android.app.Person.Builder().setName(title).setKey(sid);
        // (bare: no picture of the sender at all; without one Android draws a circle with the title's first letter,
        // owner on his phone: "D looked okay but the that D icon. just the icon on top is nice", so an empty picture)
        // With a picture from the game (the look's "large", the player's own avatar) the bare message does show it
        // as the sender: the avatar beside the words and the phone's own app icon on top, two separate pictures.
        // (Owner, on the chat style on his phone, where the phone cuts its small icon into the avatar with a ring
        // in the message's own dark colour: "Can you make the small icon in the avatar not fall away cause a black
        // ring?" That ring is the phone's; this is the look without it.)
        who.setIcon(!bare || sender ? icon : Icon.createWithBitmap(Bitmap.createBitmap(8, 8, Bitmap.Config.ARGB_8888)));
        android.app.Person game = who.build();
        if (!bare) {
            // Android only counts it as a chat with a lasting shortcut; this one simply opens the game
            Intent open = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse("omajong://play"), ctx, MainActivity.class);
            sm.pushDynamicShortcut(new android.content.pm.ShortcutInfo.Builder(ctx, sid)
                .setShortLabel(title).setLongLived(true).setIcon(icon).setIntent(open).setPerson(game).build());
        }
        long now = System.currentTimeMillis();
        Notification.MessagingStyle st = new Notification.MessagingStyle(new android.app.Person.Builder().setName("Oma's Mahjong").build())
            .addMessage(new Notification.MessagingStyle.Message(text, now - 1000, game));
        // Android paints a chat line in its own colours (owner, 2026-12-17, on the card's colours: "cant we use these
        // colors ... In this message"): the one thing of ours it shows inside a message is a picture, like a photo
        // someone sends. So the tiles and the game's button come as a second line, a picture; a tap anywhere on the
        // reminder opens the game, so the drawn button does what it says. The words stay the first line: that is what
        // a folded reminder, the lock screen and a screen reader show.
        android.net.Uri u = pic == null && whole == null ? null : chatPicture(ctx, week, go, pic, whole);
        if (u != null) st.addMessage(new Notification.MessagingStyle.Message(go != null && !go.isEmpty() ? go : title, now - 500, game).setData("image/png", u));
        // the reminder's own small picture last: the one a folded reminder shows beside its words (52dp, a button's size)
        android.net.Uri uf = null;
        if (u != null && fold != null) {
            try {
                float d = ctx.getResources().getDisplayMetrics().density;
                int side = Math.round(52 * d);
                float k = Math.min(side / (float) fold.getWidth(), side / (float) fold.getHeight());
                uf = handOut(ctx, week ? "fold-week-" : "fold-daily-", Bitmap.createScaledBitmap(fold, Math.max(1, Math.round(fold.getWidth() * k)), Math.max(1, Math.round(fold.getHeight() * k)), true));
            } catch (Throwable t) {
                Log.w(TAG, "fold: " + t);
            }
            if (uf != null) st.addMessage(new Notification.MessagingStyle.Message(title, now, game).setData("image/png", uf));
        }
        if (!bare) b.setShortcutId(sid);
        b.setStyle(st);
        return uf != null ? 3 : u != null ? 2 : 1;
    }

    // the picture in a chat line: the tiles band of the card and under it the game's button with its word, on the
    // card's cream. Written into the app's cache and handed to Android through the app's FileProvider (xml/share_paths).
    private static android.net.Uri chatPicture(Context ctx, boolean week, String go, Bitmap pic, Bitmap whole) {
        try {
            float d = ctx.getResources().getDisplayMetrics().density;
            if (whole != null) {
                // the game drew the whole picture itself (the look's "chat" picture: the player's tiles and the real
                // Dagpuzzel button of the home screen): only made to fit, see below
                int room = Math.max(170, Math.min(280, ctx.getResources().getConfiguration().screenWidthDp - 144));
                float k = Math.min(room * d / whole.getWidth(), 128 * d / whole.getHeight());
                int ww = Math.max(1, Math.round(whole.getWidth() * k)), hh = Math.max(1, Math.round(whole.getHeight() * k));
                Bitmap fit = Bitmap.createBitmap(ww, hh, Bitmap.Config.ARGB_8888);
                Canvas cv = new Canvas(fit);
                android.graphics.Path round = new android.graphics.Path();
                round.addRoundRect(new android.graphics.RectF(0, 0, ww, hh), 16 * d, 16 * d, android.graphics.Path.Direction.CW);
                cv.clipPath(round);
                cv.drawBitmap(Bitmap.createScaledBitmap(whole, ww, hh, true), 0, 0, null);
                return handOut(ctx, week, fit);
            }
            // Its size matters: Android shows a picture in a chat line at most 136dp high and as wide as the room
            // beside the chat picture (the screen less about 128dp), and when it has to shrink the picture it drops
            // every line above it, so the words would be gone. So the picture is made to fit as it is.
            int wDp = Math.max(170, Math.min(280, ctx.getResources().getConfiguration().screenWidthDp - 144));
            boolean btn = go != null && !go.isEmpty();
            int bhDp = 42, padDp = 8, topDp = Math.min(Math.round(wDp * 0.27f), 128 - (btn ? bhDp + 2 * padDp : 0));
            Bitmap top = strip(ctx, pic, wDp, topDp);
            int w = top.getWidth(), pad = Math.round(padDp * d), bh = Math.round(bhDp * d);
            int h = top.getHeight() + (btn ? bh + 2 * pad : 0);
            Bitmap out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            Canvas c = new Canvas(out);
            android.graphics.Path clip = new android.graphics.Path();
            clip.addRoundRect(new android.graphics.RectF(0, 0, w, h), 16 * d, 16 * d, android.graphics.Path.Direction.CW);
            c.clipPath(clip);
            Drawable bg = ctx.getDrawable(R.drawable.remind_card_bg);
            if (bg != null) { bg.setBounds(0, 0, w, h); bg.draw(c); }
            c.drawBitmap(top, 0, 0, null);
            if (btn) {
                Drawable bd = ctx.getDrawable(week ? R.drawable.remind_btn_week : R.drawable.remind_btn_daily);
                if (bd != null) { bd.setBounds(pad, top.getHeight() + pad, w - pad, top.getHeight() + pad + bh); bd.draw(c); }
                Bitmap word = words(ctx, go, R.font.nunito_900, 17, 0xFFFFFFFF, true, wDp - 2 * padDp - 16);
                c.drawBitmap(word, (w - word.getWidth()) / 2f, top.getHeight() + pad + (bh - 4 * d - word.getHeight()) / 2f, null);
            }
            return handOut(ctx, week, out);
        } catch (Throwable t) {
            Log.w(TAG, "chat picture: " + t);
            return null;
        }
    }

    // a picture for a chat line, written into the app's cache and handed to Android through the app's FileProvider
    private static android.net.Uri handOut(Context ctx, boolean week, Bitmap out) throws java.io.IOException { return handOut(ctx, week ? "week-" : "daily-", out); }
    private static android.net.Uri handOut(Context ctx, String kind, Bitmap out) throws java.io.IOException {
        java.io.ByteArrayOutputStream raw = new java.io.ByteArrayOutputStream();
        out.compress(Bitmap.CompressFormat.PNG, 100, raw);
        byte[] png = raw.toByteArray();
        // (the name follows the content: Android keeps a picture it has seen under the address it came from)
        File dir = new File(ctx.getCacheDir(), "remind"), f = new File(dir, kind + Integer.toHexString(java.util.Arrays.hashCode(png)) + ".png");
        if (!dir.isDirectory() && !dir.mkdirs()) return null;
        File[] old = dir.listFiles();
        if (old != null) for (File o : old) if (o.getName().startsWith(kind) && !o.equals(f)) o.delete();
        if (!f.isFile() || f.length() != png.length) { try (FileOutputStream o = new FileOutputStream(f)) { o.write(png); } }
        android.net.Uri u = androidx.core.content.FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".share", f);
        // Android's own screen draws the reminder: it may read this one picture
        ctx.grantUriPermission("com.android.systemui", u, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        return u;
    }

    // the reminder as an Oma's Mahjong card (Android 12 and up; the layouts say what is where). The title and text set on
    // the builder stay: the lock screen, a watch and a screen reader use those.
    // me = a picture of the player from the game (the look's "large"), app = the app logo: with me the round picture is
    // the player and the logo a small badge on its corner (owner, 2026-12-17: "The small icon should show the apps
    // icon. The bigger one can be your avatar"; drawn here it keeps its colours), without me the logo alone
    private static void card(Context ctx, Notification.Builder b, boolean week, String title, String text, String go, Bitmap me, Bitmap app, Bitmap pic) {
        RemoteViews row = new RemoteViews(ctx.getPackageName(), R.layout.remind_row);
        RemoteViews big = new RemoteViews(ctx.getPackageName(), R.layout.remind_card);
        Bitmap face = me != null ? round(me, 0) : app;
        Bitmap badge = me != null && app != null ? round(app, Math.max(2, Math.round(1.5f * ctx.getResources().getDisplayMetrics().density))) : null;
        for (RemoteViews v : new RemoteViews[] { row, big }) {
            v.setTextViewText(R.id.rm_text, text);
            if (face != null) v.setImageViewBitmap(R.id.rm_logo, face); else v.setViewVisibility(R.id.rm_logo, View.GONE);
            if (badge != null) { v.setImageViewBitmap(R.id.rm_badge, badge); v.setViewVisibility(R.id.rm_badge, View.VISIBLE); }
        }
        row.setTextViewText(R.id.rm_title, title);
        // what is left for the title beside the logo: the screen less Android's own margins, the card's and the logo
        int room = Math.max(120, ctx.getResources().getConfiguration().screenWidthDp - 84 - 24 - 56);
        big.setImageViewBitmap(R.id.rm_title_pic, words(ctx, title, R.font.nunito_900, 19, 0xFF3B2A14, false, room));
        big.setContentDescription(R.id.rm_title_pic, title);
        Bitmap strip = pic == null ? null : strip(ctx, pic);
        if (strip != null) big.setImageViewBitmap(R.id.rm_pic, strip); else big.setViewVisibility(R.id.rm_pic, View.GONE);
        if (go != null && !go.isEmpty()) {
            big.setImageViewBitmap(R.id.rm_go_pic, words(ctx, go, R.font.nunito_900, 18, 0xFFFFFFFF, true, room));
            big.setContentDescription(R.id.rm_go_pic, go);
            big.setInt(R.id.rm_go, "setBackgroundResource", week ? R.drawable.remind_btn_week : R.drawable.remind_btn_daily);
        } else big.setViewVisibility(R.id.rm_go, View.GONE);
        b.setStyle(new Notification.DecoratedCustomViewStyle()).setCustomContentView(row).setCustomBigContentView(big);
    }

    // a picture cut round, with a white rim of that many pixels (0 = none)
    private static Bitmap round(Bitmap src, int rim) {
        int n = Math.min(src.getWidth(), src.getHeight());
        Bitmap out = Bitmap.createBitmap(n, n, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(out);
        android.graphics.Paint p = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG | android.graphics.Paint.FILTER_BITMAP_FLAG);
        if (rim > 0) { p.setColor(0xFFFFFFFF); c.drawCircle(n / 2f, n / 2f, n / 2f, p); }
        android.graphics.BitmapShader sh = new android.graphics.BitmapShader(src, android.graphics.Shader.TileMode.CLAMP, android.graphics.Shader.TileMode.CLAMP);
        android.graphics.Matrix m = new android.graphics.Matrix();
        m.setTranslate((n - src.getWidth()) / 2f, (n - src.getHeight()) / 2f);
        sh.setLocalMatrix(m);
        p.setShader(sh);
        c.drawCircle(n / 2f, n / 2f, n / 2f - rim, p);
        return out;
    }

    // a few words as a picture in the game's own font (see layout/remind_card.xml for why), in the size the player set
    // for letters; too long for the room: cut with "…"
    private static Bitmap words(Context ctx, String s, int font, float sp, int color, boolean shadow, int roomDp) {
        android.util.DisplayMetrics m = ctx.getResources().getDisplayMetrics();
        android.graphics.Paint p = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG | android.graphics.Paint.SUBPIXEL_TEXT_FLAG);
        try { if (Build.VERSION.SDK_INT >= 26) p.setTypeface(ctx.getResources().getFont(font)); }
        catch (Throwable t) { p.setTypeface(android.graphics.Typeface.DEFAULT_BOLD); }
        p.setTextSize(android.util.TypedValue.applyDimension(android.util.TypedValue.COMPLEX_UNIT_SP, sp, m));
        p.setColor(color);
        if (shadow) p.setShadowLayer(1.5f * m.density, 0, 1.5f * m.density, 0x40000000);
        String t = s == null ? "" : s;
        float room = roomDp * m.density;
        while (t.length() > 3 && p.measureText(t) > room) t = t.substring(0, t.length() - 2).trim() + "…";
        android.graphics.Paint.FontMetrics fm = p.getFontMetrics();
        int pad = Math.round(3 * m.density);
        Bitmap out = Bitmap.createBitmap(Math.max(1, (int) Math.ceil(p.measureText(t)) + 2 * pad),
            Math.max(1, (int) Math.ceil(fm.descent - fm.ascent) + 2 * pad), Bitmap.Config.ARGB_8888);
        new Canvas(out).drawText(t, pad, pad - fm.ascent, p);
        return out;
    }

    // the middle band of the picture, as wide and as high as the card shows it (a whole picture would be a waste of
    // memory in a notification, and Android shrinks what is too large)
    private static Bitmap strip(Context ctx, Bitmap src) { return strip(ctx, src, 320, 88); }

    private static Bitmap strip(Context ctx, Bitmap src, int wDp, int hDp) {
        float d = ctx.getResources().getDisplayMetrics().density;
        int w = Math.round(wDp * d), h = Math.round(hDp * d);
        float k = Math.max(w / (float) src.getWidth(), h / (float) src.getHeight());
        Bitmap out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(out);
        float sw = src.getWidth() * k, sh = src.getHeight() * k;
        // the tiles lie a little under the middle of the picture (remind_pic: 54% down)
        float top = Math.max(h - sh, Math.min(0, h / 2f - sh * 0.54f));
        c.drawBitmap(src, null, new android.graphics.RectF((w - sw) / 2f, top, (w - sw) / 2f + sw, top + sh),
            new android.graphics.Paint(android.graphics.Paint.FILTER_BITMAP_FLAG | android.graphics.Paint.ANTI_ALIAS_FLAG));
        return out;
    }

    private static final int COLOR_DAILY = 0xFFC2500A;   // the daily puzzle button's orange, a shade darker
    private static final int COLOR_WEEK = 0xFF14804B;    // the Play button's green, a shade darker

    // the app logo as a picture (the launcher icon is a layered drawable from Android 8, so it is drawn, not decoded)
    static Bitmap logo(Context ctx) {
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

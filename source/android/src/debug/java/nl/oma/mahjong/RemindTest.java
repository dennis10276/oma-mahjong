package nl.oma.mahjong;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

/* The test app only (Phone check, tools/phone_check.sh): plans one reminder through the same path the game uses
   (Reminders.set), so the check sees a real one arrive, show and open the game. Not in the real app.
   A broadcast, not a screen: a screen would pause and resume the game, and the game plans afresh whenever it comes
   back (features/remind), which would replace this test plan.
     am broadcast -n nl.oma.mahjong.test/nl.oma.mahjong.RemindTest --ei in 40 --ei id 2 [--es kind week]
   With --es look own it hands over another look instead, as a later game update could (Reminders.look): a green
   accent, a round icon and a plain picture; --es look plain asks for the plain look (no card), --es look bare for that look without the logo on the right, --es look chat for the chat style; --es look off goes
   back to the built-in look. */
public class RemindTest extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        try {
            String look = intent.getStringExtra("look");
            if (look != null) {
                JSONObject l = new JSONObject();
                if ("own".equals(look)) {
                    l.put("daily", "#14804B");
                    // the official app logo, in colour, as the small icon: Android keeps only its outline and
                    // paints that in one colour (the proof picture for the owner, who asked for the logo there)
                    android.graphics.Bitmap lg = Reminders.logo(ctx);
                    java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
                    if (lg != null) lg.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, o);
                    l.put("small", lg != null ? android.util.Base64.encodeToString(o.toByteArray(), android.util.Base64.NO_WRAP) : png(96, 96, 0x00000000, 0xFFFFFFFF));
                    l.put("pic", png(600, 300, 0xFFFFE9A8, 0xFF14804B));
                }
                if ("plain".equals(look) || "bare".equals(look) || "chat".equals(look) || "chat-bare".equals(look)) l.put("style", look);
                // (the message without a chat of its own, with a picture of the player as the sender)
                if ("chat-bare-me".equals(look)) { l.put("style", "chat-bare"); l.put("large", png(192, 192, 0xFFFFE9A8, 0xFFC2500A)); }
                if ("chat".equals(look)) {   // keep the picture of the player that the game handed over
                    java.io.File f = new java.io.File(new java.io.File(ctx.getFilesDir(), "remind-look"), "large");
                    if (f.isFile()) {
                        byte[] raw = new byte[(int) f.length()];
                        try (java.io.FileInputStream in = new java.io.FileInputStream(f)) { int n = 0, r; while (n < raw.length && (r = in.read(raw, n, raw.length - n)) > 0) n += r; }
                        l.put("large", android.util.Base64.encodeToString(raw, android.util.Base64.NO_WRAP));
                    }
                }
                Log.i(Reminders.TAG, "test look " + look + ": " + Reminders.look(ctx, l.length() > 0 ? l.toString() : ""));
                return;
            }
            int in = Math.max(5, intent.getIntExtra("in", 60));
            int id = Math.max(1, Math.min(Reminders.SLOTS, intent.getIntExtra("id", 1)));
            String kind = intent.getStringExtra("kind");
            if (kind == null) kind = "daily";
            JSONObject o = new JSONObject();
            o.put("id", id); o.put("at", System.currentTimeMillis() + in * 1000L); o.put("kind", kind);
            // the words of a real one (features/remind/remind.js), the longest daily text, so the Phone check's picture
            // of the notification shade shows what a player gets
            boolean week = "week".equals(kind);
            o.put("title", week ? "Familieweek 🏆" : "Nieuwe dagpuzzel 🌻");
            o.put("text", week ? "Vanavond eindigt de week. Bij je laatste bezoek stond je bovenaan."
                : "Verlies je reeks niet! 🔥5");
            o.put("go", week ? "Ranglijst bekijken" : "Nu spelen");
            o.put("open", "week".equals(kind) ? "ranking" : "daily");
            // --ez art true: the reminder brings its own pictures, as a later game update could draw them
            // --ez fold true: the reminder brings its own small picture for the folded row (chat styles)
            if (intent.getBooleanExtra("fold", false)) o.put("fold", png(256, 256, 0xFFFFF8E8, 0xFFE5483F));
            // --ez own true: the reminder brings its own picture for the message (in place of the look's)
            if (intent.getBooleanExtra("own", false)) o.put("chat", png(900, 186, 0xFFFF9A4D, 0xFFFFFFFF));
            if (intent.getBooleanExtra("art", false)) { o.put("art", png(720, 110, 0xFFFFE9A8, 0xFFFF7A1A)); o.put("artBig", png(720, 380, 0xFF74C3F2, 0xFFFFD23F)); }
            int n = Reminders.set(ctx, new JSONArray().put(o).toString());
            Log.i(Reminders.TAG, "test plan " + id + " in " + in + " s: " + n);
        } catch (Exception e) { Log.w(Reminders.TAG, "test plan: " + e); }
    }

    // a small picture made here: a filled circle on a background, as base64 PNG
    private static String png(int w, int h, int back, int dot) {
        android.graphics.Bitmap bm = android.graphics.Bitmap.createBitmap(w, h, android.graphics.Bitmap.Config.ARGB_8888);
        android.graphics.Canvas c = new android.graphics.Canvas(bm);
        c.drawColor(back, android.graphics.PorterDuff.Mode.SRC);
        android.graphics.Paint p = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
        p.setColor(dot);
        c.drawCircle(w / 2f, h / 2f, Math.min(w, h) * 0.38f, p);
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        bm.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, out);
        return android.util.Base64.encodeToString(out.toByteArray(), android.util.Base64.NO_WRAP);
    }
}

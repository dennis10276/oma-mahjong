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
     am broadcast -n nl.oma.mahjong.test/nl.oma.mahjong.RemindTest --ei in 40 --ei id 2 [--es kind week] */
public class RemindTest extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        try {
            int in = Math.max(5, intent.getIntExtra("in", 60));
            int id = Math.max(1, Math.min(Reminders.SLOTS, intent.getIntExtra("id", 1)));
            String kind = intent.getStringExtra("kind");
            if (kind == null) kind = "daily";
            JSONObject o = new JSONObject();
            o.put("id", id); o.put("at", System.currentTimeMillis() + in * 1000L); o.put("kind", kind);
            o.put("title", "Dagpuzzel 🌻"); o.put("text", "Phone check: de dagpuzzel van vandaag staat klaar.");
            o.put("open", "week".equals(kind) ? "ranking" : "daily");
            int n = Reminders.set(ctx, new JSONArray().put(o).toString());
            Log.i(Reminders.TAG, "test plan " + id + " in " + in + " s: " + n);
        } catch (Exception e) { Log.w(Reminders.TAG, "test plan: " + e); }
    }
}

package nl.oma.mahjong;

import android.app.Activity;
import android.os.Bundle;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

/* The test app only (Phone check, tools/phone_check.sh): plans one reminder through the same path the game uses
   (Reminders.set), so the check sees a real one arrive, show and open the game. Not in the real app.
     am start -n nl.oma.mahjong.test/nl.oma.mahjong.RemindTest --ei in 40 --ei id 2 --es kind daily
   (its own task, taskAffinity "": starting it never brings the game to the front)
     am start -n nl.oma.mahjong.test/nl.oma.mahjong.RemindTest --ez clear true */
public class RemindTest extends Activity {
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        try {
            if (getIntent().getBooleanExtra("clear", false)) Reminders.clear(this);
            else {
                int in = Math.max(5, getIntent().getIntExtra("in", 60));
                String kind = getIntent().getStringExtra("kind");
                if (kind == null) kind = "daily";
                JSONObject o = new JSONObject();
                int id = Math.max(1, Math.min(Reminders.SLOTS, getIntent().getIntExtra("id", 1)));
                o.put("id", id); o.put("at", System.currentTimeMillis() + in * 1000L); o.put("kind", kind);
                o.put("title", "Dagpuzzel 🌻"); o.put("text", "Phone check: de dagpuzzel van vandaag staat klaar.");
                o.put("open", "week".equals(kind) ? "ranking" : "daily");
                int n = Reminders.set(this, new JSONArray().put(o).toString());
                Log.i(Reminders.TAG, "test plan " + id + " in " + in + " s: " + n);
            }
        } catch (Exception e) { Log.w(Reminders.TAG, "test plan: " + e); }
        finish();
    }
}

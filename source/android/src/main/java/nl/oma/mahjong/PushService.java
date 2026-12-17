package nl.oma.mahjong;

import android.util.Log;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

/* A push message shown as one of the game's own reminders (owner, 2026-12-17: "a seintje when someone passes you can
   go in later right with no need to update to a new app"). Push sleeps until the game switches it on (Extras.pushOn);
   nothing arrives here before that. When the server later sends a message with these words in its data
     { omaText: the line, omaTitle, omaGo: the button's word, omaKind: "daily" | "week", omaOpen: "daily" | "ranking",
       omaId: 1..6 }
   it is shown through Reminders.show: the same look as the planned reminders (the look the game handed over), the
   same channels (so the player's own on/off switches in Android count), one at a time, not while the game is on
   screen, and a tap opens the game at the same place. A message without omaText is left to Firebase's own display. */
public class PushService extends FirebaseMessagingService {
    @Override
    public void onMessageReceived(RemoteMessage m) {
        try {
            Map<String, String> d = m.getData();
            String text = clip(d.get("omaText"), 200);
            if (text.isEmpty()) return;
            String kind = "week".equals(d.get("omaKind")) ? "week" : "daily";
            String open = d.get("omaOpen");
            if (!"daily".equals(open) && !"ranking".equals(open)) open = "";
            int id = Reminders.SLOTS;
            try { id = Math.max(1, Math.min(Reminders.SLOTS, Integer.parseInt(String.valueOf(d.get("omaId"))))); } catch (Exception e) { }
            Log.i(Reminders.TAG, "push reminder " + kind + " " + id);
            Reminders.show(getApplicationContext(), id, kind, open, clip(d.get("omaTitle"), 60), text, clip(d.get("omaGo"), 30), false);
        } catch (Throwable t) {
            Log.w(Reminders.TAG, "push reminder: " + t);
        }
    }

    // a new address for this phone: the game asks for it again at its next start (Extras.pushOn), nothing to keep here
    @Override
    public void onNewToken(String token) { }

    private static String clip(String s, int max) {
        if (s == null) return "";
        return s.length() > max ? s.substring(0, max) : s;
    }
}

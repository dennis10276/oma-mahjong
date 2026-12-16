package nl.oma.mahjong;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.os.Bundle;
import android.util.Log;

/* The test app only (Phone check, tools/phone_check.sh): puts text on the clipboard as the website's invite page
   does in Chrome (--es text ...), or logs what is on it (--ez read true), then closes. Not in the real app. */
public class ClipSet extends Activity {
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        String text = getIntent().getStringExtra("text");
        if (text != null) {
            ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
            cm.setPrimaryClip(ClipData.newPlainText("invite", text));
            Log.i("OmajongInvite", "clip set");
            finish();
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {   // reading needs the focus (Android 10+)
        super.onWindowFocusChanged(hasFocus);
        if (!hasFocus || !getIntent().getBooleanExtra("read", false)) return;
        ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
        ClipData clip = cm.getPrimaryClip();
        CharSequence t = clip == null || clip.getItemCount() == 0 ? null : clip.getItemAt(0).getText();
        Log.i("OmajongInvite", "clip now: [" + (t == null ? "" : t) + "]");
        finish();
    }
}

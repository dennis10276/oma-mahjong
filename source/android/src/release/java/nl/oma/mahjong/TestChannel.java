package nl.oma.mahjong;

import android.app.Activity;
import android.webkit.WebView;

/** The real app: nothing. Only the test app (src/debug) looks for new test builds. */
final class TestChannel {
    private TestChannel() { }

    static void attach(Activity activity, WebView web) { }
}

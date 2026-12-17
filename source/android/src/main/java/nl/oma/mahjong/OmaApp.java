package nl.oma.mahjong;

import android.app.Application;

/* Only there for push messages (Extras.java): when they were switched on, Firebase must exist before a message arrives,
   also when Android starts the app just for that message. While push is off (the normal state) this does nothing. */
public class OmaApp extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        Extras.wake(this);
    }
}

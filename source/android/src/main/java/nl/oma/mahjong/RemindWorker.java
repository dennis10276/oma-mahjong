package nl.oma.mahjong;

import android.content.Context;

import androidx.annotation.NonNull;
import androidx.work.Data;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

/* One planned reminder (Reminders.java): at its time, show exactly what the game planned. Nothing online. */
public class RemindWorker extends Worker {
    public RemindWorker(@NonNull Context ctx, @NonNull WorkerParameters params) { super(ctx, params); }

    @NonNull
    @Override
    public Result doWork() {
        Data d = getInputData();
        try {
            Reminders.show(getApplicationContext(), d.getInt("id", 1), d.getString("kind"), d.getString("open"),
                d.getString("title"), d.getString("text"), d.getString("go"));
        } catch (Exception e) {
            android.util.Log.w(Reminders.TAG, "worker: " + e);
        }
        return Result.success();   // never retried: a reminder that could not show is simply skipped
    }
}

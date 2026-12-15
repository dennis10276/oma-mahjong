package nl.oma.mahjong;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Bundle;
import android.widget.Toast;

/** The test app only: Android's answer to installing a new test build (TestChannel). No screen of its own. */
public class TestInstall extends Activity {
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        handle(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handle(intent);
    }

    @SuppressWarnings("deprecation")
    private void handle(Intent i) {
        int status = i == null ? PackageInstaller.STATUS_FAILURE : i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = i.getParcelableExtra(Intent.EXTRA_INTENT);     // Android's "Update this app?"
            if (confirm != null) {
                try { startActivity(confirm); } catch (Exception e) { }
            }
        } else if (status != PackageInstaller.STATUS_SUCCESS) {
            String m = i == null ? null : i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
            Toast.makeText(this, "Testversie installeren lukte niet" + (m == null ? "" : ": " + m), Toast.LENGTH_LONG).show();
        }
        finish();
    }
}

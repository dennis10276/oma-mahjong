package nl.oma.mahjong;

import android.app.Activity;
import android.os.CancellationSignal;
import android.webkit.WebView;

import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;

import com.google.android.libraries.identity.googleid.GetGoogleIdOption;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

import org.json.JSONObject;

import java.util.concurrent.Executor;
import java.util.concurrent.Executors;

/* Google login for the game (features/account/account.js). Google does not allow its login page inside a WebView,
   so the app asks Android's Credential Manager for a Google ID token and hands it to the game, which links it to
   the player's invisible Firebase account (core/auth.js, Auth.google). This class never sees or keeps anything else.

   The game passes the OAuth "Web client" id (GOOGLE_CLIENT_ID in rules.js) as serverClientId: the ID token is then
   made out to that client, which is what Firebase Authentication accepts. The app's package name and signing
   certificates (the website APK key, the Play app signing key and the debug key) must be registered as Android
   OAuth clients in the same Google Cloud project, or Google answers with an error.

   mode "offer": the bottom sheet with the Google accounts on this phone (one tap);
   mode "button": the full "Sign in with Google" screen (also lets the player add an account).

   Answers to the game: window.googleEvent(json) with
     { type: 'token', token } | { type: 'cancel' } | { type: 'none' } (no Google account on this phone) | { type: 'error', msg } */
class GoogleLogin {
    private final Activity act;
    private final WebView web;
    private final CredentialManager cm;
    private final Executor bg = Executors.newSingleThreadExecutor();
    private boolean busy;

    GoogleLogin(Activity act, WebView web) {
        this.act = act;
        this.web = web;
        this.cm = CredentialManager.create(act);
    }

    void signIn(String clientId, String mode) {
        if (busy) return;
        if (clientId == null || clientId.isEmpty()) { send("error", "no client id"); return; }
        busy = true;
        GetCredentialRequest.Builder req = new GetCredentialRequest.Builder();
        if ("offer".equals(mode)) {
            req.addCredentialOption(new GetGoogleIdOption.Builder()
                .setFilterByAuthorizedAccounts(false)   // every Google account on the phone, not only ones used here before
                .setServerClientId(clientId)
                .setAutoSelectEnabled(false)            // the player always taps: nothing happens behind their back
                .build());
        } else {
            req.addCredentialOption(new GetSignInWithGoogleOption.Builder(clientId).build());
        }
        cm.getCredentialAsync(act, req.build(), new CancellationSignal(), bg,
            new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                @Override
                public void onResult(GetCredentialResponse r) {
                    busy = false;
                    Credential c = r.getCredential();
                    if (c instanceof CustomCredential && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(c.getType())) {
                        try {
                            String tok = GoogleIdTokenCredential.createFrom(c.getData()).getIdToken();
                            JSONObject j = new JSONObject();
                            j.put("type", "token"); j.put("token", tok);
                            post(j);
                        } catch (Exception e) { send("error", "parse"); }
                    } else send("error", "type");
                }

                @Override
                public void onError(GetCredentialException e) {
                    busy = false;
                    if (e instanceof GetCredentialCancellationException) send("cancel", "");
                    else if (e instanceof NoCredentialException) send("none", "");
                    else send("error", e.getType());
                }
            });
    }

    private void send(String type, String msg) {
        JSONObject j = new JSONObject();
        try { j.put("type", type); if (msg != null && !msg.isEmpty()) j.put("msg", msg); } catch (Exception e) { }
        post(j);
    }

    // to the game, on the main thread
    private void post(final JSONObject j) {
        act.runOnUiThread(() -> web.evaluateJavascript("window.googleEvent && window.googleEvent(" + JSONObject.quote(j.toString()) + ")", null));
    }
}

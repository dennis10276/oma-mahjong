package nl.oma.mahjong;

import android.app.Activity;
import android.webkit.WebView;

import com.google.android.libraries.ads.mobile.sdk.MobileAds;
import com.google.android.libraries.ads.mobile.sdk.common.AdLoadCallback;
import com.google.android.libraries.ads.mobile.sdk.common.AdRequest;
import com.google.android.libraries.ads.mobile.sdk.common.FullScreenContentError;
import com.google.android.libraries.ads.mobile.sdk.common.LoadAdError;
import com.google.android.libraries.ads.mobile.sdk.common.RequestConfiguration;
import com.google.android.libraries.ads.mobile.sdk.initialization.InitializationConfig;
import com.google.android.libraries.ads.mobile.sdk.interstitial.InterstitialAd;
import com.google.android.libraries.ads.mobile.sdk.interstitial.InterstitialAdEventCallback;
import com.google.android.ump.ConsentDebugSettings;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;

import org.json.JSONObject;

/* Ads through Google AdMob (GMA Next-Gen SDK) with Google's consent question (User Messaging Platform).
   The game (JavaScript, features/ads/screen.js) decides WHETHER an ad may come: only once 500 players have their place,
   only past level 100, never in grandma mode, never for a Familiepas circle. This class only does what it is asked and
   tells the game what happened by calling window.adEvent(json). Nothing here runs before the game asks: a phone that
   never gets an ad never loads the SDK and is never asked about consent.

   Events to the game:
     { type: 'consent', can, privacy, status }   after Google's consent check (and the question, where one was due);
                                                 can = ads may be requested; privacy = the settings must offer a way
                                                 to change the choice
     { type: 'loaded' } | { type: 'loadFail', code }
     { type: 'shown' } | { type: 'closed' } | { type: 'showFail', code } | { type: 'none' }   (none: nothing was loaded)

   Ids: BuildConfig.ADMOB_APP_ID / ADMOB_INTERSTITIAL (build.gradle.kts). The test build always uses Google's test ids:
   never tap a real ad of your own app. */
class AdsBridge {
    private final Activity act;
    private final WebView web;
    private final ConsentInformation consent;
    private volatile boolean started, starting, loading;
    private volatile InterstitialAd ad;
    private volatile String unit = BuildConfig.ADMOB_INTERSTITIAL;

    AdsBridge(Activity act, WebView web) {
        this.act = act;
        this.web = web;
        this.consent = UserMessagingPlatform.getConsentInformation(act);
    }

    // ---------- consent (call on the UI thread) ----------
    void askConsent() {
        ConsentRequestParameters.Builder p = new ConsentRequestParameters.Builder();
        if (BuildConfig.DEBUG) {
            // the test build acts as if the phone is in the EU, so the question can be tried anywhere
            p.setConsentDebugSettings(new ConsentDebugSettings.Builder(act)
                .setDebugGeography(ConsentDebugSettings.DebugGeography.DEBUG_GEOGRAPHY_EEA).build());
        }
        consent.requestConsentInfoUpdate(act, p.build(),
            () -> UserMessagingPlatform.loadAndShowConsentFormIfRequired(act, formError -> afterConsent()),
            requestError -> afterConsent());   // offline: an earlier answer may still allow ads
    }

    private void afterConsent() {
        boolean can = consent.canRequestAds();
        boolean privacy = consent.getPrivacyOptionsRequirementStatus()
            == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED;
        try {
            send(new JSONObject().put("type", "consent").put("can", can).put("privacy", privacy)
                .put("status", consent.getConsentStatus()));
        } catch (Exception e) { }
        if (can) start();
    }

    // the settings' "Privacy choices for ads" (required by Google wherever it asked the question)
    void privacy() {
        UserMessagingPlatform.showPrivacyOptionsForm(act, formError -> afterConsent());
    }

    // ---------- the SDK (started once, after consent, on a background thread as Google requires) ----------
    private void start() {
        if (started || starting) return;
        starting = true;
        new Thread(() -> {
            RequestConfiguration rc = new RequestConfiguration.Builder()
                // family game: ads suitable for most audiences (no mature content); gambling, dating and the like are
                // also blocked by category in the AdMob account (see analysis/ads.md)
                .setMaxAdContentRating(RequestConfiguration.MaxAdContentRating.MAX_AD_CONTENT_RATING_PG)
                .build();
            MobileAds.initialize(act, new InitializationConfig.Builder(BuildConfig.ADMOB_APP_ID)
                .setRequestConfiguration(rc).build(), status -> { });
            started = true;
            starting = false;
        }).start();
    }

    // ---------- one interstitial at a time ----------
    // unit: the ad unit id from the game (RULES.ads.unit), so it can change without an app update; empty = the built-in one
    void load(String unit) {
        if (unit != null && unit.matches("ca-app-pub-\\d+/\\d+") && !BuildConfig.DEBUG) this.unit = unit;
        if (!consent.canRequestAds()) { start(); return; }
        if (!started) { start(); act.getWindow().getDecorView().postDelayed(() -> load(null), 3000); return; }
        if (ad != null) { send1("loaded"); return; }
        if (loading) return;
        loading = true;
        InterstitialAd.load(new AdRequest.Builder(this.unit).build(),
            new AdLoadCallback<InterstitialAd>() {
                @Override
                public void onAdLoaded(InterstitialAd loaded) {
                    loading = false;
                    ad = loaded;
                    send1("loaded");
                }

                @Override
                public void onAdFailedToLoad(LoadAdError error) {
                    loading = false;
                    ad = null;
                    try { send(new JSONObject().put("type", "loadFail").put("code", String.valueOf(error.getCode()))); } catch (Exception e) { }
                }
            });
    }

    // call on the UI thread
    void show() {
        final InterstitialAd a = ad;
        if (a == null) { send1("none"); return; }
        ad = null;   // an ad is shown once
        a.setAdEventCallback(new InterstitialAdEventCallback() {
            @Override
            public void onAdShowedFullScreenContent() { send1("shown"); }

            @Override
            public void onAdDismissedFullScreenContent() { send1("closed"); }

            @Override
            public void onAdFailedToShowFullScreenContent(FullScreenContentError error) {
                try { send(new JSONObject().put("type", "showFail").put("code", String.valueOf(error.getCode()))); } catch (Exception e) { }
            }
        });
        a.show(act);
    }

    // ---------- to the game (callbacks may come on a background thread) ----------
    private void send1(String type) {
        try { send(new JSONObject().put("type", type)); } catch (Exception e) { }
    }

    private void send(final JSONObject j) {
        final String js = "window.adEvent && window.adEvent(" + JSONObject.quote(j.toString()) + ")";
        act.runOnUiThread(() -> web.evaluateJavascript(js, null));
    }
}

package nl.oma.mahjong;

import android.app.Activity;
import android.webkit.WebView;

import com.android.billingclient.api.AccountIdentifiers;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Collections;
import java.util.List;

/* The Familiepas through Google Play Billing (Library 8). The game (JavaScript) asks; this class talks to
   Google and tells the game what happened by calling window.passEvent(json). It never decides that a circle
   has a pass: the game sends the purchase token to the server (Cloud Function passApi /play), which checks
   it with Google, gives the circle its year and acknowledges the purchase.

   Product: subscription "familiepas" with one prepaid base plan "jaar" (one year, never renews).
   The circle id goes into the purchase as the obfuscated profile id, so the server can still give the
   right circle its year when the app was closed before it could hand the purchase over.

   The solo ad-free pass ("reclamevrij", features/ads) works the same way: a subscription with one prepaid base plan
   "jaar"; the player id goes into the purchase as the obfuscated profile id, and the server writes adFree/<pid>.

   Events to the game (product: 'familiepas' or 'reclamevrij'):
     { type: 'info', ready, price, soloReady, soloPrice }   what can be bought, at which price (Play's own text)
     { type: 'bought', token, state: 'paid'|'pending', cid, product } after the payment sheet (cid = the pid for solo)
     { type: 'cancel' } | { type: 'error', code, msg }
     { type: 'owned', list: [{ token, state, acked, cid, product }] }  purchases on this Google account (recovery at start) */
class PassBilling implements PurchasesUpdatedListener {
    static final String PRODUCT = "familiepas";
    static final String SOLO = "reclamevrij";
    static final String BASE_PLAN = "jaar";

    private final Activity act;
    private final WebView web;
    private final BillingClient client;
    private ProductDetails details, soloDetails;
    private String offerToken, soloOffer;
    private String price = "", soloPrice = "";
    private boolean connecting;

    PassBilling(Activity act, WebView web) {
        this.act = act;
        this.web = web;
        client = BillingClient.newBuilder(act)
            .setListener(this)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().enablePrepaidPlans().build())
            .enableAutoServiceReconnection()
            .build();
    }

    // ---------- connection and the product ----------
    void connect() {
        if (client.isReady()) { loadProduct(); return; }
        if (connecting) return;
        connecting = true;
        client.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(BillingResult r) {
                connecting = false;
                if (r.getResponseCode() == BillingClient.BillingResponseCode.OK) loadProduct();
                else send(info(false));
            }
            @Override
            public void onBillingServiceDisconnected() { connecting = false; }
        });
    }

    private void loadProduct() {
        QueryProductDetailsParams q = QueryProductDetailsParams.newBuilder()
            .setProductList(java.util.Arrays.asList(
                QueryProductDetailsParams.Product.newBuilder().setProductId(PRODUCT).setProductType(BillingClient.ProductType.SUBS).build(),
                QueryProductDetailsParams.Product.newBuilder().setProductId(SOLO).setProductType(BillingClient.ProductType.SUBS).build()))
            .build();
        client.queryProductDetailsAsync(q, (r, result) -> {
            details = null; offerToken = null; price = "";
            soloDetails = null; soloOffer = null; soloPrice = "";
            List<ProductDetails> list = result == null ? null : result.getProductDetailsList();
            if (r.getResponseCode() == BillingClient.BillingResponseCode.OK && list != null) {
                for (ProductDetails pd : list) {
                    boolean solo = SOLO.equals(pd.getProductId());
                    if ((!solo && !PRODUCT.equals(pd.getProductId())) || pd.getSubscriptionOfferDetails() == null) continue;
                    for (ProductDetails.SubscriptionOfferDetails o : pd.getSubscriptionOfferDetails()) {
                        // the base plan itself (no offer): Play's own free trial stays off, the game has its own free week
                        if (BASE_PLAN.equals(o.getBasePlanId()) && o.getOfferId() == null) {
                            List<ProductDetails.PricingPhase> ph = o.getPricingPhases().getPricingPhaseList();
                            String pr = ph.isEmpty() ? "" : ph.get(0).getFormattedPrice();
                            if (solo) { soloDetails = pd; soloOffer = o.getOfferToken(); soloPrice = pr; }
                            else { details = pd; offerToken = o.getOfferToken(); price = pr; }
                        }
                    }
                }
            }
            send(info(details != null));
        });
    }

    private JSONObject info(boolean ready) {
        JSONObject j = new JSONObject();
        try {
            j.put("type", "info"); j.put("ready", ready); j.put("price", price);
            j.put("soloReady", soloDetails != null); j.put("soloPrice", soloPrice);
        } catch (Exception e) { }
        return j;
    }

    // ---------- buying ----------
    /* cid: the circle (letters and digits, at most 40); account: a hash of the player id (Google's fraud checks) */
    void buy(String cid, String account) { launch(details, offerToken, cid, account); }

    /* the solo ad-free pass for this player (pid: letters and digits, at most 40) */
    void buySolo(String pid, String account) { launch(soloDetails, soloOffer, pid, account); }

    private void launch(ProductDetails pd, String offer, String cid, String account) {
        if (pd == null || offer == null) { error(-100, "not ready"); connect(); return; }
        BillingFlowParams.ProductDetailsParams p = BillingFlowParams.ProductDetailsParams.newBuilder()
            .setProductDetails(pd).setOfferToken(offer).build();
        BillingFlowParams.Builder b = BillingFlowParams.newBuilder().setProductDetailsParamsList(Collections.singletonList(p));
        if (cid != null && cid.matches("[A-Za-z0-9_-]{1,40}")) b.setObfuscatedProfileId(cid);
        if (account != null && account.matches("[A-Za-z0-9_-]{1,64}")) b.setObfuscatedAccountId(account);
        BillingResult r = client.launchBillingFlow(act, b.build());
        if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) error(r.getResponseCode(), r.getDebugMessage());
    }

    @Override
    public void onPurchasesUpdated(BillingResult r, List<Purchase> purchases) {
        int code = r.getResponseCode();
        if (code == BillingClient.BillingResponseCode.OK && purchases != null) {
            for (Purchase p : purchases) {
                String product = productOf(p);
                if (product.isEmpty()) continue;
                JSONObject j = new JSONObject();
                try {
                    j.put("type", "bought");
                    j.put("product", product);
                    j.put("token", p.getPurchaseToken());
                    j.put("state", p.getPurchaseState() == Purchase.PurchaseState.PURCHASED ? "paid" : "pending");
                    j.put("cid", cidOf(p));
                } catch (Exception e) { }
                send(j);
            }
        } else if (code == BillingClient.BillingResponseCode.USER_CANCELED) {
            JSONObject j = new JSONObject();
            try { j.put("type", "cancel"); } catch (Exception e) { }
            send(j);
        } else {
            error(code, r.getDebugMessage());
        }
    }

    // ---------- purchases this Google account has (a hand-over that did not finish) ----------
    void owned() {
        if (!client.isReady()) { connect(); return; }
        client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build(), (r, list) -> {
            if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) return;
            JSONArray a = new JSONArray();
            for (Purchase p : list) {
                String product = productOf(p);
                if (product.isEmpty()) continue;
                JSONObject o = new JSONObject();
                try {
                    o.put("product", product);
                    o.put("token", p.getPurchaseToken());
                    o.put("state", p.getPurchaseState() == Purchase.PurchaseState.PURCHASED ? "paid" : "pending");
                    o.put("acked", p.isAcknowledged());
                    o.put("cid", cidOf(p));
                } catch (Exception e) { }
                a.put(o);
            }
            JSONObject j = new JSONObject();
            try { j.put("type", "owned"); j.put("list", a); } catch (Exception e) { }
            send(j);
        });
    }

    private static String productOf(Purchase p) {
        return p.getProducts().contains(PRODUCT) ? PRODUCT : p.getProducts().contains(SOLO) ? SOLO : "";
    }

    private static String cidOf(Purchase p) {
        AccountIdentifiers ids = p.getAccountIdentifiers();
        String c = ids == null ? null : ids.getObfuscatedProfileId();
        return c == null ? "" : c;
    }

    private void error(int code, String msg) {
        JSONObject j = new JSONObject();
        try { j.put("type", "error"); j.put("code", code); j.put("msg", msg == null ? "" : msg); } catch (Exception e) { }
        send(j);
    }

    // to the game, on the main thread (Billing answers on its own threads)
    private void send(final JSONObject j) {
        act.runOnUiThread(() -> web.evaluateJavascript("window.passEvent && window.passEvent(" + JSONObject.quote(j.toString()) + ")", null));
    }

    void end() { client.endConnection(); }
}

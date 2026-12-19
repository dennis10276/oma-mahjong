// uses: rules.js (FIREBASE_KEY, DB_URL, DB_AUTH, dbAuthReady, dbUrl), core/save.js (S)
/* Invisible sign-in. Every phone gets its own anonymous Firebase account (no name, no e-mail, nothing to
   type) and claims its player id once: owners/<pid> = { uid, t }. From then on the database rules let only
   that account write the player's score, play log and recordings. The player never sees any of it.

   The account lives in its own localStorage key, outside the saved progress S, so wiping progress or taking
   over a player with a restore code keeps the same account. A new phone (or a browser that lost its storage)
   gets a new account: it takes over its old player id with a restore code from the dashboard
   (Auth.claimWithCode), the same way it already got its progress back.

   Nothing here may stop the game: without a key, offline, or when Google refuses, requests simply go
   without a token (fine under the old rules) and the next request tries again a little later. */
const Auth = (() => {
  const KEY = 'omamj.auth';
  const RETRY = 60000, CLAIM_RETRY = 3600000, EARLY = 5 * 60000;
  let st = {}, busy = null, failedAt = 0;
  try { st = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { st = {}; }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { } };
  const on = () => !!(FIREBASE_KEY && DB_URL);
  /* A claim counts in the database area it was made in. The test app plays in test/ (rules.js DB_URL), but its very first
     builds (15 Dec 2026) played in the live area and claimed the player there; the phone remembered "claimed" and never
     claimed in test/, so every write that needs the owner (making a family, joining one) was refused there (owner, 19 Dec
     2026: "Can't make a family in the test app?"; test t_auth.js). Live phones: area '' as always, nothing changes. */
  const AREA = typeof IS_TEST_APP !== 'undefined' && IS_TEST_APP ? 'test' : '';
  const claimedPid = () => (st.area || '') === AREA ? st.claimed || '' : '';
  const setClaimed = pid => { st.claimed = pid; st.area = AREA; };

  async function post(url, body, form) {
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 8000);
    try {
      const r = await fetch(url, form
        ? { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body).toString(), signal: ctl.signal }
        : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal });
      const j = await r.json().catch(() => ({}));
      return { ok: r.ok, j };
    } finally { clearTimeout(to); }
  }
  function use(tok, refresh, uid, secs) {
    if (st.uid && uid !== st.uid) st.claimed = '';      // another account: its claim has to be made again
    Object.assign(st, { tok, refresh, uid, exp: Date.now() + (Number(secs) || 3600) * 1000 });
    DB_AUTH = tok; keep();
  }
  // a fresh token: the one we have, a refreshed one, or a brand-new anonymous account
  async function token() {
    if (st.tok && st.exp > Date.now() + EARLY) { DB_AUTH = st.tok; return true; }
    if (st.refresh) {
      const r = await post(`https://securetoken.googleapis.com/v1/token?key=${FIREBASE_KEY}`, { grant_type: 'refresh_token', refresh_token: st.refresh }, true);
      if (r.ok && r.j.id_token) { use(r.j.id_token, r.j.refresh_token, r.j.user_id, r.j.expires_in); return true; }
      const why = String(r.j?.error?.message || '');
      // the account is gone (deleted in the console): start a new one. Any other failure: try later.
      if (!/USER_NOT_FOUND|USER_DISABLED|INVALID_REFRESH_TOKEN|TOKEN_EXPIRED/.test(why)) return false;
      st = {}; DB_AUTH = ''; keep();
    }
    const r = await post(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${FIREBASE_KEY}`, { returnSecureToken: true });
    if (!r.ok || !r.j.idToken) return false;
    use(r.j.idToken, r.j.refreshToken, r.j.localId, r.j.expiresIn);
    return true;
  }
  // owners/<pid>: written once; refused when another account owns it (then only a restore code helps)
  async function put(pid, body) {
    // one write for both directions: owners/<pid> (who owns this player) and pidOf/<uid> (which player this account is)
    const r = await fetch(dbUrl(''), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ [`owners/${pid}`]: body, [`pidOf/${st.uid}`]: pid }) });
    if (r.ok) return true;
    const now = await fetch(dbUrl(`owners/${encodeURIComponent(pid)}/uid`), { cache: 'no-store' }).then(x => x.ok ? x.json() : null).catch(() => null);
    return now === st.uid;
  }
  async function claim() {
    const pid = S && S.pid;
    if (!pid || claimedPid() === pid || (st.triedPid === pid && Date.now() - (st.triedAt || 0) < CLAIM_RETRY)) return;
    let ok = false;
    try { ok = await put(pid, { uid: st.uid, t: { '.sv': 'timestamp' } }); } catch (e) { }
    if (ok) { setClaimed(pid); delete st.triedPid; delete st.triedAt; }
    else { st.triedPid = pid; st.triedAt = Date.now(); }   // the rules may not know owners/ yet: ask again in an hour
    keep();
  }
  async function run() {
    if (!(await token())) { failedAt = Date.now(); return; }
    await claim();
  }
  function ready() {
    if (!on()) return Promise.resolve();
    if (st.tok && st.exp > Date.now() + EARLY && (!S.pid || claimedPid() === S.pid || st.triedPid === S.pid && Date.now() - (st.triedAt || 0) < CLAIM_RETRY)) { DB_AUTH = st.tok; return Promise.resolve(); }
    if (busy) return busy;
    if (Date.now() - failedAt < RETRY) return Promise.resolve();
    busy = run().catch(() => { failedAt = Date.now(); }).finally(() => { busy = null; });
    return busy;
  }
  /* A new phone takes over pid with the restore code the dashboard made (restoreCodes/<code> = { pid, t }).
     true when this account owns pid afterwards. */
  async function claimWithCode(pid, code) {
    if (!on()) return false;
    await ready();
    if (!st.uid) return false;
    try {
      const ok = await put(pid, { uid: st.uid, code, t: { '.sv': 'timestamp' } });
      if (ok) { setClaimed(pid); keep(); }
      return ok;
    } catch (e) { return false; }
  }

  /* ---------- Google login (features/account/account.js shows it) ----------
     Google is added to the SAME account: the anonymous account is "linked" to the player's Google account, so the uid,
     owners/<pid> and pidOf/<uid> stay exactly as they were and nothing in the database moves. On another phone (or after
     the app was removed) logging in with the same Google account signs in to that same uid, and pidOf/<uid> says which
     player it is. idToken: a Google ID token for GOOGLE_CLIENT_ID (Android: Credential Manager in GoogleLogin.java; a
     browser: the redirect below). Answers:
       { ok: true }                                        linked (or already this account)
       { other: { uid, pid, email, acct } }                this Google account belongs to another uid: switch with useOther
       { err: 'offline' | 'refused' | <Google's code> }    nothing changed */
  const reqUri = () => location.protocol === 'https:' ? location.origin + '/' : 'http://localhost';
  const idp = (googleToken, link) => post(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=${FIREBASE_KEY}`,
    { postBody: `id_token=${encodeURIComponent(googleToken)}&providerId=google.com`, requestUri: reqUri(), returnSecureToken: true, returnIdpCredential: true, ...(link ? { idToken: link } : {}) });
  const acctOf = j => ({ tok: j.idToken, refresh: j.refreshToken, uid: j.localId, exp: Date.now() + (Number(j.expiresIn) || 3600) * 1000 });
  async function google(googleToken) {
    if (!on() || !googleToken) return { err: 'off' };
    try {
      const have = await token();
      if (have && st.google && st.google.sub) {
        // already linked to a Google account: the same one again is fine, another one is a switch
        const r = await idp(googleToken);
        if (!r.ok) return { err: String(r.j?.error?.message || 'refused') };
        if (r.j.localId === st.uid) { use(r.j.idToken, r.j.refreshToken, r.j.localId, r.j.expiresIn); return { ok: true }; }
        return { other: await describe(acctOf(r.j), r.j.email) };
      }
      const r = await idp(googleToken, have ? st.tok : '');
      if (r.ok && r.j.idToken) {
        if (!have || r.j.localId !== st.uid) return { other: await describe(acctOf(r.j), r.j.email) };   // (no anonymous account could be made)
        use(r.j.idToken, r.j.refreshToken, r.j.localId, r.j.expiresIn);
        st.google = { email: String(r.j.email || ''), sub: String(r.j.federatedId || '').split('/').pop() }; keep();
        return { ok: true };
      }
      const why = String(r.j?.error?.message || '');
      if (!/FEDERATED_USER_ID_ALREADY_LINKED|CREDENTIAL_TOO_OLD/.test(why)) return { err: why || 'refused' };
      // this Google account already has its own uid (another phone): sign in to it, but switch only when the player says so
      const tok = r.j.oauthIdToken || googleToken;
      const r2 = await idp(tok);
      if (!r2.ok || !r2.j.idToken) return { err: String(r2.j?.error?.message || 'refused') };
      return { other: await describe(acctOf(r2.j), r2.j.email) };
    } catch (e) { return { err: 'offline' }; }
  }
  // which player that account owns (pidOf/<uid>, readable only with its own token)
  async function describe(acct, email) {
    let pid = null;
    try { const r = await fetch(`${DB_URL}/pidOf/${encodeURIComponent(acct.uid)}.json?auth=${encodeURIComponent(acct.tok)}`, { cache: 'no-store' }); pid = r.ok ? await r.json() : null; } catch (e) { }
    return { uid: acct.uid, pid: typeof pid === 'string' ? pid : '', email: String(email || ''), acct };
  }
  // switch this phone to the other account (after the player said yes): from now on its uid signs every request
  function useOther(other) {
    const a = other.acct;
    st = { tok: a.tok, refresh: a.refresh, uid: a.uid, exp: a.exp, claimed: other.pid || '', area: AREA, google: { email: other.email, sub: 'linked' } };
    DB_AUTH = a.tok; keep();
  }
  // "delete my data": the Firebase account itself goes too (with it the Google link and the e-mail address Google gave)
  async function deleteAccount() {
    if (!on() || !st.uid) return true;
    try {
      if (!(await token())) return false;
      const r = await post(`https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${FIREBASE_KEY}`, { idToken: st.tok });
      if (!r.ok && !/USER_NOT_FOUND/.test(String(r.j?.error?.message || ''))) return false;
    } catch (e) { return false; }
    st = {}; DB_AUTH = ''; keep();
    return true;
  }

  if (st.tok && st.exp > Date.now() + EARLY) DB_AUTH = st.tok;
  return { ready, claimWithCode, uid: () => st.uid || '', owns: pid => !!pid && claimedPid() === pid, on,
    google, useOther, deleteAccount, googleEmail: () => (st.google && st.google.email) || '', linked: () => !!st.google };
})();
dbAuthReady = Auth.ready;

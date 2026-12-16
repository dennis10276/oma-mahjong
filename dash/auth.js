/* Sign-in for the dashboard (database lock, 2026-12). The owner signs in with Google; his account is the
   admin when admins/<uid> = true in the database (set once by hand in the Firebase console). The admin may
   read everything and write settings, hearts on someone's behalf and restore codes; see
   source/firebase/rules.json.

   Uses the Firebase JS SDK from Google's own CDN, only here: the game itself signs in without it
   (js/core/auth.js). Without FIREBASE_KEY (js/rules.js) nothing changes: the dashboard reads without a token. */
const DashAuth = (() => {
  const SDK = 'https://www.gstatic.com/firebasejs/13.5.0';
  let user = null, isAdmin = false, auth = null, sdk = null;
  let settle, ready = new Promise(r => settle = r);
  const box = () => document.getElementById('authBox');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function draw() {
    const el = box(); if (!el) return;
    if (!FIREBASE_KEY) { el.innerHTML = ''; return; }
    if (!user) { el.innerHTML = '<button class="rc-btn" id="authIn">Inloggen met Google</button>'; }
    else if (isAdmin) el.innerHTML = `<small>✓ ${esc(user.email || 'ingelogd')} (beheerder) · <a href="#" id="authOut">uitloggen</a></small>`;
    else el.innerHTML = `<small>${esc(user.email || 'ingelogd')} is nog geen beheerder. Zet in de Firebase-console bij Realtime Database
      <code>admins/${esc(user.uid)}</code> op <code>true</code> en laad de pagina opnieuw. · <a href="#" id="authOut">uitloggen</a></small>`;
    const inBtn = document.getElementById('authIn'), out = document.getElementById('authOut');
    if (inBtn) inBtn.onclick = signIn;
    if (out) out.onclick = e => { e.preventDefault(); sdk.auth.signOut(auth).then(() => location.reload()); };
  }
  async function signIn() {
    try { await sdk.auth.signInWithPopup(auth, new sdk.auth.GoogleAuthProvider()); location.reload(); }
    catch (e) { alert('Inloggen lukte niet: ' + (e && e.code || e)); }
  }
  async function start() {
    if (!FIREBASE_KEY) { draw(); settle(); return; }
    try {
      const [app, a] = await Promise.all([import(`${SDK}/firebase-app.js`), import(`${SDK}/firebase-auth.js`)]);
      sdk = { app, auth: a };
      const fb = app.initializeApp({ apiKey: FIREBASE_KEY, authDomain: 'oma-mahjong.firebaseapp.com', projectId: 'oma-mahjong', databaseURL: DB_URL });
      auth = a.getAuth(fb);
      a.onAuthStateChanged(auth, async u => {
        user = u && !u.isAnonymous ? u : null;
        if (user) {
          dbAuthReady = async () => { try { DB_AUTH = await user.getIdToken(); } catch (e) { } };
          await dbAuthReady();
          try { const r = await fetch(dbUrl(`admins/${user.uid}`), { cache: 'no-store' }); isAdmin = r.ok && (await r.json()) === true; } catch (e) { isAdmin = false; }
        }
        draw(); settle();
      });
    } catch (e) { draw(); settle(); }
    setTimeout(settle, 6000);   // never keep the page waiting on Google
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : start();
  return { ready: () => ready, admin: () => isAdmin, user: () => user };
})();

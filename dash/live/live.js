/* Live dashboard (dash/live/): fetches what stats.js needs and draws it. Admin only.

   Privacy: this page holds no data of its own. Everything comes from the database with the admin's Google sign-in
   (../auth.js, admins/<uid> = true); under the strict rules (source/firebase/rules.json) every node read here is
   admin-only, so a visitor who is not the admin sees only the sign-in button. tests/dash_rules_emulator.js checks that.

   Downloads (the free plan allows 10 GB a month, AGENTS.md "Firebase"): never all of plays/. Per player only the
   newest event (players seen in the last 7 days), the last 24 hours (players seen today) and the last 10 events of the
   newest 40 players who went quiet 1-6 weeks ago (once per visit: did they stop on a wall?). Refreshes every 10
   minutes while the tab is visible, or with the button. ops/ is read per part (back, archive, the website's day counts of
   31 days, its visit trails of today and yesterday, 7 days on request), never whole: the trails grow every day. */
'use strict';

const Live = (() => {
  const REPO = 'dennis10276/oma-mahjong';
  const WORKFLOWS = ['APK', 'AAB', 'Website', 'Functions'];   // the GitHub workflows that build what goes live (names as in source/tools/*.yml)
  const PASS_API = (typeof RULES !== 'undefined' && RULES.circles && RULES.circles.passApi) || 'https://europe-west1-oma-mahjong.cloudfunctions.net/passApi';
  const ABC = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';
  const DAY = 864e5, REFRESH = 10 * 60e3;
  const QUIET_MAX = 45 * DAY, QUIET_N = 40, quietSeen = new Map();   // players who went quiet 1-6 weeks ago: their last events, read once per visit (pid -> { at, evs })
  const LAST_N = 10;   // the newest events per player this week: enough to find their last app or level start (what they have on)
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const timeKey = t => { let k = ''; for (let i = 0; i < 8; i++) { k = ABC[t % 64] + k; t = Math.floor(t / 64); } return k; };
  const pct = x => x === null || x === undefined ? '–' : Math.round(x * 100) + '%';
  const eur = x => '€ ' + x.toFixed(2).replace('.', ',');
  const ago = (t, now = Date.now()) => {
    if (!t) return '–';
    const m = Math.round((now - t) / 60e3);
    return m < 1 ? 'net' : m < 60 ? `${m} min geleden` : m < 48 * 60 ? `${Math.round(m / 60)} uur geleden` : `${Math.round(m / 1440)} dagen geleden`;
  };
  const date = t => t ? new Date(t).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' }) : '–';
  let busy = false, lastLoad = 0;

  // a database read that tells a refusal apart from "empty" (a refusal means: not the admin, or the rules changed)
  async function read(path, query = '') {
    await dbAuthReady();
    const r = await fetch(dbUrl(path, query), { cache: 'no-store' });
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return r.json();
  }
  const soft = (p, q) => read(p, q).catch(e => { refused.push(p); return null; });
  let refused = [];

  async function pool(items, n, fn) {
    const out = {}, q = [...items];
    await Promise.all(Array.from({ length: n }, async () => { while (q.length) { const id = q.shift(); try { out[id] = await fn(id); } catch (e) { } } }));
    return out;
  }

  async function pingPassApi() {
    const s = Date.now();
    try {
      const r = await fetch(PASS_API + '/status', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
      const j = await r.json().catch(() => null);
      return { up: !!(j && j.state === 'unknown'), ms: Date.now() - s };   // /status without a ref answers {state:'unknown'}
    } catch (e) { return { up: false, ms: Date.now() - s }; }
  }
  async function workflowRuns() {
    try {
      const r = await fetch(`https://api.github.com/repos/${REPO}/actions/runs?per_page=50`, { cache: 'no-store' });
      if (!r.ok) return null;
      const runs = (await r.json()).workflow_runs || [];
      const out = {};
      for (const w of runs) if (WORKFLOWS.includes(w.name) && !out[w.name]) out[w.name] = { status: w.status, result: w.conclusion, branch: w.head_branch, t: Date.parse(w.updated_at), url: w.html_url };
      return out;
    } catch (e) { return null; }
  }

  // the website's visit trails: one read per day (today and yesterday; 7 days after "Meer dagen")
  let trailDays = 2;
  async function siteTrails(now) {
    const out = {};
    await Promise.all(Array.from({ length: trailDays }, async (_, i) => {
      const day = LiveStats.amsDay(now - i * DAY), t = await soft('ops/site/trail/' + day);
      if (t) out[day] = t;
    }));
    return out;
  }

  async function load() {
    refused = [];
    const now = Date.now();
    const [liveV, scores, owners, count, circles, invites, reports, blocks, deletions, passOrders, passPending, passCheckout, opsBack, opsArchive, siteDay, siteTrail, sitePlayerIp, passApi, runs] = await Promise.all([
      fetch('../../play/version.json?t=' + now, { cache: 'no-store' }).then(r => r.json()).then(j => j.v).catch(() => ''),
      soft('scores'), soft('owners'), soft('founders/count'), soft('circles'), soft('invites'), soft('reports'), soft('blocks'), soft('deletions'),
      soft('passOrders'), soft('passPending'), soft('passCheckout'), soft('ops/back'), soft('ops/archive'),
      soft('ops/site/day', `orderBy=${encodeURIComponent('"$key"')}&startAt=${encodeURIComponent(JSON.stringify(LiveStats.amsDay(now - 31 * DAY)))}`),
      siteTrails(now),
      soft('ops/site/playerIp'),
      RULES.circles && RULES.circles.pass ? pingPassApi() : Promise.resolve({ up: null }),
      workflowRuns(),
    ]);
    // per player: the newest event (seen this week) and the last 24 hours (seen today)
    const seen = Object.entries(scores || {}).map(([pid, s]) => [pid, Math.max(Number(s && s.t) || 0, Number(s && s.online) || 0)]);
    const week = seen.filter(([, t]) => now - t < 7 * DAY).map(([pid]) => pid);
    const day = seen.filter(([, t]) => now - t < DAY).map(([pid]) => pid);
    const order = encodeURIComponent('"$key"');
    const [lastRaw, recent] = await Promise.all([
      pool(week, 4, pid => read('plays/' + encodeURIComponent(pid), `orderBy=${order}&limitToLast=${LAST_N}`)),
      pool(day, 4, pid => read('plays/' + encodeURIComponent(pid), `orderBy=${order}&startAt=${encodeURIComponent(JSON.stringify(timeKey(now - DAY)))}`)),
    ]);
    // who went quiet one to six weeks ago (the newest 40): only their last few events, to see whether they stopped on a wall
    const quiet = seen.filter(([, t]) => now - t >= 7 * DAY && now - t < QUIET_MAX).sort((a, b) => b[1] - a[1]).slice(0, QUIET_N);
    const ask = quiet.filter(([pid, t]) => !(quietSeen.has(pid) && quietSeen.get(pid).at === t));
    const quietRaw = await pool(ask.map(([pid]) => pid), 4, pid => read('plays/' + encodeURIComponent(pid), `orderBy=${order}&limitToLast=${LAST_N}`));
    const sorted = o => Object.entries(o || {}).sort(([a], [b]) => a < b ? -1 : 1).map(([, e]) => e).filter(e => e && typeof e === 'object');
    for (const [pid, t] of ask) if (pid in quietRaw) quietSeen.set(pid, { at: t, evs: sorted(quietRaw[pid]) });
    // per player the newest event, the newest one that says what they have on (app and level starts carry it), and how their last levels ended
    const last = {}, look = {}, ends = {};
    const levelEnds = evs => evs.filter(e => e.k === 'end' && e.m !== 'd').slice(-LAST_N).map(e => ({ lv: e.lv, z: e.z ? 1 : 0, at: e.at, r: e.r, ck: e.ck ? 1 : 0, t: e.t }));
    for (const pid of week) {
      const evs = sorted({ ...(lastRaw[pid] || {}), ...(recent[pid] || {}) });
      if (evs.length) last[pid] = evs[evs.length - 1];
      const l = [...evs].reverse().find(e => e.bg || e.th);
      if (l) look[pid] = l;
      ends[pid] = levelEnds(evs);
    }
    for (const [pid] of quiet) if (quietSeen.has(pid)) ends[pid] = levelEnds(quietSeen.get(pid).evs);
    const ops = { back: opsBack, archive: opsArchive }, site = { day: siteDay || {}, trail: siteTrail, playerIp: sitePlayerIp || {} };
    return {
      data: { liveV, scores, owners, founders: { count }, circles, invites, reports, blocks, deletions, passOrders, passPending, passCheckout, ops, site, passApi, last, look, recent, ends },
      runs, now,
    };
  }

  // ---------- drawing ----------
  const tile = (label, value, sub = '', tone = '') => `<div class="tile ${tone}"><div class="lbl">${esc(label)}</div><div class="val">${value}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
  const bar = (part, whole, tone = '') => `<div class="bar ${tone}"><span style="width:${whole ? Math.min(100, part / whole * 100).toFixed(1) : 0}%"></span></div>`;
  const devName = { android: 'Android-app', ios: 'iPhone', web: 'Browser', '?': 'onbekend' };
  const stateName = { free: 'gratis', pass: 'Familiepas', trial: 'gratis week', open: 'week nog niet begonnen', sleeping: 'slaapt (pas nodig)' };
  const kindName = { legacy: 'familiekring', founder: 'gratis jaar (eerste 250)', extra: 'extra kring' };

  /* Terugkomen (2.02 part A): drawn from ops/back, which the private hub's nightly job writes (tools/return_stats.js).
     A percentage always has its counts beside it: with a dozen players a percentage alone misleads. */
  const share = (part, whole) => whole ? `${Math.round(part / whole * 100)}% <small>${part} van ${whole}</small>` : '–';
  const dayName = key => new Date(key + 'T12:00:00').toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' }).replace('.', '');
  const routeName = { steep: '⛰️ Steile route', sun: '🌻 Zonnige route', daily: '📅 Dagpuzzel' };
  const C202 = [
    ['best', 'Nieuwe beste poging op een level'], ['loss_exit', 'Andere weg na verlies', { sun: 'zonnig', daily: 'dagpuzzel', back: 'terug' }],
    ['loss_gift', 'Hulp na 5x verlies', { gift: 'cadeau', point: 'aangewezen' }], ['petal', 'Bloemblaadje na verlies'],
    ['streak', 'Reeks-mijlpaal betaald', null, 'dag '], ['welcome', 'Welkomstkaart', { play: 'spelen', daily: 'dagpuzzel', close: 'gesloten' }],
    ['heart_back', 'Hartje terug gestuurd'], ['intro', 'Eerste les', { done: 'af', skip: 'overgeslagen' }], ['home_new', 'Nieuwe knop op home bekeken'],
    ['remind', 'Herinnering', { ask: 'gevraagd', yes: 'ja', no: 'nee', sched: 'gepland', open: 'geopend', off: 'uit' }],
    // families that grow (19 Dec 2026): invite → join → own family; challenges sent → played → joined
    ['invite', 'Uitnodigen geopend'], ['invite_send', 'Uitnodiging verstuurd', { friends: 'vrienden', family: 'familie', kids: 'kinderen', club: 'club', buren: 'buren' }],
    ['seats_invite', 'Tik op lege plekken', { ranking: 'ranglijst', win: 'winscherm' }], ['circle_join', 'Lid geworden van een familie'],
    ['circle_new', 'Familie gestart', { own: 'zelf', invited: 'na uitnodiging' }], ['passon_ask', 'Gevraagd zelf een familie te starten'],
    ['full_own', 'Volle familie: eigen familie gekozen'], ['invite_joined_seen', 'Gehoord dat iemand meedoet'], ['famgoal_chest', 'Weekdoel gehaald (kist)'],
    ['chal_send', 'Uitdaging gemaakt', { new: 'nieuw', back: 'terug' }], ['chal_open', 'Uitdaging geopend', { other: 'ontvanger', own: 'eigen' }],
    ['chal_end', 'Uitdaging gespeeld', { win: 'gehaald', loss: 'niet gehaald', own: 'eigen' }], ['chal_join', 'Na uitdaging naar de familie'], ['chal_news', 'Uitslag gehoord'],
  ];
  function backHTML(B, now) {
    if (!B.known) return `${B.failed ? `<p class="note bad">De nachtelijke telling is mislukt${B.err ? `: ${esc(B.err)}` : ''}.</p>` : ''}
      <p class="muted">Nog geen gegevens. De nachtelijke job in de privé-hub telt dit elke nacht uit de speelgegevens, zodra
      <code>tools/return_stats.js</code> op main staat (met versie 2.02).</p>`;
    const H = B.head, wk = B.cohorts || [];
    const cellHTML = c => c.n ? `${share(c.back, c.n)}${c.open ? ` <span class="pill open">+${c.open} nog bezig</span>` : ''}`
      : c.open ? '<span class="pill open">nog bezig</span>' : '<span class="muted">–</span>';
    const endsRow = (label, e) => `<tr><td>${label}</td><td class="pct">${share(e.win, e.n)}</td><td class="pct">${share(e.loss, e.n)}</td><td class="pct">${share(e.restart, e.n)}</td><td class="num">${e.n}</td></tr>`;
    const routeRows = ['steep', 'sun', 'daily'].map(k => { const a = B.routes.d7, b = B.routes.d30, n7 = a.steep + a.sun + a.daily, n30 = b.steep + b.sun + b.daily;
      return `<tr><td>${routeName[k]}</td><td class="pct">${share(a[k], n7)}</td><td class="pct">${share(b[k], n30)}</td></tr>`; }).join('');
    const HELP = ['use', 'buy', 'free', 'gift', 'point'];
    const helpRows = (B.helpers || []).map(h => { const any = ['peek', 'undo'].some(k => HELP.some(f => h[k][f]));
      return `<tr class="${any ? '' : 'quiet'}"><td>${dayName(h.wk)}</td>${['peek', 'undo'].map(k => HELP.map((f, i) => `<td class="num${i ? '' : ' sep'}">${h[k][f]}</td>`).join('')).join('')}</tr>`; }).join('');
    const byHTML = (c, names, pre = '') => c.by && Object.keys(c.by).length ? `<span class="by">${Object.entries(c.by).map(([k, n]) => `${esc(pre + ((names && names[k]) || k))} ${n}`).join(' · ')}</span>` : '';
    const c202Rows = C202.map(([k, label, names, pre]) => { const a = B.c202.d7[k] || { n: 0 }, b = B.c202.d30[k] || { n: 0 };
      return `<tr class="${b.n ? '' : 'quiet'}"><td>${label}</td><td class="num">${a.n}</td><td class="num">${b.n}</td><td>${byHTML(b, names, pre)}</td></tr>`; }).join('');
    return `${B.failed ? `<p class="note bad">De telling van afgelopen nacht is mislukt${B.err ? ` (${esc(B.err)})` : ''}. Dit zijn de cijfers van de nacht ervoor.</p>` : ''}
      <div class="tiles">
        ${tile('De volgende dag terug', share(H.d1.back, H.d1.n), 'spelers die op dag 1 weer kwamen')}
        ${tile('Binnen een week terug', share(H.wk.back, H.wk.n), 'op dag 1 tot en met 7')}
        ${tile('Bezoeken die eindigen met winst', share(H.win.win, H.win.n), 'laatste 30 dagen')}
        ${tile('Spelers geteld', B.players, `telling van ${ago(B.t, now)}`, B.late ? 'warn' : '')}
      </div>
      <p class="fine">Ter vergelijking: dag 1 net boven 30% hoort bij het beste kwart van de mobiele spellen, dag 7 ligt meestal rond 6 à 7% (GameAnalytics 2026).</p>
      <div class="cols"><div>
        <h3>Per startweek</h3>
        <table><tr><th>Startweek</th><th class="num">Spelers</th><th>Dag 1</th><th>Dag 2-7</th><th>Dag 8-30</th></tr>
          ${wk.map(c => `<tr><td>${dayName(c.wk)}</td><td class="num">${c.n}</td><td class="pct">${cellHTML(c.d1)}</td><td class="pct">${cellHTML(c.d7)}</td><td class="pct">${cellHTML(c.d30)}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Nog geen spelers</td></tr>'}</table>
        <p class="fine">Terug = de app geopend of een level gespeeld op die dagen. Nog bezig = die dagen zijn nog niet allemaal voorbij; zo iemand telt pas daarna mee.</p>
        <h3>Hoe een bezoek eindigt</h3>
        <table><tr><th></th><th>Winst</th><th>Verlies</th><th>Opnieuw begonnen</th><th class="num">Bezoeken</th></tr>${endsRow('Laatste 7 dagen', B.ends.d7)}${endsRow('Laatste 30 dagen', B.ends.d30)}</table>
        ${B.ends.per.length ? `<div class="scroll"><table><tr><th>Speler</th><th>Met winst (7 dagen)</th><th>Met winst (30 dagen)</th></tr>${B.ends.per.map(p => `<tr><td>${esc(p.name)}</td><td class="pct">${share(p.d7.win, p.d7.n)}</td><td class="pct">${share(p.d30.win, p.d30.n)}</td></tr>`).join('')}</table></div>` : ''}
        <p class="fine">Een bezoek = pogingen van één speler met minder dan 30 minuten ertussen.</p>
        <h3>Dagen zonder winst</h3>
        <p>${B.dry.d7} in de laatste 7 dagen, ${B.dry.d30} in 30 dagen <span class="muted">(3 of meer pogingen op een dag en niets gewonnen)</span></p>
        ${B.dry.list.length ? `<div class="scroll"><table><tr><th>Speler</th><th>Dag</th><th class="num">Pogingen</th></tr>${B.dry.list.map(r => `<tr><td>${esc(r.name)}</td><td>${dayName(r.day)}</td><td class="num">${r.tries}</td></tr>`).join('')}</table></div>` : ''}
      </div><div>
        <h3>Wat ze spelen</h3>
        <table><tr><th>Pogingen op</th><th>7 dagen</th><th>30 dagen</th></tr>${routeRows}</table>
        <h3>Dagpuzzel gewonnen per dag</h3>
        ${B.daily.length ? `<table>${B.daily.slice(0, 14).map(x => `<tr><td>${dayName(x.day)}</td><td class="num">${x.wins}× </td><td class="muted">${x.players} speler(s)</td><td class="w">${bar(x.wins, Math.max(...B.daily.map(y => y.wins)), 'good')}</td></tr>`).join('')}</table>` : '<p class="muted">Niemand won de dagpuzzel in de laatste 30 dagen.</p>'}
        <h3>Dagpuzzel-reeks nu</h3>
        ${B.streaks.length ? `<p>${B.streaks.map(s => `${esc(s.name)} <span class="pill">🔥 ${s.n}</span>`).join(' &nbsp; ')}</p>` : '<p class="muted">Niemand heeft nu een reeks.</p>'}
        <p class="fine">Een dag telt als de puzzel van die dag op de dag zelf of tot 2 dagen later gewonnen is (de 2.02-regel).</p>
        <h3>Nieuw in 2.02</h3>
        <table><tr><th>Teller</th><th class="num">7 dagen</th><th class="num">30 dagen</th><th></th></tr>${c202Rows}</table>
        <p class="fine">Blijven 0 tot versie 2.02 bij de spelers is.</p>
      </div></div>
      <h3>Hulp per week</h3>
      <table class="help"><tr><th rowspan="2">Week van</th><th colspan="5" class="sep">👁️ Spieken</th><th colspan="5" class="sep">↩️ Terug</th></tr>
        <tr>${['peek', 'undo'].map(() => ['gebruikt', 'gekocht', 'gratis (week)', 'cadeau na verlies', 'aangewezen na verlies'].map((x, i) => `<th class="num${i ? '' : ' sep'}">${x}</th>`).join('')).join('')}</tr>${helpRows}</table>`;
  }

  /* Website (the owner, 17 Dec 2026: "who did what on my site"): counts and anonymous visit trails from ops/site.
     Names for what the site sends (website assets/site.js; functions/lib/site.js). */
  const pageName = { home: 'Home', invite: 'Uitnodiging', pass: 'Familiepas', passDone: 'Na betalen', adfree: 'Reclamevrij', adfreeDone: 'Reclamevrij klaar',
    help: 'Hulp', privacy: 'Privacy', terms: 'Voorwaarden', delete: 'Gegevens wissen', contact: 'Contact', notfound: 'Niet gevonden (404)' };
  const clickName = { play: 'Speel gratis', 'family-new': 'Speel met je familie', 'family-code': 'Code invullen', 'family-open': 'Mijn families',
    'route-sunny': 'Zonnige route', 'route-steep': 'Steile route', 'pass-to-game': 'Naar het spel (na betalen)', 'android-app': 'Open in de Android-app',
    apk: 'Android-app downloaden', store: 'Naar de store', mail: 'E-mail', phone: 'Telefoon', 'lang-en': 'Naar Engels', 'lang-nl': 'Naar Nederlands', gallery: 'Plaatjes bekeken' };
  const eventName = { newplayer: 'Nieuwe speler', 'pass-code': 'Familiecode gevonden', 'pass-code-no': 'Code: geen pas mogelijk', 'pass-checkout': 'Betalen gestart',
    'pass-mollie': 'Naar Mollie', paid: 'Betaald', 'pay-failed': 'Betaling mislukt', 'solo-checkout': 'Reclamevrij: betalen gestart' };
  const srcName = { direct: 'Direct (link of getypt)', facebook: 'Facebook', instagram: 'Instagram', whatsapp: 'WhatsApp', gmail: 'Gmail', google: 'Google',
    bing: 'Bing', duckduckgo: 'DuckDuckGo', x: 'X (Twitter)', tiktok: 'TikTok', pinterest: 'Pinterest', reddit: 'Reddit', linkedin: 'LinkedIn', github: 'Oude adres (GitHub)', play: 'Google Play' };
  const siteDev = { ios: '📱 iPhone/iPad', android: '🤖 Android', desktop: '💻 Computer' };
  const nameOf = (map, k) => esc(map[k] || String(k).replace(/_/g, '.'));
  const stepIcon = s => s.k === 'v' ? '📄' : s.k === 'e' ? (s.w === 'newplayer' ? '🎉' : s.w === 'paid' ? '💶' : '🧾') : /^(play|route-|android-app|pass-to-game)/.test(s.w) ? '▶️' : /^family-/.test(s.w) ? '👪' : s.w === 'apk' || s.w === 'store' ? '⬇️' : '👆';
  const stepText = s => s.k === 'v' ? nameOf(pageName, s.w) : s.k === 'e' ? nameOf(eventName, s.w) : (s.x ? `“${esc(s.x)}”` : nameOf(clickName, s.w));
  const funnel = rows => { const top = rows[0][1] || 0;
    return `<table class="funnel">${rows.map(([label, n], i) => `<tr><td>${label}</td><td class="num">${n}</td><td class="pct">${i && top ? `<small>${Math.round(n / top * 100)}%</small>` : ''}</td><td class="w">${bar(n, top, i === rows.length - 1 ? 'good' : '')}</td></tr>`).join('')}</table>`; };
  const listRows = (pairs, map, total) => pairs.slice(0, 8).map(([k, n]) => `<tr><td>${nameOf(map, k)}</td><td class="num">${n}</td><td class="w">${bar(n, total)}</td></tr>`).join('') || '<tr><td class="muted">Nog niets</td></tr>';

  // local admin-only IP labels and cached IP org/cloud lookup (stored only in this browser's localStorage, never written to Firebase)
  const IP_KEY = 'oj.dash.ipLabels';
  const IP_INFO_KEY = 'oj.dash.ipInfo';
  const IP_INFO_TTL = 14 * DAY;
  const CLOUD_ASN = new Set([16509, 14618, 15169, 396982, 8075, 14061, 24940, 16276, 63949, 20473, 36007, 31898, 45102, 37963, 132203, 45090, 136907, 12876, 51167, 141995, 60781, 16265, 28753, 9009, 212238, 202053, 47583, 398705, 398324]);
  const CLOUD_RE = /\b(amazon|aws|google cloud|google llc|microsoft azure|microsoft corporation|digitalocean|hetzner|ovh|linode|vultr|choopa|kamatera|cloud web manage|contabo|alibaba|aliyun|tencent|oracle cloud|oracle corporation|scaleway|upcloud|leaseweb|m247|datacamp|equinix|hosting|datacenter|data center|colocation|vps|serverius|worldstream|nforce|frantech|buyvm|clouvider|hostinger|godaddy|namecheap|ionos|strato|rackspace|softlayer|ibm cloud|heroku|fly\.io|render|railway|huawei cloud|bytedance|censys|shodan|netcraft|semrush|ahrefs|mj12|petalbot|barkrowler|dataforseo|bright data|oxylabs|smartproxy)\b/i;
  const NON_PUBLIC_IP = /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|192\.0\.2\.|198\.51\.100\.|203\.0\.113\.|::1$|fc|fd|fe80)/i;
  const isPublicIp = ip => !!ip && !NON_PUBLIC_IP.test(ip) && !/\.0$/.test(ip);
  const ccFlag = cc => /^[A-Z]{2}$/.test(cc || '') ? String.fromCodePoint(...[...cc].map(c => 0x1F1E6 + c.charCodeAt(0) - 65)) : '';
  let siteMoreOpen = false;
  let visitFilter = 'all', visitQuery = '', showHidden = false, ipBoxOpen = false, editingIp = '';
  const ipInflight = new Set();
  const getIpLabels = () => { try { const o = JSON.parse(localStorage.getItem(IP_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } };
  const saveIpLabels = o => { try { localStorage.setItem(IP_KEY, JSON.stringify(o)); } catch (e) { } };
  const getIpInfo = () => { try { const o = JSON.parse(localStorage.getItem(IP_INFO_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } };
  const saveIpInfo = o => {
    try {
      const entries = Object.entries(o).sort(([, a], [, b]) => (b.t || 0) - (a.t || 0)).slice(0, 400);
      localStorage.setItem(IP_INFO_KEY, JSON.stringify(Object.fromEntries(entries)));
    } catch (e) { }
  };
  const isCloudInfo = info => !!(info && (CLOUD_ASN.has(Number(info.asn)) || CLOUD_RE.test(`${info.org || ''} ${info.isp || ''}`)));

  function ownSetOf(W, labels) {
    const ips = new Set(), pids = new Set();
    for (const [ip, l] of Object.entries(labels)) if (l && l.own) ips.add(ip);
    for (const v of W.visits) {
      if (v.own && v.ip) ips.add(v.ip);
      if (v.own && v.pid) pids.add(v.pid);
    }
    return { ips, pids };
  }
  function visitKind(v, labels, ipInfo, own) {
    const lbl = v.ip ? labels[v.ip] : null;
    if (v.own || (lbl && lbl.own)) return 'own';
    if (v.pid && own.pids.has(v.pid) && (v.matchBy === 'site' || (v.matchBy === 'ip' && v.players && v.players.length && v.players.every(p => own.pids.has(p.pid))))) return 'own';
    if (v.ip && own.ips.has(v.ip) && !v.matchBy && !(lbl && !lbl.own)) return 'own';
    if (lbl && lbl.bot) return 'bot';
    const info = v.ip ? ipInfo[v.ip] : null;
    if (!v.matchBy && !v.game && !v.newp && !v.paid && !(lbl && !lbl.bot) && info && (info.bot || isCloudInfo(info))) return 'bot';
    return 'real';
  }
  function isKnownVisit(v, labels, ipInfo, own) {
    if (visitKind(v, labels, ipInfo, own) !== 'real') return false;
    return !!(v.matchBy || (v.ip && labels[v.ip] && !labels[v.ip].own && !labels[v.ip].bot));
  }
  function visitorCell(v, labels, ipInfo, own) {
    const lbl = v.ip ? labels[v.ip] : null;
    const info = v.ip ? ipInfo[v.ip] : null;
    const kind = visitKind(v, labels, ipInfo, own);
    const gMark = v.g ? ' <span class="pill g" title="Speler heeft Google gekoppeld">G</span>' : '';
    let badge = '';
    if (kind === 'own') {
      badge = `<span class="pill own" title="Jouw eigen bezoek (standaard verborgen)">🏠 ${lbl && lbl.label ? esc(lbl.label) : 'Jij'}${v.matchBy === 'site' ? ` · ${esc(v.playerName)}` : ''}</span>${gMark}`;
    } else if (kind === 'bot') {
      const botOrg = (lbl && lbl.label) || (info && (info.isp || info.org)) || 'Cloudbot';
      badge = `<span class="pill bot" title="Cloudbot / datacenter (standaard verborgen)">🤖 ${esc(botOrg)}</span>`;
    } else if (v.matchBy === 'site') {
      badge = `<a class="pill good" href="../#${encodeURIComponent(v.pid)}" title="Bekende speler op deze browser">👤 ${esc(v.playerName)}${v.playerLevel ? ` <small>lv ${v.playerLevel}</small>` : ''}</a>${gMark}`;
    } else if (v.matchBy === 'ip') {
      const list = (v.players && v.players.length) ? v.players : [{ pid: v.pid, name: v.playerName, level: v.playerLevel }];
      const viaApp = list.some(p => p.app);
      badge = list.map(p => `<a class="pill good" href="../#${encodeURIComponent(p.pid)}" title="${p.app ? 'Speelt het spel op hetzelfde netwerk (zelfde IP-adres)' : 'Gekoppeld via IP-adres'}">👤 ${esc(p.name)}</a>`).join(' ') + ` <small class="muted">${viaApp ? 'via IP · speelt op dit netwerk' : 'via IP'}</small>`;
    } else if (v.matchBy === 'known') {
      badge = '<span class="pill good" title="Had al een spelers-ID op dit apparaat">👤 Bekende speler</span>';
    } else if (v.matchBy === 'guess') {
      badge = `<a class="pill guess" href="../#${encodeURIComponent(v.pid)}" title="Vermoedelijk: zelfde apparaat op hetzelfde moment actief in het spel">~ ${esc(v.playerName)}?</a>`;
    } else if (lbl) {
      badge = `<span class="pill good">🏷️ ${esc(lbl.label)}</span>`;
    } else {
      badge = '<span class="muted">Onbekend</span>';
    }
    const extraLbl = (lbl && !lbl.own && !lbl.bot && v.matchBy) ? ` <small class="muted">(${esc(lbl.label)})</small>` : '';
    const geo = (info && !v.matchBy && kind === 'real')
      ? `<br><span class="ip-geo">${[ccFlag(info.cc), info.city, info.isp || info.org].filter(Boolean).map(esc).join(' · ')}</span>` : '';
    const quickBot = (v.ip && kind === 'real' && !v.matchBy && !lbl)
      ? ` <button type="button" class="tag-btn" data-hide-bot="${esc(v.ip)}" title="Verberg als bot">🤖</button>` : '';
    const ipLine = v.ip
      ? `<br><a class="ip-link" href="https://ipinfo.io/${encodeURIComponent(v.ip)}" target="_blank" rel="noopener noreferrer" title="Bekijk IP-adres op ipinfo.io"><code class="ip">${esc(v.ip)}</code></a>${v.ipCount > 1 ? ` <span class="pill" title="Zelfde IP ${v.ipCount}× gezien in deze periode">🔁 ${v.ipCount}×</span>` : ''}${extraLbl} <button type="button" class="tag-btn" data-tag-ip="${esc(v.ip)}" title="IP-adres een naam geven">🏷️</button>${quickBot}${geo}`
      : '';
    return badge + ipLine;
  }
  function filteredVisits(W, labels, ipInfo, ownIps) {
    const q = visitQuery.trim().toLowerCase();
    return W.visits.filter(v => {
      const kind = visitKind(v, labels, ipInfo, ownIps);
      if (!showHidden && kind !== 'real') return false;
      const lbl = v.ip ? labels[v.ip] : null;
      const info = v.ip ? ipInfo[v.ip] : null;
      if (visitFilter === 'known' && !isKnownVisit(v, labels, ipInfo, ownIps)) return false;
      if (visitFilter === 'unknown' && (isKnownVisit(v, labels, ipInfo, ownIps) || kind !== 'real')) return false;
      if (visitFilter === 'newp' && !v.newp) return false;
      if (visitFilter === 'game' && !v.game) return false;
      if (q) {
        const hay = [v.ip, v.playerName, lbl && lbl.label, info && info.city, info && info.org, info && info.isp, info && info.cc, v.src, srcName[v.src], v.dev, v.lang, ...v.steps.map(s => `${s.w} ${s.x} ${stepText(s)}`)].filter(Boolean).join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }
  function ipBoxHTML(labels) {
    if (!ipBoxOpen) return '';
    const cur = editingIp ? (labels[editingIp] || { label: '', own: false, bot: false }) : { label: '', own: false, bot: false };
    const items = Object.entries(labels).sort(([a], [b]) => a.localeCompare(b));
    return `<div class="ip-box">
      <form id="ipLabelForm">
        <input type="text" name="ip" placeholder="IP-adres (bijv. 84.104.x.x)" value="${esc(editingIp)}" required>
        <input type="text" name="label" placeholder="Naam (bijv. Dennis, Oma)" value="${esc(cur.label)}" required>
        <label><input type="checkbox" name="own"${cur.own ? ' checked' : ''}> Eigen IP (verbergen)</label>
        <label><input type="checkbox" name="bot"${cur.bot ? ' checked' : ''}> 🤖 Bot (verbergen)</label>
        <button type="submit" class="btn">Opslaan</button>
        <button type="button" class="btn" id="closeIpBox">Sluiten</button>
      </form>
      ${items.length ? `<div class="ip-list">${items.map(([ip, l]) => `<span class="ip-item">${l.own ? '🏠' : l.bot ? '🤖' : '🏷️'} <b>${esc(l.label)}</b> <code class="ip">${esc(ip)}</code> <button type="button" data-del-ip="${esc(ip)}" title="Verwijderen">✕</button></span>`).join('')}</div>` : '<p class="fine">Labels worden alleen lokaal in jouw eigen browser bewaard (niet in de database).</p>'}
    </div>`;
  }
  function trailsHTML(W, now, labels, ipInfo, ownIps) {
    const list = filteredVisits(W, labels, ipInfo, ownIps);
    const trail = v => {
      const kind = visitKind(v, labels, ipInfo, ownIps);
      return `<tr${kind !== 'real' ? ' class="hidden-row"' : ''}><td class="when">${v.day === LiveStats.amsDay(now) ? '' : `${dayName(v.day)} `}${new Date(v.t).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' })}</td>
      <td class="who">${visitorCell(v, labels, ipInfo, ownIps)}</td>
      <td class="dev">${siteDev[v.dev] || esc(v.dev)}<br><small class="muted">${v.lang.toUpperCase()} · ${nameOf(srcName, v.src)}</small></td>
      <td class="steps">${v.steps.map(s => `<span class="step ${s.k}${s.w === 'newplayer' || s.w === 'paid' ? ' win' : ''}">${stepIcon(s)} ${stepText(s)}${s.min ? ` <small>${s.min} min</small>` : ''}</span>`).join('<span class="arrow">→</span>')}</td></tr>`;
    };
    return list.length
      ? `<div class="scroll"><table class="trails"><tr><th>Tijd</th><th>Bezoeker</th><th>Toestel &amp; bron</th><th>Stappen</th></tr>${list.slice(0, 150).map(trail).join('')}</table></div>`
      : '<p class="muted">Geen bezoeken voor dit filter.</p>';
  }
  function siteHTML(W, now) {
    if (!W.known) return `<p class="muted">Nog geen bezoeken geteld. De site telt zodra de teller (Cloud Function <code>siteHit</code>) en de nieuwe
      site live staan. Geen cookies: elk bezoek krijgt een willekeurig nummer dat alleen in dat tabblad bestaat.</p>`;
    const T = W.today, A = W.d7, M = W.d30, labels = getIpLabels(), ipInfo = getIpInfo(), ownIps = ownSetOf(W, labels);
    const maxDay = Math.max(1, ...W.perDay.map(x => x.visits));
    const realVisits = W.visits.filter(v => visitKind(v, labels, ipInfo, ownIps) === 'real');
    const ownHidden = W.visits.filter(v => visitKind(v, labels, ipInfo, ownIps) === 'own').length;
    const botHidden = W.visits.filter(v => visitKind(v, labels, ipInfo, ownIps) === 'bot').length;
    const hiddenTotal = ownHidden + botHidden;
    const knownAll = realVisits.filter(v => isKnownVisit(v, labels, ipInfo, ownIps)).length;
    const unknownAll = realVisits.length - knownAll;
    const newpAll = realVisits.filter(v => v.newp).length;
    const gameAll = realVisits.filter(v => v.game).length;
    const labelCount = Object.keys(labels).length;
    const realUniqueIps = new Set(realVisits.map(v => v.ip).filter(Boolean)).size;
    const realLinked = realVisits.filter(v => v.matchBy === 'site' || v.matchBy === 'ip' || v.matchBy === 'known').length;
    const knownSub = W.hasIp
      ? `${realLinked} gekoppeld · ${realUniqueIps} unieke IP's`
      : (W.guessVisits ? `${W.guessVisits} vermoedelijk (tijd+apparaat)` : 'wacht op site-koppeling');
    const hiddenParts = [ownHidden ? `${ownHidden}× jij` : '', botHidden ? `${botHidden}× cloudbot` : ''].filter(Boolean).join(', ');
    const hiddenNote = hiddenTotal ? ` · ${hiddenTotal} verborgen (${hiddenParts})` : '';
    const chip = (id, text) => `<button type="button" class="chip-btn${visitFilter === id ? ' on' : ''}" data-vf="${id}">${text}</button>`;
    const footnote = W.hasIp
      ? 'Jouw eigen bezoeken (omajong.nl/?ik=beheer, jouw spelers-ID of Eigen IP) en cloudbots (zoals AWS, Kamatera, DigitalOcean) worden standaard verborgen. Klik op een IP om het te bekijken, 🏷️ om het een naam te geven of 🤖 om het als bot te verbergen. G = speler heeft Google gekoppeld. Bezoeken blijven 30 dagen, de dagtotalen blijven.'
      : 'IP-adressen en directe spelerskoppeling verschijnen hier vanzelf zodra de site-teller (<code>siteHit</code>) en omajong.nl zijn bijgewerkt. Tot die tijd toont <code>~ Naam?</code> vermoedelijke matches op basis van apparaat en tijdstip. Bezoeken blijven 30 dagen, de dagtotalen blijven.';
    // the owner, 17 Dec 2026: "website card can go down and be smaller. Wie deed wat is the interesting part": one line
    // of numbers, then who did what; the tables fold away under "Meer cijfers"
    const kpi = (label, n, sub) => `<span class="kpi"><b>${n}</b> ${label}${sub ? ` <small class="muted">${sub}</small>` : ''}</span>`;
    return `<div class="kpis">
        ${kpi('bezoeken vandaag', T.visits, `${A.visits} in 7 d · ${M.visits} in 30 d`)}
        ${kpi('naar het spel', share(A.game, A.visits), '7 d')}
        ${kpi('nieuwe spelers', A.newp, '7 d')}
        ${kpi('app gedownload', A.install, '7 d')}
        ${kpi('Familiepas betaald', A.pass.paid, '7 d')}
        ${kpi('bekende spelers', knownAll, knownSub)}
      </div>
      <h3 class="first">Wie deed wat <span class="muted">(${realVisits.length} bezoeken, ${trailDays === 2 ? 'vandaag en gisteren' : `laatste ${trailDays} dagen`}${hiddenNote})</span></h3>
      ${W.visits.length ? `<div class="visit-bar">
        ${chip('all', `Alle (${realVisits.length})`)}
        ${chip('known', `Bekend (${knownAll})`)}
        ${chip('unknown', `Onbekend (${unknownAll})`)}
        ${chip('newp', `Nieuwe speler (${newpAll})`)}
        ${chip('game', `Naar spel (${gameAll})`)}
        <input type="search" class="visit-search" id="visitSearch" placeholder="Zoek op IP, speler, plaats, bron…" value="${esc(visitQuery)}">
        ${hiddenTotal ? `<button type="button" class="chip-btn${showHidden ? ' on' : ''}" id="toggleHidden">${showHidden ? `Verberg eigen &amp; bots (${hiddenTotal})` : `Toon verborgen (${hiddenTotal})`}</button>` : ''}
        <button type="button" class="chip-btn${ipBoxOpen ? ' on' : ''}" id="toggleIpBox">🏷️ IP-labels${labelCount ? ` (${labelCount})` : ''}</button>
      </div>
      <div id="siteIpBox">${ipBoxHTML(labels)}</div>
      <div id="siteTrails">${trailsHTML(W, now, labels, ipInfo, ownIps)}</div>` : '<p class="muted">Nog geen bezoeken in deze dagen.</p>'}
      <p class="fine">${footnote}
      ${trailDays < 7 ? ' <button class="btn" id="moreTrails">Meer dagen (7)</button>' : ''}</p>
      <details class="site-more" id="siteMore"${siteMoreOpen ? ' open' : ''}><summary>Meer cijfers: per dag, bronnen, knoppen, Familiepas</summary>
      <div class="cols"><div>
        <h3>Per dag</h3>
        <table><tr><th>Dag</th><th class="num">Bezoeken</th><th></th><th class="num">Naar spel</th><th class="num">Nieuwe spelers</th></tr>
          ${W.perDay.slice().reverse().map(x => `<tr class="${x.visits ? '' : 'quiet'}"><td class="nowrap">${dayName(x.day)}</td><td class="num">${x.visits}</td><td class="w">${bar(x.visits, maxDay)}</td><td class="num">${x.game}</td><td class="num">${x.newp}</td></tr>`).join('')}</table>
        <h3>Van bezoek tot speler (30 dagen)</h3>
        ${funnel([['Bezoeken', M.visits], ['Tikten op een speelknop', M.game], ['Werden nieuwe speler', M.newp]])}
        <p class="fine">Nieuwe speler telt alleen als het spel in hetzelfde tabblad begon (browser en iPhone). Wie de Android-app downloadt en daar begint, zie je bij Android-app gedownload.</p>
        <h3>Familiepas (30 dagen)</h3>
        ${funnel([['Op de Familiepas-pagina', M.pass.page], ['Familiecode gevonden', M.pass.code], ['Betalen gestart', M.pass.checkout], ['Naar Mollie', M.pass.mollie], ['Betaald', M.pass.paid]])}
      </div><div>
        <h3>Waar ze vandaan komen (30 dagen)</h3><table>${listRows(W.src, srcName, M.visits)}</table>
        <h3>Op welke knop (30 dagen)</h3><table>${listRows(W.clicks, clickName, Math.max(1, ...W.clicks.map(x => x[1])))}</table>
        <h3>Pagina's (30 dagen, bekeken)</h3><table>${listRows(W.pages, pageName, Math.max(1, ...W.pages.map(x => x[1])))}</table>
        <h3>Toestel en taal (30 dagen)</h3><table>${W.dev.map(([k, n]) => `<tr><td>${siteDev[k] || esc(k)}</td><td class="num">${n}</td><td class="w">${bar(n, M.visits)}</td></tr>`).join('')}
          ${W.lang.map(([k, n]) => `<tr><td>${k === 'en' ? '🇬🇧 Engels' : '🇳🇱 Nederlands'}</td><td class="num">${n}</td><td class="w">${bar(n, M.visits)}</td></tr>`).join('')}</table>
      </div></div>
      </details>`;
  }
  async function resolveUnknownIps(W, now, onUpdate) {
    if (!W.hasIp || window.__noIpLookup) return;
    const labels = getIpLabels(), cache = getIpInfo(), own = ownSetOf(W, labels);
    const todo = [];
    for (const v of W.visits) {
      if (!v.ip || !isPublicIp(v.ip) || v.matchBy || v.own || own.ips.has(v.ip) || labels[v.ip]) continue;
      const c = cache[v.ip];
      if ((c && now - (c.t || 0) < IP_INFO_TTL) || ipInflight.has(v.ip) || todo.includes(v.ip)) continue;
      todo.push(v.ip);
      if (todo.length >= 15) break;
    }
    if (!todo.length) return;
    todo.forEach(ip => ipInflight.add(ip));
    let changed = false;
    try {
      await pool(todo, 3, async ip => {
        try {
          const r = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
          if (!r.ok) return;
          const j = await r.json();
          if (!j || j.success !== true) return;
          const conn = j.connection || {};
          const entry = { cc: String(j.country_code || ''), city: String(j.city || ''), org: String(conn.org || ''), isp: String(conn.isp || ''), asn: Number(conn.asn) || 0, t: Date.now() };
          entry.bot = isCloudInfo(entry);
          cache[ip] = entry;
          changed = true;
        } catch (e) { }
      });
    } finally {
      todo.forEach(ip => ipInflight.delete(ip));
    }
    if (changed) { saveIpInfo(cache); onUpdate(); }
  }
  function bindSiteUI(W, now) {
    const root = $('site');
    if (!root || !W.known) return;
    const rerender = () => { $('site').innerHTML = siteHTML(W, now); bindSiteUI(W, now); };
    const more = $('moreTrails'); if (more) more.onclick = () => { trailDays = 7; refresh(); };
    const det = $('siteMore'); if (det) det.ontoggle = () => { siteMoreOpen = det.open; };
    root.querySelectorAll('[data-vf]').forEach(b => { b.onclick = () => { visitFilter = b.dataset.vf; rerender(); }; });
    const search = $('visitSearch');
    if (search) search.oninput = () => {
      visitQuery = search.value;
      const box = $('siteTrails');
      if (box) { const labels = getIpLabels(); box.innerHTML = trailsHTML(W, now, labels, getIpInfo(), ownSetOf(W, labels)); bindRowBtns(); }
    };
    const hidBtn = $('toggleHidden'); if (hidBtn) hidBtn.onclick = () => { showHidden = !showHidden; if (showHidden) visitFilter = 'all'; rerender(); };
    const ipBtn = $('toggleIpBox'); if (ipBtn) ipBtn.onclick = () => { ipBoxOpen = !ipBoxOpen; if (!ipBoxOpen) editingIp = ''; rerender(); };
    const closeIp = $('closeIpBox'); if (closeIp) closeIp.onclick = () => { ipBoxOpen = false; editingIp = ''; rerender(); };
    const form = $('ipLabelForm');
    if (form) form.onsubmit = e => {
      e.preventDefault();
      const ip = form.elements.ip.value.trim(), label = form.elements.label.value.trim(), own = !!form.elements.own.checked, bot = !!form.elements.bot.checked;
      if (!ip || !label) return;
      const labels = getIpLabels();
      labels[ip] = { label, own, bot };
      saveIpLabels(labels);
      editingIp = '';
      rerender();
    };
    root.querySelectorAll('[data-del-ip]').forEach(b => {
      b.onclick = () => { const labels = getIpLabels(); delete labels[b.dataset.delIp]; saveIpLabels(labels); rerender(); };
    });
    const bindRowBtns = () => {
      root.querySelectorAll('[data-tag-ip]').forEach(b => {
        b.onclick = () => { editingIp = b.dataset.tagIp; ipBoxOpen = true; rerender(); };
      });
      root.querySelectorAll('[data-hide-bot]').forEach(b => {
        b.onclick = () => {
          const ip = b.dataset.hideBot, info = getIpInfo()[ip], labels = getIpLabels();
          labels[ip] = { label: (info && (info.isp || info.org)) || 'Bot', own: false, bot: true };
          saveIpLabels(labels);
          rerender();
        };
      });
    };
    bindRowBtns();
    resolveUnknownIps(W, now, () => {
      const active = document.activeElement;
      if (active && root.contains(active) && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) return;
      rerender();
    });
  }

  function draw({ data, runs, now }) {
    const S = LiveStats.summarize(data, now), P = S.players, A = S.app, C = S.circles, M = S.payments, K = S.care, R = S.archive;
    $('stamp').textContent = 'Bijgewerkt ' + new Date(now).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
    const warn = refused.length ? `<p class="note bad">Niet gelezen (geen toegang): ${refused.map(esc).join(', ')}. Ben je als beheerder ingelogd?</p>` : '';
    $('todo').innerHTML = warn + (S.todo.length ? `<ul class="todo">${S.todo.map(([lv, txt]) => `<li class="${lv}">${esc(txt)}</li>`).join('')}</ul>` : '<p class="ok">Niets dat nu aandacht nodig heeft.</p>');

    $('back').innerHTML = backHTML(S.back, now);
    $('site').innerHTML = siteHTML(S.site, now);
    bindSiteUI(S.site, now);

    // the live app
    const runRows = WORKFLOWS.map(n => { const w = runs && runs[n]; if (!w) return `<tr><td>${n}</td><td colspan="3" class="muted">–</td></tr>`;
      const tone = w.status !== 'completed' ? 'warn' : w.result === 'success' ? 'good' : 'bad';
      const txt = w.status !== 'completed' ? 'bezig' : w.result === 'success' ? 'gelukt' : esc(w.result || '?');
      return `<tr><td>${n}</td><td><span class="pill ${tone}">${txt}</span></td><td>${esc(w.branch)}</td><td><a href="${esc(w.url)}" target="_blank" rel="noopener">${ago(w.t, now)}</a></td></tr>`; }).join('');
    $('app').innerHTML = `<div class="tiles">
        ${tile('Live versie', esc(A.live || '?'), 'website en update voor de app')}
        ${tile('Op de nieuwste versie', pct(A.share), `${A.current} van ${A.n} spelers van deze week`, A.share !== null && A.share < 0.8 ? 'warn' : '')}
        ${tile('Starts (24 uur)', A.day.opens, `${A.day.ends} levels gespeeld`)}
        ${tile('Fouten (24 uur)', A.day.errors, A.day.passErrors ? `${A.day.passErrors} bij de Familiepas` : 'uit de app', A.day.errors ? 'warn' : '')}
      </div>
      <div class="cols">
        <div><h3>Versies (spelers van deze week)</h3><table>${A.versions.map(v => `<tr><td>${esc(v.v)}${v.live ? ' <span class="pill good">live</span>' : ''}</td><td class="num">${v.n}</td><td class="w">${bar(v.n, A.n, v.live ? 'good' : '')}</td></tr>`).join('') || '<tr><td class="muted">Nog geen gegevens</td></tr>'}</table>
          <h3>Per apparaat</h3><table>${A.devices.map(g => `<tr><td>${devName[g.dev] || esc(g.dev)}</td><td class="num">${g.current}/${g.n}</td><td class="w">${bar(g.current, g.n, 'good')}</td></tr>`).join('')}</table></div>
        <div><h3>Bouwen en uitrollen</h3><table>${runRows}</table>
          ${A.behind.length ? `<h3>Nog op een oude versie</h3><table>${A.behind.slice(0, 10).map(b => `<tr><td>${esc(b.name)}</td><td>${esc(b.v)}</td><td>${devName[b.dev] || esc(b.dev)}</td><td class="muted">${ago(b.t, now)}</td></tr>`).join('')}</table>` : ''}
          ${A.errors.length ? `<h3>Laatste fouten</h3><table>${A.errors.map(e => `<tr><td>${esc(e.name)}</td><td>${esc(e.v)}</td><td><small>${esc(e.msg)}</small></td><td class="muted">${ago(e.t, now)}</td></tr>`).join('')}</table>` : ''}
        </div></div>`;

    // players
    $('players').innerHTML = `<div class="tiles">
        ${tile('Nu online', P.online)}
        ${tile('Vandaag', P.today)}
        ${tile('Afgelopen 7 dagen', P.week)}
        ${tile('Afgelopen 30 dagen', P.month, `${P.total} spelers in totaal`)}
      </div>
      <div class="cols"><div>
        <h3>Eerste 500 (gratis kring)</h3>
        <p class="big">${P.founders.count} <span class="muted">van ${P.founders.of}</span></p>${bar(P.founders.count, P.founders.of)}
        <p class="muted">Nog ${P.founders.left} plekken. Een plek telt zodra iemand level 10 wint.</p>
        <h3>Telefoons aangemeld</h3>
        <p>${P.signedWeek} van ${P.week} spelers van deze week ${bar(P.signedWeek, P.week, P.signedWeek === P.week ? 'good' : 'warn')}</p>
        ${P.unsignedWeek.length ? `<p class="muted">Nog niet: ${P.unsignedWeek.map(esc).join(', ')}. De strenge regels pas publiceren als deze lijst leeg is.</p>` : '<p class="muted">Iedereen van deze week is aangemeld.</p>'}
      </div><div>
        <h3>Laatst gezien</h3><table>${P.recent.map(p => `<tr><td>${esc(p.name)}</td><td class="num">lv ${p.level}</td><td class="muted">${now - p.at < 90e3 ? '<span class="pill good">online</span>' : ago(p.at, now)}</td></tr>`).join('')}</table>
        <h3>Vastgelopen</h3>${S.stuck.length ? `<table><tr><th>Speler</th><th class="num">Level</th><th class="num">Pogingen</th><th>Wekker</th><th></th></tr>${S.stuck.map(r => `<tr><td>${esc(r.name)}</td><td class="num">${r.sun ? '🌻 ' : ''}${r.level}</td><td class="num">${r.tries}</td><td>${r.clock ? `⏰ ${r.clock} van ${r.of}` : '<span class="muted">–</span>'}</td><td>${r.gone ? `<span class="pill bad">gestopt, ${r.quiet} dagen stil</span>` : '<span class="muted">speelt nog</span>'}</td></tr>`).join('')}</table>
          <p class="muted">Wie ${LiveStats.STUCK_TRIES} of meer pogingen op één level heeft en het nog niet haalde. Wekker: hoeveel van de laatste verloren pogingen op dat level door de wekker kwamen.</p>` : `<p class="muted">Niemand zit op ${LiveStats.STUCK_TRIES} of meer pogingen op één level.</p>`}
      </div></div>`;

    // who brought whom, and whose circle is whose
    const N = S.network, kindShort = { founder: 'gratis', extra: 'extra' };
    const nodeHTML = n => `<li><b>${esc(n.name)}</b> <span class="muted">lv ${n.level}${n.family ? ' · familie' : ''}</span>${n.owns.map(c => ` <span class="pill">${esc(c.name)} ${c.n}</span>`).join('')}${n.kids.length ? `<ul>${n.kids.map(nodeHTML).join('')}</ul>` : ''}</li>`;
    $('network').innerHTML = N.fresh || N.circles.length ? `<div class="tiles">
        ${tile('Nieuwe spelers in kringen', N.fresh, `${N.invited} via een uitnodiging`)}
        ${tile('Met een eigen kring', `${N.ownCircle} <small>${pct(N.ownShare)}</small>`, 'van de nieuwe spelers')}
        ${tile('Nodigden zelf iemand uit', `${N.inviter} <small>${pct(N.inviteShare)}</small>`, 'van de nieuwe spelers')}
        ${tile('Nieuwe spelers per uitgenodigde', N.k === null ? '–' : N.k.toFixed(2), 'boven 1 groeit het vanzelf', N.k !== null && N.k < 1 ? 'warn' : '')}
      </div>
      <div class="cols"><div>
        <h3>Generaties</h3><table>${N.gens.map(g => `<tr><td>${g.g === 1 ? '1e: uitgenodigd door familie of oprichter' : `${g.g}e: uitgenodigd door een ${g.g - 1}e`}</td><td class="num">${g.n}</td><td class="w">${bar(g.n, Math.max(...N.gens.map(x => x.n)))}</td></tr>`).join('') || '<tr><td class="muted">Nog niemand uitgenodigd</td></tr>'}</table>
        <h3>Wie brengt de meeste spelers</h3><table><tr><th>Speler</th><th class="num">Bracht</th><th class="num">Die verder uitnodigden</th></tr>${N.top.map(r => `<tr><td>${esc(r.name)}${r.family ? ' <span class="muted">familie</span>' : ''}</td><td class="num">${r.n}</td><td class="num">${r.further}</td></tr>`).join('')}</table>
      </div><div>
        <h3>Wie bracht wie (met hun eigen kringen)</h3>${N.tree.length ? `<ul class="tree">${N.tree.map(nodeHTML).join('')}</ul>` : '<p class="muted">Nog geen uitnodigingen gebruikt.</p>'}
      </div></div>
      <h3>Wie zit in wiens kring</h3><div class="scroll"><table><tr><th>Kring</th><th>Eigenaar</th><th>Leden (gebracht door)</th></tr>${N.circles.map(c => `<tr><td><b>${esc(c.name)}</b><br><small class="muted">${kindShort[c.kind] || esc(c.kind)}${c.from ? ` · gestart vanuit ${esc(c.from)}` : ''}</small></td><td>${esc(c.ownerName)}</td><td>${c.members.map(m => `${esc(m.name)}${m.owner ? '' : m.by ? ` <small class="muted">← ${esc(m.by)}</small>` : ''}`).join(', ')}</td></tr>`).join('')}</table></div>`
      : '<p class="muted">Nog geen kringen buiten de familiekring. Dit vult zich zodra kringen aan staan in de app.</p>';

    // what the players have on (open and start events carry it, from the version after 1.98)
    const L = S.looks, item = (cat, id) => {
      if (id === 'off') return '<span class="muted">uit</span>';
      const it = typeof SHOP_CATALOG !== 'undefined' && (SHOP_CATALOG[cat] || []).find(i => i.id === id);
      return it ? `${it.icon || ''} ${esc(it.nl || id)}` : esc(id || '–');
    };
    const top = (cat, list) => list.slice(0, 6).map(([id, n]) => `<tr><td>${item(cat, id)}</td><td class="num">${n}</td><td class="w">${bar(n, L.n)}</td></tr>`).join('');
    $('looks').innerHTML = L.n ? `<div class="cols"><div>
        <h3>Achtergrond</h3><table>${top('bg', L.counts.bg)}</table>
        <h3>Stenen</h3><table>${top('tiles', L.counts.th)}</table>
        <h3>Muziek</h3><table>${top('music', L.counts.mu)}</table>
      </div><div>
        <h3>Per speler (deze week)</h3><table><tr><th>Speler</th><th>Achtergrond</th><th>Stenen</th><th>Muziek</th></tr>${L.players.map(p => `<tr><td>${esc(p.name)}</td><td>${item('bg', p.bg)}</td><td>${item('tiles', p.th)}</td><td>${item('music', p.mu)}${p.mx ? ' <small class="muted">(shuffle)</small>' : ''}</td></tr>`).join('')}</table>
        ${L.unknown ? `<p class="muted">${L.unknown} speler(s) van deze week nog onbekend: hun app stuurt dit vanaf de volgende versie mee.</p>` : ''}
      </div></div>`
      : '<p class="muted">Nog niets bekend. De app stuurt achtergrond, stenen en muziek mee vanaf de volgende versie (bij elke start van de app en van een level).</p>';

    // circles
    $('circles').innerHTML = C.total ? `<div class="tiles">
        ${tile('Kringen', C.total, Object.entries(C.kinds).filter(([, n]) => n).map(([k, n]) => `${n} ${kindName[k] || esc(k)}`).join(' · '))}
        ${tile('Spelers in kringen', C.members, `gemiddeld ${C.avg.toFixed(1)} per kring, grootste ${C.biggest}`)}
        ${tile('Met Familiepas', C.states.pass || 0, `${C.expiring.length} loopt binnen 30 dagen af`)}
        ${tile('Gratis week / slaapt', `${C.states.trial || 0} / ${C.states.sleeping || 0}`, `${C.full} kringen vol`)}
      </div>
      <div class="cols"><div><h3>Nieuwste kringen</h3><table>${C.newest.map(c => `<tr><td>${esc(c.name)}</td><td class="num">${c.n}/${c.cap}</td><td>${stateName[c.state] || ''}</td><td class="muted">${date(c.t)}</td></tr>`).join('') || '<tr><td class="muted">Nog geen</td></tr>'}</table></div>
      <div>${C.expiring.length ? `<h3>Familiepas loopt af</h3><table>${C.expiring.map(c => `<tr><td>${esc(c.name)}</td><td>${date(c.until)}</td></tr>`).join('')}</table>` : ''}
        <p class="muted">Spelers in of uit de familiekring zetten gaat op het <a href="../?kringen=1">gewone dashboard</a>.</p></div></div>`
      : '<p class="muted">Nog geen kringen. Ze verschijnen hier zodra kringen aan staan in de app.</p>';

    // payments
    const api = M.api.up === null ? 'nog niet aan' : M.api.up ? `werkt (${M.api.ms} ms)` : 'antwoordt niet';
    $('payments').innerHTML = `<div class="tiles">
        ${tile('Verkochte passen', M.paid, `${M.week} deze week · ${M.month} in 30 dagen`)}
        ${tile('Omzet (bruto)', eur(M.gross), `${M.paid} × ${eur(M.price)} incl. btw, zonder kosten van Google/Mollie`)}
        ${tile('Terugbetaald', M.refunded, 'refunds en chargebacks', M.refunded ? 'warn' : '')}
        ${tile('Betaalserver', api, '', M.api.up === false ? 'bad' : '')}
      </div>
      <table class="mid"><tr><th></th><th class="num">Betaald</th><th class="num">Terug</th></tr>
        <tr><td>Google Play (app)</td><td class="num">${M.src.play.paid}</td><td class="num">${M.src.play.refunded}</td></tr>
        <tr><td>Mollie (website)</td><td class="num">${M.src.mollie.paid}</td><td class="num">${M.src.mollie.refunded}</td></tr></table>
      <p class="muted">Wacht op een kring: ${M.pending} Play-aankoop(en)${M.pendingLate ? `, <b>${M.pendingLate} langer dan een dag</b>` : ''}.
        Website: ${M.checkouts} betaalpogingen in 30 dagen, ${M.open} niet (of nog niet) betaald${M.unmailed ? `, <b>${M.unmailed} zonder bevestigingsmail</b>` : ''}.</p>`;

    // reports, blocks, deletions
    const nm = pid => (data.scores && data.scores[pid] && data.scores[pid].name) || pid;
    $('care').innerHTML = `<div class="tiles">
        ${tile('Open meldingen', K.reports.length, '', K.reports.length ? 'warn' : '')}
        ${tile('Blokkades', K.blockPairs, `door ${K.blockers} speler(s)`)}
        ${tile('Gegevens wissen', K.deletions.length, K.deletions.length ? `wacht op jouw klik · oudste ${ago(K.deletions[0].t, now)}` : 'geen verzoeken', K.deletions.length ? 'warn' : '')}
      </div>
      ${K.reports.length ? `<table>${K.reports.slice(0, 8).map(r => `<tr><td>${esc(nm(r.about))}</td><td>${({ name: 'naam', avatar: 'plaatje', message: 'bericht', other: 'iets anders' })[r.what] || esc(r.what)}${r.text ? ` <q>${esc(r.text)}</q>` : ''}</td><td class="muted">door ${esc(nm(r.by))}, ${ago(r.t, now)}</td></tr>`).join('')}</table>` : ''}
      <p class="muted">Afhandelen (naam wissen, uit alle kringen) gaat op het <a href="../?kringen=1">gewone dashboard</a>, bij Meldingen; gegevens wissen (Wissen of Afwijzen) daar bij <a href="../?kringen=1#caDeletions">Gegevens wissen</a>.</p>`;

    // replay archive (the hub's nightly job writes ops/archive)
    $('archive').innerHTML = R.known ? `<div class="tiles">
        ${tile('Laatste run', ago(R.t, now), new Date(R.t).toLocaleString('nl-NL'), R.ok && !R.late ? '' : 'bad')}
        ${tile('Uitslag', R.ok ? 'gelukt' : 'mislukt', R.late ? 'te lang geleden (draait elke nacht)' : '', R.ok ? '' : 'bad')}
        ${tile('Gearchiveerd', R.n, 'opnames in die run')}
      </div>${R.run ? `<p class="muted"><a href="https://github.com/dennis10276/oma-mahjong-hub/actions/runs/${esc(R.run)}" target="_blank" rel="noopener">Bekijk de run</a> (privé, alleen met je GitHub-login)</p>` : ''}`
      : '<p class="muted">Nog geen bericht van het archief. De nachtelijke job in de privé-hub schrijft hier vanaf de volgende run, zodra het geheim FIREBASE_DB_SECRET in die repository staat.</p>';
  }

  async function refresh() {
    if (busy || !DashAuth.admin()) return;
    busy = true; $('reload').disabled = true;
    try { draw(await load()); lastLoad = Date.now(); }
    catch (e) { $('todo').innerHTML = `<p class="note bad">Laden lukte niet: ${esc(e.message || e)}</p>`; }
    finally { busy = false; $('reload').disabled = false; }
  }

  async function start() {
    await DashAuth.ready();
    const admin = DashAuth.admin();
    document.body.classList.toggle('admin', admin);
    if (!admin) { $('gate').hidden = false; return; }
    $('gate').hidden = true;
    $('reload').onclick = refresh;
    await refresh();
    setInterval(() => { if (!document.hidden && Date.now() - lastLoad >= REFRESH) refresh(); }, 30e3);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastLoad >= REFRESH) refresh(); });
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : start();
  return { refresh, load, start };
})();

/* omajong.nl — small helpers. The site works without this file; it only adds:
   1. the invite page: who invited you and the code that goes along to the game
   2. per device: only the install steps of this phone; on Android the game buttons open the app when it is there
   3. the family buttons: the game opens on "Nieuwe familie", on "Code invullen" or with a pass code */
(function () {
  'use strict';
  var ua = navigator.userAgent || '';
  var ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var android = /Android/.test(ua);
  document.documentElement.classList.add(ios ? 'is-ios' : android ? 'is-android' : 'is-desktop');

  // The language switch remembers the choice, so a Dutch page no longer sends this visitor to English
  Array.prototype.forEach.call(document.querySelectorAll('a[data-lang]'), function (a) {
    a.addEventListener('click', function () { try { localStorage.setItem('lang', a.getAttribute('data-lang')); } catch (e) {} });
  });

  // Device-specific hints: elements with data-show="ios|android|desktop" are hidden on other devices
  var dev = ios ? 'ios' : android ? 'android' : 'desktop';
  Array.prototype.forEach.call(document.querySelectorAll('[data-show]'), function (el) {
    if (el.getAttribute('data-show').split(' ').indexOf(dev) < 0) el.hidden = true;
  });

  /* Links to the game ([data-game]) are smart (17 Dec 2026):
     - data-family="nieuw|code|open" opens the game on making a family, on typing a code, or on my families
       (the game reads ?familie=, features/circles/screen.js); the invite and payment pages add ?kring=<code>.
     - On Android the same link opens the installed app (omajong://play, //family?do=, //join?kring=; MainActivity)
       and falls back to the game in the browser when the app isn't there, so nobody lands on an empty game next to
       the app they already play in. Only in browsers that know such links (Chrome and its family), never inside
       another app's built-in browser.
     - On iPhone the game itself keeps the link for the home-screen app (www/js/main.js). */
  var appLinks = android && /Chrome\/\d/.test(ua) && !/; wv\)|FBAN|FBAV|FB_IAB|Instagram|Line\/|Snapchat|Pinterest|TikTok|musical_ly/i.test(ua);
  function gameLink(a, key, val) {
    var web = a.getAttribute('data-web') || a.getAttribute('href');
    var u = new URL(web, location.href);
    if (key) u.searchParams.set(key, val);
    web = u.toString();
    a.setAttribute('data-web', web);
    if (!appLinks || !/^https:/.test(web)) { a.href = web; return; }
    var kring = u.searchParams.get('kring'), door = u.searchParams.get('familie');
    a.href = 'intent://' + (kring ? 'join?kring=' + encodeURIComponent(kring) : door ? 'family?do=' + encodeURIComponent(door) : 'play') +
      '#Intent;scheme=omajong;package=nl.oma.mahjong;S.browser_fallback_url=' + encodeURIComponent(web) + ';end';
  }
  window.omajongGameLink = gameLink;
  Array.prototype.forEach.call(document.querySelectorAll('a[data-game]'), function (a) {
    var door = a.getAttribute('data-family');
    if (door) gameLink(a, 'familie', door); else gameLink(a);
  });

  // Oma's Mahjong.nl itself put on the home screen (instead of the game): its icon opens the game, not this page
  var standalone = navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  var first = document.querySelector('a[data-game]');
  if (standalone && !document.referrer && first && document.body.classList.contains('p-home')) { location.replace(first.getAttribute('data-web')); return; }

  // Invite page: /uitnodiging/?c=<code>&van=<name>. The name is only shown as plain text, cut to 24
  // letters, and never anything that looks like a web address. The code goes along to the game as ?kring=<code>.
  var box = document.querySelector('[data-invite]');
  if (box) {
    var q = new URLSearchParams(location.search);
    var code = (q.get('c') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);
    var name = (q.get('van') || '').replace(/[<>{}\[\]\\\/@:]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
    if (/\.\w{2,}/.test(name)) name = '';
    var who = document.querySelector('[data-inviter]');
    if (name && who) {
      who.textContent = name;
      Array.prototype.forEach.call(document.querySelectorAll('[data-if-name]'), function (el) { el.hidden = false; });
      Array.prototype.forEach.call(document.querySelectorAll('[data-if-noname]'), function (el) { el.hidden = true; });
    }
    // the family itself, carried in the link by the inviter's phone (the site cannot read families): f = name,
    // n = players, v = free places. Plain text only, cut like the name; numbers only when they make sense.
    var fam = (q.get('f') || '').replace(/[<>{}\[\]\\\/@:]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
    if (/\.\w{2,}/.test(fam)) fam = '';
    var famBox = document.querySelector('[data-fam]');
    if (fam && famBox) {
      var en = document.documentElement.lang === 'en', n = parseInt(q.get('n'), 10), v = parseInt(q.get('v'), 10), bits = [];
      if (n >= 1 && n <= 24) bits.push(en ? n + (n === 1 ? ' player' : ' players') : n + (n === 1 ? ' speler' : ' spelers'));
      if (v >= 1 && v <= 23) bits.push(en ? v + (v === 1 ? ' place free' : ' places free') : 'nog ' + v + (v === 1 ? ' plek vrij' : ' plekken vrij'));
      famBox.querySelector('[data-fam-name]').textContent = fam;
      famBox.querySelector('[data-fam-size]').textContent = bits.length ? ' · ' + bits.join(' · ') : '';
      famBox.hidden = false;
    }
    // a challenge (u=1, the game's "Daag iemand uit"): level and time to beat; the game opens it from the same code
    var lv = parseInt(q.get('lv'), 10), secs = parseInt(q.get('s'), 10), chal = q.get('u') === '1' && lv >= 1 && lv <= 9999;
    if (chal) {
      var each = function (sel, fn) { Array.prototype.forEach.call(document.querySelectorAll(sel), fn); };
      each('[data-if-name],[data-if-noname],[data-not-chal],[data-fam]', function (el) { el.hidden = true; });
      each('[data-if-chal],[data-chal-lead]', function (el) { el.hidden = false; });
      if (name) each('[data-chal-who]', function (el) { el.textContent = name; });
      each('[data-chal-btn]', function (el) { el.textContent = el.getAttribute('data-chal-btn'); });
      var line = document.querySelector('[data-chal]');
      if (line && secs >= 1 && secs <= 36000) {
        line.querySelector('[data-chal-lv]').textContent = (q.get('z') === '1' ? '🌻 ' : '') + 'Level ' + lv;   // (🌻: a sunny level)
        line.querySelector('[data-chal-s]').textContent = Math.floor(secs / 60) + ':' + ('0' + secs % 60).slice(-2);
        line.hidden = false;
      }
    }
    if (code) {
      Array.prototype.forEach.call(document.querySelectorAll('[data-game]'), function (a) { gameLink(a, 'kring', code); });
      // Android: open the installed app (2.01+) with the code; without it, Android downloads the app instead
      var app = document.querySelector('[data-android-app]');
      if (app && android) {
        app.href = 'intent://join?kring=' + encodeURIComponent(code) + '#Intent;scheme=omajong;package=nl.oma.mahjong;S.browser_fallback_url=' +
          encodeURIComponent(new URL(app.getAttribute('href'), location.href).toString()) + ';end';
        // if the app still has to be installed, the 2.01 app reads this link from the clipboard once at its first start
        app.addEventListener('click', function () {
          // always the omajong.nl form: the Android apps up to 1.0.6 (APK code 129) only read omajong.nl invite links
          // (MainActivity.inviteFromText), and omajong.nl forwards that link here anyway
          var link = 'https://omajong.nl' + location.pathname + '?c=' + encodeURIComponent(code);
          try { navigator.clipboard.writeText(link).catch(function () {}); } catch (e) {}
        });
      }
      var shown = document.querySelector('[data-code]');
      if (shown) { shown.textContent = code; var hid = shown.closest('[hidden]'); if (hid) hid.hidden = false; }
    }
  }
})();

/* Visit counter (the owner, 17 Dec 2026: "who did what on my site"; later that day: also the IP address and whether the
   visitor is a player). No cookie: a random visit number lives in this tab only (sessionStorage, gone when the tab
   closes; a new number after 30 quiet minutes); the counter keeps the IP address and the player id of a game save in
   this browser, 30 days (functions/lib/site.js). Each page view, a click on a button that matters and
   the steps of a payment go to the counter (Cloud Function siteHit, <html data-hit>) with sendBeacon, so a click never
   waits. The game at /play/ reads the same visit number and reports "newplayer" (www/js/main.js). Robots and test
   browsers are not counted. The admin sees it on dash/live, panel "Website". Server side: source/functions/lib/site.js. */
(function () {
  'use strict';
  var api = document.documentElement.getAttribute('data-hit');
  window.omajongHit = function () { };
  // only the real site counts (not a preview channel or a copy opened from disk)
  if (!api || !navigator.sendBeacon || (navigator.webdriver && !window.__hitTest) || !/(^|\.)(omasmahjong|omajong)\.nl$/.test(location.hostname)) return;
  var html = document.documentElement.classList;
  var dev = html.contains('is-ios') ? 'ios' : html.contains('is-android') ? 'android' : 'desktop';
  var lang = document.documentElement.lang === 'en' ? 'en' : 'nl';
  var now = Date.now(), visit = null, first = false;
  try { visit = JSON.parse(sessionStorage.getItem('oj.visit') || 'null'); } catch (e) { visit = null; }
  if (!visit || !/^[a-z0-9]{8,16}$/.test(visit.v || '') || !(now - (visit.last || 0) < 30 * 60000)) {
    var id = ''; while (id.length < 12) id += Math.random().toString(36).slice(2);
    visit = { v: id.slice(0, 12), t0: now }; first = true;
  }
  function keep() { visit.last = Date.now(); try { sessionStorage.setItem('oj.visit', JSON.stringify(visit)); } catch (e) { } }
  keep();
  // a player already? The game at /play/ keeps its save in this same site's storage (omamj.v1): its player id links
  // the visit to the player (the owner, 17 Dec 2026; the privacy page says so). Read again on every step, so a visit
  // that becomes a player in the game is linked from then on.
  // the owner's own browser (omajong.nl/?ik=beheer once; ?ik=bezoeker undoes it): its visits are marked and not counted
  var own = false;
  try {
    var ik = new URLSearchParams(location.search).get('ik');
    if (ik === 'beheer') localStorage.setItem('oj.own', '1');
    if (ik === 'bezoeker') localStorage.removeItem('oj.own');
    own = localStorage.getItem('oj.own') === '1';
  } catch (e) { }
  function player(m) {
    if (own) m.own = 1;
    try {
      var save = JSON.parse(localStorage.getItem('omamj.v1') || 'null');
      if (save) { if (/^[a-zA-Z0-9_-]{4,40}$/.test(save.pid || '')) m.pid = save.pid; else m.known = 1; }
      // linked to Google in the game (only that it is, never the address)
      var auth = JSON.parse(localStorage.getItem('omamj.auth') || 'null');
      if (auth && auth.google) m.g = 1;
    } catch (e) { }
  }
  function send(k, w, x) {
    var m = { v: visit.v, a: Date.now() - visit.t0, k: k, w: w, l: lang, d: dev };
    player(m);
    if (x) m.x = String(x).replace(/\s+/g, ' ').trim().slice(0, 40);
    if (first) {
      m.f = 1; first = false;
      var q = new URLSearchParams(location.search);
      if (q.get('utm_source')) m.s = q.get('utm_source').slice(0, 24);
      try { var r = new URL(document.referrer); if (r.host && r.host !== location.host) m.r = r.host; } catch (e) { }
    }
    keep();
    try { navigator.sendBeacon(api, JSON.stringify(m)); } catch (e) { }
  }
  window.omajongHit = function (what) { send('e', what); };
  var page = (/(?:^|\s)p-([a-zA-Z0-9]+)/.exec(document.body.className) || [])[1] || 'other';
  if (/^\d/.test(page)) page = 'notfound';   // the 404 page (a key must start with a letter)
  send('v', page);

  // which clicks count: the ways into the game and the app, and a few contact and language links
  function clickKey(a) {
    if (a.hasAttribute('data-game')) {
      var door = a.getAttribute('data-family');
      if (door) return 'family-' + (door === 'nieuw' ? 'new' : door);
      if (a.hasAttribute('data-code-link')) return 'pass-to-game';
      if (a.classList.contains('x-sunny')) return 'route-sunny';
      if (a.classList.contains('x-steep')) return 'route-steep';
      return 'play';
    }
    if (a.hasAttribute('data-android-app')) return 'android-app';
    var href = a.getAttribute('href') || '';
    if (a.hasAttribute('download') || /\.apk(\?|$)/i.test(href)) return 'apk';
    if (/play\.google\.com|apps\.apple\.com/.test(href)) return 'store';
    if (/^mailto:/.test(href)) return 'mail';
    if (/^tel:/.test(href)) return 'phone';
    if (a.hasAttribute('data-lang')) return 'lang-' + a.getAttribute('data-lang');
    if (a.closest('.swipe-nav')) return 'gallery';
    return '';
  }
  var galleryDone = false;
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a, .swipe-nav button');
    if (!a) return;
    var key = clickKey(a);
    if (!key || (key === 'gallery' && galleryDone)) return;
    if (key === 'gallery') galleryDone = true;   // swiping through the pictures counts once per page
    send('c', key, key === 'gallery' ? '' : a.textContent);
  }, true);
})();

/* The Familiepas: the pay form (familiepas/?c=<invite code>) and the page Mollie sends the buyer back to
   (familiepas/klaar/?ref=...). Both talk to the purchase check (Cloud Function passApi, data-api). */
(function () {
  'use strict';
  var box = document.querySelector('[data-pass]');
  var done = document.querySelector('[data-pass-done]');
  function show(root, sel, on) { Array.prototype.forEach.call(root.querySelectorAll(sel), function (el) { el.hidden = !on; }); }
  function dateText(t, lang) { return new Date(t).toLocaleDateString(lang === 'en' ? 'en-GB' : 'nl-NL', { day: 'numeric', month: 'long', year: 'numeric' }); }
  function getJSON(url) { return fetch(url, { cache: 'no-store' }).then(function (r) { return r.json().then(function (j) { j.httpStatus = r.status; return j; }); }); }

  /* Until player 250 every pass is for life (the owner, 16 Dec 2026): [data-life] parts show, [data-year] parts hide,
     and the other way round once the public counter says 250 (owner, 17 Dec 2026; it was 500). The pass goes on sale with ONE switch, sale/pass in the
     database (admin only), the same one the game reads; data-on-sale="true" (config passOnSale) only lets this page follow it. */
  var DB = 'https://oma-mahjong-default-rtdb.europe-west1.firebasedatabase.app/';
  /* Countdown (the owner, 17 Dec 2026): [data-life-count] shows how many of the 250 lifetime places are left, from the
     same real counter. It stays hidden when the count can't be read, so the page never shows a made-up number. */
  if (document.querySelector('[data-life], [data-year], [data-life-count]') && window.fetch) {
    fetch(DB + 'founders/count.json', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (n) {
      if (n === null) n = 0;
      if (Number.isInteger(n) && n >= 0 && n < 250) {
        Array.prototype.forEach.call(document.querySelectorAll('[data-life-left]'), function (el) { el.textContent = String(250 - n); });
        show(document, '[data-life-count]', true);
      }
      if (!(Number(n) >= 250)) return;
      show(document, '[data-life]', false); show(document, '[data-year]', true);
    }).catch(function () { });
  }
  if (box && box.getAttribute('data-on-sale') === 'true' && window.fetch) {
    fetch(DB + 'sale/pass.json', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (on) {
      if (on === true) passForm();
    }).catch(function () { });
  }
  function passForm() {
    var api = box.getAttribute('data-api'), lang = box.getAttribute('data-lang');
    var form = box.querySelector('[data-pass-form]');
    show(box, '[data-soon]', false); form.hidden = false;
    var code = form.elements.code, circle = box.querySelector('[data-circle]');
    var q = new URLSearchParams(location.search);
    var clean = function (s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); };
    var errors = function (why) { show(box, '[data-why]', false); if (why) show(box, '[data-why="' + why + '"]', true); };
    var lookup = function () {
      var c = clean(code.value);
      circle.hidden = true; errors('');
      if (c.length !== 8) return;
      getJSON(api + '/circle?code=' + c).then(function (j) {
        if (clean(code.value) !== c) return;
        if (!j.found) { errors('code'); return; }
        circle.textContent = (lang === 'en' ? 'Family: ' : 'Familie: ') + j.name + ' (' + j.members + (lang === 'en' ? ' players)' : ' spelers)');
        circle.hidden = false;
        window.omajongHit(j.buyable ? 'pass-code' : 'pass-code-no');
        if (!j.buyable) {
          errors(j.why === 'ahead' || j.why === 'life' ? j.why : 'free');
          var u = box.querySelector('[data-until]'); if (u && j.until) u.textContent = dateText(j.until, lang);
        }
      }).catch(function () { });
    };
    if (q.get('c')) code.value = clean(q.get('c'));
    code.addEventListener('input', lookup);
    lookup();
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var c = clean(code.value), email = form.elements.email.value.trim(), ok = form.elements.consent.checked;
      var use = form.querySelector('input[name="life"]:checked'), life = use && !use.closest('[hidden]') ? use.value : '';
      // no code: no family yet, the payment gives a pass code to make one in the game
      if (c.length && c.length !== 8) { errors('code'); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !ok) { errors('form'); return; }
      var btn = form.querySelector('button[type="submit"]'); btn.disabled = true; errors('');
      window.omajongHit('pass-checkout');
      fetch(api + '/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: c, email: email, consent: true, lang: lang, life: life }) })
        .then(function (r) { return r.json().then(function (j) { j.httpStatus = r.status; return j; }); })
        .then(function (j) {
          if (j.url) { window.omajongHit('pass-mollie'); location.href = j.url; return; }
          btn.disabled = false;
          errors(j.error === 'code' ? 'code' : j.error === 'free' ? 'free' : j.error === 'ahead' || j.error === 'life' ? j.error : j.error === 'email' || j.error === 'consent' ? 'form' : 'server');
        })
        .catch(function () { btn.disabled = false; errors('server'); });
    });
  }

  if (done && window.fetch) {
    var dapi = done.getAttribute('data-api'), dlang = done.getAttribute('data-lang');
    var ref = new URLSearchParams(location.search).get('ref') || '';
    var tries = 0;
    var state = function (s) {
      show(done, '[data-state]', false); show(done, '[data-state="' + s + '"]', true);
      if (/^paid|^failed/.test(s)) window.omajongHit(/^paid/.test(s) ? 'paid' : 'pay-failed');
    };
    var ask = function () {
      if (!ref) { state('unknown'); return; }
      getJSON(dapi + '/status?ref=' + encodeURIComponent(ref)).then(function (j) {
        if (j.state === 'paid' && j.voucher !== undefined) {
          Array.prototype.forEach.call(done.querySelectorAll('[data-code]'), function (el) { el.textContent = j.voucher || ''; });
          // "Naar het spel" takes the pass code along: the game asks which family gets it (new or one of yours)
          if (/^[A-Z0-9]{8}$/.test(j.voucher || '') && window.omajongGameLink) Array.prototype.forEach.call(done.querySelectorAll('a[data-code-link]'), function (a) { window.omajongGameLink(a, 'kring', j.voucher); });
          show(done, '[data-life-more]', j.life === 'more');
          state('paid-code');
        } else if (j.state === 'paid') {
          Array.prototype.forEach.call(done.querySelectorAll('[data-name]'), function (el) { el.textContent = j.name || ''; });
          var u = done.querySelector('[data-until]'); if (u) u.textContent = j.until ? dateText(j.until, dlang) : '';
          show(done, '[data-life-more]', j.life === 'more');
          state(j.life ? 'paid-life' : 'paid');
        } else if (j.state === 'failed' || j.state === 'refunded') state('failed');
        else if (j.state === 'unknown' || j.httpStatus === 404) state('unknown');
        else if (++tries < 20) setTimeout(ask, 3000);
        else state('slow');
      }).catch(function () { if (++tries < 20) setTimeout(ask, 3000); else state('slow'); });
    };
    ask();
  }
})();

/* The solo ad-free pass: reclamevrij/?p=<player id> (the game opens it from its choice screen or Settings). Shows whose
   pass it is (the player's name from the purchase check), then starts a Mollie payment. The way back is the same
   status page as the Familiepas (data-pass-done above). */
(function () {
  'use strict';
  var box = document.querySelector('[data-solo]');
  if (!box || box.getAttribute('data-on-sale') !== 'true' || !window.fetch) return;
  function show(sel, on) { Array.prototype.forEach.call(box.querySelectorAll(sel), function (el) { el.hidden = !on; }); }
  var api = box.getAttribute('data-api'), lang = box.getAttribute('data-lang');
  var form = box.querySelector('[data-solo-form]');
  var pid = (new URLSearchParams(location.search).get('p') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
  var errors = function (why) { show('[data-why]', false); if (why) show('[data-why="' + why + '"]', true); };
  show('[data-soon]', false);
  if (!pid) { errors('nop'); return; }
  form.hidden = false;
  fetch(api + '/player?p=' + encodeURIComponent(pid), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
    if (!j.found) { errors('player'); return; }
    var who = box.querySelector('[data-player]');
    who.textContent = (lang === 'en' ? 'For player: ' : 'Voor speler: ') + (j.name || '?');
    who.hidden = false;
    if (!j.buyable) {
      errors('ahead');
      var u = box.querySelector('[data-until]');
      if (u && j.until) u.textContent = new Date(j.until).toLocaleDateString(lang === 'en' ? 'en-GB' : 'nl-NL', { day: 'numeric', month: 'long', year: 'numeric' });
    }
  }).catch(function () { });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var email = form.elements.email.value.trim(), ok = form.elements.consent.checked;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !ok) { errors('form'); return; }
    var btn = form.querySelector('button[type="submit"]'); btn.disabled = true; errors('');
    window.omajongHit('solo-checkout');
    fetch(api + '/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pid: pid, email: email, consent: true, lang: lang }) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (j.url) { location.href = j.url; return; }
        btn.disabled = false;
        errors(j.error === 'player' ? 'player' : j.error === 'ahead' ? 'ahead' : j.error === 'email' || j.error === 'consent' ? 'form' : 'server');
      })
      .catch(function () { btn.disabled = false; errors('server'); });
  });
})();

/* Swipe galleries ([data-swipe]): the pictures scroll and snap by themselves; this adds arrows, dots and
   marks the picture in the middle. Without this file they still swipe. */
(function () {
  'use strict';
  var en = document.documentElement.lang === 'en';
  Array.prototype.forEach.call(document.querySelectorAll('[data-swipe]'), function (box) {
    var track = box.querySelector('.swipe-track');
    var slides = Array.prototype.slice.call(track.children);
    if (slides.length < 2) return;
    box.classList.add('js');
    var nav = document.createElement('div'); nav.className = 'swipe-nav';
    function arrow(txt, label) { var b = document.createElement('button'); b.type = 'button'; b.className = 'arrow'; b.textContent = txt; b.setAttribute('aria-label', label); return b; }
    var prev = arrow('‹', en ? 'Previous picture' : 'Vorige afbeelding'), next = arrow('›', en ? 'Next picture' : 'Volgende afbeelding');
    var dots = document.createElement('div'); dots.className = 'dots';
    var dotEls = slides.map(function (s, i) {
      var d = document.createElement('button'); d.type = 'button';
      d.setAttribute('aria-label', (en ? 'Picture ' : 'Afbeelding ') + (i + 1));
      d.addEventListener('click', function () { go(i); });
      dots.appendChild(d); return d;
    });
    nav.appendChild(prev); nav.appendChild(dots); nav.appendChild(next); box.appendChild(nav);
    var cur = -1;
    function go(i) {
      var s = slides[Math.max(0, Math.min(slides.length - 1, i))];
      track.scrollTo({ left: s.offsetLeft - (track.clientWidth - s.offsetWidth) / 2 });
    }
    function mark() {
      var mid = track.scrollLeft + track.clientWidth / 2, best = 0, dist = 1e9;
      slides.forEach(function (s, i) { var d = Math.abs(s.offsetLeft + s.offsetWidth / 2 - mid); if (d < dist) { dist = d; best = i; } });
      if (best === cur) return;
      cur = best;
      slides.forEach(function (s, i) { s.classList.toggle('on', i === cur); dotEls[i].setAttribute('aria-current', i === cur ? 'true' : 'false'); });
      prev.disabled = cur === 0; next.disabled = cur === slides.length - 1;
    }
    prev.addEventListener('click', function () { go(cur - 1); });
    next.addEventListener('click', function () { go(cur + 1); });
    track.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); go(cur + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(cur - 1); }
    });
    var t; track.addEventListener('scroll', function () { cancelAnimationFrame(t); t = requestAnimationFrame(mark); }, { passive: true });
    window.addEventListener('resize', mark);
    mark();
  });
})();

/* Swipe with the mouse too: drag a picture strip left or right on a computer, like a finger on a phone. */
(function () {
  'use strict';
  Array.prototype.forEach.call(document.querySelectorAll('.swipe-track, .x-cards'), function (el) {
    var down = false, moved = false, x0 = 0, s0 = 0, vx = 0, lastX = 0, lastT = 0;
    el.addEventListener('dragstart', function (e) { e.preventDefault(); });
    el.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' || e.button !== 0 || el.scrollWidth <= el.clientWidth + 2) return;
      down = true; moved = false; x0 = lastX = e.clientX; s0 = el.scrollLeft; vx = 0; lastT = e.timeStamp;
      el.classList.add('dragging');
    });
    window.addEventListener('pointermove', function (e) {
      if (!down) return;
      var dx = e.clientX - x0;
      if (Math.abs(dx) > 5) moved = true;
      el.scrollLeft = s0 - dx;
      var dt = e.timeStamp - lastT; if (dt > 0) vx = (e.clientX - lastX) / dt;
      lastX = e.clientX; lastT = e.timeStamp;
    });
    window.addEventListener('pointerup', function () {
      if (!down) return;
      down = false;
      var target = el.scrollLeft - vx * 250, kids = Array.prototype.slice.call(el.children), best = null, dist = 1e9;
      kids.forEach(function (k) {
        var left = k.offsetLeft - (el.clientWidth - k.offsetWidth) / 2, d = Math.abs(left - target);
        if (d < dist) { dist = d; best = left; }
      });
      el.classList.remove('dragging');
      if (best !== null) el.scrollTo({ left: best, behavior: 'smooth' });
    });
    el.addEventListener('click', function (e) { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
  });
})();

(function () {
  var labels = document.querySelectorAll('[data-family-spots]');
  if (!labels.length) return;
  var en = document.documentElement.lang === 'en';
  fetch('https://oma-mahjong-default-rtdb.europe-west1.firebasedatabase.app/founders/count.json',
    {cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer'})
    .then(function (r) { if (!r.ok) throw new Error('Count unavailable'); return r.json(); })
    .then(function (count) {
      if (count === null) count = 0;
      if (!Number.isInteger(count) || count < 0) return;
      var left = Math.max(0, 250 - count);   // (seats go on past 250: they count players for the ads)
      var text = en
        ? (left === 0 ? 'The 250 places are taken.' : left === 1 ? '1 place left among the first 250.' : left + ' places left among the first 250.')
        : (left === 0 ? 'De 250 plekken zijn vergeven.' : left === 1 ? 'Nog 1 plek bij de eerste 250.' : 'Nog ' + left + ' plekken bij de eerste 250.');
      labels.forEach(function (label) { label.textContent = text; label.hidden = false; });   // (hidden until the real number is in: a guess would overstate the places left)
    }).catch(function () {});
}());

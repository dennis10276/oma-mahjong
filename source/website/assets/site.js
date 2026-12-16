/* omajong.nl — small helpers. The site works without this file; it only adds:
   1. the invite page: who invited you and the code that goes along to the game
   2. on Android: the app download is shown first; on iPhone: the "play in Safari" steps */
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
    if (code) {
      Array.prototype.forEach.call(document.querySelectorAll('[data-game]'), function (a) {
        var u = new URL(a.href, location.href);
        u.searchParams.set('kring', code);
        a.href = u.toString();
      });
      var shown = document.querySelector('[data-code]');
      if (shown) { shown.textContent = code; shown.closest('[hidden]') && (shown.closest('[hidden]').hidden = false); }
    }
  }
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

  if (box && box.getAttribute('data-on-sale') === 'true' && window.fetch) {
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
        circle.textContent = (lang === 'en' ? 'Circle: ' : 'Kring: ') + j.name + ' (' + j.members + (lang === 'en' ? ' players)' : ' spelers)');
        circle.hidden = false;
        if (!j.buyable) {
          errors(j.why === 'ahead' ? 'ahead' : 'free');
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
      if (c.length !== 8 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !ok) { errors('form'); return; }
      var btn = form.querySelector('button[type="submit"]'); btn.disabled = true; errors('');
      fetch(api + '/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: c, email: email, consent: true, lang: lang }) })
        .then(function (r) { return r.json().then(function (j) { j.httpStatus = r.status; return j; }); })
        .then(function (j) {
          if (j.url) { location.href = j.url; return; }
          btn.disabled = false;
          errors(j.error === 'code' ? 'code' : j.error === 'free' ? 'free' : j.error === 'ahead' ? 'ahead' : j.error === 'email' || j.error === 'consent' ? 'form' : 'server');
        })
        .catch(function () { btn.disabled = false; errors('server'); });
    });
  }

  if (done && window.fetch) {
    var dapi = done.getAttribute('data-api'), dlang = done.getAttribute('data-lang');
    var ref = new URLSearchParams(location.search).get('ref') || '';
    var tries = 0;
    var state = function (s) { show(done, '[data-state]', false); show(done, '[data-state="' + s + '"]', true); };
    var ask = function () {
      if (!ref) { state('unknown'); return; }
      getJSON(dapi + '/status?ref=' + encodeURIComponent(ref)).then(function (j) {
        if (j.state === 'paid') {
          done.querySelector('[data-name]').textContent = j.name || '';
          done.querySelector('[data-until]').textContent = j.until ? dateText(j.until, dlang) : '';
          state('paid');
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

(function () {
  document.querySelectorAll('[data-gallery]').forEach(function (gallery) {
    var track = gallery.querySelector('.sunny-track'), controls = gallery.querySelector('.sunny-controls');
    if (!controls) return;
    var slides = Array.from(track.querySelectorAll('.sunny-slide')), index = 0;
    var prev = controls.querySelector('[data-prev]'), next = controls.querySelector('[data-next]');
    var position = controls.querySelector('[data-position]');
    var section = gallery.closest('.sunny-still');
    var title = section.querySelector('[data-slide-title]'), description = section.querySelector('[data-slide-description]');
    var last = -1;
    function render() {
      if (last !== index) {
        title.textContent = slides[index].dataset.title;
        description.textContent = slides[index].dataset.description;
        slides.forEach(function (slide, i) {
          if (i === index) slide.setAttribute('aria-current', 'true');
          else slide.removeAttribute('aria-current');
        });
        last = index;
      }
      prev.disabled = index === 0;
      next.disabled = index === slides.length - 1;
      position.textContent = gallery.dataset.label + ' ' + (index + 1) + ' / ' + slides.length;
    }
    function go(i) {
      index = Math.max(0, Math.min(i, slides.length - 1));
      var left = slides[index].offsetLeft - slides[0].offsetLeft;
      track.scrollTo({left: left, behavior: 'instant'});
      render();
    }
    var timer;
    track.addEventListener('scroll', function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        index = slides.reduce(function (near, slide, i) {
          var target = slide.offsetLeft - slides[0].offsetLeft;
          var best = slides[near].offsetLeft - slides[0].offsetLeft;
          return Math.abs(target - track.scrollLeft) < Math.abs(best - track.scrollLeft) ? i : near;
        }, 0);
        render();
      }, 120);
    }, {passive: true});
    prev.addEventListener('click', function () { go(index - 1); });
    next.addEventListener('click', function () { go(index + 1); });
    track.addEventListener('keydown', function (e) {
      var to = {ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: slides.length - 1};
      if (Object.prototype.hasOwnProperty.call(to, e.key)) { e.preventDefault(); go(to[e.key]); }
    });
    controls.hidden = false;
    render();
  });
}());


(function () {
  var labels = document.querySelectorAll('[data-family-spots]');
  if (!labels.length) return;
  var en = document.documentElement.lang === 'en';
  fetch('https://oma-mahjong-default-rtdb.europe-west1.firebasedatabase.app/founders/count.json',
    {cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer'})
    .then(function (r) { if (!r.ok) throw new Error('Count unavailable'); return r.json(); })
    .then(function (count) {
      if (count === null) count = 0;
      if (!Number.isInteger(count) || count < 0 || count > 500) return;
      var left = 500 - count;
      var text = en
        ? (left === 0 ? 'All lifetime spots are taken.' : left === 1 ? '1 free lifetime Family Pass left.' : left + ' free lifetime Family Passes left.')
        : (left === 0 ? 'Alle levenslange plekken zijn vergeven.' : left === 1 ? 'Nog 1 levenslang gratis Familiepas.' : 'Nog ' + left + ' levenslang gratis Familiepassen.');
      labels.forEach(function (label) { label.textContent = text; });
    }).catch(function () {});
}());

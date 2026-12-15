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

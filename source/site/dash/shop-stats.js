/* Coins and the shop on the family dashboard (Dennis 2026-12-03: "how many coins players have, how much time they spend
   in the shop and what they buy").
   From app 1.90 every play event carries `co` (the coin balance at that moment); `coin` events say each change
   ({ d: +5 / -120, src }); `shop_open` / `shop_close` frame one visit ({ s seconds, tabs, buy, sp coins spent, short,
   play, why }); `shop_short` is an item tapped that cost more than they had ({ cat, id, p, need }).
   The balance is not in scores/ (its rules have no coins field), so it only shows once the player's app sends it. */
(function () {
  'use strict';
  const DAY = 864e5;
  const SRC_IN = { win: 'Levels', task: 'Dagtaken', chest: 'Schatkist', gift: 'Dagcadeau', cup: 'Weekbekers', bloom: 'Bijna-bloem', refund: 'Terugbetaald', other: 'Overig' };
  const SRC_OUT = { buy: 'Winkel', helper: 'Hulpen', gift_out: 'Cadeaus', postcard: 'Kaarten', other: 'Overig' };
  const TABS = { bord: 'Bord', muziek: 'Muziek', familie: 'Familie', hulpen: 'Hulpen' };
  const HELPERS = { peek: '👁️ Spieken', undo: '↩️ Terugleggen' };
  const e$ = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const p2 = n => String(n).padStart(2, '0');
  const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
  const dayTxt = t => new Date(t).toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' });
  const when = t => `${dayTxt(t)} ${p2(new Date(t).getHours())}:${p2(new Date(t).getMinutes())}`;
  const dur = s => s >= 3600 ? `${Math.floor(s / 3600)}u ${p2(Math.floor(s % 3600 / 60))}m` : `${Math.floor(s / 60)}:${p2(Math.round(s % 60))}`;
  const fmt = n => Math.round(n).toLocaleString('nl-NL');

  function itemName(cat, id) {
    if (cat === 'helper') return HELPERS[id] || id;
    const it = typeof findCatalogItem === 'function' ? findCatalogItem(cat, id) : null;
    return it ? `${it.icon ? it.icon + ' ' : ''}${it.nl}` : `${cat || ''} ${id || ''}`.trim() || 'iets';
  }
  const known = e => Number.isInteger(e.co);
  function balance(ev) { for (let i = ev.length - 1; i >= 0; i--) if (known(ev[i])) return { co: ev[i].co, t: ev[i].t }; return null; }
  const coinEv = (ev, since) => ev.filter(e => e.k === 'coin' && Number.isFinite(e.d) && e.t >= since);

  // the small card in the Statistieken row
  function kpi(ev) {
    const b = balance(ev);
    if (!b) return { val: '–', note: 'nog onbekend: zichtbaar zodra de app versie 1.90 of nieuwer heeft' };
    const wk = coinEv(ev, Date.now() - 7 * DAY), inn = wk.filter(e => e.d > 0).reduce((a, e) => a + e.d, 0), out = -wk.filter(e => e.d < 0).reduce((a, e) => a + e.d, 0);
    return { val: `🪙 ${fmt(b.co)}`, note: `laatste 7 dagen: +${fmt(inn)} verdiend · −${fmt(out)} uitgegeven` };
  }

  // the balance at the end of each day, last 30 days, from the first day it is known
  function series(ev, days = 30) {
    const last = new Map();
    for (const e of ev) if (known(e)) last.set(dayKey(e.t), { co: e.co, t: e.t });
    const out = [], today = new Date(); today.setHours(12, 0, 0, 0);
    let cur = null;
    const before = ev.filter(e => known(e) && e.t < today.getTime() - (days - 1) * DAY).pop();
    if (before) cur = before.co;
    for (let i = days - 1; i >= 0; i--) {
      const t = today.getTime() - i * DAY, k = dayKey(t);
      if (last.has(k)) cur = last.get(k).co;
      if (cur !== null) out.push({ t, co: cur });
    }
    return out;
  }
  function lineChart(pts) {
    if (pts.length < 2) return '';
    const W = 520, H = 150, padL = 40, padR = 46, padT = 10, padB = 22;
    const top = Math.max(...pts.map(p => p.co)), max = top <= 5 ? 5 : niceMax(top);
    const x = i => padL + (W - padL - padR) * i / (pts.length - 1), y = v => padT + (H - padT - padB) * (1 - v / max);
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Munten per dag, laatste ${pts.length} dagen"><g class="axis">`;
    for (let k = 0; k <= 4; k++) { const v = max * k / 4; s += `<line x1="${padL}" x2="${W - padR}" y1="${y(v)}" y2="${y(v)}"/><text x="${padL - 6}" y="${y(v) + 4}" text-anchor="end">${fmt(v)}</text>`; }
    [0, Math.floor((pts.length - 1) / 2), pts.length - 1].forEach(i => { s += `<text x="${x(i)}" y="${H - 6}" text-anchor="${i ? i === pts.length - 1 ? 'end' : 'middle' : 'start'}">${e$(new Date(pts[i].t).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' }))}</text>`; });
    s += '</g>';
    s += `<polyline class="coin-line" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${pts.map((p, i) => `${x(i).toFixed(1)},${y(p.co).toFixed(1)}`).join(' ')}"/>`;
    const L = pts[pts.length - 1];
    s += `<circle cx="${x(pts.length - 1)}" cy="${y(L.co)}" r="4" fill="var(--accent)" stroke="var(--surface)" stroke-width="2"/><text class="coin-end" x="${x(pts.length - 1) + 8}" y="${y(L.co) + 4}">${fmt(L.co)}</text>`;
    const gw = (W - padL - padR) / (pts.length - 1);
    pts.forEach((p, i) => { s += `<rect x="${x(i) - gw / 2}" y="${padT}" width="${gw}" height="${H - padT - padB}" fill="transparent" data-tip="${e$(`${dayTxt(p.t)}: ${fmt(p.co)} munten`)}"/>`; });
    return s + '</svg>';
  }

  function money(ev) {
    const c = coinEv(ev, Date.now() - 30 * DAY);
    if (!c.length) return '';
    const sum = (list, names) => { const m = new Map(); for (const e of list) { const k = names[e.src] ? e.src : 'other'; m.set(k, (m.get(k) || 0) + Math.abs(e.d)); } return [...m].sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td>${names[k]}</td><td class="num">${fmt(v)}</td></tr>`).join(''); };
    const inn = c.filter(e => e.d > 0), out = c.filter(e => e.d < 0);
    const tot = list => fmt(list.reduce((a, e) => a + Math.abs(e.d), 0));
    return `<h3>Verdiend en uitgegeven <small>laatste 30 dagen</small></h3><div class="shop-money">
      <table><thead><tr><th>Verdiend</th><th class="num">+${tot(inn)}</th></tr></thead><tbody>${sum(inn, SRC_IN) || '<tr><td colspan="2">niets</td></tr>'}</tbody></table>
      <table><thead><tr><th>Uitgegeven</th><th class="num">−${tot(out)}</th></tr></thead><tbody>${sum(out, SRC_OUT) || '<tr><td colspan="2">niets</td></tr>'}</tbody></table></div>`;
  }

  function visits(ev) {
    const all = ev.filter(e => e.k === 'shop_close' && Number.isFinite(e.s)), v = all.filter(e => e.t >= Date.now() - 30 * DAY);
    if (!all.length) return `<h3>Winkelbezoeken</h3><div class="empty">Nog geen bezoeken gemeten (vanaf app-versie 1.90).</div>`;
    if (!v.length) return `<h3>Winkelbezoeken</h3><div class="empty">Geen bezoek in de laatste 30 dagen (laatste: ${e$(when(all[all.length - 1].t))}).</div>`;
    const secs = v.map(e => e.s).sort((a, b) => a - b), total = secs.reduce((a, b) => a + b, 0), mid = secs.length >> 1, median = secs.length % 2 ? secs[mid] : (secs[mid - 1] + secs[mid]) / 2;
    const empty = v.filter(e => !e.buy).length, short = v.reduce((a, e) => a + (e.short || 0), 0);
    const tabN = new Map(); for (const e of v) for (const t of String(e.tabs || '').split(',').filter(Boolean)) tabN.set(t, (tabN.get(t) || 0) + 1);
    // which home label brought them in (app 1.93+: shop_open badge 'new' = ✨ Nieuw, 'free' = 🎁 Gratis)
    const opens = ev.filter(e => e.k === 'shop_open' && e.t >= Date.now() - 30 * DAY), via = { new: 0, free: 0 };
    for (const e of opens) if (via[e.badge] !== undefined) via[e.badge]++;
    const viaTxt = via.new || via.free ? `<div class="shop-tabs-seen">Via het label op Winkel: ${[[via.new, '✨ Nieuw'], [via.free, '🎁 Gratis']].filter(([n]) => n).map(([n, l]) => `${l} ${n}×`).join(' · ')} (van ${opens.length} keer open)</div>` : '';
    const stat = (val, lbl) => `<div><b>${val}</b><small>${lbl}</small></div>`;
    const rows = v.slice(-6).reverse().map(e => `<tr><td>${e$(when(e.t))}</td><td class="num">${dur(e.s)}</td><td>${e$(String(e.tabs || '').split(',').map(t => TABS[t] || t).join(', '))}</td><td>${e.buy ? `${e.buy} gekocht · ${fmt(e.sp || 0)} 🪙` : 'niets gekocht'}${e.short ? ` · ${e.short}× te duur` : ''}</td></tr>`).join('');
    return `<h3>Winkelbezoeken <small>laatste 30 dagen</small></h3>
      <div class="shop-nums">${stat(v.length + '×', 'bezoeken')}${stat(dur(total), 'totaal')}${stat(dur(median), 'meestal per bezoek')}${stat(`${empty}×`, 'niets gekocht')}${stat(`${short}×`, 'te duur getikt')}</div>
      <div class="shop-tabs-seen">Bekeken: ${[...tabN].sort((a, b) => b[1] - a[1]).map(([t, n]) => `${e$(TABS[t] || t)} ${n}×`).join(' · ')}</div>${viaTxt}
      <div class="shop-tbl"><table class="shop-visits"><thead><tr><th>Wanneer</th><th class="num">Tijd</th><th>Tabbladen</th><th>Resultaat</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  // Where a purchase happened (Dennis 2026-12-06: Seb sent a postcard and grandma took a free Spieken without a shop visit).
  // Inside a shop_open ... shop_close window = the shop. Outside it: postcards come from the hearts popup (after a level or at
  // home), free helpers from the "used up" popup during a level. Before app 1.90 visits were not logged, so it is unknown.
  function shopWindows(ev) {
    const w = []; let open = null;
    for (const e of ev) {
      if (e.k === 'shop_open') open = { a: e.t, b: Infinity, ses: e.ses };
      else if (e.k === 'shop_close' && open) { open.b = e.t; w.push(open); open = null; }
      else if (open && e.ses !== open.ses) { w.push(open); open = null; }   // the app was closed without a shop_close
    }
    if (open) w.push(open);
    return w;
  }
  function where(e, ev, i, wins) {
    if (wins.some(w => e.t >= w.a && e.t <= w.b && (!w.ses || e.ses === w.ses))) return '🛍️ Winkel';
    if (!known(e)) return '–';
    if (e.k === 'shop_postcard_out') {
      const prev = ev.slice(Math.max(0, i - 6), i).reverse().find(x => x.k === 'end' || x.k === 'open');
      return prev && prev.k === 'end' && e.t - prev.t < 10 * 60e3 ? '💌 Na een level' : '💌 Hartjes';
    }
    if (/_free$/.test(e.k)) return '🎮 In een level';
    return 'Elders';
  }
  const FREE = { peek_free: 'peek', undo_free: 'undo' };
  function bought(ev) {
    const wins = shopWindows(ev), list = [];
    ev.forEach((e, i) => { if (e.k === 'shop_buy' || (e.k === 'shop_gift_out' && e.p > 0) || e.k === 'shop_postcard_out' || FREE[e.k]) list.push([e, i]); });
    const last = list.slice(-12).reverse();
    const what = e => e.k === 'shop_gift_out' ? `🎁 ${e$(itemName(e.cat, e.id))} <small>cadeau</small>` : e.k === 'shop_postcard_out' ? `${e$(itemName('postcard', e.id))} <small>kaart</small>` : FREE[e.k] ? `${e$(HELPERS[FREE[e.k]])} <small>gratis</small>` : e$(itemName(e.cat, e.id));
    const price = e => FREE[e.k] ? 'gratis' : `${fmt(e.p || 0)} 🪙`;
    const rows = last.map(([e, i]) => `<tr><td>${e$(dayTxt(e.t))}</td><td>${what(e)}</td><td>${e$(where(e, ev, i, wins))}</td><td class="num">${price(e)}</td><td class="num">${known(e) ? fmt(e.co) + ' 🪙' : '–'}</td></tr>`).join('');
    return `<h3>Gekocht en opgehaald</h3>${last.length ? `<div class="shop-tbl"><table><thead><tr><th>Wanneer</th><th>Wat</th><th>Waar</th><th class="num">Prijs</th><th class="num">Over</th></tr></thead><tbody>${rows}</tbody></table></div><div class="shop-note">Waar: 💌 = via de hartjes, 🎮 = via de \"op\"-melding in een level, – = vóór app-versie 1.90 (toen nog niet bijgehouden).</div>` : '<div class="empty">Nog nooit iets gekocht of opgehaald.</div>'}`;
  }

  function tooDear(ev) {
    const list = ev.filter(e => e.k === 'shop_short' && e.t >= Date.now() - 30 * DAY);
    if (!list.length) return '';
    const m = new Map(); for (const e of list) { const k = e.cat + '/' + e.id; const r = m.get(k) || { e, n: 0 }; r.n++; r.e = e; m.set(k, r); }
    const rows = [...m.values()].sort((a, b) => b.n - a.n).slice(0, 6).map(({ e, n }) => `<tr><td>${e$(itemName(e.cat, e.id))}</td><td class="num">${fmt(e.p)} 🪙</td><td class="num">${fmt(Math.max(0, e.p - e.need))} 🪙</td><td class="num">${n}×</td></tr>`).join('');
    return `<h3>Wilde kopen, te duur <small>laatste 30 dagen</small></h3><div class="shop-tbl"><table><thead><tr><th>Wat</th><th class="num">Prijs</th><th class="num">Had</th><th class="num">Getikt</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  function render(el, ev) {
    if (!el) return;
    const b = balance(ev), chart = lineChart(series(ev));
    el.innerHTML = `<div class="shop-head">${b ? `Nu <b>🪙 ${fmt(b.co)}</b> <small>(${e$(when(b.t))})</small>` : 'Munten nog onbekend: de app stuurt ze vanaf versie 1.90.'}</div>`
      + (chart ? `<div class="coin-chart">${chart}</div>` : '')
      + money(ev) + visits(ev) + bought(ev) + tooDear(ev);
    if (typeof bindTips === 'function') bindTips(el);
  }

  // the live feed: a finished visit and a too-expensive tap get a line; coin events and shop_open stay out (too many)
  function feed(e) {
    if (e.k === 'shop_close') return ['🛍️', `Winkel bekeken ${dur(e.s || 0)} (${e$(String(e.tabs || '').split(',').map(t => TABS[t] || t).join(', '))}) · ${e.buy ? `${e.buy} gekocht voor ${fmt(e.sp || 0)} 🪙` : 'niets gekocht'}${e.short ? ` · ${e.short}× te duur` : ''}`];
    if (e.k === 'title_earned') return ['🏅', `Bijnaam verdiend: ${e$(itemName('title', e.id))}`];
    if (e.k === 'shop_short') return ['🪙', `Wilde ${e$(itemName(e.cat, e.id))} kopen (${fmt(e.p)} 🪙), had ${fmt(e.need)} te weinig`];
    return null;
  }
  const quiet = e => e.k === 'coin' || e.k === 'shop_open';

  window.DashShop = { kpi, render, feed, quiet, balance, series, where, shopWindows };
})();

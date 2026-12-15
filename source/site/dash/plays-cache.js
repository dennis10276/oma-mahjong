/* The play history, kept in this browser (Dennis, 2026-12-07). The free Firebase plan allows 10 GB of
   downloads a month, and the dashboard used to download the whole history (5.6 MB and growing) every time
   it opened or reconnected. Now each player's events are saved here (IndexedDB) and only newer ones are asked.

   This is safe because events are write-once (firebase/rules.json) and Firebase gives an event its key when
   it is uploaded: something played offline and uploaded days later still gets a new key, so "keys after the
   newest one I have" misses nothing. Only what someone removes by hand in the Firebase console can linger:
   so a player's history is downloaded in full again once a week. */
const DashCache = (() => {
  'use strict';
  const WEEK = 7 * 864e5, OVERLAP = 5 * 60e3, PARALLEL = 4;   // (a browser allows 6 connections at once; the live streams need some)
  const ABC = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';
  const isPushKey = key => /^-[-\w]{19}$/.test(key);
  // the first 8 characters of a Firebase key are the upload time
  const keyTime = key => [...key.slice(0, 8)].reduce((n, c) => n * 64 + ABC.indexOf(c), 0);
  const timeKey = t => { let key = ''; for (let i = 0; i < 8; i++) { key = ABC[t % 64] + key; t = Math.floor(t / 64); } return key; };
  // where to continue: a little before the newest event (the server's clocks differ a bit); null = no saved history
  function startKey(events) {
    let newest = '';
    for (const key in events || {}) if (key > newest && isPushKey(key)) newest = key;
    return newest ? timeKey(keyTime(newest) - OVERLAP) : null;
  }

  // ---------- saving in the browser (a browser that refuses just downloads everything again next time) ----------
  const done = req => new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
  async function openStore() {
    try {
      const req = indexedDB.open('oma-dash', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('plays', { keyPath: 'id' });
      return await done(req);
    } catch (e) { return null; }
  }

  /* url(path, query): the database address (dbUrl from rules.js: it adds the sign-in token, so the query must go
     through it; gluing '?...' after it gave '?auth=...?orderBy=...', which Firebase refuses with 400); skip(id): histories the dashboard never shows; onChange(): new events are in.
     plays: { <player>: { <key>: event } } */
  function create({ url, skip, onChange }) {
    const plays = {}, full = {};          // full: when a player's whole history was last downloaded
    let store = null, dirty = new Set(), saving = 0;

    async function load() {
      store = await openStore();
      if (!store) return;
      try { for (const row of await done(store.transaction('plays').objectStore('plays').getAll())) if (!skip(row.id)) { plays[row.id] = row.events; full[row.id] = row.full; } }
      catch (e) { store = null; }
    }
    function changed(id) {
      dirty.add(id);
      if (store && !saving) saving = setTimeout(save, 1000);
    }
    function save() {
      saving = 0;
      const ids = dirty; dirty = new Set();
      try {
        const rows = store.transaction('plays', 'readwrite').objectStore('plays');
        for (const id of ids) if (plays[id] && full[id]) rows.put({ id, full: full[id], events: plays[id] }); else rows.delete(id);
      } catch (e) { store = null; }
    }

    async function read(path, query = '') {
      if (typeof dbAuthReady === 'function') await dbAuthReady();   // a fresh token (it runs out after an hour)
      const r = await fetch(url(path, query), { cache: 'no-store' });
      if (!r.ok) throw new Error('database: ' + r.status);      // (never mistake a refusal for an empty history)
      return r.json();
    }
    const since = from => from ? `?orderBy=${encodeURIComponent('"$key"')}&startAt=${encodeURIComponent(JSON.stringify(from))}` : '';

    // new events of one player (null = removed from the database)
    function add(id, events) {
      let news = false;
      for (const [key, e] of Object.entries(events || {})) {
        const mine = plays[id] || (plays[id] = {});
        if (e === null ? key in mine : !(key in mine)) news = true;
        if (e === null) delete mine[key]; else mine[key] = e;
      }
      if (news) changed(id);
      return news;
    }
    // downloads what is new for one player; gives a function that puts it in
    async function fetchNew(id) {
      const from = Date.now() - (full[id] || 0) < WEEK ? startKey(plays[id]) : null;
      const had = new Set(Object.keys(plays[id] || {}));
      const got = await read('plays/' + encodeURIComponent(id), since(from)) || {};
      return () => {
        if (from) return add(id, got);
        for (const [key, e] of Object.entries(plays[id] || {})) if (!had.has(key)) got[key] = e;   // came in over the stream meanwhile
        if (!Object.keys(got).length) { const was = id in plays; if (was) { delete plays[id]; changed(id); } return was; }
        plays[id] = got; full[id] = Date.now(); changed(id);
        return true;
      };
    }
    // everything that came in is put in at once, so the page never draws half of it
    async function sync(ids, gone = []) {
      const queue = [...new Set(ids)], puts = []; let failed = null;
      await Promise.all(Array.from({ length: PARALLEL }, async () => {
        while (queue.length) try { puts.push(await fetchNew(queue.shift())); } catch (e) { failed = e; }
      }));
      let news = false;
      for (const id of gone) { delete plays[id]; delete full[id]; changed(id); news = true; }
      for (const put of puts) if (put()) news = true;
      if (news) onChange();
      if (failed) throw failed;
    }
    async function syncAll() {
      const list = Object.keys(await read('plays', '?shallow=true') || {}).filter(id => !skip(id));
      await sync(list, Object.keys(plays).filter(id => !list.includes(id)));
    }
    // the address for a live stream that starts where the saved history ends
    const streamUrl = id => url('plays/' + encodeURIComponent(id), since(startKey(plays[id])));

    return { plays, load, add, sync, syncAll, streamUrl };
  }
  return { create };
})();

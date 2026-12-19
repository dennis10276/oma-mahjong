/* Test helpers for Oma's Mahjong: a small web server for www/, a fake database (so tests never
   touch the real one), and shortcuts for setting up a player and playing a level. */
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const WWW = path.join(ROOT, 'www');
const CHROME = process.env.CHROME || ['/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find(f => fs.existsSync(f));
const TODAY = '2026-10-07';
const FIG_TOLD = require(path.join(WWW, 'js/features/shop/catalog.js')).SHOP_CATALOG.fig.filter(it => it.earnOnly || it.pass).map(it => it.id);
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const realToday = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BLANK = path.join(require('os').tmpdir(), 'omamj-blank.html');
fs.writeFileSync(BLANK, '<!doctype html><title>blank</title>');

// ---------- a static web server ----------
// It runs in its own thread: the engine tests (t_layouts) keep this process busy for many seconds,
// and a page loading in another test at that moment would otherwise time out.
// mounts: { '/play/': WWW } serves that url prefix from another folder (the dashboard loads ../play/js/rules.js)
const SERVER_CODE = `
const http = require('http'), fs = require('fs'), path = require('path'), { parentPort, workerData } = require('worker_threads');
const { dir, mounts, types, hang } = workerData;
const srv = http.createServer((req, res) => {
  if (hang.includes(req.url)) return;
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const m = Object.keys(mounts).find(pre => p.startsWith(pre));
  const base = m ? mounts[m] : dir, f = path.join(base, m ? p.slice(m.length) : p);
  if (!f.startsWith(base) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(res);
});
srv.listen(0, '127.0.0.1', () => parentPort.postMessage(srv.address().port));`;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' };
function serve(dir, mounts = {}, { hang = [] } = {}) {
  const { Worker } = require('worker_threads');
  return new Promise(resolve => {
    const w = new Worker(SERVER_CODE, { eval: true, workerData: { dir, mounts, types: TYPES, hang } });
    w.once('message', port => resolve({ url: `http://127.0.0.1:${port}/`, close: () => w.terminate() }));
  });
}

// ---------- a fake Firebase Realtime Database (REST + a one-shot event stream) ----------
class FakeDB {
  constructor(data = {}) { this.data = JSON.parse(JSON.stringify(data)); this.log = []; this.n = 0; }
  parts(p) { return p.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean); }
  get(p) { let v = this.data; for (const k of this.parts(p)) { if (v == null || typeof v !== 'object') return null; v = v[k]; } return v === undefined ? null : v; }
  set(p, val) {
    const ks = this.parts(p); if (!ks.length) { this.data = val || {}; return; }
    let o = this.data; for (const k of ks.slice(0, -1)) { if (typeof o[k] !== 'object' || o[k] === null) o[k] = {}; o = o[k]; }
    if (val === null) delete o[ks[ks.length - 1]]; else o[ks[ks.length - 1]] = val;
  }
  async handle(route) {
    const req = route.request(), u = new URL(req.url()), m = req.method();
    const p = u.pathname.replace(/\.json$/, '');
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,PUT,POST,PATCH,DELETE' };
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    let body = null;
    try { body = req.postData() ? JSON.parse(req.postData()) : null; } catch (e) { }
    const entry = { m, p, body, auth: u.searchParams.get('auth') || '', shallow: !!u.searchParams.get('shallow'), from: u.searchParams.get('startAt'), stream: (req.headers()['accept'] || '').includes('text/event-stream'), bytes: 0 };   // bytes: what this read sent back
    this.log.push(entry);
    // ?orderBy="$key"&startAt="-P8...": only the children whose key is that or later
    const read = () => {
      const all = this.get(p), from = entry.from && JSON.parse(entry.from);
      const v = from && all && typeof all === 'object' ? Object.fromEntries(Object.entries(all).filter(([k]) => k >= from)) : all;
      entry.bytes = JSON.stringify(v).length;
      return v;
    };
    if (entry.stream) {
      return route.fulfill({ status: 200, headers: { ...cors, 'Content-Type': 'text/event-stream' }, body: `event: put\ndata: ${JSON.stringify({ path: '/', data: read() })}\n\n` });
    }
    let out = null;
    if (m === 'GET') {
      out = read();
      if (u.searchParams.get('shallow') && out && typeof out === 'object') out = Object.fromEntries(Object.keys(out).map(k => [k, true]));
      entry.bytes = JSON.stringify(out).length;
    } else if (m === 'PUT') { body = FakeDB.sv(body); this.set(p, body); out = body; }
    // PATCH: every key is written on its own; a key with slashes is a deeper place (a multi-path update)
    else if (m === 'PATCH') { body = FakeDB.sv(body); for (const [k, v] of Object.entries(body || {})) this.set(p + '/' + k, v); out = body; }
    else if (m === 'POST') { const id = '-t' + String(++this.n).padStart(6, '0'); this.set(p + '/' + id, FakeDB.sv(body)); out = { name: id }; }
    else if (m === 'DELETE') { this.set(p, null); }
    return route.fulfill({ status: 200, headers: { ...cors, 'Content-Type': 'application/json' }, body: JSON.stringify(out) });
  }
  // { '.sv': 'timestamp' } becomes the time now, as in Firebase
  static sv(v) {
    if (!v || typeof v !== 'object') return v;
    if (v['.sv'] === 'timestamp') return Date.now();
    return Array.isArray(v) ? v.map(FakeDB.sv) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, FakeDB.sv(x)]));
  }
  plays(pid) { return Object.values(this.get('plays/' + pid) || {}).sort((a, b) => a.t - b.t); }
}

// ---------- a fake Firebase Authentication (anonymous accounts) ----------
// db.auth: { signUps, refreshes, fail } — set fail = true to make Google refuse
function fakeAuth(route, db) {
  const a = db.auth = db.auth || { signUps: 0, refreshes: 0, fail: false, n: 0 };
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'POST' };
  const req = route.request();
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  if (a.fail) return route.fulfill({ status: 503, headers: { ...cors, 'Content-Type': 'application/json' }, body: '{"error":{"message":"UNAVAILABLE"}}' });
  const json = o => route.fulfill({ status: 200, headers: { ...cors, 'Content-Type': 'application/json' }, body: JSON.stringify(o) });
  // Google login (Auth.google): a fake Google ID token is a JWT whose payload has { sub, email, nonce }; a.links = { sub: uid }
  if (req.url().includes('accounts:signInWithIdp')) {
    const b = JSON.parse(req.postData() || '{}'), gt = new URLSearchParams(b.postBody || '').get('id_token') || '';
    let g = {}; try { g = JSON.parse(Buffer.from(gt.split('.')[1], 'base64url').toString()); } catch (e) { }
    a.links = a.links || {}; a.idp = (a.idp || 0) + 1;
    const bad = msg => route.fulfill({ status: 400, headers: { ...cors, 'Content-Type': 'application/json' }, body: JSON.stringify({ error: { message: msg } }) });
    if (!g.sub) return bad('INVALID_IDP_RESPONSE');
    const me = b.idToken ? String(b.idToken).replace(/^tok-/, '').replace(/-[^-]+$/, '') : '';
    if (me && a.links[g.sub] && a.links[g.sub] !== me) return bad('FEDERATED_USER_ID_ALREADY_LINKED');
    const uid = me || a.links[g.sub] || 'u' + (++a.n);
    a.links[g.sub] = uid;
    return json({ idToken: 'tok-' + uid + '-g' + a.idp, refreshToken: 'ref-' + uid, expiresIn: '3600', localId: uid, email: g.email || '', federatedId: 'https://accounts.google.com/' + g.sub, providerId: 'google.com' });
  }
  if (req.url().includes('accounts:delete')) {
    const b = JSON.parse(req.postData() || '{}'); a.deleted = (a.deleted || []).concat(String(b.idToken || '').replace(/^tok-/, '').replace(/-[^-]+$/, ''));
    return json({});
  }
  if (req.url().includes('accounts:signUp')) {
    const uid = 'u' + (++a.n); a.signUps++;
    return json({ idToken: 'tok-' + uid + '-1', refreshToken: 'ref-' + uid, expiresIn: '3600', localId: uid });
  }
  const uid = String(new URLSearchParams(req.postData() || '').get('refresh_token') || '').replace(/^ref-/, ''); a.refreshes++;
  return json({ id_token: 'tok-' + uid + '-' + (a.refreshes + 1), refresh_token: 'ref-' + uid, expires_in: '3600', user_id: uid });
}

// ---------- browser + pages ----------
let browser = null, server = null;
async function setup() {
  browser = await chromium.launch({ executablePath: CHROME });
  server = await serve(WWW);
  return { browser, server };
}
async function teardown() { if (browser) await browser.close(); if (server) server.close(); }

/* A phone-sized page with a fresh player.
   state: saved progress (merged over sensible test defaults), db: FakeDB (a new one if omitted),
   lb: cached leaderboard entries, size: [w, h], ios: iPhone user agent, url: other start page,
   realDb: talk to the real database (online tests only, test- players only),
   tune: { RULES: {...}, HELP: {...} } changes the game's rules (js/rules.js) for this page,
   (a player has a name by default: from 1.83 a player past level 1 without one is asked before every level)
   news: the news file grandma's phone gets ({ updated, items }; default: up to date and empty) */
async function phone(opts = {}) {
  const [w, h] = opts.size || [390, 820];
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: opts.scale || 1, hasTouch: true, isMobile: true, ...(opts.ios ? { userAgent: IPHONE_UA } : {}) });
  const db = opts.db || new FakeDB({ scores: {} });
  if (!opts.realDb) await ctx.route(/^https:\/\/[^/]*firebasedatabase\.app\//, r => db.handle(r));
  // sign-in (js/core/auth.js) never reaches Google from a test: a fake that hands out numbered accounts
  if (!opts.realDb) await ctx.route(/^https:\/\/(identitytoolkit|securetoken)\.googleapis\.com\//, r => fakeAuth(r, db));   // a pattern, not a function: the browser then only asks this (sometimes busy) process about database requests
  if (opts.routes) for (const [pat, fn] of opts.routes) await ctx.route(pat, fn);
  // sign-in (js/core/auth.js) is off in tests unless a test turns it on (t_auth.js sets window.__fbKey itself):
  // many tests match database addresses exactly, without the ?auth= token
  await ctx.addInitScript(() => { if (typeof window.__fbKey !== 'string') window.__fbKey = ''; if (typeof window.__gClient !== 'string') window.__gClient = ''; if (!window.__move) window.__move = { on: false }; });   // the move (2.01 ships it on) only where a test switches it on
  if (opts.init) await ctx.addInitScript(opts.init, opts.initArg);   // runs before every page script, on every page of the context
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  // opts.day: another day than TODAY (e.g. a Thursday or a Sunday), also the default gift and welcome-card day
  const DAY = opts.day || TODAY;
  if (opts.clock !== false) await page.clock.setFixedTime(new Date(DAY + 'T15:00:00'));
  const url = opts.url || server.url;
  if (opts.state !== null) {
    // write the saved progress from an empty page of the same site first: if the game itself
    // were open, it could save its own state over ours while reloading
    await page.goto(url.startsWith('file:') ? 'file://' + BLANK : new URL('__blank__', url).href);
    // (sunV: 1 = the one-time move of a grandma's levels to her sunny route is done; tests of that move leave it out)
    // (figSeen: every earned piece of the figure was told already, so "Nieuw voor je poppetje!" stays away; its own tests set figSeen)
    const st = Object.assign({ name: 'Tester', figSeen: FIG_TOLD, sunV: 1, seenIntro: true, seenTray: true, seenDown: true, toolsSeen: true, ckCards: 99, oma70: false, sfx: false, music: false, vibrate: false, level: 5, since: TODAY, iosTip: true, giftDay: opts.clock === false ? realToday() : DAY, wbDay: opts.clock === false ? realToday() : DAY, seenSp: { gold: 1, gift: 1, joker: 1, joker2: 1, ice: 1, lock: 1, clock: 1, clockMoves: 1, trayPair: 1 } }, opts.state || {});
    await page.evaluate(([st, lb, today]) => {
      localStorage.clear(); localStorage.setItem('omamj.reset', today);
      localStorage.setItem('omamj.v1', JSON.stringify(st));
      if (lb) localStorage.setItem('omamj.lb', JSON.stringify(lb));
    }, [st, opts.lb || null, DAY]);
  }
  await page.goto(url);
  await page.waitForFunction(() => window.__mjReady === true, null, { timeout: 8000 });
  if (opts.tune) await tune(page, opts.tune);
  await sleep(300);
  page.db = db; page.ctx = ctx;
  return page;
}
// change the rules of a running game, e.g. tune(p, { HELP: { care: { nudge: { downS: 1 } } } })
function tune(page, changes) {
  return page.evaluate(ch => {
    const merge = (a, b) => { for (const k of Object.keys(b)) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') merge(a[k], b[k]); else a[k] = b[k]; } };
    const roots = { RULES, HELP };
    for (const [name, c] of Object.entries(ch)) merge(roots[name], c);
  }, changes);
}

// ---------- a grandma player (name starts with "Oma": every part of grandma mode is on unless switched off) ----------
// Her dashboard settings (cfg events in the fake database) turn off every part except her own levels, so a test sees her
// levels and nothing else changing the deal. t_golden_boards.js and t_saves.js share this.
const PARTS_OFF = ['gentle', 'adapt', 'retry', 'rescue', 'nudge', 'shuffleLater', 'lucky', 'keepTools', 'pro', 'news'];   // every PARTS id except levels
const GRANDMA = { name: 'OmaTest', pid: 'test-oma' };
const GRANDMA_CFG = Object.fromEntries(PARTS_OFF.map(p => [p, false]));
// dashboard settings {part: bool} as the events the game reads from plays/<cfg key> (a test- player's key is test-cfg-...)
const cfgEvents = cfg => Object.fromEntries(Object.entries(cfg).map(([k, v], i) => ['e' + i, { k: 'cfg', t: 1000 + i, [k]: v }]));
const cfgPath = pid => pid.startsWith('test-') ? 'test-cfg-' + pid.slice(5) : 'cfg-' + pid;

// ---------- playing ----------
const G = (page, fn, arg) => page.evaluate(fn, arg);
async function startLevel(page, L, fresh = true) {
  await page.evaluate(([L, fresh]) => { if (fresh) localStorage.removeItem('omamj.cur'); __mj.startLevel(L); }, [L, fresh]);
  // (a designed level, hard.js, may first be built: wait for it)
  await page.waitForFunction(L => !document.querySelector('#buildMsg') && __mj.G && __mj.G.key === 'L' + L, L, { timeout: 30000 });
  await sleep(700);
  await closeModal(page);
}
// a level of the sunny route (grandma/grandma.js): saved as 'Z<level>'
async function startSun(page, L, fresh = true) {
  await page.evaluate(([L, fresh]) => { if (fresh) localStorage.removeItem('omamj.cur'); __mj.startSun(L); }, [L, fresh]);
  await page.waitForFunction(L => __mj.G && __mj.G.key === 'Z' + L, L, { timeout: 30000 });
  await sleep(700);
  await closeModal(page);
}
async function closeModal(page) { await page.evaluate(() => { const m = document.querySelector('#modal'); if (m && !m.classList.contains('hidden') && document.querySelector('#mGo')) document.querySelector('#mGo').click(); }); }
/* Solve the current level with the built-in solver, tapping as fast as possible. */
async function solve(page, waitAfter = 3500) {
  const p = await page.evaluate(() => __mj.solveNow(80000));
  if (!p) return false;
  // a face-down tile is turned over by the first tap and taken by the second; in a peek pair (3 waiting, the
  // solver writes the face-down tile first and its twin next) the twin's tap takes both
  await page.evaluate(p => { p.forEach((m, k) => { const G = __mj.G; if (!G.alive[m]) return; __mj.onTap(m);
    const twinNext = p[k + 1] !== undefined && G.tiles[p[k + 1]].face === G.tiles[m].face && G.tray.length >= 3 && G.peek === m;
    if (G.alive[m] && !twinNext) __mj.onTap(m); }); }, p);
  await sleep(waitAfter);
  return true;
}
/* Tap free tiles whose picture is not in the tray and has no free twin, until the tray is full. */
async function fillTray(page) {
  for (let k = 0; k < 8; k++) {
    const r = await page.evaluate(() => {
      const G = __mj.G, L = __mj.Layouts;
      if (G.tray.length >= 4 || G.busy) return 'full';
      const tf = new Set(G.tray.map(t => G.tiles[t].face));
      const fr = G.tiles.map((t, i) => i).filter(i => G.alive[i] && !G.down[i] && L.isFree(i, G.alive, G.nb));
      const twin = i => fr.some(j => j !== i && G.tiles[j].face === G.tiles[i].face);
      const i = fr.find(i => !tf.has(G.tiles[i].face) && !twin(i)) ?? fr.find(i => !tf.has(G.tiles[i].face));
      if (i === undefined) return 'none';
      __mj.onTap(i); return G.tray.length;
    });
    await sleep(320);
    if (r === 'full' || r === 'none') break;
  }
  await sleep(900);
  return page.evaluate(() => __mj.G.tray.length);
}
const modal = page => page.evaluate(() => {
  const m = document.querySelector('#modal');
  if (!m || m.classList.contains('hidden')) return null;
  const h = document.querySelector('#modalBox h2');
  return { title: h ? h.textContent : '', buttons: [...document.querySelectorAll('#modalBox button')].map(b => b.id).filter(Boolean), text: document.querySelector('#modalBox').innerText };
});
const click = (page, sel) => page.evaluate(sel => { const e = document.querySelector(sel); if (!e) throw new Error('no element ' + sel); e.click(); }, sel);

/* The update bundle exactly as release.py builds it (body, css, scripts in load order). */
function buildBundle(v) {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const files = [...html.match(/FILES = \[([^\]]*)\]/)[1].matchAll(/'([^'?]+)'/g)].map(m => m[1]);
  const body = html.split('<body>')[1].split('<script id="boot">')[0];
  const js = files.map(f => fs.readFileSync(path.join(WWW, f), 'utf8').replace(/const APP_VERSION = '[^']*'/, `const APP_VERSION = '${v}'`));
  return { v, css: fs.readFileSync(path.join(WWW, 'style.css'), 'utf8'), body, js };
}

module.exports = { PARTS_OFF, GRANDMA, GRANDMA_CFG, cfgEvents, cfgPath, ROOT, WWW, CHROME, TODAY, IPHONE_UA, sleep, serve, FakeDB, setup, teardown, phone, tune, startLevel, startSun, closeModal, solve, fillTray, modal, click, buildBundle, get browser() { return browser; }, get server() { return server; } };

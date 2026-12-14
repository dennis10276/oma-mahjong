// A tiny in-memory stand-in for the Realtime Database (paths like 'a/b/c'), for the ledger tests.
'use strict';
module.exports = function fakeDb(init = {}) {
  const root = JSON.parse(JSON.stringify(init));
  const parts = p => p.split('/').filter(Boolean);
  const get = p => { let n = root; for (const k of parts(p)) { if (n == null || typeof n !== 'object') return null; n = n[k]; } return n === undefined ? null : JSON.parse(JSON.stringify(n)); };
  const set = (p, v) => {
    const ks = parts(p); let n = root;
    for (const k of ks.slice(0, -1)) { if (typeof n[k] !== 'object' || n[k] === null) n[k] = {}; n = n[k]; }
    if (v === null || v === undefined) delete n[ks[ks.length - 1]]; else n[ks[ks.length - 1]] = JSON.parse(JSON.stringify(v));
  };
  return {
    root,
    get: async p => get(p),
    set: async (p, v) => set(p, v),
    remove: async p => set(p, null),
    transaction: async (p, fn) => { const next = fn(get(p)); if (next !== undefined) set(p, next); return { committed: true, value: get(p) }; },
  };
};

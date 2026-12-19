/* Removing a player: one list of what belongs to them, used by the dashboard's "Speler verwijderen" (admin, now)
   and by the nightly job tools/process_deletions.js ("Mijn gegevens wissen" from the app, and anything the
   dashboard could not reach). Not in this list on purpose: their seat among the first 500 stays used (decided
   2026-12-14), and their recordings in the private archive are removed by the nightly job (git, not Firebase).

   remove(pid, io): io = { get(path, params) -> value|null, del(path), put(path, value) }; each may throw.
   Returns { done: [paths], failed: [[path, message]] }: every step is tried, so one refusal never leaves the rest. */
'use strict';

const RemovePlayer = (() => {
  // the player's own places (plays/gift-<pid> holds gifts sent to them, plays/cfg- and msg- their settings and old messages)
  const own = pid => [`scores/${pid}`, `hearts/${pid}`, `msgs/${pid}`, `myCircles/${pid}`, `blocks/${pid}`, `plays/${pid}`,
    `plays/cfg-${pid}`, `plays/msg-${pid}`, `plays/gift-${pid}`, `replays/${pid}`, `owners/${pid}`,
    `ops/site/playerIp/${pid}`,   // their last networks from website visits (functions/lib/site.js)
    `push/${pid}`];   // their phone's address for "someone passed you" seintjes (functions/lib/passed.js)

  async function remove(pid, io) {
    const done = [], failed = [];
    const step = async (what, fn) => { try { await fn(); done.push(what); } catch (e) { failed.push([what, String(e && e.message || e)]); } };
    const read = async (p, params) => { try { return await io.get(p, params); } catch (e) { failed.push([p, String(e && e.message || e)]); return null; } };
    const [hearts, msgs, circles, pidOf, plays] = await Promise.all([
      read('hearts', { shallow: 'true' }), read('msgs'), read('circles'), read('pidOf'), read('plays', { shallow: 'true' })]);
    // what they sent: hearts and messages in other players' inboxes (also the old public ones in plays/msg-*)
    for (const to of Object.keys(hearts || {})) if (to !== pid) await step(`hearts/${to}/${pid}`, () => io.del(`hearts/${to}/${pid}`));
    for (const [to, box] of Object.entries(msgs || {})) for (const [id, m] of Object.entries(box || {})) if (m && m.from === pid) await step(`msgs/${to}/${id}`, () => io.del(`msgs/${to}/${id}`));
    for (const key of Object.keys(plays || {}).filter(k => /^msg-/.test(k) && k !== `msg-${pid}`)) {
      const box = await read(`plays/${key}`) || {};
      for (const [id, m] of Object.entries(box)) if (m && m.from === pid) await step(`plays/${key}/${id}`, () => io.del(`plays/${key}/${id}`));
    }
    // their line in any circle (an owner's circle goes to the member who joined first; an empty one closes)
    for (const [cid, c] of Object.entries(circles || {})) {
      if (!c || !c.members || !c.members[pid]) continue;
      const rest = Object.entries(c.members).filter(([p]) => p !== pid).sort(([, a], [, b]) => (a.t || 0) - (b.t || 0));
      if (!rest.length) { await step(`circles/${cid}`, () => io.del(`circles/${cid}`)); continue; }
      await step(`circles/${cid}/members/${pid}`, async () => {
        await io.del(`circles/${cid}/members/${pid}`);
        await io.put(`circles/${cid}/n`, rest.length);
        if (c.owner === pid) await io.put(`circles/${cid}/owner`, rest[0][0]);
      });
    }
    // challenges (circles/challenge.js): the ones they sent go, and their result on anyone else's
    const chals = await read('challenges');
    for (const [code, ch] of Object.entries(chals || {})) {
      if (!ch) continue;
      if (ch.by === pid) await step(`challenges/${code}`, () => io.del(`challenges/${code}`));
      else if (ch.r && ch.r[pid]) await step(`challenges/${code}/r/${pid}`, () => io.del(`challenges/${code}/r/${pid}`));
    }
    for (const p of own(pid)) await step(p, () => io.del(p));
    // website visits linked to them (kept 30 days): the visit stays, their id and address go
    const trails = await read('ops/site/trail');
    for (const [day, list] of Object.entries(trails || {})) for (const [v, tr] of Object.entries(list || {})) {
      if (!tr || tr.pid !== pid) continue;
      for (const f of ['pid', 'ip', 'known']) if (tr[f] !== undefined) await step(`ops/site/trail/${day}/${v}/${f}`, () => io.del(`ops/site/trail/${day}/${v}/${f}`));
    }
    for (const [uid, p] of Object.entries(pidOf || {})) if (p === pid) await step(`pidOf/${uid}`, () => io.del(`pidOf/${uid}`));
    return { done, failed };
  }
  return { remove, own };
})();
if (typeof module !== 'undefined') module.exports = RemovePlayer;

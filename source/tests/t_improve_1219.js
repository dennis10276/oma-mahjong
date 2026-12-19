/* The 19 Dec sweep of small clumsy things (the owner picked them one by one, 2026-12-19). Each test fails on the code from
   before the fix: "1 dagen", the chest "in het menu", Spieken's seconds, Sluiten between the rare actions, music names cut
   at 360, half a row of levels at the top, "Geweldig, oma!" for everyone, the solo line and the small links on the win
   pop-up, the stars the family saw (steep only) and both routes on the card. Names are invented. */
'use strict';
const ON = [[/\/js\/rules\.js/, async route => { const res = await route.fetch(); route.fulfill({ response: res, body: (await res.text()) + '\nRULES.circles.on = true;\n' }); }]];
const stars = n => Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, i % 5 ? 3 : 2]));
const ONE = /(^|[^\d.,])1 (dagen|days|levels|plekken|places|spots|stenen|tiles|wins|winsten|weken|weeks|paren|pairs|zetten|moves|hearts|hartjes|players|spelers|tries|pogingen|munten|coins|minuten|minutes|uren|hours|sterren|stars|helpers|hulpen|nachten)\b/i;

module.exports = [
  {
    name: '19 Dec: no text says "1 dagen", "1 levels", "1 sterren" ... (every text with a number, both languages)',
    async run(t) {
      const p = await t.phone({ size: [392, 800] });
      const bad = await p.evaluate(re => {
        re = new RegExp(re, 'i'); const out = [];
        for (const [k, v] of Object.entries(TEXT)) {
          if (!Array.isArray(v)) continue;
          v.forEach((f, li) => {
            if (typeof f !== 'function') return;
            for (const args of [[1], [1, 1], [1, 1, 1], ['X', 1], [1, 'X'], ['X', 1, 1]]) {
              let s = ''; try { s = String(f(...args)).replace(/<[^>]+>/g, ''); } catch (e) { continue; }
              s = s.replace(/\b(van( de)?|of) 1 \S+/g, '');   // "3 van de 1 weken": a total, not a count
              if (re.test(s)) { out.push(`${k}/${li ? 'en' : 'nl'}: ${s.slice(0, 80)}`); break; }
            }
          });
        }
        return out;
      }, ONE.source);
      t.eq(bad, [], 'every number-text says one thing for 1');
    },
  },
  {
    name: '19 Dec: the chest line says where the chest is; Spieken says 4 seconds and lasts 4 seconds',
    async run(t) {
      const p = await t.phone({ size: [392, 800] });
      const r = await p.evaluate(() => ({ chest: TEXT.allTasksDone, peek: [...TEXT.shopHelpAbout_peek, ...TEXT.helperLine_peek], ms: SHOP_RULES.peek ? SHOP_RULES.peek.durationMs : null }));
      t.ok(/beginscherm/.test(r.chest[0]) && /home screen/.test(r.chest[1]) && !/in het menu|in the menu/.test(r.chest.join(' ')), 'the chest: on the home screen under Taken', r.chest);
      t.ok(r.peek.every(s => /4 (seconden|seconds)/.test(s)), 'Spieken: 4 seconds in every text', r.peek);
      t.eq(r.ms, 4000, 'and the helper really lasts 4 seconds');
    },
  },
  {
    name: '19 Dec: Settings: Sluiten right under "Hoe speel je?", the rare actions under it, "Mijn gegevens wissen" last',
    async run(t, { FakeDB, sleep }) {
      const p = await t.phone({ size: [392, 800], db: new FakeDB({ scores: {} }), routes: ON, state: { name: 'Daan', pid: 'pDaan' } });
      await p.evaluate(() => { try { closeModal(); } catch (e) { } openSettings(); }); await sleep(300);
      const r = await p.evaluate(() => {
        const how = document.querySelector('#mHow'), foot = document.querySelector('#modalBox .set-foot');
        const ids = foot ? [...foot.querySelectorAll('button, .version')].map(e => e.id || e.className) : [];
        return { next: how.nextElementSibling?.id, ids, close: Math.round(document.querySelector('#mClose').getBoundingClientRect().height) };
      });
      t.eq(r.next, 'mClose', 'Sluiten follows Hoe speel je?');
      t.ok(r.close >= 44, 'Sluiten is a full button', r);
      t.ok(r.ids.includes('mRestore') && r.ids.indexOf('mDelete') === r.ids.length - 2 && r.ids[r.ids.length - 1] === 'version', 'the footer: new phone ... delete last, then the version', r.ids);
    },
  },
  {
    name: '19 Dec: music names are never cut at 360 wide (they may take two lines)',
    async run(t, { sleep }) {
      for (const lang of ['nl', 'en']) {
        const p = await t.phone({ size: [360, 760], state: { lang, coins: 50, econV: 2 } });
        await p.evaluate(() => { try { closeModal(); } catch (e) { } shopTab = 'muziek'; show('shop'); }); await sleep(800);
        const cut = await p.evaluate(() => [...document.querySelectorAll('#shopView .scroll[data-tab="muziek"] .row-item .tx b, #shopView .scroll[data-tab="muziek"] .row-item .tx small')]
          .filter(e => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1).map(e => e.textContent));
        t.eq(cut, [], 'every name and line shows whole (' + lang + ')');
      }
    },
  },
  {
    name: '19 Dec: the levels page scrolls as one and opens on whole rows (no half row under the header)',
    async run(t, { sleep }) {
      for (const [lv, size] of [[62, [392, 800]], [62, [360, 740]], [130, [392, 800]]]) {
        const p = await t.phone({ size, state: { level: lv, sun: { level: 20 }, theme: 'sunflower', bg: 'sunfield', stars: stars(lv - 1) } });
        await p.evaluate(() => { try { closeModal(); } catch (e) { } show('levels'); }); await sleep(700);
        const r = await p.evaluate(() => {
          const sc = document.querySelector('#levels .scroll'), a = sc.getBoundingClientRect(), cur = document.querySelector('#levelGrid .current').getBoundingClientRect();
          return { holds: ['#levelGrid', '#lvRoute'].every(s => sc.contains(document.querySelector(s))), cut: [...document.querySelectorAll('#levelGrid > *')].map(e => e.getBoundingClientRect()).filter(q => q.top < a.top - 1 && q.bottom > a.top + 1).length,
            seen: cur.top >= a.top && cur.bottom <= a.bottom, scrolled: sc.scrollTop > 0 };
        });
        t.eq(r, { holds: true, cut: 0, seen: true, scrolled: true }, `level ${lv} at ${size[0]}: route chips and grid in one scroll, whole rows, my level in view`);
      }
    },
  },
  {
    name: '19 Dec: the win title: "Geweldig, oma!" only for oma, else the name; no solo line; the buttons are real buttons',
    async run(t, { startLevel, solve, sleep }) {
      const p = await t.phone({ size: [392, 800], state: { name: 'Daan', level: 20 } });
      const titles = async gp => p.evaluate(gp => { S.gp = gp; S.oma70 = !!gp; const seen = new Set(); for (let i = 0; i < 400; i++) seen.add(winTitle()); return [...seen]; }, gp);
      const plain = await titles('');
      t.ok(plain.includes('Geweldig, Daan!') && !plain.some(s => /oma|opa/i.test(s)), 'a normal player: her name, never oma', plain);
      const oma = await titles('oma');
      t.ok(oma.includes('Geweldig, oma!') && !oma.includes('Geweldig, Daan!'), 'oma: Geweldig, oma!', oma);
      await p.evaluate(() => { S.gp = ''; S.oma70 = false; save(); });
      await startLevel(p, 20); await solve(p, 1500);
      await p.waitForSelector('#wNext', { timeout: 15000 }); await sleep(1500);
      const r = await p.evaluate(() => ({ text: document.querySelector('#modalBox').innerText, btns: [...document.querySelectorAll('#modalBox .win-links button')].map(b => [b.id, Math.round(b.getBoundingClientRect().height)]) }));
      t.ok(!/Elke puzzel telt mee|Hele ranglijst/.test(r.text), 'no solo line, no ranking link in the middle', r.text);
      t.ok(r.btns.some(([id]) => id === 'wMenu') && r.btns.every(([, h]) => h >= 44), 'Menu (and Ranglijst) as buttons of 44 px or more', r.btns);
    },
  },
  {
    name: '19 Dec: the family sees every star (steep, sunny, daily) and both routes once both are played; the card shows both',
    async run(t, { FakeDB, sleep }) {
      const db = new FakeDB({ scores: { pRiet: { name: 'Riet', avatar: '👵', frame: 'none', points: 5000, level: 40, wk: '', wkPts: 0, wkV: 2, t: 1, stLv: 40, zLv: 22, sun: false } } });
      const p = await t.phone({ db, size: [392, 800], state: { name: 'Daan', pid: 'pDaan', level: 30, sun: { level: 15, stars: stars(14) }, stars: stars(29) } });
      await p.evaluate(() => pushScore()); await sleep(500);
      const mine = db.get('scores/pDaan'), want = await p.evaluate(() => [totalStars(), mainStars()]);
      t.ok(want[0] > want[1], 'sunny stars count on her own screens', want);
      t.eq([mine.stars, mine.stLv, mine.zLv], [want[0], 30, 15], 'the line has all her stars and both routes');
      await p.evaluate(() => fetchOnline()); await p.evaluate(() => { try { closeModal(); } catch (e) { } show('ranking'); }); await sleep(900);
      await p.evaluate(() => openRankCard('pRiet')); await sleep(500);
      const card = await p.evaluate(() => document.querySelector('#modalBox .rank-card')?.innerText.replace(/\s+/g, ' ') || '');
      t.ok(/⛰️ level 40 · 🌻 level 22/.test(card), 'Riet\'s card: both routes', card);
    },
  },
];

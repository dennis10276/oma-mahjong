const { chromium } = require('playwright');
const jobs = JSON.parse(process.argv[2]);
(async () => { const b = await chromium.launch();
  for (const j of jobs) {
    const p = await b.newPage({ viewport: { width: j.w, height: j.h }, deviceScaleFactor: j.dsf || 1 });
    await p.goto('http://localhost:8799/_art/art.html?' + new URLSearchParams(j.q));
    await p.waitForTimeout(600); await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: j.out, omitBackground: !!j.alpha });
    await p.close();
  }
  await b.close(); })();

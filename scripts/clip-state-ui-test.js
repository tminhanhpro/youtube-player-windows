'use strict';
// S4.5 — màu viền LIVE / PREVIEW ở Console và kéo thả đổi chỗ ô (main giả; lớp trạng thái gắn tay).
const fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const s = fs.readFileSync(path.join(__dirname, 'clip-card-ui-test.js'), 'utf8');
  const pop = fs.readFileSync(path.join(__dirname, 'master-pop-ui-test.js'), 'utf8');
  const clips = eval(s.match(/const clips = (".*");\n/)[1]);
  const init = pop.slice(pop.indexOf('addInitScript(') + 14, pop.indexOf('\n  });\n  await page.goto') + 4).replace("return 'KARAOKE'", "return 'FULL'").replace("if (m === 'initial')", () => clips);
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.addInitScript(eval('(' + init + ')'));
  await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html'));
  await p.waitForTimeout(700); await p.evaluate(() => window.__push()); await p.waitForTimeout(400);
  const color = cls => p.evaluate(c => { const e = document.querySelector('#clipGrid [data-slot="0"]'); e.classList.remove('live', 'prev'); e.classList.add(c); return getComputedStyle(e).borderTopColor; }, cls);
  assert.strictEqual(await color('live'), 'rgb(47, 191, 91)');
  assert.strictEqual(await color('prev'), 'rgb(255, 138, 31)');
  await p.dragAndDrop('#clipGrid [data-slot="0"]', '#clipGrid [data-slot="3"]');
  const moved = await p.evaluate(() => window.__calls.filter(c => /^clip(Move|Swap)$/.test(c[0])));
  assert.strictEqual(moved.length, 1, JSON.stringify(moved));
  await b.close();
  console.log('clip-state-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });

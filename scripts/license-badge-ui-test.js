'use strict';
// K21 — bộ đếm trên bảng điều khiển: đổi theo trạng thái; KARAOKE chỉ hiện khi gần chạm.
const assert = require('assert'), path = require('path'), { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  await p.setContent('<body class="m-full"><span id="homeBtn"></span><button id="projSave">Lưu</button><div class="card queue"><div class="qh">HÀNG ĐỢI</div></div></body>');
  await p.evaluate(() => { window.ytp = { call: async () => ({ locked: true, label: 'Bản Free', queue: 5, queueMax: 7, cheerLeft: 12 }), on: (c, f) => { window.__push = f; } }; });
  await p.addScriptTag({ path: path.join(__dirname, '..', 'renderer', 'licbadge.js') });
  const text = () => p.textContent('#licCounts');
  await p.waitForSelector('#licCounts');
  assert.strictEqual(await text(), 'hàng chờ 5/7 · cổ vũ còn 12');
  assert.ok(await p.locator('#projSave[data-pro]').count());
  await p.evaluate(() => { document.body.className = 'm-karaoke'; });
  await p.waitForTimeout(100);   // đợi lượt đọc licenseBadge do đổi chế độ xong
  await p.evaluate(() => window.__push({ snap: { queue: [1], queueMax: 7, cheerLeft: 40 } }));
  await p.waitForFunction(() => document.querySelector('#licCounts').hidden);
  await p.evaluate(() => window.__push({ snap: { queue: [1, 2, 3, 4, 5, 6], queueMax: 7, cheerLeft: 40 } }));
  assert.strictEqual(await text(), 'hàng chờ 6/7');
  await b.close(); console.log('license-badge-ui-test: OK');
})().catch(e => { console.error(e.message); process.exit(1); });

'use strict';
// U22.1a — ĐO chi phí vẽ nhóm «Tia tâm» (không chấm đạt/trượt): ms mỗi khung trên canvas 960×540, có ép đẩy lệnh vẽ (getImageData 1 điểm).
// Kèm 1 mẫu nhẹ để so. Chạy: node scripts/fx-ray-bench.js
const path = require('path');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  await page.addInitScript(() => { window.ytp = { on: () => {}, send: () => {}, call: async () => ({ on: false }) }; });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html'));
  for (const id of ['sk_tiatam_vang', 'sk_tiatam_dohong', 'sk_tiatam_cauvong', 'sk_tiatam_tho', 'sk_tia_trang']) {
    const r = await page.evaluate(i => {
      const d = window.ytpFx.get(i), c = document.createElement('canvas'); c.width = d.w; c.height = d.h; document.body.appendChild(c);
      const inst = d.make(c, { color: d.color }, { overlay: true, density: 1 }), g = c.getContext('2d');
      const run = n => { for (let k = 0; k < n; k++) { inst.frame(k / 30, 1 / 30); g.getImageData(0, 0, 1, 1); } };
      run(10); const times = [];
      for (let j = 0; j < 5; j++) { const t0 = performance.now(); run(20); times.push((performance.now() - t0) / 20); }
      c.remove(); times.sort((a, b) => a - b);
      return { size: d.w + 'x' + d.h, ms: times[2] };
    }, id);
    console.log(id.padEnd(20), r.size, r.ms.toFixed(2) + ' ms/khung');
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });

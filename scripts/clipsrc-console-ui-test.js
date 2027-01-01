'use strict';
// S5.2–S5.6 — hộp «Cài đặt nguồn» trong Console: đủ điều khiển từng tab, đủ 5 loại ô, nằm trong cửa sổ, không che Preview (main giả).
const fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const s = fs.readFileSync(path.join(__dirname, 'master-pop-ui-test.js'), 'utf8');
  const clips = "if (m === 'clipsList') { const sl = new Array(16).fill(null); ['local','image','tpl','fx','cam'].forEach((t, i) => { sl[i] = { id: 'k' + i, type: t, name: 'Ô ' + t, loop: true, audio: false, tplId: 'a', fxId: 'wave', deviceId: 'd' }; }); return { tabs: [{ id: 't1', name: 'Tab 1', color: '#e53935', slots: sl, count: 5, missingCount: 0 }], max: { tabs: 8, slots: 16 } }; }\n        if (m === 'initial')";
  const init = s.slice(s.indexOf('addInitScript(') + 14, s.indexOf('\n  });\n  await page.goto') + 4).replace("return 'KARAOKE'", "return 'FULL'").replace("if (m === 'initial')", () => clips);
  const want = {
    chung: ['#csName', '.cs-tags [data-n="7"]', '[data-v="preview"]', '[data-v="live"]', '[data-v="cut"]'],
    mau: ['#csCol_br', '#csCol_ct', '#csCol_sat', '#csCol_hue', '#csColReset'],
    vt: ['#csXf_zoom', '#csXf_dx', '#csXf_dy', '#csXf_rot', '#csXf_cl', '#csXf_cr', '#csXf_ct', '#csXf_cb', '#csXfReset'],
    key: ['#csKeyOn', '#csKeyColor', '#csKey_thresh', '#csKey_soft', '#csKey_spill', '#csKeyReset']
  };
  const types = ['Video', 'Ảnh', 'Template', 'Nền động', 'Camera'];
  const b = await chromium.launch(), errors = [];
  for (const [w, h] of [[1920, 1080], [1366, 768]]) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    p.on('pageerror', e => errors.push(String(e)));
    await p.addInitScript(eval('(' + init + ')'));
    await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html'));
    await p.waitForTimeout(700); await p.evaluate(() => window.__push()); await p.waitForTimeout(400);
    for (let i = 0; i < 5; i++) {
      await p.evaluate(id => window.__clipSrc.open(id), 'k' + i); await p.waitForTimeout(150);
      assert.strictEqual(await p.textContent('.clipsrc .cs-type'), types[i]);
      const tabs = await p.$$eval('.cs-tab', els => els.map(e => e.dataset.tab));
      for (const t of tabs) {
        await p.click('.cs-tab[data-tab="' + t + '"]'); await p.waitForTimeout(60);
        for (const sel of want[t] || []) assert.strictEqual(await p.locator('.clipsrc ' + sel).count(), 1, types[i] + ' ' + t + ' ' + sel);
        const over = await p.evaluate(() => { const e = document.querySelector('.clipsrc .cs-body'); return e.scrollWidth - e.clientWidth; });
        assert.ok(over <= 1, w + ' tràn ngang tab ' + t + ': ' + over);
      }
      const d = await p.locator('.dlg.clipsrc').boundingBox(), pv = await p.locator('#ledPrev').boundingBox(), ok = await p.locator('#csDone').boundingBox();
      assert.ok(d.x >= 0 && d.y >= 0 && d.x + d.width <= w && ok.y + ok.height <= h, w + ' hộp ra ngoài ' + JSON.stringify(d));
      assert.ok(d.x >= pv.x + pv.width || d.y >= pv.y + pv.height, w + ' hộp che Preview ' + JSON.stringify([d, pv]));
      if (i === 0) { await p.click('.cs-tab[data-tab="vt"]'); await p.screenshot({ path: '/tmp/vt' + w + '.png' }); }
      await p.click('#csDone');
    }
    await p.close();
  }
  assert.deepStrictEqual(errors, []);
  await b.close();
  console.log('clipsrc-console-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });

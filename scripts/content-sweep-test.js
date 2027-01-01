// SA.5c: Electron THẬT — quét MỌI ô LED FX và 163 mẫu Template, ô nào đứng yên là đỏ. Chạy: node … fx | tpl
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { _electron } = require('playwright');
const root = path.join(__dirname, '..'), part = process.argv[2] || 'all';
// Cuộn từng trang; chụp mọi ô đang hiện 3 lượt cách nhau ~450 ms.
async function sweep(page, sel) {
  const all = page.locator(sel), n = await all.count(), done = new Set(), still = [];
  for (let i = 0; i < n; i++) {
    if (done.has(i)) continue;
    await all.nth(i).evaluate(e => e.scrollIntoView({ block: 'start' })); await page.waitForTimeout(500);
    const vis = await all.evaluateAll(es => es.map((e, k) => { const r = e.getBoundingClientRect(), c = e.closest('.ledfx-grid,#litems').getBoundingClientRect(); return r.height > 0 && r.top >= c.top - 1 && r.bottom <= Math.min(c.bottom, innerHeight) + 1 ? k : -1; }).filter(k => k >= 0));
    const batch = [...new Set([i, ...vis])].filter(k => !done.has(k)), shots = [];
    for (let round = 0; round < 3; round++) { shots.push((await page.screenshot()).toString('base64')); await page.waitForTimeout(450); }
    // So từng vùng ô giữa 3 ảnh cả trang (nhanh hơn chụp từng ô).
    const same = await all.evaluateAll(async (es, [shots, batch]) => {
      const imgs = await Promise.all(shots.map(b => createImageBitmap(new Blob([Uint8Array.from(atob(b), c => c.charCodeAt(0))], { type: 'image/png' }))));
      const k = imgs[0].width / innerWidth, cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
      return batch.filter(i => {
        const r = es[i].getBoundingClientRect(); cv.width = Math.floor(r.width * k); cv.height = Math.floor(Math.min(r.height, innerHeight - r.top) * k);
        return new Set(imgs.map(im => { g.drawImage(im, r.left * k, r.top * k, cv.width, cv.height, 0, 0, cv.width, cv.height); return cv.toDataURL(); })).size < 2;
      });
    }, [shots, batch]);
    batch.forEach(k => done.add(k)); still.push(...same);
  }
  // S11.8t: quét cả trang nhiều ô cùng lúc có thể báo nhầm; ô bị báo đứng yên được cuộn ra giữa và đo lại riêng (3 ảnh, cách 600 ms).
  for (const k of still.splice(0)) {
    const one = all.nth(k); await one.evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(700);
    const seen = new Set();
    for (let round = 0; round < 3 && seen.size < 2; round++) { if (round) await page.waitForTimeout(600); seen.add((await one.screenshot()).toString('base64')); }
    if (seen.size < 2) still.push(k);
  }
  const names = await all.evaluateAll((es, s) => s.map(k => (es[k].closest('.ledfx-card,.item') || es[k]).textContent.trim()), still);
  return { total: n, checked: done.size, still: names };
}
(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'sled-'));
  const app = await _electron.launch({ executablePath: require(path.join(root, 'node_modules/electron')), args: [root, '--no-sandbox', '--user-data-dir=' + data] });
  const out = {};
  try {
    const win = await app.firstWindow(); await win.waitForSelector('#ledFxBtn', { state: 'visible', timeout: 30000 });
    await win.evaluate(() => window.ytp.call('licenseTrial', []));   // LED FX, soạn mẫu là tính năng Pro (K17/K19): máy mới cài phải bắt đầu dùng thử
    await win.waitForTimeout(1500); await win.evaluate(() => document.getElementById('obRoot')?.remove());
    if (part !== 'tpl') {
      await win.click('#ledFxBtn'); await win.waitForSelector('.ledfx-card');
      for (const tab of ['Visual LED', 'LED Effect', 'LED viền', 'Hiệu ứng màn']) {
        await win.evaluate(t => [...document.querySelectorAll('.ledfx button')].find(x => x.textContent === t).click(), tab); await win.waitForTimeout(800);
        out[tab] = await sweep(win, '.ledfx-view'); console.log(tab, JSON.stringify(out[tab]));
      }
    }
    if (part !== 'fx') {
      const [ed] = await Promise.all([app.waitForEvent('window'), win.click('#tplTopBtn')]);
      await ed.waitForSelector('#litems .thumb > *', { timeout: 30000 }); await ed.waitForTimeout(1500);
      out.Template = await sweep(ed, '#litems .item[data-builtin="1"] .thumb'); console.log('Template', JSON.stringify(out.Template));
    }
    for (const [k, r] of Object.entries(out)) { assert.equal(r.total, { 'Visual LED': 5, 'LED Effect': 204, 'LED viền': 30, 'Hiệu ứng màn': 30, Template: 163 }[k], k); assert.equal(r.checked, r.total, k); assert.deepStrictEqual(r.still, [], k + ' có ô đứng yên'); }
    console.log('content-sweep-test', part, 'đạt');
  } finally { await app.close(); }
})().catch(e => { console.error(String(e.message || e).split('\n').slice(0, 8).join('\n')); process.exit(1); });

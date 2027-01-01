// SA.5: chạy app Electron THẬT — nút LED FX/Template thấy được, số ô đúng, ô đang hiện phải chuyển động.
// Chưa gồm: Preview, Program, cửa sổ TV/LED.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { _electron } = require('playwright');
const root = path.join(__dirname, '..');
async function still(page, sel, max) {
  const all = page.locator(sel), bad = []; let checked = 0;
  for (let i = 0, n = await all.count(); i < n && checked < max; i++) {
    const el = all.nth(i);
    const vis = await el.evaluate(e => { const r = e.getBoundingClientRect(), c = e.closest('.ledfx-grid,#litems').getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.top >= c.top && r.bottom <= Math.min(c.bottom, innerHeight); });
    if (!vis) continue;
    checked++; const s = [];
    for (let k = 0; k < 3; k++) { s.push((await el.screenshot()).toString('base64')); await page.waitForTimeout(350); }
    if (new Set(s).size < 2) bad.push(i);
  }
  return { checked, bad };
}
(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'sled-'));
  const app = await _electron.launch({ executablePath: require(path.join(root, 'node_modules/electron')), args: [root, '--no-sandbox', '--user-data-dir=' + data] });
  try {
    const win = await app.firstWindow(); await win.waitForSelector('#ledFxBtn', { state: 'visible', timeout: 30000 });
    await win.evaluate(() => window.ytp.call('licenseTrial', []));   // LED FX, soạn mẫu là tính năng Pro (K17/K19): máy mới cài phải bắt đầu dùng thử
    console.log('cài mới → chế độ', await win.textContent('#modeLbl'), '· thấy nút LED FX, Template:', await win.isVisible('#tplTopBtn'));
    await win.waitForTimeout(1500); await win.evaluate(() => document.getElementById('obRoot')?.remove());   // lớp hướng dẫn lần đầu
    await win.click('#ledFxBtn'); await win.waitForSelector('.ledfx-card'); await win.waitForTimeout(1500);
    const fxN = await win.locator('.ledfx-card').count(), a = await still(win, '.ledfx-view', 8);
    console.log('LED FX: ô', fxN, '· đã soi', a.checked, '· đứng yên', a.bad.length);
    await win.evaluate(() => document.getElementById('ledFxBtn').click());
    const [ed] = await Promise.all([app.waitForEvent('window'), win.click('#tplTopBtn')]);
    await ed.waitForSelector('#litems .thumb > *', { timeout: 30000 }); await ed.waitForTimeout(1500);
    const n = await ed.locator('#litems .item[data-builtin="1"]').count(), b = await still(ed, '#litems .thumb', 8);
    console.log('Template: mẫu', n, '· đã soi', b.checked, '· đứng yên', b.bad.length);
    assert.equal(n, 163); assert.ok(a.checked > 0 && b.checked > 0); assert.deepStrictEqual([a.bad, b.bad], [[], []]);
    console.log('content-visible-test: đạt');
  } finally { await app.close(); }
})().catch(e => { console.error(String(e.message || e).split('\n').slice(0, 6).join('\n')); process.exit(1); });

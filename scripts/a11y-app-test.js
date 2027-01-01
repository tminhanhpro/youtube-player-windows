// S11.2 — app Electron thật (FULL): nút dùng Tab có vòng focus cam; mọi nút/ô đang thấy đều có tên; chữ trên nền đỏ ≥ 4.5:1.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { _electron } = require('playwright');
const root = path.join(__dirname, '..');
(async () => {
  const app = await _electron.launch({ executablePath: require(path.join(root, 'node_modules/electron')), args: [root, '--no-sandbox', '--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'sled-'))] });
  try {
    const w = await app.firstWindow(); await w.waitForSelector('#ledFxBtn', { state: 'visible', timeout: 30000 });
    await w.waitForTimeout(1500); await w.keyboard.press('Escape'); await w.waitForTimeout(500);
    for (let i = 0; i < 4; i++) await w.keyboard.press('Tab');
    const ring = await w.evaluate(() => getComputedStyle(document.activeElement).boxShadow);
    assert.ok(ring.includes('rgb(255, 138, 31)'), 'vòng focus cam: ' + ring);
    const bad = await w.evaluate(() => [...document.querySelectorAll('button,input,select')].filter(e => e.getBoundingClientRect().width && !(e.textContent.trim() || e.getAttribute('aria-label') || e.title || e.labels?.length || e.placeholder)).map(e => e.id || e.className));
    assert.deepEqual(bad, [], 'thiếu tên');
    const cr = await w.evaluate(() => { const l = c => { const [r, g, b] = c.match(/\d+/g).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
      return ['#catBtn', '#scrOn'].map(s => { const e = document.querySelector(s), cs = getComputedStyle(e); return (1.05) / (l(cs.backgroundColor) + .05); }); });
    assert.ok(cr.every(v => v >= 4.5), 'tương phản ' + cr);
    console.log('a11y-app-test: đạt');
  } finally { await app.close(); }
})().catch(e => { console.error(e.message); process.exit(1); });

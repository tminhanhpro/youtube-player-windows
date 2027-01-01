// SA.5b: Electron THẬT — LED FX và Template phải chuyển động ở Preview, Program và cửa sổ TV/LED (màn thứ hai giả lập).
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { _electron } = require('playwright');
const root = path.join(__dirname, '..');
async function moving(page, sel) {
  const el = page.locator(sel).first();
  if (!(await el.isVisible())) return 'không thấy';
  const s = [];
  for (let k = 0; k < 3; k++) { s.push((await el.screenshot()).toString('base64')); await page.waitForTimeout(450); }
  return new Set(s).size > 1 ? 'chuyển động' : 'ĐỨNG YÊN';
}
(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'sled-'));
  const app = await _electron.launch({ executablePath: require(path.join(root, 'node_modules/electron')), args: [root, '--no-sandbox', '--user-data-dir=' + data] });
  const out = {};
  try {
    await app.evaluate(({ screen }) => {
      const a = screen.getPrimaryDisplay(), b = { ...a, id: a.id + 1, bounds: { x: a.bounds.width, y: 0, width: 1280, height: 720 } };
      b.workArea = b.bounds; screen.getAllDisplays = () => [a, b];
    });
    const win = await app.firstWindow(); await win.waitForSelector('#ledFxBtn', { state: 'visible', timeout: 30000 });
    await win.evaluate(() => window.ytp.call('licenseTrial', []));   // LED FX, soạn mẫu là tính năng Pro (K17/K19): máy mới cài phải bắt đầu dùng thử
    await win.waitForTimeout(1500); await win.evaluate(() => document.getElementById('obRoot')?.remove());
    const call = (c, ...a) => win.evaluate(([c, a]) => window.ytp.call(c, a), [c, a]);
    await win.evaluate(() => { if (!document.getElementById('ledPrev').offsetParent) document.getElementById('ledToggle').click(); });
    const known = app.windows().length;
    const r = await call('tvOpen'); await win.waitForTimeout(2500);
    const tv = app.windows().find(w => /tv\.html/.test(w.url()));
    console.log('mở TV:', JSON.stringify({ ok: r && r.ok, windows: [known, app.windows().length], tv: !!tv }));
    const fx = (await call('fxovList'))[0];
    console.log('LED FX', fx.id, JSON.stringify((await call('fxovOn', fx.id)).ok)); await win.waitForTimeout(1500);
    out['LED FX · Program'] = await moving(win, '#vbox');
    out['LED FX · TV'] = tv ? await moving(tv, 'body') : 'không mở được';
    await call('fxovOff');
    for (const id of ['vuquy-do-hy', 'tan-hon-vang']) {
      const t = await call('tplGet', id), d = (await call('tplResolve', t)) || t;
      console.log(id, 'preview', JSON.stringify(await call('tplToPreview', d))); await win.waitForTimeout(2000);
      out[id + ' · Preview'] = await moving(win, '#ledPrev');
      console.log(id, 'led', JSON.stringify(await call('tplToLed', d))); await win.waitForTimeout(2500);
      out[id + ' · Program'] = await moving(win, '#vbox');
      out[id + ' · TV'] = tv ? await moving(tv, 'body') : 'không mở được';
    }
    console.table(out);
    assert.deepStrictEqual(Object.entries(out).filter(e => e[1] !== 'chuyển động'), []);
    console.log('content-live-test: đạt');
  } finally { await app.close(); }
})().catch(e => { console.error(String(e.message || e).split('\n').slice(0, 14).join('\n')); process.exit(1); });

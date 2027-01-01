// S2.2: FULL/SMIX có cụm trái đúng thứ tự, ẩn chữ thừa, remote xuống thanh dưới; KARAOKE như cũ.
const assert = require('assert'), path = require('path'), os = require('os'), { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), errors = [];
  for (const mode of ['FULL', 'SMIX', 'KARAOKE']) {
    const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); p.on('pageerror', e => errors.push(String(e)));
    await p.addInitScript(m => { window.ytp = { on: () => () => {}, send() {}, call: async n => n === 'getMode' ? m : n === 'licenseBadge' ? { label: 'Dùng thử còn 5 ngày' } : n === 'initial' ? { cats: [], favs: [], search: { query: '', results: [] } } : null }; }, mode);
    await p.goto('file://' + path.join(__dirname, '../renderer/dashboard.html')); await p.waitForTimeout(600);
    const x = s => p.evaluate(q => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? r.x : null; }, s);
    if (mode === 'KARAOKE') { assert.strictEqual(await x('#licChip'), null); assert.notStrictEqual(await x('#remote'), null); continue; }
    const xs = []; for (const s of ['#homeBtn', '#licChip', '#modeBtn', '#ledFxBtn', '#tplTopBtn']) xs.push(await x(s));
    assert.ok(xs.every(v => v !== null) && xs.every((v, i) => !i || v > xs[i - 1]), mode + ' thứ tự ' + xs);
    for (const s of ['.top .tag', '.top .brand', '#remote', '#modeBtn .mlbl']) assert.strictEqual(await x(s), null, s);
    assert.strictEqual(await p.textContent('#licChip'), 'Dùng thử: còn 5 ngày');
    assert.strictEqual(await p.textContent('#sbRemote'), await p.textContent('#remote'));
    await p.screenshot({ path: path.join(os.tmpdir(), 'topleft.png'), clip: { x: 0, y: 0, width: 1920, height: 100 } });
  }
  assert.deepStrictEqual(errors, []); await b.close(); console.log('topleft-ui-test: đạt');
})().catch(e => { console.error(e.message.split('\n').slice(0, 8).join('\n')); process.exit(1); });

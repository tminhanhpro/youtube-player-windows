// S2.4: Hot · LED FX · Map LED · Template đúng thứ tự; popover Thể loại chọn/thêm/sửa/xoá/khôi phục gọi đúng lệnh; KARAOKE không hiện.
const assert = require('assert'), path = require('path'), os = require('os'), { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), errors = [];
  const open = async (mode, w, h) => {
    const p = await b.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', e => errors.push(String(e)));
    await p.addInitScript(m => { window.__calls = []; window.ytp = { on: () => () => {}, send() {}, call: async (n, a) => { window.__calls.push([n, a || []]); return n === 'getMode' ? m : n === 'initial' ? { cats: ['Bolero', 'Nhạc Trẻ', 'Remix', 'Trữ Tình'].map(x => ({ name: x, q: x })), favs: [], search: { query: '', results: [] } } : n === 'catsReset' ? 0 : null; } }; }, mode);
    await p.goto('file://' + path.join(__dirname, '../renderer/dashboard.html')); await p.waitForTimeout(800);
    return p;
  };
  const called = (p, n) => p.evaluate(n => window.__calls.filter(c => c[0] === n).map(c => c[1]), n);
  for (const [mode, w, h] of [['FULL', 1920, 1080], ['FULL', 1366, 768], ['SMIX', 1920, 1080]]) {
    const p = await open(mode, w, h), tag = mode + ' ' + w + ': ';
    const xs = [];
    for (const s of ['#modeBtn', '#hotBtn', '#ledFxBtn', '#mapTopBtn', '#tplTopBtn']) { const r = await p.locator(s).boundingBox(); assert.ok(r && r.x + r.width <= w, tag + s + ' nhìn thấy'); xs.push(r.x); }
    assert.deepStrictEqual(xs, [...xs].sort((a, c) => a - c), tag + 'thứ tự');
    await p.click('#hotBtn'); assert.strictEqual(await p.locator('#s-pop-hot .hot-cat').count(), 4, tag + 'đủ thể loại');
    await p.screenshot({ path: path.join(os.tmpdir(), `hot-${mode}-${w}.png`) });
    await p.click('#s-pop-hot .hot-cat >> text=Remix'); await p.waitForTimeout(100);
    assert.deepStrictEqual(await called(p, 'tvSearch'), [['Remix']], tag + 'chọn thể loại thì tìm');
    assert.strictEqual(await p.locator('#s-pop-hot').count(), 0, tag + 'chọn xong đóng');
    await p.click('#hotBtn'); await p.click('#hotEdit'); assert.strictEqual(await p.locator('#s-pop-hot .hot-op').count(), 8);
    await p.screenshot({ path: path.join(os.tmpdir(), `hot-edit-${mode}-${w}.png`) });
    await p.click('#hotReset'); await p.waitForTimeout(100); assert.strictEqual((await called(p, 'catsReset')).length, 1, tag + 'khôi phục');
    await p.click('#s-pop-hot .hot-op.del >> nth=0'); await p.waitForTimeout(150); await p.click('#modal button >> text=XOÁ'); await p.waitForTimeout(100);
    assert.deepStrictEqual(await called(p, 'catDelete'), [[0, 'Bolero']], tag + 'xoá');
    await p.click('#hotBtn'); await p.click('#hotEdit'); await p.click('#s-pop-hot .hot-op.edt >> nth=1'); await p.fill('#catRenameInput', 'Nhạc Sàn'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
    assert.deepStrictEqual(await called(p, 'catRename'), [[1, 'Nhạc Trẻ', 'Nhạc Sàn']], tag + 'đổi tên');
    await p.reload(); await p.waitForTimeout(800);
    await p.click('#hotBtn'); await p.click('#hotAdd'); assert.ok(await p.locator('input[placeholder="Ví dụ: Nhạc không lời"]').isVisible(), tag + 'hộp thêm');
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    await p.click('#mapTopBtn'); await p.waitForTimeout(100); await p.click('#mpOpen'); await p.waitForTimeout(100); assert.strictEqual((await called(p, 'ledMapOpen')).length, 1, tag + 'mở Map LED');
    await p.close();
  }
  const k = await open('KARAOKE', 1920, 1080);
  for (const s of ['#hotBtn', '#mapTopBtn']) assert.strictEqual(await k.locator(s).isVisible(), false, 'KARAOKE không hiện ' + s);
  assert.deepStrictEqual(errors, []); await b.close(); console.log('topgroup-ui-test: đạt');
})().catch(e => { console.error(e.message.split('\n').slice(0, 12).join('\n')); process.exit(1); });

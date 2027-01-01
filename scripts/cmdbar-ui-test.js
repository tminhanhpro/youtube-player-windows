// S2.5 + S2.6: 11 nút đúng thứ tự, không tràn; mỗi nút bấm đúng nút cũ; «Thêm» chứa đủ mọi phần tử cũ; KARAOKE trả về chỗ cũ.
const assert = require('assert'), path = require('path'), os = require('os'), { chromium } = require('playwright');
const IDS = ['cmdAuto', 'cmdLive', 'cmdRec', 'cmdReplay', 'cmdLed', 'cmdTv2', 'cmdStandby', 'cmdLong', 'cmdOff', 'cmdChat', 'cmdMore'];
const OLD = { cmdAuto: 'ledSysAuto', cmdLive: 'ledSysLive', cmdRec: 'ledSysRec', cmdReplay: 'ledSysReplay', cmdLed: 'scrOn', cmdTv2: 'ledTv2', cmdStandby: 'scrStandby', cmdLong: 'ledSysLong', cmdOff: 'ledSysOff', cmdChat: 'prepChat' };
const KEPT = ['projNew', 'projSave', 'projOpen', 'prepBtn', 'prepTest', 'prepCheck', 'prepSupport', 't-fav', 't-bnr', 't-lib', 't-sfx', 't-deck', 't-dl', 'outChip', 'liveSw', 'b-mc', 'b-fade', 'qrBtn', 'gear', 'themeBtn', 'netText'];
(async () => {
  const b = await chromium.launch(), errors = [];
  const open = async (mode, w, h) => {
    const p = await b.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', e => errors.push(String(e)));
    await p.addInitScript(m => { window.ytp = { on: () => () => {}, send() {}, call: async n => n === 'getMode' ? m : n === 'initial' ? { cats: [], favs: [], search: { query: '', results: [] } } : null }; }, mode);
    await p.goto('file://' + path.join(__dirname, '../renderer/dashboard.html')); await p.waitForTimeout(800);
    return p;
  };
  for (const [mode, w, h] of [['FULL', 1920, 1080], ['FULL', 1366, 768], ['SMIX', 1920, 1080], ['SMIX', 1366, 768], ['FULL', 1280, 720]]) {
    const p = await open(mode, w, h), tag = mode + ' ' + w + ': ';
    const want = mode === 'FULL' ? IDS : ['cmdLed', 'cmdTv2', 'cmdStandby', 'cmdOff', 'cmdChat', 'cmdMore'];
    const xs = [];
    for (const id of want) { const r = await p.locator('#' + id).boundingBox(); assert.ok(r && r.x + r.width <= w, tag + id + ' nhìn thấy trọn'); xs.push(r.x); }
    assert.deepStrictEqual(xs, [...xs].sort((a, c) => a - c), tag + 'thứ tự');
    await p.screenshot({ path: path.join(os.tmpdir(), `bar-${mode}-${w}.png`) });
    for (const id of want) {
      if (!OLD[id]) continue;
      const hit = await p.evaluate(([id, old]) => { let n = 0; const t = document.getElementById(old), f = e => { if (e.target.closest('#' + old)) { n++; e.stopImmediatePropagation(); e.preventDefault(); } }; if (!t) return -1; window.addEventListener('click', f, true); document.getElementById(id).click(); window.removeEventListener('click', f, true); return n; }, [id, OLD[id]]);
      assert.strictEqual(hit, 1, tag + id + ' phải bấm ' + OLD[id]);
    }
    assert.strictEqual(await p.evaluate(ids => ids.filter(i => !document.querySelector('#moreBox #' + i)).join(), KEPT), '', tag + 'thiếu trong «Thêm»');
    const tips = await p.evaluate(() => ['hotBtn', 'ledFxBtn', 'mapTopBtn', 'tplTopBtn', 'cmdAuto', 'cmdLive', 'cmdRec', 'cmdReplay', 'cmdLed', 'cmdTv2', 'cmdStandby', 'cmdLong', 'cmdOff', 'cmdChat', 'cmdMore'].map(i => { const e = document.getElementById(i); return e.getAttribute('title') || e.dataset.tip || e.dataset.tooltip || e.dataset.sTip || ''; }));
    assert.strictEqual(new Set(tips.filter(t => t.length > 10)).size, 15, tag + 'mỗi nút một chú thích riêng ' + JSON.stringify(tips));
    await p.click('#cmdMore'); assert.ok(await p.locator('#moreBox').isVisible(), tag + 'mở Thêm');
    await p.screenshot({ path: path.join(os.tmpdir(), `more-${mode}-${w}.png`) });
    await p.keyboard.press('Escape'); assert.strictEqual(await p.locator('#moreBox').isVisible(), false, tag + 'Esc đóng');
    await p.close();
  }
  const k = await open('KARAOKE', 1920, 1080);
  assert.strictEqual(await k.evaluate(() => document.querySelectorAll('#moreBox>*').length), 0, 'KARAOKE: menu rỗng');
  for (const id of ['gear', 'qrBtn', 't-fav', 'b-mc']) assert.ok(await k.locator('#' + id).isVisible(), 'KARAOKE vẫn thấy ' + id);
  assert.strictEqual(await k.locator('#cmdBar').isVisible(), false);
  assert.deepStrictEqual(errors, []); await b.close(); console.log('cmdbar-ui-test: đạt');
})().catch(e => { console.error(e.message.split('\n').slice(0, 12).join('\n')); process.exit(1); });

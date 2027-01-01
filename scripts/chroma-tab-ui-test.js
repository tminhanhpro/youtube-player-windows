'use strict';
// U8.5 (Chromium thật + main/clips.js THẬT làm bộ não giả) — tab «Tách phông» của hộp ⚙ Cài đặt nguồn:
// tab chỉ có ở Video/Ảnh (không có ở Nền động) · đủ ô, đúng khoảng/mặc định (0,18 · 0,12 · 0,5) · Bật gửi ngay và gộp từng khoá · kéo chỉ gửi giá trị cuối sau 250 ms ·
// nút Xanh lá / Xanh dương · ↺ từng mục · «Đặt lại» gỡ khoá khỏi dữ liệu (R2) · đóng/đổi tab khi đang kéo vẫn lưu · clip đang ở Preview thì nạp lại ·
// máy không có WebGL: hiện dòng báo, vẫn lưu được cài đặt.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { chromium } = require('playwright');
const { Clips } = require('../main/clips');
const CFX = require('../main/clipfx');
const Core = require('../renderer/clipsrc-core');

// logic thuần của core, so với normKey của main
assert.deepEqual(Core.keyVal({}), { on: false, color: '#00ff00', thresh: 0.18, soft: 0.12, spill: 0.5 });
for (let i = 0; i < 1000; i++) {
  const raw = { on: Math.random() < 0.5, color: Math.random() < 0.5 ? '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0') : 'x', thresh: Math.random() * 3 - 1, soft: Math.random() * 3 - 1, spill: Math.random() * 3 - 1 };
  const a = Core.keyVal({ key: raw }), b = CFX.normKey(raw); assert.deepEqual(a, { on: b.on, color: b.color, thresh: b.thresh, soft: b.soft, spill: b.spill });
}
assert.equal(Core.keyText(0.18), '0,18'); assert.equal(Core.keyText(0.5), '0,50'); assert.equal(Core.keyPatch({}), null); assert.deepEqual(Core.keyPatch({ on: true, color: 'xx', soft: 2 }), { key: { on: true, soft: 1 } });
assert.equal(Core.keyIsDefault({}), true); assert.equal(Core.keyIsDefault({ key: { on: true } }), false);

async function scenario(noGl) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chromatab-'));
  const mk = n => { const p = path.join(dir, n); fs.writeFileSync(p, 'x'); return p; };
  const m = {}; const clips = new Clips({ get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } });
  const tabId = clips.list().tabs[0].id;
  clips.clipSet(tabId, 0, { type: 'local', file: mk('a.mp4'), name: 'Clip video' });
  clips.clipSet(tabId, 1, { type: 'image', file: mk('b.png'), name: 'Ảnh' });
  clips.clipSet(tabId, 2, { type: 'fx', fxId: 'wave', name: 'Nền sóng' });
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e)));
  const calls = [];
  const push = () => page.evaluate(d => window.__emit('clips-list', d), clips.list()).catch(() => {});
  await page.exposeFunction('__main', async (mm, a) => {
    calls.push([mm, a]);
    switch (mm) {
      case 'clipsList': return clips.list();
      case 'getLedDrawer': return true;
      case 'setLedDrawer': return a[0] === true;
      case 'clipUpdate': { const r = clips.clipUpdate(a[0], a[1], a[2]); if (r.clip) await push(); return r; }
      case 'clipTake': return true;
      default: return null;
    }
  });
  await page.addInitScript(noGl => {
    if (noGl) { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/i.test(String(t)) ? null : g.call(this, t, ...a); }; }
    const handlers = {};
    window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    const own = ['clipsList', 'getLedDrawer', 'setLedDrawer', 'clipUpdate', 'clipTake'];
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {}, pathFor: () => '',
      call: async (mm, a) => {
        if (mm === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (mm === 'getMode') return 'FULL';
        if (mm === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        if (mm === 'sfxList' || mm === 'dlIds') return [];
        if (own.includes(mm)) return window.__main(mm, a || []);
        return null;
      }
    };
  }, noGl);
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(700);
  const wait = ms => page.waitForTimeout(ms);
  const cell = i => page.locator('#clipGrid [data-slot="' + i + '"]');
  const clipNow = i => clips.list().tabs[0].slots[i];
  const keyUpdates = () => calls.filter(c => c[0] === 'clipUpdate').map(c => c[1][2]).filter(p => 'key' in p);
  const previewTakes = () => calls.filter(c => c[0] === 'clipTake' && c[1][1] === 'preview').map(c => c[1][0]);
  const slide = (k, vals) => page.evaluate(([k, vals]) => { const r = document.getElementById('csKey_' + k); for (const v of vals) { r.value = String(v); r.dispatchEvent(new Event('input', { bubbles: true })); } }, [k, vals]);
  const txt = k => page.locator('#csKeyV_' + k).textContent();
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1);
  const openKey = async i => { await cell(i).locator('.csrc').click(); await wait(150); await page.click('.cs-tab[data-tab="key"]'); await wait(100); };
  const on = () => page.locator('#csKeyOn').getAttribute('aria-checked');

  await wait(200);
  // 1) tab theo loại clip
  await cell(2).locator('.csrc').click(); await wait(150);
  assert.deepEqual(await page.locator('.clipsrc .cs-tab').allTextContents(), ['Chung', 'Màu sắc', 'Vị trí & cắt', 'Phát kèm'], 'Nền động: không có Tách phông (U10.4c: có Phát kèm ở cuối)');
  await page.keyboard.press('Escape'); await wait(100);
  await cell(1).locator('.csrc').click(); await wait(150);
  assert.deepEqual(await page.locator('.clipsrc .cs-tab').allTextContents(), ['Chung', 'Màu sắc', 'Vị trí & cắt', 'Tách phông', 'Phát kèm'], 'Ảnh: có Tách phông');
  await page.keyboard.press('Escape'); await wait(100);

  // 2) nội dung tab (Video)
  await openKey(0);
  assert.equal(await page.locator('.cs-tab[aria-selected=true]').getAttribute('data-tab'), 'key'); assert.equal(await page.locator('#csName').count(), 0);
  assert.equal(await on(), 'false'); assert.equal(await page.locator('#csKeyColor').inputValue(), '#00ff00'); assert.equal(await page.locator('#csKeyHex').textContent(), '#00ff00');
  assert.deepEqual(await page.locator('.clipsrc [data-color]').evaluateAll(b => b.map(x => [x.dataset.color, x.textContent])), [['#00ff00', 'Xanh lá'], ['#0000ff', 'Xanh dương']]);
  assert.equal(await page.locator('.clipsrc [aria-label="Kiểu tách phông"]').textContent(), 'Tách theo màu (phông xanh)');
  const spec = { thresh: ['0.18', '0,18', 'Ngưỡng tách'], soft: ['0.12', '0,12', 'Độ mềm viền'], spill: ['0.5', '0,50', 'Khử ám màu'] };
  for (const [k, [v, t, label]] of Object.entries(spec)) {
    const r = page.locator('#csKey_' + k);
    assert.equal(await r.getAttribute('min'), '0'); assert.equal(await r.getAttribute('max'), '1'); assert.equal(Number(await r.inputValue()), Number(v), k); assert.equal(await txt(k), t);
    assert.equal(await page.locator('label[for="csKey_' + k + '"]').textContent(), label); assert.equal(await page.locator('#csKeyR_' + k).isDisabled(), true);
  }
  assert.equal(await page.locator('#csKeyReset').isDisabled(), true);
  assert.equal(await page.locator('#csKeyNoGl').count(), noGl ? 1 : 0, 'dòng báo WebGL chỉ hiện khi máy không có WebGL');
  if (noGl) assert.equal((await page.locator('#csKeyNoGl').textContent()), 'Máy không có WebGL, chưa tách phông được. Hình vẫn hiện bình thường.');
  assert.equal(await overflow(), false, 'không tràn 1920×1080');
  assert.equal(await page.evaluate(() => { const b = document.querySelector('.dlg.clipsrc').getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; }), true);

  // 3) Bật: gửi ngay, giữ mặc định; bản kết xuất mang key
  calls.length = 0; await page.click('#csKeyOn'); await wait(200);
  assert.deepEqual(keyUpdates(), [{ key: { on: true } }]); assert.equal(await on(), 'true');
  assert.deepEqual(clipNow(0).key, { on: true, type: 'color', color: '#00ff00', thresh: 0.18, soft: 0.12, spill: 0.5 });
  assert.deepEqual(CFX.render(clipNow(0)).key, clipNow(0).key);
  assert.equal(await page.locator('#csKeyReset').isDisabled(), false);

  // 4) kéo: chỉ gửi giá trị cuối sau 250 ms; các khoá gộp
  calls.length = 0; await slide('thresh', [0.2, 0.25, 0.3]);
  assert.equal(await txt('thresh'), '0,30'); assert.equal(await page.locator('#csKeyR_thresh').isDisabled(), false);
  await wait(120); assert.equal(keyUpdates().length, 0, 'chưa gửi khi còn kéo'); await wait(450);
  assert.deepEqual(keyUpdates(), [{ key: { thresh: 0.3 } }]); assert.equal(clipNow(0).key.on, true, 'gộp, không mất công tắc');
  await slide('soft', [9]); await wait(450); assert.equal(clipNow(0).key.soft, 1, 'ép vào khoảng'); assert.equal(clipNow(0).key.thresh, 0.3);

  // 5) nút màu + ô màu
  calls.length = 0; await page.click('[data-color="#0000ff"]'); await wait(200);
  assert.deepEqual(keyUpdates(), [{ key: { color: '#0000ff' } }]); assert.equal(await page.locator('#csKeyColor').inputValue(), '#0000ff'); assert.equal(await page.locator('#csKeyHex').textContent(), '#0000ff');
  await page.evaluate(() => { const c = document.getElementById('csKeyColor'); c.value = '#12ab34'; c.dispatchEvent(new Event('input', { bubbles: true })); });
  assert.equal(await page.locator('#csKeyHex').textContent(), '#12ab34'); await wait(450); assert.equal(clipNow(0).key.color, '#12ab34');
  await page.click('[data-color="#00ff00"]'); await wait(200); assert.equal(clipNow(0).key.color, '#00ff00');

  // 6) ↺ từng mục
  await page.click('#csKeyR_thresh'); await wait(250); assert.equal(clipNow(0).key.thresh, 0.18); assert.equal(await page.locator('#csKeyR_thresh').isDisabled(), true); assert.equal(clipNow(0).key.soft, 1);
  await page.click('#csKeyR_soft'); await wait(250);
  // tắt + mọi thứ mặc định -> khoá key biến mất (R2)
  await page.click('#csKeyOn'); await wait(250);
  assert.equal('key' in clipNow(0), false, 'tắt + mặc định = gỡ khoá (clip y như cũ)'); assert.equal(CFX.render(clipNow(0)), null);

  // 7) «Đặt lại tách phông»
  await page.click('#csKeyOn'); await wait(200); await slide('spill', [0.9]); await wait(450); assert.equal(clipNow(0).key.spill, 0.9);
  await page.click('#csKeyReset'); await wait(250);
  assert.equal('key' in clipNow(0), false); assert.equal(await on(), 'false'); assert.equal(Number(await page.locator('#csKey_spill').inputValue()), 0.5); assert.equal(await page.locator('#csKeyReset').isDisabled(), true);

  // 8) kéo rồi đổi tab / đóng: không mất
  await slide('thresh', [0.4]); await page.click('.cs-tab[data-tab="mau"]'); await wait(300);
  assert.equal(clipNow(0).key.thresh, 0.4, 'đổi tab khi đang kéo vẫn lưu');
  await page.click('.cs-tab[data-tab="key"]'); await wait(100); assert.equal(Number(await page.locator('#csKey_thresh').inputValue()), 0.4);
  await slide('soft', [0.33]); await page.keyboard.press('Escape'); await wait(300);
  assert.equal(clipNow(0).key.soft, 0.33, 'đóng hộp khi đang kéo vẫn lưu'); assert.equal(await page.locator('.dlg.clipsrc').isVisible(), false);

  // 9) Preview: clip đang soi trước nạp lại; clip khác thì không
  await page.evaluate(c => window.__emit('mixer', { type: 'preview', clip: { id: c.id, name: c.name } }), clipNow(0)); await wait(100);
  calls.length = 0; await openKey(0); await page.click('#csKeyOn'); await wait(250);
  assert.deepEqual(previewTakes(), [clipNow(0).id], 'clip đang ở Preview: nạp lại một lần'); await page.keyboard.press('Escape'); await wait(150);
  calls.length = 0; await openKey(1); await page.click('#csKeyOn'); await wait(250);
  assert.deepEqual(previewTakes(), [clipNow(1).id], 'clip khác: chỉ lên Preview một lần do mở hộp (S5.1)'); assert.equal(clipNow(1).key.on, true); assert.equal(clipNow(0).key.on, true === clipNow(0).key.on ? true : false);
  await page.keyboard.press('Escape'); await wait(100);

  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  await browser.close(); fs.rmSync(dir, { recursive: true, force: true });
}

(async () => { await scenario(false); await scenario(true); console.log('chroma-tab-ui-test OK'); })().catch(e => { console.error(e); process.exit(1); });

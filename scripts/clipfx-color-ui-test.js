'use strict';
// U8.3 (Chromium thật + main/clips.js THẬT làm bộ não giả) — tab «Màu sắc» của hộp ⚙ Cài đặt nguồn:
// 2 tab (Chung · Màu sắc) · 4 thanh (Độ sáng/Tương phản/Bão hoà 0–200, Sắc độ −180…180) · số hiện ngay, chỉ gửi giá trị cuối sau khi ngừng kéo ·
// ↺ từng mục + «Đặt lại màu» gỡ khoá khỏi dữ liệu · đổi riêng một mục không mất mục khác · bản kết xuất CSS `filter` đúng ·
// clip đang ở Preview thì được đưa lại lên Preview để thấy ngay (clip khác thì không) · đóng/đổi tab khi đang kéo vẫn lưu · mẫu/nền động cũng có tab · không tràn 1920×1080.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { chromium } = require('playwright');
const { Clips } = require('../main/clips');
const CFX = require('../main/clipfx');
const Core = require('../renderer/clipsrc-core');

// --- phần logic thuần của core (không cần trình duyệt)
assert.deepEqual(Core.COLOR_FIELDS.map(f => f.k), ['br', 'ct', 'sat', 'hue']);
assert.equal(Core.colorText('br', 150), '150%'); assert.equal(Core.colorText('hue', 30), '+30°'); assert.equal(Core.colorText('hue', -45), '\u221245°'); assert.equal(Core.colorText('hue', 0), '0°');
assert.equal(Core.colorVal({}, 'br'), 100); assert.equal(Core.colorVal({ color: { br: 999 } }, 'br'), 200); assert.equal(Core.colorVal({ color: { hue: 'abc' } }, 'hue'), 0); assert.equal(Core.colorVal({ color: { hue: -500 } }, 'hue'), -180);
assert.equal(Core.colorIsDefault({}), true); assert.equal(Core.colorIsDefault({ color: { br: 100, ct: 100, sat: 100, hue: 0 } }), true); assert.equal(Core.colorIsDefault({ color: { sat: 99 } }), false);
assert.equal(Core.colorPatch({}), null); assert.equal(Core.colorPatch(null), null); assert.deepEqual(Core.colorPatch({ br: 150, hue: 999, x: 1 }), { color: { br: 150, hue: 180 } });

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clipcolorui-'));
  const mk = n => { const p = path.join(dir, n); fs.writeFileSync(p, 'x'); return p; };
  const m = {}; const clips = new Clips({ get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } });
  const tabId = clips.list().tabs[0].id;
  clips.clipSet(tabId, 0, { type: 'local', file: mk('a.mp4'), name: 'Clip video' });
  clips.clipSet(tabId, 1, { type: 'local', file: mk('b.mp4'), name: 'Clip hai' });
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
  await page.addInitScript(() => {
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
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
  const wait = ms => page.waitForTimeout(ms);
  const cell = i => page.locator('#clipGrid [data-slot="' + i + '"]');
  const vis = sel => page.locator(sel).isVisible();
  const clipNow = i => clips.list().tabs[0].slots[i];
  const updates = () => calls.filter(c => c[0] === 'clipUpdate').map(c => c[1][2]);
  const colorUpdates = () => updates().filter(p => 'color' in p);
  const previewTakes = () => calls.filter(c => c[0] === 'clipTake' && c[1][1] === 'preview').map(c => c[1][0]);
  const drag = (k, vals) => page.evaluate(([k, vals]) => { const r = document.getElementById('csCol_' + k); for (const v of vals) { r.value = String(v); r.dispatchEvent(new Event('input', { bubbles: true })); } }, [k, vals]);
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1);
  const openTab = async (i) => { await cell(i).locator('.csrc').click(); await wait(150); await page.click('.cs-tab[data-tab="mau"]'); await wait(100); };

  await wait(200);
  // 1) hộp có 2 tab; tab Màu sắc: 4 thanh đúng khoảng + giá trị mặc định, nút ↺ và «Đặt lại màu» tắt
  await cell(0).locator('.csrc').click(); await wait(150);
  assert.deepEqual((await page.locator('.clipsrc .cs-tab').allTextContents()).slice(0, 2), ['Chung', 'Màu sắc']);   // U8.4 thêm «Vị trí & cắt» sau tab này
  assert.equal(await page.locator('.cs-tab[aria-selected=true]').getAttribute('data-tab'), 'chung', 'mở hộp luôn ở tab Chung');
  await page.click('.cs-tab[data-tab="mau"]'); await wait(100);
  assert.equal(await page.locator('.cs-tab[aria-selected=true]').getAttribute('data-tab'), 'mau');
  assert.equal(await page.locator('#csName').count(), 0, 'tab Màu sắc không còn ô của tab Chung');
  const spec = { br: ['0', '200', '100', '100%', 'Độ sáng'], ct: ['0', '200', '100', '100%', 'Tương phản'], sat: ['0', '200', '100', '100%', 'Bão hoà màu'], hue: ['-180', '180', '0', '0°', 'Sắc độ'] };
  for (const [k, [lo, hi, v, txt, label]] of Object.entries(spec)) {
    const r = page.locator('#csCol_' + k);
    assert.equal(await r.getAttribute('min'), lo); assert.equal(await r.getAttribute('max'), hi); assert.equal(await r.inputValue(), v, k + ' mặc định');
    assert.equal(await page.locator('#csColV_' + k).textContent(), txt); assert.equal(await page.locator('label[for="csCol_' + k + '"]').textContent(), label);
    assert.equal(await page.locator('#csColR_' + k).isDisabled(), true, '↺ ' + k + ' tắt khi đang mặc định');
  }
  assert.equal(await page.locator('#csColReset').isDisabled(), true, '«Đặt lại màu» tắt khi chưa chỉnh');
  assert.equal(await overflow(), false, 'không tràn 1920×1080');
  assert.equal(await page.evaluate(() => { const b = document.querySelector('.dlg.clipsrc').getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; }), true, 'hộp nằm gọn trong màn hình');
  const rb = await page.locator('#csColR_br').boundingBox(); assert.ok(rb && rb.width >= 24 && rb.height >= 24, 'nút ↺ đủ lớn để bấm');

  // 2) kéo nhiều bước: số hiện ngay, chỉ gửi MỘT lần giá trị cuối; dữ liệu + bản kết xuất CSS đúng
  calls.length = 0;
  await drag('br', [110, 130, 150]);
  assert.equal(await page.locator('#csColV_br').textContent(), '150%', 'số hiện ngay'); assert.equal(await page.locator('#csColR_br').isDisabled(), false, '↺ bật ngay khi kéo');
  await wait(120); assert.equal(colorUpdates().length, 0, 'chưa gửi khi còn đang kéo (đợi ngừng 250 ms)');
  await wait(450);
  assert.deepEqual(colorUpdates(), [{ color: { br: 150 } }], 'chỉ gửi giá trị cuối, một lần');
  assert.deepEqual(clipNow(0).color, { br: 150, ct: 100, sat: 100, hue: 0 }, 'dữ liệu đã lưu (đủ khoá, đã chuẩn hoá)');
  assert.equal(CFX.render(clipNow(0)).filter, 'brightness(1.5)');
  assert.equal(await page.locator('#csCol_br').inputValue(), '150', 'thanh giữ vị trí sau khi lưu'); assert.equal(await page.locator('#csColReset').isDisabled(), false);

  // 3) đổi riêng từng mục không làm mất mục khác (gộp), sắc độ âm hiện dấu trừ
  await drag('hue', [-20, -45]); await wait(450);
  assert.equal(await page.locator('#csColV_hue').textContent(), '\u221245°');
  await drag('sat', [0]); await wait(450);   // 0 = trắng đen
  assert.deepEqual(clipNow(0).color, { br: 150, ct: 100, sat: 0, hue: -45 });
  assert.equal(CFX.render(clipNow(0)).filter, 'brightness(1.5) saturate(0) hue-rotate(-45deg)');
  await drag('ct', [999]); await wait(450); assert.equal(clipNow(0).color.ct, 200, 'ép vào khoảng');

  // 4) ↺ từng mục: về mặc định, các mục khác giữ nguyên; về hết mặc định thì khoá `color` biến mất khỏi dữ liệu
  await page.click('#csColR_hue'); await wait(200);
  assert.deepEqual(clipNow(0).color, { br: 150, ct: 200, sat: 0, hue: 0 }); assert.equal(await page.locator('#csCol_hue').inputValue(), '0'); assert.equal(await page.locator('#csColR_hue').isDisabled(), true);
  await page.click('#csColR_ct'); await wait(200); await page.click('#csColR_sat'); await wait(200); await page.click('#csColR_br'); await wait(200);
  assert.equal('color' in clipNow(0), false, 'mọi mục về mặc định = gỡ khoá (clip y như cũ, R2)'); assert.equal(CFX.render(clipNow(0)), null, 'không còn gì để kết xuất');
  assert.equal(await page.locator('#csColReset').isDisabled(), true);

  // 5) «Đặt lại màu»: gỡ cả nhóm một lần
  await drag('br', [60]); await wait(450); await drag('hue', [90]); await wait(450);
  assert.deepEqual(clipNow(0).color, { br: 60, ct: 100, sat: 100, hue: 90 });
  await page.click('#csColReset'); await wait(250);
  assert.equal('color' in clipNow(0), false); assert.equal(await page.locator('#csCol_br').inputValue(), '100'); assert.equal(await page.locator('#csCol_hue').inputValue(), '0');
  assert.equal(await page.locator('#csColReset').isDisabled(), true);

  // 6) kéo rồi ĐỔI TAB ngay: không mất; kéo rồi ĐÓNG ngay (Esc): không mất
  await drag('ct', [140]); await page.click('.cs-tab[data-tab="chung"]'); await wait(300);
  assert.equal(clipNow(0).color.ct, 140, 'đổi tab khi đang kéo vẫn lưu'); assert.equal(await page.locator('#csName').count(), 1, 'đã sang tab Chung');
  await page.click('.cs-tab[data-tab="mau"]'); await wait(100); assert.equal(await page.locator('#csCol_ct').inputValue(), '140', 'quay lại tab Màu sắc: giữ giá trị');
  await drag('sat', [170]); await page.keyboard.press('Escape'); await wait(300);
  assert.equal(clipNow(0).color.sat, 170, 'đóng hộp khi đang kéo vẫn lưu'); assert.equal(await vis('.dlg.clipsrc'), false);

  // 7) «thấy ngay ở Preview»: clip đang ở Preview thì được đưa lại lên Preview sau khi lưu màu; clip KHÁC thì không
  await page.evaluate(c => window.__emit('mixer', { type: 'preview', clip: { id: c.id, name: c.name } }), clipNow(0)); await wait(100);
  calls.length = 0;
  await cell(0).locator('.csrc').click(); await wait(150); await page.click('.cs-tab[data-tab="mau"]'); await wait(100);
  await drag('br', [80]); await wait(450);
  assert.deepEqual(previewTakes(), [clipNow(0).id], 'clip đang soi trước: nạp lại Preview một lần');
  await page.keyboard.press('Escape'); await wait(150);
  calls.length = 0;
  await cell(1).locator('.csrc').click(); await wait(150); await page.click('.cs-tab[data-tab="mau"]'); await wait(100);
  await drag('br', [70]); await wait(450);
  assert.deepEqual(previewTakes(), [clipNow(1).id], 'clip không ở Preview: chỉ lên Preview một lần do mở hộp (S5.1)');
  assert.equal(clipNow(1).color.br, 70); assert.equal('color' in clipNow(0) && clipNow(0).color.br === 80, true, 'hai clip độc lập');
  await page.keyboard.press('Escape'); await wait(150);

  // 8) nền động cũng có tab Màu sắc (filter áp được lên mọi loại)
  await cell(2).locator('.csrc').click(); await wait(150);
  assert.equal(await page.locator('.clipsrc .cs-type').textContent(), 'Nền động'); assert.ok(await page.locator('.clipsrc .cs-tab').count() >= 2);
  await page.click('.cs-tab[data-tab="mau"]'); await wait(100); await drag('hue', [120]); await wait(450);
  assert.equal(clipNow(2).color.hue, 120); assert.equal(CFX.render(clipNow(2)).filter, 'hue-rotate(120deg)');
  await page.click('#csDone'); await wait(100);

  // 9) mặc định cho ô chưa chỉnh: Program/Preview không có `cfx` thừa; mở lại hộp ở tab Chung (không nhớ tab cũ)
  assert.equal(Object.keys(clips.list().tabs[0].slots[0]).includes('fit'), false, 'khoá khác không bị thêm');
  await cell(0).locator('.csrc').click(); await wait(150);
  assert.equal(await page.locator('.cs-tab[aria-selected=true]').getAttribute('data-tab'), 'chung'); await page.keyboard.press('Escape'); await wait(100);
  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  await browser.close();
  console.log('clipfx-color-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });

'use strict';
// U8.4 (Chromium thật + main/clips.js THẬT làm bộ não giả) — tab «Vị trí & cắt» của hộp ⚙ Cài đặt nguồn:
// 3 tab · 8 thanh (Phóng to 25–400 · Dời ngang/dọc ±100 · Xoay ±180 · Cắt mép trái/phải/trên/dưới 0–95) · số hiện ngay, chỉ gửi giá trị cuối sau khi ngừng kéo ·
// hai mép đối nhau ≤ 95 % (kéo mép trái làm mép phải co lại NGAY trên giao diện; kéo mép phải thì bị chặn) · ↺ từng mục + «Đặt lại vị trí & cắt» gỡ khoá khỏi dữ liệu ·
// bản kết xuất CSS (transform / clip-path) đúng · clip đang ở Preview thì nạp lại, clip khác thì không · đóng/đổi tab khi đang kéo vẫn lưu · tab Màu sắc và Vị trí & cắt không đè nhau.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { chromium } = require('playwright');
const { Clips } = require('../main/clips');
const CFX = require('../main/clipfx');
const Core = require('../renderer/clipsrc-core');

// --- logic thuần của core, so với normXf của main (cùng một luật)
assert.deepEqual(Core.XF_FIELDS.map(f => f.k), ['zoom', 'dx', 'dy', 'rot', 'cl', 'cr', 'ct', 'cb']);
assert.deepEqual(Core.xfVal({}), CFX.normXf(undefined)); assert.deepEqual(Core.xfVal({ xf: 'lạ' }), CFX.normXf('lạ'));
for (let i = 0; i < 2000; i++) { const raw = {}; for (const f of Core.XF_FIELDS) if (Math.random() < 0.7) raw[f.k] = Math.round((Math.random() * 600 - 300) * 10) / 10; assert.deepEqual(Core.xfVal({ xf: raw }), CFX.normXf(raw), JSON.stringify(raw)); }
assert.equal(Core.xfSet({ cl: 50, cr: 40 }, 'cl', 70).cr, 25, 'kéo trái: phải co lại'); assert.equal(Core.xfSet({ cl: 50, cr: 40 }, 'cr', 90).cr, 45, 'kéo phải: bị chặn'); assert.equal(Core.xfSet({}, 'zoom', 9999).zoom, 400); assert.equal(Core.xfSet({}, 'nope', 5).zoom, 100);
assert.equal(Core.xfText('zoom', 150), '150%'); assert.equal(Core.xfText('dx', -15), '\u221215%'); assert.equal(Core.xfText('dy', 20), '+20%'); assert.equal(Core.xfText('rot', 30), '+30°'); assert.equal(Core.xfText('rot', 0), '0°'); assert.equal(Core.xfText('cl', 12.5), '12.5%');
assert.equal(Core.xfIsDefault({}), true); assert.equal(Core.xfIsDefault({ xf: { rot: 1 } }), false);
assert.equal(Core.xfPatch({}, []), null); assert.deepEqual(Core.xfPatch({ zoom: 150, dx: 5 }, ['zoom', 'zzz']), { xf: { zoom: 150 } });
assert.deepEqual(Core.xfDiff(Core.xfVal({}), Core.xfSet({ cl: 50, cr: 40 }, 'cl', 70)), ['cl', 'cr']);

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clipxfui-'));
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
  const xfUpdates = () => updates().filter(p => 'xf' in p);
  const previewTakes = () => calls.filter(c => c[0] === 'clipTake' && c[1][1] === 'preview').map(c => c[1][0]);
  const drag = (k, vals, pre) => page.evaluate(([k, vals, pre]) => { const r = document.getElementById((pre || 'csXf_') + k); for (const v of vals) { r.value = String(v); r.dispatchEvent(new Event('input', { bubbles: true })); } }, [k, vals, pre]);
  const val = k => page.locator('#csXf_' + k).inputValue();
  const txt = k => page.locator('#csXfV_' + k).textContent();
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1);
  const openVt = async (i) => { await cell(i).locator('.csrc').click(); await wait(150); await page.click('.cs-tab[data-tab="vt"]'); await wait(100); };

  await wait(200);
  // 1) 3 tab; tab Vị trí & cắt: 8 thanh đúng khoảng + mặc định, 2 nhóm, ↺ và «Đặt lại» tắt, hộp gọn trong 1920×1080
  await cell(0).locator('.csrc').click(); await wait(150);
  assert.deepEqual(await page.locator('.clipsrc .cs-tab').allTextContents(), ['Chung', 'Màu sắc', 'Vị trí & cắt', 'Tách phông', 'Cắt đầu–cuối', 'Phát kèm']);   // U8.5: tab thứ 4 · U10.3c: tab thứ 5 cho clip Video
  await page.click('.cs-tab[data-tab="vt"]'); await wait(100);
  assert.equal(await page.locator('.cs-tab[aria-selected=true]').getAttribute('data-tab'), 'vt'); assert.equal(await page.locator('#csName').count(), 0);
  assert.deepEqual(await page.locator('.clipsrc .cs-sub').allTextContents(), ['Vị trí', 'Cắt mép']);
  const spec = { zoom: ['25', '400', '100', '100%', 'Phóng to'], dx: ['-100', '100', '0', '0%', 'Dời ngang'], dy: ['-100', '100', '0', '0%', 'Dời dọc'], rot: ['-180', '180', '0', '0°', 'Xoay'],
    cl: ['0', '95', '0', '0%', 'Cắt mép trái'], cr: ['0', '95', '0', '0%', 'Cắt mép phải'], ct: ['0', '95', '0', '0%', 'Cắt mép trên'], cb: ['0', '95', '0', '0%', 'Cắt mép dưới'] };
  for (const [k, [lo, hi, v, t, label]] of Object.entries(spec)) {
    const r = page.locator('#csXf_' + k);
    assert.equal(await r.getAttribute('min'), lo, k); assert.equal(await r.getAttribute('max'), hi, k); assert.equal(await val(k), v, k + ' mặc định'); assert.equal(await txt(k), t);
    assert.equal(await page.locator('label[for="csXf_' + k + '"]').textContent(), label); assert.equal(await page.locator('#csXfR_' + k).isDisabled(), true, '↺ ' + k + ' tắt khi mặc định');
  }
  assert.equal(await page.locator('#csXfReset').isDisabled(), true);
  assert.equal(await overflow(), false, 'không tràn 1920×1080');
  assert.equal(await page.evaluate(() => { const b = document.querySelector('.dlg.clipsrc').getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; }), true, 'hộp nằm gọn trong màn hình (8 thanh)');
  assert.equal(await page.evaluate(() => { const d = document.getElementById('csDone').getBoundingClientRect(); return d.bottom <= innerHeight && d.top >= 0; }), true, 'nút Xong vẫn thấy được');

  // 2) kéo nhiều bước: chỉ gửi MỘT lần giá trị cuối; kết xuất CSS đúng
  calls.length = 0;
  await drag('zoom', [120, 160, 200]);
  assert.equal(await txt('zoom'), '200%', 'số hiện ngay'); assert.equal(await page.locator('#csXfR_zoom').isDisabled(), false, '↺ bật ngay');
  await wait(120); assert.equal(xfUpdates().length, 0, 'chưa gửi khi còn đang kéo'); await wait(450);
  assert.deepEqual(xfUpdates(), [{ xf: { zoom: 200 } }], 'một lần, giá trị cuối');
  assert.deepEqual(clipNow(0).xf, { zoom: 200, dx: 0, dy: 0, rot: 0, cl: 0, cr: 0, ct: 0, cb: 0 }); assert.equal(CFX.render(clipNow(0)).transform, 'scale(2)');
  assert.equal(await val('zoom'), '200', 'thanh giữ vị trí sau khi lưu');

  // 3) dời + xoay: số có dấu, thứ tự transform dời → xoay → phóng; các mục gộp, không mất nhau
  await drag('dx', [-10, -30]); await wait(450); await drag('dy', [25]); await wait(450); await drag('rot', [15, 45]); await wait(450);
  assert.equal(await txt('dx'), '\u221230%'); assert.equal(await txt('dy'), '+25%'); assert.equal(await txt('rot'), '+45°');
  assert.deepEqual(clipNow(0).xf, { zoom: 200, dx: -30, dy: 25, rot: 45, cl: 0, cr: 0, ct: 0, cb: 0 });
  assert.equal(CFX.render(clipNow(0)).transform, 'translate(-30%, 25%) rotate(45deg) scale(2)');
  await drag('zoom', [9999]); await wait(450); assert.equal(clipNow(0).xf.zoom, 400, 'ép vào khoảng');

  // 4) cắt mép: kéo trái làm mép phải co lại NGAY trên giao diện (cả hai cùng được lưu); kéo mép phải quá thì bị chặn
  await drag('cl', [20, 60]); await wait(60);
  await drag('cr', [30]); assert.equal(await val('cr'), '30'); await wait(450);
  assert.deepEqual([clipNow(0).xf.cl, clipNow(0).xf.cr], [60, 30]);
  assert.equal(CFX.render(clipNow(0)).clipPath, 'inset(0% 30% 0% 60%)');
  await drag('cr', [90]); assert.equal(await val('cr'), '35', 'kéo mép phải quá: bị chặn ngay (60 + 35 = 95)'); assert.equal(await txt('cr'), '35%'); await wait(450);
  assert.equal(clipNow(0).xf.cr, 35);
  const n0 = xfUpdates().length;
  await drag('cl', [80]); assert.equal(await val('cr'), '15', 'kéo mép trái lố: mép phải co lại ngay'); assert.equal(await txt('cr'), '15%'); await wait(450);
  assert.deepEqual([clipNow(0).xf.cl, clipNow(0).xf.cr], [80, 15], 'cả hai mép được lưu');
  assert.deepEqual(xfUpdates().slice(n0).map(p => Object.keys(p.xf).sort()), [['cl', 'cr']], 'một bản vá mang cả hai mép');
  await drag('ct', [40]); await drag('cb', [70]); assert.equal(await val('cb'), '55'); await wait(450);
  assert.equal(CFX.render(clipNow(0)).clipPath, 'inset(40% 15% 55% 80%)');

  // 5) ↺ từng mục: về mặc định, mục khác giữ nguyên; về hết mặc định thì khoá `xf` biến mất
  await page.click('#csXfR_rot'); await wait(250);
  assert.equal(clipNow(0).xf.rot, 0); assert.equal(clipNow(0).xf.dx, -30); assert.equal(await val('rot'), '0'); assert.equal(await page.locator('#csXfR_rot').isDisabled(), true);
  for (const k of ['zoom', 'dx', 'dy', 'cl', 'cr', 'ct', 'cb']) { await page.click('#csXfR_' + k); await wait(220); }
  assert.equal('xf' in clipNow(0), false, 'mọi mục về mặc định = gỡ khoá (clip y như cũ, R2)'); assert.equal(CFX.render(clipNow(0)), null);
  assert.equal(await page.locator('#csXfReset').isDisabled(), true);

  // 6) «Đặt lại vị trí & cắt» gỡ cả nhóm một lần
  await drag('zoom', [150]); await wait(450); await drag('cl', [10]); await wait(450); await drag('rot', [-90]); await wait(450);
  assert.equal(clipNow(0).xf.zoom, 150); await page.click('#csXfReset'); await wait(250);
  assert.equal('xf' in clipNow(0), false); assert.equal(await val('zoom'), '100'); assert.equal(await val('rot'), '0'); assert.equal(await page.locator('#csXfReset').isDisabled(), true);

  // 7) kéo rồi ĐỔI TAB: không mất; kéo rồi ĐÓNG (Esc): không mất; hai tab Màu / Vị trí không đè nhau
  await drag('dx', [40]); await page.click('.cs-tab[data-tab="mau"]'); await wait(300);
  assert.equal(clipNow(0).xf.dx, 40, 'đổi tab khi đang kéo vẫn lưu');
  await drag('br', [130], 'csCol_'); await wait(450); assert.equal(clipNow(0).color.br, 130); assert.equal(clipNow(0).xf.dx, 40, 'chỉnh màu không đụng vị trí');
  await page.click('.cs-tab[data-tab="vt"]'); await wait(100); assert.equal(await val('dx'), '40', 'quay lại tab: giữ giá trị');
  await drag('rot', [-30]); await page.keyboard.press('Escape'); await wait(300);
  assert.equal(clipNow(0).xf.rot, -30, 'đóng hộp khi đang kéo vẫn lưu'); assert.equal(clipNow(0).color.br, 130); assert.equal(await vis('.dlg.clipsrc'), false);
  const f = CFX.render(clipNow(0)); assert.equal(f.filter, 'brightness(1.3)'); assert.equal(f.transform, 'translate(40%, 0%) rotate(-30deg)');

  // 8) Preview: clip đang soi trước thì nạp lại một lần; clip khác thì không
  await page.evaluate(c => window.__emit('mixer', { type: 'preview', clip: { id: c.id, name: c.name } }), clipNow(0)); await wait(100);
  calls.length = 0; await openVt(0); await drag('dy', [-20]); await wait(450);
  assert.deepEqual(previewTakes(), [clipNow(0).id], 'clip đang soi trước: nạp lại Preview một lần'); await page.keyboard.press('Escape'); await wait(150);
  calls.length = 0; await openVt(1); await drag('dy', [10]); await wait(450);
  assert.deepEqual(previewTakes(), [clipNow(1).id], 'clip không ở Preview: chỉ lên Preview một lần do mở hộp (S5.1)'); assert.equal(clipNow(1).xf.dy, 10); assert.equal(clipNow(0).xf.dy, -20, 'hai clip độc lập');
  await page.keyboard.press('Escape'); await wait(150);

  // 9) nền động cũng có tab; mở lại hộp luôn ở tab Chung
  await cell(2).locator('.csrc').click(); await wait(150);
  assert.equal(await page.locator('.clipsrc .cs-type').textContent(), 'Nền động'); assert.equal(await page.locator('.clipsrc .cs-tab').count(), 4);   // U10.4c: + Phát kèm
  assert.equal(await page.locator('.cs-tab[aria-selected=true]').getAttribute('data-tab'), 'chung');
  await page.click('.cs-tab[data-tab="vt"]'); await wait(100); await drag('rot', [90]); await wait(450); assert.equal(clipNow(2).xf.rot, 90); assert.equal(CFX.render(clipNow(2)).transform, 'rotate(90deg)');
  await page.click('#csDone'); await wait(100);
  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  await browser.close();
  console.log('clipfx-xf-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });

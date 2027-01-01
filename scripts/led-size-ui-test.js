'use strict';
// GĐ17.8 (giao diện) — Cài đặt → "Kích thước xuất ra LED" (Chromium thật, main giả dùng main/outputs.js THẬT):
// chỉ ở FULL/SMIX (KARAOKE không thấy gì mới, không hỏi main thêm), Tự động / 5 cỡ có sẵn / nhập Rộng × Cao, đánh dấu ✓, nhập sai giữ lại chữ và báo lỗi,
// báo khi số bị ép, Map LED đang dùng thì có ghi chú, cảnh báo Windows Scale, Escape/mũi tên, không lệnh nào đụng nhạc (R11).
require('./_them-menu');
const path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const outputs = require('../main/outputs');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const shots = process.env.LED_SHOT ? path.join(__dirname, '..', 'docs', 'nghiem-thu') : null; if (shots) fs.mkdirSync(shots, { recursive: true });
  const ALLOWED = new Set(['initial', 'getMode', 'bannerInit', 'sfxList', 'dlIds', 'getSettings', 'getLedOutput', 'setLedSize', 'getAudioSink', 'getScreen', 'getLedDrawer', 'getLedQuick', 'getLedTest', 'getPreviewMonitor']);

  async function open(mode, init) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', e => errors.push(String(e)));
    const st = { calls: [], canvas: { mode: 'auto' }, maps: [], active: '', warn: null, ...(init || {}) };
    const info = () => ({ canvas: st.canvas, maps: st.maps, active: st.active, effective: outputs.effective(st.canvas, st.maps, st.active), presets: outputs.PRESETS, minZone: outputs.MIN_ZONE, scale: { scaleFactor: st.warn ? 1.25 : 1, warn: st.warn }, size: outputs.sizeSource(st.canvas, st.maps, st.active), presetId: outputs.presetIdOf(st.canvas) });
    await page.exposeFunction('__main', async (m, a) => {
      st.calls.push([m, a]);
      switch (m) {
        case 'getSettings': return { backend: 'AUTO', maxHeight: 720, seedAutoplay: true, duckLevel: 30, sfxDuck: true, fadeInSec: 0, fadeOutSec: 3, gridCols: 3, fullscreenSec: 0, tvOutput: 'AUTO', audioSink: 'default' };
        case 'getLedOutput': return info();
        case 'setLedSize': { const r = outputs.parseSizeText(a[0]); if (!r.ok) return { ...info(), error: r.error }; st.canvas = r.canvas; return { ...info(), error: null, clamped: r.clamped }; }
        case 'getAudioSink': return 'default';
        case 'getScreen': return 'LIVE';
        case 'getLedDrawer': return true;
        default: return null;
      }
    });
    await page.addInitScript(mode => {
      const handlers = {}; window.__sends = [];
      window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
      window.ytp = {
        on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: (ch, d) => { window.__sends.push([ch, d]); },
        call: async (m, a) => {
          if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (m === 'getMode') return mode;
          if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
          if (m === 'sfxList' || m === 'dlIds') return [];
          if (['getSettings', 'getLedOutput', 'setLedSize', 'getAudioSink', 'getScreen', 'getLedDrawer'].includes(m)) return window.__main(m, a || []);
          return null;
        }
      };
    }, mode);
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
    return { page, st };
  }
  const calls = (st, name) => st.calls.filter(c => c[0] === name);
  const dlgTitle = page => page.evaluate(() => { const h = document.querySelector('#modal .dlg h2'); return h ? h.textContent : null; });
  const items = page => page.evaluate(() => [...document.querySelectorAll('#modal .dlg .dlist button')].map(b => b.textContent));
  const clickItem = (page, startsWith) => page.evaluate(s => { const b = [...document.querySelectorAll('#modal .dlg .dlist button')].find(x => x.textContent.startsWith(s)); if (!b) return false; b.click(); return true; }, startsWith);
  const dlgText = page => page.evaluate(() => document.querySelector('#modal .dlg') ? document.querySelector('#modal .dlg').textContent : '');
  const toastText = page => page.evaluate(() => document.getElementById('toast').textContent);
  const openSettings = async page => { await page.click('#gear'); await page.waitForTimeout(250); };

  // 1) KARAOKE: Cài đặt y như cũ — không có mục LED, mở Cài đặt không hỏi main thêm (R1/R9)
  {
    const { page, st } = await open('KARAOKE'); const before = calls(st, 'getLedOutput').length;
    await openSettings(page); assert.equal(await dlgTitle(page), 'Cài đặt SLED Control Center');
    assert.equal((await items(page)).some(t => /LED/.test(t)), false, 'KARAOKE: không có mục LED trong Cài đặt');
    assert.equal(calls(st, 'getLedOutput').length, before, 'KARAOKE: mở Cài đặt không gọi getLedOutput');
    await page.close();
  }

  const { page, st } = await open('FULL'); const wait = ms => page.waitForTimeout(ms);
  // 2) FULL: có mục ngay sau "Loa ra", nhãn đúng cỡ hiện tại
  await openSettings(page);
  let list = await items(page); const iSink = list.findIndex(t => t.startsWith('Loa ra')), iLed = list.findIndex(t => t.startsWith('Kích thước xuất ra LED'));
  assert.ok(iSink >= 0 && iLed === iSink + 3 && list[iSink + 1].startsWith('Khi mất loa') && list[iSink + 2].startsWith('Cân độ to'), 'mục LED nằm sau Loa ra và hai mục âm thanh (T1.2, T6.3)'); assert.equal(list[iLed], 'Kích thước xuất ra LED: Tự động');
  if (shots) await page.screenshot({ path: path.join(shots, 'gd17-8-cai-dat.png') });

  // 3) mở hộp: Tự động ✓ + 5 cỡ có sẵn + Nhập… + Xong; câu giải thích góc trên-trái
  await clickItem(page, 'Kích thước xuất ra LED'); await wait(250);
  assert.equal(await dlgTitle(page), 'Kích thước xuất ra LED');
  list = await items(page);
  assert.deepEqual(list, ['✓ Tự động (lấp đầy cửa sổ LED)', ...outputs.PRESETS.map(p => p.name), 'Nhập Rộng × Cao…', 'Xong']);
  assert.ok(/góc trên bên trái/.test(await dlgText(page)), 'có giải thích góc trên-trái');
  assert.equal(await page.evaluate(() => document.activeElement.textContent), '✓ Tự động (lấp đầy cửa sổ LED)', 'focus vào mục đầu');
  if (shots) await page.screenshot({ path: path.join(shots, 'gd17-8-kich-thuoc.png') });

  // 4) chọn cỡ có sẵn → setLedSize('1280x384'), hộp mở lại với ✓ đúng mục; Cài đặt hiện nhãn mới
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('End'); // mũi tên chạy trong danh sách, không văng
  await clickItem(page, '1280 × 384'); await wait(300);
  assert.deepEqual(calls(st, 'setLedSize').pop(), ['setLedSize', ['1280x384']]); assert.deepEqual(st.canvas, { mode: 'custom', w: 1280, h: 384 });
  assert.equal(await toastText(page), 'Xuất ra LED: 1280 × 384');
  assert.equal(await dlgTitle(page), 'Kích thước xuất ra LED', 'chọn xong hộp mở lại để thấy kết quả');
  list = await items(page); assert.ok(list.includes('✓ 1280 × 384 (10×3 tấm P3)'), 'cỡ có sẵn đang dùng được đánh dấu'); assert.ok(list[0].startsWith('Tự động'), 'Tự động hết dấu ✓'); assert.ok(list.some(t => t === 'Nhập Rộng × Cao…'), 'cỡ có sẵn thì mục Nhập không đánh dấu');

  // 5) Nhập Rộng × Cao: ô nhập, Enter áp dụng, hộp lại hiện "(đang là …)"
  await clickItem(page, 'Nhập Rộng × Cao'); await wait(250);
  assert.equal(await dlgTitle(page), 'Nhập kích thước xuất ra LED'); assert.equal(await page.evaluate(() => document.activeElement.id), 'ledSizeIn', 'focus vào ô nhập');
  assert.equal(await page.inputValue('#ledSizeIn'), '1280 x 384', 'điền sẵn cỡ hiện tại');
  await page.fill('#ledSizeIn', '2000 × 500'); await page.press('#ledSizeIn', 'Enter'); await wait(300);
  assert.deepEqual(st.canvas, { mode: 'custom', w: 2000, h: 500 }); assert.equal(await toastText(page), 'Xuất ra LED: 2000 × 500');
  list = await items(page); assert.ok(list.includes('✓ Nhập Rộng × Cao… (đang là 2000 × 500)'), 'cỡ tự nhập được đánh dấu kèm số'); assert.equal(list.filter(t => t.startsWith('✓')).length, 1, 'chỉ một mục có dấu ✓');

  // 6) nhập sai: không đổi gì, báo lỗi, giữ nguyên chữ vừa gõ để sửa
  await clickItem(page, '✓ Nhập Rộng × Cao'); await wait(250);
  await page.fill('#ledSizeIn', 'abc'); await page.press('#ledSizeIn', 'Enter'); await wait(300);
  assert.deepEqual(st.canvas, { mode: 'custom', w: 2000, h: 500 }, 'nhập sai không đổi cỡ');
  assert.equal(await dlgTitle(page), 'Nhập kích thước xuất ra LED', 'ở lại hộp nhập'); assert.ok(/Chưa đúng dạng/.test(await dlgText(page)), 'có câu báo lỗi');
  assert.equal(await page.inputValue('#ledSizeIn'), 'abc', 'giữ chữ vừa gõ');
  // sửa lại cho đúng, số quá lớn bị ép và báo
  await page.fill('#ledSizeIn', '99999 x 99999'); await page.press('#ledSizeIn', 'Enter'); await wait(300);
  assert.ok(st.canvas.mode === 'custom' && st.canvas.w * st.canvas.h <= outputs.CANVAS_MAX_AREA, 'ép về ≤ 8K'); assert.ok(/đã chỉnh về cỡ cho phép/.test(await toastText(page)), 'báo số đã bị ép');
  // nút Hủy quay về hộp chọn, không đổi gì
  const keep = JSON.stringify(st.canvas); await clickItem(page, '✓ Nhập Rộng × Cao'); await wait(200);
  await page.evaluate(() => [...document.querySelectorAll('#modal .dbtn')].find(b => b.textContent === 'Hủy').click()); await wait(250);
  assert.equal(await dlgTitle(page), 'Kích thước xuất ra LED'); assert.equal(JSON.stringify(st.canvas), keep, 'Hủy không đổi cỡ');

  // 7) về Tự động
  await clickItem(page, 'Tự động'); await wait(300);
  assert.deepEqual(st.canvas, { mode: 'auto' }); assert.equal(await toastText(page), 'Xuất ra LED: Tự động'); assert.ok((await items(page))[0].startsWith('✓ Tự động'));

  // 8) Escape đóng hộp, trả focus; mở lại Cài đặt thấy nhãn mới
  await page.keyboard.press('Escape'); await wait(150); assert.equal(await dlgTitle(page), null, 'Escape đóng hộp');
  await clickItem(page, 'Xong').catch(() => {}); await openSettings(page); assert.ok((await items(page)).includes('Kích thước xuất ra LED: Tự động'));
  await page.keyboard.press('Escape'); await wait(100);

  // 9) Map LED đang dùng: ghi chú + nhãn "(theo Map LED)"; cảnh báo Windows Scale hiện trong hộp
  st.canvas = { mode: 'custom', w: 1280, h: 384 }; st.maps = [{ id: 'sa', name: 'Sân khấu A', canvas: { w: 1920, h: 1080 }, zones: [] }]; st.active = 'sa'; st.warn = outputs.scaleWarning(1.25);
  await openSettings(page); assert.ok((await items(page)).includes('Kích thước xuất ra LED: 1920 × 1080 (theo Map LED)'), 'nhãn theo Map đang dùng');
  await clickItem(page, 'Kích thước xuất ra LED'); await wait(250);
  const txt = await dlgText(page); assert.ok(/Sân khấu A/.test(txt) && /1920 × 1080/.test(txt) && /áp dụng khi bỏ cấu hình/.test(txt), 'ghi chú Map đang dùng'); assert.ok(/Scale 125%/.test(txt), 'cảnh báo Windows Scale');
  assert.ok((await items(page)).includes('✓ 1280 × 384 (10×3 tấm P3)'), 'vẫn thấy cỡ trong cài đặt (áp dụng khi bỏ Map)');
  if (shots) await page.screenshot({ path: path.join(shots, 'gd17-8-map-dang-dung.png') });
  await page.keyboard.press('Escape'); await wait(100);

  // 10) R11: chỉ gọi các lệnh cỡ LED/Cài đặt, không lệnh nào đụng nhạc/hàng đợi/màn hình/Bàn LED
  for (const c of st.calls) assert.ok(ALLOWED.has(c[0]), 'lệnh lạ: ' + c[0]);
  assert.equal(st.calls.some(c => /^(ctl|control|play|pause|next|setScreen|mixer)/i.test(c[0])), false, 'không đụng nhạc/hàng đợi/màn hình (R11)');
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close();
  console.log('17.8 giao diện cỡ xuất ra LED (chỉ FULL/SMIX, Tự động/5 cỡ/nhập tay, ✓, nhập sai giữ chữ, báo ép số, Map đang dùng, Scale, Escape, R11): đạt');
})().catch(e => { console.error(e); process.exit(1); });

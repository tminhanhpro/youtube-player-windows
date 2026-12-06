'use strict';
// U1.2 (giao diện) — Cài đặt → "Kích thước đầu ra" trong Chromium thật, main giả dùng main/outputs.js THẬT (cùng cách với led-size-ui-test).
// Kiểm: hiện cỡ đang dùng, Tự động + 5 cỡ có sẵn có dấu ✓ đúng mục, bấm cỡ → setLedSize đúng chữ, nhập Rộng × Cao (nút Áp dụng + Enter),
// nhập sai giữ lại chữ và báo lỗi, số bị ép thì ô nhập hiện cỡ thật, ghi chú Map LED / Windows Scale / cắt hình, cập nhật khi nhận sự kiện led-output,
// không ghi đè ô đang gõ dở, rời mục thì huỷ đăng ký, chỉ gọi getLedOutput/setLedSize (R3/R11), không tràn ngang ở 720×460.
const path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const outputs = require('../main/outputs');
const R = f => 'file://' + path.join(__dirname, '..', 'renderer', f);

(async () => {
  const browser = await chromium.launch(), errors = [];
  const shots = process.env.LED_SHOT ? path.join(__dirname, '..', 'docs', 'nghiem-thu') : null; if (shots) fs.mkdirSync(shots, { recursive: true });

  async function open(init, hash) {
    const page = await browser.newPage({ viewport: { width: 980, height: 640 } });
    page.on('pageerror', e => errors.push(String(e)));
    const st = { calls: [], canvas: { mode: 'auto' }, maps: [], active: '', warn: null, display: null, ...(init || {}) };
    const info = () => {
      const eff = outputs.effective(st.canvas, st.maps, st.active);
      return { canvas: st.canvas, maps: st.maps, active: st.active, effective: eff, presets: outputs.PRESETS, minZone: outputs.MIN_ZONE,
        scale: { scaleFactor: st.warn ? 1.25 : 1, warn: st.warn, display: st.display },
        crop: eff.canvas.mode === 'custom' ? outputs.cropWarning({ w: eff.canvas.w, h: eff.canvas.h }, st.display) : null,
        size: outputs.sizeSource(st.canvas, st.maps, st.active), presetId: outputs.presetIdOf(st.canvas) };
    };
    st.info = info;
    await page.exposeFunction('__main', async (m, a) => {
      st.calls.push([m, a]);
      switch (m) {
        case 'getLedOutput': return info();
        case 'setLedSize': { const r = outputs.parseSizeText(a[0]); if (!r.ok) return { ...info(), error: r.error }; st.canvas = r.canvas; return { ...info(), error: null, clamped: r.clamped }; }
        default: throw new Error('lệnh không được gọi từ mục Kích thước đầu ra: ' + m);
      }
    });
    await page.addInitScript(() => {
      const h = {}; window.__subs = 0; window.__unsubs = 0;
      window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
      window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); window.__subs++; return () => { window.__unsubs++; h[c] = (h[c] || []).filter(x => x !== f); }; }, send: () => {}, call: (m, a) => window.__main(m, a || []) };
    });
    await page.goto(R('settings.html') + (hash || '')); await page.waitForSelector('#sizeOpts .opt');
    return { page, st };
  }
  const calls = (st, name) => st.calls.filter(c => c[0] === name);
  const on = page => page.$$eval('#sizeOpts .opt.on', ns => ns.map(n => n.dataset.size));
  const optTexts = page => page.$$eval('#sizeOpts .opt', ns => ns.map(n => n.textContent));
  const val = (page, id) => page.inputValue(id);
  const wait = (p, ms) => p.waitForTimeout(ms);

  // 1) mặc định Tự động: đúng 6 lựa chọn, ✓ ở Tự động, ô nhập trống, hiện "Tự động"
  {
    const { page, st } = await open();
    assert.equal(await page.textContent('#pane h1'), 'Kích thước đầu ra');
    assert.equal(await page.textContent('#sizeNowLabel'), 'Tự động');
    const t = await optTexts(page);
    assert.equal(t.length, 6, 'Tự động + 5 cỡ có sẵn'); assert.equal(t[0], '✓ Tự động (lấp đầy cửa sổ LED)');
    assert.deepEqual(t.slice(1), outputs.PRESETS.map(p => p.name), 'năm cỡ lấy đúng từ outputs.PRESETS, chưa cỡ nào có ✓');
    assert.deepEqual(await on(page), ['auto']); assert.equal(await page.getAttribute('#sizeOpts .opt[data-size=auto]', 'aria-checked'), 'true');
    assert.equal(await page.getAttribute('#sizeOpts .opt[data-size=fhd]', 'aria-checked'), 'false');
    assert.equal(await val(page, '#sizeW'), ''); assert.equal(await val(page, '#sizeH'), '');
    assert.equal(await page.locator('#sizeNotes .note').count(), 0, 'không có cảnh báo nào');
    assert.deepEqual(calls(st, 'getLedOutput').length >= 1, true); assert.equal(calls(st, 'setLedSize').length, 0, 'mở mục không ghi gì');
    if (shots) await page.screenshot({ path: path.join(shots, 'u1.2-kich-thuoc-tu-dong.png') });
    await page.close();
  }

  // 2) bấm cỡ có sẵn → setLedSize('1280x384'), ✓ chuyển sang cỡ đó, ô nhập hiện số, thông báo; bấm Tự động → trở lại
  {
    const { page, st } = await open();
    await page.click('#sizeOpts .opt[data-size=strip]'); await wait(page, 80);
    assert.deepEqual(calls(st, 'setLedSize').pop(), ['setLedSize', ['1280x384']]); assert.deepEqual(st.canvas, { mode: 'custom', w: 1280, h: 384 });
    assert.deepEqual(await on(page), ['strip']); assert.equal(await page.textContent('#sizeNowLabel'), '1280 × 384');
    assert.equal(await val(page, '#sizeW'), '1280'); assert.equal(await val(page, '#sizeH'), '384');
    assert.equal(await page.textContent('#sizeMsg'), 'Xuất ra LED: 1280 × 384'); assert.equal(await page.getAttribute('#sizeMsg', 'class'), 'smsg');
    await page.click('#sizeOpts .opt[data-size=uhd]'); await wait(page, 80);
    assert.deepEqual(st.canvas, { mode: 'custom', w: 3840, h: 2160 }); assert.deepEqual(await on(page), ['uhd']);
    await page.click('#sizeOpts .opt[data-size=auto]'); await wait(page, 80);
    assert.deepEqual(calls(st, 'setLedSize').pop(), ['setLedSize', ['auto']]); assert.deepEqual(st.canvas, { mode: 'auto' });
    assert.deepEqual(await on(page), ['auto']); assert.equal(await val(page, '#sizeW'), ''); assert.equal(await page.textContent('#sizeMsg'), 'Xuất ra LED: Tự động');
    await page.close();
  }

  // 3) nhập Rộng × Cao: nút Áp dụng và Enter; cỡ riêng không khớp mẫu → không ✓ ở mẫu nào; nhãn đúng
  {
    const { page, st } = await open();
    await page.fill('#sizeW', '1600'); await page.fill('#sizeH', '900'); await page.click('#sizeApply'); await wait(page, 80);
    assert.deepEqual(calls(st, 'setLedSize').pop(), ['setLedSize', ['1600 x 900']]); assert.deepEqual(st.canvas, { mode: 'custom', w: 1600, h: 900 });
    assert.deepEqual(await on(page), [], 'cỡ riêng: không mẫu nào có ✓'); assert.equal(await page.textContent('#sizeNowLabel'), '1600 × 900');
    assert.equal(await page.textContent('#sizeMsg'), 'Xuất ra LED: 1600 × 900');
    await page.fill('#sizeW', '1280'); await page.fill('#sizeH', '720'); await page.press('#sizeH', 'Enter'); await wait(page, 80);
    assert.deepEqual(st.canvas, { mode: 'custom', w: 1280, h: 720 }); assert.deepEqual(await on(page), ['hd'], 'cỡ trùng mẫu thì mẫu đó có ✓');
    await page.fill('#sizeW', '2000'); await page.press('#sizeW', 'Enter'); await wait(page, 80);   // thiếu Cao → BAD? (hỏi lại: Cao vẫn là 720 → hợp lệ)
    assert.deepEqual(st.canvas, { mode: 'custom', w: 2000, h: 720 });
    await page.close();
  }

  // 4) nhập sai: giữ nguyên chữ, báo lỗi đỏ, không đổi cỡ đang dùng
  {
    const { page, st } = await open({ canvas: { mode: 'custom', w: 1280, h: 384 } });
    assert.deepEqual(await on(page), ['strip']); assert.equal(await val(page, '#sizeW'), '1280');
    for (const [w, h] of [['abc', '100'], ['', ''], ['1280', ''], ['-5', '300'], ['0', '0']]) {
      await page.fill('#sizeW', w); await page.fill('#sizeH', h); await page.click('#sizeApply'); await wait(page, 60);
      assert.ok((await page.textContent('#sizeMsg')).startsWith('Không đặt được kích thước này'), 'báo lỗi cho ' + JSON.stringify([w, h]));
      assert.ok((await page.getAttribute('#sizeMsg', 'class')).includes('bad'), 'màu lỗi');
      assert.equal(await val(page, '#sizeW'), w, 'giữ lại chữ đã gõ'); assert.equal(await val(page, '#sizeH'), h);
      assert.deepEqual(st.canvas, { mode: 'custom', w: 1280, h: 384 }, 'cỡ đang dùng không đổi');
    }
    assert.deepEqual(await on(page), ['strip'], 'vẫn ✓ cỡ cũ');
    await page.close();
  }

  // 5) số quá lớn bị ép: báo "đã chỉnh", ô nhập hiện cỡ thật
  {
    const { page, st } = await open();
    await page.fill('#sizeW', '99999'); await page.fill('#sizeH', '500'); await page.click('#sizeApply'); await wait(page, 80);
    assert.deepEqual(st.canvas, { mode: 'custom', w: 16384, h: 500 });
    assert.equal(await page.textContent('#sizeMsg'), 'Xuất ra LED: 16384 × 500 (đã chỉnh về cỡ cho phép)');
    assert.equal(await val(page, '#sizeW'), '16384'); assert.equal(await val(page, '#sizeH'), '500');
    await page.close();
  }

  // 6) ghi chú: Map LED đang dùng, Windows Scale ≠ 100%, canvas lớn hơn màn LED
  {
    const map = { id: 'm1', name: 'Sân khấu A', canvas: { w: 1920, h: 640 }, zones: [] };
    const { page } = await open({ canvas: { mode: 'custom', w: 1280, h: 384 }, maps: [map], active: 'm1', warn: outputs.scaleWarning(1.25), display: { w: 1920, h: 1080 } });
    assert.equal(await page.textContent('#sizeNowLabel'), '1920 × 640 (theo Map LED)');
    const mt = await page.textContent('#sizeMapNote'); assert.ok(mt.includes('Sân khấu A') && mt.includes('1920 × 640') && mt.includes('bỏ cấu hình'), mt);
    assert.ok((await page.textContent('#sizeScaleNote')).length > 10, 'có cảnh báo Windows Scale');
    assert.deepEqual(await on(page), ['strip'], 'dấu ✓ theo cỡ trong cài đặt (không theo Map)');
    if (shots) await page.screenshot({ path: path.join(shots, 'u1.2-kich-thuoc-map-scale.png') });
    await page.close();
    const b = await open({ canvas: { mode: 'custom', w: 3840, h: 2160 }, display: { w: 1920, h: 1080 } });
    assert.equal(await b.page.locator('#sizeCropNote').count(), 1, 'canvas lớn hơn màn LED → cảnh báo cắt hình'); assert.ok((await b.page.textContent('#sizeCropNote')).startsWith('⚠ '));
    await b.page.click('#sizeOpts .opt[data-size=hd]'); await wait(b.page, 80);
    assert.equal(await b.page.locator('#sizeCropNote').count(), 0, 'đổi về cỡ nhỏ thì hết cảnh báo');
    assert.equal(await b.page.textContent('#sizeMsg'), 'Xuất ra LED: 1280 × 720'); await b.page.close();
  }

  // 7) sự kiện led-output (Map LED / Bàn LED đổi cỡ khi cửa sổ đang mở) → vẽ lại; không ghi đè ô đang gõ dở; rời mục thì huỷ đăng ký
  {
    const { page, st } = await open();
    st.canvas = { mode: 'custom', w: 1920, h: 1080 };
    await page.evaluate(i => window.__emit('led-output', i), st.info()); await wait(page, 60);
    assert.deepEqual(await on(page), ['fhd']); assert.equal(await page.textContent('#sizeNowLabel'), '1920 × 1080'); assert.equal(await val(page, '#sizeW'), '1920');
    await page.focus('#sizeW'); await page.fill('#sizeW', '77');   // đang gõ dở
    st.canvas = { mode: 'custom', w: 3840, h: 2160 };
    await page.evaluate(i => window.__emit('led-output', i), st.info()); await wait(page, 60);
    assert.deepEqual(await on(page), ['uhd'], 'dấu ✓ vẫn cập nhật'); assert.equal(await val(page, '#sizeW'), '77', 'không ghi đè chữ đang gõ');
    // dữ liệu hỏng từ sự kiện: không ném lỗi
    await page.evaluate(() => window.__emit('led-output', null)); await wait(page, 40);
    assert.ok((await page.textContent('#sizeNow')).includes('Không đọc được'));
    // rời sang mục khác: huỷ đăng ký; sự kiện sau đó không làm gì
    assert.equal(await page.evaluate(() => [window.__subs, window.__unsubs]).then(a => a[0] >= 1 && a[1] === 0), true);
    await page.click('#tab-gpu'); await wait(page, 40);
    assert.equal(await page.evaluate(() => window.__unsubs), 1, 'rời mục Kích thước thì huỷ đăng ký led-output');
    await page.evaluate(() => window.__emit('led-output', {})); assert.equal(await page.textContent('#pane h1'), 'Card đồ hoạ');
    await page.click('#tab-size'); await page.waitForSelector('#sizeOpts .opt'); assert.equal(await page.evaluate(() => window.__subs), 2, 'quay lại mục thì đăng ký lại');
    await page.close();
  }

  // 8) Esc khi đang ở ô nhập vẫn đóng cửa sổ như U1.1 (Enter không đóng), không tràn ngang ở 720×460, nút Đóng luôn thấy
  {
    const { page } = await open({ canvas: { mode: 'custom', w: 1280, h: 384 }, maps: [{ id: 'm1', name: 'Sân khấu A rất dài để thử xuống dòng', canvas: { w: 1920, h: 640 }, zones: [] }], active: 'm1', warn: outputs.scaleWarning(1.25), display: { w: 1000, h: 500 } });
    await page.evaluate(() => { window.__closed = 0; window.close = () => { window.__closed++; }; });
    await page.focus('#sizeW'); await page.press('#sizeW', 'Escape'); assert.equal(await page.evaluate(() => window.__closed), 1, 'Esc đóng cửa sổ');
    await page.setViewportSize({ width: 720, height: 460 }); await wait(page, 60);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'không tràn ngang');
    assert.equal(await page.evaluate(() => { const r = document.getElementById('close').getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0; }), true, 'nút Đóng luôn thấy');
    assert.equal(await page.evaluate(() => { const p = document.getElementById('pane'); return p.scrollHeight > p.clientHeight ? getComputedStyle(p).overflowY !== 'hidden' : true; }), true, 'nội dung dài thì cuộn được');
    await page.close();
  }

  // 9) không có cầu nối ytp (mở trang ngoài app): báo rõ, không lỗi
  {
    const page = await browser.newPage({ viewport: { width: 980, height: 640 } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(R('settings.html')); await wait(page, 100);
    assert.equal(await page.textContent('#sizeNow'), 'Không kết nối được với ứng dụng.'); assert.equal(await page.isDisabled('#sizeApply'), true);
    await page.close();
  }

  await browser.close();
  assert.deepEqual(errors, [], 'không có lỗi trang: ' + errors.join(' | '));
  console.log('settingswin-size-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

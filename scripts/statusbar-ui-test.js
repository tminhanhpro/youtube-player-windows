'use strict';
// U3.2 (Chromium thật) — thanh trạng thái dưới đáy + mục Cài đặt → Giao diện, main giả.
// Kiểm: KARAOKE mặc định không thấy và không hỏi số liệu (R1); FULL/SMIX thấy, nằm sát đáy, đúng khuôn chữ; KHÔNG đổi bố cục (đo vị trí các khối trước/sau khi hiện);
// vàng/đỏ theo ngưỡng; sự kiện 'sysmon' cập nhật ngay; tắt/bật bằng 'statusbar-conf'; cửa sổ hẹp không tràn ngang; nền sáng vẫn đọc được;
// mục Giao diện: 3 công tắc đúng tên, bấm gọi setStatusBar(chế độ, bật/tắt) một lần, hiện kết quả main trả về; không lỗi JS.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const R = f => 'file://' + path.join(__dirname, '..', 'renderer', f);

(async () => {
  const browser = await chromium.launch(), errors = [];
  const wait = (p, ms) => p.waitForTimeout(ms);
  const vis = (p, s) => p.locator(s).isVisible();

  // ---------- A) dashboard
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  let conf = { KARAOKE: false, FULL: true, SMIX: true }, mon = { cpu: 1, ram: 36, gpus: [{ name: 'Intel HD 630', pct: 5 }, { name: 'NVIDIA Quadro M1200', pct: 0 }], at: 1 }, fpsInfo = { raf: 22, hidden: false }, counts = { sysmon: 0, kmixFpsGet: 0 };
  await page.exposeFunction('__main', async m => {
    if (m === 'sysmon') { counts.sysmon++; return mon; } if (m === 'kmixFpsGet') { counts.kmixFpsGet++; return fpsInfo; }
    if (m === 'appVersion') return '1.7.0'; if (m === 'getStatusBar') return conf; return null;
  });
  await page.addInitScript(() => {
    const h = {}; window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
    window.ytp = {
      on: (c, f) => { (h[c] = h[c] || []).push(f); return () => {}; }, send() {},
      call: async (m, a) => {
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return window.__mode || 'KARAOKE'; if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] }; if (m === 'sfxList' || m === 'dlIds') return [];
        if (['sysmon', 'kmixFpsGet', 'appVersion', 'getStatusBar'].includes(m)) return window.__main(m, a || []);
        return null;
      }
    };
  });
  await page.goto(R('dashboard.html')); await wait(page, 500);
  const setMode = async m => { await page.evaluate(x => { window.__mode = x; window.__emit('mode', x); }, m); await wait(page, 200); };
  const bar = () => page.locator('#statusBar');
  const shown = () => page.evaluate(() => [...document.querySelectorAll('#statusBar .sbseg')].filter(e => !e.hidden && e.textContent).map(e => e.textContent).join('·'));
  const rects = () => page.evaluate(() => ['.top', '#dash'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(n => Math.round(n * 10) / 10); }));

  // 1) KARAOKE: không thấy, không hỏi số liệu (R1)
  assert.equal(await vis(page, '#statusBar'), false, 'KARAOKE: thanh ẩn mặc định');
  counts.sysmon = counts.kmixFpsGet = 0; await wait(page, 2600); assert.equal(counts.sysmon + counts.kmixFpsGet, 0, 'KARAOKE: không hỏi sysmon/FPS');

  // 2) FULL: thấy, sát đáy, đúng khuôn chữ, KHÔNG đổi bố cục
  await setMode('FULL'); await wait(page, 300);
  assert.equal(await vis(page, '#statusBar'), true, 'FULL: thanh hiện');
  assert.equal(await shown(), 'SLED Control Center 1.7.0·CPU 1%·GPU 1 5%·GPU 2 0%·RAM 36%·FPS 22');
  const b = await bar().boundingBox(); assert.ok(Math.abs(b.y + b.height - 1080) <= 1, 'sát đáy cửa sổ'); assert.ok(Math.abs(b.height - 24) <= 1, 'cao 24 px ở 1920'); assert.ok(b.width >= 1919, 'trải hết chiều ngang');
  // S11.8: thanh trên của FULL nay khác KARAOKE (S2.6), nên so ngay trong FULL: tắt thanh rồi bật lại
  const rFull = await rects();
  await page.evaluate(() => window.__emit('statusbar-conf', { KARAOKE: false, FULL: false, SMIX: true })); await wait(page, 200);
  const rOff = await rects();
  await page.evaluate(() => window.__emit('statusbar-conf', { KARAOKE: false, FULL: true, SMIX: true })); await wait(page, 300);
  assert.deepEqual(rFull, rOff, 'hiện thanh không làm lệch bố cục (nằm trong dải đệm 24 px)');
  assert.equal(await page.locator('#statusBar [data-seg=gpu2]').getAttribute('title'), 'NVIDIA Quadro M1200', 'rê chuột vào GPU thấy tên card');
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('statusBar')).pointerEvents), 'none', 'không chặn chuột của nút bên dưới');
  // không che nút nào đang THẤY của giao diện (nút bị khối khác phủ sẵn / nằm ngoài cửa sổ không tính): đáy mọi nút thấy được đều nằm trên thanh
  assert.ok(await page.evaluate(() => { const bar = document.getElementById('statusBar').getBoundingClientRect(); return [...document.querySelectorAll('#dash button')].filter(e => { const r = e.getBoundingClientRect(); if (!e.offsetParent || r.height <= 0 || r.top >= innerHeight) return false; const at = document.elementFromPoint(r.x + r.width / 2, Math.min(r.y + r.height / 2, innerHeight - 1)); return !!at && e.contains(at); }).every(e => e.getBoundingClientRect().bottom <= bar.top + 1); }), 'không nút nào bị thanh che');

  // 3) màu theo ngưỡng, sự kiện sysmon cập nhật ngay
  const color = seg => page.evaluate(s => getComputedStyle(document.querySelector('#statusBar [data-seg=' + s + ']')).color, seg);
  const okC = await color('cpu');
  await page.evaluate(() => window.__emit('sysmon', { cpu: 75, ram: 95, gpus: [{ name: 'x', pct: 91 }, { name: 'y', pct: 2 }] })); await wait(page, 60);
  assert.ok((await shown()).includes('CPU 75%') && (await shown()).includes('RAM 95%'), 'sự kiện sysmon cập nhật ngay');
  assert.equal(await page.locator('#statusBar [data-seg=cpu]').getAttribute('class'), 'sbseg sb-warn'); assert.equal(await page.locator('#statusBar [data-seg=ram]').getAttribute('class'), 'sbseg sb-bad'); assert.equal(await page.locator('#statusBar [data-seg=gpu1]').getAttribute('class'), 'sbseg sb-bad');
  assert.notEqual(await color('cpu'), okC, 'vàng khác màu thường'); assert.notEqual(await color('ram'), await color('cpu'), 'đỏ khác vàng');
  await page.evaluate(() => window.__emit('sysmon', { cpu: null, ram: null, gpus: null })); await wait(page, 60);
  assert.ok((await shown()).includes('CPU —') && (await shown()).includes('GPU —') && (await shown()).includes('RAM —'), 'không đọc được -> «—»');
  // FPS cập nhật theo vòng hỏi 2 s
  fpsInfo = { raf: 12, hidden: false }; await wait(page, 2400); assert.ok((await shown()).endsWith('FPS 12'), 'FPS theo bộ đo Output'); assert.equal(await page.locator('#statusBar [data-seg=fps]').getAttribute('class'), 'sbseg sb-bad', 'FPS 12 đỏ');
  fpsInfo = null; await wait(page, 2400); assert.ok((await shown()).endsWith('FPS —'), 'chưa có số đo (Output chưa mở) -> «—»');

  // 4) tắt/bật bằng 'statusbar-conf'
  await page.evaluate(() => window.__emit('statusbar-conf', { KARAOKE: false, FULL: false, SMIX: true })); await wait(page, 100);
  assert.equal(await vis(page, '#statusBar'), false, 'tắt ở FULL: ẩn'); counts.sysmon = 0; await wait(page, 2400); assert.equal(counts.sysmon, 0, 'ẩn thì không hỏi số liệu nữa');
  await setMode('SMIX'); assert.equal(await vis(page, '#statusBar'), true, 'SMIX vẫn bật');
  await page.evaluate(() => window.__emit('statusbar-conf', { KARAOKE: true, FULL: false, SMIX: false })); await wait(page, 100); assert.equal(await vis(page, '#statusBar'), false);
  await setMode('KARAOKE'); assert.equal(await vis(page, '#statusBar'), true, 'bật ở KARAOKE thì KARAOKE cũng có thanh (người dùng chủ động)');
  await page.evaluate(() => window.__emit('statusbar-conf', { KARAOKE: false })); await wait(page, 100); assert.equal(await vis(page, '#statusBar'), false);

  // 5) cửa sổ hẹp / 125% DPI giả (1366×768, 720×460): không tràn ngang; nền sáng vẫn có màu chữ khác nền
  await page.evaluate(() => window.__emit('statusbar-conf', { KARAOKE: false, FULL: true, SMIX: true })); await setMode('FULL');
  for (const [w, h] of [[1366, 768], [720, 460]]) {
    await page.setViewportSize({ width: w, height: h }); await wait(page, 150);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'không tràn ngang ở ' + w);
    const bb = await bar().boundingBox(); assert.ok(bb && Math.abs(bb.y + bb.height - h) <= 1 && bb.width <= w + 1, 'thanh nằm sát đáy ở ' + w);
  }
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light')); await wait(page, 100);
  assert.notEqual(await page.evaluate(() => getComputedStyle(document.getElementById('statusBar')).color), await page.evaluate(() => getComputedStyle(document.getElementById('statusBar')).backgroundColor), 'nền sáng: chữ khác nền');
  await page.close();

  // ---------- B) cửa sổ Cài đặt → Giao diện
  const sp = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  sp.on('pageerror', e => errors.push(String(e)));
  let sconf = { KARAOKE: false, FULL: true, SMIX: true }, setCalls = [], failNext = false;
  await sp.exposeFunction('__set', async (m, a) => { if (m === 'getStatusBar') return sconf; if (m === 'setStatusBar') { setCalls.push(a); if (failNext) { failNext = false; return null; } sconf = Object.assign({}, sconf, { [a[0]]: a[1] }); return sconf; } return null; });
  await sp.addInitScript(() => { const h = {}; window.__emit = (c, d) => (h[c] || []).forEach(f => f(d)); window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); return () => {}; }, send() {}, call: async (m, a) => window.__set(m, a || []) }; });
  await sp.goto(R('settings.html') + '#ui'); await wait(sp, 300);
  assert.equal(await sp.textContent('#pane h1'), 'Giao diện'); assert.equal(await sp.locator('#soonBadge').count(), 0, 'mục Giao diện có nội dung thật');
  assert.deepEqual(await sp.$$eval('#sbOpts button', ns => ns.map(n => n.id)), ['sb-KARAOKE', 'sb-FULL', 'sb-SMIX']);
  assert.deepEqual(await sp.$$eval('#sbOpts button', ns => ns.map(n => n.getAttribute('aria-checked'))), ['false', 'true', 'true'], 'mặc định: KARAOKE tắt, FULL/SMIX bật');
  assert.ok((await sp.textContent('#sb-FULL')).startsWith('✓ Hiện ở chế độ FULL')); assert.ok((await sp.textContent('#sb-KARAOKE')).includes('Hiện ở chế độ KARAOKE'));
  await sp.click('#sb-KARAOKE'); await wait(sp, 100);
  assert.deepEqual(setCalls, [['KARAOKE', true]], 'bấm một lần gọi setStatusBar(KARAOKE, true) một lần'); assert.equal(await sp.getAttribute('#sb-KARAOKE', 'aria-checked'), 'true'); assert.ok((await sp.textContent('#sbMsg')).includes('Đã bật'));
  await sp.click('#sb-FULL'); await wait(sp, 100); assert.deepEqual(setCalls[1], ['FULL', false]); assert.equal(await sp.getAttribute('#sb-FULL', 'aria-checked'), 'false'); assert.ok((await sp.textContent('#sbMsg')).includes('Đã tắt'));
  failNext = true; await sp.click('#sb-SMIX'); await wait(sp, 100); assert.equal(await sp.getAttribute('#sb-SMIX', 'aria-checked'), 'true', 'main lỗi: giữ trạng thái cũ'); assert.equal(await sp.locator('#sbMsg.bad').count(), 1, 'báo lỗi');
  await sp.evaluate(() => window.__emit('statusbar-conf', { KARAOKE: false, FULL: true, SMIX: false })); await wait(sp, 60);
  assert.deepEqual(await sp.$$eval('#sbOpts button', ns => ns.map(n => n.getAttribute('aria-checked'))), ['false', 'true', 'false'], 'nơi khác đổi thì cửa sổ cập nhật theo');
  await sp.keyboard.press('Tab'); // bàn phím: nút công tắc focus được
  assert.equal(await sp.evaluate(() => document.activeElement && document.activeElement.tagName), 'BUTTON');
  await sp.close();

  await browser.close();
  assert.deepEqual(errors, [], 'không có lỗi JS: ' + errors.join(' | '));
  console.log('statusbar-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

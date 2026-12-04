'use strict';
// GĐ14.10 — menu chuột phải thẻ kết quả: "Tải về làm clip LED" (Chromium thật, main-process giả).
// KARAOKE: menu y như cũ (R1). FULL/SMIX: có thêm đúng 1 mục; bấm -> clipFromYoutube(hit, tab đang mở); toast cho từng kết quả; không tràn; chỉ bàn phím cũng dùng được.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');

(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1920, height: 1080 } }), errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  await p.addInitScript(() => {
    const handlers = {}; window.__calls = []; window.__mode = 'KARAOKE'; window.__ret = { ok: true, state: 'queued', reason: null };
    window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    const res = [{ videoId: 'vidAAAAAAA1', title: 'Nền hoa đào', channel: 'Kênh Một', durationSec: 100 }];
    const tabs = [{ id: 'tAAAA1', name: 'Tab 1', color: '#e53935', slots: Array(12).fill(null), count: 0, missingCount: 0 }, { id: 'tBBBB2', name: 'Tiệc', color: '#1e88e5', slots: Array(12).fill(null), count: 0, missingCount: 0 }, { id: 'tCCCC3', name: 'Tab 3', color: '#43a047', slots: Array(12).fill(null), count: 0, missingCount: 0 }];
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {}, pathFor: () => '',
      call: async (m, a) => {
        window.__calls.push([m, a]);
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: 'x', source: 'tv', channel: '', results: res, hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return window.__mode;
        if (m === 'setMode') { window.__mode = a[0]; return a[0]; }
        if (m === 'clipsList') return { tabs, max: { tabs: 8, slots: 12 } };
        if (m === 'clipFromYoutube') return window.__ret;
        if (m === 'getLedDrawer') return true;
        if (m === 'dlIds' || m === 'sfxList') return [];
        if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        return null;
      }
    };
    const push = () => window.__emit('state', { snap: { state: 'IDLE', nowPlaying: null, positionMs: 0, durationMs: 0, karaoke: false, netWait: false, dlVer: 0, queue: [] }, info: { ip: '1.1.1.1', port: 8080, qr: null, host: '', remoteConnected: true, who: null, net: { text: 'Wi-Fi', icon: 'wifi' }, cfg: { gridCols: 3, fullscreenSec: 0, qrHidden: false, maxHeight: 720, backend: 'AUTO' } }, ui: {} });
    setTimeout(push, 50); setTimeout(push, 250); setTimeout(push, 600);
  });
  await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await p.waitForTimeout(900);
  const wait = ms => p.waitForTimeout(ms || 200);
  const card = p.locator('.cardv[data-vid="vidAAAAAAA1"]'), menu = p.locator('.ctxm');
  const labels = () => p.locator('.ctxm .ctxi .tx').allTextContents();
  const toast = () => p.locator('#toast').textContent();
  const calls = m => p.evaluate(m => window.__calls.filter(c => c[0] === m), m);
  const setMode = async m => { await p.evaluate(m => { window.__mode = m; window.__emit('mode', m); }, m); await wait(250); };
  const open = async () => { await card.click({ button: 'right' }); await wait(200); };

  // 1) KARAOKE: menu giữ nguyên 5 mục (R1)
  await open();
  assert.deepEqual(await labels(), ['Phát ngay', 'Thêm vào hàng đợi', 'Thêm vào Yêu thích', 'Xem bài của kênh này', 'Mở trang kênh trên YouTube'], 'KARAOKE: menu không đổi');
  await p.keyboard.press('Escape'); await wait(100);

  // 2) FULL: thêm đúng 1 mục, nằm trước nhóm kênh
  await setMode('FULL'); await open();
  assert.deepEqual(await labels(), ['Phát ngay', 'Thêm vào hàng đợi', 'Thêm vào Yêu thích', 'Tải về làm clip LED', 'Xem bài của kênh này', 'Mở trang kênh trên YouTube']);
  assert.equal(await p.locator('.ctxm .ctxi', { hasText: 'Tải về làm clip LED' }).evaluate(e => e.querySelector('svg') !== null), true, 'có biểu tượng');
  const mb = await menu.boundingBox(); assert.ok(mb.y + mb.height <= 1080 && mb.x + mb.width <= 1920, 'menu không tràn');

  // 3) bấm: gửi hit + tab đang mở (tab đầu tiên), báo toast, đóng menu, chưa làm gì khác
  await p.evaluate(() => { window.__calls.length = 0; });
  await p.locator('.ctxm .ctxi', { hasText: 'Tải về làm clip LED' }).click(); await wait(300);
  const c = (await calls('clipFromYoutube'))[0];
  assert.ok(c, 'gọi clipFromYoutube'); assert.deepEqual(c[1][0], { videoId: 'vidAAAAAAA1', title: 'Nền hoa đào' }, 'chỉ gửi mã + tiêu đề, không đường dẫn'); assert.equal(c[1][1], 'tAAAA1', 'tab đang mở');
  assert.equal(await menu.count(), 0); assert.ok((await toast()).includes('Đang tải về làm clip LED') && (await toast()).includes('Tab 1') && (await toast()).includes('Nền hoa đào'), 'toast: ' + await toast());
  assert.deepEqual((await p.evaluate(() => window.__calls.map(x => x[0]))).filter(x => ['addHit', 'playHitNow'].includes(x)), [], 'không phát nhạc/không thêm hàng đợi');

  // 4) đổi tab đang mở -> gửi tab mới
  await p.evaluate(() => { window.__calls.length = 0; });
  await p.evaluate(() => window.__emit('clips-list', null)).catch(() => {});
  const tabBtn = p.locator('#clipTabs button', { hasText: 'Tiệc' });
  assert.equal(await tabBtn.count(), 1, 'có thẻ tab Tiệc ở ngăn Bàn LED');
  { await tabBtn.first().click(); await wait(150); await open(); await p.locator('.ctxm .ctxi', { hasText: 'Tải về làm clip LED' }).click(); await wait(300); assert.equal((await calls('clipFromYoutube'))[0][1][1], 'tBBBB2', 'gửi tab vừa chọn'); }

  // 5) các kết quả trả về
  const ret = async (r, want) => { await p.evaluate(r => { window.__ret = r; }, r); await open(); await p.locator('.ctxm .ctxi', { hasText: 'Tải về làm clip LED' }).click(); await wait(250); assert.ok((await toast()).includes(want), want + ' <- ' + await toast()); };
  await ret({ ok: true, state: 'already', reason: null }, 'đang chờ tải');
  await ret({ ok: false, state: null, reason: 'BUSY' }, 'quá nhiều');
  await ret({ ok: false, state: null, reason: 'NOMODE' }, 'KARAOKE');
  await ret({ ok: false, state: null, reason: 'BAD' }, 'Không tải được');

  // 6) toast khi tải xong (sự kiện clip-dl từ main)
  const ev = async (d, want) => { await p.evaluate(d => window.__emit('clip-dl', d), d); await wait(150); assert.ok((await toast()).includes(want), want + ' <- ' + await toast()); };
  await ev({ ok: true, reason: null, name: 'Nền hoa đào', tabName: 'Tiệc', index: 2, placed: true }, 'Đã thêm clip "Nền hoa đào" vào tab Tiệc, ô 3');
  await ev({ ok: false, reason: 'FULL', name: 'Nền hoa đào', tabName: 'Tiệc', index: -1 }, 'Tab Tiệc đã đầy');
  await ev({ ok: false, reason: 'NO_TAB', name: 'A' }, 'Mọi tab clip đều đã đầy');
  await ev({ ok: false, reason: 'AUDIO', name: 'A' }, 'chỉ có tiếng');
  await ev({ ok: false, reason: 'NOFILE', name: 'A' }, 'không thấy file');
  await ev({ ok: false, reason: 'FAILED', name: 'A' }, 'Không tải được "A" làm clip LED');
  await p.evaluate(() => window.__emit('clip-dl', null)); await p.evaluate(() => window.__emit('clip-dl', 'x'));

  // 7) chỉ dùng bàn phím: ArrowDown tới mục, Enter chạy
  await p.evaluate(() => { window.__ret = { ok: true, state: 'queued', reason: null }; window.__calls.length = 0; });
  await card.focus(); await p.evaluate(() => document.querySelector('.cardv[data-vid="vidAAAAAAA1"]')._long && document.querySelector('.cardv[data-vid="vidAAAAAAA1"]')._long()); await wait(200);
  for (let i = 0; i < 3; i++) { await p.keyboard.press('ArrowDown'); }
  assert.equal(await p.evaluate(() => document.activeElement.textContent), 'Tải về làm clip LED', 'mũi tên tới đúng mục: ' + await p.evaluate(() => document.activeElement.textContent));
  await p.keyboard.press('Enter'); await wait(250);
  assert.equal((await calls('clipFromYoutube')).length, 1); assert.equal(await menu.count(), 0);

  // 8) về KARAOKE: mục biến mất
  await setMode('KARAOKE'); await open(); assert.equal((await labels()).includes('Tải về làm clip LED'), false); await p.keyboard.press('Escape');
  assert.deepEqual(errs, [], 'không lỗi trang: ' + errs.join('|'));
  await b.close();
  console.log('clipdl-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

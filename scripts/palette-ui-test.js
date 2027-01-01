'use strict';
// UX.8 (Chromium thật) — Tìm lệnh nhanh Ctrl+Shift+P: KARAOKE không có (R15) · FULL/SMIX: mở/đóng (Esc, bấm nền, bấm lại phím), gõ không dấu ra đúng lệnh,
// ↑↓ + Enter chạy đúng nút gốc, lọc theo chế độ, lệnh nguy hiểm luôn hỏi lại (mặc định «Không chạy»), gõ trong hộp không kích phím tắt khác,
// ĐANG DIỄN: lệnh nguy hiểm vẫn bị khoá (phải giữ nút). Chạy: node scripts/palette-ui-test.js
require('./_them-menu');
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const R = f => 'file://' + path.join(__dirname, '..', 'renderer', f);
(async () => {
  const browser = await chromium.launch(), errors = [];
  const wait = (p, ms) => p.waitForTimeout(ms);
  async function dash(mode) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(mode => {
      let liveOn = false; window.__calls = []; window.__clicked = [];
      document.addEventListener('click', e => { if (e.target && e.target.id) window.__clicked.push(e.target.id); }, true);
      window.ytp = {
        on: () => () => {}, send: () => {},
        call: async (m, a) => {
          window.__calls.push(m + (a && a.length ? ':' + JSON.stringify(a) : ''));
          if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (m === 'getMode') return mode;
          if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
          if (m === 'sfxList' || m === 'dlIds') return [];
          if (m === 'getLedDrawer') return false;
          if (m === 'showModeGet') return { live: liveOn, output: false, blocking: false };
          if (m === 'showModeSet') { liveOn = a[0] === true && mode !== 'KARAOKE'; return { live: liveOn, output: false, blocking: false }; }
          if (m === 'setScreen') return a[0];
          if (m === 'getSettings') return { tvOutput: 'AUTO' };
          return null;
        }
      };
    }, mode);
    await page.goto(R('dashboard.html')); await wait(page, 600);
    return page;
  }
  const open = page => page.evaluate(() => !!document.querySelector('.cpal-ov'));
  const items = page => page.evaluate(() => [...document.querySelectorAll('.cpal-item')].map(b => ({ id: b.dataset.cmd, sel: b.classList.contains('sel'), tags: (b.querySelector('.cpal-k') || {}).textContent || '' })));
  const clicked = page => page.evaluate(() => window.__clicked.slice());
  const modalOpen = page => page.evaluate(() => { const m = document.getElementById('modal'); return !!m && !m.hidden && m.children.length > 0; });
  const press = (page, k) => page.keyboard.press(k);
  const CS = 'Control+Shift+P';

  // ---- KARAOKE: không có gì (R15)
  {
    const page = await dash('KARAOKE');
    assert.equal(await open(page), false, 'KARAOKE: chưa có hộp');
    await press(page, CS); await wait(page, 150);
    assert.equal(await open(page), false, 'KARAOKE: Ctrl+Shift+P không mở gì');
    assert.equal(await page.evaluate(() => window.__palette.open()), false, 'KARAOKE: ngay cả gọi thẳng cũng từ chối');
    assert.equal(await page.evaluate(() => !!document.querySelector('.cpal-ov, .cpal')), false);
    await page.close();
  }

  // ---- FULL
  {
    const page = await dash('FULL');
    assert.equal(await open(page), false, 'FULL: hộp không có sẵn trong trang');
    await press(page, CS); await wait(page, 150);
    assert.equal(await open(page), true, 'Ctrl+Shift+P mở hộp');
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.className), 'cpal-in', 'ô gõ có focus sẵn');
    let it = await items(page); assert.ok(it.length > 0 && it.length <= 12, 'chưa gõ: có danh sách việc nằm sâu'); assert.ok(it.every(x => !/^clip-/.test(x.id)), 'lệnh menu clip không hiện');
    // bấm lại phím = đóng; Esc = đóng; bấm nền = đóng
    await press(page, CS); await wait(page, 100); assert.equal(await open(page), false, 'bấm lại phím → đóng');
    await press(page, CS); await wait(page, 100); await press(page, 'Escape'); await wait(page, 100); assert.equal(await open(page), false, 'Esc đóng');
    await press(page, CS); await wait(page, 100); await page.mouse.click(10, 10); await wait(page, 100); assert.equal(await open(page), false, 'bấm ra ngoài đóng');

    // Ctrl+K vẫn là ô tìm bài, không mở hộp lệnh
    await press(page, 'Control+k'); await wait(page, 100); assert.equal(await open(page), false, 'Ctrl+K không mở hộp lệnh');

    // gõ «black» → Blackout đứng đầu → Enter chạy đúng nút gốc, hộp tự đóng
    await press(page, CS); await wait(page, 100); await page.keyboard.type('black'); await wait(page, 100);
    it = await items(page); assert.equal(it[0].id, 'blackout'); assert.equal(it[0].sel, true, 'dòng đầu được chọn sẵn');
    await page.evaluate(() => { window.__calls.length = 0; window.__clicked.length = 0; });
    await press(page, 'Enter'); await wait(page, 300);
    assert.equal(await open(page), false, 'chạy xong hộp đóng'); assert.ok((await clicked(page)).includes('scrOff'), 'bấm đúng nút gốc của Blackout (scrOff)');
    assert.ok((await page.evaluate(() => window.__calls)).includes('setScreen:["BLACK"]'), 'Blackout đi qua đúng đường setScreen');

    await page.evaluate(() => { window.__calls.length = 0; }); await press(page, CS); await wait(page, 100); await page.keyboard.type('mmm'); await wait(page, 100);
    assert.ok(!(await page.evaluate(() => window.__calls)).some(c => c.startsWith('setDuck')), 'đang gõ trong hộp: phím M không kích MC'); await press(page, 'Escape'); await wait(page, 100);
    // gõ có dấu cách không kích phím tắt khác (GO = Space/Enter, M, W…): «tai san» → Tải Sẵn đứng đầu
    await page.evaluate(() => { window.__clicked.length = 0; window.__calls.length = 0; });
    await press(page, CS); await wait(page, 100); await page.keyboard.type('tai san'); await wait(page, 100);
    assert.equal((await items(page))[0].id, 'download', '«tai san» → Tải Sẵn Về Máy');
    assert.equal(await page.evaluate(() => document.querySelector('.cpal-in').value), 'tai san');
    assert.ok(!(await clicked(page)).includes('goBtn') && !(await clicked(page)).includes('b-mc'), 'gõ chữ/dấu cách/Enter-trong-ô không kích GO hay MC');
    // «có dấu» ra cùng kết quả
    await page.fill('.cpal-in', 'tải sẵn'); await wait(page, 100); assert.equal((await items(page))[0].id, 'download');
    // không khớp
    await page.fill('.cpal-in', 'zzzqqq'); await wait(page, 100); assert.equal((await items(page)).length, 0); assert.equal(await page.evaluate(() => !!document.querySelector('.cpal-empty')), true, 'báo không có lệnh khớp');
    await page.evaluate(() => { window.__clicked.length = 0; }); await press(page, 'Enter'); await wait(page, 100); assert.equal(await open(page), true, 'Enter khi không khớp: hộp vẫn mở để gõ lại'); assert.deepEqual(await clicked(page), [], 'và không chạy gì'); await press(page, 'Escape'); await wait(page, 100);

    // ↑↓ + Enter: «replay» → [led-replay, song-replay, …]; ↓ chọn dòng 2 rồi Enter → nút Phát lại bài (b-replay)
    await press(page, CS); await wait(page, 100); await page.keyboard.type('replay'); await wait(page, 100);
    it = await items(page); assert.equal(it[0].id, 'led-replay'); assert.equal(it[1].id, 'song-replay');
    await press(page, 'ArrowDown'); await wait(page, 60); it = await items(page); assert.equal(it[1].sel, true); assert.equal(it[0].sel, false);
    await press(page, 'ArrowUp'); await press(page, 'ArrowUp'); await wait(page, 60); it = await items(page); assert.equal(it[it.length - 1].sel, true, 'chạy vòng: lên từ dòng đầu → dòng cuối');
    await press(page, 'ArrowDown'); await press(page, 'ArrowDown'); await wait(page, 60); await page.evaluate(() => { window.__clicked.length = 0; });
    await press(page, 'Enter'); await wait(page, 200); assert.ok((await clicked(page)).includes('b-replay'), 'dòng 2 chạy đúng nút Phát lại bài');
    // bấm chuột vào dòng cũng chạy
    await page.evaluate(() => { window.__clicked.length = 0; });
    await press(page, CS); await wait(page, 100); await page.keyboard.type('sang toi'); await wait(page, 100);
    assert.equal((await items(page))[0].id, 'theme'); await page.click('.cpal-item'); await wait(page, 150);
    assert.equal(await open(page), false); assert.ok((await clicked(page)).includes('themeBtn'));
    // «gần đây» lên đầu lúc chưa gõ
    await press(page, CS); await wait(page, 100); it = await items(page); assert.deepEqual(it.slice(0, 3).map(x => x.id), ['theme', 'song-replay', 'blackout'], 'lệnh vừa chạy xếp trước (mới nhất đứng đầu)'); await press(page, 'Escape');

    // lọc theo chế độ: FULL thấy «cut» nhưng không thấy «Mở SMIX»
    await press(page, CS); await wait(page, 100); await page.keyboard.type('cut'); await wait(page, 100); assert.equal((await items(page))[0].id, 'cut');
    await page.fill('.cpal-in', 'mo smix'); await wait(page, 100); assert.ok(!(await items(page)).some(x => x.id === 'smix-open'), 'FULL không thấy lệnh chỉ của SMIX'); await press(page, 'Escape');

    // lệnh nguy hiểm: LUÔN hỏi lại, mặc định «Không chạy»
    await page.evaluate(() => { window.__clicked.length = 0; });
    await press(page, CS); await wait(page, 100); await page.keyboard.type('tat led'); await wait(page, 100);
    it = await items(page); assert.equal(it[0].id, 'led-close'); assert.ok(/hỏi lại/.test(it[0].tags), 'dòng có nhãn «hỏi lại»');
    await press(page, 'Enter'); await wait(page, 200);
    assert.equal(await open(page), false); assert.equal(await modalOpen(page), true, 'hiện hộp xác nhận'); assert.ok((await page.evaluate(() => document.getElementById('modal').textContent)).includes('Tắt LED'), 'hộp nêu đúng tên lệnh');
    assert.ok(!(await clicked(page)).includes('ledSysOff'), 'chưa chạy khi chưa xác nhận');
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.textContent), 'Không chạy', '«Không chạy» có focus sẵn');
    await press(page, 'Enter'); await wait(page, 150); assert.equal(await modalOpen(page), false); assert.ok(!(await clicked(page)).includes('ledSysOff'), 'Enter mặc định = KHÔNG chạy');
    await press(page, CS); await wait(page, 100); await page.keyboard.type('tat led'); await press(page, 'Enter'); await wait(page, 200);
    await page.click('#modal .dbtn.primary'); await wait(page, 250); assert.ok((await clicked(page)).includes('ledSysOff'), 'bấm «Chạy» mới chạy lệnh');

    // khẩn cấp (Blackout, Màn chờ) không bao giờ bị hỏi
    await page.evaluate(() => { window.__clicked.length = 0; });
    await press(page, CS); await wait(page, 100); await page.keyboard.type('man cho'); await wait(page, 100); assert.equal((await items(page))[0].id, 'standby'); await press(page, 'Enter'); await wait(page, 200);
    assert.equal(await modalOpen(page), false, 'Màn chờ không hỏi xác nhận'); assert.ok((await clicked(page)).includes('scrStandby'));

    // phím tắt thường vẫn chạy sau khi đóng hộp (dialogs trả về 0)
    await page.evaluate(() => { window.__calls.length = 0; });
    await press(page, CS); await wait(page, 100); await press(page, 'Escape'); await wait(page, 100);
    await page.evaluate(() => document.activeElement && document.activeElement.blur());   // Ctrl+K ở trên đã đưa focus vào ô tìm bài (đúng hành vi cũ) — bỏ focus để phím M là phím tắt
    await press(page, 'm'); await wait(page, 150); assert.ok((await page.evaluate(() => window.__calls)).some(c => c.startsWith('setDuck')), 'phím M (MC) chạy lại sau khi đóng hộp: dialogs không bị kẹt');
    assert.equal(await page.evaluate(() => document.querySelector('.cpal-ov')), null);
    await page.close();
  }

  // ---- SMIX: lọc theo chế độ
  {
    const page = await dash('SMIX');
    await press(page, CS); await wait(page, 150); assert.equal(await open(page), true, 'SMIX có hộp');
    await page.keyboard.type('mo smix'); await wait(page, 100); assert.equal((await items(page))[0].id, 'smix-open');
    await page.fill('.cpal-in', 'cat'); await wait(page, 100); assert.ok(!(await items(page)).some(x => x.id === 'cut'), 'SMIX không thấy CUT (chỉ FULL)');
    await press(page, 'Escape'); await page.close();
  }

  // ---- ĐANG DIỄN: lệnh nguy hiểm vẫn khoá dù đi đường tìm lệnh
  {
    const page = await dash('FULL');
    await page.click('#liveSw'); await wait(page, 300); assert.equal(await page.evaluate(() => document.body.classList.contains('m-live')), true, 'đang ở ĐANG DIỄN');
    await press(page, CS); await wait(page, 100); await page.keyboard.type('tat led'); await wait(page, 100);
    const it = await items(page); assert.equal(it[0].id, 'led-close'); assert.ok(/🔒/.test(it[0].tags), 'dòng có nhãn khoá khi đang diễn (' + it[0].tags + ')');
    await page.evaluate(() => { window.__clicked.length = 0; });
    await press(page, 'Enter'); await wait(page, 200); await page.click('#modal .dbtn.primary'); await wait(page, 250);
    assert.ok(!(await clicked(page)).includes('ledSysOff'), 'ĐANG DIỄN: tìm lệnh không né được luật «giữ nút 1,5 giây»');
    assert.equal(await page.evaluate(() => { const t = document.getElementById('toast'); return !!t && !t.hidden; }), true, 'có báo lý do');
    // lệnh khẩn cấp vẫn chạy ngay khi đang diễn
    await press(page, CS); await wait(page, 100); await page.keyboard.type('black'); await press(page, 'Enter'); await wait(page, 250);
    assert.ok((await clicked(page)).includes('scrOff'), 'Blackout chạy ngay khi đang diễn');
    await page.close();
  }

  await browser.close();
  assert.deepEqual(errors, [], 'không có lỗi trang: ' + errors.join(' | '));
  console.log('palette-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });

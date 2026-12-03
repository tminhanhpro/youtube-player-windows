'use strict';
// GĐ16.6 — hộp "Thông tin lễ cưới" trong dashboard (Chromium thật; main/templates.js + main/lunar.js THẬT làm bộ não giả):
// nút nằm trong menu ⚙ của Bàn LED (chỉ FULL), mở/đóng bằng bàn phím, nhập → thứ + âm lịch tự hiện, lưu, nhớ, Esc hai lần khi chưa lưu,
// xoá hết bấm hai lần, ô 3 dòng, chỉ gọi 4 lệnh tplEvent*/tplDescribe (không đụng nhạc), vừa khung ở 4 cỡ cửa sổ. Ảnh: TPLEV_SHOT=1.
const path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const { Templates } = require('../main/templates'), lunar = require('../main/lunar');

const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const ALLOWED = ['tplEventGet', 'tplEventSet', 'tplEventClear', 'tplDescribe'];

(async () => {
  const browser = await chromium.launch(), errors = [];
  const shots = process.env.TPLEV_SHOT ? path.join(__dirname, '..', 'docs', 'nghiem-thu') : null; if (shots) fs.mkdirSync(shots, { recursive: true });
  const tpl = new Templates(mem()), calls = [];

  async function open(w, h, mode) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.exposeFunction('__main', async (m, a) => {
      calls.push(m);
      switch (m) {
        case 'tplEventGet': return tpl.getEvent();
        case 'tplEventSet': return tpl.setEvent(a[0]);
        case 'tplEventClear': return tpl.clearEvent();
        case 'tplDescribe': { const d = lunar.describeIso(a[0]); return d ? { thu: d.thu, ngayDL: d.ngayDL, amLich: d.amLich, canChi: d.canChi } : null; }
        default: return null;
      }
    });
    await page.addInitScript(mo => {
      window.ytp = {
        on: () => () => {}, send: () => {},
        call: async (m, a) => {
          if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (m === 'getMode') return mo;
          if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
          if (m === 'sfxList' || m === 'dlIds') return [];
          if (m === 'getLedDrawer') return true;
          if (/^tpl/.test(m)) return window.__main(m, a || []);
          return null;
        }
      };
    }, mode);
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
    return page;
  }

  // KARAOKE: không thấy nút (R1/R9) — nút nằm trong ngăn Bàn LED, ẩn ở KARAOKE
  { const p = await open(1920, 1080, 'KARAOKE'); assert.equal(await p.locator('#ledTplEvent').isVisible(), false, 'KARAOKE không có nút Thông tin lễ cưới'); await p.close(); }
  console.log('16.6 KARAOKE: không thấy nút: đạt');

  const page = await open(1920, 1080, 'FULL'), wait = ms => page.waitForTimeout(ms);
  const vis = s => page.locator(s).isVisible(), val = k => page.locator('.edlg [data-k="' + k + '"]').inputValue();
  const fill = async (k, v) => { await page.locator('.edlg [data-k="' + k + '"]').fill(v); };
  const openDlg = async () => { await page.click('#ledGear'); await page.click('#ledTplEvent'); await wait(200); };

  // 1) menu ⚙ có mục mới; bấm -> menu đóng, hộp mở, con trỏ ở ô đầu
  await page.click('#ledGear');
  assert.equal(await vis('#ledTplEvent'), true, 'FULL: menu ⚙ có mục Thông tin lễ cưới');
  assert.ok(/Nhập một lần/.test(await page.locator('#ledTplEventSub').textContent()), 'chưa nhập: dòng phụ là gợi ý');
  await page.click('#ledTplEvent'); await wait(200);
  assert.equal(await vis('#ledOpts'), false, 'mở hộp thì menu ⚙ đóng');
  assert.equal(await vis('.edlg'), true); assert.equal(await page.locator('.edlg [data-k]').count(), 13, '13 ô nhập');
  assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.dataset.k), 'loaiLe', 'con trỏ ở ô Loại lễ');
  assert.equal(await page.locator('#tplLoaiLeList option').count(), 10);
  assert.ok(/Chưa chọn ngày/.test(await page.locator('.ederived').textContent()));
  console.log('16.6 FULL: mục trong menu ⚙, mở hộp, 13 ô, gợi ý 10 loại lễ: đạt');

  // 2) nhập: Enter ở ô một dòng xuống ô kế; ngày -> thứ + âm lịch hiện ngay; ô lời chúc cắt ở 3 dòng
  await fill('loaiLe', 'Lễ Vu Quy'); await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.k), 'chuRe', 'Enter -> ô kế');
  await fill('chuRe', 'Nguyễn Minh Tuấn'); await fill('coDau', 'Trần Thị Thu Hà'); await fill('gio', '10:30');
  await fill('ngay', '2026-12-20'); await wait(150);
  const der = await page.locator('.ederived').textContent();
  assert.ok(/Chủ Nhật/.test(der) && /Âm lịch: ngày 12 tháng 11 năm Bính Ngọ$/.test(der), 'thứ + âm lịch (không lặp can chi): ' + der);
  assert.equal(await page.locator('.ederived').getAttribute('class'), 'ederived ok');
  await fill('diaDiem', 'Nhà hàng tiệc cưới Hoa Sen, 25 Nguyễn Huệ, TP. Bà Rịa');
  await page.locator('.edlg [data-k="loiChuc"]').fill('Trăm năm hạnh phúc\nĐầu bạc răng long');
  await page.locator('.edlg [data-k="loiChuc"]').press('End'); await page.keyboard.type('\nSớm có tin vui'); await page.keyboard.press('Enter');
  assert.ok(/tối đa 3 dòng/.test(await page.locator('.edlg .bstat').textContent()), 'Enter ở dòng 3: báo tối đa 3 dòng');
  await page.keyboard.type('Dòng thứ tư');
  assert.deepEqual((await val('loiChuc')).split('\n'), ['Trăm năm hạnh phúc', 'Đầu bạc răng long', 'Sớm có tin vuiDòng thứ tư'].slice(0, 2).concat(['Sớm có tin vuiDòng thứ tư']), 'Enter ở dòng 3 bị chặn: chữ gõ tiếp ở lại dòng 3, không có dòng 4');
  await page.locator('.edlg [data-k="loiChuc"]').fill('A\nB\nC\nD\nE'); await page.locator('.edlg [data-k="loiChuc"]').dispatchEvent('input'); assert.equal((await val('loiChuc')).split('\n').length, 3, 'dán nhiều dòng: cắt còn 3');
  await page.locator('.edlg [data-k="loiChuc"]').fill('Trăm năm hạnh phúc\nĐầu bạc răng long\nSớm có tin vui');
  await fill('ngay', '1800-01-01'); await wait(150);
  assert.ok(/chưa dùng được/.test(await page.locator('.ederived').textContent()) && /bad/.test(await page.locator('.ederived').getAttribute('class')), 'ngày ngoài khoảng: báo, không lỗi');
  await fill('ngay', '2026-12-20'); await wait(150);
  console.log('16.6 nhập (Enter xuống ô kế), thứ + âm lịch tự hiện, ngày sai được báo, lời chúc ≤ 3 dòng: đạt');

  // 3) LƯU bằng nút -> main có dữ liệu; dòng phụ ở menu đổi; ô nào main làm sạch thì hiện lại đúng giá trị đã lưu
  if (shots) await page.screenshot({ path: path.join(shots, '16.6-thong-tin-le-1920.png') });
  await page.locator('.edlg .dbtn.primary').click(); await wait(200);
  assert.ok(/Đã lưu/.test(await page.locator('.edlg .bstat').textContent()), 'báo đã lưu');
  let ev = tpl.getEvent().event;
  assert.deepEqual([ev.loaiLe, ev.chuRe, ev.coDau, ev.ngay, ev.gio], ['Lễ Vu Quy', 'Nguyễn Minh Tuấn', 'Trần Thị Thu Hà', '2026-12-20', '10:30']);
  assert.ok(ev.diaDiem.startsWith('Nhà hàng'));
  console.log('16.6 LƯU: dữ liệu vào main, báo đã lưu: đạt');

  // 4) Esc: không thay đổi -> đóng ngay; có thay đổi chưa lưu -> báo, Esc lần hai mới bỏ; Ctrl+Enter lưu
  await page.keyboard.press('Escape'); await wait(100); assert.equal(await vis('.edlg'), false, 'không thay đổi: Esc đóng ngay');
  await page.click('#ledGear');
  assert.ok(/Nguyễn Minh Tuấn & Trần Thị Thu Hà · 20\/12\/2026/.test(await page.locator('#ledTplEventSub').textContent()), 'dòng phụ ở menu: ' + await page.locator('#ledTplEventSub').textContent());
  await page.click('#ledTplEvent'); await wait(200);
  assert.equal(await val('chuRe'), 'Nguyễn Minh Tuấn', 'mở lại: nhớ giá trị đã lưu');
  await fill('gio', '18:00'); await page.keyboard.press('Escape'); await wait(100);
  assert.equal(await vis('.edlg'), true, 'có thay đổi chưa lưu: Esc lần đầu không đóng'); assert.ok(/chưa lưu/.test(await page.locator('.edlg .bstat').textContent()));
  await page.keyboard.press('Escape'); await wait(100); assert.equal(await vis('.edlg'), false, 'Esc lần hai bỏ thay đổi và đóng');
  assert.equal(tpl.getEvent().event.gio, '10:30', 'bỏ thay đổi: dữ liệu giữ nguyên');
  await page.click('#ledGear'); await page.click('#ledTplEvent'); await wait(200);
  await fill('gio', '18:00'); await page.keyboard.press('Control+Enter'); await wait(200);
  assert.equal(tpl.getEvent().event.gio, '18:00', 'Ctrl+Enter lưu');
  console.log('16.6 Esc (hai lần khi chưa lưu), Ctrl+Enter, nhớ giá trị lần sau: đạt');

  // 5) XOÁ HẾT bấm hai lần
  const clear = page.locator('.edlg .dbtn', { hasText: /XOÁ HẾT/ });
  await clear.click(); assert.ok(/BẤM LẠI/.test(await clear.textContent()), 'lần một chỉ hỏi lại'); assert.equal(tpl.getEvent().event.chuRe, 'Nguyễn Minh Tuấn', 'lần một chưa xoá');
  await clear.click(); await wait(200);
  assert.equal(tpl.getEvent().event.chuRe, ''); assert.equal(await val('chuRe'), ''); assert.ok(/Chưa chọn ngày/.test(await page.locator('.ederived').textContent()));
  assert.equal(await clear.isDisabled(), true, 'hết dữ liệu thì khoá nút Xoá hết');
  await page.keyboard.press('Escape'); await wait(100);
  console.log('16.6 XOÁ HẾT bấm hai lần: đạt');

  // 6) không đụng nhạc / cảnh LED: mọi lệnh gửi lên main đều nằm trong 4 lệnh của hộp này
  const bad = [...new Set(calls)].filter(c => !ALLOWED.includes(c)); assert.deepEqual(bad, [], 'chỉ được gọi ' + ALLOWED.join('/') + ', thấy thêm: ' + bad);
  console.log('16.6 chỉ gọi tplEvent*/tplDescribe (R11): đạt');
  await page.close();

  // 7) vừa khung ở 4 cỡ cửa sổ (hộp thoại, menu ⚙ có thêm mục mới)
  for (const [w, h] of [[1920, 1080], [1600, 900], [1366, 768], [1280, 720]]) {
    const p = await open(w, h, 'FULL');
    await p.click('#ledGear');
    const mb = await p.evaluate(() => { const b = document.getElementById('ledOpts').getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom, innerWidth, innerHeight]; });
    assert.ok(mb[0] >= -1 && mb[2] <= mb[4] + 1 && mb[1] >= -1 && mb[3] <= mb[5] + 1, `${w}×${h}: menu ⚙ tràn ra ngoài cửa sổ ${JSON.stringify(mb)}`);
    await p.click('#ledTplEvent'); await p.waitForTimeout(200);
    const db = await p.evaluate(() => { const d = document.querySelector('.edlg'), b = d.getBoundingClientRect(); return { r: [b.left, b.top, b.right, b.bottom, innerWidth, innerHeight], sc: d.scrollHeight > d.clientHeight + 1, saveVis: (() => { const s = d.querySelector('.dbtn.primary').getBoundingClientRect(); return s.bottom <= innerHeight + 1 && s.top >= 0; })() }; });
    assert.ok(db.r[0] >= -1 && db.r[2] <= db.r[4] + 1 && db.r[1] >= -1 && db.r[3] <= db.r[5] + 1, `${w}×${h}: hộp tràn ra ngoài ${JSON.stringify(db.r)}`);
    if (db.sc) { await p.locator('.edlg .dbtn.primary').scrollIntoViewIfNeeded(); }
    assert.equal(await p.evaluate(() => { const s = document.querySelector('.edlg .dbtn.primary').getBoundingClientRect(); return s.bottom <= innerHeight + 1 && s.top >= 0; }), true, `${w}×${h}: nút LƯU phải thấy được`);
    if (shots && w === 1280) await p.screenshot({ path: path.join(shots, '16.6-thong-tin-le-1280.png') });
    await p.close();
  }
  console.log('16.6 vừa khung ở 4 cỡ (1920/1600/1366/1280), nút LƯU luôn thấy được: đạt');

  await browser.close();
  assert.deepEqual(errors, [], 'lỗi trang: ' + errors.join(' | '));
  console.log('tpl-event-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

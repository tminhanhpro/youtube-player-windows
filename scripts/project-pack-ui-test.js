'use strict';
// GĐ20.3 (Chromium thật) — công tắc "Lưu kèm file nhạc/clip vào thư mục dự án" trong ⚙ của Bàn LED + hộp tiến độ gói media:
//  1) công tắc nằm trong nhóm "Dự án" của ⚙ (không thêm nút ra ngoài, R2), nạp trạng thái lúc mở (getProjectPack), bấm thì gọi setProjectPack đúng giá trị và đổi aria-checked, menu không đóng;
//  2) Lưu dự án: khi main báo project-progress thì hiện hộp tiến độ (tên file, số file, MB, thanh %), hộp chặn phím tắt (Space không tạm dừng nhạc), nút Huỷ và Escape đều gọi projectCancel đúng một lần,
//     sau khi lệnh Lưu trả kết quả hộp tự đóng (kể cả khi lỗi) và trả focus; sự kiện tiến độ đến muộn không mở lại hộp;
//  3) thông báo đúng cho mọi kết quả: đã lưu kèm N file (chép bao nhiêu / đã có sẵn / file không còn), huỷ lúc gói, hết chỗ, lỗi chép; huỷ ở hộp chọn file vẫn im lặng;
//  4) Mở dự án không hiện hộp tiến độ; KARAOKE không thấy menu; không lỗi JS; không lệnh trình phát nào.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch(), errors = [], calls = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  let packOn = false, resolveSave = null, cancelCalls = 0;
  await page.exposeFunction('__main', async (m, a) => {
    calls.push([m, a]);
    switch (m) {
      case 'getProjectPack': return packOn;
      case 'setProjectPack': packOn = a[0] === true; return packOn;
      case 'projectCancel': cancelCalls++; return true;
      case 'projectSave': return new Promise(res => { resolveSave = res; });   // test quyết định lúc nào "Lưu xong"
      case 'projectOpen': return { ok: true, name: 'M', droppedTotal: 0, counts: {} };
      case 'tplEventGet': return { event: {} };
      default: return null;
    }
  });
  await page.addInitScript(() => {
    const handlers = {}; window.__sends = [];
    window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: (ch, d) => { window.__sends.push([ch, d]); },
      call: async (m, a) => {
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return 'FULL'; if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] }; if (m === 'sfxList' || m === 'dlIds') return [];
        if (m === 'getLedDrawer') return true;
        if (['getProjectPack', 'setProjectPack', 'projectCancel', 'projectSave', 'projectOpen', 'tplEventGet'].includes(m)) return window.__main(m, a || []);
        return null;
      }
    };
  });
  packOn = true;   // main đã lưu tuỳ chọn BẬT từ lần trước
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
  const wait = ms => page.waitForTimeout(ms), vis = sel => page.locator(sel).isVisible();
  const toastText = async () => { const t = page.locator('#toast'); return (await t.isVisible()) ? await t.textContent() : ''; };
  const clearToast = () => page.evaluate(() => { const t = document.getElementById('toast'); t.hidden = true; t.textContent = ''; });
  const emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
  const checked = () => page.locator('#ledProjPack').getAttribute('aria-checked');
  const pr = (o) => ({ phase: 'copy', done: 0, total: 3, bytes: 0, totalBytes: 0, file: '', ...o });

  // 1) công tắc
  assert.equal(await page.locator('#ledOpts [role=group][aria-label="Dự án"] #ledProjPack').count(), 1, 'công tắc nằm trong nhóm Dự án của ⚙ (R2: không thêm nút ra ngoài)');
  assert.equal(await page.locator('#ledProjPack').getAttribute('role'), 'menuitemcheckbox');
  assert.ok((await page.locator('#ledProjPack').getAttribute('title')).includes('media'), 'tooltip nói rõ thư mục media');
  assert.equal(await checked(), 'true', 'nạp trạng thái đã lưu (BẬT) lúc mở app');
  await page.click('#ledGear'); await wait(60); assert.equal(await vis('#ledOpts'), true);
  calls.length = 0; await page.click('#ledProjPack'); await wait(120);
  assert.deepEqual(calls.filter(c => c[0] === 'setProjectPack'), [['setProjectPack', [false]]], 'bấm công tắc đang BẬT -> gửi false'); assert.equal(await checked(), 'false'); assert.equal(await vis('#ledOpts'), true, 'công tắc không đóng menu');
  await page.click('#ledProjPack'); await wait(120); assert.equal(await checked(), 'true'); assert.deepEqual(calls.filter(c => c[0] === 'setProjectPack').pop(), ['setProjectPack', [true]]);
  await page.focus('#ledProjPack'); await page.keyboard.press('Enter'); await wait(120); assert.equal(await checked(), 'false', 'Enter bật/tắt được'); await page.keyboard.press('Enter'); await wait(120); assert.equal(await checked(), 'true');
  assert.equal(await page.evaluate(() => window.__sends.filter(m => m[0] === 'player-event' && m[1].kind !== 'pos').length), 0, 'công tắc không đụng nhạc');
  await page.keyboard.press('Escape'); await wait(60); assert.equal(await vis('#ledOpts'), false);

  // 2) hộp tiến độ
  async function startSave() { await clearToast(); calls.length = 0; resolveSave = null; await page.click('#ledGear'); await wait(60); await page.click('#ledProjSave'); await wait(150); assert.equal(await vis('#projProg'), false, 'chưa có tiến độ thì chưa hiện hộp (đang ở hộp chọn file của hệ thống)'); assert.ok(resolveSave, 'đã gọi projectSave'); }
  await startSave();
  await emit('project-progress', pr({ phase: 'start', done: 0, total: 3, bytes: 0, totalBytes: 3 * 1048576 * 100 })); await wait(80);
  assert.equal(await vis('#projProg'), true, 'có tiến độ -> hiện hộp'); assert.equal(await page.locator('#projProg').getAttribute('role'), 'dialog');
  await emit('project-progress', pr({ done: 1, total: 3, bytes: 150 * 1048576, totalBytes: 300 * 1048576, file: 'Bài hát đẹp.mp3' })); await wait(80);
  const txt = await page.locator('#projProgTxt').textContent();
  assert.ok(txt.includes('File 2/3') && txt.includes('Bài hát đẹp.mp3') && txt.includes('150 MB / 300 MB'), 'chữ tiến độ: ' + JSON.stringify(txt));
  assert.equal(await page.locator('#projProgBar').evaluate(e => e.style.width), '50%'); assert.equal(await page.locator('#projProgBox').getAttribute('aria-valuenow'), '50');
  assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'projProgDlg', 'focus ở hộp, không ở nút Huỷ');
  cancelCalls = 0; await page.keyboard.press('Space'); await page.keyboard.press('Enter'); await page.keyboard.press('ArrowRight'); await wait(100);
  assert.equal(await page.evaluate(() => window.__sends.filter(m => m[0] === 'player-event' && m[1].kind !== 'pos').length), 0, 'hộp chặn phím tắt: Space không tạm dừng nhạc');
  assert.equal(cancelCalls, 0, 'lỡ bấm Space/Enter/mũi tên không huỷ nhầm việc đang chép');
  await page.keyboard.press('Tab'); await wait(40); assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'projProgCancel', 'Tab tới nút Huỷ'); await page.keyboard.press('Tab'); await wait(40); assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'projProgDlg', 'Tab bị khoá trong hộp');
  await emit('project-progress', pr({ phase: 'done', done: 3, total: 3, bytes: 300 * 1048576, totalBytes: 300 * 1048576 })); await wait(60); assert.equal(await vis('#projProg'), true, "phase 'done' không đóng hộp (hộp đóng khi lệnh Lưu trả kết quả)");
  // Huỷ bằng nút
  cancelCalls = 0; await page.click('#projProgCancel'); await wait(100);
  assert.equal(cancelCalls, 1, 'bấm Huỷ gọi projectCancel đúng một lần'); assert.equal(await page.locator('#projProgCancel').isDisabled(), true, 'nút Huỷ khoá sau khi bấm (không bấm dồn)'); assert.equal(await page.locator('#projProgTxt').textContent(), 'Đang huỷ…');
  await emit('project-progress', pr({ done: 2, total: 3, bytes: 200 * 1048576, totalBytes: 300 * 1048576, file: 'x.mp4' })); await wait(60); assert.equal(await page.locator('#projProgTxt').textContent(), 'Đang huỷ…', 'đang huỷ: tiến độ đến muộn không ghi đè chữ');
  resolveSave({ ok: false, reason: 'CANCEL', stage: 'pack' }); await wait(150);
  assert.equal(await vis('#projProg'), false, 'có kết quả -> hộp đóng'); assert.equal(await toastText(), 'Đã huỷ gói file: chưa ghi dự án, phần chép dở đã xoá');
  await emit('project-progress', pr({ done: 1, total: 3, bytes: 1, totalBytes: 3, file: 'muon.mp3' })); await wait(80); assert.equal(await vis('#projProg'), false, 'sự kiện tiến độ đến muộn không mở lại hộp');
  // Huỷ bằng Escape
  await startSave(); await emit('project-progress', pr({ done: 0, total: 2, bytes: 10, totalBytes: 100, file: 'a.mp3' })); await wait(80); cancelCalls = 0;
  await page.keyboard.press('Escape'); await wait(100); assert.equal(cancelCalls, 1, 'Escape gọi projectCancel đúng một lần'); assert.equal(await vis('#projProg'), true, 'Escape không tự đóng hộp: chờ main xác nhận đã dọn xong');
  resolveSave({ ok: false, reason: 'CANCEL', stage: 'pack' }); await wait(150); assert.equal(await vis('#projProg'), false);
  // lưu xong bình thường: câu thông báo đủ ba kiểu
  const done = async (res, want, label) => { await startSave(); await emit('project-progress', pr({ done: 0, total: 1, bytes: 1, totalBytes: 2, file: 'a.mp3' })); await wait(60); assert.equal(await vis('#projProg'), true); resolveSave(res); await wait(150); assert.equal(await vis('#projProg'), false, label + ': hộp đóng'); assert.equal(await toastText(), want, label); };
  await done({ ok: true, name: 'Cưới', bytes: 20480, counts: {}, packed: { copied: 5, reused: 0, missing: 0, bytes: 450 * 1048576 } }, 'Đã lưu dự án «Cưới» (20 KB), kèm 5 file media (chép 450 MB)', 'chép mới');
  await done({ ok: true, name: 'Cưới', bytes: 20480, counts: {}, packed: { copied: 0, reused: 5, missing: 0, bytes: 0 } }, 'Đã lưu dự án «Cưới» (20 KB), kèm 5 file media (đã có sẵn)', 'đã có sẵn');
  await done({ ok: true, name: 'Cưới', bytes: 90, counts: {}, packed: { copied: 2, reused: 1, missing: 3, bytes: 3 * 1073741824 / 2 } }, 'Đã lưu dự án «Cưới» (1 KB), kèm 3 file media (chép 1,5 GB); 3 file không còn nên giữ đường dẫn cũ', 'có file mất + GB');
  await done({ ok: false, reason: 'NO_SPACE', stage: 'pack' }, 'Ổ đĩa không đủ chỗ để chép file media, chưa ghi dự án', 'hết chỗ');
  await done({ ok: false, reason: 'COPY', stage: 'pack' }, 'Không chép được file media (kiểm tra quyền ghi, ổ đĩa), chưa ghi dự án', 'lỗi chép');
  await done({ ok: false, reason: 'WRITE' }, 'Không ghi được file (kiểm tra thư mục, quyền ghi, ổ đĩa đầy)', 'lỗi ghi file dự án sau khi chép xong');
  // huỷ ở hộp chọn file (không có tiến độ): im lặng, không hiện hộp
  await startSave(); resolveSave({ ok: false, reason: 'CANCEL' }); await wait(150); assert.equal(await toastText(), '', 'huỷ ở hộp chọn file: im lặng'); assert.equal(await vis('#projProg'), false);
  // lệnh Lưu hỏng (ném lỗi) khi hộp đang mở: hộp vẫn đóng
  await startSave(); await emit('project-progress', pr({ done: 0, total: 1, bytes: 1, totalBytes: 2, file: 'a.mp3' })); await wait(60); resolveSave(null); await wait(150); assert.equal(await vis('#projProg'), false, 'kết quả rỗng: hộp vẫn đóng'); assert.equal(await toastText(), 'Không thực hiện được, thử lại');
  // focus trả về nơi cũ sau khi đóng
  assert.notEqual(await page.evaluate(() => document.activeElement && document.activeElement.id), 'projProgCancel', 'đóng hộp xong focus không còn ở nút Huỷ');

  // 3) Mở dự án: không hiện hộp tiến độ dù có sự kiện lạc
  await clearToast(); await page.click('#ledGear'); await wait(60); await page.click('#ledProjOpen'); await wait(150); assert.equal(await toastText(), 'Đã mở dự án «M»'); assert.equal(await vis('#projProg'), false);
  // 4) KARAOKE không thấy menu (R1); không lệnh trình phát; không lỗi JS
  assert.equal(await page.evaluate(() => window.__sends.filter(m => m[0] === 'player-event' && m[1].kind !== 'pos').length), 0, 'Lưu/Mở dự án, gói file, huỷ: không đụng nhạc');
  await emit('mode', 'KARAOKE'); await wait(200); assert.equal(await vis('#ledProjPack'), false); assert.equal(await vis('#projProg'), false);
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close();
  console.log('20.3 giao diện gói media (công tắc trong ⚙ nạp/đổi đúng giá trị, hộp tiến độ có tên file + MB + %, chặn phím tắt, Huỷ bằng nút và Escape đúng một lần, đóng khi có kết quả kể cả lỗi, thông báo đủ mọi kết quả, tiến độ đến muộn bị bỏ, không đụng nhạc, KARAOKE không thấy): đạt');
})().catch(e => { console.error(e); process.exit(1); });

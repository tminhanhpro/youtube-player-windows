'use strict';
// U19.2c (Chromium thật) — hộp Chat với điện thoại ở cửa sổ chính (FULL/SMIX): nút trong ngăn CHUẨN BỊ, mở/đóng (nút ✕, Esc, bấm lại), tin từ điện thoại
// hiện bằng textContent (chèn HTML không chạy), huy hiệu chưa đọc ở nút CHUẨN BỊ + mục Chat, mở hộp → báo đã đọc, gửi bằng Enter/nút Gửi, quá nhanh thì báo và giữ chữ,
// tin trùng không hiện hai lần, báo «xoá sạch» thì hộp trống, phím trong ô nhập không lọt ra phím tắt, lệnh `chat` trong sổ lệnh, KARAOKE không có gì (R15), không lỗi JS.
require('./_them-menu');
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch(), errors = [];
  async function open(mode) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(mode => {
      const handlers = {}; window.__calls = []; window.__sends = []; window.__keys = [];
      window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
      window.__list = { msgs: [], seq: 0, unread: 0 }; window.__sendRes = null;
      document.addEventListener('keydown', e => { if (e.target && e.target.classList && e.target.classList.contains('chatin')) window.__keys.push(e.key); });   // nghe ở tầng document (bong bóng): phím trong ô nhập KHÔNG được tới đây
      window.ytp = {
        on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: (ch, d) => { window.__sends.push([ch, d]); },
        call: async (m, a) => {
          window.__calls.push([m, a]);
          if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (m === 'getMode') return mode;
          if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
          if (m === 'sfxList' || m === 'dlIds') return [];
          if (m === 'getLedDrawer') return true;
          if (m === 'chatList') return window.__list;
          if (m === 'chatRead') return { ok: true };
          if (m === 'chatSend') return window.__sendRes;
          return null;
        }
      };
    }, mode);
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
    return page;
  }
  const calls = (page, name) => page.evaluate(n => window.__calls.filter(c => c[0] === n), name);
  const boxOpen = page => page.evaluate(() => { const b = document.getElementById('chatBox'); return !!b && !b.hidden && b.getClientRects().length > 0; });
  const msgs = page => page.evaluate(() => [...document.querySelectorAll('#chatBox .chatmsg')].map(e => ({ seq: e.dataset.seq, me: e.classList.contains('me'), meta: e.querySelector('.chatmeta').textContent, text: e.querySelector('.chattxt').textContent })));
  const openPrep = async page => { if (await page.evaluate(() => document.getElementById('prepPop').hidden)) await page.click('#prepBtn'); };
  const phoneMsg = (seq, text, name) => ({ seq, from: 'phone', name: name || 'Điện thoại A', text, at: new Date(2026, 11, 13, 9, 5).getTime() });
  const toastText = page => page.evaluate(() => { const t = document.getElementById('toast'); return t.hidden ? '' : t.textContent; });

  // ---- FULL ----
  const page = await open('FULL');
  assert.equal(await page.evaluate(() => !!document.getElementById('chatBox')), false, 'chưa mở thì chưa dựng hộp');
  assert.equal((await calls(page, 'chatList')).length + (await calls(page, 'chatRead')).length, 0, 'không gọi IPC chat lúc khởi động');
  await openPrep(page);
  assert.equal(await page.isVisible('#prepChat'), true, 'FULL: mục Chat trong ngăn CHUẨN BỊ');
  assert.match(await page.textContent('#prepChat'), /Chat với điện thoại/);
  assert.equal(await page.isVisible('#prepChatBadge'), false, 'chưa có tin → chưa có huy hiệu');
  assert.equal(await page.evaluate(() => document.getElementById('prepBtn').hasAttribute('data-unread')), false);
  // lệnh trong sổ lệnh: tầng 2, FULL+SMIX, nhóm Chuẩn bị
  const cmd = await page.evaluate(() => { const c = window.ytpCmds.get('chat'); return c && { tier: c.tier, modes: c.modes, group: c.group }; });
  assert.deepEqual(cmd, { tier: 2, modes: ['FULL', 'SMIX'], group: 'Chuẩn bị' });

  // bấm mục Chat: ngăn CHUẨN BỊ đóng, hộp mở, báo đã đọc, hỏi danh sách; hộp trống có lời nhắn
  await page.click('#prepChat'); await page.waitForTimeout(150);
  assert.equal(await boxOpen(page), true, 'hộp mở'); assert.equal(await page.evaluate(() => document.getElementById('prepPop').hidden), true, 'ngăn CHUẨN BỊ đã đóng');
  assert.ok((await calls(page, 'chatList')).length >= 1, 'hỏi danh sách khi mở'); assert.ok((await calls(page, 'chatRead')).length >= 1, 'báo đã đọc khi mở');
  assert.match(await page.textContent('#chatBox .chatempty'), /Chưa có tin nào/);
  assert.equal(await page.evaluate(() => document.activeElement.className.includes('chatin')), true, 'tiêu điểm ở ô nhập');
  assert.equal(await page.getAttribute('#chatBox', 'role'), 'dialog');

  // tin điện thoại: hiện bằng textContent — HTML chèn vào KHÔNG chạy, không sinh phần tử
  const evil = '<img src=x onerror="window.__xss=1"><b>đậm</b>';
  await page.evaluate(m => window.__emit('chat-msg', { unread: 1, seq: 1, msg: m }), phoneMsg(1, evil, '<i>Tên</i>')); await page.waitForTimeout(150);
  let list = await msgs(page); assert.equal(list.length, 1); assert.equal(list[0].text, evil); assert.match(list[0].meta, /^<i>Tên<\/i> · 09:05$/); assert.equal(list[0].me, false);
  assert.equal(await page.evaluate(() => document.querySelectorAll('#chatBox img, #chatBox b.x, #chatBox i').length), 0, 'không phần tử HTML chèn'); assert.equal(await page.evaluate(() => window.__xss), undefined, 'không chạy mã');
  assert.equal(await page.evaluate(() => document.getElementById('toast').hidden), true, 'hộp đang mở thì không hiện toast');
  assert.equal(await page.evaluate(() => document.getElementById('prepBtn').hasAttribute('data-unread')), false, 'hộp đang mở: không có huy hiệu');
  const reads = (await calls(page, 'chatRead')).length;
  await page.evaluate(m => window.__emit('chat-msg', { unread: 1, seq: 1, msg: m }), phoneMsg(1, evil)); await page.waitForTimeout(80);   // tin trùng
  assert.equal((await msgs(page)).length, 1, 'tin trùng không hiện hai lần');

  // gửi bằng Enter: gọi chatSend đúng chữ; ô nhập xoá; tin của mình hiện bên phải
  await page.evaluate(() => { window.__sendRes = { ok: true, msg: { seq: 2, from: 'host', name: 'Máy chủ', text: 'Mời lên sân khấu', at: Date.now() } }; });
  await page.fill('#chatBox .chatin', '  Mời lên sân khấu  '); await page.press('#chatBox .chatin', 'Enter'); await page.waitForTimeout(150);
  assert.deepEqual((await calls(page, 'chatSend')).map(c => c[1]), [['Mời lên sân khấu']], 'gửi đã cắt khoảng trắng'); assert.equal(await page.inputValue('#chatBox .chatin'), '');
  list = await msgs(page); assert.equal(list.length, 2); assert.equal(list[1].me, true); assert.match(list[1].meta, /^Bạn/);
  // kênh báo cũng gửi chính tin đó về → không trùng
  await page.evaluate(() => window.__emit('chat-msg', { unread: 0, seq: 2, msg: { seq: 2, from: 'host', name: 'Máy chủ', text: 'Mời lên sân khấu', at: Date.now() } })); await page.waitForTimeout(80);
  assert.equal((await msgs(page)).length, 2, 'tin của mình + kênh báo không trùng');
  // gửi quá nhanh: báo, GIỮ chữ; nút Gửi hoạt động; ô rỗng thì không gọi
  await page.evaluate(() => { window.__sendRes = { ok: false, why: 'RATE' }; }); await page.fill('#chatBox .chatin', 'tin nữa'); await page.click('#chatBox .chatsend'); await page.waitForTimeout(150);
  assert.match(await toastText(page), /nhanh quá/); assert.equal(await page.inputValue('#chatBox .chatin'), 'tin nữa', 'lỗi thì giữ chữ');
  const sends = (await calls(page, 'chatSend')).length; await page.fill('#chatBox .chatin', '   '); await page.press('#chatBox .chatin', 'Enter'); await page.waitForTimeout(60);
  assert.equal((await calls(page, 'chatSend')).length, sends, 'ô rỗng không gửi');

  // phím trong ô nhập không lọt ra phím tắt của app (Space/M/L/số) và Enter không chạy GO
  await page.fill('#chatBox .chatin', ''); await page.evaluate(() => { window.__keys.length = 0; });
  await page.focus('#chatBox .chatin'); for (const k of ['m', 'l', '1', ' ', 'ArrowLeft']) await page.keyboard.press(k);
  assert.deepEqual(await page.evaluate(() => window.__keys), [], 'phím trong ô nhập không tới tầng document');

  // Esc đóng; mở lại bằng lệnh `chat` trong sổ lệnh; nút ✕ đóng; chuyển đổi bằng mục trong ngăn
  await page.keyboard.press('Escape'); await page.waitForTimeout(80); assert.equal(await boxOpen(page), false, 'Esc đóng hộp');
  assert.equal(await page.evaluate(() => window.ytpCmds.run('chat', { mode: 'FULL' }).ok), true); await page.waitForTimeout(100); assert.equal(await boxOpen(page), true, 'lệnh chat mở hộp');
  await page.click('#chatBox .chatx'); await page.waitForTimeout(60); assert.equal(await boxOpen(page), false, '✕ đóng hộp');
  await openPrep(page); await page.click('#prepChat'); await page.waitForTimeout(100); assert.equal(await boxOpen(page), true);
  await page.keyboard.press('Escape'); await page.waitForTimeout(60);

  // hộp ĐÓNG: tin mới → toast (cắt ngắn, dạng chữ thường), huy hiệu ở nút CHUẨN BỊ + mục Chat
  await page.evaluate(m => window.__emit('chat-msg', { unread: 1, seq: 3, msg: m }), phoneMsg(3, 'x'.repeat(120), 'Bàn 5')); await page.waitForTimeout(100);
  const tt = await toastText(page); assert.ok(tt.startsWith('💬 Bàn 5: '), tt); assert.ok(Array.from(tt).length <= 70, 'toast đã rút gọn');
  assert.equal(await page.getAttribute('#prepBtn', 'data-unread'), '1'); assert.match(await page.evaluate(() => getComputedStyle(document.getElementById('prepBtn'), '::after').content), /1/, 'huy hiệu hiện bằng CSS');
  await page.evaluate(m => window.__emit('chat-msg', { unread: 12, seq: 4, msg: m }), phoneMsg(4, 'tin thứ hai')); await page.waitForTimeout(80);
  assert.equal(await page.getAttribute('#prepBtn', 'data-unread'), '9+'); await openPrep(page); assert.equal(await page.textContent('#prepChatBadge'), '9+'); assert.equal(await page.isVisible('#prepChatBadge'), true);
  // mở hộp → hết huy hiệu + báo đã đọc + thấy đủ tin
  const reads2 = (await calls(page, 'chatRead')).length;
  await page.evaluate(() => { window.__list = { msgs: [], seq: 4, unread: 0 }; }); await page.click('#prepChat'); await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => document.getElementById('prepBtn').hasAttribute('data-unread')), false, 'mở hộp: hết huy hiệu'); assert.ok((await calls(page, 'chatRead')).length > reads2, 'báo đã đọc');
  // sau khi hỏi danh sách (rỗng = đã xoá sạch bên main) hộp trống
  assert.equal((await msgs(page)).length, 0, 'main báo danh sách rỗng → hộp trống'); assert.match(await page.textContent('#chatBox .chatempty'), /Chưa có tin nào/);
  // báo «xoá sạch» (msg:null) khi đang có tin → hỏi lại và dọn
  await page.evaluate(m => window.__emit('chat-msg', { unread: 1, seq: 5, msg: m }), phoneMsg(5, 'còn tin')); await page.waitForTimeout(80); assert.equal((await msgs(page)).length, 1);
  await page.evaluate(() => { window.__list = { msgs: [], seq: 5, unread: 0 }; window.__emit('chat-msg', { unread: 0, seq: 5, msg: null }); }); await page.waitForTimeout(120);
  assert.equal((await msgs(page)).length, 0, 'báo xoá sạch → hộp trống');
  await page.keyboard.press('Escape');
  // đóng, nhận 1 tin, chatList báo 3 chưa đọc → huy hiệu theo main
  assert.ok(errors.length === 0, 'không lỗi JS (FULL): ' + errors.join(' | '));

  // ---- SMIX: cũng có ----
  const smix = await open('SMIX'); await smix.click('#prepBtn');
  assert.equal(await smix.isVisible('#prepChat'), true, 'SMIX: có mục Chat'); await smix.click('#prepChat'); await smix.waitForTimeout(120); assert.equal(await boxOpen(smix), true, 'SMIX: hộp mở');
  await smix.close();

  // ---- KARAOKE: không có gì (R15) ----
  const kar = await open('KARAOKE');
  assert.equal(await kar.isVisible('#prepChat'), false, 'KARAOKE: không có mục Chat'); assert.equal(await kar.isVisible('#prepBtn'), false, 'KARAOKE: không có nút CHUẨN BỊ');
  assert.equal(await kar.evaluate(() => window.ytpChat.open()), false, 'KARAOKE: open() từ chối'); assert.equal(await kar.evaluate(() => !!document.getElementById('chatBox')), false, 'KARAOKE: không dựng hộp');
  await kar.evaluate(m => window.__emit('chat-msg', { unread: 1, seq: 1, msg: m }), phoneMsg(1, 'xin chào')); await kar.waitForTimeout(100);
  assert.equal(await toastText(kar), '', 'KARAOKE: không toast'); assert.equal(await kar.isVisible('#toast'), false);
  assert.equal((await calls(kar, 'chatRead')).length, 0, 'KARAOKE: không gọi chatRead');
  assert.ok(errors.length === 0, 'không lỗi JS: ' + errors.join(' | '));
  await browser.close(); console.log('chat-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

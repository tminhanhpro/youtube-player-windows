'use strict';
// U16.2 — trang nhập PIN trên điện thoại, chạy trong Chromium cỡ điện thoại với server thật (isLocal giả = «điện thoại ngoài LAN»).
// Kiểm: ô PIN/nút Vào, chữ vi/en, báo sai, khoá đếm ngược, đăng nhập Operator/Admin rồi vào app, không vi phạm CSP, PIN không lên địa chỉ,
// và khi đổi mã ghép nối thì điện thoại tự về trang nhập PIN. Ảnh: docs/nghiem-thu/u16.2-nhap-pin.png
const os = require('os'), path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const { Store, Settings } = require('../main/store');
const { Controller } = require('../main/controller');
const { KaraokeServer } = require('../main/server');
const remoteauth = require('../main/remoteauth');

(async () => {
  const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'rpinui-'))), settings = new Settings(store);
  settings.seedAutoplay = false; settings.pins = { operator: '246810', admin: '135791' };
  const ctl = new Controller(settings, store, path.join(__dirname, '..', 'main', 'seed.json'));
  const srv = new KaraokeServer({ ctl, settings, store, isLocal: () => false, webDir: path.join(__dirname, '..', 'web'), uiDir: path.join(__dirname, '..', 'renderer') });
  const port = await srv.listen(); ctl.start();
  const base = 'http://127.0.0.1:' + port;
  let clock = 9000000; srv.auth = remoteauth.createAuth({ getPins: () => settings.pins, getToken: () => settings.token, now: () => clock });

  const browser = await chromium.launch(), errors = [], csp = [];
  const open = async (locale) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, locale });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (/Content Security Policy|Refused to/i.test(m.text())) csp.push(m.text()); });
    return { ctx, page };
  };
  const visible = (page, sel) => page.$eval(sel, e => !e.hidden && e.offsetParent !== null).catch(() => false);
  const text = (page, sel) => page.$eval(sel, e => e.textContent.trim());

  // ---- 1) tiếng Việt: trang nhập PIN hiện ra khi mở địa chỉ không kèm token
  let { ctx, page } = await open('vi-VN');
  await page.goto(base + '/'); await page.waitForSelector('#lg-pin');
  assert.strictEqual(await text(page, '#lg-label'), 'Nhập mã PIN 6 số'); assert.strictEqual(await text(page, '#lg-go'), 'Vào');
  assert.ok(await visible(page, '#lg-pin') && await visible(page, '#lg-go'), 'ô PIN + nút Vào');
  assert.strictEqual(await page.$eval('#lg-pin', e => e.type + '|' + e.inputMode + '|' + e.maxLength + '|' + e.autocomplete), 'password|numeric|6|off', 'bàn phím số, ô che số, không tự điền');
  assert.ok(await page.$eval('#lg-go', b => b.disabled), 'chưa đủ 6 số thì nút Vào bị khoá');
  assert.ok(!await visible(page, '#lg-msg'), 'chưa có báo lỗi');
  fs.mkdirSync(path.join(__dirname, '..', 'docs', 'nghiem-thu'), { recursive: true });
  await page.screenshot({ path: path.join(__dirname, '..', 'docs', 'nghiem-thu', 'u16.2-nhap-pin.png') });

  // ---- 2) gõ: chỉ nhận chữ số, tối đa 6; đủ 6 mới mở nút
  await page.fill('#lg-pin', ''); await page.type('#lg-pin', '12ab34');
  assert.strictEqual(await page.$eval('#lg-pin', e => e.value), '1234', 'chữ cái bị bỏ'); assert.ok(await page.$eval('#lg-go', b => b.disabled));
  await page.type('#lg-pin', '56789'); assert.strictEqual(await page.$eval('#lg-pin', e => e.value), '123456', 'tối đa 6 số'); assert.ok(!await page.$eval('#lg-go', b => b.disabled));

  // ---- 3) PIN sai: báo tiếng Việt, ô được xoá, địa chỉ không chứa PIN
  await page.click('#lg-go'); await page.waitForFunction(() => !document.getElementById('lg-msg').hidden);
  assert.ok((await text(page, '#lg-msg')).startsWith('PIN không đúng'), await text(page, '#lg-msg'));
  assert.strictEqual(await page.$eval('#lg-pin', e => e.value), '', 'sai thì xoá ô để nhập lại'); assert.ok(await page.$eval('#lg-go', b => b.disabled));
  assert.ok(!page.url().includes('123456') && page.url() === base + '/', 'PIN không nằm trên địa chỉ');
  assert.strictEqual(await page.evaluate(() => Object.keys(localStorage).join(',') + '|' + Object.keys(sessionStorage).join(',')), '|', 'PIN không lưu vào bộ nhớ trình duyệt');
  assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.id), 'lg-pin', 'con trỏ quay lại ô PIN');

  // ---- 4) gõ thêm 4 lần sai → khoá, đếm ngược, nút khoá; hết lỗi sau khi máy chủ mở khoá
  for (let i = 0; i < 4; i++) { await page.type('#lg-pin', '000000'); await page.keyboard.press('Enter'); await page.waitForFunction(n => document.getElementById('lg-pin').value === '' && !document.getElementById('lg-go').textContent.includes('…'), i); }
  await page.waitForFunction(() => /\d+ giây/.test(document.getElementById('lg-msg').textContent));
  const lockMsg = await text(page, '#lg-msg'); assert.ok(/Thử lại sau (30|29) giây/.test(lockMsg), lockMsg);
  await page.type('#lg-pin', '246810'); assert.ok(await page.$eval('#lg-go', b => b.disabled), 'đang khoá: nút Vào bị khoá, kể cả PIN đúng');
  await page.waitForTimeout(1300); const m2 = await text(page, '#lg-msg'); assert.ok(/Thử lại sau (28|29) giây/.test(m2) && m2 !== lockMsg, 'đếm ngược chạy: ' + m2);
  assert.strictEqual((await page.context().cookies()).length, 0, 'chưa có cookie nào');
  await ctx.close();

  // ---- 5) máy chủ mở khoá (giả đồng hồ): PIN Operator vào app, cookie HttpOnly, không lộ cho script
  srv.auth.clear();
  ({ ctx, page } = await open('vi-VN'));
  await page.goto(base + '/'); await page.waitForSelector('#lg-pin');
  await page.type('#lg-pin', '246810'); await page.keyboard.press('Enter');
  await page.waitForSelector('#btn-menu', { timeout: 8000 });
  assert.ok(!(await page.content()).includes('lg-pin'), 'đã vào app'); assert.strictEqual(page.url(), base + '/');
  assert.strictEqual(await page.evaluate(() => document.cookie), '', 'cookie HttpOnly: script không đọc được');
  const cks = await ctx.cookies(); assert.ok(cks.some(c => c.name === 'kt' && c.httpOnly && c.sameSite === 'Strict') && !cks.some(c => c.name === 'ks' && c.value), 'Operator: có kt, không có ks');
  assert.deepStrictEqual(await page.evaluate(() => fetch('/api/whoami', { credentials: 'same-origin' }).then(r => r.json())), { role: 'operator' });
  assert.strictEqual(await page.evaluate(() => fetch('/api/admin/mapping', { credentials: 'same-origin' }).then(r => r.status)), 403, 'Operator không vào được trang Admin');
  await page.waitForTimeout(1500); assert.ok(await page.$eval('#banner', b => b.hidden), 'app tải trạng thái bình thường, không báo mất kết nối');

  // ---- 6) đổi mã ghép nối trên máy tính → điện thoại tự về trang nhập PIN
  settings.token = require('../main/util').newToken(); srv.revokeSessions();
  await page.waitForSelector('#lg-pin', { timeout: 10000 });
  assert.strictEqual(page.url(), base + '/', 'về trang nhập PIN'); await ctx.close();

  // ---- 7) PIN Admin: vào app + có quyền Admin; và tiếng Anh
  srv.auth.clear();
  ({ ctx, page } = await open('en-US'));
  await page.goto(base + '/'); await page.waitForSelector('#lg-pin');
  assert.strictEqual(await text(page, '#lg-label'), 'Enter the 6-digit PIN'); assert.strictEqual(await text(page, '#lg-go'), 'Enter');
  await page.type('#lg-pin', '000000'); await page.click('#lg-go'); await page.waitForFunction(() => !document.getElementById('lg-msg').hidden);
  assert.ok((await text(page, '#lg-msg')).startsWith('Wrong PIN'), await text(page, '#lg-msg'));
  await page.type('#lg-pin', '135791'); await page.click('#lg-go'); await page.waitForSelector('#btn-menu', { timeout: 8000 });
  assert.deepStrictEqual(await page.evaluate(() => fetch('/api/whoami', { credentials: 'same-origin' }).then(r => r.json())), { role: 'admin' });
  assert.strictEqual(await page.evaluate(() => fetch('/api/admin/mapping', { credentials: 'same-origin' }).then(r => r.status)), 404, 'Admin qua cổng quyền');
  await ctx.close();

  // ---- 8) quét QR cũ vẫn vào thẳng app (không qua trang PIN)
  ({ ctx, page } = await open('vi-VN'));
  await page.goto(base + '/?token=' + settings.token); await page.waitForSelector('#btn-menu', { timeout: 8000 });
  assert.ok(!(await page.content()).includes('id="lg-pin"'));
  assert.deepStrictEqual(await page.evaluate(() => fetch('/api/whoami', { credentials: 'same-origin' }).then(r => r.json())), { role: 'operator' });
  await ctx.close();

  assert.deepStrictEqual(csp, [], 'không có vi phạm CSP: ' + csp.join(' | ')); assert.deepStrictEqual(errors.filter(e => !/Failed to fetch|NetworkError/i.test(e)), [], 'lỗi script: ' + errors.join(' | '));
  await browser.close(); srv.close();
  console.log('remote-pin-ui-test: OK');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

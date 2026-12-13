'use strict';
// U16.3b (Chromium thật) — Cài đặt → «Điều khiển điện thoại»: mục có nội dung thật, công tắc Bật/Tắt gọi remoteSet đúng,
// tắt khi đang có điện thoại nối phải bấm lần nữa, chọn địa chỉ, cổng (kiểm khoảng), PIN che/hiện, Đổi PIN, Quét lại mạng,
// Ngắt tất cả bấm 2 lần, báo lỗi cổng bận/không có mạng, QR chỉ hiện khi bật, không tràn ngang, không bấm đúp, không cầu nối thì khoá nút.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const R = f => 'file://' + path.join(__dirname, '..', 'renderer', f);
(async () => {
  const browser = await chromium.launch(), errors = [];
  const wait = (p, ms) => p.waitForTimeout(ms);
  const QR = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
  const base = () => ({
    cfg: { enabled: true, host: '', port: 0 }, on: true, host: '192.168.1.50', port: 8080, clients: 0, error: '',
    adapters: [{ id: 'Wi-Fi|192.168.1.50', ip: '192.168.1.50', name: 'Wi-Fi', kind: 'wifi', virtual: false, label: 'Wi-Fi — 192.168.1.50 (Wi-Fi)' }, { id: 'Ethernet|10.1.2.3', ip: '10.1.2.3', name: 'Ethernet', kind: 'lan', virtual: false, label: 'Ethernet — 10.1.2.3 (Mạng LAN)' }],
    picked: { ip: '192.168.1.50', auto: true, lost: false }, url: 'http://192.168.1.50:8080', qr: QR, pins: { operator: '111111', admin: '222222' },
    bt: { items: [], guide: ['Bước một.', 'Bước hai.', 'Bước ba.', 'Bước bốn.'] }
  });
  {
    const page = await browser.newPage({ viewport: { width: 980, height: 760 } });
    page.on('pageerror', e => errors.push(String(e)));
    let S = base(), gotFirst = false; const calls = []; let delay = 0, nextErr = '';
    await page.exposeFunction('__m', async (m, a) => {
      if (m !== 'remoteGet' || !gotFirst) calls.push([m, ...(a || [])]); if (m === 'remoteGet') gotFirst = true; if (delay) await new Promise(r => setTimeout(r, delay));
      if (m === 'remoteSet') { const p = a[0] || {}; if ('enabled' in p) S.cfg.enabled = p.enabled; if ('host' in p) S.cfg.host = p.host; if ('port' in p) S.cfg.port = p.port; S.on = S.cfg.enabled && !nextErr; S.error = S.cfg.enabled ? nextErr : ''; if (S.cfg.port) S.port = S.cfg.port; S.url = S.on ? 'http://' + (S.cfg.host || '192.168.1.50') + ':' + S.port : ''; S.qr = S.on ? QR : null; return Object.assign({}, S, { ok: !S.error }); }
      if (m === 'remoteRescan') return Object.assign({}, S, { ok: true });
      if (m === 'remoteNewPin') { S.pins = Object.assign({}, S.pins, { [a[0]]: '999999' }); return Object.assign({}, S, { ok: true }); }
      if (m === 'remoteDisconnectAll') { S.clients = 0; return Object.assign({}, S, { ok: true }); }
      if (m === 'remoteGet') return S;
      return null;
    });
    await page.addInitScript(() => { window.ytp = { on: () => () => {}, send() {}, call: async (m, a) => window.__m(m, a || []) }; });
    await page.goto(R('settings.html') + '#remote'); await wait(page, 250);
    assert.equal(await page.textContent('#pane h1'), 'Điều khiển điện thoại'); assert.equal(await page.locator('#soonBadge').count(), 0, 'có nội dung thật'); assert.equal(await page.locator('#tab-remote .soon').count(), 0);
    assert.deepEqual(calls.map(c => c[0]), ['remoteGet'], 'mở mục chỉ đọc trạng thái');
    assert.equal(await page.getAttribute('#remOn', 'aria-checked'), 'true'); assert.ok((await page.textContent('#remOn')).includes('Bật'));
    assert.ok((await page.textContent('#remStatus')).includes('http://192.168.1.50:8080'), 'hiện địa chỉ đang nghe');
    assert.equal(await page.textContent('#remClients'), 'Đang kết nối: 0 thiết bị');
    assert.deepEqual(await page.$$eval('#remHost option', os => os.map(o => o.value)), ['', '192.168.1.50', '10.1.2.3'], 'Tự chọn + từng bộ điều hợp');
    assert.equal(await page.evaluate(() => document.getElementById('remQr').hidden), false, 'bật → có QR'); assert.equal(await page.textContent('#remUrl'), 'http://192.168.1.50:8080');
    // Bluetooth (U16.4): chưa có bộ điều hợp → ghi rõ + đủ 4 bước; khi Windows có bộ điều hợp → hiện địa chỉ riêng + QR
    assert.equal(await page.locator('#remBtNone').count(), 1, 'chưa có Bluetooth thì báo'); assert.equal(await page.locator('#remBtGuide li').count(), 4, 'luôn hiện 4 bước hướng dẫn'); assert.equal(await page.locator('#remBt .btqr').count(), 0);
    S.bt = { items: [{ name: 'Bluetooth Network Connection', ip: '192.168.44.1', listening: true, url: 'http://192.168.44.1:8080', qr: QR }, { name: 'Bluetooth 2', ip: '192.168.45.1', listening: false, url: 'http://192.168.45.1:8080', qr: null }], guide: S.bt.guide };
    await page.click('#remRescan'); await wait(page, 100);
    assert.equal(await page.locator('#remBtNone').count(), 0); assert.equal(await page.locator('#remBt .btitem').count(), 2); assert.equal(await page.locator('#remBt .btqr').count(), 1, 'chỉ địa chỉ đang nghe mới có QR');
    assert.ok((await page.textContent('#remBt .btitem[data-ip="192.168.44.1"]')).includes('http://192.168.44.1:8080')); assert.ok((await page.textContent('#remBt .btitem[data-ip="192.168.45.1"]')).includes('chưa nghe'));
    S.bt = { items: [], guide: S.bt.guide }; await page.click('#remRescan'); await wait(page, 100);
    // PIN che / hiện (PIN không nằm trong DOM dạng chữ khi đang che)
    assert.equal(await page.textContent('#remPinOp'), '••••••'); assert.equal(await page.textContent('#remPinAd'), '••••••');
    assert.ok(!(await page.evaluate(() => document.getElementById('remPane').textContent)).includes('111111'), 'PIN không lộ khi che');
    await page.click('#remShowPins'); assert.equal(await page.textContent('#remPinOp'), '111111'); assert.equal(await page.textContent('#remPinAd'), '222222'); assert.equal(await page.textContent('#remShowPins'), 'Ẩn PIN');
    await page.click('#remShowPins'); assert.equal(await page.textContent('#remPinOp'), '••••••');
    // chọn địa chỉ
    calls.length = 0; await page.selectOption('#remHost', '10.1.2.3'); await wait(page, 80);
    assert.deepEqual(calls[0], ['remoteSet', { host: '10.1.2.3' }]); assert.ok((await page.textContent('#remMsg')).includes('10.1.2.3'));
    // cổng: kiểm khoảng ở giao diện (không gọi), hợp lệ thì gọi, để trống = 0
    calls.length = 0;
    for (const bad of ['80', '1023', '65536', 'abc', '12 3']) { await page.fill('#remPort', bad); await page.click('#remPortApply'); assert.equal(await page.locator('#remMsg.bad').count(), 1, 'cổng xấu báo lỗi: ' + bad); }
    assert.deepEqual(calls, [], 'cổng xấu không gọi main');
    await page.fill('#remPort', '8090'); await page.click('#remPortApply'); await wait(page, 80); assert.deepEqual(calls[0], ['remoteSet', { port: 8090 }]); assert.equal(await page.locator('#remMsg.bad').count(), 0);
    await page.fill('#remPort', ''); await page.click('#remPortApply'); await wait(page, 80); assert.deepEqual(calls[1], ['remoteSet', { port: 0 }], 'để trống = tự chọn');
    // Đổi PIN / Quét lại mạng
    calls.length = 0; await page.click('#remNewOp'); await wait(page, 60); await page.click('#remShowPins'); assert.deepEqual(calls[0], ['remoteNewPin', 'operator']); assert.equal(await page.textContent('#remPinOp'), '999999'); assert.equal(await page.textContent('#remPinAd'), '222222', 'PIN kia không đổi');
    await page.click('#remNewAd'); await wait(page, 60); assert.deepEqual(calls[1], ['remoteNewPin', 'admin']);
    await page.click('#remRescan'); await wait(page, 60); assert.deepEqual(calls[2], ['remoteRescan']);
    // Ngắt tất cả: lần 1 chỉ đổi chữ nút, lần 2 mới gọi
    calls.length = 0; await page.click('#remKick'); assert.deepEqual(calls, [], 'lần 1 chưa gọi'); assert.ok((await page.textContent('#remKick')).includes('lần nữa'));
    await page.click('#remKick'); await wait(page, 60); assert.deepEqual(calls, [['remoteDisconnectAll']]); assert.equal(await page.textContent('#remKick'), 'Ngắt tất cả');
    // tự bỏ sau 3 giây
    calls.length = 0; await page.click('#remKick'); await wait(page, 3200); assert.equal(await page.textContent('#remKick'), 'Ngắt tất cả'); await page.click('#remKick'); assert.deepEqual(calls, [], 'quá 3 giây phải bấm lại từ đầu'); await wait(page, 3200);
    // tắt: không có điện thoại → tắt ngay
    calls.length = 0; await page.click('#remOn'); await wait(page, 80); assert.deepEqual(calls[0], ['remoteSet', { enabled: false }]);
    assert.equal(await page.getAttribute('#remOn', 'aria-checked'), 'false'); assert.ok((await page.textContent('#remOn')).includes('Tắt')); assert.ok((await page.textContent('#remStatus')).includes('đang tắt'));
    assert.equal(await page.evaluate(() => document.getElementById('remQr').hidden), true, 'tắt → không QR'); assert.equal(await page.isDisabled('#remKick'), true);
    // bật lại
    calls.length = 0; await page.click('#remOn'); await wait(page, 80); assert.deepEqual(calls[0], ['remoteSet', { enabled: true }]); assert.equal(await page.getAttribute('#remOn', 'aria-checked'), 'true');
    // có điện thoại nối → tắt phải bấm 2 lần; số thiết bị cập nhật theo lần hỏi định kỳ
    S.clients = 2; await wait(page, 2800); assert.equal(await page.textContent('#remClients'), 'Đang kết nối: 2 thiết bị', 'đếm thiết bị tự cập nhật');
    calls.length = 0; await page.click('#remOn'); assert.equal(calls.filter(c => c[0] === 'remoteSet').length, 0, 'lần 1 chưa tắt'); assert.ok((await page.textContent('#remOn')).includes('bấm lần nữa'));
    await page.click('#remOn'); await wait(page, 80); assert.deepEqual(calls.filter(c => c[0] === 'remoteSet'), [['remoteSet', { enabled: false }]]);
    S.clients = 0; await page.click('#remOn'); await wait(page, 80);
    // lỗi: cổng bận / không có mạng
    nextErr = 'PORT_BUSY'; await page.fill('#remPort', '8091'); await page.click('#remPortApply'); await wait(page, 100);
    assert.ok((await page.textContent('#remStatus')).includes('đang bị chương trình khác dùng')); assert.equal(await page.locator('#remMsg.bad').count(), 1); assert.equal(await page.evaluate(() => document.getElementById('remQr').hidden), true);
    nextErr = 'NO_NETWORK'; await page.click('#remRescan'); await wait(page, 60); S.error = 'NO_NETWORK'; S.on = false; await page.click('#remPortApply'); await wait(page, 100); assert.ok((await page.textContent('#remStatus')).includes('Không thấy mạng'));
    nextErr = '';
    // chống bấm đúp
    S = base(); delay = 150; calls.length = 0; await page.evaluate(() => { document.getElementById('remRescan').click(); document.getElementById('remRescan').click(); }); await wait(page, 350);
    assert.equal(calls.filter(c => c[0] === 'remoteRescan').length, 1, 'bấm đúp chỉ gọi một lần'); delay = 0;
    // không tràn ngang ở cỡ nhỏ nhất
    await page.setViewportSize({ width: 720, height: 460 }); await wait(page, 80);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'không tràn ngang');
    await page.close();
  }
  {   // không có cầu nối -> khoá nút, có báo
    const page = await browser.newPage({ viewport: { width: 980, height: 640 } }); page.on('pageerror', e => errors.push(String(e)));
    await page.goto(R('settings.html') + '#remote'); await wait(page, 200);
    assert.equal(await page.isDisabled('#remOn'), true); assert.equal(await page.isDisabled('#remKick'), true); assert.equal(await page.locator('#remMsg.bad').count(), 1);
    await page.close();
  }
  await browser.close();
  assert.deepEqual(errors, [], 'không có lỗi JS: ' + errors.join(' | '));
  console.log('remote-settings-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

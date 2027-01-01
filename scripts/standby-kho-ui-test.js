'use strict';
// U12.13c-b — nút «Kho màn chờ» trong trình soạn mẫu, chạy thật trong Chromium. Bộ não giả dùng main/templates.js + main/standbykho.js THẬT:
// mở/đóng hộp · lưu vào kho (tên tự đặt / mặc định / trùng tên ghi đè) · KHÔNG đổi màn chờ khi chỉ lưu · chọn lại làm màn chờ · xoá 2 lần bấm · Esc/bấm ngoài đóng · phím trong hộp không đụng lớp · không lỗi trang. Ảnh: TPLED_SHOT=1.
const path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const { Templates } = require('../main/templates'), { normClip } = require('../main/mixer'), K = require('../main/standbykho'), { createStager } = require('../main/tplstage');
const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };

(async () => {
  const browser = await chromium.launch(), errors = [], calls = [], standby = [];
  const store = mem({ tplEvent: { chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', gio: '10:30', ngay: '2026-12-20' } });
  const T = new Templates(store), st = createStager({ resolve: d => T.resolveDraft(d), mixer: {}, setStandby: o => standby.push(o) });
  const svc = K.createService({ kho: K.create(store, { normClip }), resolveClip: d => st.clipOf(d), setStandby: o => standby.push(o), getScreen: () => 'LIVE' });
  const page = await browser.newPage({ viewport: { width: 1280, height: 780 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  await page.exposeFunction('__main', async (m, a) => {
    calls.push(m);
    switch (m) {
      case 'tplList': return T.list(); case 'tplGet': return T.get(a[0]); case 'tplResolve': return T.resolveDraft(a[0]); case 'fontList': return [];
      case 'tplKhoList': return svc.list(); case 'tplKhoSave': return svc.save(a[0], a[1]); case 'tplKhoUse': return svc.use(a[0]); case 'tplKhoRemove': return svc.remove(a[0]);
      case 'tplEventGet': return {};   // S7.3: khối «Thông tin lễ cưới» đọc lúc mở
      default: throw new Error('lệnh không được phép: ' + m);
    }
  });
  await page.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: (m, a) => window.__main(m, a || []) }; });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tpl-editor.html'));
  await page.waitForSelector('#lbox .item'); await page.waitForTimeout(250);
  const rows = () => page.$$eval('#khoList .ki .kn', n => n.map(x => x.textContent)), status = () => page.locator('#status').textContent(), bad = () => page.locator('#status.bad').count();
  const wait = ms => page.waitForTimeout(ms);

  // 1) nút có mặt, hộp ẩn; mở -> kho trống, ô tên điền sẵn tên mẫu, tiêu điểm vào ô tên
  assert.equal(await page.locator('#sKho').count(), 1); assert.equal(await page.locator('#khoBox').isHidden(), true);
  await page.click('#sKho'); await wait(150);
  assert.equal(await page.locator('#khoBox').isVisible(), true); assert.equal(await page.getAttribute('#sKho', 'aria-expanded'), 'true');
  assert.ok(/Kho còn trống/.test(await page.locator('#khoList').textContent()), 'kho trống có dòng báo'); assert.equal(await page.textContent('#khoCount'), '0/12');
  const tname = await page.inputValue('#khoName'); assert.ok(tname.length > 0, 'tên mẫu điền sẵn'); assert.equal(await page.evaluate(() => document.activeElement.id), 'khoName');
  console.log('13c-b mở hộp: nút, kho trống, tên điền sẵn, tiêu điểm vào ô tên: đạt');

  // 2) lưu bằng tên tự đặt (Enter) -> có trong danh sách; KHÔNG đổi màn chờ
  await page.fill('#khoName', 'Tiệc tối'); await page.press('#khoName', 'Enter'); await wait(250);
  assert.deepEqual(await rows(), ['Tiệc tối']); assert.ok(/Đã lưu/.test(await status()) && (await bad()) === 0); assert.equal(standby.length, 0, 'chỉ lưu kho, màn chờ không đổi');
  await page.fill('#khoName', ''); await page.click('#khoSave'); await wait(250);   // tên trống -> lấy tên mẫu
  assert.equal((await rows())[0], tname); assert.equal(await page.textContent('#khoCount'), '2/12');
  await page.fill('#khoName', 'TIỆC TỐI'); await page.click('#khoSave'); await wait(250);   // trùng tên -> ghi đè, không nhân đôi
  assert.equal((await rows()).length, 2); assert.equal((await rows())[0], 'TIỆC TỐI'.length ? 'TIỆC TỐI' : ''); assert.ok(/Đã cập nhật/.test(await status()));
  console.log('13c-b lưu: tên tự đặt / tên mẫu mặc định / trùng tên ghi đè, màn chờ không đổi: đạt');

  // 3) chọn lại làm màn chờ
  await page.locator('#khoList .ki').first().locator('.ku').click(); await wait(250);
  assert.equal(standby.length, 1); assert.equal(standby[0].name, 'TIỆC TỐI'); assert.ok(Array.isArray(standby[0].tpl.scenes) && standby[0].tpl.scenes.length > 0);
  assert.ok(/Đã đặt .TIỆC TỐI. làm màn chờ/.test(await status()) && (await bad()) === 0);
  console.log('13c-b chọn từ kho -> đặt làm màn chờ (đúng đường standbyTplSet): đạt');

  // 4) xoá phải bấm hai lần; sau 5 giây tự huỷ; xoá xong màn chờ đang đặt không đổi
  const del0 = page.locator('#khoList .ki').nth(1).locator('.kd');
  await del0.click(); assert.equal((await rows()).length, 2); assert.equal((await page.locator('#khoList .kd.armed').textContent()), 'Bấm lại để xoá');
  await page.locator('#khoList .ki').nth(1).locator('.kd').click(); await wait(250);
  assert.equal((await rows()).length, 1); assert.equal(standby.length, 1, 'xoá khỏi kho không đụng màn chờ'); assert.ok(/Đã xoá/.test(await status()));
  console.log('13c-b xoá 2 lần bấm, màn chờ đang đặt không đổi: đạt');

  // 5) phím trong hộp không đụng lớp của mẫu; Esc đóng và trả tiêu điểm về nút; bấm ngoài đóng
  const layers = await page.locator('#lbox .item').count();
  await page.focus('#khoName'); await page.keyboard.press('Delete'); await page.keyboard.press('ArrowLeft'); assert.equal(await page.locator('#lbox .item').count(), layers);
  await page.keyboard.press('Escape'); assert.equal(await page.locator('#khoBox').isHidden(), true); assert.equal(await page.evaluate(() => document.activeElement.id), 'sKho');
  await page.click('#sKho'); await wait(100); await page.mouse.click(640, 700); await wait(80); assert.equal(await page.locator('#khoBox').isHidden(), true);
  console.log('13c-b phím trong hộp không đụng lớp, Esc / bấm ngoài đóng hộp: đạt');

  // 6) đang Phát thử: nút bị khoá và hộp tự đóng
  await page.click('#sKho'); await wait(100); await page.evaluate(() => document.body.classList.add('playing')); await wait(100);
  assert.equal(await page.locator('#khoBox').isHidden(), true, 'Phát thử: hộp tự đóng'); assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('sKho')).pointerEvents), 'none');
  await page.evaluate(() => document.body.classList.remove('playing'));

  // 7) lỗi từ main: báo đỏ, không văng lỗi trang
  await page.evaluate(() => { const o = window.ytp.call; window.__o = o; window.ytp.call = (m, a) => (m === 'tplKhoSave' ? Promise.reject(new Error('x')) : o(m, a)); });
  await page.click('#sKho'); await wait(150); await page.click('#khoSave'); await wait(200);
  assert.ok((await bad()) === 1 && /Không thực hiện được/.test(await status()), 'lỗi main -> báo đỏ');
  if (process.env.TPLED_SHOT) { const d = path.join(__dirname, '..', 'docs', 'nghiem-thu'); fs.mkdirSync(d, { recursive: true }); await page.screenshot({ path: path.join(d, 'u12.13c-kho-man-cho.jpg'), type: 'jpeg', quality: 80 }); }
  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  for (const c of calls) assert.ok(['tplList', 'tplGet', 'tplResolve', 'fontList', 'tplKhoList', 'tplKhoSave', 'tplKhoUse', 'tplKhoRemove', 'tplEventGet'].includes(c), 'lệnh lạ: ' + c);
  console.log('13c-b Phát thử khoá nút, lỗi main báo đỏ, không lỗi trang: đạt');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });

'use strict';
// GĐ14.8 — trang điện thoại thật (Chromium): nút "LED" chỉ hiện ở FULL/SMIX, bảng clip theo tab, bấm clip lên LED,
// "Về Karaoke", đồng bộ dấu "đang chiếu", file mất, đóng thì ngừng hỏi máy chủ. Không lộ đường dẫn file.
const assert = require('assert'), fs = require('fs');
const { chromium } = require('playwright');
const setup = require('./_mixer-remote-fixture');
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const f = await setup(); const { sent, mixer, modeApi } = f;
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true });
  page.on('pageerror', e => errors.push(String(e)));
  await page.setExtraHTTPHeaders({ authorization: 'Bearer ' + f.settings.token });
  let mixerGets = 0; page.on('request', rq => { if (rq.url().endsWith('/api/mixer') && rq.method() === 'GET') mixerGets++; });
  const shot = n => page.screenshot({ path: (process.env.SHOT_DIR || '/tmp') + '/' + n });
  await page.goto(f.base + '/'); await page.waitForTimeout(900);

  // ---- KARAOKE (mặc định): điện thoại giống hệt bản cũ, không có nút LED, bảng LED không hiện (R1)
  assert.equal(await page.locator('body.m-karaoke').count(), 1);
  assert.equal(await page.locator('#b-led').isVisible(), false, 'KARAOKE: không có nút LED');
  assert.equal(await page.locator('#sheet-led').isVisible(), false);
  assert.equal(await page.locator('#b-deck').isVisible(), true, 'các nút cũ vẫn còn');

  // ---- đổi sang FULL ở máy tính: điện thoại theo sau, nút LED hiện
  modeApi.set('FULL');
  await page.waitForFunction(() => document.body.classList.contains('m-full'), null, { timeout: 6000 });
  assert.equal(await page.locator('#b-led').isVisible(), true);
  assert.ok((await page.textContent('#b-led')).trim().length >= 2, 'nút có chữ'); assert.equal(await page.locator('#b-led svg').count(), 1, 'nút có biểu tượng');
  assert.equal(await page.locator('#sheet-led').isVisible(), false);
  mixerGets = 0;

  // ---- mở bảng LED: 3 tab, 16 ô
  await page.click('#b-led'); await page.waitForTimeout(600);
  assert.equal(await page.locator('#sheet-led').isVisible(), true);
  assert.ok((await page.textContent('#l-title')).trim().length > 3);
  assert.equal(await page.locator('.ltab').count(), 3); assert.equal(await page.locator('.ltab.on').count(), 1);
  assert.equal(await page.locator('.lslot').count(), 16);
  assert.equal(await page.locator('.lslot.empty').count(), 10, '10 ô trống'); assert.equal(await page.locator('.lslot.empty:not(:disabled)').count(), 0, 'ô trống không bấm được');
  assert.equal(await page.locator('.lslot:not(.empty):not(.off)').count(), 4, '4 clip bấm được (video, hình, mẫu Template, nền động 19.4)');
  assert.equal(await page.locator('.lslot.off').count(), 2, 'file mất + mẫu đã xoá bị mờ');
  assert.ok(await page.locator('.lslot >> nth=2').isDisabled()); assert.equal(await page.locator('.lslot >> nth=5').isDisabled(), false, 'nền động (fx) bấm được từ điện thoại'); assert.ok(await page.locator('.lslot >> nth=7').isDisabled(), 'mẫu Template đã xoá bị mờ'); assert.equal(await page.locator('.lslot >> nth=6').isDisabled(), false, 'clip mẫu Template bấm được');
  assert.ok((await page.textContent('.lslot >> nth=0')).includes('rieng tu a'), 'ô có tên clip');
  assert.equal(await page.locator('#l-k').isDisabled(), true, 'đang ở Karaoke: nút về Karaoke bị khoá');
  assert.ok(!(await page.content()).includes(f.dir), 'trang không chứa đường dẫn thư mục');
  assert.equal(await page.locator('#l-msg').isVisible(), false);
  await shot('led-phone1.png');

  // ---- bấm clip -> lên LED, ô đang chiếu có viền đỏ, nút về Karaoke mở khoá
  await page.click('.lslot >> nth=0'); await page.waitForTimeout(700);
  assert.deepEqual(sent.map(c => c.type), ['take']); assert.equal(sent[0].clip.id, f.idA);
  assert.equal(await page.locator('.lslot.live').count(), 1); assert.ok((await page.textContent('.lslot.live')).includes('rieng tu a'));
  assert.equal(await page.locator('#l-k').isDisabled(), false);
  await shot('led-phone2.png');

  // ---- máy tính tự đổi clip: điện thoại cập nhật dấu đang chiếu (đồng bộ mỗi 3 giây)
  mixer.cut({ id: f.idB, name: 'b', kind: 'image', url: 'http://127.0.0.1:1/local/b.png' });
  await page.waitForFunction(id => { const l = document.querySelectorAll('.lslot.live'); return l.length === 1 && l[0] === document.querySelectorAll('.lslot')[1]; }, f.idB, { timeout: 6000 });

  // ---- file mất sau khi lưới đã vẽ: bấm -> báo lỗi, không phát lệnh; lưới tự cập nhật thành ô mờ
  sent.length = 0; fs.unlinkSync(f.B); await sleep(1100);
  await page.click('.lslot >> nth=1'); await page.waitForTimeout(700);
  assert.deepEqual(sent, [], 'file mất: không phát lệnh');
  assert.equal(await page.locator('#toast').isVisible(), true, 'có báo lỗi');
  assert.equal(await page.locator('.lslot >> nth=1').isDisabled(), true, 'ô chuyển thành mờ sau khi tải lại');

  // ---- về Karaoke
  sent.length = 0; await page.click('#l-k'); await page.waitForTimeout(600);
  assert.deepEqual(sent.map(c => c.type), ['toK']); assert.equal(mixer.state().onAir, 'K');
  assert.equal(await page.locator('.lslot.live').count(), 0); assert.equal(await page.locator('#l-k').isDisabled(), true);

  // ---- chuyển tab: tab trống toàn ô trống, tab 1 vẫn còn clip
  await page.click('.ltab >> nth=1'); await page.waitForTimeout(300);
  assert.equal(await page.locator('.ltab.on').count(), 1); assert.ok((await page.getAttribute('.ltab >> nth=1', 'class')).includes('on'));
  assert.equal(await page.locator('.lslot.empty').count(), 16);
  assert.equal(await page.locator('#l-msg').isVisible(), false, 'tab trống nhưng tab khác có clip: không báo "chưa có clip"');
  await page.click('.ltab >> nth=0'); await page.waitForTimeout(300);
  assert.equal(await page.locator('.lslot.empty').count(), 10);
  await shot('led-phone3.png');

  // ---- đóng: ngừng hỏi máy chủ (đồng hồ 3 giây dừng)
  await page.click('#l-close'); await page.waitForTimeout(300);
  assert.equal(await page.locator('#sheet-led').isVisible(), false);
  const n0 = mixerGets; await page.waitForTimeout(3600);
  assert.equal(mixerGets, n0, 'đóng bảng thì không còn hỏi /api/mixer');

  // ---- mở lại: nhớ tab đang xem; chuyển KARAOKE khi đang mở -> bảng biến mất cùng nút
  await page.click('#b-led'); await page.waitForTimeout(500);
  assert.equal(await page.locator('#sheet-led').isVisible(), true); assert.ok((await page.getAttribute('.ltab >> nth=0', 'class')).includes('on'));
  modeApi.set('KARAOKE');
  await page.waitForFunction(() => document.body.classList.contains('m-karaoke'), null, { timeout: 6000 });
  assert.equal(await page.locator('#sheet-led').isVisible(), false, 'KARAOKE: bảng LED tự ẩn'); assert.equal(await page.locator('#b-led').isVisible(), false);
  await page.keyboard.press('Escape');

  // ---- các nút/bảng cũ vẫn dùng bình thường
  await page.click('#b-react'); await page.waitForTimeout(400);
  assert.ok(await page.locator('#r-grid .rbtn').count() > 30);
  await browser.close(); f.srv.close();
  assert.deepEqual(errors, [], errors.join(' | '));
  console.log('mixer-remote-ui-test: OK');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

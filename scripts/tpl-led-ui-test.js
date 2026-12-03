'use strict';
// GĐ16.9d — nút "Lên LED" trong cửa sổ soạn mẫu (Chromium thật): bấm hai lần mới gửi, tự huỷ sau 4 giây / khi đổi mẫu / khi phát thử, cảnh báo màn tối, KARAOKE, lỗi.
const path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const { Templates } = require('../main/templates'), { Mixer } = require('../main/mixer'), { createStager } = require('../main/tplstage');
const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const T = new Templates(mem({ tplEvent: { chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', gio: '10:30' } }));

(async () => {
  const browser = await chromium.launch(), errors = [], calls = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 780 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  let mode = 'FULL', screen = 'LIVE', delay = 0; const mx = new Mixer(() => {});
  const st = createStager({ resolve: d => T.resolveDraft(d), mixer: mx, getMode: () => mode, getScreen: () => screen, getFtb: () => mx.ftbOn });
  await page.exposeFunction('__main', async (m, a) => { calls.push(m); switch (m) { case 'tplList': return T.list(); case 'tplGet': return T.get(a[0]); case 'tplResolve': return T.resolveDraft(a[0]);
    case 'tplToLed': if (delay) await new Promise(r => setTimeout(r, delay)); return st.toLed(a[0]); default: throw new Error('lệnh không được phép: ' + m); } });
  await page.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: (m, a) => window.__main(m, a || []) }; });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tpl-editor.html')); await page.waitForSelector('#layers .item'); await page.waitForTimeout(250);
  await page.locator('#list .item[data-id="vuquy-do-hy"]').click(); await page.waitForTimeout(300);
  const status = () => page.locator('#status').textContent(), bad = () => page.locator('#status.bad').count(), label = () => page.locator('#sLed').textContent(), n = () => calls.filter(c => c === 'tplToLed').length, wait = ms => page.waitForTimeout(ms);

  // 1) bấm lần một: chỉ hỏi, chưa gửi
  assert.equal(await label(), 'Lên LED'); await page.locator('#sLed').click(); await wait(150);
  assert.equal(n(), 0, 'lần một chưa gửi'); assert.equal(await label(), 'Bấm lại để lên LED'); assert.equal(await page.locator('#sLed.armed').count(), 1); assert.ok(/sẽ hiện thẳng trên màn hình LED/.test(await status()));
  assert.equal(mx.state().onAir, 'K');
  // 2) bấm lần hai: gửi, lên LED, Preview không bị đụng
  await page.locator('#sLed').click(); await wait(300);
  assert.equal(n(), 1); assert.equal(mx.state().onAir, 'CLIP'); assert.ok(/^tpl:/.test(mx.state().program.clipId)); assert.equal(await label(), 'Lên LED'); assert.equal(await bad(), 0);
  assert.ok(/Đã đưa "Lễ Vu Quy · Đỏ hỷ" lên màn hình LED \(2 cảnh, tự lặp\)\. Về Karaoke bằng nút K/.test(await status()), await status());
  // 3) tự huỷ sau 4 giây
  await page.locator('#sLed').click(); await wait(4300); assert.equal(await label(), 'Lên LED', 'hết 4 giây tự về nút thường'); await page.locator('#sLed').click(); await wait(150); assert.equal(n(), 1, 'sau khi tự huỷ bấm lại chỉ là lần một'); 
  // 4) đổi mẫu thì huỷ
  await page.locator('#list .item[data-id="tan-hon-vang"]').click(); await wait(300); assert.equal(await label(), 'Lên LED', 'đổi mẫu: huỷ xác nhận');
  // 5) cảnh báo màn tối / màn chờ / FTB
  for (const [scr, ftb, re] of [['BLACK', false, /TỐI ĐEN/], ['STANDBY', false, /MÀN CHỜ/], ['LIVE', true, /Fade To Black/]]) {
    screen = scr; if (ftb) mx.ftb(true, 100);
    await page.locator('#sLed').click(); await page.locator('#sLed').click(); await wait(300); assert.ok(re.test(await status()), scr + ': ' + await status()); assert.equal(await bad(), 1);
  }
  screen = 'LIVE';
  // 6) KARAOKE + lỗi + INVALID
  mode = 'KARAOKE'; await page.locator('#sLed').click(); await page.locator('#sLed').click(); await wait(300); assert.ok(/Đang ở chế độ KARAOKE nên không có Bàn LED/.test(await status())); mode = 'FULL';
  await page.evaluate(() => { const old = window.ytp.call; window.__old = old; window.ytp.call = (m, a) => (m === 'tplToLed' ? Promise.reject(new Error('rớt')) : old(m, a)); });
  await page.locator('#sLed').click(); await page.locator('#sLed').click(); await wait(250); assert.ok(/Không đưa lên LED được/.test(await status())); assert.equal(await page.locator('#sLed').isDisabled(), false);
  await page.evaluate(() => { window.ytp.call = window.__old; });
  // 7) đang gửi: khoá cả hai nút; bấm dồn một lần
  delay = 500; const before = n(); await page.locator('#sLed').click(); await page.locator('#sLed').click(); await wait(80);
  assert.equal(await page.locator('#sLed').isDisabled(), true); assert.equal(await page.locator('#sPrev').isDisabled(), true); await wait(700); assert.equal(n(), before + 1); delay = 0;
  // 8) đang phát thử: khoá, và không gửi
  await page.locator('#sPlay').click(); await wait(150); assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('sLed')).pointerEvents), 'none');
  const b2 = n(); await page.evaluate(() => { document.getElementById('sLed').click(); document.getElementById('sLed').click(); }); await wait(150); assert.equal(n(), b2); await page.keyboard.press('Escape'); await wait(200);
  // 9) bắt đầu phát thử giữa lúc đang chờ xác nhận thì huỷ xác nhận
  await page.locator('#sLed').click(); assert.equal(await label(), 'Bấm lại để lên LED'); await page.locator('#sPlay').click(); await wait(200); assert.equal(await label(), 'Lên LED'); await page.keyboard.press('Escape'); await wait(200);
  console.log('16.9d nút Lên LED: bấm hai lần, tự huỷ (4 giây / đổi mẫu / phát thử), cảnh báo màn tối-chờ-FTB, KARAOKE, lỗi, khoá khi đang gửi / phát thử: đạt');
  await browser.close(); assert.deepEqual(errors, [], errors.join('; '));
})().catch(e => { console.error(e); process.exit(1); });

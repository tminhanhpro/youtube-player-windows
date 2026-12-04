'use strict';
// GĐ16.9e — Chromium thật: (A) renderer/player.js chế độ STANDBY vẽ mẫu Template (ưu tiên hơn hình chờ), đổi mẫu / về LIVE / BLACK dọn sạch;
// (B) nút "Đặt làm màn chờ" của cửa sổ soạn mẫu. Ảnh: TPLED_SHOT=1.
const path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const { Templates } = require('../main/templates'), { Mixer } = require('../main/mixer'), { createStager } = require('../main/tplstage');
const R = f => path.join(__dirname, '..', 'renderer', f);
const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const T = new Templates(mem({ tplEvent: { chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', gio: '10:30', ngay: '2026-12-20' } }));
const draftOf = id => { const t = T.get(id); return { id: t.id, name: t.name, group: t.group, bg: t.bg, scenes: t.scenes }; };

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errors = [];
  const shots = process.env.TPLED_SHOT ? path.join(__dirname, '..', 'docs', 'nghiem-thu') : null; if (shots) fs.mkdirSync(shots, { recursive: true });
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const t1 = T.resolveDraft(draftOf('vuquy-do-hy')), t2 = T.resolveDraft(draftOf('tan-hon-vang'));

  // ---------- A) player.js
  {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } }); page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(() => { window.ytp = { call: async () => null, on() {}, send() {} }; });
    await page.goto('file://' + R('tv.html')); await page.waitForTimeout(200);
    await page.evaluate(() => { const box = document.createElement('div'); box.style.cssText = 'position:fixed;inset:0'; document.body.appendChild(box); window.__p = window.createPlayer(box, () => {}); window.__box = box; });
    const scr = () => page.evaluate(() => { const e = [...__box.children].find(c => c.style.zIndex === '2'); return { show: e.style.display !== 'none', tp: e.querySelectorAll('.tp').length, vid: !!e.querySelector('video'), txt: (e.querySelector('.tp-stage') || {}).textContent || '', cv: e.querySelectorAll('canvas.tp-ov').length, bg: e.style.background }; });
    const cmd = c => page.evaluate(x => __p.command(x), c), wait = ms => page.waitForTimeout(ms);

    await cmd({ type: 'screen', mode: 'STANDBY', bg: { type: 'image', url: png }, tpl: t1 }); await wait(500);
    let o = await scr(); assert.ok(o.show && o.tp === 1 && !o.vid, 'màn chờ vẽ mẫu'); assert.ok(o.txt.includes('LỄ VU QUY') && o.txt.includes('Thành Đạt'), 'chữ đã điền: ' + o.txt.slice(0, 60)); assert.ok(!o.bg.includes('data:image/png'), 'mẫu ưu tiên hơn hình chờ');
    const box = await page.evaluate(() => { const r = [...__box.children].find(c => c.style.zIndex === '2').querySelector('.tp').getBoundingClientRect(); return [r.width, r.height]; }); assert.deepEqual(box, [960, 540], 'phủ kín màn');
    if (shots) await page.screenshot({ path: path.join(shots, '16.9e-man-cho-vuquy.png') });
    // đổi mẫu: chỉ còn 1 mẫu, 1 canvas hiệu ứng
    await cmd({ type: 'screen', mode: 'STANDBY', bg: null, tpl: t2 }); await wait(400); o = await scr(); assert.equal(o.tp, 1); assert.ok(o.cv <= 1); assert.ok(!o.txt.includes('LỄ VU QUY'), 'đã đổi sang mẫu khác');
    // bỏ mẫu (tpl null) -> về hình chờ / mặc định
    await cmd({ type: 'screen', mode: 'STANDBY', bg: { type: 'image', url: png }, tpl: null }); await wait(200); o = await scr(); assert.equal(o.tp, 0); assert.ok(o.bg.includes('data:image/png'), 'bỏ mẫu: trở về hình chờ');
    await cmd({ type: 'screen', mode: 'STANDBY', bg: null, tpl: null }); o = await scr(); assert.equal(o.tp, 0); assert.ok((await page.evaluate(() => [...__box.children].find(c => c.style.zIndex === '2').style.background)).includes('standby_default.jpg'), 'mặc định: logo SLED Control Center trên nền tối');
    // BLACK / LIVE dọn sạch (kể cả canvas hiệu ứng)
    await cmd({ type: 'screen', mode: 'STANDBY', bg: null, tpl: t1 }); await wait(300);
    await cmd({ type: 'screen', mode: 'BLACK', tpl: t1 }); o = await scr(); assert.ok(o.show && o.tp === 0, 'BLACK: tối đen, không vẽ mẫu');
    await cmd({ type: 'screen', mode: 'STANDBY', bg: null, tpl: t1 }); await wait(300); await cmd({ type: 'screen', mode: 'LIVE' }); o = await scr(); assert.deepEqual({ show: o.show, tp: o.tp, cv: o.cv }, { show: false, tp: 0, cv: 0 }, 'LIVE: gỡ sạch');
    // mẫu hỏng không văng lỗi, rơi về nền mặc định
    await cmd({ type: 'screen', mode: 'STANDBY', bg: null, tpl: { scenes: [] } }); o = await scr(); assert.equal(o.tp, 0);
    await cmd({ type: 'screen', mode: 'STANDBY', bg: null, tpl: 'abc' }); o = await scr(); assert.equal(o.tp, 0);
    await cmd({ type: 'screen', mode: 'LIVE' });
    console.log('16.9e player.js STANDBY: vẽ mẫu (ưu tiên hơn hình chờ), đổi mẫu, bỏ mẫu, BLACK/LIVE dọn sạch, mẫu hỏng: đạt');
    await page.close();
  }

  // ---------- B) nút trong cửa sổ soạn mẫu
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 780 } }), calls = [];
    page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
    let screen = 'LIVE', delay = 0, saved = null;
    const st = createStager({ resolve: d => T.resolveDraft(d), mixer: new Mixer(() => {}), getMode: () => 'FULL', getScreen: () => screen, setStandby: o => { saved = o; } });
    await page.exposeFunction('__main', async (m, a) => { calls.push(m); switch (m) { case 'tplList': return T.list(); case 'tplGet': return T.get(a[0]); case 'tplResolve': return T.resolveDraft(a[0]);
      case 'tplToStandby': if (delay) await new Promise(r => setTimeout(r, delay)); return st.setStandby(a[0]); default: throw new Error('lệnh không được phép: ' + m); } });
    await page.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: (m, a) => window.__main(m, a || []) }; });
    await page.goto('file://' + R('tpl-editor.html')); await page.waitForSelector('#layers .item'); await page.waitForTimeout(250);
    await page.locator('#list .item[data-id="vuquy-do-hy"]').click(); await page.waitForTimeout(300);
    const status = () => page.locator('#status').textContent(), bad = () => page.locator('#status.bad').count(), n = () => calls.filter(c => c === 'tplToStandby').length, wait = ms => page.waitForTimeout(ms);
    // 1) một lần bấm là đặt (không cần xác nhận: không đổi màn đang chiếu)
    await page.locator('#sStandby').click(); await wait(300); assert.equal(n(), 1); assert.ok(saved && saved.name === 'Lễ Vu Quy · Đỏ hỷ' && JSON.stringify(saved.tpl.scenes).includes('Thành Đạt'));
    assert.ok(/Đã đặt "Lễ Vu Quy · Đỏ hỷ" làm màn chờ\. Bấm nút Màn chờ ở điều khiển màn hình để hiện/.test(await status()), await status()); assert.equal(await bad(), 0);
    // 2) đang ở màn chờ: báo đổi ngay
    screen = 'STANDBY'; await page.locator('#sStandby').click(); await wait(300); assert.ok(/đang ở chế độ màn chờ nên đã đổi ngay/.test(await status()));
    // 3) gửi bản sửa dở
    await page.locator('#layers .item[data-id="t3"]').click(); await page.focus('#hit'); await page.keyboard.press('Enter'); await page.keyboard.press('Control+A'); await page.keyboard.type('Sửa dở {gio}'); await page.keyboard.press('Control+Enter'); await wait(300);
    await page.locator('#sStandby').click(); await wait(300); assert.ok(JSON.stringify(saved.tpl.scenes).includes('Sửa dở 10:30'), 'bản chưa lưu cũng đặt được');
    // 4) khoá khi đang gửi; bấm dồn một lần
    delay = 500; const b = n(); await page.locator('#sStandby').click(); await wait(80); assert.equal(await page.locator('#sStandby').isDisabled(), true); await page.locator('#sStandby').click({ force: true }).catch(() => {}); await wait(700); assert.equal(n(), b + 1); delay = 0;
    // 5) lỗi
    await page.evaluate(() => { const old = window.ytp.call; window.__old = old; window.ytp.call = (m, a) => (m === 'tplToStandby' ? Promise.reject(new Error('x')) : old(m, a)); });
    await page.locator('#sStandby').click(); await wait(250); assert.ok(/Không đặt được màn chờ/.test(await status())); assert.equal(await bad(), 1); assert.equal(await page.locator('#sStandby').isDisabled(), false); await page.evaluate(() => { window.ytp.call = window.__old; });
    // 6) đang phát thử: khoá
    await page.locator('#sPlay').click(); await wait(150); assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('sStandby')).pointerEvents), 'none');
    const b2 = n(); await page.evaluate(() => document.getElementById('sStandby').click()); await wait(150); assert.equal(n(), b2); await page.keyboard.press('Escape'); await wait(200);
    console.log('16.9e nút Đặt làm màn chờ: một lần bấm, báo đang ở màn chờ, gửi cả bản chưa lưu, khoá khi gửi / phát thử, lỗi: đạt');
    if (shots) { await page.screenshot({ path: path.join(shots, '16.9e-editor-man-cho.png') }); }
    await page.close();
  }
  await browser.close(); assert.deepEqual(errors, [], errors.join('; '));
})().catch(e => { console.error(e); process.exit(1); });

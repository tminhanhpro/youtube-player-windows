'use strict';
// GĐ16.9c — Chromium thật: (A) renderer/mixer.js vẽ clip Template (kind 'tpl') ở ô Preview và ở màn Program: lớp, chuyển cảnh, dọn lớp, bấm dồn, lỗi;
// (B) nút "Lên Preview" của cửa sổ soạn mẫu gọi tplToPreview với bản nháp đang soạn và báo đúng từng kết quả. Ảnh: TPLED_SHOT=1.
const path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const { Templates } = require('../main/templates'), { Mixer, tplClip } = require('../main/mixer'), { createStager } = require('../main/tplstage');

const R = f => path.join(__dirname, '..', 'renderer', f);
const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const EVENT = { chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', gio: '10:30', ngay: '2026-12-20', diaDiem: 'Trung tâm tiệc cưới Hoa Sen' };
const T = new Templates(mem({ tplEvent: EVENT }));
const draftOf = id => { const t = T.get(id); return { id: t.id, name: t.name, group: t.group, bg: t.bg, scenes: t.scenes }; };
const clipOf = id => tplClip(T.resolveDraft(draftOf(id)));

(async () => {
  const browser = await chromium.launch(), errors = [];
  const shots = process.env.TPLED_SHOT ? path.join(__dirname, '..', 'docs', 'nghiem-thu') : null; if (shots) fs.mkdirSync(shots, { recursive: true });

  // ================= A) bộ vẽ Bàn LED với clip tpl
  {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.setContent('<!doctype html><html><body style="margin:0;background:#222"><div id="prog" style="position:fixed;inset:0"></div><div id="prev" style="position:fixed;right:8px;bottom:8px;width:320px;height:180px;outline:2px solid #29b6f6"></div></body></html>');
    await page.addScriptTag({ path: R('tpl.js') }); await page.addScriptTag({ path: R('mixer.js') });
    await page.evaluate(() => { window.__errs = []; window.mx = createMixer(document.getElementById('prog'), { onError: c => window.__errs.push(c.id) }); window.pv = createMixer(document.getElementById('prev'), { role: 'preview' }); });
    const c1 = clipOf('vuquy-do-hy'), c2 = clipOf('tan-hon-vang'), c3 = clipOf('chao-mung-quy-khach');
    const pvApply = c => page.evaluate(x => window.pv.apply({ type: 'preview', clip: x }), c), mxApply = (cmd) => page.evaluate(x => window.mx.apply(x), cmd);
    const infoOf = sel => page.evaluate(s => ({ n: document.querySelectorAll(s + ' .mx-layer').length, ids: [...document.querySelectorAll(s + ' .mx-layer')].map(l => l.dataset.clip), tp: document.querySelectorAll(s + ' .mx-layer .tp').length, vids: document.querySelectorAll(s + ' video').length }), sel);
    const settle = ms => page.waitForTimeout(ms);

    // 1) Preview: lên ngay, đúng 1 lớp có mẫu vẽ thật, không có <video>
    await pvApply(c1); await settle(500);
    assert.equal(await page.evaluate(() => window.pv.current()), c1.id); let i = await infoOf('#prev'); assert.deepEqual({ n: i.n, tp: i.tp, vids: i.vids }, { n: 1, tp: 1, vids: 0 });
    const txt = await page.locator('#prev .tp-stage').textContent(); assert.ok(txt.includes('LỄ VU QUY') && txt.includes('Thành Đạt'), 'Preview vẽ chữ đã điền: ' + txt.slice(0, 80));
    const box = await page.locator('#prev .mx-layer').boundingBox(); assert.ok(Math.abs(box.width - 320) < 2 && Math.abs(box.height - 180) < 2, 'phủ kín ô Preview');
    const sc = await page.locator('#prev .tp-stage').evaluate(e => e.style.transform); assert.ok(/scale\(0\.1666/.test(sc), 'co theo ô nhỏ: ' + sc);
    if (shots) await page.screenshot({ path: path.join(shots, '16.9c-preview-vuquy.png') });
    console.log('16.9c Preview vẽ mẫu đã điền, phủ ô, co đúng tỉ lệ, không video: đạt');

    // 2) cùng clip: không dựng lại; mẫu khác (id khác): thay lớp, không phình
    await page.evaluate(() => { document.querySelector('#prev .mx-layer').__mark = 1; }); await pvApply(c1); await settle(150);
    assert.equal(await page.evaluate(() => document.querySelector('#prev .mx-layer').__mark), 1, 'cùng clip: giữ nguyên lớp');
    await pvApply(c2); await settle(500); i = await infoOf('#prev'); assert.deepEqual({ n: i.n, ids: i.ids }, { n: 1, ids: [c2.id] });
    assert.ok((await page.locator('#prev .tp-stage').textContent()).includes('TÂN HÔN') || (await page.locator('#prev .tp-stage').textContent()).length > 5);
    // bấm dồn 8 lần liên tiếp: chỉ còn đúng clip cuối, không rò lớp
    for (let k = 0; k < 8; k++) await pvApply(k % 2 ? c1 : c3); await settle(120); await pvApply(c3); await settle(600);
    i = await infoOf('#prev'); assert.deepEqual({ n: i.n, ids: i.ids, tp: i.tp }, { n: 1, ids: [c3.id], tp: 1 }, 'bấm dồn không rò lớp: ' + JSON.stringify(i));
    console.log('16.9c Preview: cùng clip giữ lớp, đổi mẫu thay lớp, bấm dồn không rò: đạt');

    // 3) Program: take có Fade -> lớp mới hiện dần rồi lớp cũ bị dọn; tp dọn sạch (hết canvas hiệu ứng)
    await mxApply({ type: 'take', clip: c1, trans: { type: 'cut', ms: 0 } }); await settle(500);
    assert.equal(await page.evaluate(() => window.mx.current()), c1.id);
    await mxApply({ type: 'take', clip: c2, trans: { type: 'fade', ms: 400 } }); await settle(150);
    i = await infoOf('#prog'); assert.ok(i.n === 2 || i.n === 1, 'đang chuyển: tối đa 2 lớp'); assert.equal(await page.evaluate(() => window.mx.transitioning()), i.n === 2);
    await settle(700); i = await infoOf('#prog'); assert.deepEqual({ n: i.n, ids: i.ids, tp: i.tp }, { n: 1, ids: [c2.id], tp: 1 }, 'chuyển xong: còn đúng lớp mới');
    assert.equal(await page.evaluate(() => document.querySelectorAll('#prog canvas.tp-ov').length) <= 1, true, 'chỉ còn tối đa 1 canvas hiệu ứng nền');
    // Wipe / Merge / CubeZoom giữa hai mẫu không văng lỗi và dọn sạch
    for (const t of [{ type: 'wipe', ms: 200, dir: 'left' }, { type: 'merge', ms: 200 }, { type: 'cubezoom', ms: 200 }]) {
      await mxApply({ type: 'take', clip: t.type === 'wipe' ? c3 : t.type === 'merge' ? c1 : c2, trans: t }); await settle(700); i = await infoOf('#prog'); assert.equal(i.n, 1, t.type + ' dọn lớp cũ');
    }
    await mxApply({ type: 'toK', trans: { type: 'fade', ms: 200 } }); await settle(500); i = await infoOf('#prog'); assert.deepEqual({ n: i.n, tp: i.tp }, { n: 0, tp: 0 }, 'về Karaoke: dọn hết lớp mẫu');
    assert.equal(await page.evaluate(() => document.querySelectorAll('canvas.tp-ov').length) <= 1, true);
    console.log('16.9c Program: CUT/FADE/Wipe/Merge/CubeZoom giữa các mẫu, về Karaoke dọn sạch lớp + hiệu ứng nền: đạt');

    // 4) sync cho cửa sổ vừa mở: dựng ngay không hiệu ứng; T-bar kéo tay dùng được clip tpl
    const mx0 = new Mixer(() => {}); mx0.doPreview(c1); mx0.take(null, null);
    await mxApply(mx0.syncCmd()); await settle(500); assert.equal(await page.evaluate(() => window.mx.current()), c1.id, 'sync dựng lại đúng mẫu đang lên sóng');
    await mxApply({ type: 'toK', trans: { type: 'cut', ms: 0 } });
    await mxApply({ type: 'take', clip: c1, trans: { type: 'cut', ms: 0 } }); await settle(400);
    await mxApply({ type: 'tbar', p: 0.5, clip: c2, trans: { type: 'fade', ms: 800 } }); await settle(500);
    assert.equal(await page.evaluate(() => window.mx.tbarActive()), true, 'T-bar đang kéo dở với clip tpl');
    await mxApply({ type: 'tbar', p: 1, clip: c2, trans: { type: 'fade', ms: 800 } }); await settle(300); assert.equal(await page.evaluate(() => window.mx.current()), c2.id);
    await mxApply({ type: 'tbar', p: 0.4, clip: c3, trans: { type: 'fade', ms: 800 } }); await settle(400); await mxApply({ type: 'tbar', p: 0, clip: c3, trans: { type: 'fade', ms: 800 } }); await settle(200);
    i = await infoOf('#prog'); assert.deepEqual({ n: i.n, ids: i.ids }, { n: 1, ids: [c2.id] }, 'huỷ T-bar: giữ nguyên mẫu cũ, dọn lớp mới');
    console.log('16.9c sync + T-bar (kéo, hết cỡ, huỷ) với clip tpl: đạt');

    // 5) mẫu nhiều cảnh tự lặp trong Preview (cảnh đổi sau thời gian của cảnh)
    const two = tplClip({ id: 'hai-canh', name: 'Hai cảnh', bg: { type: 'solid', colors: ['#103040'] }, scenes: [{ ms: 1500, layers: [{ id: 'a', type: 'text', text: 'CẢNH MỘT', x: 50, y: 50, w: 80, size: 8 }] }, { ms: 1500, layers: [{ id: 'b', type: 'text', text: 'CẢNH HAI', x: 50, y: 50, w: 80, size: 8 }] }] });
    await pvApply(two); await settle(400);
    const on = () => page.evaluate(() => [...document.querySelectorAll('#prev .tp-scene')].map(s => s.classList.contains('on')));
    assert.deepEqual(await on(), [true, false]); await settle(1900); assert.deepEqual(await on(), [false, true], 'sang cảnh 2'); await settle(1700); assert.deepEqual(await on(), [true, false], 'tự lặp về cảnh 1');
    console.log('16.9c mẫu nhiều cảnh tự lặp trong Preview: đạt');

    // 6) lỗi: clip tpl hỏng không treo, báo onError (Program) / bỏ qua (clip không phát được), không văng lỗi
    await mxApply({ type: 'take', clip: { id: 'tpl:hong:00000000', name: 'hỏng', kind: 'tpl', tpl: { scenes: [] }, url: '' }, trans: { type: 'cut', ms: 0 } }); await settle(300);
    assert.equal(await page.evaluate(() => window.mx.current()), c2.id, 'clip tpl rỗng không thay hình đang chiếu'); 
    await mxApply({ type: 'take', clip: { id: 'tpl:khong:11111111', name: 'không có tpl', kind: 'tpl', url: '' }, trans: { type: 'cut', ms: 0 } }); await settle(200);
    assert.equal(await page.evaluate(() => window.mx.current()), c2.id);
    // destroy: dọn hết
    await page.evaluate(() => { window.pv.destroy(); window.mx.destroy(); }); await settle(200);
    assert.deepEqual(await page.evaluate(() => ({ l: document.querySelectorAll('.mx-layer').length, t: document.querySelectorAll('.tp').length, c: document.querySelectorAll('canvas').length })), { l: 0, t: 0, c: 0 }, 'destroy: không còn lớp / mẫu / canvas');
    console.log('16.9c clip tpl hỏng không thay hình đang chiếu, destroy dọn sạch: đạt');
    await page.close();
  }

  // ================= B) nút "Lên Preview" trong cửa sổ soạn mẫu
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 780 } }), calls = [];
    page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
    let mode = 'FULL', delay = 0;
    const mx = new Mixer(() => {}), stager = createStager({ resolve: d => T.resolveDraft(d), mixer: mx, getMode: () => mode });
    await page.exposeFunction('__main', async (m, a) => {
      calls.push([m, a]);
      switch (m) { case 'tplList': return T.list(); case 'tplGet': return T.get(a[0]); case 'tplResolve': return T.resolveDraft(a[0]);
        case 'tplToPreview': if (delay) await new Promise(r => setTimeout(r, delay)); return stager.toPreview(a[0]);
        case 'tplEventGet': return {};   // S7.3: khối «Thông tin lễ cưới» đọc lúc mở
      default: throw new Error('lệnh không được phép: ' + m); }
    });
    await page.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: (m, a) => window.__main(m, a || []) }; });
    await page.goto('file://' + R('tpl-editor.html')); await page.waitForSelector('#lbox .item'); await page.waitForTimeout(250);
    await page.locator('#list .item[data-id="vuquy-do-hy"]').click(); await page.waitForTimeout(300);
    const status = () => page.locator('#status').textContent(), bad = () => page.locator('#status.bad').count();
    const prevCalls = () => calls.filter(c => c[0] === 'tplToPreview');

    // 1) bấm -> gửi bản nháp (đủ id, name, group, bg, scenes), main điền chữ, báo thành công
    assert.equal(await page.locator('#sPrev').isDisabled(), false);
    await page.locator('#sPrev').click(); await page.waitForTimeout(300);
    assert.equal(prevCalls().length, 1); const sent = prevCalls()[0][1][0]; assert.deepEqual(Object.keys(sent).sort(), ['ambient', 'bg', 'group', 'id', 'name', 'scenes']); assert.equal(sent.id, 'vuquy-do-hy'); assert.equal(sent.scenes.length, 2);
    assert.ok(/Đã đưa "Lễ Vu Quy · Đỏ hỷ" lên Preview của Bàn LED \(2 cảnh, tự lặp\)\. Chưa lên màn hình LED/.test(await status()), await status()); assert.equal(await bad(), 0);
    assert.equal(mx.state().preview.clipId.slice(0, 4), 'tpl:'); assert.equal(mx.state().onAir, 'K'); assert.ok(JSON.stringify(mx.previewClip.tpl.scenes).includes('Thành Đạt'), 'main đã điền chữ theo Thông tin lễ');
    // 2) gửi bản đang sửa dở (chưa lưu)
    await page.locator('#lbox .item[data-id="t3"]').click(); await page.focus('#hit'); await page.keyboard.press('Enter'); await page.keyboard.press('Control+A'); await page.keyboard.type('Chữ sửa dở {gio}'); await page.keyboard.press('Control+Enter'); await page.waitForTimeout(300);
    await page.locator('#sPrev').click(); await page.waitForTimeout(300);
    assert.equal(prevCalls().length, 2); assert.ok(JSON.stringify(prevCalls()[1][1][0].scenes).includes('Chữ sửa dở {gio}'), 'gửi cả chỗ chưa lưu'); assert.ok(JSON.stringify(mx.previewClip.tpl.scenes).includes('Chữ sửa dở 10:30'), 'main điền {gio}');
    // 3) đang gửi: nút khoá, bấm dồn chỉ tính một lần
    delay = 500; await page.locator('#sPrev').click(); await page.waitForTimeout(80); assert.equal(await page.locator('#sPrev').isDisabled(), true, 'đang gửi: khoá nút');
    await page.locator('#sPrev').click({ force: true }).catch(() => {}); await page.waitForTimeout(700); assert.equal(prevCalls().length, 3, 'bấm dồn chỉ gửi một lần'); assert.equal(await page.locator('#sPrev').isDisabled(), false); delay = 0;
    // 4) KARAOKE -> báo lý do, không lên Preview
    mode = 'KARAOKE'; const before = mx.state().preview.clipId; await page.locator('#sPrev').click(); await page.waitForTimeout(300);
    assert.ok(/Đang ở chế độ KARAOKE nên không có Bàn LED/.test(await status()), await status()); assert.equal(await bad(), 1); assert.equal(mx.state().preview.clipId, before, 'KARAOKE: Preview không đổi');
    // 5) đang phát thử: khoá nút
    mode = 'FULL'; await page.locator('#sPlay').click(); await page.waitForTimeout(150); assert.equal(await page.evaluate(() => document.body.classList.contains('playing')), true);
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('sPrev')).pointerEvents), 'none', 'phát thử: nút bị khoá');
    const n0 = prevCalls().length; await page.evaluate(() => document.getElementById('sPrev').click()); await page.waitForTimeout(150); assert.equal(prevCalls().length, n0, 'phát thử: không gửi');
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    // 6) lỗi bất ngờ từ main
    await page.exposeFunction('__x', () => 0); await page.evaluate(() => { const old = window.ytp.call; window.ytp.call = (m, a) => (m === 'tplToPreview' ? Promise.reject(new Error('rớt')) : old(m, a)); });
    await page.locator('#sPrev').click(); await page.waitForTimeout(250); assert.ok(/Không đưa lên Preview được/.test(await status()), await status()); assert.equal(await bad(), 1); assert.equal(await page.locator('#sPrev').isDisabled(), false, 'lỗi xong mở lại nút');
    if (shots) { await page.evaluate(() => { const old = window.ytp.call; window.ytp.call = (m, a) => old(m, a); }); await page.screenshot({ path: path.join(shots, '16.9c-editor-len-preview.png') }); }
    console.log('16.9c nút Lên Preview: gửi bản nháp (kể cả chưa lưu), main điền chữ, khoá khi đang gửi / phát thử, báo KARAOKE và lỗi: đạt');
    await page.close();
  }

  await browser.close();
  assert.deepEqual(errors, [], 'không có lỗi trang: ' + errors.join('; '));
})().catch(e => { console.error(e); process.exit(1); });

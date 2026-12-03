'use strict';
// GĐ14.7 — renderer/mixer.js trong Chromium thật: tải sẵn (lớp rời, tạm dừng), lấy dùng lại khi lên sóng (không tải lại), thay danh sách thì dọn,
// trần 4 video cho cả cửa sổ (lớp đang dùng luôn được dựng, lớp tải sẵn nhường chỗ), clip hỏng, đổi lặp/tiếng, destroy.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.setContent('<!doctype html><html><body style="margin:0"><div id="b1" style="position:fixed;inset:0"></div><div id="b2"></div><div id="b3"></div><div id="b4"></div><div id="b5"></div><div id="b6"></div></body></html>');
  await page.addScriptTag({ path: path.join(__dirname, '..', 'renderer', 'mixer.js') });
  await page.evaluate(async () => {
    const png = c => { const cv = document.createElement('canvas'); cv.width = cv.height = 8; const x = cv.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 8, 8); return cv.toDataURL('image/png'); };
    window.__png = { red: png('#f00'), green: png('#0f0') };
    window.__webm = await new Promise(res => {
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 36; const x = cv.getContext('2d');
      const rec = new MediaRecorder(cv.captureStream(15), { mimeType: 'video/webm' }), parts = [];
      rec.ondataavailable = e => parts.push(e.data); rec.onstop = () => res(URL.createObjectURL(new Blob(parts, { type: 'video/webm' })));
      rec.start(); let n = 0; const t = setInterval(() => { x.fillStyle = 'hsl(' + (n * 30) + ',90%,50%)'; x.fillRect(0, 0, 64, 36); if (++n > 12) { clearInterval(t); rec.stop(); } }, 60);
    });
    // đếm số lần đặt src theo clip (phần tử luôn nằm trong lớp .mx-layer có data-clip, kể cả khi lớp đang rời khung)
    window.__srcSets = {};
    for (const C of [HTMLMediaElement, HTMLImageElement]) {
      const d = Object.getOwnPropertyDescriptor(C.prototype, 'src');
      Object.defineProperty(C.prototype, 'src', { configurable: true, get() { return d.get.call(this); }, set(v) { const id = this.parentNode && this.parentNode.dataset ? this.parentNode.dataset.clip : '?'; window.__srcSets[id] = (window.__srcSets[id] || 0) + 1; d.set.call(this, v); } });
    }
    window.__errs = [];
    window.vid = (id, extra) => Object.assign({ id, name: id, kind: 'video', path: 'x', loop: true, audio: false, url: window.__webm }, extra || {});
    window.img = (id, c) => ({ id, name: id, kind: 'image', path: 'x', loop: true, audio: false, url: window.__png[c || 'red'] });
    window.mk = (n) => createMixer(document.getElementById('b' + n), { onError: c => window.__errs.push(c.id) });
    window.mx = window.mk(1);
  });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const settle = ms => page.waitForTimeout(ms);
  const info = () => ev(() => ({ cur: mx.current(), n: mx.count(), warm: mx.warmIds(), vids: createMixer.videoCount(), sets: { ...window.__srcSets } }));

  assert.equal(await ev(() => createMixer.MAX_VIDEOS), 4, 'trần 4 video');
  // 1) tải sẵn: lớp rời khung (count() không tăng), tạm dừng, chưa phát
  await ev(() => mx.warm([vid('a'), vid('b')])); await settle(600);
  let i = await info();
  assert.deepEqual(i.warm, ['a', 'b'], 'tải sẵn đúng 2 clip theo thứ tự ưu tiên'); assert.equal(i.n, 0, 'lớp tải sẵn KHÔNG nằm trong khung (không hiện, không chiếm lớp)'); assert.equal(i.vids, 2);
  assert.equal(i.sets.a, 1); assert.equal(i.sets.b, 1);
  assert.equal(await ev(() => document.querySelectorAll('#b1 .mx-layer').length), 0);
  // 2) lên sóng clip đã tải sẵn: dùng lại đúng lớp, KHÔNG đặt src lần nữa, hiện ngay (≤ 1 nhịp), clip còn lại vẫn được giữ
  await ev(() => mx.apply({ type: 'cut', clip: vid('a'), warm: [vid('b')] })); await settle(80);
  i = await info();
  assert.equal(i.cur, 'a', 'lên sóng ngay, không phải chờ tải'); assert.equal(i.sets.a, 1, 'dùng lại lớp tải sẵn: không đặt src lần 2'); assert.deepEqual(i.warm, ['b']); assert.equal(i.vids, 2);
  assert.equal(await ev(() => !document.querySelector('#b1 video').paused), true, 'lên sóng thì phát');
  // 3) danh sách mới thay hẳn danh sách cũ: clip không còn thì dọn (pause + gỡ src), video sống giảm
  await ev(() => mx.warm([vid('c')])); await settle(300);
  i = await info(); assert.deepEqual(i.warm, ['c']); assert.equal(i.vids, 2, 'a đang chiếu + c tải sẵn; b đã dọn');
  await ev(() => mx.warm([])); i = await info(); assert.deepEqual(i.warm, []); assert.equal(i.vids, 1);
  // 4) clip đang chiếu không được tải sẵn thêm lần nữa
  await ev(() => mx.warm([vid('a'), vid('d')])); await settle(300);
  i = await info(); assert.deepEqual(i.warm, ['d'], 'a đang chiếu: không dựng bản sao'); assert.equal(i.vids, 2);
  // 5) tối đa 2 lớp tải sẵn dù danh sách dài hơn, trùng id chỉ tính một
  await ev(() => mx.warm([vid('e'), vid('e'), vid('f'), vid('g')])); await settle(300);
  i = await info(); assert.deepEqual(i.warm, ['e', 'f']); assert.equal(i.vids, 3);
  // 6) tải sẵn lại đúng clip đang giữ: không dựng lại (giữ nguyên lớp, không đặt src lần 2)
  const s0 = (await info()).sets.e; await ev(() => mx.warm([vid('e'), vid('f')])); await settle(60);
  assert.equal((await info()).sets.e, s0, 'cùng clip: giữ nguyên lớp tải sẵn');
  // 7) đổi lặp/tiếng sau khi tải sẵn: lớp cũ không còn đúng -> dựng lại khi lên sóng (không phát với cài đặt cũ)
  await ev(() => mx.apply({ type: 'cut', clip: vid('e', { loop: false, audio: true }) })); await settle(400);
  i = await info(); assert.equal(i.cur, 'e'); assert.equal(i.sets.e, s0 + 1, 'đổi loop/audio: dựng lại, đặt src mới');
  assert.equal(await ev(() => document.querySelector('#b1 .mx-layer[data-clip="e"] video').loop), false, 'phát đúng lặp mới');
  await ev(() => mx.apply({ type: 'toK', trans: { type: 'cut', ms: 0 } }));
  // 8) lệnh take mang warm: lớp cần dùng được lấy trước, rồi mới cập nhật danh sách
  await ev(() => mx.warm([])); await settle(50);
  await ev(() => mx.apply({ type: 'take', clip: vid('h'), trans: { type: 'cut', ms: 0 }, warm: [vid('h'), vid('i')] })); await settle(500);
  i = await info(); assert.equal(i.cur, 'h'); assert.deepEqual(i.warm, ['i'], 'clip vừa lên sóng không nằm trong danh sách tải sẵn');
  // preview/sync mang warm; toK/tbar không đổi danh sách
  await ev(() => mx.apply({ type: 'preview', clip: vid('j'), warm: [vid('j'), vid('k')] })); await settle(400);
  assert.deepEqual((await info()).warm, ['j', 'k'], 'lệnh preview đi kèm warm: bộ vẽ chương trình tải sẵn');
  await ev(() => mx.apply({ type: 'toK', trans: { type: 'cut', ms: 0 } })); assert.deepEqual((await info()).warm, ['j', 'k'], 'về Karaoke không dọn tải sẵn');
  await ev(() => mx.apply({ type: 'preload', clips: [vid('k')] })); await settle(100); assert.deepEqual((await info()).warm, ['k'], 'lệnh preload thay danh sách');
  await ev(() => mx.apply({ type: 'cut', clip: vid('k') })); await settle(300);
  await ev(() => mx.apply({ type: 'toK', trans: { type: 'cut', ms: 0 } })); await ev(() => mx.warm([]));
  assert.equal((await info()).vids, 0, 'dọn sạch: không còn video nào sống');
  // 9) clip hỏng khi tải sẵn: bị bỏ im lặng (không báo lỗi, không chiếm chỗ), lên sóng thì báo lỗi như thường
  await ev(() => mx.warm([vid('bad', { url: 'blob:http://localhost/khong-co' }), vid('ok')])); await settle(700);
  i = await info(); assert.deepEqual(i.warm, ['ok'], 'clip hỏng tự rớt khỏi danh sách tải sẵn'); assert.deepEqual(await ev(() => window.__errs), [], 'tải sẵn hỏng KHÔNG báo lỗi');
  await ev(() => mx.apply({ type: 'cut', clip: vid('bad', { url: 'blob:http://localhost/khong-co' }) })); await settle(500);
  assert.deepEqual(await ev(() => window.__errs), ['bad'], 'bấm lên sóng clip hỏng thì báo lỗi như cũ'); assert.equal((await info()).cur, null);
  await ev(() => mx.warm([]));
  // 10) ảnh: tải sẵn được, không tính vào trần video
  await ev(() => mx.warm([img('p'), img('q', 'green')])); await settle(200);
  i = await info(); assert.deepEqual(i.warm, ['p', 'q']); assert.equal(i.vids, 0, 'ảnh không tính vào trần video');
  await ev(() => mx.apply({ type: 'cut', clip: img('q', 'green') })); await settle(60); i = await info();
  assert.equal(i.cur, 'q', 'ảnh tải sẵn lên sóng ngay'); assert.equal(i.sets.q, 1, 'ảnh cũng dùng lại lớp, không tải lại');
  await ev(() => { mx.apply({ type: 'toK', trans: { type: 'cut', ms: 0 } }); mx.warm([]); });

  // 11) TRẦN 4 VIDEO cho cả cửa sổ (nhiều bộ vẽ cộng lại)
  await ev(() => { window.m2 = mk(2); window.m3 = mk(3); window.m4 = mk(4); window.m5 = mk(5); window.m6 = mk(6); });
  await ev(() => { m2.apply({ type: 'cut', clip: vid('x2') }); m3.apply({ type: 'cut', clip: vid('x3') }); }); await settle(500);   // 2 video đang dùng
  await ev(() => mx.warm([vid('w1'), vid('w2'), vid('w3')])); await settle(500);
  i = await info(); assert.equal(i.vids, 4, 'tải sẵn chỉ lấp phần chỗ còn lại: 2 đang dùng + 2 tải sẵn = 4'); assert.deepEqual(i.warm, ['w1', 'w2']);
  // một video đang dùng mới cần chỗ -> đuổi lớp tải sẵn CŨ NHẤT trước, không bao giờ vượt 4
  await ev(() => m4.apply({ type: 'cut', clip: vid('x4') })); await settle(500);
  i = await info(); assert.equal(i.vids, 4, 'vẫn đúng 4'); assert.deepEqual(i.warm, ['w2'], 'đuổi lớp tải sẵn cũ nhất (w1) nhường chỗ cho clip đang dùng'); assert.equal(await ev(() => m4.current()), 'x4');
  await ev(() => m5.apply({ type: 'cut', clip: vid('x5') })); await settle(500);
  i = await info(); assert.equal(i.vids, 4); assert.deepEqual(i.warm, [], 'đuổi nốt lớp tải sẵn'); assert.equal(await ev(() => m5.current()), 'x5');
  // tải sẵn khi đã đầy 4 lớp đang dùng: bỏ qua, không đuổi ai, không vượt trần
  await ev(() => mx.warm([vid('w4')])); await settle(300);
  i = await info(); assert.deepEqual(i.warm, [], 'hết chỗ: không tải sẵn'); assert.equal(i.vids, 4);
  // lớp đang dùng KHÔNG bao giờ bị từ chối dù đã đủ 4 (chuyển cảnh cần thêm lớp): vượt trần tạm thời, về lại khi dọn
  await ev(() => m6.apply({ type: 'cut', clip: vid('x6') })); await settle(500);
  assert.equal(await ev(() => m6.current()), 'x6', 'clip đang dùng vẫn lên sóng'); assert.equal((await info()).vids, 5);
  await ev(() => { m6.destroy(); }); assert.equal((await info()).vids, 4);
  // giải phóng 1 chỗ -> tải sẵn lại được
  await ev(() => m5.destroy()); await ev(() => mx.warm([vid('w5')])); await settle(400);
  i = await info(); assert.deepEqual(i.warm, ['w5']); assert.equal(i.vids, 4);
  // 12) bộ vẽ soi trước (role preview) không tải sẵn
  await ev(() => { window.pv = createMixer(document.getElementById('b6'), { role: 'preview' }); pv.apply({ type: 'preview', clip: vid('pp'), warm: [vid('z1'), vid('z2')] }); });
  assert.equal(await ev(() => pv.warmCount()), 0, 'role preview không tải sẵn'); await ev(() => pv.destroy());
  // 13) destroy dọn cả lớp tải sẵn (không giữ file mở)
  await ev(() => { m2.destroy(); m3.destroy(); m4.destroy(); }); await ev(() => mx.destroy());
  assert.equal(await ev(() => createMixer.videoCount()), 0, 'destroy: không còn video nào sống'); assert.equal(await ev(() => mx.warmCount()), 0);
  // 14) T-bar dùng lại lớp tải sẵn
  await ev(() => { window.mt = mk(1); mt.warm([vid('t1')]); }); await settle(500);
  const before = (await info()).sets.t1; assert.equal(before, 1);
  await ev(() => mt.apply({ type: 'tbar', p: 0.4, clip: vid('t1'), trans: { type: 'fade', ms: 800 } })); await settle(100);
  assert.equal((await info()).sets.t1, 1, 'T-bar lấy lớp tải sẵn, không đặt src lần 2'); assert.equal(await ev(() => mt.tbarActive()), true);
  await ev(() => mt.apply({ type: 'tbar', p: 1, clip: vid('t1'), trans: { type: 'fade', ms: 800 } })); await settle(100); assert.equal(await ev(() => mt.current()), 't1');
  await ev(() => mt.destroy());
  assert.equal(await ev(() => createMixer.videoCount()), 0);

  assert.deepEqual(errors, [], 'không có lỗi JS trong trang: ' + errors.join('|'));
  await browser.close();
  console.log('14.7 renderer/mixer.js (tải sẵn lớp rời, dùng lại không tải lại, thay danh sách thì dọn, trần 4 video toàn cửa sổ, clip hỏng, đổi lặp/tiếng, ảnh, role preview, T-bar, destroy): đạt');
})().catch(e => { console.error(e); process.exit(1); });

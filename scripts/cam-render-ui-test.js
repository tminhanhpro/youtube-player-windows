'use strict';
// U10.5b (giao diện) — cửa sổ TV mở CAMERA THẬT cho clip `cam` (Chromium thật + thiết bị camera giả --use-fake-device-for-media-stream):
// lớp camera lên sóng có hình chạy thật (srcObject, videoWidth > 0) · tính vào trần video · dọn là nhả camera (mọi track 'ended') ·
// thiết bị không có -> lớp vẫn lên, chữ «Mất camera» + data-cam="lost", KHÔNG báo lỗi/không bị đuổi · track bị rút -> «Mất camera» rồi TỰ mở lại ·
// onCam báo đúng chiều · đổi sang clip khác nhả camera cũ · cảnh báo: KARAOKE/clip ảnh không bị ảnh hưởng.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }), errors = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const h = {}; window.__sent = [];
    window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
    window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: (c, d) => window.__sent.push([c, d]), call: async () => null };
    // ghi lại mọi luồng camera được mở để kiểm chuyện nhả thiết bị
    window.__streams = [];
    const md = navigator.mediaDevices;   // (khung con không phải ngữ cảnh an toàn thì không có mediaDevices)
    if (md && md.getUserMedia) { const orig = md.getUserMedia.bind(md); md.getUserMedia = async c => { const st = await orig(c); window.__streams.push(st); return st; }; }
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html'));
  await page.waitForTimeout(300);
  const emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
  const wait = ms => page.waitForTimeout(ms);

  // deviceId của camera giả
  const devId = await page.evaluate(async () => {
    const st = await navigator.mediaDevices.getUserMedia({ video: true }); st.getTracks().forEach(t => t.stop());
    window.__streams.length = 0;
    const d = (await navigator.mediaDevices.enumerateDevices()).filter(x => x.kind === 'videoinput'); return d.length ? d[0].deviceId : '';
  });
  assert.ok(devId, 'Chromium có camera giả');
  const cam = (id, deviceId) => ({ id, name: 'Camera', kind: 'cam', path: '', loop: true, audio: false, url: '', cam: { deviceId } });
  const layers = () => page.evaluate(() => [...document.querySelectorAll('#mixbox .mx-layer')].map(l => ({ id: l.dataset.clip, cam: l.dataset.cam || '', label: (l.querySelector('.mx-camlost') || {}).textContent || '' })));
  const live = () => page.evaluate(() => window.__streams.filter(s => s.getTracks().some(t => t.readyState === 'live')).length);
  const info = () => page.evaluate(() => { const v = document.querySelector('#mixbox .mx-layer video'); return v ? { has: !!v.srcObject, w: v.videoWidth, paused: v.paused, muted: v.muted } : null; });
  const vcount = () => page.evaluate(() => window.createMixer.videoCount());
  const errs = () => page.evaluate(() => window.__sent.filter(x => /error/i.test(String(x[0]))).length);

  // 1) camera thật lên sóng: có hình (videoWidth > 0), không tiếng, data-cam=ok, không chữ «Mất camera», tính 1 video
  await emit('state', { snap: { state: 'PLAYING' } });
  await emit('mixer', { type: 'cut', clip: cam('cam:a:1', devId) }); await wait(1500);
  assert.deepEqual((await layers()).map(l => [l.id, l.cam, l.label]), [['cam:a:1', 'ok', '']], 'lớp camera đang chạy');
  const i1 = await info(); assert.ok(i1 && i1.has && i1.w > 0, 'video có luồng camera và có hình: ' + JSON.stringify(i1)); assert.equal(i1.muted, true, 'camera không có tiếng');
  assert.equal(await vcount(), 1, 'camera tính vào trần video'); assert.equal(await live(), 1, 'đúng 1 luồng camera đang mở');
  assert.deepEqual(await page.evaluate(() => { const m = window.__streams[0]; return [m.getVideoTracks().length, m.getAudioTracks().length]; }), [1, 0], 'chỉ xin hình, không xin micro');

  // 2) track bị rút giữa chừng -> «Mất camera» + onCam; rồi TỰ mở lại (thiết bị giả vẫn còn)
  await page.evaluate(() => { const s = window.__streams[0]; s.getTracks().forEach(t => { t.stop(); t.dispatchEvent(new Event('ended')); }); });
  await wait(300);
  assert.deepEqual((await layers()).map(l => [l.cam, l.label]), [['lost', 'Mất camera']], 'rút thiết bị: báo Mất camera');
  assert.equal(await live(), 0, 'luồng cũ đã nhả');
  await wait(3600);
  assert.deepEqual((await layers()).map(l => [l.cam, l.label]), [['ok', '']], 'cắm lại: tự mở lại, chữ biến mất');
  const i2 = await info(); assert.ok(i2.has && i2.w > 0, 'hình chạy lại'); assert.equal(await live(), 1, 'chỉ 1 luồng sống sau khi mở lại');

  // 3) clip khác thay lên: camera cũ được nhả hẳn
  await emit('mixer', { type: 'cut', clip: cam('cam:b:2', devId) }); await wait(1500);
  assert.deepEqual((await layers()).map(l => l.id), ['cam:b:2'], 'chỉ còn lớp mới');
  assert.equal(await live(), 1, 'luồng cũ đã nhả, chỉ luồng mới sống'); assert.equal(await vcount(), 1);

  // 4) về Karaoke: dọn lớp, nhả hết camera, về 0 video
  await emit('mixer', { type: 'toK', trans: null }); await wait(400);
  assert.deepEqual(await layers(), [], 'về Karaoke: không còn lớp'); assert.equal(await live(), 0, 'nhả hết camera'); assert.equal(await vcount(), 0);

  // 5) thiết bị KHÔNG CÓ: lớp vẫn lên sóng với «Mất camera» (không bị đuổi, không báo lỗi), đếm vào trần video; dọn xong không rò
  await emit('mixer', { type: 'cut', clip: cam('cam:c:3', 'khong-co-thiet-bi-nay') }); await wait(3200);
  assert.deepEqual((await layers()).map(l => [l.id, l.cam, l.label]), [['cam:c:3', 'lost', 'Mất camera']], 'thiết bị không có: lớp vẫn hiện, báo Mất camera');
  assert.equal(await vcount(), 1, 'lớp camera mất vẫn giữ chỗ trong trần video'); assert.equal(await errs(), 0, 'không báo lỗi clip');
  assert.equal(await page.evaluate(() => { const l = document.querySelector('#mixbox .mx-layer .mx-camlost'); const r = l.getBoundingClientRect(); return r.width > 1000 && r.height > 600; }), true, 'chữ báo phủ kín lớp');
  await emit('mixer', { type: 'toK', trans: null }); await wait(300);
  assert.deepEqual(await layers(), [], 'dọn sạch'); assert.equal(await vcount(), 0);
  // sau khi dọn không còn hẹn thử lại chạy ngầm: đợi quá một chu kỳ mà không mở thêm luồng nào
  const n0 = await page.evaluate(() => window.__streams.length); await wait(3500);
  assert.equal(await page.evaluate(() => window.__streams.length), n0, 'không mở thêm luồng sau khi dọn'); assert.equal(await live(), 0);

  // 6) cam hỏng (không deviceId) không phát được -> bỏ qua như clip lạ, không vỡ
  await emit('mixer', { type: 'cut', clip: { id: 'cam:d:4', name: 'x', kind: 'cam', path: '', loop: true, audio: false, url: '', cam: {} } }); await wait(300);
  assert.deepEqual(await layers(), [], 'clip cam không có deviceId không dựng lớp');

  // 7) clip ảnh thường không bị ảnh hưởng
  const png = await page.evaluate(() => { const cv = document.createElement('canvas'); cv.width = cv.height = 8; cv.getContext('2d').fillRect(0, 0, 8, 8); return cv.toDataURL('image/png'); });
  await emit('mixer', { type: 'cut', clip: { id: 'img1', name: 'i', kind: 'image', path: 'x', loop: true, audio: false, url: png } }); await wait(400);
  assert.deepEqual((await layers()).map(l => [l.id, l.cam]), [['img1', '']], 'ảnh vẫn lên bình thường, không có dấu camera');

  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join('|'));
  await browser.close();
  console.log('cam-render-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

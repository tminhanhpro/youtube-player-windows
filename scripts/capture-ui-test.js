'use strict';
// GĐ21R.1 — renderer/capture.js trong Chromium thật: luồng thật (canvas + WebAudio thay cho cửa sổ TV + tiếng loa), hai bộ MediaRecorder
// (Ghi hình + Phát lại) cùng ghi MỘT luồng chung, tắt luồng đúng lúc, sự kiện 'ended' thật.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.setContent('<!doctype html><html><body style="margin:0;background:#222"><canvas id="cv" width="320" height="180"></canvas></body></html>');
  await page.addScriptTag({ path: path.join(__dirname, '..', 'renderer', 'capture.js') });

  // giả ytp.call và getDisplayMedia (thay main + cửa sổ TV) bằng luồng thật
  await page.evaluate(() => {
    const cv = document.getElementById('cv'), x = cv.getContext('2d'); let n = 0;
    window.__draw = setInterval(() => { x.fillStyle = 'hsl(' + ((n++ * 25) % 360) + ',80%,45%)'; x.fillRect(0, 0, 320, 180); }, 40);
    window.__calls = []; window.__streams = [];
    window.ytp = { call: async (m) => { window.__calls.push(m); return m === 'captureOpen' ? { ok: true } : { armed: false, lastWhy: '' }; } };
    window.__gdm = async (c) => {
      const s = cv.captureStream(30);
      const ac = new AudioContext(), osc = ac.createOscillator(), dst = ac.createMediaStreamDestination(); osc.connect(dst); osc.start();
      dst.stream.getAudioTracks().forEach(t => s.addTrack(t)); window.__streams.push(s); window.__lastC = c; return s;
    };
    window.__src = createCaptureSource({ call: (m, a) => window.ytp.call(m, a), getDisplayMedia: c => window.__gdm(c) });
    window.__rec = (stream, ms) => new Promise(res => {   // ghi stream trong ms mili giây, trả số byte nhận được
      const mt = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus') ? 'video/webm;codecs=vp8,opus' : 'video/webm';
      const r = new MediaRecorder(stream, { mimeType: mt }); let bytes = 0;
      r.ondataavailable = e => { bytes += e.data.size; }; r.onstop = () => res(bytes); r.start(200); setTimeout(() => r.stop(), ms);
    });
  });

  // 1) hai nơi xin: cùng một luồng thật, có hình + tiếng
  const first = await page.evaluate(async () => {
    const a = await window.__src.acquire('record'), b = await window.__src.acquire('replay');
    return { aok: a.ok, bok: b.ok, same: a.stream === b.stream, n: window.__streams.length, calls: window.__calls.slice(), info: a.info,
      v: a.stream.getVideoTracks().length, au: a.stream.getAudioTracks().length, c: window.__lastC };
  });
  assert.equal(first.aok, true); assert.equal(first.bok, true); assert.equal(first.same, true); assert.equal(first.n, 1);
  assert.deepEqual(first.calls, ['captureOpen']); assert.equal(first.v, 1); assert.equal(first.au, 1); assert.equal(first.info.audio, true);
  assert.deepEqual(first.c, { video: { frameRate: { ideal: 30, max: 30 } }, audio: true });
  assert.ok(first.info.width > 0 && first.info.height > 0, 'info có kích thước thật: ' + JSON.stringify(first.info));
  console.log('21R.1 Chromium: hai nơi xin chung một luồng thật (hình + tiếng):', JSON.stringify(first.info));

  // 2) hai bộ MediaRecorder cùng ghi luồng chung, đồng thời — đều nhận dữ liệu (nền của Ghi hình + Replay song song)
  const both = await page.evaluate(async () => {
    const s = window.__src.stream();
    const [a, b] = await Promise.all([window.__rec(s, 1400), window.__rec(s, 1400)]);
    return { a, b };
  });
  assert.ok(both.a > 1000 && both.b > 1000, 'cả hai bộ ghi đều có dữ liệu: ' + JSON.stringify(both));
  console.log('21R.1 Chromium: hai MediaRecorder cùng ghi một luồng chung (' + both.a + ' B và ' + both.b + ' B)');

  // 3) nhả một nơi: luồng vẫn sống và vẫn ghi được; nhả nơi cuối: mọi track tắt thật
  const rel = await page.evaluate(async () => {
    const s = window.__streams[0]; window.__src.release('record');
    const mid = { active: window.__src.active(), states: s.getTracks().map(t => t.readyState) };
    const bytes = await window.__rec(window.__src.stream(), 700);
    window.__src.release('replay');
    return { mid, bytes, end: s.getTracks().map(t => t.readyState), active: window.__src.active(), owners: window.__src.owners() };
  });
  assert.equal(rel.mid.active, true); assert.ok(rel.mid.states.every(x => x === 'live'), 'còn Replay thì mọi track vẫn live');
  assert.ok(rel.bytes > 500, 'vẫn ghi được sau khi một nơi nhả'); assert.ok(rel.end.length === 2 && rel.end.every(x => x === 'ended'), 'nhả nơi cuối thì tắt hết: ' + rel.end);
  assert.equal(rel.active, false); assert.deepEqual(rel.owners, []);
  console.log('21R.1 Chromium: nhả dần, nhả cuối thì tắt hết track');

  // 4) sự kiện 'ended' thật của track hình (đóng cửa sổ TV): mọi owner được báo, luồng bỏ, xin lại mở mới
  const lostR = await page.evaluate(async () => {
    const got = [];
    await window.__src.acquire('record', { onLost: w => got.push('record:' + w) }); await window.__src.acquire('live', { onLost: w => got.push('live:' + w) });
    const s = window.__src.stream(); s.getVideoTracks()[0].dispatchEvent(new Event('ended'));
    const after = { got: got.slice(), active: window.__src.active(), owners: window.__src.owners(), tracks: s.getTracks().map(t => t.readyState) };
    const again = await window.__src.acquire('record');
    return { after, again: again.ok, fresh: window.__src.stream() !== s, total: window.__streams.length };
  });
  assert.deepEqual(lostR.after.got.sort(), ['live:ended', 'record:ended']); assert.equal(lostR.after.active, false); assert.deepEqual(lostR.after.owners, []);
  assert.ok(lostR.after.tracks.every(x => x === 'ended'), 'track tiếng cũng bị tắt');
  assert.equal(lostR.again, true); assert.equal(lostR.fresh, true); assert.equal(lostR.total, 3, 'tổng cộng đã mở 3 luồng');
  console.log('21R.1 Chromium: track ended -> báo mọi owner, bỏ luồng, xin lại mở luồng mới');

  // 5) mặc định của bảng điều khiển: getCaptureSource() dùng ytp.call + navigator.mediaDevices.getDisplayMedia, và chỉ tạo một bản
  const def = await page.evaluate(async () => {
    window.__src.release('record');
    const g1 = window.getCaptureSource(), g2 = window.getCaptureSource();
    let used = 0;   // about:blank không phải secure context nên không có navigator.mediaDevices (trong app thật là http://127.0.0.1): gắn giả
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getDisplayMedia: async (c) => { used++; return window.__gdm(c); } } });
    const r = await g1.acquire('live'); g1.release('live');
    return { same: g1 === g2, ok: r.ok, used, hasFail: typeof window.captureFailText === 'function' };
  });
  assert.deepEqual(def, { same: true, ok: true, used: 1, hasFail: true });
  console.log('21R.1 Chromium: getCaptureSource() dùng ytp.call + mediaDevices, một bản duy nhất');

  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join('; '));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });

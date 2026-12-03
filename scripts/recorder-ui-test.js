'use strict';
// GĐ21G.2 — renderer/recorder.js trong Chromium thật: MediaRecorder thật ghi luồng thật (canvas + WebAudio thay cho cửa sổ TV + tiếng loa),
// từng mảnh ~1 giây đi qua cầu giả `ytp.call` vào bộ ghi file THẬT của main (main/recorder.js) trên đĩa; rồi mở lại file đã ghi bằng <video>.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { chromium } = require('playwright');
const M = require('../main/recorder');

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-recui-')), dir = path.join(tmp, 'Youtube Player');
  const sink = M.createRecorderSink({ dir: () => dir, mkdir: d => fs.promises.mkdir(d, { recursive: true }), createWriteStream: f => fs.createWriteStream(f, { flags: 'wx' }), unlink: f => fs.promises.unlink(f), join: path.join });
  const sizes = [];
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.setContent('<!doctype html><html><body style="margin:0;background:#222"><canvas id="cv" width="320" height="180"></canvas><video id="pv" muted></video></body></html>');
  await page.addScriptTag({ path: path.join(__dirname, '..', 'renderer', 'capture.js') });
  await page.addScriptTag({ path: path.join(__dirname, '..', 'renderer', 'recorder.js') });

  // cầu: ArrayBuffer đi qua exposeFunction dưới dạng base64, phía node đổi lại Buffer rồi đưa cho bộ ghi file thật
  await page.exposeFunction('__bridge', async (m, a) => {
    if (m === 'captureOpen') return { ok: true };
    if (m === 'captureState') return { armed: false, lastWhy: '' };
    if (m === 'recStart') return sink.start(a[0]);
    if (m === 'recChunk') { const b = Buffer.from(a[1], 'base64'); sizes.push(b.length); return sink.chunk(a[0], b); }
    if (m === 'recStop') return sink.stop(a[0]);
    return null;
  });
  await page.evaluate(() => {
    const b64 = ab => { let s = ''; const u = new Uint8Array(ab); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
    const cv = document.getElementById('cv'), x = cv.getContext('2d'); let n = 0;
    setInterval(() => { x.fillStyle = 'hsl(' + ((n++ * 25) % 360) + ',80%,45%)'; x.fillRect(0, 0, 320, 180); x.fillStyle = '#fff'; x.fillText(String(n), 10, 20); }, 40);
    window.__stops = [];
    window.__gdm = async () => {
      const s = cv.captureStream(30), ac = new AudioContext(), osc = ac.createOscillator(), dst = ac.createMediaStreamDestination(); osc.connect(dst); osc.start();
      dst.stream.getAudioTracks().forEach(t => s.addTrack(t)); window.__lastStream = s; return s;
    };
    window.__call = (m, a) => window.__bridge(m, m === 'recChunk' ? [a[0], b64(a[1])] : a);
    window.__src = createCaptureSource({ call: window.__call, getDisplayMedia: () => window.__gdm() });
    window.__rec = createRecorder({ source: window.__src, call: window.__call, MediaRecorder: window.MediaRecorder, onStop: i => window.__stops.push(i) });
    // mở file đã ghi (base64 từ node) bằng <video>: có hình thật không
    window.__probe = (b64s) => new Promise(res => {
      const bin = atob(b64s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const v = document.getElementById('pv'); v.onloadedmetadata = () => res({ w: v.videoWidth, h: v.videoHeight }); v.onerror = () => res({ error: true });
      v.src = URL.createObjectURL(new Blob([u], { type: window.__mime })); setTimeout(() => res({ timeout: true }), 8000);
    });
  });

  // 1) ghi ~3,5 giây rồi dừng: nhiều mảnh nhỏ (không phải một cục cuối), file hợp lệ, mở lại được
  const s = await page.evaluate(() => window.__rec.start({ bps: 2000000 }).then(r => { window.__mime = r.mime; return r; }));
  assert.equal(s.ok, true, JSON.stringify(s)); assert.equal(s.audio, true); assert.ok(s.file.startsWith(dir));
  await page.waitForTimeout(3500);
  const mid = await page.evaluate(() => window.__rec.state()); assert.equal(mid.running, true); assert.ok(mid.bytes > 0, 'đang ghi đã có byte vào file: ' + mid.bytes); assert.ok(fs.statSync(s.file).size > 0, 'file đã lớn dần trên đĩa trong lúc ghi');
  const d = await page.evaluate(() => window.__rec.stop());
  assert.equal(d.ok, true); assert.equal(d.why, 'user'); assert.equal(d.removed, false); assert.ok(d.bytes > 5000, 'có dữ liệu: ' + d.bytes);
  assert.equal(fs.statSync(s.file).size, d.bytes, 'dung lượng file = tổng các mảnh đã gửi');
  assert.ok(sizes.length >= 3, 'ghi ~3,5 giây phải có ít nhất 3 mảnh, thực tế ' + sizes.length); assert.ok(Math.max(...sizes) < d.bytes, 'không gửi cả video một cục');
  const head = fs.readFileSync(s.file).subarray(0, 12);
  if (s.ext === 'mp4') assert.equal(head.subarray(4, 8).toString('latin1'), 'ftyp', 'MP4 hợp lệ'); else assert.deepEqual(Array.from(head.subarray(0, 4)), [0x1a, 0x45, 0xdf, 0xa3], 'WebM hợp lệ');
  const pr = await page.evaluate(b => window.__probe(b), fs.readFileSync(s.file).toString('base64'));
  assert.ok(pr.w === 320 && pr.h === 180, 'mở lại file ghi được bằng <video> (320×180): ' + JSON.stringify(pr));
  assert.equal(await page.evaluate(() => window.__src.active()), false, 'dừng xong thì tắt luồng'); assert.equal(await page.evaluate(() => window.__lastStream.getVideoTracks()[0].readyState), 'ended');
  assert.equal(await page.evaluate(() => window.__stops.length), 1);
  console.log('21G.2 Chromium: ghi 3,5 giây —', sizes.length, 'mảnh, tối đa', Math.max(...sizes), 'byte, file', d.bytes, 'byte (' + s.ext + '), mở lại được:', pr.w + '×' + pr.h);

  // 2) mất luồng giữa chừng (đóng màn LED): bản ghi tự chốt, file vẫn mở lại được
  sizes.length = 0;
  const s2 = await page.evaluate(() => window.__rec.start().then(r => { window.__mime = r.mime; return r; })); assert.equal(s2.ok, true); assert.notEqual(s2.file, s.file, 'file mới, không đè file cũ');
  await page.waitForTimeout(2300);
  await page.evaluate(() => { const t = window.__lastStream.getVideoTracks()[0]; t.stop(); t.dispatchEvent(new Event('ended')); });   // nguồn mất: stop() thật không bắn 'ended' nên bắn tay như cửa sổ TV đóng
  await page.waitForFunction(() => window.__stops.length === 2, null, { timeout: 8000 });
  const st = await page.evaluate(() => ({ i: window.__stops[1], run: window.__rec.state().running }));
  assert.equal(st.i.why, 'lost'); assert.equal(st.run, false); assert.ok(st.i.bytes > 0); assert.equal(fs.statSync(s2.file).size, st.i.bytes); assert.equal(sink.state().active, false);
  const pr2 = await page.evaluate(b => window.__probe(b), fs.readFileSync(s2.file).toString('base64')); assert.ok(pr2.w === 320, 'file sau khi mất luồng vẫn mở được: ' + JSON.stringify(pr2));
  console.log('21G.2 Chromium: mất luồng giữa chừng → báo lost, file giữ phần đã ghi, mở lại được');

  // 3) ghi lại được ngay sau đó
  const s3 = await page.evaluate(() => window.__rec.start()); assert.equal(s3.ok, true); await page.waitForTimeout(1500); const d3 = await page.evaluate(() => window.__rec.stop()); assert.equal(d3.ok, true); assert.ok(d3.bytes > 0);
  assert.equal(fs.readdirSync(dir).length, 3, 'ba bản ghi, ba file');
  assert.deepEqual(errors, [], 'không có lỗi trang: ' + errors.join(' | '));
  await browser.close(); fs.rmSync(tmp, { recursive: true, force: true });
  console.log('recorder-ui-test: ĐẠT');
})().catch(e => { console.error(e); process.exit(1); });

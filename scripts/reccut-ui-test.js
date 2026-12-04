'use strict';
// GĐ21G.3 — TỰ CẮT FILE trong Chromium thật ("1 phút" rút còn 2,5 giây): renderer/recorder.js: MediaRecorder thật ghi luồng thật (canvas + WebAudio thay cho cửa sổ TV + tiếng loa),
// từng mảnh ~1 giây đi qua cầu giả `ytp.call` vào bộ ghi file THẬT của main (main/recorder.js) trên đĩa; rồi mở lại file đã ghi bằng <video>.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { chromium } = require('playwright');
const M = require('../main/recorder');

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-reccutui-')), dir = path.join(tmp, 'Youtube Player');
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
    if (m === 'getRec') return { bps: 2000000, rec: { mbps: 2, cutMin: 1, dir: '' } };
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
    window.__stops = []; window.__cuts = [];
    window.__gdm = async () => {
      const s = cv.captureStream(30), ac = new AudioContext(), osc = ac.createOscillator(), dst = ac.createMediaStreamDestination(); osc.connect(dst); osc.start();
      dst.stream.getAudioTracks().forEach(t => s.addTrack(t)); window.__lastStream = s; return s;
    };
    window.__call = (m, a) => window.__bridge(m, m === 'recChunk' ? [a[0], b64(a[1])] : a);
    window.__src = createCaptureSource({ call: window.__call, getDisplayMedia: () => window.__gdm() });
    window.__rec = createRecorder({ source: window.__src, call: window.__call, MediaRecorder: window.MediaRecorder, minuteMs: 2500, onStop: i => window.__stops.push(i), onCut: i => window.__cuts.push(i) });
    // mở file đã ghi (base64 từ node) bằng <video>: có hình thật không
    window.__probe = (b64s) => new Promise(res => {
      const bin = atob(b64s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const v = document.getElementById('pv'); v.onloadedmetadata = () => res({ w: v.videoWidth, h: v.videoHeight }); v.onerror = () => res({ error: true });
      v.src = URL.createObjectURL(new Blob([u], { type: window.__mime })); setTimeout(() => res({ timeout: true }), 8000);
    });
  });

  // ghi ~8 giây với cài đặt đọc từ main (cutMin 1 = 2,5 giây) → nhiều file, MỖI file tự đủ và mở lại được
  const s = await page.evaluate(() => window.__rec.startConfigured().then(r => { window.__mime = r.mime; return r; }));
  assert.equal(s.ok, true, JSON.stringify(s)); assert.equal(s.cutMin, 1); assert.equal(s.bps, 2000000);
  await page.waitForTimeout(8200);
  const mid = await page.evaluate(() => window.__rec.state()); assert.equal(mid.running, true); assert.ok(mid.segs >= 3, 'đã cắt ít nhất 2 lần: segs=' + mid.segs); assert.ok(mid.total > mid.bytes, 'total tính cả các file đã đóng');
  const d = await page.evaluate(() => window.__rec.stop());
  assert.equal(d.ok, true); assert.equal(d.why, 'user'); assert.ok(d.parts.length >= 3, 'số file: ' + d.parts.length);
  const onDisk = fs.readdirSync(dir); assert.equal(onDisk.length, d.parts.length, 'đúng số file trên đĩa, không file rỗng thừa');
  let sum = 0;
  for (const p of d.parts) {
    const size = fs.statSync(p.file).size; assert.equal(size, p.bytes, 'dung lượng khớp: ' + path.basename(p.file)); assert.ok(size > 2000, 'có dữ liệu: ' + size); sum += size;
    const head = fs.readFileSync(p.file).subarray(0, 12);
    if (s.ext === 'mp4') assert.equal(head.subarray(4, 8).toString('latin1'), 'ftyp', 'MP4 hợp lệ: ' + path.basename(p.file)); else assert.deepEqual(Array.from(head.subarray(0, 4)), [0x1a, 0x45, 0xdf, 0xa3], 'WebM hợp lệ');
    const pr = await page.evaluate(b => window.__probe(b), fs.readFileSync(p.file).toString('base64'));
    assert.ok(pr.w === 320 && pr.h === 180, 'mở lại được từng file (320×180): ' + path.basename(p.file) + ' ' + JSON.stringify(pr));
  }
  assert.equal(d.total, sum); assert.equal(await page.evaluate(() => window.__src.active()), false, 'dừng xong thì tắt luồng'); assert.equal(await page.evaluate(() => window.__lastStream.getVideoTracks()[0].readyState), 'ended');
  assert.equal(await page.evaluate(() => window.__stops.length), 1, 'một onStop cho cả phiên'); assert.equal(sink.state().active, false);
  const cuts = await page.evaluate(() => window.__cuts); assert.ok(cuts.length >= 2); assert.deepEqual(cuts.map(c => c.index), cuts.map((_, i) => i + 2)); for (let i = 0; i < cuts.length; i++) { assert.equal(cuts[i].file, d.parts[i].file); assert.equal(cuts[i].next, d.parts[i + 1] ? d.parts[i + 1].file : cuts[i].next); }
  console.log('21G.3 Chromium: ghi ~8 giây, tự cắt thành', d.parts.length, 'file (' + s.ext + '), tổng', d.total, 'byte, mỗi file mở lại được 320×180');

  assert.deepEqual(errors, [], 'không có lỗi trang: ' + errors.join(' | '));
  await browser.close(); fs.rmSync(tmp, { recursive: true, force: true });
  console.log('reccut-ui-test: ĐẠT');
})().catch(e => { console.error(e); process.exit(1); });

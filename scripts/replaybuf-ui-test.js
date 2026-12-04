'use strict';
// GĐ21R.2 — renderer/replaybuf.js trong Chromium thật: MediaRecorder thật ghi luồng thật (canvas + WebAudio thay cho cửa sổ TV + tiếng loa),
// nguồn capture THẬT (renderer/capture.js). Kiểm: mỗi đoạn 2 giây tự phát được MỘT MÌNH (đúng lý do chọn \"mỗi đoạn một recorder\"), vòng giữ đúng số đoạn,
// chọn \"N giây vừa qua\" và từ mốc, mốc quá cũ bị từ chối, tắt thì giải phóng và tắt luồng, mất luồng thì sạch.
const assert = require('assert');
const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.setContent('<!doctype html><html><body style="margin:0;background:#222"><canvas id="cv" width="320" height="180"></canvas><video id="pv" muted></video></body></html>');
  for (const f of ['capture.js', 'recorder.js', 'replaybuf.js']) await page.addScriptTag({ path: path.join(__dirname, '..', 'renderer', f) });
  await page.evaluate(() => {
    const cv = document.getElementById('cv'), x = cv.getContext('2d'); let n = 0;
    setInterval(() => { x.fillStyle = 'hsl(' + ((n++ * 25) % 360) + ',80%,45%)'; x.fillRect(0, 0, 320, 180); x.fillStyle = '#fff'; x.fillText(String(n), 10, 20); }, 40);
    window.__stops = []; window.__gdm = 0;
    window.__src = createCaptureSource({
      call: async m => (m === 'captureOpen' ? { ok: true } : { armed: false, lastWhy: '' }),
      getDisplayMedia: async () => { window.__gdm++; const s = cv.captureStream(30), ac = new AudioContext(), osc = ac.createOscillator(), dst = ac.createMediaStreamDestination(); osc.connect(dst); osc.start(); dst.stream.getAudioTracks().forEach(t => s.addTrack(t)); window.__lastStream = s; return s; }
    });
    window.__rb = createReplayBuffer({ source: window.__src, MediaRecorder: window.MediaRecorder, Blob: window.Blob, onStop: i => window.__stops.push(i) });
    window.__blobs = [];
    // mở MỘT đoạn (Blob giữ trong trang) bằng <video> riêng: phát được một mình không?
    window.__probe = (i) => new Promise(res => {
      const b = window.__blobs[i], v = document.createElement('video'); v.muted = true; document.body.appendChild(v);
      v.onloadedmetadata = () => res({ w: v.videoWidth, h: v.videoHeight, type: b.type, size: b.size }); v.onerror = () => res({ error: true });
      v.src = URL.createObjectURL(b); setTimeout(() => res({ timeout: true }), 8000);
    });
  });

  // 1) bật bộ đệm 10 giây; chạy ~9,3 giây → 4 đoạn xong (mỗi 2 giây), đoạn thứ 5 đang chạy
  const s = await page.evaluate(() => window.__rb.start({ bufSec: 10, bps: 2000000 }));
  assert.equal(s.ok, true, JSON.stringify(s)); assert.equal(s.audio, true); assert.equal(s.segMs, 2000); assert.equal(await page.evaluate(() => window.__gdm), 1);
  await page.waitForTimeout(3000);
  let st = await page.evaluate(() => window.__rb.state()); assert.equal(st.running, true); assert.equal(st.segs, 1, 'sau ~3 giây có 1 đoạn xong'); assert.ok(st.bytes > 1000, 'đoạn có dữ liệu thật: ' + st.bytes);
  await page.waitForTimeout(6300);
  st = await page.evaluate(() => window.__rb.state()); assert.equal(st.segs, 4, 'sau ~9,3 giây có 4 đoạn xong: ' + JSON.stringify(st)); assert.ok(st.sec >= 7 && st.sec <= 9, 'tổng ~8 giây: ' + st.sec);
  console.log('21R.2 Chromium: chạy ~9,3 giây —', st.segs, 'đoạn,', st.sec, 'giây,', st.bytes, 'byte (' + s.ext + ')');

  // 2) mỗi đoạn phát được MỘT MÌNH (đây là lý do chọn mỗi đoạn một recorder): lấy cả 4 đoạn, mở từng cái bằng <video> riêng
  const picked = await page.evaluate(() => { const r = window.__rb.select({ lastSec: 60 }); window.__blobs = r.blobs; return { ok: r.ok, n: r.blobs.length, segs: r.segs, ms: r.ms }; });
  assert.equal(picked.ok, true); assert.equal(picked.n, 4);
  for (let i = 1; i < 4; i++) assert.ok(picked.segs[i].t0 > picked.segs[i - 1].t0, 'đúng thứ tự thời gian');
  for (const g of picked.segs) assert.ok(g.ms >= 1500 && g.ms <= 2600, 'mỗi đoạn ~2 giây: ' + g.ms);
  for (let i = 0; i < 4; i++) {
    const pr = await page.evaluate(k => window.__probe(k), i);
    assert.ok(pr.w === 320 && pr.h === 180, 'đoạn ' + i + ' tự phát được một mình (320×180): ' + JSON.stringify(pr));
    assert.ok(/^video\/(mp4|webm)/.test(pr.type), 'đoạn mang đúng loại: ' + pr.type);
  }
  console.log('21R.2 Chromium: cả 4 đoạn đều tự phát được MỘT MÌNH (320×180)');

  // 3) vòng: chạy tiếp ~4,5 giây → vẫn đúng 5 đoạn tối đa (bufSec 10 / 2 giây), đoạn cũ nhất bị bỏ
  const old0 = picked.segs[0].t0; await page.waitForTimeout(4500);
  st = await page.evaluate(() => window.__rb.state()); assert.equal(st.maxSegs, 5); assert.ok(st.segs <= 5 && st.segs >= 4, 'không vượt 5 đoạn: ' + st.segs); assert.ok(st.ms <= 10100, 'không vượt 10 giây: ' + st.ms);
  assert.ok(st.oldestAt > old0, 'đoạn cũ nhất đã bị bỏ, vòng đã quay');
  // mốc cũ (trước đoạn cũ nhất hiện giờ) bị từ chối; mốc trong bộ đệm thì chọn được
  const rej = await page.evaluate(t => window.__rb.select({ fromTs: t }), old0); assert.equal(rej.ok, false); assert.equal(rej.why, 'old'); assert.equal(rej.text, 'Điểm đánh dấu đã quá cũ.');
  const ok5 = await page.evaluate(() => { const r = window.__rb.select({ lastSec: 5 }); return { ok: r.ok, n: r.blobs.length, ms: r.ms }; }); assert.equal(ok5.ok, true); assert.equal(ok5.n, 3, '5 giây vừa qua → 3 đoạn'); assert.ok(ok5.ms >= 5000);
  const okM = await page.evaluate(() => { const o = window.__rb.state().oldestAt; const r = window.__rb.select({ fromTs: o + 1 }); return { ok: r.ok, n: r.ok ? r.blobs.length : 0 }; }); assert.equal(okM.ok, true);
  console.log('21R.2 Chromium: vòng giữ tối đa', st.segs, 'đoạn / ≤ 10 giây; mốc cũ bị từ chối; 5 giây vừa qua = 3 đoạn');

  // 4) tắt: giải phóng ngay, tắt luồng (người cuối nhả), không còn đoạn nào; bật lại bắt đầu từ trống
  const sp = await page.evaluate(() => window.__rb.stop().then(r => ({ r, st: window.__rb.state(), src: window.__src.active(), track: window.__lastStream.getVideoTracks()[0].readyState, owners: window.__src.owners() })));
  assert.equal(sp.r.ok, true); assert.ok(sp.r.segs >= 4 && sp.r.bytes > 0); assert.equal(sp.st.running, false); assert.equal(sp.st.segs, 0); assert.equal(sp.src, false); assert.equal(sp.track, 'ended'); assert.deepEqual(sp.owners, []);
  assert.equal(await page.evaluate(() => window.__stops.length), 1); assert.equal(await page.evaluate(() => window.__stops[0].why), 'user');
  const again = await page.evaluate(() => window.__rb.start({ bufSec: 10 })); assert.equal(again.ok, true); assert.equal(await page.evaluate(() => window.__rb.state().segs), 0);
  console.log('21R.2 Chromium: tắt → giải phóng', sp.r.segs, 'đoạn /', sp.r.bytes, 'byte, luồng tắt; bật lại bắt đầu từ trống');

  // 5) mất luồng giữa chừng (đóng màn LED): bộ đệm sạch, báo lost
  await page.waitForTimeout(2600);
  assert.ok(await page.evaluate(() => window.__rb.state().segs) >= 1);
  await page.evaluate(() => { const t = window.__lastStream.getVideoTracks()[0]; t.stop(); t.dispatchEvent(new Event('ended')); });
  await page.waitForFunction(() => window.__stops.length === 2, null, { timeout: 8000 });
  const lost = await page.evaluate(() => ({ i: window.__stops[1], st: window.__rb.state() })); assert.equal(lost.i.why, 'lost'); assert.equal(lost.st.running, false); assert.equal(lost.st.segs, 0);
  console.log('21R.2 Chromium: mất luồng → báo lost, bộ đệm sạch');

  assert.deepEqual(errors, [], 'không có lỗi trang: ' + errors.join(' | '));
  await browser.close();
  console.log('replaybuf-ui-test: ĐẠT');
})().catch(e => { console.error(e); process.exit(1); });

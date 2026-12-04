'use strict';
// GĐ21P.3 — renderer/livestream.js trong Chromium thật: MediaRecorder WebM THẬT (canvas + WebAudio thay cho cửa sổ TV + tiếng loa) → từng mảnh qua cầu giả `ytp.call`
// → bộ phát THẬT của main (main/livesink.js) → ffmpeg THẬT; đích RTMP được thay bằng file MP4 cục bộ (không có mạng ra YouTube). Rồi mở file ra kiểm tra bằng ffprobe.
// Kịch bản 2: giết ffmpeg giữa chừng → bộ phát nối lại (gen 2) → bảng điều khiển tạo MediaRecorder mới → ffmpeg mới nhận được đầu WebM mới và ra file hợp lệ.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert'), cp = require('child_process');
const { chromium } = require('playwright');
const Sink = require('../main/livesink'), Cmd = require('../main/livecmd');

const have = cp.spawnSync('ffmpeg', ['-version']).status === 0;
if (!have) { console.log('21P.3 (bỏ qua test giao diện ffmpeg thật: máy này không có ffmpeg)'); process.exit(0); }

const probe = f => { const r = cp.spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,codec_type,width,height:format=duration', '-of', 'json', f], { encoding: 'utf8' }); return JSON.parse(r.stdout || '{}'); };

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-live-ui-')), out = path.join(tmp, 'live.mp4'), KEY = 'abcd-1234-efgh-5678-zzzz';
  const procs = [], ends = [];
  const sink = Sink.createLiveSink({
    prepare: async o => ({ ok: true, file: 'ffmpeg', args: Cmd.encodeArgs({ kbps: 1500, fps: 25, audio: o.audio }).concat(['-y', '-movflags', 'frag_keyframe+empty_moov', '-f', 'mp4', out]), shown: 'ffmpeg … ' + out }),
    spawn: (file, args) => { const p = cp.spawn(file, args, { stdio: ['pipe', 'ignore', 'pipe'] }); procs.push(p); return p; },
    kill: p => { try { p.kill('SIGKILL'); } catch (e) { /* bỏ qua */ } },
    redact: t => String(t).split(KEY).join('***'), onEnd: i => ends.push(i), backoffMs: [400, 800, 1500], idleMs: 20000, stopWaitMs: 6000
  });
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.setContent('<!doctype html><html><body style="margin:0;background:#222"><canvas id="cv" width="640" height="360"></canvas></body></html>');
  await page.addScriptTag({ path: path.join(__dirname, '..', 'renderer', 'capture.js') });
  await page.addScriptTag({ path: path.join(__dirname, '..', 'renderer', 'livestream.js') });
  await page.exposeFunction('__bridge', async (m, a) => {
    if (m === 'captureOpen') return { ok: true };
    if (m === 'captureState') return { armed: false, lastWhy: '' };
    if (m === 'getLive') return { kbps: 1500 };
    if (m === 'liveStart') return sink.start(a[0]);
    if (m === 'liveChunk') return sink.chunk(a[0], a[1], Buffer.from(a[2], 'base64'));
    if (m === 'liveStop') return sink.stop(a[0], a[1]);
    return null;
  });
  await page.evaluate(() => {
    const b64 = ab => { let s = ''; const u = new Uint8Array(ab); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
    const cv = document.getElementById('cv'), x = cv.getContext('2d'); let n = 0;
    setInterval(() => { x.fillStyle = 'hsl(' + ((n++ * 13) % 360) + ',80%,45%)'; x.fillRect(0, 0, 640, 360); x.fillStyle = '#fff'; x.font = '40px sans-serif'; x.fillText(String(n), 20, 60); }, 33);
    window.__ends = []; window.__chunks = [];
    window.__gdm = async () => { const s = cv.captureStream(25), ac = new AudioContext(), osc = ac.createOscillator(), dst = ac.createMediaStreamDestination(); osc.connect(dst); osc.start(); dst.stream.getAudioTracks().forEach(t => s.addTrack(t)); return s; };
    window.__call = (m, a) => { if (m === 'liveChunk') window.__chunks.push(a[1]); return window.__bridge(m, m === 'liveChunk' ? [a[0], a[1], b64(a[2])] : a); };
    window.__src = createCaptureSource({ call: window.__call, getDisplayMedia: () => window.__gdm() });
    window.__ls = createLiveStreamer({ source: window.__src, call: window.__call, MediaRecorder: window.MediaRecorder, onEnd: i => window.__ends.push(i) });
  });
  const waitFor = async (f, ms, what) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return; await new Promise(r => setTimeout(r, 100)); } throw new Error('quá hạn: ' + what); };

  // ---- 1) phát ~5 giây rồi dừng ----
  const s = await page.evaluate(() => window.__ls.start()); assert.equal(s.ok, true, JSON.stringify(s)); assert.equal(s.audio, true);
  await waitFor(() => sink.state().status === 'live', 15000, 'ffmpeg lên sóng (frame > 0)');
  await page.waitForTimeout(4000);
  const mid = sink.state(); assert.equal(mid.status, 'live'); assert.ok(mid.stats.frame > 20, 'ffmpeg đang mã hoá: ' + mid.stats.frame + ' khung'); assert.ok(mid.stats.speed > 0.5, 'tốc độ mã hoá: ' + mid.stats.speed); assert.ok(mid.bytesIn > 20000); assert.equal(mid.gen, 1);
  const lm = await page.evaluate(() => window.__ls.state()); assert.equal(lm.running, true); assert.ok(lm.sent > 20000);
  const d = await page.evaluate(() => window.__ls.stop()); assert.deepEqual([d.ok, d.why], [true, 'user']);
  await waitFor(() => procs[0].exitCode !== null, 8000, 'ffmpeg tự thoát khi đóng stdin'); assert.equal(procs[0].exitCode, 0, 'ffmpeg kết thúc sạch (mã 0) khi đóng stdin'); assert.equal(procs[0].killed, false);
  let pr = probe(out), v = pr.streams.find(x => x.codec_name === 'h264'), a = pr.streams.find(x => x.codec_name === 'aac');
  assert.ok(v && a, 'file có H.264 + AAC: ' + JSON.stringify(pr.streams)); assert.equal(v.width, 640); assert.equal(v.height, 360); assert.ok(Number(pr.format.duration) >= 3, 'thời lượng ≥ 3 giây: ' + pr.format.duration);
  assert.equal(ends.length, 1); assert.equal(ends[0].why, 'user'); assert.equal(await page.evaluate(() => window.__ends.length), 1); assert.equal(sink.state().active, false);
  console.log('21P.3 Chromium + ffmpeg thật: MediaRecorder WebM → bộ phát → ffmpeg: lên sóng, ' + mid.stats.frame + ' khung, speed ' + mid.stats.speed + ', Dừng thì ffmpeg thoát sạch (mã 0), file H.264 + AAC ' + Number(pr.format.duration).toFixed(1) + ' giây: đạt');

  // ---- 2) giết ffmpeg giữa chừng: nối lại, MediaRecorder mới, ffmpeg mới đọc được ----
  fs.rmSync(out, { force: true }); procs.length = 0; ends.length = 0; await page.evaluate(() => { window.__ends.length = 0; window.__chunks.length = 0; });
  const s2 = await page.evaluate(() => window.__ls.start()); assert.equal(s2.ok, true);
  await waitFor(() => sink.state().status === 'live', 15000, 'lên sóng lần 1'); await page.waitForTimeout(1500);
  procs[0].kill('SIGKILL');                                                  // mô phỏng rớt mạng / ffmpeg chết
  await waitFor(() => sink.state().status === 'retrying' || sink.state().gen === 2, 5000, 'chuyển sang retrying'); assert.equal(sink.state().active, true); assert.equal(ends.length, 0, 'chưa kết thúc buổi phát');
  await waitFor(() => procs.length === 2, 5000, 'chạy lại ffmpeg');
  await waitFor(async () => (await page.evaluate(() => window.__ls.state().gen)) === 2, 8000, 'bảng điều khiển thấy gen 2 và tạo MediaRecorder mới');
  await waitFor(() => sink.state().status === 'live' && sink.state().gen === 2, 20000, 'lên sóng lần 2 với ffmpeg mới (đã nhận đầu WebM mới)');
  const gens = await page.evaluate(() => window.__chunks); assert.ok(gens.includes(1) && gens.includes(2) && gens[gens.length - 1] === 2, 'mảnh gửi kèm gen 1 rồi gen 2: ' + JSON.stringify(Array.from(new Set(gens))));
  await page.waitForTimeout(2500);
  const d2 = await page.evaluate(() => window.__ls.stop()); assert.equal(d2.ok, true);
  await waitFor(() => procs[1].exitCode !== null, 8000, 'ffmpeg 2 thoát'); assert.equal(procs[1].exitCode, 0);
  pr = probe(out); v = pr.streams.find(x => x.codec_name === 'h264'); a = pr.streams.find(x => x.codec_name === 'aac'); assert.ok(v && a, 'file của lần nối lại hợp lệ: ' + JSON.stringify(pr.streams)); assert.ok(Number(pr.format.duration) >= 1.5, 'có dữ liệu sau khi nối lại: ' + pr.format.duration);
  assert.equal(ends.length, 1); assert.equal(ends[0].why, 'user'); assert.equal(ends[0].retries, 1);
  console.log('21P.3 Chromium + ffmpeg thật: giết ffmpeg giữa chừng → retrying → chạy lại (gen 2) → MediaRecorder mới → lên sóng lại, file hợp lệ, buổi phát không bị kết thúc: đạt');

  // ---- 3) nguồn mất giữa chừng (đóng màn LED) ----
  fs.rmSync(out, { force: true }); procs.length = 0; ends.length = 0; await page.evaluate(() => { window.__ends.length = 0; });
  const s3 = await page.evaluate(() => window.__ls.start()); assert.equal(s3.ok, true); await waitFor(() => sink.state().status === 'live', 15000, 'lên sóng lần 3');
  await page.evaluate(() => { window.__src.stream().getTracks().forEach(t => { t.stop(); t.dispatchEvent(new Event('ended')); }); });
  await waitFor(async () => (await page.evaluate(() => window.__ends.length)) === 1, 8000, 'báo mất luồng'); const e3 = await page.evaluate(() => window.__ends[0]); assert.equal(e3.why, 'lost');
  await waitFor(() => procs[0].exitCode !== null, 8000, 'ffmpeg đã dừng'); assert.equal(sink.state().active, false); assert.equal(ends[0].why, 'lost');
  console.log('21P.3 Chromium thật: mất luồng (đóng màn LED) thì dừng MediaRecorder + dừng ffmpeg + báo "lost": đạt');

  assert.deepEqual(errors, [], 'không có lỗi trang: ' + errors.join('; '));
  await browser.close(); fs.rmSync(tmp, { recursive: true, force: true });
})().catch(e => { console.error(e); process.exit(1); });

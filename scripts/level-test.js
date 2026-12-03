'use strict';
// GĐ15.3 — Đồng hồ mức tiếng ở trình phát (Chromium thật): captureStream + AnalyserNode, KHÔNG đổi đường ra.
// Đo mức SAU fader (captureStream lấy tiếng trước volume/muted nên player.level() nhân thêm effVol), vòng gửi 'level' chỉ chạy khi được bật.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { chromium } = require('playwright');

function wav(freq, amp, sec) {   // WAV 16-bit mono 44,1 kHz; amp = 0 -> im lặng
  const sr = 44100, n = sr * sec, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(amp * 32767 * Math.sin(2 * Math.PI * freq * i / sr)), 44 + i * 2);
  return b.toString('base64');
}

(async () => {
  // nguồn: main.js nối đúng kênh, chỉ nhận mức từ cửa sổ chủ, chỉ khi đang xem
  const main = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
  assert.ok(/ipcMain\.on\('level'[\s\S]{0,200}levelWatchOn[\s\S]{0,120}tv\.masterId\(\)/.test(main), "main: 'level' chỉ nhận khi đang xem và từ cửa sổ chủ");
  assert.ok(/levelWatch:\s*on\s*=>/.test(main) && /broadcast\('level-watch'/.test(main), 'main: methods.levelWatch + kênh level-watch');
  const pl = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'player.js'), 'utf8');
  const code = pl.replace(/\/\/.*$/gm, '');
  assert.ok(!/createMediaElementSource/.test(code), 'player.js không dùng createMediaElementSource (làm hỏng setSinkId)');
  assert.ok(!/\.destination\b/.test(code), 'bộ phân tích không nối ra loa (destination)');

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lvl-')); fs.writeFileSync(path.join(dir, 'blank.html'), '<!doctype html><div id="vbox" style="position:relative;width:320px;height:180px"></div>');
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('file://' + path.join(dir, 'blank.html'));
  await page.addScriptTag({ path: path.join(__dirname, '..', 'renderer', 'player.js') });
  const tone = wav(440, 0.5, 20), sil = wav(440, 0, 10);
  await page.evaluate(([t, s]) => {
    const url = x => { const bin = atob(x), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return URL.createObjectURL(new Blob([u], { type: 'audio/wav' })); };
    window.__url = { tone: url(t), sil: url(s) }; window.__ev = [];
    window.__p = window.createPlayer(document.getElementById('vbox'), (kind, key) => window.__ev.push(kind + ':' + key));
    window.__load = (name, extra) => window.__p.command(Object.assign({ type: 'load', key: 'k' + Math.random(), mode: 'stream', src: { video: { url: window.__url[name] }, audio: null }, volume: 100, gain: 1, fadeInMs: 0, startMs: 0, paused: false }, extra || {}));
  }, [tone, sil]);
  const sleep = ms => page.waitForTimeout(ms);
  // lần đọc đầu ngay sau khi mở bộ phân tích chưa có mẫu (ra sàn) nên đọc hai lần cách 150 ms; vòng gửi thật chạy 10 lần/giây nên không ảnh hưởng
  const lvl = () => page.evaluate(async () => { const a = window.__p.level(); if (!a) return null; await new Promise(r => setTimeout(r, 150)); return window.__p.level(); });
  const near = (v, want, tol, msg) => assert.ok(Math.abs(v - want) <= tol, msg + ': ' + v + ' ≠ ' + want + '±' + tol);

  // chưa phát gì -> null
  assert.equal(await lvl(), null, 'chưa phát: không đo được');

  // 1) sóng sin biên độ 0,5 ở âm lượng 100%: đỉnh ≈ -6 dBFS, rms ≈ -9 dBFS
  await page.evaluate(() => window.__load('tone')); await sleep(900);
  let l = null; for (let i = 0; i < 10 && !l; i++) { l = await lvl(); if (!l) await sleep(150); }
  assert.ok(l, 'đang phát phải đo được'); near(l.peak, -6.0, 1.2, 'đỉnh 100%'); near(l.rms, -9.0, 1.5, 'rms 100%');
  // 2) mức đo SAU fader: 50% -> thấp hơn ~6 dB; 25% -> ~12 dB
  await page.evaluate(() => window.__p.command({ type: 'volume', v: 50 })); await sleep(300); near((await lvl()).peak, -12.0, 1.5, 'đỉnh 50%');
  await page.evaluate(() => window.__p.command({ type: 'volume', v: 25 })); await sleep(300); near((await lvl()).peak, -18.0, 1.5, 'đỉnh 25%');
  await page.evaluate(() => window.__p.command({ type: 'volume', v: 0 })); await sleep(300); assert.equal((await lvl()).peak, -90, 'âm lượng 0 -> sàn');
  await page.evaluate(() => window.__p.command({ type: 'volume', v: 100 })); await sleep(300); near((await lvl()).peak, -6.0, 1.2, 'về 100%');
  // 3) MC nói / gain: hạ còn 20% -> ~ -20 dB so với gốc
  await page.evaluate(() => window.__p.command({ type: 'gain', target: 0.2, ms: 0 })); await sleep(300); near((await lvl()).peak, -6.0 + 20 * Math.log10(0.2), 1.5, 'gain 0,2');
  await page.evaluate(() => window.__p.command({ type: 'gain', target: 1, ms: 0 })); await sleep(300);
  // 4) tắt tiếng (cửa sổ phụ) -> sàn; bật lại -> có mức
  await page.evaluate(() => window.__p.setMuted(true)); await sleep(300); assert.equal((await lvl()).peak, -90, 'muted -> sàn');
  await page.evaluate(() => window.__p.setMuted(false)); await sleep(300); near((await lvl()).peak, -6.0, 1.2, 'hết muted');
  // 5) tạm dừng -> sàn (analyser không còn tiếng)
  await page.evaluate(() => window.__p.command({ type: 'pause' })); await sleep(400); assert.equal((await lvl()).peak, -90, 'pause -> sàn');
  await page.evaluate(() => window.__p.command({ type: 'resume' })); await sleep(500); near((await lvl()).peak, -6.0, 1.5, 'resume');
  // 6) bài im lặng: mức = sàn (không phải NaN/âm vô cực)
  await page.evaluate(() => window.__load('sil')); await sleep(900);
  let s = null; for (let i = 0; i < 10 && !s; i++) { s = await lvl(); if (!s) await sleep(150); }
  assert.ok(s && s.peak === -90 && s.rms === -90, 'im lặng -> -90: ' + JSON.stringify(s));
  // 7) đổi bài: đồng hồ bám theo bài mới (không kẹt vào luồng cũ)
  await page.evaluate(() => window.__load('tone')); await sleep(900);
  let n = null; for (let i = 0; i < 10 && !(n && n.peak > -20); i++) { await sleep(150); n = await lvl(); }
  assert.ok(n && n.peak > -20, 'bài mới có tiếng, đồng hồ lên lại: ' + JSON.stringify(n));
  // 8) không đổi đường ra: setSinkId vẫn dùng được sau khi đo, sinkId không đổi
  const sink = await page.evaluate(async () => { const v = document.querySelector('#vbox video'); await window.__p.setSink('default'); const before = v.sinkId; window.__p.level(); await new Promise(r => setTimeout(r, 200)); window.__p.level(); const mid = v.sinkId; const ok = await window.__p.setSink('default'); return { before, after: mid, again: v.sinkId, ok, fn: typeof v.setSinkId }; });
  assert.equal(sink.fn, 'function'); assert.equal(sink.after, sink.before, 'đo mức không đổi sinkId'); assert.equal(sink.again, sink.before); assert.ok(sink.ok !== false, 'setSink vẫn dùng được sau khi đo');
  // 9) khung YouTube nhúng (iframe): không đo được -> null
  await page.evaluate(() => window.__p.command({ type: 'load', key: 'ifr', mode: 'iframe', videoId: 'aaaaaaaaaaa', volume: 100, startMs: 0, paused: false })); await sleep(200);
  assert.equal(await lvl(), null, 'iframe -> không đo được');

  // 10) vòng gửi 'level': tắt = im, bật = ~10 lần/giây, tắt lại = dừng và đóng AudioContext
  await page.evaluate(() => window.__load('tone')); await sleep(900);
  const feed = await page.evaluate(async () => {
    const got = []; const f = window.createLevelFeed(window.__p, d => got.push(d));
    await new Promise(r => setTimeout(r, 400)); const idle = got.length;
    f.set(true); f.set(true); await new Promise(r => setTimeout(r, 1000)); const onN = got.length;
    const last = got[got.length - 1]; f.set(false); const n0 = got.length; await new Promise(r => setTimeout(r, 400));
    return { idle, onN, last, stopped: got.length === n0, on: f.on, keys: Object.keys(last).sort().join() };
  });
  assert.equal(feed.idle, 0, 'chưa bật: không gửi gì'); assert.ok(feed.onN >= 8 && feed.onN <= 14, 'bật: ~10 lần/giây, được ' + feed.onN);
  assert.equal(feed.stopped, true, 'tắt: dừng gửi'); assert.equal(feed.on, false); assert.equal(feed.keys, 'ok,peak,rms');
  assert.ok(feed.last.peak <= 0 && feed.last.peak >= -90, 'peak trong khoảng -90..0');
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join('|'));
  await browser.close();
  console.log('15.3 đồng hồ mức (đo sau fader, muted/pause/im lặng = sàn, không đổi sink, iframe = null, vòng gửi bật/tắt, nối main): đạt');
})().catch(e => { console.error(e); process.exit(1); });

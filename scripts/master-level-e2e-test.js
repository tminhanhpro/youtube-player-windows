'use strict';
// GĐ15.5 — Test cả chuỗi Master: popup mở -> levelWatch -> trình phát thật (Chromium) đo tiếng -> kênh 'level' (main giả, chỉ chuyển tiếp khi đang xem) -> đồng hồ trong popup.
// Kiểm: có tiếng thì có mức; im lặng / âm lượng 0 / tạm dừng / tắt tiếng thì về sàn (−∞); đo mức KHÔNG đổi sink (không gọi setSinkId, sinkId giữ nguyên); đóng popup thì dừng đo.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');

function wav(freq, amp, sec) {   // WAV 16-bit mono 44,1 kHz; amp = 0 -> im lặng
  const sr = 44100, n = sr * sec, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(amp * 32767 * Math.sin(2 * Math.PI * freq * i / sr)), 44 + i * 2);
  return b.toString('base64');
}

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const handlers = {}; window.__calls = []; window.__sinkCalls = 0; window.__watch = false; window.__lvlSent = 0;
    window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    // đếm mọi lần gọi setSinkId (đồng hồ mức không được đụng tới đường ra)
    if (HTMLMediaElement.prototype.setSinkId) { const o = HTMLMediaElement.prototype.setSinkId; HTMLMediaElement.prototype.setSinkId = function (...a) { window.__sinkCalls++; return o.apply(this, a); }; }
    window.__push = () => window.__emit('state', { snap: { state: 'PLAYING', nowPlaying: { itemId: 'i0', videoId: 'aaaaaaaaaaa', title: 'T', channel: 'C', thumbnailUrl: '', local: false, durationSec: 200, addedBy: 'u', status: 'PLAYING', source: 'USER' }, positionMs: 1000, durationMs: 200000, karaoke: false, netWait: false, dlVer: 0, queue: [], volume: 100, masterLock: false, duck: false, fading: false },
      info: { ip: '1.1.1.1', port: 8080, qr: null, host: '', remoteConnected: false, who: null, net: { text: 'Wi-Fi', icon: 'wifi' }, cfg: { gridCols: 3, fullscreenSec: 0, qrHidden: false, maxHeight: 720, backend: 'AUTO' } }, ui: {} });
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; },
      // main giả: 'level' chỉ được chuyển tiếp khi đang xem (đúng như ipcMain.on('level') thật)
      send: (ch, d) => { if (ch === 'level' && window.__watch) { window.__lvlSent++; window.__emit('level', { peak: d.peak, rms: d.rms, ok: d.ok === true }); } },
      call: async (m, a) => {
        window.__calls.push([m, a]);
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return 'KARAOKE';
        if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        if (m === 'sfxList' || m === 'dlIds') return [];
        if (m === 'levelWatch') { window.__watch = a[0] === true; window.__emit('level-watch', window.__watch); if (!window.__watch) window.__emit('level', { peak: -90, rms: -90, ok: false }); return window.__watch; }
        return null;
      }
    };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(600);
  await page.evaluate(() => window.__push()); await page.waitForTimeout(100);

  const tone = wav(440, 0.5, 40), sil = wav(440, 0, 40);
  await page.evaluate(([t, s]) => {
    const url = x => { const bin = atob(x), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return URL.createObjectURL(new Blob([u], { type: 'audio/wav' })); };
    window.__url = { tone: url(t), sil: url(s) };
    window.__load = name => window.__emit('player', { type: 'load', key: 'k' + Math.random(), mode: 'stream', src: { video: { url: window.__url[name] }, audio: null }, volume: 100, gain: 1, fadeInMs: 0, startMs: 0, paused: false });
  }, [tone, sil]);
  const txt = id => page.evaluate(i => document.getElementById(i).textContent, id);
  const num = async id => { const t = (await txt(id)).replace('−', '-'); return t === '-∞' ? -Infinity : Number(t); };
  const sink = () => page.evaluate(() => { const v = document.querySelector('#vbox video'); return v ? v.sinkId : null; });
  const sleep = ms => page.waitForTimeout(ms);
  const near = (v, want, tol, msg) => assert.ok(Math.abs(v - want) <= tol, msg + ': ' + v + ' ≠ ' + want + '±' + tol);

  // phát nhạc có tiếng TRƯỚC khi mở popup: chưa ai xem thì không đo, không gửi 'level'
  await page.evaluate(() => window.__load('tone')); await sleep(1200);
  assert.equal(await page.evaluate(() => window.__lvlSent), 0, 'popup đóng: không gửi mức nào');
  const sink0 = await sink(), sc0 = await page.evaluate(() => window.__sinkCalls);

  // mở popup -> đo -> đỉnh ≈ -6 dB (sóng sin biên độ 0,5, âm lượng 100%)
  await page.click('#volRange', { button: 'right' }); await sleep(1500);
  assert.equal(await page.evaluate(() => window.__watch), true, 'main giả đang ở trạng thái xem');
  assert.ok(await page.evaluate(() => window.__lvlSent) >= 8, 'mở popup: mức được gửi ~10 lần/giây');
  near(await num('mpPeak'), -6.0, 1.5, 'PEAK có tiếng');
  assert.ok(await num('mpLive') > -20, 'LIVE theo tiếng đang phát');
  assert.equal(await page.locator('#mpHint').isHidden(), true);
  assert.equal(await page.evaluate(() => window.__sinkCalls), sc0, 'đo mức không gọi setSinkId'); assert.equal(await sink(), sink0, 'sinkId không đổi khi đo');

  // fader trong popup (mock không đổi âm lượng thật) -> dùng lệnh volume của trình phát: 50% thì thấp hơn ~6 dB
  await page.evaluate(() => window.__emit('player', { type: 'volume', v: 50 })); await sleep(2200);
  assert.ok(await num('mpLive') < -9, 'âm lượng 50%: LIVE thấp hơn');   // đỉnh đang đo ≈ -12
  // âm lượng 0 -> im lặng: thanh rơi về sàn (rơi 24 dB/giây nên chờ ~4 giây)
  await page.evaluate(() => window.__emit('player', { type: 'volume', v: 0 })); await sleep(4200);
  assert.equal(await num('mpLive'), -Infinity, 'âm lượng 0: LIVE = −∞');
  await page.evaluate(() => window.__emit('player', { type: 'volume', v: 100 })); await sleep(1200);
  assert.ok(await num('mpLive') > -20, 'âm lượng về 100%: có mức lại');

  // tạm dừng -> sàn; tiếp tục -> có mức
  await page.evaluate(() => window.__emit('player', { type: 'pause' })); await sleep(4200);
  assert.equal(await num('mpLive'), -Infinity, 'tạm dừng: −∞');
  await page.evaluate(() => window.__emit('player', { type: 'resume' })); await sleep(1200);
  assert.ok(await num('mpLive') > -20, 'tiếp tục: có mức');

  // bài im lặng -> −∞ (không phải NaN / số bậy); PEAK nhả sau 1,5 giây
  await page.evaluate(() => window.__load('sil')); await sleep(5600);
  assert.equal(await num('mpLive'), -Infinity, 'bài im lặng: LIVE = −∞'); assert.equal(await num('mpPeak'), -Infinity, 'bài im lặng: PEAK nhả về −∞');
  assert.ok(!(await txt('mpLive')).includes('NaN') && !(await txt('mpPeak')).includes('NaN'), 'không có NaN trên màn hình');
  // đổi sang bài có tiếng: đồng hồ bám theo bài mới
  await page.evaluate(() => window.__load('tone')); await sleep(1500);
  near(await num('mpPeak'), -6.0, 1.5, 'bài mới có tiếng');
  assert.equal(await page.evaluate(() => window.__sinkCalls), sc0, 'cả phiên đo: không một lần gọi setSinkId'); assert.equal(await sink(), sink0, 'sinkId vẫn như cũ');

  // đóng popup -> tắt đo, không gửi thêm mức nào
  await page.keyboard.press('Escape'); await sleep(300);
  assert.equal(await page.evaluate(() => window.__watch), false, 'đóng popup: main giả ngừng xem');
  const sent = await page.evaluate(() => window.__lvlSent); await sleep(800);
  assert.equal(await page.evaluate(() => window.__lvlSent), sent, 'đóng popup: không gửi thêm mức');
  // nhạc vẫn phát bình thường sau khi tắt đo
  assert.equal(await page.evaluate(() => { const v = document.querySelector('#vbox video'); return !!v && !v.paused; }), true, 'nhạc không bị đụng');
  assert.equal(await page.evaluate(() => window.__sinkCalls), sc0, 'tắt đo cũng không gọi setSinkId');

  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join('|'));
  await browser.close();
  console.log('15.5 chuỗi Master (popup → đo → đồng hồ: có tiếng có mức, im lặng/âm lượng 0/tạm dừng = −∞, không đổi sink, đóng popup dừng đo): đạt');
})().catch(e => { console.error(e); process.exit(1); });

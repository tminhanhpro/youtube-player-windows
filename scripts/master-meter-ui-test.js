'use strict';
// GĐ15.4 — đồng hồ mức trong popup Master (Chromium thật, main giả): mở popup thì bật đo, đóng thì tắt; kênh 'level' làm thanh nhúc nhích,
// số LIVE/PEAK đúng, PEAK giữ ~1,5 giây, không đo được thì hiện lời giải thích; popup vẫn nằm gọn trong cửa sổ; KARAOKE không thêm nút.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const handlers = {}; window.__calls = [];
    window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    window.__push = () => window.__emit('state', { snap: { state: 'PLAYING', nowPlaying: { itemId: 'i0', videoId: 'aaaaaaaaaaa', title: 'T', channel: 'C', thumbnailUrl: '', local: false, durationSec: 200, addedBy: 'u', status: 'PLAYING', source: 'USER' }, positionMs: 1000, durationMs: 200000, karaoke: false, netWait: false, dlVer: 0, queue: [], volume: 80, masterLock: false, duck: false, fading: false },
      info: { ip: '1.1.1.1', port: 8080, qr: null, host: '', remoteConnected: false, who: null, net: { text: 'Wi-Fi', icon: 'wifi' }, cfg: { gridCols: 3, fullscreenSec: 0, qrHidden: false, maxHeight: 720, backend: 'AUTO' } }, ui: {} });
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {},
      call: async (m, a) => {
        window.__calls.push([m, a]);
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return 'KARAOKE';
        if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        if (m === 'sfxList' || m === 'dlIds') return [];
        return null;
      }
    };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(600);
  await page.evaluate(() => window.__push()); await page.waitForTimeout(100);
  const calls = m => page.evaluate(n => window.__calls.filter(c => c[0] === n).map(c => c[1]), m);
  const txt = id => page.evaluate(i => document.getElementById(i).textContent, id);
  const open = () => page.evaluate(() => !document.getElementById('masterPop').hidden);
  // số điểm ảnh "sáng" (không phải nền) trong canvas
  const lit = () => page.evaluate(() => {
    const c = document.getElementById('mpMeter'), g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data, k = ((c.height - 3) * c.width + (c.width - 1)) * 4, bg = [d[k], d[k + 1], d[k + 2]];   // điểm góc dưới-phải luôn là nền
    let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 60) n++; return n;
  });
  const emit = d => page.evaluate(x => window.__emit('level', x), d);

  // chưa mở popup: không đo, không vẽ
  assert.equal((await calls('levelWatch')).length, 0, 'chưa mở popup: không bật đo');
  await emit({ peak: -6, rms: -9, ok: true });   // sự kiện lạc khi popup đóng: bỏ qua, không lỗi

  // mở popup -> bật đo (đúng 1 lần)
  await page.click('#volRange', { button: 'right' }); await page.waitForTimeout(200);
  assert.equal(await open(), true);
  assert.deepEqual(await calls('levelWatch'), [[true]], 'mở popup: levelWatch(true) đúng 1 lần');
  assert.equal(await txt('mpLive'), '−∞'); assert.equal(await txt('mpPeak'), '−∞', 'chưa có mức: ở sàn (sự kiện lạc lúc đóng không lọt vào)');
  const box = await page.locator('#masterPop').boundingBox();
  assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= 1920 && box.y + box.height <= 1080, 'popup (đã có đồng hồ) nằm trong cửa sổ: ' + JSON.stringify(box));
  const cb = await page.locator('#mpMeter').boundingBox(), fb = await page.locator('#mpRange').boundingBox();
  assert.ok(cb.height > cb.width * 4, 'đồng hồ là thanh dọc'); assert.ok(Math.abs(cb.height - fb.height) < 6, 'cao bằng fader: ' + cb.height + ' vs ' + fb.height);
  assert.ok(cb.x >= fb.x + fb.width - 2, 'đồng hồ nằm bên phải fader, không đè lên');
  for (const id of ['mpMute', 'mpDim', 'mpFade', 'mpLock']) { const b = await page.locator('#' + id).boundingBox(); assert.ok(b.x >= cb.x + cb.width, id + ' không bị đồng hồ che'); }

  // có mức -> thanh sáng, số đúng
  const before = await lit();
  await emit({ peak: -6, rms: -9, ok: true }); await page.waitForTimeout(60);
  assert.ok((await lit()) > before + 50, 'có mức thì thanh được vẽ');
  assert.equal(await txt('mpPeak'), '−6.0'); const live1 = await txt('mpLive'); assert.ok(/^−(6|7|8)\.\d$/.test(live1), 'LIVE gần -6: ' + live1);
  assert.equal(await page.locator('#mpHint').isHidden(), true, 'đang đo được: không có lời giải thích');
  // PEAK giữ: sau ~0,6 s LIVE đã rơi nhưng PEAK vẫn -6.0
  await page.waitForTimeout(600);
  assert.equal(await txt('mpPeak'), '−6.0', 'PEAK vẫn giữ sau 0,6 s'); assert.notEqual(await txt('mpLive'), live1, 'LIVE đã rơi');
  // quá 1,5 giây thì PEAK nhả
  await page.waitForTimeout(1500);
  assert.notEqual(await txt('mpPeak'), '−6.0', 'quá 1,5 s PEAK đã nhả');
  // đỉnh sát 0 dB: số PEAK báo đỏ
  await emit({ peak: -0.3, rms: -4, ok: true }); await page.waitForTimeout(60);
  assert.ok(await page.evaluate(() => document.getElementById('mpPeak').classList.contains('clip')), 'chạm 0 dB: PEAK đỏ');

  // không đo được (khung YouTube nhúng / chưa phát) trong lúc đang PLAYING -> lời giải thích, thanh về sàn
  await emit({ peak: -90, rms: -90, ok: false }); await page.waitForTimeout(4200);   // thanh rơi 24 dB/giây từ ~0 dB về sàn
  assert.equal(await page.locator('#mpHint').isVisible(), true, 'không đo được: hiện lời giải thích');
  assert.equal(await txt('mpLive'), '−∞');
  // đo lại được thì lời giải thích tắt
  await emit({ peak: -20, rms: -24, ok: true }); await page.waitForTimeout(60);
  assert.equal(await page.locator('#mpHint').isHidden(), true);

  // Fader/nút nhanh vẫn dùng bình thường khi đồng hồ chạy
  await page.click('#mpQuick .mpq[data-v="50"]'); assert.deepEqual((await calls('setVolume')).pop(), [50]);

  // đóng popup -> tắt đo; mở lại -> đồng hồ bắt đầu từ sàn (không kẹt số cũ)
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  assert.equal(await open(), false); assert.deepEqual((await calls('levelWatch')).pop(), [false], 'đóng popup: levelWatch(false)');
  await emit({ peak: -3, rms: -6, ok: true });   // sự kiện trễ sau khi đóng: bỏ qua
  await page.click('#volRange', { button: 'right' }); await page.waitForTimeout(200);
  assert.equal(await txt('mpPeak'), '−∞', 'mở lại: PEAK từ sàn'); assert.equal(await txt('mpLive'), '−∞');
  assert.deepEqual(await calls('levelWatch'), [[true], [false], [true]]);
  // đóng bằng nút ✕ và bấm ra ngoài cũng tắt đo
  await page.click('#mpClose'); await page.waitForTimeout(100); assert.deepEqual((await calls('levelWatch')).pop(), [false]);
  await page.keyboard.press('v'); await page.waitForTimeout(150); assert.deepEqual((await calls('levelWatch')).pop(), [true], 'phím V mở -> bật đo');
  await page.mouse.click(300, 300); await page.waitForTimeout(100); assert.equal(await open(), false); assert.deepEqual((await calls('levelWatch')).pop(), [false], 'bấm ra ngoài: tắt đo');

  // vòng vẽ dừng khi popup đóng (không tốn CPU): không vẽ thêm
  await emit({ peak: -6, rms: -9, ok: true }); const a = await lit(); await page.waitForTimeout(200); assert.equal(await lit(), a, 'popup đóng: không vẽ');

  // KARAOKE: thanh trên và hàng âm lượng không thêm nút
  assert.equal(await page.locator('#volRange ~ button, .volrow > button').count(), 2, 'hàng âm lượng vẫn chỉ 2 nút');
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join('|'));
  await browser.close(); console.log('master-meter-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });

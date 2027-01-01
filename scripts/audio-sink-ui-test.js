'use strict';
// GĐ15.6 — Loa ra trong Chromium thật: (A) mixer.js đổi thiết bị cho mọi <video> (kể cả lớp dựng sau, bỏ qua ảnh); (B) dashboard: mục "Loa ra" ẩn ở KARAOKE,
// hiện ở FULL, liệt kê thiết bị, chọn gọi đúng setAudioSink, báo giới hạn khung YouTube nhúng, 'audio-sink-lost' hiện thông báo.
require('./_them-menu');
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch(), errors = [];

  // ---------- A. mixer.js ----------
  {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.setContent('<!doctype html><html><body style="margin:0"><div id="prog" style="position:fixed;inset:0"></div></body></html>');
    await page.evaluate(() => {
      window.__sink = [];   // [{ tag, id }]
      HTMLMediaElement.prototype.setSinkId = function (id) { window.__sink.push({ tag: this.tagName, id }); return Promise.resolve(); };
    });
    await page.addScriptTag({ path: path.join(__dirname, '..', 'renderer', 'mixer.js') });
    await page.addScriptTag({ path: path.join(__dirname, '..', 'renderer', 'ledout.js') });
    await page.evaluate(async () => {
      // video webm thật tạo ngay trong trang (như mixer-render-test) để lớp video sống đủ lâu
      window.__webm = await new Promise(res => {
        const cv = document.createElement('canvas'); cv.width = 64; cv.height = 36; const x = cv.getContext('2d');
        const rec = new MediaRecorder(cv.captureStream(15), { mimeType: 'video/webm' }), parts = [];
        rec.ondataavailable = e => parts.push(e.data); rec.onstop = () => res(URL.createObjectURL(new Blob(parts, { type: 'video/webm' })));
        rec.start(); let n = 0; const t = setInterval(() => { x.fillStyle = 'hsl(' + (n * 30) + ',90%,50%)'; x.fillRect(0, 0, 64, 36); if (++n > 12) { clearInterval(t); rec.stop(); } }, 60);
      });
      window.mx = createMixer(document.getElementById('prog'), {});
    });
    const take = (id, kind) => page.evaluate(([i, k]) => window.mx.apply({ type: 'take', clip: { id: i, name: i, kind: k, path: 'x', loop: true, audio: false, url: k === 'image' ? 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' : window.__webm }, trans: { type: 'cut', ms: 0 } }), [id, kind]);
    const sinks = () => page.evaluate(() => window.__sink.slice());
    const clear = () => page.evaluate(() => { window.__sink.length = 0; });

    await take('v1', 'video'); await page.waitForTimeout(100);
    assert.equal((await sinks()).length, 0, 'chưa chọn loa: không gọi setSinkId (giữ nguyên hành vi cũ)');
    await page.evaluate(() => window.mx.setSink('devX')); await page.waitForTimeout(50);
    let s = await sinks(); assert.ok(s.length >= 1 && s.every(x => x.tag === 'VIDEO' && x.id === 'devX'), 'video hiện có đổi sang devX: ' + JSON.stringify(s));
    assert.equal(await page.evaluate(() => window.mx.sink()), 'devX');
    await clear(); await take('v2', 'video'); await page.waitForTimeout(100);
    s = await sinks(); assert.ok(s.length >= 1 && s.every(x => x.id === 'devX'), 'video dựng SAU khi chọn loa cũng theo devX: ' + JSON.stringify(s));
    await clear(); await take('i1', 'image'); await page.waitForTimeout(50);
    assert.equal((await sinks()).length, 0, 'ảnh không có tiếng: không đụng setSinkId');
    await clear(); await page.evaluate(() => window.mx.setSink('')); await page.waitForTimeout(50);
    s = await sinks(); assert.ok(s.every(x => x.id === ''), 'setSink("") = về mặc định'); 
    await page.evaluate(() => window.mx.setSink('devY')); await clear(); await page.evaluate(() => { window.mx.setSink(5); window.mx.setSink(null); window.mx.setSink(undefined); });
    assert.equal(await page.evaluate(() => window.mx.sink()), '', 'giá trị lạ -> mặc định, không ném lỗi');
    // setSinkId từ chối (thiết bị hỏng): không ném lỗi chưa bắt
    await page.evaluate(() => { HTMLMediaElement.prototype.setSinkId = function () { return Promise.reject(new Error('NotFound')); }; window.mx.setSink('bad'); });
    await take('v3', 'video'); await page.waitForTimeout(100);
    // trình duyệt không có setSinkId: bỏ qua êm
    await page.evaluate(() => { delete HTMLMediaElement.prototype.setSinkId; window.mx.setSink('devZ'); });
    await take('v4', 'video'); await page.waitForTimeout(100);
    // ledout chuyển tiếp
    const fwd = await page.evaluate(() => {
      const box = document.createElement('div'); document.body.appendChild(box); const calls = [];
      const led = createLedOut({ mixbox: box, role: 'program' }); const orig = led.mixer().setSink; led.mixer().setSink = id => { calls.push(id); return orig(id); };
      led.setSink('dev1'); return { calls, typ: typeof led.setSink };
    });
    assert.equal(fwd.typ, 'function'); assert.deepEqual(fwd.calls, ['dev1'], 'createLedOut.setSink chuyển cho mixer');
    console.log('15.6 mixer/ledout setSink (Chromium): đạt');
    await page.close();
  }

  // ---------- B. dashboard ----------
  {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(() => {
      const handlers = {}; window.__calls = []; window.__mode = 'KARAOKE'; window.__sink = 'default'; window.__backend = 'stream';
      window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
      window.__push = () => window.__emit('state', { snap: { state: 'PLAYING', backend: window.__backend, nowPlaying: { itemId: 'i0', videoId: 'aaaaaaaaaaa', title: 'T', channel: 'C', thumbnailUrl: '', local: false, durationSec: 200, addedBy: 'u', status: 'PLAYING', source: 'USER' }, positionMs: 1000, durationMs: 200000, karaoke: false, netWait: false, dlVer: 0, queue: [], volume: 80, masterLock: false, duck: false, fading: false },
        info: { ip: '1.1.1.1', port: 8080, qr: null, host: '', remoteConnected: false, who: null, net: { text: 'Wi-Fi', icon: 'wifi' }, cfg: { gridCols: 3, fullscreenSec: 0, qrHidden: false, maxHeight: 720, backend: 'AUTO' } }, ui: {} });
      window.__devs = [{ kind: 'audiooutput', deviceId: 'default', label: 'Default' }, { kind: 'audiooutput', deviceId: 'spk', label: 'Speakers (Realtek)' }, { kind: 'audiooutput', deviceId: 'hd', label: 'NVIDIA High Definition Audio (HDMI)' }, { kind: 'audiooutput', deviceId: 'hp', label: '' }, { kind: 'audioinput', deviceId: 'mic', label: 'Mic' }];
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { enumerateDevices: async () => window.__devs, addEventListener() {}, removeEventListener() {},
        getUserMedia: async c => {   // 15.8: giả quyền micro: thành công thì tên thiết bị 'hp' hiện ra; window.__gumErr = tên lỗi để thử từ chối
          (window.__gum = window.__gum || []).push(c);
          if (window.__gumErr) { const e = new Error(window.__gumErr); e.name = window.__gumErr; throw e; }
          window.__devs = window.__devs.map(d => d.deviceId === 'hp' ? { ...d, label: 'Tai nghe Bluetooth' } : d);
          return { getTracks: () => [{ stop() { window.__gumStopped = (window.__gumStopped || 0) + 1; } }] };
        } } });
      HTMLMediaElement.prototype.setSinkId = function (id) { (window.__applied = window.__applied || []).push(id); return Promise.resolve(); };
      window.ytp = {
        on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: (ch, d) => { window.__calls.push(['send:' + ch, [d]]); },
        call: async (m, a) => {
          window.__calls.push([m, a]);
          if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (m === 'getMode') return window.__mode;
          if (m === 'setMode') { window.__mode = a[0]; return a[0]; }
          if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
          if (m === 'sfxList' || m === 'dlIds') return [];
          if (m === 'getAudioSink') return window.__sink;
          if (m === 'setAudioSink') { window.__sink = a[0]; return a[0]; }
          if (m === 'getSettings') return { backend: 'AUTO', maxHeight: 720, seedAutoplay: true, gridCols: 3, fullscreenSec: 5, qrHidden: false, tickerMode: 'ALWAYS', tvOutput: 'AUTO', tvActive: false, duckLevel: 20, fadeInSec: 2, fadeOutSec: 4, sfxDuck: false, dlDir: '', dlMode: 'video', theme: 'dark', masterLock: false, audioSink: window.__sink };
          return null;
        }
      };
    });
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(700);
    await page.evaluate(() => window.__push()); await page.waitForTimeout(100);
    const calls = m => page.evaluate(n => window.__calls.filter(c => c[0] === n).map(c => c[1]), m);
    const labels = () => page.evaluate(() => [...document.querySelectorAll('#modal .dlist button')].map(b => b.textContent));
    const openSettings = async () => { await page.click('#gear'); await page.waitForTimeout(200); };
    const closeModal = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(100); };

    // lúc mở: đã hỏi loa đã lưu và áp lên trình phát (mặc định -> setSinkId('') , không có HDMI vì dashboard không tự chọn HDMI)
    assert.ok((await calls('getAudioSink')).length >= 1, 'mở app: hỏi loa đã lưu');

    // KARAOKE: menu Cài đặt y như cũ, không có "Loa ra"
    await openSettings(); let L = await labels();
    assert.ok(L.length > 8 && !L.some(x => x.startsWith('Loa ra')), 'KARAOKE không thấy Loa ra: ' + L.join(' | ')); await closeModal();

    // FULL: có mục "Loa ra: Tự động"
    await page.click('#modeBtn'); await page.click('#modeMenu .mitem[data-mode="FULL"]'); await page.waitForTimeout(200);
    await openSettings(); L = await labels();
    const item = L.find(x => x.startsWith('Loa ra')); assert.equal(item, 'Loa ra: Tự động', 'FULL có mục Loa ra: ' + L.join(' | '));
    await page.click('#modal .dlist button:has-text("Loa ra")'); await page.waitForTimeout(250);
    L = await labels();
    assert.ok(L[0].startsWith('✓ Tự động'), 'mục đầu = Tự động, đang chọn: ' + L[0]);
    assert.deepEqual(L.slice(1, 4).map(x => x.replace('✓ ', '')), ['Speakers (Realtek)', 'NVIDIA High Definition Audio (HDMI)', 'Thiết bị âm thanh 3'], 'chỉ thiết bị ra thật, không có Default/Mic: ' + L.join(' | '));
    assert.equal(L[L.length - 1], 'Xong');
    const text = await page.evaluate(() => document.getElementById('modal').innerText);
    assert.ok(text.includes('Windows chưa cho biết tên'), 'có nhãn rỗng thì báo tên tạm');
    assert.ok(!text.includes('khung YouTube nhúng'), 'đang STREAM: không có cảnh báo IFRAME');

    // chọn HDMI -> setAudioSink('hd'), hộp thoại mở lại với dấu ✓ đúng chỗ, và áp lên <video> của app
    await page.click('#modal .dlist button:has-text("NVIDIA")'); await page.waitForTimeout(300);
    assert.deepEqual((await calls('setAudioSink')).pop(), ['hd']);
    L = await labels(); assert.ok(L[2].startsWith('✓ NVIDIA'), 'dấu ✓ chuyển sang HDMI: ' + L.join(' | ')); assert.ok(!L[0].startsWith('✓'));
    // main phát 'audio-sink' -> áp lại lên trình phát của cửa sổ này
    await page.evaluate(() => { window.__applied = []; window.__emit('audio-sink', 'spk'); }); await page.waitForTimeout(200);
    const ap = await page.evaluate(() => window.__applied);
    assert.ok(ap.length === 0 || ap.every(x => x === 'spk'), 'nếu có <video> thì phải theo loa mới: ' + JSON.stringify(ap));
    // chọn lại Tự động
    await page.click('#modal .dlist button:has-text("Tự động")'); await page.waitForTimeout(300);
    assert.deepEqual((await calls('setAudioSink')).pop(), ['default']);
    await closeModal();

    // đang dùng khung YouTube nhúng: có cảnh báo giới hạn
    await page.evaluate(() => { window.__backend = 'iframe'; window.__push(); }); await page.waitForTimeout(100);
    await openSettings(); await page.click('#modal .dlist button:has-text("Loa ra")'); await page.waitForTimeout(250);
    assert.ok((await page.evaluate(() => document.getElementById('modal').innerText)).includes('khung YouTube nhúng'), 'IFRAME: báo không đổi được loa cho tiếng YouTube');
    await closeModal();

    // thiết bị chọn tay biến mất: dashboard báo main khi áp mà không thấy thiết bị; main trả lời 'audio-sink-lost' -> thông báo
    await page.evaluate(() => { window.__calls.length = 0; window.__emit('audio-sink', 'gone'); }); await page.waitForTimeout(250);
    const miss = await calls('send:audio-sink-missing'); assert.deepEqual(miss.pop(), [{ id: 'gone' }], 'báo main thiết bị đã mất');
    await page.evaluate(() => window.__emit('audio-sink-lost', 'gone')); await page.waitForTimeout(100);
    assert.ok((await page.evaluate(() => document.getElementById('toast').textContent)).includes('Thiết bị âm thanh đã bị rút'), 'toast báo về Tự động');

    // 15.8: nút "Hiện tên thiết bị âm thanh": hiện khi còn thiếu tên; từ chối -> báo, vẫn thiếu; cho phép -> hỏi đúng 1 lần, dừng track, tên thật hiện ra, nút biến mất
    await page.evaluate(() => { window.__gumErr = 'NotAllowedError'; }); await openSettings();
    await page.click('#modal .dlist button:has-text("Loa ra")'); await page.waitForTimeout(250);
    L = await labels(); assert.ok(L.includes('Hiện tên thiết bị âm thanh'), 'còn nhãn trống -> có nút: ' + L.join(' | '));
    assert.ok((await page.evaluate(() => document.getElementById('modal').innerText)).includes('Bấm "Hiện tên thiết bị âm thanh"'), 'dòng hướng dẫn nhắc nút');
    await page.click('#modal .dlist button:has-text("Hiện tên thiết bị âm thanh")'); await page.waitForTimeout(300);
    assert.ok((await page.evaluate(() => document.getElementById('toast').textContent)).includes('Quyền bị từ chối'), 'bị từ chối: toast báo rõ');
    L = await labels(); assert.ok(L.includes('Hiện tên thiết bị âm thanh') && L.includes('Thiết bị âm thanh 3'), 'bị từ chối: vẫn tên tạm, nút còn');
    assert.equal(await page.evaluate(() => window.__gumStopped || 0), 0);
    await page.evaluate(() => { window.__gumErr = ''; window.__gum = []; window.__applied = []; });
    await page.click('#modal .dlist button:has-text("Hiện tên thiết bị âm thanh")'); await page.waitForTimeout(400);
    assert.deepEqual(await page.evaluate(() => window.__gum), [{ audio: true }], 'xin quyền đúng 1 lần, chỉ âm thanh');
    assert.equal(await page.evaluate(() => window.__gumStopped), 1, 'dừng track ngay');
    L = await labels();
    assert.ok(L.some(x => x.includes('Tai nghe Bluetooth')), 'tên thật hiện ra: ' + L.join(' | '));
    assert.ok(!L.includes('Hiện tên thiết bị âm thanh'), 'đủ tên rồi thì nút biến mất');
    assert.ok(!(await page.evaluate(() => document.getElementById('modal').innerText)).includes('Windows chưa cho biết tên'), 'hết dòng tên tạm');
    assert.ok((await page.evaluate(() => document.getElementById('toast').textContent)).includes('Đã hiện tên thiết bị'), 'toast thành công');
    assert.ok((await calls('getAudioSink')).length >= 1);
    // mở lại hộp Loa ra: không hỏi quyền lần nữa (không có nút để bấm)
    await closeModal(); await openSettings(); await page.click('#modal .dlist button:has-text("Loa ra")'); await page.waitForTimeout(250);
    assert.ok(!(await labels()).includes('Hiện tên thiết bị âm thanh'), 'mở lại: không còn nút');
    assert.equal((await page.evaluate(() => window.__gum)).length, 1, 'không xin quyền lần hai');
    await closeModal();
    // không có micro: báo rõ, không treo
    await page.evaluate(() => { window.__devs = window.__devs.map(d => d.deviceId === 'hp' ? { ...d, label: '' } : d); window.__gumErr = 'NotFoundError'; });
    await openSettings(); await page.click('#modal .dlist button:has-text("Loa ra")'); await page.waitForTimeout(250);
    await page.click('#modal .dlist button:has-text("Hiện tên thiết bị âm thanh")'); await page.waitForTimeout(300);
    assert.ok((await page.evaluate(() => document.getElementById('toast').textContent)).includes('không có micro'), 'NO_MIC: báo máy không có micro');
    await closeModal();

    // về KARAOKE: mục biến mất lại
    await page.click('#modeBtn'); await page.click('#modeMenu .mitem[data-mode="KARAOKE"]'); await page.waitForTimeout(200);
    await openSettings(); L = await labels(); assert.ok(!L.some(x => x.startsWith('Loa ra')), 'về KARAOKE: ẩn lại'); await closeModal();
    console.log('15.6 dashboard Loa ra (Chromium): đạt');
    await page.close();
  }

  await browser.close();
  assert.deepEqual(errors, [], 'không có lỗi JS: ' + errors.join('; '));
})().catch(e => { console.error(e); process.exit(1); });

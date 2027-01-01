'use strict';
// GĐ21P.4 (Chromium thật) — hộp thoại "Phát trực tiếp…" trong menu LED ▾. Giao diện THẬT + MediaRecorder THẬT (canvas + WebAudio thay cho cửa sổ TV), cài đặt thật (main/liveconf.js + Settings, mã hoá GIẢ),
// bộ phát thật (main/livesink.js); chỉ tiến trình ffmpeg và cầu main là giả. Kiểm: mục menu chỉ ở FULL · mở hộp (nhãn, 3 cảnh báo, mặc định) · chưa có khoá thì không bắt đầu · LƯU KHOÁ (ô xoá ngay, khoá KHÔNG xuất hiện
// ở DOM / thông báo / file cài đặt / lệnh nào khác) · ép khoảng Mbps / chọn khung hình · chọn / tự tìm / kiểm tra ffmpeg · không có LED báo đúng · bắt đầu → kết nối → ĐANG PHÁT, số liệu, cảnh báo máy chậm, khoá ô khi đang phát
// · đóng hộp không dừng phát · dừng → thông báo + ffmpeg nhận đóng stdin · buổi phát hỏng thì báo lý do · rời FULL thì tự dừng · không đụng nhạc/hàng đợi · không lỗi JS.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert'), { EventEmitter } = require('events');
const { chromium } = require('playwright');
const { Store, Settings } = require('../main/store');
const LC = require('../main/liveconf'), LS = require('../main/livesink');
const KEY = 'abcd-1234-efgh-5678-zzzz';

class FakeProc extends EventEmitter {
  constructor() { super(); this.pid = 4242; this.got = []; this.ended = false; this.stderr = new EventEmitter(); const self = this; this.stdin = { on() {}, write(b, cb) { self.got.push(Buffer.from(b)); cb && cb(); return true; }, end() { self.ended = true; setImmediate(() => self.emit('close', 0)); } }; }
  err(t) { this.stderr.emit('data', Buffer.from(t)); }
}
const PROG = (n, sp) => 'frame=  ' + n + ' fps= 30 q=28.0 size=  1024kB time=00:00:04.00 bitrate=4480.0kbits/s speed=' + sp + 'x    \r';

async function run(browser, mode) {
  const errors = [], page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-livedlg-')), settings = new Settings(new Store(path.join(tmp, 'cfg')));
  let canEnc = true, pickResult = 'C:\\tools\\ffmpeg.exe', gate = { ok: true }, noAudio = false, speed = '1.01', failOnFirst = false, chk = { ok: true, source: 'user', version: '6.1', h264: true, aac: true };
  const calls = [], argsSeen = [], procs = [], ends = [];
  const lc = LC.createLiveConfig({
    get: () => settings.live, set: v => { settings.live = v; },
    crypt: { available: () => canEnc, encrypt: t => Buffer.from('ENC:' + t.split('').reverse().join('')).toString('base64'), decrypt: b => Buffer.from(b, 'base64').toString().slice(4).split('').reverse().join('') },
    pickFile: async () => pickResult, exists: () => true, isLive: () => !!(sink && sink.state().active)
  });
  const sink = LS.createLiveSink({
    prepare: async o => { const k = lc.takeKey(); if (!k) return { ok: false, why: 'nokey' }; return { ok: true, file: 'ffmpeg', args: ['-i', 'pipe:0', 'rtmp://a.rtmp.youtube.com/live2/' + k], shown: 'ffmpeg …' }; },
    spawn: () => { const p = new FakeProc(); procs.push(p); return p; },
    kill: p => { p.emit('close', 1); }, redact: t => lc.redact(t), onEnd: i => ends.push(i), backoffMs: [300, 600], idleMs: 20000, stopWaitMs: 3000
  });
  const chunkSeen = new Set();
  await page.exposeFunction('__main', async (m, a) => {
    calls.push(m); argsSeen.push([m, m === 'liveChunk' ? '(bin)' : JSON.stringify(a)]);
    switch (m) {
      case 'getMode': return mode;
      case 'getLedDrawer': return true; case 'getLedAutoK': return true; case 'clipsList': return { max: { tabs: 8, slots: 12 }, tabs: [] }; case 'clipThumbs': return {};
      case 'captureOpen': return gate; case 'captureState': return { armed: false, lastWhy: '' };
      case 'getLive': return lc.get(); case 'setLive': return lc.set(a[0]); case 'liveSetKey': return lc.setKey(a[0]); case 'liveClearKey': return lc.clearKey();
      case 'liveSetTarget': return lc.setTarget(a[0]); case 'liveSetCustomUrl': return lc.setCustomUrl(a[0]); case 'liveClearCustomUrl': return lc.clearCustomUrl();
      case 'livePickFfmpeg': return lc.pickFfmpeg(); case 'liveResetFfmpeg': return lc.resetFfmpeg(); case 'liveCheck': return chk;
      case 'liveStart': return sink.start(a[0]);
      case 'liveChunk': {
        const p = procs[procs.length - 1], first = !chunkSeen.has(a[0]); chunkSeen.add(a[0]);
        const r = await sink.chunk(a[0], a[1], Buffer.from(a[2], 'base64'));
        if (first && p) { if (failOnFirst) { p.err('[rtmp @ 0x1] Server returned 403 for rtmp://a.rtmp.youtube.com/live2/' + KEY + '\n'); p.emit('close', 1); } else p.err(PROG(30, speed)); }
        else if (p && !failOnFirst) p.err(PROG(60, speed));
        return r;
      }
      case 'liveStop': return sink.stop(a[0], a[1]); case 'liveState': return sink.state(); case 'liveLog': return sink.log();
      default: return null;
    }
  });
  await page.exposeFunction('__noAudio', () => noAudio);
  await page.addInitScript(() => {
    const handlers = {}; window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    const b64 = ab => { let s = ''; const u = new Uint8Array(ab); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {},
      call: async (name, a) => {
        if (name === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (name === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] }; if (name === 'sfxList' || name === 'dlIds') return [];
        return window.__main(name, name === 'liveChunk' ? [a[0], a[1], b64(a[2])] : (a || []));
      }
    };
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getDisplayMedia: async () => {
      const cv = document.createElement('canvas'); cv.width = 320; cv.height = 180; const x = cv.getContext('2d'); let n = 0;
      setInterval(() => { x.fillStyle = 'hsl(' + ((n++ * 25) % 360) + ',80%,45%)'; x.fillRect(0, 0, 320, 180); }, 40);
      const s = cv.captureStream(30);
      if (!(await window.__noAudio())) { const ac = new AudioContext(), osc = ac.createOscillator(), dst = ac.createMediaStreamDestination(); osc.connect(dst); osc.start(); dst.stream.getAudioTracks().forEach(t => s.addTrack(t)); }
      return s;
    } } });
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
  const wait = ms => page.waitForTimeout(ms), $ = s => page.locator(s), emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
  const until = async (fn, ms, what) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 3000)) { if (await fn()) return; await wait(30); } throw new Error('hết giờ chờ: ' + (what || fn)); };
  const state = () => $('.pldlg [data-r=state]').textContent(), stat = () => $('.pldlg .arstat').textContent();
  const openFromMenu = async () => { await page.click('#ledSys'); await wait(80); await page.click('#ledSysLive'); await wait(150); };

  // 0) chỉ FULL có mục menu LED ▾; SMIX khoá cả cột chuyển cảnh chứa nút LED ▾ (S9.3)
  if (mode === 'SMIX') {
    const clickable = await page.evaluate(() => { const b = document.getElementById('ledSys'), r = b.getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return e === b || b.contains(e); });
    assert.equal(clickable, false, 'SMIX: LED ▾ nằm trong cột đã khoá'); assert.deepEqual(errors, [], mode + ': không lỗi JS'); await page.close(); return;
  }
  if (mode === 'KARAOKE') {
    assert.equal(await $('#ledSysLive').isVisible(), false, mode + ': không có mục Phát trực tiếp…'); assert.equal(await $('#ledSys').isVisible(), false);
    assert.deepEqual(errors, [], mode + ': không lỗi JS'); await page.close(); fs.rmSync(tmp, { recursive: true, force: true }); return;
  }
  // 1) menu: có mục, nhãn phụ mặc định; KHÔNG có nút Phát trực tiếp mới ở thanh trên
  await page.click('#ledSys'); await wait(80);
  assert.equal(await $('#ledSysLive').isVisible(), true); assert.ok(/Phát trực tiếp/.test(await $('#ledSysLive').textContent())); assert.equal(await $('#ledSysLiveSub').textContent(), 'Phát màn LED lên YouTube Live (cần ffmpeg và khoá luồng).');
  await page.click('#ledSysLive'); await wait(150);
  assert.equal(await $('.pldlg').isVisible(), true); assert.equal(await $('#ledSysMenu').isHidden(), true, 'chọn mục thì menu đóng');
  assert.equal(await state(), 'Đang dừng'); assert.equal(await $('.pldlg h2').textContent(), 'Phát trực tiếp'); assert.equal(await $('.pldlg').getAttribute('aria-label'), 'Phát trực tiếp');
  // 2) cảnh báo, mặc định
  const warns = await page.$$eval('.pldlg .rcwarn li', l => l.map(e => e.textContent)); assert.equal(warns.length, 3); assert.ok(/YouTube Studio/.test(warns[0])); assert.ok(/BÍ MẬT/.test(warns[1])); assert.ok(/tiếng hệ thống Windows/.test(warns[2]));
  assert.equal(await $('.pldlg [data-r=mbps]').inputValue(), '4.5'); assert.equal(await $('.pldlg [data-r=fps]').inputValue(), '30'); assert.equal(await $('.pldlg [data-r=keystate]').textContent(), 'Chưa có khoá luồng');
  assert.equal(await $('.pldlg [data-r=key]').getAttribute('type'), 'password'); assert.equal(await $('.pldlg [data-r=clearkey]').isHidden(), true); assert.equal(await $('.pldlg [data-r=ffreset]').isHidden(), true); assert.ok(/thư mục bin/.test(await $('.pldlg [data-r=ff]').textContent()));
  assert.ok(/GB dữ liệu tải lên mỗi giờ/.test(await $('.pldlg [data-r=hint]').textContent())); assert.equal(await $('.pldlg [data-r=go]').textContent(), 'BẮT ĐẦU PHÁT');
  // 2b) U14.1d — nơi phát: YouTube (mặc định) · Facebook · RTMP khác; khoá lưu riêng từng đích; địa chỉ chỉ hiện với «RTMP khác»
  const tsel = $('.pldlg [data-r=target]'), keyLbl = () => $('.pldlg [data-r=keylbl]').textContent(), keyHelp = () => $('.pldlg [data-r=keyhelp]').textContent();
  const warnTxt = () => page.$$eval('.pldlg .rcwarn li', l => l.map(e => e.textContent));
  assert.deepEqual(await page.$$eval('.pldlg [data-r=target] option', o => o.map(e => e.value + ':' + e.textContent)), ['youtube:YouTube', 'facebook:Facebook', 'custom:RTMP khác']);
  assert.equal(await tsel.inputValue(), 'youtube'); assert.equal(await $('.pldlg [data-r=urlrow]').isHidden(), true, 'YouTube: không có ô địa chỉ'); assert.equal(await keyLbl(), 'Khoá luồng YouTube'); assert.ok(/a\.rtmp\.youtube\.com\/live2/.test(await keyHelp()));
  await tsel.selectOption('facebook'); await until(async () => settings.live.target === 'facebook', 2000, 'lưu đích Facebook'); await wait(120);
  assert.ok(calls.includes('liveSetTarget')); assert.equal(await keyLbl(), 'Khoá luồng Facebook'); assert.ok(/Facebook/.test(await $('.pldlg [data-r=key]').getAttribute('placeholder'))); assert.ok(/live-api-s\.facebook\.com/.test(await keyHelp()));
  const fw = await warnTxt(); assert.equal(fw.length, 3); assert.ok(/Facebook/.test(fw[0]) && !/YouTube Studio/.test(fw[0]), 'cảnh báo nói đúng nơi phát'); assert.equal(await $('.pldlg [data-r=urlrow]').isHidden(), true, 'Facebook: máy chủ ghim sẵn, không có ô địa chỉ');
  assert.equal(await $('#ledSysLiveSub').textContent(), 'Phát màn LED lên Facebook (cần ffmpeg và khoá luồng).');
  await $('.pldlg [data-r=go]').click(); await until(async () => /khoá luồng Facebook/.test(await stat()), 2000, 'báo chưa có khoá Facebook'); assert.ok(!calls.includes('liveStart') && !calls.includes('captureOpen'));
  await tsel.selectOption('custom'); await until(async () => settings.live.target === 'custom', 2000, 'lưu đích RTMP khác'); await wait(120);
  assert.equal(await $('.pldlg [data-r=urlrow]').isVisible(), true); assert.equal(await keyLbl(), 'Khoá luồng RTMP khác'); assert.equal(await $('.pldlg [data-r=urlstate]').textContent(), 'Chưa có địa chỉ máy chủ RTMP'); assert.equal(await $('.pldlg [data-r=clearurl]').isHidden(), true);
  assert.equal(await $('.pldlg [data-r=url]').getAttribute('type'), 'text', 'địa chỉ không phải bí mật'); assert.equal(await $('.pldlg [data-r=key]').getAttribute('type'), 'password', 'khoá vẫn là ô mật khẩu ở mọi đích');
  for (const bad of ['http://x.com/app', 'rtmp://user@host/app', 'rtmp://host/app?x=1', 'rtmp://host/a b']) {
    await $('.pldlg [data-r=url]').fill(bad); await $('.pldlg [data-r=saveurl]').click(); await wait(150);
    assert.ok(/không hợp lệ/.test(await stat()), 'địa chỉ sai bị từ chối: ' + bad); assert.equal(settings.live.customUrl, '', 'không lưu địa chỉ sai: ' + bad);
  }
  await $('.pldlg [data-r=url]').fill(''); await $('.pldlg [data-r=saveurl]').click(); await wait(150); assert.ok(/Chưa nhập địa chỉ/.test(await stat()));
  await $('.pldlg [data-r=url]').fill('rtmps://Live.Example.com:443/app/'); await $('.pldlg [data-r=saveurl]').click(); await until(async () => settings.live.customUrl === 'rtmps://live.example.com:443/app', 2000, 'lưu địa chỉ sạch'); await wait(120);
  assert.ok(/rtmps:\/\/live\.example\.com:443\/app/.test(await $('.pldlg [data-r=urlstate]').textContent())); assert.equal(await $('.pldlg [data-r=url]').inputValue(), 'rtmps://live.example.com:443/app'); assert.equal(await $('.pldlg [data-r=clearurl]').isVisible(), true);
  await $('.pldlg [data-r=go]').click(); await until(async () => /khoá luồng cho máy chủ RTMP/.test(await stat()), 2000, 'báo chưa có khoá cho RTMP khác'); assert.ok(!calls.includes('liveStart'));
  await $('.pldlg [data-r=clearurl]').click(); await until(async () => settings.live.customUrl === '', 2000, 'xoá địa chỉ'); await wait(120); assert.equal(await $('.pldlg [data-r=clearurl]').isHidden(), true);
  assert.equal(settings.live.keys.youtube + settings.live.keys.facebook + settings.live.keys.custom, '', 'chưa đích nào có khoá');
  await tsel.selectOption('youtube'); await until(async () => settings.live.target === 'youtube', 2000, 'về YouTube'); await wait(120);
  assert.equal(await keyLbl(), 'Khoá luồng YouTube'); assert.equal(await $('.pldlg [data-r=urlrow]').isHidden(), true); assert.ok(/YouTube Studio/.test((await warnTxt())[0])); assert.equal(await $('#ledSysLiveSub').textContent(), 'Phát màn LED lên YouTube Live (cần ffmpeg và khoá luồng).');
  // 3) chưa có khoá: không bắt đầu, không xin luồng
  await $('.pldlg [data-r=go]').click(); await until(async () => /LƯU KHOÁ/.test(await stat()), 2000, 'báo chưa có khoá'); assert.ok(!calls.includes('liveStart') && !calls.includes('captureOpen'), 'chưa có khoá thì không xin luồng / không chạy ffmpeg'); assert.equal(await state(), 'Đang dừng');
  // 4) khoá: sai → báo, ô xoá; đúng → lưu, ô xoá, khoá không lộ ở đâu
  await $('.pldlg [data-r=key]').fill('a b!'); await $('.pldlg [data-r=savekey]').click(); await wait(150); assert.ok(/không hợp lệ/.test(await stat())); assert.equal(await $('.pldlg [data-r=key]').inputValue(), '', 'ô khoá xoá ngay'); assert.equal(settings.live.keys.youtube, '');
  await $('.pldlg [data-r=savekey]').click(); await wait(120); assert.ok(/Chưa dán khoá/.test(await stat()));
  canEnc = false; await $('.pldlg [data-r=key]').fill(KEY); await $('.pldlg [data-r=savekey]').click(); await wait(150); assert.ok(/KHÔNG lưu khoá luồng/.test(await stat())); assert.equal(settings.live.keys.youtube, ''); assert.equal(await $('.pldlg [data-r=key]').inputValue(), ''); canEnc = true;
  await $('.pldlg [data-r=key]').fill('rtmp://a.rtmp.youtube.com/live2/' + KEY); await $('.pldlg [data-r=key]').press('Enter'); await wait(200);
  assert.ok(/Đã lưu khoá luồng \(mã hoá\)/.test(await stat()), await stat()); assert.equal(await $('.pldlg [data-r=key]').inputValue(), ''); assert.equal(await $('.pldlg [data-r=keystate]').textContent(), 'Đã lưu khoá luồng (đã mã hoá, không hiển thị lại)');
  assert.equal(await $('.pldlg [data-r=clearkey]').isVisible(), true); assert.ok(settings.live.keys.youtube && !settings.live.keys.youtube.includes(KEY), 'file cài đặt chỉ có bản mã hoá');
  assert.ok(!(await page.content()).includes(KEY), 'khoá không có trong DOM'); assert.ok(!(await $('#toast').textContent()).includes(KEY));
  assert.ok(!fs.readFileSync(path.join(tmp, 'cfg', fs.readdirSync(path.join(tmp, 'cfg')).find(f => /settings/.test(f)) || 'x'), 'utf8').includes(KEY), 'không có chữ rõ trong file trên đĩa');
  // 5) Mbps / khung hình: ép khoảng + lưu về main
  await $('.pldlg [data-r=mbps]').fill('99'); await $('.pldlg [data-r=mbps]').blur(); await wait(150); assert.equal(await $('.pldlg [data-r=mbps]').inputValue(), '20'); assert.equal(settings.live.kbps, 20000);
  await $('.pldlg [data-r=mbps]').fill('0.1'); await $('.pldlg [data-r=mbps]').blur(); await wait(150); assert.equal(await $('.pldlg [data-r=mbps]').inputValue(), '0.5'); assert.equal(settings.live.kbps, 500);
  await $('.pldlg [data-r=mbps]').fill('6'); await $('.pldlg [data-r=mbps]').blur(); await wait(150); assert.equal(settings.live.kbps, 6000); assert.ok(/từ 7,8 Mbps/.test(await $('.pldlg [data-r=hint]').textContent()), await $('.pldlg [data-r=hint]').textContent());
  await $('.pldlg [data-r=fps]').selectOption('60'); await wait(150); assert.equal(settings.live.fps, 60); await $('.pldlg [data-r=fps]').selectOption('25'); await wait(150); assert.equal(settings.live.fps, 25);
  // 6) ffmpeg: chọn → dò; tự tìm; dò lỗi
  await $('.pldlg [data-r=ffpick]').click(); await wait(250); assert.equal(await $('.pldlg [data-r=ff]').textContent(), 'C:\\tools\\ffmpeg.exe'); assert.equal(settings.live.ffmpeg, 'C:\\tools\\ffmpeg.exe'); assert.equal(await $('.pldlg [data-r=ffreset]').isVisible(), true);
  assert.ok(/ffmpeg dùng được \(phiên bản 6\.1\).*file đã chọn/.test(await $('.pldlg [data-r=ffstate]').textContent()), await $('.pldlg [data-r=ffstate]').textContent());
  chk = { ok: false, why: 'noh264', h264: false }; await $('.pldlg [data-r=ffcheck]').click(); await wait(200); assert.ok(/H\.264/.test(await $('.pldlg [data-r=ffstate]').textContent())); assert.equal(await $('.pldlg [data-r=ffstate]').getAttribute('data-kind'), 'bad'); chk = { ok: true, source: 'user', version: '6.1' };
  pickResult = ''; await $('.pldlg [data-r=ffpick]').click(); await wait(150); assert.equal(settings.live.ffmpeg, 'C:\\tools\\ffmpeg.exe', 'bỏ qua hộp chọn thì không đổi');
  await $('.pldlg [data-r=ffreset]').click(); await wait(200); assert.equal(settings.live.ffmpeg, ''); assert.equal(await $('.pldlg [data-r=ffreset]').isHidden(), true); assert.ok(/thư mục bin/.test(await $('.pldlg [data-r=ff]').textContent()));
  // 7) không có LED: báo đúng, không chạy ffmpeg
  gate = { ok: false, why: 'notv' }; await $('.pldlg [data-r=go]').click(); await until(async () => /LED/.test(await stat()), 3000, 'báo không có LED');
  assert.equal(await state(), 'Đang dừng'); assert.equal(procs.length, 0, 'chưa có LED thì không chạy ffmpeg'); assert.equal(await $('.pldlg .arstat').getAttribute('class').then(c => /lv-bad/.test(c)), true); gate = { ok: true };

  // 8) phát thật: kết nối → ĐANG PHÁT, số liệu, khoá ô, nhãn phụ ở menu
  await $('.pldlg [data-r=go]').click(); await until(async () => /^● ĐANG PHÁT/.test(await state()), 8000, 'lên sóng');
  assert.equal(await $('.pldlg [data-r=go]').textContent(), 'DỪNG PHÁT'); assert.equal(procs.length, 1); assert.ok(procs[0].args === undefined);
  assert.equal(await $('.pldlg [data-r=key]').isDisabled(), true, 'đang phát: khoá ô khoá luồng'); assert.equal(await $('.pldlg [data-r=savekey]').isDisabled(), true); assert.equal(await $('.pldlg [data-r=clearkey]').isDisabled(), true); assert.equal(await $('.pldlg [data-r=ffpick]').isDisabled(), true);
  await until(async () => /khung\/giây · gửi 4480 kbps · mã hoá 1,01×/.test(await $('.pldlg [data-r=stats]').textContent()), 4000, 'dòng số liệu'); assert.equal(await $('.pldlg [data-r=load]').textContent(), '');
  assert.ok(procs[0].got.length > 0, 'mảnh WebM đã vào stdin của ffmpeg'); assert.ok(Buffer.concat(procs[0].got).length > 1000);
  speed = '0.6'; await until(async () => /không mã hoá kịp/.test(await $('.pldlg [data-r=load]').textContent()), 5000, 'cảnh báo máy chậm'); assert.equal(await $('.pldlg [data-r=load]').getAttribute('data-kind'), 'bad'); speed = '1.01';
  await $('.pldlg [data-r=close]').click(); await wait(100); assert.equal(await $('.pldlg').count(), 0); assert.equal(sink.state().active, true, 'đóng hộp KHÔNG dừng phát');
  await page.click('#ledSys'); await wait(80); assert.ok(/^● ĐANG PHÁT 0:/.test(await $('#ledSysLiveSub').textContent()), await $('#ledSysLiveSub').textContent());
  await page.click('#ledSysLive'); await wait(150); assert.ok(/^● ĐANG PHÁT/.test(await state()), 'mở lại hộp thấy đang phát'); assert.equal(await $('.pldlg [data-r=go]').textContent(), 'DỪNG PHÁT');
  await $('.pldlg [data-r=mbps]').fill('3'); await $('.pldlg [data-r=mbps]').blur(); await wait(150); assert.equal(settings.live.kbps, 3000); assert.ok(/lần phát sau/.test(await stat()));
  // 9) dừng: ffmpeg nhận đóng stdin, thông báo, nhãn phụ về mặc định
  await $('.pldlg [data-r=go]').click(); await until(async () => (await state()) === 'Đang dừng', 6000, 'dừng'); assert.equal(procs[0].ended, true, 'đóng stdin cho ffmpeg tự kết thúc'); assert.equal(sink.state().active, false);
  assert.ok(/^Đã dừng phát trực tiếp\./.test(await $('#toast').textContent()), await $('#toast').textContent()); assert.ok(/^Đã dừng phát trực tiếp/.test(await stat()));
  assert.equal(await $('#ledSysLiveSub').textContent(), 'Phát màn LED lên YouTube Live (cần ffmpeg và khoá luồng).'); assert.equal(await $('.pldlg [data-r=key]').isDisabled(), false, 'dừng xong thì mở lại ô khoá');

  // 10) không có tiếng loopback: vẫn phát, báo trong hộp, hết khi dừng
  noAudio = true; await $('.pldlg [data-r=go]').click(); await until(async () => /^● ĐANG PHÁT/.test(await state()), 8000, 'phát (không tiếng)');
  const w2 = await page.$$eval('.pldlg .rcwarn li', l => l.map(e => e.textContent)); assert.equal(w2.length, 4); assert.ok(/KHÔNG có tiếng/.test(w2[3]));
  await wait(600); await $('.pldlg [data-r=go]').click(); await until(async () => (await state()) === 'Đang dừng', 6000, 'dừng 2'); assert.equal(await page.$$eval('.pldlg .rcwarn li', l => l.length), 3); noAudio = false;

  // 11) buổi phát hỏng ngay từ đầu (khoá sai / bị từ chối): báo lý do, không kẹt, khoá không lộ trong thông báo
  failOnFirst = true; await $('.pldlg [data-r=go]').click(); await until(async () => (await state()) === 'Đang dừng' && /\S/.test(await stat()), 8000, 'báo lỗi rồi dừng');
  const bad = await stat(); assert.ok(!bad.includes(KEY), 'khoá không lộ trong thông báo lỗi'); assert.ok(/\./.test(bad)); assert.equal(await $('.pldlg .arstat').getAttribute('class').then(c => /lv-bad/.test(c)), true, bad); assert.equal(sink.state().active, false); assert.ok(!(await $('#toast').textContent()).includes(KEY)); failOnFirst = false;
  assert.ok(!(await page.content()).includes(KEY), 'khoá không có trong DOM');

  // 12) rời FULL thì tự dừng
  await $('.pldlg [data-r=go]').click(); await until(async () => /^● ĐANG PHÁT/.test(await state()), 8000, 'phát lần 3'); await wait(500);
  await $('.pldlg [data-r=close]').click(); await wait(80);
  await emit('mode', 'KARAOKE'); await until(() => sink.state().active === false, 6000, 'tự dừng khi rời FULL'); await wait(200);
  assert.ok(/Đã dừng phát trực tiếp vì rời chế độ FULL/.test(await $('#toast').textContent()), await $('#toast').textContent()); await emit('mode', 'FULL'); await wait(100);

  // 13) xoá khoá; Escape đóng hộp; không đụng nhạc / hàng đợi; khoá chỉ đi qua liveSetKey
  await openFromMenu(); await $('.pldlg [data-r=clearkey]').click(); await wait(150); assert.equal(settings.live.keys.youtube, ''); assert.equal(await $('.pldlg [data-r=keystate]').textContent(), 'Chưa có khoá luồng'); assert.equal(await $('.pldlg [data-r=clearkey]').isHidden(), true);
  await page.keyboard.press('Escape'); await wait(120); assert.equal(await $('.pldlg').count(), 0);
  assert.ok(!calls.some(c => ['mixerCut', 'mixerTake', 'pause', 'resume', 'skip', 'changeVolume', 'enqueue'].includes(c)), 'không đụng nhạc / hàng đợi (R11)');
  for (const [m, a] of argsSeen) if (m !== 'liveSetKey') assert.ok(!a.includes(KEY), 'khoá lọt vào lệnh ' + m);
  assert.ok(argsSeen.filter(([m]) => m === 'liveSetKey').length >= 3);
  assert.deepEqual(errors, [], mode + ': không lỗi JS: ' + errors.join(' | '));
  await page.close(); fs.rmSync(tmp, { recursive: true, force: true });
}

(async () => {
  const browser = await chromium.launch();
  try { for (const m of ['FULL', 'KARAOKE', 'SMIX']) await run(browser, m); } finally { await browser.close(); }
  console.log('liveui-dlg-ui-test: ĐẠT');
})().catch(e => { console.error(e); process.exit(1); });

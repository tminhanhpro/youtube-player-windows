'use strict';
require('./lib-console-led');
// GĐ13.15 — test NỐI CẢ CHUỖI Stinger bằng Chromium thật: bấm ở ngăn "Bàn LED" (dashboard, FULL) → main/mixer.js + main/store.js THẬT (Quick Play → resolveQuick → take kiểu stinger)
// → cửa sổ TV thật (tv.html + ledout.js) phát video stinger giả ngắn (≈1,2 giây, phục vụ qua HTTP có Range như proxy cục bộ).
// 13.14 đã kiểm từng đoạn riêng (tv.html nhận lệnh; giao diện ⚙). Bài này kiểm ĐOẠN NỐI và các tình huống thật khi vận hành:
//  - bấm Quick Play với Stinger 1/2: clip mới CHƯA hiện trước điểm cắt, hiện đúng lúc video chạy tới cutMs (đo bằng currentTime), hết video thì ẩn;
//  - khung Program ở dashboard (không có video stinger) đổi hình cùng nhịp ≈ cutMs; Preview không bị đụng;
//  - cutMs dài hơn video: đổi hình khi video hết, không chờ tới cutMs; ô trống/file mất -> Fade, không có stinger; cùng clip -> nút khoá;
//  - bài karaoke mới giữa lúc stinger -> về Karaoke, stinger tắt, không đổi hình thừa; cửa sổ TV mở giữa lúc stinger -> đúng clip, không stinger dở;
//  - lệnh phát đi không chứa đường dẫn máy; kiểu chuyển cảnh mặc định không bị đổi; karaoke (cùng <video>) và trình phát không bị đụng (R11).
require('./_them-menu');
const path = require('path'), fs = require('fs'), os = require('os'), http = require('http'), assert = require('assert');
const { chromium } = require('playwright');
const { Mixer, normClip } = require('../main/mixer'); const { Store, Settings } = require('../main/store');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');

(async () => {
  const browser = await chromium.launch(), errors = [];
  // ---- video stinger giả: ghi ≈1,2 giây bằng MediaRecorder rồi phục vụ như file cục bộ ----
  let webm;
  { const p = await browser.newPage();
    const b64 = await p.evaluate(() => new Promise(res => {
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 36; const x = cv.getContext('2d');
      const rec = new MediaRecorder(cv.captureStream(15), { mimeType: 'video/webm' }), parts = [];
      rec.ondataavailable = e => parts.push(e.data);
      rec.onstop = () => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(new Blob(parts, { type: 'video/webm' })); };
      rec.start(); let n = 0; const t = setInterval(() => { x.fillStyle = 'hsl(' + (n * 30) + ',90%,50%)'; x.fillRect(0, 0, 64, 36); if (++n > 20) { clearInterval(t); rec.stop(); } }, 60);
    }));
    webm = Buffer.from(b64, 'base64'); await p.close(); }
  assert.ok(webm.length > 500, 'đã có video stinger giả');
  const srv = http.createServer((q, r) => {
    if (/\.png$/.test(q.url)) { r.writeHead(200, { 'content-type': 'image/png' }); return r.end(PNG); }
    if (/^\/st2?\.webm$/.test(q.url)) {
      const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || '');
      if (m) { const a = Number(m[1]), b = m[2] ? Math.min(Number(m[2]), webm.length - 1) : webm.length - 1; r.writeHead(206, { 'content-type': 'video/webm', 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${b}/${webm.length}`, 'content-length': b - a + 1 }); return r.end(webm.subarray(a, b + 1)); }
      r.writeHead(200, { 'content-type': 'video/webm', 'accept-ranges': 'bytes', 'content-length': webm.length }); return r.end(webm);
    }
    r.writeHead(404); r.end();
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const F1 = 'D:\\Led\\whoosh.webm', F2 = 'D:\\Led\\whoosh2.webm';
  const urlOf = { [F1]: base + '/st.webm', [F2]: base + '/st2.webm' };

  // ---- main giả nhưng bộ não THẬT: Settings + Mixer, stingerFor như main.js (ô trống/file mất -> null -> Fade) ----
  const shots = process.env.LED_SHOT ? path.join(__dirname, '..', 'docs', 'nghiem-thu') : null; if (shots) fs.mkdirSync(shots, { recursive: true });
  const settings = new Settings(new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-stchain-'))));
  const gone = new Set(), emitted = [], pages = [];
  const mixer = new Mixer(cmd => { emitted.push(cmd); for (const p of pages) p.evaluate(c => window.__emit('mixer', c), cmd).catch(() => {}); });
  const stingerFor = slot => { const s = settings.stingers[slot === 2 ? 1 : 0]; return s && s.file && !gone.has(s.file) && urlOf[s.file] ? { url: urlOf[s.file], cutMs: s.cutMs } : null; };
  const info = () => settings.stingers.map((s, i) => ({ slot: i + 1, file: s.file, name: s.file ? s.file.split(/[\\/]/).pop() : '', cutMs: s.cutMs, ok: !!s.file && !gone.has(s.file), warn: !!s.file && !/\.webm$/i.test(s.file) }));
  const clips = { a: { id: 'k_a', name: 'Clip A', kind: 'image', path: 'x', url: base + '/a.png' }, b: { id: 'k_b', name: 'Clip B', kind: 'image', path: 'x', url: base + '/b.png' } };
  let nextClip = 'a', pickFile = null;
  const state = { drawer: false, autoK: true, calls: [] };
  const takes = () => emitted.filter(c => c.type === 'take');

  async function openTv() {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', e => errors.push('tv: ' + e));
    await page.addInitScript(() => {
      const h = {}; window.__sent = [];
      window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
      window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: (c, d) => window.__sent.push([c, d]), call: async () => null };
    });
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html')); await page.waitForTimeout(250);
    return page;
  }
  const dash = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  dash.on('pageerror', e => errors.push('dash: ' + e));
  await dash.exposeFunction('__main', async (m, a) => {
    state.calls.push(m);
    switch (m) {
      case 'mixerSync': return mixer.syncCmd();
      case 'getLedDrawer': return state.drawer; case 'setLedDrawer': state.drawer = a[0] === true; return state.drawer;
      case 'getLedAutoK': return state.autoK; case 'setLedAutoK': state.autoK = a[0] !== false; return state.autoK;
      case 'getLedQuick': return { fx: settings.quickPlayFx, sec: settings.quickPlaySec, ftb: settings.ftbSec };
      case 'setLedQuick': { const o = a[0] || {}; if (o.fx !== undefined) settings.quickPlayFx = o.fx; if (o.sec !== undefined) settings.quickPlaySec = o.sec; if (o.ftb !== undefined) settings.ftbSec = o.ftb; return { fx: settings.quickPlayFx, sec: settings.quickPlaySec, ftb: settings.ftbSec }; }
      case 'getLedStingers': return info();
      case 'ledPickStinger': { const slot = a[0] === 2 ? 2 : 1, arr = settings.stingers; if (pickFile) { arr[slot - 1] = { ...arr[slot - 1], file: pickFile }; settings.stingers = arr; } return info(); }
      case 'setLedStinger': { const slot = a[0] === 2 ? 2 : 1, o = a[1] || {}, arr = settings.stingers, cur = arr[slot - 1]; arr[slot - 1] = { file: o.file === '' ? '' : cur.file, cutMs: o.cutMs !== undefined ? o.cutMs : cur.cutMs }; settings.stingers = arr; return info(); }
      case 'ledPickClip': return mixer.doPreview(normClip(clips[nextClip]));
      case 'mixerQuickPlay': return mixer.quickPlay(a[0] == null ? null : normClip(a[0]), settings.quickPlayFx, settings.quickPlaySec, stingerFor);   // đúng như methods.mixerQuickPlay ở main.js
      case 'mixerCut': return mixer.cut(a[0]); case 'mixerTake': return mixer.take(a[0], a[1]); case 'mixerToK': return mixer.toK(a[0]);
      case 'mixerFtb': return mixer.ftb(a[0], a[1]); case 'mixerSetTrans': return mixer.setTrans(a[0]); case 'mixerTbar': return mixer.tbar(a[0], a[1]);
      default: return null;
    }
  });
  await dash.addInitScript(() => {
    const handlers = {}; window.__sends = [];
    window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: (ch, d) => { window.__sends.push([ch, d]); },
      call: async (m, a) => {
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return 'FULL'; if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] }; if (m === 'sfxList' || m === 'dlIds') return [];
        if (['mixerSync', 'getLedDrawer', 'setLedDrawer', 'getLedAutoK', 'setLedAutoK', 'getLedQuick', 'setLedQuick', 'getLedStingers', 'ledPickStinger', 'setLedStinger', 'ledPickClip', 'mixerQuickPlay', 'mixerCut', 'mixerTake', 'mixerToK', 'mixerFtb', 'mixerSetTrans', 'mixerTbar'].includes(m)) return window.__main(m, a || []);
        return null;
      }
    };
  });
  await dash.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await dash.waitForTimeout(500);
  pages.push(dash);
  const tv = await openTv(); pages.push(tv);
  const wait = ms => dash.waitForTimeout(ms);
  const ids = (p, sel) => p.evaluate(s => [...document.querySelectorAll(s + ' .mx-layer')].map(l => l.dataset.clip), sel);
  const shownIds = (p, sel) => p.evaluate(s => [...document.querySelectorAll(s + ' .mx-layer')].filter(l => getComputedStyle(l).opacity === '1').map(l => l.dataset.clip), sel);
  const stOn = () => tv.evaluate(() => { const v = document.getElementById('stingerVid'); return !v.hidden && v.style.visibility === 'visible'; });
  const stSrc = () => tv.evaluate(() => document.getElementById('stingerVid').getAttribute('src'));
  const emitTv = (p, ch, d) => p.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
  const playerCmds = async p => (await p.evaluate(() => window.__sent || window.__sends || [])).filter(m => m[0] === 'player-event' && m[1].kind !== 'pos').length;
  /** đo trên một cửa sổ: lúc clip `id` hiện rõ (opacity 1) video stinger (nếu có) đang ở giây thứ mấy, lúc nào stinger hiện/ẩn */
  const watch = (p, sel, id) => p.evaluate(([s, i]) => {
    window.__w = { sawStinger: false }; const t0 = performance.now(), v = document.getElementById('stingerVid'); cancelAnimationFrame(window.__raf);
    const tick = () => {
      const l = document.querySelector(s + ' .mx-layer[data-clip="' + i + '"]'), vis = l && getComputedStyle(l).opacity === '1';
      if (!window.__w.shown && vis) window.__w.shown = { at: performance.now() - t0, cur: v ? v.currentTime : -1 };
      if (v && !v.hidden && v.style.visibility === 'visible') { window.__w.sawStinger = true; if (!window.__w.sv) window.__w.sv = performance.now() - t0; }
      if (v && window.__w.sv && !window.__w.gone && v.hidden) window.__w.gone = performance.now() - t0;
      window.__raf = requestAnimationFrame(tick);
    }; tick();
  }, [sel, id]);
  const got = p => p.evaluate(() => window.__w);
  const gear = async () => { await dash.click('#ledGear'); await wait(80); };
  const prep = async () => { await dash.keyboard.press('Escape'); await wait(40); await dash.click('#prepBtn'); await wait(80); };   // UX.5a: Stinger ở ngăn CHUẨN BỊ
  const setFx = async fx => { await gear(); await dash.click(`#ledOpts [data-qfx="${fx}"]`); await wait(80); await dash.keyboard.press('Escape'); await wait(60); };
  const setCut = async (slot, ms) => { await prep(); await dash.fill(`#prepPop [data-stcut="${slot}"]`, String(ms)); await dash.keyboard.press('Tab'); await wait(100); await dash.keyboard.press('Escape'); await wait(60); };
  const pickSt = async (slot, file) => { pickFile = file; await prep(); await dash.click(`#prepPop [data-stpick="${slot}"]`); await wait(120); await dash.keyboard.press('Escape'); await wait(60); pickFile = null; };
  const clearSt = async slot => { await prep(); await dash.click(`#prepPop [data-stclr="${slot}"]`); await wait(100); await dash.keyboard.press('Escape'); await wait(60); };
  const pickClip = async c => { nextClip = c; await dash.click('#ledPick'); await wait(350); };
  const quick = async () => { await dash.click('#ledQuick'); };
  const quickLocked = () => dash.locator('#ledQuick').isDisabled();

  // 0) karaoke đang hát trên cửa sổ TV (để chứng minh stinger không đụng tới nó)
  await emitTv(tv, 'state', { snap: { state: 'PLAYING' } });
  await emitTv(tv, 'player', { type: 'load', mode: 'stream', key: 'k1', src: { video: { url: 'data:video/mp4;base64,AAAA' }, audio: null }, startMs: 0, volume: 70 });
  await tv.waitForTimeout(700);
  await tv.evaluate(() => { const v = document.querySelector('#vbox > video'); window.__kv = v; window.__ksrc = v && v.getAttribute('src'); });
  assert.ok(await tv.evaluate(() => !!window.__kv), 'karaoke đã nạp một <video> trên cửa sổ TV');
  const tv0 = await playerCmds(tv), dash0 = await playerCmds(dash);
  const kept = () => tv.evaluate(() => document.querySelector('#vbox > video') === window.__kv && window.__kv.getAttribute('src') === window.__ksrc);
  const transBefore = JSON.stringify(mixer.state().trans);

  // 1) cài đặt qua giao diện: Quick Play dùng Stinger 1, chọn file ô 1, cắt 400 ms
  await dash.click('#ledToggle'); await wait(100);
  await setFx('stinger1'); await pickSt(1, F1); await setCut(1, 400);
  assert.equal(settings.quickPlayFx, 'stinger1'); assert.equal(settings.stingers[0].file, F1); assert.equal(settings.stingers[0].cutMs, 400);

  // 2) soi clip A (chỉ vào Preview) rồi Quick Play: stinger che màn, clip A đổi hình đúng lúc cutMs
  await pickClip('a');
  assert.deepEqual(await ids(dash, '#ledPrev'), ['k_a'], 'Preview ở dashboard hiện clip A'); assert.deepEqual(await ids(tv, '#mixbox'), [], 'Preview chưa lên cửa sổ TV');
  assert.equal(await quickLocked(), false, 'có clip khác đang soi: Quick Play mở');
  await watch(tv, '#mixbox', 'k_a'); await watch(dash, '#mixbox', 'k_a'); await quick(); await wait(120);
  assert.equal(takes().length, 1, 'main phát đúng 1 lệnh take');
  { const t = takes()[0].trans; assert.deepEqual([t.type, t.slot, t.cutMs, t.ms], ['stinger', 1, 400, 0], 'lệnh take kiểu stinger ô 1, cắt 400, ms 0'); assert.equal(t.url, urlOf[F1], 'url stinger là địa chỉ cục bộ (proxy)'); assert.ok(!JSON.stringify(takes()[0]).includes('D:\\\\') && !JSON.stringify(takes()[0]).includes('whoosh.webm'), 'lệnh gửi cửa sổ KHÔNG chứa đường dẫn trên máy'); }
  assert.equal(await stOn(), true, 'TV: stinger hiện'); assert.equal(await stSrc(), urlOf[F1]);
  assert.deepEqual(await shownIds(tv, '#mixbox'), [], 'TV: trước điểm cắt clip A CHƯA hiện (đã tải sẵn, ẩn)'); assert.deepEqual(await ids(tv, '#mixbox'), ['k_a'], 'TV: lớp chờ clip A đã dựng sẵn');
  assert.deepEqual(await shownIds(dash, '#mixbox'), [], 'Program ở dashboard: cũng chưa hiện trước cutMs'); assert.equal(mixer.state().onAir, 'CLIP'); assert.equal(mixer.state().program.clipId, 'k_a');
  await wait(1700);
  { const w = await got(tv); assert.ok(w.shown, 'TV: clip A đã hiện'); assert.ok(w.shown.cur * 1000 >= 400 - 30, 'TV: đổi hình khi stinger chạy tới ≥ 400 ms (đo = ' + Math.round(w.shown.cur * 1000) + ')'); assert.ok(w.shown.cur * 1000 <= 400 + 300, 'TV: không trễ quá 300 ms (' + Math.round(w.shown.cur * 1000) + ')'); assert.ok(w.gone > w.shown.at, 'TV: stinger ẩn SAU khi đổi hình'); }
  { const w = await got(dash); assert.ok(w.shown && w.shown.at >= 400 - 60 && w.shown.at <= 400 + 450, 'Program ở dashboard (không có video) đổi hình ≈ cutMs: ' + (w.shown && Math.round(w.shown.at)) + ' ms'); assert.equal(w.sawStinger, false, 'dashboard không có stinger'); }
  assert.equal(await stOn(), false, 'hết video: stinger ẩn'); assert.equal(await stSrc(), null, 'dọn nguồn stinger');
  assert.deepEqual(await shownIds(tv, '#mixbox'), ['k_a']); assert.deepEqual(await ids(dash, '#ledPrev'), ['k_a'], 'Preview vẫn nguyên (stinger chỉ chạy ở Program)');
  assert.equal(JSON.stringify(mixer.state().trans), transBefore, 'kiểu chuyển cảnh mặc định (nút FADE) không bị Stinger đổi');
  if (shots) await dash.screenshot({ path: path.join(shots, 'led-stinger-chain-1920x1080.png') });

  // 3) cùng clip đang lên sóng: Quick Play khoá, không có stinger mới
  assert.equal(await quickLocked(), true, 'clip A đang lên sóng: Quick Play khoá'); assert.equal(takes().length, 1);

  // 4) Stinger 2 với điểm cắt khác (900 ms): clip B đổi hình muộn hơn rõ rệt
  await pickSt(2, F2); await setCut(2, 900); await setFx('stinger2');
  await pickClip('b'); await watch(tv, '#mixbox', 'k_b'); await quick(); await wait(1900);
  { const t = takes()[1].trans; assert.deepEqual([t.slot, t.cutMs, t.url], [2, 900, urlOf[F2]], 'lệnh take dùng ô 2'); }
  { const w = await got(tv); assert.ok(w.shown && w.shown.cur * 1000 >= 900 - 30 && w.shown.cur * 1000 <= 900 + 300, 'TV: ô 2 đổi hình ở ≈ 900 ms (' + (w.shown && Math.round(w.shown.cur * 1000)) + ')'); }
  assert.deepEqual(await shownIds(tv, '#mixbox'), ['k_b']); assert.equal(await stOn(), false);

  // 5) điểm cắt DÀI HƠN video (5000 ms > ≈1,2 giây): đổi hình khi video hết, không chờ 5 giây
  await setCut(2, 5000); await pickClip('a'); await watch(tv, '#mixbox', 'k_a'); await quick(); await wait(2600);
  { const w = await got(tv); assert.ok(w.shown, 'cutMs > độ dài video: clip vẫn đổi hình khi video hết'); assert.ok(w.shown.at < 2400, 'không chờ tới 5 giây (' + Math.round(w.shown.at) + ' ms)'); assert.ok(w.shown.at > 800, 'nhưng cũng không đổi hình ngay (' + Math.round(w.shown.at) + ' ms)'); }
  assert.deepEqual(await shownIds(tv, '#mixbox'), ['k_a']); assert.equal(await stOn(), false, 'stinger đã ẩn');

  // 6) ô trống / file mất: Quick Play tự chạy Fade, KHÔNG có stinger (không treo, không báo lỗi)
  await clearSt(2); await pickClip('b'); await watch(tv, '#mixbox', 'k_b'); await quick(); await wait(1300);
  { const t = takes()[takes().length - 1].trans; assert.equal(t.type, 'fade', 'Stinger 2 chưa có file -> Fade'); assert.ok(!t.url, 'lệnh Fade không mang url'); }
  { const w = await got(tv); assert.equal(w.sawStinger, false, 'ô trống: stinger không hề hiện'); assert.ok(w.shown, 'clip B vẫn lên sóng'); }
  gone.add(F1); await setFx('stinger1'); await pickClip('a'); await watch(tv, '#mixbox', 'k_a'); await quick(); await wait(1300);
  { const t = takes()[takes().length - 1].trans; assert.equal(t.type, 'fade', 'file Stinger 1 đã mất -> Fade'); assert.equal((await got(tv)).sawStinger, false); assert.deepEqual(await shownIds(tv, '#mixbox'), ['k_a']); }
  gone.clear();

  // 7) bài karaoke MỚI giữa lúc stinger: về Karaoke, stinger tắt, clip chờ bị bỏ, không đổi hình thừa sau cutMs
  await setCut(1, 900); await pickClip('b'); await quick(); await wait(250);
  assert.equal(await stOn(), true, 'stinger đang chạy'); assert.deepEqual(await shownIds(tv, '#mixbox'), ['k_a'], 'clip B chưa hiện (hình cũ A còn)');
  mixer.lastSongKey = 'k1'; assert.equal(mixer.onNewSong('k2', state.autoK), true, 'bài mới -> về Karaoke'); await wait(300);
  assert.equal(await stOn(), false, 'stinger tắt ngay khi về Karaoke'); assert.equal(mixer.state().onAir, 'K');
  await wait(1200); assert.deepEqual(await ids(tv, '#mixbox'), [], 'TV: không còn lớp clip (không đổi hình thừa lúc cutMs tới)'); assert.deepEqual(await ids(dash, '#mixbox'), [], 'Program dashboard cũng sạch');
  assert.equal(await dash.locator('#ledStat').textContent(), 'KARAOKE');

  // 8) cửa sổ TV mở giữa lúc stinger (vd. mới cắm HDMI): nhận sync → đúng clip đang lên sóng, không stinger dở dang
  await pickClip('a'); await quick(); await wait(250);
  const tv2 = await openTv(); pages.push(tv2);
  await emitTv(tv2, 'mixer', mixer.syncCmd()); await tv2.waitForTimeout(400);
  assert.deepEqual(await ids(tv2, '#mixbox'), ['k_a'], 'cửa sổ TV mới dựng đúng clip đang lên sóng'); assert.equal(await tv2.evaluate(() => document.getElementById('stingerVid').hidden), true, 'cửa sổ mới không có stinger dở');
  await tv2.waitForTimeout(1500); assert.deepEqual(await ids(tv2, '#mixbox'), ['k_a'], 'qua điểm cắt: vẫn đúng một clip'); assert.equal(await tv2.evaluate(() => document.getElementById('stingerVid').hidden), true);
  await wait(300); assert.equal(await stOn(), false, 'cửa sổ chính: stinger đã xong');
  pages.pop(); await tv2.close();

  // 9) suốt chuỗi: karaoke không bị đụng (cùng <video>, cùng src), không lệnh nào tới trình phát; không lỗi JS
  assert.ok(await kept(), 'cuối chuỗi: karaoke vẫn cùng một <video>, cùng src');
  assert.equal(await playerCmds(tv), tv0, 'cửa sổ TV không phát sinh lệnh trình phát'); assert.equal(await playerCmds(dash), dash0, 'dashboard không phát sinh lệnh trình phát');
  assert.ok(state.calls.every(m => !/^(pause|resume|skip|playNow|setDuck|fadeOut|changeVolume)/i.test(m)), 'giao diện không gọi lệnh nhạc nào');
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close(); srv.close();
  console.log('13.15 chuỗi Stinger dashboard → main/mixer → cửa sổ TV (Stinger 1/2 đổi hình đúng cutMs đo bằng currentTime, Program dashboard cùng nhịp, Preview không đụng, cutMs dài hơn video, ô trống/file mất -> Fade, cùng clip khoá, bài mới giữa chừng, cửa sổ mở sau, không lộ đường dẫn, karaoke không bị đụng): đạt');
})().catch(e => { console.error(e); process.exit(1); });

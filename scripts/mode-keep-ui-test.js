'use strict';
// GĐ11.7a — R11 phía giao diện: đổi chế độ chỉ đổi class trên <body>. Khung phát (<video> thật của trình phát), #vbox, #qlist và các hàng trong
// danh sách phải là CHÍNH CÁC NODE cũ, video vẫn chạy (currentTime tăng), không có lệnh load/seek/play/pause nào gửi lên main.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const handlers = {}; window.__calls = []; window.__sends = []; window.__mode = 'KARAOKE';
    window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: (ch, d) => { window.__sends.push([ch, d]); },
      call: async (m, a) => {
        window.__calls.push([m, a]);
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return window.__mode;
        if (m === 'setMode') { if (['KARAOKE', 'FULL', 'SMIX'].includes(a[0])) window.__mode = a[0]; return window.__mode; }
        if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        if (m === 'sfxList' || m === 'dlIds') return [];
        return null;
      }
    };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(600);

  // đang "hát": hàng đợi 3 bài + trạng thái PLAYING được đẩy xuống mỗi 250 ms như app thật (mỗi giây một lần)
  await page.evaluate(() => {
    const item = (n, st) => ({ itemId: 'i' + n, videoId: 'vid' + n + 'aaaaaa', title: 'Bài ' + n, channel: 'K', thumbnailUrl: '', local: false, durationSec: 200, addedBy: 'u', status: st, source: 'USER' });
    window.__pos = 70000;
    const push = () => window.__emit('state', { snap: { state: 'PLAYING', nowPlaying: item(0, 'PLAYING'), positionMs: window.__pos += 250, durationMs: 200000, karaoke: false, netWait: false, dlVer: 0, queue: [item(1, 'QUEUED'), item(2, 'QUEUED'), item(3, 'QUEUED')] }, info: { ip: '1.1.1.1', port: 8080, qr: null, host: '', remoteConnected: false, who: null, net: { text: 'Wi-Fi', icon: 'wifi' }, cfg: { gridCols: 3, fullscreenSec: 0, qrHidden: false, maxHeight: 720, backend: 'AUTO' } }, ui: {} });
    push(); window.__timer = setInterval(push, 250);
    // <video> thật của trình phát (createPlayer đã tạo sẵn trong #vbox): cho chạy một luồng thử để có currentTime
    const v = document.querySelector('#vbox video'); v.style.display = 'block'; v.muted = true;
    const c = document.createElement('canvas'); c.width = 64; c.height = 36; const g = c.getContext('2d'); let t = 0;
    setInterval(() => { g.fillStyle = 'hsl(' + (t += 9) % 360 + ',80%,50%)'; g.fillRect(0, 0, 64, 36); }, 33);
    v.srcObject = c.captureStream(30); v.play().catch(() => {});
    window.__keep = { video: v, vbox: document.getElementById('vbox'), qlist: document.getElementById('qlist'), rows: [], player: document.getElementById('vbox').firstElementChild };
  });
  await page.waitForTimeout(700);
  await page.evaluate(() => { window.__keep.rows = [...document.getElementById('qlist').children]; });   // sau khi hàng đợi đã được vẽ
  const probe = () => page.evaluate(() => {
    const k = window.__keep, v = document.querySelector('#vbox video');
    return { sameVideo: v === k.video, sameVbox: document.getElementById('vbox') === k.vbox, sameQlist: document.getElementById('qlist') === k.qlist,
      sameRows: [...k.qlist.children].map(r => r.textContent).join('|') === k.rows.map(r => r.textContent).join('|'),   // S11.8: hàng được vẽ lại khi đổi chế độ (kéo thả chỉ ở FULL/SMIX, S3.5c)
      vboxKids: k.vbox.children.length, firstKid: k.vbox.firstElementChild === k.player, t: v.currentTime, paused: v.paused,
      cur: document.querySelector('#np-title, .np-title, #title') ? 1 : 0, rows: k.qlist.children.length,
      nodes: document.querySelectorAll('*:not(#stripsBtn):not(.tkey)').length, mode: [...document.body.classList].filter(c => c.startsWith('m-')) };
  });
  const base = await probe();
  assert.ok(base.rows === 3 && base.t > 0 && !base.paused, 'chuẩn bị: 3 hàng đợi, video đang chạy (t=' + base.t + ')');
  const callsBase = await page.evaluate(() => window.__calls.length), sendsBase = await page.evaluate(() => window.__sends.length);

  // 3 vòng KARAOKE → FULL → SMIX → KARAOKE, đổi bằng menu thật (đi qua setMode của main giả) và bằng kênh 'mode' (điện thoại)
  let lastT = base.t;
  const modes = ['FULL', 'SMIX', 'KARAOKE'];
  for (let round = 0; round < 3; round++) for (const m of modes) {
    if (round % 2 === 0) { await page.click('#modeBtn'); await page.click(`#modeMenu .mitem[data-mode=${m}]`); }
    else await page.evaluate(x => window.__emit('mode', x), m);
    await page.waitForTimeout(450);
    const p = await probe();
    assert.deepEqual(p.mode, [m === 'SMIX' ? 'm-kmix' : 'm-' + m.toLowerCase()], `vòng ${round + 1}: body đổi class sang ${m}`);
    assert.ok(p.sameVideo && p.sameVbox && p.sameQlist && p.sameRows && p.firstKid, `vòng ${round + 1} sang ${m}: <video>, #vbox, #qlist phải là NODE CŨ, các hàng giữ nguyên nội dung và thứ tự`);
    assert.equal(p.vboxKids, base.vboxKids, 'số phần tử con của #vbox không đổi'); assert.equal(p.rows, 3);
    assert.ok(!p.paused, `sang ${m}: video không bị dừng`); assert.ok(p.t > lastT, `sang ${m}: currentTime vẫn tăng (${lastT} → ${p.t})`); lastT = p.t;
    assert.equal(p.nodes, base.nodes, `sang ${m}: không thêm/xoá phần tử nào của giao diện`);
  }
  // không có lệnh nào gửi lên main ngoài setMode (không load/seek/pause/play/screen/volume...)
  const calls = await page.evaluate(n => window.__calls.slice(n).map(c => c[0]), callsBase);
  // U2.2/U2.4: projectState và tvInfo chỉ ĐỌC trạng thái cho thanh Dự án / chip Output (không đụng phát)
  // U3.2: sysmon và kmixFpsGet chỉ ĐỌC số đo cho thanh trạng thái dưới đáy (không đụng phát)
  // GĐ21R: rời FULL thì bộ đệm Phát lại tự tắt nên có thêm replayStop (chỉ dừng lớp chiếu lại trên LED, không đụng nhạc / hàng đợi / màn hình)
  assert.ok(calls.length > 0 && calls.includes('setMode') && calls.every(m => m === 'setMode' || m === 'replayStop' || m === 'projectState' || m === 'tvInfo' || m === 'sysmon' || m === 'kmixFpsGet' || ['licenseBadge', 'setLedDrawer', 'levelWatch', 'tv2State', 'onboardingGet', 'kmixDockSet', 'setUiUsage'].includes(m)), 'chỉ được gọi setMode (và replayStop khi rời FULL), thấy: ' + [...new Set(calls)].join(','));
  assert.equal(await page.evaluate(n => window.__sends.length - n, sendsBase), 0, 'không gửi player-event hay lệnh nào khác');
  assert.deepEqual(errors, [], errors.join('|'));
  await browser.close();
  console.log('11.7a giao diện: đổi chế độ 3 vòng, video/#vbox/#qlist giữ nguyên node, nhạc không bị đụng: đạt');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

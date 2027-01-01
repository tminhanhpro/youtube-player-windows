'use strict';
require('./lib-console-led');
// GĐ13.9 — test giao diện NỐI CẢ CHUỖI bằng Chromium thật: bấm nút ở ngăn "Bàn LED" (dashboard, FULL) → main/mixer.js THẬT → cửa sổ TV (tv.html) thật.
// Các test 13.4–13.8 kiểm từng đoạn riêng; bài này kiểm đoạn nối: cut → #mixbox hiện, ftb → #ftb tối, về Karaoke → hộp sạch, cửa sổ TV mở sau vẫn đúng cảnh,
// bài mới tự về Karaoke (bật/tắt), và karaoke đang hát KHÔNG bị đụng (cùng một <video>, không có lệnh nào tới trình phát) — R11.
const path = require('path'), http = require('http'), assert = require('assert');
const { chromium } = require('playwright');
const { Mixer, normClip } = require('../main/mixer');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');

(async () => {
  const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'image/png' }); r.end(PNG); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + srv.address().port + '/c.png';
  const browser = await chromium.launch(), errors = [];
  const tvs = [];   // các cửa sổ TV đang mở: main phát lệnh `mixer` tới tất cả (như broadcast thật)
  let dash = null;
  const mixer = new Mixer(cmd => { for (const p of [dash, ...tvs]) if (p) p.evaluate(c => window.__emit('mixer', c), cmd).catch(() => {}); });
  const state = { ledAutoK: true, drawer: false, calls: [] };

  // ---- cửa sổ TV (main giả như tv-mixer-test.js) ----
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
  // ---- dashboard ở FULL, nói chuyện với Mixer thật ----
  dash = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  dash.on('pageerror', e => errors.push('dash: ' + e));
  await dash.exposeFunction('__main', async (m, a) => {
    state.calls.push([m, a]);
    switch (m) {
      case 'mixerSync': return mixer.syncCmd();
      case 'getLedDrawer': return state.drawer;
      case 'setLedDrawer': state.drawer = a[0] === true; return state.drawer;
      case 'getLedAutoK': return state.ledAutoK;
      case 'setLedAutoK': state.ledAutoK = a[0] !== false; return state.ledAutoK;
      case 'ledPickClip': return mixer.doPreview(normClip({ id: 'k_thu', name: 'Clip thử', kind: 'image', path: 'x', url }));
      case 'mixerCut': return mixer.cut(a[0]);
      case 'mixerTake': return mixer.take(a[0], a[1]);
      case 'mixerToK': return mixer.toK(a[0]);
      case 'mixerFtb': return mixer.ftb(a[0], a[1]);
      case 'mixerSetTrans': return mixer.setTrans(a[0]);
      case 'mixerTbar': return mixer.tbar(a[0], a[1]);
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
        if (m === 'getMode') return 'FULL';
        if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        if (m === 'sfxList' || m === 'dlIds') return [];
        if (['mixerSync', 'getLedDrawer', 'setLedDrawer', 'getLedAutoK', 'setLedAutoK', 'ledPickClip', 'mixerCut', 'mixerTake', 'mixerToK', 'mixerFtb', 'mixerSetTrans', 'mixerTbar'].includes(m)) return window.__main(m, a || []);
        return null;
      }
    };
  });
  await dash.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await dash.waitForTimeout(500);
  const tv = await openTv(); tvs.push(tv);
  const wait = ms => dash.waitForTimeout(ms);
  const ids = (p, sel) => p.evaluate(s => [...document.querySelectorAll(s + ' .mx-layer')].map(l => l.dataset.clip), sel);
  const ftbOp = p => p.evaluate(() => Math.round(parseFloat(getComputedStyle(document.getElementById('ftb')).opacity) * 100) / 100);
  const emitTv = (p, ch, d) => p.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
  const playerCmds = async p => (await p.evaluate(() => window.__sent || window.__sends || [])).filter(m => m[0] === 'player-event' && m[1].kind !== 'pos').length;   // 'pos' là nhịp báo vị trí định kỳ của chính trình phát

  // 0) karaoke đang hát trên cửa sổ TV (video thật là dữ liệu giả, chỉ để có một <video> giữ nguyên)
  await emitTv(tv, 'state', { snap: { state: 'PLAYING' } });
  await emitTv(tv, 'player', { type: 'load', mode: 'stream', key: 'k1', src: { video: { url: 'data:video/mp4;base64,AAAA' }, audio: null }, startMs: 0, volume: 70 });
  await tv.waitForTimeout(700);
  await tv.evaluate(() => { const v = document.querySelector('#vbox > video'); window.__kv = v; window.__ksrc = v && v.getAttribute('src'); });
  assert.ok(await tv.evaluate(() => !!window.__kv), 'karaoke đã nạp một <video> trên cửa sổ TV');
  const tv0 = await playerCmds(tv), dash0 = await playerCmds(dash);
  const kept = async () => tv.evaluate(() => document.querySelector('#vbox > video') === window.__kv && window.__kv.getAttribute('src') === window.__ksrc);

  // 1) mở ngăn Bàn LED, chọn clip: chỉ vào Preview, cửa sổ TV chưa đổi gì
  await dash.click('#ledToggle'); await wait(100);
  await dash.click('#ledPick'); await wait(400);
  assert.deepEqual(await ids(dash, '#ledPrev'), ['k_thu'], 'Preview ở dashboard hiện clip');
  assert.deepEqual(await ids(tv, '#mixbox'), [], 'Preview KHÔNG lên cửa sổ TV');
  assert.equal(await ftbOp(tv), 0);

  // 2) CUT: dashboard bấm → main (Mixer thật) → cửa sổ TV hiện hộp clip, khung Program ở dashboard cũng hiện
  await dash.click('#ledCut'); await wait(350);
  assert.deepEqual(await ids(tv, '#mixbox'), ['k_thu'], 'CUT: #mixbox của cửa sổ TV hiện clip');
  assert.deepEqual(await ids(dash, '#mixbox'), ['k_thu'], 'CUT: khung Program trên dashboard hiện cùng clip');
  assert.ok(await tv.evaluate(() => { const l = document.querySelector('#mixbox .mx-layer'); return l && parseFloat(getComputedStyle(l).opacity) === 1; }), 'lớp clip hiện rõ (opacity 1)');
  assert.equal(mixer.state().onAir, 'CLIP');
  assert.ok(await kept(), 'karaoke vẫn là cùng một <video> (không dựng lại)');

  // 3) FTB: tối cả hai nơi sau thời gian FTB; bấm lại sáng lại; clip và karaoke vẫn nằm bên dưới
  await dash.click('#ledFtb'); await wait(1400);
  assert.equal(await ftbOp(tv), 1, 'FTB: #ftb của cửa sổ TV tối hẳn'); assert.equal(await ftbOp(dash), 1, 'FTB: khung Program ở dashboard cũng tối');
  assert.deepEqual(await ids(tv, '#mixbox'), ['k_thu'], 'FTB không gỡ clip');
  await dash.click('#ledFtb'); await wait(1400);
  assert.equal(await ftbOp(tv), 0, 'FTB tắt: sáng lại'); assert.equal(await ftbOp(dash), 0);

  // 4) cửa sổ TV mở SAU (vd. mới cắm HDMI) dựng lại đúng cảnh nhờ lệnh sync (main gửi khi `player-ready`, ở đây gửi tay như main.js)
  const tv2 = await openTv(); tvs.push(tv2);
  assert.deepEqual(await ids(tv2, '#mixbox'), [], 'cửa sổ mới chưa có gì trước khi nhận sync');
  await emitTv(tv2, 'mixer', mixer.syncCmd()); await tv2.waitForTimeout(350);
  assert.deepEqual(await ids(tv2, '#mixbox'), ['k_thu'], 'cửa sổ TV mở sau nhận sync và hiện đúng clip đang lên sóng');
  await tv2.close(); tvs.pop();

  // 5) Karaoke ↔ LED: về Karaoke (Fade 0,8 giây) → hộp clip sạch ở cả hai nơi; bấm lại → clip lên lại
  await dash.click('#ledK'); await wait(1200);
  assert.equal(mixer.state().onAir, 'K'); assert.deepEqual(await ids(tv, '#mixbox'), [], 'về Karaoke: hộp clip của cửa sổ TV sạch'); assert.deepEqual(await ids(dash, '#mixbox'), []);
  await dash.click('#ledK'); await wait(1300);
  assert.deepEqual(await ids(tv, '#mixbox'), ['k_thu'], 'Karaoke ↔ LED: lên lại bằng clip đang soi');

  // 6) bài karaoke MỚI bắt đầu (tuỳ chọn bật): Bàn LED tự về Karaoke; nạp lại cùng bài thì KHÔNG
  mixer.lastSongKey = 'k1';   // bài k1 đang hát từ đầu (main.js gọi onNewSong ở mỗi lệnh `load`)
  assert.equal(mixer.onNewSong('k1', state.ledAutoK), false, 'nạp lại cùng bài: không về Karaoke');
  await wait(300); assert.deepEqual(await ids(tv, '#mixbox'), ['k_thu'], 'cùng bài: clip còn nguyên');
  assert.equal(mixer.onNewSong('k2', state.ledAutoK), true, 'bài mới: về Karaoke'); await wait(1200);
  assert.deepEqual(await ids(tv, '#mixbox'), [], 'bài mới: hộp clip của cửa sổ TV sạch'); assert.equal(await dash.locator('#ledStat').textContent(), 'KARAOKE');
  // tắt tuỳ chọn trong ⚙ (qua giao diện) rồi lên LED lại: bài mới KHÔNG kéo về Karaoke
  await dash.click('#ledK'); await wait(1300); assert.deepEqual(await ids(tv, '#mixbox'), ['k_thu']);
  await dash.click('#ledGear'); await dash.click('#ledAutoK'); await wait(100); await dash.keyboard.press('Escape');
  assert.equal(state.ledAutoK, false, 'tuỳ chọn đã tắt qua giao diện');
  assert.equal(mixer.onNewSong('k3', state.ledAutoK), false, 'tắt tuỳ chọn: bài mới giữ nguyên hình LED'); await wait(300);
  assert.deepEqual(await ids(tv, '#mixbox'), ['k_thu'], 'tắt tuỳ chọn: clip còn nguyên');

  // 7) suốt chuỗi: karaoke không bị đụng (cùng <video>, cùng src), không có lệnh nào tới trình phát ở cả hai cửa sổ
  assert.ok(await kept(), 'cuối chuỗi: karaoke vẫn cùng một <video>, cùng src');
  assert.equal(await playerCmds(tv), tv0, 'cửa sổ TV không phát sinh lệnh trình phát'); assert.equal(await playerCmds(dash), dash0, 'dashboard không phát sinh lệnh trình phát');
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close(); srv.close();
  console.log('13.9 chuỗi nối dashboard → main/mixer → cửa sổ TV (preview không lên sóng, CUT, FTB, sync cửa sổ mở sau, Karaoke ↔ LED, bài mới tự về Karaoke bật/tắt, karaoke không bị đụng): đạt');
})().catch(e => { console.error(e); process.exit(1); });

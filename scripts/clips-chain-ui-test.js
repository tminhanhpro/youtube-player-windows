'use strict';
// GĐ14.11 — test giao diện NỐI CẢ CHUỖI lưới clip bằng Chromium thật: bấm ô ở lưới 12 clip (dashboard, FULL)
// → main/clips.js THẬT + main/mixer.js THẬT (có tải sẵn ô kế tiếp như main.js) → cửa sổ TV (tv.html) thật.
// Các test 14.3–14.10 kiểm từng đoạn riêng; bài này kiểm đoạn nối:
//   GO → #mixbox của TV hiện đúng clip · mặt ô chỉ soi trước (TV không đổi) · Alt+phím = GO ô tương ứng · menu ⋯ Cut ·
//   file mất / clip fx báo rõ, không phát lệnh · đổi tab · Lặp/Tiếng ghi vào lưới · xoá clip đang chiếu không làm hỏng cảnh ·
//   cửa sổ TV mở sau nhận sync · về Karaoke · và suốt chuỗi karaoke đang hát KHÔNG bị đụng (cùng một <video>, không lệnh trình phát) — R11.
const path = require('path'), fs = require('fs'), os = require('os'), http = require('http'), assert = require('assert');
const { chromium } = require('playwright');
const { Mixer, prepClip } = require('../main/mixer');
const { Clips } = require('../main/clips');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clipchain-'));
  const mk = n => { const p = path.join(dir, n); fs.writeFileSync(p, PNG); return p; };
  const A = mk('a.png'), B = mk('b.png'), C = mk('c.png'), D = mk('d.png'), GONE = mk('gone.png');
  const m = {}; const clips = new Clips({ get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } });
  const tab1 = clips.list().tabs[0].id, tab2 = clips.list().tabs[1].id;
  const f1 = clips.clipFill(tab1, 0, [A, B, GONE]); const idA = f1.added[0].clip.id, idB = f1.added[1].clip.id, idGone = f1.added[2].clip.id;
  clips.clipSet(tab1, 5, { type: 'fx', fxId: 'da_xoa' });   // 19.4: hiệu ứng không còn = clip hỏng
  const f2 = clips.clipFill(tab2, 0, [C, D]); const idC = f2.added[0].clip.id;
  fs.unlinkSync(GONE);

  const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'image/png' }); r.end(PNG); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;

  const browser = await chromium.launch(), errors = [];
  const tvs = []; let dash = null;
  // giống main.js: lệnh mixer đi tới mọi cửa sổ; clip dựng qua prepClip (kiểm file thật), ô kế tiếp được tải sẵn
  const ledClip = c => prepClip(c, { isAbs: p => path.isAbsolute(p), kindOf: () => 'image', isFile: p => fs.statSync(p).isFile(), urlFor: p => base + '/' + path.basename(p) });
  const mixer = new Mixer(cmd => { for (const p of [dash, ...tvs]) if (p) p.evaluate(c => window.__emit('mixer', c), cmd).catch(() => {}); });
  mixer.nextOf = id => { const n = clips.nextAfter(id); const c = n && ledClip({ id: n.id, name: n.name, path: n.file || '', loop: n.loop, audio: n.audio }); return c ? [c] : []; };
  const state = { drawer: true, calls: [] };
  const pushClips = () => dash.evaluate(d => window.__emit('clips-list', d), clips.list()).catch(() => {});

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

  dash = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  dash.on('pageerror', e => errors.push('dash: ' + e));
  await dash.exposeFunction('__main', async (mm, a) => {
    state.calls.push([mm, a]);
    switch (mm) {
      case 'mixerSync': return mixer.syncCmd();
      case 'getLedDrawer': return state.drawer;
      case 'setLedDrawer': state.drawer = a[0] === true; return state.drawer;
      case 'clipsList': return clips.list();
      case 'clipTake': {   // giống methods.clipTake của main.js
        const f = clips.find(a[0]); if (!f) return null;
        const c = ledClip({ id: f.clip.id, name: f.clip.name, path: f.clip.file || '', loop: f.clip.loop, audio: f.clip.audio }); if (!c) return null;
        return a[1] === 'cut' ? mixer.cut(c) : a[1] === 'preview' ? mixer.doPreview(c) : mixer.take(c, null);
      }
      case 'clipUpdate': { const r = clips.clipUpdate(a[0], a[1], a[2]); if (r.clip) await pushClips(); return r; }
      case 'clipClear': { const r = clips.clipClear(a[0], a[1]); if (r.ok) await pushClips(); return r; }
      case 'mixerToK': return mixer.toK(a[0]);
      case 'mixerCut': return mixer.cut(a[0]);
      case 'mixerTake': return mixer.take(a[0], a[1]);
      default: return null;
    }
  });
  await dash.addInitScript(() => {
    const handlers = {}; window.__sends = [];
    window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    const own = ['mixerSync', 'getLedDrawer', 'setLedDrawer', 'clipsList', 'clipTake', 'clipUpdate', 'clipClear', 'mixerToK', 'mixerCut', 'mixerTake'];
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: (ch, d) => { window.__sends.push([ch, d]); }, pathFor: () => '',
      call: async (mm, a) => {
        if (mm === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (mm === 'getMode') return 'FULL';
        if (mm === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        if (mm === 'sfxList' || mm === 'dlIds') return [];
        if (own.includes(mm)) return window.__main(mm, a || []);
        return null;
      }
    };
  });
  await dash.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await dash.waitForTimeout(600);
  const tv = await openTv(); tvs.push(tv);

  const wait = ms => dash.waitForTimeout(ms);
  const cell = i => dash.locator('#clipGrid [data-slot="' + i + '"]');
  const ids = (p, sel) => p.evaluate(s => [...document.querySelectorAll(s + ' .mx-layer')].map(l => l.dataset.clip), sel);
  const emitTv = (p, ch, d) => p.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
  const toast = () => dash.locator('#toast').textContent();
  const takes = () => state.calls.filter(c => c[0] === 'clipTake');
  const playerCmds = async p => (await p.evaluate(() => window.__sent || window.__sends || [])).filter(x => x[0] === 'player-event' && x[1].kind !== 'pos').length;

  // 0) karaoke đang hát trên cửa sổ TV (một <video> để theo dõi suốt chuỗi)
  await emitTv(tv, 'state', { snap: { state: 'PLAYING' } });
  await emitTv(tv, 'player', { type: 'load', mode: 'stream', key: 'k1', src: { video: { url: 'data:video/mp4;base64,AAAA' }, audio: null }, startMs: 0, volume: 70 });
  await tv.waitForTimeout(700);
  await tv.evaluate(() => { const v = document.querySelector('#vbox > video'); window.__kv = v; window.__ksrc = v && v.getAttribute('src'); });
  assert.ok(await tv.evaluate(() => !!window.__kv), 'karaoke đã nạp một <video> trên cửa sổ TV');
  const tv0 = await playerCmds(tv), dash0 = await playerCmds(dash);
  const kept = () => tv.evaluate(() => document.querySelector('#vbox > video') === window.__kv && window.__kv.getAttribute('src') === window.__ksrc);

  // 1) ngăn Bàn LED đang mở (FULL): lưới hiện đủ 12 ô, 3 tab; chưa có gì lên sóng
  assert.ok(await dash.locator('#clipBox').isVisible(), 'lưới clip hiện khi ngăn mở ở FULL');
  assert.equal(await dash.locator('#clipGrid [data-slot]').count(), 16, 'đủ 16 ô');
  assert.equal(await dash.locator('#clipTabs .cliptab').count(), 3, '3 tab mặc định');
  assert.deepEqual(await ids(tv, '#mixbox'), [], 'chưa có clip nào trên cửa sổ TV');

  // 2) mặt ô = chỉ soi trước: Preview ở dashboard có clip, cửa sổ TV KHÔNG đổi
  await cell(0).locator('.cface').click(); await wait(400);
  assert.deepEqual(await ids(dash, '#ledPrev'), [idA], 'mặt ô: clip vào Preview');
  assert.deepEqual(await ids(tv, '#mixbox'), [], 'mặt ô: cửa sổ TV chưa đổi');
  assert.equal(await cell(0).evaluate(e => e.classList.contains('prev')), true, 'ô đang soi trước tô xanh');
  assert.equal(mixer.state().onAir, 'K');

  // 3) GO: dashboard → main → Mixer thật → cửa sổ TV hiện đúng clip; khung Program ở dashboard cũng hiện; ô tô đỏ
  await cell(0).locator('.cgo').click(); await wait(1300);
  assert.deepEqual(await ids(tv, '#mixbox'), [idA], 'GO: #mixbox của cửa sổ TV hiện clip A');
  assert.deepEqual(await ids(dash, '#mixbox'), [idA], 'GO: khung Program trên dashboard hiện cùng clip');
  assert.equal(mixer.state().onAir, 'CLIP'); assert.equal(mixer.state().program.clipId, idA);
  assert.equal(await cell(0).evaluate(e => e.classList.contains('live')), true, 'ô đang chiếu tô đỏ');
  assert.equal(await dash.locator('#ledStat').textContent(), 'LED: ' + clips.find(idA).clip.name, 'thanh Bàn LED ghi tên clip đang chiếu');
  assert.ok(await kept(), 'GO: karaoke vẫn là cùng một <video>');

  // ảnh nghiệm thu giao diện (R10): LED_SHOT=1 → docs/nghiem-thu/. Lưới đang có clip đang chiếu (đỏ), đang soi trước (xanh), ô trống, ô \"Bị mất\", ô hiệu ứng
  if (process.env.LED_SHOT) {
    const shots = path.join(__dirname, '..', 'docs', 'nghiem-thu'); fs.mkdirSync(shots, { recursive: true });
    await cell(1).locator('.cface').click(); await wait(300);
    await dash.screenshot({ path: path.join(shots, 'gd14-luoi-clip-1920x1080.png') });
    await dash.setViewportSize({ width: 1280, height: 720 }); await wait(400);
    await dash.screenshot({ path: path.join(shots, 'gd14-luoi-clip-1280x720.png') });
    await dash.setViewportSize({ width: 1920, height: 1080 }); await wait(400);
  }

  // 4) Alt+2 = GO ô 2 (clip B): chuyển cảnh Fade, xong thì chỉ còn B
  await dash.keyboard.press('Alt+2'); await wait(400);
  // S4.6: phím tắt mặc định chỉ đưa lên Preview, TV chưa đổi; GO bằng nút của ô
  assert.deepEqual(await ids(dash, '#ledPrev'), [idB], 'Alt+2: clip B vào Preview');
  assert.deepEqual(await ids(tv, '#mixbox'), [idA], 'Alt+2: cửa sổ TV chưa đổi');
  await cell(1).locator('.cgo').click(); await wait(1400);
  assert.deepEqual(await ids(tv, '#mixbox'), [idB], 'Alt+2: cửa sổ TV chỉ còn clip B sau chuyển cảnh');
  assert.equal(await cell(1).evaluate(e => e.classList.contains('live')), true); assert.equal(await cell(0).evaluate(e => e.classList.contains('live')), false, 'A hết tô đỏ');
  // ô trống (Alt+4) chỉ báo, không phát lệnh
  const n0 = takes().length; await dash.keyboard.press('Alt+4'); await wait(150);
  assert.equal(takes().length, n0, 'Alt+4 (ô trống): không gửi lệnh'); assert.ok((await toast()).includes('trống'), 'báo ô còn trống');

  // 5) ⋯ → Lặp / Tiếng ghi vào lưới (clip lưu ở main), rồi Cut: lên LED ngay
  await cell(1).locator('.cmore').click(); await wait(100);
  assert.equal(await dash.locator('#clipMLoop').getAttribute('aria-checked'), 'true', 'mặc định Lặp bật');
  await dash.click('#clipMLoop'); await wait(200);
  assert.equal(clips.find(idB).clip.loop, false, 'tắt Lặp đã ghi vào lưới ở main');
  assert.equal(await dash.locator('#clipMenu').isVisible(), true, 'menu còn mở sau khi bật/tắt');
  await dash.click('#clipMAudio'); await wait(200);
  assert.equal(clips.find(idB).clip.audio, true, 'bật Tiếng đã ghi vào lưới ở main');
  await dash.keyboard.press('Escape'); await wait(100);
  assert.equal(await dash.locator('#clipMenu').isHidden(), true, 'Escape đóng menu ⋯');
  await cell(0).locator('.cmore').click(); await wait(100); await dash.click('#clipMCut'); await wait(300);
  assert.deepEqual(await ids(tv, '#mixbox'), [idA], 'Cut: clip A lên ngay, không chuyển cảnh');
  assert.equal(takes().pop()[1][1], 'cut');

  // 6) file mất / clip fx: báo rõ, KHÔNG phát lệnh lên cửa sổ TV, cảnh đang chiếu giữ nguyên
  assert.equal(await cell(2).evaluate(e => e.classList.contains('miss')), true, 'ô file mất có dấu "Bị mất"');
  const n1 = takes().length; await cell(2).locator('.cgo').click(); await wait(200);
  assert.equal(takes().length, n1, 'file mất: không gửi clipTake'); assert.ok((await toast()).includes('mất'), 'báo file bị mất');
  await cell(5).locator('.cgo').click(); await wait(300);
  assert.ok((await toast()).includes('không còn trong app'), 'clip fx mất hiệu ứng: báo rõ');
  assert.deepEqual(await ids(tv, '#mixbox'), [idA], 'cảnh đang chiếu giữ nguyên sau khi bấm ô hỏng');

  // 7) đổi sang tab 2: GO clip ở tab khác vẫn lên LED
  await dash.locator('#clipTabs .cliptab').nth(1).click(); await wait(200);
  assert.equal(await cell(0).locator('.cface').count(), 1, 'tab 2 có clip ở ô 1');
  await cell(0).locator('.cgo').click(); await wait(1400);
  assert.deepEqual(await ids(tv, '#mixbox'), [idC], 'GO ở tab 2: cửa sổ TV hiện clip C');
  await dash.locator('#clipTabs .cliptab').nth(0).click(); await wait(200);
  assert.equal(await cell(0).evaluate(e => e.classList.contains('live')), false, 'quay lại tab 1: ô A không còn tô đỏ (clip đang chiếu nằm ở tab 2)');

  // 8) cửa sổ TV mở SAU (mới cắm HDMI) dựng lại đúng cảnh nhờ lệnh sync
  const tv2 = await openTv(); tvs.push(tv2);
  assert.deepEqual(await ids(tv2, '#mixbox'), [], 'cửa sổ mới chưa có gì trước khi nhận sync');
  await emitTv(tv2, 'mixer', mixer.syncCmd()); await tv2.waitForTimeout(400);
  assert.deepEqual(await ids(tv2, '#mixbox'), [idC], 'cửa sổ TV mở sau hiện đúng clip đang lên sóng');
  await tv2.close(); tvs.pop();

  // 9) xoá khỏi lưới chính clip đang chiếu (tab 2): cảnh LED không vỡ, lưới cập nhật
  await dash.locator('#clipTabs .cliptab').nth(1).click(); await wait(200);
  await cell(0).locator('.cmore').click(); await wait(100); await dash.click('#clipMDel'); await wait(400);
  assert.equal(await cell(0).locator('.cface').count(), 0, 'ô đã được xoá khỏi lưới');
  assert.deepEqual(await ids(tv, '#mixbox'), [idC], 'clip đang chiếu vẫn còn trên TV đến khi đổi cảnh (không vỡ)');
  assert.equal(fs.existsSync(C), true, 'xoá khỏi lưới KHÔNG xoá file trên máy');

  // 10) về Karaoke: hộp clip sạch ở cả hai nơi; ô hết tô đỏ
  await dash.click('#ledK'); await wait(1300);
  assert.equal(mixer.state().onAir, 'K'); assert.deepEqual(await ids(tv, '#mixbox'), [], 'về Karaoke: hộp clip của cửa sổ TV sạch'); assert.deepEqual(await ids(dash, '#mixbox'), []);
  assert.equal(await dash.locator('#clipGrid .ledcell.live').count(), 0, 'không còn ô nào tô đỏ');

  // 11) suốt chuỗi: karaoke không bị đụng (cùng <video>, cùng src), không lệnh nào tới trình phát; không tràn; không lỗi JS
  assert.ok(await kept(), 'cuối chuỗi: karaoke vẫn cùng một <video>, cùng src');
  assert.equal(await playerCmds(tv), tv0, 'cửa sổ TV không phát sinh lệnh trình phát'); assert.equal(await playerCmds(dash), dash0, 'dashboard không phát sinh lệnh trình phát');
  assert.equal(await dash.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1), false, 'không tràn 1920×1080');
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close(); srv.close();
  console.log('14.11 chuỗi lưới clip → main (clips + mixer thật) → cửa sổ TV (mặt ô chỉ soi trước, GO, Alt+phím, Lặp/Tiếng, Cut, file mất/fx, đổi tab, sync cửa sổ mở sau, xoá clip đang chiếu, về Karaoke, karaoke không bị đụng): đạt');
})().catch(e => { console.error(e); process.exit(1); });

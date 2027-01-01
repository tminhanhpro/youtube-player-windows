'use strict';
// UX.7b (Chromium thật) — dải cảnh báo lỗi lúc đang diễn: hiện khi clip mất file / rút cáp HDMI / Ghi dừng vì lỗi; mỗi lỗi chỉ một lần; nút sửa chạy đúng lệnh;
// hộp nổi không che Master / Program; KARAOKE không bao giờ thấy (R15). Chạy: node scripts/showalerts-ui-test.js
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const R = f => 'file://' + path.join(__dirname, '..', 'renderer', f);
(async () => {
  const browser = await chromium.launch(), errors = [];
  const wait = (p, ms) => p.waitForTimeout(ms);
  const vis = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); return !!e && !e.hidden && e.getClientRects().length > 0; }, sel);
  async function dash(mode, opts) {
    const page = await browser.newPage({ viewport: (opts && opts.vp) || { width: 1920, height: 1080 } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(([mode, opts]) => {
      const hd = {}; window.__calls = [];
      if (opts && opts.beep) { try { localStorage.setItem('alBeep', '1'); } catch (e) {} }
      window.__emit = (c, d) => (hd[c] || []).forEach(f => f(d));
      window.ytp = {
        on: (c, f) => { (hd[c] = hd[c] || []).push(f); return () => {}; }, send: () => {},
        call: async (m, a) => {
          window.__calls.push(m + (a && a.length ? ':' + JSON.stringify(a) : ''));
          if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (m === 'getMode') return mode;
          if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
          if (m === 'sfxList' || m === 'dlIds') return [];
          if (m === 'getLedDrawer') return false;
          if (m === 'alertOffline') return a && a[0] === true ? { ok: true, count: 1, title: 'Bài đã tải' } : { count: 2 };
          if (m === 'setScreen') return a[0];
          if (m === 'getSettings') return { tvOutput: 'AUTO' };
          return null;
        }
      };
    }, [mode, opts || null]);
    await page.goto(R('dashboard.html')); await wait(page, 600);
    return page;
  }
  const rows = page => page.evaluate(() => [...document.querySelectorAll('#alertBar .arow')].map(r => ({ key: r.dataset.key, title: r.querySelector('b').textContent, acts: [...r.querySelectorAll('.abtn')].map(b => b.dataset.act) })));
  const info = (active, over) => Object.assign({ chip: { on: active, text: active ? 'Đang xuất 1920×1080' : 'Chưa xuất', tip: '' }, mode: 'AUTO', displays: [], target: active ? { n: 1, label: 'HDMI' } : null, lost: false, fullscreen: false, pickId: null }, over || {});

  // ---- FULL: không có lỗi thì không có dải
  {
    const page = await dash('FULL');
    assert.equal(await vis(page, '#alertBar'), false, 'bình thường: dải ẩn');

    // 1) rút cáp HDMI: đang xuất → hết màn ngoài
    await page.evaluate(i => window.__emit('tv-output', i), info(true)); await wait(page, 100);
    assert.equal(await vis(page, '#alertBar'), false, 'đang xuất bình thường: không báo');
    await page.evaluate(i => window.__emit('tv-output', i), info(false)); await wait(page, 150);
    assert.equal(await vis(page, '#alertBar'), true, 'rút cáp → dải hiện');
    let r = await rows(page); assert.equal(r.length, 1); assert.ok(/HDMI/.test(r[0].title)); assert.deepEqual(r[0].acts, ['reopen-led']);
    // chỉ báo một lần: phát lại cùng trạng thái nhiều lần vẫn một dòng
    for (let i = 0; i < 5; i++) await page.evaluate(i2 => window.__emit('tv-output', i2), info(false)); await wait(page, 100);
    assert.equal((await rows(page)).length, 1, 'không nhân bản / nhấp nháy');
    // S11.7i: khung Console — hộp nổi nằm trọn trong cửa sổ, không che cột Master và Program
    const hit = await page.evaluate(() => { const a = document.querySelector('#alertBar').getBoundingClientRect();
      const over = s => { const e = document.querySelector(s).getBoundingClientRect(); return !e.width || (a.left < e.right && a.right > e.left && a.top < e.bottom && a.bottom > e.top); };
      return { master: over('#masterPop'), program: over('.card.now'), inside: a.left >= 0 && a.top >= 0 && a.right <= innerWidth && a.bottom <= innerHeight }; });
    assert.deepEqual(hit, { master: false, program: false, inside: true }, 'vị trí hộp cảnh báo: ' + JSON.stringify(hit));
    // ✕ ẩn; lỗi còn thì không tự hiện lại
    await page.click('#alertBar .aclose'); await wait(page, 80); assert.equal(await vis(page, '#alertBar'), false, '✕ ẩn dải');
    await page.evaluate(i => window.__emit('tv-output', i), info(false)); await wait(page, 100);
    assert.equal(await vis(page, '#alertBar'), false, 'lỗi còn → không tự hiện lại');
    // cắm lại → về Màn chờ, rồi rút lần nữa thì báo lại (lỗi mới)
    await page.evaluate(() => { window.__calls.length = 0; });
    await page.evaluate(i => window.__emit('tv-output', i), info(true)); await wait(page, 300);
    assert.ok((await page.evaluate(() => window.__calls)).includes('setScreen:["STANDBY"]'), 'cắm lại cáp → tự về MÀN CHỜ');
    await page.evaluate(i => window.__emit('tv-output', i), info(false)); await wait(page, 150);
    assert.equal(await vis(page, '#alertBar'), true, 'rút lần nữa = lỗi mới → hiện lại');
    // «Mở lại LED» chạy đúng đường MỞ TV/LED
    await page.evaluate(() => { window.__calls.length = 0; }); await page.click('#alertBar [data-act="reopen-led"]'); await wait(page, 300);
    assert.ok((await page.evaluate(() => window.__calls)).includes('getSettings'), '«Mở lại LED» chạy đúng đường nút MỞ TV/LED (đọc cài đặt Output rồi mở)');
    // người dùng chủ động Tắt Output → không phải mất màn
    await page.evaluate(i => window.__emit('tv-output', i), info(true)); await wait(page, 200);
    await page.evaluate(i => window.__emit('tv-output', i), info(false, { mode: 'OFF' })); await wait(page, 150);
    assert.equal(await vis(page, '#alertBar'), false, 'Tắt Output chủ động → không báo');

    // 2) Ghi hình dừng vì lỗi → nút «Ghi lại»; dừng do người dùng thì không báo
    await page.evaluate(() => window.__alHooks.rec({ why: 'user' })); await wait(page, 100);
    assert.equal(await vis(page, '#alertBar'), false, 'người dùng bấm dừng ghi → không báo lỗi');
    await page.evaluate(() => window.__alHooks.rec({ why: 'write' })); await wait(page, 100);
    r = await rows(page); assert.equal(r.length, 1); assert.deepEqual(r[0].acts, ['rec-retry']); assert.ok(/Ghi hình/.test(r[0].title));
    // 3) Live lỗi → «Phát lại»; không lộ khoá
    await page.evaluate(() => window.__alHooks.live({ why: 'net', msg: 'Đứt luồng tới rtmp://a.rtmp.youtube.com/live2/SECRET-KEY-1' })); await wait(page, 100);
    r = await rows(page); assert.equal(r.length, 2, 'Ghi + Live = hai dòng'); const txt = await page.evaluate(() => document.querySelector('#alertBar').textContent);
    assert.ok(!/SECRET-KEY|rtmp:/.test(txt), 'không lộ khoá luồng'); assert.ok(r.some(x => x.acts.includes('live-retry')));
    // 4) file mất → «Phát nền thay thế» (+ «Bỏ qua lá này» khi là lá bài và nút Bỏ qua dùng được)
    await page.evaluate(() => window.__alHooks.file({ name: 'Clip khai tiệc', kind: 'clip' })); await wait(page, 100);
    r = await rows(page); assert.equal(r.length, 3); assert.equal(r[0].acts.includes('sub-bg'), true, 'dòng nặng/mới nhất lên trước');
    // trần 3 dòng + «và n nữa»
    await page.evaluate(() => window.__alHooks.file({ name: 'Clip 2', kind: 'clip' })); await wait(page, 100);
    assert.equal((await rows(page)).length, 3, 'tối đa 3 dòng'); assert.ok(/và 1 cảnh báo nữa/.test(await page.evaluate(() => document.querySelector('#alertBar .amore').textContent)));
    // «Phát nền thay thế» khi không có nền động → Màn chờ
    await page.evaluate(() => { window.__calls.length = 0; }); await page.click('#alertBar [data-act="sub-bg"]'); await wait(page, 300);
    assert.ok((await page.evaluate(() => window.__calls)).includes('setScreen:["STANDBY"]'), '«Phát nền thay thế» → Màn chờ khi lưới không có nền động');
    // mọi nút ≥ 40px cao, chữ ≥ 14px
    const sz = await page.evaluate(() => [...document.querySelectorAll('#alertBar .abtn,#alertBar .aclose')].map(b => b.getBoundingClientRect().height));
    assert.ok(sz.length && sz.every(h => h >= 40), 'nút cảnh báo cao ≥ 40px: ' + sz.join(','));
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('#alertBar b, #alertBar small')].every(e => parseFloat(getComputedStyle(e).fontSize) >= 14)), 'chữ ≥ 14px');
    // chuyển sang KARAOKE → dải biến mất ngay
    await page.evaluate(() => { document.body.classList.remove('m-full'); document.body.classList.add('m-karaoke'); }); await wait(page, 300);
    assert.equal(await vis(page, '#alertBar'), false, 'KARAOKE: dải ẩn (R15)');
    await page.close();
  }
  // ---- mất mạng giữa bài YouTube (cần trạng thái từ main): qua sự kiện 'state'
  {
    const page = await dash('FULL');
    // `snap` là biến toàn cục của dashboard.js: đặt thẳng rồi gọi evalState (đường 'state' thật còn vẽ cả giao diện nên không cần ở đây)
    const feed = async (local, netWait, next) => { await page.evaluate(([l, n, x]) => { snap = { state: 'PLAYING', nowPlaying: { itemId: 'a', videoId: 'v', title: 'T', local: l }, nextUp: x ? { itemId: 'b', title: 'N' } : null, queue: [], netWait: n, settings: {} }; return window.__alerts.evalState(); }, [local, netWait, next]); await wait(page, 300); };
    await feed(false, true, true);
    let r = await rows(page); assert.equal(r.length, 1, 'netWait → cảnh báo mất mạng'); assert.deepEqual(r[0].acts, ['offline-switch', 'next-track'], 'có bài tải sẵn (alertOffline đếm 2) → Chuyển sang bài đã tải sẵn + Bài kế');
    await page.evaluate(() => { window.__calls.length = 0; }); await page.click('#alertBar [data-act="offline-switch"]'); await wait(page, 300);
    assert.ok((await page.evaluate(() => window.__calls)).includes('alertOffline:[true]'), 'nút gọi alertOffline(true)');
    // mạng về → hết
    await feed(false, false, false);
    assert.equal(await vis(page, '#alertBar'), false, 'mạng nối lại → cảnh báo tự hết');
    // bài trong máy (local) mất mạng không phải lỗi
    await feed(true, true, false);
    assert.equal(await vis(page, '#alertBar'), false, 'bài phát từ file trong máy: không cần mạng → không báo');
    await page.close();
  }
  // ---- bíp: mặc định TẮT; bật thì chỉ bíp khi có lỗi MỚI
  {
    const page = await dash('FULL', { beep: true });
    await page.evaluate(() => { window.__beeps = 0; const C = function () { this.currentTime = 0; this.destination = {}; this.createOscillator = () => ({ frequency: {}, connect() {}, start() { window.__beeps++; }, stop() {} }); this.createGain = () => ({ gain: {}, connect() {} }); }; window.AudioContext = C; });
    await page.evaluate(() => window.__alHooks.rec({ why: 'write' })); await wait(page, 100);
    await page.evaluate(() => window.__alHooks.rec({ why: 'write' })); await wait(page, 100);
    assert.equal(await page.evaluate(() => window.__beeps), 1, 'bật bíp: một tiếng cho lỗi mới, không bíp lại khi lỗi còn');
    await page.close();
    const p2 = await dash('FULL');
    await p2.evaluate(() => { window.__beeps = 0; window.AudioContext = function () { window.__beeps++; }; });
    await p2.evaluate(() => window.__alHooks.rec({ why: 'write' })); await wait(p2, 100);
    assert.equal(await p2.evaluate(() => window.__beeps), 0, 'mặc định không bíp'); await p2.close();
  }
  // ---- KARAOKE: không thấy, không nhận cảnh báo (R15)
  {
    const page = await dash('KARAOKE');
    await page.evaluate(() => { window.__alHooks.file({ name: 'x', kind: 'clip' }); window.__alHooks.rec({ why: 'write' }); window.__alHooks.live({ why: 'net' }); });
    await wait(page, 200);
    assert.equal(await vis(page, '#alertBar'), false, 'KARAOKE không có dải cảnh báo');
    await page.close();
  }
  // ---- S11.7i: FULL và SMIX, 1920×1080 và 1366×768 — đủ 3 dòng cảnh báo vẫn không che Master / Program
  for (const mode of ['FULL', 'SMIX']) for (const [width, height] of [[1920, 1080], [1366, 768]]) {
    const page = await dash(mode, { vp: { width, height } }); await wait(page, 500);
    await page.evaluate(() => { window.__alHooks.rec({ why: 'write' }); window.__alHooks.live({ why: 'net' }); window.__alHooks.file({ name: 'Clip khai tiệc', kind: 'clip' }); }); await wait(page, 200);
    const hit = await page.evaluate(() => { const a = document.querySelector('#alertBar').getBoundingClientRect();
      return ['#masterPop', '.card.now'].filter(s => { const e = document.querySelector(s).getBoundingClientRect(); return !e.width || (a.left < e.right && a.right > e.left && a.top < e.bottom && a.bottom > e.top); })
        .concat(a.left >= 0 && a.right <= innerWidth && a.bottom <= innerHeight ? [] : ['ngoài cửa sổ']); });
    assert.deepEqual(hit, [], mode + ' ' + width + '×' + height + ': hộp cảnh báo che ' + hit.join(', '));
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#alertBar .arow')].filter(r => r.scrollHeight > r.clientHeight + 1 || r.querySelector('.atxt').getBoundingClientRect().width < 180).map(r => r.dataset.key)), [], mode + ' ' + width + ': dòng cảnh báo không bị ép / tràn chữ');
    await page.screenshot({ path: path.join(require('os').tmpdir(), 'alert-' + mode + width + '.png') });
    await page.close();
  }
  await browser.close();
  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  console.log('showalerts-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

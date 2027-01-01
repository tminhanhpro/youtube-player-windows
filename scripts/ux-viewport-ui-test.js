'use strict';
// UX.12 (Chromium thật) — CẢM ỨNG & MÀN HÌNH NHỎ. Đo giao diện FULL/SMIX × CHUẨN BỊ/ĐANG DIỄN × (Bàn LED đóng/mở) ở 3 cỡ:
//   1920×1080 (máy chính) · 1366×768 (laptop nhỏ) · 125% DPI (Windows 125% trên màn 1920×1080 = 1536×864 điểm CSS, deviceScaleFactor 1,25).
// Kiểm: không tràn ngang · mọi nút Tầng 1 đang hiện nằm trọn trong cửa sổ và BẤM ĐƯỢC (điểm giữa nút đúng là nút đó, không bị khối khác đè hay bị cột cuộn cắt) ·
// cột phải vừa khung (MỞ TV/LED không phải cuộn mới thấy) kể cả khi có tên bài + dòng phụ · nhãn nút GO không tràn · ĐANG DIỄN: nút Tầng 1 cao ≥ 40 px · 1920: chữ ≥ 14 px ·
// KARAOKE không đổi (R15) · trang remote trên điện thoại (giả lập cảm ứng): không tràn ngang, nút điều khiển ≥ 44 px.
// Chạy: node scripts/ux-viewport-ui-test.js
require('./_them-menu');
const os = require('os'), path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

(async () => {
  // ---- tĩnh: CSS ở .src.css và đã px2rem (R7), nhãn GO dài có lớp `long`, bài test nằm trong package.json
  const src = rd('renderer/dashboard.src.css'), rem = rd('renderer/dashboard.css'), js = rd('renderer/dashboard.js'), pkg = rd('package.json');
  for (const k of ['.gobtn b.long', 'body:not(.m-karaoke) .right .slot']) assert.ok(src.includes(k) && rem.includes(k), 'CSS thiếu: ' + k);
  assert.ok(/classList\.toggle\('long'/.test(js), 'dashboard.js đặt lớp long cho nhãn GO');
  assert.ok(pkg.includes('ux-viewport-ui-test.js'), 'package.json có bài test này');

  const browser = await chromium.launch(), errors = [];
  const SIZES = [{ w: 1920, h: 1080, dpr: 1, name: '1920×1080' }, { w: 1366, h: 768, dpr: 1, name: '1366×768' }, { w: 1536, h: 864, dpr: 1.25, name: '125% DPI' }];
  const GO_LABELS = ['GO', 'CHỌN KỊCH BẢN', 'KỊCH BẢN TRỐNG', 'HẾT KỊCH BẢN'];

  async function open(mode, live, drawer, S) {
    const ctx = await browser.newContext({ viewport: { width: S.w, height: S.h }, deviceScaleFactor: S.dpr }), page = await ctx.newPage();
    page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
    await page.addInitScript(([mode, live, drawer]) => {
      window.__on = {};
      window.ytp = {
        on: (n, f) => { (window.__on[n] = window.__on[n] || []).push(f); return () => {}; }, send() {},
        call: async (m, a) => {
          if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (m === 'getMode') return mode;
          if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
          if (m === 'sfxList' || m === 'dlIds') return [];
          if (m === 'getLedDrawer') return drawer;
          if (m === 'showModeGet') return { live, output: false, blocking: false };
          if (m === 'showModeSet') return { live: a[0] === true, output: false, blocking: false };
          if (m === 'dlState') return { jobs: [], counts: {}, running: false, mode: 'off', dir: '', defaultDir: '', custom: false };
          if (m === 'setScreen') return a[0];
          if (m === 'getSettings') return { tvOutput: 'AUTO' };
          return null;
        }
      };
    }, [mode, live, drawer]);
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(700);
    // nội dung thật: tên bài dài + dòng phụ (làm cột phải cao nhất có thể), đồng hồ, chữ mạng
    await page.evaluate(() => {
      document.getElementById('title').textContent = 'Một bài hát có cái tên rất dài để thử xem cột phải còn vừa khung hay không (Karaoke Beat Chuẩn)';
      document.getElementById('sub').textContent = 'Kênh Karaoke Beat Chuẩn · 4:32';
      document.getElementById('clock').textContent = '21:34'; document.getElementById('netText').textContent = 'Wi-Fi 192.168.100.25';
    });
    await page.waitForTimeout(150);
    return { page, ctx };
  }

  // đo: danh sách nút Tầng 1 + tràn + cột phải + nhãn GO
  const measure = (page, ids) => page.evaluate(ids => {
    const de = document.documentElement, vis = e => e.getClientRects().length > 0 && e.getBoundingClientRect().width > 0;
    const sel = [...ids, '#showBar > .sbtn'];
    const els = []; for (const s of sel) for (const e of document.querySelectorAll(s)) if (vis(e)) els.push([e.id || s, e]);
    const probe = e => { const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { r, inside: r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5, hit: t === e || e.contains(t), hitBy: t ? (t.id || t.className || t.tagName) : null }; };
    const items = els.map(([name, e]) => {
      let p = probe(e), scrolled = false;
      if (!(p.inside && p.hit) && e.closest('.right')) { e.scrollIntoView({ block: 'nearest' }); p = probe(e); scrolled = true; }   // trong cột phải được phép cuộn tới (chỉ khi Bàn LED mở)
      const txt = e.querySelector('b, small, span') || e;
      return { name, h: p.r.height, inside: p.inside, hit: p.hit, hitBy: p.hitBy, scrolled, fs: parseFloat(getComputedStyle(txt).fontSize) };
    });
    document.querySelector('.right').scrollTop = 0;
    const right = document.querySelector('.right'), top = document.querySelector('header.top'), gl = document.getElementById('goLabel');
    const labels = {};
    for (const l of ['GO', 'CHỌN KỊCH BẢN', 'KỊCH BẢN TRỐNG', 'HẾT KỊCH BẢN']) { gl.textContent = l; gl.classList.toggle('long', l.length > 4); labels[l] = gl.scrollWidth - gl.clientWidth; }
    return { docOver: de.scrollWidth - de.clientWidth, topOver: top.scrollWidth - top.clientWidth, rightOver: right.scrollHeight - right.clientHeight, labels, items, live: document.body.classList.contains('m-live') };
  }, ids);

  // nút Tầng 1 luôn hiện ở FULL/SMIX (dashboard) + nút Bàn LED (khi mở ngăn kéo)
  const T1 = ['#goBtn', '#goBack', '#goSkip', '#goStop', '#liveSw', '#modeBtn', '#outChip', '#b-play', '#b-next', '#b-back', '#b-fwd', '#b-replay', '#b-repeat', '#b-voldn', '#b-volup', '#b-mc', '#b-fade', '#scrOn', '#goSearch'];
  const LED = ['#ledPick', '#ledCut', '#ledFade', '#ledQuick', '#ledFtb', '#ledK'];
  const MUST = ['modeBtn', 'b-play', 'b-next', 'scrOn'];   // S2.6: liveSw nằm trong «Thêm»; S3.10: khung Console ẩn dải GO (mở bằng «Hiện dải», go-ui-test kiểm)
  const TALL = ['goBtn', 'goBack', 'goSkip', 'goStop', 'b-play', 'b-next', 'b-back', 'b-fwd', 'b-mc', 'b-fade', 'ledCut', 'ledFade', 'ledQuick', 'ledFtb', 'ledK'];   // ĐANG DIỄN: ≥ 40 px

  let cases = 0;
  for (const mode of ['FULL', 'SMIX']) for (const live of [false, true]) for (const drawer of mode === 'FULL' ? [false, true] : [false]) for (const S of SIZES) {
    const tag = `${mode} ${live ? 'ĐANG DIỄN' : 'CHUẨN BỊ'}${drawer ? ' +Bàn LED' : ''} ${S.name}`;
    const { page, ctx } = await open(mode, live, drawer, S);
    const m = await measure(page, drawer ? T1.concat(LED) : T1); cases++;
    assert.equal(m.live, live, tag + ': đúng chế độ diễn');
    assert.ok(m.docOver <= 0, tag + ': không tràn ngang (' + m.docOver + ')');
    assert.ok(m.topOver <= 0, tag + ': thanh trên không tràn (' + m.topOver + ')');
    if (!drawer) assert.ok(m.rightOver <= 1, tag + ': cột phải vừa khung, không phải cuộn (' + Math.round(m.rightOver) + ' px)');   // Bàn LED mở ở 1080p thì cột phải phải cuộn (đã có thanh cuộn mảnh)
    for (const [l, o] of Object.entries(m.labels)) assert.ok(o <= 0, tag + ': nhãn GO «' + l + '» không tràn (' + o + ')');
    const byName = {}; for (const it of m.items) byName[it.name] = it;
    for (const n of MUST) assert.ok(byName[n], tag + ': thấy nút ' + n);
    if (drawer) for (const n of ['ledCut', 'ledFade', 'ledQuick', 'ledFtb', 'ledK', 'ledPick']) assert.ok(byName[n], tag + ': thấy nút Bàn LED ' + n);
    for (const it of m.items) {
      assert.ok(drawer || !it.scrolled || it.name === 'scrOn', tag + ': ' + it.name + ' hiện sẵn, không phải cuộn');   // S11.8m: scrOn — khung Console thấp thì khung Program cuộn dọc (S9.3)
      assert.ok(it.inside, tag + ': ' + it.name + ' nằm trọn trong cửa sổ');
      assert.ok(it.hit, tag + ': ' + it.name + ' bấm được (đang bị «' + it.hitBy + '» đè)');
      if (live && TALL.includes(it.name)) assert.ok(it.h >= 39.5, tag + ': ' + it.name + ' cao ≥ 40 px (' + it.h.toFixed(1) + ')');
      if (live && it.name === '#showBar > .sbtn') assert.ok(it.h >= 39.5, tag + ': nút hàng ĐANG DIỄN cao ≥ 40 px');
      if (S.w === 1920 && (TALL.includes(it.name) || it.name === 'scrOn')) assert.ok(it.fs >= 14, tag + ': chữ ' + it.name + ' ≥ 14 px (' + it.fs + ')');
    }
    await ctx.close();
  }

  // ---- KARAOKE không đổi (R15): không có hàng ĐANG DIỄN/GO, khung video đầy bề ngang cột phải, chữ tên bài 26 px (điểm thiết kế), nút MỞ TV/LED vẫn ở chỗ cũ
  for (const S of SIZES.slice(0, 2)) {
    const { page, ctx } = await open('KARAOKE', false, false, S);
    const k = await page.evaluate(() => {
      const vis = s => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }, slot = document.getElementById('slot'), card = slot.parentElement, root = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const cs = getComputedStyle(card), inner = card.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      return { show: vis('#showBar'), go: vis('#goBar'), slotFull: Math.abs(slot.getBoundingClientRect().width - inner) <= 1, title: parseFloat(getComputedStyle(document.getElementById('title')).fontSize) * 16 / root, scrOn: vis('#scrOn'), scrOff: vis('#scrOff'), marginL: getComputedStyle(slot).marginLeft };
    });
    assert.deepEqual([k.show, k.go, k.slotFull, Math.round(k.title), k.scrOn, k.scrOff, k.marginL], [false, false, true, 26, true, true, '0px'], 'KARAOKE ' + S.name + ' không đổi: ' + JSON.stringify(k));
    await ctx.close();
  }

  // ---- remote trên điện thoại (server thật + trang web thật, giả lập cảm ứng)
  const { Store, Settings } = require('../main/store'), { Controller } = require('../main/controller'), { KaraokeServer } = require('../main/server'), { createModeApi } = require('../main/modes');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uxvp-')), store = new Store(dir), settings = new Settings(store); settings.seedAutoplay = false;
  const ctl = new Controller(settings, store, path.join(__dirname, '..', 'main', 'seed.json')), modeApi = createModeApi(settings, () => {});
  const srv = new KaraokeServer({ ctl, settings, store, modeApi, webDir: path.join(__dirname, '..', 'web'), uiDir: path.join(__dirname, '..', 'renderer') });
  const port = await srv.listen(); ctl.start(); ctl.add('aaaaaaaaaaa', 'A', '', 100, 'u', 'end', false);
  for (const [w, h] of [[390, 780], [360, 640]]) for (const mode of ['KARAOKE', 'FULL', 'SMIX']) {
    modeApi.set(mode);
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }), p = await ctx.newPage();
    p.on('pageerror', e => errors.push(String(e))); await p.setExtraHTTPHeaders({ authorization: 'Bearer ' + settings.token });
    await p.goto('http://127.0.0.1:' + port + '/'); await p.waitForTimeout(900);
    const r = await p.evaluate(() => {
      const vis = e => e.getClientRects().length > 0 && e.getBoundingClientRect().width > 0;
      const hs = s => [...document.querySelectorAll(s)].filter(vis).map(e => e.getBoundingClientRect().height);
      return { over: document.documentElement.scrollWidth - document.documentElement.clientWidth, touch: navigator.maxTouchPoints > 0 || 'ontouchstart' in window, tab: hs('.tab'), transport: hs('.transport button') };
    });
    const tag = `remote ${mode} ${w}×${h}`;
    assert.ok(r.touch, tag + ': đang giả lập cảm ứng'); assert.ok(r.over <= 0, tag + ': không tràn ngang (' + r.over + ')');
    assert.ok(r.tab.length >= 3 && r.tab.every(x => x >= 44), tag + ': tab ≥ 44 px ' + r.tab.map(Math.round));
    assert.ok(r.transport.length >= 6 && r.transport.every(x => x >= 44), tag + ': nút điều khiển ≥ 44 px ' + r.transport.map(Math.round));
    await ctx.close(); cases++;
  }

  assert.deepEqual(errors, [], errors.join(' | '));
  await browser.close(); srv.close();
  console.log('ux-viewport-ui-test: OK (' + cases + ' ca đo)');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

'use strict';
// UX.11b (Chromium thật) — THANH TRÊN: không còn tràn ngang ở FULL/SMIX (1920/1600/1366/1100) · nút bị gom vào «… Thêm» đúng thứ tự Tầng + mức dùng, bấm hàng = bấm hộ nút gốc ·
// đủ chỗ thì hiện chữ cạnh biểu tượng, tắt `labels` thì không · bàn phím: ↑↓ Esc, bấm ra ngoài đóng · đổi chế độ thì đo lại · KARAOKE KHÔNG đổi gì (R15). Chạy: node scripts/topbar-ui-test.js
const path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const R = f => 'file://' + path.join(__dirname, '..', 'renderer', f), rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
(async () => {
  // ---- tĩnh: dây nối đủ
  const html = rd('renderer/dashboard.html'), src = rd('renderer/dashboard.src.css'), rem = rd('renderer/dashboard.css');
  assert.ok(html.indexOf('src="topbar.js"') > 0 && html.indexOf('src="topbar.js"') < html.indexOf('src="dashboard.js"') && html.indexOf('src="dashboard.js"') < html.indexOf('src="topbarui.js"'), 'topbar.js trước dashboard.js, topbarui.js sau');
  assert.ok(/id="tMore"/.test(html) && /id="tMorePop"/.test(html) && /data-tbsave="1"/.test(html) && /data-tbsave="2"/.test(html), 'có nút Thêm, hộp Thêm và 2 chữ phụ');
  assert.ok(src.includes('.tools.tb-more .tmore') && rem.includes('.tools.tb-more .tmore'), 'CSS ở .src.css và đã px2rem (R7)');
  assert.ok(/more:\s*w\(/.test(rd('renderer/icons.js')), 'có icon more');
  const inv = JSON.parse(rd('docs/ux-inventory.json')).rows; assert.ok(inv.some(r => r.id === 'tMore'), 'tMore có trong bảng kiểm kê');

  const browser = await chromium.launch(), errors = [];
  const wait = (p, ms) => p.waitForTimeout(ms);
  async function dash(mode, size, opts) {
    opts = opts || {};
    const page = await browser.newPage({ viewport: size || { width: 1920, height: 1080 } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(([mode, opts]) => {
      let tb = opts.tb || null, usage = opts.usage || null; window.__calls = []; window.__on = {};
      window.ytp = {
        on: (n, f) => { (window.__on[n] = window.__on[n] || []).push(f); return () => {}; }, send: () => {},
        call: async (m, a) => {
          window.__calls.push(m);
          if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (m === 'getMode') return mode;
          if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
          if (m === 'sfxList' || m === 'dlIds') return [];
          if (m === 'getLedDrawer') return false;
          if (m === 'getUiTopbar') return tb;
          if (m === 'getUiUsage') return usage;
          if (m === 'showModeGet') return { live: false, output: false, blocking: false };
          if (m === 'showModeSet') return { live: false, output: false, blocking: false };
          if (m === 'dlState') return { jobs: [], counts: {}, running: false, mode: 'off', dir: '', defaultDir: '', custom: false };
          if (m === 'setScreen') return a[0];
          if (m === 'getSettings') return { tvOutput: 'AUTO' };
          return null;
        }
      };
    }, [mode, opts]);
    await page.goto(R('dashboard.html')); await wait(page, 700);
    // nội dung thật của app: đồng hồ, chữ mạng, dòng remote (cầu nối giả không đẩy các chữ này)
    await page.evaluate(() => { document.getElementById('clock').textContent = '21:34'; document.getElementById('netText').textContent = 'Wi-Fi 192.168.100.25'; document.getElementById('remote').textContent = 'Chờ điện thoại kết nối'; window.ytpTopbarUi.fit(); });
    return page;
  }
  const ALL = ['fav', 'banner', 'library', 'sfx', 'deck'];
  const info = page => page.evaluate(() => {
    const top = document.querySelector('header.top'), vis = e => e.getClientRects().length > 0, cr = document.getElementById('clock').getBoundingClientRect();
    const tb = [...document.querySelectorAll('.tools .tbtn')].filter(b => b.id !== 'tMore');
    const em = document.querySelector('#t-fav em'), ec = em ? getComputedStyle(em) : null;
    return { over: top.scrollWidth - top.clientWidth, docOver: document.documentElement.scrollWidth > document.documentElement.clientWidth, plan: window.ytpTopbarUi.plan(),
      visible: tb.filter(vis).map(b => b.id), hidden: tb.filter(b => b.classList.contains('tb-hide')).map(b => b.id), more: vis(document.getElementById('tMore')),
      labels: document.querySelector('.tools').classList.contains('tb-labels'), bodyTb: [...document.body.classList].filter(c => c.startsWith('tb-')), clockIn: cr.width > 20 && cr.right <= innerWidth + 0.5, brand: vis(document.querySelector('.brand')), netText: vis(document.getElementById('netText')),
      emInline: ec ? ec.position === 'static' && ec.display !== 'none' : null, tbClasses: [...document.querySelectorAll('[class*="tb-"]')].map(e => e.id || e.className).filter(x => /\btb-(hide|hide-saver|more)\b/.test(x) || /\btb-(labels|tight)\b/.test(x)),
      rows: [...document.querySelectorAll('#tMorePop .tmrow')].map(r => r.dataset.cmd), popHidden: document.getElementById('tMorePop').hidden, expanded: document.getElementById('tMore').getAttribute('aria-expanded') };
  });

  // ---- 1) FULL/SMIX × 4 cỡ: không tràn, đồng hồ thấy đủ, mọi nút hoặc hiện hoặc nằm trong «… Thêm»
  for (const mode of ['FULL', 'SMIX']) for (const w of [1920, 1600, 1366, 1100]) {
    const page = await dash(mode, { width: w, height: 1080 }); const i = await info(page);
    assert.ok(i.over <= 1 && !i.docOver, `${mode} ${w}: thanh trên không tràn ngang (dư ${i.over}px)`);
    assert.ok(i.clockIn, `${mode} ${w}: đồng hồ hiện đủ trong màn hình`);
    assert.strictEqual(i.plan.mode, mode);
    assert.deepEqual([...i.plan.overflow].sort(), [...ALL].filter(id => i.plan.overflow.includes(id)).sort(), 'overflow chỉ gồm lệnh công cụ');
    assert.strictEqual(i.visible.length + i.plan.overflow.length, 5, `${mode} ${w}: 5 nút = hiện + gom (không mất nút)`);
    assert.strictEqual(i.more, i.plan.overflow.length > 0, `${mode} ${w}: «… Thêm» hiện đúng khi có nút bị gom`);
    assert.ok(i.plan.fits, `${mode} ${w}: plan vừa`);
    await page.close();
  }

  // ---- 1b) máy chạy show (1920×1080, FULL): cả 5 nút công cụ Tầng 1 vẫn ở ngoài mặt — nhờ thu gọn khoảng cách + ẩn chữ phụ, không phải mở «… Thêm»
  {
    const page = await dash('FULL'); const i = await info(page);
    assert.deepEqual(i.visible, ['t-fav', 't-bnr', 't-lib', 't-sfx', 't-deck'], 'FULL 1920×1080: đủ 5 nút công cụ ngoài mặt'); assert.ok(!i.more && i.plan.overflow.length === 0, 'không cần «… Thêm»');
    assert.ok(i.plan.hide.includes('sv0'), 'nấc thu gọn khoảng cách được dùng trước khi gom nút'); assert.ok(i.over <= 1 && i.clockIn, 'không tràn, đồng hồ thấy đủ');
    await page.close();
  }

  // ---- 1c) đo lại KHÔNG chạm class của <body> (nhiều bộ quan sát body — ĐANG DIỄN, ghim, gợi ý — sẽ chạy lại và làm đứt thao tác giữ nút 1,5 giây)
  {
    const page = await dash('SMIX');
    const muts = await page.evaluate(async () => { let n = 0; const mo = new MutationObserver(r => { n += r.length; }); mo.observe(document.body, { attributes: true, attributeFilter: ['class'] }); window.ytpTopbarUi.fit(); window.ytpTopbarUi.fit(); await new Promise(r => setTimeout(r, 120)); mo.disconnect(); return n; });
    assert.strictEqual(muts, 0, 'fit() không đổi class của body (đổi = ' + muts + ')');
    assert.deepEqual((await info(page)).bodyTb, [], 'body không có class tb-*');
    await page.close();
  }

  // ---- 2) «… Thêm»: thứ tự = Tầng + mức dùng; hàng bấm hộ nút gốc; bàn phím
  {
    const page = await dash('SMIX'); let i = await info(page);
    assert.ok(i.more && i.plan.overflow.length >= 1, 'SMIX 1920 với nội dung thật: có nút bị gom');
    assert.deepEqual(i.plan.overflow, ALL.slice(5 - i.plan.overflow.length), 'chưa có thống kê: nút cuối thứ tự gốc bị gom trước');
    // đếm bấm nút gốc
    await page.evaluate(() => { window.__clicks = {}; for (const id of ['favBtn', 'bnrBtn', 'libBtn', 'sfxBtn', 'deckBtn']) { const e = document.getElementById(id); if (e) e.addEventListener('click', () => { window.__clicks[id] = (window.__clicks[id] || 0) + 1; }, true); } });
    await page.click('#tMore'); await wait(page, 120); i = await info(page);
    assert.strictEqual(i.popHidden, false); assert.strictEqual(i.expanded, 'true'); assert.deepEqual(i.rows, i.plan.overflow, 'hàng trong «… Thêm» = đúng các nút bị gom, đúng thứ tự');
    const labels = await page.evaluate(() => [...document.querySelectorAll('#tMorePop .tmrow .tml')].map(e => e.textContent));
    assert.ok(labels.every(t => t.length > 2), 'mỗi hàng có tên lệnh'); assert.ok(labels.includes('Hiệu Ứng Riêng') || labels.includes('Kịch Bản'), 'tên lệnh lấy từ sổ lệnh');
    const focused = await page.evaluate(() => document.activeElement && document.activeElement.className);
    assert.ok(/tmrow/.test(focused), 'mở ra thì dòng đầu được focus');
    // ↓ ↑ vòng quanh, Esc đóng và trả focus
    const n = i.rows.length; await page.keyboard.press('ArrowDown'); const f1 = await page.evaluate(() => document.activeElement.dataset.cmd);
    assert.strictEqual(f1, i.rows[n > 1 ? 1 : 0], '↓ sang dòng kế'); await page.keyboard.press('ArrowUp'); assert.strictEqual(await page.evaluate(() => document.activeElement.dataset.cmd), i.rows[0], '↑ về dòng đầu');
    await page.keyboard.press('Escape'); await wait(page, 80); i = await info(page); assert.strictEqual(i.popHidden, true, 'Esc đóng'); assert.strictEqual(i.expanded, 'false');
    assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'tMore', 'Esc trả focus về nút Thêm');
    // bấm ra ngoài đóng
    await page.click('#tMore'); await wait(page, 80); assert.strictEqual((await info(page)).popHidden, false); await page.mouse.click(600, 600); await wait(page, 80); assert.strictEqual((await info(page)).popHidden, true, 'bấm ra ngoài đóng');
    // bấm hàng = bấm đúng nút gốc, một lần, rồi đóng
    const firstCmd = i.rows[0], el = { fav: 'favBtn', banner: 'bnrBtn', library: 'libBtn', sfx: 'sfxBtn', deck: 'deckBtn' }[firstCmd];
    await page.click('#tMore'); await wait(page, 80); await page.click('#tMorePop .tmrow'); await wait(page, 150);
    const clicks = await page.evaluate(() => window.__clicks); assert.strictEqual(clicks[el], 1, `hàng «${firstCmd}» bấm hộ ${el} đúng một lần`); assert.strictEqual((await info(page)).popHidden, true, 'bấm hàng xong thì đóng');
    assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' / ')); await page.close();
  }

  // ---- 2b) UX.11c — nhãn phím tắt: nút có phím (Chữ Chào Mừng = W) hiện nhãn trong chú thích; nút không có phím thì không; «… Thêm» có phím ở dòng bị gom; KARAOKE không có gì
  {
    const keys = page => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.tools .tbtn')].filter(b => b.id !== 'tMore').map(b => [b.id, (b.querySelector('em kbd.tkey') || {}).textContent || null])));
    let page = await dash('FULL'); let k = await keys(page);
    assert.strictEqual(k['t-bnr'], 'W', 'Chữ Chào Mừng có nhãn phím W'); assert.strictEqual(k['t-fav'], null, 'nút không có phím thì không có nhãn');
    assert.strictEqual(await page.getAttribute('#t-bnr', 'aria-keyshortcuts'), 'W');
    await page.hover('#t-bnr'); await wait(page, 100); assert.ok(await page.evaluate(() => { const e = document.querySelector('#t-bnr em'); return getComputedStyle(e).display !== 'none' && e.textContent.includes('W'); }), 'rê chuột: chú thích hiện tên + phím');
    await page.close();
    // SMIX + các nút khác dùng nhiều → «Chữ Chào Mừng» bị gom: dòng trong «… Thêm» có phím W
    page = await dash('SMIX', null, { usage: { on: true, pins: [], counts: { fav: 9, library: 9, sfx: 9, deck: 9 }, hinted: [], since: null } });
    const i = await info(page); assert.ok(i.plan.overflow.includes('banner'), 'banner bị gom: ' + i.plan.overflow);
    await page.click('#tMore'); await wait(page, 100);
    assert.strictEqual(await page.evaluate(() => { const r = document.querySelector('#tMorePop .tmrow[data-cmd=banner] kbd'); return r ? r.textContent : null; }), 'W', 'dòng bị gom có nhãn phím');
    await page.close();
    page = await dash('KARAOKE'); k = await keys(page); assert.ok(Object.values(k).every(v => v === null), 'KARAOKE: không có nhãn phím nào'); assert.strictEqual(await page.getAttribute('#t-bnr', 'aria-keyshortcuts'), null);
    await page.close();
  }

  // ---- 3) mức dùng đẩy nút dùng nhiều ở lại ngoài, nút ít dùng bị gom trước
  {
    const usage = { on: true, pins: [], counts: { deck: 30, sfx: 12 }, hinted: [], since: null };
    const page = await dash('SMIX', null, { usage }); const i = await info(page);
    assert.ok(i.plan.overflow.length >= 1 && !i.plan.overflow.includes('deck') && !i.plan.overflow.includes('sfx'), 'deck/sfx dùng nhiều → không bị gom: ' + i.plan.overflow);
    assert.ok(i.plan.overflow.every(id => ['fav', 'banner', 'library'].includes(id)) && i.plan.overflow.length >= 1, 'bị gom là nút ít dùng: ' + i.plan.overflow);
    await page.close();
  }

  // ---- 4) đủ chỗ → hiện chữ; tắt labels → không chữ; không tràn
  {
    const page = await dash('FULL');
    await page.evaluate(() => { for (const s of ['#projBar', '#prepBar', '#outBar', '#liveSw', '.modewrap', '.top .mcgrp']) document.querySelectorAll(s).forEach(e => { e.style.display = 'none'; }); window.ytpTopbarUi.fit(); });
    let i = await info(page);
    assert.ok(i.labels && i.plan.labels && i.plan.overflow.length === 0, 'đủ chỗ → hiện chữ, không gom: ' + JSON.stringify(i.plan)); assert.ok(i.emInline, 'chữ nằm cạnh biểu tượng (không còn là chú thích nổi)'); assert.ok(i.over <= 1, 'có chữ vẫn không tràn');
    assert.ok(i.brand && i.netText, 'dư chỗ thì chữ phụ (tên app, chữ mạng) vẫn hiện');
    await page.evaluate(() => window.__on['ui-topbar'].forEach(f => f({ labels: false, openBy: 'click' }))); await wait(page, 120); i = await info(page);
    assert.ok(!i.labels && !i.plan.labels, 'labels=false → không hiện chữ cạnh biểu tượng'); assert.strictEqual(i.emInline, false, 'em lại là chú thích khi rê chuột');
    await page.close();
  }

  // ---- 5) đổi chế độ thì đo lại (class body đổi → fit); hẹp lại thì gom thêm
  {
    const page = await dash('FULL'); const before = (await info(page)).plan;
    await page.evaluate(() => { document.body.classList.remove('m-full'); document.body.classList.add('m-kmix'); }); await wait(page, 200);
    const mid = await info(page); assert.strictEqual(mid.plan.mode, 'SMIX', 'đổi sang SMIX thì đo lại'); assert.ok(mid.plan.overflow.length >= before.overflow.length, 'SMIX có thêm nút «Mở SMIX» → gom không ít hơn');
    await page.evaluate(() => { document.body.classList.remove('m-kmix'); document.body.classList.remove('m-full'); document.body.classList.add('m-karaoke'); }); await wait(page, 200);
    const kar = await info(page); assert.strictEqual(kar.plan.mode, 'KARAOKE'); assert.deepEqual(kar.tbClasses, [], 'về KARAOKE thì dọn sạch class tb-*'); assert.ok(!kar.more && kar.visible.length === 6, 'KARAOKE: không «… Thêm», đủ 6 nút');
    await page.close();
  }

  // ---- 6) KARAOKE không đổi (R15): không chữ, không gom, không ẩn chữ phụ, nút Tải Sẵn vẫn ở thanh trên
  for (const w of [1920, 1366]) {
    const page = await dash('KARAOKE', { width: w, height: 1080 }); const i = await info(page);
    assert.deepEqual(i.tbClasses, [], `KARAOKE ${w}: không có class tb-*`); assert.ok(!i.labels && !i.more && i.brand && i.netText, `KARAOKE ${w}: giữ nguyên chữ phụ`);
    assert.strictEqual(i.visible.length, 6, 'KARAOKE: 6 nút công cụ như cũ'); assert.deepEqual(i.plan.overflow, []); assert.deepEqual(i.plan.hide, []);
    await page.close();
  }
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' / '));
  await browser.close();
  console.log('topbar-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

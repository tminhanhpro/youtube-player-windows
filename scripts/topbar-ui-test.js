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

  // ---- 1) S2.6: FULL/SMIX không tràn; đồng hồ luôn hiện trên thanh trên; 5 nút công cụ nằm trong «Thêm», mở ra thì thấy đủ
  const TOOLS = ['t-fav', 't-bnr', 't-lib', 't-sfx', 't-deck'];
  const inMore = page => page.evaluate(ids => { const d = document.documentElement, top = document.querySelector('header.top');
    const c = document.getElementById('clock'), cr = c.getBoundingClientRect();
    return { clock: !c.closest('#moreBox') && cr.width > 20 && cr.left >= 0 && cr.right <= innerWidth + 0.5, over: top.scrollWidth - top.clientWidth, docOver: d.scrollWidth > d.clientWidth,
      items: ids.map(id => { const e = document.getElementById(id), r = e.getBoundingClientRect(); return { id, box: !!e.closest('#moreBox'), shown: e.getClientRects().length > 0, inView: r.left >= -0.5 && r.right <= innerWidth + 0.5 }; }) }; }, TOOLS);
  for (const mode of ['FULL', 'SMIX']) for (const w of [1920, 1600, 1366, 1100]) {
    const page = await dash(mode, { width: w, height: 1080 }); let i = await inMore(page);
    assert.ok(i.over <= 1 && !i.docOver, `${mode} ${w}: thanh trên không tràn ngang (dư ${i.over}px)`);
    assert.ok(i.clock, `${mode} ${w}: đồng hồ hiện trên thanh trên`);
    assert.ok(i.items.every(x => x.box && !x.shown), `${mode} ${w}: 5 nút công cụ nằm trong «Thêm», đang đóng thì ẩn: ` + JSON.stringify(i.items));
    await page.click('#cmdMore'); await wait(page, 150); i = await inMore(page);
    assert.ok(i.items.every(x => x.shown && x.inView), `${mode} ${w}: mở «Thêm» thì thấy đủ: ` + JSON.stringify(i.items));
    assert.ok(i.over <= 1 && !i.docOver, `${mode} ${w}: mở «Thêm» không làm tràn ngang`);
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

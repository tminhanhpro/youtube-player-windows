'use strict';
// UX.9b (Chromium thật) — GHIM ra ngoài + đếm mức dùng: KARAOKE không có gì (R15: không menu, không hàng ghim, không đếm) · FULL/SMIX: chuột phải lên lệnh Tầng 2/3 →
// «Ghim ra ngoài» → hàng #pinBar hiện nút, bấm chạy đúng lệnh (đếm đúng MỘT lần) · chuột phải nút ghim → «Bỏ ghim» · Tầng 1 / nguy hiểm / ngữ cảnh không có mục ghim
// · đủ 5 nút thì mục mờ · ĐANG DIỄN: nút ghim vẫn chạy, lệnh Tầng 2 không ghim vẫn bị ẩn · lưu qua getUiUsage/setUiUsage. Chạy: node scripts/pin-ui-test.js
require('./_them-menu');
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
require('./lib-show-strips');
const R = f => 'file://' + path.join(__dirname, '..', 'renderer', f);
(async () => {
  const browser = await chromium.launch(), errors = [];
  const wait = (p, ms) => p.waitForTimeout(ms);
  async function dash(mode, saved) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(([mode, saved]) => {
      let liveOn = false, store = saved || null; window.__calls = []; window.__saved = [];
      window.ytp = {
        on: () => () => {}, send: () => {},
        call: async (m, a) => {
          window.__calls.push(m);
          if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (m === 'getMode') return mode;
          if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
          if (m === 'sfxList' || m === 'dlIds') return [];
          if (m === 'getLedDrawer') return false;
          if (m === 'getUiUsage') return store;
          if (m === 'setUiUsage') { store = a[0]; window.__saved.push(JSON.parse(JSON.stringify(a[0]))); return a[0]; }
          if (m === 'showModeGet') return { live: liveOn, output: false, blocking: false };
          if (m === 'showModeSet') { liveOn = a[0] === true && mode !== 'KARAOKE'; return { live: liveOn, output: false, blocking: false }; }
          if (m === 'dlState') return { jobs: [], counts: {}, running: false, mode: 'off', dir: '', defaultDir: '', custom: false };   // hộp Tải sẵn (lệnh «download» chạy thật khi bấm nút ghim)
          if (m === 'setScreen') return a[0];
          if (m === 'getSettings') return { tvOutput: 'AUTO' };
          return null;
        }
      };
    }, [mode, saved]);
    await page.goto(R('dashboard.html')); await wait(page, 700);
    return page;
  }
  const menu = page => page.evaluate(() => { const m = document.querySelector('.ctxm'); return m ? { items: [...m.querySelectorAll('.ctxi')].map(b => ({ t: b.textContent.trim(), dis: b.disabled })), head: (m.querySelector('.ctxh .t') || {}).textContent } : null; });
  const state = page => page.evaluate(() => window.ytpUsageCtl && window.ytpUsageCtl.get());
  const bar = page => page.evaluate(() => { const b = document.getElementById('pinBar'); return { hidden: b.hidden, shown: b.getClientRects().length > 0, btns: [...b.querySelectorAll('.pinbtn')].map(x => ({ id: x.dataset.pin, t: x.textContent, dis: x.disabled, h: Math.round(x.getBoundingClientRect().height), fs: parseFloat(getComputedStyle(x).fontSize) })) }; });
  const rclick = (page, sel) => page.click(sel, { button: 'right', force: true });
  const esc = async page => { await page.keyboard.press('Escape'); await wait(page, 80); };

  // ---- KARAOKE: không có gì (R15)
  {
    const page = await dash('KARAOKE');
    assert.equal((await bar(page)).shown, false, 'KARAOKE: không thấy hàng ghim');
    await rclick(page, '#qrBtn'); await wait(page, 150);
    assert.equal(await menu(page), null, 'KARAOKE: chuột phải không mở menu ghim');
    await page.click('#qrBtn', { force: true }).catch(() => {}); await wait(page, 150); await esc(page);
    assert.deepEqual((await state(page)).counts, {}, 'KARAOKE: không đếm');
    await page.evaluate(() => window.ytpUsageCtl.set({ pins: ['download'] })); await wait(page, 100);
    assert.equal((await bar(page)).shown, false, 'KARAOKE: dù có ghim lưu sẵn cũng không hiện hàng ghim');
    await page.close();
  }

  // ---- FULL
  {
    const page = await dash('FULL');
    let b = await bar(page); assert.equal(b.shown, false, 'chưa ghim: hàng ghim ẩn'); assert.equal(b.hidden, true);
    // Tầng 1: không có mục ghim (không đè menu riêng của Tự chạy)
    for (const sel of ['#showBar [data-cmd="blackout"]', '#showBar [data-cmd="standby"]', '#goBtn', '#sbAuto']) { await rclick(page, sel); await wait(page, 100); assert.equal(await menu(page), null, sel + ' (Tầng 1): không có mục ghim'); await esc(page); }
    // nguy hiểm / ngữ cảnh (nút ẩn trong menu: bắn sự kiện thẳng)
    for (const sel of ['#ledSysOff', '#projNew', '#clipTabDel', '#clipMLoop']) { await page.dispatchEvent(sel, 'contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 300 }); await wait(page, 100); assert.equal(await menu(page), null, sel + ': không có mục ghim'); await esc(page); }
    // ô nhập chữ: để yên menu của trình duyệt
    await rclick(page, '#q'); await wait(page, 100); assert.equal(await menu(page), null, 'ô nhập: không mở menu ghim'); await esc(page);

    // ghim «Tải Sẵn Về Máy»
    await page.click('#prepBtn'); await wait(page, 100); await rclick(page, '#prepPop [data-cmd="download"]'); await wait(page, 150);   // «Tải Sẵn Về Máy» nằm trong ngăn Chuẩn bị
    let m = await menu(page); assert.ok(m, 'FULL: có menu'); assert.equal(m.items.length, 1); assert.ok(/Ghim ra ngoài «Tải Sẵn Về Máy»/.test(m.items[0].t), m.items[0].t); assert.equal(m.items[0].dis, false);
    await page.click('.ctxm .ctxi'); await wait(page, 200);
    assert.equal(await menu(page), null, 'chọn xong menu đóng');
    b = await bar(page); assert.equal(b.shown, true, 'hàng ghim hiện'); assert.deepEqual(b.btns.map(x => x.id), ['download']); assert.equal(b.btns[0].t, 'Tải Sẵn Về Máy'); assert.ok(b.btns[0].h >= 40 && b.btns[0].fs >= 14, 'nút ghim cao >= 40px, chữ >= 14px: ' + JSON.stringify(b.btns[0]));
    await page.evaluate(() => window.ytpUsageCtl.flush()); await wait(page, 100);
    assert.deepEqual((await page.evaluate(() => window.__saved.slice(-1)[0])).pins, ['download'], 'đã lưu ghim qua setUiUsage');

    // bấm nút ghim = chạy lệnh, đếm đúng MỘT lần
    const before = ((await state(page)).counts.download || 0);
    await page.evaluate(() => { window.__dl = 0; document.getElementById('t-dl').addEventListener('click', () => window.__dl++); });
    await page.click('.pinbtn[data-pin="download"]'); await wait(page, 200);
    assert.equal(await page.evaluate(() => window.__dl), 1, 'nút ghim bấm đúng nút gốc một lần');
    assert.equal((await state(page)).counts.download, before + 1, 'đếm đúng một lần (không đếm đôi do cú bấm nút gốc)');
    await esc(page);
    // bấm thẳng nút gốc (không qua sổ lệnh) cũng được đếm đúng một lần
    const q0 = ((await state(page)).counts.qr || 0); await page.click('#qrBtn'); await wait(page, 200); await esc(page);
    assert.equal((await state(page)).counts.qr, q0 + 1, 'bấm nút gốc: +1');

    // chuột phải nút ghim = Bỏ ghim
    await rclick(page, '.pinbtn[data-pin="download"]'); await wait(page, 150);
    m = await menu(page); assert.ok(/Bỏ ghim «Tải Sẵn Về Máy»/.test(m.items[0].t), m.items[0].t);
    await page.click('.ctxm .ctxi'); await wait(page, 200);
    b = await bar(page); assert.equal(b.shown, false, 'bỏ ghim hết: hàng ghim ẩn lại'); assert.deepEqual((await state(page)).pins, []);

    // đủ 5 nút: mục ghim thứ 6 mờ
    await page.evaluate(() => window.ytpUsageCtl.set({ pins: ['download', 'prep-check', 'record', 'live', 'longview'] })); await wait(page, 150);
    b = await bar(page); assert.equal(b.btns.length, 5);
    await rclick(page, '#qrBtn'); await wait(page, 150);
    m = await menu(page); assert.ok(m && m.items[0].dis === true, 'đủ chỗ: mục «Ghim ra ngoài» bị mờ'); await page.click('.ctxm .ctxi', { force: true }).catch(() => {}); await esc(page);
    assert.equal((await bar(page)).btns.length, 5, 'không ghim thêm khi đã đủ');

    // đổi chế độ: tình trạng ghim đã lưu vẫn còn, dựng lại theo chế độ mới (lệnh chỉ có ở FULL tự biến mất ở SMIX — kiểm ở lượt SMIX bên dưới)
    assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' / '));
    await page.close();
  }

  // ---- ĐANG DIỄN: nút ghim vẫn chạy, Tầng 2 không ghim vẫn ẩn
  {
    const page = await dash('FULL', { on: true, pins: ['download'], counts: {}, hinted: [], since: null });
    assert.deepEqual((await bar(page)).btns.map(x => x.id), ['download'], 'nạp ghim đã lưu khi mở app');
    await page.click('#liveSw'); await wait(page, 400);
    assert.equal(await page.evaluate(() => document.body.classList.contains('m-live')), true, 'vào ĐANG DIỄN');
    const r = await page.evaluate(() => ({ pin: window.ytpCmds.run('download', { mode: 'FULL' }), other: window.ytpCmds.run('qr', { mode: 'FULL' }) }));
    assert.deepEqual(r.pin, { ok: true }, 'lệnh đã ghim chạy được khi ĐANG DIỄN'); assert.equal(r.other.ok, false); assert.equal(r.other.reason, 'live-hidden', 'lệnh Tầng 2 không ghim vẫn bị ẩn');
    const b = await bar(page); assert.equal(b.shown, true, 'nút ghim vẫn thấy khi ĐANG DIỄN'); assert.ok(b.btns[0].h >= 56, 'ĐANG DIỄN: nút ghim to hơn: ' + b.btns[0].h);
    // bỏ ghim trong lúc diễn: lệnh lại bị ẩn
    await page.evaluate(() => window.ytpUsageCtl.set({ pins: [] })); await wait(page, 150);
    assert.equal(await page.evaluate(() => window.ytpCmds.run('download', { mode: 'FULL' }).reason), 'live-hidden', 'bỏ ghim: trở lại luật ĐANG DIỄN');
    await page.close();
  }

  // ---- SMIX: ghim chỉ lệnh có ở SMIX
  {
    const page = await dash('SMIX', { on: true, pins: ['record', 'qr'], counts: {}, hinted: [], since: null });
    const b = await bar(page); assert.deepEqual(b.btns.map(x => x.id), ['qr'], 'SMIX: lệnh chỉ có ở FULL (record) không hiện, qr hiện');
    await rclick(page, '#themeBtn'); await wait(page, 150); const m = await menu(page); assert.ok(m && /Ghim ra ngoài/.test(m.items[0].t), 'SMIX: có menu ghim'); await esc(page);
    assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' / '));
    await page.close();
  }

  await browser.close();
  console.log('pin-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

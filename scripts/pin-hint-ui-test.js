'use strict';
// UX.9c-1 (Chromium thật) — GỢI Ý GHIM MỘT LẦN: lệnh Tầng 2/3 dùng ≥ 8 lần → thanh #pinHintBar · chỉ gợi ý (không tự ghim) · «đã gợi ý» ghi ngay lúc hiện · Ghim ra ngoài / Để sau / Tắt gợi ý ·
// KARAOKE và ĐANG DIỄN không hiện · đủ 5 nút ghim không gợi ý. Chạy: node scripts/pin-hint-ui-test.js
require('./_them-menu');
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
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

  const state = page => page.evaluate(() => window.ytpUsageCtl.get());
  const hint = page => page.evaluate(() => { const b = document.getElementById('pinHintBar'); return { hidden: b.hidden, shown: b.getClientRects().length > 0, text: document.getElementById('pinHintText').textContent }; });
  const bar = page => page.evaluate(() => { const b = document.getElementById('pinBar'); return { shown: b.getClientRects().length > 0, ids: [...b.querySelectorAll('.pinbtn')].map(x => x.dataset.pin) }; });
  const SEED = (counts, extra) => Object.assign({ on: true, pins: [], counts, hinted: [], since: null }, extra || {});

  // ---- KARAOKE: không bao giờ gợi ý (R15)
  {
    const page = await dash('KARAOKE', SEED({ download: 50 }));
    assert.equal((await hint(page)).shown, false, 'KARAOKE: không thấy thanh gợi ý dù đã dùng 50 lần');
    await page.close();
  }
  // ---- FULL
  {
    const page = await dash('FULL', SEED({ download: 7 }));
    assert.equal((await hint(page)).shown, false, 'dưới ngưỡng (7 < 8): chưa gợi ý');
    await page.evaluate(() => window.ytpCmds.run('download', { mode: 'FULL' })); await wait(page, 300); await page.keyboard.press('Escape'); await wait(page, 100);   // lần thứ 8
    let h = await hint(page); assert.equal(h.shown, true, 'đủ 8 lần: hiện gợi ý'); assert.ok(/Bạn dùng «Tải Sẵn Về Máy» 8 lần — ghim ra ngoài\?/.test(h.text), h.text);
    assert.deepEqual((await bar(page)).ids, [], 'chỉ gợi ý — KHÔNG tự ghim');
    assert.ok((await state(page)).hinted.includes('download'), '«đã gợi ý» ghi ngay lúc hiện');
    await page.evaluate(() => window.ytpUsageCtl.flush()); await wait(page, 100);
    assert.ok((await page.evaluate(() => window.__saved.slice(-1)[0])).hinted.includes('download'), 'lưu «đã gợi ý» qua setUiUsage');
    // «Ghim ra ngoài» ở thanh gợi ý
    await page.click('#pinHintOk'); await wait(page, 200);
    assert.equal((await hint(page)).shown, false, 'bấm xong: thanh gợi ý ẩn'); assert.deepEqual((await bar(page)).ids, ['download'], 'đã ghim đúng lệnh được gợi ý');
    // dùng tiếp lệnh đã ghim: không gợi ý lại
    await page.evaluate(() => window.ytpCmds.run('download', { mode: 'FULL' })); await wait(page, 200); await page.keyboard.press('Escape'); await wait(page, 100);
    assert.equal((await hint(page)).shown, false, 'lệnh đã ghim: không gợi ý lại');
    await page.close();
  }
  // ---- «Để sau»: không bao giờ hiện lại cho lệnh đó; lệnh khác vẫn được gợi ý
  {
    const page = await dash('FULL', SEED({ download: 9 }));
    await page.evaluate(() => window.ytpCmds.run('download', { mode: 'FULL' })); await wait(page, 300); await page.keyboard.press('Escape'); await wait(page, 100);
    assert.equal((await hint(page)).shown, true);
    await page.click('#pinHintLater'); await wait(page, 150);
    assert.equal((await hint(page)).shown, false, 'Để sau: ẩn'); assert.deepEqual((await bar(page)).ids, [], 'Để sau: không ghim');
    for (let i = 0; i < 3; i++) { await page.evaluate(() => window.ytpCmds.run('download', { mode: 'FULL' })); await wait(page, 120); await page.keyboard.press('Escape'); await wait(page, 80); }
    assert.equal((await hint(page)).shown, false, 'cùng lệnh: không hiện lại');
    await page.evaluate(() => window.ytpUsageCtl.set(Object.assign({}, window.ytpUsageCtl.get(), { counts: { download: 30, 'prep-check': 8 } }))); await wait(page, 200);
    const h = await hint(page); assert.equal(h.shown, true, 'lệnh KHÁC đủ ngưỡng: gợi ý'); assert.ok(/Kiểm tra trước khi diễn|Kiểm/.test(h.text), h.text);
    await page.close();
  }
  // ---- «✕ Tắt gợi ý»: on=false, không gợi ý nữa; công tắc tắt sẵn từ Cài đặt cũng không gợi ý
  {
    const page = await dash('FULL', SEED({ download: 12 }));
    await page.evaluate(() => window.ytpCmds.run('download', { mode: 'FULL' })); await wait(page, 300); await page.keyboard.press('Escape'); await wait(page, 100);
    assert.equal((await hint(page)).shown, true);
    await page.click('#pinHintOff'); await wait(page, 200);
    assert.equal((await hint(page)).shown, false); assert.equal((await state(page)).on, false, 'đã tắt gợi ý');
    await page.evaluate(() => window.ytpUsageCtl.set(Object.assign({}, window.ytpUsageCtl.get(), { counts: { 'prep-check': 40 } }))); await wait(page, 200);
    assert.equal((await hint(page)).shown, false, 'tắt gợi ý: không hiện cho lệnh khác');
    await page.close();
    const p2 = await dash('FULL', SEED({ download: 20 }, { on: false }));
    await p2.evaluate(() => window.ytpCmds.run('download', { mode: 'FULL' })); await wait(p2, 300); await p2.keyboard.press('Escape'); await wait(p2, 100);
    assert.equal((await hint(p2)).shown, false, 'on=false lưu sẵn: không gợi ý'); await p2.close();
  }
  // ---- ĐANG DIỄN: không hiện; thoát ĐANG DIỄN rồi mới hiện (chưa bị «dùng mất» lượt)
  {
    const page = await dash('FULL', SEED({ download: 7 }, { pins: ['download'] }));
    await page.evaluate(() => window.ytpUsageCtl.set({ on: true, pins: ['download'], counts: { 'prep-check': 8 }, hinted: [], since: null })); await wait(page, 200);
    assert.equal((await hint(page)).shown, true, 'hiện lúc CHUẨN BỊ');
    await page.click('#liveSw'); await wait(page, 400);
    assert.equal(await page.evaluate(() => document.body.classList.contains('m-live')), true);
    { const h = await hint(page); assert.equal(h.shown, false, 'ĐANG DIỄN: thanh gợi ý ẩn'); assert.equal(h.hidden, true, 'ĐANG DIỄN: thuộc tính hidden bật (không chỉ nhờ CSS)'); }
    await page.close();
  }
  // ---- đủ 5 nút ghim: không gợi ý (suggest trả null)
  {
    const page = await dash('FULL', SEED({ download: 20 }, { pins: ['record', 'live', 'longview', 'prep-check', 'qr'] }));
    await page.evaluate(() => window.ytpCmds.run('download', { mode: 'FULL' })); await wait(page, 300); await page.keyboard.press('Escape'); await wait(page, 100);
    assert.equal((await hint(page)).shown, false, 'đã đủ 5 nút ghim: không gợi ý');
    assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' / '));
    await page.close();
  }
  await browser.close();
  console.log('pin-hint-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

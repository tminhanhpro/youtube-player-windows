'use strict';
require('./lib-console-led');
// UX.4c (Chromium thật) — Cài đặt → «Ghi hình & Phát trực tiếp»: mục có nội dung thật, 3 nút gọi uiOpenDialog đúng tên + đúng một lần,
// báo lỗi khi main trả false/ném lỗi, chống bấm đúp, không tràn ngang ở 720×460; phía dashboard: 'open-dialog' mở đúng hộp
// (FULL), KARAOKE không mở gì, tên lạ không làm gì, và LED ▾ vẫn mở các hộp như cũ.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const R = f => 'file://' + path.join(__dirname, '..', 'renderer', f);
(async () => {
  const browser = await chromium.launch(), errors = [];
  const wait = (p, ms) => p.waitForTimeout(ms);
  const vis = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); return !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'; }, sel);

  // ---- A) trang Cài đặt, mục rec
  {
    const page = await browser.newPage({ viewport: { width: 980, height: 640 } });
    page.on('pageerror', e => errors.push(String(e)));
    const calls = []; let result = true, delay = 0;
    await page.exposeFunction('__m', async (m, a) => { calls.push([m, ...(a || [])]); if (delay) await new Promise(r => setTimeout(r, delay)); if (m === 'uiOpenDialog') { if (result === 'throw') throw new Error('x'); return result; } return null; });
    await page.addInitScript(() => { window.ytp = { on: () => () => {}, send() {}, call: async (m, a) => window.__m(m, a || []) }; });
    await page.goto(R('settings.html') + '#rec'); await wait(page, 200);
    assert.equal(await page.textContent('#pane h1'), 'Ghi hình & Phát trực tiếp'); assert.equal(await page.locator('#soonBadge').count(), 0, 'có nội dung thật');
    assert.equal(await page.locator('#tab-rec .soon').count(), 0); assert.equal(await page.getAttribute('#tab-rec', 'aria-selected'), 'true');
    assert.deepEqual(await page.$$eval('#recItems button', bs => bs.map(b => [b.id, b.textContent, b.dataset.dlg])), [['recOpenRec', 'Ghi hình…', 'rec'], ['recOpenReplay', 'Phát lại…', 'replay'], ['recOpenLive', 'Phát trực tiếp…', 'live']]);
    assert.deepEqual(calls, [], 'mở mục không gọi gì (không tự mở hộp)');
    for (const [id, name] of [['recOpenRec', 'rec'], ['recOpenReplay', 'replay'], ['recOpenLive', 'live']]) {
      calls.length = 0; await page.click('#' + id); await wait(page, 60);
      assert.deepEqual(calls, [['uiOpenDialog', name]], id + ' gọi uiOpenDialog đúng tên, đúng một lần');
      assert.equal(await page.locator('#recMsg.bad').count(), 0, 'thành công thì không báo lỗi');
    }
    // main trả false (ví dụ đang KARAOKE) -> báo lỗi dễ hiểu
    result = false; calls.length = 0; await page.click('#recOpenRec'); await wait(page, 60);
    assert.equal(await page.locator('#recMsg.bad').count(), 1, 'false -> báo lỗi'); assert.ok((await page.textContent('#recMsg')).includes('FULL hoặc SMIX'));
    // ném lỗi -> cũng báo, không lỗi JS
    result = 'throw'; await page.click('#recOpenLive'); await wait(page, 60); assert.equal(await page.locator('#recMsg.bad').count(), 1);
    // chống bấm đúp: 2 cú bấm liên tiếp khi lệnh chưa xong chỉ gọi một lần
    result = true; delay = 150; calls.length = 0;
    await page.evaluate(() => { document.getElementById('recOpenReplay').click(); document.getElementById('recOpenReplay').click(); }); await wait(page, 300);
    assert.equal(calls.filter(c => c[0] === 'uiOpenDialog').length, 1, 'bấm đúp chỉ gọi một lần');
    // không tràn ngang ở cỡ nhỏ nhất
    await page.setViewportSize({ width: 720, height: 460 }); await wait(page, 80);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'không tràn ngang'); assert.equal(await vis(page, '#close'), true);
    // Esc vẫn đóng cửa sổ
    await page.close();
  }
  {   // không có cầu nối -> nút bị khoá, có báo
    const page = await browser.newPage({ viewport: { width: 980, height: 640 } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(R('settings.html') + '#rec'); await wait(page, 120);
    assert.equal(await page.locator('#recItems button:disabled').count(), 3); assert.equal(await page.locator('#recMsg.bad').count(), 1);
    await page.close();
  }

  // ---- B) dashboard: nhận 'open-dialog'
  async function dash(mode) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(mode => {
      const h = {}; window.__calls = [];
      window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
      window.ytp = {
        on: (c, f) => { (h[c] = h[c] || []).push(f); return () => {}; }, send: () => {},
        call: async (m, a) => {
          window.__calls.push(m);
          if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (m === 'getMode') return mode;
          if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
          if (m === 'sfxList' || m === 'dlIds') return [];
          if (m === 'recGet' || m === 'recConf') return { rec: { mbps: 8, cutMin: 30, dir: '' }, dir: '', defaultDir: '', custom: false };
          return null;
        }
      };
    }, mode);
    await page.goto(R('dashboard.html')); await wait(page, 600);
    return page;
  }
  const dlg = page => page.evaluate(() => { const m = document.getElementById('modal'); const d = m && m.querySelector('.dlg'); return m && !m.hidden && d ? (d.getAttribute('aria-label') || '') : ''; });
  {
    const page = await dash('FULL');
    assert.equal(await dlg(page), '', 'chưa có hộp nào');
    for (const [name, label] of [['rec', 'Ghi hình'], ['replay', 'Phát lại'], ['live', 'Phát trực tiếp']]) {
      await page.evaluate(n => window.__emit('open-dialog', n), name); await wait(page, 250);
      assert.equal(await dlg(page), label, 'open-dialog ' + name + ' mở hộp ' + label);
      await page.keyboard.press('Escape'); await wait(page, 150); assert.equal(await dlg(page), '', 'Esc đóng hộp ' + label);
    }
    // tên lạ: không mở gì, không lỗi
    for (const bad of ['settings', '', null, 5, 'REC', '__proto__']) { await page.evaluate(n => window.__emit('open-dialog', n), bad); await wait(page, 80); }
    assert.equal(await dlg(page), '', 'tên lạ không mở hộp');
    // lối vào cũ ở LED ▾ vẫn mở hộp Ghi hình
    if (!(await vis(page, '#ledPanel'))) await page.click('#ledToggle'); await wait(page, 80);
    await page.click('#ledSys'); await wait(page, 60); await page.click('#ledSysRec'); await wait(page, 250);
    assert.equal(await dlg(page), 'Ghi hình', 'LED ▾ vẫn mở hộp Ghi hình như cũ');
    await page.close();
  }
  {   // KARAOKE: không mở gì
    const page = await dash('KARAOKE');
    for (const n of ['rec', 'replay', 'live']) { await page.evaluate(x => window.__emit('open-dialog', x), n); await wait(page, 100); assert.equal(await dlg(page), '', 'KARAOKE không mở hộp ' + n); }
    await page.close();
  }

  await browser.close();
  assert.deepEqual(errors, [], 'không có lỗi trang: ' + errors.join(' | '));
  console.log('settings-rec-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

'use strict';
// UX.7 (Chromium thật) — hộp «Kiểm tra trước khi diễn»: mở từ ngăn CHUẨN BỊ, có dòng ỔN/CHÚ Ý/LỖI kèm nút Sửa, Esc đóng, KIỂM LẠI chạy lại,
// tự kiểm một lần mỗi ngày khi Mở LED (tắt được), KARAOKE không có nút (R15). Chạy: node scripts/preflight-ui-test.js
require('./_them-menu');
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const R = f => 'file://' + path.join(__dirname, '..', 'renderer', f);
(async () => {
  const browser = await chromium.launch(), errors = [];
  const wait = (p, ms) => p.waitForTimeout(ms);
  const vis = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); return !!e && !e.hidden && e.getClientRects().length > 0; }, sel);
  async function dash(mode, facts, opts) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(([mode, facts, opts]) => {
      const hd = {}; window.__calls = [];
      if (opts && opts.today) { try { localStorage.setItem('pfDay', opts.today); } catch (e) {} }
      window.__emit = (c, d) => (hd[c] || []).forEach(f => f(d));
      window.ytp = {
        on: (c, f) => { (hd[c] = hd[c] || []).push(f); return () => {}; }, send: () => {},
        call: async (m, a) => {
          window.__calls.push(m);
          if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (m === 'getMode') return mode;
          if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
          if (m === 'sfxList' || m === 'dlIds') return [];
          if (m === 'getLedDrawer') return false;
          if (m === 'preflightFacts') return facts;
          return null;
        }
      };
    }, [mode, facts, opts || null]);
    await page.goto(R('dashboard.html')); await wait(page, 600);
    return page;
  }
  const GB = 1073741824;
  const BAD = { output: { external: 0, active: false, canvasMode: 'auto', displayW: 1920, displayH: 1080, crop: false }, missing: { clips: 2, cards: 0 }, net: { remoteYt: 0 }, ffmpeg: { needed: false }, disk: { freeBytes: 120 * GB }, wedding: { used: false } };
  const rows = page => page.evaluate(() => [...document.querySelectorAll('.pfdlg .pfrow')].map(r => ({ id: r.dataset.pf, level: r.dataset.level, fix: !!r.querySelector('.pffix') })));

  // ---- FULL: mở từ ngăn CHUẨN BỊ
  {
    const page = await dash('FULL', BAD, { today: '2000-01-01' });
    await wait(page, 300);
    await page.click('#prepBtn'); await wait(page, 80); await page.click('#prepCheck'); await wait(page, 500);
    assert.equal(await vis(page, '.pfdlg'), true, 'bấm «Kiểm tra trước khi diễn» mở hộp');
    assert.equal(await vis(page, '#prepPop'), false, 'bảng CHUẨN BỊ đóng khi hộp mở');
    const r = await rows(page);
    assert.equal(r.length, 9, '9 dòng kiểm'); assert.ok((await page.evaluate(() => [...document.querySelectorAll('.pfbadge')].every(b => b.textContent.length > 0))), 'mỗi dòng có chữ ỔN/CHÚ Ý/LỖI (không chỉ màu)');
    const out = r.find(x => x.id === 'output'); assert.ok(out && out.level !== 'ok' && out.fix, 'chưa có màn thứ hai → dòng Output không xanh và có nút Sửa');
    const files = r.find(x => x.id === 'files'); assert.ok(files && files.level !== 'ok' && files.fix, 'file clip thiếu → có nút Sửa');
    assert.ok(await page.evaluate(() => /LỖI|CHÚ Ý|Cần/i.test(document.querySelector('.pfhead').textContent) || document.querySelector('.pfhead').className.includes('pf-')), 'có dòng tóm tắt');
    // KIỂM LẠI chạy lại
    const n0 = (await page.evaluate(() => window.__calls.filter(c => c === 'preflightFacts').length));
    await page.click('#pfAgain'); await wait(page, 400);
    assert.ok((await page.evaluate(() => window.__calls.filter(c => c === 'preflightFacts').length)) > n0, 'KIỂM LẠI gọi lại dữ kiện');
    // nút tự kiểm nhớ lựa chọn
    await page.uncheck('#pfAuto'); assert.equal(await page.evaluate(() => localStorage.getItem('pfAuto')), '0'); await page.check('#pfAuto');
    // Esc đóng
    await page.keyboard.press('Escape'); await wait(page, 80); assert.equal(await vis(page, '.pfdlg'), false, 'Esc đóng hộp');
    await page.close();
  }
  // ---- hôm nay đã kiểm rồi thì Mở LED không tự mở hộp lần nữa
  {
    const page = await dash('FULL', BAD, { today: new Date().toISOString().slice(0, 10) });
    await wait(page, 900);
    assert.equal(await vis(page, '.pfdlg'), false, 'hôm nay đã kiểm rồi: không tự mở');
    await page.close();
  }
  // ---- KARAOKE: không có nút, không có hộp (R15)
  {
    const page = await dash('KARAOKE', BAD, { today: '2000-01-01' });
    assert.equal(await vis(page, '#prepBtn'), false, 'KARAOKE không có nút CHUẨN BỊ');
    assert.equal(await vis(page, '.pfdlg'), false);
    await page.close();
  }
  await browser.close();
  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  console.log('preflight-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

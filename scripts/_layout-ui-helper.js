'use strict';
// (công cụ cho layout-split-ui-test / sidebar-collapse-ui-test — không nằm trong check) dựng dashboard.html với cầu nối giả getUiLayout/setUiLayout/showMode.
const path = require('path');
const { chromium } = require('playwright');
const R = f => 'file://' + path.join(__dirname, '..', 'renderer', f);
async function open(browser, mode, saved, size, errors) {
  const page = await browser.newPage({ viewport: size || { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e)));
  // S11.8: thanh chia và nút ◀/▶ thuộc bố cục cũ, nay chỉ hiện khi cửa sổ < 1280 px (≥ 1280 là khung Console).
  // Để giữ số đo của bài ở 1920×1080, chỉ giả innerWidth cho console.js không bật khung Console.
  if (process.env.LAYOUT_OLD) await page.addInitScript(() => Object.defineProperty(window, 'innerWidth', { get: () => 1279 }));
  await page.addInitScript(([mode, saved]) => {
    let liveOn = false, store = saved || null; window.__saved = []; window.__on = {}; window.__calls = [];
    window.ytp = {
      on: (n, f) => { (window.__on[n] = window.__on[n] || []).push(f); return () => {}; }, send: () => {},
      call: async (m, a) => {
        window.__calls.push(m);
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return mode;
        if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        if (m === 'sfxList' || m === 'dlIds') return [];
        if (m === 'getLedDrawer') return false;
        if (m === 'getUiLayout') return store;
        if (m === 'setUiLayout') { store = window.ytpLayout.normalize(a[0]); window.__saved.push(JSON.parse(JSON.stringify(store))); return store; }
        if (m === 'showModeGet') return { live: liveOn, output: false, blocking: false };
        if (m === 'showModeSet') { liveOn = a[0] === true && mode !== 'KARAOKE'; return { live: liveOn, output: false, blocking: false }; }
        if (m === 'dlState') return { jobs: [], counts: {}, running: false, mode: 'off', dir: '', defaultDir: '', custom: false };
        if (m === 'setScreen') return a[0];
        if (m === 'getSettings') return { tvOutput: 'AUTO' };
        return null;
      }
    };
  }, [mode, saved]);
  await page.goto(R('dashboard.html')); await page.waitForTimeout(700);
  return page;
}
// đo (điểm thiết kế: px màn hình × 16 / cỡ chữ gốc) + trạng thái các phần tử liên quan
const probe = page => page.evaluate(() => {
  const root = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16, d = px => Math.round(px * 16 / root);
  const box = s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { w: d(r.width), h: d(r.height), x: d(r.left), r: d(r.right), shown: e.getClientRects().length > 0 }; };
  const cb = document.querySelector('.cbody');
  return { right: box('.right'), queue: box('.queue'), results: box('.results'), sepQ: box('#laySepQ'), sepR: box('#laySepR'), btn: box('#qCollapse'),
    cls: [...cb.classList].filter(c => c.startsWith('lay-')), vars: ['--lay-rw', '--lay-qw'].map(k => document.documentElement.style.getPropertyValue(k)),
    ic: document.getElementById('qCollapseIc').textContent, exp: document.getElementById('qCollapse').getAttribute('aria-expanded'), dis: document.getElementById('qCollapse').getAttribute('aria-disabled'),
    sepQDis: document.getElementById('laySepQ').getAttribute('aria-disabled'), sepRDis: document.getElementById('laySepR').getAttribute('aria-disabled'),
    qlist: (() => { const e = document.getElementById('qlist'); return e.getClientRects().length > 0; })(), overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth };
});
module.exports = { chromium, open, probe };

'use strict';
// GĐ13.13 — thời gian FTB trong ⚙ (Chromium thật; main/mixer.js + main/store.js THẬT làm bộ não giả): 6 mức, đánh dấu, chọn bằng chuột/bàn phím, nhớ,
// bấm FTB thì màn tối dần ĐÚNG thời gian đã chọn (đo độ tối giữa chừng), bấm lại sáng dần cùng thời gian, nhạc không bị đụng, không tràn, KARAOKE không thấy.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { chromium } = require('playwright');
const { Mixer } = require('../main/mixer'); const { Store, Settings } = require('../main/store');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const shots = process.env.LED_SHOT ? path.join(__dirname, '..', 'docs', 'nghiem-thu') : null; if (shots) fs.mkdirSync(shots, { recursive: true });
  const settings = new Settings(new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-ftbui-'))));
  const holder = {}, cmds = [];
  const mixer = new Mixer(cmd => { cmds.push(cmd); if (holder.page) holder.page.evaluate(c => window.__emit('mixer', c), cmd).catch(() => {}); });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }); holder.page = page;
  page.on('pageerror', e => errors.push(String(e)));
  await page.exposeFunction('__main', async (m, a) => {
    switch (m) {
      case 'mixerSync': return mixer.syncCmd();
      case 'getLedDrawer': return true;
      case 'getLedAutoK': return true;
      case 'getLedQuick': return { fx: settings.quickPlayFx, sec: settings.quickPlaySec, ftb: settings.ftbSec };
      case 'setLedQuick': { const o = a[0] || {}; if (o.ftb !== undefined) settings.ftbSec = o.ftb; return { fx: settings.quickPlayFx, sec: settings.quickPlaySec, ftb: settings.ftbSec }; }
      case 'mixerFtb': return mixer.ftb(a[0], a[1] == null ? Math.round(settings.ftbSec * 1000) : a[1]);   // đúng như main.js
      default: return null;
    }
  });
  await page.addInitScript(() => {
    const handlers = {}; window.__sends = [];
    window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: (ch, d) => { window.__sends.push([ch, d]); },
      call: async (m, a) => {
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return 'FULL';
        if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        if (m === 'sfxList' || m === 'dlIds') return [];
        if (['mixerSync', 'getLedDrawer', 'getLedAutoK', 'getLedQuick', 'setLedQuick', 'mixerFtb'].includes(m)) return window.__main(m, a || []);
        return null;
      }
    };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
  const wait = ms => page.waitForTimeout(ms);
  const vis = sel => page.locator(sel).isVisible();
  const op = () => page.evaluate(() => parseFloat(getComputedStyle(document.getElementById('ftb')).opacity));
  const checked = () => page.evaluate(() => [...document.querySelectorAll('#ledOpts [data-ftbsec]')].filter(b => b.getAttribute('aria-checked') === 'true').map(b => b.dataset.ftbsec));
  const sends = () => page.evaluate(() => window.__sends.filter(m => m[0] === 'player-event' && m[1].kind !== 'pos').length);

  // 1) tooltip FTB nêu thời gian; ⚙ có nhóm 6 mức, đánh dấu 1 giây (mặc định)
  assert.ok((await page.locator('#ledFtb').getAttribute('title')).includes('1 giây'), 'tooltip FTB nêu 1 giây');
  await page.click('#ledGear'); await wait(60);
  assert.equal(await page.locator('#ledOpts [data-ftbsec]').count(), 6); assert.deepEqual(await checked(), ['1'], 'mặc định 1 giây');
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#ledOpts [data-ftbsec]')].map(b => b.dataset.ftbsec)), ['0.5', '1', '2', '3', '5', '10']);
  // 2) bàn phím: tới mục 3 giây bằng mũi tên rồi Space; menu vẫn mở; tooltip đổi
  await page.focus('#ledOpts [data-ftbsec="1"]'); await page.keyboard.press('ArrowRight'); assert.equal(await page.evaluate(() => document.activeElement.dataset.ftbsec), '1', 'mũi tên ngang không làm lạc focus');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowUp'); await page.focus('#ledOpts [data-ftbsec="3"]'); await page.keyboard.press('Space'); await wait(100);
  assert.equal(settings.ftbSec, 3, 'main nhớ 3 giây'); assert.deepEqual(await checked(), ['3']); assert.equal(await vis('#ledOpts'), true);
  assert.ok((await page.locator('#ledFtb').getAttribute('title')).includes('3 giây'), 'tooltip FTB đổi theo');
  await page.keyboard.press('Escape'); await wait(60); assert.equal(await vis('#ledOpts'), false);

  // 3) bấm FTB: lệnh mang 3000 ms; sau ~1,2 giây mới tối một phần, sau ~3,5 giây tối hẳn
  await page.click('#ledFtb'); await wait(1200);
  assert.deepEqual(cmds.filter(c => c.type === 'ftb').pop(), { type: 'ftb', on: true, ms: 3000 }, 'FTB gửi đúng 3000 ms');
  const mid = await op(); assert.ok(mid > 0.1 && mid < 0.9, 'giữa chừng đang tối dần (' + mid + ')');
  await wait(2400); assert.equal(await op(), 1, 'sau 3 giây tối hẳn'); assert.equal(await page.locator('#ledFtb').getAttribute('aria-pressed'), 'true');
  // 4) bấm lại: sáng dần cùng thời gian
  await page.click('#ledFtb'); await wait(1200);
  assert.deepEqual(cmds.filter(c => c.type === 'ftb').pop(), { type: 'ftb', on: false, ms: 3000 }); const mid2 = await op(); assert.ok(mid2 > 0.1 && mid2 < 0.9, 'sáng dần (' + mid2 + ')');
  await wait(2400); assert.equal(await op(), 0, 'sáng hẳn');
  // 5) đổi 0,5 giây: nhanh hơn rõ rệt
  await page.click('#ledGear'); await page.click('#ledOpts [data-ftbsec="0.5"]'); await page.keyboard.press('Escape'); await wait(60);
  await page.click('#ledFtb'); await wait(900); assert.equal(await op(), 1, '0,5 giây: sau 0,9 giây đã tối hẳn'); assert.equal(cmds.filter(c => c.type === 'ftb').pop().ms, 500);
  await page.click('#ledFtb'); await wait(900); assert.equal(await op(), 0);
  // 6) cửa sổ mở sau đọc đúng mức đã lưu
  const p2 = await browser.newPage({ viewport: { width: 1920, height: 1080 } }); p2.on('pageerror', e => errors.push(String(e)));
  await p2.exposeFunction('__main', async (m, a) => (m === 'getLedQuick' ? { fx: settings.quickPlayFx, sec: settings.quickPlaySec, ftb: settings.ftbSec } : m === 'getLedDrawer' ? true : null));
  await p2.addInitScript(() => { const h = {}; window.__emit = (c, d) => (h[c] || []).forEach(f => f(d)); window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); return () => {}; }, send: () => {}, call: async (m, a) => { if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } }; if (m === 'getMode') return 'FULL'; if (m === 'bannerInit') return { list: [], cur: null, colors: ['#fff'] }; if (m === 'sfxList' || m === 'dlIds') return []; return window.__main(m, a || []); } }; });
  await p2.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await p2.waitForTimeout(500);
  await p2.click('#ledGear'); await p2.waitForTimeout(60);
  assert.deepEqual(await p2.evaluate(() => [...document.querySelectorAll('#ledOpts [data-ftbsec][aria-checked=true]')].map(b => b.dataset.ftbsec)), ['0.5'], 'cửa sổ mở sau đọc đúng 0,5 giây'); await p2.close();
  // 7) không tràn ở 4 cỡ khi mở menu ⚙ (3 nhóm)
  for (const [w, h] of [[1920, 1080], [1600, 900], [1366, 768], [1280, 720]]) {
    await page.setViewportSize({ width: w, height: h }); await wait(150); await page.click('#ledGear'); await wait(60);
    const m = await page.evaluate(() => { const r = document.getElementById('ledOpts').getBoundingClientRect(), row = document.querySelector('#ledOpts .mrow').getBoundingClientRect(), its = [...document.querySelectorAll('#ledOpts .mrow [data-ftbsec]')].map(e => e.getBoundingClientRect()); return { l: r.left, t: r.top, r: r.right, b: r.bottom, vw: innerWidth, vh: innerHeight, rowH: row.height, rowTops: [...new Set(its.map(i => Math.round(i.top)))].length, rowW: row.width, itsW: its.reduce((a, i) => a + i.width, 0) }; });
    assert.ok(m.l >= 0 && m.t >= 0 && m.r <= m.vw && m.b <= m.vh, `${w}px: menu ⚙ tràn (${JSON.stringify(m)})`); assert.equal(m.rowTops, 1, `${w}px: 6 mức FTB nằm trên một hàng`);
    if (shots && (w === 1920 || w === 1280)) await page.screenshot({ path: path.join(shots, `led-ftb-menu-${w}x${h}.png`) });
    await page.keyboard.press('Escape'); await wait(40);
  }
  await page.setViewportSize({ width: 1920, height: 1080 });
  // 8) KARAOKE: không thấy; không có lệnh trình phát suốt bài
  await page.evaluate(() => window.__emit('mode', 'KARAOKE')); await wait(200); assert.equal(await vis('#ledGear'), false);
  assert.equal(await sends(), 0, 'không có lệnh tới trình phát/nhạc'); assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close();
  console.log('13.13 giao diện thời gian FTB (⚙ 6 mức đánh dấu, bàn phím, tooltip, FTB tối dần/sáng dần đúng thời gian đã chọn đo giữa chừng, 0,5 giây nhanh hơn, cửa sổ mở sau đọc đúng, không tràn 4 cỡ, KARAOKE không thấy): đạt');
})().catch(e => { console.error(e); process.exit(1); });

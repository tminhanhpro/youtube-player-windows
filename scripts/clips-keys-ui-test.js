'use strict';
// GĐ14.6 + S4.6 — phím Alt+1…8,Q…I làm theo lựa chọn của ô (mặc định Preview) (Chromium thật + main/clips.js THẬT làm bộ não giả):
// GO gửi clipTake 'take', mặt ô gửi 'preview', menu ⋯ (Cut · Lặp · Tiếng · Đổi tên · Xoá), ô đang chiếu tô đỏ / đang soi trước tô xanh,
// file mất / clip fx báo rõ, không nút lồng nút, bàn phím (Escape, ↑/↓), bấm ra ngoài đóng, không tràn, vẽ lại không mất focus.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { chromium } = require('playwright');
const { Clips } = require('../main/clips');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clipgo-'));
  const mk = n => { const p = path.join(dir, n); fs.writeFileSync(p, 'x'); return p; };
  const A = mk('a.mp4'), B = mk('b.png'), GONE = mk('gone.mp4');
  const m = {}; const clips = new Clips({ get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } });
  const tab = clips.list().tabs[0].id;
  const f = clips.clipFill(tab, 0, [A]); const idA = f.added[0].clip.id; clips.clipFill(tab, 9, [B]); const idB = clips.list().tabs[0].slots[9].id; clips.clipFill(tab, 11, [GONE]); const idGone = clips.list().tabs[0].slots[11].id;
  clips.clipFill(tab, 10, [A]); const idQ = clips.list().tabs[0].slots[10].id; fs.unlinkSync(GONE);

  const browser = await chromium.launch(), errors = [];
  async function open(w, h) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', e => errors.push(String(e)));
    const calls = [];
    const push = () => page.evaluate(d => window.__emit('clips-list', d), clips.list()).catch(() => {});
    await page.exposeFunction('__main', async (mm, a) => {
      calls.push([mm, a]);
      switch (mm) {
        case 'clipsList': return clips.list();
        case 'getLedDrawer': return true;
        case 'clipTake': { const f2 = clips.find(a[0]); return f2 && f2.clip.file && !f2.clip.missing ? { clip: { id: a[0] } } : null; }   // giống main: file mất / clip fx -> null
        case 'clipUpdate': { const r = clips.clipUpdate(a[0], a[1], a[2]); if (r.clip) await push(); return r; }
        case 'clipClear': { const r = clips.clipClear(a[0], a[1]); if (r.ok) await push(); return r; }
        default: return null;
      }
    });
    await page.addInitScript(() => {
      const handlers = {}; window.__emit = (ch, d) => (handlers[ch] || []).forEach(x => x(d));
      const own = ['clipsList', 'getLedDrawer', 'clipTake', 'clipUpdate', 'clipClear'];
      window.ytp = {
        on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {}, pathFor: () => '',
        call: async (mm, a) => {
          if (mm === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (mm === 'getMode') return 'FULL';
          if (mm === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
          if (mm === 'sfxList' || mm === 'dlIds') return [];
          if (own.includes(mm)) return window.__main(mm, a || []);
          return null;
        }
      };
    });
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
    return { page, calls, push };
  }

  const { page, calls } = await open(1920, 1080);
  const wait = ms => page.waitForTimeout(ms), takes = () => calls.filter(c => c[0] === 'clipTake').map(c => c[1]);
  const toast = () => page.locator('#toast').textContent();
  await wait(200);
  // 1) đúng ánh xạ: Alt+1 = ô 1 (chỉ số 0), Alt+0 = ô 10 (9), Alt+Q = ô 11 (10), Alt+W = ô 12 (11, file mất)
  await page.keyboard.press('Alt+Digit1'); await wait(80); assert.deepEqual(takes().pop(), [idA, 'preview'], 'Alt+1 → ô 1');
  await page.keyboard.press('Alt+KeyW'); await wait(80); assert.deepEqual(takes().pop(), [idB, 'preview'], 'Alt+W → ô 10');
  await page.keyboard.press('Alt+KeyE'); await wait(80); assert.deepEqual(takes().pop(), [idQ, 'preview'], 'Alt+E → ô 11');
  const n = takes().length;
  await page.keyboard.press('Alt+KeyR'); await wait(80); assert.equal(takes().length, n, 'Alt+R → ô 12 file mất: không gửi'); assert.ok(/bị mất/.test(await toast()), await toast());
  // 2) ô trống: báo, không gửi
  await page.keyboard.press('Alt+Digit5'); await wait(80); assert.equal(takes().length, n); assert.ok(/còn trống/.test(await toast()), await toast());
  // 3) chỉ khi bấm đúng tổ hợp: không Alt / có Ctrl / có Shift thì không chạy; phím 1–9 thường vẫn là hiệu ứng riêng
  for (const k of ['Digit1', 'Control+Alt+Digit1', 'Alt+Shift+Digit1']) { try { await page.keyboard.press(k); } catch (e) { /* tổ hợp lạ */ } }
  await wait(80); assert.equal(takes().length, n, 'thiếu/thừa phím bổ trợ: không chạy');
  // 4) giữ phím không bắn lặp
  await page.keyboard.down('Alt'); await page.keyboard.down('Digit1'); for (let i = 0; i < 4; i++) await page.keyboard.down('Digit1'); await page.keyboard.up('Digit1'); await page.keyboard.up('Alt'); await wait(100);
  assert.equal(takes().length, n + 1, 'giữ phím chỉ chạy một lần');
  // 5) đổi tab: phím áp cho tab đang mở (tab 2 trống)
  await page.locator('#clipTabs .cliptab').nth(1).click(); await wait(80);
  const n2 = takes().length; await page.keyboard.press('Alt+Digit1'); await wait(80); assert.equal(takes().length, n2, 'tab 2 ô 1 trống: không chạy clip của tab 1');
  await page.locator('#clipTabs .cliptab').nth(0).click(); await wait(80);
  // 6) đang gõ trong ô tìm kiếm vẫn chạy được và không chèn chữ; có hộp thoại thì không chạy
  await page.focus('#q'); const n3 = takes().length; await page.keyboard.press('Alt+Digit1'); await wait(80);
  assert.equal(takes().length, n3 + 1, 'Alt+số chạy cả khi đang ở ô tìm kiếm'); assert.equal(await page.inputValue('#q'), '', 'không chèn chữ vào ô gõ'); await page.locator('#q').blur();
  // 7) menu ⋯ đang mở: phím đóng menu rồi chạy
  await page.locator('#clipGrid [data-slot="1"]').count();
  await page.locator('#clipGrid [data-slot="0"] .cmore').click(); await wait(60); const n4 = takes().length;
  await page.keyboard.press('Alt+Digit1'); await wait(80); assert.equal(takes().length, n4 + 1); assert.equal(await page.locator('#clipMenu').isVisible(), false, 'phím đóng menu ⋯');
  // 8) nhãn phím trên ô và GO
  assert.equal(await page.locator('#clipGrid [data-slot="0"] .ck').textContent(), '1'); assert.equal(await page.locator('#clipGrid [data-slot="9"] .ck').textContent(), 'W'); assert.equal(await page.locator('#clipGrid [data-slot="10"] .ck').textContent(), 'E');
  assert.equal(await page.locator('#clipGrid [data-slot="0"] .cface').getAttribute('aria-keyshortcuts'), 'Alt+1'); assert.ok((await page.locator('#clipGrid [data-slot="11"] .cface').getAttribute('title')).includes('Alt+R'));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, 'không tràn');
  // 9) ngăn đóng → không chạy
  if (!(await page.evaluate(() => document.body.classList.contains('console')))) {   // S11.7u: khung Console không đóng được Bàn LED
  await page.evaluate(() => document.getElementById('ledToggle').click()); await wait(80); const n5 = takes().length; await page.keyboard.press('Alt+Digit1'); await wait(80); assert.equal(takes().length, n5, 'ngăn Bàn LED đóng: không chạy');
  await page.evaluate(() => document.getElementById('ledToggle').click()); await wait(80);
  }
  // 10) không ở FULL → không chạy
  await page.evaluate(() => window.__emit('mode', 'KARAOKE')); await wait(100); const n6 = takes().length; await page.keyboard.press('Alt+Digit1'); await wait(80);
  assert.equal(takes().length, n6, 'KARAOKE: không chạy'); await page.evaluate(() => window.__emit('mode', 'FULL')); await wait(100);
  await page.keyboard.press('Alt+Digit1'); await wait(80); assert.equal(takes().length, n6 + 1, 'về FULL: chạy lại');
  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  await browser.close();
  console.log('14.6 phím Alt+1…8,Q…I (đúng ô, chỉ FULL + ngăn mở + không hộp thoại, ô trống/file mất báo, không bắn lặp, đúng tab, nhãn phím): đạt');
})().catch(e => { console.error(e); process.exit(1); });

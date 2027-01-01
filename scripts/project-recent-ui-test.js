'use strict';
// GĐ20.5 → UX.5d (Chromium thật) — «Dự án gần đây» đã rời ⚙ sang Cài đặt → Dự án (UX.5c); ở cửa sổ chính còn: sự kiện «project-run» {kind:'open', path} mở đúng đường dẫn (báo kết quả, lý do lỗi, bỏ dữ liệu lạ),
// và phím Ctrl+S / Ctrl+O (Lưu / Mở dự án, CHỈ ở FULL/SMIX; KARAOKE không bắt phím; không bắt khi đang gõ ô nhập; không đụng nhạc; không lỗi JS).
require('./_them-menu');
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch(), errors = [], calls = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  let next = null, recent = [];
  await page.exposeFunction('__main', async (m, a) => {
    calls.push([m, a && a[0]]);
    switch (m) {
      case 'projectSave': case 'projectOpen': case 'projectUndo': { const r = next; if (r === 'THROW') throw new Error('x'); return r; }
      case 'projectRecent': return recent;
      case 'tplEventGet': return { event: {} };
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
        if (m === 'getMode') return window.__mode || 'FULL'; if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] }; if (m === 'sfxList' || m === 'dlIds') return [];
        if (m === 'getLedDrawer') return true;
        if (['projectSave', 'projectOpen', 'projectUndo', 'projectUndoInfo', 'projectRecent', 'tplEventGet'].includes(m)) return window.__main(m, a || []);
        return null;
      }
    };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
  const wait = ms => page.waitForTimeout(ms), vis = sel => page.locator(sel).isVisible();
  const names = () => calls.filter(c => c[0] !== 'projectRecent' && c[0] !== 'tplEventGet' && c[0] !== 'projectUndoInfo').map(c => c[0]);
  const emitApplied = async () => { await page.evaluate(() => window.__emit('project-applied', { name: 'x' })); await wait(150); };
  const runOpen = async (data, result) => { next = result; calls.length = 0; await page.evaluate(() => { const t = document.getElementById('toast'); t.hidden = true; t.textContent = ''; }); await page.evaluate(d => window.__emit('project-run', d), data); await wait(250); };
  // 1) UX.5d: ⚙ không còn nhóm «Dự án gần đây»; cửa sổ chính không tự hỏi danh sách (Cài đặt tự hỏi)
  assert.equal(await page.locator('#ledProjRecent').count(), 0, '⚙ không còn Dự án gần đây'); assert.ok(!calls.some(c => c[0] === 'projectRecent'), 'cửa sổ chính không hỏi projectRecent');
  // 2) project-run open + đường dẫn: gọi projectOpen đúng đường dẫn, báo kết quả
  await runOpen({ kind: 'open', path: 'E:\\Khac\\SN.ytp.json' }, { ok: true, name: 'SN', droppedTotal: 0, counts: {} });
  assert.deepEqual(calls.filter(c => c[0] === 'projectOpen'), [['projectOpen', 'E:\\Khac\\SN.ytp.json']]); assert.equal(await page.locator('#toast').textContent(), 'Đã mở dự án «SN»');
  // Mở (thanh Dự án, hộp chọn file) không gửi đường dẫn
  calls.length = 0; next = { ok: false, reason: 'CANCEL' }; await page.click('#projOpen'); await wait(200); assert.deepEqual(calls.filter(c => c[0] === 'projectOpen'), [['projectOpen', undefined]]);
  // 3) lý do lỗi của mục gần đây
  for (const [reason, msg] of [['MISSING', 'File dự án không còn ở chỗ cũ, đã bỏ khỏi danh sách gần đây'], ['NOT_RECENT', 'Dự án này không còn trong danh sách gần đây']]) {
    await runOpen({ kind: 'open', path: 'D:\\x.ytp.json' }, { ok: false, reason }); assert.equal(await page.locator('#toast').textContent(), msg, reason); }
  // 4) dữ liệu lạ từ Cài đặt/main: bỏ qua, không gọi gì
  for (const bad of [null, 'x', 5, { kind: 'open' }, { kind: 'open', path: '' }, { kind: 'open', path: 7 }, { kind: 'xoa', path: 'a' }]) { await runOpen(bad, { ok: true, name: 'Q', droppedTotal: 0, counts: {} }); assert.deepEqual(names(), [], 'dữ liệu lạ bị bỏ qua: ' + JSON.stringify(bad)); }
  // 6) Ctrl+S / Ctrl+O ở FULL
  next = { ok: true, path: 'C:\\a.ytp.json', name: 'K', bytes: 2048, counts: {} }; calls.length = 0; await page.keyboard.press('Control+s'); await wait(250); assert.deepEqual(names(), ['projectSave'], 'Ctrl+S ở FULL = Lưu dự án'); assert.equal(await page.locator('#toast').textContent(), 'Đã lưu dự án «K» (2 KB)');
  next = { ok: false, reason: 'CANCEL' }; calls.length = 0; await page.keyboard.press('Control+o'); await wait(250); assert.deepEqual(names(), ['projectOpen'], 'Ctrl+O ở FULL = Mở dự án');
  calls.length = 0; await page.keyboard.press('Control+Shift+s'); await page.keyboard.press('Control+Alt+o'); await page.keyboard.press('s'); await page.keyboard.press('o'); await wait(200); assert.deepEqual(names(), [], 'Ctrl+Shift/Alt hay phím trơn không kích hoạt');
  assert.equal(await page.evaluate(() => window.__sends.filter(m => m[0] === 'player-event' && m[1].kind !== 'pos').length), 0, 'không đụng nhạc (phím O trơn vẫn là Fade Out riêng, không tính ở đây)');
  // không bắt phím khi đang gõ ô tìm kiếm khác? Ctrl+S trong ô nhập chữ khác bị bỏ qua
  await page.evaluate(() => { const i = document.createElement('input'); i.type = 'text'; i.id = 'tmpIn'; document.body.appendChild(i); i.focus(); });
  calls.length = 0; await page.keyboard.press('Control+s'); await wait(200); assert.deepEqual(names(), [], 'đang gõ ô nhập khác thì không bắt'); await page.evaluate(() => document.getElementById('tmpIn').remove());
  // 7) KARAOKE: không bắt phím; SMIX: có
  await page.evaluate(() => window.__emit('mode', 'KARAOKE')); await wait(250); calls.length = 0; await page.keyboard.press('Control+s'); await page.keyboard.press('Control+o'); await wait(250); assert.deepEqual(names(), [], 'KARAOKE: không bắt Ctrl+S/Ctrl+O');
  await page.evaluate(() => window.__emit('mode', 'SMIX')); await wait(250); next = { ok: false, reason: 'CANCEL' }; calls.length = 0; await page.keyboard.press('Control+s'); await wait(250); assert.deepEqual(names(), ['projectSave'], 'SMIX: Ctrl+S = Lưu dự án');
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close();
  console.log('20.5/UX.5d Dự án gần đây (project-run) + Ctrl+S/Ctrl+O (mở đúng đường dẫn, lý do lỗi, dữ liệu lạ bị bỏ, Ctrl+S/Ctrl+O chỉ ở FULL/SMIX, không bắt khi gõ ô nhập/Shift/Alt, KARAOKE không bắt, không đụng nhạc): đạt');
})().catch(e => { console.error(e); process.exit(1); });

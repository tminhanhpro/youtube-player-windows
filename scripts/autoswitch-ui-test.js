'use strict';
// UX.4b (Chromium thật) — công tắc TỰ CHẠY ▶/⏸ trên hàng ĐANG DIỄN: KARAOKE không thấy (R15); FULL: ▶ khi dừng, bấm = bắt đầu (danh sách / bộ bài đã chọn),
// danh sách rỗng → mở hộp Tự chạy (không bắt đầu), đang chạy → ⏸ xanh + vị trí, bấm = dừng; lỗi (MC / bộ bài mất) báo đúng và mở hộp khi cần;
// chống bấm đúp; chuột phải mở hộp; lệnh `autorun-toggle` trong sổ lệnh chỉ chạy ở FULL; không tràn ngang, chữ ≥ 14 px, nút cao ≥ 40 px; không window.confirm.
require('./lib-show-strips');
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch(), errors = [];
  async function open(mode, w, h) {
    const page = await browser.newPage({ viewport: { width: w, height: h } }), calls = [];
    page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
    await page.exposeFunction('__rec', (m, a) => { calls.push([m, a]); });
    await page.addInitScript(m => {
      const hd = {}; window.__emit = (c, d) => (hd[c] || []).forEach(f => f(d));
      window.__ar = { items: [], running: false, index: -1, total: 0, startRes: { ok: true }, stopRes: { ok: true }, delay: 0 };
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      window.ytp = { on: (c, cb) => { (hd[c] = hd[c] || []).push(cb); return () => {}; }, send() {}, call: async (n, a) => {
        window.__rec(n, a);
        if (n === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (n === 'getMode') return m; if (n === 'setScreen') return a[0]; if (n === 'getScreen') return 'LIVE'; if (n === 'getSettings') return { tvOutput: 'AUTO' };
        const A = window.__ar;
        if (n === 'getAutoRun') return { config: { items: A.items, fx: 'tbar', loop: false, shuffle: false }, state: { running: A.running, total: A.total, index: A.index, source: 'list', deckId: '', reason: '' } };
        if (n === 'autoRunStart') { if (A.delay) await sleep(A.delay); return A.startRes; }
        if (n === 'autoRunStop') return A.stopRes;
        if (n === 'decksList') return [];
        return null;
      } };
    }, mode);
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
    await page.evaluate(() => window.__emit('state', { snap: { state: 'IDLE', nowPlaying: null, positionMs: 0, durationMs: 0, karaoke: true, netWait: false, dlVer: 0, queue: [], searchFilters: [] }, info: { ip: '1.2.3.4', port: 8080, qr: null, host: '', remoteConnected: false, who: null, net: { text: 'Wi-Fi', icon: 'wifi' }, cfg: { gridCols: 3, fullscreenSec: 0, qrHidden: false, maxHeight: 720, backend: 'AUTO' } }, ui: {} }));
    await page.waitForTimeout(200); return { page, calls };
  }
  const vis = (p, s) => p.locator(s).first().isVisible();
  const names = c => c.map(x => x[0]).filter(n => n === 'autoRunStart' || n === 'autoRunStop');
  const arEmit = (p, v) => p.evaluate(v => window.__emit('autorun', Object.assign({ running: false, total: 0, index: -1, clipId: '', nextClipId: '', waitingEnded: false, holding: false, mcLocked: false, cycle: 0, reason: '', source: 'list', deckId: '', deckName: '', cardId: '', ignored: 0 }, v)), v);
  const toastTxt = p => p.evaluate(() => { const t = document.getElementById('toast'); return t.hidden ? '' : t.textContent; });
  const closeDlg = async p => { if (await vis(p, '.ardlg')) { await p.keyboard.press('Escape'); await p.waitForTimeout(80); } };

  // ---------- KARAOKE: không thấy (R15)
  const { page: k } = await open('KARAOKE', 1920, 1080);
  assert.equal(await vis(k, '#sbAuto'), false, 'KARAOKE không thấy công tắc'); assert.equal(await vis(k, '#showBar'), false); await k.close();

  // ---------- SMIX: nút thuộc FULL nên không hiện; lệnh bị từ chối đúng lý do
  const { page: s } = await open('SMIX', 1920, 1080);
  assert.equal(await vis(s, '#sbAuto'), false, 'SMIX không có Bàn LED nên không có công tắc');
  assert.deepEqual(await s.evaluate(() => window.ytpCmds.run('autorun-toggle', { mode: 'SMIX' })), { ok: false, reason: 'mode' }); await s.close();

  // ---------- FULL
  for (const [w, h] of [[1920, 1080], [1366, 768]]) {
    const { page: p, calls } = await open('FULL', w, h), b = p.locator('#sbAuto');
    assert.equal(await b.isVisible(), true); assert.equal((await b.innerText()).replace(/\s+/g, ' ').trim(), '▶ TỰ CHẠY\nbấm = bắt đầu'.replace('\n', ' '));
    assert.equal(await b.getAttribute('aria-pressed'), 'false'); assert.ok(!(await b.evaluate(e => e.classList.contains('on'))));
    const m = await p.evaluate(() => { const e = document.getElementById('sbAuto'); return { ov: document.documentElement.scrollWidth - document.documentElement.clientWidth, h: e.getBoundingClientRect().height, fs: [...e.querySelectorAll('b, small')].map(x => parseFloat(getComputedStyle(x).fontSize)), n: document.querySelectorAll('#showBar > .sbtn').length }; });
    assert.ok(m.ov <= 0, 'không tràn ngang ' + w); assert.equal(m.n, 9, 'hàng vẫn 9 nút'); if (w === 1920) { assert.ok(m.h >= 40, 'cao ≥ 40 px: ' + m.h); assert.ok(m.fs.every(x => x >= 14), 'chữ ≥ 14 px: ' + m.fs); }
    if (w !== 1920) { await p.close(); continue; }

    // 1) danh sách rỗng: bấm → mở hộp Tự chạy, KHÔNG bắt đầu
    calls.length = 0; await b.click(); await p.waitForTimeout(250);
    assert.deepEqual(names(calls), [], 'danh sách rỗng không bắt đầu'); assert.equal(await vis(p, '.ardlg'), true, 'mở hộp Tự chạy'); assert.ok(/Chưa có mục nào/.test(await toastTxt(p)), 'báo vì sao mở hộp');
    await closeDlg(p); assert.equal(await vis(p, '.ardlg'), false);

    // 2) có danh sách: bấm → bắt đầu đúng 1 lần (không tham số = danh sách), KHÔNG mở hộp
    await p.evaluate(() => { window.__ar.items = [{ clipId: 'a', sec: 0 }, { clipId: 'b', sec: 0 }]; }); calls.length = 0;
    await b.click(); await p.waitForTimeout(250); assert.deepEqual(names(calls), ['autoRunStart']); assert.deepEqual(calls.find(x => x[0] === 'autoRunStart')[1], [], 'danh sách ô clip (không deckId)');
    assert.equal(await vis(p, '.ardlg'), false, 'không mở hộp khi bắt đầu được'); assert.ok(/Tự chạy bắt đầu/.test(await toastTxt(p)));
    // main báo đang chạy → ⏸ xanh + vị trí
    await p.evaluate(() => { Object.assign(window.__ar, { running: true, index: 1, total: 2 }); }); await arEmit(p, { running: true, index: 1, total: 2 }); await p.waitForTimeout(80);
    assert.ok((await b.innerText()).includes('⏸ TỰ CHẠY') && (await b.innerText()).includes('2/2 · bấm = dừng'), 'đang chạy: ⏸ + 2/2'); assert.equal(await b.getAttribute('aria-pressed'), 'true'); assert.ok(await b.evaluate(e => e.classList.contains('on')));
    const bg = await b.evaluate(e => getComputedStyle(e).backgroundColor); assert.notEqual(bg, await p.locator('[data-cmd="blackout"]').evaluate(e => getComputedStyle(e).backgroundColor), 'đang chạy không đỏ như Blackout'); assert.equal(bg, 'rgb(27, 94, 32)', 'xanh lá');
    // 3) đang chạy: bấm = dừng đúng 1 lần, không bắt đầu lại
    calls.length = 0; await b.click(); await p.waitForTimeout(250); assert.deepEqual(names(calls), ['autoRunStop']); assert.ok(/Đã dừng Tự chạy/.test(await toastTxt(p)));
    await p.evaluate(() => { window.__ar.running = false; }); await arEmit(p, { running: false, total: 2, index: -1, reason: 'stopped' }); await p.waitForTimeout(80);
    assert.ok((await b.innerText()).includes('▶ TỰ CHẠY') && (await b.innerText()).includes('bấm = bắt đầu')); assert.equal(await b.getAttribute('aria-pressed'), 'false');
    // 3b) giao diện nhớ sai (main đã chạy mà giao diện chưa kịp nhận kênh) → vẫn dừng đúng, vì lấy trạng thái mới từ main
    await p.evaluate(() => { window.__ar.running = true; window.__ar.index = 0; window.__ar.total = 2; }); calls.length = 0; await b.click(); await p.waitForTimeout(250); assert.deepEqual(names(calls), ['autoRunStop'], 'lấy trạng thái mới từ main'); await p.evaluate(() => { window.__ar.running = false; });
    // 4) chống bấm đúp: lệnh bắt đầu đang bay thì lần bấm thứ hai bị bỏ
    await p.evaluate(() => { window.__ar.delay = 300; }); calls.length = 0; await b.dblclick(); await p.waitForTimeout(500); assert.deepEqual(names(calls), ['autoRunStart'], 'bấm đúp chỉ bắt đầu một lần'); await p.evaluate(() => { window.__ar.delay = 0; });
    // 5) lỗi: MC đang giữ M → chỉ báo; bộ bài mất / không có lá → báo và mở hộp
    await p.evaluate(() => { window.__ar.startRes = { ok: false, reason: 'mc' }; }); await b.click(); await p.waitForTimeout(250); assert.ok(/phím M/.test(await toastTxt(p))); assert.equal(await vis(p, '.ardlg'), false, 'lỗi MC không mở hộp');
    for (const reason of ['nodeck', 'nocards']) { await p.evaluate(r => { window.__ar.startRes = { ok: false, reason: r }; }, reason); await b.click(); await p.waitForTimeout(250); assert.equal(await vis(p, '.ardlg'), true, reason + ' → mở hộp'); await closeDlg(p); }
    // 6) đã chọn bộ bài ở hộp Tự chạy → bấm bắt đầu bộ bài đó (kể cả khi danh sách rỗng)
    await p.evaluate(() => { window.__ar.items = []; window.__ar.startRes = { ok: true, ignored: 1 }; arSrcDeck = 'deck1'; }); calls.length = 0;
    await b.click(); await p.waitForTimeout(250); assert.deepEqual(calls.find(x => x[0] === 'autoRunStart')[1], ['deck1'], 'bắt đầu đúng bộ bài đã chọn'); assert.ok(/bỏ qua 1 lá/.test(await toastTxt(p))); await p.evaluate(() => { arSrcDeck = ''; });
    // 7) chuột phải = mở hộp, không bắt đầu / dừng
    calls.length = 0; await b.click({ button: 'right' }); await p.waitForTimeout(250); assert.equal(await vis(p, '.ardlg'), true, 'chuột phải mở hộp'); assert.deepEqual(names(calls), []); await closeDlg(p);
    // 8) sổ lệnh: lệnh chạy được bằng tên (tìm lệnh UX.8, ghim UX.9 dùng chung đường này)
    const c = await p.evaluate(() => { const x = window.ytpCmds.get('autorun-toggle'); return { tier: x.tier, modes: x.modes, danger: !!x.danger, confirm: !!x.confirm, ok: window.ytpCmds.run('autorun-toggle', { mode: 'FULL' }).ok }; });
    assert.deepEqual([c.tier, c.modes, c.danger, c.confirm, c.ok], [1, ['FULL'], false, false, true]); await p.waitForTimeout(250); await closeDlg(p);
    // 9) lệnh cũ «Tự chạy…» ở LED ▾ vẫn mở hộp
    await p.evaluate(() => { window.__ar.items = [{ clipId: 'a', sec: 0 }]; }); await p.evaluate(() => document.getElementById('ledSysAuto').click()); await p.waitForTimeout(200); assert.equal(await vis(p, '.ardlg'), true, 'LED ▾ → Tự chạy… vẫn mở hộp'); await closeDlg(p);
    await p.close();
  }
  await browser.close(); assert.deepEqual(errors, [], 'không lỗi JS / hộp thoại'); console.log('autoswitch-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

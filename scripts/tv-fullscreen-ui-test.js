'use strict';
// U2.6 (Chromium thật) — công tắc «Toàn màn hình» trong khung Output (FULL/SMIX), main giả.
// Kiểm: KARAOKE không thấy (R1); FULL thấy nút «Toàn màn hình: TẮT» (mặc định tắt); bấm -> gọi tvFullscreen(true) (main hiện hộp OK/Cancel);
// OK -> nút «BẬT» + thông báo nhắc Esc; Cancel -> vẫn TẮT + «Đã huỷ»; bấm khi đang BẬT -> tvFullscreen(false) (không hỏi); sự kiện tv-output cập nhật nút;
// chip khi phủ màn điều khiển; lỗi từ main -> thông báo, nút quay về đúng trạng thái; không lỗi JS, không hộp thoại của trình duyệt.
require('./_them-menu');
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');

const row = (id, n, name, pw, ph, o) => Object.assign({ id, n, name, label: 'Màn ' + n + (name ? ' · ' + name : ''), x: 0, y: 0, w: pw, h: ph, pw, ph, scale: 1, primary: false, host: false, picked: false }, o || {});
const DISP = [row(1, 1, 'Laptop', 1920, 1080, { primary: true, host: true }), row(2, 2, 'HDMI TV', 1920, 1080), row(3, 3, '', 1280, 384)];
const mk = (o) => {
  const x = Object.assign({ mode: 'AUTO', active: false, windowOpen: false, pickId: null, lost: false, via: 'auto', targetIdx: 1 }, o || {});
  const target = x.targetIdx === null ? null : DISP[x.targetIdx];
  const out = { mode: x.mode, active: x.active, windowOpen: x.windowOpen, displays: DISP.map(d => ({ ...d, picked: d.id === x.pickId })), target, pickId: x.pickId, lost: x.lost, via: x.via };
  out.chip = x.active && target ? { on: true, text: 'Đang xuất ' + target.pw + '×' + target.ph, tip: 'Đang xuất ra «' + target.label + '»' } : x.mode === 'OFF' ? { on: false, text: 'Chưa xuất', tip: 'Output đang TẮT.' } : !target ? { on: false, text: 'Chưa xuất', tip: 'Chưa thấy màn hình TV/LED thứ hai.' } : { on: false, text: 'Chưa xuất', tip: 'Đang mở cửa sổ Output' };
  return out;
};

(async () => {
  const browser = await chromium.launch(), errors = [], calls = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  let info = mk(), fsRes = null, pickRes = null, openRes = null, tvOutput = 'AUTO', infoCalls = 0;
  await page.exposeFunction('__main', async (m, a) => {
    if (m === 'tvInfo') { infoCalls++; return info; }
    if (m === 'tvPick') { calls.push([m, a]); return pickRes; }
    if (m === 'tvDisplays') { calls.push([m, a]); return info; }
    if (m === 'tvOpen') { calls.push([m, a]); return openRes; }
    if (m === 'tvFullscreen') { calls.push([m, a]); return fsRes; }
    if (m === 'getSettings') return { tvOutput, backend: 'AUTO', maxHeight: 720, gridCols: 3, fullscreenSec: 0, audioSink: 'default' };
    if (m === 'setSetting') { calls.push([m, a]); if (a[0] === 'tvOutput') tvOutput = a[1]; return true; }
    if (m === 'setScreen') { calls.push([m, a]); return a[0]; }
    return null;
  });
  await page.addInitScript(() => {
    const handlers = {}; window.__sends = [];
    window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: (ch, d) => { window.__sends.push([ch, d]); },
      call: async (m, a) => {
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return window.__mode || 'KARAOKE'; if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] }; if (m === 'sfxList' || m === 'dlIds') return [];
        if (m === 'getLedDrawer') return true;
        if (['tvInfo', 'tvPick', 'tvDisplays', 'tvOpen', 'tvFullscreen', 'getSettings', 'setSetting', 'setScreen'].includes(m)) return window.__main(m, a || []);
        return null;
      }
    };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
  const wait = ms => page.waitForTimeout(ms), vis = sel => page.locator(sel).isVisible();
  const toastText = async () => { const t = page.locator('#toast'); return (await t.isVisible()) ? await t.textContent() : ''; };
  const clearToast = () => page.evaluate(() => { const t = document.getElementById('toast'); t.hidden = true; t.textContent = ''; });
  const setMode = async m => { await page.evaluate(x => { window.__mode = x; window.__emit('mode', x); }, m); await wait(200); };
  const push = async i => { info = i; await page.evaluate(d => window.__emit('tv-output', d), i); await wait(80); };
  const opts = () => page.$$eval('#outSel option', ns => ns.map(n => ({ v: n.value, t: n.textContent, d: n.disabled })));


  const label = () => page.textContent('#outFs');
  const withFs = (on, o) => Object.assign(mk(o), { fullscreen: on, onHost: !!(o && o.host) });

  // 1) KARAOKE: không thấy (R1)
  assert.equal(await vis('#outFs'), false, 'KARAOKE: không có công tắc');
  // 2) FULL: mặc định TẮT
  await setMode('FULL'); await wait(100);
  await page.click('#outChip'); await wait(100);
  assert.equal(await vis('#outFs'), true, 'FULL thấy công tắc trong khung Output');
  assert.equal(await label(), 'Toàn màn hình: TẮT', 'mặc định TẮT'); assert.equal(await page.getAttribute('#outFs', 'aria-pressed'), 'false');
  assert.equal(await page.evaluate(() => document.getElementById('outFs').classList.contains('on')), false);

  // 3) bấm -> tvFullscreen(true); Cancel (main trả CANCEL) -> vẫn TẮT, báo đã huỷ
  calls.length = 0; fsRes = { ok: false, reason: 'CANCEL', info: withFs(false) };
  await clearToast(); await page.click('#outFs'); await wait(150);
  assert.deepEqual(calls, [['tvFullscreen', [true]]], 'bấm lúc TẮT: xin BẬT (main hiện hộp OK/Cancel)');
  assert.equal(await label(), 'Toàn màn hình: TẮT', 'Cancel: không đổi'); assert.ok((await toastText()).includes('huỷ'), 'báo đã huỷ');

  // 4) OK -> BẬT + nhắc Esc
  calls.length = 0; fsRes = { ok: true, info: withFs(true, { host: true, targetIdx: 0, active: true, via: 'host' }) };
  await clearToast(); await page.click('#outFs'); await wait(150);
  assert.deepEqual(calls, [['tvFullscreen', [true]]]);
  assert.equal(await label(), 'Toàn màn hình: BẬT'); assert.equal(await page.getAttribute('#outFs', 'aria-pressed'), 'true');
  assert.equal(await page.evaluate(() => document.getElementById('outFs').classList.contains('on')), true);
  const t4 = await toastText(); assert.ok(t4.includes('Esc'), 'nhắc nhấn Esc: ' + t4);

  // 5) bấm lúc BẬT -> tắt, không hỏi
  calls.length = 0; fsRes = { ok: true, info: withFs(false) };
  await clearToast(); await page.click('#outFs'); await wait(150);
  assert.deepEqual(calls, [['tvFullscreen', [false]]], 'bấm lúc BẬT: gửi tắt'); assert.equal(await label(), 'Toàn màn hình: TẮT'); assert.ok((await toastText()).includes('Đã tắt'));

  // 6) sự kiện tv-output cập nhật nút (ví dụ main tự đổi) + chip khi phủ màn điều khiển
  await push(withFs(true, { host: true, targetIdx: 0, active: true, via: 'host' }));
  assert.equal(await label(), 'Toàn màn hình: BẬT', 'main báo BẬT: nút theo');
  await push(withFs(false)); assert.equal(await label(), 'Toàn màn hình: TẮT');
  await push(Object.assign(mk(), { fullscreen: undefined })); assert.equal(await label(), 'Toàn màn hình: TẮT', 'thiếu trường (main cũ): TẮT');

  // 7) lỗi từ main -> báo, nút đúng trạng thái thật
  calls.length = 0; fsRes = null; await clearToast(); await page.click('#outFs'); await wait(150);
  assert.ok((await toastText()).includes('Không đổi được'), 'lỗi: báo'); assert.equal(await label(), 'Toàn màn hình: TẮT');
  fsRes = { ok: false, reason: 'BUSY', info: withFs(false) }; await clearToast(); await page.click('#outFs'); await wait(150);
  assert.equal(await toastText(), '', 'đang có hộp khác: im lặng');

  // 8) dữ liệu lạ không làm hỏng; Esc đóng khung như cũ (U2.4)
  await page.evaluate(() => window.__emit('tv-output', { fullscreen: true })); await wait(60); assert.equal(await label(), 'Toàn màn hình: TẮT', 'dữ liệu lạ bị bỏ');
  await page.keyboard.press('Escape'); await wait(80); assert.equal(await vis('#outPop'), false, 'Esc vẫn đóng khung Output (U2.4)');

  assert.deepEqual(errors, [], 'không lỗi JS / hộp thoại: ' + errors.join(' | '));
  await browser.close();
  console.log('tv-fullscreen-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

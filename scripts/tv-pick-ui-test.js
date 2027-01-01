'use strict';
// U2.4 (Chromium thật) — chip Output trên thanh trên (FULL/SMIX) + khung bật lên (danh sách màn hình, ⟳, Bật/Tắt Output), main giả.
// Kiểm: KARAOKE không thấy chip (R1); FULL/SMIX thấy chip gọn, bấm mở khung (Esc / bấm ngoài đóng); danh sách có «Tự động (Màn N)», màn điều khiển bị khoá;
// chọn màn gọi tvPick đúng id (Tự động = null), lỗi thì báo; ⟳ gọi tvDisplays; Bật/Tắt dùng lại đúng đường «MỞ TV/LED» và «Tắt LED»;
// sự kiện tv-output cập nhật chip (Chưa xuất / Đang xuất 1920×1080), dữ liệu lạ bị bỏ; cùng dữ liệu thì không dựng lại danh sách (đang mở không bị đóng);
// Mở TV/LED mà chỉ có một màn -> thông báo Win+P; có màn -> «Đang mở TV/LED trên …»; màn đã chọn mất -> ghi chú; không lỗi JS, không hộp thoại của trình duyệt.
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
  let info = mk(), pickRes = null, openRes = null, tvOutput = 'AUTO', infoCalls = 0;
  await page.exposeFunction('__main', async (m, a) => {
    if (m === 'tvInfo') { infoCalls++; return info; }
    if (m === 'tvPick') { calls.push([m, a]); return pickRes; }
    if (m === 'tvDisplays') { calls.push([m, a]); return info; }
    if (m === 'tvOpen') { calls.push([m, a]); return openRes; }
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
        if (['tvInfo', 'tvPick', 'tvDisplays', 'tvOpen', 'getSettings', 'setSetting', 'setScreen'].includes(m)) return window.__main(m, a || []);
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

  // 1) KARAOKE: không thấy chip Output (R1)
  assert.equal(await vis('#outBar'), false, 'KARAOKE: không có chip Output'); assert.equal(await vis('#outChip'), false);

  // 2) FULL: thấy chip gọn; khung đóng sẵn; bấm mở khung có đủ danh sách + ⟳ + Bật/Tắt
  await setMode('FULL'); assert.equal(await vis('#outBar'), true, 'FULL thấy chip Output'); assert.equal(await vis('#outChip'), true);
  assert.equal(await vis('#outPop'), false, 'khung đóng sẵn'); assert.equal(await page.getAttribute('#outChip', 'aria-expanded'), 'false');
  assert.ok(infoCalls >= 1, 'vào FULL: hỏi tvInfo'); await wait(100);
  assert.equal(await page.textContent('#outChip'), 'Chưa xuất');
  await page.click('#outChip'); await wait(100);
  assert.equal(await vis('#outPop'), true, 'bấm chip mở khung'); assert.equal(await page.getAttribute('#outChip', 'aria-expanded'), 'true');
  for (const id of ['outSel', 'outRefresh', 'outToggle', 'outStat']) assert.equal(await vis('#' + id), true, id);
  assert.equal(await page.textContent('#outStat'), 'Chưa xuất'); assert.equal(await page.textContent('#outToggle'), 'Tắt Output', 'đang AUTO: nút là Tắt Output');
  let o = await opts();
  assert.deepEqual(o.map(x => x.v), ['', '1', '2', '3']);
  assert.equal(o[0].t, 'Tự động (Màn 2)', 'Tự động ghi rõ đang chọn màn nào'); assert.equal(o[0].d, false);
  assert.equal(o[1].d, true, 'màn điều khiển bị khoá'); assert.ok(o[1].t.includes('(màn điều khiển)') && o[1].t.includes('chính') && o[1].t.includes('1920×1080'));
  assert.equal(o[2].d, false); assert.ok(o[2].t.includes('HDMI TV')); assert.ok(o[3].t.includes('1280×384'), 'hiện đúng điểm ảnh');
  assert.equal(await page.inputValue('#outSel'), '');
  // đóng khung: Esc, bấm ra ngoài, bấm chip lần nữa
  await page.keyboard.press('Escape'); await wait(60); assert.equal(await vis('#outPop'), false, 'Esc đóng khung'); assert.equal(await page.getAttribute('#outChip', 'aria-expanded'), 'false');
  await page.click('#outChip'); await wait(60); assert.equal(await vis('#outPop'), true); await page.mouse.click(600, 600); await wait(60); assert.equal(await vis('#outPop'), false, 'bấm ra ngoài đóng khung');
  await page.click('#outChip'); await wait(60); await page.click('#outChip'); await wait(60); assert.equal(await vis('#outPop'), false, 'bấm chip lần nữa đóng khung');
  await page.click('#outChip'); await wait(60);   // mở lại cho các bước sau

  // 3) chọn màn: tvPick đúng id; Tự động = null
  calls.length = 0; pickRes = { ok: true, info: mk({ pickId: 3, targetIdx: 2 }) };
  await page.selectOption('#outSel', '3'); await wait(150);
  assert.deepEqual(calls, [['tvPick', [3]]]); assert.equal(await page.inputValue('#outSel'), '3', 'hiện màn đã chọn'); assert.equal((await opts())[0].t, 'Tự động (Màn 3)');
  calls.length = 0; pickRes = { ok: true, info: mk() };
  await page.selectOption('#outSel', ''); await wait(150); assert.deepEqual(calls, [['tvPick', [null]]]); assert.equal(await page.inputValue('#outSel'), '');
  // chọn lỗi (màn vừa rút): báo, danh sách về trạng thái thật của main
  calls.length = 0; await clearToast(); pickRes = { ok: false, reason: 'GONE', info: mk() };
  await page.selectOption('#outSel', '2'); await wait(200);
  assert.equal(await toastText(), 'Không chọn được màn hình này (đã rút cáp hoặc là màn hình điều khiển)'); assert.equal(await page.inputValue('#outSel'), '', 'quay về đúng trạng thái của main');
  pickRes = null; await clearToast(); await page.selectOption('#outSel', '2'); await wait(200); assert.ok((await toastText()).startsWith('Không chọn được'), 'main không trả gì: vẫn báo, không lỗi JS');

  // 4) làm mới
  calls.length = 0; await clearToast(); info = mk({ targetIdx: 2 });
  await page.click('#outRefresh'); await wait(150); assert.deepEqual(calls, [['tvDisplays', []]]); assert.equal(await toastText(), 'Đã dò lại màn hình: 3 màn hình'); assert.equal((await opts())[0].t, 'Tự động (Màn 3)', 'danh sách vẽ lại theo kết quả dò');

  // 5) sự kiện tv-output: chip + dữ liệu lạ
  await push(mk({ active: true, windowOpen: true })); assert.equal(await page.textContent('#outChip'), '1920×1080', 'chip gọn khi đang xuất'); assert.equal(await page.textContent('#outStat'), 'Đang xuất 1920×1080', 'khung hiện đủ chữ');
  assert.equal(await page.locator('#outChip').evaluate(n => n.classList.contains('on')), true); assert.ok((await page.getAttribute('#outChip', 'title')).includes('HDMI TV'));
  await push(mk({ active: true, targetIdx: 2 })); assert.equal(await page.textContent('#outChip'), '1280×384'); assert.equal(await page.textContent('#outStat'), 'Đang xuất 1280×384');
  await push(mk({ mode: 'OFF' })); assert.equal(await page.textContent('#outChip'), 'Chưa xuất'); assert.equal(await page.textContent('#outWhy'), 'Output đang TẮT.', 'lý do hiện trong khung'); assert.equal(await page.locator('#outChip').evaluate(n => n.classList.contains('on')), false);
  assert.equal(await page.textContent('#outToggle'), 'Bật Output', 'đang OFF: nút là Bật Output'); assert.equal(await page.locator('#outToggle').evaluate(n => n.classList.contains('on')), false);
  await page.evaluate(() => window.__emit('tv-output', { mode: 'x', displays: 5, chip: 1 })); await page.evaluate(() => window.__emit('tv-output', null)); await page.evaluate(() => window.__emit('tv-output', 'lạ')); await wait(60);
  assert.equal(await page.textContent('#outToggle'), 'Bật Output', 'dữ liệu lạ bị bỏ, giữ nguyên');

  // 6) cùng dữ liệu: không dựng lại danh sách (danh sách đang mở không bị đóng)
  await push(mk({ targetIdx: 1 })); await page.evaluate(() => { document.querySelector('#outSel option:nth-child(3)').__mark = 1; });
  await push(mk({ targetIdx: 1, active: true })); assert.equal(await page.evaluate(() => !!document.querySelector('#outSel option:nth-child(3)').__mark), true, 'chỉ đổi chip: giữ nguyên các <option>');
  // màn đã chọn mất -> ghi chú
  await push(mk({ pickId: 3, lost: true, targetIdx: 1 })); assert.ok((await page.getAttribute('#outSel', 'title')).includes('không còn')); assert.equal(await page.inputValue('#outSel'), '', 'màn đã chọn mất: hiện Tự động');

  // 7) Bật/Tắt Output dùng lại đúng đường cũ
  await push(mk()); calls.length = 0; tvOutput = 'AUTO'; await clearToast();
  await page.click('#outToggle'); await wait(250);
  assert.ok(calls.some(c => c[0] === 'setSetting' && c[1][0] === 'tvOutput' && c[1][1] === 'OFF'), 'Tắt Output = đặt tvOutput OFF (như «Tắt LED»)');
  assert.ok((await toastText()).startsWith('Đã tắt xuất ra màn LED/TV'));
  await push(mk({ mode: 'OFF', targetIdx: 1 })); calls.length = 0; openRes = { ok: true, noScreen: false, info: mk({ targetIdx: 1 }) }; await clearToast();
  await page.click('#outToggle'); await wait(300);
  assert.deepEqual(calls.filter(c => c[0] !== 'getSettings').map(c => c[0] + (c[1].length ? ':' + c[1].join('/') : '')), ['setSetting:tvOutput/AUTO', 'setScreen:LIVE', 'tvOpen'], 'Bật Output = đúng đường «MỞ TV/LED» + dò màn');
  assert.equal(await toastText(), 'Đang mở TV/LED trên «Màn 2 · HDMI TV»…');

  // 8) MỞ TV/LED khi chỉ có một màn: thông báo Win+P (hộp thoại do main hiện)
  calls.length = 0; tvOutput = 'AUTO'; openRes = { ok: false, noScreen: true, info: mk({ targetIdx: null }) }; await clearToast();
  await page.click('#scrOn'); await wait(300);
  assert.ok(calls.some(c => c[0] === 'tvOpen'), 'MỞ TV/LED gọi tvOpen');
  assert.equal(await toastText(), 'Chưa thấy màn hình TV/LED thứ hai. Cắm HDMI, nhấn Windows + P và chọn Mở rộng, rồi nhấn PHÁT lại.');
  assert.equal(await page.textContent('#outChip'), 'Chưa xuất'); assert.equal((await opts())[0].t, 'Tự động (chưa thấy màn ngoài)');
  // main cũ/giả không có tvOpen: thông báo mặc định, không lỗi
  calls.length = 0; openRes = null; await clearToast(); await page.click('#scrOn'); await wait(300);
  assert.ok((await toastText()).startsWith('Đã bật xuất ra TV/LED. Cắm HDMI'), 'tvOpen null: giữ thông báo cũ');

  // 9) SMIX cũng thấy; thanh trên KHÔNG bị đẩy: các nút bên phải (Chế độ, Cài đặt, sáng/tối) vẫn trong khung 1920 ở cả FULL và SMIX; khung bật lên không tràn cửa sổ
  await setMode('SMIX'); assert.equal(await vis('#outBar'), true, 'SMIX thấy chip Output'); await push(mk({ active: true }));
  const rights = () => page.evaluate(() => { const g = id => Math.round(document.querySelector(id).getBoundingClientRect().right); return { mode: g('.modewrap'), tgrp: g('.tgrp'), chip: g('#outChip') }; });
  let rt = await rights(); assert.ok(rt.mode <= 1920 && rt.tgrp <= 1920, 'SMIX 1920: nút Chế độ / Cài đặt không bị đẩy ra ngoài: ' + JSON.stringify(rt));
  await setMode('FULL'); rt = await rights(); assert.ok(rt.tgrp <= 1920, 'FULL 1920: nút Cài đặt trong khung: ' + JSON.stringify(rt)); await setMode('SMIX');
  assert.equal(await vis('.top .tag'), false, 'FULL/SMIX: nhãn MUSIC TV nhường chỗ');
  await page.setViewportSize({ width: 1366, height: 768 }); await wait(150);
  if (await vis('#outPop')) { const pr = await page.evaluate(() => Math.round(document.getElementById('outPop').getBoundingClientRect().right)); assert.ok(pr <= 1366, 'khung Output không tràn cửa sổ 1366 (right ' + pr + ')'); }
  else { await page.click('#outChip'); await wait(120); const pr = await page.evaluate(() => Math.round(document.getElementById('outPop').getBoundingClientRect().right)); assert.ok(pr <= 1366, 'khung Output không tràn cửa sổ 1366 (right ' + pr + ')'); }
  await page.setViewportSize({ width: 1920, height: 1080 }); await wait(100);

  // 10) quay về KARAOKE: ẩn lại (R1)
  await setMode('KARAOKE'); assert.equal(await vis('#outBar'), false); assert.equal(await vis('#outPop'), false, 'KARAOKE: khung cũng ẩn'); assert.equal(await vis('.top .tag'), true, 'KARAOKE: nhãn MUSIC TV vẫn như cũ (R1)');

  assert.deepEqual(errors, [], 'không lỗi JS / hộp thoại: ' + errors.join(' | '));
  await browser.close();
  console.log('tv-pick-ui-test: OK');
})().catch(e => { console.error('THẤT BẠI:', e); process.exit(1); });

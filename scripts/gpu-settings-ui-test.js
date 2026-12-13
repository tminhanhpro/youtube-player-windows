'use strict';
// U18.2 (Chromium thật) — Cài đặt → Card đồ hoạ → «Ưu tiên card của Windows», main giả: hai ô chọn hiện đúng giá trị đã lưu, «Áp dụng» gửi đúng một lệnh gpuPrefSet
// với cả hai ô, báo cần khởi động lại + hiện nút «Khởi động lại app», nút đó gọi gpuPrefRestart và báo lý do khi bị chặn (dự án chưa lưu / đang ghi hình / đang phát),
// bản chạy từ mã nguồn khoá ô «Dựng hình» (vẫn đổi được «Giải mã video»), ghi registry lỗi thì báo rõ, câu chữ không hứa «Output mở lại/chớp màn hình», không tràn ngang, không lỗi JS.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch(), errors = [];
  const p = await browser.newPage({ viewport: { width: 1100, height: 760 } });
  p.on('pageerror', e => errors.push(String(e)));
  const calls = [];
  let saved = { render: 'auto', decode: 'auto' }, started = { render: 'auto', decode: 'auto' }, canReg = true, reason, registry = 'none', setMode = 'ok', restartMode = 'ok';
  const info = () => ({ pref: saved, startedWith: started, needsRestart: saved.render !== started.render || saved.decode !== started.decode, canRegistry: canReg, registry: canReg ? registry : null, reason });
  await p.exposeFunction('__m', async (m, a) => {
    calls.push([m, ...(a || [])]);
    if (m === 'gpuList') return { ok: true, text: 'x', gpus: [{ n: 1, name: 'Intel(R) HD Graphics 630', mb: 1024, capped: false, memText: '1.024 MB', pct: 3 }] };
    if (m === 'gpuPrefGet') return info();
    if (m === 'gpuPrefSet') {
      if (setMode === 'throw') throw new Error('boom');
      if (setMode === 'fail') return { ok: false, reason: 'SAVE' };
      const o = a[0] || {}; saved = { render: o.render, decode: o.decode }; if (canReg && setMode === 'ok') registry = o.render === 'auto' ? 'none' : o.render;
      const needs = saved.render !== started.render || saved.decode !== started.decode;
      return { ok: true, pref: saved, needsRestart: needs, regOk: setMode !== 'regfail' && canReg, regReason: setMode === 'regfail' ? 'REG' : !canReg ? 'DEV' : undefined, registry, note: needs ? 'Đã lưu. Cần KHỞI ĐỘNG LẠI app để áp dụng (Windows chỉ đổi card cho tiến trình lúc nó mở; cả app và cửa sổ Output dùng chung một tiến trình đồ hoạ nên không đổi riêng Output được).' : '' };
    }
    if (m === 'gpuPrefRestart') return restartMode === 'ok' ? { ok: true } : restartMode === 'throw' ? (() => { throw new Error('boom'); })() : { ok: false, reason: restartMode };
    return null;
  });
  await p.addInitScript(() => { window.ytp = { on: () => () => {}, send() {}, call: async (m, a) => window.__m(m, a || []) }; });
  const open = async () => { calls.length = 0; await p.goto('about:blank'); await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'settings.html') + '#gpu'); await p.waitForTimeout(300); };
  const txt = s => p.evaluate(x => (document.querySelector(x) || {}).textContent || '', s);

  await open();
  assert.ok(calls.some(c => c[0] === 'gpuPrefGet'), 'mở mục thì đọc ưu tiên đã lưu');
  assert.equal(await p.inputValue('#gpuRender'), 'auto'); assert.equal(await p.inputValue('#gpuDecode'), 'auto');
  assert.deepEqual(await p.$$eval('#gpuRender option', o => o.map(x => x.value)), ['auto', 'high', 'saving']);
  assert.deepEqual(await p.$$eval('#gpuDecode option', o => o.map(x => x.value)), ['auto', 'off']);
  assert.ok((await txt('#gpuPrefState')).includes('Tự động') && (await txt('#gpuPrefState')).includes('chưa đặt'), await txt('#gpuPrefState'));
  assert.equal(await p.isHidden('#gpuRestart'), true, 'chưa đổi gì thì chưa có nút khởi động lại');
  assert.equal(await p.isDisabled('#gpuRender'), false);
  // Câu chữ đúng thực tế
  const page = await txt('#gpuPane');
  assert.ok(page.includes('khởi động lại'), 'nói rõ phải khởi động lại'); assert.ok(page.includes('MỘT tiến trình đồ hoạ chung'), 'nói rõ không đổi riêng Output');
  assert.ok(!/Output đang mở sẽ mở lại|chớp màn hình/.test(page), 'không hứa điều không làm được');
  assert.ok(!/chỉ để xem|chưa đổi gì ở máy/.test(page), 'câu «chỉ để xem» của U18.1 đã được sửa');

  // Áp dụng: một lệnh, mang cả hai ô
  await p.selectOption('#gpuRender', 'high'); await p.selectOption('#gpuDecode', 'off');
  let n0 = calls.length; await p.click('#gpuApply'); await p.waitForTimeout(250);
  assert.deepEqual(calls.slice(n0).filter(c => c[0] === 'gpuPrefSet'), [['gpuPrefSet', { render: 'high', decode: 'off' }]], 'đúng một lệnh gpuPrefSet với cả hai ô');
  assert.equal(await p.isHidden('#gpuRestart'), false, 'hiện nút khởi động lại'); assert.ok((await txt('#gpuPrefMsg')).includes('KHỞI ĐỘNG LẠI'), await txt('#gpuPrefMsg')); assert.equal(await p.locator('#gpuPrefMsg.bad').count(), 0);
  assert.ok((await txt('#gpuPrefState')).includes('Hiệu năng cao') && (await txt('#gpuPrefState')).includes('Tắt giải mã'), 'dòng trạng thái ghi đúng giá trị đã lưu');
  assert.equal(await p.inputValue('#gpuRender'), 'high');
  // Khởi động lại: bị chặn vì dự án chưa lưu → nói rõ, không kẹt nút
  for (const [why, word] of [['DIRTY', 'chưa lưu'], ['REC', 'ghi hình'], ['LIVE', 'phát trực tiếp']]) {
    restartMode = why; n0 = calls.length; await p.click('#gpuRestart'); await p.waitForTimeout(150);
    assert.deepEqual(calls.slice(n0), [['gpuPrefRestart']], 'một cú bấm một lệnh');
    assert.ok((await txt('#gpuPrefMsg')).includes(word), why + ': ' + await txt('#gpuPrefMsg')); assert.equal(await p.locator('#gpuPrefMsg.bad').count(), 1); assert.equal(await p.isDisabled('#gpuRestart'), false, 'nút không kẹt');
  }
  restartMode = 'throw'; await p.click('#gpuRestart'); await p.waitForTimeout(150); assert.equal(await p.locator('#gpuPrefMsg.bad').count(), 1, 'lệnh ném lỗi → báo, không vỡ trang');
  restartMode = 'ok'; await p.click('#gpuRestart'); await p.waitForTimeout(150); assert.ok((await txt('#gpuPrefMsg')).includes('Đang khởi động lại')); assert.equal(await p.locator('#gpuPrefMsg.bad').count(), 0);

  // Đã lưu từ trước, mở lại mục: ô hiện đúng; đổi về giống lúc mở app thì hết nút khởi động lại
  await open();
  assert.equal(await p.inputValue('#gpuRender'), 'high'); assert.equal(await p.inputValue('#gpuDecode'), 'off'); assert.equal(await p.isHidden('#gpuRestart'), false, 'còn chờ khởi động lại');
  await p.selectOption('#gpuRender', 'auto'); await p.selectOption('#gpuDecode', 'auto'); await p.click('#gpuApply'); await p.waitForTimeout(250);
  assert.equal(await p.isHidden('#gpuRestart'), true, 'trở về như lúc mở app → khỏi khởi động lại'); assert.ok((await txt('#gpuPrefMsg')).includes('Không có gì cần đổi'));

  // Ghi registry lỗi: báo rõ nhưng cài đặt vẫn lưu
  setMode = 'regfail'; await p.selectOption('#gpuRender', 'saving'); await p.click('#gpuApply'); await p.waitForTimeout(250);
  assert.equal(await p.locator('#gpuPrefMsg.bad').count(), 1); assert.ok((await txt('#gpuPrefMsg')).includes('chưa ghi được ưu tiên của Windows'), await txt('#gpuPrefMsg'));
  // Lưu lỗi / lệnh ném lỗi
  setMode = 'fail'; await p.click('#gpuApply'); await p.waitForTimeout(200); assert.ok((await txt('#gpuPrefMsg')).includes('Không lưu được')); assert.equal(await p.isDisabled('#gpuApply'), false, 'nút Áp dụng không kẹt');
  setMode = 'throw'; await p.click('#gpuApply'); await p.waitForTimeout(200); assert.equal(await p.locator('#gpuPrefMsg.bad').count(), 1); assert.equal(await p.isDisabled('#gpuApply'), false);

  // Chạy từ mã nguồn: ô «Dựng hình» khoá + giải thích, ô giải mã vẫn đổi được
  setMode = 'ok'; canReg = false; reason = 'DEV'; saved = { render: 'auto', decode: 'auto' }; started = { render: 'auto', decode: 'auto' }; await open();
  assert.equal(await p.isDisabled('#gpuRender'), true, 'ô Dựng hình bị khoá'); assert.equal(await p.isDisabled('#gpuDecode'), false, 'ô Giải mã còn dùng được'); assert.ok((await txt('#gpuPrefState')).includes('npm start'), await txt('#gpuPrefState'));
  await p.selectOption('#gpuDecode', 'off'); await p.click('#gpuApply'); await p.waitForTimeout(250);
  assert.equal(await p.isHidden('#gpuRestart'), false, 'đổi giải mã cũng cần khởi động lại');

  // Không tràn ngang
  for (const w of [1100, 720]) { await p.setViewportSize({ width: w, height: 600 }); await p.waitForTimeout(80); assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'không tràn ngang ở ' + w); }
  // Chỉ gọi các lệnh của mục này
  const names = new Set(calls.map(c => c[0])); for (const n of names) assert.ok(['gpuList', 'gpuPrefGet', 'gpuPrefSet', 'gpuPrefRestart'].includes(n), 'lệnh lạ: ' + n);
  await browser.close();
  assert.deepEqual(errors, [], errors.join(' | ')); console.log('gpu-settings-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

'use strict';
// U13.2b (node, không cần Electron/Chromium) — hộp «Đã hát»: renderer/sunglist.js với DOM GIẢ tối thiểu + kiểm nối dây
// (nút chỉ FULL/SMIX, IPC, CSS đã px2rem, script nạp ở dashboard.html, KARAOKE không đổi).
// ⚠️ Không phải test Playwright: chưa kiểm vẽ thật trong cửa sổ Electron (xem tài liệu U13.2).
const assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
globalThis.window = globalThis;
const SG = require('../renderer/sunglist');

class El {
  constructor(tag) { this.tag = tag; this.className = ''; this.children = []; this.listeners = {}; this.dataset = {}; this.attrs = {}; this.textContent = ''; this.title = ''; this.type = ''; this._h = ''; }
  set innerHTML(v) { this._h = v; this.children = []; } get innerHTML() { return this._h; }
  appendChild(c) { this.children.push(c); return c; }
  setAttribute(k, v) { this.attrs[k] = v; }
  addEventListener(ev, f) { (this.listeners[ev] = this.listeners[ev] || []).push(f); }
  click() { return Promise.all((this.listeners.click || []).map(f => f())); }
  all(pred, out) { out = out || []; if (pred(this)) out.push(this); this.children.forEach(c => c.all(pred, out)); return out; }
  text() { return this.textContent + this.children.map(c => c.text()).join(' '); }
}
const doc = { createElement: t => new El(t) };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  // 1) chữ thuần
  const now = new Date(2026, 11, 11, 15, 0).getTime();
  assert.equal(SG.fmtTime(0), '—'); assert.equal(SG.fmtTime('x'), '—'); assert.equal(SG.fmtTime(new Date(2026, 11, 11, 9, 5).getTime(), now), '09:05');
  assert.equal(SG.fmtTime(new Date(2026, 11, 10, 21, 30).getTime(), now), '10/12 21:30');
  assert.equal(SG.sourceText({ local: true }), 'Trong máy'); assert.equal(SG.sourceText({ local: true, trim: { in: 3 } }), 'Trong máy · ✂ đã cắt');
  assert.equal(SG.sourceText({ local: false, channel: 'Kênh A' }), 'Kênh A'); assert.equal(SG.sourceText({ local: false, channel: '' }), 'YouTube');
  assert.equal(SG.sourceText({ local: false, trim: { in: 3 } }), 'YouTube', 'bài YouTube không có nhãn cắt'); assert.equal(SG.sourceText(null), '');
  for (const k of ['NOTFOUND', 'MISSING', 'DUPLICATE', 'FULL']) assert.ok(SG.reasonText(k).length > 10);
  assert.equal(SG.reasonText('LẠ'), 'Không thêm được bài này'); assert.equal(SG.reasonText(undefined), 'Không thêm được bài này');

  // 2) hộp
  let data = [
    { id: 'a1', videoId: 'AAAAAAAAAAA', title: 'Bài A', channel: 'Kênh', durationSec: 200, local: false, atEpochMs: now },
    { id: 'b2', videoId: 'local-1', title: 'File B', channel: 'Trong máy', durationSec: 0, local: true, atEpochMs: now - 1000, trim: { in: 5 } }
  ];
  const calls = [], toasts = []; let changes = [];
  let addRes = { ok: true };
  const call = async (m, a) => {
    calls.push([m, a]);
    if (m === 'sungList') return data.map(x => ({ ...x }));
    if (m === 'sungAdd') return addRes;
    if (m === 'sungRemove') { data = data.filter(x => x.id !== a[0]); return true; }
    throw new Error('lệnh lạ ' + m);
  };
  const d = new El('div');
  const view = SG.build(d, { call, toast: t => toasts.push(t), onChange: n => changes.push(n), doc });
  await sleep(10);
  assert.equal(view.count(), 2); assert.deepStrictEqual(changes, [2]);
  let rows = d.all(e => e.className === 'sg-row'); assert.equal(rows.length, 2);
  assert.ok(rows[0].text().includes('Bài A') && rows[1].text().includes('File B') && rows[1].text().includes('✂ đã cắt'));
  assert.ok(d.text().includes('2 bài vừa hát'));
  assert.ok(!JSON.stringify(calls).includes('\\'), 'không truyền đường dẫn');

  // bấm dòng = thêm cuối; Lên đầu = thêm lên đầu
  const btn = (row, k) => row.all(e => e.dataset.k === k)[0];
  await btn(rows[0], 'sgAdd').click(); assert.deepStrictEqual(calls.filter(c => c[0] === 'sungAdd').pop(), ['sungAdd', ['a1', false]]); assert.ok(toasts.pop().includes('Bài A'));
  await btn(rows[0], 'sgNext').click(); assert.deepStrictEqual(calls.filter(c => c[0] === 'sungAdd').pop(), ['sungAdd', ['a1', true]]); assert.ok(toasts.pop().includes('lên đầu'));
  // lỗi rõ ràng
  addRes = { ok: false, reason: 'DUPLICATE' }; await btn(rows[0], 'sgAdd').click(); assert.equal(toasts.pop(), SG.reasonText('DUPLICATE'));
  addRes = { ok: false, reason: 'MISSING' }; await btn(rows[1], 'sgAdd').click(); assert.ok(toasts.pop().includes('không còn trong máy'));
  addRes = { ok: false, reason: 'NOTFOUND' }; const nl = calls.filter(c => c[0] === 'sungList').length; await btn(rows[0], 'sgAdd').click(); await sleep(10);
  assert.equal(calls.filter(c => c[0] === 'sungList').length, nl + 1, 'dòng không còn -> tải lại danh sách');
  // xoá một dòng -> tải lại, vẽ lại
  rows = d.all(e => e.className === 'sg-row'); await btn(rows[0], 'sgDel').click(); await sleep(10);
  assert.deepStrictEqual(calls.filter(c => c[0] === 'sungRemove').pop(), ['sungRemove', ['a1']]);
  assert.equal(view.count(), 1); assert.equal(d.all(e => e.className === 'sg-row').length, 1); assert.equal(changes.pop(), 1);
  // trống
  data = []; await view.refresh(); assert.equal(view.count(), 0); assert.ok(d.text().includes('Chưa có bài nào được hát')); assert.equal(d.all(e => e.className === 'sg-row').length, 0);
  // lệnh lỗi -> không ném
  const d2 = new El('div'); const v2 = SG.build(d2, { call: async () => { throw new Error('x'); }, toast: () => {}, doc }); await sleep(10); assert.equal(v2.count(), 0);
  const d3 = new El('div'); const v3 = SG.build(d3, { call: async () => 'lạ', toast: () => {}, doc }); await sleep(10); assert.equal(v3.count(), 0, 'kết quả lạ -> rỗng (R4)');

  // 3) nối dây
  const html = rd('renderer/dashboard.html'), js = rd('renderer/dashboard.js'), src = rd('renderer/dashboard.src.css'), rem = rd('renderer/dashboard.css'), main = rd('main/main.js');
  assert.ok(/<button id="sungBtn" class="[^"]*\bled-only\b[^"]*"/.test(html), 'nút «Đã hát» có class led-only (KARAOKE không hiện)');
  assert.ok(/body\.m-karaoke :is\(\.led-only/.test(rem), 'luật ẩn ở KARAOKE còn nguyên');
  assert.ok(html.indexOf('<script src="sunglist.js"></script>') > html.indexOf('<script src="queuetrim.js"></script>') && html.indexOf('sunglist.js') < html.indexOf('<script src="dashboard.js"'), 'sunglist.js nạp trước dashboard.js');
  for (const m of ['sungList', 'sungAdd', 'sungRemove', 'sungClear']) assert.ok(main.includes('  ' + m + ':'), 'main.js có lệnh ' + m);
  assert.ok(js.includes('function openSung') && js.includes("$('sungBtn').onclick = openSung") && js.includes("bridge.call('sungClear')"));
  assert.ok(js.includes('snap.sungCount'), 'nút hiện số bài');
  for (const k of ['.sgdlg', '.sgdlg .sg-row', '.sgdlg .sg-main', '.sgdlg .sg-time']) assert.ok(src.includes(k) && rem.includes(k), 'CSS ' + k + ' ở .src.css và đã px2rem (R7)');
  assert.ok(!/\.sgdlg[^{]*\{[^}]*\d+px/.test(rem), 'dashboard.css không còn px trong .sgdlg');
  console.log('played-list-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });

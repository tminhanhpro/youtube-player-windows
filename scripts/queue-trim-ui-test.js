'use strict';
// U13.1c (node, không cần Electron/Chromium) — hộp «Cắt đoạn cần phát» của hàng đợi: renderer/queuetrim.js với DOM GIẢ tối thiểu + kiểm nối dây
// (IPC setTrim, nút ✂ chỉ cho bài trong máy và chỉ FULL/SMIX, nhãn ✂ ở dòng, chữ ký danh sách có trim, CSS đã px2rem, script nạp ở dashboard.html).
// ⚠️ Không phải test Playwright: chưa kiểm vẽ thật trong cửa sổ Electron (xem tài liệu U13.1).
const assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
globalThis.window = globalThis;
globalThis.ytpClipSrcCore = require('../renderer/clipsrc-core');
const QT = require('../renderer/queuetrim');

class El {
  constructor(tag) { this.tag = tag; this.className = ''; this.children = []; this.listeners = {}; this.dataset = {}; this.attrs = {}; this.value = ''; this.textContent = ''; this.disabled = false; this.id = ''; this.click_ = 0; }
  appendChild(c) { this.children.push(c); return c; }
  append(...cs) { cs.forEach(c => this.children.push(c)); }
  setAttribute(k, v) { this.attrs[k] = v; }
  addEventListener(ev, f) { (this.listeners[ev] = this.listeners[ev] || []).push(f); }
  fire(ev, e) { for (const f of this.listeners[ev] || []) f(e || {}); }
  click() { this.fire('click'); }
  find(id) { if (this.id === id) return this; for (const c of this.children) { const r = c.find && c.find(id); if (r) return r; } return null; }
}
const doc = { activeElement: null, createElement: t => new El(t) };

// 1) nhãn ở dòng hàng đợi
{
  assert.equal(QT.badge(null), ''); assert.equal(QT.badge({ local: false, trim: { in: 5 } }), '', 'bài YouTube không có nhãn');
  assert.equal(QT.badge({ local: true, durationSec: 200 }), ''); assert.equal(QT.badge({ local: true, durationSec: 200, trim: { in: 0, out: 0 } }), '', 'không cắt thật');
  assert.equal(QT.badge({ local: true, durationSec: 200, trim: { in: 30, out: 90 } }), '✂ 0:30.0 → 1:30.0');
  assert.equal(QT.badge({ local: true, durationSec: 200, trim: { in: 30 } }), '✂ 0:30.0 → hết');
  assert.equal(QT.badge({ local: true, trim: 'x' }), '', 'giá trị lạ → rỗng (R4)');
}
// 2) giá trị gửi lệnh
{
  assert.equal(QT.payload({ in: 0, out: 0 }), null, 'không cắt = phát cả bài'); assert.equal(QT.payload(null), null);
  assert.deepEqual(QT.payload({ in: 12, out: 0 }), { in: 12 }); assert.deepEqual(QT.payload({ in: 0, out: 5 }), { out: 5 }); assert.deepEqual(QT.payload({ in: 1, out: 5 }), { in: 1, out: 5 });
}
// 3) hộp: ô giờ, thanh trượt, ↺, luật ép
{
  const item = { itemId: 'a', title: 'x', local: true, durationSec: 200 }, d = new El('div'), toasts = [];
  const v = QT.build(d, item, { doc, toast: m => toasts.push(m) });
  assert.equal(v.isDefault(), true); assert.equal(d.find('qtLen').textContent, '3:20.0'); assert.equal(d.find('qtR_in').disabled, false); assert.equal(d.find('qtT_out').placeholder, 'Hết bài');
  const ti = d.find('qtT_in'), to = d.find('qtT_out'), ri = d.find('qtR_in');
  ti.value = '0:30'; ti.fire('change'); assert.deepEqual(v.get(), { in: 30, out: 0 }); assert.equal(d.find('qtLen').textContent, '2:50.0');
  to.value = '1:30'; to.fire('change'); assert.deepEqual(v.get(), { in: 30, out: 90 }); assert.equal(d.find('qtLen').textContent, '1:00.0');
  ri.value = '100'; ri.fire('input'); assert.equal(v.get().in, 89.9, 'điểm bắt đầu bị chặn ngay trước điểm kết thúc (0,1 s)');
  to.value = 'abc'; to.fire('change'); assert.equal(toasts.length, 1, 'gõ sai dạng → nhắc'); assert.equal(v.get().out, 90, 'giá trị cũ giữ nguyên');
  to.value = ''; to.fire('change'); assert.equal(v.get().out, 0, 'ô kết thúc trống = tới hết');
  d.find('qtX_in').click(); assert.equal(v.get().in, 0);
  ti.value = '1:00'; ti.fire('keydown', { key: 'Enter', preventDefault() {}, stopPropagation() {} }); assert.equal(v.get().in, 60, 'Enter chốt ô giờ');
  v.reset(); assert.equal(v.isDefault(), true);
  // mở lại bài đã cắt: lấy đúng đoạn cũ
  const v2 = QT.build(new El('div'), { ...item, trim: { in: 10, out: 20 } }, { doc }); assert.deepEqual(v2.get(), { in: 10, out: 20 });
  // chưa biết độ dài: thanh trượt tắt, vẫn gõ giờ được
  const d3 = new El('div'), v3 = QT.build(d3, { itemId: 'b', local: true, durationSec: 0 }, { doc });
  assert.equal(d3.find('qtR_in').disabled, true); assert.equal(d3.find('qtLen').textContent, '—'); const t3 = d3.find('qtT_in'); t3.value = '0:05'; t3.fire('change'); assert.deepEqual(v3.get(), { in: 5, out: 0 });
}
// 4) nối dây
{
  const main = rd('main/main.js'), dash = rd('renderer/dashboard.js'), html = rd('renderer/dashboard.html'), src = rd('renderer/dashboard.src.css'), rem = rd('renderer/dashboard.css'), ic = rd('renderer/icons.js');
  assert.ok(/setTrim:\s*\(id, raw\)\s*=>\s*ctl\.setTrim\(String\(id \|\| ''\), raw\)/.test(main), 'IPC setTrim');
  assert.ok(!/setTrim/.test(rd('main/server.js')), 'không có đường từ điện thoại (R3)');
  assert.ok(/qi\.local && window\.sledQueueTrim\) qbtn\('qc led-only', 'cut'/.test(dash), 'nút ✂ chỉ bài trong máy, class led-only (CSS ẩn trong KARAOKE)');
  assert.ok((dash.slice(dash.indexOf('function renderQueue()'), dash.indexOf('// U13.1c — hộp')).match(/uiMode/g) || []).length <= 3, 'R6: renderQueue chỉ xét chế độ ở chữ ký, câu trống và kéo thả');
  assert.ok(src.includes('body.m-karaoke :is(.led-only'), 'CSS ẩn .led-only trong KARAOKE');
  assert.ok(/sledQueueTrim\.badge\(qi\)/.test(dash) && /i\.trim \? '~'/.test(dash) && /const sig = (uiMode \+ )?items\.map/.test(dash), 'nhãn + chữ ký danh sách có trim');
  assert.ok(/function openQueueTrim\(qi\)/.test(dash) && /bridge\.call\('setTrim', \[qi\.itemId, raw\]\)/.test(dash) && /send\(null\)/.test(dash) && /send\(QT\.payload\(view\.get\(\)\)\)/.test(dash), 'hộp gửi setTrim');
  assert.ok(/o\.build\(d\)/.test(dash), 'modal có chỗ dựng thân hộp');
  assert.ok(html.indexOf('<script src="queuetrim.js"></script>') > html.indexOf('<script src="clipsrc-core.js"></script>'), 'queuetrim.js nạp sau clipsrc-core.js');
  for (const k of ['.qtdlg', '.qtrim .qt-range', '.qtrim .qt-time', '.qtb']) assert.ok(src.includes(k) && rem.includes(k), 'CSS ' + k + ' ở .src.css và đã px2rem (R7)');
  assert.ok(/\bcut:\s*w\(/.test(ic), 'icon cut');
}
console.log('queue-trim-ui-test (13.1c hộp cắt đoạn): OK');

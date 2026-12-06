'use strict';
// U3.2 — renderer/statusbar.js: hàm build() THUẦN (nội dung + màu theo ngưỡng) và bộ điều khiển với DOM/IPC/đồng hồ giả.
const assert = require('assert'), fs = require('fs'), path = require('path');
const SB = require('../renderer/statusbar');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const txt = segs => segs.map(s => s.text).join(' · ');
const lv = (segs, id) => segs.find(s => s.id === id).level;

// 1) đúng khuôn «SLED Control Center <phiên bản> · CPU 1% · GPU 1 5% · GPU 2 0% · RAM 36% · FPS 22»
let segs = SB.build({ version: '1.0.7', snap: { cpu: 1, ram: 36, gpus: [{ name: 'Intel(R) HD Graphics 630', pct: 5 }, { name: 'NVIDIA Quadro M1200', pct: 0 }] }, fps: 22 });
assert.equal(txt(segs), 'SLED Control Center 1.0.7 · CPU 1% · GPU 1 5% · GPU 2 0% · RAM 36% · FPS 22');
assert.equal(segs.find(s => s.id === 'gpu2').title, 'NVIDIA Quadro M1200', 'rê chuột thấy tên card');
// 2) ngưỡng màu: CPU/GPU 70/90, RAM 80/92, FPS < 24 vàng, < 15 đỏ
const lvl = (k, v) => lv(SB.build({ snap: k === 'ram' ? { ram: v } : k === 'cpu' ? { cpu: v } : { gpus: [{ name: 'x', pct: v }] } }), k === 'gpu' ? 'gpu1' : k);
for (const k of ['cpu', 'gpu']) { assert.equal(lvl(k, 69), 'ok'); assert.equal(lvl(k, 70), 'warn'); assert.equal(lvl(k, 89), 'warn'); assert.equal(lvl(k, 90), 'bad'); assert.equal(lvl(k, 100), 'bad'); }
assert.equal(lvl('ram', 79), 'ok'); assert.equal(lvl('ram', 80), 'warn'); assert.equal(lvl('ram', 91), 'warn'); assert.equal(lvl('ram', 92), 'bad');
const fl = f => lv(SB.build({ fps: f }), 'fps');
assert.equal(fl(60), 'ok'); assert.equal(fl(24), 'ok'); assert.equal(fl(23.4), 'warn'); assert.equal(fl(15), 'warn'); assert.equal(fl(14), 'bad'); assert.equal(fl(0), 'bad');
// 3) không đọc được -> «—» và level 'na' (R4), không ném lỗi
segs = SB.build({ version: '', snap: { cpu: null, ram: null, gpus: null }, fps: null });
assert.equal(txt(segs), 'SLED Control Center · CPU — · GPU — · RAM — · FPS —'); assert.ok(['cpu', 'gpu1', 'ram', 'fps'].every(id => lv(segs, id) === 'na'));
for (const bad of [undefined, null, 5, 'x', [], { snap: 'x' }, { snap: { cpu: 'a', ram: NaN, gpus: 'g' }, fps: 'z', version: {} }, { snap: { gpus: [null, 7, { pct: 'x' }] }, fps: Infinity }]) { const s = SB.build(bad); assert.ok(Array.isArray(s) && s[0].id === 'app', 'không ném lỗi với ' + JSON.stringify(bad)); }
assert.equal(SB.build({ version: '<b>x</b>' })[0].text, 'SLED Control Center', 'phiên bản lạ bị bỏ (không chèn chữ lạ)');
assert.equal(txt(SB.build({ snap: { cpu: 99.6, ram: 150 } })).includes('CPU 100%') && txt(SB.build({ snap: { ram: 150 } })).includes('RAM 100%'), true, 'số được làm tròn và ép trần 100');
assert.equal(SB.build({ snap: { gpus: [1, 2, 3, 4, 5, 6].map(i => ({ name: 'g' + i, pct: i })) } }).filter(s => /^gpu/.test(s.id)).length, 4, 'tối đa 4 card');
assert.equal(SB.build({ fps: 21.6 }).find(s => s.id === 'fps').text, 'FPS 22', 'FPS làm tròn');

// 2) bộ điều khiển với DOM giả: chỉ hỏi số liệu khi đang hiện, tắt hẳn khi ẩn (R5), KARAOKE mặc định không hiện (R1)
function fakeDoc() { const mk = () => ({ children: [], className: '', dataset: {}, removeAttribute(a) { delete this[a]; }, _t: '', set textContent(v) { this._t = v; if (v === '') this.children = []; }, get textContent() { return this._t + this.children.map(c => c.textContent).join(''); }, appendChild(c) { this.children.push(c); return c; }, setAttribute() {} }); return { createElement: mk, visibilityState: 'visible', mk }; }
(async () => {
  const doc = fakeDoc(), el = doc.mk(); el.hidden = true;
  const calls = []; let conf = { KARAOKE: false, FULL: true, SMIX: true }, raf = 58, timers = [];
  const handlers = {};
  const call = async m => { calls.push(m); if (m === 'sysmon') return { cpu: 12, ram: 40, gpus: [{ name: 'A', pct: 3 }] }; if (m === 'kmixFpsGet') return raf == null ? null : { raf, hidden: false }; if (m === 'appVersion') return '1.2.3'; if (m === 'getStatusBar') return conf; return null; };
  const sb = SB.create({ root: el, doc, call, on: (c, f) => { handlers[c] = f; return () => {}; }, setInterval: (f, ms) => { timers.push({ f, ms, on: true }); return timers.length; }, clearInterval: id => { timers[id - 1].on = false; }, intervalMs: 2000 });
  const settle = () => new Promise(r => setTimeout(r, 20));
  await settle();
  assert.equal(el.hidden, true, 'KARAOKE (mặc định): thanh ẩn'); assert.equal(sb.visible(), false);
  assert.ok(!calls.includes('sysmon') && !calls.includes('kmixFpsGet') && timers.length === 0, 'KARAOKE: không hỏi số liệu, không hẹn giờ');
  sb.setMode('FULL'); await settle();
  assert.equal(el.hidden, false, 'FULL: hiện'); assert.equal(timers.length, 1); assert.equal(timers[0].ms, 2000);
  const shown = () => el.children.filter(c => !c.hidden && c.textContent).map(c => c.textContent).join('·');
  assert.equal(shown(), 'SLED Control Center 1.2.3·CPU 12%·GPU 1 3%·RAM 40%·FPS 58', 'vẽ đủ các phần'); assert.equal(el.children.length, 8, 'DOM cố định: 8 thẻ tạo một lần'); assert.ok(calls.includes('sysmon') && calls.includes('kmixFpsGet'));
  // FPS không đọc được -> «—»
  raf = null; await timers[0].f(); await settle(); assert.ok(shown().endsWith('FPS —'));
  // sự kiện 'sysmon' cập nhật ngay không cần hỏi
  const n = calls.length; handlers.sysmon({ cpu: 95, ram: 40, gpus: null }); assert.ok(shown().includes('CPU 95%') && shown().includes('GPU —')); assert.equal(el.children.length, 8, 'cập nhật không thêm thẻ'); assert.equal(calls.length, n, 'sự kiện không gọi IPC');
  assert.equal(el.children.find(c => c.dataset.seg === 'cpu').className, 'sbseg sb-bad', 'CPU 95% đỏ');
  // cửa sổ ẩn: không hỏi
  doc.visibilityState = 'hidden'; const m = calls.length; await timers[0].f(); await settle(); assert.equal(calls.length, m, 'cửa sổ ẩn: không hỏi số liệu'); doc.visibilityState = 'visible';
  // Cài đặt đổi: tắt FULL -> ẩn + dừng hẹn giờ; bật KARAOKE rồi chuyển KARAOKE -> hiện
  handlers['statusbar-conf']({ KARAOKE: true, FULL: false, SMIX: true }); assert.equal(el.hidden, true, 'tắt ở FULL: ẩn'); assert.equal(timers[0].on, false, 'tắt thì dừng hẹn giờ');
  sb.setMode('KARAOKE'); await settle(); assert.equal(el.hidden, false, 'bật ở KARAOKE: hiện'); assert.equal(timers[timers.length - 1].on, true);
  handlers['statusbar-conf']({ KARAOKE: 'x', FULL: 5 }); assert.equal(el.hidden, false, 'dữ liệu lạ bị bỏ');
  sb.setMode('???'); await settle(); assert.equal(sb.visible(), true, 'chế độ lạ về KARAOKE (đang bật)');
  sb.stop(); assert.equal(timers[timers.length - 1].on, false);

  // 3) nối giao diện: file tồn tại, dùng IPC có sẵn, CSS nằm trong dải đệm và đã px2rem
  const html = read('renderer/dashboard.html'), js = read('renderer/dashboard.js'), src = read('renderer/dashboard.src.css'), css = read('renderer/dashboard.css');
  assert.ok(html.indexOf('id="statusBar"') > 0 && html.indexOf('id="statusBar"') < html.indexOf('<script'), 'thẻ #statusBar nằm TRƯỚC các script (JS tìm thấy ngay)');
  assert.ok(html.includes('src="statusbar.js"') && html.indexOf('statusbar.js') < html.indexOf('dashboard.js'), 'nạp statusbar.js trước dashboard.js');
  assert.ok(/statusBar\.setMode\(UI_MODES\.includes\(m\)/.test(js) && /StatusBar\.create\(/.test(js), 'dashboard.js tạo thanh và đổi chế độ');
  assert.ok(/\.sysbar\{[^}]*position:fixed[^}]*bottom:0[^}]*height:24px/.test(src) && /\.sysbar\{[^}]*position:fixed/.test(css), 'CSS ở .src.css (24 px = đúng dải đệm đáy của #dash, không đổi bố cục) và đã chạy px2rem (R7)');
  assert.ok(/#dash\{[^}]*padding:16px 32px 24px/.test(src), 'dải đệm đáy của #dash vẫn là 24 px');
  console.log('statusbar-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

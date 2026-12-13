'use strict';
// U11.12a — LED FX lớn nối vào clip nền + tab «Visual LED» (logic thuần, node):
//   ytpFx.clipList() = 8 nền cũ + mọi mẫu LED Effect của các lô (KHÔNG có LED viền / Hiệu ứng màn) · canClip(id) · list() giữ 8 nền (dữ liệu/test cũ)
//   ytpFx.visualList() = 5 nền đục (tab «Visual LED»), mount() cho phép phủ chúng: vẽ ĐỤC (không chế độ lớp phủ) + cờ data-visual
//   renderer/fxov.js: nền Visual LED -> host mix-blend-mode:screen, tắt/đổi sang mẫu hạt thì trả lại · main: fxList / clipSetFx / brwToCell / fxovList / fxDef nối đúng
const assert = require('assert'), fs = require('fs'), path = require('path');
const F = require('../renderer/fx-gen'), P = require('../renderer/fx-particles');
const before = F.list().map(x => x.id).join(',');
for (const lot of ['fx-lot-cuoi', 'fx-lot-letet', 'fx-lot-sankhau', 'fx-lot-anhsang', 'fx-lot-thiennhien', 'fx-lot-vuinhon', 'fx-lot-congnghe']) require('../renderer/' + lot).register(F, P);
require('../renderer/fx-lot-vien').register(F, require('../renderer/fx-border'));
require('../renderer/fx-lot-man').register(F, require('../renderer/fx-screen'));

// ---- danh sách
assert.equal(F.list().map(x => x.id).join(','), before, 'list() giữ nguyên 8 nền cũ'); assert.equal(F.list().length, 8);
const CL = F.clipList(), ids = CL.map(x => x.id);
assert.equal(CL.length, 8 + 30 * 5 + 28 + 23, '8 nền + 201 mẫu LED Effect');
assert.deepEqual(ids.slice(0, 8), F.list().map(x => x.id), '8 nền cũ đứng đầu, đúng thứ tự');
assert.equal(new Set(ids).size, ids.length, 'không trùng id');
assert.ok(CL.every(x => Object.keys(x).join() === 'id,name,group'), 'chỉ dữ liệu');
for (const x of F.overlayList()) {
  if (x.tab) assert.equal(F.canClip(x.id), false, x.id + ': ' + x.tab + ' không làm clip'), assert.ok(!ids.includes(x.id));
  else assert.equal(F.canClip(x.id), true, x.id + ': LED Effect làm được clip');
}
for (const bad of ['', 'khongco', null, 5, '../wave']) assert.equal(F.canClip(bad), false);
const groups = new Set(CL.map(x => x.group)); for (const g of ['Nền', 'Cưới', 'Lễ Tết', 'Sân khấu', 'Ánh sáng', 'Thiên nhiên', 'Vui nhộn', 'Công nghệ']) assert.ok(groups.has(g), 'có nhóm ' + g);

const VL = F.visualList();
assert.deepEqual(VL.map(x => x.id), ['wave', 'grid', 'plasma', 'aurora', 'stars'], '5 nền đục ở tab Visual LED');
assert.ok(VL.every(x => x.tab === 'Visual LED' && x.visual === true && /^#[0-9a-f]{6}$/.test(x.color)));
assert.ok(F.overlayList().every(x => !VL.some(v => v.id === x.id)), 'overlayList() không lẫn nền đục (đếm cũ giữ nguyên)');
assert.ok(['petals', 'cw_bui_vang'].every(id => !F.get(id).visual), 'mẫu hạt không phải Visual');

// ---- mount: nền Visual LED phủ được, vẽ ĐỤC
function fakeCanvas(w, h) {
  const calls = {}; const hit = n => { calls[n] = (calls[n] || 0) + 1; };
  const grad = { addColorStop() {} };
  const ctx = new Proxy({}, { get: (_, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => grad : k === 'createImageData' ? (iw, ih) => ({ data: new Uint8ClampedArray(iw * ih * 4) }) : k === 'canvas' ? null : () => hit(String(k))), set: () => true });
  return { width: w, height: h, getContext: () => ctx, calls, style: {}, dataset: {}, className: '', remove() {}, ownerDocument: { createElement: () => fakeCanvas(64, 64) } };
}
function fakeHost() {
  const kids = [];
  const doc = { createElement: () => fakeCanvas(0, 0), hidden: false, defaultView: { requestAnimationFrame: () => 1, cancelAnimationFrame() {} } };
  return { ownerDocument: doc, kids, appendChild(c) { kids.push(c); } };
}
for (const id of ['wave', 'plasma', 'stars']) {
  const h = fakeHost(), m = F.mount(h, id, {}, { overlay: true, density: 1, fpsCap: 15 });
  assert.ok(m, id + ': nền Visual LED gắn được làm lớp phủ'); assert.equal(m.canvas.dataset.visual, '1', id + ': có cờ visual');
  m.setDensity(2); m.destroy();
}
{ const h = fakeHost(), m = F.mount(h, 'wave', {}); assert.ok(m && !m.canvas.dataset.visual, 'làm clip nền (không env) -> không cờ visual'); m.destroy(); }
{ const h = fakeHost(), m = F.mount(h, 'cw_bui_vang', {}, { overlay: true, density: 1 }); assert.ok(m && !m.canvas.dataset.visual, 'mẫu hạt phủ như cũ'); m.destroy(); }
{ const h = fakeHost(), m = F.mount(h, 'cw_bui_vang', { color: '#ffd77a' }); assert.ok(m, 'mẫu lô gắn được làm CLIP NỀN (không env)'); const cv = m.canvas; assert.ok(cv.calls.fillRect >= 1, 'clip nền: tô nền tối (không trong suốt)'); m.destroy(); }

// ---- renderer/fxov.js: hoà «screen» cho nền Visual LED
const { createFxOverlay } = require('../renderer/fxov');
const fakeFx = { mount(host, id) { const visual = F.get(id) && F.get(id).visual; return { canvas: { classList: { add() {} }, dataset: visual ? { visual: '1' } : {} }, setOpts() {}, setDensity() {}, pause() {}, resume() {}, destroy() {}, info: () => ({ running: true, fps: 30 }) }; } };
const host = { style: {}, hidden: false }, L = createFxOverlay(host, { fx: fakeFx, fpsCap: 15 });
L.apply({ on: true, fx: 'aurora', density: 1, speed: 1, color: '#18a0ff', n: 1 }); assert.equal(host.style.mixBlendMode, 'screen', 'Visual LED -> screen trên host');
L.apply({ on: true, fx: 'petals', density: 1, speed: 1, color: '#d3122f', n: 2 }); assert.equal(host.style.mixBlendMode, '', 'đổi sang mẫu hạt -> trả lại');
L.apply({ on: true, fx: 'grid', density: 1, speed: 1, color: '#18a0ff', n: 3 }); assert.equal(host.style.mixBlendMode, 'screen');
L.apply({ on: false }); assert.equal(host.style.mixBlendMode, '', 'tắt -> trả lại'); assert.equal(host.hidden, true);

// ---- main/fxov.js với fxDef như main.js (visualDef)
const { createFxOv } = require('../main/fxov');
const visualDef = id => { const d = F.get(id); return d && d.visual ? { ...d, overlay: true } : null; };
let mode = 'FULL'; const sent = [];
const ov = createFxOv({ fxDef: id => visualDef(id) || F.get(id), mode: () => mode, send: s => sent.push(s) });
assert.equal(ov.on('plasma').ok, true, 'lớp LED Effect nhận nền Visual LED'); assert.equal(ov.get().fx, 'plasma');
assert.equal(ov.on('cw_bui_vang').ok, true); mode = 'KARAOKE'; assert.deepEqual(ov.on('wave'), { ok: false, why: 'nomode' }, 'KARAOKE không bật (R15)');

// ---- main.js nối dây (đọc mã nguồn)
const main = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
assert.ok(main.includes('fxList: () => FXGEN.clipList().map('), 'hộp chọn nền động + Generators dùng clipList');
assert.ok(/clipSetFx: [\s\S]{0,200}FXGEN\.canClip\(d\.id\)/.test(main), 'clipSetFx từ chối mẫu viền / hiệu ứng màn');
assert.ok(/brwToCell: [\s\S]{0,900}FXGEN\.canClip\(d\.id\)/.test(main), 'Browser SMIX từ chối mẫu viền / hiệu ứng màn');
assert.ok(main.includes('const visualDef = id =>') && main.includes('fxDef: id => visualDef(id) || FXGEN.get(id) || mineDef(id)'));
assert.ok(main.includes("FXGEN.visualList().concat(FXGEN.overlayList(), mineList())"), 'bảng LED FX có tab Visual LED');

// ---- clip lưới nhận mẫu lô (màu riêng của mẫu)
const { Clips } = require('../main/clips');
const mem = () => { const m = {}; return { get: k => m[k], set: (k, v) => { m[k] = v; } }; };
const cl = new Clips(mem()), T = cl.list().tabs[0].id;
const r = cl.clipSet(T, 0, { type: 'fx', fxId: 'cw_bui_vang', name: F.get('cw_bui_vang').name });
assert.equal(r.reason, null); assert.equal(r.clip.params.color, '#ffd77a', 'màu mặc định của mẫu'); assert.ok(!cl.list().tabs[0].slots[0].missing);

// ---- bảng LED FX: tab Visual LED dùng lớp LED Effect, không có Mật độ
const PANEL = require('../renderer/ledfx-panel');
assert.equal(PANEL.inTab(VL, 'Visual LED').length, 5); assert.equal(PANEL.LAYERS['Visual LED'], undefined, 'Visual LED dùng chung lớp LED Effect (fxov)');
assert.ok(fs.readFileSync(path.join(__dirname, '..', 'renderer', 'ledfx-panel.js'), 'utf8').includes("'Hiệu ứng màn', 'Visual LED']"), 'tab Visual LED tắt thanh Mật độ');
console.log('fx-big-clip-test (U11.12a): OK — clipList ' + CL.length + ' mẫu, Visual LED ' + VL.length + ' nền');

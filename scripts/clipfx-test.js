'use strict';
// U8.1 — Cài đặt nguồn của clip: chuẩn hoá, mặc định, CSS, lưu trong lưới clip, tương thích clip cũ (R2), giá trị lạ (R4), khung kết xuất dùng chung.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const C = require('../main/clipfx');
const R = require('../renderer/clipfx-render');
const { Clips, sanitizeClip } = require('../main/clips');
const { normClip } = require('../main/mixer');
const CFX = C;   // gridLedClip (main.js) tham chiếu CFX khi chạy trong eval bên dưới

// ---- giá trị đơn: mặc định + ép về hợp lệ
assert.equal(C.normFit(undefined), 'cover'); assert.equal(C.normFit('contain'), 'contain'); assert.equal(C.normFit('stretch'), 'stretch'); assert.equal(C.normFit('zzz'), 'cover'); assert.equal(C.normFit(5), 'cover');
assert.equal(C.normVol(undefined), 100); assert.equal(C.normVol(0), 0); assert.equal(C.normVol('40'), 40); assert.equal(C.normVol(250), 100); assert.equal(C.normVol(-5), 0); assert.equal(C.normVol('abc'), 100); assert.equal(C.normVol(''), 100); assert.equal(C.normVol(NaN), 100);
assert.equal(C.normTag(0), 0); assert.equal(C.normTag(7), 7); assert.equal(C.normTag(8), 0); assert.equal(C.normTag(-1), 0); assert.equal(C.normTag(2.5), 0); assert.equal(C.normTag('3'), 3); assert.equal(C.normTag(null), 0);
assert.equal(C.normOnClick('live'), 'live'); assert.equal(C.normOnClick('cut'), 'cut'); assert.equal(C.normOnClick('preview'), 'preview'); assert.equal(C.normOnClick('x'), 'preview'); assert.equal(C.normOnClick(undefined), 'preview');

// ---- nhóm: màu
assert.deepEqual(C.normColor(undefined), { br: 100, ct: 100, sat: 100, hue: 0 });
assert.deepEqual(C.normColor(null), { br: 100, ct: 100, sat: 100, hue: 0 });
assert.deepEqual(C.normColor([1, 2]), { br: 100, ct: 100, sat: 100, hue: 0 }, 'mảng không phải đối tượng');
assert.deepEqual(C.normColor({ br: 999, ct: -3, sat: 'x', hue: 500 }), { br: 200, ct: 0, sat: 100, hue: 180 }, 'ép khoảng, hỏng -> mặc định');
assert.deepEqual(C.normColor({ hue: -999 }), { br: 100, ct: 100, sat: 100, hue: -180 });
assert.deepEqual(C.normColor({ br: 120.6 }), { br: 121, ct: 100, sat: 100, hue: 0 }, 'số nguyên');

// ---- nhóm: vị trí & cắt
assert.deepEqual(C.normXf({}), { zoom: 100, dx: 0, dy: 0, rot: 0, cl: 0, cr: 0, ct: 0, cb: 0 });
assert.deepEqual(C.normXf({ zoom: 9999, dx: -500, dy: 500, rot: 400 }), { zoom: 400, dx: -100, dy: 100, rot: 180, cl: 0, cr: 0, ct: 0, cb: 0 });
assert.equal(C.normXf({ zoom: 1 }).zoom, 25, 'phóng nhỏ tối thiểu 25%');
let x = C.normXf({ cl: 80, cr: 80 }); assert.equal(x.cl, 80); assert.equal(x.cr, 15, 'trái+phải ≤ 95: mép phải co lại');
x = C.normXf({ ct: 60, cb: 60 }); assert.equal(x.ct, 60); assert.equal(x.cb, 35);
x = C.normXf({ cl: 200 }); assert.equal(x.cl, 95); assert.equal(x.cr, 0);
x = C.normXf({ cl: 30, cr: 30, ct: 10, cb: 10 }); assert.equal(x.cl + x.cr, 60); assert.equal(x.ct + x.cb, 20);

// ---- nhóm: tách phông
assert.deepEqual(C.normKey(undefined), { on: false, type: 'color', color: '#00ff00', thresh: 0.18, soft: 0.12, spill: 0.5 });
assert.deepEqual(C.normKey({ on: true, color: '#0000FF', thresh: 0.5, soft: 2, spill: -1 }), { on: true, type: 'color', color: '#0000ff', thresh: 0.5, soft: 1, spill: 0 });
assert.equal(C.normKey({ on: 'true' }).on, false, 'chỉ true thật mới bật');
assert.equal(C.normKey({ color: 'red' }).color, '#00ff00', 'màu hỏng -> xanh lá');
assert.equal(C.normKey({ color: '#abc' }).color, '#00ff00', 'chỉ nhận #rrggbb');
assert.equal(C.normKey({ type: 'luma' }).type, 'color');

// ---- compact: clip cũ / mặc định = {} (R2)
assert.deepEqual(C.compact(undefined), {}); assert.deepEqual(C.compact({}), {});
assert.deepEqual(C.compact({ id: 'kabc12', type: 'local', loop: true, audio: false, rate: 1 }), {}, 'clip cũ không sinh khoá mới');
assert.deepEqual(C.compact({ fit: 'cover', vol: 100, tag: 0, onClick: 'preview', color: { br: 100 }, xf: { zoom: 100 }, key: { on: false } }), {}, 'giá trị mặc định tường minh cũng không được ghi');
assert.deepEqual(C.compact({ fit: 'contain', vol: 30, tag: 3, onClick: 'cut', color: { br: 150 }, xf: { zoom: 200 }, key: { on: true } }), {
  fit: 'contain', vol: 30, tag: 3, onClick: 'cut',
  color: { br: 150, ct: 100, sat: 100, hue: 0 }, xf: { zoom: 200, dx: 0, dy: 0, rot: 0, cl: 0, cr: 0, ct: 0, cb: 0 },
  key: { on: true, type: 'color', color: '#00ff00', thresh: 0.18, soft: 0.12, spill: 0.5 }
}, 'khoá khác mặc định được ghi ĐẦY ĐỦ trường con');
assert.ok(C.compact({ key: { on: false, thresh: 0.4 } }).key, 'tắt nhưng đã chỉnh ngưỡng: giữ lại để bật lại không mất');
assert.deepEqual(C.compact('xyz'), {}); assert.deepEqual(C.compact([1]), {}); assert.deepEqual(C.compact({ color: 'đỏ', xf: 5, key: [] }), {});

// ---- css(): chuỗi CSS đúng
assert.deepEqual(C.css({}), { filter: '', transform: '', clipPath: '' });
assert.deepEqual(C.css({ color: { br: 120, ct: 90, sat: 0, hue: -30 } }), { filter: 'brightness(1.2) contrast(0.9) saturate(0) hue-rotate(-30deg)', transform: '', clipPath: '' });
assert.equal(C.css({ color: { sat: 200 } }).filter, 'saturate(2)', 'chỉ đưa vào mục khác mặc định');
assert.equal(C.css({ xf: { zoom: 150 } }).transform, 'scale(1.5)');
assert.equal(C.css({ xf: { dx: 10, dy: -5, rot: 15, zoom: 150 } }).transform, 'translate(10%, -5%) rotate(15deg) scale(1.5)', 'thứ tự dời → xoay → phóng');
assert.equal(C.css({ xf: { rot: 90 } }).transform, 'rotate(90deg)');
assert.equal(C.css({ xf: { cl: 10, cr: 20, ct: 5, cb: 0 } }).clipPath, 'inset(5% 20% 0% 10%)', 'inset(trên phải dưới trái)');
assert.equal(C.css({ xf: { cl: 12.5 } }).clipPath, 'inset(0% 0% 0% 12.5%)');
for (const v of Object.values(C.css({ color: { br: 33, ct: 177, sat: 5, hue: 179 }, xf: { zoom: 333, dx: -77.7, dy: 12.3, rot: -45.5, cl: 3, cr: 4, ct: 5, cb: 6 } }))) assert.ok(C.safeCss(v), 'mọi chuỗi sinh ra đều qua bộ kiểm an toàn: ' + v);

// ---- render(): bản gửi cửa sổ vẽ
assert.equal(C.render({}), null); assert.equal(C.render(undefined), null); assert.equal(C.render({ key: { on: false } }), null, 'key tắt: không gửi');
assert.deepEqual(C.render({ fit: 'stretch' }), { fit: 'stretch' });
assert.deepEqual(C.render({ vol: 0 }), { vol: 0 }, 'âm lượng 0 vẫn gửi (khác mặc định 100)');
assert.deepEqual(C.render({ vol: 100, fit: 'cover' }), null);
const full = C.render({ fit: 'contain', vol: 40, color: { br: 120 }, xf: { zoom: 150, cl: 10 }, key: { on: true, color: '#0000ff' } });
assert.deepEqual(full, { fit: 'contain', vol: 40, filter: 'brightness(1.2)', transform: 'scale(1.5)', clipPath: 'inset(0% 0% 0% 10%)', key: { on: true, type: 'color', color: '#0000ff', thresh: 0.18, soft: 0.12, spill: 0.5 } });
assert.deepEqual(C.normRender(full), full, 'đi qua normRender không đổi');
assert.ok(C.same(full, JSON.parse(JSON.stringify(full)))); assert.ok(!C.same(full, { ...full, vol: 41 })); assert.ok(C.same(null, undefined)); assert.ok(!C.same(null, full));

// ---- normRender: KHÔNG tin chuỗi CSS (an toàn)
assert.equal(C.normRender(null), null); assert.equal(C.normRender('x'), null); assert.equal(C.normRender({}), null);
for (const bad of ['url(http://x/a.svg#f)', 'brightness(1) url(x)', 'blur(5px)', 'brightness(1);color:red', 'brightness(1)  contrast(2)', 'drop-shadow(0 0 5px red)', 'calc(1+2)', 'a'.repeat(300), 'brightness(url(x))', 'BRIGHTNESS(1)', 'expression(alert(1))', 'rotate(1deg) ', ' rotate(1deg)']) {
  assert.equal(C.safeCss(bad), false, 'phải bị chặn: ' + bad);
  assert.equal(C.normRender({ filter: bad, transform: bad, clipPath: bad }), null, 'chuỗi xấu bị bỏ hết: ' + bad);
}
assert.deepEqual(C.normRender({ filter: 'brightness(1.2)', transform: 'url(x)', fit: 'weird', vol: 'x', key: { on: false } }), { filter: 'brightness(1.2)' }, 'giữ phần tốt, bỏ phần xấu');
assert.equal(C.normRender({ fit: 'cover' }), null, 'cover = mặc định: không giữ');

// ---- bản sao bộ kiểm an toàn ở renderer trùng bản ở main (một nguồn sự thật)
const rsrc = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'clipfx-render.js'), 'utf8');
const m = /const SAFE = (\/.*\/);/.exec(rsrc); assert.ok(m, 'tìm thấy SAFE trong clipfx-render.js');
assert.equal(m[1], String(C.SAFE_CSS), 'bộ kiểm an toàn ở renderer phải y hệt main/clipfx.js');

// ---- sanitizeClip + lưới clip (clips.js)
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clipfx-'));
const vid = path.join(dir, 'a.mp4'); fs.writeFileSync(vid, 'x');
const mem = () => { const o = {}; return { get: (k, d) => (o[k] === undefined ? d : o[k]), set: (k, v) => { o[k] = JSON.parse(JSON.stringify(v)); }, raw: o }; };
const OLD = { id: 'kold001', type: 'local', file: vid, name: 'Cũ', loop: true, audio: false, rate: 1 };
assert.deepEqual(sanitizeClip(OLD), { id: 'kold001', type: 'local', file: vid, name: 'Cũ', loop: true, audio: false, rate: 1 }, 'clip cũ lưu lại Y HỆT (R2), không thêm khoá nào');
const withFx = sanitizeClip({ ...OLD, fit: 'contain', vol: 55, tag: 2, onClick: 'live', color: { br: 130 }, xf: { zoom: 120 } });
assert.equal(withFx.fit, 'contain'); assert.equal(withFx.vol, 55); assert.equal(withFx.tag, 2); assert.equal(withFx.onClick, 'live');
assert.equal(withFx.color.br, 130); assert.equal(withFx.color.hue, 0); assert.equal(withFx.xf.zoom, 120); assert.equal(withFx.key, undefined);
const junk = sanitizeClip({ ...OLD, fit: 7, vol: 'ồn', tag: 99, onClick: {}, color: 'x', xf: [], key: 3 });
assert.deepEqual(junk, sanitizeClip(OLD), 'dữ liệu lạ -> như clip cũ, không ném lỗi (R4)');

const store = mem(), cl = new Clips(store);
const T = cl.list().tabs[0].id;
const put = cl.clipSet(T, 0, { type: 'local', file: vid, fit: 'stretch', vol: 20 });
assert.equal(put.reason, null); assert.equal(put.clip.fit, 'stretch'); assert.equal(put.clip.vol, 20);
const plain = cl.clipSet(T, 1, { type: 'local', file: vid });
assert.deepEqual(Object.keys(plain.clip).sort(), ['audio', 'file', 'id', 'loop', 'missing', 'name', 'rate', 'type'], 'clip thường không có khoá cài đặt nguồn');
assert.ok(!('fit' in store.raw.clips.tabs[0].slots[1]), 'không ghi khoá mặc định vào store');

// clipUpdate: đổi từng mục, gộp nhóm, null = đặt lại
let u = cl.clipUpdate(T, 1, { color: { br: 150 } });
assert.equal(u.clip.color.br, 150);
u = cl.clipUpdate(T, 1, { color: { hue: 40 } });
assert.deepEqual(u.clip.color, { br: 150, ct: 100, sat: 100, hue: 40 }, 'đổi riêng sắc độ không làm mất độ sáng');
u = cl.clipUpdate(T, 1, { xf: { zoom: 200, cl: 10 } });
u = cl.clipUpdate(T, 1, { xf: { dx: 5 } });
assert.deepEqual(u.clip.xf, { zoom: 200, dx: 5, dy: 0, rot: 0, cl: 10, cr: 0, ct: 0, cb: 0 });
u = cl.clipUpdate(T, 1, { name: 'Đổi tên' });
assert.equal(u.clip.name, 'Đổi tên'); assert.equal(u.clip.color.hue, 40, 'bản vá không nhắc tới thì giữ nguyên cài đặt nguồn');
u = cl.clipUpdate(T, 1, { color: null });
assert.equal(u.clip.color, undefined, 'null = đặt lại nhóm về mặc định (khoá biến mất)'); assert.equal(u.clip.xf.zoom, 200, 'nhóm khác không bị đụng');
u = cl.clipUpdate(T, 1, { fit: 'contain', onClick: 'cut', tag: 4, key: { on: true, color: '#0000ff' } });
assert.deepEqual([u.clip.fit, u.clip.onClick, u.clip.tag, u.clip.key.on, u.clip.key.color], ['contain', 'cut', 4, true, '#0000ff']);
u = cl.clipUpdate(T, 1, { fit: 'cover', onClick: 'preview', tag: 0, xf: null, key: null });
assert.deepEqual(Object.keys(u.clip).sort(), ['audio', 'file', 'id', 'loop', 'missing', 'name', 'rate', 'type'], 'đặt hết về mặc định thì clip sạch như cũ');
u = cl.clipUpdate(T, 1, { color: 'đỏ', xf: 5, vol: 'zzz' });
assert.equal(u.reason, null); assert.equal(u.clip.color, undefined); assert.equal(u.clip.vol, undefined, 'bản vá hỏng không phá clip');
u = cl.clipUpdate(T, 1, { vol: 0 });
assert.equal(u.clip.vol, 0, 'âm lượng 0 là giá trị thật (khác mặc định 100)');
assert.equal(cl.clipUpdate(T, 5, { fit: 'contain' }).reason, 'EMPTY');

// tải lại từ store: giữ nguyên
const cl2 = new Clips(store);
assert.equal(cl2.list().tabs[0].slots[0].fit, 'stretch'); assert.equal(cl2.list().tabs[0].slots[0].vol, 20);
// clip fx / tpl cũng nhận cài đặt nguồn
const fxc = cl.clipSet(T, 2, { type: 'fx', fxId: 'aurora', params: {}, color: { br: 80 }, xf: { rot: 10 } });
if (fxc.clip) { assert.equal(fxc.clip.color.br, 80); assert.equal(fxc.clip.xf.rot, 10); }
const tplc = cl.clipSet(T, 3, { type: 'tpl', tplId: 'abc', fit: 'contain' });
assert.equal(tplc.clip.fit, 'contain');

// ---- dự án (.ytp.json): lưu rồi mở lại giữ nguyên cài đặt nguồn (đi qua đúng hàm kiểm tra clips.js); dự án cũ (không có khoá mới) mở y như trước
const P = require('../main/project');
const pr = P.parse(P.serialize(store, { name: 'thử' }));
assert.equal(pr.ok, true);
const pslot = pr.project.clips.tabs[0].slots[0];
assert.equal(pslot.fit, 'stretch'); assert.equal(pslot.vol, 20);
const oldStore = mem(); oldStore.set('clips', { tabs: [{ id: 'told001', name: 'T', color: '#e53935', slots: [{ id: 'kold001', type: 'local', file: vid, name: 'Cũ', loop: true, audio: false, rate: 1 }] }] });
const po = P.parse(P.serialize(oldStore, { name: 'cũ' }));
assert.equal(po.ok, true); assert.deepEqual(po.project.clips.tabs[0].slots[0], { id: 'kold001', type: 'local', file: vid, name: 'Cũ', loop: true, audio: false, rate: 1 }, 'dự án cũ mở ra Y HỆT (R2)');
const evil = mem(); evil.set('clips', { tabs: [{ id: 'told002', name: 'T', color: '#e53935', slots: [{ id: 'kevil01', type: 'local', file: vid, fit: 'xx', vol: 'a', color: { br: 9999 }, xf: { cl: 99, cr: 99 } }] }] });
const pe = P.parse(P.serialize(evil, { name: 'lạ' })).project.clips.tabs[0].slots[0];
assert.equal(pe.fit, undefined); assert.equal(pe.vol, undefined); assert.equal(pe.color.br, 200); assert.equal(pe.xf.cl + pe.xf.cr, 95, 'dự án có số liệu lạ được ép về an toàn khi mở');

// ---- mixer (main): clip LED mang `cfx` qua normClip, chuỗi xấu bị bỏ
const base = { id: 'k1', name: 'v', kind: 'video', path: vid, loop: true, audio: false, url: 'http://127.0.0.1:1234/f/abc.mp4' };
assert.equal(normClip(base).cfx, undefined, 'không có cfx = như cũ');
assert.deepEqual(normClip({ ...base, cfx: full }).cfx, full);
assert.equal(normClip({ ...base, cfx: { filter: 'url(x)' } }).cfx, undefined, 'chuỗi CSS xấu bị bỏ khỏi clip LED');
assert.equal(normClip({ ...base, cfx: 'xx' }).cfx, undefined);

// ---- khung kết xuất chung (renderer/clipfx-render.js), thử với phần tử giả
const el = () => ({ style: { objectFit: '', filter: '', transform: '', clipPath: '' } });
let e = el(); R.apply(e, full);
assert.deepEqual(e.style, { objectFit: 'contain', filter: 'brightness(1.2)', transform: 'scale(1.5)', clipPath: 'inset(0% 0% 0% 10%)' });
R.apply(e, null); assert.deepEqual(e.style, { objectFit: '', filter: '', transform: '', clipPath: '' }, 'cfx rỗng xoá hết');
e = el(); R.apply(e, { fit: 'stretch' }); assert.equal(e.style.objectFit, 'fill');
e = el(); R.apply(e, { fit: 'weird', filter: 'url(x)', transform: 'blur(2px)', clipPath: 'polygon(0 0)' }); assert.deepEqual(e.style, { objectFit: '', filter: '', transform: '', clipPath: '' }, 'renderer cũng không tin chuỗi lạ');
R.clear(e); R.apply(null, full); R.apply({}, full);   // không ném lỗi
assert.equal(R.gain(null), 1); assert.equal(R.gain({}), 1); assert.equal(R.gain({ vol: 40 }), 0.4); assert.equal(R.gain({ vol: 0 }), 0); assert.equal(R.gain({ vol: 'x' }), 1); assert.equal(R.gain({ vol: 500 }), 1);
assert.ok(R.same(null, undefined)); assert.ok(R.same(full, { ...full })); assert.ok(!R.same(full, null)); assert.ok(!R.same(full, { ...full, vol: 1 }));
assert.equal(R.keyOf(null), null); assert.equal(R.keyOf({ key: { on: false } }), null); assert.equal(R.keyOf(full).color, '#0000ff');

// ---- mixer.js (renderer) thật sự dùng khung chung (mọi bộ vẽ cùng một đường)
const mx = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'mixer.js'), 'utf8');
assert.ok(/sledClipFx\.apply\(el, clip\.cfx\)/.test(mx), 'build() áp cfx qua khung chung');
assert.ok(/sledClipFx\.gain\(/.test(mx), 'âm lượng riêng nhân vào applyAudio');
assert.ok(/sledClipFx\.same\(a\.cfx, b\.cfx\)/.test(mx), 'lớp tải sẵn có cfx cũ bị dựng lại');
for (const f of ['dashboard.html', 'tv.html']) {
  const h = fs.readFileSync(path.join(__dirname, '..', 'renderer', f), 'utf8');
  assert.ok(h.indexOf('clipfx-render.js') > 0 && h.indexOf('clipfx-render.js') < h.indexOf('src="mixer.js"'), f + ' nạp clipfx-render.js TRƯỚC mixer.js');
}
const mainSrc = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
const gl = /^function gridLedClip\(c\) \{[\s\S]*?\n\}$/m.exec(mainSrc); assert.ok(gl, 'tìm thấy gridLedClip');
assert.ok(/CFX\.render\(c\)/.test(gl[0]) && /\{ \.\.\.lc, cfx \}/.test(gl[0]), 'gridLedClip gắn cfx cho MỌI loại clip lưới (video/hình/fx/tpl) — một cửa duy nhất');
// chạy thật gridLedClip với clip giả: có cài đặt thì clip LED mang cfx, không có thì không thêm khoá
const run = eval('(function(){ const tplLedClip = c => ({ id: "t" }), fxLedClip = c => ({ id: "f" }), ledClip = c => ({ id: c.id }); ' + gl[0] + '; return gridLedClip; })()');
assert.deepEqual(run({ type: 'local', id: 'k1', file: '/a.mp4', fit: 'contain', vol: 10 }).cfx, { fit: 'contain', vol: 10 });
assert.equal(run({ type: 'local', id: 'k1', file: '/a.mp4' }).cfx, undefined, 'clip không cài đặt: không có khoá cfx');
assert.deepEqual(run({ type: 'fx', id: 'k2', color: { br: 50 } }).cfx, { filter: 'brightness(0.5)' });
assert.deepEqual(run({ type: 'tpl', id: 'k3', xf: { rot: 90 } }).cfx, { transform: 'rotate(90deg)' });
const pk = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
assert.ok(/scripts\/clipfx-test\.js/.test(pk.scripts.check), 'clipfx-test nằm trong npm run check');

fs.rmSync(dir, { recursive: true, force: true });
console.log('clipfx-test OK');

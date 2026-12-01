'use strict';
// GĐ13.12 — Quick Play: resolveQuick (kiểu/thời gian từ cài đặt) + Mixer.quickPlay (đưa Preview lên Program) + nối main.js (không đụng nhạc, R11).
const assert = require('assert'), fs = require('fs'), path = require('path');
const { Mixer, normClip, resolveQuick } = require('../main/mixer');
const A = normClip({ id: 'ca', name: 'A', kind: 'image', path: 'x' }), B = normClip({ id: 'cb', name: 'B', kind: 'image', path: 'x' });

// 1) resolveQuick (hàm thuần)
assert.deepEqual(resolveQuick('cut', 3, { type: 'fade', ms: 800 }), { type: 'cut', ms: 0 }, 'cut luôn 0 ms dù chọn mấy giây');
assert.deepEqual(resolveQuick('fade', 2, null), { type: 'fade', ms: 2000 });
assert.deepEqual(resolveQuick('merge', 0.5, null), { type: 'merge', ms: 500 });
assert.deepEqual(resolveQuick('wipe', 1, { type: 'fade', ms: 800 }), { type: 'wipe', ms: 1000, dir: 'left' }, 'wipe mà kiểu đang chọn không phải wipe -> sang trái');
for (const d of ['left', 'right', 'up', 'down']) assert.deepEqual(resolveQuick('wipe', 1, { type: 'wipe', ms: 800, dir: d }), { type: 'wipe', ms: 1000, dir: d }, 'wipe lấy hướng của kiểu đang chọn: ' + d);
// 'tbar' = theo kiểu đang chọn (ô T-Bar); thời gian luôn là thời gian Quick Play, không phải của kiểu đang chọn
assert.deepEqual(resolveQuick('tbar', 1, { type: 'merge', ms: 3000 }), { type: 'merge', ms: 1000 });
assert.deepEqual(resolveQuick('tbar', 2, { type: 'wipe', ms: 300, dir: 'up' }), { type: 'wipe', ms: 2000, dir: 'up' });
assert.deepEqual(resolveQuick('tbar', 1, { type: 'fade', ms: 300 }), { type: 'fade', ms: 1000 });
assert.deepEqual(resolveQuick('tbar', 1, { type: 'cut', ms: 0 }), { type: 'fade', ms: 1000 }, 'tbar mà đang chọn Cut: chạy như fade (giống kéo tay)');
assert.deepEqual(resolveQuick('tbar', 1, undefined), { type: 'fade', ms: 1000 }); assert.deepEqual(resolveQuick('tbar', 1, 'rác'), { type: 'fade', ms: 1000 });
// stinger chưa có (13.14) -> fade, không ném lỗi; kiểu lạ -> fade
for (const fx of ['stinger1', 'stinger2', 'lạ', '', null, undefined, 5, {}]) assert.deepEqual(resolveQuick(fx, 1, null), { type: 'fade', ms: 1000 }, 'kiểu chưa hỗ trợ/lạ -> fade: ' + JSON.stringify(fx));
// thời gian: ép 0,2–5; lạ -> 1
for (const [i, ms] of [[0.2, 200], [5, 5000], [0.01, 200], [-4, 200], [9, 5000], ['2', 2000], [1.234, 1234]]) assert.equal(resolveQuick('fade', i, null).ms, ms, 'sec ' + i);
for (const bad of [null, undefined, '', 'abc', NaN, Infinity, [], {}, true]) assert.equal(resolveQuick('fade', bad, null).ms, 1000, 'sec lạ -> 1 giây: ' + JSON.stringify(bad));
// không sửa tham số đầu vào
{ const cur = Object.freeze({ type: 'wipe', ms: 800, dir: 'down' }); assert.deepEqual(resolveQuick('tbar', 1, cur), { type: 'wipe', ms: 1000, dir: 'down' }); }

// 2) Mixer.quickPlay
{
  const out = []; const m = new Mixer(c => out.push(c));
  assert.strictEqual(m.quickPlay(null, 'fade', 1), null, 'chưa có clip soi trước -> null'); assert.equal(out.length, 0, 'không phát lệnh');
  m.doPreview(A); out.length = 0;
  const r = m.quickPlay(null, 'fade', 2); assert.ok(r && r.clip.id === 'ca'); assert.deepEqual(r.trans, { type: 'fade', ms: 2000 });
  assert.deepEqual(out.map(c => c.type), ['take']); assert.deepEqual(out[0].trans, { type: 'fade', ms: 2000 }); assert.equal(m.onAir, 'CLIP'); assert.equal(m.program.clipId, 'ca');
  assert.deepEqual(m.trans, { type: 'fade', ms: 800 }, 'Quick Play KHÔNG đổi kiểu chuyển cảnh mặc định của nút FADE');
  // clip đang lên sóng rồi -> null, không phát lệnh
  out.length = 0; assert.strictEqual(m.quickPlay(null, 'fade', 1), null); assert.equal(out.length, 0, 'cùng clip đang chiếu: không làm gì');
  // clip khác: cut đi đường lệnh 'cut'
  m.doPreview(B); out.length = 0;
  const c = m.quickPlay(null, 'cut', 3); assert.ok(c && c.clip.id === 'cb'); assert.deepEqual(c.trans, { type: 'cut', ms: 0 }); assert.deepEqual(out.map(x => x.type), ['cut']); assert.equal(m.program.clipId, 'cb');
  // truyền clip trực tiếp (không theo Preview), clip hỏng -> null
  out.length = 0; assert.ok(m.quickPlay(A, 'merge', 1)); assert.deepEqual(out[0].trans, { type: 'merge', ms: 1000 }); assert.strictEqual(m.quickPlay({ id: '../bad' }, 'fade', 1), null);
  // 'tbar' theo kiểu đang chọn
  m.setTrans({ type: 'wipe', ms: 500, dir: 'right' }); m.cut(B); m.doPreview(A); out.length = 0;
  assert.ok(m.quickPlay(null, 'tbar', 2)); assert.deepEqual(out[0].trans, { type: 'wipe', ms: 2000, dir: 'right' }, 'theo T-Bar: kiểu + hướng của kiểu đang chọn, thời gian của Quick Play');
  // đang kéo T-bar dở -> Quick Play lên sóng và kết thúc T-bar
  m.toK(); m.doPreview(B); m.tbar(0.4); assert.ok(m.tb); assert.ok(m.quickPlay(null, 'fade', 1)); assert.strictEqual(m.tb, null, 'Quick Play huỷ T-bar đang dở');
  // không đụng đến FTB
  m.ftb(true, 500); m.doPreview(A); assert.ok(m.quickPlay(null, 'fade', 1)); assert.equal(m.ftbOn, true, 'Quick Play không tự tắt FTB');
}

// 3) nối main.js: lệnh dùng cài đặt, không gọi controller/hàng đợi/trình phát
const main = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
const line = n => (main.split('\n').find(l => l.trim().startsWith(n + ':')) || '');
const q = line('mixerQuickPlay'); assert.ok(q.includes('mixer.quickPlay(') && q.includes('settings.quickPlayFx') && q.includes('settings.quickPlaySec'), 'mixerQuickPlay dùng cài đặt Quick Play');
assert.ok(q.includes('ledClip('), 'clip truyền từ giao diện phải qua ledClip (kiểm file thật)');
for (const n of ['mixerQuickPlay', 'getLedQuick', 'setLedQuick']) assert.ok(!/ctl\.|controller|setScreen|player/.test(line(n)), n + ' không đụng nhạc/hàng đợi/màn hình');
assert.ok(line('getLedQuick').includes('quickPlayFx') && line('setLedQuick').includes('quickPlaySec'));
// setLedQuick ép giá trị qua Settings
{
  const { Store, Settings } = require('../main/store'); const os = require('os');
  const st = new Settings(new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-q-'))));
  const set = o => { o = o && typeof o === 'object' ? o : {}; if (o.fx !== undefined) st.quickPlayFx = o.fx; if (o.sec !== undefined) st.quickPlaySec = o.sec; return { fx: st.quickPlayFx, sec: st.quickPlaySec }; };
  assert.deepEqual(set({ fx: 'wipe' }), { fx: 'wipe', sec: 1 }, 'chỉ đổi kiểu, giữ thời gian'); assert.deepEqual(set({ sec: 3 }), { fx: 'wipe', sec: 3 }, 'chỉ đổi thời gian, giữ kiểu');
  assert.deepEqual(set({ fx: 'hack', sec: 'abc' }), { fx: 'tbar', sec: 1 }, 'giá trị lạ ép về mặc định'); assert.deepEqual(set(null), { fx: 'tbar', sec: 1 }); assert.deepEqual(set({ sec: 99 }), { fx: 'tbar', sec: 5 });
}
console.log('13.12 Quick Play (resolveQuick: cut/fade/merge/wipe/theo T-Bar/stinger tạm fade, ép thời gian; Mixer.quickPlay: lên sóng, cùng clip/không clip/hỏng -> null, không đổi kiểu mặc định, huỷ T-bar, không đụng FTB; nối main.js không đụng nhạc): đạt');

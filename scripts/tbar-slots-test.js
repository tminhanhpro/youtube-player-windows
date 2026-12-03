'use strict';
// GĐ13.16 — 4 ô T-Bar: Settings.tbarSlots/tbarActive (ép giá trị, đọc không ghi, nhớ lại) + slotTrans + Quick Play "Theo T-Bar" lấy kiểu/thời gian/hướng của ô đang chọn
// + cần T-Bar kéo tay dùng ô đang chọn (chốt ở lần kéo đầu) + nối main.js (chỉ ghi cài đặt, không đụng nhạc, R11). Không cần Electron/mạng.
const assert = require('assert'), fs = require('fs'), path = require('path'), os = require('os');
const { Store, Settings, TBAR_DEFAULTS, normTbarSlots, normTbarActive, tbarIndex } = require('../main/store');
const { Mixer, normClip, resolveQuick, slotTrans } = require('../main/mixer');
const mk = () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-tbs-')), store = new Store(dir); return { dir, store, st: new Settings(store) }; };   // Store ghi chậm 400 ms: test gọi store.flush() trước khi mở lại
const A = normClip({ id: 'ca', name: 'A', kind: 'image', path: 'x' }), B = normClip({ id: 'cb', name: 'B', kind: 'image', path: 'x' });

// 1) mặc định: 4 ô khác nhau, ô 1 đang chọn; đọc không ghi (file chưa có khoá)
{
  const { dir, store, st } = mk();
  assert.deepEqual(st.tbarSlots, [{ fx: 'fade', ms: 800, dir: 'left' }, { fx: 'merge', ms: 800, dir: 'left' }, { fx: 'wipe', ms: 800, dir: 'left' }, { fx: 'wipe', ms: 800, dir: 'right' }], 'mặc định 1 Fade · 2 Merge · 3 Wipe ← · 4 Wipe →');
  assert.equal(st.tbarActive, 0, 'mặc định ô 1');
  store.flush(); const f = path.join(dir, 'settings.json'); const raw = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
  assert.ok(!raw.includes('tbarSlots') && !raw.includes('tbarActive'), 'chỉ đọc thì không ghi khoá mới vào file');
  const a = st.tbarSlots; a[0].fx = 'wipe'; assert.equal(st.tbarSlots[0].fx, 'fade', 'sửa bản trả về không làm đổi cài đặt');
}

// 2) ép giá trị ô: kiểu lạ -> fade, thời gian 200–5000 (lạ -> 800), hướng lạ -> left, luôn đủ 4 ô, dữ liệu rác -> mặc định
{
  const n = normTbarSlots([{ fx: 'hack', ms: 99999, dir: 'sideways' }, { fx: 'merge', ms: 1, dir: 'up' }, { fx: 'wipe', ms: '1500', dir: 'down' }, { fx: 'cut', ms: null }]);
  assert.deepEqual(n[0], { fx: 'fade', ms: 5000, dir: 'left' }, 'kiểu lạ -> fade, ms ép tối đa 5000, hướng lạ -> left');
  assert.deepEqual(n[1], { fx: 'merge', ms: 200, dir: 'up' }, 'ms ép tối thiểu 200');
  assert.deepEqual(n[2], { fx: 'wipe', ms: 1500, dir: 'down' }, 'chuỗi số hợp lệ được nhận');
  assert.deepEqual(n[3], { fx: 'fade', ms: 800, dir: 'left' }, 'cut không phải kiểu của ô T-Bar -> fade; ms null -> 800 (không ép null thành 0)');
  for (const bad of [null, undefined, 'rác', 5, {}, [], [null, null], [1, 2, 3, 4, 5, 6]]) { const x = normTbarSlots(bad); assert.equal(x.length, 4, 'luôn đủ 4 ô: ' + JSON.stringify(bad)); for (const s of x) assert.ok(['fade', 'merge', 'wipe'].includes(s.fx) && s.ms >= 200 && s.ms <= 5000); }
  assert.deepEqual(normTbarSlots(null), TBAR_DEFAULTS, 'rác -> đúng mặc định');
  assert.deepEqual(normTbarSlots([{ fx: 'merge' }])[0], { fx: 'merge', ms: 800, dir: 'left' }, 'thiếu trường -> mặc định từng trường');
  assert.deepEqual(normTbarSlots([null, null, null, null]), TBAR_DEFAULTS, 'ô rỗng -> mặc định của chính ô đó (không phải ô 1)');
  for (const bad of [NaN, Infinity, 1.5, -1, 4, 99, '', 'x', null, undefined, [], {}, true]) assert.equal(normTbarActive(bad), 0, 'ô đang chọn lạ -> 0: ' + JSON.stringify(bad));
  for (const g of [0, 1, 2, 3, '2']) assert.equal(normTbarActive(g), Number(g), 'ô hợp lệ: ' + g);
}

// 3) nhớ lại sau khi mở lại app; file cũ (không có khoá) vẫn đọc được; file hỏng không làm sập
{
  const { dir, store, st } = mk();
  st.tbarSlots = [{ fx: 'wipe', ms: 1200, dir: 'up' }, { fx: 'fade', ms: 300, dir: 'left' }, { fx: 'merge', ms: 2000, dir: 'left' }, { fx: 'wipe', ms: 500, dir: 'down' }]; st.tbarActive = 3; store.flush();
  const st2 = new Settings(new Store(dir));
  assert.equal(st2.tbarActive, 3, 'nhớ ô đang chọn'); assert.deepEqual(st2.tbarSlots[3], { fx: 'wipe', ms: 500, dir: 'down' }); assert.deepEqual(st2.tbarSlots[0], { fx: 'wipe', ms: 1200, dir: 'up' });
  st2.tbarActive = 77; assert.equal(st2.tbarActive, 0, 'ghi giá trị lạ -> 0');
  st2.tbarSlots = 'rác'; assert.deepEqual(st2.tbarSlots, TBAR_DEFAULTS, 'ghi rác -> mặc định');
}

// 4) slotTrans (ô -> kiểu chuyển cảnh thật)
assert.deepEqual(slotTrans({ fx: 'fade', ms: 800, dir: 'right' }), { type: 'fade', ms: 800 }, 'fade không mang hướng');
assert.deepEqual(slotTrans({ fx: 'merge', ms: 1500, dir: 'up' }), { type: 'merge', ms: 1500 });
assert.deepEqual(slotTrans({ fx: 'wipe', ms: 600, dir: 'down' }), { type: 'wipe', ms: 600, dir: 'down' }, 'wipe mang hướng');
assert.deepEqual(slotTrans({ fx: 'stinger1', ms: 600 }), { type: 'fade', ms: 600 }, 'kiểu không phải fade/merge/wipe -> fade (T-Bar kéo tay không có tức thì/stinger)');
for (const bad of [null, undefined, 'x', 5, true]) assert.strictEqual(slotTrans(bad), null, 'không có ô -> null (dùng kiểu đang chọn như cũ): ' + JSON.stringify(bad));

// 5) Quick Play "Theo T-Bar": dùng ô đang chọn, thời gian CỦA Ô (không phải quickPlaySec); không có ô -> như cũ
assert.deepEqual(resolveQuick('tbar', 3, { type: 'fade', ms: 800 }, null, { fx: 'wipe', ms: 1200, dir: 'up' }), { type: 'wipe', ms: 1200, dir: 'up' }, 'theo ô: kiểu + thời gian + hướng của ô, bỏ qua sec = 3');
assert.deepEqual(resolveQuick('tbar', 3, { type: 'wipe', ms: 800, dir: 'down' }, null, { fx: 'merge', ms: 400, dir: 'left' }), { type: 'merge', ms: 400 }, 'ô thắng kiểu của nút FADE');
assert.deepEqual(resolveQuick('tbar', 3, { type: 'merge', ms: 800 }, null, { fx: 'hack', ms: 'abc', dir: 'x' }), { type: 'fade', ms: 800 }, 'ô rác ép về fade 800');
assert.deepEqual(resolveQuick('tbar', 2, { type: 'wipe', ms: 300, dir: 'up' }), { type: 'wipe', ms: 2000, dir: 'up' }, 'không truyền ô: như 13.12 (kiểu đang chọn + sec)');
assert.deepEqual(resolveQuick('tbar', 2, { type: 'wipe', ms: 300, dir: 'up' }, null, null), { type: 'wipe', ms: 2000, dir: 'up' }, 'ô null: như cũ');
// các kiểu Quick Play cố định KHÔNG bị ô T-Bar ảnh hưởng
assert.deepEqual(resolveQuick('fade', 2, null, null, { fx: 'wipe', ms: 1200, dir: 'up' }), { type: 'fade', ms: 2000 }); assert.deepEqual(resolveQuick('cut', 2, null, null, { fx: 'wipe', ms: 1200, dir: 'up' }), { type: 'cut', ms: 0 });
assert.deepEqual(resolveQuick('wipe', 1, { type: 'fade', ms: 800 }, null, { fx: 'wipe', ms: 1200, dir: 'up' }), { type: 'wipe', ms: 1000, dir: 'left' }, 'Wipe cố định không lấy hướng của ô T-Bar');
{ const slot = Object.freeze({ fx: 'wipe', ms: 700, dir: 'right' }); assert.deepEqual(resolveQuick('tbar', 1, null, null, slot), { type: 'wipe', ms: 700, dir: 'right' }); }
{
  const out = []; const m = new Mixer(c => out.push(c)); m.doPreview(A); out.length = 0;
  const r = m.quickPlay(null, 'tbar', 5, null, { fx: 'wipe', ms: 900, dir: 'down' });
  assert.deepEqual(r.trans, { type: 'wipe', ms: 900, dir: 'down' }); assert.deepEqual(out[0].trans, { type: 'wipe', ms: 900, dir: 'down' }, 'lệnh take mang kiểu của ô');
  assert.deepEqual(m.state().trans, { type: 'fade', ms: 800 }, 'kiểu mặc định của nút FADE không bị đổi');
}

// 6) cần T-Bar kéo tay dùng ô đang chọn; chốt ở lần kéo đầu (đổi ô giữa chừng không làm đổi kiểu đang kéo); không có ô -> kiểu nút FADE như cũ
{
  const out = []; const m = new Mixer(c => out.push(c)); m.doPreview(A); out.length = 0;
  m.setTrans({ type: 'merge', ms: 2000 });
  let r = m.tbar(0.3, null, { fx: 'wipe', ms: 700, dir: 'up' });
  assert.deepEqual(r.trans, { type: 'wipe', ms: 700, dir: 'up' }, 'kéo tay theo ô T-Bar, không theo nút FADE (Merge 2 giây)');
  r = m.tbar(0.6, null, { fx: 'fade', ms: 300, dir: 'left' });
  assert.deepEqual(r.trans, { type: 'wipe', ms: 700, dir: 'up' }, 'đổi ô giữa chừng: giữ kiểu đã chốt ở lần kéo đầu');
  r = m.tbar(1, null, { fx: 'fade', ms: 300, dir: 'left' });
  assert.equal(r.done, true); assert.deepEqual(out[out.length - 1].trans, { type: 'wipe', ms: 700, dir: 'up' });
  // lần kéo kế tiếp (clip khác) lấy ô mới
  m.doPreview(B); r = m.tbar(0.5, null, { fx: 'merge', ms: 1000, dir: 'left' }); assert.deepEqual(r.trans, { type: 'merge', ms: 1000 }, 'lần kéo mới dùng ô mới'); m.tbar(0, null);
  // không truyền ô -> như 13.7 (kiểu đang chọn ở nút FADE)
  m.doPreview(B); r = m.tbar(0.5, null); assert.deepEqual(r.trans, { type: 'merge', ms: 2000 }, 'không có ô: theo nút FADE như cũ'); m.tbar(0, null);
}

// 6b) CubeZoom (13.17): là kiểu hợp lệ của ô T-Bar, Quick Play và nút FADE; không mang hướng; kiểu giả vẫn về fade
{
  const { normTrans, TRANS_TYPES } = require('../main/mixer');
  assert.ok(TRANS_TYPES.includes('cubezoom'));
  assert.deepEqual(normTbarSlots([{ fx: 'cubezoom', ms: 1000, dir: 'up' }])[0], { fx: 'cubezoom', ms: 1000, dir: 'up' }, 'ô T-Bar nhận cubezoom');
  assert.deepEqual(normTbarSlots([{ fx: 'cubezoomm' }])[0].fx, 'fade', 'tên gần giống vẫn là kiểu lạ -> fade');
  assert.deepEqual(normTrans({ type: 'cubezoom', ms: 1200, dir: 'up' }), { type: 'cubezoom', ms: 1200 }, 'cubezoom không mang hướng'); assert.deepEqual(normTrans({ type: 'cubezoom' }), { type: 'cubezoom', ms: 800 });
  assert.deepEqual(slotTrans({ fx: 'cubezoom', ms: 900, dir: 'down' }), { type: 'cubezoom', ms: 900 });
  assert.deepEqual(resolveQuick('cubezoom', 2, null), { type: 'cubezoom', ms: 2000 }, 'Quick Play cố định CubeZoom dùng thời gian Quick Play');
  assert.deepEqual(resolveQuick('tbar', 2, null, null, { fx: 'cubezoom', ms: 1500, dir: 'left' }), { type: 'cubezoom', ms: 1500 }, 'Theo T-Bar: ô CubeZoom, thời gian của ô');
  assert.deepEqual(resolveQuick('tbar', 2, { type: 'cubezoom', ms: 300 }), { type: 'cubezoom', ms: 2000 }, 'không có ô: theo kiểu nút FADE (CubeZoom) + thời gian Quick Play');
  const out = []; const m = new Mixer(c => out.push(c)); m.doPreview(A); out.length = 0;
  assert.deepEqual(m.tbar(0.4, null, { fx: 'cubezoom', ms: 1100, dir: 'left' }).trans, { type: 'cubezoom', ms: 1100 }, 'T-Bar kéo tay theo ô CubeZoom'); m.tbar(0, null);
  m.setTrans({ type: 'cubezoom', ms: 700 }); assert.deepEqual(m.state().trans, { type: 'cubezoom', ms: 700 }, 'nút FADE chọn được CubeZoom'); assert.deepEqual(m.tbar(0.4, null).trans, { type: 'cubezoom', ms: 700 }, 'T-Bar không ô: theo nút FADE (không bị ép về fade)'); m.tbar(0, null);
  assert.deepEqual(m.take(null, { type: 'cubezoom', ms: 600 }).trans, { type: 'cubezoom', ms: 600 }, 'take mang cubezoom');
}

// 7) nối main.js: lệnh dùng ô đang chọn; get/set chỉ ghi cài đặt, không đụng nhạc/hàng đợi/màn hình/cảnh LED (R11)
{
  const main = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
  const line = n => (main.split('\n').find(l => l.trim().startsWith(n + ':')) || '');
  assert.ok(/function activeTbarSlot\(\)\s*\{\s*return settings\.tbarSlots\[settings\.tbarActive\];/.test(main), 'activeTbarSlot = ô đang chọn trong cài đặt');
  assert.ok(line('mixerTbar').includes('mixer.tbar(p, c, activeTbarSlot())'), 'mixerTbar truyền ô đang chọn');
  assert.ok(line('mixerQuickPlay').includes('stingerFor, activeTbarSlot())'), 'mixerQuickPlay truyền ô đang chọn');
  for (const n of ['getTbarSlots', 'setTbarActive', 'setTbarSlot']) { assert.ok(line(n) || main.includes('  ' + n + ':'), 'có methods.' + n); assert.ok(!/ctl\.|controller|setScreen|player|mixer\./.test(line(n)), n + ' không đụng nhạc/hàng đợi/màn hình/cảnh LED'); }
  assert.ok(line('setTbarSlot').includes('tbarIndex') || /setTbarSlot:[^]*?tbarIndex\(i\)/.test(main), 'setTbarSlot kiểm chỉ số bằng tbarIndex (null/rỗng/true không thành ô 1)');
  // mô phỏng methods bằng Settings thật: ép giá trị, sửa từng trường giữ trường còn lại, chỉ số lạ không làm gì
  const { st } = mk();
  const info = () => ({ active: st.tbarActive, slots: st.tbarSlots });
  const setActive = i => { st.tbarActive = i; return info(); };
  const setSlot = (i, o) => { i = tbarIndex(i); if (i < 0) return info(); o = o && typeof o === 'object' && !Array.isArray(o) ? o : {}; const a = st.tbarSlots, cur = a[i]; a[i] = { fx: o.fx !== undefined ? o.fx : cur.fx, ms: o.ms !== undefined ? o.ms : cur.ms, dir: o.dir !== undefined ? o.dir : cur.dir }; st.tbarSlots = a; return info(); };
  assert.equal(setActive(2).active, 2); assert.equal(setActive('rác').active, 0, 'chọn ô lạ -> ô 1');
  assert.deepEqual(setSlot(2, { ms: 1500 }).slots[2], { fx: 'wipe', ms: 1500, dir: 'left' }, 'chỉ đổi thời gian, giữ kiểu + hướng');
  assert.deepEqual(setSlot(2, { fx: 'wipe', dir: 'up' }).slots[2], { fx: 'wipe', ms: 1500, dir: 'up' }, 'đổi kiểu + hướng, giữ thời gian');
  assert.deepEqual(setSlot(0, { fx: 'hack', ms: 'abc', dir: 'x' }).slots[0], { fx: 'fade', ms: 800, dir: 'left' }, 'giá trị lạ ép về mặc định');
  const before = JSON.stringify(info()); for (const bad of [-1, 4, 1.5, NaN, 'x', null, undefined, '', true, false, [], {}, Infinity]) assert.equal(JSON.stringify(setSlot(bad, { fx: 'merge' })), before, 'chỉ số ô lạ không đổi gì: ' + bad);
  assert.equal(JSON.stringify(setSlot(1, null)), before, 'không có dữ liệu: không đổi');
}
console.log('13.16 4 ô T-Bar (Settings tbarSlots/tbarActive: mặc định khác nhau, ép giá trị, đọc không ghi, nhớ lại, file cũ; slotTrans; Quick Play "Theo T-Bar" dùng kiểu+thời gian+hướng của ô; T-bar kéo tay dùng ô, chốt ở lần kéo đầu; nối main.js không đụng nhạc): đạt');

'use strict';
// UX.10a — lõi BỐ CỤC (renderer/layout.js, thuần): mặc định · chuẩn hoá (R4) · ép khoảng · KARAOKE không bao giờ có bố cục (R15) · khoá / ĐANG DIỄN chặn sửa
// · chỉnh tay làm mất «bố cục mẫu» · trần Hàng đợi theo khối phải · hình học kéo thanh chia · css rem · là của MÁY (không theo Dự án, không bị Về mặc định, không có trên remote).
// Chạy: node scripts/layout-test.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const L = require('../renderer/layout');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const D = L.defaults();

// 1) mặc định = hành vi cũ
assert.deepEqual(D, { v: 1, FULL: { qc: false, qw: null, rw: null, cr: null, pw: null, lock: false, preset: null }, SMIX: { qc: false, qw: null, rw: null, cr: null, pw: null, lock: false, preset: null } });
assert.ok(L.isDefault(D.FULL) && L.isDefault(D.SMIX));
assert.deepEqual(L.cssOf(D.FULL), { qc: false, vars: { '--lay-rw': null, '--lay-qw': null, '--lay-cr': null, '--lay-pw': null } }, 'mặc định không đặt biến CSS nào');

// 2) chuẩn hoá giá trị lạ (R4): không ném lỗi, ép khoảng, bỏ khoá lạ
for (const bad of [undefined, null, 5, 'x', [], [1, 2], { FULL: 'x', SMIX: [] }, { FULL: { rw: 'abc', qw: NaN, cr: {}, pw: [] } }]) assert.deepEqual(L.normalize(bad), D, 'rác -> mặc định: ' + JSON.stringify(bad));
const n = L.normalize({ KARAOKE: { qc: true, rw: 500 }, FULL: { qc: 1, rw: 99999, qw: 1, cr: 5, pw: 9999, lock: 'yes', preset: 'không-có' }, SMIX: { qc: true, rw: 480.4, lock: true, preset: 'cuoi' } });
assert.equal(n.KARAOKE, undefined, 'KARAOKE không bao giờ được lưu (R15)');
assert.deepEqual(n.FULL, { qc: false, qw: L.LIM.qw[0], rw: L.LIM.rw[1], cr: L.LIM.cr[0], pw: L.LIM.pw[1], lock: false, preset: null }, 'chỉ true đúng nghĩa mới bật; ép về khoảng cho phép');
assert.deepEqual(n.SMIX, { qc: true, qw: null, rw: 480, cr: null, pw: null, lock: true, preset: 'cuoi' });
assert.deepEqual(L.normalize(L.normalize(n)), L.normalize(n), 'chuẩn hoá hai lần = một lần');

// 3) KARAOKE: không có slot riêng, không sửa được (R15)
assert.deepEqual(L.slotOf(n, 'KARAOKE'), D.FULL, 'KARAOKE luôn là slot mặc định');
for (const m of ['KARAOKE', 'karaoke', '', null, undefined, 'KMIX']) {
  assert.equal(L.canEdit(D, m, {}).ok, false); assert.equal(L.canEdit(D, m, {}).reason, 'mode');
  const e = L.edit(D, m, { qc: true }); assert.equal(e.ok, false); assert.deepEqual(e.state, D);
  assert.equal(L.applyPreset(D, m, 'cuoi').ok, false); assert.equal(L.reset(D, m).ok, false);
  assert.deepEqual(L.setLock(D, m, true), D, 'khoá không tạo slot cho chế độ lạ');
}

// 4) sửa: ép khoảng, theo từng chế độ, chỉnh tay xoá «bố cục mẫu»
let s = L.edit(D, 'FULL', { rw: 600, qc: true }); assert.ok(s.ok); assert.equal(s.state.FULL.rw, 600); assert.equal(s.state.FULL.qc, true); assert.deepEqual(s.state.SMIX, D.SMIX, 'chế độ kia không đổi');
s = L.edit(s.state, 'FULL', { rw: 99999 }); assert.equal(s.state.FULL.rw, L.LIM.rw[1]); s = L.edit(s.state, 'FULL', { rw: 1 }); assert.equal(s.state.FULL.rw, L.LIM.rw[0]);
s = L.edit(s.state, 'FULL', { rw: 'abc' }); assert.equal(s.state.FULL.rw, L.LIM.rw[0], 'giá trị lạ -> giữ nguyên');
s = L.edit(s.state, 'FULL', { rw: null, qc: false }); assert.ok(L.isDefault(s.state.FULL), 'null = về mặc định cũ');
const pre = L.applyPreset(D, 'SMIX', 'cuoi'); assert.ok(pre.ok && pre.state.SMIX.preset === 'cuoi' && pre.preset.led === true);
assert.equal(L.edit(pre.state, 'SMIX', { cr: 70 }).state.SMIX.preset, null, 'chỉnh tay = không còn nguyên bản bố cục mẫu');
assert.equal(L.edit(D, 'FULL', {}).state.FULL.preset, null); assert.equal(L.edit(D, 'FULL', 'rác').ok, true, 'patch rác = không đổi, không ném lỗi');

// 5) trần Hàng đợi: cột tìm bài luôn còn ≥ minResults
for (const rw of [null, 400, 520, 640, 760]) {
  const q = L.clampQ(9999, rw), real = rw === null ? L.DEF_RW : rw;
  assert.ok(L.FRAME_W - L.GAP - real - L.GAP - q >= L.LIM.minResults - 0.5 || q === L.LIM.qw[0], 'results đủ rộng khi rw=' + rw + ' qw=' + q);
  assert.ok(q >= L.LIM.qw[0] && q <= L.LIM.qw[1]);
}
s = L.edit(L.edit(D, 'FULL', { qw: 600, rw: 400 }).state, 'FULL', { rw: 760 }); assert.ok(s.state.FULL.qw <= L.maxQ(760), 'tăng rw thì qw tự kéo xuống theo trần');
assert.equal(L.clampQ('x', 500), null);

// 6) khoá + ĐANG DIỄN
let k = L.setLock(D, 'FULL', true); assert.equal(k.FULL.lock, true); assert.equal(k.SMIX.lock, false);
for (const f of [() => L.edit(k, 'FULL', { qc: true }), () => L.applyPreset(k, 'FULL', 'cuoi'), () => L.reset(k, 'FULL')]) { const r = f(); assert.equal(r.ok, false); assert.equal(r.reason, 'locked'); assert.deepEqual(r.state, k, 'bị khoá thì không đổi gì'); }
assert.equal(L.edit(k, 'SMIX', { qc: true }).ok, true, 'khoá FULL không chặn SMIX');
assert.equal(L.edit(D, 'FULL', { qc: true }, { live: true }).reason, 'live', 'ĐANG DIỄN tự khoá'); assert.equal(L.applyPreset(D, 'FULL', 'cuoi', { live: true }).reason, 'live'); assert.equal(L.reset(D, 'FULL', { live: true }).reason, 'live');
assert.equal(L.setLock(k, 'FULL', false).FULL.lock, false, 'mở khoá luôn được'); assert.equal(L.setLock(k, 'FULL', 'yes').FULL.lock, false, 'chỉ true đúng nghĩa mới khoá');
assert.equal(L.edit(k, 'FULL', { qc: true }, { live: true }).reason, 'live', 'đang diễn báo live trước');

// 7) bố cục mẫu: hợp lệ, trong khoảng, KHÔNG đổi KARAOKE, reset về mặc định
assert.deepEqual(Object.keys(L.PRESETS), ['karaoke-lon', 'cuoi', 'san-khau']);
for (const [id, p] of Object.entries(L.PRESETS)) {
  assert.ok(p.label && p.desc && typeof p.led === 'boolean', id);
  for (const f of ['FULL', 'SMIX']) { const r = L.applyPreset(D, f, id); assert.ok(r.ok, id); const sl = r.state[f]; assert.equal(sl.preset, id); assert.deepEqual(L.normalize(r.state)[f], sl, id + ': đã nằm trong khoảng hợp lệ'); assert.ok(!L.isDefault(sl) || id === 'x');
    assert.ok(L.reset(r.state, f).ok && L.isDefault(L.reset(r.state, f).state[f]), id + ': reset về mặc định'); }
}
assert.equal(L.applyPreset(D, 'FULL', 'không-có').reason, 'unknown'); assert.equal(L.applyPreset(D, 'FULL', '__proto__').ok, false); assert.equal(L.applyPreset(D, 'FULL', 'constructor').ok, false);

// 8) hình học kéo thanh chia (px màn hình -> điểm thiết kế; 1rem = 16 điểm khi remPx = 16)
const g = { bodyRight: 1888, centerRight: 1300, remPx: 16 };
assert.equal(L.rwFromX({ bodyRight: 1888, x: 1888 - 520 - 8, remPx: 16 }), 520, 'con trỏ giữa khoảng cách -> đúng 520');
assert.equal(L.rwFromX({ bodyRight: 960, x: 960 - 260 - 4, remPx: 8 }), 520, 'cửa sổ 960 px (1rem = 8 px) vẫn ra 520 điểm thiết kế');
assert.equal(L.rwFromX({ bodyRight: 1888, x: 0, remPx: 16 }), L.LIM.rw[1], 'kéo quá xa -> chạm trần'); assert.equal(L.rwFromX({ bodyRight: 1888, x: 1888, remPx: 16 }), L.LIM.rw[0]);
assert.equal(L.rwFromX({ bodyRight: 1, x: 1, remPx: 0 }), null, 'remPx hỏng -> null, không ném lỗi'); assert.equal(L.rwFromX({}), null);
assert.equal(L.qwFromX({ centerRight: 1300, x: 1300 - 300 - 8, remPx: 16 }, 520), 300); assert.equal(L.qwFromX(Object.assign({ x: 1000 }, g), 520) >= L.LIM.qw[0], true); assert.equal(L.qwFromX(g, 520), null, 'thiếu toạ độ -> null');
assert.equal(L.qwFromX({ centerRight: 1300, x: 0, remPx: 16 }, 760), L.clampQ(9999, 760), 'kéo quá xa -> trần theo khối phải');
assert.equal(L.nudge(520, -1), 504); assert.equal(L.nudge(520, 1, true), 584); assert.equal(L.nudge(null, 1), 16);

// 9) CSS: đổi điểm thiết kế -> rem (1rem = 16 điểm)
assert.deepEqual(L.cssOf({ qc: true, rw: 440, qw: 300, cr: 64, pw: 224 }), { qc: true, vars: { '--lay-rw': '27.5rem', '--lay-qw': '18.75rem', '--lay-cr': '4rem', '--lay-pw': '14rem' } });

// 10) là của MÁY: Settings có getter/setter, KHÔNG theo Dự án, KHÔNG bị Về mặc định đụng, không có trên remote, có kênh IPC chỉ cửa sổ chủ
{
  const SR = require('../main/settingsreset'), P = require('../main/project'), { Settings } = require('../main/store');
  assert.ok(SR.KEPT.includes('uiLayout') && !SR.KEYS.includes('uiLayout'), 'Về mặc định không đụng'); assert.ok(!P.KEYS.includes('uiLayout'), 'không đi theo file Dự án');
  assert.ok(Object.getOwnPropertyDescriptor(Settings.prototype, 'uiLayout'), 'Settings có getter');
  const m = {}, mem = { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } };
  const st = new Settings(mem); assert.deepEqual(st.uiLayout, D, 'chưa lưu = mặc định');
  st.uiLayout = { FULL: { qc: true, rw: 600 } }; assert.equal(st.uiLayout.FULL.qc, true); assert.equal(st.uiLayout.FULL.rw, 600); assert.deepEqual(st.uiLayout.SMIX, D.SMIX);
  st.uiLayout = 'rác'; assert.deepEqual(st.uiLayout, D, 'rác -> mặc định');
  const main = read('main/main.js'); for (const kk of ['getUiLayout', 'setUiLayout', 'resetUiLayout']) { assert.ok(new RegExp('\\b' + kk + ': ').test(main), 'main.js có ' + kk); assert.ok(!read('main/server.js').includes(kk), 'remote không có ' + kk); }
  assert.ok(/broadcast\('ui-layout'/.test(main));
  for (const f of ['main/project.js', 'main/projectpack.js', 'main/projectio.js']) assert.ok(!read(f).includes('uiLayout'), f + ' không nhắc tới uiLayout');
}
console.log('layout-test: OK');

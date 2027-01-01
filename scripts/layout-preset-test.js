'use strict';
// UX.10c — BỐ CỤC MẪU (logic thuần + dây nối tĩnh). Karaoke lớn · Cưới · Sân khấu: áp theo CHẾ ĐỘ (FULL/SMIX, nhớ riêng), ép khoảng, không bao giờ làm cột tìm bài hẹp hơn 520,
// KARAOKE / đang khoá / ĐANG DIỄN / id lạ thì từ chối và KHÔNG đổi gì (R4, R15); chỉnh tay hoặc «Về mặc định» thì mất dấu bố cục mẫu.
// Dây nối: lệnh `layout-preset-*` ở sổ lệnh (Tầng 2, chỉ FULL/SMIX), nút ở ngăn CHUẨN BỊ (led-only), biến CSS --lay-cr / --lay-pw có giá trị dự phòng = cỡ cũ,
// IPC ở main.js, khối «Bố cục & kích thước» ở Cài đặt (settings.html nạp layout.js trước settings.js).
// Chạy: node scripts/layout-preset-test.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const L = require('../renderer/layout'), C = require('../renderer/commands');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

// ---- 1) danh sách & khoá id
const list = L.presetList();
assert.deepEqual(list.map(p => p.id), ['karaoke-lon', 'cuoi', 'san-khau'], 'ba bố cục mẫu, đúng thứ tự');
assert.deepEqual(list.map(p => L.presetKey(p.id)), ['KaraokeLon', 'Cuoi', 'SanKhau']);
assert.deepEqual(list.map(p => p.label), ['Karaoke lớn', 'Cưới', 'Sân khấu']);
assert.deepEqual(list.map(p => p.led), [false, true, true], 'Cưới / Sân khấu tự mở Bàn LED');
for (const p of list) assert.ok(p.desc && p.desc.length > 10, 'có mô tả: ' + p.id);

// ---- 2) áp từng bố cục mẫu cho từng chế độ: hợp lệ, trong khoảng, cột tìm bài ≥ 520, chế độ kia không đổi
const QDEF = 456;   // bề rộng Hàng đợi mặc định đo ở 1920 (dashboard.src.css: flex)
for (const mode of ['FULL', 'SMIX']) for (const p of list) {
  const other = mode === 'FULL' ? 'SMIX' : 'FULL';
  const r = L.applyPreset(L.defaults(), mode, p.id, {});
  assert.equal(r.ok, true, mode + '/' + p.id); assert.equal(r.preset.id, p.id);
  const s = L.slotOf(r.state, mode);
  assert.equal(s.preset, p.id, 'ghi nhớ id bố cục mẫu'); assert.deepEqual(L.normalize(r.state), r.state, 'đã chuẩn hoá (không cần ép lại)');
  assert.equal(L.isDefault(L.slotOf(r.state, other)), true, other + ' không bị đụng khi áp cho ' + mode);
  if (s.rw !== null) assert.ok(s.rw >= L.LIM.rw[0] && s.rw <= L.LIM.rw[1], 'rw trong khoảng');
  if (s.cr !== null) assert.ok(s.cr >= L.LIM.cr[0] && s.cr <= L.LIM.cr[1], 'cr trong khoảng');
  if (s.pw !== null) assert.ok(s.pw >= L.LIM.pw[0] && s.pw <= L.LIM.pw[1], 'pw trong khoảng');
  if (s.qw !== null) assert.ok(s.qw <= L.maxQ(s.rw), 'qw không vượt trần');
  const rw = s.rw === null ? L.DEF_RW : s.rw, qcol = s.qc ? 96 : (s.qw === null ? QDEF : s.qw);
  assert.ok(L.FRAME_W - 2 * L.GAP - rw - qcol >= L.LIM.minResults, p.id + ': cột tìm bài còn ' + (L.FRAME_W - 2 * L.GAP - rw - qcol) + ' ≥ 520');
  const again = L.applyPreset(r.state, mode, p.id, {}); assert.deepEqual(again.state, r.state, 'áp lần nữa không đổi gì');
}
{   // «Karaoke lớn» thật sự rộng hơn cho cột tìm bài; «Cưới»/«Sân khấu» thu gọn Hàng đợi và to hơn lưới/Preview
  const k = L.slotOf(L.applyPreset(L.defaults(), 'FULL', 'karaoke-lon', {}).state, 'FULL'), c = L.slotOf(L.applyPreset(L.defaults(), 'FULL', 'cuoi', {}).state, 'FULL'), sk = L.slotOf(L.applyPreset(L.defaults(), 'FULL', 'san-khau', {}).state, 'FULL');
  assert.ok(FRAME(k) > FRAME({ rw: null, qc: false, qw: null }), 'Karaoke lớn: cột tìm bài rộng hơn mặc định');
  function FRAME(s) { const rw = s.rw === null ? L.DEF_RW : s.rw; return L.FRAME_W - 2 * L.GAP - rw - (s.qc ? 96 : (s.qw === null ? QDEF : s.qw)); }
  assert.equal(c.qc, true); assert.equal(sk.qc, true); assert.ok(c.cr > L.DEF_CR && sk.cr > c.cr, 'ô clip: Sân khấu > Cưới > mặc định'); assert.ok(sk.pw > L.DEF_PW && c.pw === null, 'Preview to hơn ở Sân khấu');
}

// ---- 3) từ chối đúng lý do, không đổi gì
const base = L.applyPreset(L.defaults(), 'FULL', 'cuoi', {}).state, snap = JSON.stringify(base);
for (const [label, st, mode, id, ctx, why] of [
  ['KARAOKE', base, 'KARAOKE', 'cuoi', {}, 'mode'], ['chế độ lạ', base, 'KMIX', 'cuoi', {}, 'mode'], ['đang khoá', L.setLock(base, 'FULL', true), 'FULL', 'san-khau', {}, 'locked'],
  ['ĐANG DIỄN', base, 'FULL', 'san-khau', { live: true }, 'live'], ['id lạ', base, 'FULL', 'khong-co', {}, 'unknown'], ['__proto__', base, 'FULL', '__proto__', {}, 'unknown'],
  ['constructor', base, 'FULL', 'constructor', {}, 'unknown'], ['rỗng', base, 'FULL', '', {}, 'unknown'], ['null', base, 'FULL', null, {}, 'unknown'], ['số', base, 'FULL', 123, {}, 'unknown']]) {
  const r = L.applyPreset(st, mode, id, ctx); assert.equal(r.ok, false, label); assert.equal(r.reason, why, label + ': lý do'); assert.deepEqual(r.state, L.normalize(st), label + ': trạng thái nguyên vẹn');
}
assert.equal(JSON.stringify(base), snap, 'không sửa đối tượng đầu vào');
assert.deepEqual(L.slotOf(L.defaults(), 'KARAOKE'), L.slotOf(L.defaults(), 'KARAOKE'), 'KARAOKE luôn là slot mặc định');
assert.equal(L.slotOf(L.applyPreset(L.defaults(), 'KARAOKE', 'cuoi', {}).state, 'KARAOKE').preset, null, 'KARAOKE không có bố cục riêng (R15)');

// ---- 4) áp đè bố cục đã chỉnh tay; chỉnh tay / về mặc định thì mất dấu
{
  let st = L.edit(L.defaults(), 'FULL', { rw: 700, cr: 90, pw: 300, qw: 500 }, {}).state;
  const r = L.applyPreset(st, 'FULL', 'karaoke-lon', {}); const s = L.slotOf(r.state, 'FULL');
  assert.equal(s.cr, null, 'bố cục mẫu ghi đè cả ô clip'); assert.equal(s.pw, null, 'và cả Preview (không để sót giá trị chỉnh tay)'); assert.equal(s.rw, 440); assert.equal(s.qw, 300);
  const e = L.edit(r.state, 'FULL', { rw: 456 }, {}); assert.equal(L.slotOf(e.state, 'FULL').preset, null, 'chỉnh tay → mất dấu bố cục mẫu');
  const q = L.edit(r.state, 'FULL', { qc: true }, {}); assert.equal(L.slotOf(q.state, 'FULL').preset, null, 'thu gọn Hàng đợi bằng tay → mất dấu');
  const z = L.reset(r.state, 'FULL', {}); assert.equal(L.isDefault(L.slotOf(z.state, 'FULL')), true, 'về kích thước mặc định'); assert.equal(L.slotOf(z.state, 'FULL').preset, null);
  assert.equal(L.reset(r.state, 'FULL', { live: true }).ok, false, 'ĐANG DIỄN: không về mặc định');
  const lk = L.setLock(r.state, 'FULL', true); assert.equal(L.slotOf(lk, 'FULL').preset, 'karaoke-lon', 'khoá không làm mất dấu'); assert.equal(L.reset(lk, 'FULL', {}).ok, false, 'đang khoá: không về mặc định');
}

// ---- 5) CSS: biến + giá trị dự phòng = cỡ cũ; KARAOKE không bao giờ có biến
{
  const v = L.cssOf(L.slotOf(L.applyPreset(L.defaults(), 'FULL', 'san-khau', {}).state, 'FULL'));
  assert.deepEqual(v, { qc: true, vars: { '--lay-rw': '37.5rem', '--lay-qw': null, '--lay-cr': '4.75rem', '--lay-pw': '14rem' } });
  const d = L.cssOf(L.slotOf(L.defaults(), 'FULL')); assert.deepEqual(Object.values(d.vars), [null, null, null, null], 'mặc định: không biến nào');
  const src = read('renderer/dashboard.src.css'), css = read('renderer/dashboard.css');
  assert.ok(src.includes('grid-auto-rows:var(--lay-cr,52px)'), 'ô lưới clip: var(--lay-cr, 52px)'); assert.ok(src.includes('width:var(--lay-pw,160px);height:calc(var(--lay-pw,160px)*9/16)'), 'Preview: var(--lay-pw, 160px) tỉ lệ 16:9 (= 160×90 như cũ)');
  assert.ok(src.includes('calc(var(--lay-pw,160px) * 9 / 16 * var(--prev-ar))'), 'Preview theo tỉ lệ canvas LED cũng co giãn theo --lay-pw');
  assert.ok(css.includes('grid-auto-rows:var(--lay-cr,3.25rem)') && css.includes('var(--lay-pw,10rem)'), 'dashboard.css đã sinh lại từ .src.css (px2rem.py, R7)');
  assert.ok(/body\.m-karaoke[^{]*\{[^}]*lay-/.test(src) === false, 'không có luật riêng nào gắn biến --lay-* cho KARAOKE');
}

// ---- 6) sổ lệnh + nút ở ngăn CHUẨN BỊ (Tầng 2, chỉ FULL/SMIX — R13, R15)
{
  const html = read('renderer/dashboard.html'), js = read('renderer/dashboard.js');
  for (const p of list) {
    const cmd = C.DEFAULTS.find(c => c.id === 'layout-preset-' + p.id), key = L.presetKey(p.id);
    assert.ok(cmd, 'lệnh layout-preset-' + p.id); assert.equal(cmd.tier, 2); assert.deepEqual(cmd.modes, ['FULL', 'SMIX'], 'không có ở KARAOKE'); assert.equal(cmd.el, 'prepPreset' + key); assert.ok(!cmd.danger && !cmd.confirm);
    assert.ok(cmd.label.includes(p.label), 'tên lệnh nói đúng bố cục: ' + cmd.label);
    const m = html.match(new RegExp('<button id="prepPreset' + key + '"[^>]*>')); assert.ok(m, 'nút prepPreset' + key + ' trong dashboard.html');
    assert.ok(/class="[^"]*\bled-only\b/.test(m[0]) && m[0].includes('data-preset="' + p.id + '"') && m[0].includes('aria-pressed="false"'), 'nút led-only (ẩn ở KARAOKE), có data-preset, aria-pressed');
    assert.ok(!/replay/i.test('prepPreset' + key), 'id nút không chứa «replay» (replaybuf-src-test)');
  }
  assert.ok(js.includes('applyPreset,') && js.includes("ytp.on('led-drawer'") && js.includes("pop.querySelectorAll('[data-preset]')"), 'dashboard.js: applyPreset trong ytpLayoutCtl, nghe led-drawer, nối 3 nút');
  assert.ok(/function applyPreset\(id\) \{\s*if \(mode\(\) === 'KARAOKE'\) return false;/.test(js), 'KARAOKE: applyPreset không làm gì (R15)');
}

// ---- 7) main.js + Cài đặt
{
  const main = read('main/main.js'), st = read('renderer/settings.js'), sh = read('renderer/settings.html');
  for (const k of ['uiLayoutInfo', 'applyUiLayoutPreset', 'setUiLayoutLock']) assert.ok(new RegExp('\\b' + k + ': ').test(main), 'main.js có ' + k);
  assert.ok(main.includes("LAYOUT.applyPreset(settings.uiLayout, mode, id, { live })") && main.includes("settings.uiMode"), 'main áp theo chế độ HIỆN TẠI và ngữ cảnh ĐANG DIỄN');
  assert.ok(/r\.preset\.led === true && mode === 'FULL'/.test(main) && main.includes("broadcast('led-drawer', true)"), 'chỉ ở FULL mới bảo mở Bàn LED');
  assert.ok(main.includes("resetUiLayout: mode => { const r = LAYOUT.reset(settings.uiLayout, mode, { live: showGuard().state().live === true });"), 'resetUiLayout cũng tôn trọng ĐANG DIỄN');
  for (const k of ['uiLayoutInfo', 'applyUiLayoutPreset', 'setUiLayoutLock', 'resetUiLayout']) assert.ok(st.includes("call('" + k + "'"), 'settings.js gọi ' + k);
  assert.ok(st.includes("id: 'layPane'") && st.includes("'lay-preset-'") && st.includes("id: 'lay-lock'") && st.includes("id: 'lay-reset'"), 'khối Bố cục & kích thước ở Cài đặt → Giao diện');
  assert.ok(sh.indexOf('<script src="layout.js">') > 0 && sh.indexOf('<script src="layout.js">') < sh.indexOf('<script src="settings.js">'), 'settings.html nạp layout.js trước settings.js');
  assert.ok(read('main/settingsreset.js').includes("'uiLayout'"), 'Về mặc định không đụng bố cục (KEPT)');
  for (const f of ['main/project.js', 'main/projectpack.js', 'main/projectio.js']) assert.ok(!read(f).includes('uiLayout'), f + ' không chứa uiLayout (R2: gắn với máy)');
}
console.log('layout-preset-test: OK');

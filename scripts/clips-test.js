'use strict';
// GĐ14.1 — lưới clip 12 ô × 8 tab (phần lưu trữ, không cần Electron): tab mặc định, giới hạn, tên trùng, đường dẫn, thiếu file, dữ liệu hỏng, thêm/sửa/xoá/hoán đổi.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Clips, srcFromPath, sanitizeClip, MAX_TABS, SLOTS, TAB_COLORS, RATE_MIN, RATE_MAX } = require('../main/clips');

assert.equal(MAX_TABS, 8); assert.equal(SLOTS, 12);
const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, raw: m }; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clips-'));
const mk = n => { const p = path.join(dir, n); fs.writeFileSync(p, 'x'); return p; };
const vid = mk('nen_hoa_tim.mp4'), vid2 = mk('b.webm'), img = mk('anh.png'), mp3 = mk('nhac.mp3'), txt = mk('ghi_chu.txt');

// ---- 3 tab mặc định, đủ 12 ô trống, id ổn định giữa các lần đọc
const store = mem();
const cl = new Clips(store);
let L = cl.list();
assert.equal(L.tabs.length, 3, '3 tab mặc định'); assert.deepEqual(L.max, { tabs: 8, slots: 12 });
assert.deepEqual(L.tabs.map(t => t.name), ['Tab 1', 'Tab 2', 'Tab 3']);
for (const t of L.tabs) { assert.equal(t.slots.length, 12); assert.ok(t.slots.every(s => s === null)); assert.equal(t.count, 0); assert.ok(/^#[0-9a-f]{6}$/.test(t.color)); }
assert.equal(new Set(L.tabs.map(t => t.color)).size, 3, 'mỗi tab một màu');
assert.deepEqual(cl.list().tabs.map(t => t.id), L.tabs.map(t => t.id), 'id tab không đổi giữa các lần đọc (đã lưu ngay)');
assert.ok(store.raw.clips && store.raw.clips.tabs.length === 3, 'đã lưu vào store');
const [T1, T2, T3] = L.tabs.map(t => t.id);

// ---- đặt clip: 4 loại, kiểm tra nội dung
let r = cl.clipSet(T1, 0, { type: 'local', file: vid });
assert.equal(r.reason, null); assert.equal(r.index, 0);
assert.equal(r.clip.name, 'nen hoa tim', 'tên lấy từ file, gạch dưới thành khoảng trắng'); assert.equal(r.clip.loop, true); assert.equal(r.clip.audio, false); assert.equal(r.clip.rate, 1);
assert.equal(r.clip.missing, false); assert.ok(/^k[A-Za-z0-9_-]{4,14}$/.test(r.clip.id));
const kVid = r.clip.id;
assert.equal(cl.clipSet(T1, 1, { type: 'image', file: img }).clip.type, 'image');
assert.equal(cl.clipSet(T1, 2, { type: 'fx', fxId: 'sao_roi' }).clip.name, 'Nền LED');
assert.equal(cl.clipSet(T1, 3, { type: 'tpl', tplId: 'tpl-cuoi1' }).clip.name, 'Template');
assert.equal(cl.clipSet(T1, 4, { type: 'local', file: img }).reason, 'INVALID', 'local phải là video, không phải hình');
assert.equal(cl.clipSet(T1, 4, { type: 'image', file: vid }).reason, 'INVALID', 'image phải là hình, không phải video');
assert.equal(cl.clipSet(T1, 4, { type: 'local', file: mp3 }).reason, 'INVALID', 'nhạc không phải clip LED');
assert.equal(cl.clipSet(T1, 4, { type: 'local', file: txt }).reason, 'INVALID', 'sai định dạng');
assert.equal(cl.clipSet(T1, 4, { type: 'local', file: 'rel/x.mp4' }).reason, 'INVALID', 'đường dẫn tương đối');
assert.equal(cl.clipSet(T1, 4, { type: 'local' }).reason, 'INVALID');
assert.equal(cl.clipSet(T1, 4, { type: 'fx', fxId: '../etc' }).reason, 'INVALID', 'id hiệu ứng lạ');
assert.equal(cl.clipSet(T1, 4, { type: 'fx', fxId: '' }).reason, 'INVALID');
assert.equal(cl.clipSet(T1, 4, { type: 'sfx', sfxId: 'sAbc12345' }).reason, 'INVALID', 'loại lạ');
assert.equal(cl.clipSet(T1, 4, null).reason, 'INVALID'); assert.equal(cl.clipSet(T1, 4, 'x').reason, 'INVALID');
assert.equal(cl.clipSet(T1, 12, { type: 'local', file: vid }).reason, 'BAD_SLOT'); assert.equal(cl.clipSet(T1, -1, { type: 'local', file: vid }).reason, 'BAD_SLOT');
assert.equal(cl.clipSet(T1, 1.5, { type: 'local', file: vid }).reason, 'BAD_SLOT'); assert.equal(cl.clipSet(T1, 'a', { type: 'local', file: vid }).reason, 'BAD_SLOT');
assert.equal(cl.clipSet('tkhongco', 0, { type: 'local', file: vid }).reason, 'NO_TAB');
assert.equal(cl.getTab(T1).count, 4, 'ô hỏng không làm đổi lưới');
// id không nhận từ ngoài
const forged = cl.clipSet(T2, 0, { type: 'local', file: vid, id: 'kGIAMAO12' }).clip;
assert.notEqual(forged.id, 'kGIAMAO12', 'id luôn do app tạo');
// tên/loop/audio/rate ép về hợp lệ
let z = cl.clipSet(T2, 1, { type: 'local', file: vid, name: '  Nền   đẹp  ', loop: false, audio: true, rate: 99 }).clip;
assert.equal(z.name, 'Nền đẹp'); assert.equal(z.loop, false); assert.equal(z.audio, true); assert.equal(z.rate, RATE_MAX);
assert.equal(cl.clipSet(T2, 2, { type: 'local', file: vid, rate: 0 }).clip.rate, RATE_MIN);
assert.equal(cl.clipSet(T2, 3, { type: 'local', file: vid, rate: 'abc' }).clip.rate, 1, 'rate hỏng về 1');
assert.equal(cl.clipSet(T2, 4, { type: 'local', file: vid, loop: 'false', audio: 'yes' }).clip.audio, false, 'chỉ true thật mới bật tiếng');
assert.equal(cl.clipSet(T2, 5, { type: 'local', file: vid, name: 'a'.repeat(99) }).clip.name.length, 40);

// ---- đặt đè ô có sẵn: thay clip, id mới
const kOld = cl.getTab(T2).slots[0].id;
const rep = cl.clipSet(T2, 0, { type: 'local', file: vid2 });
assert.notEqual(rep.clip.id, kOld); assert.equal(cl.getTab(T2).count, 6);
assert.equal(cl.find(kOld), null, 'clip bị thay không còn');

// ---- tìm clip theo id
let f = cl.find(kVid); assert.equal(f.tabId, T1); assert.equal(f.index, 0); assert.equal(f.clip.file, vid);
assert.equal(cl.find('kkhongco1'), null);
assert.equal(cl.firstEmpty(T1), 4); assert.equal(cl.firstEmpty('tkhongco'), -1);

// ---- sửa clip (menu ⋯): tên, loop, audio, rate; không đổi file/loại
let u = cl.clipUpdate(T1, 0, { name: ' Đổi  tên ', loop: false, audio: true, rate: 1.5, file: img, type: 'image' });
assert.equal(u.reason, null); assert.equal(u.clip.name, 'Đổi tên'); assert.equal(u.clip.loop, false); assert.equal(u.clip.audio, true); assert.equal(u.clip.rate, 1.5);
assert.equal(u.clip.file, vid, 'không đổi file qua clipUpdate'); assert.equal(u.clip.type, 'local'); assert.equal(u.clip.id, kVid, 'id giữ nguyên');
assert.equal(cl.clipUpdate(T1, 0, { name: '   ' }).clip.name, 'Đổi tên', 'tên rỗng thì giữ tên cũ');
assert.equal(cl.clipUpdate(T1, 0, {}).clip.rate, 1.5); assert.equal(cl.clipUpdate(T1, 0, null).reason, null);
assert.equal(cl.clipUpdate(T1, 11, { name: 'x' }).reason, 'EMPTY'); assert.equal(cl.clipUpdate(T1, 99, {}).reason, 'BAD_SLOT'); assert.equal(cl.clipUpdate('tkhongco', 0, {}).reason, 'NO_TAB');

// ---- thiếu file: không lỗi lúc đọc, chỉ cờ missing
const gone = mk('se_mat.mp4'); cl.clipSet(T3, 0, { type: 'local', file: gone }); fs.unlinkSync(gone);
let t3 = cl.getTab(T3); assert.equal(t3.slots[0].missing, true); assert.equal(t3.missingCount, 1); assert.equal(t3.count, 1);
assert.equal(cl.getTab(T1).slots[2].missing, true, 'fx có id lạ (hiệu ứng không còn trong app) -> "Bị mất" (19.4)');
{ const w = cl.clipSet(T1, 5, { type: 'fx', fxId: 'wave' }).clip; assert.equal(w.name, 'Sóng màu', 'fx thật: tên lấy từ fx-gen'); assert.deepEqual(w.params, { color: '#18a0ff', speed: 1 }); assert.equal(cl.getTab(T1).slots[5].missing, false, 'fx thật không có file vẫn không "mất"'); cl.clipClear(T1, 5); }
assert.equal(cl.find(t3.slots[0].id).clip.missing, true);

// ---- xoá clip
assert.deepEqual(cl.clipClear(T3, 0), { ok: true, reason: null }); assert.equal(cl.getTab(T3).slots[0], null);
assert.equal(cl.clipClear(T3, 0).reason, 'EMPTY'); assert.equal(cl.clipClear(T3, 12).reason, 'BAD_SLOT'); assert.equal(cl.clipClear('tkhongco', 0).reason, 'NO_TAB');

// ---- kéo (chuyển / hoán đổi) cùng tab và khác tab
const a0 = cl.getTab(T1).slots[0].id, a1 = cl.getTab(T1).slots[1].id;
assert.deepEqual(cl.clipMove(T1, 0, T1, 7), { ok: true, reason: null }, 'chuyển vào ô trống');
assert.equal(cl.getTab(T1).slots[0], null); assert.equal(cl.getTab(T1).slots[7].id, a0);
cl.clipMove(T1, 7, T1, 1); assert.equal(cl.getTab(T1).slots[1].id, a0, 'hoán đổi khi ô đích có clip'); assert.equal(cl.getTab(T1).slots[7].id, a1);
assert.equal(cl.clipMove(T1, 1, T1, 1).ok, true, 'thả lại chỗ cũ: không đổi gì'); assert.equal(cl.getTab(T1).slots[1].id, a0);
const n1 = cl.getTab(T1).count, n2 = cl.getTab(T2).count;
cl.clipMove(T1, 1, T2, 11); assert.equal(cl.getTab(T2).slots[11].id, a0, 'sang tab khác'); assert.equal(cl.getTab(T1).count, n1 - 1); assert.equal(cl.getTab(T2).count, n2 + 1);
cl.clipMove(T2, 11, T1, 7); assert.equal(cl.getTab(T1).slots[7].id, a0); assert.equal(cl.getTab(T2).slots[11].id, a1, 'hoán đổi khác tab');
assert.equal(cl.getTab(T1).count, n1 - 1); assert.equal(cl.getTab(T2).count, n2 + 1, 'hoán đổi không làm đổi số clip mỗi tab');
assert.equal(cl.clipMove(T1, 6, T1, 0).reason, 'EMPTY', 'nguồn trống'); assert.equal(cl.clipMove(T1, 0, T1, 12).reason, 'BAD_SLOT'); assert.equal(cl.clipMove(T1, 0, 'tkhongco', 0).reason, 'NO_TAB');

// ---- tab: thêm, trùng tên, đổi tên, màu, thứ tự, xoá, giới hạn 8
let ta = cl.tabAdd('', '#123abc'); assert.equal(ta.reason, null); assert.equal(ta.tab.name, 'Tab 4', 'tên tự đặt: số nhỏ nhất chưa dùng'); assert.equal(ta.tab.color, '#123abc'); assert.equal(ta.tab.slots.length, 12);
assert.equal(cl.tabAdd('  tab   4 ').reason, 'DUP_NAME', 'trùng tên, không phân biệt hoa thường/khoảng trắng thừa');
assert.equal(cl.tabAdd('TAB 1').reason, 'DUP_NAME');
const T4 = ta.tab.id;
assert.equal(cl.tabRename(T4, 'Tiệc Cưới').tab.name, 'Tiệc Cưới');
assert.equal(cl.tabRename(T4, 'tab 2').reason, 'DUP_NAME', 'đổi sang tên tab khác đang có');
assert.equal(cl.tabRename(T4, 'TIỆC CƯỚI').reason, null, 'đổi hoa/thường tên của chính nó thì được');
assert.equal(cl.tabRename(T4, '   ').tab.name, 'TIỆC CƯỚI', 'tên rỗng giữ tên cũ');
assert.equal(cl.tabRename('tkhongco', 'x').reason, 'NO_TAB');
assert.equal(cl.tabUpdate(T4, { color: 'đỏ' }).tab.color, '#123abc', 'màu hỏng bị bỏ qua'); assert.equal(cl.tabUpdate(T4, { color: '#ABCDEF' }).tab.color, '#abcdef');
assert.equal(cl.tabAdd('a'.repeat(99)).tab.name.length, 20, 'tên tab tối đa 20 ký tự');
while (cl.list().tabs.length < 8) assert.equal(cl.tabAdd().reason, null);
assert.equal(cl.list().tabs.length, 8); assert.equal(cl.tabAdd('Tab thừa').reason, 'FULL', 'tối đa 8 tab');
assert.equal(new Set(cl.list().tabs.map(t => t.name.toLowerCase())).size, 8, 'không tab nào trùng tên');
assert.ok(cl.tabMove(T4, 0)); assert.equal(cl.list().tabs[0].id, T4); assert.equal(cl.tabMove('tkhongco', 0), false);
assert.ok(cl.tabMove(T4, 99)); assert.equal(cl.list().tabs[7].id, T4, 'vị trí quá lớn thì về cuối');
// xoá tab kèm clip; clip của tab đó biến mất
const kIn = cl.getTab(T2).slots[11].id;
assert.deepEqual(cl.tabRemove(T2), { ok: true, reason: null }); assert.equal(cl.getTab(T2), null); assert.equal(cl.find(kIn), null);
assert.equal(cl.tabRemove(T2).reason, 'NO_TAB');
while (cl.list().tabs.length > 1) assert.equal(cl.tabRemove(cl.list().tabs[0].id).ok, true);
assert.deepEqual(cl.tabRemove(cl.list().tabs[0].id), { ok: false, reason: 'LAST' }, 'luôn còn ít nhất 1 tab');

// ---- dữ liệu hỏng trong store: không sập, tự sửa
const bad = mem();
const ok1 = { id: 'kAAAAA11', type: 'fx', fxId: 'f1' };
bad.set('clips', { tabs: [
  null, 5, 'x', { id: 'sai id', slots: [] },
  { id: 'tAAAA111', name: 'Trùng', color: 'xxx', slots: [ok1, ok1, { id: 'kBBBBB22', type: 'local', file: 'rel.mp4' }, { id: 'kCCCCC33', type: 'local', file: vid, rate: 99 }, 'rác', null, ...new Array(30).fill(null)] },
  { id: 'tAAAA111', name: 'Trùng id', slots: [] },
  { id: 'tBBBB222', name: 'trùng', slots: 'không phải mảng' },
  { id: 'tCCCC333', name: '', slots: [{ id: 'kAAAAA11', type: 'fx', fxId: 'f1' }] },   // clip trùng id ở tab khác
  ...Array.from({ length: 10 }, (_, i) => ({ id: 'tX' + String(i).padStart(7, '0'), name: 'X' + i, slots: [] }))
] });
const cb = new Clips(bad);
let LB = cb.list();
assert.equal(LB.tabs.length, 8, 'cắt còn 8 tab'); assert.equal(LB.tabs[0].id, 'tAAAA111');
assert.equal(LB.tabs[0].color, TAB_COLORS[0], 'màu hỏng về màu mặc định theo vị trí');
assert.equal(LB.tabs[0].slots.length, 12, 'ô thừa bị cắt, đủ 12');
assert.equal(LB.tabs[0].slots[0].id, 'kAAAAA11'); assert.equal(LB.tabs[0].slots[1], null, 'clip trùng id bị bỏ');
assert.equal(LB.tabs[0].slots[2], null, 'clip đường dẫn tương đối bị bỏ'); assert.equal(LB.tabs[0].slots[3].rate, RATE_MAX); assert.equal(LB.tabs[0].slots[4], null);
assert.equal(LB.tabs[1].id, 'tBBBB222'); assert.equal(LB.tabs[1].name, 'trùng 2', 'tên trùng tự thêm số'); assert.ok(LB.tabs[1].slots.every(s => s === null));
assert.equal(LB.tabs[2].name, 'Tab 3', 'tên rỗng đặt theo vị trí'); assert.equal(LB.tabs[2].slots[0], null, 'clip trùng id với tab trước bị bỏ');
assert.equal(new Set(LB.tabs.map(t => t.name.toLowerCase())).size, 8);
for (const bogus of [undefined, null, 5, 'x', [], { tabs: 'x' }, { tabs: [] }, { tabs: [null] }]) { const s = mem(); if (bogus !== undefined) s.set('clips', bogus); assert.equal(new Clips(s).list().tabs.length, 3, 'dữ liệu hỏng hết thì về 3 tab mặc định'); }
assert.equal(sanitizeClip({ id: 'x' }), null); assert.equal(sanitizeClip(null), null);

// ---- 14.3: thả/chọn nhiều file (clipFill): file đầu vào ô chỉ định, các file sau vào ô trống kế tiếp
{
  const c2 = new Clips(mem()), [A, B] = c2.list().tabs.map(t => t.id);
  assert.deepEqual(srcFromPath(vid), { type: 'local', file: vid }); assert.deepEqual(srcFromPath(img), { type: 'image', file: img });
  assert.equal(srcFromPath(mp3), null); assert.equal(srcFromPath('rel.mp4'), null); assert.equal(srcFromPath(null), null);
  let fr = c2.clipFill(A, 2, [vid, img, txt, vid2, 'rel.png']);
  assert.equal(fr.reason, null); assert.deepEqual(fr.added.map(x => x.index), [2, 3, 4], 'ô 2 rồi 3, 4'); assert.equal(fr.skipped, 2, 'txt và đường dẫn tương đối bị bỏ'); assert.equal(fr.full, 0);
  assert.equal(c2.getTab(A).slots[3].type, 'image'); assert.equal(c2.getTab(A).count, 3);
  // ô đầu đã có clip thì bị thay; các file sau bỏ qua ô đã có, nhảy sang ô trống
  fr = c2.clipFill(A, 3, [vid, vid2]);
  assert.deepEqual(fr.added.map(x => x.index), [3, 5], 'thay ô 3, ô 4 đã có nên sang ô 5'); assert.equal(c2.getTab(A).count, 4);
  // vòng lại đầu tab
  fr = c2.clipFill(B, 10, [vid, vid, vid, vid]); assert.deepEqual(fr.added.map(x => x.index), [10, 11, 0, 1], 'hết cuối tab thì vòng về ô 0');
  // hết chỗ: phần còn lại bị bỏ
  for (let i = 0; i < 12; i++) if (!c2.getTab(B).slots[i]) c2.clipSet(B, i, { type: 'local', file: vid });
  fr = c2.clipFill(B, 0, [vid2, vid2, vid2]); assert.equal(fr.added.length, 1, 'chỉ thay được ô đầu'); assert.equal(fr.full, 2);
  assert.equal(c2.clipFill(B, 0, [txt]).added.length, 0); assert.equal(c2.clipFill(B, 0, []).added.length, 0); assert.equal(c2.clipFill(B, 0, 'x').added.length, 0);
  assert.equal(c2.clipFill('tkhongco', 0, [vid]).reason, 'NO_TAB'); assert.equal(c2.clipFill(B, 12, [vid]).reason, 'BAD_SLOT');
  assert.equal(c2.clipFill(A, 0, new Array(50).fill(vid)).added.length <= 12, true, 'tối đa 12 file mỗi lần');
}

// ---- lưu rồi đọc lại bằng đối tượng mới: giữ nguyên
const again = new Clips(store).list();
assert.equal(again.tabs.length, 1); assert.equal(again.tabs[0].id, cl.list().tabs[0].id);

console.log('14.1 clips (3 tab mặc định, 8 tab × 12 ô, đường dẫn/loại, thiếu file, kéo/hoán đổi, tên trùng, dữ liệu hỏng): đạt');

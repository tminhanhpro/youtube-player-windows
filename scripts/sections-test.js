'use strict';
// UX.2c — «đoạn» của buổi tiệc (logic thuần): chuẩn hoá cấu hình, thao tác thêm/đổi tên/xoá/gợi ý, đoạn hiệu lực có thừa hưởng, đoạn đang chạy,
// bộ bài cũ KHÔNG có đoạn vẫn mở như cũ (R2), lá bài lưu/đọc `section`, nối vào main/store/settingsreset (không đi theo Dự án, không bị Về mặc định đụng, không có trên remote).
const assert = require('assert'), fs = require('fs'), path = require('path');
const S = require('../renderer/sections'), { Decks, sanitizeCard, sanitizeDeck } = require('../main/decks');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };

// 1) mặc định + chuẩn hoá (R4: giá trị lạ -> an toàn, không ném lỗi)
const D = S.defaults();
assert.equal(D.on, true); assert.deepEqual(D.sections.map(s => s.name), ['Đón khách', 'Khai tiệc', 'Phát biểu', 'Nghi lễ', 'Cắt bánh', 'Tiệc / Karaoke', 'Kết thúc']);
for (const bad of [undefined, null, 5, 'x', [], {}, { sections: 'no' }, { sections: null }, { sections: [] }, { sections: [null, 3, {}, { id: '!!', name: 'x' }] }]) assert.deepEqual(S.normalize(bad), D, 'lạ -> mặc định: ' + JSON.stringify(bad));
assert.deepEqual(S.normalize({ on: false }).on, false); assert.equal(S.normalize({ on: 'false' }).on, true, 'chỉ đúng boolean mới nhận');
const custom = S.normalize({ on: true, sections: [{ id: 'cat-banh', name: '  Cắt   bánh  kem  ', hints: ['ftb', 'ftb', 'Bad Id', 5, 'cheer'] }, { id: 'cat-banh', name: 'trùng' }, { id: 'x1', name: '' }, { id: 'abc', name: 'A'.repeat(40), hints: 'no' }, { id: 'don-khach' }] });
assert.deepEqual(custom.sections.map(s => s.id), ['cat-banh', 'abc', 'don-khach'], 'bỏ trùng id, bỏ đoạn không tên (đoạn mẫu thiếu tên lấy tên mẫu)');
assert.equal(custom.sections[0].name, 'Cắt bánh kem', 'gọn khoảng trắng'); assert.deepEqual(custom.sections[0].hints, ['ftb', 'cheer'], 'bỏ trùng / id lạ');
assert.equal(custom.sections[1].name.length, 24, 'tên tối đa 24 ký tự'); assert.deepEqual(custom.sections[1].hints, []);
assert.deepEqual(custom.sections[2].hints, S.DEFAULT_SECTIONS[0].hints, 'đoạn mẫu thiếu `hints` lấy gợi ý mẫu');
const many = S.normalize({ sections: Array.from({ length: 30 }, (_, i) => ({ id: 's' + i, name: 'Đoạn ' + i, hints: Array.from({ length: 20 }, (_, j) => 'c' + j) })) });
assert.equal(many.sections.length, S.MAX_SECTIONS); assert.equal(many.sections[0].hints.length, S.MAX_HINTS);
assert.equal(S.cleanId('cat-banh'), 'cat-banh'); for (const bad of ['', 'A', '-x', 'a b', 'a/b', 'x'.repeat(25), 5, null, undefined, {}]) assert.equal(S.cleanId(bad), '', 'id lạ: ' + String(bad));

// 2) thao tác (không sửa bản cũ)
let c = S.defaults(); const snap = JSON.stringify(c);
const a = S.addSection(c, ' Tiệc trà '); assert.ok(a.id && S.cleanId(a.id) === a.id); assert.equal(S.nameOf(a.cfg, a.id), 'Tiệc trà'); assert.equal(JSON.stringify(c), snap, 'không sửa bản cũ');
assert.equal(S.addSection(c, '   ').id, null, 'tên rỗng'); let full = c; for (let i = 0; i < 10; i++) full = S.addSection(full, 'n' + i).cfg; assert.equal(full.sections.length, S.MAX_SECTIONS); assert.equal(S.addSection(full, 'thừa').id, null, 'đủ đoạn');
assert.equal(S.nameOf(S.renameSection(c, 'cat-banh', 'Thổi nến'), 'cat-banh'), 'Thổi nến'); assert.deepEqual(S.renameSection(c, 'cat-banh', '  '), c, 'tên rỗng = không đổi'); assert.deepEqual(S.renameSection(c, 'khong-co', 'x'), c);
assert.equal(S.removeSection(c, 'cat-banh').sections.length, 6); let one = c; for (const s of c.sections.slice(1)) one = S.removeSection(one, s.id); assert.equal(one.sections.length, 1); assert.equal(S.removeSection(one, one.sections[0].id).sections.length, 1, 'luôn còn ít nhất 1 đoạn');
assert.deepEqual(S.setHints(c, 'cat-banh', ['mc', 'mc', 'zz zz']).sections[4].hints, ['mc']); assert.deepEqual(S.setHints(c, 'khong-co', ['mc']), c);
assert.equal(S.setOn(c, false).on, false); assert.equal(S.setOn(c, 'x').on, true, 'không phải boolean = không đổi');
const rs = S.resetSections(S.setHints(S.setOn(c, false), 'cat-banh', [])); assert.equal(rs.on, false, 'khôi phục mẫu giữ công tắc'); assert.deepEqual(rs.sections, D.sections);

// 3) đoạn hiệu lực (thừa hưởng) + dàn ý + đoạn đang chạy
const card = (id, section) => ({ id, type: 'banner', label: id, ...(section ? { section } : {}) });
const deck = { id: 'dX', cards: [card('c1'), card('c2', 'don-khach'), card('c3'), card('c4', 'phat-bieu'), card('c5', 'da-xoa'), card('c6', 'cat-banh'), card('c7')] };
assert.deepEqual(S.effective(deck, D), { c1: null, c2: 'don-khach', c3: 'don-khach', c4: 'phat-bieu', c5: null, c6: 'cat-banh', c7: 'cat-banh' }, 'lá trước mọi dấu = không đoạn; id đã xoá = không đoạn (không thừa hưởng tiếp)');
assert.deepEqual(S.outline(deck, D).map(o => [o.id, o.count, o.first]), [['don-khach', 2, 'c2'], ['phat-bieu', 1, 'c4'], ['cat-banh', 2, 'c6']]);
assert.deepEqual(S.effective(null, D), {}); assert.deepEqual(S.effective({ cards: 'no' }, D), {}); assert.deepEqual(S.outline(undefined, D), []);
assert.deepEqual(S.pick(deck, { last: 'c3', next: 'c4' }, D), { id: 'don-khach', name: 'Đón khách', source: 'current' }, 'ưu tiên lá đang chạy');
assert.deepEqual(S.pick(deck, { last: null, next: 'c4' }, D), { id: 'phat-bieu', name: 'Phát biểu', source: 'next' }, 'chưa chạy lá nào: theo lá kế');
assert.deepEqual(S.pick(deck, { last: 'c1', next: 'c2' }, D), { id: 'don-khach', name: 'Đón khách', source: 'next' }, 'lá đang chạy chưa có đoạn: rơi về lá kế');
assert.equal(S.pick(deck, { last: 'c1', next: 'c1' }, D), null); assert.equal(S.pick(deck, {}, D), null); assert.equal(S.pick(null, { last: 'c3' }, D), null);
assert.deepEqual(S.pick(deck, { last: 'c3' }, D, 'nghi-le'), { id: 'nghi-le', name: 'Nghi lễ', source: 'override' }, 'chọn tay thắng');
assert.equal(S.pick(deck, { last: 'c3' }, D, 'khong-co').source, 'current', 'chọn tay trỏ tới đoạn không còn = bỏ qua');

// 4) lá bài lưu/đọc `section` (R2: trường tuỳ chọn)
const base = { id: 'cAAAAA', type: 'banner', label: 'A', banner: { text: 'Chào' } };
assert.equal('section' in sanitizeCard(base), false, 'lá bài cũ không có đoạn');
assert.equal(sanitizeCard({ ...base, section: 'cat-banh' }).section, 'cat-banh'); assert.equal('section' in sanitizeCard({ ...base, section: 'Bad Id!' }), false); assert.equal('section' in sanitizeCard({ ...base, section: 5 }), false);
assert.equal(sanitizeDeck({ id: 'dAAAAA', name: 'x', cards: [{ ...base, section: 'khai-tiec' }] }).cards[0].section, 'khai-tiec');
const store = mem(), decks = new Decks(store, { sfxHas: () => true }), id = decks.create('Tiệc').deck.id;
const cA = decks.addCard(id, { type: 'banner', label: 'Mở màn', banner: { text: 'Mở màn' } }).card, cB = decks.addCard(id, { type: 'empty', label: 'Trống' }).card;
assert.equal(cA.section, undefined);
assert.equal(decks.updateCard(id, cA.id, { section: 'khai-tiec' }).section, 'khai-tiec'); assert.equal(decks.get(id).cards[0].section, 'khai-tiec', 'lưu thật');
assert.equal(decks.updateCard(id, cA.id, { label: 'Mở màn 2' }).section, 'khai-tiec', 'sửa tên không mất đoạn');
assert.equal(decks.updateCard(id, cA.id, { section: 'Bad!' }).section, undefined, 'giá trị lạ = bỏ đánh dấu');
decks.updateCard(id, cA.id, { section: 'cat-banh' }); assert.equal(decks.updateCard(id, cA.id, { section: '' }).section, undefined, 'rỗng = bỏ đánh dấu');
decks.updateCard(id, cB.id, { section: 'cat-banh' }); const asg = decks.assignCard(id, cB.id, { type: 'banner', banner: { text: 'Bánh kem' } }); assert.equal(asg.section, 'cat-banh', 'gán nội dung mới vẫn giữ đoạn');
const reopened = new Decks(store, { sfxHas: () => true }); assert.equal(reopened.get(id).cards[1].section, 'cat-banh', 'mở lại vẫn còn');
// bộ bài cũ (không có `section`) mở như cũ
const oldStore = mem(); oldStore.set('decks', [{ id: 'dOLDOLD', name: 'Cũ', icon: '🎬', cards: [{ id: 'cOLD001', type: 'banner', label: 'X', icon: '', banner: { text: 'X' } }] }]);
const old = new Decks(oldStore, { sfxHas: () => true }).list(); assert.equal(old.length, 1); assert.equal(old[0].cards.length, 1); assert.equal(old[0].cards[0].section, undefined);

// dấu đoạn đi theo file Dự án (đi qua đúng lớp làm sạch của Decks): giữ dấu hợp lệ, bỏ dấu lạ
{
  const P2 = require('../main/project'), out = P2.sanitizeAll({ decks: [{ id: 'dPROJ01', name: 'P', cards: [{ id: 'cP00001', type: 'banner', label: 'A', banner: { text: 'A' }, section: 'khai-tiec' }, { id: 'cP00002', type: 'banner', label: 'B', banner: { text: 'B' }, section: 'Bad Id!' }] }] });
  assert.equal(out.decks[0].cards[0].section, 'khai-tiec'); assert.equal('section' in out.decks[0].cards[1], false);
}
// 5) cấu hình là của MÁY: có getter/setter ở Settings, KHÔNG đi theo Dự án, KHÔNG bị Về mặc định đụng, không có trên remote, chỉ có 3 lệnh ở main
const SR = require('../main/settingsreset'), P = require('../main/project'), { Settings } = require('../main/store');
assert.ok(SR.KEPT.includes('sectionsConf') && !SR.KEYS.includes('sectionsConf'), 'Về mặc định không đụng'); assert.ok(!P.KEYS.includes('sectionsConf'), 'không đi theo file Dự án');
assert.ok(Object.getOwnPropertyDescriptor(Settings.prototype, 'sectionsConf'), 'Settings có getter');
const st = new Settings(mem()); assert.deepEqual(st.sectionsConf, D, 'chưa lưu = mẫu'); st.sectionsConf = { on: false, sections: [{ id: 'a1', name: 'Một', hints: ['mc'] }] }; assert.deepEqual(st.sectionsConf, { on: false, sections: [{ id: 'a1', name: 'Một', hints: ['mc'] }] }); st.sectionsConf = 'rác'; assert.deepEqual(st.sectionsConf, D, 'rác -> mẫu');
const main = read('main/main.js'); for (const k of ['getSections', 'setSections', 'resetSections']) { assert.ok(new RegExp('\\b' + k + ': ').test(main), 'main.js có ' + k); assert.ok(!read('main/server.js').includes(k), 'remote không có ' + k); }
assert.ok(/broadcast\('sections-conf'/.test(main));
console.log('sections-test: OK');

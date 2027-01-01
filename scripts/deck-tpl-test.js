'use strict';
// GĐ16.10c — lá bài loại `tpl` trong Kịch bản (không cần Electron): Decks + Templates + deckrun + Mixer THẬT.
// Kiểm: lưu/đọc lá tpl (chỉ id mẫu), id lạ bị loại, cờ "Bị mất" theo kho mẫu, chạy lá (ok / mất / KARAOKE) với chữ điền theo Thông tin lễ LÚC CHẠY,
// "kế tiếp" bỏ qua lá tpl mất, nạp bộ vào hàng đợi bỏ qua lá tpl, nhân bản/gán lại, dữ liệu cũ không đổi, main.js nối đúng và không đụng nhạc (R11).
const assert = require('assert'), fs = require('fs'), path = require('path');
const { Decks, sanitizeCard, DEFAULT_ICONS } = require('../main/decks');
const { Templates } = require('../main/templates');
const { Mixer, tplClip } = require('../main/mixer');
const { runCard, runAndMark, runNext, queueDeck, makeEnv } = require('../main/deckrun');

const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const src = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');

const store = mem({ tplEvent: { chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', gio: '10:30', ngay: '2026-12-20' } });
const templates = new Templates(store);
const base = templates.get('tan-hon-vang');
const mine = templates.userSave({ id: base.id, name: 'Mẫu của Hoa', group: 'Của tôi', bg: base.bg, scenes: base.scenes }).template;
const dk = new Decks(mem(), { tplOk: id => !!templates.get(id) });
const D = dk.create('Tiệc cưới', '').deck.id;
assert.equal(DEFAULT_ICONS.tpl, '💍');

// ---- thêm lá tpl
let r = dk.addCard(D, { type: 'tpl', tplId: 'vuquy-do-hy', label: 'Mở màn Vu Quy' });
assert.equal(r.reason, null); assert.equal(r.card.type, 'tpl'); assert.equal(r.card.tplId, 'vuquy-do-hy'); assert.equal(r.card.icon, '💍'); assert.equal(r.card.missing, false); assert.equal(r.card.label, 'Mở màn Vu Quy');
assert.equal(dk.addCard(D, { type: 'tpl', tplId: mine.id }).card.label, 'Template', 'không đặt tên thì "Template"');
for (const bad of ['', 'a b', 'x'.repeat(41), '../etc', 'a/b', null, undefined, 123, {}]) assert.equal(dk.addCard(D, { type: 'tpl', tplId: bad }).reason, 'INVALID', 'id mẫu lạ bị loại: ' + JSON.stringify(bad));
const mix = sanitizeCard({ id: 'cAbc12345', type: 'tpl', tplId: 'vuquy-do-hy', file: 'C:\\x.mp4', clipId: 'kAbcd1234', mode: 'queue', tpl: { scenes: [] } });
assert.deepEqual(Object.keys(mix).sort(), ['icon', 'id', 'label', 'tplId', 'type'], 'lá tpl chỉ mang id mẫu: không file, không clipId, không kiểu phát, không chép nội dung mẫu');
const ghost = dk.addCard(D, { type: 'tpl', tplId: 'khong-co-mau', label: 'Mẫu ma' }).card;
assert.equal(ghost.missing, true, 'mẫu không tồn tại -> Bị mất');
assert.equal(dk.get(D).missingCount, 1);
const cardVq = dk.get(D).cards[0].id, cardMine = dk.get(D).cards[1].id;

// ---- chạy lá
let mode = 'FULL'; const sent = []; const mixer = new Mixer(c => sent.push(c), () => 1000);
const playTplSrc = src.slice(src.indexOf('function playTpl('), src.indexOf('function deckEnv()'));
assert.ok(/templates\.resolved\(tplId\)/.test(playTplSrc) && /uiMode === 'KARAOKE'/.test(playTplSrc) && /mixer\.take\(c, null\)/.test(playTplSrc), 'playTpl: tra mẫu theo id, từ chối ở KARAOKE, lên Bàn LED bằng kiểu FADE');
assert.ok(!/ctl\.|controller|broadcast\(/.test(playTplSrc), 'playTpl không đụng nhạc/hàng đợi (R11)');
const settings = { get uiMode() { return mode; } };
const tplAllowed = () => true;   // K15: cổng Free/Pro, bài này kiểm đường của bản Pro
const playTpl = eval('(function(){ ' + playTplSrc + '; return playTpl; })()');
const env = makeEnv({ ctl: {}, soundboard: { get: () => null }, banners: { show: () => true }, checkedLocal: () => null, playSfx: () => false, playTpl });
dk.setActive(D);
let res = runAndMark(dk, D, cardVq, env);
assert.deepEqual([res.ok, res.action, res.marked, res.msg], [true, 'tpl', true, 'Đã đưa mẫu lên LED: Mở màn Vu Quy']);
assert.deepEqual(sent.map(c => c.type), ['take']); assert.equal(sent[0].clip.kind, 'tpl');
assert.ok(JSON.stringify(sent[0].clip.tpl).includes('Thành Đạt'), 'chữ đã điền theo Thông tin lễ');
assert.ok(dk.getLive().played.includes(cardVq), 'lá tpl chạy được thì đánh dấu đã chạy');
// Thông tin lễ đổi giữa hai lần chạy -> lần sau ra chữ mới (điền LÚC CHẠY, không chụp lúc thêm lá)
templates.setEvent({ chuRe: 'Minh Khoa' }); sent.length = 0;
res = runCard(dk.get(D), cardVq, env); assert.equal(res.ok, true);
assert.ok(JSON.stringify(sent[0].clip.tpl).includes('Minh Khoa') && !JSON.stringify(sent[0].clip.tpl).includes('Thành Đạt'), 'chữ theo thông tin lễ lúc chạy');
// mẫu mất
sent.length = 0; res = runCard(dk.get(D), ghost.id, env);
assert.deepEqual([res.ok, res.reason], [false, 'MISSING']); assert.ok(res.msg.includes('Mẫu ma')); assert.deepEqual(sent, [], 'mẫu mất thì không phát lệnh lên LED');
// KARAOKE
mode = 'KARAOKE'; res = runAndMark(dk, D, cardMine, env);
assert.deepEqual([res.ok, res.reason, res.marked], [false, 'NOMODE', false]); assert.ok(res.msg.includes('FULL'), 'báo cần đổi sang FULL'); assert.deepEqual(sent, [], 'KARAOKE: không phát lệnh');
assert.equal(dk.getLive().played.includes(cardMine), false, 'KARAOKE từ chối thì KHÔNG đánh dấu (còn thử lại)');
mode = 'FULL';
assert.equal(runCard(dk.get(D), cardVq, { ...env, tpl: undefined }).reason, 'FAILED', 'env thiếu hàm tpl không làm sập');
assert.equal(runCard(dk.get(D), cardVq, { ...env, tpl() { throw new Error('boom'); } }).reason, 'FAILED', 'lỗi bất ngờ không làm sập');
assert.equal(makeEnv({ ctl: {}, soundboard: {}, banners: {}, checkedLocal: () => null, playSfx: () => false }).tpl('vuquy-do-hy'), 'missing', 'chưa nối Bàn LED thì coi là không có mẫu');

// ---- mẫu của tôi bị xoá -> lá thành Bị mất (không cần lưu lại bộ bài)
assert.equal(dk.get(D).cards[1].missing, false);
templates.userRemove(mine.id);
assert.equal(dk.get(D).cards[1].missing, true, 'xoá mẫu của tôi -> lá tpl thành Bị mất'); assert.equal(dk.get(D).cards[1].tplId, mine.id, 'lá bài vẫn giữ tplId (không tự xoá lá)');
assert.equal(dk.get(D).missingCount, 2);

// ---- "kế tiếp" bỏ qua lá tpl mất
dk.resetPlayed(D);
let n = runNext(dk, D, env); assert.equal(n.cardId, cardVq); assert.equal(n.ok, true);
n = runNext(dk, D, env); assert.equal(n.ok, false); assert.equal(n.reason, 'NOTHING', 'còn lại 2 lá tpl mất: bỏ qua hết'); assert.equal(n.skipped.length, 2);

// ---- nạp cả bộ vào hàng đợi: lá tpl bị bỏ qua (không phải nhạc)
const q = queueDeck(dk.get(D), { ...env, localOk: () => true, local: { queue: () => 1 }, yt: { queue: () => 1 } });
assert.equal(q.total, 0); assert.equal(q.skipped, 3); assert.equal(q.ok, false);

// ---- nhân bản, gán lại, đổi tên
const dup = dk.duplicate(D).deck; assert.equal(dup.cards[0].tplId, 'vuquy-do-hy'); assert.notEqual(dup.cards[0].id, cardVq);
const e = dk.addCard(D, { type: 'empty', label: 'Cắt bánh' }).card;
assert.equal(dk.assignCard(D, e.id, { type: 'tpl', tplId: 'tan-hon-vang' }).type, 'tpl'); assert.equal(dk.get(D).cards.at(-1).label, 'Cắt bánh', 'gán mẫu giữ tên ô');
assert.equal(dk.assignCard(D, e.id, { type: 'tpl', tplId: 'a b' }), null);
assert.equal(dk.updateCard(D, cardVq, { mode: 'queue' }).mode, undefined, 'lá tpl không nhận kiểu phát');
assert.equal(dk.updateCard(D, cardVq, { label: 'Đổi tên', icon: '✨' }).label, 'Đổi tên');
assert.equal(dk.assignCard(D, cardVq, { type: 'empty' }).type, 'empty', 'gán rỗng thì xoá nội dung tpl');

// ---- Decks không nối tplOk / tplOk lỗi
const plain = new Decks(mem()); const pd = plain.create('x').deck.id;
assert.equal(plain.addCard(pd, { type: 'tpl', tplId: 'vuquy-do-hy' }).card.missing, false, 'chưa nối kho mẫu: coi mẫu còn');
const boom = new Decks(mem(), { tplOk() { throw new Error('x'); } }); const bd = boom.create('x').deck.id;
assert.equal(boom.addCard(bd, { type: 'tpl', tplId: 'vuquy-do-hy' }).card.missing, true); assert.equal(boom.list().length, 1, 'kho mẫu lỗi: coi là mất, không sập danh sách');

// ---- dữ liệu cũ (không có lá tpl) đọc như cũ; lá lạ vẫn bị loại
const old = new Decks(mem({ decks: [{ id: 'dOld12345', name: 'Cũ', icon: '', cards: [{ id: 'cAAAA1', type: 'banner', banner: { text: 'Xin chào' } }, { id: 'cBBBB1', type: 'khac', x: 1 }, { id: 'cCCCC1', type: 'tpl', tplId: 'a b!' }] }] }));
assert.equal(old.list()[0].cards.length, 1, 'lá loại lạ và lá tpl id sai khuôn bị loại khi đọc');

// ---- main.js nối đúng
assert.ok(/new Decks\(store, \{[^}]*tplOk: id => !!templates\.get\(id\)/.test(src), 'Decks nhận tplOk');
assert.ok(/makeEnv\(\{[^}]*playTpl/.test(src), 'deckEnv truyền playTpl');
assert.ok(/tplUserRemove: id => \{[^}]*clipsPush\(\)/.test(src), 'xoá mẫu thì đẩy lại danh sách bộ bài (clipsPush gọi decksPush)');
const cp = src.slice(src.indexOf('function clipsPush()'), src.indexOf('/** Xoá ảnh thu nhỏ'));
assert.ok(cp.includes('decksPush()'));
console.log('deck-tpl-test: OK');

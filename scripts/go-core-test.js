'use strict';
// UX.2b — nút GO (logic thuần, không cần Electron/Chromium): thứ tự lá, lùi / bỏ qua (Decks.stepBack / skipNext thật), khoảng nghỉ chống bấm đúp,
// hết bộ bài, bộ bài rỗng, và quy tắc phím Enter (chỉ FULL/SMIX, không khi đang gõ / đang ở nút / có hộp thoại).
const assert = require('assert');
const { Decks } = require('../main/decks');
const { runNext } = require('../main/deckrun');
const GO = require('../renderer/go');

const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const decks = new Decks(mem(), { sfxHas: () => true });
const banner = (label, text) => ({ type: 'banner', label, banner: { text: text || label } });
const mk = (name, cards) => { const id = decks.create(name).deck.id; for (const c of cards) decks.addCard(id, c); return id; };
const log = [];
const env = { sfx: () => 'ok', localOk: () => true, local: { now: () => 0, queue: () => 1 }, yt: { now: () => 0, queue: () => 1 }, banner: b => { log.push(b.text); return true; } };
const V = id => GO.view(decks.get(id), decks.getLive().deckId === id ? decks.getLive() : decks.liveOf(id));

// ---- 1) không chọn Kịch Bản / bộ rỗng / toàn ô trống
let v = GO.view(null, null);
assert.equal(v.status, 'none'); assert.equal(v.canGo, false); assert.equal(v.canBack, false); assert.equal(v.canSkip, false); assert.equal(v.current, null);
const E = mk('Rỗng', []);
v = V(E); assert.equal(v.status, 'empty'); assert.equal(v.label, 'KỊCH BẢN TRỐNG'); assert.equal(v.canGo, false);
const E2 = mk('Toàn ô trống', [{ type: 'empty', label: 'a' }, { type: 'empty', label: 'b' }]);
v = V(E2); assert.equal(v.status, 'empty', 'chỉ có ô trống = không có lá dùng được'); assert.equal(v.total, 0);
assert.equal(GO.view({ cards: 'xấu' }, {}).status, 'none', 'dữ liệu hỏng không ném lỗi');
assert.equal(GO.view(decks.get(E), undefined).status, 'empty', 'live thiếu vẫn an toàn');

// ---- 2) thứ tự lá: ready → running → end; lá đang chạy / lá kế
const A = mk('Buổi tiệc', [banner('Đón khách'), { type: 'empty', label: 'Trống' }, banner('Khai tiệc'), banner('Cắt bánh')]);
decks.setActive(A);
v = V(A);
assert.equal(v.status, 'ready'); assert.equal(v.label, 'GO'); assert.equal(v.canGo, true); assert.equal(v.current, null); assert.equal(v.next.label, 'Đón khách');
assert.equal(v.total, 3, 'ô trống không tính'); assert.equal(v.left, 3); assert.equal(v.canBack, false); assert.equal(v.canSkip, true);
let r = runNext(decks, A, env);
assert.equal(r.ok, true); assert.deepEqual(log, ['Đón khách']);
v = V(A); assert.equal(v.status, 'running'); assert.equal(v.current.label, 'Đón khách'); assert.equal(v.next.label, 'Khai tiệc', 'lướt qua ô trống'); assert.equal(v.left, 2); assert.equal(v.canBack, true);
runNext(decks, A, env); runNext(decks, A, env);
assert.deepEqual(log, ['Đón khách', 'Khai tiệc', 'Cắt bánh'], 'GO chạy đúng thứ tự');
v = V(A);
assert.equal(v.status, 'end'); assert.equal(v.label, 'HẾT KỊCH BẢN'); assert.equal(v.canGo, false, 'hết bộ bài: không chạy lại tự động'); assert.equal(v.next, null); assert.equal(v.current.label, 'Cắt bánh'); assert.equal(v.canSkip, false);
assert.equal(v.canBack, true, 'hết bộ vẫn lùi được một lá');

// ---- 3) lùi một lá: bỏ dấu lá vừa chạy, KHÔNG chạy gì; GO chạy lại đúng lá đó
const n0 = log.length;
const b = decks.stepBack(A);
assert.ok(b && b.undone && b.last); assert.equal(log.length, n0, 'lùi không phát gì');
v = V(A); assert.equal(v.status, 'running'); assert.equal(v.current.label, 'Khai tiệc'); assert.equal(v.next.label, 'Cắt bánh'); assert.equal(v.canGo, true);
runNext(decks, A, env); assert.equal(log[log.length - 1], 'Cắt bánh', 'sau khi lùi, GO chạy lại lá đã lùi');
// lùi hết về đầu
assert.ok(decks.stepBack(A)); assert.ok(decks.stepBack(A)); const last = decks.stepBack(A);
assert.equal(last.last, null, 'lùi tới lá đầu: không còn lá hiện tại');
v = V(A); assert.equal(v.status, 'ready'); assert.equal(v.canBack, false); assert.equal(decks.stepBack(A), null, 'hết đường lùi');
assert.equal(decks.stepBack('khong-co'), null);

// ---- 4) bỏ qua: đánh dấu đã qua mà KHÔNG chạy
decks.resetPlayed(A); const n1 = log.length;
const sk = decks.skipNext(A);
assert.equal(sk.label, 'Đón khách'); assert.equal(log.length, n1, 'bỏ qua không chạy lá');
v = V(A); assert.equal(v.current.label, 'Đón khách', 'vị trí hiện tại nhảy tới lá bị bỏ qua'); assert.equal(v.next.label, 'Khai tiệc'); assert.equal(v.left, 2);
decks.skipNext(A); decks.skipNext(A);
v = V(A); assert.equal(v.status, 'end'); assert.equal(decks.skipNext(A), null, 'hết lá thì không bỏ qua được nữa'); assert.equal(decks.skipNext('khong-co'), null);

// ---- 5) lá bị mất file không được GO chọn
const dkLost = new Decks(mem(), { sfxHas: id => id !== 'sGONE0001' });
const ML = dkLost.create('Có lá mất').deck.id; for (const c of [banner('Một'), { type: 'sfx', label: 'Hiệu ứng mất', sfxId: 'sGONE0001' }, banner('Ba')]) dkLost.addCard(ML, c);
dkLost.setActive(ML); runNext(dkLost, ML, env);
v = GO.view(dkLost.get(ML), dkLost.getLive()); assert.equal(v.next.label, 'Ba', 'GO lướt qua lá bị mất'); assert.equal(v.total, 2);

// ---- 6) khoảng nghỉ chống bấm đúp
let t = 1000; const gate = GO.createGate(400, () => t);
assert.equal(gate.tryGo(), true, 'lần đầu cho qua'); assert.equal(gate.tryGo(), false, 'bấm đúp ngay bị chặn');
t += 399; assert.equal(gate.tryGo(), false); assert.equal(gate.remaining(), 1);
t += 1; assert.equal(gate.tryGo(), true, 'đủ 400 ms thì cho qua');
t += 10; assert.equal(gate.tryGo(), false, 'chặn lại sau mỗi lần cho qua');
gate.setCooldown(0); assert.equal(gate.tryGo(), true); assert.equal(gate.tryGo(), true, 'nghỉ 0 = không chặn');
gate.setCooldown(99999); assert.equal(gate.cooldown(), GO.MAX_COOLDOWN, 'trần 2000 ms');
gate.setCooldown('abc'); assert.equal(gate.cooldown(), GO.DEFAULT_COOLDOWN, 'giá trị lạ về mặc định 400');
gate.setCooldown(-5); assert.equal(gate.cooldown(), 0);
assert.equal(GO.createGate().cooldown(), 400, 'mặc định 400 ms');
assert.equal(GO.clampCooldown(undefined), 400, 'thiếu giá trị = mặc định'); assert.equal(GO.clampCooldown('250'), 250, 'chuỗi số hợp lệ');

// ---- 7) phím Enter
const key = (o, tag) => Object.assign({ key: 'Enter', repeat: false, ctrlKey: false, altKey: false, metaKey: false, shiftKey: false, defaultPrevented: false, target: { tagName: tag || 'BODY', isContentEditable: false, getAttribute: () => null } }, o);
const ctx = { mode: 'FULL', dialogs: 0 };
assert.equal(GO.isGoKey(key(), ctx), true, 'Enter ở FULL = GO');
assert.equal(GO.isGoKey(key(), { mode: 'SMIX', dialogs: 0 }), true, 'Enter ở SMIX = GO');
assert.equal(GO.isGoKey(key(), { mode: 'KARAOKE', dialogs: 0 }), false, 'KARAOKE giữ nguyên (R15)');
assert.equal(GO.isGoKey(key(), { mode: 'FULL', dialogs: 1 }), false, 'đang có hộp thoại');
for (const tag of ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A']) assert.equal(GO.isGoKey(key({}, tag), ctx), false, 'đang ở ' + tag);
assert.equal(GO.isGoKey(key({ target: { tagName: 'DIV', isContentEditable: true, getAttribute: () => null } }), ctx), false, 'contentEditable');
assert.equal(GO.isGoKey(key({ target: { tagName: 'DIV', isContentEditable: false, getAttribute: () => 'menuitem' } }), ctx), false, 'role=menuitem');
for (const o of [{ repeat: true }, { ctrlKey: true }, { altKey: true }, { metaKey: true }, { shiftKey: true }, { defaultPrevented: true }, { key: ' ' }, { key: 'g' }]) assert.equal(GO.isGoKey(key(o), ctx), false, JSON.stringify(o));
assert.equal(GO.isGoKey(null, ctx), false); assert.equal(GO.isGoKey(key(), null), false);

console.log('go-core-test: OK');

'use strict';
// GĐ14.9 — lá bài loại `clip` trong Kịch bản (không cần Electron): Decks + Clips + deckrun THẬT, Bàn LED giả.
// Kiểm: lưu/đọc lá clip, id lạ bị loại, cờ "Bị mất" theo lưới clip, chạy lá (ok / mất / KARAOKE), "kế tiếp" bỏ qua lá clip hỏng,
// nạp cả bộ vào hàng đợi bỏ qua lá clip, nhân bản/gán lại, dữ liệu cũ (5 loại) không đổi.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { Decks, sanitizeCard, DEFAULT_ICONS } = require('../main/decks');
const { Clips } = require('../main/clips');
const { runCard, runAndMark, runNext, queueDeck, makeEnv } = require('../main/deckrun');

const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deckclip-'));
const mk = n => { const p = path.join(dir, n); fs.writeFileSync(p, 'x'); return p; };

const clips = new Clips(mem());
const tab = clips.list().tabs[0].id;
const fill = clips.clipFill(tab, 0, [mk('a.mp4'), mk('b.png'), mk('gone.mp4')]);
const [idA, idB, idGone] = fill.added.map(x => x.clip.id);
const idFx = clips.clipSet(tab, 5, { type: 'fx', fxId: 'aurora' }).clip.id;
fs.unlinkSync(path.join(dir, 'gone.mp4'));

// "dùng được" giống main.js: còn trong lưới, video/hình, file còn
const playable = id => { const f = clips.find(id); return !!(f && f.clip.file && (f.clip.type === 'local' || f.clip.type === 'image') && !f.clip.missing); };
const dk = new Decks(mem(), { clipOk: playable });
const D = dk.create('Tiệc LED', '').deck.id;
assert.equal(DEFAULT_ICONS.clip, '🎞');

// ---- thêm lá clip
let r = dk.addCard(D, { type: 'clip', clipId: idA, label: 'Mở màn' });
assert.equal(r.reason, null); assert.equal(r.card.type, 'clip'); assert.equal(r.card.clipId, idA); assert.equal(r.card.icon, '🎞'); assert.equal(r.card.missing, false);
assert.equal(r.card.label, 'Mở màn');
assert.equal(dk.addCard(D, { type: 'clip', clipId: idB }).card.label, 'Clip LED', 'không đặt tên thì "Clip LED"');
for (const bad of ['', 'x1234567', 'k12', 'k' + 'a'.repeat(20), '../etc', null, undefined, 123]) assert.equal(dk.addCard(D, { type: 'clip', clipId: bad }).reason, 'INVALID', 'id lạ bị loại: ' + bad);
assert.equal(sanitizeCard({ id: 'cAbc12345', type: 'clip', clipId: idA, file: 'C:\\x.mp4', mode: 'queue' }).file, undefined, 'lá clip không mang theo đường dẫn file');
assert.equal(sanitizeCard({ id: 'cAbc12345', type: 'clip', clipId: idA, mode: 'queue' }).mode, undefined, 'lá clip không có kiểu phát');
const gone = dk.addCard(D, { type: 'clip', clipId: idGone, label: 'Mất file' }).card;
const fx = dk.addCard(D, { type: 'clip', clipId: idFx, label: 'Nền FX' }).card;
const ghost = dk.addCard(D, { type: 'clip', clipId: 'kGhost12345', label: 'Đã xoá' }).card;
assert.equal(gone.missing, true, 'clip mất file -> Bị mất');
assert.equal(fx.missing, true, 'clip fx chưa phát được -> Bị mất');
assert.equal(ghost.missing, true, 'clip không còn trong lưới -> Bị mất');
assert.equal(dk.get(D).missingCount, 3);
const cardA = dk.get(D).cards[0].id;

// ---- chạy lá
let mode = 'FULL', taken = [];
const env = makeEnv({
  ctl: {}, soundboard: { get: () => null }, banners: { show: () => true }, checkedLocal: () => null, playSfx: () => false,
  playClip: id => (mode === 'KARAOKE' ? 'nomode' : playable(id) ? (taken.push(id), 'ok') : 'missing')
});
dk.setActive(D);
let res = runAndMark(dk, D, cardA, env);
assert.deepEqual([res.ok, res.action, res.marked, res.msg], [true, 'clip', true, 'Đã đưa lên LED: Mở màn']);
assert.deepEqual(taken, [idA]);
assert.ok(dk.getLive().played.includes(cardA), 'lá clip chạy được thì đánh dấu đã chạy');
res = runCard(dk.get(D), gone.id, env); assert.deepEqual([res.ok, res.reason], [false, 'MISSING']); assert.ok(res.msg.includes('Mất file'));
assert.equal(taken.length, 1, 'clip mất thì không gọi lên LED');
mode = 'KARAOKE';
res = runAndMark(dk, D, dk.get(D).cards[1].id, env);
assert.deepEqual([res.ok, res.reason, res.marked], [false, 'NOMODE', false]); assert.ok(res.msg.includes('FULL'), 'báo cần đổi sang FULL');
assert.equal(dk.getLive().played.includes(dk.get(D).cards[1].id), false, 'KARAOKE từ chối thì KHÔNG đánh dấu đã chạy (còn thử lại sau khi đổi chế độ)');
mode = 'FULL';
assert.equal(runCard(dk.get(D), cardA, { ...env, clip: undefined }).reason, 'FAILED', 'env thiếu hàm clip không làm sập');
assert.equal(runCard(dk.get(D), cardA, { ...env, clip() { throw new Error('boom'); } }).reason, 'FAILED', 'lỗi bất ngờ không làm sập');
assert.equal(makeEnv({ ctl: {}, soundboard: {}, banners: {}, checkedLocal: () => null, playSfx: () => false }).clip('kAbcd1234'), 'missing', 'chưa nối Bàn LED thì coi là không có clip');

// ---- "kế tiếp" bỏ qua lá clip hỏng như lá mất file
dk.resetPlayed(D);
let n = runNext(dk, D, env);
assert.equal(n.cardId, cardA); assert.equal(n.ok, true);
n = runNext(dk, D, env);
assert.equal(n.cardId, dk.get(D).cards[1].id, 'lá clip B chạy tiếp theo');
n = runNext(dk, D, env);
assert.equal(n.ok, false); assert.equal(n.reason, 'NOTHING', 'còn lại 3 lá clip hỏng: bỏ qua hết'); assert.equal(n.skipped.length, 3);

// ---- nạp cả bộ vào hàng đợi: lá clip bị bỏ qua (không phải nhạc)
const q = queueDeck(dk.get(D), { ...env, localOk: () => true, local: { queue: () => 1 }, yt: { queue: () => 1 } });
assert.equal(q.total, 0); assert.equal(q.skipped, 5); assert.equal(q.ok, false);

// ---- lưới đổi thì lá bài đổi theo (không cần lưu lại bộ bài)
clips.clipClear(tab, 1);
assert.equal(dk.get(D).cards[1].missing, true, 'xoá clip khỏi lưới -> lá clip thành Bị mất');
assert.equal(dk.get(D).cards[1].clipId, idB, 'lá bài vẫn giữ clipId (không tự xoá lá)');

// ---- nhân bản, gán lại, đổi tên, dữ liệu
const dup = dk.duplicate(D).deck; assert.equal(dup.cards[0].clipId, idA); assert.notEqual(dup.cards[0].id, cardA);
const e = dk.addCard(D, { type: 'empty', label: 'Cắt bánh' }).card;
assert.equal(dk.assignCard(D, e.id, { type: 'clip', clipId: idA }).type, 'clip'); assert.equal(dk.get(D).cards.at(-1).label, 'Cắt bánh', 'gán clip giữ tên ô');
assert.equal(dk.assignCard(D, e.id, { type: 'clip', clipId: 'bad' }), null);
assert.equal(dk.updateCard(D, cardA, { mode: 'queue' }).mode, undefined, 'lá clip không nhận kiểu phát');
assert.equal(dk.updateCard(D, cardA, { label: 'Đổi tên', icon: '✨' }).label, 'Đổi tên');
assert.equal(dk.assignCard(D, cardA, { type: 'empty' }).type, 'empty', 'gán rỗng thì xoá nội dung clip');

// ---- Decks không nối clipOk (bản cũ / test cũ): lá clip không bị coi là mất
const plain = new Decks(mem()); const pd = plain.create('x').deck.id;
assert.equal(plain.addCard(pd, { type: 'clip', clipId: 'kAbcd1234' }).card.missing, false);
// ---- clipOk ném lỗi: coi là mất, không làm sập danh sách
const boom = new Decks(mem(), { clipOk() { throw new Error('x'); } }); const bd = boom.create('x').deck.id;
assert.equal(boom.addCard(bd, { type: 'clip', clipId: 'kAbcd1234' }).card.missing, true); assert.equal(boom.list().length, 1);

// ---- main.js nối đúng và KHÔNG đụng nhạc (R11): lá clip chỉ đi qua clipTake (ledClip + mixer), KARAOKE bị từ chối
const src = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
assert.ok(/new Decks\(store, \{[^}]*clipOk: clipPlayable/.test(src), 'Decks nhận clipOk');
assert.ok(/makeEnv\(\{[^}]*playClip/.test(src), 'deckEnv truyền playClip');
const pc = src.slice(src.indexOf('function playClip('), src.indexOf('function deckEnv()'));
assert.ok(pc.includes("settings.uiMode === 'KARAOKE'") && pc.includes("methods.clipTake(clipId, 'take')"), 'playClip: từ chối ở KARAOKE, chiếu bằng clipTake');
assert.ok(!/ctl\.|controller|broadcast\(/.test(pc), 'playClip không đụng nhạc/hàng đợi');
const cp = src.slice(src.indexOf('function clipsPush()'), src.indexOf('/** Xoá ảnh thu nhỏ'));
assert.ok(cp.includes('decksPush()'), 'lưới clip đổi thì đẩy lại danh sách bộ bài (cờ Bị mất)');
console.log('deck-clip-test: OK');

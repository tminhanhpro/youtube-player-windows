'use strict';
// T7.1: vol, note đi theo hàng đợi, «Đã hát», bộ bài và file Dự án; lưu/mở lại còn nguyên.
const assert = require('assert');
const { Controller, S, itemJson } = require('../main/controller');
const { Decks } = require('../main/decks'), P = require('../main/project');
const trackmeta = require('../main/trackmeta');
const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const file = process.platform === 'win32' ? 'C:\\nhac\\a.mp3' : '/tmp/a.mp3';

assert.deepStrictEqual(trackmeta.of({ vol: 100, note: '  ' }), {});
assert.deepStrictEqual(trackmeta.of({ vol: '60', note: ' cô dâu vào ' }), { vol: 60, note: 'cô dâu vào' });
assert.deepStrictEqual(trackmeta.of({ vol: -1 }), {}); assert.deepStrictEqual(trackmeta.of({ vol: null }), {}); assert.strictEqual(trackmeta.of({ vol: 0 }).vol, 0);

const store = mem();
const mk = () => { const c = new Controller({ duckLevel: 20, fadeInSec: 0, restoreQueue: true, seedAutoplay: false, backend: 'IFRAME' }, store, 'x'); c.playItem = function (it) { this.current = it; this.state = S.PLAYING; }; return c; };
let c = mk();
c.add('aaaaaaaaaaa', 'YT', '', 0, 'TV', 'end', false);
c.add('localbbbbbb', 'B', '', 0, 'TV', 'end', false, file);
const b = c.queue[0];
assert.strictEqual(c.setTrack(c.current.itemId, { vol: 50 }).reason, 'NOLOCAL');
assert.deepStrictEqual(c.setTrack(b.itemId, { vol: 60, note: 'cô dâu vào' }), { ok: true, vol: 60, note: 'cô dâu vào' });
assert.strictEqual(itemJson(b).vol, 60); assert.strictEqual(itemJson(b).note, 'cô dâu vào'); assert.ok(!('vol' in itemJson(c.current)));
c.persist(); const again = mk(); again.restore();
const r = again.queue.find(i => i.local); assert.strictEqual(r.vol, 60); assert.strictEqual(r.note, 'cô dâu vào');

c.sung.record(b); assert.strictEqual(c.sung.rows[0].note, 'cô dâu vào'); assert.ok(!JSON.stringify(c.sung.list()).includes('cô dâu'), 'danh sách gửi ra không có ghi chú');

const decks = new Decks(mem()), dstore = decks.store;
const made = decks.createFromQueue('Lễ', [{ title: 'B', local: file, vol: 60, note: 'cô dâu vào' }]);
assert.strictEqual(made.added, 1);
const card = new Decks(dstore)._load()[0].cards[0]; assert.strictEqual(card.vol, 60); assert.strictEqual(card.note, 'cô dâu vào');
const out = P.parse(P.serialize(dstore, { name: 'x' })); assert.ok(out.ok);
const B = mem(); P.apply(B, out.project);
const card2 = new Decks(B)._load()[0].cards[0]; assert.strictEqual(card2.vol, 60); assert.strictEqual(card2.note, 'cô dâu vào');

c.setTrack(b.itemId, { vol: 100, note: '' }); assert.ok(!('vol' in b) && !('note' in b), 'về mặc định thì không ghi');
console.log('trackmeta-test: đạt'); process.exit(0);

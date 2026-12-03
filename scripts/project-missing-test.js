'use strict';
// GĐ20.7 (node) — Mở dự án có ô THIẾU FILE: ô vẫn được GIỮ LẠI (không bỏ, không đổi đường dẫn), và kết quả báo đúng "N ô đang thiếu file":
//  1) projectio.countMissing: chỉ đếm ô clip có file mà file không còn + lá bài nhạc trong máy mà file không còn; mẫu/hiệu ứng/âm thanh bị mất, ô trống, ô còn file KHÔNG đếm; dữ liệu lạ -> 0;
//  2) luồng thật (Clips + Decks thật, file thật trong thư mục tạm): lưu -> xoá bớt file -> mở sang store khác: số ô, đường dẫn, thứ tự y như trước; res.missing = { clips, cards, total } đúng;
//  3) cả dự án "Gói file" (đường dẫn tương đối): thiếu một file trong media/ thì ô đó vẫn còn và được đếm; đủ file thì 0;
//  4) countMissing ném lỗi / không có -> mở vẫn thành công, missing = 0; hoàn tác (undo) không báo missing;
//  5) giao diện: câu thông báo (kiểm ở project-missing-ui-test.js).
const assert = require('assert'), os = require('os'), path = require('path'), fs = require('fs');
const P = require('../main/project'), IO = require('../main/projectio');
const { Decks } = require('../main/decks'), { Clips } = require('../main/clips');
const same = (a, b, m) => assert.deepStrictEqual(a, b, m);
const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, raw: m }; };

// 1) thuần
same(IO.countMissing(null, null), { clips: 0, cards: 0, total: 0 }); same(IO.countMissing('x', 5), { clips: 0, cards: 0, total: 0 }); same(IO.countMissing({ tabs: 'x' }, [null, 1, { cards: 'x' }]), { clips: 0, cards: 0, total: 0 });
same(IO.countMissing({ tabs: [{ slots: [null, { file: '/a.mp4', missing: true }, { file: '/b.mp4', missing: false }, { type: 'tpl', tplId: 'x', missing: true }, { type: 'fx', fxId: 'x', missing: true }, { file: '', missing: true }, { file: '/c.mp4', missing: 'true' }] }, { slots: [{ file: '/d.mp4', missing: true }] }] },
  [{ cards: [{ type: 'local', file: '/e.mp3', missing: true }, { type: 'local', file: '/f.mp3', missing: false }, { type: 'sfx', missing: true }, { type: 'tpl', missing: true }, { type: 'clip', missing: true }, { type: 'empty', missing: false }] }, { cards: [{ type: 'local', missing: true }] }]),
  { clips: 2, cards: 2, total: 4 }, 'chỉ đếm ô thiếu FILE');
same(IO.normMissing({ clips: 2, cards: -1 }), { clips: 2, cards: 0, total: 2 }); same(IO.normMissing({ clips: 1.5, cards: '3' }), { clips: 0, cards: 0, total: 0 }); same(IO.normMissing(null), { clips: 0, cards: 0, total: 0 });

// 2) luồng thật
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytpm-')), mk = n => { const p = path.join(dir, n); fs.writeFileSync(p, 'x'); return p; };
const v1 = mk('clip1.mp4'), v2 = mk('clip2.mp4'), v3 = mk('clip3.mp4'), m1 = mk('nhac1.mp3'), m2 = mk('nhac2.mp3'), m3 = mk('nhac3.mp3');
function build() {
  const st = mem({}), clips = new Clips(st), decks = new Decks(st), tab = clips.list().tabs[0].id;
  clips.clipSet(tab, 0, { type: 'local', file: v1 }); clips.clipSet(tab, 1, { type: 'local', file: v2 }); clips.clipSet(tab, 2, { type: 'local', file: v3 }); clips.clipSet(tab, 3, { type: 'fx', fxId: 'wave', params: {} });
  const d = decks.create('Tiệc cưới', '💒'), id = d.deck ? d.deck.id : d.id;
  decks.addCard(id, { type: 'local', file: m1 }); decks.addCard(id, { type: 'local', file: m2 }); decks.addCard(id, { type: 'local', file: m3 }); decks.addCard(id, { type: 'empty', label: 'Cắt bánh' });
  return st;
}
const probe = st => ({ clips: new Clips(st).list(), decks: new Decks(st).list() });
const slotsOf = st => new Clips(st).list().tabs[0].slots.map(c => (c ? { type: c.type, file: c.file || null } : null));
const cardsOf = st => new Decks(st).list().find(d => d.name === 'Tiệc cưới').cards.map(c => ({ type: c.type, file: c.file || null }));
const files = new Map();
const rig = (store, o) => { o = o || {}; const log = { applied: [] };
  const io = IO.createProjectIO({ store, askSave: async n => path.join(dir, 'sav', n), askOpen: async () => o.openPath, confirmOpen: async () => true,
    readFile: async p => (files.has(p) ? Buffer.from(files.get(p), 'utf8') : fs.promises.readFile(p)), statSize: async p => (files.has(p) ? Buffer.byteLength(files.get(p), 'utf8') : (await fs.promises.stat(p)).size),
    writeFile: async (p, t) => { files.set(p, t); }, backupFile: path.join(dir, 'backup.json'), removeFile: async p => { files.delete(p); }, confirmUndo: async () => true, onApplied: r => log.applied.push(r),
    ...('countMissing' in o ? (o.countMissing ? { countMissing: o.countMissing } : {}) : { countMissing: () => IO.countMissing(new Clips(store).list(), new Decks(store).list()) }) });
  return { io, log }; };
(async () => {
  const A = build(), PRJ = path.join(dir, 'tiec.ytp.json');
  { const { io } = rig(A); const r = await io.save('tiec'); assert.ok(r.ok); files.set(PRJ, files.get(r.path)); }
  // đủ file: 0
  { const B = mem({}), { io } = rig(B, { openPath: PRJ }); const r = await io.open(); assert.ok(r.ok); same(r.missing, { clips: 0, cards: 0, total: 0 }, 'đủ file: 0 ô thiếu'); }
  // xoá 2 file clip + 1 file nhạc (và 1 file nữa sẽ không ảnh hưởng đếm ô khác)
  fs.unlinkSync(v2); fs.unlinkSync(v3); fs.unlinkSync(m2);
  const B = mem({ volume: 55 }), { io, log } = rig(B, { openPath: PRJ }); const r = await io.open(); assert.ok(r.ok, 'mở thành công dù thiếu file');
  same(r.missing, { clips: 2, cards: 1, total: 3 }, '2 clip + 1 lá bài thiếu file'); same(log.applied[0].missing, r.missing, 'onApplied cũng nhận số này');
  same(slotsOf(B), slotsOf(A), 'ô clip giữ nguyên: cùng thứ tự, cùng đường dẫn (không bỏ ô thiếu file)'); same(cardsOf(B), cardsOf(A), 'lá bài giữ nguyên, kể cả lá thiếu file');
  assert.equal(slotsOf(B).filter(Boolean).length, 4); assert.equal(r.counts.clips, 4); assert.equal(r.droppedTotal, 0, 'ô thiếu file KHÔNG bị tính là mục sai');
  const view = probe(B); assert.equal(view.clips.tabs[0].missingCount, 2); assert.equal(view.decks.find(d => d.name === 'Tiệc cưới').missingCount, 1, 'giao diện vẫn thấy cờ Bị mất để gán lại');
  assert.equal(B.raw.volume, 55, 'cài đặt khác giữ nguyên');
  // hoàn tác: không có missing
  { const u = await io.undo(); assert.ok(u.ok); assert.ok(!('missing' in u), 'hoàn tác không báo missing'); }
  // 4) countMissing ném lỗi / không có
  { const C = mem({}), { io: io2 } = rig(C, { openPath: PRJ, countMissing: () => { throw new Error('boom'); } }); const x = await io2.open(); assert.ok(x.ok); same(x.missing, { clips: 0, cards: 0, total: 0 }); assert.equal(slotsOf(C).filter(Boolean).length, 4); }
  { const C = mem({}), { io: io2 } = rig(C, { openPath: PRJ, countMissing: null }); const x = await io2.open(); assert.ok(x.ok); same(x.missing, { clips: 0, cards: 0, total: 0 }); }

  // 3) dự án "Gói file": đường dẫn tương đối, thiếu một file trong media/
  const pd = path.join(dir, 'goi'); fs.mkdirSync(path.join(pd, 'media'), { recursive: true });
  const a1 = path.join(pd, 'media', 'a.mp4'), a2 = path.join(pd, 'media', 'b.mp4'); fs.writeFileSync(a1, 'x'); fs.writeFileSync(a2, 'x');
  const S = mem({}), sc = new Clips(S), tab = sc.list().tabs[0].id; sc.clipSet(tab, 0, { type: 'local', file: a1 }); sc.clipSet(tab, 1, { type: 'local', file: a2 });
  const data = P.collect(S), mediaMap = {}; mediaMap[a1] = 'media/a.mp4'; mediaMap[a2] = 'media/b.mp4';
  const PK = path.join(pd, 'goi.ytp.json'); files.set(PK, P.serializeData(data, { name: 'goi', mediaMap }));
  { const D = mem({}), { io: io3 } = rig(D, { openPath: PK }); const x = await io3.open(); assert.ok(x.ok); same(x.missing, { clips: 0, cards: 0, total: 0 }, 'đủ media: 0'); }
  fs.unlinkSync(a2);
  { const D = mem({}), { io: io3 } = rig(D, { openPath: PK }); const x = await io3.open(); assert.ok(x.ok); same(x.missing, { clips: 1, cards: 0, total: 1 }, 'thiếu 1 file trong media: 1 ô'); same(slotsOf(D).slice(0, 2).map(c => c && path.basename(c.file)), ['a.mp4', 'b.mp4'], 'ô thiếu vẫn giữ tên file để gán lại'); assert.equal(x.droppedTotal, 0); }

  // 5) nối main.js
  const main = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
  assert.ok(/countMissing:\s*\(\)\s*=>\s*projectio\.countMissing\(clips\.list\(\),\s*decks\.list\(\)\)/.test(main), 'main.js nối countMissing');
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('20.7 ô thiếu file khi mở dự án (đếm đúng chỉ ô/lá bài thiếu FILE, ô được giữ lại nguyên đường dẫn và không bị tính là mục sai, dự án gói file, countMissing lỗi không cản việc mở, hoàn tác không báo, nối main): đạt');
})().catch(e => { console.error(e); process.exit(1); });

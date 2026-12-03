'use strict';
// GĐ20.2 (node) — main/projectio.js: luồng Lưu / Mở dự án với hộp thoại và file giả (+ ghi thật vào thư mục tạm):
//  1) Lưu: hỏi nơi lưu → ghi file *.ytp.json đúng nội dung; tự thêm đuôi; tên dự án = tên file; huỷ thì không ghi gì; lỗi ghi/quá lớn báo đúng lý do;
//  2) Mở: hỏi file → đọc → hỏi xác nhận (kèm số lượng, số mục bị bỏ) → nạp đúng 6 khoá; huỷ ở hộp chọn hoặc ở xác nhận thì KHÔNG đụng store;
//  3) file hỏng / quá 5 MB (từ chối trước khi đọc) / sai phiên bản / không phải dự án bị từ chối với lý do, không đụng store, không hỏi xác nhận;
//  4) lưu → mở sang store khác: dữ liệu giống hệt; cài đặt khác nguyên vẹn; onApplied được gọi đúng một lần sau khi nạp;
//  5) chống bấm dồn (BUSY); ghi nguyên tử không để lại file .tmp khi lỗi, file cũ không bị ghi dở.
const assert = require('assert'), os = require('os'), path = require('path'), fs = require('fs');
const P = require('../main/project'), IO = require('../main/projectio');
const { Decks } = require('../main/decks'), { Clips } = require('../main/clips'), T = require('../main/templates'), K = require('../main/kmix');

const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, raw: m }; };
function build() {
  const st = mem({ volume: 70 }), clips = new Clips(st), decks = new Decks(st), tpl = new T.Templates(st);
  const tab = clips.list().tabs[0].id;
  clips.clipSet(tab, 0, { type: 'fx', fxId: 'wave', params: { color: '#ff8800', speed: 2 } }); clips.clipSet(tab, 1, { type: 'fx', fxId: 'hearts' });
  const km = new K.Kmix(st, { clipHas: id => clips.list().tabs.some(t => t.slots.some(c => c && c.id === id)) }); km.layerSet(km.get().layers[0].id, { alpha: 0.5 });   // kmix có trong store (không thì mỗi lần thu lại ra id lớp ngẫu nhiên mới)
  decks.createFromTemplate('wedding'); decks.create('Tiệc nhỏ', '🎉'); tpl.setEvent({ chuRe: 'Nam', coDau: 'Lan', ngay: '2026-12-20' });
  st.set('ledMaps', [{ id: 'm1', name: 'Sân khấu A', canvas: { w: 1920, h: 1080 }, zones: [] }]);
  return st;
}
const files = new Map();   // file giả: đường dẫn -> chuỗi
function rig(store, o) {
  o = o || {};
  const log = { askSave: [], confirm: [], applied: [], reads: 0, writes: [] };
  const io = IO.createProjectIO({
    store,
    askSave: async n => { log.askSave.push(n); return 'savePath' in o ? o.savePath : 'C:\\Du lieu\\' + n; },
    askOpen: async () => ('openPath' in o ? o.openPath : 'C:\\Du lieu\\a.ytp.json'),
    confirmOpen: async info => { log.confirm.push(info); return 'confirm' in o ? o.confirm : true; },
    readFile: async p => { log.reads++; if (!files.has(p)) throw new Error('ENOENT'); return Buffer.from(files.get(p), 'utf8'); },
    statSize: async p => { if (!files.has(p)) throw new Error('ENOENT'); return 'size' in o ? o.size : Buffer.byteLength(files.get(p), 'utf8'); },
    writeFile: async (p, t) => { if (o.writeFail) throw new Error('EACCES'); files.set(p, t); log.writes.push(p); },
    onApplied: r => log.applied.push(r)
  });
  return { io, log };
}
(async () => {
  // ---- helpers thuần
  assert.equal(IO.withExt('a'), 'a.ytp.json'); assert.equal(IO.withExt('a.json'), 'a.ytp.json'); assert.equal(IO.withExt('C:\\x\\A.YTP.JSON'), 'C:\\x\\A.YTP.JSON'); assert.equal(IO.withExt(''), '.ytp.json');
  assert.equal(IO.safeFileName('Tiệc: cưới/Nam*Lan? "x" <y> |z|.  '), 'Tiệc cưới Nam Lan x y z'); assert.equal(IO.safeFileName('con'), '_con'); assert.equal(IO.safeFileName('   '), 'Du an'); assert.equal(IO.safeFileName(null), 'Du an'); assert.ok(IO.safeFileName('x'.repeat(200)).length <= P.MAX_NAME);
  assert.equal(IO.nameFromPath('C:\\a\\Tiệc cưới.ytp.json'), 'Tiệc cưới'); assert.equal(IO.nameFromPath('/tmp/b.json'), 'b'); assert.equal(IO.nameFromPath(''), 'Dự án');
  assert.equal(IO.countsText({ decks: 3, cards: 24, clips: 18, templates: 2, maps: 1 }), '3 bộ bài (24 lá bài), 18 clip, 2 mẫu của tôi, 1 Map LED'); assert.equal(IO.countsText({ decks: 0, cards: 0, clips: 0, templates: 0, maps: 0 }), 'chưa có dữ liệu'); assert.equal(IO.countsText({ decks: 1, cards: 0, clips: 0, templates: 0, maps: 0 }), '1 bộ bài');
  assert.equal(IO.whenText('không phải ngày'), ''); assert.equal(IO.whenText(''), ''); assert.equal(IO.whenText(undefined), '');
  { const d = new Date('2026-12-03T10:05:00Z'), want = String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); assert.equal(IO.whenText('2026-12-03T10:05:00Z'), want); }
  { const t = IO.describeOpen({ name: 'X', savedAt: '', counts: { decks: 1, cards: 2, clips: 0, templates: 0, maps: 0 }, droppedTotal: 0 }); assert.equal(t.message, 'Mở dự án «X»?'); assert.ok(t.detail.includes('1 bộ bài (2 lá bài)') && t.detail.includes('THAY') && !t.detail.includes('bị bỏ qua')); assert.ok(IO.describeOpen({ name: 'X', savedAt: '', counts: {}, droppedTotal: 3 }).detail.includes('Có 3 mục sai')); }

  // ---- 1) Lưu
  const A = build(), dataA = P.collect(A);
  { const { io, log } = rig(A); const r = await io.save('Tiệc cưới Nam & Lan');
    assert.equal(r.ok, true); assert.equal(log.askSave[0], 'Tiệc cưới Nam & Lan', 'tên gợi ý trong hộp lưu'); assert.equal(r.path, 'C:\\Du lieu\\Tiệc cưới Nam & Lan.ytp.json', 'tự thêm đuôi'); assert.equal(r.name, 'Tiệc cưới Nam & Lan');
    const text = files.get(r.path), head = JSON.parse(text); assert.equal(head.name, 'Tiệc cưới Nam & Lan'); assert.equal(r.bytes, Buffer.byteLength(text, 'utf8')); assert.deepEqual(head.decks.length, dataA.decks.length);
    assert.equal(r.counts.decks, dataA.decks.length); assert.equal(r.counts.clips, 2); assert.equal(r.counts.maps, 1); assert.ok(!text.includes('volume'), 'không kèm cài đặt khác'); }
  { files.clear(); const { io, log } = rig(A, { savePath: 'D:\\x\\ten khac.json' }); const r = await io.save(); assert.equal(r.path, 'D:\\x\\ten khac.ytp.json'); assert.equal(r.name, 'ten khac', 'tên dự án = tên file đã chọn'); assert.equal(log.askSave[0], 'Dự án', 'không đặt tên thì gợi ý "Dự án"'); }
  { files.clear(); const { io, log } = rig(A, { savePath: null }); const r = await io.save('x'); assert.deepEqual(r, { ok: false, reason: 'CANCEL' }); assert.equal(files.size, 0, 'huỷ thì không ghi gì'); assert.equal(log.writes.length, 0); }
  { files.clear(); const { io } = rig(A, { writeFail: true }); const r = await io.save('x'); assert.deepEqual(r, { ok: false, reason: 'WRITE' }); assert.equal(files.size, 0); }
  { files.clear();   // quá 5 MB khi lưu: ném TOO_BIG từ project.serializeData -> báo đúng lý do, không ghi file dở
    const fake = { get: () => undefined, set() {} }, orig = P.serializeData; P.serializeData = () => { const e = new Error('Dự án lớn hơn 5 MB'); e.code = 'TOO_BIG'; throw e; };
    try { const { io } = rig(fake); const r = await io.save('x'); assert.deepEqual(r, { ok: false, reason: 'TOO_BIG' }); assert.equal(files.size, 0, 'quá lớn: không ghi file dở'); } finally { P.serializeData = orig; } }

  // ---- 2) Mở: lưu → mở sang store khác giống hệt
  files.clear(); { const { io } = rig(A, { savePath: 'C:\\p\\a.ytp.json' }); assert.equal((await io.save('a')).ok, true); }
  { const B = mem({ volume: 12, quickPlayFx: 'fade', token: 'bí-mật' }); const { io, log } = rig(B, { openPath: 'C:\\p\\a.ytp.json' }); const r = await io.open();
    assert.equal(r.ok, true); assert.equal(r.name, 'a'); assert.equal(r.droppedTotal, 0); assert.equal(log.confirm.length, 1, 'hỏi xác nhận đúng một lần'); assert.equal(log.confirm[0].name, 'a'); assert.equal(log.confirm[0].counts.clips, 2);
    assert.deepEqual(P.collect(B), dataA, 'lưu → mở: dữ liệu giống hệt'); assert.equal(B.raw.volume, 12); assert.equal(B.raw.quickPlayFx, 'fade'); assert.equal(B.raw.token, 'bí-mật', 'cài đặt khác nguyên vẹn');
    assert.equal(log.applied.length, 1); assert.equal(log.applied[0].name, 'a'); assert.equal(r.counts.decks, dataA.decks.length); }

  // ---- 2b) huỷ: ở hộp chọn file và ở xác nhận -> không đụng store
  { const B = mem({ decks: [{ id: 'dKeep1', name: 'Giữ', cards: [] }] }), snap = JSON.stringify(B.raw);
    let x = rig(B, { openPath: null }); assert.deepEqual(await x.io.open(), { ok: false, reason: 'CANCEL' }); assert.equal(x.log.reads, 0); assert.equal(x.log.confirm.length, 0);
    x = rig(B, { openPath: 'C:\\p\\a.ytp.json', confirm: false }); assert.deepEqual(await x.io.open(), { ok: false, reason: 'CANCEL' }); assert.equal(x.log.confirm.length, 1); assert.equal(x.log.applied.length, 0);
    assert.equal(JSON.stringify(B.raw), snap, 'huỷ thì store nguyên vẹn'); }

  // ---- 3) từ chối: không hỏi xác nhận, không đụng store
  { const B = mem({ decks: [{ id: 'dKeep1', name: 'Giữ', cards: [] }], volume: 5 }), snap = JSON.stringify(B.raw);
    const cases = [['{', 'BAD_JSON'], ['không phải json', 'BAD_JSON'], ['[1,2]', 'NOT_PROJECT'], ['{"v":1}', 'NOT_PROJECT'], [JSON.stringify({ v: 2, decks: [] }), 'VERSION'], [JSON.stringify({ decks: [] }), 'VERSION']];
    for (const [text, why] of cases) { files.set('C:\\bad.ytp.json', text); const x = rig(B, { openPath: 'C:\\bad.ytp.json' }); const r = await x.io.open(); assert.deepEqual(r, { ok: false, reason: why }, text); assert.equal(x.log.confirm.length, 0, 'file lỗi: không hỏi xác nhận'); assert.equal(x.log.applied.length, 0); }
    files.set('C:\\big.ytp.json', 'x'); { const x = rig(B, { openPath: 'C:\\big.ytp.json', size: P.MAX_BYTES + 1 }); assert.deepEqual(await x.io.open(), { ok: false, reason: 'TOO_BIG' }); assert.equal(x.log.reads, 0, 'quá 5 MB: từ chối TRƯỚC khi đọc vào bộ nhớ'); }
    { const x = rig(B, { openPath: 'C:\\khong-co.ytp.json' }); assert.deepEqual(await x.io.open(), { ok: false, reason: 'READ' }, 'file không đọc được'); }
    assert.equal(JSON.stringify(B.raw), snap, 'mọi trường hợp lỗi: store nguyên vẹn'); }

  // ---- 3b) file có mục sai: nạp phần đúng, báo số bị bỏ ngay trong hộp xác nhận
  { const raw = JSON.parse(P.serialize(A, { name: 'x' })); raw.decks.push(null, { name: 'thiếu id' }); files.set('C:\\w.ytp.json', JSON.stringify(raw));
    const B = mem(); const x = rig(B, { openPath: 'C:\\w.ytp.json' }); const r = await x.io.open(); assert.equal(r.ok, true); assert.equal(r.droppedTotal, 2); assert.equal(x.log.confirm[0].droppedTotal, 2); assert.equal(r.dropped.decks, 2); assert.equal(P.collect(B).decks.length, dataA.decks.length, 'chỉ giữ mục đúng'); }

  // ---- 4) chống bấm dồn
  { let release; const gate = new Promise(r => { release = r; });
    const io = IO.createProjectIO({ store: A, askSave: async () => { await gate; return 'C:\\g.ytp.json'; }, askOpen: async () => null, confirmOpen: async () => true, readFile: async () => Buffer.alloc(0), statSize: async () => 0, writeFile: async (p, t) => { files.set(p, t); }, onApplied() {} });
    const first = io.save('g'); const second = await io.save('g'); assert.deepEqual(second, { ok: false, reason: 'BUSY' }); assert.deepEqual(await io.open(), { ok: false, reason: 'BUSY' }, 'đang lưu thì không mở');
    release(); assert.equal((await first).ok, true); assert.equal((await io.open()).reason, 'CANCEL', 'xong rồi thì dùng lại được'); }

  // ---- 5) ghi nguyên tử trên đĩa thật
  { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-')), f = path.join(dir, 'a.ytp.json');
    await IO.writeAtomic(fs.promises, f, 'moi'); assert.equal(fs.readFileSync(f, 'utf8'), 'moi'); assert.deepEqual(fs.readdirSync(dir), ['a.ytp.json'], 'không để lại .tmp');
    fs.writeFileSync(f, 'cu'); const bad = { writeFile: async (p, t) => { await fs.promises.writeFile(p, t.slice(0, 1)); throw new Error('đầy đĩa'); }, rename: fs.promises.rename, unlink: fs.promises.unlink };
    await assert.rejects(() => IO.writeAtomic(bad, f, 'noi dung'), /đầy đĩa/); assert.equal(fs.readFileSync(f, 'utf8'), 'cu', 'lỗi giữa chừng: file cũ không bị ghi dở'); assert.deepEqual(fs.readdirSync(dir), ['a.ytp.json'], 'file tạm được xoá');
    const A2 = build(), io = IO.createProjectIO({ store: A2, askSave: async () => path.join(dir, 'thật'), askOpen: async () => path.join(dir, 'thật.ytp.json'), confirmOpen: async () => true, readFile: p => fs.promises.readFile(p), statSize: async p => (await fs.promises.stat(p)).size, writeFile: (p, t) => IO.writeAtomic(fs.promises, p, t), onApplied() {} });
    const s = await io.save('thật'); assert.equal(s.ok, true); assert.equal(s.path, path.join(dir, 'thật.ytp.json')); const B = mem(); const io2 = IO.createProjectIO({ store: B, askSave: async () => null, askOpen: async () => s.path, confirmOpen: async () => true, readFile: p => fs.promises.readFile(p), statSize: async p => (await fs.promises.stat(p)).size, writeFile: async () => {}, onApplied() {} });
    assert.equal((await io2.open()).ok, true); assert.deepEqual(P.collect(B), P.collect(A2), 'đĩa thật: lưu → mở giống hệt'); fs.rmSync(dir, { recursive: true, force: true }); }

  console.log('20.2 Lưu/Mở dự án (projectio.js): hộp lưu (tự thêm đuôi, tên = tên file, huỷ/lỗi không ghi), hộp mở + xác nhận (kèm số lượng, mục bị bỏ), file hỏng/quá 5 MB/sai phiên bản bị từ chối không đụng store, lưu → mở giống hệt, chống bấm dồn, ghi nguyên tử: đạt');
})().catch(e => { console.error(e); process.exit(1); });

'use strict';
// U12.2d (node, ghi thật vào thư mục tạm) — font nạp từ máy đi cùng gói dự án:
//  1) fontstore.importItems: chỉ THÊM, trùng thì bỏ qua, đuôi lạ / tương đối / file không phải font bị bỏ, giữ nguyên id (băm nội dung);
//  2) project.fontsForPack: chỉ font mà mẫu trong dự án đang dùng; fontIdsUsed tìm khoá `font` ở mọi chỗ;
//  3) projectpack: collectMedia + rewriteMedia có xử lý fonts (không đụng dữ liệu gốc);
//  4) project.parse: chỉ nhận fonts ở file gói (`relative`), chỉ `media/<tên>`; `..`, tuyệt đối, đuôi lạ bị bỏ + đếm; file cũ mở y như trước;
//  5) projectio: Lưu có gói -> chép font vào media/ và ghi fonts tương đối; Lưu không gói -> KHÔNG có fonts; Mở -> chỉ THÊM vào kho, mở lần hai không nhân đôi;
//  6) kho font lỗi thì dự án vẫn lưu/mở bình thường.
const assert = require('assert'), os = require('os'), path = require('path'), fs = require('fs');
const { createFontStore } = require('../main/fontstore'), PACK = require('../main/projectpack'), P = require('../main/project'), IO = require('../main/projectio');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-fontpack-'));
const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, raw: m }; };
const fdir = path.join(__dirname, '..', 'renderer', 'fonts');
const woffs = fs.readdirSync(fdir).filter(f => f.endsWith('.woff')).map(f => path.join(fdir, f));
assert(woffs.length >= 2, 'cần ≥ 2 font .woff mẫu trong renderer/fonts');
const fakeTtf = (p, tag) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, Buffer.concat([Buffer.from([0, 1, 0, 0]), Buffer.from(tag)])); return p; };

(async () => {
  // ---- 1) importItems
  const kho = createFontStore(path.join(tmp, 'kho'));
  const a = fakeTtf(path.join(tmp, 'src', 'a.ttf'), 'AAAA'), b = fakeTtf(path.join(tmp, 'src', 'b.ttf'), 'BBBB');
  const txt = path.join(tmp, 'src', 'x.txt'); fs.writeFileSync(txt, 'khong phai font');
  let r = kho.importItems([{ file: a, name: 'Chữ A' }, { file: b }, { file: txt, name: 'x' }, { file: 'tuong-doi.ttf' }, { file: path.join(tmp, 'khong-co.ttf') }, null, 5]);
  assert.equal(r.added.length, 2); assert.equal(r.skipped.length, 5); assert.equal(r.duplicates, 0);
  assert.equal(kho.list().find(f => f.id === r.added[0].id).name, 'Chữ A', 'giữ tên trong gói');
  assert.equal(kho.list().find(f => f.id === r.added[1].id).name, 'b', 'thiếu tên thì lấy tên file');
  r = kho.importItems([{ file: a, name: 'Chữ A' }, { file: b }]);
  assert.equal(r.added.length, 0); assert.equal(r.duplicates, 2, 'nhập lại không nhân đôi'); assert.equal(kho.list().length, 2);
  assert.deepEqual(kho.importItems(null), { added: [], duplicates: 0, skipped: [] });
  const idA = kho.list()[0].id, idB = kho.list()[1].id;
  assert.ok(fs.existsSync(kho.pathOf(kho.list()[0])), 'pathOf trỏ file có thật');

  // ---- 2) dùng font nào
  const tpl = { id: 'u_0123456789', name: 'M', group: 'Khác', bg: { type: 'solid', colors: ['#000000'] }, scenes: [{ ms: 8000, layers: [{ id: 'l1', type: 'text', text: 'Xin chào', font: idA }, { id: 'l2', type: 'text', text: 'Hai', font: 'Lobster' }] }] };
  const data0 = { tplUser: [tpl], tplEvent: {}, decks: [] };
  assert.deepEqual([...P.fontIdsUsed(data0)], [idA]);
  const fl = kho.list().map(f => ({ id: f.id, name: f.name, file: kho.pathOf(f) }));
  const fp = P.fontsForPack(fl, data0);
  assert.equal(fp.length, 1, 'chỉ font đang dùng'); assert.equal(fp[0].file, kho.pathOf(kho.list()[0]));
  assert.deepEqual(P.fontsForPack(fl, { tplUser: [] }), [], 'không mẫu nào dùng thì không kèm');
  assert.deepEqual(P.fontsForPack(null, data0), []);

  // ---- 3) projectpack
  const data = { decks: [], clips: { tabs: [] }, fonts: fp };
  assert.deepEqual(PACK.collectMedia(data), [fp[0].file]);
  const before = JSON.stringify(data), rw = PACK.rewriteMedia(data, { [fp[0].file]: 'media/a.ttf' });
  assert.equal(JSON.stringify(data), before, 'không đụng dữ liệu gốc'); assert.equal(rw.fonts[0].file, 'media/a.ttf');
  assert.deepEqual(PACK.collectMedia({ fonts: [null, { file: 'tuong-doi.ttf' }, 5] }), []);

  // ---- 4) parse
  const base = path.join(tmp, 'goi');
  const mk = (extra, media) => JSON.stringify(Object.assign({ v: 1, name: 'T', media: media || 'relative', decks: [], clips: { tabs: [] } }, extra));
  let p = P.parse(mk({ fonts: [{ name: 'A', file: 'media/a.ttf' }, { name: 'B', file: 'media/b.woff' }] }), { baseDir: base });
  assert.ok(p.ok); assert.equal(p.project.fonts.length, 2); assert.equal(p.project.fonts[0].file, path.join(base, 'media', 'a.ttf'));
  p = P.parse(mk({ fonts: [{ file: '../a.ttf' }, { file: 'media/../a.ttf' }, { file: '/etc/a.ttf' }, { file: 'C:/a.ttf' }, { file: 'media\\a.ttf' }, { file: 'media/a.exe' }, { file: 'media/a.ttf' }, 7, null, { name: 'không file' }] }), { baseDir: base });
  assert.ok(p.ok); assert.equal(p.project.fonts.length, 1); assert.equal(p.dropped.fonts, 9); assert.equal(p.droppedTotal, 9);
  p = P.parse(mk({ fonts: [{ name: 'A', file: path.join(base, 'media', 'a.ttf') }] }, 'absolute'), { baseDir: base });
  assert.ok(p.ok); assert.equal(p.project.fonts, undefined, 'file kiểu absolute: fonts bị bỏ qua');
  p = P.parse(mk({}), { baseDir: base }); assert.ok(p.ok); assert.equal('fonts' in p.project, false); assert.equal('fonts' in p.dropped, false);

  // ---- 5) projectio: lưu + mở
  const files = {}; let confirmInfo = null;
  const mkDeps = (store, fontStore, extra) => Object.assign({
    store, askSave: async () => path.join(base, 'Tiec.ytp.json'), askOpen: async () => path.join(base, 'Tiec.ytp.json'),
    confirmOpen: async info => { confirmInfo = info; return true; },
    readFile: p => fs.promises.readFile(p), statSize: async p => (await fs.promises.stat(p)).size,
    writeFile: (pp, text) => IO.writeAtomic(fs.promises, pp, text),
    fontList: () => fontStore.list().map(f => ({ id: f.id, name: f.name, file: fontStore.pathOf(f) })),
    fontImport: items => fontStore.importItems(items)
  }, extra || {});
  const st1 = mem({ tplUser: [tpl] });
  const io1 = IO.createProjectIO(mkDeps(st1, kho));
  fs.mkdirSync(base, { recursive: true });
  let s = await io1.save('Tiec', { pack: true });
  assert.ok(s.ok, JSON.stringify(s)); assert.equal(s.fonts, 1, 'kèm 1 font (chỉ font đang dùng)');
  const saved = JSON.parse(fs.readFileSync(path.join(base, 'Tiec.ytp.json'), 'utf8'));
  assert.equal(saved.fonts.length, 1); assert.ok(/^media\/[^/]+\.ttf$/.test(saved.fonts[0].file), 'đường dẫn tương đối');
  assert.ok(fs.existsSync(path.join(base, saved.fonts[0].file)), 'font đã chép vào media/');
  s = await io1.save('Tiec', { pack: false });
  assert.ok(s.ok); assert.equal(s.fonts, undefined);
  assert.equal('fonts' in JSON.parse(fs.readFileSync(path.join(base, 'Tiec.ytp.json'), 'utf8')), false, 'không gói -> không có fonts');
  await io1.save('Tiec', { pack: true });

  // mở trên "máy khác": kho trống
  const kho2 = createFontStore(path.join(tmp, 'kho-may-khac'));
  const st2 = mem({});
  const io2 = IO.createProjectIO(mkDeps(st2, kho2));
  let o = await io2.open();
  assert.ok(o.ok, JSON.stringify(o)); assert.equal(confirmInfo.fonts, 1); assert.ok(/font nạp từ máy/.test(IO.describeOpen(confirmInfo).detail));
  assert.deepEqual(o.fonts, { added: 1, duplicates: 0, skipped: 0 });
  assert.equal(kho2.list().length, 1); assert.equal(kho2.list()[0].id, idA, 'id giữ nguyên nên mẫu dùng đúng font');
  o = await io2.open();
  assert.deepEqual(o.fonts, { added: 0, duplicates: 1, skipped: 0 }); assert.equal(kho2.list().length, 1, 'mở lần hai không nhân đôi');
  const keep = createFontStore(path.join(tmp, 'kho3')); keep.add(b);
  const io3 = IO.createProjectIO(mkDeps(mem({}), keep)); await io3.open();
  assert.equal(keep.list().length, 2, 'chỉ THÊM, không xoá font đang có');

  // ---- 6) kho lỗi
  const io4 = IO.createProjectIO(mkDeps(st1, kho, { fontList: () => { throw new Error('hỏng'); } }));
  s = await io4.save('Tiec', { pack: true }); assert.ok(s.ok); assert.equal(s.fonts, undefined, 'kho lỗi: lưu như cũ');
  const io5 = IO.createProjectIO(mkDeps(mem({}), kho2, { fontImport: () => { throw new Error('hỏng'); } }));
  await io1.save('Tiec', { pack: true });
  o = await io5.open(); assert.ok(o.ok); assert.equal(o.fonts.error, true, 'kho lỗi: vẫn mở dự án');

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('fonts-pack-test OK');
})().catch(e => { console.error(e); process.exit(1); });

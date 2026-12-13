'use strict';
// U12.2b.d — kho ảnh Template (node, ghi thật vào thư mục tạm):
//  1) imagestore: nhận PNG/JPG theo chữ ký (không theo đuôi), id = băm nội dung đã lưu, trùng thì dùng lại, giới hạn, thu nhỏ do `shrink` cấp, fileOf chỉ nhận đúng id;
//  2) máy chủ: /ui/tplimg/<id> phục vụ đúng ảnh trong kho, id lạ/`..` -> 404, cổng LAN không có đường này;
//  3) project: imageIdsUsed / imagesForPack, parse chỉ nhận `images` ở file gói (`media/<tên>`), mục sai bị bỏ + đếm;
//  4) projectpack: collectMedia/rewriteMedia có `images`;
//  5) projectio: Lưu có gói -> chép ảnh + ghi images tương đối; không gói -> không có; Mở -> chỉ THÊM, id giữ nguyên, mở lần hai không nhân đôi; kho lỗi thì dự án vẫn lưu/mở.
const assert = require('assert'), os = require('os'), path = require('path'), fs = require('fs'), http = require('http'), zlib = require('zlib');
const IS = require('../main/imagestore'), PACK = require('../main/projectpack'), P = require('../main/project'), IO = require('../main/projectio');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-imgstore-'));
const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, raw: m }; };
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const fakePng = tag => Buffer.concat([PNG_SIG, Buffer.from(tag)]), fakeJpg = tag => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from(tag)]);
const put = (name, buf) => { const p = path.join(tmp, 'src', name); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, buf); return p; };

(async () => {
  // ---- 1) kho
  const kho = IS.createImageStore(path.join(tmp, 'kho'));
  const a = put('anh-a.png', fakePng('AAAA')), b = put('b.jpeg', fakeJpg('BBBB')), lie = put('gia.png', Buffer.from('khong phai anh')), gif = put('x.png', Buffer.from('GIF89a....'));
  let r = kho.add(a);
  assert.ok(r.ok, JSON.stringify(r)); assert.ok(/^I_[0-9a-f]{10}$/.test(r.image.id)); assert.equal(r.image.file, r.image.id + '.png'); assert.equal(r.image.name, 'anh-a');
  const idA = r.image.id;
  r = kho.add(b, '  Ảnh B\n'); assert.ok(r.ok); assert.equal(r.image.file, r.image.id + '.jpg', 'đuôi theo chữ ký, không theo đuôi file'); assert.equal(r.image.name, 'Ảnh B');
  const idB = r.image.id;
  assert.ok(!kho.add(lie).ok && !kho.add(gif).ok, 'đuôi .png nhưng không phải PNG/JPG thì từ chối');
  assert.equal(kho.add(path.join(tmp, 'khong-co.png')).error, 'Không đọc được file');
  r = kho.add(put('a-copy.png', fakePng('AAAA'))); assert.ok(r.ok); assert.equal(r.image.id, idA, 'cùng nội dung = cùng id'); assert.equal(kho.list().length, 2, 'không nhân đôi');
  assert.equal(fs.readFileSync(kho.pathOf(kho.list()[0])).length, 12);
  assert.equal(kho.fileOf(idA), kho.pathOf(kho.list().find(f => f.id === idA)));
  for (const bad of ['../index.json', 'I_../../x', 'I_0123456789', idA + '.png', idA.toUpperCase(), '', null, 5, {}]) assert.equal(kho.fileOf(bad), null, 'fileOf từ chối: ' + String(bad));
  fs.unlinkSync(kho.pathOf(kho.list()[0])); assert.equal(kho.list().length, 1, 'file mất khỏi đĩa thì ra khỏi danh sách'); kho.add(a);

  // thu nhỏ do `shrink` cấp: ảnh lớn -> bản nhỏ (id theo bản ĐÃ LƯU); ảnh nhỏ giữ nguyên byte; shrink hỏng -> lỗi rõ ràng, không ghi gì
  const big = put('big.png', fakePng('BIG-IMAGE-XXXXXXXX')); let seen = null;
  const k2 = IS.createImageStore(path.join(tmp, 'kho2'), { shrink: (buf, ext) => { seen = ext; return buf.toString('latin1').includes('BIG') ? { buf: fakePng('small'), ext } : { buf, ext }; } });
  const rb = k2.add(big); assert.ok(rb.ok); assert.equal(seen, 'png'); assert.equal(fs.readFileSync(k2.pathOf(rb.image)).toString('latin1').slice(8), 'small');
  const rs = k2.add(a); assert.ok(rs.ok); assert.deepEqual(fs.readFileSync(k2.pathOf(rs.image)), fakePng('AAAA'), 'ảnh nhỏ không bị mã hoá lại');
  const again = k2.add(k2.pathOf(rb.image)); assert.equal(again.image.id, rb.image.id, 'nạp lại file đã lưu (như từ gói dự án) ra đúng id cũ');
  assert.ok(!IS.createImageStore(path.join(tmp, 'k3'), { shrink: () => null }).add(a).ok, 'ảnh hỏng (shrink trả null) bị từ chối');
  assert.ok(!IS.createImageStore(path.join(tmp, 'k4'), { shrink: () => { throw new Error('x'); } }).add(a).ok);
  assert.equal(IS.createImageStore(path.join(tmp, 'k4')).list().length, 0);
  // trần dung lượng 1 ảnh (8 MB sau khi lưu) và số ảnh (60)
  const huge = put('huge.png', Buffer.concat([PNG_SIG, Buffer.alloc(IS.MAX_BYTES + 1)])); assert.match(IS.createImageStore(path.join(tmp, 'k5')).add(huge).error, /8 MB/);
  const k6 = IS.createImageStore(path.join(tmp, 'k6')); let last;
  for (let i = 0; i < IS.MAX_IMAGES; i++) assert.ok(k6.add(put('n' + i + '.png', fakePng('N' + i))).ok);
  last = k6.add(put('over.png', fakePng('OVER'))); assert.ok(!last.ok && /60/.test(last.error)); assert.ok(k6.add(put('n0b.png', fakePng('N0'))).ok, 'trùng thì vẫn dùng lại khi kho đầy');
  // importItems
  const k7 = IS.createImageStore(path.join(tmp, 'k7'));
  r = k7.importItems([{ file: a, name: 'Ảnh A' }, { file: b }, { file: lie }, { file: 'tuong-doi.png' }, null, 5]);
  assert.equal(r.added.length, 2); assert.equal(r.skipped.length, 4); assert.equal(r.duplicates, 0);
  r = k7.importItems([{ file: a }, { file: b }]); assert.equal(r.added.length, 0); assert.equal(r.duplicates, 2); assert.deepEqual(k7.importItems(null), { added: [], duplicates: 0, skipped: [] });
  console.log('U12.2b.d kho ảnh: chữ ký, id theo nội dung đã lưu, trùng dùng lại, thu nhỏ, giới hạn, importItems: đạt');

  // ---- 2) máy chủ: /ui/tplimg/<id>
  const Server = require('../main/server');
  const SrvClass = Server.Server || Server.RemoteServer || Object.values(Server).find(v => typeof v === 'function' && v.prototype && typeof v.prototype.route === 'function');
  assert.ok(SrvClass, 'tìm lớp máy chủ');
  const srv = Object.create(SrvClass.prototype);
  Object.assign(srv, { imageFile: id => kho.fileOf(id), fontsDir: null, uiDir: path.join(tmp, 'ui'), webDir: path.join(tmp, 'web'), isLocal: ip => ip === '127.0.0.1' });
  const sent = []; srv.sendFile = (res, f) => { sent.push(f); return 'sent'; };
  const call = async (uri, viaLan) => { sent.length = 0; try { const out = await srv.route({ method: 'GET', socket: { remoteAddress: '127.0.0.1' }, viaLan: !!viaLan, headers: {} }, {}, new URL('http://x' + uri)); return { out, sent: sent.slice() }; } catch (e) { return { err: e }; } };
  let c = await call('/ui/tplimg/' + idA); assert.equal(c.out, 'sent'); assert.equal(c.sent[0], kho.fileOf(idA));
  c = await call('/ui/tplimg/' + idB); assert.equal(c.sent[0], kho.fileOf(idB));
  for (const bad of ['I_ffffffffff', '..%2Findex.json', 'I_0123456789%2F..%2Fx', 'I_ffffffffff.png', idA + '/x', '']) { c = await call('/ui/tplimg/' + bad); assert.ok(c.err && c.err.status === 404, 'id lạ -> 404: ' + bad); assert.equal(sent.length, 0); }
  c = await call('/ui/tplimg/' + idA, true); assert.equal(sent.length, 0, 'cổng LAN không phục vụ /ui/tplimg/ (không gửi file nào)');
  console.log('U12.2b.d máy chủ phục vụ /ui/tplimg/<id> (id lạ 404, LAN không có): đạt');

  // ---- 3) project: ảnh dùng + parse
  const tpl = { id: 'u_0123456789', name: 'M', group: 'Khác', bg: { type: 'solid', colors: ['#000000'] }, scenes: [{ ms: 8000, layers: [{ id: 'l1', type: 'image', src: idA, x: 50, y: 50, w: 30, h: 30 }, { id: 'l2', type: 'text', text: 'src: ' + idB }] }] };
  const data0 = { tplUser: [tpl], tplEvent: {}, decks: [] };
  assert.deepEqual([...P.imageIdsUsed(data0)], [idA], 'chỉ khoá `src` mới tính, chữ thường không tính');
  const il = kho.list().map(f => ({ id: f.id, name: f.name, file: kho.pathOf(f) })), ip = P.imagesForPack(il, data0);
  assert.equal(ip.length, 1); assert.equal(ip[0].file, kho.pathOf(kho.list().find(f => f.id === idA)));
  assert.deepEqual(P.imagesForPack(il, { tplUser: [] }), []); assert.deepEqual(P.imagesForPack(null, data0), []);
  const base = path.join(tmp, 'goi');
  const mk = (extra, media) => JSON.stringify(Object.assign({ v: 1, name: 'T', media: media || 'relative', decks: [], clips: { tabs: [] } }, extra));
  let p = P.parse(mk({ images: [{ name: 'A', file: 'media/a.png' }, { name: 'B', file: 'media/b.jpg' }] }), { baseDir: base });
  assert.ok(p.ok); assert.equal(p.project.images.length, 2); assert.equal(p.project.images[0].file, path.join(base, 'media', 'a.png'));
  p = P.parse(mk({ images: [{ file: '../a.png' }, { file: 'media/../a.png' }, { file: '/etc/a.png' }, { file: 'C:/a.png' }, { file: 'media\\\\a.png' }, { file: 'media/a.exe' }, { file: 'media/a.svg' }, { file: 'media/a.png' }, 7, null, { name: 'không file' }] }), { baseDir: base });
  assert.ok(p.ok); assert.equal(p.project.images.length, 1); assert.equal(p.dropped.images, 10); assert.equal(p.droppedTotal, 10);
  p = P.parse(mk({ images: [{ file: path.join(base, 'media', 'a.png') }] }, 'absolute'), { baseDir: base }); assert.ok(p.ok); assert.equal(p.project.images, undefined, 'file kiểu absolute: bỏ qua images');
  p = P.parse(mk({}), { baseDir: base }); assert.ok(p.ok); assert.equal('images' in p.project, false); assert.equal('images' in p.dropped, false);
  // mẫu có lớp ảnh sống sót qua làm sạch dự án
  p = P.parse(JSON.stringify({ v: 1, name: 'T', media: 'absolute', decks: [], clips: { tabs: [] }, tplUser: [tpl] }), { baseDir: base });
  assert.ok(p.ok); assert.equal(p.project.tplUser[0].scenes[0].layers[0].src, idA);

  // ---- 4) projectpack
  const dd = { decks: [], clips: { tabs: [] }, images: ip };
  assert.deepEqual(PACK.collectMedia(dd), [ip[0].file]);
  const before = JSON.stringify(dd), rw = PACK.rewriteMedia(dd, { [ip[0].file]: 'media/a.png' });
  assert.equal(JSON.stringify(dd), before); assert.equal(rw.images[0].file, 'media/a.png');
  assert.deepEqual(PACK.collectMedia({ images: [null, { file: 'tuong-doi.png' }, 5] }), []);

  // ---- 5) projectio
  let confirmInfo = null;
  const mkDeps = (store, st, extra) => Object.assign({
    store, askSave: async () => path.join(base, 'Tiec.ytp.json'), askOpen: async () => path.join(base, 'Tiec.ytp.json'),
    confirmOpen: async info => { confirmInfo = info; return true; },
    readFile: q => fs.promises.readFile(q), statSize: async q => (await fs.promises.stat(q)).size, writeFile: (pp, text) => IO.writeAtomic(fs.promises, pp, text),
    imageList: () => st.list().map(f => ({ id: f.id, name: f.name, file: st.pathOf(f) })), imageImport: items => st.importItems(items)
  }, extra || {});
  const st1 = mem({ tplUser: [tpl] }), io1 = IO.createProjectIO(mkDeps(st1, kho));
  fs.mkdirSync(base, { recursive: true });
  let s = await io1.save('Tiec', { pack: true });
  assert.ok(s.ok, JSON.stringify(s)); assert.equal(s.images, 1, 'chỉ kèm ảnh mẫu đang dùng (không kèm ảnh B)');
  const saved = JSON.parse(fs.readFileSync(path.join(base, 'Tiec.ytp.json'), 'utf8'));
  assert.equal(saved.images.length, 1); assert.ok(/^media\/[^/]+\.png$/.test(saved.images[0].file)); assert.ok(fs.existsSync(path.join(base, saved.images[0].file)));
  s = await io1.save('Tiec', { pack: false }); assert.ok(s.ok); assert.equal(s.images, undefined);
  assert.equal('images' in JSON.parse(fs.readFileSync(path.join(base, 'Tiec.ytp.json'), 'utf8')), false, 'không gói -> không có images');
  await io1.save('Tiec', { pack: true });
  const kho2 = IS.createImageStore(path.join(tmp, 'kho-may-khac')), io2 = IO.createProjectIO(mkDeps(mem({}), kho2));
  let o = await io2.open();
  assert.ok(o.ok, JSON.stringify(o)); assert.equal(confirmInfo.images, 1); assert.ok(/hình ảnh của mẫu/.test(IO.describeOpen(confirmInfo).detail));
  assert.deepEqual(o.images, { added: 1, duplicates: 0, skipped: 0 });
  assert.equal(kho2.list().length, 1); assert.equal(kho2.list()[0].id, idA, 'id giữ nguyên nên lớp ảnh của mẫu trỏ đúng ảnh');
  o = await io2.open(); assert.deepEqual(o.images, { added: 0, duplicates: 1, skipped: 0 }); assert.equal(kho2.list().length, 1);
  const keep = IS.createImageStore(path.join(tmp, 'kho-giu')); keep.add(b);
  await IO.createProjectIO(mkDeps(mem({}), keep)).open(); assert.equal(keep.list().length, 2, 'chỉ THÊM, không xoá ảnh đang có');
  // ---- 6) kho lỗi
  s = await IO.createProjectIO(mkDeps(st1, kho, { imageList: () => { throw new Error('hỏng'); } })).save('Tiec', { pack: true }); assert.ok(s.ok); assert.equal(s.images, undefined);
  await io1.save('Tiec', { pack: true });
  o = await IO.createProjectIO(mkDeps(mem({}), kho2, { imageImport: () => { throw new Error('hỏng'); } })).open(); assert.ok(o.ok); assert.equal(o.images.error, true);
  console.log('U12.2b.d ảnh đi cùng gói dự án (chỉ ảnh đang dùng, mở chỉ thêm, id giữ nguyên, kho lỗi vẫn lưu/mở): đạt');

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('tpl-image-store-test OK');
})().catch(e => { console.error(e); process.exit(1); });

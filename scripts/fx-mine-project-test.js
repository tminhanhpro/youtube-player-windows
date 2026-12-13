'use strict';
// U11.11c (node, ghi thật vào thư mục tạm) — «Của tôi» (LED FX) đi cùng gói dự án:
//  1) fxmine.importItems: chép vào kho với id mới, trùng (loại + dung lượng + tên) thì bỏ qua, tối đa 100, đuôi lạ / đường dẫn tương đối bị bỏ, blend chỉ giữ ở video;
//  2) projectpack: collectMedia + rewriteMedia có xử lý fxMine (không đụng dữ liệu gốc);
//  3) project.parse: chỉ nhận fxMine ở file gói (`relative`), chỉ `media/<tên>`; `..`, tuyệt đối, đuôi lạ bị bỏ + đếm; file cũ không có fxMine mở y như trước;
//  4) projectio: Lưu có gói -> chép file «Của tôi» vào media/ và ghi fxMine tương đối; Lưu không gói -> KHÔNG có fxMine; Mở -> chỉ THÊM vào kho, mở lần hai không nhân đôi;
//  5) kho lỗi thì dự án vẫn lưu/mở bình thường; Về mặc định không đụng kho.
const assert = require('assert'), os = require('os'), path = require('path'), fs = require('fs');
const FX = require('../main/fxmine'), PACK = require('../main/projectpack'), P = require('../main/project'), IO = require('../main/projectio');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-fxmine-'));
const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, raw: m }; };
const write = (p, n, fill) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, Buffer.alloc(n, fill == null ? 7 : fill)); return p; };
const list = d => { try { return fs.readdirSync(d).sort(); } catch (e) { return null; } };

(async () => {
  // ---- 1) importItems
  const src = path.join(tmp, 'src');
  const png = write(path.join(src, 'hoa.png'), 100, 1), mp4 = write(path.join(src, 'khoi.mp4'), 200, 2), txt = write(path.join(src, 'a.txt'), 5);
  const kho = FX.create(path.join(tmp, 'kho'));
  let r = kho.importItems([{ file: png, name: 'Hoa rơi' }, { file: mp4, name: 'Khói', blend: 'screen' }, { file: png, blend: 'screen' }, { file: txt, name: 'x' }, { file: 'tuong-doi.png', name: 'y' }, null, 5]);
  assert.equal(r.added.length, 3, 'png + mp4 + png (tên khác thì không trùng)');
  assert.equal(r.skipped.length, 4, 'đuôi lạ, tương đối, null, số đều bị bỏ');
  const items = kho.list();
  assert.equal(items.length, 3); assert.ok(items.every(i => !i.missing && /^m[0-9a-f]{12}\./.test(i.file)), 'id mới, file có thật');
  assert.equal(items.find(i => i.name === 'Khói').blend, 'screen', 'video giữ blend');
  assert.equal(items.filter(i => i.type === 'image').every(i => i.blend === ''), true, 'ảnh không có blend dù gói ghi blend');
  assert.equal(items.find(i => i.name === 'hoa').name, 'hoa', 'thiếu tên thì lấy tên file');
  r = kho.importItems([{ file: png, name: 'Hoa rơi' }, { file: mp4, name: 'Khói' }]);
  assert.equal(r.added.length, 0); assert.equal(r.duplicates, 2, 'nhập lại cùng gói không nhân đôi kho');
  assert.equal(kho.list().length, 3);
  assert.deepEqual(kho.importItems(null), { added: [], duplicates: 0, skipped: [] });
  { // trần 100
    const k2 = FX.create(path.join(tmp, 'kho2')); const many = [];
    for (let i = 0; i < 105; i++) many.push({ file: write(path.join(src, 'b' + i + '.png'), 10 + i), name: 'b' + i });
    const x = k2.importItems(many);
    assert.equal(x.added.length, 100); assert.equal(x.skipped.length, 5); assert.ok(x.skipped.every(s => s.reason === 'full'));
  }

  // ---- 2) projectpack
  const fxItems = [{ name: 'Hoa rơi', blend: '', file: png }, { name: 'Khói', blend: 'screen', file: mp4 }];
  const data = Object.assign(P.collect(mem({})), { fxMine: fxItems });
  assert.deepEqual([...PACK.collectMedia(data)].sort(), [mp4, png].sort(), 'collectMedia thấy file «Của tôi»');
  const before = JSON.stringify(data), rw = PACK.rewriteMedia(data, { [png]: 'media/hoa.png' });
  assert.equal(JSON.stringify(data), before, 'không đụng dữ liệu gốc');
  assert.equal(rw.fxMine[0].file, 'media/hoa.png'); assert.equal(rw.fxMine[1].file, mp4, 'ngoài map giữ nguyên');
  assert.deepEqual(PACK.collectMedia({ fxMine: [null, { file: 'tuong-doi.png' }, 5] }), [], 'mục lạ / tương đối không vào danh sách gói');

  // ---- 3) parse
  const base = path.join(tmp, 'goi');
  const mk = (extra, media) => JSON.stringify(Object.assign({ v: 1, name: 'T', media: media || 'relative', decks: [], clips: { tabs: [] } }, extra));
  let p = P.parse(mk({ fxMine: [{ name: 'A', file: 'media/hoa.png' }, { name: 'V', blend: 'lighten', file: 'media/khoi.mp4' }, { name: 'Ảnh', blend: 'screen', file: 'media/x.png' }] }), { baseDir: base });
  assert.ok(p.ok); assert.equal(p.project.fxMine.length, 3);
  assert.equal(p.project.fxMine[0].file, path.join(base, 'media', 'hoa.png'), 'tương đối -> tuyệt đối trong media/');
  assert.equal(p.project.fxMine[1].blend, 'lighten'); assert.equal(p.project.fxMine[2].blend, '', 'ảnh ép blend rỗng');
  p = P.parse(mk({ fxMine: [{ file: '../a.png' }, { file: 'media/../a.png' }, { file: '/etc/a.png' }, { file: 'C:/a.png' }, { file: 'C:\\a.png' }, { file: 'media\\a.png' }, { file: 'media/a.exe' }, { file: 'media/a.png' }, 7, null, { name: 'không file' }] }), { baseDir: base });
  assert.ok(p.ok); assert.equal(p.project.fxMine.length, 1, 'chỉ còn media/a.png'); assert.equal(p.dropped.fxmine, 10); assert.equal(p.droppedTotal, 10);
  p = P.parse(mk({ fxMine: [{ name: 'A', file: path.join(base, 'media', 'a.png') }] }, 'absolute'), { baseDir: base });
  assert.ok(p.ok); assert.equal(p.project.fxMine, undefined, 'file kiểu absolute: fxMine bị bỏ qua hoàn toàn');
  p = P.parse(mk({}), { baseDir: base }); assert.ok(p.ok); assert.equal('fxMine' in p.project, false, 'file cũ không có fxMine mở y như trước'); assert.equal('fxmine' in p.dropped, false);
  assert.equal(P.normFxMine('x').length, 0); assert.equal(P.normFxMine(new Array(150).fill({ file: png })).length, 100, 'tối đa 100');

  // ---- 4) projectio
  const out = path.join(tmp, 'out'); fs.mkdirSync(out, { recursive: true });
  const st = mem({});
  const khoA = FX.create(path.join(tmp, 'khoA'));
  khoA.importItems([{ file: png, name: 'Hoa rơi' }, { file: mp4, name: 'Khói', blend: 'screen' }]);
  const gone = khoA.list().find(i => i.name === 'Hoa rơi'); fs.unlinkSync(gone.path);   // một mục đã MẤT file: không được kèm
  const mkIO = (store, kho, over) => IO.createProjectIO(Object.assign({
    store, askSave: async () => path.join(out, 'T.ytp.json'), askOpen: async () => path.join(out, 'T.ytp.json'), confirmOpen: async i => { mkIO.last = i; return true; },
    readFile: p => fs.promises.readFile(p), statSize: async p => (await fs.promises.stat(p)).size, writeFile: (p, t) => IO.writeAtomic(fs.promises, p, t),
    fxmineList: () => kho.list().filter(i => !i.missing).map(i => ({ file: i.path, name: i.name, blend: i.blend })), fxmineImport: items => kho.importItems(items)
  }, over || {}));
  let res = await mkIO(st, khoA).save('T', { pack: true });
  assert.ok(res.ok, JSON.stringify(res)); assert.equal(res.fxmine, 1, 'chỉ 1 mục còn file được kèm');
  const saved = JSON.parse(fs.readFileSync(path.join(out, 'T.ytp.json'), 'utf8'));
  assert.equal(saved.media, 'relative'); assert.equal(saved.fxMine.length, 1); assert.equal(saved.fxMine[0].name, 'Khói'); assert.equal(saved.fxMine[0].blend, 'screen'); assert.ok(/^media\/[^/]+\.mp4$/.test(saved.fxMine[0].file));
  assert.ok(fs.existsSync(path.join(out, saved.fxMine[0].file)), 'file thật nằm trong media/ cạnh dự án');
  assert.equal(fs.statSync(path.join(out, saved.fxMine[0].file)).size, 200);

  // Lưu không gói: KHÔNG có fxMine
  const out2 = path.join(tmp, 'out2'); fs.mkdirSync(out2, { recursive: true });
  res = await mkIO(st, khoA, { askSave: async () => path.join(out2, 'N.ytp.json') }).save('N', {});
  assert.ok(res.ok); assert.equal(res.fxmine, undefined); assert.equal('fxMine' in JSON.parse(fs.readFileSync(path.join(out2, 'N.ytp.json'), 'utf8')), false); assert.equal(list(path.join(out2, 'media')), null);

  // Mở ở "máy khác": kho trống
  const khoB = FX.create(path.join(tmp, 'khoB')), stB = mem({});
  const ioB = mkIO(stB, khoB);
  res = await ioB.open();
  assert.ok(res.ok, JSON.stringify(res)); assert.deepEqual(res.fxmine, { added: 1, duplicates: 0, skipped: 0 });
  assert.equal(mkIO.last.fxmine, 1, 'hộp xác nhận biết có 1 hiệu ứng');
  assert.ok(IO.describeOpen(mkIO.last).detail.includes('«Của tôi»') && IO.describeOpen(mkIO.last).detail.includes('THÊM'));
  assert.equal(khoB.list().length, 1); assert.equal(khoB.list()[0].name, 'Khói'); assert.equal(khoB.list()[0].blend, 'screen'); assert.equal(khoB.list()[0].missing, false);
  res = await ioB.open();
  assert.deepEqual(res.fxmine, { added: 0, duplicates: 1, skipped: 0 }); assert.equal(khoB.list().length, 1, 'mở lần hai không nhân đôi');
  // kho có sẵn mục khác: giữ nguyên
  const khoC = FX.create(path.join(tmp, 'khoC')); khoC.importItems([{ file: png, name: 'Có sẵn' }]);
  res = await mkIO(mem({}), khoC).open(); assert.equal(khoC.list().length, 2); assert.ok(khoC.list().some(i => i.name === 'Có sẵn'), 'không xoá mục đang có');
  assert.equal(IO.describeOpen({ name: 'A', counts: {}, savedAt: '' }).detail.includes('«Của tôi»'), false, 'không có fxmine thì không nói gì');

  // ---- 5) kho lỗi: dự án vẫn lưu / mở
  res = await mkIO(mem({}), khoA, { fxmineList: () => { throw new Error('hỏng'); }, askSave: async () => path.join(out2, 'E.ytp.json') }).save('E', { pack: true });
  assert.ok(res.ok); assert.equal(res.fxmine, undefined);
  res = await mkIO(mem({}), khoB, { fxmineImport: () => { throw new Error('hỏng'); } }).open();
  assert.ok(res.ok); assert.equal(res.fxmine.error, true); assert.equal(res.fxmine.added, 0);
  // thiếu deps (bản cũ / test cũ) vẫn chạy
  const io0 = IO.createProjectIO({ store: mem({}), askSave: async () => path.join(out2, 'Z.ytp.json'), askOpen: async () => path.join(out, 'T.ytp.json'), confirmOpen: async () => true, readFile: p => fs.promises.readFile(p), statSize: async p => (await fs.promises.stat(p)).size, writeFile: (p, t) => IO.writeAtomic(fs.promises, p, t) });
  res = await io0.open(); assert.ok(res.ok); assert.equal(res.fxmine, undefined);

  // ---- 6) Về mặc định không đụng kho
  const SR = require('../main/settingsreset');
  assert.ok(!SR.KEYS.some(k => /fxmine/i.test(k)), 'khoá Về mặc định không có kho «Của tôi»');
  assert.ok(fs.readFileSync(path.join(__dirname, '..', 'main', 'settingsreset.js'), 'utf8').includes('kho «Của tôi»'), 'ghi rõ trong mã');

  // ---- 7) tài liệu + plan + package
  const rd = x => fs.readFileSync(path.join(__dirname, '..', x), 'utf8');
  const doc = rd('HUONG_DAN_WINDOWS.md'), plan = rd('plan_updater_v2.md'), pkg = rd('package.json');
  assert.ok(doc.includes('## U11.11c — LED FX «Của tôi»: đi cùng gói dự án'), 'thiếu mục tài liệu U11.11c');
  const d = doc.slice(doc.indexOf('## U11.11c'));
  for (const k of ['Gói file', 'fxMine', 'THÊM vào kho', 'không nhân đôi', 'Hoàn tác mở dự án không xoá', 'Về mặc định', 'Chưa thử trên Windows thật']) assert.ok(d.includes(k), 'mục U11.11c thiếu: ' + k);
  assert.ok(!/chưa kèm vào gói dự án \(U11\.11c\)/.test(doc), 'không còn câu hẹn U11.11c');
  assert.ok(/- \[x\] \*\*U11\.11c /.test(plan) && /- \[x\] \*\*U11\.11 — /.test(plan), 'plan đã tick U11.11c và U11.11');
  assert.ok(pkg.includes('fx-mine-project-test.js'), 'đã vào package.json');

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('fx-mine-project-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

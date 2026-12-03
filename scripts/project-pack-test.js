'use strict';
// GĐ20.3 (node, ghi thật vào thư mục tạm) — main/projectpack.js + Lưu/Mở dự án có gói media:
//  1) thuần: collectMedia (bộ bài + clip, mỗi file một lần), rewriteMedia (không đụng bản gốc), resolveRelative (chỉ nhận `media/<tên>`; `..`, tuyệt đối, ổ đĩa, `\`, tên lạ bị từ chối), uniqueName;
//  2) pack: chép thật, đúng nội dung + giờ sửa, tên trùng -> `tên (2).ext`, KHÔNG ghi đè file có sẵn, lưu lần hai dùng lại (không chép lại), file nguồn mất thì giữ đường dẫn cũ;
//  3) huỷ giữa chừng (file lớn, huỷ khi đang chép): không còn file .part / file mới / thư mục media do lần này tạo; file có sẵn từ trước còn nguyên; hết chỗ -> NO_SPACE, không chép gì; lỗi chép -> COPY và dọn sạch;
//  4) projectio: Lưu kèm file -> ghi file dự án (media:'relative', đường dẫn `media/…`) CHỈ SAU khi chép xong; huỷ thì file dự án cũ còn nguyên; thanh tiến độ đi đúng thứ tự; counts đúng;
//  5) Mở: dời cả thư mục sang chỗ khác (cùng thư mục) -> mở ra đường dẫn tuyệt đối đúng chỗ mới, file có thật; file dự án độc hại (`..`, tuyệt đối khác, `\`) bị bỏ + đếm, không bao giờ trỏ ra ngoài media;
//  6) lưu kiểu cũ (không gói) vẫn y như 20.2 (media:'absolute', không tạo thư mục media).
const assert = require('assert'), os = require('os'), path = require('path'), fs = require('fs');
const PACK = require('../main/projectpack'), P = require('../main/project'), IO = require('../main/projectio');
const { Decks } = require('../main/decks'), { Clips } = require('../main/clips');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-pack-'));
const rm = d => { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) { /* thôi */ } };
const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, raw: m }; };
const write = (p, n, fill) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, Buffer.alloc(n, fill == null ? 7 : fill)); return p; };
const list = d => { try { return fs.readdirSync(d).sort(); } catch (e) { return null; } };

(async () => {
  // ---- 1) thuần
  const abs = (...a) => path.join(tmp, 'src', ...a);
  const songA = abs('nhac', 'Bài A.mp3'), songB = abs('nhac2', 'Bài A.mp3'), vid = abs('clip', 'cuoi.mp4'), img = abs('anh', 'bg.png'), gone = abs('nhac', 'mat.mp3');
  const st = mem({});
  const decks = new Decks(st), clips = new Clips(st);
  const d1 = decks.create('Tiệc', '🎉').deck.id;
  for (const f of [songA, songB, gone, songA]) decks.addCard(d1, { type: 'local', file: f, label: 'x', mode: 'now' });   // songA hai lần
  const tab = clips.list().tabs[0].id;
  clips.clipSet(tab, 0, { type: 'local', file: vid }); clips.clipSet(tab, 1, { type: 'image', file: img }); clips.clipSet(tab, 2, { type: 'local', file: vid });   // vid hai lần
  clips.clipSet(tab, 3, { type: 'fx', fxId: 'wave' });
  const data = P.collect(st);
  const media = PACK.collectMedia(data);
  assert.deepEqual([...media].sort(), [gone, img, songA, songB, vid].sort(), 'đủ 5 file khác nhau, mỗi file một lần (kể cả file đã mất; clip fx không có file)');
  assert.deepEqual(PACK.collectMedia({}), []); assert.deepEqual(PACK.collectMedia(null), []); assert.deepEqual(PACK.collectMedia({ decks: [{ cards: [{ type: 'local', file: 'tuong-doi.mp3' }, { type: 'yt', file: abs('x.mp3') }] }] }), [], 'đường dẫn tương đối / loại khác không tính');
  const map = { [songA]: 'media/Bài A.mp3', [vid]: 'media/cuoi.mp4' };
  const before = JSON.stringify(data), rw = PACK.rewriteMedia(data, map);
  assert.equal(JSON.stringify(data), before, 'không đụng dữ liệu gốc');
  assert.ok(JSON.stringify(rw).includes('media/Bài A.mp3') && JSON.stringify(rw).includes('media/cuoi.mp4') && JSON.stringify(rw).includes(img.replace(/\\/g, '\\\\')), 'đường dẫn trong map đổi, ngoài map giữ');
  assert.equal(rw.decks[0].cards.filter(c => c.file === 'media/Bài A.mp3').length, 2, 'cả hai lá bài cùng file đều đổi');

  const base = path.join(tmp, 'proj');
  assert.equal(PACK.resolveRelative('media/a.mp3', base), path.join(base, 'media', 'a.mp3'));
  for (const bad of ['../a.mp3', 'media/../a.mp3', 'media/../../a.mp3', '/etc/passwd', 'C:/x/a.mp3', 'C:\\x\\a.mp3', 'media\\a.mp3', 'media/sub/a.mp3', 'media//a.mp3', 'media/', 'media', '', 'Media/a.mp3', 'media/a:b.mp3', 'media/a.mp3 ', 'media/a.', 'media/con.mp3', 'media/..', 'media/.', 'x/a.mp3', 'media/a\u0000.mp3']) assert.equal(PACK.resolveRelative(bad, base), null, 'từ chối: ' + JSON.stringify(bad));
  assert.equal(PACK.resolveRelative(5, base), null); assert.equal(PACK.resolveRelative('media/a.mp3', ''), null); assert.equal(PACK.resolveRelative('media/a.mp3', undefined), null);
  { const t = new Set(); assert.equal(PACK.uniqueName('a.mp3', t), 'a.mp3'); assert.equal(PACK.uniqueName('A.MP3', t), 'A (2).MP3', 'không phân biệt hoa/thường'); assert.equal(PACK.uniqueName('a.mp3', t), 'a (3).mp3');
    assert.equal(PACK.uniqueName('x:y*z?.mp4', new Set()), 'x_y_z_.mp4'); assert.equal(PACK.uniqueName('con.mp3', new Set()), '_con.mp3'); assert.equal(PACK.uniqueName('', new Set()), 'file'); assert.ok(PACK.uniqueName('n'.repeat(300) + '.mp3', new Set()).length <= 120, 'tên dài bị cắt'); assert.ok(PACK.uniqueName('n'.repeat(300) + '.mp3', new Set()).endsWith('.mp3'), 'giữ đuôi'); }

  // ---- 2) pack thật
  for (const f of [songA, songB, vid, img]) write(f, 1000 + f.length, f.length);   // `gone` không tạo
  const dir = path.join(tmp, 'out', 'media');
  const prog = [];
  let r = await PACK.pack({ files: media, dir, onProgress: i => prog.push(i) });
  assert.equal(r.ok, true); assert.equal(r.copied, 4); assert.equal(r.reused, 0); assert.deepEqual(r.missing, [gone], 'file mất được báo, không chép');
  assert.equal(Object.keys(r.map).length, 4); assert.ok(!(gone in r.map), 'file mất không có trong map -> giữ đường dẫn cũ');
  assert.deepEqual(list(dir), ['Bài A (2).mp3', 'Bài A.mp3', 'bg.png', 'cuoi.mp4'].sort(), 'hai file cùng tên Bài A.mp3 thành 2 file, không ghi đè; không còn .part');
  for (const [src, rel] of Object.entries(r.map)) { const dst = path.join(dir, rel.split('/')[1]); assert.ok(rel.startsWith('media/') && rel.split('/').length === 2, rel); assert.ok(fs.readFileSync(src).equals(fs.readFileSync(dst)), 'nội dung giống hệt: ' + rel); assert.ok(Math.abs(fs.statSync(src).mtimeMs - fs.statSync(dst).mtimeMs) < 2000, 'giữ giờ sửa'); }
  assert.equal(r.bytes, [songA, songB, vid, img].reduce((n, f) => n + fs.statSync(f).size, 0));
  assert.equal(prog[0].phase, 'start'); assert.equal(prog[prog.length - 1].phase, 'done'); assert.equal(prog[prog.length - 1].done, 4); assert.equal(prog[prog.length - 1].total, 4);
  assert.ok(prog.every((p, i) => i === 0 || p.bytes >= prog[i - 1].bytes && p.done >= prog[i - 1].done), 'tiến độ chỉ tăng'); assert.equal(prog[prog.length - 1].bytes, r.bytes);
  // lưu lần hai: dùng lại, không chép
  const mt = fs.statSync(path.join(dir, 'cuoi.mp4')).mtimeMs; const r2 = await PACK.pack({ files: media, dir });
  assert.equal(r2.ok, true); assert.equal(r2.copied, 0); assert.equal(r2.reused, 4); assert.equal(r2.bytes, 0); assert.deepEqual(r2.map, r.map, 'cùng file -> cùng tên trong media'); assert.equal(fs.statSync(path.join(dir, 'cuoi.mp4')).mtimeMs, mt, 'không chạm file đã có');
  // file cùng tên nhưng KHÁC nội dung có sẵn: không ghi đè, cấp tên mới
  write(vid, 5000, 9); fs.utimesSync(vid, new Date(), new Date(Date.now() + 60000));
  const before2 = fs.readFileSync(path.join(dir, 'cuoi.mp4')); const r3 = await PACK.pack({ files: [vid], dir });
  assert.equal(r3.ok, true); assert.equal(r3.map[vid], 'media/cuoi (2).mp4'); assert.ok(fs.readFileSync(path.join(dir, 'cuoi.mp4')).equals(before2), 'file cũ nguyên vẹn'); assert.ok(fs.existsSync(path.join(dir, 'cuoi (2).mp4')));
  // không có file nào để chép: không tạo thư mục media
  const dirEmpty = path.join(tmp, 'empty', 'media'); const r4 = await PACK.pack({ files: [gone], dir: dirEmpty }); assert.equal(r4.ok, true); assert.equal(r4.copied, 0); assert.equal(fs.existsSync(dirEmpty), false, 'chỉ có file mất: không tạo thư mục rỗng'); assert.deepEqual((await PACK.pack({ files: [], dir: dirEmpty })).map, {});

  // ---- 3) huỷ / lỗi: dọn sạch
  const big1 = write(abs('big', 'a.mp4'), 8 * 1024 * 1024, 1), big2 = write(abs('big', 'b.mp4'), 8 * 1024 * 1024, 2), small = write(abs('big', 'c.mp3'), 100, 3);
  { const d = path.join(tmp, 'cancel1', 'media'); let calls = 0, sawPart = false;   // huỷ khi đang chép dở file lớn đầu tiên (isCancelled được hỏi mỗi đoạn 1 MB)
    const res = await PACK.pack({ files: [small, big1, big2], dir: d, isCancelled: () => { if (++calls > 8) { sawPart = sawPart || (list(d) || []).some(n => n.endsWith('.part')); return true; } return false; } });
    assert.deepEqual(res, { ok: false, reason: 'CANCEL' }); assert.ok(sawPart, 'lúc huỷ đang có file .part chép dở'); assert.equal(fs.existsSync(d), false, 'thư mục media do lần này tạo ra bị xoá hết, không còn .part, không còn file đã chép xong'); }
  { const d = path.join(tmp, 'cancel2', 'media'); write(path.join(d, 'cu.txt'), 10);   // thư mục có sẵn + file có sẵn: huỷ thì chỉ xoá phần MỚI
    let n = 0; const res = await PACK.pack({ files: [small, big1], dir: d, isCancelled: () => ++n > 3 });
    assert.equal(res.reason, 'CANCEL'); assert.deepEqual(list(d), ['cu.txt'], 'file có sẵn còn, file mới / .part đã xoá'); }
  { const d = path.join(tmp, 'cancel3', 'media'); const res = await PACK.pack({ files: [small], dir: d, isCancelled: () => true }); assert.equal(res.reason, 'CANCEL'); assert.equal(fs.existsSync(d), false, 'huỷ trước khi chép: không tạo gì'); }
  { const d = path.join(tmp, 'nospace', 'media'); const fake = { ...fs, promises: { ...fs.promises, statfs: async () => ({ bavail: 10, bsize: 1024 }) } };
    const res = await PACK.pack({ files: [small, big1], dir: d, fs: fake }); assert.equal(res.ok, false); assert.equal(res.reason, 'NO_SPACE'); assert.ok(res.detail.need > res.detail.free); assert.equal(fs.existsSync(d), false, 'hết chỗ: chưa chép gì'); }
  { const d = path.join(tmp, 'copyfail', 'media'); let n = 0;   // lỗi đọc giữa chừng -> COPY, dọn sạch
    const fake = { ...fs, createReadStream: (p, o) => { if (++n === 2) { const { Readable } = require('stream'); return new Readable({ read() { this.destroy(Object.assign(new Error('EIO'), { code: 'EIO' })); } }); } return fs.createReadStream(p, o); } };
    const res = await PACK.pack({ files: [small, big1], dir: d, fs: fake }); assert.equal(res.ok, false); assert.equal(res.reason, 'COPY'); assert.equal(fs.existsSync(d), false, 'lỗi chép: dọn sạch cả file đã chép xong của lần này'); }
  { const d = path.join(tmp, 'enospc', 'media'); const { Readable } = require('stream');
    const fake = { ...fs, createReadStream: () => new Readable({ read() { this.destroy(Object.assign(new Error('full'), { code: 'ENOSPC' })); } }) };
    assert.equal((await PACK.pack({ files: [small], dir: d, fs: fake })).reason, 'NO_SPACE', 'ENOSPC giữa chừng cũng báo hết chỗ'); }
  { const d = path.join(tmp, 'cbthrow', 'media'); const res = await PACK.pack({ files: [small], dir: d, onProgress: () => { throw new Error('ui lỗi'); } }); assert.equal(res.ok, true, 'giao diện báo tiến độ lỗi không làm hỏng việc chép'); }

  // ---- 4) projectio: Lưu kèm file
  const mkStore = () => { const s = mem({ volume: 70 }); const dk = new Decks(s), cl = new Clips(s); const id = dk.create('Tiệc', '🎉').deck.id; dk.addCard(id, { type: 'local', file: songA, label: 'A', mode: 'now' }); dk.addCard(id, { type: 'local', file: gone, label: 'M', mode: 'now' }); const t = cl.list().tabs[0].id; cl.clipSet(t, 0, { type: 'local', file: vid }); cl.clipSet(t, 1, { type: 'image', file: img }); return s; };
  const cancelAfter = (h, bytes, onFirst) => ({ ...fs, createReadStream: (p, o) => { const rs = fs.createReadStream(p, o); let n = 0, first = true; rs.on('data', ch => { n += ch.length; if (n >= bytes) { if (first && onFirst) onFirst(); first = false; h.io.cancel(); } }); return rs; } });   // huỷ giữa lúc đang chép (đoạn dữ liệu thứ nhất của mỗi file đủ `bytes`)
  const mkIO = (store, o) => { o = o || {}; const log = { prog: [], applied: [] };
    const io = IO.createProjectIO({ store, fs: o.fs, askSave: async () => o.savePath, askOpen: async () => o.openPath, confirmOpen: async info => { log.confirm = info; return true; },
      readFile: p => fs.promises.readFile(p), statSize: async p => (await fs.promises.stat(p)).size, writeFile: (p, t) => IO.writeAtomic(fs.promises, p, t), onProgress: i => { log.prog.push(i); if (o.onProg) o.onProg(i, io); }, onApplied: r => log.applied.push(r) });
    if (o.holder) o.holder.io = io; return { io, log }; };
  const proj1 = path.join(tmp, 'D1', 'Cuoi.ytp.json'); fs.mkdirSync(path.dirname(proj1), { recursive: true });
  const S1 = mkStore(); fs.utimesSync(songA, new Date(), new Date(Date.now() - 86400000));
  { const { io, log } = mkIO(S1, { savePath: proj1 }); const res = await io.save('Cưới', { pack: true });
    assert.equal(res.ok, true); assert.equal(res.path, proj1); assert.deepEqual(res.packed, { copied: 3, reused: 0, missing: 1, bytes: [songA, vid, img].reduce((n, f) => n + fs.statSync(f).size, 0) }); assert.equal(res.counts.clips, 2); assert.equal(res.counts.cards, 2);
    const j = JSON.parse(fs.readFileSync(proj1, 'utf8')); assert.equal(j.media, 'relative'); const files = [...j.decks[0].cards.map(c => c.file), ...j.clips.tabs[0].slots.filter(Boolean).map(c => c.file)];
    assert.ok(files.includes('media/Bài A.mp3') && files.includes('media/cuoi.mp4') && files.includes('media/bg.png'), 'ghi đường dẫn tương đối'); assert.ok(files.includes(gone), 'file mất giữ đường dẫn tuyệt đối');
    assert.deepEqual(list(path.join(path.dirname(proj1), 'media')), ['Bài A.mp3', 'bg.png', 'cuoi.mp4'].sort()); assert.equal(res.bytes, fs.statSync(proj1).size);
    assert.ok(log.prog.length >= 2 && log.prog[0].phase === 'start'); }
  // lưu kiểu cũ: không tạo thư mục media, media:'absolute'
  { const p0 = path.join(tmp, 'D0', 'Cu.ytp.json'); fs.mkdirSync(path.dirname(p0), { recursive: true }); const { io, log } = mkIO(S1, { savePath: p0 }); const res = await io.save('Cũ'); assert.equal(res.ok, true); assert.equal(res.packed, undefined);
    assert.equal(JSON.parse(fs.readFileSync(p0, 'utf8')).media, 'absolute'); assert.equal(fs.existsSync(path.join(path.dirname(p0), 'media')), false); assert.equal(log.prog.length, 0, 'không gói thì không có tiến độ');
    const j = JSON.parse(fs.readFileSync(p0, 'utf8')); assert.ok(j.decks[0].cards[0].file === songA, 'đường dẫn tuyệt đối như 20.2'); }
  // huỷ giữa lúc gói: file dự án CŨ còn nguyên, media không để dở
  { const p2 = path.join(tmp, 'D2', 'Cu.ytp.json'); fs.mkdirSync(path.dirname(p2), { recursive: true }); fs.writeFileSync(p2, 'NỘI DUNG CŨ');
    const S2 = mem({}); const dk = new Decks(S2); const id = dk.create('B', '🎉').deck.id; dk.addCard(id, { type: 'local', file: big1, label: 'a', mode: 'now' }); dk.addCard(id, { type: 'local', file: big2, label: 'b', mode: 'now' });
    const h = {}; const { io } = mkIO(S2, { savePath: p2, holder: h, fs: cancelAfter(h, 1024 * 1024) });
    const res = await io.save('Huỷ', { pack: true }); assert.deepEqual(res, { ok: false, reason: 'CANCEL', stage: 'pack' }); assert.equal(fs.readFileSync(p2, 'utf8'), 'NỘI DUNG CŨ', 'huỷ: file dự án cũ nguyên vẹn');
    assert.equal(fs.existsSync(path.join(path.dirname(p2), 'media')), false, 'huỷ: không để lại thư mục media dở'); assert.deepEqual(list(path.dirname(p2)), ['Cu.ytp.json'], 'không còn .tmp/.part'); }
  { const { io } = mkIO(mem({}), {}); assert.equal(io.cancel(), false, 'không có gì đang gói: cancel trả false'); }
  // hết chỗ / lỗi chép -> lý do riêng, file dự án không ghi
  { const p3 = path.join(tmp, 'D3', 'x.ytp.json'); fs.mkdirSync(path.dirname(p3), { recursive: true }); const bad = mem({}); const dk = new Decks(bad); const id = dk.create('B', '🎉').deck.id; dk.addCard(id, { type: 'local', file: small, label: 'a', mode: 'now' });
    const orig = PACK.pack; PACK.pack = async () => ({ ok: false, reason: 'NO_SPACE' });
    try { const { io } = mkIO(bad, { savePath: p3 }); assert.deepEqual(await io.save('x', { pack: true }), { ok: false, reason: 'NO_SPACE', stage: 'pack' }); PACK.pack = async () => ({ ok: false, reason: 'COPY' }); assert.deepEqual(await io.save('x', { pack: true }), { ok: false, reason: 'COPY', stage: 'pack' }); } finally { PACK.pack = orig; }
    assert.equal(fs.existsSync(p3), false, 'lỗi gói: không ghi file dự án'); }
  // bấm dồn khi đang gói: Lưu lần hai bị BUSY, rồi huỷ được; sau đó Lưu lại bình thường
  { const p4 = path.join(tmp, 'D4', 'x.ytp.json'); fs.mkdirSync(path.dirname(p4), { recursive: true }); const S4 = mem({}); const dk = new Decks(S4); const id = dk.create('B', '🎉').deck.id; dk.addCard(id, { type: 'local', file: big1, label: 'a', mode: 'now' });
    const h = {}; let second = null; const { io } = mkIO(S4, { savePath: p4, holder: h, fs: cancelAfter(h, 1024 * 1024, () => { second = h.io.save('y', { pack: true }); }) });
    const res = await io.save('x', { pack: true }); assert.deepEqual(await second, { ok: false, reason: 'BUSY' }, 'đang gói thì lệnh Lưu thứ hai bị từ chối'); assert.equal(res.reason, 'CANCEL'); assert.equal(fs.existsSync(p4), false);
    const again = await io.save('x'); assert.equal(again.ok, true, 'sau khi huỷ Lưu lại được (không kẹt BUSY)'); }

  // ---- 5) Mở: dời cả thư mục sang chỗ khác
  const moved = path.join(tmp, 'D1-moved'); fs.renameSync(path.dirname(proj1), moved);
  { const S5 = mem({ volume: 33 }); const proj = path.join(moved, 'Cuoi.ytp.json'); const { io, log } = mkIO(S5, { openPath: proj }); const res = await io.open();
    assert.equal(res.ok, true); assert.equal(log.confirm.media, 'relative'); assert.ok(IO.describeOpen(log.confirm).detail.includes('thư mục «media»'), 'hộp xác nhận nói rõ dự án có gói file');
    const d = P.collect(S5), got = PACK.collectMedia(d).sort();
    assert.deepEqual(got, [gone, path.join(moved, 'media', 'Bài A.mp3'), path.join(moved, 'media', 'bg.png'), path.join(moved, 'media', 'cuoi.mp4')].sort(), 'đường dẫn tuyệt đối trỏ vào thư mục media ở chỗ MỚI');
    for (const f of got) if (f !== gone) assert.ok(fs.existsSync(f), 'file có thật: ' + f);
    assert.equal(S5.raw.volume, 33, 'cài đặt khác không đổi'); assert.equal(res.droppedTotal, 0); assert.equal(res.counts.clips, 2);
    // clip lên lưới nhìn thấy file (không bị mất)
    const view = new Clips(S5).list().tabs[0].slots.filter(Boolean); assert.ok(view.every(c => c.missing === false), 'clip không bị đánh dấu mất'); }
  // dự án 'relative' mà không có thư mục media: mở được, ô thành "mất" chứ không bị bỏ
  { const solo = path.join(tmp, 'solo'); fs.mkdirSync(solo); fs.copyFileSync(path.join(moved, 'Cuoi.ytp.json'), path.join(solo, 'Cuoi.ytp.json'));
    const S6 = mem({}); const { io } = mkIO(S6, { openPath: path.join(solo, 'Cuoi.ytp.json') }); const res = await io.open(); assert.equal(res.ok, true); assert.equal(res.droppedTotal, 0, 'thiếu thư mục media: giữ ô, không bỏ'); assert.ok(new Clips(S6).list().tabs[0].slots.filter(Boolean).every(c => c.missing === true), 'ô hiện Bị mất'); }

  // ---- 6) file dự án độc hại: không trỏ ra ngoài media
  { const evil = JSON.parse(fs.readFileSync(path.join(moved, 'Cuoi.ytp.json'), 'utf8'));
    evil.decks[0].cards = ['../../etc/a.mp3', '/etc/b.mp3', 'media/../../c.mp3', 'media\\d.mp3', 'C:/Windows/e.mp3', 'media/sub/f.mp3', 'media/ok.mp3'].map((f, i) => ({ id: 'c' + 'abcdefg'.slice(0, 5) + i, type: 'local', file: f, label: 'x', mode: 'now' }));
    const r = P.parse(JSON.stringify(evil), { baseDir: path.join(tmp, 'safe') }); assert.equal(r.ok, true);
    const files = r.project.decks[0].cards.map(c => c.file); assert.ok(files.includes(path.join(tmp, 'safe', 'media', 'ok.mp3')), 'đường dẫn đúng dạng được nhận');
    assert.ok(files.includes('/etc/b.mp3') || process.platform === 'win32', 'đường dẫn đã tuyệt đối giữ nguyên (như dự án kiểu cũ: là đường dẫn máy này, không phải thoát thư mục)');
    for (const f of files) assert.ok(!f.includes('..') && !/[\\]/.test(f) || process.platform === 'win32', 'không đường dẫn nào chứa .. : ' + f);
    assert.ok(r.dropped.cards >= 4, 'các đường dẫn tương đối lạ bị bỏ và đếm (' + r.dropped.cards + ')'); assert.ok(r.droppedTotal >= 4);
    const noBase = P.parse(JSON.stringify(evil)); assert.ok(noBase.project.decks[0].cards.every(c => !c.file.startsWith(path.join(tmp, 'safe'))), 'không có baseDir: mọi đường dẫn tương đối bị bỏ'); assert.ok(noBase.dropped.cards >= 5); }
  // media:'absolute' với đường dẫn tương đối: vẫn bị bỏ như 20.2 (không tự "hiểu" thành tương đối)
  { const j = JSON.parse(fs.readFileSync(path.join(moved, 'Cuoi.ytp.json'), 'utf8')); j.media = 'absolute'; const r = P.parse(JSON.stringify(j), { baseDir: moved }); assert.equal(r.media, 'absolute'); assert.ok(r.dropped.cards + r.dropped.clips >= 3, 'file kiểu absolute mà có đường dẫn tương đối: bỏ'); }

  rm(tmp);
  console.log('20.3 Gói media (projectpack.js): thu thập + đổi đường dẫn, chỉ nhận media/<tên> (chặn .., tuyệt đối, \\), chép thật giữ nội dung + giờ, tên trùng không ghi đè, lưu lần hai dùng lại, huỷ/hết chỗ/lỗi chép dọn sạch, file dự án ghi sau cùng, dời thư mục vẫn mở đúng, file dự án độc hại không thoát khỏi media: đạt');
})().catch(e => { console.error(e); rm(tmp); process.exit(1); });

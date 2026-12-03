'use strict';
// GĐ21G.2 — main/recorder.js (bộ ghi file phía main): nối từng mảnh thẳng vào file, đúng thứ tự, một bản ghi một lúc, không ghi đè, lỗi ghi, bỏ rơi.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { EventEmitter } = require('events');
const R = require('../main/recorder');

/** Hệ file giả trong RAM: stream thật sự bắt chước fs.WriteStream (sự kiện 'open'/'error', write có callback). */
function fakeFs(opt) {
  opt = opt || {};
  const files = new Map(), log = { opened: [], unlinked: [], mkdirs: [], ended: [] };
  const env = {
    dir: () => opt.dir === undefined ? 'C:\\Videos\\Youtube Player' : opt.dir,
    mkdir: async d => { log.mkdirs.push(d); if (opt.mkdirFail) throw new Error('EACCES'); },
    join: (d, n) => d + '\\' + n,
    unlink: async f => { log.unlinked.push(f); files.delete(f); },
    now: () => (opt.clock ? opt.clock.t : new Date(2026, 11, 3, 9, 5, 7).getTime()),
    idleMs: opt.idleMs,
    createWriteStream: f => {
      const s = new EventEmitter(); s.file = f; s.parts = [];
      s.write = (b, cb) => {
        const n = (s.nWrite = (s.nWrite || 0) + 1);
        const delay = opt.delay ? opt.delay(n) : 0;
        setTimeout(() => {
          if (opt.writeFail && opt.writeFail(n)) return cb(new Error('ENOSPC'));
          files.get(f).push(Buffer.from(b)); cb();
        }, delay);
        return true;
      };
      s.end = cb => { log.ended.push(f); setImmediate(() => { if (cb) cb(); }); };
      setImmediate(() => {
        if (files.has(f) || (opt.existing && opt.existing.includes(f))) { const e = new Error('EEXIST'); e.code = 'EEXIST'; return s.emit('error', e); }
        if (opt.openFail) { const e = new Error('EACCES'); e.code = 'EACCES'; return s.emit('error', e); }
        files.set(f, []); log.opened.push(f); s.emit('open');
      });
      s.breakLater = () => { const e = new Error('EIO'); e.code = 'EIO'; s.emit('error', e); };
      opt.onStream && opt.onStream(s);
      return s;
    }
  };
  return { env, files, log, content: f => Buffer.concat(files.get(f) || []) };
}
const buf = (n, seed) => { const b = Buffer.alloc(n); for (let i = 0; i < n; i++) b[i] = (i * 7 + (seed || 0)) & 255; return b; };

(async () => {
  // tên file + đổi dữ liệu IPC
  assert.equal(R.fileName(new Date(2026, 11, 3, 9, 5, 7).getTime(), 'mp4', 1), 'Ghi-hinh_2026-12-03_09-05-07.mp4');
  assert.equal(R.fileName(new Date(2026, 0, 2, 23, 59, 0).getTime(), 'webm', 3), 'Ghi-hinh_2026-01-02_23-59-00-3.webm');
  assert.ok(!/[<>:"/\\|?*]/.test(R.fileName(Date.now(), 'mp4', 2)), 'không có ký tự cấm của Windows');
  const ab = new Uint8Array([1, 2, 3, 4]).buffer;
  assert.ok(R.toBuffer(ab).equals(Buffer.from([1, 2, 3, 4]))); assert.ok(R.toBuffer(new Uint8Array(ab, 1, 2)).equals(Buffer.from([2, 3])));
  assert.ok(R.toBuffer(Buffer.from('ab')).equals(Buffer.from('ab')));
  for (const bad of [null, undefined, 'abc', 5, {}, [1, 2]]) assert.equal(R.toBuffer(bad), null, String(bad));
  console.log('21G.2 fileName / toBuffer: đạt');

  // đường chính: mở → ghi nhiều mảnh → dừng; nội dung file = ghép các mảnh theo thứ tự
  { const f = fakeFs(), rec = R.createRecorderSink(f.env);
    assert.equal(rec.state().active, false);
    const s = await rec.start({ ext: 'mp4' }); assert.equal(s.ok, true);
    assert.equal(s.name, 'Ghi-hinh_2026-12-03_09-05-07.mp4'); assert.equal(s.file, 'C:\\Videos\\Youtube Player\\' + s.name); assert.ok(/^[0-9a-f]{24}$/.test(s.id));
    assert.deepEqual(f.log.mkdirs, ['C:\\Videos\\Youtube Player']);
    assert.equal(rec.state().active, true); assert.equal(rec.state().file, s.file);
    const parts = [buf(1000, 1), buf(2500, 2), buf(1, 3)];
    let r = await rec.chunk(s.id, parts[0].buffer.slice(parts[0].byteOffset, parts[0].byteOffset + parts[0].length)); assert.deepEqual(r, { ok: true, bytes: 1000 });
    r = await rec.chunk(s.id, new Uint8Array(parts[1])); assert.deepEqual(r, { ok: true, bytes: 3500 });
    r = await rec.chunk(s.id, parts[2]); assert.deepEqual(r, { ok: true, bytes: 3501 });
    r = await rec.chunk(s.id, new ArrayBuffer(0)); assert.deepEqual(r, { ok: true, bytes: 3501 }, 'mảnh rỗng bỏ qua');
    assert.equal(rec.state().bytes, 3501);
    const done = await rec.stop(s.id); assert.deepEqual(done, { ok: true, file: s.file, bytes: 3501, removed: false });
    assert.ok(f.content(s.file).equals(Buffer.concat(parts)), 'file = các mảnh nối đúng thứ tự');
    assert.deepEqual(f.log.ended, [s.file]); assert.deepEqual(f.log.unlinked, []); assert.equal(rec.state().active, false);
    assert.deepEqual(await rec.stop(s.id), { ok: false, why: 'noid' }, 'dừng lần hai');
    assert.deepEqual(await rec.chunk(s.id, buf(5)), { ok: false, why: 'noid' }, 'ghi sau khi dừng');
  }
  console.log('21G.2 mở → ghi các mảnh → dừng, nội dung đúng: đạt');

  // đầu vào sai
  { const f = fakeFs(), rec = R.createRecorderSink(f.env);
    for (const ext of ['mkv', 'MP4', '../x.mp4', '', null, undefined, 5, 'mp4 ']) assert.deepEqual(await rec.start({ ext }), { ok: false, why: 'ext' }, String(ext));
    assert.deepEqual(await rec.start(), { ok: false, why: 'ext' }); assert.deepEqual(await rec.start({ path: 'C:\\x.mp4' }), { ok: false, why: 'ext' });
    assert.equal(f.log.opened.length, 0, 'không mở file nào');
    const s = await rec.start({ ext: 'webm', path: 'C:\\Windows\\evil.exe', file: '..\\..\\x', dir: 'C:\\' }); assert.equal(s.ok, true);
    assert.ok(s.file.startsWith('C:\\Videos\\Youtube Player\\Ghi-hinh_') && s.file.endsWith('.webm'), 'đường dẫn do main đặt, không nghe renderer: ' + s.file);
    assert.deepEqual(await rec.chunk('sai', buf(3)), { ok: false, why: 'noid' }); assert.deepEqual(await rec.chunk(undefined, buf(3)), { ok: false, why: 'noid' });
    assert.deepEqual(await rec.chunk(s.id, 'chuỗi'), { ok: false, why: 'data' }); assert.deepEqual(await rec.chunk(s.id, null), { ok: false, why: 'data' }); assert.deepEqual(await rec.chunk(s.id, { length: 3 }), { ok: false, why: 'data' });
    assert.deepEqual(await rec.chunk(s.id, new Uint8Array(R.MAX_CHUNK + 1)), { ok: false, why: 'toobig' });
    assert.equal(rec.state().active, true, 'mảnh sai không làm hỏng bản ghi'); assert.deepEqual(await rec.chunk(s.id, buf(10)), { ok: true, bytes: 10 });
    assert.deepEqual(await rec.stop('sai'), { ok: false, why: 'noid' }); assert.equal(rec.state().active, true, 'dừng sai id không dừng được');
    assert.equal((await rec.stop(s.id)).ok, true);
  }
  console.log('21G.2 đuôi file trắng, đường dẫn không nghe renderer, mảnh sai bị từ chối: đạt');

  // thư mục / mở file lỗi
  { for (const [opt, why] of [[{ dir: '' }, 'dir'], [{ mkdirFail: true }, 'dir'], [{ openFail: true }, 'open']]) {
      const f = fakeFs(opt), rec = R.createRecorderSink(f.env); assert.deepEqual(await rec.start({ ext: 'mp4' }), { ok: false, why }, JSON.stringify(opt));
      assert.equal(rec.state().active, false); assert.equal((await rec.start({ ext: 'mp4' })).ok, false, 'lỗi không để trạng thái kẹt');
    }
    const f = fakeFs(), rec = R.createRecorderSink(Object.assign({}, f.env, { createWriteStream: () => { throw new Error('boom'); } }));
    assert.deepEqual(await rec.start({ ext: 'mp4' }), { ok: false, why: 'open' });
    const f2 = fakeFs({ dir: 'D:\\v' }), rec2 = R.createRecorderSink(Object.assign({}, f2.env, { dir: () => { throw new Error('x'); } })); assert.deepEqual(await rec2.start({ ext: 'mp4' }), { ok: false, why: 'dir' });
  }
  console.log('21G.2 thư mục/mở file lỗi báo đúng lý do, không kẹt: đạt');

  // một bản ghi một lúc, kể cả bấm dồn
  { const f = fakeFs(), rec = R.createRecorderSink(f.env);
    const [a, b, c] = await Promise.all([rec.start({ ext: 'mp4' }), rec.start({ ext: 'mp4' }), rec.start({ ext: 'webm' })]);
    assert.equal([a, b, c].filter(x => x.ok).length, 1, 'đúng một bản ghi'); assert.deepEqual([a, b, c].filter(x => !x.ok).map(x => x.why), ['running', 'running']);
    assert.equal(f.log.opened.length, 1); assert.deepEqual(await rec.start({ ext: 'mp4' }), { ok: false, why: 'running' });
    await rec.stop(a.id); assert.equal((await rec.start({ ext: 'mp4' })).ok, true, 'dừng xong thì bắt đầu lại được');
  }
  console.log('21G.2 chỉ một bản ghi một lúc: đạt');

  // không ghi đè file có sẵn: trùng tên thì thêm -2, -3
  { const t = new Date(2026, 11, 3, 9, 5, 7).getTime(), base = 'C:\\Videos\\Youtube Player\\';
    const f = fakeFs({ existing: [base + R.fileName(t, 'mp4', 1), base + R.fileName(t, 'mp4', 2)] }), rec = R.createRecorderSink(f.env);
    const s = await rec.start({ ext: 'mp4' }); assert.equal(s.ok, true); assert.equal(s.name, 'Ghi-hinh_2026-12-03_09-05-07-3.mp4');
    assert.equal(f.files.has(base + R.fileName(t, 'mp4', 1)), false, 'file có sẵn không bị đụng');
    await rec.stop(s.id);
    const allTaken = Array.from({ length: 60 }, (_, i) => base + R.fileName(t, 'mp4', i + 1));
    const g = fakeFs({ existing: allTaken }), rg = R.createRecorderSink(g.env); assert.deepEqual(await rg.start({ ext: 'mp4' }), { ok: false, why: 'open' }, 'không lặp mãi');
  }
  console.log('21G.2 không ghi đè file có sẵn: đạt');

  // gọi dồn không đảo thứ tự dù mỗi lần ghi xong nhanh chậm khác nhau
  { const f = fakeFs({ delay: n => [30, 1, 15, 0, 22, 3, 9, 1, 12, 0][n % 10] }), rec = R.createRecorderSink(f.env);
    const s = await rec.start({ ext: 'mp4' }), parts = Array.from({ length: 40 }, (_, i) => buf(100 + i, i));
    const rs = await Promise.all(parts.map(p => rec.chunk(s.id, p)));
    assert.ok(rs.every(r => r.ok)); assert.deepEqual(rs.map(r => r.bytes), parts.map((_, i) => parts.slice(0, i + 1).reduce((a, p) => a + p.length, 0)), 'bytes tăng đúng thứ tự gọi');
    await rec.stop(s.id); assert.ok(f.content(s.file).equals(Buffer.concat(parts)), 'thứ tự file = thứ tự gọi');
  }
  console.log('21G.2 gọi dồn vẫn ghi đúng thứ tự: đạt');

  // dừng khi còn mảnh đang xếp hàng: ghi hết rồi mới đóng file
  { const f = fakeFs({ delay: () => 20 }), rec = R.createRecorderSink(f.env);
    const s = await rec.start({ ext: 'webm' }), parts = [buf(50, 1), buf(60, 2), buf(70, 3)];
    const ps = parts.map(p => rec.chunk(s.id, p)); const stopP = rec.stop(s.id);
    const [r1, r2, r3, st] = await Promise.all([...ps, stopP]);
    assert.ok(r1.ok && r2.ok && r3.ok); assert.deepEqual(st, { ok: true, file: s.file, bytes: 180, removed: false });
    assert.ok(f.content(s.file).equals(Buffer.concat(parts)));
  }
  console.log('21G.2 dừng khi còn mảnh chờ: ghi hết rồi mới đóng: đạt');

  // dừng mà chưa có byte nào: xoá file rỗng
  { const f = fakeFs(), rec = R.createRecorderSink(f.env); const s = await rec.start({ ext: 'mp4' });
    assert.deepEqual(await rec.stop(s.id), { ok: true, file: s.file, bytes: 0, removed: true }); assert.deepEqual(f.log.unlinked, [s.file]); assert.equal(f.files.has(s.file), false);
    const s2 = await rec.start({ ext: 'mp4' }); await rec.chunk(s2.id, buf(5)); assert.equal((await rec.stop(s2.id)).removed, false); assert.deepEqual(f.log.unlinked, [s.file], 'file có dữ liệu không bị xoá');
  }
  console.log('21G.2 file rỗng bị xoá, file có dữ liệu giữ nguyên: đạt');

  // lỗi ghi (đầy ổ đĩa): báo `write`, đóng bản ghi ngay, giữ phần đã ghi, không kẹt
  { const f = fakeFs({ writeFail: n => n === 3 }), rec = R.createRecorderSink(f.env);
    const s = await rec.start({ ext: 'mp4' }); const a = buf(40, 1), b = buf(40, 2);
    assert.equal((await rec.chunk(s.id, a)).ok, true); assert.equal((await rec.chunk(s.id, b)).ok, true);
    assert.deepEqual(await rec.chunk(s.id, buf(40, 3)), { ok: false, why: 'write' });
    await new Promise(r => setTimeout(r, 20));
    assert.equal(rec.state().active, false, 'bản ghi đã đóng'); assert.ok(f.log.ended.includes(s.file), 'file đã đóng');
    assert.ok(f.content(s.file).equals(Buffer.concat([a, b])), 'phần đã ghi vẫn còn, không lẫn mảnh hỏng'); assert.deepEqual(f.log.unlinked, []);
    assert.deepEqual(await rec.chunk(s.id, buf(5)), { ok: false, why: 'noid' }); assert.equal((await rec.start({ ext: 'mp4' })).ok, true, 'ghi mới được sau lỗi');
  }
  { // mảnh xếp hàng sau mảnh hỏng cũng báo write, không ghi tiếp
    const f = fakeFs({ writeFail: n => n === 2, delay: () => 5 }), rec = R.createRecorderSink(f.env); const s = await rec.start({ ext: 'mp4' });
    const rs = await Promise.all([1, 2, 3, 4].map(i => rec.chunk(s.id, buf(10, i)))); assert.deepEqual(rs.map(r => r.ok), [true, false, false, false]);
    assert.equal(f.content(s.file).length, 10, 'chỉ mảnh trước mảnh hỏng được ghi');
  }
  { // lỗi đến sau khi đã mở file (rút USB): mảnh kế tiếp báo write
    let st = null; const f = fakeFs({ onStream: s => { st = s; } }), rec = R.createRecorderSink(f.env); const s = await rec.start({ ext: 'mp4' });
    assert.equal((await rec.chunk(s.id, buf(9))).ok, true); st.breakLater();
    assert.deepEqual(await rec.chunk(s.id, buf(9)), { ok: false, why: 'write' }); await new Promise(r => setTimeout(r, 10)); assert.equal(rec.state().active, false);
  }
  console.log('21G.2 lỗi ghi (đầy ổ đĩa / mất ổ): báo write, đóng, giữ phần đã ghi: đạt');

  // bị bỏ rơi: bảng điều khiển mất thì không còn mảnh nào → tự đóng; closeAll lúc thoát
  { const clock = { t: 1000000 }, f = fakeFs({ clock, idleMs: 10000 }), rec = R.createRecorderSink(f.env);
    assert.equal(await rec.sweep(), 0, 'không có bản ghi: không làm gì');
    const s = await rec.start({ ext: 'mp4' }); await rec.chunk(s.id, buf(20));
    clock.t += 9000; assert.equal(await rec.sweep(), 0, 'chưa quá hạn'); assert.equal(rec.state().active, true);
    await rec.chunk(s.id, buf(20)); clock.t += 9000; assert.equal(await rec.sweep(), 0, 'có mảnh mới thì tính lại từ đầu');
    clock.t += 2000; assert.equal(await rec.sweep(), 1); assert.equal(rec.state().active, false); assert.ok(f.log.ended.includes(s.file)); assert.equal(f.content(s.file).length, 40, 'giữ phần đã ghi');
    assert.equal(await rec.sweep(), 0); assert.equal((await rec.start({ ext: 'mp4' })).ok, true);
    assert.equal(await rec.closeAll(), 1); assert.equal(rec.state().active, false); assert.equal(await rec.closeAll(), 0);
  }
  console.log('21G.2 bị bỏ rơi tự đóng, closeAll: đạt');

  // file thật trên đĩa: nội dung đúng từng byte, hai bản ghi cùng giây không đè nhau, không giữ file mở
  { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-rec-')), sub = path.join(dir, 'Youtube Player'), now = () => new Date(2026, 11, 3, 9, 5, 7).getTime();
    const rec = R.createRecorderSink({ dir: () => sub, mkdir: d => fs.promises.mkdir(d, { recursive: true }), createWriteStream: f => fs.createWriteStream(f, { flags: 'wx' }), unlink: f => fs.promises.unlink(f), join: path.join, now });
    const s1 = await rec.start({ ext: 'mp4' }); assert.ok(fs.existsSync(sub), 'tự tạo thư mục');
    const parts = Array.from({ length: 12 }, (_, i) => buf(1000 * (i + 1) + 7, i)); for (const p of parts) assert.equal((await rec.chunk(s1.id, new Uint8Array(p).buffer)).ok, true);
    const r1 = await rec.stop(s1.id); assert.equal(r1.ok, true);
    const s2 = await rec.start({ ext: 'mp4' }); assert.equal(path.basename(s2.file), 'Ghi-hinh_2026-12-03_09-05-07-2.mp4'); await rec.chunk(s2.id, buf(33)); await rec.stop(s2.id);
    assert.ok(fs.readFileSync(s1.file).equals(Buffer.concat(parts)), 'file thật khớp từng byte'); assert.equal(fs.statSync(s1.file).size, r1.bytes); assert.equal(fs.readFileSync(s2.file).length, 33);
    const s3 = await rec.start({ ext: 'webm' }); assert.deepEqual(await rec.stop(s3.id), { ok: true, file: s3.file, bytes: 0, removed: true }); assert.equal(fs.existsSync(s3.file), false, 'file rỗng đã xoá thật');
    assert.deepEqual(fs.readdirSync(sub).sort(), [path.basename(s1.file), path.basename(s2.file)].sort());
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log('21G.2 file thật trên đĩa (nối thẳng, không đè, xoá file rỗng): đạt');

  // bộ nhớ: ghi 300 MB giả trong luồng không phình RAM (mỗi mảnh ghi xong là bỏ)
  { const sink = { n: 0 }, env = { dir: () => 'X', mkdir: async () => {}, join: (a, b) => a + b, unlink: async () => {}, createWriteStream: f => { const s = new EventEmitter(); s.write = (b, cb) => { sink.n += b.length; setImmediate(cb); }; s.end = cb => setImmediate(cb); setImmediate(() => s.emit('open')); return s; } };
    const rec = R.createRecorderSink(env), s = await rec.start({ ext: 'mp4' }), one = Buffer.alloc(1024 * 1024), h0 = process.memoryUsage().heapUsed + process.memoryUsage().external;
    for (let i = 0; i < 300; i++) await rec.chunk(s.id, one);
    const grew = (process.memoryUsage().heapUsed + process.memoryUsage().external - h0) / 1048576;
    assert.equal((await rec.stop(s.id)).bytes, 300 * 1048576); assert.equal(sink.n, 300 * 1048576); assert.ok(grew < 60, 'RAM không phình theo độ dài video: +' + grew.toFixed(1) + ' MB');
  }
  console.log('21G.2 RAM không phình theo độ dài video: đạt');

  // nối dây ở main.js: lệnh có mặt; điện thoại (server.js) không có đường vào; main không nhận đường dẫn từ ngoài
  { const mainSrc = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8'), srv = fs.readFileSync(path.join(__dirname, '..', 'main', 'server.js'), 'utf8');
    for (const m of ['recStart', 'recChunk', 'recStop', 'recState']) { assert.ok(new RegExp('\\b' + m + ': ').test(mainSrc), 'methods.' + m); assert.ok(!srv.includes(m), 'server.js (điện thoại) không biết ' + m); }
    assert.ok(/recSink\.closeAll\(\)/.test(mainSrc), 'thoát app thì đóng file'); assert.ok(/recSink\.sweep\(\)/.test(mainSrc), 'có nhịp dọn bản ghi bị bỏ rơi');
    assert.ok(/flags: 'wx'/.test(mainSrc), 'mở file bằng cờ wx (không ghi đè)'); assert.ok(/recState: \(\) => \{[^}]*active: s\.active/.test(mainSrc) && !/recState: \(\) => recSink\.state\(\)/.test(mainSrc), 'recState không lộ id');
  }
  console.log('21G.2 nối dây ở main.js, điện thoại không có đường vào: đạt');
  console.log('recorder-test: ĐẠT');
})().catch(e => { console.error(e); process.exit(1); });

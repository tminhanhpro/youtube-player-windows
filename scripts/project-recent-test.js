'use strict';
// GĐ20.5 (node) — "Dự án gần đây": main/projectrecent.js (logic thuần) + projectio.js (ghi danh sách khi Lưu/Mở, mở từ danh sách) + store + main.js:
//  1) tối đa 5, mới nhất đầu, không trùng (không phân biệt hoa/thường), dữ liệu lạ bị bỏ; Settings.projectRecent đọc/ghi qua cùng bộ lọc;
//  2) Lưu thành công và Mở thành công đưa đường dẫn lên đầu; huỷ/lỗi/file hỏng thì KHÔNG đổi danh sách;
//  3) open(path) chỉ nhận đường dẫn đang nằm trong danh sách (NOT_RECENT), không mở hộp chọn file, vẫn hỏi xác nhận và sao lưu như thường; file không còn -> MISSING và bị bỏ khỏi danh sách;
//  4) recent() trả [{ path, name }]; main.js nối đúng; điện thoại không có đường nào.
const assert = require('assert'), fs = require('fs'), path = require('path');
const R = require('../main/projectrecent'), P = require('../main/project'), IO = require('../main/projectio'), U = require('../main/projectundo');
const { Store, Settings } = require('../main/store');
const same = (a, b, m) => assert.deepStrictEqual(a, b, m);

// 1) thuần
same(R.normRecent(null), []); same(R.normRecent('x'), []); same(R.normRecent([1, null, '', '  ', {}, 'a\u0000b', 'x'.repeat(1025), 'ok']), ['ok']);
same(R.normRecent(['a', 'A', 'b', 'a']), ['a', 'b'], 'trùng không phân biệt hoa/thường, giữ bản đầu');
same(R.normRecent(['1', '2', '3', '4', '5', '6', '7']), ['1', '2', '3', '4', '5'], 'tối đa 5');
same(R.pushRecent(['a', 'b', 'c'], 'C'), ['C', 'a', 'b'], 'đưa lên đầu, bỏ bản trùng'); same(R.pushRecent(['1', '2', '3', '4', '5'], '6'), ['6', '1', '2', '3', '4'], 'đầy thì bỏ cái cũ nhất');
same(R.pushRecent(['a'], ''), ['a']); same(R.pushRecent(['a'], 5), ['a']); same(R.pushRecent(undefined, 'a'), ['a']);
same(R.removeRecent(['a', 'B'], 'b'), ['a']); same(R.removeRecent(['a'], 5), ['a']); assert.equal(R.hasRecent(['C:\\X\\a.ytp.json'], 'c:\\x\\A.ytp.json'), true); assert.equal(R.hasRecent(['a'], 'b'), false); assert.equal(R.hasRecent(['a'], 7), false);
{ const m = {}, st = { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = v; } }, s = new Settings(st);
  same(s.projectRecent, []); s.projectRecent = ['a', 'a', 1, 'b']; same(s.projectRecent, ['a', 'b']); m.projectRecent = 'rác'; same(s.projectRecent, [], 'dữ liệu lạ trong file cài đặt -> rỗng'); }

// 2-3) luồng
const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, raw: m }; };
const files = new Map(), BK = 'C:\\App\\project.backup.json';
function rig(store, o) {
  o = o || {}; const log = { dialogs: 0, confirm: 0 };
  const io = IO.createProjectIO({ store, askSave: async n => ('savePath' in o ? o.savePath : 'C:\\Du lieu\\' + n), askOpen: async () => { log.dialogs++; return 'openPath' in o ? o.openPath : 'C:\\Du lieu\\a.ytp.json'; },
    confirmOpen: async () => { log.confirm++; return 'confirm' in o ? o.confirm : true; },
    readFile: async p => { if (!files.has(p)) throw new Error('ENOENT'); return Buffer.from(files.get(p), 'utf8'); }, statSize: async p => { if (!files.has(p)) throw new Error('ENOENT'); return Buffer.byteLength(files.get(p), 'utf8'); },
    writeFile: async (p, t) => { if (o.writeFail && p !== BK) throw new Error('EACCES'); files.set(p, t); }, backupFile: BK, removeFile: async p => { files.delete(p); }, confirmUndo: async () => true, onApplied: () => {} });
  return { io, log };
}
(async () => {
  const S = mem({}), src = mem({}); const text = P.serialize(src, { name: 'Gốc' });
  let { io, log } = rig(S); same(io.recent(), []);
  // Lưu -> vào danh sách
  let r = await io.save('Tiệc A'); assert.ok(r.ok); same(S.raw.projectRecent, [r.path]); same(io.recent(), [{ path: r.path, name: 'Tiệc A' }], 'có tên lấy từ tên file');
  // Mở -> lên đầu
  files.set('C:\\Du lieu\\b.ytp.json', text); ({ io, log } = rig(S, { openPath: 'C:\\Du lieu\\b.ytp.json' })); r = await io.open(); assert.ok(r.ok); same(S.raw.projectRecent, ['C:\\Du lieu\\b.ytp.json', 'C:\\Du lieu\\Tiệc A.ytp.json']);
  // huỷ / lỗi / hỏng: không đổi danh sách
  const keep = JSON.stringify(S.raw.projectRecent);
  ({ io } = rig(S, { openPath: 'C:\\Du lieu\\b.ytp.json', confirm: false })); assert.equal((await io.open()).reason, 'CANCEL');
  files.set('C:\\Du lieu\\hong.ytp.json', 'không phải json'); ({ io } = rig(S, { openPath: 'C:\\Du lieu\\hong.ytp.json' })); assert.equal((await io.open()).reason, 'BAD_JSON');
  ({ io } = rig(S, { openPath: null })); assert.equal((await io.open()).reason, 'CANCEL');
  ({ io } = rig(S, { savePath: null })); assert.equal((await io.save('x')).reason, 'CANCEL'); ({ io } = rig(S, { writeFail: true })); assert.equal((await io.save('x')).reason, 'WRITE');
  assert.equal(JSON.stringify(S.raw.projectRecent), keep, 'huỷ/lỗi/hỏng: danh sách nguyên vẹn');
  // đầy 5: mục cũ nhất rớt
  for (let i = 1; i <= 6; i++) { ({ io } = rig(S, { savePath: 'C:\\Du lieu\\p' + i + '.ytp.json' })); assert.ok((await io.save('p')).ok); }
  assert.equal(S.raw.projectRecent.length, 5); assert.equal(S.raw.projectRecent[0], 'C:\\Du lieu\\p6.ytp.json'); assert.ok(!S.raw.projectRecent.includes('C:\\Du lieu\\p1.ytp.json'));
  // open(path)
  S.raw.projectRecent = ['C:\\Du lieu\\b.ytp.json', 'C:\\Du lieu\\mat.ytp.json'];
  ({ io, log } = rig(S)); same(await io.open('C:\\Windows\\system.ini'), { ok: false, reason: 'NOT_RECENT' }, 'đường dẫn ngoài danh sách bị từ chối'); assert.equal(log.dialogs + log.confirm, 0, 'từ chối: không hộp thoại nào');
  r = await io.open('c:\\du lieu\\B.ytp.json'); assert.ok(r.ok, 'mở từ danh sách (không phân biệt hoa/thường)'); assert.equal(log.dialogs, 0, 'không mở hộp chọn file'); assert.equal(log.confirm, 1, 'vẫn hỏi xác nhận'); assert.ok(files.has(BK), 'vẫn sao lưu trước khi thay'); assert.equal(r.path, 'C:\\Du lieu\\b.ytp.json', 'dùng đường dẫn đã lưu, không dùng chuỗi từ giao diện');
  same(await io.open('C:\\Du lieu\\mat.ytp.json'), { ok: false, reason: 'MISSING' }); same(S.raw.projectRecent, ['C:\\Du lieu\\b.ytp.json'], 'file không còn: bỏ khỏi danh sách');
  files.set('C:\\Du lieu\\hong.ytp.json', 'xxx'); S.raw.projectRecent = ['C:\\Du lieu\\hong.ytp.json']; assert.equal((await io.open('C:\\Du lieu\\hong.ytp.json')).reason, 'BAD_JSON'); same(S.raw.projectRecent, ['C:\\Du lieu\\hong.ytp.json'], 'file hỏng nhưng còn: giữ trong danh sách');
  { const rg = rig(S, { confirm: false }); same(await rg.io.open('C:\\Du lieu\\hong.ytp.json'), { ok: false, reason: 'BAD_JSON' }); }
  assert.equal((await rig(S).io.open(5)).ok, false, 'tham số lạ (không phải chuỗi) coi như không có: hộp chọn file'); 
  // 4) main.js
  const main = fs.readFileSync(path.join(__dirname, '..', 'main/main.js'), 'utf8');
  assert.ok(main.includes('projectOpen: p => projectFlow().open(p)') && main.includes('projectRecent: () => projectIO().recent()'));
  for (const f of ['main/server.js', 'main/controller.js', 'web/app.js', 'web/index.html']) assert.ok(!/projectRecent|projectOpen/.test(fs.readFileSync(path.join(__dirname, '..', f), 'utf8')), f + ': điện thoại không có đường');
  console.log('20.5 Dự án gần đây (projectrecent.js + projectio.js): tối đa 5, mới nhất đầu, không trùng, dữ liệu lạ bị bỏ; Lưu/Mở thành công đưa lên đầu, huỷ/lỗi/hỏng không đổi; mở từ danh sách chỉ nhận đường dẫn có trong danh sách, vẫn xác nhận + sao lưu, file mất thì bỏ khỏi danh sách; main.js nối đúng, không có đường từ điện thoại: đạt');
})().catch(e => { console.error(e); process.exit(1); });

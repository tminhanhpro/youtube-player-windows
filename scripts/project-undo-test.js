'use strict';
// GĐ20.4 (node) — hoàn tác mở dự án: main/projectundo.js (bản sao lưu) + main/projectio.js (sao lưu TRƯỚC khi mở, undoInfo, undo) + nối ở main.js:
//  1) bản sao lưu chỉ có 6 khoá dữ liệu (không âm lượng/token), đọc lại giống hệt, file lạ/hỏng/quá lớn bị từ chối;
//  2) Mở dự án: ghi bản sao lưu TRƯỚC khi thay dữ liệu (lúc ghi, store còn dữ liệu cũ); ghi không được thì KHÔNG mở; huỷ/file hỏng thì không sao lưu gì;
//  3) Hoàn tác: hỏi xác nhận (huỷ thì không đổi gì), xong thì dữ liệu về đúng như trước khi mở, cài đặt khác nguyên vẹn, bản sao lưu bị xoá (không hoàn tác hai lần);
//  4) mở hai dự án liên tiếp: hoàn tác chỉ lùi một bước (về trước lần mở gần nhất); sửa dữ liệu sau khi mở thì hoàn tác bỏ các sửa đó (hộp xác nhận đã nói rõ);
//  5) bản sao lưu hỏng/quá lớn/mất: báo lý do, không đụng store; không cấu hình backupFile thì không sao lưu, không hoàn tác (tương thích 20.2); chống bấm dồn;
//  6) ghi thật xuống đĩa tạm (nguyên tử, không để .tmp); main.js nối đúng và KHÔNG có đường nào từ điện thoại.
const assert = require('assert'), os = require('os'), path = require('path'), fs = require('fs');
const P = require('../main/project'), IO = require('../main/projectio'), U = require('../main/projectundo');
const { Decks } = require('../main/decks'), { Clips } = require('../main/clips'), T = require('../main/templates'), K = require('../main/kmix');

const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, raw: m }; };
function build(tag) {
  const st = mem({ volume: 70, token: 'bi-mat-' + tag }), clips = new Clips(st), decks = new Decks(st), tpl = new T.Templates(st);
  const tab = clips.list().tabs[0].id;
  clips.clipSet(tab, 0, { type: 'fx', fxId: 'wave', params: { color: '#ff8800', speed: 2 } });
  const km = new K.Kmix(st, { clipHas: id => clips.list().tabs.some(t => t.slots.some(c => c && c.id === id)) }); km.layerSet(km.get().layers[0].id, { alpha: 0.5 });   // kmix phải có sẵn trong store (không thì mỗi lần thu lại ra id lớp ngẫu nhiên mới)
  decks.create('Bộ ' + tag, '🎉'); tpl.setEvent({ chuRe: 'Nam ' + tag, coDau: 'Lan', ngay: '2026-12-20' });
  st.set('ledMaps', [{ id: 'm' + tag, name: 'Sân khấu ' + tag, canvas: { w: 1920, h: 1080 }, zones: [] }]);
  return st;
}
const files = new Map(), BK = 'C:\\App\\project.backup.json';
function rig(store, o) {
  o = o || {};
  const log = { confirm: [], undoConfirm: [], applied: [], writes: [], removed: [], storeAtBackup: null };
  const deps = {
    store,
    askSave: async n => 'C:\\Du lieu\\' + n,
    askOpen: async () => ('openPath' in o ? o.openPath : 'C:\\Du lieu\\a.ytp.json'),
    confirmOpen: async info => { log.confirm.push(info); if (o.gate) await o.gate; return 'confirm' in o ? o.confirm : true; },
    readFile: async p => { if (!files.has(p)) throw new Error('ENOENT'); return Buffer.from(files.get(p), 'utf8'); },
    statSize: async p => { if (!files.has(p)) throw new Error('ENOENT'); return 'size' in o && p === BK ? o.size : Buffer.byteLength(files.get(p), 'utf8'); },
    writeFile: async (p, t) => {
      if (p === BK) { if (o.backupFail) throw new Error('EACCES'); log.storeAtBackup = P.collect(store); }   // dữ liệu trong store NGAY LÚC ghi bản sao lưu
      files.set(p, t); log.writes.push(p);
    },
    onApplied: r => log.applied.push(r)
  };
  if (!o.noBackup) { deps.backupFile = BK; deps.removeFile = async p => { if (o.removeFail) throw new Error('EBUSY'); log.removed.push(p); files.delete(p); }; deps.confirmUndo = async info => { log.undoConfirm.push(info); return 'undoConfirm' in o ? o.undoConfirm : true; }; }
  return { io: IO.createProjectIO(deps), log };
}
const same = (a, b, msg) => assert.deepStrictEqual(a, b, msg);

(async () => {
  // ---- 1) projectundo.js
  { const A = build('A'), text = U.serialize(A, { name: 'Dự án mới', now: new Date('2026-12-03T10:05:00Z') }), j = JSON.parse(text);
    same(Object.keys(j).sort(), ['clips', 'decks', 'kind', 'kmix', 'ledMaps', 'name', 'savedAt', 'tplEvent', 'tplUser', 'v'], 'chỉ 6 khoá dữ liệu + nhãn; không volume/token'); assert.ok(!text.includes('bi-mat-A') && !('volume' in j), 'không kèm cài đặt khác');
    assert.equal(j.name, 'Dự án mới'); assert.equal(j.savedAt, '2026-12-03T10:05:00.000Z'); assert.equal(j.kind, 'project-backup');
    const r = U.parse(text); assert.ok(r.ok); same(r.backup.data, P.collect(A), 'đọc lại giống hệt dữ liệu đã sao lưu'); assert.equal(r.backup.name, 'Dự án mới'); assert.equal(r.backup.savedAt, j.savedAt);
    assert.ok(U.parse(Buffer.from('\uFEFF' + text, 'utf8')).ok, 'Buffer + BOM đều đọc được');
    assert.equal(U.serialize(A, {}).includes('"name":"Dự án"'), true, 'không có tên thì tên mặc định');
    for (const bad of [null, undefined, 42, '', 'không phải json', '[]', '"x"', JSON.stringify({ v: 1, decks: [] }), JSON.stringify({ ...j, v: 2 }), JSON.stringify({ ...j, kind: 'khac' }), JSON.stringify({ v: 1, kind: 'project-backup' }), JSON.stringify({ v: 1, name: 'x', decks: [], clips: {} })])
      same(U.parse(bad), { ok: false, reason: 'BAD_BACKUP' }, 'từ chối: ' + String(bad).slice(0, 30));
    assert.equal(U.parse('x'.repeat(U.MAX_BYTES + 1)).ok, false, 'quá lớn');
    { const junk = { ...j, decks: [...j.decks, 'rác', 5, null], ledMaps: 'rác' }; const q = U.parse(JSON.stringify(junk)); assert.ok(q.ok); assert.ok(j.decks.length >= 1); assert.equal(q.backup.data.decks.length, j.decks.length, 'mục sai bị bỏ theo luật của bộ bài'); same(q.backup.data.ledMaps, []); }
    // file DỰ ÁN (không có kind) không bị nhận nhầm là bản sao lưu
    assert.equal(U.parse(P.serialize(A, { name: 'x' })).ok, false, 'file dự án không phải bản sao lưu');
  }

  // ---- 2) Mở dự án: sao lưu trước khi thay
  const A = build('A'), B = build('B'); files.clear(); files.set('C:\\Du lieu\\a.ytp.json', P.serialize(B, { name: 'Dự án B' }));
  const beforeA = P.collect(A), beforeB = P.collect(B); assert.notDeepStrictEqual(beforeA, beforeB);
  let io, log;
  ({ io, log } = rig(A));
  same(await io.undoInfo(), { has: false, reason: 'NO_BACKUP' }, 'chưa mở gì: không có gì để hoàn tác');
  same(await io.undo(), { ok: false, reason: 'NO_BACKUP' }); assert.equal(log.undoConfirm.length, 0, 'không có bản sao lưu thì không hỏi gì');
  { const r = await io.open(); assert.ok(r.ok); assert.equal(r.undo, true); assert.equal(r.name, 'Dự án B');
    same(log.storeAtBackup, beforeA, 'lúc ghi bản sao lưu, store còn dữ liệu CŨ'); same(P.collect(A), beforeB, 'sau đó mới thay dữ liệu mới');
    assert.ok(files.has(BK) && !files.has(BK + '.tmp')); const bk = U.parse(files.get(BK)); assert.ok(bk.ok); same(bk.backup.data, beforeA); assert.equal(bk.backup.name, 'Dự án B', 'ghi nhãn: dự án vừa mở');
    assert.equal(A.raw.volume, 70); assert.equal(A.raw.token, 'bi-mat-A', 'cài đặt khác nguyên vẹn');
    const u = await io.undoInfo(); assert.equal(u.has, true); assert.equal(u.name, 'Dự án B'); same(u.counts, IO.counts(beforeA), 'số lượng nói về dữ liệu SẼ được khôi phục'); assert.ok(u.savedAt);
    assert.equal(log.applied.length, 1); }

  // ghi bản sao lưu không được -> KHÔNG mở
  { const S = build('S'), before = P.collect(S); files.set('C:\\Du lieu\\a.ytp.json', P.serialize(B, { name: 'Dự án B' })); files.delete(BK);
    const t = rig(S, { backupFail: true }); same(await t.io.open(), { ok: false, reason: 'BACKUP' }); same(P.collect(S), before, 'không có đường lùi thì không thay dữ liệu'); assert.equal(t.log.applied.length, 0); assert.ok(!files.has(BK)); }
  // huỷ ở hộp xác nhận / file hỏng / quá lớn: không ghi bản sao lưu
  { files.delete(BK); const S = build('S');
    let t = rig(S, { confirm: false }); same(await t.io.open(), { ok: false, reason: 'CANCEL' }); assert.ok(!files.has(BK), 'huỷ: không sao lưu');
    files.set('C:\\Du lieu\\hong.ytp.json', 'không phải json'); t = rig(S, { openPath: 'C:\\Du lieu\\hong.ytp.json' }); assert.equal((await t.io.open()).reason, 'BAD_JSON'); assert.ok(!files.has(BK), 'file hỏng: không sao lưu');
    t = rig(S, { openPath: null }); same(await t.io.open(), { ok: false, reason: 'CANCEL' }); assert.ok(!files.has(BK)); }

  // ---- 3) Hoàn tác
  files.delete(BK); files.set('C:\\Du lieu\\a.ytp.json', P.serialize(B, { name: 'Dự án B' }));
  const C = build('A'); ({ io, log } = rig(C)); const beforeC = P.collect(C), clips0 = new Clips(C); assert.ok((await io.open()).ok); same(P.collect(C), beforeB);
  C.set('volume', 33);   // người dùng đổi âm lượng sau khi mở: hoàn tác không được đụng
  { const t = rig(C, { undoConfirm: false }); same(await t.io.undo(), { ok: false, reason: 'CANCEL' }); same(P.collect(C), beforeB, 'huỷ hoàn tác: không đổi gì'); assert.ok(files.has(BK), 'huỷ: bản sao lưu còn'); assert.equal(t.log.applied.length, 0); }
  { const d = new Decks(C); d.create('Bộ làm sau khi mở', '🎶'); assert.notDeepStrictEqual(P.collect(C), beforeB); }   // sửa dữ liệu sau khi mở
  { const r = await io.undo(); assert.ok(r.ok && r.undone === true); assert.equal(r.name, 'Dự án B'); same(r.counts, IO.counts(beforeC));
    same(P.collect(C), beforeC, 'dữ liệu về ĐÚNG như trước khi mở (bỏ cả phần sửa sau đó)'); assert.equal(C.raw.volume, 33, 'âm lượng sau khi mở không bị lùi'); assert.equal(C.raw.token, 'bi-mat-A');
    assert.equal(log.undoConfirm.length, 1); assert.equal(log.undoConfirm[0].name, 'Dự án B'); same(log.undoConfirm[0].counts, IO.counts(beforeC), 'hộp xác nhận nói số lượng sẽ khôi phục');
    assert.ok(!files.has(BK), 'bản sao lưu bị xoá'); assert.equal(log.removed.length, 1); assert.equal(log.applied.length, 2, 'onApplied: một lần sau mở, một lần sau hoàn tác'); assert.equal(log.applied[1].undone, true);
    same(await io.undo(), { ok: false, reason: 'NO_BACKUP' }, 'không hoàn tác hai lần'); same(await io.undoInfo(), { has: false, reason: 'NO_BACKUP' }); }

  // ---- 4) mở hai dự án liên tiếp: lùi một bước
  { const D = build('D'), E = build('E'), F = build('F'); const beforeD = P.collect(D);
    files.set('C:\\Du lieu\\e.ytp.json', P.serialize(E, { name: 'Dự án E' })); files.set('C:\\Du lieu\\f.ytp.json', P.serialize(F, { name: 'Dự án F' })); files.delete(BK);
    const t1 = rig(D, { openPath: 'C:\\Du lieu\\e.ytp.json' }); assert.ok((await t1.io.open()).ok); const afterE = P.collect(D);
    const t2 = rig(D, { openPath: 'C:\\Du lieu\\f.ytp.json' }); assert.ok((await t2.io.open()).ok); same(P.collect(D), P.collect(F));
    assert.equal((await t2.io.undoInfo()).name, 'Dự án F', 'bản sao lưu là của lần mở gần nhất');
    assert.ok((await t2.io.undo()).ok); same(P.collect(D), afterE, 'lùi MỘT bước: về trước lần mở F (đang là E), không về trước E'); assert.notDeepStrictEqual(P.collect(D), beforeD);
    same(await t2.io.undo(), { ok: false, reason: 'NO_BACKUP' }); }

  // ---- 5) bản sao lưu hỏng / quá lớn / mất; không cấu hình; bấm dồn; xoá lỗi
  { const S = build('S'), keep = P.collect(S); const t = rig(S);
    files.set(BK, 'không phải json'); same(await t.io.undo(), { ok: false, reason: 'BAD_BACKUP' }); same(await t.io.undoInfo(), { has: false, reason: 'BAD_BACKUP' }); same(P.collect(S), keep, 'bản sao lưu hỏng: không đụng store'); assert.equal(t.log.undoConfirm.length, 0);
    files.set(BK, U.serialize(S, { name: 'x' })); const big = rig(S, { size: U.MAX_BYTES + 1 }); same(await big.io.undo(), { ok: false, reason: 'BAD_BACKUP' }, 'quá lớn: từ chối trước khi đọc');
    files.set(BK, P.serialize(S, { name: 'x' })); same(await t.io.undo(), { ok: false, reason: 'BAD_BACKUP' }, 'file dự án nằm nhầm chỗ bản sao lưu bị từ chối');
    files.delete(BK); same(await t.io.undo(), { ok: false, reason: 'NO_BACKUP' });
    // xoá bản sao lưu lỗi: hoàn tác vẫn thành công
    const Z = build('Z'); files.set(BK, U.serialize(Z, { name: 'Z' })); const rf = rig(S, { removeFail: true }); const r = await rf.io.undo(); assert.ok(r.ok); same(P.collect(S), P.collect(Z)); files.delete(BK);
    // không cấu hình backupFile (như 20.2): không sao lưu, không hoàn tác, open vẫn chạy
    files.delete(BK); files.set('C:\\Du lieu\\a.ytp.json', P.serialize(B, { name: 'Dự án B' })); const n = rig(build('N'), { noBackup: true }); const o = await n.io.open(); assert.ok(o.ok); assert.equal(o.undo, false); assert.ok(!files.has(BK)); same(await n.io.undoInfo(), { has: false, reason: 'NO_BACKUP' }); same(await n.io.undo(), { ok: false, reason: 'NO_BACKUP' }); }
  { // bấm dồn: đang chờ xác nhận mở thì hoàn tác/mở khác báo BUSY, xong thì dùng lại được
    const S = build('S'); let release; const gate = new Promise(r => { release = r; }); files.set('C:\\Du lieu\\a.ytp.json', P.serialize(B, { name: 'Dự án B' })); files.delete(BK);
    const t = rig(S, { gate }), keep = P.collect(S); const pending = t.io.open(); await new Promise(r => setTimeout(r, 20));
    same(await t.io.undo(), { ok: false, reason: 'BUSY' }, 'đang mở thì hoàn tác báo BUSY'); same(await t.io.open(), { ok: false, reason: 'BUSY' }); same(P.collect(S), keep, 'BUSY không đụng store');
    release(); assert.ok((await pending).ok); assert.ok((await t.io.undo()).ok, 'xong việc thì hoàn tác dùng lại được'); same(P.collect(S), keep); }

  // ---- describeUndo
  { const t = IO.describeUndo({ name: 'X', savedAt: '', counts: { decks: 1, cards: 2, clips: 0, templates: 0, maps: 0 } }); assert.equal(t.message, 'Hoàn tác mở dự án «X»?'); assert.ok(t.detail.includes('1 bộ bài (2 lá bài)') && t.detail.includes('MẤT') && t.detail.includes('giữ nguyên') && !t.detail.includes('(lúc'));
    assert.ok(IO.describeUndo({ name: 'X', savedAt: '2026-12-03T10:05:00Z', counts: {} }).detail.includes('(lúc ') && IO.describeUndo({ name: 'X', savedAt: '', counts: {} }).detail.includes('chưa có dữ liệu')); }

  // ---- 6) ghi thật xuống đĩa tạm
  { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-undo-')), bk = path.join(dir, U.FILE), pf = path.join(dir, 'b.ytp.json');
    const S = build('S'), keep = P.collect(S); fs.writeFileSync(pf, P.serialize(B, { name: 'Dự án B' }));
    const io2 = IO.createProjectIO({ store: S, askSave: async () => null, askOpen: async () => pf, confirmOpen: async () => true, confirmUndo: async () => true, readFile: p => fs.promises.readFile(p), statSize: async p => (await fs.promises.stat(p)).size, writeFile: (p, t) => IO.writeAtomic(fs.promises, p, t), backupFile: bk, removeFile: p => fs.promises.unlink(p), onApplied: () => {} });
    assert.ok((await io2.open()).ok); assert.ok(fs.existsSync(bk)); assert.ok(!fs.existsSync(bk + '.tmp'), 'không để file .tmp'); const raw = fs.readFileSync(bk, 'utf8'); assert.ok(!raw.includes('bi-mat-S') && !raw.includes('"volume"'), 'không có token/âm lượng trong file sao lưu');
    same((await io2.undoInfo()).has, true); assert.ok((await io2.undo()).ok); same(P.collect(S), keep); assert.ok(!fs.existsSync(bk), 'xoá thật khỏi đĩa'); fs.rmSync(dir, { recursive: true, force: true }); }

  // ---- main.js nối đúng; không có đường từ điện thoại
  { const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), main = rd('main/main.js');
    assert.ok(main.includes("require('./projectundo')") && main.includes('projectUndoInfo: () => projectIO().undoInfo()') && main.includes('projectUndo: () => projectFlow().undo()'), 'lệnh IPC');
    assert.ok(main.includes('backupFile: path.join(path.dirname(store.file), projectundo.FILE)') && main.includes('confirmUndo:') && main.includes("buttons: ['Hoàn tác', 'Huỷ']") && main.includes('removeFile:'), 'bản sao lưu cạnh settings.json, hộp xác nhận mặc định Huỷ');
    assert.ok(/buttons: \['Hoàn tác', 'Huỷ'\], defaultId: 1, cancelId: 1/.test(main), 'mặc định là Huỷ, Escape = Huỷ');
    for (const f of ['main/server.js', 'main/controller.js']) assert.ok(!/projectUndo|projectUndoInfo/.test(rd(f)), f + ' không có đường hoàn tác');
    assert.ok(!/projectUndo/.test(rd('web/app.js')) && !/projectUndo/.test(rd('web/index.html')), 'điện thoại không có đường hoàn tác'); }
  console.log('20.4 Hoàn tác mở dự án (projectundo.js + projectio.js): sao lưu 6 khoá TRƯỚC khi thay (không âm lượng/token), ghi không được thì không mở, huỷ/file hỏng không sao lưu, hoàn tác hỏi xác nhận rồi về đúng như trước khi mở và xoá bản sao lưu, lùi một bước, bản sao lưu hỏng/quá lớn/mất báo đúng lý do, tương thích 20.2, chống bấm dồn, ghi thật xuống đĩa, main.js nối đúng và không có đường từ điện thoại: đạt');
})().catch(e => { console.error(e); process.exit(1); });

'use strict';
// U2.2 — Dự án MỚI + luồng hỏi "chưa lưu" (Yes / No / Cancel). Logic thuần: main/projectio.js (newProject) và main/projectflow.js, dùng store trong bộ nhớ và file giả.
//  1) newProject: 6 khoá về mặc định, GHI BẢN SAO LƯU TRƯỚC (Hoàn tác được), không ghi được bản sao lưu thì KHÔNG thay dữ liệu, không đụng âm lượng/token/cài đặt khác,
//     không có backupFile thì undo=false, bấm dồn -> BUSY, onApplied được gọi.
//  2) Hoàn tác sau Mới đưa đúng dữ liệu cũ về (qua projectio.undo thật).
//  3) projectflow: sạch -> Mới/Mở không hỏi; dirty -> hỏi đúng tên + loại; Yes = Lưu rồi đi tiếp, Lưu bị huỷ/lỗi = KHÔNG đi tiếp và dữ liệu còn nguyên;
//     No = bỏ thay đổi và đi tiếp; Cancel / hộp ném lỗi / trả giá trị lạ = ở lại; dấu * và tên đúng sau Lưu/Mở/Mới/Hoàn tác; BUSY khi bấm dồn; onState được gọi.
const assert = require('assert');
const P = require('../main/project'), IO = require('../main/projectio'), D = require('../main/projectdirty'), F = require('../main/projectflow');
const { Decks } = require('../main/decks'), { Clips } = require('../main/clips'), K = require('../main/kmix');

const mem = init => { const m = Object.assign({}, init); return { m, get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const tick = () => new Promise(r => setImmediate(r));

function rig(opts) {
  const o = opts || {};
  const st = mem({ volume: 70, token: 'bi-mat', ledCanvas: { mode: 'custom', w: 1280, h: 384 } });
  const clips = new Clips(st), decks = new Decks(st);
  const km = new K.Kmix(st, { clipHas: id => clips.list().tabs.some(t => t.slots.some(c => c && c.id === id)) });
  const files = {}, log = { applied: [], states: [], asks: [], saveAsks: 0, writes: [] };
  const deps = {
    store: st,
    askSave: async name => { log.saveAsks++; return o.saveCancel ? null : (o.savePath || 'C:\\DA\\' + name + '.ytp.json'); },
    askOpen: async () => o.openPath || 'C:\\DA\\B.ytp.json',
    confirmOpen: async () => true,
    readFile: async p => { if (!(p in files)) throw new Error('ENOENT'); return Buffer.from(files[p]); },
    statSize: async p => { if (!(p in files)) throw new Error('ENOENT'); return Buffer.byteLength(files[p]); },
    writeFile: async (p, text) => { log.writes.push(p); if (o.failBackup && /backup/.test(p)) throw new Error('đầy ổ'); if (o.failWrite && !/backup/.test(p)) throw new Error('đầy ổ'); files[p] = text; },
    removeFile: async p => { delete files[p]; },
    onApplied: r => log.applied.push(r)
  };
  if (!o.noBackup) deps.backupFile = 'C:\\data\\project.backup.json';
  const io = IO.createProjectIO(deps);
  const tracker = D.createTracker({ collect: () => P.collect(st), prime: () => { clips.list(); km.get(); } });
  tracker.state();
  const answers = [].concat(o.answers || []);
  const flow = F.createFlow({
    tracker, io, pack: () => false,
    askUnsaved: async info => { log.asks.push(info); if (o.askThrows) throw new Error('hộp hỏng'); return answers.length ? answers.shift() : 'cancel'; },
    onState: s => log.states.push(s)
  });
  return { st, clips, decks, km, files, log, io, tracker, flow, answers, dirtyIt: () => decks.create('Bộ ' + Math.random().toString(36).slice(2, 6), '🎉') };
}

(async () => {
  // ---- 1) newProject
  {
    const r = rig(); r.decks.create('Bộ cưới', '💍'); r.decks.create('Bộ sinh nhật', '🎂');
    assert.equal(P.collect(r.st).decks.length >= 2, true, 'có dữ liệu để xoá');
    const had = JSON.stringify(P.collect(r.st));
    const res = await r.io.newProject();
    assert.equal(res.ok, true); assert.equal(res.name, 'Dự án mới'); assert.equal(res.isNew, true); assert.equal(res.undo, true);
    assert.equal(IO.NEW_NAME, 'Dự án mới');
    const now = P.collect(r.st);
    assert.equal(now.decks.length, P.sanitizeAll({}).decks.length, 'bộ bài về mặc định');
    assert.equal(now.clips.tabs.every(t => t.slots.every(c => !c)), true, 'lưới clip trống');
    assert.equal(now.ledMaps.length, 0, 'Map LED về mặc định'); assert.equal(now.tplUser.length, 0, 'mẫu của tôi trống');
    assert.notEqual(JSON.stringify(now), had, 'dữ liệu đã đổi');
    // ngoài 6 khoá giữ nguyên
    assert.equal(r.st.m.volume, 70); assert.equal(r.st.m.token, 'bi-mat'); assert.deepEqual(r.st.m.ledCanvas, { mode: 'custom', w: 1280, h: 384 });
    // bản sao lưu có dữ liệu CŨ, ghi TRƯỚC khi thay
    assert.ok(r.files['C:\\data\\project.backup.json'], 'có file sao lưu');
    const bk = JSON.parse(r.files['C:\\data\\project.backup.json']); assert.equal(bk.kind, 'project-backup'); assert.equal(bk.name, 'Dự án mới');
    assert.equal(bk.decks.length >= 2, true, 'sao lưu chứa bộ bài cũ');
    assert.equal(r.log.applied.length, 1); assert.equal(r.log.applied[0].isNew, true, 'onApplied báo giao diện');
    // ---- 2) Hoàn tác
    const info = await r.io.undoInfo(); assert.equal(info.has, true);
    const u = await r.io.undo(); assert.equal(u.ok, true);
    assert.equal(P.collect(r.st).decks.length, bk.decks.length, 'Hoàn tác trả bộ bài cũ về');
    assert.equal(r.files['C:\\data\\project.backup.json'], undefined, 'xong thì xoá sao lưu (không hoàn tác hai lần)');
  }
  // không ghi được sao lưu -> KHÔNG thay dữ liệu
  {
    const r = rig({ failBackup: true }); r.decks.create('Giữ lại', '📌');
    const had = JSON.stringify(P.collect(r.st));
    const res = await r.io.newProject();
    assert.deepEqual([res.ok, res.reason], [false, 'BACKUP']); assert.equal(JSON.stringify(P.collect(r.st)), had, 'dữ liệu còn nguyên'); assert.equal(r.log.applied.length, 0);
  }
  // không có backupFile -> vẫn tạo được, undo=false
  { const r = rig({ noBackup: true }); r.dirtyIt(); const res = await r.io.newProject(); assert.equal(res.ok, true); assert.equal(res.undo, false); assert.equal((await r.io.undoInfo()).has, false); }
  // bấm dồn -> BUSY
  { const r = rig(); const a = r.io.newProject(), b = r.io.newProject(); const [x, y] = await Promise.all([a, b]); assert.deepEqual([x.ok, y.ok, y.reason], [true, false, 'BUSY']); }

  // ---- 3) projectflow
  // sạch: Mới không hỏi
  {
    const r = rig({ answers: ['cancel'] });
    assert.deepEqual(r.flow.state(), { name: 'Dự án mới', dirty: false });
    const res = await r.flow.newProject();
    assert.equal(res.ok, true); assert.equal(r.log.asks.length, 0, 'đang sạch thì không hỏi'); assert.deepEqual(res.state, { name: 'Dự án mới', dirty: false });
    assert.ok(r.log.states.length >= 1, 'onState được gọi');
  }
  // dirty + Cancel: ở lại, dữ liệu còn
  for (const [ten, ans] of [['Cancel', ['cancel']], ['giá trị lạ', ['maybe']], ['không trả gì', [undefined]]]) {
    const r = rig({ answers: ans }); r.dirtyIt(); const had = JSON.stringify(P.collect(r.st));
    const res = await r.flow.newProject();
    assert.deepEqual([res.ok, res.reason], [false, 'CANCEL'], ten); assert.equal(JSON.stringify(P.collect(r.st)), had, ten + ': dữ liệu còn nguyên'); assert.equal(res.state.dirty, true, ten + ': vẫn chưa lưu');
    assert.equal(r.log.asks.length, 1); assert.deepEqual(r.log.asks[0], { name: 'Dự án mới', kind: 'new' });
  }
  { const r = rig({ askThrows: true }); r.dirtyIt(); const had = JSON.stringify(P.collect(r.st)); const res = await r.flow.newProject(); assert.equal(res.reason, 'CANCEL', 'hộp hỏng = ở lại'); assert.equal(JSON.stringify(P.collect(r.st)), had); }
  // dirty + No: bỏ thay đổi, đi tiếp, không ghi file dự án
  {
    const r = rig({ answers: ['no'] }); r.dirtyIt();
    const res = await r.flow.newProject();
    assert.equal(res.ok, true); assert.equal(r.log.saveAsks, 0, 'No: không hỏi nơi lưu'); assert.deepEqual(res.state, { name: 'Dự án mới', dirty: false });
    assert.equal(r.log.writes.every(p => /backup/.test(p)), true, 'chỉ ghi file sao lưu, không ghi file dự án');
  }
  // dirty + Yes: Lưu rồi Mới; tên theo file đã lưu → rồi Mới đặt lại "Dự án mới"
  {
    const r = rig({ answers: ['yes'], savePath: 'C:\\DA\\Cuoi A.ytp.json' }); r.dirtyIt(); const had = P.collect(r.st).decks.length;
    const res = await r.flow.newProject();
    assert.equal(res.ok, true); assert.ok(r.files['C:\\DA\\Cuoi A.ytp.json'], 'đã ghi file dự án trước khi Mới');
    assert.equal(JSON.parse(r.files['C:\\DA\\Cuoi A.ytp.json']).decks.length, had, 'file chứa dữ liệu trước khi Mới');
    assert.deepEqual(res.state, { name: 'Dự án mới', dirty: false }); assert.equal(P.collect(r.st).decks.length, P.sanitizeAll({}).decks.length);
  }
  // dirty + Yes nhưng Lưu bị huỷ ở hộp chọn file: KHÔNG Mới, dữ liệu còn
  {
    const r = rig({ answers: ['yes'], saveCancel: true }); r.dirtyIt(); const had = JSON.stringify(P.collect(r.st));
    const res = await r.flow.newProject();
    assert.deepEqual([res.ok, res.reason, res.stage], [false, 'CANCEL', 'save']); assert.equal(JSON.stringify(P.collect(r.st)), had); assert.equal(res.state.dirty, true);
  }
  // dirty + Yes nhưng ghi file lỗi: KHÔNG Mới
  {
    const r = rig({ answers: ['yes'], failWrite: true }); r.dirtyIt(); const had = JSON.stringify(P.collect(r.st));
    const res = await r.flow.newProject();
    assert.deepEqual([res.ok, res.reason, res.stage], [false, 'WRITE', 'save']); assert.equal(JSON.stringify(P.collect(r.st)), had, 'lưu lỗi thì không mất dữ liệu');
  }
  // Lưu: dấu * tắt, tên theo file; sửa lại -> * bật
  {
    const r = rig({ savePath: 'C:\\DA\\Tiec 1.ytp.json' });
    r.dirtyIt(); assert.equal(r.flow.state().dirty, true);
    const s = await r.flow.save(); assert.equal(s.ok, true); assert.deepEqual(s.state, { name: 'Tiec 1', dirty: false });
    r.dirtyIt(); assert.deepEqual(r.flow.state(), { name: 'Tiec 1', dirty: true });
    // Lưu bị huỷ: giữ trạng thái
    const r2 = rig({ saveCancel: true }); r2.dirtyIt(); const s2 = await r2.flow.save(); assert.equal(s2.ok, false); assert.equal(s2.state.dirty, true);
  }
  // Mở: dirty → hỏi kind 'open'; No → mở; tên theo file mở; sửa → *; Hoàn tác về trạng thái trước
  {
    const r = rig({ answers: ['no'] });
    // dựng file B hợp lệ
    const other = rig(); other.decks.create('Bộ B', '🅱️'); r.files['C:\\DA\\B.ytp.json'] = P.serialize(other.st, { name: 'B' });
    r.dirtyIt();
    const res = await r.flow.open();
    assert.equal(res.ok, true); assert.deepEqual(r.log.asks[0], { name: 'Dự án mới', kind: 'open' }); assert.deepEqual(res.state, { name: 'B', dirty: false });
    r.dirtyIt(); assert.deepEqual(r.flow.state(), { name: 'B', dirty: true });
    // người dùng huỷ ở hộp chọn file sau "No": dữ liệu không đổi
    const r3 = rig({ answers: ['no'], openPath: null }); r3.dirtyIt(); const had3 = JSON.stringify(P.collect(r3.st));
    const x = await r3.flow.open(); assert.equal(x.ok, false); assert.equal(JSON.stringify(P.collect(r3.st)), had3, 'huỷ chọn file: dữ liệu còn');
  }
  { // Mở bị Cancel ở hộp hỏi: không mở, không hỏi chọn file
    const r = rig({ answers: ['cancel'] }); r.dirtyIt(); let asked = 0; const o = r.io.open; r.io.open = async (...a) => { asked++; return o(...a); };
    const res = await r.flow.open(); assert.deepEqual([res.ok, res.reason, asked], [false, 'CANCEL', 0]);
  }
  // Mới rồi Hoàn tác: dữ liệu cũ về, đang chưa lưu thì vẫn chưa lưu
  {
    const r = rig({ answers: ['no'] }); r.dirtyIt(); const had = P.collect(r.st).decks.length;
    const n = await r.flow.newProject(); assert.equal(n.ok, true); assert.equal(n.state.dirty, false);
    const u = await r.flow.undo(); assert.equal(u.ok, true); assert.equal(P.collect(r.st).decks.length, had, 'hoàn tác trả dữ liệu'); assert.equal(u.state.dirty, true, 'trước Mới đang chưa lưu -> vẫn chưa lưu');
    const none = await r.flow.undo(); assert.deepEqual([none.ok, none.reason], [false, 'NO_BACKUP']);
  }
  // bấm dồn Mới hai lần khi hộp hỏi đang mở: lần hai BUSY, chỉ MỘT hộp hỏi
  {
    const r = rig({ answers: ['no'] }); r.dirtyIt(); let release; const gate = new Promise(res => { release = res; });
    const flow2 = F.createFlow({ tracker: r.tracker, io: r.io, askUnsaved: async info => { r.log.asks.push(info); await gate; return 'no'; } });
    const a = flow2.newProject(); await tick(); const b = await flow2.open(); assert.deepEqual([b.ok, b.reason], [false, 'BUSY']); release(); const x = await a; assert.equal(x.ok, true); assert.equal(r.log.asks.length, 1, 'chỉ một hộp hỏi');
  }
  // confirmLeave (dùng ở U2.3 khi thoát app)
  {
    const r = rig({ answers: ['cancel'] }); assert.deepEqual(await r.flow.confirmLeave('quit'), { ok: true }); r.dirtyIt();
    const c = await r.flow.confirmLeave('quit'); assert.deepEqual([c.ok, c.reason], [false, 'CANCEL']); assert.equal(r.log.asks.at(-1).kind, 'quit');
    r.answers.push('no'); assert.equal((await r.flow.confirmLeave('quit')).ok, true);
  }
  // main.js nối đúng; KHÔNG có đường từ điện thoại (R3)
  {
    const fs = require('fs'), path = require('path'), rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), main = rd('main/main.js');
    assert.ok(main.includes('projectNew: () => projectFlow().newProject()') && main.includes('projectState: () => projectFlow().state()') && main.includes('projectSave: () => projectFlow().save()'), 'lệnh IPC nối qua projectFlow');
    assert.ok(/buttons: \['Lưu \(Yes\)', 'Không lưu \(No\)', 'Huỷ \(Cancel\)'\], defaultId: 0, cancelId: 2/.test(main), 'hộp Yes/No/Cancel: Escape = Cancel');
    assert.ok(main.includes('prime: () => { clips.list(); kmix.get(); }'), 'mồi dữ liệu trước khi chụp ảnh gốc');
    for (const f of ['main/server.js', 'main/controller.js', 'web/app.js', 'web/index.html']) assert.ok(!/projectNew|projectState|projectFlow/.test(rd(f)), f + ': điện thoại không có đường Mới/trạng thái dự án');
  }
  assert.throws(() => F.createFlow({}), /Tracker|tracker/i);
  console.log('project-new-test: OK');
})().catch(e => { console.error('THẤT BẠI:', e); process.exit(1); });

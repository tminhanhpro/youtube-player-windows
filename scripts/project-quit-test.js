'use strict';
// U2.3 — Hỏi lưu khi THOÁT app. Logic thuần main/quitguard.js, ghép với projectflow/projectdirty/projectio THẬT (store trong bộ nhớ, file giả), sự kiện đóng được mô phỏng.
//  1) sạch -> đóng/thoát đi luôn, không hỏi  2) chưa lưu -> chặn + hỏi đúng tên, kind 'quit'  3) Cancel = ở lại, lần sau hỏi lại
//  4) No = thoát, các sự kiện đóng kế tiếp (cửa sổ -> before-quit) không hỏi lại  5) Yes = lưu rồi thoát; huỷ hộp chọn file / ghi lỗi = ở lại, dữ liệu còn nguyên
//  6) bấm X dồn khi đang hỏi chỉ một hộp  7) session-end (tắt máy) không chặn  8) state/confirm ném lỗi: state = coi là chưa lưu, confirm = ở lại và không kẹt
//  9) BUSY (đang có hộp Mới/Mở) = ở lại  10) sự đồng ý hết hạn nếu quit() không thoát được  11) nối đúng ở main.js (đóng cửa sổ, before-quit trước dọn dẹp, session-end).
const assert = require('assert'), fs = require('fs'), path = require('path');
const G = require('../main/quitguard');
const P = require('../main/project'), IO = require('../main/projectio'), D = require('../main/projectdirty'), F = require('../main/projectflow');
const { Decks } = require('../main/decks'), { Clips } = require('../main/clips'), K = require('../main/kmix');

const mem = init => { const m = Object.assign({}, init); return { m, get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const tick = () => new Promise(r => setImmediate(r));
const ev = () => ({ defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } });

function rig(opts) {
  const o = opts || {};
  const st = mem({ volume: 70 });
  const clips = new Clips(st), decks = new Decks(st);
  const km = new K.Kmix(st, { clipHas: id => clips.list().tabs.some(t => t.slots.some(c => c && c.id === id)) });
  const files = {}, log = { asks: [], quits: 0, saveAsks: 0 };
  const io = IO.createProjectIO({
    store: st,
    askSave: async name => { log.saveAsks++; return o.saveCancel ? null : 'C:\\DA\\' + name + '.ytp.json'; },
    askOpen: async () => 'C:\\DA\\B.ytp.json', confirmOpen: async () => true,
    readFile: async p => { if (!(p in files)) throw new Error('ENOENT'); return Buffer.from(files[p]); },
    statSize: async p => { if (!(p in files)) throw new Error('ENOENT'); return Buffer.byteLength(files[p]); },
    writeFile: async (p, text) => { if (o.failWrite && !/backup/.test(p)) throw new Error('đầy ổ'); files[p] = text; },
    removeFile: async p => { delete files[p]; }, backupFile: 'C:\\data\\project.backup.json'
  });
  const tracker = D.createTracker({ collect: () => P.collect(st), prime: () => { clips.list(); km.get(); } });
  tracker.state();
  const answers = [].concat(o.answers || []);
  let hold = null;
  const flow = F.createFlow({
    tracker, io, pack: () => false,
    askUnsaved: info => { log.asks.push(info); if (hold) return hold.promise; return Promise.resolve(answers.length ? answers.shift() : 'cancel'); },
    onState: () => {}
  });
  const timers = [];
  const guard = G.createQuitGuard({
    state: () => flow.state(), confirm: () => flow.confirmLeave('quit'), quit: () => { log.quits++; },
    setTimer: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }
  });
  return { st, decks, files, log, tracker, flow, guard, answers, timers, dirtyIt: () => decks.create('Bộ ' + Math.random().toString(36).slice(2, 6), '🎉'),
    holdAsk: () => { let res; const promise = new Promise(r => { res = r; }); hold = { promise, res }; return hold; } };
}

(async () => {
  // ---- 0) tham số
  assert.throws(() => G.createQuitGuard({}), /Thiếu/);

  // ---- 1) sạch: đi luôn
  { const r = rig(); const e = ev();
    assert.equal(r.guard.onClose(e), false); assert.equal(e.defaultPrevented, false);
    const b = ev(); assert.equal(r.guard.onBeforeQuit(b), false); assert.equal(b.defaultPrevented, false);
    await tick(); assert.equal(r.log.asks.length, 0, 'sạch thì không hỏi'); assert.equal(r.log.quits, 0, 'không tự gọi quit khi không chặn'); }

  // ---- 2) chưa lưu: chặn + hỏi đúng tên và kind 'quit'; 3) Cancel = ở lại, hỏi lại lần sau
  { const r = rig({ answers: ['cancel', 'cancel'] }); r.dirtyIt();
    const e = ev(); assert.equal(r.guard.onClose(e), true); assert.equal(e.defaultPrevented, true, 'đã chặn đóng');
    await tick(); await tick();
    assert.equal(r.log.asks.length, 1); assert.equal(r.log.asks[0].kind, 'quit'); assert.equal(r.log.asks[0].name, 'Dự án mới');
    assert.equal(r.log.quits, 0, 'Cancel thì không thoát'); assert.equal(r.guard.isAsking(), false);
    assert.equal(r.flow.state().dirty, true, 'dữ liệu còn nguyên, vẫn chưa lưu');
    const e2 = ev(); assert.equal(r.guard.onBeforeQuit(e2), true); await tick(); await tick();
    assert.equal(r.log.asks.length, 2, 'đóng lần nữa thì hỏi lại'); assert.equal(r.log.quits, 0); }

  // ---- 4) No = thoát; sự kiện đóng kế tiếp không hỏi lại
  { const r = rig({ answers: ['no'] }); r.dirtyIt();
    assert.equal(r.guard.onClose(ev()), true); await tick(); await tick();
    assert.equal(r.log.quits, 1, 'No -> quit()');
    const w = ev(), b = ev();
    assert.equal(r.guard.onClose(w), false); assert.equal(r.guard.onBeforeQuit(b), false);
    assert.equal(w.defaultPrevented || b.defaultPrevented, false, 'đã đồng ý thì không chặn nữa');
    assert.equal(r.log.asks.length, 1, 'chỉ một hộp'); assert.equal(r.log.saveAsks, 0, 'No không lưu'); }

  // ---- 5) Yes = lưu rồi thoát
  { const r = rig({ answers: ['yes'] }); r.dirtyIt();
    assert.equal(r.guard.onClose(ev()), true); await tick(); await tick(); await tick();
    assert.equal(r.log.saveAsks, 1); assert.equal(r.log.quits, 1, 'Yes -> lưu xong rồi thoát');
    assert.equal(Object.keys(r.files).some(p => /ytp\.json$/.test(p)), true, 'đã ghi file dự án');
    assert.equal(r.flow.state().dirty, false, 'lưu xong là sạch'); }
  // Yes nhưng huỷ hộp chọn file: ở lại, dữ liệu còn nguyên
  { const r = rig({ answers: ['yes'], saveCancel: true }); r.dirtyIt();
    assert.equal(r.guard.onClose(ev()), true); await tick(); await tick(); await tick();
    assert.equal(r.log.saveAsks, 1); assert.equal(r.log.quits, 0, 'huỷ chọn file thì KHÔNG thoát'); assert.equal(r.flow.state().dirty, true);
    assert.equal(r.guard.onClose(ev()), true, 'lần đóng sau vẫn chặn'); }
  // Yes nhưng ghi file lỗi (đầy ổ): ở lại
  { const r = rig({ answers: ['yes'], failWrite: true }); r.dirtyIt();
    assert.equal(r.guard.onClose(ev()), true); await tick(); await tick(); await tick();
    assert.equal(r.log.quits, 0, 'ghi lỗi thì KHÔNG thoát (không mất dữ liệu)'); assert.equal(r.flow.state().dirty, true); }

  // ---- 6) bấm X dồn khi đang hỏi: chỉ MỘT hộp
  { const r = rig(); r.dirtyIt(); const h = r.holdAsk();
    const e1 = ev(), e2 = ev(), e3 = ev();
    assert.equal(r.guard.onClose(e1), true); assert.equal(r.guard.onClose(e2), true); assert.equal(r.guard.onBeforeQuit(e3), true);
    assert.equal(e1.defaultPrevented && e2.defaultPrevented && e3.defaultPrevented, true, 'cả ba lần đều bị chặn');
    await tick(); assert.equal(r.log.asks.length, 1, 'chỉ một hộp dù bấm dồn'); assert.equal(r.guard.isAsking(), true);
    h.res('no'); await tick(); await tick(); await tick();
    assert.equal(r.log.quits, 1); assert.equal(r.guard.isAsking(), false); }

  // ---- 7) session-end (tắt máy/đăng xuất): không chặn dù chưa lưu
  { const r = rig(); r.dirtyIt(); r.guard.sessionEnd();
    const e = ev(); assert.equal(r.guard.onClose(e), false); assert.equal(e.defaultPrevented, false);
    assert.equal(r.guard.onBeforeQuit(ev()), false); await tick(); assert.equal(r.log.asks.length, 0, 'tắt máy không hỏi'); }

  // ---- 8) lỗi bất ngờ
  { // state ném lỗi -> coi là chưa lưu (hỏi)
    const asks = []; let q = 0;
    const g = G.createQuitGuard({ state: () => { throw new Error('hỏng'); }, confirm: async () => { asks.push(1); return { ok: false, reason: 'CANCEL' }; }, quit: () => { q++; } });
    const e = ev(); assert.equal(g.onClose(e), true); assert.equal(e.defaultPrevented, true); await tick(); assert.equal(asks.length, 1); assert.equal(q, 0); }
  { // confirm ném lỗi (đồng bộ hoặc bất đồng bộ) -> ở lại, không kẹt cờ đang hỏi
    for (const mk of [() => { throw new Error('x'); }, () => Promise.reject(new Error('y'))]) {
      let q = 0; const g = G.createQuitGuard({ state: () => ({ dirty: true }), confirm: mk, quit: () => { q++; } });
      assert.equal(g.onClose(ev()), true); await tick(); await tick();
      assert.equal(q, 0); assert.equal(g.isAsking(), false, 'không kẹt'); assert.equal(g.onClose(ev()), true, 'vẫn chặn lần sau'); } }
  { // state trả giá trị lạ (không phải {dirty:false}) -> coi là chưa lưu
    for (const bad of [null, undefined, {}, 'x']) { const g = G.createQuitGuard({ state: () => bad, confirm: async () => ({ ok: false }), quit() {} }); assert.equal(g.onClose(ev()), true, 'giá trị lạ = hỏi: ' + String(bad)); } }
  { // quit() ném lỗi không làm hỏng guard
    const g = G.createQuitGuard({ state: () => ({ dirty: true }), confirm: async () => ({ ok: true }), quit: () => { throw new Error('boom'); }, setTimer: () => 1 });
    assert.equal(g.onClose(ev()), true); await tick(); await tick(); assert.equal(g.onClose(ev()), false, 'đã đồng ý'); }

  // ---- 9) BUSY (đang có hộp Mới/Mở): ở lại, không thoát
  { const r = rig(); r.dirtyIt(); const h = r.holdAsk();
    const p = r.flow.newProject();          // hộp Mới/Mở đang mở (treo)
    await tick(); assert.equal(r.log.asks.length, 1);
    assert.equal(r.guard.onClose(ev()), true); await tick(); await tick();
    assert.equal(r.log.quits, 0, 'BUSY thì ở lại'); assert.equal(r.log.asks.length, 1, 'không mở thêm hộp'); assert.equal(r.guard.isAsking(), false);
    h.res('cancel'); await p; }

  // ---- 10) đồng ý rồi mà quit() không thoát được: sau resetMs thì quên (dữ liệu có thể đã đổi)
  { const r = rig({ answers: ['no', 'cancel'] }); r.dirtyIt();
    r.guard.onClose(ev()); await tick(); await tick();
    assert.equal(r.log.quits, 1); assert.equal(r.timers.length, 1); assert.equal(r.timers[0].ms, 5000, 'mặc định 5 giây');
    assert.equal(r.guard.onClose(ev()), false, 'còn hạn: không hỏi lại');
    r.timers[0].fn();                          // hết hạn
    const e = ev(); assert.equal(r.guard.onClose(e), true); assert.equal(e.defaultPrevented, true, 'hết hạn: hỏi lại'); await tick(); await tick(); assert.equal(r.log.asks.length, 2); }
  { const g = G.createQuitGuard({ state: () => ({ dirty: false }), confirm: async () => ({ ok: true }), quit() {}, resetMs: 1234, setTimer: () => 1 }); assert.ok(g); }

  // ---- 11) nối đúng ở main.js (không có Electron ở đây nên kiểm trên mã)
  { const main = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
    assert.ok(/win\.on\('close', e => \{ quitGuard\(\)\.onClose\(e\); \}\)/.test(main), 'cửa sổ chính: chặn đóng qua guard');
    assert.ok(/win\.on\('session-end'/.test(main) && /quitGuard\(\)\.sessionEnd\(\)/.test(main), 'session-end (tắt máy) không bị chặn');
    assert.ok(/confirm: \(\) => projectFlow\(\)\.confirmLeave\('quit'\)/.test(main), 'dùng lại hộp Yes/No/Cancel của U2.2');
    const iGuard = main.indexOf("app.on('before-quit', e => { quitHeld = quitGuard().onBeforeQuit(e); })");
    const iClean = main.indexOf("app.on('before-quit', () => { try { if (quitHeld) return;");
    assert.ok(iGuard > 0 && iClean > iGuard, 'before-quit của guard đăng ký TRƯỚC khâu dọn dẹp, và dọn dẹp bỏ qua khi đang hỏi');
    assert.ok(/if \(!quitHeld\) tv\.destroy\(\)/.test(main), 'không đóng cửa sổ TV khi đang hỏi lưu');
    assert.ok(/state: \(\) => \(win && !win\.isDestroyed\(\) \? projectFlow\(\)\.state\(\) : \{ dirty: false \}\)/.test(main), 'không có cửa sổ chính thì không hỏi'); }

  console.log('project-quit-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

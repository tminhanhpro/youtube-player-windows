'use strict';
/**
 * U2.2 — Luồng Mới / Lưu / Mở có hỏi "chưa lưu" (Yes / No / Cancel). LOGIC THUẦN (không Electron, không đĩa): hộp hỏi, projectio, tracker đưa vào qua `deps`.
 *   deps = { tracker,                 // main/projectdirty.js createTracker(...)
 *            io,                      // main/projectio.js createProjectIO(...)  (save / open / newProject / undo / cancel / recent / undoInfo)
 *            askUnsaved({ name, kind }) -> Promise<'yes'|'no'|'cancel'>,   // kind: 'new' | 'open' | 'quit'; giá trị lạ = 'cancel'
 *            pack?() -> boolean,      // có gói media khi Lưu hay không (tuỳ chọn đã lưu ở main)
 *            onState?(state),         // báo giao diện sau mỗi lần đổi trạng thái
 *            locked?() -> boolean,    // K19: bản Free. Lưu / Mở / Mới trả LICENSE, không gọi io
 *            askLocked?({ name, kind }) -> Promise<boolean> }   // K19: bản Free còn thay đổi chưa lưu: true = vẫn đi tiếp
 *   state()            -> { name, dirty }
 *   confirmLeave(kind) -> { ok:true } | { ok:false, reason }   // hỏi khi dirty: Yes = Lưu rồi đi tiếp (Lưu bị huỷ/lỗi thì KHÔNG đi tiếp), No = bỏ thay đổi, Cancel = ở lại. Dùng lại ở U2.3 (thoát app).
 *   save() / open(path?) / newProject() / undo()   như projectio nhưng kết quả có thêm `state`; Mới/Mở khi dirty đi qua confirmLeave trước.
 * Một lúc chỉ một thao tác (bấm dồn Mới/Mở không mở hai hộp hỏi): BUSY.
 */
const ANSWERS = ['yes', 'no', 'cancel'];

function createFlow(deps) {
  const d = deps || {};
  if (!d.tracker || !d.io) throw new Error('Thiếu tracker/io');
  let busy = false;
  const state = () => d.tracker.state();
  const push = () => { try { if (typeof d.onState === 'function') d.onState(state()); } catch (e) { /* giao diện tự đọc lại ở lần hỏi kế */ } };
  const run = fn => async (...a) => { if (busy) return { ok: false, reason: 'BUSY' }; busy = true; try { return await fn(...a); } finally { busy = false; push(); } };

  const locked = () => typeof d.locked === 'function' && d.locked() === true;
  const NO = () => ({ ok: false, reason: 'LICENSE' });

  async function leave(kind) {
    if (!d.tracker.isDirty()) return { ok: true };
    if (locked()) {   // không lưu được: báo rõ, chỉ đi tiếp khi người dùng đồng ý
      let go = false;
      try { go = (await d.askLocked({ name: d.tracker.name(), kind })) === true; } catch (e) { go = false; }
      return go ? { ok: true } : { ok: false, reason: 'CANCEL' };
    }
    let a = 'cancel';
    try { a = await d.askUnsaved({ name: d.tracker.name(), kind }); } catch (e) { a = 'cancel'; }
    if (!ANSWERS.includes(a)) a = 'cancel';
    if (a === 'cancel') return { ok: false, reason: 'CANCEL' };
    if (a === 'no') return { ok: true };
    const r = await d.io.save(d.tracker.name(), { pack: !!(d.pack && d.pack()) });
    if (!r || !r.ok) return { ok: false, reason: (r && r.reason) || 'WRITE', stage: 'save' };   // không lưu được thì không bỏ dữ liệu
    d.tracker.markSaved(r.name);
    return { ok: true, saved: r };
  }
  const withState = r => ({ ...r, state: state() });

  const save = run(async () => {
    if (locked()) return withState(NO());
    const r = await d.io.save(d.tracker.name(), { pack: !!(d.pack && d.pack()) });
    if (r && r.ok) d.tracker.markSaved(r.name);
    return withState(r || { ok: false, reason: 'WRITE' });
  });
  const open = run(async p => {
    if (locked()) return withState(NO());
    const g = await leave('open'); if (!g.ok) return withState(g);
    const r = await d.io.open(p);
    if (r && r.ok) d.tracker.markOpened(r.name);
    return withState(r || { ok: false, reason: 'READ' });
  });
  const newProject = run(async () => {
    if (locked()) return withState(NO());
    const g = await leave('new'); if (!g.ok) return withState(g);
    const r = await d.io.newProject();
    if (r && r.ok) d.tracker.markNew();
    return withState(r || { ok: false, reason: 'WRITE' });
  });
  const undo = run(async () => {
    const r = await d.io.undo();
    if (r && r.ok) d.tracker.undoLoad();   // không nhớ lần Mở trước (vd. sau khi tắt/mở app) thì ảnh gốc giữ nguyên: dữ liệu khác -> chưa lưu (an toàn)
    return withState(r || { ok: false, reason: 'NO_BACKUP' });
  });
  const confirmLeave = run(async kind => leave(kind === 'quit' || kind === 'open' ? kind : 'new'));

  return { state, save, open, newProject, undo, confirmLeave, cancel: () => d.io.cancel(), recent: () => d.io.recent(), undoInfo: () => d.io.undoInfo() };
}

module.exports = { ANSWERS, createFlow };

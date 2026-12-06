'use strict';
/**
 * U2.3 — Hỏi lưu khi THOÁT app. LOGIC THUẦN (không Electron): sự kiện đóng/thoát đưa vào qua `onClose(e)` / `onBeforeQuit(e)`.
 *   deps = { state() -> { dirty },                    // dự án có đang \"chưa lưu\" không (projectFlow().state()); ném lỗi = coi là chưa lưu (hỏi còn hơn mất dữ liệu)
 *            confirm() -> Promise<{ ok, reason? }>,   // hộp Yes/No/Cancel (projectFlow().confirmLeave('quit')); ok:true = được thoát
 *            quit() }                                  // thoát thật sau khi được đồng ý (app.quit())
 *   onClose(e) / onBeforeQuit(e): e có preventDefault(). Trả true nếu đã CHẶN lần đóng này (đang hỏi hoặc người dùng chọn ở lại).
 *   sessionEnd(): Windows báo tắt máy/đăng xuất (`session-end`) -> KHÔNG chặn nữa (chặn sẽ làm Windows không tắt được).
 * Quy tắc: sạch = đi luôn, không hỏi · chưa lưu = chặn rồi hỏi MỘT hộp (bấm X dồn không mở hai hộp) · Yes = lưu rồi thoát (lưu bị huỷ/lỗi thì ở lại)
 * · No = thoát, bỏ thay đổi · Cancel/lỗi = ở lại và lần đóng sau hỏi lại. Được đồng ý rồi thì các sự kiện đóng kế tiếp (cửa sổ, before-quit) đi qua không hỏi lại;
 * nếu quit() không thoát được sau `resetMs` thì quên sự đồng ý (dữ liệu có thể đã đổi).
 */
function createQuitGuard(deps) {
  const d = deps || {};
  if (typeof d.state !== 'function' || typeof d.confirm !== 'function' || typeof d.quit !== 'function') throw new Error('Thiếu state/confirm/quit');
  const timer = typeof d.setTimer === 'function' ? d.setTimer : (fn, ms) => { const t = setTimeout(fn, ms); if (t && t.unref) t.unref(); return t; };
  const resetMs = Number.isFinite(d.resetMs) && d.resetMs > 0 ? d.resetMs : 5000;
  let asking = false, approved = false, ending = false;

  function isDirty() { try { const s = d.state(); return !(s && s.dirty === false); } catch (e) { return true; } }
  function prevent(e) { try { if (e && typeof e.preventDefault === 'function') e.preventDefault(); } catch (x) { /* bỏ qua */ } }

  function ask() {
    asking = true;
    let p;
    try { p = Promise.resolve(d.confirm()); } catch (e) { p = Promise.resolve({ ok: false, reason: 'ERROR' }); }
    p.catch(() => ({ ok: false, reason: 'ERROR' })).then(r => {
      asking = false;
      if (!(r && r.ok === true)) return;       // Cancel / Lưu lỗi / BUSY / ném lỗi: ở lại
      approved = true;
      timer(() => { approved = false; }, resetMs);
      try { d.quit(); } catch (e) { /* app tự lo; sự đồng ý hết hạn sau resetMs */ }
    });
  }

  function handle(e) {
    if (ending || approved) return false;
    if (!isDirty()) return false;
    prevent(e);
    if (!asking) ask();
    return true;
  }

  return { onClose: handle, onBeforeQuit: handle, sessionEnd: () => { ending = true; }, isAsking: () => asking };
}

module.exports = { createQuitGuard };

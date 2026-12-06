'use strict';
/**
 * UX.6 — Chống ngủ màn hình khi ĐANG DIỄN. LOGIC THUẦN (không Electron): `powerSaveBlocker` đưa vào qua deps.blocker
 * (Electron: { start(type) -> id, stop(id) }), nên test được bằng bản giả.
 *   createShowGuard({ blocker }) -> { setLive(on), setOutput(on), state(), release() }
 * Quy tắc (R9: mặc định an toàn, ghi ở HUONG_DAN): chặn ngủ màn hình (`prevent-display-sleep`) khi và CHỈ KHI
 *   ĐANG DIỄN bật  VÀ  Output (màn LED) đang mở.
 * -> tắt LED thì tự thả; mở LED lại (vẫn ĐANG DIỄN) thì chặn lại; tắt ĐANG DIỄN thì thả; release() (thoát app) thả hết.
 * Chỉ `true` đúng nghĩa mới bật (chuỗi 'true', 1, {} ... đều coi là tắt — R4). Lỗi từ blocker không làm hỏng luồng: coi như không chặn được.
 * `live` cũng là CỜ KHOÁ SHOW dùng chung (U7.8 đọc cờ này, không làm cơ chế thứ hai).
 */
const TYPE = 'prevent-display-sleep';

function createShowGuard(deps) {
  const d = deps || {}, b = d.blocker;
  if (!b || typeof b.start !== 'function' || typeof b.stop !== 'function') throw new Error('Thiếu blocker.start/stop');
  let live = false, output = false, held = false, hid = null;

  function sync() {
    const want = live && output;
    if (want && !held) {
      try { hid = b.start(TYPE); held = true; } catch (e) { hid = null; held = false; }
    } else if (!want && held) {
      try { b.stop(hid); } catch (e) { /* bỏ qua: coi như đã thả */ }
      held = false; hid = null;
    }
  }
  const state = () => ({ live, output, blocking: held });
  return {
    setLive(on) { live = on === true; sync(); return state(); },
    setOutput(on) { output = on === true; sync(); return state(); },
    state,
    release() { live = false; output = false; sync(); return state(); }
  };
}

module.exports = { createShowGuard, TYPE };

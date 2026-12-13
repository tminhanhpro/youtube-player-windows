'use strict';
/** U17.3a — Phím tắt TOÀN CỤC (globalShortcut): phần lõi THUẦN (không cần Electron; `gs` là đối tượng giống globalShortcut, test dùng bản giả).
 *
 *  Nguyên tắc (để khỏi cướp phím của app khác — kế hoạch U17.3):
 *   · Mặc định TẮT (settings.hotkeysGlobal = false). Tắt thì không đăng ký gì với Windows.
 *   · Chỉ phím «an toàn» được làm toàn cục: có Ctrl hoặc Alt, hoặc F1–F24 đứng một mình; không trùng phím cố định của app (HOTKEYS.canBeGlobal).
 *     Phím chữ trơn / Shift+chữ KHÔNG bao giờ được đăng ký toàn cục — chúng vẫn chạy bình thường khi đang đứng trong cửa sổ app.
 *   · Chỉ đăng ký khi KHÔNG có cửa sổ nào của app đang được chọn (focus). Đang đứng trong app thì phím đi đường cũ (bộ phân phối ở cửa sổ chủ,
 *     có chống gõ chữ / hộp thoại) — nên gõ chữ trong app không bao giờ bị phím toàn cục cướp, và một phím không chạy hai lần.
 *   · Một tổ hợp phím chỉ đăng ký MỘT lần dù có nhiều hành động dùng chung (khác chế độ). Khi bấm, chỉ gửi tổ hợp phím (accel) cho cửa sổ chủ;
 *     cửa sổ chủ tra đúng như phím thường (HR.find theo chế độ hiện tại) và chạy qua cùng bộ chạy lệnh.
 *   · Phím bị chương trình khác giữ (register trả false) hoặc Windows từ chối (ném lỗi) -> ghi vào `failed`, không ném lỗi ra ngoài.
 *
 *  API: toElectronAccel(accel) · plan(list) · isAppFocused(focused, main, url) · createGlobal({ gs, fire }) -> { sync(list, enabled, appFocused), release(), status() }
 */
const HOTKEYS = require('./hotkeys');

const NUM_MAP = { NumAdd: 'numadd', NumSub: 'numsub', NumMult: 'nummult', NumDiv: 'numdiv', NumDec: 'numdec' };

/** Phím chuẩn của app ('Ctrl+Alt+Num1') -> chuỗi Electron nhận ('Ctrl+Alt+num1'). Không hiểu được -> null. */
function toElectronAccel(accel) {
  const p = HOTKEYS.parseAccel(accel); if (!p) return null;
  let key = p.key;
  if (/^Num[0-9]$/.test(key)) key = 'num' + key.slice(3);
  else if (NUM_MAP[key]) key = NUM_MAP[key];
  return [p.ctrl && 'Ctrl', p.alt && 'Alt', p.shift && 'Shift', key].filter(Boolean).join('+');
}

/** Danh sách phím (thô hoặc đã chuẩn hoá) -> { groups:[{ accel, electron, ids }], skipped:[{ id, accel, why }] }.
 *  Chỉ xét phần CÓ HIỆU LỰC (đã bỏ mục trùng phím cố định / trùng nhau). Phím không an toàn làm toàn cục -> skipped (why:'NOT_GLOBAL'). */
function plan(list) {
  const act = HOTKEYS.effective(HOTKEYS.normList(list)), groups = [], skipped = [];
  for (const e of act) {
    if (!HOTKEYS.canBeGlobal(e.accel)) { skipped.push({ id: e.id, accel: e.accel, why: 'NOT_GLOBAL' }); continue; }
    const g = groups.find(x => x.accel === e.accel);
    if (g) g.ids.push(e.id); else groups.push({ accel: e.accel, electron: toElectronAccel(e.accel), ids: [e.id] });
  }
  return { groups, skipped };
}

/** U17.3b — «app đang được chọn» theo nghĩa của phím tắt: cửa sổ đang có focus là cửa sổ CHỦ (nơi phím được xử lý tại chỗ) hoặc cửa sổ CÀI ĐẶT
 *  (nơi bấm phím để gán — không được để phím toàn cục nuốt mất phím đang bấm). Cửa sổ khác (Output/TV, SMIX, Mapping, soạn mẫu…) không có bộ phân phối phím,
 *  nên khi đứng ở đó mà công tắc toàn cục BẬT thì phím toàn cục vẫn chạy được. Không có cửa sổ nào của app được chọn -> false. */
function isAppFocused(focused, main, url) {
  if (!focused) return false;
  if (main && focused === main) return true;
  return typeof url === 'string' && /^http:\/\/127\.0\.0\.1:[0-9]{1,5}\/ui\/settings\.html(#|$)/.test(url);
}

function createGlobal(o) {
  const gs = o && o.gs, fire = o && typeof o.fire === 'function' ? o.fire : () => {};
  if (!gs || typeof gs.register !== 'function' || typeof gs.unregister !== 'function') throw new Error('Thiếu globalShortcut');
  const on = new Map();                                   // accel -> electron: đang đăng ký thật với Windows
  let failed = [], skipped = [], enabled = false, focused = false;

  function drop(accel) { const el = on.get(accel); on.delete(accel); try { gs.unregister(el); } catch (e) { /* bỏ qua */ } }
  function releaseAll() { for (const a of Array.from(on.keys())) drop(a); }

  /** list = danh sách phím thô; enabled = công tắc «phím toàn cục»; appFocused = có cửa sổ app đang được chọn.
   *  Đăng ký đúng phần cần thiết (không đăng ký lại cái đã có) rồi trả trạng thái. */
  function sync(list, en, appFocused) {
    enabled = en === true; focused = appFocused === true;
    const pl = plan(list); skipped = pl.skipped; failed = [];
    const want = enabled && !focused ? pl.groups : [];
    const wantSet = new Set(want.map(g => g.accel));
    for (const a of Array.from(on.keys())) if (!wantSet.has(a)) drop(a);
    for (const g of want) {
      if (on.has(g.accel)) continue;
      if (!g.electron) { failed.push({ accel: g.accel, ids: g.ids.slice(), why: 'INVALID' }); continue; }
      let ok = false, why = 'TAKEN';
      try { ok = gs.register(g.electron, () => { try { fire(g.accel); } catch (e) { /* bỏ qua */ } }) === true; } catch (e) { ok = false; why = 'INVALID'; }
      if (ok) on.set(g.accel, g.electron); else failed.push({ accel: g.accel, ids: g.ids.slice(), why });
    }
    return status();
  }
  /** { enabled, focused, active (đang đăng ký thật), registered:[accel], failed:[{accel,ids,why:'TAKEN'|'INVALID'}], skipped:[{id,accel,why}] } */
  function status() {
    return { enabled, focused, active: on.size > 0, registered: Array.from(on.keys()), failed: failed.map(f => Object.assign({}, f, { ids: f.ids.slice() })), skipped: skipped.map(s => Object.assign({}, s)) };
  }
  return { sync, release() { releaseAll(); enabled = false; return status(); }, status };
}

module.exports = { toElectronAccel, plan, isAppFocused, createGlobal };

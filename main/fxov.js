'use strict';
/**
 * U11.1 — Lớp phủ LED FX trên Program (logic thuần, test bằng node).
 *
 * Trạng thái lớp phủ nằm ở main (một nguồn duy nhất); cửa sổ Output và khung Program/Preview của bảng điều khiển chỉ VẼ theo gói 'fxov'.
 *   state = { on:false } | { on:true, fx:'petals', density:0.25..2, speed:0.2..3, color:'#rrggbb', n }   (n tăng mỗi lần đổi, để cửa sổ biết gói mới)
 *
 *   const ov = createFxOv({ fxDef(id) -> { overlay, color } | null, mode() -> 'KARAOKE'|'FULL'|'SMIX', send(state) })
 *   ov.get()                    -> state (bản sao)
 *   ov.on(fxId, opts?)          -> { ok:true, state } | { ok:false, why:'nomode'|'fx' }     bật MỘT hiệu ứng (thay hiệu ứng đang chạy)
 *   ov.set(opts)                -> { ok:true, state } | { ok:false, why:'nomode'|'off' }    đổi mật độ/tốc độ/màu của hiệu ứng đang chạy
 *   ov.off()                    -> { ok:true, state }                                     tắt (đang tắt thì không gửi lại)
 *   ov.onMode(mode)             -> sang KARAOKE thì tự tắt (KARAOKE giữ y như cũ — R15)
 *
 * U11.11b: mẫu «Của tôi» (ảnh/video nạp từ máy) cũng đi qua lớp phủ này: fxDef(id) trả thêm `mine:{ url, type:'image'|'video', blend:''|'screen'|'lighten' }` (url do proxy cục bộ cấp, không file://);\n *   state có thêm `mine` (đã ép về dạng an toàn) để cửa sổ vẽ biết dựng ảnh/video thay vì canvas hạt. Thiếu `mine` = mẫu hạt như cũ.\n * Quy tắc: giá trị lạ ép về an toàn (R4); chỉ hiệu ứng có `overlay:true` (nền trong suốt) mới phủ được; KARAOKE không bật được.
 * Không đụng nhạc, hàng đợi, Bàn LED, SMIX: lớp phủ nằm trên clip/template/SMIX và DƯỚI FTB/Blackout/Màn chờ/Test (do cửa sổ vẽ quyết định tầng).
 * Không lưu vào dự án / cài đặt (R9: tắt app là mất, mở lại không tự phủ lên LED).
 */
const SPEED_MIN = 0.2, SPEED_MAX = 3, SPEED_DEF = 1;
const DENSITY_MIN = 0.25, DENSITY_MAX = 2, DENSITY_DEF = 1;
const ID_OK = /^[A-Za-z0-9_-]{1,40}$/;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
function numOr(v, d) { const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v; return typeof n === 'number' && Number.isFinite(n) ? n : d; }
const round2 = v => Math.round(v * 100) / 100;
function normColor(c, d) {
  let s = typeof c === 'string' ? c.trim() : '';
  if (/^#[0-9a-fA-F]{3}$/.test(s)) s = '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toLowerCase() : d;
}
/** Ép tuỳ chọn về khoảng an toàn. base = giá trị hiện có (đổi một phần thì giữ phần còn lại); defColor = màu mặc định của hiệu ứng. */
function normOpts(raw, base, defColor) {
  const o = raw && typeof raw === 'object' ? raw : {}, b = base && typeof base === 'object' ? base : {};
  const dc = normColor(defColor, '#ffffff');
  return {
    density: round2(clamp(numOr(o.density, numOr(b.density, DENSITY_DEF)), DENSITY_MIN, DENSITY_MAX)),
    speed: round2(clamp(numOr(o.speed, numOr(b.speed, SPEED_DEF)), SPEED_MIN, SPEED_MAX)),
    color: normColor(o.color, normColor(b.color, dc))
  };
}

const MINE_BLENDS = ['', 'screen', 'lighten'];
/** U11.11b: ép `mine` về dạng an toàn; không có url hợp lệ (http/https cục bộ) -> null (mẫu coi như không dùng được). */
function normMine(m) {
  if (!m || typeof m !== 'object') return null;
  const url = typeof m.url === 'string' ? m.url.trim() : '';
  if (!/^https?:\/\/[^\s]{1,400}$/.test(url)) return null;
  const type = m.type === 'video' ? 'video' : 'image';
  return { url, type, blend: type === 'video' && MINE_BLENDS.includes(m.blend) ? m.blend : '' };
}

function createFxOv(o) {
  o = o || {};
  const fxDef = typeof o.fxDef === 'function' ? o.fxDef : () => null;
  const mode = typeof o.mode === 'function' ? o.mode : () => 'FULL';
  const send = typeof o.send === 'function' ? o.send : () => {};
  let st = { on: false }, n = 0;
  const snap = () => ({ ...st });
  const push = () => { try { send(snap()); } catch (e) { /* cửa sổ đóng: bỏ qua */ } };
  const def = id => { if (typeof id !== 'string' || !ID_OK.test(id)) return null; let d = null; try { d = fxDef(id); } catch (e) { d = null; } if (!d || d.overlay !== true) return null; if (d.mine !== undefined && !normMine(d.mine)) return null; return d; };
  const karaoke = () => mode() === 'KARAOKE';
  return {
    get: snap,
    on(fxId, opts) {
      if (karaoke()) return { ok: false, why: 'nomode' };
      const d = def(fxId); if (!d) return { ok: false, why: 'fx' };
      const mine = d.mine !== undefined ? normMine(d.mine) : null;
      st = { on: true, fx: fxId, ...normOpts(opts, null, d.color), ...(mine ? { mine } : {}), n: ++n };   // hiệu ứng mới: bắt đầu từ màu mặc định của nó (không giữ màu hiệu ứng trước)
      push(); return { ok: true, state: snap() };
    },
    set(opts) {
      if (karaoke()) return { ok: false, why: 'nomode' };
      if (!st.on) return { ok: false, why: 'off' };
      const d = def(st.fx), next = normOpts(opts, st, d && d.color);
      if (next.density === st.density && next.speed === st.speed && next.color === st.color) return { ok: true, state: snap() };   // không đổi: không gửi lại
      st = { ...st, ...next, n: ++n }; push(); return { ok: true, state: snap() };
    },
    off() { if (!st.on) return { ok: true, state: snap() }; st = { on: false }; n++; push(); return { ok: true, state: snap() }; },
    onMode(m) { if (m === 'KARAOKE' && st.on) { st = { on: false }; n++; push(); } }
  };
}

module.exports = { createFxOv, normOpts, normMine, MINE_BLENDS, SPEED_MIN, SPEED_MAX, SPEED_DEF, DENSITY_MIN, DENSITY_MAX, DENSITY_DEF };

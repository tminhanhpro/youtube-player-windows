'use strict';
/**
 * U7.5 — Cabin LED & raster (logic thuần, không DOM, test bằng node; trình duyệt dùng qua window.sledCabin).
 *   sledCabin.PRESETS / presetById(id) / matchPreset(cabin)     cabin có sẵn (P3 128×128 …) + 'custom'
 *   sledCabin.normCabin(v) / normState(v)                        ép giá trị lạ về an toàn (R4)
 *   sledCabin.raster(state)        cột × hàng cabin -> { ok, w, h, count, widthM, heightM, areaM2 } (w×h là raster điểm ảnh)
 *   sledCabin.fromMeters(state, widthM, heightM)                 nhập theo mét -> số cột/hàng gần nhất (tối thiểu 1) rồi tính raster
 *   sledCabin.summary(r) / sizeText(r)                           "120 cabin · 30 m²" · "6 × 5 m"
 *   sledCabin.snapMove(r, cabin, size) / snapResize(r, handle, cabin, size, minZone)    hít vùng vào lưới cabin (gốc ở góc trên-trái canvas)
 */
(function (root) {
  const PX_MIN = 16, PX_MAX = 1024, MM_MIN = 10, MM_MAX = 2000, COUNT_MAX = 4096;
  const W_MAX = 16384, H_MAX = 8192, AREA_MAX = 7680 * 4320;   // cùng giới hạn canvas của main/outputs.js (8K)
  const PRESETS = Object.freeze([
    Object.freeze({ id: 'p3', name: 'P3 · 128×128 điểm · 384×384 mm', pw: 128, ph: 128, mmw: 384, mmh: 384 }),
    Object.freeze({ id: 'p391', name: 'P3.91 · 128×128 điểm · 500×500 mm', pw: 128, ph: 128, mmw: 500, mmh: 500 }),
    Object.freeze({ id: 'p26', name: 'P2.6 · 192×192 điểm · 500×500 mm', pw: 192, ph: 192, mmw: 500, mmh: 500 }),
  ]);
  const DEFAULT_ID = 'p3';
  const num = v => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(String(v).replace(',', '.')) : NaN);
  const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)));
  const r3 = v => Math.round(v * 1000) / 1000;
  const presetById = id => PRESETS.find(p => p.id === id) || null;

  /** Cabin hợp lệ { pw, ph, mmw, mmh }: điểm ảnh 16–1024, mm 10–2000 (làm tròn 0,1). Thiếu/lạ -> lấy theo P3 mặc định. */
  function normCabin(v) {
    const d = presetById(DEFAULT_ID), o = v && typeof v === 'object' ? v : {};
    const px = (x, def) => (Number.isFinite(num(x)) ? clampInt(num(x), PX_MIN, PX_MAX) : def);
    const mm = (x, def) => (Number.isFinite(num(x)) ? Math.max(MM_MIN, Math.min(MM_MAX, Math.round(num(x) * 10) / 10)) : def);
    return { pw: px(o.pw, d.pw), ph: px(o.ph, d.ph), mmw: mm(o.mmw, d.mmw), mmh: mm(o.mmh, d.mmh) };
  }
  /** Id cabin có sẵn khớp đúng 4 số, không khớp thì 'custom'. */
  function matchPreset(c) {
    const n = normCabin(c), p = PRESETS.find(q => q.pw === n.pw && q.ph === n.ph && q.mmw === n.mmw && q.mmh === n.mmh);
    return p ? p.id : 'custom';
  }
  /** Trạng thái { cabin, cols, rows } hợp lệ: số cột/hàng nguyên 1–4096 (mặc định 10 × 6). */
  function normState(v) {
    const o = v && typeof v === 'object' ? v : {};
    const n = (x, def) => (Number.isFinite(num(x)) ? clampInt(num(x), 1, COUNT_MAX) : def);
    return { cabin: normCabin(o.cabin), cols: n(o.cols, 10), rows: n(o.rows, 6) };
  }
  /** Tính raster cho `state`. Quá giới hạn canvas (16384 × 8192, tối đa 8K) -> { ok:false, error } (vẫn kèm số đã tính để hiển thị). */
  function raster(state) {
    const s = normState(state), c = s.cabin;
    const w = s.cols * c.pw, h = s.rows * c.ph, count = s.cols * s.rows;
    const widthM = r3(s.cols * c.mmw / 1000), heightM = r3(s.rows * c.mmh / 1000), areaM2 = r3(s.cols * s.rows * c.mmw * c.mmh / 1e6);
    const out = { ok: true, cols: s.cols, rows: s.rows, w, h, count, widthM, heightM, areaM2 };
    if (w > W_MAX || h > H_MAX || w * h > AREA_MAX) { out.ok = false; out.error = 'Raster ' + w + ' × ' + h + ' vượt cỡ canvas tối đa (16384 × 8192, tối đa 8K).'; }
    return out;
  }
  /** Nhập bề ngang × bề cao theo mét -> số cột/hàng làm tròn gần nhất (tối thiểu 1). Số không dương/không phải số -> null. */
  function fromMeters(state, widthM, heightM) {
    const s = normState(state), wm = num(widthM), hm = num(heightM);
    if (!Number.isFinite(wm) || !Number.isFinite(hm) || wm <= 0 || hm <= 0) return null;
    const cols = clampInt(wm * 1000 / s.cabin.mmw, 1, COUNT_MAX), rows = clampInt(hm * 1000 / s.cabin.mmh, 1, COUNT_MAX);
    return normState({ cabin: s.cabin, cols, rows });
  }
  const fmtNum = v => String(r3(v)).replace('.', ',');
  const fmtArea = v => String(Math.round(v * 100) / 100).replace('.', ',');
  /** "120 cabin · 30 m²" (diện tích làm tròn 2 chữ số, dấu phẩy thập phân). */
  const summary = r => r.count + ' cabin · ' + fmtArea(r.areaM2) + ' m²';
  /** "6 × 5 m" (kích thước thật của màn). */
  const sizeText = r => fmtNum(r.widthM) + ' × ' + fmtNum(r.heightM) + ' m';

  // ---------------------------------------------------------------- hít vào lưới cabin (gốc ở góc trên-trái canvas)
  const toStep = (v, step) => Math.round(v / step) * step;
  /** Dời: góc trái-trên làm tròn vào bội của cabin; giữ cỡ, kẹp trong canvas. */
  function snapMove(r, cabin, size) {
    const c = normCabin(cabin);
    const x = Math.max(0, Math.min(Math.max(0, size.w - r.w), toStep(r.x, c.pw))), y = Math.max(0, Math.min(Math.max(0, size.h - r.h), toStep(r.y, c.ph)));
    return { ...r, x, y };
  }
  /** Đổi cỡ: chỉ các mép đang kéo ('n','s','e','w'…) làm tròn vào bội của cabin; giữ cỡ tối thiểu `minZone` và trong canvas
   *  (mép phải/dưới của canvas luôn là mép hợp lệ dù canvas không chia hết cho cabin). */
  function snapResize(r, handle, cabin, size, minZone) {
    const c = normCabin(cabin), h = String(handle || ''), mz = Number.isFinite(num(minZone)) ? num(minZone) : 16;
    let l = r.x, t = r.y, rt = r.x + r.w, b = r.y + r.h;
    const cl = (v, lo, hi) => Math.max(lo, Math.min(Math.max(lo, hi), v));
    if (h.includes('w')) l = cl(toStep(l, c.pw), 0, rt - mz);
    if (h.includes('e')) rt = cl(toStep(rt, c.pw), l + mz, size.w);
    if (h.includes('n')) t = cl(toStep(t, c.ph), 0, b - mz);
    if (h.includes('s')) b = cl(toStep(b, c.ph), t + mz, size.h);
    return { ...r, x: l, y: t, w: rt - l, h: b - t };
  }

  const api = { PRESETS, PX_MIN, PX_MAX, MM_MIN, MM_MAX, COUNT_MAX, presetById, normCabin, matchPreset, normState, raster, fromMeters, summary, sizeText, snapMove, snapResize };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.sledCabin = api;
})(typeof window !== 'undefined' ? window : globalThis);

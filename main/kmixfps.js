'use strict';
/**
 * GĐ18.8 — Đồng hồ FPS của KMIX, phần main (logic thuần, không Electron, kiểm thử bằng node).
 * Cửa sổ TV (renderer/fpsmeter.js) đo rồi gửi kênh 'kmix-fps' về main; main KHÔNG tin dữ liệu thô mà lọc lại:
 *   - chỉ nhận id lớp đang có trong KMIX (lạ thì bỏ), tối đa 12 lớp, số được kẹp trong khoảng hợp lý, cờ chỉ nhận đúng `true`;
 *   - giữ kết quả mới nhất; quá `STALE_MS` không có báo cáo mới thì coi như không còn (cửa sổ KMIX hiện "—", không cảnh báo cũ).
 *
 *   const f = createKmixFps({ layerIds: () => ['l…'], now: Date.now })
 *   f.ingest(raw) -> info | null        info = { t, raf, playing, hidden, layers:[{id,fps,nominal,rate,drop,playing,bad}], slow:[id…], rafBad, overloaded }
 *   f.info() -> info | null (null nếu chưa có hoặc đã hết hạn) · f.reset()
 * Không đụng nhạc, hàng đợi, Bàn LED (R11): chỉ giữ số liệu đo.
 */
const STALE_MS = 3500;
const MAX_LAYERS = 12;

const fin = v => typeof v === 'number' && Number.isFinite(v);
const clampN = (v, lo, hi, dp) => { if (!fin(v)) return null; const k = Math.pow(10, dp); return Math.round(Math.min(hi, Math.max(lo, v)) * k) / k; };

function sanitize(d, ids) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.layers)) return null;
  const ok = new Set(Array.isArray(ids) ? ids : []), seen = new Set(), layers = [];
  for (const x of d.layers) {
    if (layers.length >= MAX_LAYERS) break;
    if (!x || typeof x.id !== 'string' || !ok.has(x.id) || seen.has(x.id)) continue;
    seen.add(x.id);
    layers.push({
      id: x.id,
      fps: clampN(x.fps, 0, 1000, 1), nominal: clampN(x.nominal, 0, 1000, 1),
      rate: clampN(x.rate, 0, 20, 2), drop: clampN(x.drop, 0, 1, 2),
      playing: x.playing === true, bad: x.playing === true && x.bad === true
    });
  }
  const slow = layers.filter(l => l.bad).map(l => l.id);
  const rafBad = d.rafBad === true;
  return {
    raf: clampN(d.raf, 0, 1000, 1), playing: Math.round(clampN(d.playing, 0, MAX_LAYERS, 0) || 0), hidden: d.hidden === true,
    layers, slow, rafBad, overloaded: slow.length > 0 || rafBad
  };
}

function createKmixFps(o) {
  o = o || {};
  const now = o.now || Date.now, layerIds = o.layerIds || (() => []);
  let last = null;
  return {
    ingest(raw) {
      let ids = []; try { ids = layerIds(); } catch (e) { /* ignore */ }
      const c = sanitize(raw, ids);
      if (!c) return null;
      c.t = now(); last = c; return c;
    },
    info() { return last && now() - last.t <= STALE_MS ? last : null; },
    reset() { last = null; },
    STALE_MS
  };
}

module.exports = { createKmixFps, sanitize, STALE_MS, MAX_LAYERS };

'use strict';
/** U16.5 — «Admin trên điện thoại»: lõi THUẦN (không HTTP, không Electron; mọi thứ ngoài qua `deps`, nên test bằng node).
 *  Cổng quyền Admin do server.js lo (`/api/admin/...` cần PIN Admin — U16.2); ở đây chỉ làm việc sau cổng.
 *
 *  Phạm vi (đúng plan): ẩn/hiện layer · chỉnh số X/Y/Rộng/Cao của Mapping từng layer · chỉnh số X/Y/Rộng/Cao của vùng trong Map LED đang dùng · chọn nhóm
 *  (= chọn bộ Map LED đang dùng; '' = canvas trong Cài đặt — mặc định an toàn theo R9, plan không nói «nhóm» là gì khác).
 *  Không có đường xoá/tạo/xuất, không đụng nhạc/hàng đợi/Bàn LED (R11).
 *
 *  Khoá show (U7.8): ĐANG DIỄN thì mọi sửa Map/Mapping bị chặn (SHOW_LOCK) — giống cửa sổ Map LED/hộp Mapping; ẩn/hiện layer vẫn được (không phải Map/Mapping).
 *
 *  deps: layers() -> [layer] · eff() -> { canvas:{w?,h?}, zones, mapId } · maps() -> danh sách Map · active() -> id Map đang dùng ('' = không)
 *        live() -> boolean · layerSet(id, patch) -> { reason } · mapSave(map) -> { error } · mapActive(id) -> { error }
 *  Mọi hàm trả { ok:true, ... } | { ok:false, why } với why: NOTFOUND | INVALID | LOCKED | SHOW_LOCK | NOMAP | BAD_MAP | NOCANVAS | FULL
 */
const outputs = require('./outputs');
const LayerMap = require('./layermap');

const WHY_STATUS = Object.freeze({ NOTFOUND: 404, INVALID: 400, BAD_MAP: 400, NOCANVAS: 409, LOCKED: 409, SHOW_LOCK: 409, LICENSE: 409, NOMAP: 409, FULL: 409 });
/** Mã HTTP cho một lý do (lạ -> 400). */
const statusOf = why => WHY_STATUS[why] || 400;

const isNum = v => typeof v === 'number' && Number.isFinite(v);
const BOX_KEYS = ['x', 'y', 'w', 'h'];
/** Chỉ nhận SỐ thật (JSON number) cho x/y/w/h; bỏ khoá khác. Không có khoá nào hợp lệ, hoặc có khoá sai kiểu, hoặc w/h ≤ 0 -> null. */
function normBox(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  for (const k of BOX_KEYS) {
    if (!(k in raw) || raw[k] === undefined) continue;
    if (!isNum(raw[k])) return null;
    if ((k === 'w' || k === 'h') && raw[k] <= 0) return null;
    out[k] = raw[k];
  }
  return Object.keys(out).length ? out : null;
}
const pubBox = m => (m ? { x: m.x, y: m.y, w: m.w, h: m.h } : null);
const sizeOf = c => (c && isNum(c.w) && isNum(c.h) && c.w > 0 && c.h > 0 ? { w: c.w, h: c.h } : null);

function createAdmin(deps) {
  const d = deps || {};
  const layers = () => { try { const l = d.layers(); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
  const live = () => { try { return d.live() === true; } catch (e) { return false; } };   // R4: chỉ `true` đúng nghĩa mới khoá
  const free = () => { try { return d.free() === true; } catch (e) { return false; } };
  const eff = () => { try { return d.eff() || {}; } catch (e) { return {}; } };

  /** Trạng thái cho trang Admin (chỉ số liệu cần hiện/sửa; không có đường dẫn file hay bí mật). */
  function state() {
    const e = eff(), size = sizeOf(e.canvas), maps = outputs.normMaps(d.maps ? d.maps() : []);
    const mapId = typeof e.mapId === 'string' && e.mapId ? e.mapId : null;
    return {
      ok: true, live: live(), canvas: size, ...(free() ? { free: true } : {}),
      layers: layers().map(l => ({ id: l.id, name: l.name, hidden: l.hidden === true, locked: l.locked === true, zoneId: l.zoneId || '', map: pubBox(l.map) })),
      zones: (Array.isArray(e.zones) ? e.zones : []).map(z => ({ id: z.id, name: z.name, x: z.x, y: z.y, w: z.w, h: z.h })),
      zonesEditable: !!mapId, mapId,
      maps: maps.map(m => ({ id: m.id, name: m.name })), active: mapId || ''
    };
  }

  function layerById(id) { return layers().find(l => l && l.id === String(id)) || null; }
  const fail = why => ({ ok: false, why });
  const fromLayerSet = r => (r && r.reason === null ? { ok: true, layer: r.layer ? { id: r.layer.id, name: r.layer.name, hidden: r.layer.hidden === true, locked: r.layer.locked === true, map: pubBox(r.layer.map) } : null } : fail(r && r.reason === 'LICENSE' ? 'LICENSE' : r && r.reason === 'LOCKED' ? 'LOCKED' : r && r.reason === 'NOTFOUND' ? 'NOTFOUND' : 'INVALID'));

  /** Ẩn/hiện một layer. hidden phải là boolean. */
  function layerHidden(id, hidden) {
    if (typeof hidden !== 'boolean') return fail('INVALID');
    if (!layerById(id)) return fail('NOTFOUND');
    return fromLayerSet(d.layerSet(String(id), { hidden }));
  }

  /** Đặt X/Y/Rộng/Cao (điểm ảnh canvas LED) cho Mapping của một layer. Giữ xoay/bo góc/cắt nếu có (hộp co giãn theo, không méo). Layer chưa có Mapping bắt đầu từ toàn khung. */
  function layerBox(id, raw) {
    if (live()) return fail('SHOW_LOCK');
    const box = normBox(raw); if (!box) return fail('INVALID');
    const l = layerById(id); if (!l) return fail('NOTFOUND');
    if (l.locked === true) return fail('LOCKED');
    let base = l.map || null;
    if (!base) {
      const size = sizeOf(eff().canvas);
      base = size ? LayerMap.fullMap(size) : (BOX_KEYS.every(k => k in box) ? LayerMap.normMap(box) : null);   // canvas «tự động» (chưa biết cỡ): cần đủ 4 số
      if (!base) return fail('NOCANVAS');
    }
    const next = LayerMap.setBox(base, box);
    if (!next) return fail('INVALID');
    return fromLayerSet(d.layerSet(String(id), { map: next }));
  }

  /** Đặt X/Y/Rộng/Cao của một VÙNG trong Map LED đang dùng. Không tự kéo vùng lệch vào canvas: ngoài canvas / nhỏ quá -> INVALID (người dùng sửa số). */
  function zoneBox(zoneId, raw) {
    if (live()) return fail('SHOW_LOCK');
    const box = normBox(raw); if (!box) return fail('INVALID');
    const e = eff(), mapId = typeof e.mapId === 'string' && e.mapId ? e.mapId : null;
    if (!mapId) return fail('NOMAP');
    const map = outputs.activeMap(outputs.normMaps(d.maps ? d.maps() : []), mapId);
    if (!map) return fail('NOMAP');
    const z = map.zones.find(q => q.id === String(zoneId)); if (!z) return fail('NOTFOUND');
    const nz = outputs.normZone({ ...z, ...box }, map.canvas);
    if (!nz) return fail('INVALID');
    const r = d.mapSave({ ...map, zones: map.zones.map(q => (q.id === z.id ? nz : q)) });
    if (!r || r.error) return fail(r && r.error === 'LICENSE' ? 'LICENSE' : r && r.error === 'SHOW_LOCK' ? 'SHOW_LOCK' : r && r.error === 'FULL' ? 'FULL' : 'BAD_MAP');
    return { ok: true, zone: { id: nz.id, name: nz.name, x: nz.x, y: nz.y, w: nz.w, h: nz.h } };
  }

  /** Chọn «nhóm» = bộ Map LED đang dùng. id '' = về canvas trong Cài đặt. */
  function setActive(id) {
    if (live()) return fail('SHOW_LOCK');
    if (typeof id !== 'string') return fail('INVALID');
    if (id !== '' && !outputs.activeMap(outputs.normMaps(d.maps ? d.maps() : []), id)) return fail('NOTFOUND');
    const r = d.mapActive(id);
    if (!r || r.error) return fail(r && r.error === 'LICENSE' ? 'LICENSE' : r && r.error === 'SHOW_LOCK' ? 'SHOW_LOCK' : r && r.error === 'NOTFOUND' ? 'NOTFOUND' : 'INVALID');
    return { ok: true, active: id };
  }

  return { state, layerHidden, layerBox, zoneBox, setActive };
}

module.exports = { WHY_STATUS, statusOf, normBox, createAdmin };

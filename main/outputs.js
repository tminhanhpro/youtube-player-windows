'use strict';
/**
 * GĐ17.1 — Output LED: canvas xuất ra LED + các "vùng" (zone) + bản Map LED. LOGIC THUẦN (không Electron), test bằng node.
 *
 *  canvas  = { mode:'auto' }                      lấp đầy cửa sổ LED như hiện nay
 *          | { mode:'custom', w, h, x?, y? }      đúng W×H điểm ảnh; (x,y) = lệch so với góc trên-trái của màn (U2.5; thiếu/0 = sát góc như trước, phần còn lại của màn đen)
 *  zone    = { id, name, x, y, w, h, shape? }     hình chữ nhật trong canvas (điểm ảnh, số nguyên); shape (U7.4, tuỳ chọn): hình cắt nội dung trong vùng — xem renderer/zoneshape.js; thiếu = 'rect'
 *  map     = { id, name, canvas:{w,h}, zones:[zone], content? }   content (U7.8): 'span' = Trải dài; thiếu = 'zones' = Theo vùng   một cấu hình có tên ("Sân khấu A"); canvas của map luôn là kích thước cụ thể
 *
 * Quy tắc: vùng không âm, nằm hẳn trong canvas, mỗi cạnh ≥ MIN_ZONE (16 px). Dữ liệu hỏng thì ép về giá trị an toàn
 * (canvas -> 'auto', vùng hỏng bị bỏ, map không còn vùng nào thì có 1 vùng = toàn canvas) chứ không ném lỗi.
 */

const TP = require('../renderer/testpat');   // U7.6: chuẩn hoá lớp hiệu chuẩn + Soi vùng (logic thuần dùng chung với bộ vẽ)
const ZS = require('../renderer/zoneshape');   // U7.4: hình của vùng (logic thuần dùng chung với bộ vẽ + Map LED)
const MIN_ZONE = 16;                 // cạnh nhỏ nhất của một vùng (px)
const CANVAS_MIN = 16, CANVAS_MAX_W = 16384, CANVAS_MAX_H = 8192, CANVAS_MAX_AREA = 7680 * 4320;
const MAX_ZONES = 12, MAX_MAPS = 10, NAME_MAX = 30;
const FULL_ZONE_ID = 'z_full';
const ID_OK = /^[A-Za-z0-9_-]{1,24}$/;

/** Cỡ gợi ý trong Map LED (người dùng vẫn nhập tay được). */
const PRESETS = Object.freeze([
  { id: 'fhd', name: '1920 × 1080 (Full HD)', w: 1920, h: 1080 },
  { id: 'hd', name: '1280 × 720 (HD)', w: 1280, h: 720 },
  { id: 'wide', name: '2560 × 1384', w: 2560, h: 1384 },
  { id: 'uhd', name: '3840 × 2160 (4K)', w: 3840, h: 2160 },
  { id: 'strip', name: '1280 × 384 (10×3 tấm P3)', w: 1280, h: 384 }
].map(Object.freeze));

const isInt = n => typeof n === 'number' && Number.isFinite(n) && Math.floor(n) === n;
const num = v => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);
const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)));
const cleanName = (v, def) => { const s = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) : ''; return s || def; };

// ---------------------------------------------------------------- canvas
/** Kích thước W×H (số) -> { w, h } hợp lệ (làm tròn, kẹp khoảng cho phép, giữ diện tích ≤ 8K) hoặc null nếu không phải số. */
function normSize(w, h) {
  w = num(w); h = num(h);
  if (!Number.isFinite(w) || !Number.isFinite(h)) return null;
  w = clampInt(w, CANVAS_MIN, CANVAS_MAX_W); h = clampInt(h, CANVAS_MIN, CANVAS_MAX_H);
  if (w * h > CANVAS_MAX_AREA) { const k = Math.sqrt(CANVAS_MAX_AREA / (w * h)); w = Math.max(CANVAS_MIN, Math.floor(w * k)); h = Math.max(CANVAS_MIN, Math.floor(h * k)); }
  return { w, h };
}
/** Lệch (x, y) của canvas (U2.5): số nguyên 0..CANVAS_MAX-1; không phải số -> null. */
function normOffset(x, y) {
  x = num(x); y = num(y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x: clampInt(x, 0, CANVAS_MAX_W - 1), y: clampInt(y, 0, CANVAS_MAX_H - 1) };
}
/** Giá trị lạ -> { mode:'auto' }. Chỉ 'custom' có đủ W×H mới giữ. x,y (U2.5) chỉ có mặt khi khác 0: dữ liệu cũ không có x,y vẫn giữ nguyên dạng. */
function normCanvas(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v) || v.mode !== 'custom') return { mode: 'auto' };
  const s = normSize(v.w, v.h);
  if (!s) return { mode: 'auto' };
  const o = normOffset(v.x === undefined ? 0 : v.x, v.y === undefined ? 0 : v.y) || { x: 0, y: 0 };
  const c = { mode: 'custom', w: s.w, h: s.h };
  if (o.x) c.x = o.x;
  if (o.y) c.y = o.y;
  if (v.fit === FIT_FILL) c.fit = FIT_FILL;   // U7.9: chỉ ghi khi 'Lấp đầy' -> dữ liệu cũ (không có fit) giữ nguyên dạng = 1:1 (R2); giá trị lạ -> 1:1 (R4)
  return c;
}
/** U7.9 — cách chiếu canvas lên màn LED: 'pixel' (mặc định, đúng điểm ảnh 1:1) | 'fill' (co giãn X/Y cho đầy màn). Giá trị lạ -> 'pixel'. */
const FIT_PIXEL = 'pixel', FIT_FILL = 'fill';
const normFit = v => (v === FIT_FILL ? FIT_FILL : FIT_PIXEL);
/** Canvas cùng cỡ nhưng đổi cách chiếu (chỉ có nghĩa với 'custom'; 'auto' giữ nguyên). */
function withFit(canvas, fit) {
  const c = normCanvas(canvas);
  if (c.mode !== 'custom') return c;
  return normCanvas({ ...c, fit: normFit(fit) });
}
/** Canvas cùng cỡ nhưng đổi lệch (chỉ có nghĩa với 'custom'; 'auto' giữ nguyên). */
function withOffset(canvas, x, y) {
  const c = normCanvas(canvas);
  if (c.mode !== 'custom') return c;
  return normCanvas({ mode: 'custom', w: c.w, h: c.h, x, y, fit: c.fit });
}
/** Tỉ lệ W/H của canvas (để Preview/Program giữ đúng tỉ lệ), null nếu 'auto' (theo cửa sổ). */
const aspectOf = c => (c && c.mode === 'custom' && c.w > 0 && c.h > 0 ? c.w / c.h : null);

// ---------------------------------------------------------------- vùng
/** Vùng đầy canvas {w,h}. */
const fullZone = (size, name) => ({ id: FULL_ZONE_ID, name: cleanName(name, 'Toàn màn'), x: 0, y: 0, w: size.w, h: size.h });

/** Kiểm một vùng đã chuẩn hoá trong canvas {w,h}: { ok, reason } — reason: 'BAD' | 'NEG' | 'SMALL' | 'OUTSIDE' | null. */
function checkZone(z, size) {
  if (!z || typeof z !== 'object' || !size || !(size.w > 0) || !(size.h > 0)) return { ok: false, reason: 'BAD' };
  if (![z.x, z.y, z.w, z.h].every(isInt)) return { ok: false, reason: 'BAD' };
  if (z.x < 0 || z.y < 0) return { ok: false, reason: 'NEG' };
  if (z.w < MIN_ZONE || z.h < MIN_ZONE) return { ok: false, reason: 'SMALL' };
  if (z.x + z.w > size.w || z.y + z.h > size.h) return { ok: false, reason: 'OUTSIDE' };
  return { ok: true, reason: null };
}
/** Chuẩn hoá một vùng nhập từ ngoài (số hoặc chuỗi số). Trả null nếu không dùng được (không tự kéo vùng lệch vào canvas: báo lỗi để người dùng sửa). */
function normZone(v, size) {
  if (!v || typeof v !== 'object') return null;
  const id = typeof v.id === 'string' && ID_OK.test(v.id) ? v.id : null;
  if (!id) return null;
  const z = { id, name: cleanName(v.name, id), x: num(v.x), y: num(v.y), w: num(v.w), h: num(v.h) };
  if (![z.x, z.y, z.w, z.h].every(Number.isFinite)) return null;
  for (const k of ['x', 'y', 'w', 'h']) z[k] = Math.round(z[k]);
  const sh = ZS.normShape(v.shape); if (sh !== ZS.DEFAULT) z.shape = sh;   // U7.4: chỉ ghi khi khác chữ nhật -> dữ liệu cũ giữ nguyên dạng (R2); hình lạ -> bỏ (R4)
  return checkZone(z, size).ok ? z : null;
}
/** Kéo một vùng vào trong canvas khi đang soạn (kéo/mũi tên): giữ cỡ, chỉ dời; cỡ quá lớn thì thu về vừa canvas, cỡ quá nhỏ thì nâng lên MIN_ZONE. */
function clampZone(z, size) {
  const w = clampInt(z.w, MIN_ZONE, size.w), h = clampInt(z.h, MIN_ZONE, size.h);
  return { ...z, w, h, x: clampInt(z.x, 0, size.w - w), y: clampInt(z.y, 0, size.h - h) };
}
/** Hai vùng có phần chung không (chỉ để cảnh báo trong Map LED; vùng chồng nhau vẫn hợp lệ). */
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** Các cặp id vùng chồng nhau: [[idA, idB], ...]. */
function overlapPairs(zones) {
  const out = [];
  for (let i = 0; i < zones.length; i++) for (let j = i + 1; j < zones.length; j++) if (overlaps(zones[i], zones[j])) out.push([zones[i].id, zones[j].id]);
  return out;
}

/**
 * fit(zone, content, mode): đặt nội dung {w,h} vào vùng, trả hình chữ nhật VẼ (toạ độ canvas, có thể tràn ra ngoài vùng khi 'cover'
 * nên cần cắt theo vùng) và hệ số phóng. mode: 'cover' (mặc định, đầy vùng, cắt phần thừa, canh giữa) | 'contain' (nằm gọn, viền thừa) | 'stretch'.
 * Nội dung có cạnh ≤ 0 hoặc vùng hỏng -> null.
 */
function fit(zone, content, mode) {
  if (!zone || !content || !(zone.w > 0) || !(zone.h > 0) || !(content.w > 0) || !(content.h > 0)) return null;
  const m = mode === 'contain' || mode === 'stretch' ? mode : 'cover';
  let sx, sy;
  if (m === 'stretch') { sx = zone.w / content.w; sy = zone.h / content.h; }
  else { const a = zone.w / content.w, b = zone.h / content.h; sx = sy = m === 'cover' ? Math.max(a, b) : Math.min(a, b); }
  const w = content.w * sx, h = content.h * sy;
  return { x: zone.x + (zone.w - w) / 2, y: zone.y + (zone.h - h) / 2, w, h, scaleX: sx, scaleY: sy, clip: { x: zone.x, y: zone.y, w: zone.w, h: zone.h } };
}

// ---------------------------------------------------------------- map
/** U7.8 — chế độ nội dung của Map: 'zones' = Theo vùng (mặc định = như cũ: mỗi clip có thể chọn một vùng) · 'span' = Trải dài (một Program chạy cả canvas, chỉ hiện trong các vùng). Lạ/thiếu -> 'zones' (R4). */
const CONTENT_MODES = Object.freeze([{ id: 'zones', name: 'Theo vùng' }, { id: 'span', name: 'Trải dài' }].map(Object.freeze));
const normContent = v => (v === 'span' ? 'span' : 'zones');
/** Chuẩn hoá một bản Map. Vùng hỏng/trùng id bị bỏ, quá MAX_ZONES bị cắt; không còn vùng nào -> 1 vùng toàn canvas. null nếu thiếu id hoặc canvas. */
function normMap(v) {
  if (!v || typeof v !== 'object') return null;
  const id = typeof v.id === 'string' && ID_OK.test(v.id) ? v.id : null;
  const size = v.canvas && typeof v.canvas === 'object' ? normSize(v.canvas.w, v.canvas.h) : null;
  if (!id || !size) return null;
  const zones = [], seen = new Set();
  for (const z of Array.isArray(v.zones) ? v.zones : []) {
    if (zones.length >= MAX_ZONES) break;
    const n = normZone(z, size);
    if (n && !seen.has(n.id)) { seen.add(n.id); zones.push(n); }
  }
  if (!zones.length) zones.push(fullZone(size));
  const r = { id, name: cleanName(v.name, 'Cấu hình'), canvas: size, zones };
  if (normContent(v.content) === 'span') r.content = 'span';   // R2: chỉ ghi khi khác mặc định -> dự án/cấu hình cũ giữ nguyên
  return r;
}
/** Danh sách Map đọc từ cài đặt: bỏ bản hỏng/trùng id, tối đa MAX_MAPS, tên trùng (không phân biệt hoa/thường) thêm " (2)", " (3)"... */
function normMaps(list) {
  const out = [], ids = new Set(), names = new Set();
  for (const v of Array.isArray(list) ? list : []) {
    if (out.length >= MAX_MAPS) break;
    const m = normMap(v);
    if (!m || ids.has(m.id)) continue;
    ids.add(m.id); m.name = uniqueName(m.name, names); names.add(m.name.toLowerCase());
    out.push(m);
  }
  return out;
}
/** Tên chưa dùng: "Sân khấu A" -> "Sân khấu A (2)" nếu trùng (không phân biệt hoa/thường); cắt để vẫn ≤ NAME_MAX. */
function uniqueName(name, taken) {
  const used = taken instanceof Set ? taken : new Set([...(taken || [])].map(s => String(s).toLowerCase()));
  const base = cleanName(name, 'Cấu hình');
  if (!used.has(base.toLowerCase())) return base;
  for (let n = 2; n < 1000; n++) { const suf = ' (' + n + ')', t = base.slice(0, NAME_MAX - suf.length).trimEnd() + suf; if (!used.has(t.toLowerCase())) return t; }
  return base;
}
/** Map đang dùng (theo id) trong danh sách đã chuẩn hoá; id lạ/rỗng -> null (dùng canvas mặc định, một vùng toàn màn). */
const activeMap = (maps, id) => (Array.isArray(maps) && typeof id === 'string' ? maps.find(m => m.id === id) || null : null);

/**
 * GĐ17.2 — thêm/sửa một bản Map trong danh sách: map mới (id chưa có) thêm cuối, id đã có thì thay tại chỗ; tên trùng bản khác tự thêm " (2)".
 * Trả { ok, maps, map, error }: error 'BAD' (bản hỏng: thiếu id/canvas) | 'FULL' (đủ MAX_MAPS bản, không thêm được). maps luôn là bản sao đã chuẩn hoá, không sửa mảng gốc.
 */
function upsertMap(list, v) {
  const maps = normMaps(list);
  const n = normMap(v);
  if (!n) return { ok: false, maps, map: null, error: 'BAD' };
  const i = maps.findIndex(m => m.id === n.id);
  if (i < 0 && maps.length >= MAX_MAPS) return { ok: false, maps, map: null, error: 'FULL' };
  const taken = new Set(maps.filter((m, j) => j !== i).map(m => m.name.toLowerCase()));
  n.name = uniqueName(n.name, taken);
  if (i < 0) maps.push(n); else maps[i] = n;
  return { ok: true, maps, map: n, error: null };
}
/** Xoá bản Map theo id. Trả { maps, removed } (removed=false nếu không có id đó). */
function removeMap(list, id) {
  const maps = normMaps(list);
  const i = typeof id === 'string' ? maps.findIndex(m => m.id === id) : -1;
  if (i >= 0) maps.splice(i, 1);
  return { maps, removed: i >= 0 };
}
/**
 * Kết quả cuối cùng cho màn LED: có Map đang dùng thì lấy canvas (đúng W×H) + các vùng của Map đó; không thì lấy `canvas` trong cài đặt.
 * Không có Map: 'custom' -> 1 vùng toàn canvas; 'auto' -> zones rỗng (nghĩa là "cả cửa sổ", hành vi y như trước GĐ17).
 * Trả { canvas:{mode,w?,h?,x?,y?}, zones:[...], mapId|null, aspect:number|null }. Lệch (x,y) lấy từ cài đặt canvas và áp cả khi có Map (Map chỉ quyết định cỡ + vùng).
 */
function effective(canvas, maps, activeId) {
  const m = activeMap(normMaps(maps), activeId);
  if (m) return { canvas: withOffset({ mode: 'custom', w: m.canvas.w, h: m.canvas.h, fit: normCanvas(canvas).fit }, normCanvas(canvas).x || 0, normCanvas(canvas).y || 0), zones: m.zones.map(z => ({ ...z })), mapId: m.id, aspect: m.canvas.w / m.canvas.h, ...(m.content === 'span' ? { content: 'span' } : {}) };
  const c = normCanvas(canvas);
  return { canvas: c, zones: c.mode === 'custom' ? [fullZone(c)] : [], mapId: null, aspect: aspectOf(c) };
}

/**
 * GĐ17.8 — Chọn cỡ xuất ra LED bằng chữ người dùng gõ: "Tự động" hoặc "Rộng × Cao".
 * Chấp nhận "1280x384", "1280 × 384", "1280*384", "1280,384", "1280 384" (không phân biệt hoa/thường, số thập phân tự làm tròn).
 * Từ khoá Tự động: "auto", "tự động", "tu dong" (có/không dấu). Chuỗi rỗng, số âm, thiếu một cạnh, dư chữ, 3 số... -> BAD (không đoán).
 * Trả { ok:true, canvas:{mode,w?,h?}, clamped } — clamped = true khi số nhập bị kẹp/ép lại (ví dụ 99999 -> 16384, hoặc 8K): giao diện nên báo cỡ thật đã đặt.
 *       { ok:false, error:'BAD' }
 */
function parseSizeText(v) {
  if (typeof v !== 'string') return { ok: false, error: 'BAD' };
  const t = v.normalize('NFC').trim().toLowerCase();
  if (!t || t.length > 40) return { ok: false, error: 'BAD' };
  if (t === 'auto' || t === 'tự động' || t === 'tu dong' || t === 'tudong' || t === 'tự dộng') return { ok: true, canvas: { mode: 'auto' }, clamped: false };
  const m = /^(\d{1,6}(?:[.,]\d{1,3})?)\s*(?:[x×*]|\s|,|;)\s*(\d{1,6}(?:[.,]\d{1,3})?)(?:\s*(?:px|điểm ảnh|diem anh))?$/.exec(t);
  if (!m) return { ok: false, error: 'BAD' };
  const a = Number(m[1].replace(',', '.')), b = Number(m[2].replace(',', '.'));
  if (!(a > 0) || !(b > 0)) return { ok: false, error: 'BAD' };
  const size = normSize(a, b);
  if (!size) return { ok: false, error: 'BAD' };
  return { ok: true, canvas: { mode: 'custom', w: size.w, h: size.h }, clamped: size.w !== Math.round(a) || size.h !== Math.round(b) };
}
/** Nhãn ngắn cho cỡ canvas: 'Tự động' hoặc '1280 × 384'. */
function sizeLabel(canvas) {
  const c = normCanvas(canvas);
  return c.mode === 'custom' ? c.w + ' × ' + c.h : 'Tự động';
}
/** Cỡ canvas đang dùng cho màn LED, kèm nguồn: { label, source:'MAP'|'SETTING', name? } — Map đang dùng thì thắng cỡ trong cài đặt. */
function sizeSource(canvas, maps, activeId) {
  const m = activeMap(normMaps(maps), activeId);
  if (m) return { label: m.canvas.w + ' × ' + m.canvas.h, source: 'MAP', name: m.name };
  return { label: sizeLabel(canvas), source: 'SETTING' };
}
/** Cỡ canvas nằm trong PRESETS thì trả id của mẫu (để đánh dấu ✓), không thì null. */
function presetIdOf(canvas) {
  const c = normCanvas(canvas);
  if (c.mode !== 'custom') return null;
  const p = PRESETS.find(q => q.w === c.w && q.h === c.h);
  return p ? p.id : null;
}

/**
 * GĐ17.3 — Kích thước #stage trong cửa sổ TV. Windows để "Scale 125%" thì Chromium vẽ 1 px CSS = 1,25 px màn hình, nên muốn 1 pixel ảnh = 1 pixel LED
 * phải đặt kích thước CSS = canvas / dpr. 'auto' -> { auto:true } (lấp đầy cửa sổ như trước). 'custom' -> { auto:false, w, h } (px CSS, có thể lẻ), đặt sát góc trên-trái.
 * dpr lạ (không phải số > 0) coi là 1.
 */
function stageCss(canvas, dpr) {
  const c = normCanvas(canvas);
  if (c.mode !== 'custom') return { auto: true };
  if (c.fit === FIT_FILL) return { auto: false, fill: true, w: c.w, h: c.h };   // U7.9: Lấp đầy — khung đúng cỡ canvas rồi co giãn X/Y theo cửa sổ (renderer/stage.js), lệch không có nghĩa
  const k = typeof dpr === 'number' && Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const r = { auto: false, w: c.w / k, h: c.h / k };
  if (c.x) r.x = c.x / k;   // U2.5: lệch (px CSS) — chỉ có khi khác 0
  if (c.y) r.y = c.y / k;
  return r;
}
/** scaleFactor của màn hình LED khác 1 thì pixel không còn 1:1: trả câu cảnh báo tiếng Việt (null nếu đúng 100%). */
function scaleWarning(scaleFactor) {
  const f = typeof scaleFactor === 'number' && Number.isFinite(scaleFactor) && scaleFactor > 0 ? scaleFactor : 1;
  if (Math.abs(f - 1) < 0.01) return null;
  return 'Màn LED đang để Windows Scale ' + Math.round(f * 100) + '%: hình có thể bị nở/nhoè, 1 điểm ảnh không còn bằng 1 điểm LED. Vào Cài đặt Windows › Hiển thị, đặt Scale = 100% cho màn LED.';
}

/**
 * GĐ17.10 — Canvas lớn hơn màn LED thì phần thừa (bên phải / phía dưới) nằm ngoài màn và bị cắt: bộ xử lý LED không nhận được.
 * canvas = { w, h } (điểm ảnh canvas, từ Map đang dùng hoặc cỡ nhập tay); display = { w, h } điểm ảnh VẬT LÝ của màn LED (kích thước màn × Scale).
 * Trả null nếu vừa khít / nhỏ hơn / thiếu dữ liệu (chưa cắm màn LED, canvas Tự động thì không có canvas để so).
 * Trả { over:true, w, h, dw, dh, cropW, cropH, text } — cropW/cropH = số điểm ảnh bị cắt (0 nếu cạnh đó vẫn vừa); text = câu cảnh báo tiếng Việt.
 */
function cropWarning(canvas, display) {
  const ok = v => v && typeof v === 'object' && Number.isFinite(v.w) && Number.isFinite(v.h) && v.w > 0 && v.h > 0;
  if (!ok(canvas) || !ok(display)) return null;
  const w = Math.round(canvas.w), h = Math.round(canvas.h), dw = Math.round(display.w), dh = Math.round(display.h);
  const ox = Number.isFinite(canvas.x) && canvas.x > 0 ? Math.round(canvas.x) : 0, oy = Number.isFinite(canvas.y) && canvas.y > 0 ? Math.round(canvas.y) : 0;   // U2.5: canvas lệch thì phần nằm ngoài màn là x+w / y+h
  const cropW = Math.max(0, ox + w - dw), cropH = Math.max(0, oy + h - dh);
  if (!cropW && !cropH) return null;
  const parts = [];
  if (cropW) parts.push('bên phải ' + cropW + ' điểm ảnh');
  if (cropH) parts.push('phía dưới ' + cropH + ' điểm ảnh');
  const text = 'Canvas ' + w + ' × ' + h + (ox || oy ? ' (lệch ' + ox + ', ' + oy + ')' : '') + ' ' + (ox || oy ? 'vượt ra ngoài' : 'lớn hơn') + ' màn LED ' + dw + ' × ' + dh + ': ' + parts.join(' và ') + ' nằm ngoài màn nên bị cắt, bộ xử lý LED không nhận được. ' + (ox || oy ? 'Giảm lệch hoặc giảm canvas cho Lệch + cỡ không quá ' : 'Giảm canvas xuống không quá ') + dw + ' × ' + dh + ' hoặc kiểm tra lại độ phân giải màn LED trong Windows.';
  return { over: true, w, h, dw, dh, cropW, cropH, text };
}

/**
 * GĐ17.5 — Test pattern (màn kiểm tra LED). Chỉ là TÊN mẫu + kích thước cabinet; hình vẽ ở renderer/testpat.js (đúng cỡ canvas thật).
 * `screen TEST` trong main chỉ nhận tên nằm trong PATTERNS (danh sách trắng), tên lạ -> dùng mẫu đã chọn gần nhất.
 */
const PATTERNS = Object.freeze([
  { id: 'checker1px', name: 'Ô cờ 1 điểm ảnh' },
  { id: 'cabin', name: 'Lưới cabinet đánh số' },
  { id: 'bars', name: 'Thanh màu' },
  { id: 'gradient', name: 'Dải chuyển sắc' },
  { id: 'border', name: 'Viền biên + đường chéo' },
  { id: 'white', name: 'Trắng' },
  { id: 'red', name: 'Đỏ' },
  { id: 'green', name: 'Lục' },
  { id: 'blue', name: 'Lam' }
].map(Object.freeze));
const PATTERN_IDS = Object.freeze(PATTERNS.map(p => p.id));
const CAB_MIN = 16, CAB_MAX = 1024, CAB_DEFAULT = Object.freeze({ w: 128, h: 128 });
const DEFAULT_PATTERN = 'cabin';
/** Tên mẫu hợp lệ hoặc null. Chỉ nhận chuỗi đúng tên (không cắt khoảng trắng, không đổi hoa/thường). */
const normPattern = v => (typeof v === 'string' && PATTERN_IDS.includes(v) ? v : null);
/** Kích thước một cabinet {w,h} (điểm ảnh): làm tròn, kẹp CAB_MIN..CAB_MAX; thiếu/hỏng thì 128×128. Chấp nhận số hoặc chuỗi số; thiếu một cạnh thì lấy cạnh kia (cabinet vuông). */
function normCab(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { ...CAB_DEFAULT };
  let w = num(v.w), h = num(v.h);
  if (!Number.isFinite(w) && !Number.isFinite(h)) return { ...CAB_DEFAULT };
  if (!Number.isFinite(w)) w = h; if (!Number.isFinite(h)) h = w;
  return { w: clampInt(w, CAB_MIN, CAB_MAX), h: clampInt(h, CAB_MIN, CAB_MAX) };
}
/**
 * Phần `test` đi kèm lệnh screen TEST gửi tới cửa sổ hiển thị: { pattern, cab, size }.
 * size = {w,h} khi canvas LED có cỡ cụ thể (cửa sổ vẽ đúng cỡ đó), null khi 'auto' (cửa sổ tự đo theo khung thật).
 */
function testPayload(pattern, cab, canvasEffective, calib) {
  const c = canvasEffective && typeof canvasEffective === 'object' ? canvasEffective : null;
  const size = c && c.mode === 'custom' ? normSize(c.w, c.h) : null;
  const k = TP.normCalib(calib);   // U7.6: chỉ thêm khoá `calib` khi có lớp/Soi vùng (thiếu = gói cũ y nguyên, R2)
  return { pattern: normPattern(pattern) || DEFAULT_PATTERN, cab: normCab(cab), size, ...(k ? { calib: k } : {}) };
}


/**
 * U7.9 — «Kiểm tra trước khi chiếu»: gom mọi cảnh báo về canvas/vùng/màn LED thành một danh sách. LOGIC THUẦN.
 *   preflight({ canvas, zones, display, scaleFactor }) -> { ok, bad, warn, items:[{ id, level:'bad'|'warn', text }], text }
 *     canvas      = canvas đang dùng (normCanvas được; 'auto' -> chưa có gì để so)
 *     zones       = vùng của Map đang dùng (mỗi vùng {id,name,x,y,w,h}); thiếu = []
 *     display     = { w, h } điểm ảnh VẬT LÝ của màn LED (chưa cắm màn -> null)
 *     scaleFactor = Windows Scale của màn LED (1 = 100%)
 *   Mức 'bad' (hình sai chắc chắn): bị cắt vì canvas lớn hơn màn · vùng nằm ngoài canvas · số liệu vùng hỏng.
 *   Mức 'warn' (nên xem lại): vùng chồng nhau · vùng có cạnh < SMALL_ZONE điểm ảnh · Scale ≠ 100% · Lấp đầy làm méo tỉ lệ · chưa thấy màn LED.
 *   Không chặn gì: chỉ báo (R4: dữ liệu lạ không ném lỗi).
 */
const SMALL_ZONE = 16;
function preflight(v) {
  const o = v && typeof v === 'object' ? v : {};
  const items = [];
  const add = (id, level, text) => items.push({ id, level, text });
  const c = normCanvas(o.canvas);
  const fill = c.mode === 'custom' && c.fit === FIT_FILL;
  const dispOk = o.display && Number.isFinite(o.display.w) && Number.isFinite(o.display.h) && o.display.w > 0 && o.display.h > 0;
  if (c.mode === 'custom') {
    if (!dispOk) add('nodisplay', 'warn', 'Chưa thấy màn LED để so với canvas ' + c.w + ' × ' + c.h + '. Cắm HDMI, nhấn Win+P chọn Mở rộng rồi kiểm tra lại.');
    else if (fill) {
      const ra = c.w / c.h, rd = o.display.w / o.display.h;
      if (Math.abs(ra - rd) / rd > 0.01) add('stretch', 'warn', 'Chế độ Lấp đầy sẽ co giãn X/Y: canvas ' + c.w + ' × ' + c.h + ' (' + ra.toFixed(2) + ':1) lên màn ' + Math.round(o.display.w) + ' × ' + Math.round(o.display.h) + ' (' + rd.toFixed(2) + ':1) nên hình bị méo. Chọn cỡ canvas cùng tỉ lệ với màn hoặc dùng «Đúng điểm ảnh 1:1».');
    } else {
      const cw = cropWarning({ w: c.w, h: c.h, x: c.x || 0, y: c.y || 0 }, o.display);
      if (cw) add('crop', 'bad', cw.text);
    }
  }
  const zs = Array.isArray(o.zones) ? o.zones.filter(z => z && typeof z === 'object') : [];
  const nm = z => (typeof z.name === 'string' && z.name) || (typeof z.id === 'string' && z.id) || '?';
  const outside = [], small = [], broken = [];
  for (const z of zs) {
    if (![z.x, z.y, z.w, z.h].every(n => typeof n === 'number' && Number.isFinite(n))) { broken.push(z); continue; }
    if (c.mode === 'custom' && (z.x < 0 || z.y < 0 || z.x + z.w > c.w || z.y + z.h > c.h)) outside.push(z);
    if (z.w < SMALL_ZONE || z.h < SMALL_ZONE) small.push(z);
  }
  const list = a => a.slice(0, 3).map(nm).join(', ') + (a.length > 3 ? ' (+' + (a.length - 3) + ')' : '');
  if (broken.length) add('broken', 'bad', 'Vùng có số liệu hỏng: ' + list(broken) + '. Mở Map LED sửa lại hoặc xoá vùng này.');
  if (outside.length) add('outside', 'bad', 'Vùng nằm ngoài canvas ' + c.w + ' × ' + c.h + ': ' + list(outside) + ' — phần ngoài sẽ không hiện. Kéo vùng vào trong canvas.');
  const pairs = overlapPairs(zs.filter(z => ![z.x, z.y, z.w, z.h].some(n => typeof n !== 'number' || !Number.isFinite(n))));
  if (pairs.length) {
    const byId = id => zs.find(z => z.id === id) || { id };
    add('overlap', 'warn', 'Vùng chồng nhau: ' + pairs.slice(0, 3).map(p => nm(byId(p[0])) + ' & ' + nm(byId(p[1]))).join(', ') + (pairs.length > 3 ? ' (+' + (pairs.length - 3) + ')' : '') + ' (vẫn chiếu được, vùng sau đè lên vùng trước).');
  }
  if (small.length) add('small', 'warn', 'Vùng nhỏ hơn ' + SMALL_ZONE + ' điểm ảnh: ' + list(small) + ' — gần như không thấy trên LED.');
  if (c.mode === 'custom' && !fill) { const sw = scaleWarning(o.scaleFactor); if (sw) add('scale', 'warn', sw); }
  const order = { bad: 0, warn: 1 };
  items.sort((a, b) => order[a.level] - order[b.level]);
  const bad = items.filter(i => i.level === 'bad').length, warn = items.length - bad;
  const text = !items.length ? (c.mode === 'custom' ? 'Sẵn sàng: không thấy vấn đề với canvas ' + c.w + ' × ' + c.h + '.' : 'Canvas đang Tự động (theo cả cửa sổ): chưa có gì để kiểm.')
    : (bad ? bad + ' lỗi' : '') + (bad && warn ? ' · ' : '') + (warn ? warn + ' lưu ý' : '') + ' — xem danh sách bên dưới.';
  return { ok: bad === 0, bad, warn, items, text };
}

module.exports = {
  CONTENT_MODES, normContent, ZONE_SHAPES: ZS.SHAPES, normShape: ZS.normShape, shapeClip: ZS.clipPath,
  MIN_ZONE, MAX_ZONES, MAX_MAPS, NAME_MAX, FULL_ZONE_ID, CANVAS_MIN, CANVAS_MAX_W, CANVAS_MAX_H, CANVAS_MAX_AREA, PRESETS,
  PATTERNS, PATTERN_IDS, DEFAULT_PATTERN, CAB_MIN, CAB_MAX, CAB_DEFAULT, normPattern, normCab, testPayload, normCalib: TP.normCalib, CALIB_LAYERS: TP.CALIB_LAYERS, NUM_STYLES: TP.NUM_STYLES,
  normSize, normOffset, withOffset, normFit, withFit, FIT_PIXEL, FIT_FILL, SMALL_ZONE, preflight, normCanvas, aspectOf, parseSizeText, sizeLabel, sizeSource, presetIdOf, fullZone, checkZone, normZone, clampZone, overlaps, overlapPairs, fit, normMap, normMaps, uniqueName, activeMap, upsertMap, removeMap, effective, stageCss, scaleWarning, cropWarning
};

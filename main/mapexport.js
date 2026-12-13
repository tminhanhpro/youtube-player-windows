'use strict';
/**
 * U7.7 — Xuất / nhập sơ đồ Map LED, LOGIC THUẦN (không Electron, không đĩa): file `*.ledmap.json`.
 *   { format:'sled-ledmap', v:1, name, exportedAt, canvas:{w,h}, zones:[{id,name,x,y,w,h,shape?}] }
 *   build(map, opts) -> chuỗi JSON (ném lỗi BAD_MAP nếu bản Map hỏng)      parse(text, maps, opts) -> { ok, map, dropped, clamped } | { ok:false, reason }
 *   fileName(name, ext) -> tên file an toàn (R10)                           pngPlan(map) -> bảng vùng X/Y/W/H dùng chung cho PNG
 * NHẬP đi qua ĐÚNG `outputs.normMap` (cùng hàm mà Mở dự án dùng qua `outputs.normMaps`): vùng hỏng bị bỏ và đếm lại, cỡ canvas bị ép về giới hạn.
 * Nhập chỉ TẠO BẢN NHÁP: luôn cấp id mới (không bao giờ đè cấu hình đang có), tên trùng tự thêm « (2)». Không chạy, không tải gì trong file.
 */
const crypto = require('crypto');
const O = require('./outputs');

const FORMAT = 'sled-ledmap', VERSION = 1, MAX_BYTES = 1024 * 1024, EXT = '.ledmap.json';
const REASONS = ['TOO_BIG', 'BAD_JSON', 'IS_PROJECT', 'NOT_MAP', 'VERSION'];
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);

/** Chuỗi JSON để ghi file từ một bản Map (bản nháp cũng được). Sai -> ném Error có code 'BAD_MAP'. */
function build(map, opts) {
  const m = O.normMap(map);
  if (!m) { const e = new Error('Bản Map không hợp lệ'); e.code = 'BAD_MAP'; throw e; }
  const now = opts && opts.now instanceof Date ? opts.now : new Date();
  return JSON.stringify({ format: FORMAT, v: VERSION, name: m.name, exportedAt: now.toISOString(), canvas: { w: m.canvas.w, h: m.canvas.h }, zones: m.zones, ...(m.content === 'span' ? { content: 'span' } : {}) }, null, 2) + '\n';
}

const newId = () => 'm' + crypto.randomBytes(6).toString('base64url').replace(/[^A-Za-z0-9]/g, 'x').slice(0, 11);

/** Nội dung file -> { ok:true, map, dropped, clamped } | { ok:false, reason }. `maps` = danh sách cấu hình đang có (để tránh trùng tên). Không ném lỗi. */
function parse(text, maps, opts) {
  if (typeof text !== 'string' && !Buffer.isBuffer(text)) return { ok: false, reason: 'BAD_JSON' };
  if (Buffer.byteLength(text, typeof text === 'string' ? 'utf8' : undefined) > MAX_BYTES) return { ok: false, reason: 'TOO_BIG' };
  let j; try { j = JSON.parse(String(text).replace(/^\uFEFF/, '')); } catch (e) { return { ok: false, reason: 'BAD_JSON' }; }
  if (!isObj(j)) return { ok: false, reason: 'NOT_MAP' };
  if (Array.isArray(j.ledMaps) || (isObj(j) && 'decks' in j && 'clips' in j)) return { ok: false, reason: 'IS_PROJECT' };   // file dự án: dùng «Mở dự án»
  if (j.format !== undefined && j.format !== FORMAT) return { ok: false, reason: 'NOT_MAP' };
  if (j.v !== undefined && j.v !== VERSION) return { ok: false, reason: 'VERSION' };
  if (!isObj(j.canvas) || !Array.isArray(j.zones)) return { ok: false, reason: 'NOT_MAP' };
  const rnd = opts && typeof opts.newId === 'function' ? opts.newId : newId;
  const m = O.normMap({ id: rnd(), name: j.name, canvas: j.canvas, zones: j.zones, content: j.content });
  if (!m) return { ok: false, reason: 'NOT_MAP' };
  const raw = j.zones.length, filler = raw > 0 && m.zones.length === 1 && m.zones[0].id === O.FULL_ZONE_ID && !j.zones.some(z => isObj(z) && z.id === O.FULL_ZONE_ID);
  const kept = filler ? 0 : m.zones.length;   // không vùng nào dùng được -> normMap tự thêm vùng toàn canvas: không tính là «giữ»
  const cw = Number(j.canvas.w), ch = Number(j.canvas.h);
  m.name = O.uniqueName(m.name, new Set((Array.isArray(maps) ? maps : []).map(x => String(x && x.name || '').toLowerCase())));
  return { ok: true, map: m, dropped: Math.max(0, raw - kept), clamped: Math.round(cw) !== m.canvas.w || Math.round(ch) !== m.canvas.h };
}

/** Tên file an toàn (chỉ chữ, số, dấu cách, `. _ -`; bỏ dấu tiếng Việt). */
function fileName(name, ext) {
  const base = String(name == null ? '' : name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9 ._-]/g, '').replace(/\s+/g, ' ').replace(/^[ .]+|[ .]+$/g, '').slice(0, 40).trim() || 'map-led';
  return base + (ext || '');
}

/** Bảng vùng cho PNG: [{ n, id, name, x, y, w, h, shape }] theo thứ tự vùng + cỡ canvas. */
function pngPlan(map) {
  const m = O.normMap(map); if (!m) return null;
  return { name: m.name, w: m.canvas.w, h: m.canvas.h, rows: m.zones.map((z, i) => ({ n: i + 1, id: z.id, name: z.name, x: z.x, y: z.y, w: z.w, h: z.h, shape: z.shape || 'rect' })) };
}

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), MAX_PNG_BYTES = 80 * 1024 * 1024;
/** Cỡ {w,h} đọc từ đầu file PNG (khối IHDR); không phải PNG -> null. */
function pngSize(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIG) || buf.toString('latin1', 12, 16) !== 'IHDR') return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}
/** Chuỗi base64 (hoặc data URL) từ cửa sổ Map LED -> { ok, buf } | { ok:false, reason:'BAD_PNG'|'TOO_BIG'|'SIZE' }. Ảnh PHẢI đúng W×H canvas của `map`. */
function checkPng(data, map) {
  const m = O.normMap(map); if (!m) return { ok: false, reason: 'BAD_MAP' };
  if (typeof data !== 'string' || data.length > MAX_PNG_BYTES * 1.4) return { ok: false, reason: data && data.length ? 'TOO_BIG' : 'BAD_PNG' };
  const b64 = data.replace(/^data:image\/png;base64,/, '');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return { ok: false, reason: 'BAD_PNG' };
  const buf = Buffer.from(b64, 'base64');
  if (buf.length > MAX_PNG_BYTES) return { ok: false, reason: 'TOO_BIG' };
  const sz = pngSize(buf);
  if (!sz) return { ok: false, reason: 'BAD_PNG' };
  if (sz.w !== m.canvas.w || sz.h !== m.canvas.h) return { ok: false, reason: 'SIZE' };
  return { ok: true, buf };
}

module.exports = { FORMAT, VERSION, MAX_BYTES, MAX_PNG_BYTES, EXT, REASONS, build, parse, fileName, pngPlan, pngSize, checkPng };

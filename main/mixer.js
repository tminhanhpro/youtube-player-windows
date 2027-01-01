'use strict';
/**
 * Bàn LED (GĐ13.1): trạng thái "đang hiện Lớp K (karaoke) hay lớp clip" + chuỗi lệnh gửi tới cửa sổ hiển thị.
 * MỘT nguồn sự thật ở main; cửa sổ chỉ vẽ lại theo lệnh `mixer` (giống cách controller phát lệnh `player`).
 * Không phụ thuộc Electron nên kiểm thử được bằng node. TUYỆT ĐỐI không gọi controller/hàng đợi/trình phát (R11):
 * karaoke đang hát vẫn chạy bình thường bên dưới, bàn LED chỉ quyết định cái gì hiện lên trên.
 *
 * Trạng thái (chỉ chứa thứ đơn giản, ghi/đọc JSON được):
 *   { v:1, onAir:'K'|'CLIP', program:{clipId,startedAt}, preview:{clipId}, trans:{type,ms}, ftb:false }
 * Lệnh phát đi (emit(cmd), kênh `mixer`):
 *   {type:'preview', clip} · {type:'take', clip, trans} · {type:'cut', clip} · {type:'toK', trans}
 *   · {type:'ftb', on, ms} · {type:'sync', state, clip, previewClip}   (sync: cho cửa sổ vừa mở, kèm clip đang lên sóng để dựng lại)
 *   · {type:'restyle', clip}   (U8.6: đổi cài đặt nguồn của clip đang lên sóng tại chỗ)
 *   · {type:'tbar', p, clip, trans}   (13.7: cần T-bar kéo tay, p 0..1; p=1 là lên sóng hẳn, p=0 là huỷ, giữa chừng là đang chuyển dở)
 */
const { clean } = require('./util');
const CFX = require('./clipfx');   // U8.1: cài đặt nguồn của clip
const TRIM = require('./cliptrim');   // U10.3: điểm vào/ra của clip video
const FX = require('../renderer/fx-gen');   // GĐ19.4: kiểm id hiệu ứng + chuẩn hoá màu/tốc độ (logic thuần)

const TRANS_TYPES = ['cut', 'fade', 'merge', 'wipe', 'cubezoom'];   // kiểu người dùng tự chọn ở nút FADE. 'stinger' (13.14) KHÔNG nằm đây: chỉ main tự dựng khi Quick Play chọn Stinger (xem normStingerTrans)
const WIPE_DIRS = ['left', 'right', 'up', 'down'];
const DEFAULT_TRANS = { type: 'fade', ms: 800 };
const DEFAULT_FTB_MS = 1000;
const MAX_MS = 10000;
const KINDS = ['video', 'image'];
const MAX_WARM = 2;   // 14.7: tối đa 2 clip tải sẵn (clip đang soi trước + clip kế tiếp trong lưới)
const ID_OK = /^[A-Za-z0-9_.:-]{1,80}$/;
const LOCAL_URL = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//;

const clampMs = (v, def) => { const n = Number(v); return Number.isFinite(n) ? Math.min(MAX_MS, Math.max(0, Math.round(n))) : def; };

/** Làm sạch kiểu chuyển cảnh: kiểu lạ về fade, thời gian ngoài khoảng bị ép về 0..10000 ms, hướng wipe lạ về 'left'. Cut luôn 0 ms. */
function normTrans(t) {
  t = t && typeof t === 'object' ? t : {};
  const type = TRANS_TYPES.includes(t.type) ? t.type : DEFAULT_TRANS.type;
  const o = { type, ms: type === 'cut' ? 0 : clampMs(t.ms, DEFAULT_TRANS.ms) };
  if (type === 'wipe') o.dir = WIPE_DIRS.includes(t.dir) ? t.dir : 'left';
  return o;
}

/**
 * Chuyển cảnh Stinger (13.14): { type:'stinger', ms:0, slot:1|2, cutMs, url }. CHỈ main dựng (từ cài đặt + proxy cục bộ), nên `url` bắt buộc là URL cục bộ,
 * không bao giờ nhận từ giao diện. Thiếu/ sai url -> null (người gọi rơi về Fade). `ms` luôn 0: thời gian do video stinger quyết định.
 */
function normStingerTrans(t) {
  if (!t || typeof t !== 'object' || t.type !== 'stinger') return null;
  if (typeof t.url !== 'string' || !LOCAL_URL.test(t.url) || t.url.length > 2048) return null;
  return { type: 'stinger', ms: 0, slot: t.slot === 2 ? 2 : 1, cutMs: clampMs(t.cutMs, 500), url: t.url };
}
const normTransS = t => normStingerTrans(t) || normTrans(t);
/** Ô T-Bar (13.16) { fx, ms, dir } -> kiểu chuyển cảnh thật { type, ms[, dir] }. Chỉ fade/merge/wipe (kiểu lạ -> fade); null/lạ -> null (người gọi dùng kiểu đang chọn như cũ). */
function slotTrans(slot) {
  if (!slot || typeof slot !== 'object') return null;
  return normTrans({ type: slot.fx === 'merge' || slot.fx === 'wipe' || slot.fx === 'cubezoom' ? slot.fx : 'fade', ms: slot.ms, dir: slot.dir });
}   // như normTrans nhưng giữ được stinger hợp lệ (chỉ dùng trên đường Quick Play)

/**
 * Quick Play (13.12): từ cài đặt (kiểu `fx`, thời gian `sec`) và kiểu chuyển cảnh đang chọn `cur` -> kiểu chuyển cảnh thật. Hàm thuần.
 *  - 'tbar' = theo ô đang gán cho T-Bar (13.16): có `slot` (ô T-Bar đang chọn) thì dùng đúng kiểu + thời gian + hướng của ô đó; không có `slot` thì như trước: kiểu (và hướng wipe) của `cur`, thời gian `sec`; Cut hoặc kiểu lạ chạy như fade.
 *  - 'cut' -> cắt thẳng 0 ms · 'fade' · 'merge' · 'wipe' (hướng lấy từ `cur` nếu `cur` là wipe, không thì 'left').
 *  - 'stinger1'/'stinger2' (13.14): `stFn(slot)` trả { url, cutMs } nếu ô đó có file dùng được -> chuyển cảnh stinger (thời gian do video quyết định, bỏ qua `sec`);
 *    chưa chọn file / file mất / không có `stFn` -> chạy như fade (không bao giờ ném lỗi).
 *  Thời gian luôn là `sec` (0,2–5 giây, ngoài khoảng hoặc lạ thì ép/mặc định 1 giây), riêng cut luôn 0 ms.
 */
function resolveQuick(fx, sec, cur, stFn, slot) {
  const n = Number(sec), s = (typeof sec === 'number' || (typeof sec === 'string' && sec.trim() !== '')) && Number.isFinite(n) ? Math.min(5, Math.max(0.2, n)) : 1;
  const ms = Math.round(s * 1000), c = normTrans(cur);
  if (fx === 'cut') return { type: 'cut', ms: 0 };
  if (fx === 'stinger1' || fx === 'stinger2') {
    const slot = fx === 'stinger2' ? 2 : 1; let d = null;
    try { d = typeof stFn === 'function' ? stFn(slot) : null; } catch (e) { d = null; }
    const st = d && normStingerTrans({ type: 'stinger', slot, cutMs: d.cutMs, url: d.url });
    if (st) return st;
  }
  if (fx === 'tbar') { const st = slotTrans(slot); if (st) return st; }   // 13.16: theo ô T-Bar đang chọn = kiểu + thời gian + hướng của ô đó (không dùng `sec`)
  let type;
  if (fx === 'merge' || fx === 'wipe' || fx === 'fade' || fx === 'cubezoom') type = fx;
  else if (fx === 'tbar') type = c.type === 'merge' || c.type === 'wipe' || c.type === 'cubezoom' ? c.type : 'fade';
  else type = 'fade';   // stinger không dùng được và mọi giá trị lạ
  return type === 'wipe' ? { type, ms, dir: c.type === 'wipe' ? c.dir : 'left' } : { type, ms };
}

/** Làm sạch một clip nhận từ giao diện: bắt buộc có `id` an toàn; còn lại ép về giá trị hợp lệ. Không hợp lệ -> null. Clip mặc định TẮT tiếng. */
/** GĐ17.4: `zoneId` (vùng LED mà clip chiếu vào) là TUỲ CHỌN: chỉ giữ khi đúng dạng id vùng (như main/outputs.js); thiếu/lạ thì KHÔNG có khoá này = chiếu toàn màn như trước. */
const ZONE_ID_OK = /^[A-Za-z0-9_-]{1,24}$/;
// U8.1: `cfx` = bản kết xuất cài đặt nguồn (fit/vol/filter/transform/clipPath/key, xem main/clipfx.js) cũng TUỲ CHỌN: chỉ giữ khi qua normRender (chuỗi CSS đúng dạng an toàn); thiếu/hỏng = không có khoá = như cũ.
const withZone = (n, c) => {
  if (n && typeof c.zoneId === 'string' && ZONE_ID_OK.test(c.zoneId)) n.zoneId = c.zoneId;
  if (n) { const r = CFX.normRender(c.cfx); if (r) n.cfx = r; }
  if (n && n.kind === 'video') { const t = TRIM.normRender(c.trim); if (t) n.trim = t; }   // U10.3: điểm vào/ra (giây) — chỉ video; thiếu/hỏng = phát cả clip như cũ
  return n;
};
function normClip(c) {
  if (!c || typeof c !== 'object' || typeof c.id !== 'string' || !ID_OK.test(c.id)) return null;
  if (c.kind === 'tpl') return withZone(normTplClip(c), c);
  if (c.kind === 'fx') return withZone(normFxClip(c), c);
  if (c.kind === 'color') return withZone(normColorClip(c), c);   // U10.6b: màu đơn sắc — không file/URL, cửa sổ vẽ tô một màu
  if (c.kind === 'cam') return withZone(normCamClip(c), c);   // U10.5: camera — không file/URL, cửa sổ vẽ tự mở bằng getUserMedia
  return withZone({
    id: c.id,
    name: clean(c.name == null ? '' : String(c.name), 120),
    kind: KINDS.includes(c.kind) ? c.kind : 'video',
    path: typeof c.path === 'string' ? c.path.slice(0, 1024) : '',
    loop: c.loop !== false,      // mặc định lặp (clip nền LED); tắt khi chủ động đặt false
    audio: c.audio === true,     // mặc định tắt tiếng; bật từng clip riêng (R/quyết định kiến trúc 4)
    url: typeof c.url === 'string' && LOCAL_URL.test(c.url) && c.url.length <= 2048 ? c.url : ''   // chỉ nhận URL cục bộ do proxy cấp (không bao giờ file:// hay địa chỉ ngoài)
  }, c);
}

/**
 * Clip Template cưới (GĐ16.9c): { id, name, kind:'tpl', tpl:<mẫu ĐÃ điền chữ>, loop:true, audio:false, url:'' } — không có file/URL, cửa sổ tự vẽ mẫu bằng renderer/tpl.js.
 * CHỈ main dựng bằng tplClip() từ mẫu đã qua templates.resolve (đã làm sạch); clip từ giao diện luôn đi qua prepClip (bắt buộc có file thật) nên không bao giờ tạo được clip tpl.
 * Mẫu phải có `scenes` và gọn (≤ TPL_MAX_JSON ký tự JSON); hỏng/quá lớn -> null.
 */
const TPL_MAX_JSON = 200000;
function normTplClip(c) {
  const t = c.tpl;
  if (!t || typeof t !== 'object' || !Array.isArray(t.scenes) || !t.scenes.length) return null;
  let json = ''; try { json = JSON.stringify(t); } catch (e) { return null; }
  if (!json || json.length > TPL_MAX_JSON) return null;
  return { id: c.id, name: clean(c.name == null ? '' : String(c.name), 120), kind: 'tpl', path: '', loop: true, audio: false, url: '', tpl: JSON.parse(json) };
}
/** Hash ngắn (FNV-1a 32 bit, 8 ký tự hex) của chuỗi: để id clip đổi khi nội dung mẫu đổi (cửa sổ vẽ lại), giữ nguyên khi mẫu y hệt (không vẽ lại). */
function fnv(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); }
/** Mẫu đã điền (kết quả resolve) -> clip tpl cho Bàn LED, hoặc null nếu hỏng. id = 'tpl:<id mẫu>:<hash nội dung>' (≤ 80 ký tự). */
function tplClip(resolved, name) {
  if (!resolved || typeof resolved !== 'object') return null;
  let json = ''; try { json = JSON.stringify(resolved); } catch (e) { return null; }
  const base = String(resolved.id == null ? 'x' : resolved.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || 'x';
  return normClip({ id: 'tpl:' + base + ':' + fnv(json || ''), name: name == null ? resolved.name : name, kind: 'tpl', tpl: resolved });
}

/**
 * Clip nền LED tạo bằng code (GĐ19.4): { id, name, kind:'fx', fx:{ id, color, speed }, loop:true, audio:false, url:'' } — không có file/URL, cửa sổ tự vẽ bằng renderer/fx-gen.js.
 * CHỈ main dựng bằng fxClip() từ clip trong lưới; clip từ giao diện luôn đi qua prepClip (bắt buộc có file thật) nên không bao giờ tạo được clip fx.
 * Id hiệu ứng lạ -> null. Màu/tốc độ hỏng được ép về mặc định của hiệu ứng.
 */
function normFxClip(c) {
  const f = c.fx, def = f && typeof f === 'object' ? FX.get(f.id) : null;
  if (!def) return null;
  const o = FX.normOpts(f, def.color);
  return { id: c.id, name: clean(c.name == null ? '' : String(c.name), 120), kind: 'fx', path: '', loop: true, audio: false, url: '', fx: o.beat ? { id: def.id, color: o.color, speed: o.speed, beat: true } : { id: def.id, color: o.color, speed: o.speed } };
}
/**
 * Clip `fx` của lưới ({ id, name, fxId, params }) -> clip cho Bàn LED. id = 'fx:<id clip lưới>:<hash tham số>' (≤ 80 ký tự): đổi màu/tốc độ thì id đổi nên cửa sổ vẽ lại,
 * giữ nguyên thì không vẽ lại. Hiệu ứng lạ -> null.
 */
function fxClip(gridClip, name) {
  if (!gridClip || typeof gridClip !== 'object' || !FX.get(gridClip.fxId)) return null;
  const p = gridClip.params && typeof gridClip.params === 'object' ? gridClip.params : {};
  const o = FX.normOpts(p, FX.get(gridClip.fxId).color);
  const base = String(gridClip.id == null ? 'x' : gridClip.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 20) || 'x';
  return normClip({ id: 'fx:' + base + ':' + fnv(gridClip.fxId + '|' + o.color + '|' + o.speed + (o.beat ? '|b' : '')), name: name == null ? gridClip.name : name, kind: 'fx', fx: o.beat ? { id: gridClip.fxId, color: o.color, speed: o.speed, beat: true } : { id: gridClip.fxId, color: o.color, speed: o.speed } });
}

/**
 * Clip camera (U10.5): { id, name, kind:'cam', cam:{ deviceId }, loop:true, audio:false, url:'' } — không có file/URL; cửa sổ Output/Preview tự mở thiết bị bằng getUserMedia (chỉ hình, không tiếng).
 * CHỈ main dựng bằng camClip() từ clip `cam` của lưới; clip từ giao diện luôn đi qua prepClip (bắt buộc có file thật) nên không bao giờ tạo được clip cam. deviceId sai dạng -> null.
 */
const CAM_DEVICE_OK = /^[A-Za-z0-9_\-:.{}@]{1,200}$/;
function normCamClip(c) {
  const d = c.cam && typeof c.cam === 'object' ? c.cam.deviceId : null;
  if (typeof d !== 'string' || !CAM_DEVICE_OK.test(d)) return null;
  return { id: c.id, name: clean(c.name == null ? '' : String(c.name), 120), kind: 'cam', path: '', loop: true, audio: false, url: '', cam: { deviceId: d } };
}
/** Clip `cam` của lưới ({ id, name, deviceId }) -> clip cho Bàn LED. id = 'cam:<id clip lưới>:<hash deviceId>' (≤ 80 ký tự): đổi thiết bị thì id đổi nên cửa sổ mở lại camera. deviceId hỏng -> null. */
function camClip(gridClip, name) {
  if (!gridClip || typeof gridClip !== 'object' || typeof gridClip.deviceId !== 'string' || !CAM_DEVICE_OK.test(gridClip.deviceId)) return null;
  const base = String(gridClip.id == null ? 'x' : gridClip.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 20) || 'x';
  return normClip({ id: 'cam:' + base + ':' + fnv(gridClip.deviceId), name: name == null ? gridClip.name : name, kind: 'cam', cam: { deviceId: gridClip.deviceId } });
}

/**
 * Clip màu đơn sắc (U10.6b): { id, name, kind:'color', color:{ hex:'#rrggbb' }, loop:true, audio:false, url:'' } — không file/URL, không video; cửa sổ Output/Preview tô một màu kín lớp.
 * CHỈ main dựng bằng colorClip() từ clip `color` của lưới. hex sai dạng -> null (R4).
 */
const COLOR_HEX_OK = /^#[0-9a-f]{6}$/;
function normColorClip(c) {
  const h = c.color && typeof c.color === 'object' && typeof c.color.hex === 'string' ? c.color.hex.trim().toLowerCase() : '';
  if (!COLOR_HEX_OK.test(h)) return null;
  return { id: c.id, name: clean(c.name == null ? '' : String(c.name), 120), kind: 'color', path: '', loop: true, audio: false, url: '', color: { hex: h } };
}
/** Clip `color` của lưới ({ id, name, hex }) -> clip cho Bàn LED. id = 'col:<id clip lưới>:<6 số hex>' (≤ 80 ký tự): đổi màu thì id đổi. hex hỏng -> null. */
function colorClip(gridClip, name) {
  if (!gridClip || typeof gridClip !== 'object' || typeof gridClip.hex !== 'string') return null;
  const h = gridClip.hex.trim().toLowerCase(); if (!COLOR_HEX_OK.test(h)) return null;
  const base = String(gridClip.id == null ? 'x' : gridClip.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 20) || 'x';
  return normClip({ id: 'col:' + base + ':' + h.slice(1), name: name == null ? gridClip.name : name, kind: 'color', color: { hex: h } });
}

/**
 * Clip từ giao diện -> clip dùng được cho bàn LED (13.2). Kiểm tra ở main, không tin dữ liệu từ cửa sổ:
 *  - phải có đường dẫn TUYỆT ĐỐI, đúng định dạng hình/video, file có thật;
 *  - `kind` theo đuôi file (không theo lời giao diện); `url` do proxy cục bộ cấp, mọi `url` giao diện gửi lên đều bị bỏ.
 * deps (để test không cần Electron): { isAbs(p), kindOf(p) -> 'image'|'video'|null, isFile(p), urlFor(p, kind) -> url }. Hỏng -> null.
 */
function prepClip(c, deps) {
  const n = normClip(c); if (!n) return null;
  const f = n.path;
  if (!f || !deps.isAbs(f)) return null;
  const kind = deps.kindOf(f); if (!kind) return null;
  let ok = false; try { ok = !!deps.isFile(f); } catch (e) { ok = false; }
  if (!ok) return null;
  return normClip({ ...n, kind, url: deps.urlFor(f, kind) });
}

/** S4.4b: clip lên sóng lại thì chạy, không mang theo cờ «Tạm dừng» (bản sao, không đụng clip đang soi trước). */
const unheld = c => { if (!c || !c.held) return c; const o = { ...c }; delete o.held; return o; };

class Mixer {
  /** emit(cmd): gọi mỗi khi có lệnh cần gửi tới cửa sổ. now(): đồng hồ (tiêm vào để test). */
  constructor(emit, now) {
    this.emit = emit || (() => {});
    this.now = now || Date.now;
    this.onAir = 'K';
    this.program = { clipId: null, startedAt: 0 };
    this.preview = { clipId: null };
    this.trans = { ...DEFAULT_TRANS };
    this.ftbOn = false;
    this.programClip = null;   // clip đang lên sóng (để gửi cho cửa sổ vừa mở); không nằm trong state()
    this.previewClip = null;
    this.tb = null;            // T-bar đang kéo dở: { clip, trans, p } hoặc null (không nằm trong state())
    this.nextOf = null;        // 14.7: (clipId) -> [clip kế tiếp…] do main gắn (tra lưới clip); không gắn thì không tải sẵn gì
    this.lastWarm = [];        // danh sách tải sẵn gần nhất đã gửi (cho cửa sổ vừa mở); không nằm trong state()
    this.lastSongKey = null;   // khoá của bài karaoke vừa bắt đầu (để biết "bài mới", không nằm trong state())
  }

  state() {
    return { v: 1, onAir: this.onAir, program: { ...this.program }, preview: { ...this.preview }, trans: { ...this.trans }, ftb: this.ftbOn };
  }

  /** Đổi kiểu chuyển cảnh mặc định (không phát lệnh). Trả về kiểu đã làm sạch. */
  setTrans(t) { this.trans = normTrans(t); return { ...this.trans }; }

  /**
   * Tải sẵn (14.7): danh sách clip cửa sổ nên giữ sẵn trong bộ nhớ để lần lên sóng kế tiếp tức thì = [clip đang soi trước, clip kế tiếp của `c` trong lưới],
   * bỏ trùng, bỏ clip đang lên sóng (đã hiện rồi), tối đa MAX_WARM. Chỉ là GỢI Ý gắn vào lệnh `warm` (không đổi trạng thái, không đụng nhạc — R11);
   * `nextOf` hỏng/ném lỗi -> không gợi ý gì (không bao giờ làm hỏng lần lên sóng).
   */
  _warmList(c, withSelf) {
    const out = [], seen = new Set(), live = this.onAir === 'CLIP' && this.programClip ? this.programClip.id : null;
    const add = x => { const n = normClip(x); if (n && n.url && n.id !== live && !seen.has(n.id) && out.length < MAX_WARM) { seen.add(n.id); out.push(n); } };
    if (withSelf) add(c); else if (this.previewClip) add(this.previewClip);
    if (typeof this.nextOf === 'function' && c) { let nx = null; try { nx = this.nextOf(c.id); } catch (e) { nx = null; } for (const x of Array.isArray(nx) ? nx : []) add(x); }
    this.lastWarm = out;
    return out;
  }
  _withWarm(cmd, c, withSelf) { const w = this._warmList(c, withSelf); if (w.length) cmd.warm = w; return cmd; }

  /** Soi trước một clip (không lên sóng). Clip hỏng -> bỏ qua, trả null. */
  doPreview(clip) {
    const c = normClip(clip); if (!c) return null;
    this.preview = { clipId: c.id }; this.previewClip = c;
    this.emit(this._withWarm({ type: 'preview', clip: c }, c, true));
    return c;
  }

  /** S4.4b: tạm dừng / chạy tiếp một clip đang ở Program hoặc Preview. Clip không ở đâu cả -> null, không phát lệnh. Không đụng nhạc (R11). */
  holdClip(id, on) {
    const hit = x => !!x && x.id === id;
    const live = this.onAir === 'CLIP' && hit(this.programClip);
    if (!live && !hit(this.previewClip)) return null;
    const set = x => { const o = { ...x }; if (on) o.held = true; else delete o.held; return o; };
    if (live) this.programClip = set(this.programClip);
    else this.previewClip = set(this.previewClip);   // đang lên sóng thì chỉ dừng Program, Preview giữ nguyên
    this.emit({ type: 'hold', id, on: !!on, target: live ? 'program' : 'preview' });
    return { id, on: !!on };
  }

  _go(c, trans) {
    this.tb = null;   // mọi lần lên sóng/về Karaoke đều kết thúc T-bar đang dở (cửa sổ cũng tự huỷ khi nhận lệnh này)
    this.onAir = 'CLIP';
    this.program = { clipId: c.id, startedAt: this.now() };
    this.programClip = c;
  }

  /** Đưa clip lên LED bằng chuyển cảnh. Không truyền clip thì lấy clip đang soi trước. Không có clip nào -> null. */
  take(clip, trans, opts) {
    const c = unheld(clip == null ? this.previewClip : normClip(clip));
    if (!c) return null;
    const t = (opts && opts.stinger ? normTransS : normTrans)(trans == null ? this.trans : trans);   // stinger chỉ qua đường Quick Play do main dựng; từ giao diện gửi lên thì thành fade
    this._go(c, t);
    this.emit(this._withWarm({ type: 'take', clip: c, trans: t }, c, false));
    return { clip: c, trans: t };
  }

  /** Cắt thẳng (không hiệu ứng). */
  cut(clip) {
    const c = unheld(clip == null ? this.previewClip : normClip(clip));
    if (!c) return null;
    this._go(c, null);
    this.emit(this._withWarm({ type: 'cut', clip: c }, c, false));
    return { clip: c };
  }

  /**
   * Quick Play (13.12): đưa clip đang soi trước (hoặc `clip`) lên LED bằng kiểu/thời gian của cài đặt Quick Play (xem resolveQuick).
   * Clip đã đang lên sóng, chưa có clip -> null, không phát lệnh. Kiểu cut đi đường `cut` (lệnh 'cut'), còn lại đi đường `take`. Không đụng nhạc (R11).
   */
  quickPlay(clip, fx, sec, stFn, slot) {
    const c = unheld(clip == null ? this.previewClip : normClip(clip));
    if (!c) return null;
    if (this.onAir === 'CLIP' && this.programClip && this.programClip.id === c.id) return null;
    const t = resolveQuick(fx, sec, this.trans, stFn, slot);
    if (t.type === 'cut') { const r = this.cut(c); return r ? { clip: r.clip, trans: t } : null; }
    return this.take(c, t, { stinger: true });
  }

  /** Về Karaoke (Lớp K). Đang ở Karaoke rồi thì không làm gì (trả false). Nhạc KHÔNG bị ngắt. */
  toK(trans) {
    if (this.onAir === 'K') {   // đang Karaoke: không có gì để về, trừ khi T-bar đang kéo dở từ Karaoke -> huỷ nó (cắt, không hiệu ứng)
      if (!this.tb) return false;
      this.tb = null; this.emit({ type: 'toK', trans: { type: 'cut', ms: 0 } }); return true;
    }
    const t = normTrans(trans == null ? this.trans : trans);
    this.tb = null;
    this.onAir = 'K'; this.program = { clipId: null, startedAt: 0 }; this.programClip = null;
    this.emit({ type: 'toK', trans: t });
    return true;
  }

  /**
   * Cần T-bar kéo tay (13.7): đưa clip (mặc định là clip đang soi trước) lên LED theo tiến độ p (0..1), dùng kiểu chuyển cảnh đang chọn
   * (fade / merge / wipe; Cut hoặc kiểu khác thì chạy như fade vì kéo tay không có "tức thì").
   *  - p = 1: lên sóng hẳn (như take). p = 0 sau khi đã kéo: huỷ, hình đang chiếu giữ nguyên.
   *  - 0 < p < 1: chuyển dở, giữ nguyên chỗ này tới khi kéo tiếp / bấm CUT, FADE, Karaoke↔LED (các lệnh đó huỷ T-bar).
   *  - Clip đã đang lên sóng, chưa có clip, p hỏng, hoặc p = 0 khi chưa kéo: trả null, không phát lệnh.
   * Giữa lúc kéo dở, clip nhận ở lần kéo đầu được giữ tới khi xong/huỷ (đổi Preview giữa chừng không làm đổi đích).
   */
  tbar(p, clip, slot) {
    p = Number(p); if (!Number.isFinite(p)) return null;
    p = Math.min(1, Math.max(0, p));
    let c;
    if (this.tb) c = this.tb.clip;
    else {
      if (p <= 0) return null;
      c = unheld(clip == null ? this.previewClip : normClip(clip));
      if (!c) return null;
      if (this.onAir === 'CLIP' && this.programClip && this.programClip.id === c.id) return null;
      const t0 = slotTrans(slot) || normTrans(this.trans);   // 13.16: ô T-Bar đang chọn (nếu main truyền) thay cho kiểu của nút FADE; chốt ở lần kéo đầu
      const t = t0.type === 'merge' || t0.type === 'wipe' || t0.type === 'cubezoom' ? t0 : { type: 'fade', ms: t0.ms };
      this.tb = { clip: c, trans: t, p: 0 };
    }
    const t = this.tb.trans;
    if (p >= 1) { this._go(c, t); this.emit({ type: 'tbar', p: 1, clip: c, trans: t }); return { p: 1, clip: c, trans: t, done: true }; }
    if (p <= 0) { this.tb = null; this.emit({ type: 'tbar', p: 0, clip: c, trans: t }); return { p: 0, clip: c, trans: t, done: false }; }
    this.tb.p = p;
    this.emit({ type: 'tbar', p, clip: c, trans: t });
    return { p, clip: c, trans: t, done: false };
  }

  /**
   * Bài karaoke mới bắt đầu (13.8). `key` = khoá bài (itemId) của lệnh `load` từ bộ điều khiển; nạp lại cùng bài (thử lại, đổi nguồn)
   * giữ nguyên khoá nên KHÔNG tính là bài mới. Nếu bật tuỳ chọn và LED đang chiếu clip (hoặc T-bar kéo dở) thì về Karaoke bằng kiểu chuyển cảnh
   * đang chọn để ca sĩ thấy lời. Trả true nếu đã về Karaoke. Chỉ đổi cảnh LED, không đụng nhạc/hàng đợi (R11).
   */
  onNewSong(key, enabled) {
    if (key == null || key === '') return false;
    key = String(key);
    const isNew = key !== this.lastSongKey; this.lastSongKey = key;
    if (!isNew || enabled === false) return false;
    if (this.onAir !== 'CLIP' && !this.tb) return false;
    return this.toK();
  }

  /** Fade To Black: tối/sáng lại toàn màn LED. */
  ftb(on, ms) {
    this.ftbOn = !!on;
    const m = clampMs(ms, DEFAULT_FTB_MS);
    this.emit({ type: 'ftb', on: this.ftbOn, ms: m });
    return { on: this.ftbOn, ms: m };
  }

  /** Lệnh cho cửa sổ vừa mở (sau player-ready) để dựng lại đúng cảnh đang hiện. */
  /**
   * U8.6: cài đặt nguồn (`cfx`) của một clip vừa được sửa. Clip đó đang LÊN SÓNG (cùng id + url) thì đổi `cfx` của clip đang lên sóng (giữ nguyên mọi thứ khác,
   * kể cả vùng LED) và phát {type:'restyle', clip} để cửa sổ Output đổi TẠI CHỖ (không chuyển cảnh, không phát lại từ đầu). Clip đang soi trước cũng được cập nhật
   * (cho cửa sổ vừa mở). Không đổi onAir/program/startedAt, không đụng nhạc (R11). Trả true nếu Program đổi, false nếu không liên quan / y hệt; clip hỏng -> null.
   */
  restyle(clip) {
    const c = normClip(clip); if (!c) return null;
    const key = x => JSON.stringify([(x && x.cfx) || null, (x && x.trim) || null]), nk = key(c);
    const upd = x => { const o = { ...x }; if (c.cfx) o.cfx = c.cfx; else delete o.cfx; if (c.trim) o.trim = c.trim; else delete o.trim; return o; };   // U10.3: đổi điểm vào/ra của clip đang lên sóng cũng đi đường «đổi tại chỗ»
    const hit = x => !!x && x.id === c.id && x.url === c.url;
    if (hit(this.previewClip) && key(this.previewClip) !== nk) this.previewClip = upd(this.previewClip);
    if (this.onAir !== 'CLIP' || !hit(this.programClip) || key(this.programClip) === nk) return false;
    this.programClip = upd(this.programClip);
    this.emit({ type: 'restyle', clip: { ...this.programClip } });
    return true;
  }

  syncCmd() {
    const cmd = { type: 'sync', state: this.state(), clip: this.programClip ? { ...this.programClip } : null, previewClip: this.previewClip ? { ...this.previewClip } : null };
    if (this.lastWarm.length) cmd.warm = this.lastWarm.map(x => ({ ...x }));   // 14.7: cửa sổ vừa mở cũng tải sẵn đúng các clip đó
    return cmd;
  }
}

/** Clip mixer `mc` có phải clip `c` của lưới không (cùng luật với clipIsClip ở renderer/dashboard.js). */
const sameGridClip = (c, mc) => !!c && !!mc && typeof mc.id === 'string' && (c.type === 'tpl' ? mc.id.startsWith('tpl:' + c.tplId + ':') : c.type === 'fx' ? mc.id.startsWith('fx:' + c.id + ':') : c.type === 'color' ? mc.id.startsWith('col:' + c.id + ':') : mc.id === c.id);

module.exports = { sameGridClip, Mixer, MAX_WARM, normTrans, normStingerTrans, slotTrans, resolveQuick, normClip, prepClip, tplClip, fxClip, camClip, colorClip, TPL_MAX_JSON, TRANS_TYPES, WIPE_DIRS, DEFAULT_TRANS, DEFAULT_FTB_MS };

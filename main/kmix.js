'use strict';
/**
 * GĐ18.1 — SMIX (chế độ 3): DỮ LIỆU + LOGIC THUẦN (không Electron, kiểm thử bằng node). Cửa sổ SMIX, bộ vẽ nhiều lớp, nhịp BPM ở các bước sau.
 *
 *   store 'kmix' = {
 *     layers: [ { id, name, zoneId, alpha:1, blend:'normal'|'add'|'multiply'|'screen'|'lighten'|'overlay'|'difference'|'color-dodge', hidden:false, solo:false, bus:'T'|'A'|'B', locked:false } ],   // 1–8 lớp, lớp đầu nằm DƯỚI cùng
 *     decks:  [ { id, name, cols:[{name}], cells:{ "L:C": clipId } } ],                       // L = số thứ tự lớp (0…), C = số thứ tự cột (0…)
 *     deck: <id bộ đang dùng>, ab:0.5, bpm:120, autoEvery:0|4|8|16, quant:'none'|'beat'|'bar', maxVideos:6,
 *     layers[].role?:'main'|'wing',   // U5.1: vai trò lớp. Không có = 'normal' (lớp thường, như cũ — R2). 'wing' = lớp cánh gà (hiện hình lên nhiều vùng LED, xem wingPlan); 'main' = lớp chính ở giữa
 *     wingMode?:'duplicate'|'split',  // U5.1: cách các lớp cánh gà dùng hình. Không có = 'independent' (mỗi cánh một clip riêng = hành vi cũ — R2). Đổi chế độ KHÔNG đụng ô/Mapping/phần đang chạy
 *     layers[].auto?:{ dir:'prev'|'next'|'random', every:0|1|2|4|8|16 },   // U4.7: Autopilot riêng từng lớp — tự chạy clip trước/kế/ngẫu nhiên trong HÀNG của lớp, mỗi `every` nhịp (0 = khi clip hết). Không có = TẮT (R2)
 *     layers[].map?:{x,y,w,h,rot?,corners?,crop?,radius?,border?,input?},   // U6.2: Mapping riêng của lớp (xem main/layermap.js). Có map = lớp vẽ vào hộp x,y,w,h (px của canvas LED) thay cho vùng LED; không có = như cũ (R2)
 *     layers[].fx?:[{id,on?:false,p?:{…}}],   // U9.1: chuỗi Video FX riêng của lớp (≤ 4 mục, xem renderer/vfx.js). Không có = không hiệu ứng, lớp vẫn là <video> như cũ (R2)
 *     master?:0..1,          // U4.6: độ mờ tổng (nhân vào độ mờ mọi lớp); không có = 1 (R2). Lớp có thêm `audio?:true|false` (U4.6): ép bật/tắt tiếng của lớp; không có = theo cờ `audio` của clip (như cũ)
 *     compFx?:[{id,on?:false,p?:{…}}],   // U9.6: hiệu ứng TOÀN COMPOSITION (nhóm Màu, ≤ 8 mục, xem renderer/vfx-comp.js): áp lên hình đã trộn của mọi lớp. Không có = không hiệu ứng (R2)
 *     emptyMode?:'clear' }   // U4.5: khi clip video một-lần của lớp chạy hết: 'keep' (mặc định, không ghi) giữ khung cuối · 'clear' xoá lớp
 *
 * clipId là id clip trong lưới Bàn LED (main/clips.js), nên SMIX không giữ bản sao đường dẫn file: sửa/xoá clip ở lưới thì ô SMIX tự phản ánh
 * (clip bị xoá -> ô được dọn khi đọc, nếu main nối `clipHas`).
 *
 * Phần ĐANG CHẠY (ô nào đang chiếu trên lớp nào, cột hiện tại) chỉ nằm trong bộ nhớ, KHÔNG lưu file: mở lại app thì SMIX bắt đầu sạch,
 * nhưng cấu hình (lớp, bộ, ô) còn nguyên. Rời chế độ SMIX thì main chỉ ẩn đầu ra + đóng cửa sổ, trạng thái này giữ lại (GĐ18.3).
 *
 * Hiển thị:  độ mờ thực = alpha × (bus==='A' ? 1-ab : bus==='B' ? ab : 1);  lớp ẩn hoặc (có lớp solo mà lớp này không solo) -> không hiện.
 * Mọi hàm ghi không ném lỗi: trả { reason } ('NOTFOUND' | 'INVALID' | 'MAX' | 'MIN' | 'RANGE' | 'NOCLIP' | 'EMPTY' | 'LOCKED' | null).
 */
const COMP = require('./clipcomp');   // U10.4b: video phát kèm — kế hoạch chạy kèm khi bấm ô
const crypto = require('crypto');
const { clean } = require('./util');
const { normMap } = require('./layermap');   // U6.2: Mapping từng lớp (layer.map)
const { normList: normFx } = require('./vfxlist');   // U9.1: hiệu ứng video theo lớp (layer.fx)
const Comp = require('../renderer/vfx-comp');   // U9.6: hiệu ứng toàn composition (kmix.compFx)

const KEY = 'kmix';
const MAX_LAYERS = 8, MIN_LAYERS = 1, DEFAULT_LAYERS = 4;
const COLS = 6, MAX_COLS = 16, MAX_DECKS = 6;   // U4.3: mặc định vẫn 6 cột; bấm «＋ Cột» để thêm tới 16
const NAME_MAX = 16, DECK_NAME_MAX = 20;
const BLENDS = Object.freeze(['normal', 'add', 'multiply', 'screen', 'lighten', 'overlay', 'difference', 'color-dodge']);   // U4.3: 4 chế độ đầu giữ nguyên thứ tự (R2)
const BUSES = Object.freeze(['T', 'A', 'B']);
const AUTO_EVERY = Object.freeze([0, 4, 8, 16]);
const AUTO_DIRS = Object.freeze(['prev', 'next', 'random']);       // U4.7: Autopilot từng lớp (khác "Tự chuyển cột" ở trên)
const AUTO_BEATS = Object.freeze([0, 1, 2, 4, 8, 16]);             // 0 = khi clip hết; N = mỗi N nhịp của đồng hồ BPM
const QUANTS = Object.freeze(['none', 'beat', 'bar']);
const ROLES = Object.freeze(['normal', 'main', 'wing']);                    // U5.1: 'normal' là mặc định và KHÔNG được ghi vào dữ liệu
const WING_MODES = Object.freeze(['independent', 'duplicate', 'split']);   // U5.1: 'independent' là mặc định và KHÔNG được ghi vào dữ liệu
const BPM_MIN = 30, BPM_MAX = 300, BPM_DEF = 120;
const MAX_VIDEOS_DEF = 6, MAX_VIDEOS_MIN = 1, MAX_VIDEOS_MAX = 12;
const LAYER_ID_OK = /^l[A-Za-z0-9_-]{4,14}$/, DECK_ID_OK = /^d[A-Za-z0-9_-]{4,14}$/;
const ZONE_ID_OK = /^[A-Za-z0-9_-]{1,24}$/;
const CLIP_ID_OK = /^[A-Za-z0-9_.:-]{1,80}$/;
const CELL_KEY = /^(\d{1,2}):(\d{1,2})$/;
const TP_OPS = Object.freeze(['restart', 'seek']);   // U4.4: lệnh một lần gửi tới cửa sổ Output (tạm dừng/lặp là trạng thái nên đi theo kế hoạch vẽ)
const SEEK_MAX = 86400;                                // giây; kẹp để số lạ không làm gì lạ

const newLayerId = () => 'l' + crypto.randomBytes(6).toString('base64url');
const newDeckId = () => 'd' + crypto.randomBytes(6).toString('base64url');

const isNum = v => (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)));
const clampRound = (v, lo, hi, step, def) => { if (!isNum(v)) return def; const n = Math.min(hi, Math.max(lo, Number(v))); return Math.round(n / step) * step; };
const round2 = n => Math.round(n * 100) / 100;
const normAlpha = (v, def) => (isNum(v) ? round2(Math.min(1, Math.max(0, Number(v)))) : def);
const normAb = v => normAlpha(v, 0.5);
const normBpm = v => (isNum(v) ? Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(Number(v) * 10) / 10)) : BPM_DEF);
const normAuto = v => (AUTO_EVERY.includes(Number(v)) && isNum(v) ? Number(v) : 0);
const normQuant = v => (QUANTS.includes(v) ? v : 'none');
const normMaxVideos = v => (isNum(v) ? Math.min(MAX_VIDEOS_MAX, Math.max(MAX_VIDEOS_MIN, Math.round(Number(v)))) : MAX_VIDEOS_DEF);
/** U4.7: Autopilot của lớp -> { dir, every } hợp lệ, hoặc null (tắt / dữ liệu lạ). every lạ -> 0 (khi clip hết). */
function normLayerAuto(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v) || !AUTO_DIRS.includes(v.dir)) return null;
  return { dir: v.dir, every: isNum(v.every) && AUTO_BEATS.includes(Number(v.every)) ? Number(v.every) : 0 };
}
const zoneOk = z => typeof z === 'string' && ZONE_ID_OK.test(z);

/** U4.6: độ mờ tổng của SMIX (0..1; không có = 1). */
function masterOf(state) { return state && isNum(state.master) ? normAlpha(state.master, 1) : 1; }

/** Hệ số bus: T = 1, A = 1 - ab, B = ab (ab 0..1, 0 = hết A, 1 = hết B). */
function busFactor(bus, ab) { const k = normAb(ab); return bus === 'A' ? round2(1 - k) : bus === 'B' ? k : 1; }

function blankLayer(index, id) {
  return { id: id || newLayerId(), name: 'Lớp ' + (index + 1), zoneId: '', alpha: 1, blend: 'normal', hidden: false, solo: false, bus: 'T', locked: false };
}
function blankDeck(name, id) {
  const cols = []; for (let i = 0; i < COLS; i++) cols.push({ name: 'Cột ' + (i + 1) });
  return { id: id || newDeckId(), name: clean(name, DECK_NAME_MAX) || 'Bộ 1', cols, cells: {} };
}

/** Làm sạch một lớp đã lưu; null nếu hỏng (thiếu id). Giá trị lạ về mặc định, không ném lỗi. */
function sanitizeLayer(o, index) {
  if (!o || typeof o !== 'object' || !LAYER_ID_OK.test(String(o.id || ''))) return null;
  const l = {
    id: String(o.id), name: clean(o.name, NAME_MAX) || 'Lớp ' + (index + 1), zoneId: zoneOk(o.zoneId) ? o.zoneId : '',
    alpha: normAlpha(o.alpha, 1), blend: BLENDS.includes(o.blend) ? o.blend : 'normal', hidden: o.hidden === true, solo: o.solo === true, bus: BUSES.includes(o.bus) ? o.bus : 'T', locked: o.locked === true
  };
  { const au = normLayerAuto(o.auto); if (au) l.auto = au; }   // U4.7: chỉ ghi khi bật (không có = tắt, như cũ — R2)
  if (o.role === 'main' || o.role === 'wing') l.role = o.role;   // U5.1: chỉ ghi khi khác 'normal' (giá trị lạ -> lớp thường, R4)
  { const mp = normMap(o.map); if (mp) l.map = mp; }   // U6.2: chỉ ghi khi hợp lệ (hỏng/thiếu -> không có Mapping, R4)
  if (typeof o.audio === 'boolean') l.audio = o.audio;   // U4.6: chỉ ghi khi người dùng đã bấm nút A (không có = theo clip, như cũ — R2)
  { const fx = normFx(o.fx); if (fx.length) l.fx = fx; }   // U9.1: chỉ ghi khi có hiệu ứng (hỏng/thiếu -> không hiệu ứng, R4)
  return l;
}
function sanitizeDeck(o, index, layerCount, clipHas) {
  if (!o || typeof o !== 'object' || !DECK_ID_OK.test(String(o.id || ''))) return null;
  const rawCols = Array.isArray(o.cols) ? o.cols.slice(0, MAX_COLS) : [];
  const cols = rawCols.map((c, i) => ({ name: clean(c && c.name, NAME_MAX) || 'Cột ' + (i + 1) }));
  while (cols.length < COLS) cols.push({ name: 'Cột ' + (cols.length + 1) });
  const cells = {};
  const src = o.cells && typeof o.cells === 'object' && !Array.isArray(o.cells) ? o.cells : {};
  for (const k of Object.keys(src)) {
    const m = CELL_KEY.exec(k); if (!m) continue;
    const L = +m[1], C = +m[2], id = src[k];
    if (L >= layerCount || C >= cols.length || typeof id !== 'string' || !CLIP_ID_OK.test(id)) continue;
    if (clipHas && !clipHas(id)) continue;   // clip đã bị xoá khỏi lưới -> ô trống
    cells[L + ':' + C] = id;
  }
  return { id: String(o.id), name: clean(o.name, DECK_NAME_MAX) || 'Bộ ' + (index + 1), cols, cells };
}

/** Toàn bộ dữ liệu đã lưu -> dữ liệu hợp lệ (luôn có ≥ 1 lớp và ≥ 1 bộ). Dùng chung cho đọc và test. */
function sanitize(raw, clipHas) {
  raw = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const layers = [], lids = new Set();
  for (const o of Array.isArray(raw.layers) ? raw.layers : []) {
    if (layers.length >= MAX_LAYERS) break;
    const l = sanitizeLayer(o, layers.length); if (!l || lids.has(l.id)) continue;
    lids.add(l.id); layers.push(l);
  }
  const want = layers.length ? MIN_LAYERS : DEFAULT_LAYERS;   // không có lớp hợp lệ nào -> dựng lại 4 lớp mặc định
  while (layers.length < want) layers.push(blankLayer(layers.length));
  const decks = [], dids = new Set();
  for (const o of Array.isArray(raw.decks) ? raw.decks : []) {
    if (decks.length >= MAX_DECKS) break;
    const d = sanitizeDeck(o, decks.length, layers.length, clipHas); if (!d || dids.has(d.id)) continue;
    dids.add(d.id); decks.push(d);
  }
  if (!decks.length) decks.push(blankDeck('Bộ 1'));
  const out = {
    v: 1, layers, decks, deck: dids.has(raw.deck) ? raw.deck : decks[0].id,
    ab: normAb(raw.ab), bpm: normBpm(raw.bpm), autoEvery: normAuto(raw.autoEvery), quant: normQuant(raw.quant), maxVideos: normMaxVideos(raw.maxVideos)
  };
  if (isNum(raw.master) && normAlpha(raw.master, 1) < 1) out.master = normAlpha(raw.master, 1);   // U4.6: chỉ ghi khi < 1 (1 = như cũ)
  if (raw.wingMode === 'duplicate' || raw.wingMode === 'split') out.wingMode = raw.wingMode;   // U5.1: chỉ ghi khi khác 'independent'
  { const cf = Comp.normList(raw.compFx); if (cf.length) out.compFx = cf; }   // U9.6: chỉ ghi khi có hiệu ứng (hỏng/thiếu/id không phải nhóm Màu -> bỏ, R4)
  if (raw.emptyMode === 'clear') out.emptyMode = 'clear';   // U4.5: chỉ ghi khi khác mặc định ('keep' = giữ lớp = hành vi cũ, R2)
  return out;
}

/**
 * Hiện trạng từng lớp: { id, index, visible, opacity, blend, zoneId, bus }. `solo`: có ít nhất một lớp solo thì chỉ lớp solo hiện; lớp ẩn không bao giờ hiện.
 * `opacity` = alpha × hệ số bus × Master (U4.6), 0 khi không hiện. Hàm thuần: nhận state đã sanitize.
 */
function effective(state) {
  const anySolo = state.layers.some(l => l.solo && !l.hidden);
  const master = masterOf(state);
  return state.layers.map((l, index) => {
    const visible = !l.hidden && (!anySolo || l.solo);
    const opacity = visible ? round2(l.alpha * busFactor(l.bus, state.ab) * master) : 0;
    return { id: l.id, index, visible, opacity, blend: l.blend, zoneId: l.zoneId, bus: l.bus };
  });
}

/**
 * Giới hạn số video giải mã cùng lúc. `entries` = [{ layerId, isVideo, opacity }] theo thứ tự lớp (dưới -> trên).
 * Lớp opacity 0 (ẩn/solo-khác/alpha 0) KHÔNG tính: được tạm dừng. Còn lại: video chiếm chỗ theo thứ tự lớp tới `max`, video vượt thì bị bỏ (skipped).
 * Hình tĩnh và Template không tính vào trần. -> { play:[layerId], pause:[layerId], skipped:[layerId] }.
 */
function pickWithinLimit(entries, max) {
  const cap = normMaxVideos(max), play = [], pause = [], skipped = [];
  let used = 0;
  for (const e of entries || []) {
    if (!(e.opacity > 0)) { pause.push(e.layerId); continue; }
    if (!e.isVideo) { play.push(e.layerId); continue; }
    if (used < cap) { used++; play.push(e.layerId); } else skipped.push(e.layerId);
  }
  return { play, pause, skipped };
}

/**
 * GĐ18.4 — KẾ HOẠCH VẼ cho cửa sổ TV (hàm thuần): từ trạng thái SMIX + phần đang chạy ra việc mỗi lớp phải làm.
 *   state    = dữ liệu đã sanitize (layers, ab, maxVideos)
 *   running  = [{ layerId, clipId }] (kmix.runningList())
 *   clipOf   = clipId -> clip dùng được cho Bàn LED { id, kind:'video'|'image'|'tpl', url, ... } hoặc null (mất file, chưa phát được)
 *   active   = false khi không ở chế độ SMIX: mọi lớp bị dọn (không giải mã gì), trạng thái giữ ở main
 * Kết quả { active, maxVideos, layers:[{ id, index, state, clip, opacity, blend, zoneId }], skipped:[{layerId,index}], playing }.
 * state: 'play' (đang vẽ) | 'pause' (đã tải nhưng opacity 0 -> tạm dừng, không chiếm chỗ giải mã) | 'skip' (vượt trần video: KHÔNG chạy, có báo) | 'empty' (chưa có clip / clip chưa phát được).
 * Trần video tính theo thứ tự lớp (dưới -> trên): lớp thấp giữ chỗ trước.
 */
function renderPlan(state, running, clipOf, active, transport) {
  const eff = effective(state), run = new Map((running || []).map(r => [r.layerId, r.clipId]));
  const cap = normMaxVideos(state.maxVideos);
  if (active === false) return { active: false, maxVideos: cap, layers: [], skipped: [], playing: 0 };
  const getClip = id => { if (!id) return null; try { return clipOf ? clipOf(id) || null : null; } catch (e) { return null; } };
  // U5.2: nhóm CÁNH GÀ dùng chung MỘT bộ giải mã (nhân đôi / chia). Chỉ khi wingMode khác 'independent' và có ≥ 2 cánh đang có clip; clip nguồn là video hoặc hình
  // (Template/nền động không vẽ lại được -> mỗi cánh tự dựng bản của mình, như nhân đôi). Chế độ độc lập: KHÔNG có đoạn này nên kế hoạch y như cũ (R2).
  const wp = state.wingMode === 'duplicate' || state.wingMode === 'split' ? wingPlan(state, running) : null;
  const wingBy = new Map(); if (wp && wp.shared) wp.wings.forEach(w => wingBy.set(w.layerId, w));
  const gClip = wingBy.size ? getClip(wp.wings[0].clipId) : null;
  const grouped = !!gClip && (gClip.kind === 'video' || gClip.kind === 'image');
  const lead = grouped ? wp.sourceLayerId : null;
  let groupOp = 0; if (grouped) wingBy.forEach((w, id) => { const e = eff.find(x => x.id === id); if (e && e.opacity > groupOp) groupOp = e.opacity; });
  const items = state.layers.map((l, index) => {
    const w = wingBy.get(l.id);
    return { l, index, e: eff[index], clip: w ? gClip : getClip(run.get(l.id)), w: grouped ? w : null };
  });
  // Bộ giải mã dùng chung chỉ tính MỘT video, theo độ mờ lớn nhất của nhóm (ẩn lớp dẫn đầu mà cánh khác còn hiện thì video vẫn chạy); các cánh còn lại không phải video.
  const isVid = k => k.kind === 'video' || k.kind === 'cam';   // U10.5: camera cũng giữ một chỗ trong trần số video (mở thiết bị + giải mã luồng)
  const lim = pickWithinLimit(items.filter(x => x.clip).map(x => {
    if (x.w) return x.l.id === lead ? { layerId: x.l.id, isVideo: isVid(x.clip), opacity: groupOp } : { layerId: x.l.id, isVideo: false, opacity: x.e.opacity };
    return { layerId: x.l.id, isVideo: isVid(x.clip), opacity: x.e.opacity };
  }), cap);
  const pl = new Set(lim.play), pa = new Set(lim.pause), sk = new Set(lim.skipped);
  let playing = 0;
  const layers = items.map(({ l, index, e, clip, w }) => {
    let st = 'empty';
    if (clip) {
      if (w && l.id !== lead) st = sk.has(lead) ? 'skip' : e.opacity > 0 ? 'play' : 'pause';   // cánh theo bộ giải mã của lớp dẫn đầu
      else st = sk.has(l.id) ? 'skip' : pa.has(l.id) ? 'pause' : pl.has(l.id) ? 'play' : 'empty';
    }
    if (st === 'play') playing++;
    // GĐ18.6: lớp gán vùng LED -> clip mang `zoneId` của lớp; bộ vẽ (createMixer.setZones) đặt clip đúng hình chữ nhật của vùng. Vùng lạ/không còn hoặc canvas Tự động = toàn khung (như clip Bàn LED).
    const out = st === 'play' || st === 'pause' ? (e.zoneId ? { ...clip, zoneId: e.zoneId } : clip) : null;
    const row = { id: l.id, index, state: st, clip: out, opacity: e.opacity, blend: e.blend, zoneId: e.zoneId };
    // U5.2: cánh trong nhóm chung giải mã: src = vùng của clip nguồn cánh này vẽ (0..1); lead = lớp giữ bộ giải mã; from = id lớp đó. Cánh không phải lead KHÔNG tự tải clip.
    if (out && w) row.wing = { src: { ...w.src }, lead: l.id === lead, from: lead };
    // U4.4: phát riêng từng lớp. Chỉ thêm trường khi người dùng đã đặt (không đặt = kế hoạch y như cũ): paused = đang tạm dừng; loop = true/false ghi đè cờ lặp của clip.
    const tp = transport && transport[l.id];
    if (tp && out) { if (tp.paused === true) row.paused = true; if (tp.loop === true || tp.loop === false) row.loop = tp.loop; }
    // U4.6: nút A của lớp. Chỉ thêm khi người dùng đã đặt (true = lớp có tiếng, false = lớp câm) — không đặt thì kế hoạch y như cũ và tiếng theo cờ `audio` của clip.
    if (out && typeof l.audio === 'boolean') row.audio = l.audio;
    // U6.2: Mapping riêng của lớp -> bộ vẽ đặt lớp vào hộp x,y,w,h (xoay/4 góc/cắt/bo/viền/vùng nguồn). Chỉ thêm khi có (không có = kế hoạch y như cũ). Lớp có map bỏ qua vùng LED (zoneId).
    if (out && l.map) { const mp = normMap(l.map); if (mp) row.map = mp; }
    // U9.1: chuỗi Video FX của lớp -> bộ vẽ vẽ video qua các lượt shader. Chỉ thêm khi có (không có = kế hoạch y như cũ).
    if (out && l.fx && l.fx.length) { const fx = normFx(l.fx); if (fx.length) row.fx = fx; }
    return row;
  });
  const plan = { active: true, maxVideos: cap, layers, skipped: layers.filter(x => x.state === 'skip').map(x => ({ layerId: x.id, index: x.index })), playing };
  // U9.6: hiệu ứng toàn composition (nhóm Màu). Chỉ thêm khi có (không có = kế hoạch y như cũ, R2); cửa sổ Output dịch thành bộ lọc SVG đặt lên cả nhóm lớp.
  if (Array.isArray(state.compFx) && state.compFx.length) { const cf = Comp.normList(state.compFx); if (cf.length) plan.compFx = cf; }
  return plan;
}

/**
 * U4.1 — THAO TÁC LỚP (hàm thuần, nhận state đã sanitize, sửa tại chỗ và trả { reason, ... }).
 *   resolveMove(len, from, to): to = số thứ tự | 'front' (trên cùng, vẽ đè lên tất cả) | 'back' (dưới cùng) | 'up' | 'down' (một bước) -> số thứ tự đích đã kẹp, hoặc null nếu không hiểu.
 *   duplicateLayerIn(state, id, newId): chèn bản sao NGAY TRÊN lớp gốc, sao cả ô của lớp ở MỌI bộ (lớp phía trên dồn lên một số), tên "<tên> 2" (cắt cho vừa 16 ký tự, không trùng),
 *     bản sao KHÔNG bị khoá và không chạy sẵn. Tối đa 8 lớp ('MAX').
 * Lớp KHOÁ ('locked'): không đổi tên/alpha/blend/vùng/…, không xoá, không đổi chỗ, không gán/dọn ô — mọi thao tác đó trả reason 'LOCKED' và KHÔNG đổi gì.
 * Chỉ công tắc `locked` (mở khoá) và việc CHẠY ô (phát) là được phép. Lớp khác vẫn đổi chỗ được quanh lớp khoá (số thứ tự lớp khoá có thể đổi, ô đi theo).
 */
function resolveMove(len, from, to) {
  if (to === 'front') return len - 1;
  if (to === 'back') return 0;
  if (to === 'up') return Math.min(len - 1, from + 1);
  if (to === 'down') return Math.max(0, from - 1);
  if (!isNum(to)) return null;
  return Math.min(len - 1, Math.max(0, Math.round(Number(to))));
}
function layerCopyName(name, layers) {
  const used = new Set(layers.map(l => l.name));
  for (let n = 2; n < 100; n++) {
    const suffix = ' ' + n, nm = clean(String(name).slice(0, Math.max(1, NAME_MAX - suffix.length)), NAME_MAX) + suffix;
    if (!used.has(nm)) return nm;
  }
  return clean(name, NAME_MAX);
}
function duplicateLayerIn(state, id, newId) {
  const i = state.layers.findIndex(l => l.id === String(id)); if (i < 0) return { reason: 'NOTFOUND' };
  if (state.layers.length >= MAX_LAYERS) return { reason: 'MAX' };
  const src = state.layers[i];
  const copy = { ...src, id: newId || newLayerId(), name: layerCopyName(src.name, state.layers), locked: false };
  if (src.auto) copy.auto = { ...src.auto };   // U4.7: bản sao mang theo Autopilot (không dùng chung đối tượng)
  if (src.map) copy.map = normMap(src.map);   // U6.2: bản sao mang theo Mapping (bản riêng, không dùng chung đối tượng)
  if (src.fx) copy.fx = normFx(src.fx);   // U9.1: bản sao mang theo Video FX (bản riêng)
  state.layers.splice(i + 1, 0, copy);
  for (const d of state.decks) {
    const moved = remapCells(d.cells, k => (k > i ? k + 1 : k));   // lớp phía trên dồn lên một số, chừa chỗ i+1
    for (const k of Object.keys(d.cells)) { const m = CELL_KEY.exec(k); if (m && +m[1] === i) moved[(i + 1) + ':' + m[2]] = d.cells[k]; }
    d.cells = moved;
  }
  return { reason: null, layer: { ...copy }, index: i + 1 };
}

/**
 * U5.1 — CHẾ ĐỘ CÁNH GÀ (hàm thuần). Các lớp có role 'wing' (theo thứ tự trong danh sách lớp, dưới -> trên) là các «cánh»; mỗi cánh nhận { clipId, src }:
 *   src = vùng của clip nguồn được vẽ, toạ độ 0..1 { x, y, w, h } (1 = cả chiều rộng/cao clip).
 *   'independent' (mặc định, = hành vi cũ): mỗi cánh một clip riêng đang chạy trên lớp của nó, src = cả clip.
 *   'duplicate'  : MỘT clip chạy trên mọi cánh (nhân đôi), src = cả clip ở từng cánh.
 *   'split'      : MỘT clip chia đều theo chiều ngang cho N cánh (cánh 1 nhận 1/N đầu, …); mọi cánh dùng chung một bộ giải mã. N = số cánh gồm cả cánh đang ẩn
 *                  (ẩn một cánh không làm lát cắt của cánh khác xê dịch).
 * Clip nguồn của duplicate/split = clip đang chạy trên cánh ĐẦU TIÊN (theo thứ tự lớp) có clip; `sourceLayerId` cho biết lớp đó (thanh phát của cả nhóm đi theo lớp này).
 * `running` = [{ layerId, clipId }] (kmix.runningList()). Không có cánh nào hoặc chưa chạy gì thì trả cánh rỗng (clipId null). Hàm KHÔNG đổi state và KHÔNG tự phát gì.
 * -> { mode, count, wings:[{ layerId, index, order, clipId, src }], sourceLayerId, shared, decoders, mainIds }
 *    shared = nhiều cánh dùng chung MỘT bộ giải mã (duplicate/split có ≥ 2 cánh và có clip); decoders = số bộ giải mã cần cho nhóm cánh (tính vào trần video ở U5.2).
 */
const FULL_SRC = Object.freeze({ x: 0, y: 0, w: 1, h: 1 });
function wingPlan(state, running) {
  const layers = state && Array.isArray(state.layers) ? state.layers : [];
  const mode = state && (state.wingMode === 'duplicate' || state.wingMode === 'split') ? state.wingMode : 'independent';
  const run = new Map((running || []).filter(r => r && typeof r.layerId === 'string' && typeof r.clipId === 'string').map(r => [r.layerId, r.clipId]));
  const wl = []; layers.forEach((l, index) => { if (l.role === 'wing') wl.push({ l, index }); });
  const mainIds = layers.filter(l => l.role === 'main').map(l => l.id);
  const n = wl.length;
  const lead = wl.find(w => run.get(w.l.id));
  const srcClip = lead ? run.get(lead.l.id) : null;
  const wings = wl.map(({ l, index }, order) => {
    let clipId = null, src = { ...FULL_SRC };
    if (mode === 'independent') clipId = run.get(l.id) || null;
    else {
      clipId = srcClip;
      if (mode === 'split' && n > 0) src = { x: round6(order / n), y: 0, w: round6(1 / n), h: 1 };
    }
    return { layerId: l.id, index, order, clipId, src };
  });
  const withClip = wings.filter(w => w.clipId).length;
  const shared = mode !== 'independent' && n >= 2 && !!srcClip;
  const decoders = mode === 'independent' ? withClip : srcClip ? 1 : 0;
  return { mode, count: n, wings, sourceLayerId: mode === 'independent' ? null : lead ? lead.l.id : null, shared, decoders, mainIds };
}
const round6 = x => Math.round(x * 1e6) / 1e6;

/**
 * U4.4 — LỆNH PHÁT RIÊNG TỪNG LỚP + BÁO NGƯỢC (hàm thuần).
 *   normTransportCmd(layerId, op, arg) -> { reason, cmd:{ layerId, op:'restart'|'seek', t } }   (seek: t = giây, kẹp 0..86400; restart: t = 0)
 *   filterTransportReport(raw, layerIds) -> [{ id, t, d, state, clip? }]  nhận số liệu từ cửa sổ Output: chỉ lớp có thật, tối đa 16 mục, số lạ -> 0,
 *     state ∈ play | pause | ended | loading | static (hình tĩnh/Template/nền động: không có giờ).
 */
function normTransportCmd(layerId, op, arg) {
  if (typeof layerId !== 'string' || !LAYER_ID_OK.test(layerId)) return { reason: 'NOTFOUND' };
  if (!TP_OPS.includes(op)) return { reason: 'INVALID' };
  if (op === 'restart') return { reason: null, cmd: { layerId, op, t: 0 } };
  if (!isNum(arg)) return { reason: 'INVALID' };
  return { reason: null, cmd: { layerId, op, t: Math.round(Math.min(SEEK_MAX, Math.max(0, Number(arg))) * 100) / 100 } };
}
const TP_STATES = Object.freeze(['play', 'pause', 'ended', 'loading', 'static']);
function filterTransportReport(raw, layerIds) {
  const ok = new Set(layerIds || []), out = [], seen = new Set();
  if (!Array.isArray(raw)) return out;
  for (const r of raw) {
    if (out.length >= 16) break;
    if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !ok.has(r.id) || seen.has(r.id)) continue;
    seen.add(r.id);
    const num = v => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(Math.min(SEEK_MAX, v) * 100) / 100 : 0);
    const row = { id: r.id, t: num(r.t), d: num(r.d), state: TP_STATES.includes(r.state) ? r.state : 'static' };
    if (typeof r.clip === 'string' && CLIP_ID_OK.test(r.clip)) row.clip = r.clip;   // U4.5: clip đang hiện ở lớp (để main không xoá nhầm clip mới vì báo cáo cũ)
    out.push(row);
  }
  return out;
}

class Kmix {
  /**
   * @param store  đối tượng có get(k, d) / set(k, v)
   * @param opts   { clipHas(id) => bool } (tuỳ chọn): chưa nối thì coi mọi clip là còn
   */
  constructor(store, opts) {
    this.store = store;
    this.clipHas = opts && typeof opts.clipHas === 'function' ? opts.clipHas : null;
    this.companionsOf = opts && typeof opts.companionsOf === 'function' ? opts.companionsOf : null;   // U10.4b: id clip -> [{layer,clipId}] (chưa nối thì không có clip kèm)
    this.rng = opts && typeof opts.rng === 'function' ? opts.rng : Math.random;   // U4.7: nguồn ngẫu nhiên (test truyền bản giả)
    this.running = {};   // layerId -> { clipId, col }   (chỉ trong bộ nhớ)
    this.tp = {};        // U4.4: layerId -> { paused:bool, loop:null|bool }  (chỉ trong bộ nhớ; chạy clip mới/dừng lớp thì xoá)
    this.curCol = -1;    // cột vừa chạy gần nhất (-1 = chưa có)
    this.bypass = false;   // S9.5b: tắt hình ra của cả composition (chỉ trong bộ nhớ: mở lại app là hiện bình thường)
  }

  _has(id) { try { return this.clipHas ? !!this.clipHas(id) : true; } catch (e) { return false; } }
  _load() {
    const raw = this.store.get(KEY, null);
    const s = sanitize(raw, id => this._has(id));
    if (!raw) this._save(s);   // id lớp/bộ sinh ngẫu nhiên nên phải lưu ngay, không thì mỗi lần đọc ra một id khác
    return s;
  }
  _save(s) { this.store.set(KEY, s); }

  /** Dữ liệu đã lưu (bản sao an toàn để gửi cho giao diện). */
  get() { return JSON.parse(JSON.stringify(this._load())); }
  /** Dữ liệu + hiện trạng từng lớp + phần đang chạy: một gói cho cửa sổ SMIX và cửa sổ TV. */
  view() {
    const s = this._load();
    const running = this.runningList();   // (gọi trước: dọn ô chạy dở thì trạng thái phát cũng dọn)
    const out = { ...JSON.parse(JSON.stringify(s)), eff: effective(s), running, curCol: this.curCol, transport: JSON.parse(JSON.stringify(this.tp)), bypass: this.bypass };
    // U5.3: tóm tắt nhóm cánh gà cho giao diện (CHỈ khi có lớp cánh gà — dự án cũ không đổi, R2). grouped = nhiều cánh dùng chung MỘT thanh phát (nhân đôi/chia, ≥ 2 cánh).
    if (s.layers.some(l => l.role === 'wing')) { const p = wingPlan(s, running); out.wing = { mode: p.mode, count: p.count, ids: p.wings.map(w => w.layerId), sourceLayerId: p.sourceLayerId, grouped: p.mode !== 'independent' && p.count >= 2 }; }
    return out;
  }
  effective() { return effective(this._load()); }
  /** GĐ18.4: kế hoạch vẽ cho cửa sổ TV. clipOf(clipId) -> clip Bàn LED hoặc null; active=false khi rời chế độ SMIX. */
  plan(clipOf, active) {
    const plan = renderPlan(this._load(), this.runningList(), clipOf, active, this.tp);
    if (this.bypass) for (const row of plan.layers) { row.opacity = 0; if (row.clip) row.audio = false; }   // S9.5b: clip vẫn chạy bên dưới, chỉ ẩn hình và câm tiếng
    return plan;
  }
  /** S9.5b: bật / tắt Bypass composition. Không đụng ô, lớp, Master hay phần đang chạy. */
  setBypass(on) {
    if (typeof on !== 'boolean') return { reason: 'INVALID' };
    this.bypass = on;
    return { reason: null, bypass: on };
  }

  // ------------------------------------------------------------ lớp
  _layer(s, id) { const i = s.layers.findIndex(l => l.id === String(id)); return i < 0 ? null : { i, l: s.layers[i] }; }

  /** Sửa một lớp: name, zoneId ('' = toàn khung), alpha (0..1), blend, hidden, solo, bus, audio (U4.6: true/false = ép có/không tiếng), map (U6.2: Mapping, null = bỏ), fx (U9.1: chuỗi Video FX, null/[] = bỏ). Một giá trị sai -> INVALID và KHÔNG đổi gì. */
  layerSet(id, patch) {
    const s = this._load(), f = this._layer(s, id); if (!f) return { reason: 'NOTFOUND' };
    const p = patch && typeof patch === 'object' ? patch : {}, out = { ...f.l };
    if ('locked' in p && typeof p.locked !== 'boolean') return { reason: 'INVALID' };
    if (f.l.locked && Object.keys(p).some(k => k !== 'locked')) return { reason: 'LOCKED' };   // lớp khoá: chỉ được mở khoá
    if ('locked' in p) out.locked = p.locked;
    if ('name' in p) { const n = clean(p.name, NAME_MAX); if (!n) return { reason: 'INVALID' }; out.name = n; }
    if ('zoneId' in p) { if (p.zoneId === '' || p.zoneId == null) out.zoneId = ''; else if (zoneOk(p.zoneId)) out.zoneId = p.zoneId; else return { reason: 'INVALID' }; }
    if ('alpha' in p) { if (!isNum(p.alpha)) return { reason: 'INVALID' }; out.alpha = normAlpha(p.alpha, 1); }
    if ('blend' in p) { if (!BLENDS.includes(p.blend)) return { reason: 'INVALID' }; out.blend = p.blend; }
    if ('hidden' in p) { if (typeof p.hidden !== 'boolean') return { reason: 'INVALID' }; out.hidden = p.hidden; }
    if ('solo' in p) { if (typeof p.solo !== 'boolean') return { reason: 'INVALID' }; out.solo = p.solo; }
    if ('bus' in p) { if (!BUSES.includes(p.bus)) return { reason: 'INVALID' }; out.bus = p.bus; }
    if ('audio' in p) { if (typeof p.audio !== 'boolean') return { reason: 'INVALID' }; out.audio = p.audio; }   // U4.6: nút A
    if ('map' in p) {   // U6.2: null = bỏ Mapping; object -> chuẩn hoá (hỏng -> INVALID, không đổi gì)
      if (p.map === null) delete out.map; else { const mp = normMap(p.map); if (!mp) return { reason: 'INVALID' }; out.map = mp; }
    }
    if ('fx' in p) {   // U9.1: null | [] = bỏ hết hiệu ứng; mảng -> chuẩn hoá (quá 4 mục thì lấy 4 đầu; mục hỏng bị bỏ). Không phải mảng -> INVALID, không đổi gì
      if (p.fx === null) delete out.fx; else if (!Array.isArray(p.fx)) return { reason: 'INVALID' }; else { const fx = normFx(p.fx); if (fx.length) out.fx = fx; else delete out.fx; }
    }
    if ('role' in p) {   // U5.1: 'normal' | 'main' | 'wing' ('normal' = gỡ khoá khỏi dữ liệu)
      if (!ROLES.includes(p.role)) return { reason: 'INVALID' };
      if (p.role === 'normal') delete out.role; else out.role = p.role;
    }
    if ('auto' in p) {   // U4.7: null | 'off' = tắt; { dir?, every? } = bật/đổi (thiếu trường thì giữ giá trị đang có; thiếu dir mà chưa bật -> INVALID)
      const a = p.auto;
      if (a === null || a === 'off') delete out.auto;
      else {
        if (!a || typeof a !== 'object' || Array.isArray(a)) return { reason: 'INVALID' };
        const dir = 'dir' in a ? a.dir : f.l.auto && f.l.auto.dir, ev = 'every' in a ? a.every : f.l.auto ? f.l.auto.every : 0;
        if (!AUTO_DIRS.includes(dir) || !isNum(ev) || !AUTO_BEATS.includes(Number(ev))) return { reason: 'INVALID' };
        out.auto = { dir, every: Number(ev) };
      }
    }
    s.layers[f.i] = out; this._save(s);
    return { reason: null, layer: { ...out }, index: f.i };
  }
  layerAdd() {
    const s = this._load(); if (s.layers.length >= MAX_LAYERS) return { reason: 'MAX' };
    const used = new Set(s.layers.map(l => l.name)); let n = s.layers.length + 1; while (used.has('Lớp ' + n) && n < 99) n++;
    const l = blankLayer(n - 1); s.layers.push(l); this._save(s);
    return { reason: null, layer: { ...l }, index: s.layers.length - 1 };
  }
  /** Xoá một lớp (còn tối thiểu 1). Ô của các lớp phía trên dồn xuống một số thứ tự; phần đang chạy của lớp bị xoá cũng bỏ. */
  layerRemove(id) {
    const s = this._load(), f = this._layer(s, id); if (!f) return { reason: 'NOTFOUND' };
    if (f.l.locked) return { reason: 'LOCKED' };
    if (s.layers.length <= MIN_LAYERS) return { reason: 'MIN' };
    s.layers.splice(f.i, 1);
    for (const d of s.decks) d.cells = remapCells(d.cells, i => (i === f.i ? -1 : i > f.i ? i - 1 : i));
    delete this.running[String(id)]; delete this.tp[String(id)]; this._save(s);
    return { reason: null };
  }
  /** Đổi vị trí lớp (to = số thứ tự mới, 0 = dưới cùng; hoặc 'front' | 'back' | 'up' | 'down'). Ô đi theo lớp. Lớp khoá -> LOCKED. */
  layerMove(id, to) {
    const s = this._load(), f = this._layer(s, id); if (!f) return { reason: 'NOTFOUND' };
    const from = f.i, t = resolveMove(s.layers.length, from, to); if (t == null) return { reason: 'INVALID' };
    if (f.l.locked) return { reason: 'LOCKED' };
    if (t === from) return { reason: null, index: from };
    const order = s.layers.map((_, i) => i); order.splice(from, 1); order.splice(t, 0, from);   // order[mới] = cũ
    const toNew = new Map(order.map((old, nw) => [old, nw]));
    s.layers = order.map(old => s.layers[old]);
    for (const d of s.decks) d.cells = remapCells(d.cells, i => toNew.get(i));
    this._save(s);
    return { reason: null, index: t };
  }
  layerRename(id, name) { return this.layerSet(id, { name }); }
  layerLock(id, on) { return this.layerSet(id, { locked: on }); }
  /** U4.1: nhân bản lớp (cả clip ở các ô của lớp, mọi bộ) ngay trên lớp gốc. Tối đa 8 lớp. */
  layerDuplicate(id) {
    const s = this._load(), r = duplicateLayerIn(s, id); if (r.reason) return r;
    this._save(s); return r;
  }

  // ------------------------------------------------------------ bộ (deck) + cột + ô
  _deck(s, id) { return s.decks.find(d => d.id === String(id == null ? s.deck : id)) || null; }
  deckAdd(name) {
    const s = this._load(); if (s.decks.length >= MAX_DECKS) return { reason: 'MAX' };
    const d = blankDeck(name, null); if (!clean(name, DECK_NAME_MAX)) d.name = 'Bộ ' + (s.decks.length + 1);
    s.decks.push(d); s.deck = d.id; this._save(s);
    return { reason: null, deck: JSON.parse(JSON.stringify(d)) };
  }
  deckRename(id, name) {
    const s = this._load(), d = this._deck(s, id); if (!d) return { reason: 'NOTFOUND' };
    const n = clean(name, DECK_NAME_MAX); if (!n) return { reason: 'INVALID' };
    d.name = n; this._save(s); return { reason: null, name: n };
  }
  deckUse(id) { const s = this._load(), d = s.decks.find(x => x.id === String(id)); if (!d) return { reason: 'NOTFOUND' }; s.deck = d.id; this._save(s); return { reason: null }; }
  deckRemove(id) {
    const s = this._load(), i = s.decks.findIndex(d => d.id === String(id)); if (i < 0) return { reason: 'NOTFOUND' };
    if (s.decks.length <= 1) return { reason: 'MIN' };
    s.decks.splice(i, 1); if (s.deck === String(id)) s.deck = s.decks[Math.max(0, i - 1)].id; this._save(s); return { reason: null };
  }
  /** U4.3: thêm một cột vào cuối bộ (trần MAX_COLS = 16). Cột mới trống, không đổi chỉ số cột cũ -> ô/lệnh chờ nhịp vẫn đúng. */
  colAdd(deckId) {
    const s = this._load(), d = this._deck(s, deckId); if (!d) return { reason: 'NOTFOUND' };
    if (d.cols.length >= MAX_COLS) return { reason: 'MAX' };
    d.cols.push({ name: 'Cột ' + (d.cols.length + 1) }); this._save(s);
    return { reason: null, col: d.cols.length - 1, count: d.cols.length };
  }
  colRename(deckId, c, name) {
    const s = this._load(), d = this._deck(s, deckId); if (!d) return { reason: 'NOTFOUND' };
    if (!Number.isInteger(c) || c < 0 || c >= d.cols.length) return { reason: 'RANGE' };
    const n = clean(name, NAME_MAX); if (!n) return { reason: 'INVALID' };
    d.cols[c].name = n; this._save(s); return { reason: null, name: n };
  }
  /** Gán clip vào ô (L, C) của bộ. clipId rỗng/null = dọn ô. Clip phải còn trong lưới (nếu main nối clipHas). */
  cellSet(deckId, L, C, clipId) {
    const s = this._load(), d = this._deck(s, deckId); if (!d) return { reason: 'NOTFOUND' };
    if (!Number.isInteger(L) || !Number.isInteger(C) || L < 0 || L >= s.layers.length || C < 0 || C >= d.cols.length) return { reason: 'RANGE' };
    if (s.layers[L].locked) return { reason: 'LOCKED' };
    const key = L + ':' + C;
    if (clipId == null || clipId === '') { delete d.cells[key]; this._save(s); return { reason: null, clipId: null }; }
    if (typeof clipId !== 'string' || !CLIP_ID_OK.test(clipId)) return { reason: 'INVALID' };
    if (!this._has(clipId)) return { reason: 'NOCLIP' };
    d.cells[key] = clipId; this._save(s);
    return { reason: null, clipId };
  }
  /**
   * U10.2c-3b: kiểm trước khi kéo mục thư viện vào ô (L, C) — để KHÔNG tạo clip trong lưới khi ô không nhận được.
   * Trả { reason, room }: reason = null | NOTFOUND (không có bộ) | RANGE (ô ngoài ma trận) | LOCKED (lớp khoá). room = số mục tối đa nhận được = ô C (thay clip cũ) + các ô TRỐNG khác của cùng lớp.
   */
  cellCheck(deckId, L, C) {
    const s = this._load(), d = this._deck(s, deckId); if (!d) return { reason: 'NOTFOUND' };
    if (!Number.isInteger(L) || !Number.isInteger(C) || L < 0 || L >= s.layers.length || C < 0 || C >= d.cols.length) return { reason: 'RANGE' };
    if (s.layers[L].locked) return { reason: 'LOCKED' };
    let room = 1; for (let c = 0; c < d.cols.length; c++) if (c !== C && !d.cells[L + ':' + c]) room++;
    return { reason: null, room };
  }
  /**
   * U10.2c-3b: gán NHIỀU clip vào lớp L bắt đầu từ ô (L, C): clip đầu vào đúng ô C (thay clip cũ nếu có), các clip sau vào các ô TRỐNG kế tiếp của CÙNG lớp (vòng lại cột đầu).
   * Hết ô trống -> bỏ phần còn lại (full). Clip không còn trong lưới -> bỏ (skipped). Lớp khoá -> LOCKED, không đổi gì. Ghi MỘT lần.
   * Trả { reason, placed:[{ c, clipId }], full, skipped }.
   */
  cellsFill(deckId, L, C, clipIds) {
    const s = this._load(), d = this._deck(s, deckId); if (!d) return { reason: 'NOTFOUND', placed: [], full: 0, skipped: 0 };
    if (!Number.isInteger(L) || !Number.isInteger(C) || L < 0 || L >= s.layers.length || C < 0 || C >= d.cols.length) return { reason: 'RANGE', placed: [], full: 0, skipped: 0 };
    if (s.layers[L].locked) return { reason: 'LOCKED', placed: [], full: 0, skipped: 0 };
    const n = d.cols.length, placed = []; let full = 0, skipped = 0, first = true;
    (Array.isArray(clipIds) ? clipIds : []).slice(0, n).forEach(id => {
      if (typeof id !== 'string' || !CLIP_ID_OK.test(id) || !this._has(id)) { skipped++; return; }   // clip hợp lệ ĐẦU TIÊN mới vào đúng ô C
      let c = first ? C : -1;
      if (!first) for (let step = 1; step < n; step++) { const j = (C + step) % n; if (!d.cells[L + ':' + j]) { c = j; break; } }
      if (c < 0) { full++; return; }
      first = false; d.cells[L + ':' + c] = id; placed.push({ c, clipId: id });
    });
    if (placed.length) this._save(s);
    return { reason: null, placed, full, skipped };
  }
  cellOf(deckId, L, C) { const d = this._deck(this._load(), deckId); return d && d.cells[L + ':' + C] || null; }
  /** Các ô có clip trong cột C: [{ layerId, index, clipId }] theo thứ tự lớp (dưới -> trên). */
  colCells(deckId, C) {
    const s = this._load(), d = this._deck(s, deckId); if (!d) return [];
    const out = []; s.layers.forEach((l, i) => { const id = d.cells[i + ':' + C]; if (id) out.push({ layerId: l.id, index: i, clipId: id }); });
    return out;
  }
  /** Cột có ít nhất một ô có clip (để tự chuyển cột bỏ qua cột trống). */
  usedCols(deckId) {
    const s = this._load(), d = this._deck(s, deckId); if (!d) return [];
    const used = new Set(Object.keys(d.cells).map(k => +k.split(':')[1]));
    return d.cols.map((_, i) => i).filter(i => used.has(i));
  }

  // ------------------------------------------------------------ đặt số chung
  setAb(v) { const s = this._load(); if (!isNum(v)) return { reason: 'INVALID' }; s.ab = normAb(v); this._save(s); return { reason: null, ab: s.ab }; }
  setBpm(v) { const s = this._load(); if (!isNum(v)) return { reason: 'INVALID' }; s.bpm = normBpm(v); this._save(s); return { reason: null, bpm: s.bpm }; }
  setAutoEvery(v) { const s = this._load(); if (!isNum(v) || !AUTO_EVERY.includes(Number(v))) return { reason: 'INVALID' }; s.autoEvery = Number(v); this._save(s); return { reason: null, autoEvery: s.autoEvery }; }
  setQuant(v) { const s = this._load(); if (!QUANTS.includes(v)) return { reason: 'INVALID' }; s.quant = v; this._save(s); return { reason: null, quant: v }; }
  /** U4.5: 'keep' (giữ lớp: clip chạy hết thì lớp giữ khung cuối — như cũ) | 'clear' (xoá lớp: clip một-lần chạy hết thì lớp tự dừng). Giá trị lạ -> INVALID, không đổi gì. */
  setEmptyMode(v) {
    if (v !== 'keep' && v !== 'clear') return { reason: 'INVALID' };
    const s = this._load(); if (v === 'clear') s.emptyMode = 'clear'; else delete s.emptyMode; this._save(s);
    return { reason: null, emptyMode: v };
  }
  /**
   * U4.5: nhận số liệu giờ phát đã lọc (filterTransportReport). Chế độ 'clear': lớp đang chạy, KHÔNG tạm dừng, báo 'ended' ĐÚNG clip đang chạy
   * (row.clip khớp; thiếu clip -> bỏ qua, tránh xoá nhầm clip mới vì báo cáo cũ) thì dừng lớp. Trả danh sách id lớp đã dừng. Chế độ 'keep' -> luôn [].
   */
  endedLayers(rows) {
    const s = this._load(); if (s.emptyMode !== 'clear' || !Array.isArray(rows)) return [];
    this.runningList(); const out = [];
    for (const r of rows) {
      if (!r || r.state !== 'ended' || typeof r.clip !== 'string') continue;
      const run = this.running[r.id]; if (!run || run.clipId !== r.clip) continue;
      const tp = this.tp[r.id]; if (tp && tp.paused) continue;
      this.stopLayer(r.id); out.push(r.id);
    }
    return out;
  }
  /** U4.6: Master opacity (0..1) nhân vào độ mờ của MỌI lớp (như núm fader tổng). 1 = như cũ (khoá `master` bị gỡ khỏi dữ liệu). Số lạ -> INVALID, không đổi gì. */
  setMaster(v) {
    if (!isNum(v)) return { reason: 'INVALID' };
    const s = this._load(), m = normAlpha(v, 1); if (m < 1) s.master = m; else delete s.master; this._save(s);
    return { reason: null, master: m };
  }
  /** U9.6: hiệu ứng toàn composition (chỉ nhóm Màu, ≤ 8). Nhận mảng `[{id,on?,p?}]` (đã/ chưa chuẩn hoá); null hoặc [] = bỏ hết (khoá `compFx` bị gỡ khỏi dữ liệu). Không phải mảng -> INVALID, không đổi gì.
   *  Khác lớp: không có chuyện «lớp khoá» (đây là cài đặt chung của composition). Mục thừa/không thuộc nhóm Màu bị bỏ khi chuẩn hoá và báo qua `dropped`. */
  setCompFx(list) {
    if (list !== null && !Array.isArray(list)) return { reason: 'INVALID' };
    const s = this._load(), cf = Comp.normList(list || []), dropped = Array.isArray(list) ? list.length - cf.length : 0;
    if (cf.length) s.compFx = cf; else delete s.compFx;
    this._save(s);
    return { reason: null, compFx: cf, dropped };
  }
  /** U5.1: chế độ cánh gà. 'independent' (mặc định, như cũ) | 'duplicate' (nhân đôi) | 'split' (chia/trải dài). Chỉ đổi con số này: KHÔNG đụng ô, Mapping, lớp, phần đang chạy và KHÔNG tự phát. Giá trị lạ -> INVALID, không đổi gì. */
  setWingMode(v) {
    if (!WING_MODES.includes(v)) return { reason: 'INVALID' };
    const s = this._load(); if (v === 'independent') delete s.wingMode; else s.wingMode = v; this._save(s);
    return { reason: null, wingMode: v };
  }
  /** U5.1: kế hoạch cánh gà hiện tại (xem wingPlan). */
  wingPlan() { return wingPlan(this._load(), this.runningList()); }
  setMaxVideos(v) { const s = this._load(); if (!isNum(v)) return { reason: 'INVALID' }; s.maxVideos = normMaxVideos(v); this._save(s); return { reason: null, maxVideos: s.maxVideos }; }

  // ------------------------------------------------------------ đang chạy (chỉ trong bộ nhớ)
  /** GĐ18.7: kiểm ô (L, C) có chạy được không mà KHÔNG chạy (để xếp hàng chờ nhịp vẫn báo lỗi ngay). Cùng mã lý do với runCell: NOTFOUND | RANGE | EMPTY. */
  checkCell(L, C, deckId) {
    const s = this._load(), d = this._deck(s, deckId); if (!d) return { reason: 'NOTFOUND' };
    if (!Number.isInteger(L) || !Number.isInteger(C) || L < 0 || L >= s.layers.length || C < 0 || C >= d.cols.length) return { reason: 'RANGE' };
    const id = d.cells[L + ':' + C]; if (!id) return { reason: 'EMPTY' };
    return { reason: null, layerId: s.layers[L].id, index: L, clipId: id, deckId: d.id };
  }
  /** GĐ18.7: như checkCell cho cả cột C (EMPTY khi cột không có clip nào). */
  checkCol(C, deckId) {
    const s = this._load(), d = this._deck(s, deckId); if (!d) return { reason: 'NOTFOUND' };
    if (!Number.isInteger(C) || C < 0 || C >= d.cols.length) return { reason: 'RANGE' };
    const cells = this.colCells(d.id, C); if (!cells.length) return { reason: 'EMPTY' };
    return { reason: null, col: C, cells, deckId: d.id };
  }
  /** Chạy ô (L, C) của bộ đang dùng (hoặc deckId): clip đó lên lớp L. Ô trống -> EMPTY (lớp đang chạy gì cứ giữ nguyên). */
  runCell(L, C, deckId) {
    const k = this.checkCell(L, C, deckId); if (k.reason) return k;
    this.running[k.layerId] = { clipId: k.clipId, col: C }; delete this.tp[k.layerId];   // clip mới: chạy từ đầu, theo cờ lặp của clip
    const out = { reason: null, layerId: k.layerId, index: L, clipId: k.clipId };
    const cp = this._runCompanions(k.clipId, L, new Set());   // U10.4b: clip kèm chạy trên lớp khác
    if (cp) out.companions = cp;
    return out;
  }
  /**
   * U10.4b: chạy các clip kèm của `startId` (đang đặt ở lớp số `startL`). `busy` = tập số lớp đã có clip chính (chạy cả cột): các lớp đó KHÔNG bị ghi đè.
   * Mỗi clip kèm chạy từ đầu trên lớp của nó (như bấm ô); clip kèm không còn trong lưới / lớp không tồn tại thì bỏ qua và báo.
   * Trả { ran:[{index,layerId,clipId,from}], skipped:[{layer,clipId,from,why}] } hoặc null khi không có gì để chạy/bỏ.
   * Không bao giờ ném lỗi, không chạy vô hạn (expand có tập đã đi qua). Lớp khoá vẫn bị chạy kèm (như chạy ô).
   */
  _runCompanions(startId, startL, busy) {
    if (!this.companionsOf) return null;
    let plan;
    try { plan = COMP.expand(startId, startL, id => { try { return this.companionsOf(id) || []; } catch (e) { return []; } }); } catch (e) { return null; }
    if (!plan.plays.length && !plan.skipped.length) return null;
    const s = this._load(), ran = [], skipped = plan.skipped.map(x => ({ layer: x.layer, clipId: x.clipId, from: x.from, why: x.why }));
    for (const m of plan.plays) {
      const l = s.layers[m.layer];
      if (!l) { skipped.push({ layer: m.layer, clipId: m.clipId, from: m.from, why: 'NOLAYER' }); continue; }
      if (busy && busy.has(m.layer)) { skipped.push({ layer: m.layer, clipId: m.clipId, from: m.from, why: 'LAYERTAKEN' }); continue; }
      if (!this._has(m.clipId)) { skipped.push({ layer: m.layer, clipId: m.clipId, from: m.from, why: 'MISSING' }); continue; }
      this.running[l.id] = { clipId: m.clipId, col: null }; delete this.tp[l.id];   // col: null = chạy kèm, không thuộc cột nào
      ran.push({ index: m.layer, layerId: l.id, clipId: m.clipId, from: m.from });
    }
    return ran.length || skipped.length ? { ran, skipped } : null;
  }
  /** Chạy cả cột C: mọi ô có clip lên lớp của nó; ô trống thì lớp đó GIỮ NGUYÊN cái đang chạy. Cột không có clip nào -> EMPTY. */
  runCol(C, deckId) {
    const k = this.checkCol(C, deckId); if (k.reason) return k;
    for (const c of k.cells) { this.running[c.layerId] = { clipId: c.clipId, col: C }; delete this.tp[c.layerId]; }
    this.curCol = C;
    // U10.4b: clip kèm của từng ô trong cột — lớp đã có clip chính của cột thì KHÔNG bị ghi đè; hai ô kèm cùng một lớp thì giữ cái đến trước
    const busy = new Set(k.cells.map(c => c.index)), ran = [], skipped = [];
    for (const c of k.cells) {
      const cp = this._runCompanions(c.clipId, c.index, busy); if (!cp) continue;
      for (const r of cp.ran) { ran.push(r); busy.add(r.index); }
      skipped.push(...cp.skipped);
    }
    const out = { reason: null, col: C, cells: k.cells };
    if (ran.length || skipped.length) out.companions = { ran, skipped };
    return out;
  }
  /** Cột kế tiếp có clip (quay vòng) rồi chạy nó: dùng cho \"Tự chuyển cột mỗi N nhịp\". Không có cột nào có clip -> EMPTY. */
  nextCol(deckId) {
    const s = this._load(), d = this._deck(s, deckId); if (!d) return { reason: 'NOTFOUND' };
    const used = this.usedCols(d.id); if (!used.length) return { reason: 'EMPTY' };
    const next = used.find(c => c > this.curCol); return this.runCol(next == null ? used[0] : next, d.id);
  }
  stopLayer(id) { const k = String(id); if (!this.running[k]) return { reason: 'NOTFOUND' }; delete this.running[k]; delete this.tp[k]; return { reason: null }; }
  stopAll() { const n = Object.keys(this.running).length; this.running = {}; this.tp = {}; this.curCol = -1; return { reason: null, stopped: n }; }
  /** [{ layerId, index, clipId, col }] theo thứ tự lớp; dọn ô chạy dở của lớp đã xoá hoặc clip đã mất. */
  runningList() {
    const s = this._load(), out = [];
    s.layers.forEach((l, index) => {
      const r = this.running[l.id]; if (!r) return;
      if (!this._has(r.clipId)) { delete this.running[l.id]; delete this.tp[l.id]; return; }
      out.push({ layerId: l.id, index, clipId: r.clipId, col: r.col });
    });
    for (const k of Object.keys(this.running)) if (!s.layers.some(l => l.id === k)) { delete this.running[k]; delete this.tp[k]; }
    for (const k of Object.keys(this.tp)) if (!this.running[k]) delete this.tp[k];
    return out;
  }

  // ------------------------------------------------------------ U4.4: phát riêng từng lớp (chỉ lớp ĐANG CHẠY clip; lớp khoá vẫn phát được như chạy ô)
  /** Đặt trạng thái phát của lớp: patch = { paused?:bool, loop?:true|false|null (null = theo clip) }. Một giá trị sai -> INVALID và KHÔNG đổi gì. Lớp chưa chạy clip -> NOTRUNNING. */
  transportSet(id, patch) {
    const k = String(id), s = this._load(); if (!this._layer(s, k)) return { reason: 'NOTFOUND' };
    const p = patch && typeof patch === 'object' ? patch : {};
    if ('paused' in p && typeof p.paused !== 'boolean') return { reason: 'INVALID' };
    if ('loop' in p && !(p.loop === null || typeof p.loop === 'boolean')) return { reason: 'INVALID' };
    if (!('paused' in p) && !('loop' in p)) return { reason: 'INVALID' };
    this.runningList(); if (!this.running[k]) return { reason: 'NOTRUNNING' };
    const cur = this.tp[k] || { paused: false, loop: null }, nx = { paused: 'paused' in p ? p.paused : cur.paused, loop: 'loop' in p ? p.loop : cur.loop };
    if (!nx.paused && nx.loop === null) delete this.tp[k]; else this.tp[k] = nx;
    return { reason: null, paused: nx.paused, loop: nx.loop };
  }
  /** Lệnh một lần (restart | seek) cho lớp đang chạy clip -> { reason, cmd } để main gửi cửa sổ Output. Tua/chạy lại khi đang tạm dừng thì GIỮ tạm dừng (tua xem khung hình). */
  transportCmd(id, op, arg) {
    const r = normTransportCmd(String(id), op, arg); if (r.reason) return r;
    const s = this._load(); if (!this._layer(s, r.cmd.layerId)) return { reason: 'NOTFOUND' };
    this.runningList(); if (!this.running[r.cmd.layerId]) return { reason: 'NOTRUNNING' };
    return r;
  }
  /** U4.6: Pause tất cả / Chạy tiếp tất cả — đặt `paused` cho MỌI lớp đang chạy clip (lớp khoá cũng được, như U4.4). Không lớp nào chạy -> NOTRUNNING. Trả { paused, count }. */
  transportAll(paused) {
    if (typeof paused !== 'boolean') return { reason: 'INVALID' };
    const list = this.runningList(); if (!list.length) return { reason: 'NOTRUNNING' };
    for (const r of list) this.transportSet(r.layerId, { paused });
    return { reason: null, paused, count: list.length };
  }
  /** U4.6: Resync — danh sách lệnh «chạy lại từ giây 0» cho MỌI lớp đang chạy clip (main gửi liền một lượt để các clip về 0 cùng lúc). Lớp đang tạm dừng vẫn giữ tạm dừng. Không lớp nào chạy -> NOTRUNNING. */
  resyncCmds() {
    const list = this.runningList(); if (!list.length) return { reason: 'NOTRUNNING' };
    return { reason: null, cmds: list.map(r => normTransportCmd(r.layerId, 'restart').cmd) };
  }
  /** Clip trước/kế trong HÀNG của lớp (các cột có clip ở bộ đang dùng, quay vòng) rồi chạy nó ngay (không chờ nhịp). dir = 'prev' | 'next'. Hàng không có ô nào -> EMPTY. */
  stepClip(id, dir, deckId) {
    if (dir !== 'prev' && dir !== 'next') return { reason: 'INVALID' };
    const s = this._load(), f = this._layer(s, id); if (!f) return { reason: 'NOTFOUND' };
    const d = this._deck(s, deckId); if (!d) return { reason: 'NOTFOUND' };
    const cols = []; d.cols.forEach((_, c) => { if (d.cells[f.i + ':' + c]) cols.push(c); });
    if (!cols.length) return { reason: 'EMPTY' };
    this.runningList(); const r = this.running[f.l.id];
    let at = r && Number.isInteger(r.col) ? cols.indexOf(r.col) : -1;
    if (at < 0 && r) { const i = cols.findIndex(c => d.cells[f.i + ':' + c] === r.clipId); at = i; }   // chạy từ nơi khác (không rõ cột): tìm theo clip
    let to;
    if (at < 0) to = dir === 'next' ? cols[0] : cols[cols.length - 1];       // chưa chạy gì: kế = ô đầu hàng, trước = ô cuối hàng
    else to = cols[(at + (dir === 'next' ? 1 : cols.length - 1)) % cols.length];
    return this.runCell(f.i, to, d.id);
  }

  /**
   * U4.7 — AUTOPILOT từng lớp: chạy clip kế/trước/ngẫu nhiên trong HÀNG của lớp theo `layer.auto.dir` (ngẫu nhiên không bao giờ trùng clip đang chạy).
   * Chỉ chạy khi: lớp có Autopilot · đang chạy clip · KHÔNG tạm dừng · hàng có ≥ 2 clip (1 clip thì không có gì để chuyển: SINGLE).
   * Chạy ngay (không chờ nhịp: nhịp là lúc nó được gọi). Trả như runCell, hoặc { reason: 'OFF'|'NOTRUNNING'|'PAUSED'|'SINGLE'|'EMPTY'|'NOTFOUND' }.
   */
  autoStep(id, deckId) {
    const s = this._load(), f = this._layer(s, id); if (!f) return { reason: 'NOTFOUND' };
    const a = f.l.auto; if (!a) return { reason: 'OFF' };
    const d = this._deck(s, deckId); if (!d) return { reason: 'NOTFOUND' };
    this.runningList(); const r = this.running[f.l.id]; if (!r) return { reason: 'NOTRUNNING' };
    const tp = this.tp[f.l.id]; if (tp && tp.paused) return { reason: 'PAUSED' };
    const cols = []; d.cols.forEach((_, c) => { if (d.cells[f.i + ':' + c]) cols.push(c); });
    if (!cols.length) return { reason: 'EMPTY' };
    if (cols.length < 2) return { reason: 'SINGLE' };
    if (a.dir !== 'random') return this.stepClip(f.l.id, a.dir, d.id);
    let at = Number.isInteger(r.col) ? cols.indexOf(r.col) : -1;
    if (at < 0) at = cols.findIndex(c => d.cells[f.i + ':' + c] === r.clipId);
    const pool = cols.filter((_, i) => i !== at);
    let x = Number(this.rng()); if (!Number.isFinite(x)) x = 0;
    return this.runCell(f.i, pool[Math.min(pool.length - 1, Math.max(0, Math.floor(x * pool.length)))], d.id);
  }
  /** U4.7: các lớp có Autopilot «khi clip hết» (every = 0) đang chạy mà Output báo `ended` ĐÚNG clip hiện tại -> chuyển clip. Trả danh sách id lớp đã chuyển. */
  autoEnded(rows) {
    if (!Array.isArray(rows)) return [];
    const s = this._load(), out = [];
    for (const r of rows) {
      if (!r || r.state !== 'ended' || typeof r.clip !== 'string') continue;
      const f = this._layer(s, r.id); if (!f || !f.l.auto || f.l.auto.every !== 0) continue;
      this.runningList(); const run = this.running[f.l.id]; if (!run || run.clipId !== r.clip) continue;
      if (this.autoStep(f.l.id, s.deck).reason === null) out.push(f.l.id);
    }
    return out;
  }
  /** U4.7: id các lớp có Autopilot theo NHỊP (every > 0). Đồng hồ nhịp gọi mỗi nhịp rồi tự lọc bằng crossed(). */
  autoBeatLayers() { return this._load().layers.filter(l => l.auto && l.auto.every > 0).map(l => ({ id: l.id, every: l.auto.every })); }
}

/** Đổi số thứ tự lớp trong khoá ô: f(cũ) -> mới, hoặc -1/undefined = bỏ ô. */
function remapCells(cells, f) {
  const out = {};
  for (const k of Object.keys(cells)) {
    const m = CELL_KEY.exec(k); if (!m) continue;
    const nl = f(+m[1]); if (nl == null || nl < 0) continue;
    out[nl + ':' + m[2]] = cells[k];
  }
  return out;
}

module.exports = {
  Kmix, sanitize, normLayerAuto, AUTO_DIRS, AUTO_BEATS, effective, masterOf, busFactor, pickWithinLimit, renderPlan, resolveMove, duplicateLayerIn, wingPlan, ROLES, WING_MODES, normTransportCmd, filterTransportReport, TP_OPS, TP_STATES,
  MAX_LAYERS, MIN_LAYERS, DEFAULT_LAYERS, COLS, MAX_COLS, MAX_DECKS, BLENDS, BUSES, AUTO_EVERY, QUANTS, BPM_MIN, BPM_MAX, BPM_DEF, MAX_VIDEOS_DEF
};

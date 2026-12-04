'use strict';
/**
 * GĐ18.1 — SMIX (chế độ 3): DỮ LIỆU + LOGIC THUẦN (không Electron, kiểm thử bằng node). Cửa sổ SMIX, bộ vẽ nhiều lớp, nhịp BPM ở các bước sau.
 *
 *   store 'kmix' = {
 *     layers: [ { id, name, zoneId, alpha:1, blend:'normal'|'add'|'multiply'|'screen', hidden:false, solo:false, bus:'T'|'A'|'B' } ],   // 1–8 lớp, lớp đầu nằm DƯỚI cùng
 *     decks:  [ { id, name, cols:[{name}], cells:{ "L:C": clipId } } ],                       // L = số thứ tự lớp (0…), C = số thứ tự cột (0…)
 *     deck: <id bộ đang dùng>, ab:0.5, bpm:120, autoEvery:0|4|8|16, quant:'none'|'beat'|'bar', maxVideos:6 }
 *
 * clipId là id clip trong lưới Bàn LED (main/clips.js), nên SMIX không giữ bản sao đường dẫn file: sửa/xoá clip ở lưới thì ô SMIX tự phản ánh
 * (clip bị xoá -> ô được dọn khi đọc, nếu main nối `clipHas`).
 *
 * Phần ĐANG CHẠY (ô nào đang chiếu trên lớp nào, cột hiện tại) chỉ nằm trong bộ nhớ, KHÔNG lưu file: mở lại app thì SMIX bắt đầu sạch,
 * nhưng cấu hình (lớp, bộ, ô) còn nguyên. Rời chế độ SMIX thì main chỉ ẩn đầu ra + đóng cửa sổ, trạng thái này giữ lại (GĐ18.3).
 *
 * Hiển thị:  độ mờ thực = alpha × (bus==='A' ? 1-ab : bus==='B' ? ab : 1);  lớp ẩn hoặc (có lớp solo mà lớp này không solo) -> không hiện.
 * Mọi hàm ghi không ném lỗi: trả { reason } ('NOTFOUND' | 'INVALID' | 'MAX' | 'MIN' | 'RANGE' | 'NOCLIP' | 'EMPTY' | null).
 */
const crypto = require('crypto');
const { clean } = require('./util');

const KEY = 'kmix';
const MAX_LAYERS = 8, MIN_LAYERS = 1, DEFAULT_LAYERS = 4;
const COLS = 6, MAX_COLS = 12, MAX_DECKS = 6;
const NAME_MAX = 16, DECK_NAME_MAX = 20;
const BLENDS = Object.freeze(['normal', 'add', 'multiply', 'screen']);
const BUSES = Object.freeze(['T', 'A', 'B']);
const AUTO_EVERY = Object.freeze([0, 4, 8, 16]);
const QUANTS = Object.freeze(['none', 'beat', 'bar']);
const BPM_MIN = 30, BPM_MAX = 300, BPM_DEF = 120;
const MAX_VIDEOS_DEF = 6, MAX_VIDEOS_MIN = 1, MAX_VIDEOS_MAX = 12;
const LAYER_ID_OK = /^l[A-Za-z0-9_-]{4,14}$/, DECK_ID_OK = /^d[A-Za-z0-9_-]{4,14}$/;
const ZONE_ID_OK = /^[A-Za-z0-9_-]{1,24}$/;
const CLIP_ID_OK = /^[A-Za-z0-9_.:-]{1,80}$/;
const CELL_KEY = /^(\d{1,2}):(\d{1,2})$/;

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
const zoneOk = z => typeof z === 'string' && ZONE_ID_OK.test(z);

/** Hệ số bus: T = 1, A = 1 - ab, B = ab (ab 0..1, 0 = hết A, 1 = hết B). */
function busFactor(bus, ab) { const k = normAb(ab); return bus === 'A' ? round2(1 - k) : bus === 'B' ? k : 1; }

function blankLayer(index, id) {
  return { id: id || newLayerId(), name: 'Lớp ' + (index + 1), zoneId: '', alpha: 1, blend: 'normal', hidden: false, solo: false, bus: 'T' };
}
function blankDeck(name, id) {
  const cols = []; for (let i = 0; i < COLS; i++) cols.push({ name: 'Cột ' + (i + 1) });
  return { id: id || newDeckId(), name: clean(name, DECK_NAME_MAX) || 'Bộ 1', cols, cells: {} };
}

/** Làm sạch một lớp đã lưu; null nếu hỏng (thiếu id). Giá trị lạ về mặc định, không ném lỗi. */
function sanitizeLayer(o, index) {
  if (!o || typeof o !== 'object' || !LAYER_ID_OK.test(String(o.id || ''))) return null;
  return {
    id: String(o.id), name: clean(o.name, NAME_MAX) || 'Lớp ' + (index + 1), zoneId: zoneOk(o.zoneId) ? o.zoneId : '',
    alpha: normAlpha(o.alpha, 1), blend: BLENDS.includes(o.blend) ? o.blend : 'normal', hidden: o.hidden === true, solo: o.solo === true, bus: BUSES.includes(o.bus) ? o.bus : 'T'
  };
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
  return {
    v: 1, layers, decks, deck: dids.has(raw.deck) ? raw.deck : decks[0].id,
    ab: normAb(raw.ab), bpm: normBpm(raw.bpm), autoEvery: normAuto(raw.autoEvery), quant: normQuant(raw.quant), maxVideos: normMaxVideos(raw.maxVideos)
  };
}

/**
 * Hiện trạng từng lớp: { id, index, visible, opacity, blend, zoneId, bus }. `solo`: có ít nhất một lớp solo thì chỉ lớp solo hiện; lớp ẩn không bao giờ hiện.
 * `opacity` = alpha × hệ số bus, 0 khi không hiện. Hàm thuần: nhận state đã sanitize.
 */
function effective(state) {
  const anySolo = state.layers.some(l => l.solo && !l.hidden);
  return state.layers.map((l, index) => {
    const visible = !l.hidden && (!anySolo || l.solo);
    const opacity = visible ? round2(l.alpha * busFactor(l.bus, state.ab)) : 0;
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
function renderPlan(state, running, clipOf, active) {
  const eff = effective(state), run = new Map((running || []).map(r => [r.layerId, r.clipId]));
  const cap = normMaxVideos(state.maxVideos);
  if (active === false) return { active: false, maxVideos: cap, layers: [], skipped: [], playing: 0 };
  const items = state.layers.map((l, index) => {
    let clip = null; const id = run.get(l.id);
    if (id) { try { clip = clipOf ? clipOf(id) || null : null; } catch (e) { clip = null; } }
    return { l, index, e: eff[index], clip };
  });
  const lim = pickWithinLimit(items.filter(x => x.clip).map(x => ({ layerId: x.l.id, isVideo: x.clip.kind === 'video', opacity: x.e.opacity })), cap);
  const pl = new Set(lim.play), pa = new Set(lim.pause), sk = new Set(lim.skipped);
  let playing = 0;
  const layers = items.map(({ l, index, e, clip }) => {
    let st = 'empty';
    if (clip) st = sk.has(l.id) ? 'skip' : pa.has(l.id) ? 'pause' : pl.has(l.id) ? 'play' : 'empty';
    if (st === 'play') playing++;
    // GĐ18.6: lớp gán vùng LED -> clip mang `zoneId` của lớp; bộ vẽ (createMixer.setZones) đặt clip đúng hình chữ nhật của vùng. Vùng lạ/không còn hoặc canvas Tự động = toàn khung (như clip Bàn LED).
    const out = st === 'play' || st === 'pause' ? (e.zoneId ? { ...clip, zoneId: e.zoneId } : clip) : null;
    return { id: l.id, index, state: st, clip: out, opacity: e.opacity, blend: e.blend, zoneId: e.zoneId };
  });
  return { active: true, maxVideos: cap, layers, skipped: layers.filter(x => x.state === 'skip').map(x => ({ layerId: x.id, index: x.index })), playing };
}

class Kmix {
  /**
   * @param store  đối tượng có get(k, d) / set(k, v)
   * @param opts   { clipHas(id) => bool } (tuỳ chọn): chưa nối thì coi mọi clip là còn
   */
  constructor(store, opts) {
    this.store = store;
    this.clipHas = opts && typeof opts.clipHas === 'function' ? opts.clipHas : null;
    this.running = {};   // layerId -> { clipId, col }   (chỉ trong bộ nhớ)
    this.curCol = -1;    // cột vừa chạy gần nhất (-1 = chưa có)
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
    return { ...JSON.parse(JSON.stringify(s)), eff: effective(s), running: this.runningList(), curCol: this.curCol };
  }
  effective() { return effective(this._load()); }
  /** GĐ18.4: kế hoạch vẽ cho cửa sổ TV. clipOf(clipId) -> clip Bàn LED hoặc null; active=false khi rời chế độ SMIX. */
  plan(clipOf, active) { return renderPlan(this._load(), this.runningList(), clipOf, active); }

  // ------------------------------------------------------------ lớp
  _layer(s, id) { const i = s.layers.findIndex(l => l.id === String(id)); return i < 0 ? null : { i, l: s.layers[i] }; }

  /** Sửa một lớp: name, zoneId ('' = toàn khung), alpha (0..1), blend, hidden, solo, bus. Một giá trị sai -> INVALID và KHÔNG đổi gì. */
  layerSet(id, patch) {
    const s = this._load(), f = this._layer(s, id); if (!f) return { reason: 'NOTFOUND' };
    const p = patch && typeof patch === 'object' ? patch : {}, out = { ...f.l };
    if ('name' in p) { const n = clean(p.name, NAME_MAX); if (!n) return { reason: 'INVALID' }; out.name = n; }
    if ('zoneId' in p) { if (p.zoneId === '' || p.zoneId == null) out.zoneId = ''; else if (zoneOk(p.zoneId)) out.zoneId = p.zoneId; else return { reason: 'INVALID' }; }
    if ('alpha' in p) { if (!isNum(p.alpha)) return { reason: 'INVALID' }; out.alpha = normAlpha(p.alpha, 1); }
    if ('blend' in p) { if (!BLENDS.includes(p.blend)) return { reason: 'INVALID' }; out.blend = p.blend; }
    if ('hidden' in p) { if (typeof p.hidden !== 'boolean') return { reason: 'INVALID' }; out.hidden = p.hidden; }
    if ('solo' in p) { if (typeof p.solo !== 'boolean') return { reason: 'INVALID' }; out.solo = p.solo; }
    if ('bus' in p) { if (!BUSES.includes(p.bus)) return { reason: 'INVALID' }; out.bus = p.bus; }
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
    if (s.layers.length <= MIN_LAYERS) return { reason: 'MIN' };
    s.layers.splice(f.i, 1);
    for (const d of s.decks) d.cells = remapCells(d.cells, i => (i === f.i ? -1 : i > f.i ? i - 1 : i));
    delete this.running[String(id)]; this._save(s);
    return { reason: null };
  }
  /** Đổi vị trí lớp (to = số thứ tự mới, 0 = dưới cùng). Ô đi theo lớp. */
  layerMove(id, to) {
    const s = this._load(), f = this._layer(s, id); if (!f) return { reason: 'NOTFOUND' };
    if (!isNum(to)) return { reason: 'INVALID' };
    const t = Math.min(s.layers.length - 1, Math.max(0, Math.round(Number(to)))), from = f.i;
    if (t === from) return { reason: null, index: from };
    const order = s.layers.map((_, i) => i); order.splice(from, 1); order.splice(t, 0, from);   // order[mới] = cũ
    const toNew = new Map(order.map((old, nw) => [old, nw]));
    s.layers = order.map(old => s.layers[old]);
    for (const d of s.decks) d.cells = remapCells(d.cells, i => toNew.get(i));
    this._save(s);
    return { reason: null, index: t };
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
    const key = L + ':' + C;
    if (clipId == null || clipId === '') { delete d.cells[key]; this._save(s); return { reason: null, clipId: null }; }
    if (typeof clipId !== 'string' || !CLIP_ID_OK.test(clipId)) return { reason: 'INVALID' };
    if (!this._has(clipId)) return { reason: 'NOCLIP' };
    d.cells[key] = clipId; this._save(s);
    return { reason: null, clipId };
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
    this.running[k.layerId] = { clipId: k.clipId, col: C };
    return { reason: null, layerId: k.layerId, index: L, clipId: k.clipId };
  }
  /** Chạy cả cột C: mọi ô có clip lên lớp của nó; ô trống thì lớp đó GIỮ NGUYÊN cái đang chạy. Cột không có clip nào -> EMPTY. */
  runCol(C, deckId) {
    const k = this.checkCol(C, deckId); if (k.reason) return k;
    for (const c of k.cells) this.running[c.layerId] = { clipId: c.clipId, col: C };
    this.curCol = C;
    return { reason: null, col: C, cells: k.cells };
  }
  /** Cột kế tiếp có clip (quay vòng) rồi chạy nó: dùng cho \"Tự chuyển cột mỗi N nhịp\". Không có cột nào có clip -> EMPTY. */
  nextCol(deckId) {
    const s = this._load(), d = this._deck(s, deckId); if (!d) return { reason: 'NOTFOUND' };
    const used = this.usedCols(d.id); if (!used.length) return { reason: 'EMPTY' };
    const next = used.find(c => c > this.curCol); return this.runCol(next == null ? used[0] : next, d.id);
  }
  stopLayer(id) { const k = String(id); if (!this.running[k]) return { reason: 'NOTFOUND' }; delete this.running[k]; return { reason: null }; }
  stopAll() { const n = Object.keys(this.running).length; this.running = {}; this.curCol = -1; return { reason: null, stopped: n }; }
  /** [{ layerId, index, clipId, col }] theo thứ tự lớp; dọn ô chạy dở của lớp đã xoá hoặc clip đã mất. */
  runningList() {
    const s = this._load(), out = [];
    s.layers.forEach((l, index) => {
      const r = this.running[l.id]; if (!r) return;
      if (!this._has(r.clipId)) { delete this.running[l.id]; return; }
      out.push({ layerId: l.id, index, clipId: r.clipId, col: r.col });
    });
    for (const k of Object.keys(this.running)) if (!s.layers.some(l => l.id === k)) delete this.running[k];
    return out;
  }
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
  Kmix, sanitize, effective, busFactor, pickWithinLimit, renderPlan,
  MAX_LAYERS, MIN_LAYERS, DEFAULT_LAYERS, COLS, MAX_COLS, MAX_DECKS, BLENDS, BUSES, AUTO_EVERY, QUANTS, BPM_MIN, BPM_MAX, BPM_DEF, MAX_VIDEOS_DEF
};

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
 *   · {type:'tbar', p, clip, trans}   (13.7: cần T-bar kéo tay, p 0..1; p=1 là lên sóng hẳn, p=0 là huỷ, giữa chừng là đang chuyển dở)
 */
const { clean } = require('./util');

const TRANS_TYPES = ['cut', 'fade', 'merge', 'wipe'];   // kiểu người dùng tự chọn ở nút FADE. 'stinger' (13.14) KHÔNG nằm đây: chỉ main tự dựng khi Quick Play chọn Stinger (xem normStingerTrans)
const WIPE_DIRS = ['left', 'right', 'up', 'down'];
const DEFAULT_TRANS = { type: 'fade', ms: 800 };
const DEFAULT_FTB_MS = 1000;
const MAX_MS = 10000;
const KINDS = ['video', 'image'];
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
const normTransS = t => normStingerTrans(t) || normTrans(t);   // như normTrans nhưng giữ được stinger hợp lệ (chỉ dùng trên đường Quick Play)

/**
 * Quick Play (13.12): từ cài đặt (kiểu `fx`, thời gian `sec`) và kiểu chuyển cảnh đang chọn `cur` -> kiểu chuyển cảnh thật. Hàm thuần.
 *  - 'tbar' = theo ô đang gán cho T-Bar: kiểu (và hướng wipe) của `cur`; Cut hoặc kiểu lạ chạy như fade (giống kéo tay, không có "tức thì"). Chưa có 4 ô T-Bar (13.16) nên `cur` đóng vai ô đó.
 *  - 'cut' -> cắt thẳng 0 ms · 'fade' · 'merge' · 'wipe' (hướng lấy từ `cur` nếu `cur` là wipe, không thì 'left').
 *  - 'stinger1'/'stinger2' (13.14): `stFn(slot)` trả { url, cutMs } nếu ô đó có file dùng được -> chuyển cảnh stinger (thời gian do video quyết định, bỏ qua `sec`);
 *    chưa chọn file / file mất / không có `stFn` -> chạy như fade (không bao giờ ném lỗi).
 *  Thời gian luôn là `sec` (0,2–5 giây, ngoài khoảng hoặc lạ thì ép/mặc định 1 giây), riêng cut luôn 0 ms.
 */
function resolveQuick(fx, sec, cur, stFn) {
  const n = Number(sec), s = (typeof sec === 'number' || (typeof sec === 'string' && sec.trim() !== '')) && Number.isFinite(n) ? Math.min(5, Math.max(0.2, n)) : 1;
  const ms = Math.round(s * 1000), c = normTrans(cur);
  if (fx === 'cut') return { type: 'cut', ms: 0 };
  if (fx === 'stinger1' || fx === 'stinger2') {
    const slot = fx === 'stinger2' ? 2 : 1; let d = null;
    try { d = typeof stFn === 'function' ? stFn(slot) : null; } catch (e) { d = null; }
    const st = d && normStingerTrans({ type: 'stinger', slot, cutMs: d.cutMs, url: d.url });
    if (st) return st;
  }
  let type;
  if (fx === 'merge' || fx === 'wipe' || fx === 'fade') type = fx;
  else if (fx === 'tbar') type = c.type === 'merge' || c.type === 'wipe' ? c.type : 'fade';
  else type = 'fade';   // stinger không dùng được và mọi giá trị lạ
  return type === 'wipe' ? { type, ms, dir: c.type === 'wipe' ? c.dir : 'left' } : { type, ms };
}

/** Làm sạch một clip nhận từ giao diện: bắt buộc có `id` an toàn; còn lại ép về giá trị hợp lệ. Không hợp lệ -> null. Clip mặc định TẮT tiếng. */
function normClip(c) {
  if (!c || typeof c !== 'object' || typeof c.id !== 'string' || !ID_OK.test(c.id)) return null;
  return {
    id: c.id,
    name: clean(c.name == null ? '' : String(c.name), 120),
    kind: KINDS.includes(c.kind) ? c.kind : 'video',
    path: typeof c.path === 'string' ? c.path.slice(0, 1024) : '',
    loop: c.loop !== false,      // mặc định lặp (clip nền LED); tắt khi chủ động đặt false
    audio: c.audio === true,     // mặc định tắt tiếng; bật từng clip riêng (R/quyết định kiến trúc 4)
    url: typeof c.url === 'string' && LOCAL_URL.test(c.url) && c.url.length <= 2048 ? c.url : ''   // chỉ nhận URL cục bộ do proxy cấp (không bao giờ file:// hay địa chỉ ngoài)
  };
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
    this.lastSongKey = null;   // khoá của bài karaoke vừa bắt đầu (để biết "bài mới", không nằm trong state())
  }

  state() {
    return { v: 1, onAir: this.onAir, program: { ...this.program }, preview: { ...this.preview }, trans: { ...this.trans }, ftb: this.ftbOn };
  }

  /** Đổi kiểu chuyển cảnh mặc định (không phát lệnh). Trả về kiểu đã làm sạch. */
  setTrans(t) { this.trans = normTrans(t); return { ...this.trans }; }

  /** Soi trước một clip (không lên sóng). Clip hỏng -> bỏ qua, trả null. */
  doPreview(clip) {
    const c = normClip(clip); if (!c) return null;
    this.preview = { clipId: c.id }; this.previewClip = c;
    this.emit({ type: 'preview', clip: c });
    return c;
  }

  _go(c, trans) {
    this.tb = null;   // mọi lần lên sóng/về Karaoke đều kết thúc T-bar đang dở (cửa sổ cũng tự huỷ khi nhận lệnh này)
    this.onAir = 'CLIP';
    this.program = { clipId: c.id, startedAt: this.now() };
    this.programClip = c;
  }

  /** Đưa clip lên LED bằng chuyển cảnh. Không truyền clip thì lấy clip đang soi trước. Không có clip nào -> null. */
  take(clip, trans, opts) {
    const c = clip == null ? this.previewClip : normClip(clip);
    if (!c) return null;
    const t = (opts && opts.stinger ? normTransS : normTrans)(trans == null ? this.trans : trans);   // stinger chỉ qua đường Quick Play do main dựng; từ giao diện gửi lên thì thành fade
    this._go(c, t);
    this.emit({ type: 'take', clip: c, trans: t });
    return { clip: c, trans: t };
  }

  /** Cắt thẳng (không hiệu ứng). */
  cut(clip) {
    const c = clip == null ? this.previewClip : normClip(clip);
    if (!c) return null;
    this._go(c, null);
    this.emit({ type: 'cut', clip: c });
    return { clip: c };
  }

  /**
   * Quick Play (13.12): đưa clip đang soi trước (hoặc `clip`) lên LED bằng kiểu/thời gian của cài đặt Quick Play (xem resolveQuick).
   * Clip đã đang lên sóng, chưa có clip -> null, không phát lệnh. Kiểu cut đi đường `cut` (lệnh 'cut'), còn lại đi đường `take`. Không đụng nhạc (R11).
   */
  quickPlay(clip, fx, sec, stFn) {
    const c = clip == null ? this.previewClip : normClip(clip);
    if (!c) return null;
    if (this.onAir === 'CLIP' && this.programClip && this.programClip.id === c.id) return null;
    const t = resolveQuick(fx, sec, this.trans, stFn);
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
  tbar(p, clip) {
    p = Number(p); if (!Number.isFinite(p)) return null;
    p = Math.min(1, Math.max(0, p));
    let c;
    if (this.tb) c = this.tb.clip;
    else {
      if (p <= 0) return null;
      c = clip == null ? this.previewClip : normClip(clip);
      if (!c) return null;
      if (this.onAir === 'CLIP' && this.programClip && this.programClip.id === c.id) return null;
      const t0 = normTrans(this.trans);
      const t = t0.type === 'merge' || t0.type === 'wipe' ? t0 : { type: 'fade', ms: t0.ms };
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
  syncCmd() { return { type: 'sync', state: this.state(), clip: this.programClip ? { ...this.programClip } : null, previewClip: this.previewClip ? { ...this.previewClip } : null }; }
}

module.exports = { Mixer, normTrans, normStingerTrans, resolveQuick, normClip, prepClip, TRANS_TYPES, WIPE_DIRS, DEFAULT_TRANS, DEFAULT_FTB_MS };

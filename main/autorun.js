'use strict';
/**
 * GĐ21A.1 — TỰ CHẠY (Auto-run): các ô clip lần lượt lên LED. LOGIC THUẦN: không Electron, đồng hồ/hẹn giờ/việc "đưa clip lên LED" nhận từ ngoài nên test bằng node.
 *
 *   cfg = { items:[{clipId, sec}], fx, loop, shuffle }      // <= 50 mục, sec 0–600 (giây), fx dùng chung danh sách quickPlayFx
 *   normConfig(v, normFx) -> cfg sạch (giá trị lạ ép về mặc định, không ném lỗi)
 *   holdMs(item, clip)    -> số ms giữ mục này, hoặc null = chờ video chạy hết (sự kiện `ended`)
 *       sec > 0                      -> sec giây
 *       sec = 0 và video (local, không loop) -> null: chạy hết video rồi sang mục kế
 *       sec = 0 và ảnh/màu/web/mẫu/video lặp -> 10 giây (video lặp vòng không bao giờ `ended` nên không để kẹt)
 *   orderFor(items, shuffle, seed) -> thứ tự chạy (shuffle theo seed cố định thì kết quả cố định)
 *   createRunner({ config, getClip(id)->{type,loop,missing}|null, take(clipId, fx)->bool, onState(st), onSkip(item, why), now, setTimer, clearTimer, seed })
 *       start() · stop() · next() · ended(clipId) · state()
 *       locked() (tuỳ chọn, 21A.2): trả true khi tạm KHÓA (vd. MC đang bấm M) -> hết giờ/ended thì CHỜ tới khi mở khóa mới sang mục kế (không bỏ mục, không đổi cảnh giữa chừng khi đang khóa)
 *
 * GĐ21A.4 — chạy CẢ BỘ BÀI (Kịch bản) bằng cùng bộ định thời: mỗi lá clip / tpl là một mục {clipId: id LÁ BÀI, sec: holdSec của lá}; `idOk` (tuỳ chọn của createRunner) đổi cách kiểm id mục (mặc định id clip `k…`, bộ bài dùng CARD_ID_OK `c…`).
 *   itemsFromDeck(deck) -> { items, ignored }   chỉ lá clip / tpl (loại lên Bàn LED); nhạc / chữ / hiệu ứng / ô trống bị bỏ (không đụng nhạc, R11), `ignored` = số lá bị bỏ
 *
 * BÙ TRÔI (như beat.js): mục kế tiếp hết giờ đúng tại  mốc hết giờ của mục trước + thời lượng  (không cộng dồn từ lúc setTimeout thực sự chạy),
 * nên trễ vài ms ở từng mục không làm cả danh sách lệch dần. Bấm Sang mục kế / video `ended` / máy đứng quá 1 giây thì tính lại từ bây giờ.
 * Clip mất file hoặc đưa lên LED không được: BỎ QUA và báo (onSkip), không kẹt; cả một vòng không chạy được mục nào thì tự dừng (lý do 'nothing').
 * Dừng giữa chừng: xoá hẹn giờ ngay, không còn hẹn giờ mồ côi; `ended` của mục cũ (token cũ) bị bỏ.
 */
const MAX_ITEMS = 50, SEC_MAX = 600, DEFAULT_HOLD_MS = 10000, LATE_RESET_MS = 1000, LOCK_POLL_MS = 200;
const CLIP_ID_OK = /^k[A-Za-z0-9_-]{4,14}$/;
const CARD_ID_OK = /^c[A-Za-z0-9_-]{4,14}$/;   // id lá bài (main/decks.js) — dùng khi chạy cả bộ bài
const DECK_RUN_TYPES = ['clip', 'tpl'];
const DEFAULT = () => ({ items: [], fx: 'tbar', loop: false, shuffle: false });

function normSec(v) {
  const ok = (typeof v === 'number') || (typeof v === 'string' && v.trim() !== '');
  const n = ok ? Number(v) : NaN;
  if (!Number.isFinite(n)) return 0;
  return Math.round(Math.min(SEC_MAX, Math.max(0, n)) * 10) / 10;
}
function normItems(v, idOk) {
  const out = [], ok = idOk instanceof RegExp ? idOk : CLIP_ID_OK;
  if (!Array.isArray(v)) return out;
  for (const it of v) {
    if (out.length >= MAX_ITEMS) break;
    if (!it || typeof it !== 'object' || Array.isArray(it) || typeof it.clipId !== 'string' || !ok.test(it.clipId)) continue;
    out.push({ clipId: it.clipId, sec: normSec(it.sec) });
  }
  return out;
}
function normConfig(v, normFx, idOk) {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? v : {}, d = DEFAULT();
  return { items: normItems(o.items, idOk), fx: typeof normFx === 'function' ? normFx(o.fx) : d.fx, loop: o.loop === true, shuffle: o.shuffle === true };
}

/** Bộ bài (dạng deck.get / decks.list) -> các mục Tự chạy: lá clip / tpl theo đúng thứ tự lá bài, sec = holdSec của lá (không có = 0). Lá khác loại bị bỏ và đếm vào `ignored`. Không sửa deck. Tối đa MAX_ITEMS mục (phần dư tính vào `ignored`). */
function itemsFromDeck(deck) {
  const items = [], cards = deck && Array.isArray(deck.cards) ? deck.cards : [];
  let ignored = 0;
  for (const c of cards) {
    if (!c || typeof c !== 'object' || !DECK_RUN_TYPES.includes(c.type) || typeof c.id !== 'string' || !CARD_ID_OK.test(c.id) || items.length >= MAX_ITEMS) { ignored++; continue; }
    items.push({ clipId: c.id, sec: normSec(c.holdSec) });
  }
  return { items, ignored };
}

function holdMs(item, clip) {
  const sec = normSec(item && item.sec);
  if (sec > 0) return Math.round(sec * 1000);
  if (clip && clip.type === 'local' && clip.loop !== true) return null;
  return DEFAULT_HOLD_MS;
}

function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function orderFor(items, shuffle, seed) {
  const a = (Array.isArray(items) ? items : []).slice();
  if (!shuffle) return a;
  const rnd = mulberry32(Number.isFinite(seed) ? seed : 1);
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function createRunner(o) {
  o = o || {};
  const now = typeof o.now === 'function' ? o.now : () => Date.now();
  const setT = typeof o.setTimer === 'function' ? o.setTimer : setTimeout, clearT = typeof o.clearTimer === 'function' ? o.clearTimer : clearTimeout;
  const getClip = typeof o.getClip === 'function' ? o.getClip : () => null, take = typeof o.take === 'function' ? o.take : () => false;
  const seed0 = Number.isFinite(o.seed) ? o.seed : (Date.now() & 0x7fffffff);
  let cfg = DEFAULT(), running = false, order = [], pos = -1, timer = null, token = 0, waiting = null, cycle = 0, okInCycle = 0, current = null, lastDeadline = 0, lastReason = '', deferred = false;

  // UX.3: mục SẼ chạy kế tiếp (bỏ qua mục bị mất file) để lưới clip tô viền vàng «TIẾP». Chỉ NHÌN, không đổi gì. Trộn ngẫu nhiên + lặp: vòng sau xáo lại nên không biết trước -> ''.
  const peekNext = () => {
    if (!running) return '';
    const ok = it => { const c = getClip(it.clipId); return !!c && !c.missing; };
    for (let k = pos + 1; k < order.length; k++) if (ok(order[k])) return order[k].clipId;
    if (cfg.loop && !cfg.shuffle) for (let k = 0; k <= pos && k < order.length; k++) if (ok(order[k])) return order[k].clipId;
    return '';
  };
  const state = () => ({ running, total: order.length, index: running ? pos : -1, clipId: running && current ? current.clipId : '', nextClipId: peekNext(), waitingEnded: !!waiting, locked: running && deferred, cycle, reason: lastReason });
  const emit = () => { if (typeof o.onState === 'function') { try { o.onState(state()); } catch (e) { /* người nghe lỗi không làm hỏng bộ hẹn giờ */ } } };
  const clearTimerNow = () => { if (timer !== null) { clearT(timer); timer = null; } };
  function finish(reason) { clearTimerNow(); token++; waiting = null; deferred = false; running = false; current = null; lastReason = reason; emit(); }
  const isLocked = () => { try { return typeof o.locked === 'function' && o.locked() === true; } catch (e) { return false; } };
  /** Hết giờ / ended: đang khóa thì đứng chờ (hỏi lại mỗi LOCK_POLL_MS), mở khóa rồi mới sang mục kế. Sang mục kế bằng tay / Dừng huỷ chờ (token đổi). */
  function advanceFree(viaTimer) {
    if (!isLocked()) { advance(viaTimer); return; }
    clearTimerNow(); waiting = null; deferred = true; const my = token;
    const poll = () => { timer = null; if (my !== token || !running) return; if (isLocked()) { timer = setT(poll, LOCK_POLL_MS); return; } deferred = false; advance(viaTimer); };
    timer = setT(poll, LOCK_POLL_MS); emit();
  }

  function advance(viaTimer) {
    clearTimerNow(); waiting = null; deferred = false; token++;
    const t0 = now(), base = viaTimer && lastDeadline && t0 - lastDeadline <= LATE_RESET_MS ? lastDeadline : t0;
    for (;;) {
      pos++;
      if (pos >= order.length) {
        if (okInCycle === 0) { finish('nothing'); return; }
        if (!cfg.loop) { finish('done'); return; }
        cycle++; order = orderFor(cfg.items, cfg.shuffle, seed0 + cycle); pos = 0; okInCycle = 0;
      }
      const it = order[pos], clip = getClip(it.clipId);
      let ok = false, why = 'missing';
      if (clip && !clip.missing) { why = 'take'; try { ok = take(it.clipId, cfg.fx) === true; } catch (e) { ok = false; } }
      if (!ok) { if (typeof o.onSkip === 'function') { try { o.onSkip(it, why); } catch (e) { /* bỏ qua */ } } continue; }
      okInCycle++; current = it; lastReason = '';
      const hold = holdMs(it, clip);
      if (hold === null) { waiting = { clipId: it.clipId, token }; lastDeadline = 0; }
      else {
        lastDeadline = base + hold; const my = token;
        timer = setT(() => { timer = null; if (my === token && running) advanceFree(true); }, Math.max(0, lastDeadline - now()));
      }
      emit(); return;
    }
  }

  return {
    start() {
      if (running) return { ok: false, reason: 'running' };
      cfg = normConfig(typeof o.config === 'function' ? o.config() : o.config, o.normFx || (v => (typeof v === 'string' && v ? v : 'tbar')), o.idOk);
      if (!cfg.items.length) return { ok: false, reason: 'empty' };
      running = true; cycle = 0; okInCycle = 0; pos = -1; lastDeadline = 0; lastReason = '';
      order = orderFor(cfg.items, cfg.shuffle, seed0); advance(false);
      return { ok: true };
    },
    stop() { if (!running) return false; finish('stopped'); return true; },
    next() { if (!running) return false; advance(false); return true; },
    ended(clipId) { if (running && waiting && waiting.token === token && waiting.clipId === clipId) { advanceFree(false); return true; } return false; },
    state
  };
}

module.exports = { MAX_ITEMS, SEC_MAX, DEFAULT_HOLD_MS, LOCK_POLL_MS, CLIP_ID_OK, CARD_ID_OK, DECK_RUN_TYPES, normSec, normItems, normConfig, itemsFromDeck, holdMs, orderFor, createRunner };

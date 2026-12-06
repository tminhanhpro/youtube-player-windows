'use strict';
/**
 * GĐ21A.2 — TỰ CHẠY: nối bộ chạy thuần (main/autorun.js) vào main. KHÔNG dùng Electron: mọi thứ bên ngoài (cài đặt, lưới clip, Bàn LED, MC, chế độ) truyền vào `env` nên test bằng node.
 *
 *   const ar = createAutoRunCtl(env)
 *   env = {
 *     getConfig() -> cfg đã lưu · setConfig(cfg) -> cfg đã chuẩn hoá (Settings.autoRun)
 *     normFx(v)                                  chuẩn hoá `fx` (dùng chung quickPlayFx)
 *     resolve(clipId) -> { type, clip } | null   clip trong lưới -> clip dùng được cho Bàn LED (đã kiểm file); null = mất file / không còn trong lưới
 *     onAir() -> id clip đang lên sóng ('' = Karaoke) · toK() -> về Karaoke ngay (cắt) · play(clip, fx) -> truthy nếu đã đưa lên LED (Quick Play)
 *     isMcOn() -> MC đang bấm M (nhạc đang hạ) · getMode() -> 'KARAOKE' | 'FULL' | 'SMIX'
 *     onState(view) · onSkip({clipId, why})      báo giao diện
 *     now / setTimer / clearTimer / seed         (tuỳ chọn, test dùng đồng hồ giả)
 *   }
 *   ar.get() · ar.set(cfg) · ar.start() · ar.startDeck(deckId) · ar.stop(reason) · ar.next() · ar.ended(clipId) · ar.onNewSong(key, enabled) · ar.onMode(mode) · ar.view() · ar.dispose()
 *
 * QUY TẮC (chỉ đổi cảnh LED, không đụng nhạc/hàng đợi — R11):
 *  - Chỉ chạy ở FULL/SMIX: KARAOKE không có Bàn LED -> start bị từ chối 'nomode'; đang chạy mà đổi sang KARAOKE thì tự dừng ('nomode').
 *  - Khoá MC: MC đang bấm M thì Bắt đầu / Sang mục kế bị từ chối 'mc'; đang chạy mà MC bấm M thì hết giờ/ended CHỜ tới khi MC thả rồi mới sang mục kế (view.holding = true). Dừng thì luôn được.
 *  - Bài karaoke mới bắt đầu (cùng quy tắc 13.8 của Mixer.onNewSong: khoá bài khác lần trước, và bật tuỳ chọn \"Tự về Karaoke\") thì tự dừng ('karaoke'); gọi TRƯỚC mixer.onNewSong.
 *  - GĐ21A.4 — CHẠY CẢ BỘ BÀI: ar.startDeck(deckId) chạy các lá clip / tpl của một bộ bài theo thứ tự lá, mỗi lá giữ `holdSec` giây (0 = video chạy hết, ảnh/mẫu 10 giây), bằng một bộ chạy THỨ HAI cùng mã (autorun.js) nên chung mọi quy tắc trên
 *    (khoá MC, ended, bỏ qua lá mất file, bài karaoke mới / KARAOKE thì dừng). Chung `fx` và `loop` của danh sách; KHÔNG trộn (kịch bản giữ đúng thứ tự). Nhạc / chữ / hiệu ứng / ô trống bỏ qua (R11).
 *    Danh sách clip và bộ bài KHÔNG chạy cùng lúc (cái nào đang chạy thì cái kia bị từ chối 'running'). Bộ bài được chụp lúc Bắt đầu (sửa bộ bài khi đang chạy chỉ áp dụng từ lần sau); mỗi lá đã lên LED được đánh dấu \"đã chạy\" như bấm lá.
 *    env thêm: getDeck(deckId) -> bộ bài (decks.get) | null · resolveCard(card) -> { type, clip } | null · onCard(deckId, cardId) (tuỳ chọn, đánh dấu đã chạy) · view có thêm source ('list'|'deck'), deckId, deckName, cardId, ignored.
 *  - Clip đã đang lên sóng: ảnh/màu/web/mẫu/video lặp thì giữ nguyên (tính là chạy được, không bị bỏ qua); video không lặp thì về Karaoke (cắt) rồi lên lại để chạy lại từ đầu.
 */
const A = require('./autorun');

function createAutoRunCtl(env) {
  env = env || {};
  const fn = (k, d) => (typeof env[k] === 'function' ? env[k] : d);
  const normFx = fn('normFx', v => (typeof v === 'string' && v ? v : 'tbar'));
  const isMcOn = () => { try { return fn('isMcOn', () => false)() === true; } catch (e) { return false; } };
  const getMode = () => { try { return String(fn('getMode', () => 'FULL')()); } catch (e) { return 'FULL'; } };
  let why = '', lastSongKey = null, listRunner = null, deckRunner = null, src = 'list', deckRun = null;   // src: bộ chạy đang/đã dùng gần nhất; deckRun: bản chụp bộ bài lúc Bắt đầu

  const safeResolve = id => { let r = null; try { r = fn('resolve', () => null)(id); } catch (e) { r = null; } return r && r.clip ? r : null; };
  const toInfo = r => (r ? { type: r.type, loop: r.clip.loop === true, missing: false } : null);
  /** Đưa một clip đã tra lên LED. true = đã lên (hoặc đang hiện đúng clip đó). */
  function takeResolved(r, fx) {
    let onAir = ''; try { onAir = String(fn('onAir', () => '')() || ''); } catch (e) { onAir = ''; }
    if (onAir && onAir === r.clip.id) {
      if (!(r.type === 'local' && r.clip.loop === false)) return true;   // đang hiện đúng clip này và không cần chạy lại từ đầu
      try { fn('toK', () => false)(); } catch (e) { /* bỏ qua */ }        // video không lặp đã chạy hết: về Karaoke (cắt) rồi lên lại để chạy từ đầu
    }
    return !!fn('play', () => null)(r.clip, fx);
  }
  const getClip = id => toInfo(safeResolve(id));
  const take = (clipId, fx) => { const r = safeResolve(clipId); return r ? takeResolved(r, fx) : false; };

  // ---- bộ bài: mục = lá bài (id lá), tra lá bài trong bản chụp rồi tra clip / mẫu của lá
  const cardResolve = id => {
    const c = deckRun && deckRun.cards.get(id); if (!c) return null;
    let r = null; try { r = fn('resolveCard', () => null)(c); } catch (e) { r = null; }
    return r && r.clip ? r : null;
  };
  const getCard = id => toInfo(cardResolve(id));
  const nextOfCard = id => { const r = id ? cardResolve(id) : null; return r && r.clip && r.clip.id != null ? String(r.clip.id) : ''; };   // UX.3: lá kế -> id clip trong lưới (để tô «TIẾP»)
  function takeCard(id, fx) {
    const r = cardResolve(id); if (!r) return false;
    if (!takeResolved(r, fx)) return false;
    deckRun.air.set(id, String(r.clip.id));   // id clip trên Bàn LED: cửa sổ TV báo `ended` theo id này
    try { fn('onCard', () => {})(deckRun.deckId, id); } catch (e) { /* đánh dấu lỗi không làm hỏng bộ chạy */ }
    return true;
  }

  const cur = () => (src === 'deck' ? deckRunner : listRunner);
  const active = () => (deckRunner.state().running ? deckRunner : listRunner.state().running ? listRunner : null);
  const view = () => {
    const s = cur().state(), deck = src === 'deck';
    return {
      running: s.running, total: s.total, index: s.index, clipId: deck ? '' : s.clipId, nextClipId: deck ? nextOfCard(s.nextClipId) : s.nextClipId, waitingEnded: s.waitingEnded, holding: s.locked === true, mcLocked: isMcOn(), cycle: s.cycle, reason: s.running ? '' : (why || s.reason || ''),
      source: src, deckId: deck && deckRun ? deckRun.deckId : '', deckName: deck && deckRun ? deckRun.name : '', cardId: deck ? s.clipId : '', ignored: deck && deckRun ? deckRun.ignored : 0
    };
  };
  const emit = () => { try { fn('onState', () => {})(view()); } catch (e) { /* người nghe lỗi không làm hỏng bộ chạy */ } };
  const mk = extra => A.createRunner(Object.assign({ normFx, locked: isMcOn, onState: emit, now: env.now, setTimer: env.setTimer, clearTimer: env.clearTimer, seed: env.seed }, extra));
  listRunner = mk({
    config: () => fn('getConfig', () => null)(), getClip, take,
    onSkip: (it, w) => { try { fn('onSkip', () => {})({ clipId: it.clipId, why: w }); } catch (e) { /* bỏ qua */ } }
  });
  deckRunner = mk({
    idOk: A.CARD_ID_OK, config: () => (deckRun ? deckRun.cfg : null), getClip: getCard, take: takeCard,
    onSkip: (it, w) => { const c = deckRun && deckRun.cards.get(it.clipId); try { fn('onSkip', () => {})({ clipId: '', cardId: it.clipId, name: c ? c.label : '', why: w, source: 'deck' }); } catch (e) { /* bỏ qua */ } }
  });

  const refuse = () => {
    if (getMode() === 'KARAOKE') return { ok: false, reason: 'nomode' };
    if (isMcOn()) return { ok: false, reason: 'mc' };
    return null;
  };
  return {
    get() { return { config: A.normConfig(fn('getConfig', () => null)(), normFx), state: view() }; },
    set(cfg) { return fn('setConfig', c => c)(cfg); },
    start() {
      if (active()) return { ok: false, reason: 'running' };
      const no = refuse(); if (no) return no;
      why = ''; src = 'list';
      return listRunner.start();
    },
    /** Chạy các lá clip / tpl của một bộ bài. Lý do từ chối thêm: 'nodeck' (không có bộ bài đó), 'nocards' (bộ không có lá clip/tpl nào; kèm ignored). */
    startDeck(deckId) {
      if (active()) return { ok: false, reason: 'running' };
      const no = refuse(); if (no) return no;
      let d = null; try { d = fn('getDeck', () => null)(typeof deckId === 'string' ? deckId : ''); } catch (e) { d = null; }
      if (!d || !Array.isArray(d.cards)) return { ok: false, reason: 'nodeck' };
      const r = A.itemsFromDeck(d);
      if (!r.items.length) return { ok: false, reason: 'nocards', ignored: r.ignored };
      const lc = A.normConfig(fn('getConfig', () => null)(), normFx);   // chung chuyển cảnh + Lặp lại với danh sách; không trộn
      deckRun = { deckId: String(d.id), name: String(d.name || ''), cards: new Map(d.cards.filter(c => c && typeof c.id === 'string').map(c => [c.id, c])), air: new Map(), ignored: r.ignored, cfg: { items: r.items, fx: lc.fx, loop: lc.loop, shuffle: false } };
      why = ''; src = 'deck';
      const res = deckRunner.start();
      return res.ok ? { ok: true, ignored: r.ignored, total: r.items.length } : res;
    },
    stop(reason) { const r = active(); if (!r) return { ok: false, reason: 'idle' }; why = reason === 'karaoke' || reason === 'nomode' ? reason : 'stopped'; r.stop(); return { ok: true }; },
    next() {
      const r = active(); if (!r) return { ok: false, reason: 'idle' };
      if (isMcOn()) return { ok: false, reason: 'mc' };
      return r.next() ? { ok: true } : { ok: false, reason: 'idle' };
    },
    ended(clipId) {
      if (typeof clipId !== 'string' || clipId === '') return false;
      if (deckRunner.state().running) { const id = deckRunner.state().clipId; return !!(deckRun && id && deckRun.air.get(id) === clipId) && deckRunner.ended(id); }
      return listRunner.ended(clipId);
    },
    /** Bài karaoke mới (lệnh `load`): trả true nếu đã dừng Tự chạy vì bài mới. */
    onNewSong(key, enabled) {
      if (key == null || key === '') return false;
      key = String(key);
      const isNew = key !== lastSongKey; lastSongKey = key;
      const r = active();
      if (!isNew || enabled === false || !r) return false;
      why = 'karaoke'; r.stop(); return true;
    },
    onMode(mode) { const r = active(); if (String(mode) === 'KARAOKE' && r) { why = 'nomode'; r.stop(); return true; } return false; },
    view,
    dispose() { const r = active(); if (r) { why = 'stopped'; r.stop(); } }
  };
}

module.exports = { createAutoRunCtl };

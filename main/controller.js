'use strict';
const SEARCH_CAP = 5000;
const { EventEmitter } = require('events');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { ApiError, thumb, ID_RE } = require('./util');
const resolver = require('./resolver');
const searchSvc = require('./search');
const localfiles = require('./localfiles');
const { freeMsg } = require('./licensegate');
const { SungList } = require('./sung');   // U13.2: danh sách «Đã hát»
const trackmeta = require('./trackmeta');
const cliptrim = require('./cliptrim');   // U13.1: điểm vào/ra (giây) dùng chung với clip; ở đây áp cho bài nhạc/video trong máy của hàng đợi

const S = { IDLE: 'IDLE', RESOLVING: 'RESOLVING', PLAYING: 'PLAYING', PAUSED: 'PAUSED', ERROR: 'ERROR' };

const sleep = ms => new Promise(r => setTimeout(r, ms));

// MC nói: nhạc hạ xuống nhanh (0,3 giây), trở lại chậm hơn (0,8 giây) cho tự nhiên
const DUCK_DOWN_MS = 300, DUCK_UP_MS = 800;
const SFX_DUCK_WATCHDOG_MS = 180000; // phòng cửa sổ phát bị đóng đột ngột lúc hiệu ứng đang chạy: tự trả nhạc sau 3 phút
// Nút giữ (phím M / nhấn giữ trên điện thoại) mà quên nhả thì tự trả nhạc sau chừng này; bên giữ gửi lại tín hiệu mỗi ~12 giây
const UNDO_MS = 10000;   // T4: thời gian còn hoàn tác được sau khi xoá khỏi hàng đợi
const DUCK_WATCHDOG_MS = 45000;
const lockedError = () => new ApiError(423, 'LOCKED', 'Âm lượng đang khoá');

function newItem(o) {
  return {
    itemId: crypto.randomUUID(), videoId: o.videoId, title: o.title, channel: o.channel || '',
    durationSec: o.durationSec | 0, addedBy: o.addedBy || null, addedAt: Date.now(),
    status: 'PENDING', source: o.source || 'USER', local: o.local || null, // local = đường dẫn file trong máy
    trim: o.local ? trimOf(o.trim) : null,   // U13.1: { in?, out? } giây, chỉ bài trong máy; null = phát cả bài
    ...(o.local ? trackmeta.of(o) : {})   // T7: vol, note — chỉ khi khác mặc định
  };
}
/** U13.1: chuẩn hoá điểm vào/ra của bài trong máy -> { in?, out? } (chỉ khoá khác 0) hoặc null (phát cả bài). `duration` (giây) nếu đã biết. */
function trimOf(raw, duration) {
  const t = cliptrim.normTrim(raw, duration), r = {};
  if (t.in > 0) r.in = t.in;
  if (t.out > 0) r.out = t.out;
  return r.in !== undefined || r.out !== undefined ? r : null;
}
const trimInMs = it => (it && it.local && it.trim && it.trim.in > 0 ? Math.round(it.trim.in * 1000) : 0);
const trimOutMs = it => (it && it.local && it.trim && it.trim.out > 0 ? Math.round(it.trim.out * 1000) : 0);

function itemJson(it) {
  return {
    itemId: it.itemId, videoId: it.videoId, title: it.title, channel: it.channel,
    thumbnailUrl: it.local ? '' : thumb(it.videoId), local: !!it.local, durationSec: it.durationSec, addedBy: it.addedBy,
    addedAtEpochMs: it.addedAt, status: it.status, source: it.source,
    ...(it.local ? trackmeta.of(it) : {}),   // T7
    ...(it.local && it.trim ? { trim: { ...it.trim } } : {})   // U13.1: chỉ khi có cắt đoạn (R2: không đổi dữ liệu cũ)
  };
}

/**
 * Bộ não: hàng đợi + máy trạng thái phát. Việc phát video thật nằm ở cửa sổ (renderer):
 *  - controller phát lệnh qua sự kiện 'player' ({type:'load'|'pause'|'resume'|'seek'|'volume'|'stop'})
 *  - cửa sổ báo lại bằng playerEvent(kind,key,a,b): started | ended | error | pos
 */
class Controller extends EventEmitter {
  /** downloads: DownloadLibrary (bài YouTube đã tải sẵn về máy) hoặc null. Có thể gắn sau bằng setDownloads(). */
  constructor(settings, store, seedFile, downloads) {
    super();
    this.settings = settings;
    this.downloads = downloads || null;
    this.offlineKey = null; // itemId của bài đang phát từ file đã tải (item.local vẫn null để thẻ bài giữ thông tin YouTube)
    this.store = store;
    this.seedFile = seedFile;
    this.queue = [];
    this.sung = new SungList(store);   // U13.2: 100 bài vừa hát (lưu riêng, không phụ thuộc «khôi phục hàng đợi»)
    this.current = null;
    this.state = S.IDLE;
    this.queueVersion = 0;
    this.queueLimit = () => Infinity;   // K10: main.js gắn giới hạn bản Free (licensegate)
    this.cheerLimit = () => Infinity;   // K11: main.js gắn giới hạn bản Free
    this.volume = 100;
    this.seq = 0;
    this.karaoke = false;
    this.searchCtx = null;     // { q, karaoke, filters } của lần tìm đang xem (xem searchBegin)
    this.searchFilters = [];   // chip lọc Karaoke đang bật (id trong search.FILTER_CHIPS, tối đa 3). Không lưu qua lần mở app, giống nút Karaoke.
    this.repeat = false;
    this.repeatList = false;   // S3.5b: hát hết bài thì đưa bài đó về cuối hàng đợi (không lưu qua lần mở app, như «Lặp bài»)
    this.stopAtEnd = false;    // T3: «Hết bài: Dừng» (không lưu qua lần mở app)
    this.holdNext = false;     // T3: vừa dừng ở cuối bài, chờ người bấm
    this.history = [];         // S3.7b: bài người dùng vừa rời (cho nút ⏮), chỉ trong phiên chạy
    this.favVersion = 0;
    this.dlVer = 0;          // tăng mỗi khi danh sách bài đã tải đổi: giao diện thấy số này đổi thì lấy lại danh sách mã
    // âm lượng "mềm" (nhân thêm vào âm lượng chính): MC nói + fade out
    this.outputBlocked = false; this.softResume = false;   // T1: mất loa ra
    this.duck = false; this.duckWd = null;
    this.sfxDuck = false; this.sfxDuckWd = null; // hạ nhạc tự động khi hiệu ứng âm thanh riêng đang phát (độc lập với nút MC)
    this.fading = false; this.fadedOut = false; this.fadeTimer = null;

    this.sources = [];
    this.srcIdx = 0;
    this.lastItemId = null;
    this.reresolved = false;
    this.stallRetries = 0;
    this.consecutiveFails = 0;
    this.streamFailStreak = 0;
    this.halted = false;
    this.userPaused = false;
    this.forceIframeItem = null;
    this.fallbackHint = false;
    this.netWait = false;
    this.usingIframe = false;
    this.playerAttached = false; // có cửa sổ nào đang giữ trình phát hay chưa
    this.pos = 0;
    this.dur = 0;
    this.prefetchedId = null;
    this.startTimer = null;
    this.retryTimer = null;
    this.playToken = 0;

    this.seedPool = [];
    this.seedFilling = false;
    this.lastSeedId = null;

    this.errorSeq = 0; this.errCode = ''; this.errMsg = '';
    this.lastActor = null; this.lastActorAt = 0;
    this.lastPos = -1; this.lastPosChangeAt = 0;

    this.search = { version: 0, query: '', source: '', results: [], hasMore: false, page: 0, loading: false, error: null, real: '' };
    this.ui = { seq: 0, state: S.IDLE, nowTitle: null, nextText: null, iframe: false, noCurrent: true, message: null };
  }

  start() {
    this.restore();
    this.sung.load();
    this.tickTimer = setInterval(() => { try { this.tick(); } catch (e) { /* watchdog không được chết */ } }, 1000);
    this.startNext();
  }
  stop() { clearInterval(this.tickTimer); clearTimeout(this.duckWd); clearTimeout(this.sfxDuckWd); clearTimeout(this.fadeTimer); }

  // ---------------------------------------------------------------- tìm kiếm dùng chung TV <-> remote
  searchBegin(q, source) {
    const o = this.search;
    // nhớ Karaoke + chip lúc bắt đầu tìm: các trang cuộn tải thêm của lần tìm này phải dùng đúng bộ này, đổi chip giữa chừng không làm lẫn kết quả
    this.searchCtx = { q, karaoke: this.karaoke, filters: this.searchFilters.slice() };
    this.search = { version: o.version + 1, query: q, source, results: [], hasMore: false, page: 0, loading: true, error: null, real: this.realQuery(q) };
    this.emit('search', this.search);
  }
  /** Câu tìm THẬT gửi lên YouTube (câu gõ + từ khoá chip + chữ karaoke) cho câu `q`: theo bộ Karaoke/chip đã nhớ lúc searchBegin (GĐ12.11). Chỉ để hiển thị. */
  realQuery(q) {
    const c = this.searchCtx && this.searchCtx.q === q ? this.searchCtx : null;
    return searchSvc.buildQuery(q, c ? c.karaoke : this.karaoke, c ? c.filters : this.searchFilters);
  }
  searchLoadingMore() {
    this.search = { ...this.search, version: this.search.version + 1, loading: true, error: null };
    this.emit('search', this.search);
  }
  searchDone(q, source, page, hits, hasMore) {
    const o = this.search;
    let list = hits;
    if (page > 0 && o.query === q) { const have = new Set(o.results.map(x => x.videoId)); list = o.results.concat(hits.filter(h => !have.has(h.videoId))); }
    // Cuộn kiểu YouTube: không giới hạn thực tế (trần 5000 bài chỉ để giữ app nhẹ)
    this.search = { version: o.version + 1, query: q, source, results: list.slice(0, SEARCH_CAP), hasMore: hasMore && list.length < SEARCH_CAP, page, loading: false, error: null, real: this.realQuery(q) };
    this.emit('search', this.search);
  }
  /** Đặt cả danh sách kết quả một lượt (dùng cho "tất cả video của kênh": đổ dần về, không giới hạn 300 bài như tìm thường). */
  searchSet(q, source, list, loading, cap) {
    const o = this.search;
    this.search = { version: o.version + 1, query: q, source, results: list.slice(0, cap || SEARCH_CAP), hasMore: false, page: 0, loading: !!loading, error: null, real: this.realQuery(q) };
    this.emit('search', this.search);
  }
  searchFail(q, source, msg) {
    const o = this.search;
    this.search = { version: o.version + 1, query: q, source, results: o.query === q ? o.results : [], hasMore: o.query === q && o.results.length > 0 ? o.hasMore : false, page: o.page, loading: false, error: msg, real: this.realQuery(q) };
    this.emit('search', this.search);
  }
  async runSearch(q, page, source, opts) {
    // dùng cho cả TV lẫn remote; trả về { hits, hasMore }
    // opts.noFilters: tìm theo tên kênh thì không ghép chip ("tone nam"... làm kênh không ra bài)
    // trang > 0 của đúng lần tìm đang xem: dùng bộ Karaoke + chip đã nhớ lúc searchBegin (trang đầu luôn dùng giá trị hiện tại)
    const c = page > 0 && this.searchCtx && this.searchCtx.q === q ? this.searchCtx : null;
    const karaoke = c ? c.karaoke : this.karaoke, filters = c ? c.filters : this.searchFilters;
    return searchSvc.search(q, page, karaoke, opts && opts.noFilters ? [] : filters);
  }

  setDownloads(lib) { this.downloads = lib || null; this.prefetchedId = null; }

  setKaraoke(on) { this.karaoke = !!on; this.emit('karaoke', this.karaoke); }
  /** Đặt các chip lọc Karaoke (ghi đè cả danh sách). Id lạ/trùng bị bỏ, tối đa MAX_FILTERS chip. Chỉ báo khi thật sự đổi. Trả về danh sách đã làm sạch. */
  setSearchFilters(ids) {
    const next = searchSvc.normFilters(ids);
    if (next.length !== this.searchFilters.length || next.some((x, i) => x !== this.searchFilters[i])) {
      this.searchFilters = next;
      this.emit('searchFilters', next.slice());
    }
    return this.searchFilters.slice();
  }
  /** K11: số lượt đã gửi hôm nay. Lùi ngày máy không làm đếm lại (chỉ sang ngày MỚI HƠN mới về 0). */
  cheerToday(now = new Date()) {
    const d = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
    const c = this.store.get('cheerCount', null);
    return c && typeof c.d === 'string' && c.d >= d ? { d: c.d, n: c.n | 0 } : { d, n: 0 };
  }
  /** Lượt cổ vũ còn lại hôm nay; null = không giới hạn. */
  cheerLeft(now) { const max = this.cheerLimit(); return max === Infinity ? null : Math.max(0, max - this.cheerToday(now).n); }
  /** Gửi một hiệu ứng cổ vũ (cả nút trên máy tính và điện thoại đi qua đây). false = bản Free đã hết lượt hôm nay. */
  react(id, now) {
    const left = this.cheerLeft(now);
    if (left === 0) { this.emit('limit', 'cheerPerDay'); return false; }
    if (left !== null) { const c = this.cheerToday(now); this.store.set('cheerCount', { d: c.d, n: c.n + 1 }); this.publish(); }
    this.emit('reaction', id);
    return true;
  }
  // hiệu ứng âm thanh riêng: remote/máy tính gọi, main.js lắng nghe rồi phát
  sfx(id) { this.emit('sfx', String(id)); }
  sfxStop() { this.emit('sfx-stop'); }
  message(sender, text) { this.emit('message', { sender, text }); }
  /** Danh sách bài đã tải vừa đổi (tải xong, quét lại, bài hỏng bị bỏ): báo giao diện lấy lại. */
  noteDownloadsChanged() { this.dlVer++; }
  noteFavsChangedByRemote() { this.favVersion++; this.emit('favs'); }
  bumpFavVersion() { this.favVersion++; }
  catsChanged() { this.emit('cats'); }
  noteActor(by) { this.lastActor = by || null; this.lastActorAt = Date.now(); }
  lastActorName() { return (this.lastActor || '').trim() || null; }

  // ---------------------------------------------------------------- lệnh
  pendingVideoIds() {
    const s = new Set(this.queue.map(i => i.videoId));
    if (this.current && this.current.source === 'USER') s.add(this.current.videoId);
    return s;
  }

  /** Trả về 0 = phát ngay, 1 = vào hàng đợi, 2 = đã có, 3 = đầy. */
  addFromTv(videoId, title, channel, durationSec, priority) {
    const idle = !this.current || this.current.source === 'SEED';
    try {
      if (idle) {
        this.add(videoId, title, channel, durationSec, 'TV', 'next', true, null, true);
        if (this.current && this.current.videoId !== videoId) this.skip();
        return 0;
      }
      this.add(videoId, title, channel, durationSec, 'TV', priority ? 'next' : 'end', false);
      return 1;
    } catch (e) {
      if (e.code === 'QUEUE_FULL' || e.code === 'FREE_QUEUE_LIMIT') return 3;
      return 2;
    }
  }

  /** File trong máy: giống addFromTv (0 = phát ngay, 1 = vào hàng đợi, 2 = đã có, 3 = đầy). Đường dẫn do tiến trình chính kiểm tra trước. */
  addLocalFromTv(filePath, priority) {
    const id = localfiles.idFor(filePath), title = localfiles.titleOf(filePath);
    const idle = !this.current || this.current.source === 'SEED';
    try {
      if (idle) {
        this.add(id, title, '', 0, 'TV', 'next', true, filePath, true);
        if (this.current && this.current.videoId !== id) this.skip();
        return 0;
      }
      this.add(id, title, 'Trong máy', 0, 'TV', priority ? 'next' : 'end', false, filePath);
      return 1;
    } catch (e) {
      if (e.code === 'QUEUE_FULL' || e.code === 'FREE_QUEUE_LIMIT') return 3;
      return 2;
    }
  }
  /** "Phát ngay": đưa lên đầu hàng đợi rồi chuyển bài (cho phép phát lại dù bài đã có trong hàng đợi). */
  playLocalNow(filePath) {
    const id = localfiles.idFor(filePath);
    if (this.current && this.current.videoId === id) { this.replayCurrent(); return 0; }
    const dup = this.queue.find(i => i.videoId === id);
    if (dup) { this.playNow(dup.itemId); return 0; }
    try { this.add(id, localfiles.titleOf(filePath), 'Trong máy', 0, 'TV', 'next', true, filePath, true); } catch (e) { return 3; }
    if (this.current && this.current.videoId !== id) this.skip();
    return 0;
  }
  /** "Phát ngay" đúng bài đang phát: phát lại từ đầu (và bỏ tạm dừng), không thêm bản sao vào hàng đợi. */
  replayCurrent() { this.restart(); if (this.userPaused) this.resume(); }
  /** Bài YouTube "phát ngay" (dùng cho lá bài kịch bản): giống playLocalNow. 0 = ổn, 3 = hàng đợi đầy. */
  playYoutubeNow(videoId, title, channel, durationSec) {
    if (this.current && this.current.videoId === videoId) { this.replayCurrent(); return 0; }
    const dup = this.queue.find(i => i.videoId === videoId);
    if (dup) { this.playNow(dup.itemId); return 0; }
    try { this.add(videoId, title, channel, durationSec | 0, 'TV', 'next', true, null, true); } catch (e) { return 3; }
    if (this.current && this.current.videoId !== videoId) this.skip();
    return 0;
  }

  /** K10: đã đủ số bài chờ của bản Free chưa (bài được phát ngay thì không tính là chờ). */
  freeQueueFull() { return (!!this.current || this.holdNext) && !this.halted && this.queue.length >= this.queueLimit(); }

  /** playsNow = bài này được chuyển sang phát ngay (không phải chờ). Lặp danh sách và nút ⏮ không đi qua đây nên không bị chặn. */
  add(videoId, title, channel, durationSec, addedBy, position, force, local, playsNow) {
    if (this.queue.length >= 200) throw new ApiError(409, 'QUEUE_FULL', 'Queue is full');
    if (!force && this.queue.some(i => i.videoId === videoId)) throw new ApiError(409, 'DUPLICATE_PENDING', 'Already in queue');
    if (!playsNow && this.freeQueueFull()) { this.emit('limit', 'queue'); throw new ApiError(409, 'FREE_QUEUE_LIMIT', freeMsg('queue')); }
    const noTitle = !title || !String(title).trim();
    const item = newItem({
      videoId, title: noTitle ? 'YouTube · ' + videoId : String(title).slice(0, 500),
      channel: String(channel || '').slice(0, 200), durationSec, addedBy: addedBy ? String(addedBy).slice(0, 40) : null, local: local || null
    });
    if (position === 'next') this.queue.unshift(item); else this.queue.push(item);
    const wasHalted = this.halted;
    if (wasHalted) { this.halted = false; this.consecutiveFails = 0; }
    this.bump();
    if ((!this.current && (!this.holdNext || playsNow)) || wasHalted) this.startNext();
    if (noTitle) {
      resolver.meta(videoId).then(m => {
        if (m && m.title) { item.title = m.title; item.channel = m.channel; item.durationSec = m.durationSec; this.bump(); }
      }).catch(() => {});
    }
    return item;
  }

  findQ(itemId) {
    const i = this.queue.findIndex(x => x.itemId === itemId);
    if (i < 0) throw new ApiError(404, 'ITEM_NOT_FOUND', 'Item not found');
    return i;
  }
  remove(itemId) {
    if (this.current && this.current.itemId === itemId) { this.skip(); return; }
    const index = this.findQ(itemId);
    const [item] = this.queue.splice(index, 1);
    this.rememberRemoved(item, index);
    this.bump();
  }
  /** T4: giữ các bài vừa xoá khỏi hàng đợi trong 10 giây để «Hoàn tác». */
  rememberRemoved(item, index) {
    const now = Date.now();
    this.removed = (this.removed || []).filter(r => now - r.at <= UNDO_MS);
    this.removed.push({ item, index, at: now });
  }
  /** Trả bài vừa xoá về đúng chỗ, không tự phát. 'ok' | 'expired' | 'dup' (bài đã có lại) | 'full'. */
  undoRemove(itemId) {
    const list = this.removed || [], i = list.findIndex(r => r.item.itemId === itemId);
    if (i < 0) return 'expired';
    const { item, index, at } = list[i];
    if (Date.now() - at > UNDO_MS) { list.splice(i, 1); return 'expired'; }
    if ((this.current && this.current.videoId === item.videoId) || this.queue.some(x => x.videoId === item.videoId)) { list.splice(i, 1); return 'dup'; }
    if (this.queue.length >= 200 || this.freeQueueFull()) return 'full';
    list.splice(i, 1);
    this.queue.splice(Math.min(index, this.queue.length), 0, item);
    this.bump();
    return 'ok';
  }
  prioritize(itemId) {
    const it = this.queue.splice(this.findQ(itemId), 1)[0];
    this.queue.unshift(it);
    this.bump();
  }
  reorder(itemId, newIndex) {
    const it = this.queue.splice(this.findQ(itemId), 1)[0];
    this.queue.splice(Math.min(Math.max(0, newIndex | 0), this.queue.length), 0, it);
    this.bump();
  }
  playNow(itemId) {
    const it = this.queue.splice(this.findQ(itemId), 1)[0];
    if (this.current) this.current.status = 'DONE';
    this.remember(this.current);
    this.halted = false; this.consecutiveFails = 0;
    this.queueVersion++;
    this.persist();
    this.playItem(it, 0);
  }
  skip() { this.halted = false; this.consecutiveFails = 0; this.startNext(); }
  remember(it) { if (it && it.source === 'USER') { this.history.push(it); if (this.history.length > 30) this.history.shift(); } }
  /** S3.7b ⏮: đã hát quá 5 giây (hoặc không có bài trước) thì về đầu bài; không thì quay lại bài trước, bài đang hát xuống đầu hàng đợi. */
  previous() {
    const cur = this.current;
    if (!this.history.length || (cur && this.pos > trimInMs(cur) + 5000)) { if (cur) this.restart(); return false; }
    const copy = x => newItem({ videoId: x.videoId, title: x.title, channel: x.channel, durationSec: x.durationSec, addedBy: x.addedBy, source: x.source, local: x.local, trim: x.trim, vol: x.vol, note: x.note });
    const it = copy(this.history.pop());
    if (cur) this.queue.unshift(copy(cur));
    this.halted = false; this.consecutiveFails = 0;
    this.queueVersion++;
    this.persist();
    this.playItem(it, 0);
    return true;
  }
  /** S3.7b ■: dừng và về đầu bài (không bỏ bài). */
  halt() { if (!this.current) return; this.pause(); this.restart(); }
  pause() { this.userPaused = true; this.applyPause(); this.fadeCancel(0); }
  resume() {
    if (this.outputBlocked) { this.emit('outputBlocked'); return; }   // T1: đang mất loa thì không phát ra loa khác
    this.userPaused = false;
    if (this.holdNext && !this.current) { this.skip(); return; }   // T3: đang dừng ở cuối bài, bấm Phát = sang bài kế
    this.applyResume();
  }
  /** T1: loa ra biến mất -> tạm dừng, giữ nguyên vị trí; lần Phát sau vào dần 2 giây. */
  blockOutput() {
    this.outputBlocked = true;
    if (!this.current) return;
    this.softResume = true; this.userPaused = true; this.fadeCancel(0); this.applyPause(); this.publish();
  }
  unblockOutput() { this.outputBlocked = false; }
  restart() { this.cmd({ type: 'seek', ms: trimInMs(this.current) }); }
  /** Lặp lại: hết bài thì phát lại chính bài đang phát thay vì sang bài kế. */
  setRepeat(on) { this.repeat = !!on; this.publish(); return this.repeat; }

  /** S3.5b: lặp cả danh sách. */
  setStopAtEnd(on) { this.stopAtEnd = !!on; if (!this.stopAtEnd) this.holdNext = false; this.publish(); return this.stopAtEnd; }
  /** T3: kết thúc bài đang phát mà không sang bài kế; hàng đợi giữ nguyên. */
  stopHere() {
    this.clearTimers(); this.playToken++;
    if (this.current) this.current.status = 'DONE';
    this.remember(this.current);
    this.current = null; this.state = S.IDLE; this.usingIframe = false; this.pos = 0; this.dur = 0; this.holdNext = true;
    this.cmd({ type: 'stop' }); this.bump();
  }

  /** S3.5b: lặp cả danh sách. */
  setRepeatList(on) { this.repeatList = !!on; this.publish(); return this.repeatList; }

  setMaxHeight(h) {
    const v = h <= 360 ? 360 : h <= 480 ? 480 : h <= 720 ? 720 : 1080;
    if (v === this.settings.maxHeight) return;
    this.settings.maxHeight = v;
    this.prefetchedId = null;
    const cur = this.current;
    if (cur && !cur.local && !this.isOffline(cur) && !this.usingIframe && (this.state === S.PLAYING || this.state === S.PAUSED)) this.playItem(cur, this.pos);
    else this.publish();
    this.prefetchHead();
  }

  // ---------------------------------------------------------------- MC nói (hạ nhạc) + fade vào/ra
  /** Hệ số nhân âm lượng khi KHÔNG đang fade: 1 bình thường, duckLevel% khi MC nói. */
  gainTarget() { return (this.duck || this.sfxDuck) ? Math.min(100, Math.max(0, this.settings.duckLevel)) / 100 : 1; }
  /** Hệ số hiện tại (cho cửa sổ vừa mở): đang/đã fade out thì 0. */
  currentGain() { return this.fading || this.fadedOut ? 0 : this.gainTarget(); }
  fadeInMs() { return Math.max(0, this.settings.fadeInSec) * 1000; }
  applyGain(ms) {
    if (this.fading || this.fadedOut) return; // đang fade out thì không chen vào
    this.cmd({ type: 'gain', target: this.gainTarget(), ms });
  }
  /** Bật/tắt MC. momentary = kiểu giữ nút (có hẹn giờ an toàn phòng khi quên nhả). */
  setDuck(on, momentary) {
    on = !!on;
    clearTimeout(this.duckWd); this.duckWd = null;
    if (on && momentary) this.duckWd = setTimeout(() => { this.duckWd = null; this.setDuck(false); }, DUCK_WATCHDOG_MS);
    if (on === this.duck) return this.duck;
    const before = this.gainTarget();
    this.duck = on;
    if (this.gainTarget() !== before) this.applyGain(on ? DUCK_DOWN_MS : DUCK_UP_MS); // hiệu ứng riêng đang hạ sẵn thì không cần gửi lại
    this.publish();
    return this.duck;
  }
  /**
   * Hiệu ứng âm thanh riêng đang phát -> hạ nhạc (cùng mức duckLevel với nút MC); hết thì trả nhạc.
   * Không đụng tới cờ `duck` của MC: MC đang giữ thì hiệu ứng hết, nhạc vẫn nhỏ; không hiện chữ "MC nói".
   */
  setSfxDuck(on) {
    on = !!on;
    clearTimeout(this.sfxDuckWd); this.sfxDuckWd = null;
    if (on) this.sfxDuckWd = setTimeout(() => { this.sfxDuckWd = null; this.setSfxDuck(false); }, SFX_DUCK_WATCHDOG_MS);
    if (on === this.sfxDuck) return this.sfxDuck;
    const before = this.gainTarget();
    this.sfxDuck = on;
    if (this.gainTarget() !== before) this.applyGain(on ? DUCK_DOWN_MS : DUCK_UP_MS);
    return this.sfxDuck;
  }
  /** Đổi mức hạ nhạc trong cài đặt khi đang hạ. */
  refreshGain() { this.applyGain(400); this.publish(); }
  /** Bấm lần 1: nhạc nhỏ dần rồi dừng. Bấm lại giữa chừng: huỷ. Trả về 'start' | 'cancel' | 'none'. */
  fadeOut() {
    if (this.fading) { this.fadeCancel(600); return 'cancel'; }
    if (this.state !== S.PLAYING) return 'none';
    const ms = Math.max(1, this.settings.fadeOutSec) * 1000;
    this.fading = true;
    this.cmd({ type: 'gain', target: 0, ms });
    this.fadeTimer = setTimeout(() => {
      this.fadeTimer = null;
      if (!this.fading) return;
      this.fading = false; this.fadedOut = true;
      this.userPaused = true; this.applyPause(); // dừng hẳn; bấm Phát sẽ vào lại bằng fade in
      this.publish();
    }, ms + 100);
    this.publish();
    return 'start';
  }
  fadeCancel(ms) {
    clearTimeout(this.fadeTimer); this.fadeTimer = null;
    if (!this.fading) return;
    this.fading = false;
    this.applyGain(ms);
    this.publish();
  }
  /** Nạp bài mới: bỏ trạng thái fade cũ. */
  fadeReset() {
    clearTimeout(this.fadeTimer); this.fadeTimer = null;
    this.fading = false; this.fadedOut = false;
  }

  /** Khoá Master (GĐ15.1): true thì mọi đường đổi âm lượng (phím, thanh gạt, điện thoại) bị chặn bằng lỗi LOCKED. */
  isVolumeLocked() { return !!this.settings.masterLock; }
  /** Bật/tắt khoá. Chỉ ghi cài đặt + báo trạng thái, không đụng nhạc, không đổi âm lượng. */
  setMasterLock(on) {
    on = on === true;
    if (on === this.isVolumeLocked()) return on;
    this.settings.masterLock = on;
    this.publish();
    this.emit('masterLock', on);
    return on;
  }
  setVolumeAbs(level) {
    if (this.isVolumeLocked()) throw lockedError();
    this.volume = Math.min(100, Math.max(0, level | 0));
    this.cmd({ type: 'volume', v: this.volume });
    this.publish();
    this.emit('volume', this.volume);
    return this.volume;
  }
  changeVolume(delta) {
    if (this.isVolumeLocked()) throw lockedError();
    return this.setVolumeAbs(this.volume + delta);
  }

  /**
   * U13.1: đặt/bỏ đoạn cần phát của một bài TRONG MÁY (đang phát hoặc đang chờ trong hàng đợi). raw = { in, out } giây; rỗng/0-0 = phát cả bài.
   * -> { ok:true, trim: {in?,out?}|null } | { ok:false, reason:'NOTFOUND'|'NOLOCAL' }. Bài YouTube giữ nguyên (NOLOCAL).
   * Đang phát: nghe ngoài đoạn mới thì tua về điểm vào; đã quá điểm ra thì chuyển sang bài kế ở lần báo vị trí kế tiếp.
   */
  setTrim(itemId, raw) {
    const it = this.current && this.current.itemId === itemId ? this.current : this.queue.find(i => i.itemId === itemId);
    if (!it) return { ok: false, reason: 'NOTFOUND' };
    if (!it.local) return { ok: false, reason: 'NOLOCAL' };
    const D = this.current === it ? (this.dur || 0) / 1000 : (it.durationSec || 0);
    it.trim = trimOf(raw, D);
    if (this.current === it && (this.state === S.PLAYING || this.state === S.PAUSED) && this.pos < trimInMs(it)) { this.pos = trimInMs(it); this.cmd({ type: 'seek', ms: this.pos }); this.lastPosChangeAt = Date.now(); }
    this.bump();
    return { ok: true, trim: it.trim ? { ...it.trim } : null };
  }

  /**
   * T7: đặt âm lượng riêng + ghi chú của một bài TRONG MÁY (đang phát hoặc đang chờ). raw = { vol, note }; vol 100 / note rỗng = bỏ.
   * -> { ok:true, vol?, note? } | { ok:false, reason:'NOTFOUND'|'NOLOCAL' }
   */
  setTrack(itemId, raw) {
    const it = this.current && this.current.itemId === itemId ? this.current : this.queue.find(i => i.itemId === itemId);
    if (!it) return { ok: false, reason: 'NOTFOUND' };
    if (!it.local) return { ok: false, reason: 'NOLOCAL' };
    const next = trackmeta.of(raw);
    if (it.vol === next.vol && it.note === next.note) return { ok: true, ...next };
    delete it.vol; delete it.note; Object.assign(it, next);
    this.bump(); this.emit('track');
    return { ok: true, ...next };
  }

  // ---------------------------------------------------------------- U13.2: «Đã hát»
  sungList() { return this.sung.list(); }
  /** Thêm lại một bài «Đã hát» vào hàng đợi. position 'next' | 'end'. -> { ok, item? } | { ok:false, reason: NOTFOUND|MISSING|DUPLICATE|FULL } */
  sungAdd(id, position, addedBy) {
    const r = this.sung.get(String(id || ''));
    if (!r) return { ok: false, reason: 'NOTFOUND' };
    if (r.local && !fs.existsSync(r.local)) return { ok: false, reason: 'MISSING' };
    try {
      const it = this.add(r.videoId, r.title, r.channel, r.durationSec, addedBy || 'Đã hát', position === 'next' ? 'next' : 'end', false, r.local);
      if (r.local && r.trim) { it.trim = { ...r.trim }; this.bump(); }   // giữ đoạn cắt đã đặt
      if (r.local) this.setTrack(it.itemId, r);   // T7: giữ âm lượng riêng + ghi chú
      return { ok: true, item: itemJson(it) };
    } catch (e) {
      if (e && e.code === 'QUEUE_FULL') return { ok: false, reason: 'FULL' };
      if (e && e.code === 'FREE_QUEUE_LIMIT') return { ok: false, reason: 'FULL', free: true };
      if (e && e.code === 'DUPLICATE_PENDING') return { ok: false, reason: 'DUPLICATE' };
      throw e;
    }
  }
  sungRemove(id) { const ok = this.sung.remove(String(id || '')); if (ok) { this.emit('sung'); this.publish(); } return ok; }
  sungClear() { const n = this.sung.clear(); if (n) { this.emit('sung'); this.publish(); } return n; }

  seekTo(positionMs, deltaMs) {
    if (!this.current || (this.state !== S.PLAYING && this.state !== S.PAUSED)) return;
    let dur = this.dur || (this.current.durationSec || 0) * 1000;
    let target = Math.max(0, positionMs != null ? positionMs : this.pos + (deltaMs || 0));
    if (dur > 0) target = Math.min(target, Math.max(0, dur - 1500));
    const tIn = trimInMs(this.current), tOut = trimOutMs(this.current);   // U13.1: tua chỉ trong đoạn đã cắt
    if (tIn) target = Math.max(target, tIn);
    if (tOut) target = Math.min(target, Math.max(tIn, tOut - 500));
    this.pos = target;
    this.cmd({ type: 'seek', ms: target });
    this.lastPosChangeAt = Date.now();
  }

  forceResume() {
    if (this.outputBlocked) return;
    this.userPaused = false;
    if (this.state === S.PAUSED) this.applyResume();
    else if (this.state === S.PLAYING) this.cmd({ type: 'resume' });
  }

  // ---------------------------------------------------------------- nội bộ
  cmd(c) { this.emit('player', c); }

  applyPause() {
    if (this.state === S.PLAYING) { this.cmd({ type: 'pause' }); this.state = S.PAUSED; this.publish(); }
    else if (this.state === S.RESOLVING) this.publish();
  }
  applyResume() {
    if (this.state === S.PAUSED) {
      if (this.fadedOut) { // vừa fade out xong: vào lại từ im lặng cho êm
        this.fadedOut = false;
        this.cmd({ type: 'gain', target: this.gainTarget(), from: 0, ms: this.fadeInMs() });
      }
      if (this.softResume) { this.softResume = false; this.cmd({ type: 'gain', target: this.gainTarget(), from: 0, ms: 2000 }); }
      this.cmd({ type: 'resume' }); this.state = S.PLAYING; this.publish();
    }
  }

  bump() { this.queueVersion++; this.persist(); this.publish(); this.prefetchHead(); }

  prefetchHead() {
    const next = this.queue[0];
    if (!next || next.local || this.hasOffline(next) || this.prefetchedId === next.videoId || this.settings.backend === 'IFRAME') return;
    this.prefetchedId = next.videoId;
    const id = next.videoId;
    resolver.resolve(id, this.settings.maxHeight).catch(() => { if (this.prefetchedId === id) this.prefetchedId = null; });
  }

  publish() {
    this.seq++;
    const next = this.queue[0];
    const label = next ? next.title + (next.addedBy ? ' · ' + next.addedBy : '') : null;
    this.ui = {
      seq: this.seq, state: this.state, nowTitle: this.current ? this.current.title : null,
      nextText: label, iframe: this.usingIframe, noCurrent: !this.current, message: this.netWait ? 'net' : null
    };
    this.emit('ui', this.ui);
  }

  emitError(code, msg) { this.errorSeq++; this.errCode = code; this.errMsg = msg; }

  clearTimers() {
    clearTimeout(this.startTimer); clearTimeout(this.retryTimer);
    this.startTimer = null; this.retryTimer = null;
  }

  startNext() {
    this.clearTimers();
    this.playToken++;
    if (this.current) this.current.status = 'DONE';
    this.remember(this.current);
    const next = this.queue.length ? this.queue.shift() : this.seedNext();
    if (!next) {
      this.current = null;
      this.state = S.IDLE;
      this.usingIframe = false;
      this.pos = 0; this.dur = 0;
      this.cmd({ type: 'stop' });
      this.bump();
      return;
    }
    this.queueVersion++;
    this.persist();
    this.playItem(next, 0);
    this.prefetchHead();
  }

  seedNext() {
    if (!this.settings.seedAutoplay) return null;
    if (!this.seedPool.length) { this.fillSeed(); return null; }
    const it = this.seedPool.shift();
    this.lastSeedId = it.videoId;
    return it;
  }

  async fillSeed() {
    if (this.seedFilling) return;
    this.seedFilling = true;
    let got = [];
    try { got = await this.loadSeed(); } catch (e) { /* bỏ qua */ }
    this.seedFilling = false;
    if (got.length) {
      this.seedPool.push(...got);
      if (!this.current && !this.queue.length && !this.holdNext) this.startNext();
    } else {
      await sleep(10000);
      if (!this.current && !this.queue.length && !this.holdNext) this.startNext();
    }
  }

  async loadSeed() {
    const out = [];
    const root = JSON.parse(fs.readFileSync(this.seedFile, 'utf8'));
    for (const o of root.videos || []) {
      if (ID_RE.test(o.videoId || '')) out.push(newItem({ videoId: o.videoId, title: o.title || 'YouTube · ' + o.videoId, source: 'SEED' }));
    }
    const qs = (root.queries || []).slice().sort(() => Math.random() - 0.5).slice(0, 2);
    for (const q of qs) {
      try {
        const r = await searchSvc.search(q, 0, false);
        for (const h of r.hits) {
          if (h.durationSec >= 120 && h.durationSec <= 900 && h.videoId !== this.lastSeedId) {
            out.push(newItem({ videoId: h.videoId, title: h.title, channel: h.channel, durationSec: h.durationSec, source: 'SEED' }));
          }
        }
      } catch (e) { /* bỏ qua */ }
    }
    return out.sort(() => Math.random() - 0.5);
  }

  async playItem(item, startMs) {
    this.clearTimers();
    this.fadeReset();
    this.holdNext = false;
    this.softResume = false;
    if (this.outputBlocked) this.userPaused = true;
    const token = ++this.playToken;
    this.current = item;
    item.status = 'RESOLVING';
    this.state = S.RESOLVING;
    this.netWait = false;
    this.sources = []; this.srcIdx = 0;
    this.offlineKey = null;
    if (this.lastItemId !== item.itemId) {
      this.lastItemId = item.itemId; this.reresolved = false; this.stallRetries = 0; this.sameSrcRetry = 0; this.earlyEnds = 0;
    }
    this.lastPos = -1; this.stableFrom = null;
    this.pos = startMs || 0; this.dur = (item.durationSec || 0) * 1000;
    this.publish();

    if (item.local) { this.playLocal(item, startMs || 0, token); return; }
    // Bài đã tải sẵn: phát từ file trong máy (không yt-dlp, không cần mạng). File mất/không đọc được thì phát trực tuyến như thường.
    const off = this.offlineFile(item);
    if (off) {
      const ok = await fs.promises.access(off, fs.constants.R_OK).then(() => true, () => false);
      if (token !== this.playToken) return;
      if (ok) { this.startOffline(item, off, startMs || 0); return; }
      if (this.downloads) { this.downloads.forget(item.videoId); this.noteDownloadsChanged(); }
      resolver.log('FILE ĐÃ TẢI KHÔNG ĐỌC ĐƯỢC ' + item.videoId + ' -> phát trực tuyến');
    }
    const useIframe = this.settings.backend === 'IFRAME' || (this.settings.backend === 'AUTO' && this.forceIframeItem === item.itemId);
    if (useIframe) { this.playIframe(item, startMs || 0); return; }
    this.usingIframe = false;
    this.cmd({ type: 'stop' });
    try {
      const r = await this.resolveWithRetry(item, token);
      if (token !== this.playToken) return;
      this.sources = r.sources; this.srcIdx = 0;
      if (item.title.startsWith('YouTube · ') && r.title) {
        item.title = r.title; item.channel = r.channel; item.durationSec = r.durationSec; this.publish();
      }
      this.startStream(item, startMs || 0);
    } catch (e) {
      if (token !== this.playToken) return;
      if (e instanceof resolver.UnavailableError) { this.lastFail = e; this.failCurrent(item, 'UNAVAILABLE'); }
      else { this.lastFail = e; this.failCurrent(item, 'PLAYBACK_FAILED'); }
    }
  }

  /** File trong máy: không cần yt-dlp, không cần mạng; tiến trình chính đổi nguồn này thành đường dẫn cục bộ (proxy). */
  async playLocal(item, startMs, token) {
    this.usingIframe = false;
    this.cmd({ type: 'stop' });
    try { await fs.promises.access(item.local, fs.constants.R_OK); }
    catch (e) {
      if (token !== this.playToken) return;
      this.lastFail = { message: 'Không mở được file (đã bị xoá/đổi tên hoặc ổ đĩa đã rút): ' + path.basename(item.local) };
      this.failCurrent(item, 'UNAVAILABLE');
      return;
    }
    if (token !== this.playToken) return;
    this.sources = [{ local: item.local, mime: localfiles.mimeOf(item.local), audioOnly: localfiles.kindOf(item.local) === 'audio' }];
    this.srcIdx = 0;
    this.startStream(item, startMs > 0 ? startMs : trimInMs(item));   // U13.1: bắt đầu từ điểm vào (đang nghe dở thì giữ chỗ đang nghe)
  }

  // ---- bài đã tải sẵn ----
  /** Đường dẫn file đã tải của bài YouTube (null nếu chưa tải, file mất, hoặc file này đã hỏng khi phát). */
  offlineFile(item) {
    if (!this.downloads || !item || item.local || item.skipOffline) return null;
    try { return this.downloads.fileFor(item.videoId) || null; } catch (e) { return null; }
  }
  hasOffline(item) { return !!this.offlineFile(item); }
  /** Bài này đang phát từ file đã tải? */
  isOffline(item) { return !!item && this.offlineKey === item.itemId; }

  startOffline(item, file, startMs) {
    if (!this.current || this.current.itemId !== item.itemId) return;
    this.usingIframe = false;
    this.cmd({ type: 'stop' });
    this.offlineKey = item.itemId;
    this.sources = [{ local: file, mime: localfiles.mimeOf(file), audioOnly: localfiles.kindOf(file) === 'audio' }];
    this.srcIdx = 0;
    this.startStream(item, startMs);
  }

  /** File đã tải hỏng / không phát được / đứng hình: bỏ file này, phát trực tuyến tiếp từ vị trí đang nghe. */
  fallbackFromOffline(item, why) {
    const pos = this.pos;
    item.skipOffline = true; this.offlineKey = null;
    if (this.downloads) { this.downloads.forget(item.videoId); this.noteDownloadsChanged(); }
    resolver.log('FILE ĐÃ TẢI LỖI (' + why + ') ' + item.videoId + ' -> phát trực tuyến từ ' + Math.round(pos / 1000) + 's');
    this.playItem(item, pos > 1500 ? pos : 0);
  }

  async resolveWithRetry(item, token) {
    const c = resolver.cached(item.videoId, this.settings.maxHeight);
    if (c) return c;
    let attempt = 0;
    for (;;) {
      try {
        return await resolver.resolve(item.videoId, this.settings.maxHeight);
      } catch (e) {
        if (e instanceof resolver.UnavailableError) throw e;
        attempt++;
        if (attempt >= 2 || token !== this.playToken) throw e;
        await sleep(500);
      }
    }
  }

  startStream(item, startMs) {
    if (!this.current || this.current.itemId !== item.itemId) return;
    const s = this.sources[this.srcIdx];
    if (!s) { this.failCurrent(item, 'PLAYBACK_FAILED'); return; }
    this.usingIframe = false;
    this.cmd({
      type: 'load', mode: 'stream', key: item.itemId, videoId: item.videoId, title: item.title, src: s,
      startMs: startMs || 0, volume: this.volume, paused: this.userPaused,
      gain: this.gainTarget(), fadeInMs: startMs > trimInMs(item) ? 0 : this.fadeInMs(),
      ...(trimOutMs(item) ? { trimOutMs: trimOutMs(item) } : {})   // U13.1: để bộ phát tự báo «hết» đúng điểm ra
    });
    this.armStartTimeout(item, item.local || this.isOffline(item) ? 15000 : 30000);
  }

  playIframe(item, startMs) {
    this.usingIframe = true;
    this.publish();
    this.cmd({
      type: 'load', mode: 'iframe', key: item.itemId, videoId: item.videoId,
      startMs: startMs || 0, volume: this.volume, paused: this.userPaused,
      gain: this.gainTarget(), fadeInMs: startMs > 0 ? 0 : this.fadeInMs()
    });
    this.armStartTimeout(item, 25000);
  }

  armStartTimeout(item, ms) {
    clearTimeout(this.startTimer);
    if (!this.playerAttached) return; // chưa có cửa sổ phát thì chờ
    this.startTimer = setTimeout(() => {
      if (this.current && this.current.itemId === item.itemId && this.state === S.RESOLVING) {
        if (this.usingIframe) this.failCurrent(item, 'PLAYBACK_FAILED');
        else this.handleStreamError(item);
      }
    }, ms);
  }

  /** Có cửa sổ phát vừa sẵn sàng: nạp lại bài đang chờ. */
  attachPlayer(on) {
    this.playerAttached = on;
    if (on && this.current && this.state === S.RESOLVING) {
      if (this.usingIframe) this.playIframe(this.current, this.pos);
      else if (this.sources.length) this.startStream(this.current, this.pos);
    }
  }

  /** Cửa sổ báo về: started | ended | error | pos. */
  playerEvent(kind, key, a, b) {
    const item = this.current;
    if (!item || item.itemId !== key) return;
    if (kind === 'pos') {
      this.pos = a | 0; if (b > 0) this.dur = b | 0;
      const tOut = trimOutMs(item);
      if (tOut && this.pos >= tOut && this.state === S.PLAYING) { this.playerEvent('ended', key); return; }   // U13.1: tới điểm ra = hết bài (bộ phát cũng tự báo, đây là lưới an toàn)
      // Đã phát ổn định 60 giây sau lần trục trặc gần nhất thì coi như hồi phục: xoá bộ đếm thử lại.
      // (Video dài gặp vài lần chập chờn mạng không được cộng dồn tới mức bị coi là hỏng và nhảy sang bài khác.)
      if (this.state === S.PLAYING && (this.sameSrcRetry || this.reresolved || this.stallRetries || this.earlyEnds)) {
        if (this.stableFrom == null || this.pos < this.stableFrom) this.stableFrom = this.pos;
        else if (this.pos - this.stableFrom >= 60000) {
          this.sameSrcRetry = 0; this.reresolved = false; this.stallRetries = 0; this.earlyEnds = 0; this.stableFrom = null;
        }
      }
      return;
    }
    if (kind === 'started') {
      if (this.state === S.RESOLVING) {
        clearTimeout(this.startTimer); resolver.markGood(item.videoId);
        item.status = 'PLAYING';
        if (item.source === 'USER' && !item.sungLogged) { item.sungLogged = true; this.sung.record(item); this.emit('sung'); }   // U13.2: ghi «Đã hát» 1 lần/lượt phát (lặp lại bài, chuyển sang iframe... không ghi thêm)
        this.consecutiveFails = 0; this.streamFailStreak = 0; this.failScreen = false;
        this.state = this.userPaused ? S.PAUSED : S.PLAYING;
        this.lastPosChangeAt = Date.now();
        this.publish();
      }
    } else if (kind === 'ended') {
      // 'ended' sớm bất thường (luồng bị cắt giữa chừng, link hết hạn...): video còn dài mà báo hết -> phát tiếp từ chỗ đang nghe, KHÔNG nhảy sang bài khác
      const total = Math.max(this.dur || 0, (item.durationSec || 0) * 1000);
      if (!this.repeat && total > 30000 && this.pos < total - 10000 && (this.earlyEnds || 0) < 3 && !item.local) {
        this.earlyEnds = (this.earlyEnds || 0) + 1; this.stableFrom = null;
        resolver.log('ENDED SỚM ' + item.videoId + ' tại ' + Math.round(this.pos / 1000) + 's / ' + Math.round(total / 1000) + 's -> phát tiếp (lần ' + this.earlyEnds + ')');
        resolver.invalidate(item.videoId);
        this.playItem(item, this.pos);
        return;
      }
      this.consecutiveFails = 0;
      if (this.repeat) { // lặp lại bài này: tua về đầu rồi phát tiếp
        this.pos = trimInMs(item); this.lastPosChangeAt = Date.now();
        this.cmd({ type: 'seek', ms: trimInMs(item) });
        this.cmd({ type: 'resume' });
        return;
      }
      // chỉ bài người dùng chọn và hát xong; bài lỗi / bấm bỏ qua / bài tự gợi ý thì không quay vòng
      if (this.repeatList && item.source === 'USER') this.queue.push(newItem({ videoId: item.videoId, title: item.title, channel: item.channel, durationSec: item.durationSec, addedBy: item.addedBy, local: item.local, trim: item.trim, vol: item.vol, note: item.note }));
      if (this.stopAtEnd) this.stopHere();   // T3: Lặp bài > Dừng > Lặp danh sách
      else this.startNext();
    } else if (kind === 'error') {
      if (this.usingIframe) this.failCurrent(item, 'UNAVAILABLE');
      else this.handleStreamError(item);
    }
  }

  handleStreamError(item) {
    if (!this.current || this.current.itemId !== item.itemId) return;
    if (item.local) {
      this.lastFail = { message: 'File không phát được (định dạng hoặc codec không được hỗ trợ, hoặc file hỏng): ' + path.basename(item.local) };
      this.failCurrent(item, 'UNAVAILABLE');
      return;
    }
    if (this.isOffline(item)) { this.fallbackFromOffline(item, 'không phát được'); return; }
    const pos = this.pos;
    if ((this.sameSrcRetry || 0) < 2 && this.sources[this.srcIdx]) {
      this.sameSrcRetry = (this.sameSrcRetry || 0) + 1;
      resolver.log('RETRY same source #' + this.sameSrcRetry + ' ' + item.videoId);
      setTimeout(() => this.startStream(item, pos > 5000 ? pos : 0), 400);
      return;
    }
    if (this.srcIdx + 1 < this.sources.length) {
      this.srcIdx++;
      this.startStream(item, pos > 5000 ? pos : 0);
      return;
    }
    if ((this.reresolved | 0) < 2) {
      this.reresolved = (this.reresolved | 0) + 1; this.sameSrcRetry = 1;
      resolver.nextVariant(item.videoId); // link bị từ chối (403) -> thử client YouTube khác
      resolver.invalidate(item.videoId);
      this.playItem(item, pos > 5000 ? pos : 0);
      return;
    }
    this.failCurrent(item, 'PLAYBACK_FAILED');
  }

  failCurrent(item, code) {
    if (!this.current || this.current.itemId !== item.itemId) return;
    this.clearTimers();
    item.status = 'UNAVAILABLE';
    if (!item.local && code !== 'UNAVAILABLE' && this.settings.backend === 'AUTO' && !this.usingIframe) {
      this.streamFailStreak++;
      if (this.streamFailStreak >= 2 && this.forceIframeItem !== item.itemId) {
        this.forceIframeItem = item.itemId;
        this.fallbackHint = true;
        this.playItem(item, 0);
        return;
      }
    }
    this.consecutiveFails++;
    const lf = this.lastFail && this.lastFail.message ? String(this.lastFail.message).replace(/^ERROR:\s*(\[[^\]]*\]\s*)?([\w-]{11}:\s*)?/, '') : 'lỗi phát video';
    this.errDetail = lf.slice(0, 110); this.lastFail = null;
    resolver.log('PLAYFAIL ' + item.videoId + ' [' + code + '] ' + this.errDetail + ' — "' + String(item.title).slice(0, 60) + '" (nguồn ' + (this.srcIdx + 1) + '/' + (this.sources.length || 0) + (this.usingIframe ? ', iframe' : '') + ')');
    this.emitError(code, item.title);
    this.cmd({ type: 'stop' });
    this.state = S.ERROR;
    if (this.consecutiveFails >= 5) { this.halted = true; this.publish(); return; }
    this.publish();
    const token = this.playToken;
    setTimeout(() => {
      if (token === this.playToken && this.current && this.current.itemId === item.itemId && this.state === S.ERROR && !this.halted) this.startNext();
    }, 1500);
  }

  // ---------------------------------------------------------------- canh chừng (mỗi giây)
  tick() {
    if (this.usingIframe || !this.playerAttached) return;
    const item = this.current;
    if (!item) return;
    const now = Date.now();
    if (this.state === S.PLAYING) {
      if (this.pos !== this.lastPos) { this.lastPos = this.pos; this.lastPosChangeAt = now; }
      else if (now - this.lastPosChangeAt > 15000) {
        this.lastPosChangeAt = now;
        if (this.isOffline(item)) { this.fallbackFromOffline(item, 'đứng hình'); return; }
        if (this.stallRetries < 2) {
          this.stallRetries++;
          resolver.invalidate(item.videoId);
          this.playItem(item, this.pos);
        } else this.failCurrent(item, 'PLAYBACK_FAILED');
        return;
      }
      if (this.dur > 0 && this.pos * 100 / this.dur >= 70) {
        const next = this.queue[0];
        if (next && !next.local && !this.hasOffline(next) && this.prefetchedId !== next.videoId) {
          this.prefetchedId = next.videoId;
          resolver.resolve(next.videoId, this.settings.maxHeight).catch(() => {});
        }
      }
    }
  }

  // ---------------------------------------------------------------- snapshot / lưu trữ
  progress() {
    const ok = this.state === S.PLAYING || this.state === S.PAUSED;
    return [ok ? this.pos : 0, this.dur || (this.current ? (this.current.durationSec || 0) * 1000 : 0)];
  }

  searchJson() {
    const sv = this.search;
    const o = { version: sv.version, source: sv.source, query: sv.query, loading: sv.loading, page: sv.page, hasMore: sv.hasMore, filters: this.searchFilters.slice() };
    if (sv.source === 'tv' && !sv.loading) {
      const queued = new Set(this.queue.map(i => i.videoId));
      o.results = sv.results.slice(0, 60).map(h => ({
        videoId: h.videoId, title: h.title, channel: h.channel, thumbnailUrl: thumb(h.videoId),
        durationSec: h.durationSec, alreadyQueued: queued.has(h.videoId)
      }));
    }
    return o;
  }

  snapshot() {
    const [pos, dur] = this.progress();
    return {
      cheerLeft: this.cheerLeft(),
      queueMax: this.queueLimit() === Infinity ? null : this.queueLimit(),
      version: 1, state: this.state, backend: this.usingIframe ? 'iframe' : 'stream',
      nowPlaying: this.current ? itemJson(this.current) : null,
      positionMs: pos, durationMs: dur,
      queue: this.queue.map(itemJson),
      nextUp: this.queue[0] ? itemJson(this.queue[0]) : null,
      volume: this.volume, masterLock: this.isVolumeLocked(), tvSearch: this.searchJson(), karaoke: this.karaoke, searchFilters: this.searchFilters.slice(),
      duck: this.duck, repeat: !!this.repeat, repeatList: !!this.repeatList, stopAtEnd: !!this.stopAtEnd, fading: this.fading, fadedOut: this.fadedOut,
      favVer: this.favVersion, dlVer: this.dlVer, sungVer: this.sung.ver, sungCount: this.sung.count, queueVersion: this.queueVersion,
      fallbackHint: this.fallbackHint && this.usingIframe, netWait: this.netWait, halted: this.halted,
      error: { seq: this.errorSeq, code: this.errCode, message: this.errMsg, detail: this.errDetail || '' },
      lastChange: { by: this.lastActor, agoMs: Date.now() - this.lastActorAt },
      settings: {
        backend: this.settings.backend, maxHeight: this.settings.maxHeight,
        tickerMode: this.settings.tickerMode, seedAutoplay: this.settings.seedAutoplay,
        duckLevel: this.settings.duckLevel, fadeInSec: this.settings.fadeInSec, fadeOutSec: this.settings.fadeOutSec
      }
    };
  }

  persist() {
    if (!this.settings.restoreQueue) return;
    try {
      const arr = [];
      const row = i => ({ ...itemJson(i), localPath: i.local || null, ...(i.local && i.trim ? { trim: { ...i.trim } } : {}) });
      if (this.current && this.current.source === 'USER') arr.push(row(this.current));
      this.queue.forEach(i => arr.push(row(i)));
      this.store.set('queue', arr);
    } catch (e) { /* bỏ qua */ }
  }

  restore() {
    if (!this.settings.restoreQueue) return;
    try {
      const arr = this.store.get('queue', []);
      for (const o of arr) {
        if (!o || !ID_RE.test(o.videoId || '')) continue;
        const lp = typeof o.localPath === 'string' && o.localPath ? o.localPath : null;
        const it = newItem({ videoId: o.videoId, title: o.title || 'YouTube · ' + o.videoId, channel: o.channel, durationSec: o.durationSec, addedBy: o.addedBy, source: o.source || 'USER', local: lp, trim: o.trim, vol: o.vol, note: o.note });
        this.queue.push(it);
      }
    } catch (e) { this.queue = []; }
  }
}

module.exports = { Controller, S, itemJson, trimOf };

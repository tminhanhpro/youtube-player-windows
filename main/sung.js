'use strict';
// U13.2a — danh sách «ĐÃ HÁT»: 100 bài vừa phát (mới nhất ở đầu). Logic thuần, không cần Electron.
// Mỗi dòng: { id, videoId, title, channel, durationSec, local (đường dẫn file | null), trim ({in?,out?} | null), at (ms) }.
// Đường dẫn file CHỈ nằm trong kho lưu của máy chủ; JSON đưa ra giao diện/điện thoại (rowJson) không có đường dẫn (chỉ cờ `local`).
const crypto = require('crypto');
const trackmeta = require('./trackmeta');
const cliptrim = require('./cliptrim');

const CAP = 100;
const KEY = 'sung';

const str = (v, n) => String(v == null ? '' : v).slice(0, n);

/** Điểm vào/ra của bài trong máy -> { in?, out? } (chỉ khoá > 0) hoặc null. */
function normTrim(raw) {
  const t = cliptrim.normTrim(raw), r = {};
  if (t.in > 0) r.in = t.in;
  if (t.out > 0) r.out = t.out;
  return r.in !== undefined || r.out !== undefined ? r : null;
}

/** Chuẩn hoá một dòng đọc từ kho lưu (giá trị lạ -> bỏ dòng, R4). */
function normRow(o) {
  if (!o || typeof o !== 'object' || !o.videoId || typeof o.videoId !== 'string') return null;
  const local = typeof o.local === 'string' && o.local ? o.local : null;
  const at = Number(o.at);
  return {
    id: typeof o.id === 'string' && o.id ? o.id.slice(0, 64) : crypto.randomUUID(),
    videoId: str(o.videoId, 200), title: str(o.title, 500) || str(o.videoId, 200), channel: str(o.channel, 200),
    durationSec: Math.max(0, Number(o.durationSec) | 0), local, trim: local ? normTrim(o.trim) : null,
    ...(local ? trackmeta.of(o) : {}),   // T7 (chỉ nằm trong kho, không gửi ra ngoài)
    at: Number.isFinite(at) && at > 0 ? Math.round(at) : 0
  };
}

/** Dòng gửi cho giao diện / điện thoại: KHÔNG có đường dẫn file. */
function rowJson(r) {
  const j = {
    id: r.id, videoId: r.videoId, title: r.title, channel: r.channel, durationSec: r.durationSec,
    local: !!r.local, atEpochMs: r.at
  };
  if (r.local && r.trim) j.trim = { ...r.trim };
  return j;
}

class SungList {
  /** store: { get(k,d), set(k,v) } (Store của app). */
  constructor(store, cap) {
    this.store = store;
    this.cap = Math.max(1, cap | 0 || CAP);
    this.rows = [];
    this.ver = 0;   // tăng mỗi khi danh sách đổi: giao diện thấy số này đổi thì lấy lại danh sách
  }

  load() {
    let arr = [];
    try { arr = this.store.get(KEY, []); } catch (e) { arr = []; }
    this.rows = [];
    if (Array.isArray(arr)) for (const o of arr) { const r = normRow(o); if (r && this.rows.length < this.cap) this.rows.push(r); }
    this.ver++;
  }

  save() { try { this.store.set(KEY, this.rows.map(r => ({ ...r }))); } catch (e) { /* bỏ qua */ } }

  /**
   * Ghi một bài vừa bắt đầu phát. Cùng bài (cùng videoId) hát lại thì dòng cũ được đưa lên đầu (không nhân đôi).
   * item = mục hàng đợi { videoId, title, channel, durationSec, local, trim }. Trả về dòng đã ghi.
   */
  record(item, now) {
    if (!item || !item.videoId) return null;
    const i = this.rows.findIndex(r => r.videoId === item.videoId);
    const old = i >= 0 ? this.rows.splice(i, 1)[0] : null;
    const row = normRow({
      id: old ? old.id : undefined, videoId: item.videoId, title: item.title, channel: item.channel, durationSec: item.durationSec,
      local: item.local || null, trim: item.local ? item.trim : null, vol: item.vol, note: item.note, at: now || Date.now()
    });
    if (!row) return null;
    this.rows.unshift(row);
    if (this.rows.length > this.cap) this.rows.length = this.cap;
    this.ver++; this.save();
    return row;
  }

  get(id) { return this.rows.find(r => r.id === id) || null; }
  list() { return this.rows.map(rowJson); }
  get count() { return this.rows.length; }

  remove(id) {
    const i = this.rows.findIndex(r => r.id === id);
    if (i < 0) return false;
    this.rows.splice(i, 1); this.ver++; this.save();
    return true;
  }

  clear() {
    if (!this.rows.length) return 0;
    const n = this.rows.length;
    this.rows = []; this.ver++; this.save();
    return n;
  }
}

module.exports = { SungList, rowJson, normRow, CAP, KEY };

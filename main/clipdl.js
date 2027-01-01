'use strict';
/**
 * Tải bài YouTube về làm clip LED (GĐ14.10). Không phụ thuộc Electron nên kiểm thử được bằng node.
 *
 * Luồng: menu thẻ kết quả → request(item, tabId) → hàng tải của GĐ10 (luôn lấy bản có hình) → khi tải xong (onDone)
 * đặt clip vào Ô TRỐNG ĐẦU TIÊN của tab đang mở lúc bấm → báo kết quả qua onResult (giao diện hiện toast, không mở hộp thoại).
 * Chỉ dùng file ĐÃ tải về máy (không phát luồng YouTube trực tiếp làm lớp LED: dễ giật / 403, xem mục Rủi ro).
 *
 * o = {
 *   clips,                       // main/clips.js: getTab / firstEmpty / clipSet / list
 *   library,                     // DownloadLibrary: fileFor / info
 *   start(item) -> { added, have, queued, bad }   // = dlservice.startVideo
 *   onResult(res)                // res = { ok, reason, videoId, name, tabId, tabName, index, placed }
 * }
 * reason (khi ok = false): NOFILE (tải xong mà không thấy file) | AUDIO (file chỉ có tiếng) | FULL (tab đã đầy 12 ô) | NO_TAB (không còn tab nào có ô trống)
 *                          | INVALID (clip không hợp lệ) | FAILED (tải lỗi)
 */
const { clean } = require('./util');
const { srcFromPath, MAX_CLIP_NAME } = require('./clips');
const { ID_OK } = require('./downloads');

const MAX_PENDING = 50;

class ClipDownloads {
  constructor(o) {
    this.clips = o.clips; this.library = o.library;
    this.start = o.start; this.onResult = typeof o.onResult === 'function' ? o.onResult : () => {};
    this.pending = new Map();   // videoId -> { tabId, title }
  }

  /**
   * Yêu cầu từ giao diện. item: { videoId, title }, tabId: tab đang mở trên lưới.
   * Trả về { ok, state, reason }: state = 'queued' (đã đưa vào hàng tải) | 'already' (bài này đang chờ tải làm clip, cập nhật tab đích)
   *   | 'placed' (đã có file hình sẵn: đặt ngay, kết quả đi qua onResult) ; ok=false: reason = 'BAD' | 'BUSY' | 'ERROR'.
   */
  request(item, tabId) {
    const id = String(item && item.videoId != null ? item.videoId : '');
    if (!ID_OK.test(id)) return { ok: false, state: null, reason: 'BAD' };
    const title = clean(item.title, 200);
    if (!this.pending.has(id) && this.pending.size >= MAX_PENDING) return { ok: false, state: null, reason: 'BUSY' };
    let r;
    try { r = this.start({ videoId: id, title }); } catch (e) { return { ok: false, state: null, reason: 'ERROR' }; }
    if (r && r.blocked) return { ok: false, state: null, reason: 'FREE', message: r.message };
    if (!r || r.bad) return { ok: false, state: null, reason: 'BAD' };
    const was = this.pending.has(id);
    this.pending.set(id, { tabId: String(tabId == null ? '' : tabId), title });
    if (r.have && r.have.length) { this._place(id); return { ok: true, state: 'placed', reason: null }; }
    return { ok: true, state: was || (r.queued && r.queued.length) ? 'already' : 'queued', reason: null };
  }

  /** Hàng tải báo bài đã xong (sự kiện 'done'). Bài không do mình yêu cầu thì bỏ qua. */
  onDone(job) { if (job && this.pending.has(job.id)) this._place(job.id); }
  /** Tải lỗi: báo một lần rồi quên. Huỷ thì quên im lặng (người dùng tự bấm huỷ). */
  onFail(job) {
    const p = job && this.pending.get(job.id);
    if (!p) return;
    this.pending.delete(job.id);
    this.onResult({ ok: false, reason: 'FAILED', videoId: job.id, name: p.title, tabId: '', tabName: '', index: -1, placed: false });
  }
  onCancel(job) { if (job) this.pending.delete(job.id); }

  _place(id) {
    const p = this.pending.get(id); this.pending.delete(id);
    const out = (ok, reason, extra) => this.onResult({ ok, reason, videoId: id, name: p.title, tabId: '', tabName: '', index: -1, placed: false, ...(extra || {}) });
    let file = null;
    try { file = this.library.fileFor(id); } catch (e) { file = null; }
    if (!file) return out(false, 'NOFILE');
    const src = srcFromPath(file);
    if (!src || src.type !== 'local') return out(false, 'AUDIO');
    // tab đích: tab đang mở lúc bấm; đã bị xoá thì tab đầu tiên còn ô trống
    const tabs = this.clips.list().tabs;
    let tab = tabs.find(t => t.id === p.tabId);
    let idx = tab ? this.clips.firstEmpty(tab.id) : -1;
    if (!tab) {
      tab = tabs.find(t => this.clips.firstEmpty(t.id) >= 0);
      if (!tab) return out(false, 'NO_TAB');
      idx = this.clips.firstEmpty(tab.id);
    }
    if (idx < 0) return out(false, 'FULL', { tabId: tab.id, tabName: tab.name });
    const name = clean(p.title, MAX_CLIP_NAME);
    const r = this.clips.clipSet(tab.id, idx, name ? { ...src, name } : src);
    if (!r || !r.clip) return out(false, 'INVALID', { tabId: tab.id, tabName: tab.name });
    return out(true, null, { name: r.clip.name, tabId: tab.id, tabName: tab.name, index: idx, placed: true, clipId: r.clip.id });
  }
}

module.exports = { ClipDownloads, MAX_PENDING };

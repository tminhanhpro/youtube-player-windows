'use strict';
/**
 * UX.3 — Trạng thái đầu ra + «Đang lên LED / Tiếp theo» (logic thuần, chạy được bằng node). Chỉ SUY RA từ cờ có sẵn, không tự giữ trạng thái riêng:
 *   - chip «Chưa xuất / Đang xuất 1920×1080» của U2.4 (main/tvpick.js) vẫn là nguồn duy nhất cho chuyện Output có đang mở hay không (i.active);
 *   - UX.3 chỉ nối thêm MÀN CHỜ / BLACKOUT / KARAOKE (và TEST, FTB) lên trên nguồn đó.
 *
 *   outputState(i)  i = { active, mode:'AUTO'|'OFF', screen:'LIVE'|'STANDBY'|'BLACK'|'TEST', onAir:'K'|'CLIP', ftb, liveName, target:{label}|null }
 *        -> { key, text, tip, tone, now, extra }
 *        key: 'none' | 'black' | 'standby' | 'test' | 'ftb' | 'karaoke' | 'out'      (thứ tự ưu tiên khi đang xuất: màn đè lên chương trình)
 *        extra: true khi chip U2.4 CHƯA nói được (MÀN CHỜ / BLACKOUT / KARAOKE / TEST / FTB) -> giao diện chỉ hiện nhãn thêm cho những trạng thái này
 *        now: chữ cho ô «Đang lên LED»
 *   marks(c, ctx)   ctx = { liveClip, prevClip, nextId, onAir, same(a,b) } -> { live, prev, next }   (live > prev > next khi cùng một ô)
 *   next(src)       src = { autorun:{running,nextClipId}, deck:{status,nextLabel,nextClipId}, queue:[{title}], clipName(id) }
 *        -> { clipId, parts:[chữ…], text }       clipId = clip lưới sẽ tô «TIẾP» ('' nếu không có); Tự chạy đang chạy thì nó dẫn, nếu không thì lá kế của Kịch Bản (GO)
 */
(function (root) {
  const clean = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n || 80) : '');
  const SCREENS = ['LIVE', 'STANDBY', 'BLACK', 'TEST'];

  function outputState(i) {
    const o = i && typeof i === 'object' ? i : {};
    const screen = SCREENS.includes(o.screen) ? o.screen : 'LIVE', onAir = o.onAir === 'CLIP' ? 'CLIP' : 'K';
    const name = clean(o.liveName, 60), where = o.target && typeof o.target.label === 'string' ? clean(o.target.label, 70) : '';
    if (o.active !== true) {
      return { key: 'none', text: 'CHƯA XUẤT', tone: 'idle', extra: false, now: '—',
        tip: o.mode === 'OFF' ? 'Output đang TẮT. Bấm «Bật Output» để xuất ra màn hình ngoài.' : 'Chưa có hình ra màn hình Output (chưa thấy màn hình thứ hai hoặc chưa bấm MỞ TV/LED).' };
    }
    const base = where ? ' Đang xuất ra «' + where + '».' : '';
    if (screen === 'BLACK') return { key: 'black', text: 'BLACKOUT', tone: 'red', extra: true, now: 'Đen (Blackout)', tip: 'Màn hình Output đang ĐEN, nhạc vẫn phát. Bấm BLACKOUT lần nữa để trở về hình trước.' + base };
    if (screen === 'STANDBY') return { key: 'standby', text: 'MÀN CHỜ', tone: 'amber', extra: true, now: 'Màn chờ', tip: 'Output đang hiện màn chờ, nhạc vẫn phát. Bấm MÀN CHỜ lần nữa để trở về hình trước.' + base };
    if (screen === 'TEST') return { key: 'test', text: 'TEST PATTERN', tone: 'amber', extra: true, now: 'Test pattern', tip: 'Output đang hiện hình kiểm tra điểm ảnh (Test pattern), không phải hình chương trình.' + base };
    if (o.ftb === true) return { key: 'ftb', text: 'FTB · ĐEN', tone: 'red', extra: true, now: 'Đen (FTB)', tip: 'Hình đã tối dần về đen (FTB). Bấm FTB lần nữa để hiện lại.' + base };
    if (onAir === 'K') return { key: 'karaoke', text: 'KARAOKE', tone: 'blue', extra: true, now: 'Karaoke', tip: 'Output đang hiện hình bài karaoke đang phát (chưa đưa clip nào lên LED).' + base };
    return { key: 'out', text: 'ĐANG XUẤT · MÀN A', tone: 'green', extra: false, now: name || 'Clip', tip: 'Đang xuất hình chương trình ra Output A.' + base };
  }

  const defSame = (a, b) => !!a && !!b && a.id !== undefined && a.id === b.id;
  function marks(c, ctx) {
    const x = ctx && typeof ctx === 'object' ? ctx : {}, same = typeof x.same === 'function' ? x.same : defSame;
    if (!c || typeof c !== 'object') return { live: false, prev: false, next: false };
    const live = x.onAir === 'CLIP' && !!x.liveClip && same(c, x.liveClip) === true;
    const prev = !live && !!x.prevClip && same(c, x.prevClip) === true;
    const has = typeof x.nextId === 'string' && x.nextId !== '';   // id kế có thể là id ô lưới («kclip3») hoặc id lúc lên sóng của nền động/mẫu («fx:kclip3:…») -> hỏi cả `same`
    const next = !live && !prev && has && (String(c.id) === x.nextId || same(c, { id: x.nextId }) === true);
    return { live, prev, next };
  }

  function next(src) {
    const s = src && typeof src === 'object' ? src : {}, ar = s.autorun && typeof s.autorun === 'object' ? s.autorun : {}, dk = s.deck && typeof s.deck === 'object' ? s.deck : {};
    const nameOf = typeof s.clipName === 'function' ? s.clipName : () => '', parts = [];
    let clipId = '';
    if (ar.running === true) {                                            // Tự chạy đang dẫn: lá/clip kế của nó
      const id = typeof ar.nextClipId === 'string' ? ar.nextClipId : '';
      if (id) { clipId = id; const nm = clean(nameOf(id), 60); parts.push('Tự chạy: ' + (nm || 'mục kế')); }
      else parts.push('Tự chạy: mục cuối');
    } else if ((dk.status === 'ready' || dk.status === 'running') && clean(dk.nextLabel, 60)) {   // còn lại: lá kế của Kịch Bản (nút GO)
      parts.push('Lá kế: ' + clean(dk.nextLabel, 60));
      if (typeof dk.nextClipId === 'string' && dk.nextClipId) clipId = dk.nextClipId;
    }
    const q = Array.isArray(s.queue) ? s.queue : [], t = q.length && q[0] && typeof q[0] === 'object' ? clean(q[0].title, 60) : '';
    if (t) parts.push('Bài kế: ' + t);
    return { clipId, parts, text: 'Tiếp theo: ' + (parts.length ? parts.join(' · ') : '—') };
  }

  const api = { outputState, marks, next };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpOut = api;
})(typeof window !== 'undefined' ? window : globalThis);

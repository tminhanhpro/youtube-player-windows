'use strict';
/**
 * GĐ21R.4 — LỚP PHÁT LẠI Ở CỬA SỔ TV (tv.html). Phát lần lượt các đoạn video (Blob trong RAM) chậm lại, TẮT TIẾNG,
 * rồi tự ẩn và hiện lại hình cũ (Lớp K / clip nằm bên dưới không bị đụng tới).
 *   const rl = createReplayLayer({ box, onEnd?, doc?, urlApi?, now? })
 *     box   = phần tử #replaybox (nằm sau #mixbox/#kmixbox trong DOM, dưới #ftb/#stinger/#fx)
 *     onEnd = ({ why:'done'|'stop'|'replace'|'error', played, total }) gọi MỘT lần cho mỗi lần phát
 *   rl.handle(cmd)   cmd = { type:'replay', src:[ArrayBuffer…], mime, rate }  hoặc { type:'replay', stop:true }
 *   rl.play(cmd) · rl.stop() · rl.setScreenHidden(bool) · rl.state() -> { active, index, total, rate }
 * Cách làm: hai thẻ <video> luân phiên; đoạn kế được nạp sẵn ở thẻ còn lại nên chỗ nối không nháy đen.
 * Video đặt đúng cỡ CỬA SỔ (100vw × 100vh, góc trên-trái) vì bản ghi là cả cửa sổ TV, nên khung LED nhỏ hơn cửa sổ vẫn khớp.
 * Hiện lớp chỉ khi khung hình đầu tiên đã giải mã xong (không có khoảng đen trước đó). Đoạn lỗi hoặc đứng quá lâu thì bỏ qua đoạn đó; hỏng hết thì ẩn lớp và báo `error`.
 * Phát lệnh mới khi đang phát thì thay thế (báo `replace` cho lần cũ). Ẩn xong là thu hồi hết URL của Blob (không rò bộ nhớ).
 */
(function (root) {
  const START_WAIT = 4000;   // đợi tối đa bấy nhiêu ms để một đoạn bắt đầu chạy
  const MAX_SEG_MS = 6000;   // một đoạn ~2 giây gốc; quá (6 giây / tốc độ + 2 giây) mà chưa hết thì bỏ qua

  function createReplayLayer(o) {
    o = o || {};
    const box = o.box, doc = o.doc || (box && box.ownerDocument) || (typeof document !== 'undefined' ? document : null);
    const urlApi = o.urlApi || (typeof URL !== 'undefined' ? URL : null);
    let cur = null, vids = null, hiddenByScreen = false;

    function makeVid() {
      const v = doc.createElement('video');
      v.muted = true; v.defaultMuted = true; v.playsInline = true; v.preload = 'auto'; v.controls = false; v.loop = false;
      v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
      v.style.cssText = 'position:absolute;left:0;top:0;width:100vw;height:100vh;background:#000;visibility:hidden;pointer-events:none';
      v.style.setProperty('object-fit', 'fill', 'important');   // tv.html có `#vbox video{object-fit:cover!important}` cho karaoke: phải thắng nó, vì khung hình là CẢ cửa sổ
      return v;
    }
    function ensureVids() {
      if (vids) return vids;
      vids = [makeVid(), makeVid()]; vids.forEach(v => box.appendChild(v));
      return vids;
    }
    function clearVid(v) { try { v.pause(); } catch (e) { /* ignore */ } v.onended = v.onerror = v.onplaying = null; v.style.visibility = 'hidden'; try { v.removeAttribute('src'); v.load(); } catch (e) { /* ignore */ } }

    function finish(why) {
      const c = cur; if (!c) return;
      cur = null; clearTimeout(c.t);
      if (vids) vids.forEach(clearVid);
      box.hidden = true;
      for (const u of c.urls) { try { urlApi.revokeObjectURL(u); } catch (e) { /* ignore */ } }
      if (typeof o.onEnd === 'function') { try { o.onEnd({ why, played: c.played, total: c.urls.length }); } catch (e) { /* ignore */ } }
    }

    /** Nạp đoạn i vào thẻ v (chưa phát). */
    function prepare(c, i, v) {
      clearVid(v); v.__i = i;
      if (i >= c.urls.length) return;
      v.defaultPlaybackRate = c.rate; v.src = c.urls[i]; v.playbackRate = c.rate;
      try { v.load(); } catch (e) { /* ignore */ }
    }
    function advance(c, why) {
      if (cur !== c) return;
      clearTimeout(c.t);
      if (why === 'ok') c.played++; else c.failed++;
      const next = c.idx + 1;
      if (next >= c.urls.length) { finish(c.played > 0 ? 'done' : 'error'); return; }
      const [a, b] = ensureVids(), from = c.k === 0 ? a : b, to = c.k === 0 ? b : a;
      c.idx = next; c.k = c.k === 0 ? 1 : 0;
      if (to.__i !== next) prepare(c, next, to);   // đoạn kế chưa kịp nạp sẵn (đoạn trước bị bỏ qua)
      start(c, to, from);
    }
    function start(c, v, prev) {
      v.onerror = () => advance(c, 'bad');
      v.onended = () => advance(c, 'ok');
      v.onplaying = () => {
        if (cur !== c) return;
        v.style.visibility = 'visible'; if (prev) prev.style.visibility = 'hidden';
        if (box.hidden) box.hidden = false;
        clearTimeout(c.t); c.t = setTimeout(() => advance(c, 'bad'), MAX_SEG_MS / c.rate + 2000);   // đã chạy mà không bao giờ `ended`
        // nạp sẵn đoạn sau vào thẻ còn lại
        const other = vids[0] === v ? vids[1] : vids[0];
        if (c.idx + 1 < c.urls.length && other.__i !== c.idx + 1) prepare(c, c.idx + 1, other);
      };
      c.t = setTimeout(() => advance(c, 'bad'), START_WAIT);
      v.playbackRate = c.rate;
      const p = v.play(); if (p && typeof p.catch === 'function') p.catch(() => advance(c, 'bad'));
    }

    function play(cmd) {
      if (!box || !doc || !urlApi) return { ok: false, why: 'env' };
      const srcs = cmd && Array.isArray(cmd.src) ? cmd.src : [];
      if (!srcs.length) return { ok: false, why: 'empty' };
      if (cur) finish('replace');
      const rate = Math.min(1, Math.max(0.25, Number(cmd.rate) || 0.5));
      const type = cmd.mime === 'video/mp4' ? 'video/mp4' : 'video/webm', urls = [];
      try { for (const b of srcs) urls.push(urlApi.createObjectURL(new Blob([b], { type }))); }
      catch (e) { for (const u of urls) { try { urlApi.revokeObjectURL(u); } catch (x) { /* ignore */ } } return { ok: false, why: 'blob' }; }
      const c = cur = { urls, rate, idx: 0, k: 0, played: 0, failed: 0, t: 0 };
      const [a] = ensureVids(); prepare(c, 0, a);
      const b = vids[1]; clearVid(b); if (urls.length > 1) prepare(c, 1, b);
      start(c, a, null);
      return { ok: true, total: urls.length, rate };
    }
    function stop() { if (cur) finish('stop'); }
    function handle(cmd) {
      if (!cmd || cmd.type !== 'replay') return;
      if (cmd.stop === true) { stop(); return; }
      play(cmd);
    }
    function setScreenHidden(b) { hiddenByScreen = !!b; box.style.visibility = hiddenByScreen ? 'hidden' : ''; }   // màn đen / chờ / TEST che lớp phát lại như che hộp clip
    function state() { return cur ? { active: true, index: cur.idx, total: cur.urls.length, rate: cur.rate } : { active: false, index: 0, total: 0, rate: 0 }; }
    if (box) box.hidden = true;
    return { play, stop, handle, setScreenHidden, state };
  }

  const api = { createReplayLayer, START_WAIT, MAX_SEG_MS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.createReplayLayer = createReplayLayer;
})(typeof window !== 'undefined' ? window : globalThis);

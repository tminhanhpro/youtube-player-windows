'use strict';
/** U15.3b-a — cách đặt hình Program lên canvas của một Map (TV 2 nguồn «map:<id>»), logic thuần, dùng chung mirror.html + test node.
 *  layout(view, video) -> { w, h, items:[{ dx, dy, dw, dh, clip:{x,y,w,h}, shape }] } | null
 *   view  = kết quả viewFor() kind:'map'; video = { w, h } cỡ hình đang nhận.
 *   'span'  : mỗi vùng thấy CÙNG một hình Program trải kín cả canvas (kéo giãn), chỉ hiện trong vùng.
 *   'zones' : mỗi vùng chứa trọn một Program, phủ kín vùng (cắt phần thừa, canh giữa).
 *  Dữ liệu lạ / chưa có hình -> null (mirror.html giữ màn đen). */
(function (root) {
  const ok = n => typeof n === 'number' && isFinite(n) && n > 0;
  function layout(view, video) {
    if (!view || view.kind !== 'map' || !view.canvas || !ok(view.canvas.w) || !ok(view.canvas.h) || !Array.isArray(view.zones)) return null;
    if (!video || !ok(video.w) || !ok(video.h)) return null;
    const W = view.canvas.w, H = view.canvas.h, items = [];
    for (const z of view.zones) {
      if (!z || !ok(z.w) || !ok(z.h) || !isFinite(z.x) || !isFinite(z.y)) continue;
      const clip = { x: z.x, y: z.y, w: z.w, h: z.h }, shape = typeof z.shape === 'string' ? z.shape : 'rect';
      if (view.content === 'span') { items.push({ dx: 0, dy: 0, dw: W, dh: H, clip, shape }); continue; }
      const s = Math.max(z.w / video.w, z.h / video.h), dw = video.w * s, dh = video.h * s;
      items.push({ dx: z.x + (z.w - dw) / 2, dy: z.y + (z.h - dh) / 2, dw, dh, clip, shape });
    }
    return items.length ? { w: W, h: H, items } : null;
  }
  const api = { layout };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.sledMirrorLayout = api;
})(typeof self !== 'undefined' ? self : this);

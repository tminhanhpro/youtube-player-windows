'use strict';
/**
 * U8.1 — KHUNG KẾT XUẤT cài đặt nguồn của clip, DÙNG CHUNG cho Preview, Program (cửa sổ Output) và các lớp SMIX
 * (cùng gọi window.sledClipFx.apply, không bộ vẽ nào tự viết lại). Nhận bản kết xuất `cfx` do main sinh (main/clipfx.js `render`):
 *   { fit?:'contain'|'stretch', vol?:0..99, filter?, transform?, clipPath?, key?:{on,type,color,thresh,soft,spill} }   (null/thiếu = như cũ)
 *
 *   sledClipFx.apply(el, cfx)   đặt object-fit / filter / transform / clip-path lên phần tử media (<video>, <img>, hoặc <div> của Template / nền LED FX).
 *                               cfx rỗng thì XOÁ hết (trả về kiểu mặc định của bộ vẽ: object-fit lấy từ stylesheet = lấp đầy).
 *   sledClipFx.clear(el)        = apply(el, null)
 *   sledClipFx.gain(cfx)        hệ số âm lượng riêng 0..1 (không có = 1)
 *   sledClipFx.same(a, b)       hai bản kết xuất giống nhau? (để biết lớp tải sẵn còn đúng không)
 *   sledClipFx.keyOf(cfx)       cấu hình tách phông đang BẬT hoặc null (U8.5 sẽ vẽ bằng WebGL; U8.1 chưa vẽ gì — hình hiện bình thường)
 *
 * Không tin chuỗi CSS: chỉ nhận dãy hàm CSS trong danh sách trắng (brightness, contrast, saturate, hue-rotate, translate, rotate, scale, inset) — phòng khi bản kết xuất đi vòng qua nơi khác.
 * Hiệu ứng đặt lên CHÍNH phần tử media (không phải khung `.mx-layer`) vì khung đó đang dùng cho vùng LED, hình vùng, Wipe và mặt nạ Trải dài.
 */
(function (root) {
  // Bản sao y hệt main/clipfx.js (SAFE_CSS) — test clipfx-test.js so khớp hai bản.
  const SAFE = /^(?:(?:brightness|contrast|saturate|hue-rotate|translate|rotate|scale|inset)\([0-9a-z.,% \-]{0,60}\)(?: (?:brightness|contrast|saturate|hue-rotate|translate|rotate|scale|inset)\([0-9a-z.,% \-]{0,60}\))*)?$/;
  const OBJECT_FIT = { contain: 'contain', stretch: 'fill' };   // 'cover' = mặc định của stylesheet nên không đặt gì
  const safe = s => (typeof s === 'string' && s.length <= 200 && SAFE.test(s) ? s : '');
  const obj = o => (o && typeof o === 'object' ? o : null);

  function apply(el, cfx) {
    if (!el || !el.style) return;
    const c = obj(cfx), st = el.style;
    st.objectFit = c && OBJECT_FIT[c.fit] ? OBJECT_FIT[c.fit] : '';
    st.filter = c ? safe(c.filter) : '';
    st.transform = c ? safe(c.transform) : '';
    st.clipPath = c ? safe(c.clipPath) : '';
    // 'contain' chỉ có nghĩa khi phần tử là video/hình; với <div> (Template/FX) object-fit không có tác dụng — vô hại.
  }
  const clear = el => apply(el, null);

  function gain(cfx) {
    const c = obj(cfx);
    if (!c || typeof c.vol !== 'number' || !isFinite(c.vol)) return 1;
    return Math.min(1, Math.max(0, c.vol / 100));
  }

  function same(a, b) {
    const x = obj(a), y = obj(b);
    if (!x || !y) return !x && !y;
    return JSON.stringify(x) === JSON.stringify(y);
  }

  function keyOf(cfx) {
    const c = obj(cfx);
    return c && c.key && c.key.on === true ? c.key : null;
  }

  const api = { apply, clear, gain, same, keyOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.sledClipFx = api;
})(typeof window !== 'undefined' ? window : globalThis);

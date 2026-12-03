'use strict';
/**
 * GĐ17.5 — Test pattern cho màn LED. Vẽ ở ĐÚNG kích thước canvas thật (điểm ảnh LED), không co giãn:
 *   checker1px  ô cờ xen kẽ từng điểm ảnh (kiểm 1:1; nở/nhoè sẽ thấy xám đều)
 *   cabin       lưới cabinet đánh số ô (số ở giữa mỗi ô, theo kích thước cabinet nhập vào)
 *   bars        8 thanh màu
 *   gradient    dải chuyển sắc: xám, đỏ, lục, lam
 *   border      viền biên 1 điểm ảnh + hai đường chéo + 4 góc tô màu (kiểm bị cắt/lệch)
 *   white/red/green/blue  một màu
 *
 *   const t = ytpTestPat.mount(hostEl, { pattern, cab:{w,h}, size:{w,h}|null }, () => devicePixelRatio);  // t.destroy(), t.size(), t.redraw(test)
 *   ytpTestPat.draw(ctx, w, h, { pattern, cab })     // vẽ thẳng lên context (dùng trong test)
 *   ytpTestPat.cabGrid(w, h, cab) / checkerData(w, h)  // logic thuần
 * Không đụng trình phát, hàng đợi, hộp clip (R11): chỉ thêm một <canvas> vào khung `scr` của player rồi gỡ đi khi đổi chế độ.
 */
(function (root) {
  const PATTERNS = ['checker1px', 'cabin', 'bars', 'gradient', 'border', 'white', 'red', 'green', 'blue'];
  const BARS = ['#ffffff', '#ffff00', '#00ffff', '#00ff00', '#ff00ff', '#ff0000', '#0000ff', '#000000'];
  const SOLID = { white: '#ffffff', red: '#ff0000', green: '#00ff00', blue: '#0000ff' };

  const cabOf = c => ({ w: Math.max(1, Math.round(c && c.w) || 128), h: Math.max(1, Math.round(c && c.h) || 128) });
  /** Lưới cabinet phủ canvas w×h: số cột/hàng (làm tròn LÊN, ô cuối có thể bị cắt), tổng số ô. */
  function cabGrid(w, h, cab) {
    const c = cabOf(cab);
    const cols = Math.max(1, Math.ceil(w / c.w)), rows = Math.max(1, Math.ceil(h / c.h));
    return { cols, rows, cw: c.w, ch: c.h, total: cols * rows };
  }
  /** Dữ liệu RGBA (w×h) xen kẽ đen/trắng từng điểm ảnh: (x+y) chẵn = đen, lẻ = trắng. */
  function checkerData(w, h) {
    const d = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, v = (x + y) & 1 ? 255 : 0;
      d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
    }
    return d;
  }

  function drawCabin(ctx, w, h, cab) {
    const g = cabGrid(w, h, cab);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    // nền ô xen kẽ kiểu bàn cờ để thấy rõ ranh giới cabinet
    for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
      const x = c * g.cw, y = r * g.ch, cw = Math.min(g.cw, w - x), ch = Math.min(g.ch, h - y);
      ctx.fillStyle = (r + c) & 1 ? '#262626' : '#141414'; ctx.fillRect(x, y, cw, ch);
    }
    // đường ranh giới 1 điểm ảnh (fillRect để sắc nét)
    ctx.fillStyle = '#9a9a9a';
    for (let c = 0; c <= g.cols; c++) { const x = Math.min(c * g.cw, w - 1); ctx.fillRect(x, 0, 1, h); }
    for (let r = 0; r <= g.rows; r++) { const y = Math.min(r * g.ch, h - 1); ctx.fillRect(0, y, w, 1); }
    // số ô (1..N, từ trái sang phải, từ trên xuống) ở giữa phần nhìn thấy của mỗi ô; ô quá nhỏ thì bỏ số
    const fs = Math.max(8, Math.floor(Math.min(g.cw, g.ch) * 0.34));
    if (Math.min(g.cw, g.ch) >= 24) {
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '700 ' + fs + 'px "Segoe UI",system-ui,sans-serif';
      let n = 0;
      for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
        n++;
        const x = c * g.cw, y = r * g.ch, cw = Math.min(g.cw, w - x), ch = Math.min(g.ch, h - y);
        if (cw < 12 || ch < 12) continue;
        ctx.fillText(String(n), x + cw / 2, y + ch / 2);
      }
    }
    // khung viền ngoài màu đỏ 2 điểm ảnh (không viết nhãn lên lưới để không che số ô)
    ctx.fillStyle = '#ff3b30';
    ctx.fillRect(0, 0, w, 2); ctx.fillRect(0, h - 2, w, 2); ctx.fillRect(0, 0, 2, h); ctx.fillRect(w - 2, 0, 2, h);
    return g;
  }

  /** Vẽ mẫu `opts.pattern` lên ctx kích thước w×h. Mẫu lạ -> 'cabin'. Trả { pattern, w, h }. */
  function draw(ctx, w, h, opts) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    const o = opts && typeof opts === 'object' ? opts : {};
    const pattern = PATTERNS.includes(o.pattern) ? o.pattern : 'cabin';
    if ('imageSmoothingEnabled' in ctx) ctx.imageSmoothingEnabled = false;
    if (pattern === 'checker1px') {
      const img = typeof ImageData === 'function' ? new ImageData(checkerData(w, h), w, h) : { data: checkerData(w, h), width: w, height: h };
      ctx.putImageData(img, 0, 0);
    } else if (pattern === 'cabin') {
      drawCabin(ctx, w, h, o.cab);
    } else if (pattern === 'bars') {
      const bw = w / BARS.length;
      BARS.forEach((c, i) => { ctx.fillStyle = c; const x0 = Math.round(i * bw), x1 = Math.round((i + 1) * bw); ctx.fillRect(x0, 0, x1 - x0, h); });
    } else if (pattern === 'gradient') {
      const bands = ['#ffffff', '#ff0000', '#00ff00', '#0000ff'], bh = h / bands.length;
      bands.forEach((c, i) => {
        const y0 = Math.round(i * bh), y1 = Math.round((i + 1) * bh);
        const gr = ctx.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#000'); gr.addColorStop(1, c);
        ctx.fillStyle = gr; ctx.fillRect(0, y0, w, y1 - y0);
      });
    } else if (pattern === 'border') {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w, 1); ctx.fillRect(0, h - 1, w, 1); ctx.fillRect(0, 0, 1, h); ctx.fillRect(w - 1, 0, 1, h);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(w, h); ctx.moveTo(w, 0); ctx.lineTo(0, h); ctx.stroke();
      const m = Math.max(8, Math.min(48, Math.floor(Math.min(w, h) / 8)));
      ctx.fillStyle = '#ff0000'; ctx.fillRect(0, 0, m, m);
      ctx.fillStyle = '#00ff00'; ctx.fillRect(w - m, 0, m, m);
      ctx.fillStyle = '#0000ff'; ctx.fillRect(0, h - m, m, m);
      ctx.fillStyle = '#ffff00'; ctx.fillRect(w - m, h - m, m, m);
    } else {
      ctx.fillStyle = SOLID[pattern]; ctx.fillRect(0, 0, w, h);
    }
    return { pattern, w, h };
  }

  /** Gắn một <canvas> phủ kín `host`, vẽ đúng cỡ điểm ảnh thật. test.size = {w,h} thì dùng đúng cỡ đó; không thì đo khung × devicePixelRatio và vẽ lại khi khung đổi cỡ. */
  function mount(host, test, getDpr) {
    const cv = host.ownerDocument.createElement('canvas');
    cv.className = 'testpat';
    cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;display:block;image-rendering:pixelated;background:#000';
    host.appendChild(cv);
    let cur = test && typeof test === 'object' ? test : {}, last = { w: 0, h: 0 }, ro = null;
    const measure = () => {
      const s = cur.size;
      if (s && s.w > 0 && s.h > 0) return { w: Math.round(s.w), h: Math.round(s.h) };
      const r = host.getBoundingClientRect(), k = typeof getDpr === 'function' && getDpr() > 0 ? getDpr() : 1;
      return { w: Math.max(1, Math.round(r.width * k)), h: Math.max(1, Math.round(r.height * k)) };
    };
    function redraw(t) {
      if (t && typeof t === 'object') cur = t;
      const sz = measure(); last = sz;
      cv.width = sz.w; cv.height = sz.h;   // đặt lại kích thước xoá canvas: vẽ lại toàn bộ
      draw(cv.getContext('2d'), sz.w, sz.h, cur);
    }
    redraw();
    if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(() => { const sz = measure(); if (sz.w !== last.w || sz.h !== last.h) redraw(); }); ro.observe(host); }
    return {
      canvas: cv, size: () => ({ ...last }), redraw,
      destroy() { if (ro) { try { ro.disconnect(); } catch (e) { /* ignore */ } ro = null; } cv.remove(); }
    };
  }

  const api = { PATTERNS, cabGrid, checkerData, draw, mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpTestPat = api;
})(typeof window !== 'undefined' ? window : globalThis);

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
 *
 * U7.6 — HIỆU CHUẨN NHIỀU LỚP (`opts.calib = { layers:[id…], num:'seq'|'rc'|'abc', spot:{x,y,w,h,shape}|null }`):
 *   có lớp → nền đen + CHỒNG các lớp bật (lưới cabin · đường chéo · trục giữa · vòng tròn 1:1 · ô RGBW · số cabin · viền ngoài · góc L · cạnh 1 px), mẫu chọn ở `pattern` bị bỏ qua;
 *   chỉ có `spot` (Soi vùng) → vẫn vẽ mẫu `pattern` nhưng CHỈ trong vùng đó, ngoài vùng đen. Không có `calib` = hành vi cũ y nguyên.
 *   normCalib(c) → null | { layers (đúng thứ tự cố định), num, spot }   numLabel(style, row, col, cols)   colName(i)   drawCalib(ctx, w, h, o)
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

  /** Vẽ MỘT mẫu cơ bản (đã chuẩn hoá `pattern`) — phần cũ của draw(), không đổi. */
  function drawBase(ctx, w, h, pattern, o) {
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
  }

  // ---- U7.6: hiệu chuẩn nhiều lớp + Soi vùng
  const ZSH = () => (typeof require === 'function' && typeof module !== 'undefined' ? require('./zoneshape') : root.sledZoneShape) || null;
  const CALIB_LAYERS = Object.freeze([
    { id: 'cabgrid', name: 'Lưới cabin' }, { id: 'diag', name: 'Đường chéo' }, { id: 'axes', name: 'Trục giữa' },
    { id: 'circle', name: 'Vòng tròn 1:1' }, { id: 'rgbw', name: 'Ô RGBW' }, { id: 'cabnum', name: 'Số cabin' },
    { id: 'frame', name: 'Viền ngoài' }, { id: 'corners', name: 'Góc L' }, { id: 'edge1', name: 'Cạnh 1 px' }
  ].map(Object.freeze));
  const CALIB_IDS = Object.freeze(CALIB_LAYERS.map(l => l.id));
  const NUM_STYLES = Object.freeze([
    { id: 'seq', name: '1, 2, 3…' }, { id: 'rc', name: 'Hàng-Cột (2-5)' }, { id: 'abc', name: 'Cột chữ + hàng (E2)' }
  ].map(Object.freeze));
  const NUM_IDS = Object.freeze(NUM_STYLES.map(n => n.id));
  const SPOT_LIM = 100000;
  /** A, B … Z, AA, AB … (i từ 0). */
  function colName(i) { let n = Math.max(0, Math.floor(i)) + 1, s = ''; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; }
  /** Nhãn số cabin: row, col tính từ 0; cols = tổng số cột (cho kiểu 1,2,3…). */
  function numLabel(style, row, col, cols) {
    if (style === 'rc') return (row + 1) + '-' + (col + 1);
    if (style === 'abc') return colName(col) + (row + 1);
    return String(row * cols + col + 1);
  }
  /** Chuẩn hoá `calib`: giá trị lạ → bỏ; không còn lớp lẫn vùng soi → null. Lớp xếp theo thứ tự vẽ cố định, không trùng. */
  function normCalib(c) {
    if (!c || typeof c !== 'object' || Array.isArray(c)) return null;
    const want = new Set(Array.isArray(c.layers) ? c.layers : []);
    const layers = CALIB_IDS.filter(id => want.has(id));
    const num = NUM_IDS.includes(c.num) ? c.num : 'seq';
    let spot = null;
    const q = c.spot;
    if (q && typeof q === 'object' && !Array.isArray(q)) {
      const v = [q.x, q.y, q.w, q.h].map(a => Math.round(Number(a)));
      if (v.every(Number.isFinite) && v[2] >= 1 && v[3] >= 1 && v.every(a => Math.abs(a) <= SPOT_LIM)) {
        const z = ZSH(); spot = { x: v[0], y: v[1], w: v[2], h: v[3], shape: z ? z.normShape(q.shape) : 'rect' };
      }
    }
    // S10.2: khung các vùng (tên + cỡ) chiếu lên LED để căn
    const zones = (Array.isArray(c.zones) ? c.zones.slice(0, 64) : []).map(r => {
      if (!r || typeof r !== 'object') return null;
      const v = [r.x, r.y, r.w, r.h].map(a => Math.round(Number(a)));
      if (!v.every(Number.isFinite) || v[2] < 1 || v[3] < 1 || !v.every(a => Math.abs(a) <= SPOT_LIM)) return null;
      const z = ZSH(); return { x: v[0], y: v[1], w: v[2], h: v[3], shape: z ? z.normShape(r.shape) : 'rect', name: String(r.name || '').slice(0, 30) };
    }).filter(Boolean);
    if (!layers.length && !spot && !zones.length) return null;
    return { layers, num, spot, ...(zones.length ? { zones } : {}) };
  }
  function drawCalib(ctx, w, h, o) {
    const on = new Set(o.calib.layers), cab = o.cab, g = cabGrid(w, h, cab), m = Math.min(w, h);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    if (on.has('cabgrid')) {
      ctx.fillStyle = '#7a7a7a';
      for (let c = 0; c <= g.cols; c++) ctx.fillRect(Math.min(c * g.cw, w - 1), 0, 1, h);
      for (let r = 0; r <= g.rows; r++) ctx.fillRect(0, Math.min(r * g.ch, h - 1), w, 1);
    }
    if (on.has('diag')) { ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w, h); ctx.moveTo(w, 0); ctx.lineTo(0, h); ctx.stroke(); }
    if (on.has('axes')) { ctx.fillStyle = '#00e5ff'; ctx.fillRect(0, Math.floor(h / 2), w, 1); ctx.fillRect(Math.floor(w / 2), 0, 1, h); }
    if (on.has('circle')) { ctx.strokeStyle = '#ff9f0a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(w / 2, h / 2, Math.max(1, m / 2 - 2), 0, Math.PI * 2); ctx.stroke(); }
    if (on.has('rgbw')) {
      const s = Math.max(8, Math.min(120, Math.floor(m / 6))), x0 = Math.round((w - 4 * s) / 2), y0 = Math.max(6, Math.round(h * 0.06));
      ['#ff0000', '#00ff00', '#0000ff', '#ffffff'].forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(x0 + i * s, y0, s, s); });
    }
    if (on.has('cabnum') && Math.min(g.cw, g.ch) >= 24) {
      const base = Math.max(8, Math.floor(Math.min(g.cw, g.ch) * 0.34));
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
        const x = c * g.cw, y = r * g.ch, cw = Math.min(g.cw, w - x), ch = Math.min(g.ch, h - y);
        if (cw < 12 || ch < 12) continue;
        const t = numLabel(o.calib.num, r, c, g.cols), fs = Math.max(8, Math.min(base, Math.floor((cw - 6) / (t.length * 0.62))));
        ctx.font = '700 ' + fs + 'px "Segoe UI",system-ui,sans-serif'; ctx.fillText(t, x + cw / 2, y + ch / 2);
      }
    }
    if (on.has('frame')) { ctx.fillStyle = '#ff3b30'; ctx.fillRect(0, 0, w, 2); ctx.fillRect(0, h - 2, w, 2); ctx.fillRect(0, 0, 2, h); ctx.fillRect(w - 2, 0, 2, h); }
    if (on.has('corners')) {
      const a = Math.max(16, Math.min(96, Math.floor(m / 6))), t = 4; ctx.fillStyle = '#34c759';
      ctx.fillRect(0, 0, a, t); ctx.fillRect(0, 0, t, a); ctx.fillRect(w - a, 0, a, t); ctx.fillRect(w - t, 0, t, a);
      ctx.fillRect(0, h - t, a, t); ctx.fillRect(0, h - a, t, a); ctx.fillRect(w - a, h - t, a, t); ctx.fillRect(w - t, h - a, t, a);
    }
    if (on.has('edge1')) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, 1); ctx.fillRect(0, h - 1, w, 1); ctx.fillRect(0, 0, 1, h); ctx.fillRect(w - 1, 0, 1, h); }
  }
  /** S10.2: viền từng vùng + nhãn «tên · rộng×cao». */
  function drawZones(ctx, zones) {
    const sh = ZSH();
    for (const r of zones) {
      ctx.save(); ctx.strokeStyle = '#29b6f6'; ctx.lineWidth = 2;
      if (sh) sh.tracePath(ctx, r.shape, r.x + 1, r.y + 1, Math.max(1, r.w - 2), Math.max(1, r.h - 2)); else { ctx.beginPath(); ctx.rect(r.x + 1, r.y + 1, r.w - 2, r.h - 2); }
      ctx.stroke();
      const fs = Math.max(8, Math.min(28, Math.floor(Math.min(r.w, r.h) / 8)));
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 ' + fs + 'px "Segoe UI",system-ui,sans-serif';
      ctx.fillText(r.name + ' · ' + r.w + '×' + r.h, r.x + r.w / 2, r.y + r.h / 2);
      ctx.restore();
    }
  }
  /** Soi vùng: giữ lại nội dung ĐÃ VẼ chỉ trong hình của vùng, ngoài vùng đen (dùng được cả với putImageData của ô cờ). */
  function maskSpot(ctx, w, h, sp) {
    const z = ZSH(); ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    if (z) z.tracePath(ctx, sp.shape, sp.x, sp.y, sp.w, sp.h); else { ctx.beginPath(); ctx.rect(sp.x, sp.y, sp.w, sp.h); }
    ctx.fillStyle = '#000'; ctx.fill();
    ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  /** Vẽ mẫu `opts.pattern` lên ctx kích thước w×h. Mẫu lạ -> 'cabin'. `opts.calib` (U7.6) chồng lớp / Soi vùng. Trả { pattern, w, h } (+ calib khi có). */
  function draw(ctx, w, h, opts) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    const o = opts && typeof opts === 'object' ? opts : {};
    const pattern = PATTERNS.includes(o.pattern) ? o.pattern : 'cabin';
    if ('imageSmoothingEnabled' in ctx) ctx.imageSmoothingEnabled = false;
    const calib = normCalib(o.calib);
    if (!calib) { drawBase(ctx, w, h, pattern, o); return { pattern, w, h }; }
    if (calib.layers.length) drawCalib(ctx, w, h, { ...o, calib });
    else if (calib.zones && !calib.spot) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h); } else drawBase(ctx, w, h, pattern, o);
    if (calib.zones) drawZones(ctx, calib.zones);
    if (calib.spot) maskSpot(ctx, w, h, calib.spot);
    return { pattern, w, h, calib };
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

  const api = { PATTERNS, CALIB_LAYERS, CALIB_IDS, NUM_STYLES, NUM_IDS, cabGrid, checkerData, colName, numLabel, normCalib, drawCalib, draw, mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpTestPat = api;
})(typeof window !== 'undefined' ? window : globalThis);

'use strict';
/**
 * U7.7 — Vẽ sơ đồ Map LED ra ảnh PNG ĐÚNG cỡ canvas (W×H điểm ảnh) kèm BẢNG VÙNG (X / Y / Rộng / Cao). Bộ vẽ thuần (nhận ctx 2D, test được bằng canvas giả).
 *   sledMapExport.draw(ctx, plan)   plan = { name, w, h, rows:[{ n, name, x, y, w, h, shape }] } (do main/mapexport.pngPlan trả về)
 *     -> { fontPx, table: true|false, panel:{x,y,w,h}|null }
 * Vùng vẽ ĐÚNG hình (renderer/zoneshape.js), có số thứ tự + tên + cỡ; bảng nằm góc trên trái, chữ tự co theo cỡ canvas (≥ 9 px); canvas quá nhỏ không đủ chỗ thì bỏ bảng (table:false).
 */
(function (root) {
  const ZS = (typeof module !== 'undefined' && module.exports) ? require('./zoneshape') : root.sledZoneShape;
  const COLORS = ['#29b6f6', '#ffb74d', '#81c784', '#ba68c8', '#f06292', '#4db6ac', '#fff176', '#90a4ae'];
  const MIN_FONT = 9, MAX_FONT = 40;
  const HEAD = ['#', 'Tên', 'X', 'Y', 'Rộng', 'Cao'];

  const cut = (s, n) => (String(s).length > n ? String(s).slice(0, n - 1) + '…' : String(s));
  /** Dòng chữ của bảng: tiêu đề, các dòng vùng, dòng cỡ canvas. Tên cắt ở 18 ký tự. */
  function tableText(plan) {
    return plan.rows.map(r => [String(r.n), cut(r.name, 18), String(r.x), String(r.y), String(r.w), String(r.h)]);
  }
  const fontFor = plan => Math.max(MIN_FONT, Math.min(MAX_FONT, Math.round(Math.min(plan.w, plan.h) / 40)));

  function draw(ctx, plan) {
    const W = plan.w, H = plan.h, rows = plan.rows;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#0b0b12'; ctx.fillRect(0, 0, W, H);
    const lw = Math.max(2, Math.round(Math.min(W, H) / 400));
    ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    const fz = fontFor(plan);
    // vùng
    rows.forEach((r, i) => {
      const c = COLORS[i % COLORS.length];
      ZS.tracePath(ctx, r.shape, r.x, r.y, r.w, r.h);
      ctx.fillStyle = c; ctx.globalAlpha = 0.28; ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.stroke();
      ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold ' + fz + 'px "Segoe UI", Arial, sans-serif';
      ctx.fillText(r.n + ' · ' + r.name, r.x + lw + 4, r.y + lw + 3);
      ctx.fillStyle = '#d6d6e2'; ctx.font = Math.max(MIN_FONT, fz - 2) + 'px "Segoe UI", Arial, sans-serif';
      ctx.fillText(r.w + ' × ' + r.h, r.x + lw + 4, r.y + lw + 3 + fz + 3);
      ctx.restore();
    });
    // viền canvas
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.strokeRect(0.5, 0.5, W - 1, H - 1);
    // bảng vùng
    const body = tableText(plan), lineH = Math.round(fz * 1.45), pad = Math.round(fz * 0.7);
    const title = (plan.name || 'Map LED') + ' — ' + W + ' × ' + H + ' điểm ảnh';
    ctx.font = fz + 'px "Segoe UI", Arial, sans-serif';
    const colW = HEAD.map((h, k) => Math.max(ctx.measureText(h).width, ...body.map(b => ctx.measureText(b[k]).width)) + fz);
    const pw = Math.ceil(Math.max(colW.reduce((a, b) => a + b, 0), ctx.measureText(title).width) + pad * 2);
    const ph = Math.ceil(lineH * (body.length + 2) + pad * 2);
    const margin = Math.max(6, Math.round(fz * 0.6));
    let out = { fontPx: fz, table: false, panel: null };
    if (pw + margin * 2 <= W && ph + margin * 2 <= H) {
      const px = margin, py = margin;
      ctx.fillStyle = '#000000'; ctx.globalAlpha = 0.82; ctx.fillRect(px, py, pw, ph); ctx.globalAlpha = 1;
      ctx.strokeStyle = '#6a6a80'; ctx.lineWidth = 1; ctx.strokeRect(px + 0.5, py + 0.5, pw - 1, ph - 1);
      ctx.fillStyle = '#e6c675'; ctx.font = 'bold ' + fz + 'px "Segoe UI", Arial, sans-serif'; ctx.fillText(title, px + pad, py + pad);
      let y = py + pad + lineH;
      const row = (cells, color, bold) => {
        ctx.fillStyle = color; ctx.font = (bold ? 'bold ' : '') + fz + 'px "Segoe UI", Arial, sans-serif';
        let x = px + pad; cells.forEach((t, k) => { ctx.fillText(t, x, y); x += colW[k]; }); y += lineH;
      };
      row(HEAD, '#29b6f6', true);
      body.forEach(b => row(b, '#ffffff', false));
      out = { fontPx: fz, table: true, panel: { x: px, y: py, w: pw, h: ph } };
    }
    ctx.restore();
    return out;
  }

  const api = { HEAD, MIN_FONT, MAX_FONT, COLORS, fontFor, tableText, draw };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.sledMapExport = api;
})(typeof window !== 'undefined' ? window : globalThis);

'use strict';
/**
 * U9.6d — Ngân sách hiệu năng cho Video FX (logic thuần: chạy được bằng `node`, không cần Electron/DOM).
 * Cộng "điểm nặng" của mọi hiệu ứng đang BẬT (Video FX theo lớp + Composition effects) rồi so với một ngân sách tham chiếu,
 * để cửa sổ SMIX cảnh báo TRƯỚC khi máy đuối và chỉ ra hiệu ứng nặng nhất khi đồng hồ FPS (18.8) báo quá tải.
 *
 *   const B = window.sledVfxBudget  (hoặc require('./vfx-budget'))
 *   B.assess({ layers:[{id,name,fx,hidden,solo}], compFx:[…] }, { budget, fps, nameOf }) ->
 *     { total, budget, ratio, level:'ok'|'near'|'over', ctl, ctlMax, ctlOver, items:[{kind,id,name,cost}], heaviest, effects, warn:[…], label, title }
 *   B.costOf(id) · B.layerCost(fxList) · B.compCost(list)
 *
 * Quy ước điểm (số ước lượng, KHÔNG phải số đo thật — xem tài liệu «Video FX — ngân sách hiệu năng (U9.6d)»):
 *   - mỗi lớp có ≥ 1 hiệu ứng bật: +PER_LAYER (một bộ vẽ WebGL + ảnh đệm) + tổng điểm từng hiệu ứng;
 *   - Composition effects có ≥ 1 bước bật: +COMP_BASE (dựng bộ lọc trên cả khung) + COMP_STEP mỗi bước;
 *   - lớp ẩn / bị solo loại / không có hiệu ứng bật: 0 điểm (không vẽ).
 * Mọi đầu vào lạ → ép về an toàn, không ném lỗi (R4).
 */
(function (root) {
  const COST = Object.freeze({
    brightcontrast: 1, huerotate: 1, saturation: 1, blackwhite: 1, sepia: 1, invert: 1, colorize: 1, duotone: 1, rainbowmap: 1, posterize: 1, threshold: 1,
    mirror: 1, tile: 2, pixelate: 1, zoomrotate: 2, crop: 1, shake: 1,
    kaleido: 3, twirl: 3, wavewarp: 2, ripple: 3, fisheye: 2, tunnel: 3
  });
  const DEF_COST = 2;        // id lạ (hiệu ứng thêm sau này): coi như vừa
  const PER_LAYER = 2, COMP_BASE = 2, COMP_STEP = 2;
  const BUDGET = 24;         // ngân sách tham chiếu (cấu hình Intel HD 630 — CHỜ XÁC NHẬN trên máy thật)
  const NEAR = 0.75;         // từ 75% ngân sách trở lên: «gần trần»
  const CTL_MAX = 6;         // trần bộ vẽ WebGL cùng lúc (khớp vfx.js MAX_CTL)
  const MAX_LAYERS = 12, MAX_FX = 4, MAX_COMP = 8;

  const isObj = v => v && typeof v === 'object';
  const costOf = id => (typeof id === 'string' && Object.prototype.hasOwnProperty.call(COST, id) ? COST[id] : DEF_COST);
  const on = e => isObj(e) && typeof e.id === 'string' && e.on !== false;
  const r1 = v => Math.round(v * 10) / 10;

  /** Điểm của chuỗi hiệu ứng một lớp (chỉ mục bật; ≤ 4 mục như vfx.js). 0 nếu không có mục bật. */
  function layerCost(fx) {
    if (!Array.isArray(fx)) return 0;
    let n = 0, s = 0;
    for (const e of fx.slice(0, MAX_FX)) if (on(e)) { n++; s += costOf(e.id); }
    return n ? PER_LAYER + s : 0;
  }
  /** Điểm của Composition effects (chỉ mục bật; ≤ 8). 0 nếu không có mục bật. */
  function compCost(list) {
    if (!Array.isArray(list)) return 0;
    const n = list.slice(0, MAX_COMP).filter(on).length;
    return n ? COMP_BASE + COMP_STEP * n : 0;
  }

  function fmtN(v) { return String(r1(v)).replace('.', ','); }

  /**
   * Đánh giá. `o.budget` (số > 0) đổi ngân sách; `o.nameOf(id)` đổi id hiệu ứng → tên hiển thị; `o.fps` = bản tin FPS (18.8) đã lọc: { overloaded, slow:[idLớp], rafBad, hidden }.
   */
  function assess(state, o) {
    o = isObj(o) ? o : {}; state = isObj(state) ? state : {};
    const budget = typeof o.budget === 'number' && Number.isFinite(o.budget) && o.budget > 0 ? o.budget : BUDGET;
    const nameOf = typeof o.nameOf === 'function' ? id => { try { return String(o.nameOf(id) || id); } catch (e) { return id; } } : id => id;
    const layers = Array.isArray(state.layers) ? state.layers.filter(isObj).slice(0, MAX_LAYERS) : [];
    const anySolo = layers.some(l => l.solo === true && l.hidden !== true);
    const items = [], effects = [];
    let ctl = 0;
    layers.forEach((l, i) => {
      const live = l.hidden !== true && (!anySolo || l.solo === true);
      const cost = live ? layerCost(l.fx) : 0;
      if (!cost) return;
      ctl++;
      const name = typeof l.name === 'string' && l.name ? l.name : 'Lớp ' + (i + 1);
      items.push({ kind: 'layer', id: typeof l.id === 'string' ? l.id : '', name, cost });
      for (const e of l.fx.slice(0, MAX_FX)) if (on(e)) effects.push({ kind: 'layer', layerId: typeof l.id === 'string' ? l.id : '', layerName: name, id: e.id, name: nameOf(e.id), cost: costOf(e.id) });
    });
    const cc = compCost(state.compFx);
    if (cc) {
      items.push({ kind: 'comp', id: '', name: 'Composition effects', cost: cc });
      for (const e of state.compFx.slice(0, MAX_COMP)) if (on(e)) effects.push({ kind: 'comp', layerId: '', layerName: 'Composition effects', id: e.id, name: nameOf(e.id), cost: costOf(e.id) });
    }
    const total = r1(items.reduce((s, x) => s + x.cost, 0));
    const ratio = Math.round(total / budget * 100) / 100;
    const level = ratio > 1 ? 'over' : ratio >= NEAR ? 'near' : 'ok';
    const ctlOver = ctl > CTL_MAX;
    // hiệu ứng nặng nhất: điểm cao nhất; bằng nhau thì ưu tiên cái đứng trước (ổn định)
    let heaviest = null;
    for (const e of effects) if (!heaviest || e.cost > heaviest.cost) heaviest = e;
    const f = isObj(o.fps) && o.fps.hidden !== true ? o.fps : null;
    const slowIds = f && Array.isArray(f.slow) ? f.slow : [];
    const overloaded = !!(f && (f.overloaded === true || f.rafBad === true || slowIds.length));
    // khi đang quá tải: ưu tiên chỉ hiệu ứng nặng nhất trên LỚP chạy chậm; không có thì lấy nặng nhất chung
    let culprit = heaviest;
    if (overloaded && slowIds.length) {
      const sl = effects.filter(e => e.kind === 'layer' && slowIds.includes(e.layerId));
      let h = null; for (const e of sl) if (!h || e.cost > h.cost) h = e;
      if (h) culprit = h;
    }
    const where = e => e.name + (e.kind === 'comp' ? ' (Composition effects)' : ' (' + e.layerName + ')');
    const warn = [];
    if (ctlOver) warn.push('Có ' + ctl + ' lớp bật hiệu ứng nhưng chỉ ' + CTL_MAX + ' lớp được vẽ hiệu ứng cùng lúc: lớp còn lại hiện hình gốc. Tắt hiệu ứng ở bớt một lớp.');
    if (level === 'over') warn.push('Hiệu ứng video đang rất nặng (' + fmtN(total) + '/' + fmtN(budget) + ' điểm)' + (heaviest ? ', nặng nhất: ' + where(heaviest) : '') + '. Tắt bớt hiệu ứng hoặc bỏ nhóm Biến dạng nặng để màn LED không giật.');
    if (overloaded && effects.length && culprit) warn.push('Máy đang quá tải và có hiệu ứng đang bật: thử tắt ' + where(culprit) + ' trước.');
    const label = 'Ngân sách hiệu ứng: ' + fmtN(total) + '/' + fmtN(budget);
    const title = !items.length ? 'Chưa có hiệu ứng video nào đang bật.'
      : label + ' điểm (' + Math.round(ratio * 100) + '%) — ' + (level === 'over' ? 'vượt trần, màn LED có thể giật.' : level === 'near' ? 'gần trần, cân nhắc bớt hiệu ứng nặng.' : 'còn dư.') +
        ' Số ước lượng, chưa đo trên máy thật.';
    return { total, budget, ratio, level, ctl, ctlMax: CTL_MAX, ctlOver, items, heaviest, effects, overloaded, warn, label, title };
  }

  const api = { assess, costOf, layerCost, compCost, COST, BUDGET, NEAR, CTL_MAX, PER_LAYER, COMP_BASE, COMP_STEP };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.sledVfxBudget = api;
})(typeof window !== 'undefined' ? window : globalThis);

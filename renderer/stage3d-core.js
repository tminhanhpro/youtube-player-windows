'use strict';
/**
 * U7.10 — Minh hoạ 3D sân khấu (logic thuần, không DOM; trình duyệt dùng qua window.sledStage3d).
 * CHỈ là hình minh hoạ lắp đặt: không đổi canvas/Map/pixel xuất, không gọi IPC.
 *   normShape(v)            { shape:'flat'|'curve', joint 0–30° (góc lệch giữa hai cột cabin kề nhau), view −80…80° (góc nhìn) }
 *   plan(state, shape, o)   nhìn từ trên xuống: các khối cột (gom ≤ o.maxGroups) + thông số { arcDeg, radiusM, chordM, depthM, ... } + text
 * Quy ước: x sang phải, z về phía khán giả; màn cong thì hai đầu hướng ra phía khán giả (lõm về phía khán giả).
 */
(function (root) {
  const CB = (typeof require === 'function' && typeof module !== 'undefined') ? require('./cabin') : root.sledCabin;
  const num = v => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(String(v).replace(',', '.')) : NaN);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const r2 = v => Math.round(v * 100) / 100;
  const fm = v => String(r2(v)).replace('.', ',');
  const rad = d => d * Math.PI / 180;
  function normShape(v) {
    const o = v && typeof v === 'object' ? v : {};
    const j = num(o.joint), w = num(o.view);
    return { shape: o.shape === 'curve' ? 'curve' : 'flat', joint: Number.isFinite(j) ? clamp(Math.round(j * 2) / 2, 0, 30) : 5, view: Number.isFinite(w) ? clamp(Math.round(w), -80, 80) : 30 };
  }
  /** state = { cabin, cols, rows } (như sledCabin.normState). */
  function plan(state, shapeIn, opt) {
    const s = CB.normState(state), sh = normShape(shapeIn), c = s.cabin, maxG = clamp(Math.round((opt && opt.maxGroups) || 64), 1, 256);
    const wM = c.mmw / 1000, hM = c.mmh / 1000, cols = s.cols, rows = s.rows;
    let joint = sh.shape === 'curve' && cols > 1 ? sh.joint : 0, clamped = false;
    if (joint * (cols - 1) > 360) { joint = Math.floor(360 / (cols - 1) * 100) / 100; clamped = true; }
    const arcDeg = r2(joint * (cols - 1));
    // đường gấp khúc nhìn từ trên: mép trái của từng cột
    const px = new Array(cols + 1), pz = new Array(cols + 1), hd = new Array(cols);
    px[0] = 0; pz[0] = 0;
    for (let i = 0; i < cols; i++) {
      hd[i] = -arcDeg / 2 + i * joint;
      px[i + 1] = px[i] + wM * Math.cos(rad(hd[i])); pz[i + 1] = pz[i] + wM * Math.sin(rad(hd[i]));
    }
    // nửa đầu hd<0 nên z giảm về giữa rồi tăng lại: hai đầu ra phía khán giả (lõm về phía khán giả)
    const zs = pz;
    const minX = Math.min(...px), maxX = Math.max(...px), minZ = Math.min(...zs), maxZ = Math.max(...zs);
    const cx = (minX + maxX) / 2;
    const X = px.map(v => v - cx), Z = zs.map(v => v - minZ);
    const g = Math.ceil(cols / maxG), groups = [];
    for (let a = 0; a < cols; a += g) {
      const b = Math.min(cols, a + g), dx = X[b] - X[a], dz = Z[b] - Z[a];
      groups.push({ from: a, span: b - a, x: (X[a] + X[b]) / 2, z: (Z[a] + Z[b]) / 2, widthM: Math.hypot(dx, dz), headingDeg: r2(Math.atan2(dz, dx) * 180 / Math.PI) });
    }
    const chordM = r2(Math.hypot(X[cols] - X[0], Z[cols] - Z[0])), depthM = r2(maxZ - minZ);
    const radiusM = joint > 0 ? r2(wM / (2 * Math.sin(rad(joint) / 2))) : null;
    const ras = CB.raster(s);
    const text = sh.shape === 'curve' && cols > 1
      ? 'Màn cong: khớp ' + fm(joint) + '° · tổng góc ' + fm(arcDeg) + '° · bán kính ≈ ' + fm(radiusM || 0) + ' m · dây cung ' + fm(chordM) + ' m · độ sâu ' + fm(depthM) + ' m · ' + CB.summary(ras) + (clamped ? ' (đã giới hạn tổng góc 360°)' : '')
      : 'Màn phẳng: ' + CB.sizeText(ras) + ' · ' + CB.summary(ras);
    return { ok: true, shape: sh.shape, joint, arcDeg, radiusM, chordM, depthM, widthM: r2(cols * wM), heightM: r2(rows * hM), cols, rows, groups, groupSize: g, clamped, text };
  }
  const api = { normShape, plan };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.sledStage3d = Object.assign(root.sledStage3d || {}, api);
})(typeof window !== 'undefined' ? window : globalThis);

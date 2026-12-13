'use strict';
/**
 * U9.5a — LÕI THUẦN của giao diện Video FX trong cửa sổ SMIX (nút «V» trên mỗi lớp + bảng Browser → Effects). Không đụng DOM, không gọi IPC:
 * mọi hàm nhận danh sách `layer.fx` hiện có + sổ đăng ký hiệu ứng (renderer/vfx.js, đã nạp vfx-color / vfx-distort-a / vfx-distort-b) và TRẢ danh sách MỚI
 * (đã qua `normList`) để giao diện gửi `kmixLayerSet(id, { fx })`. Danh sách cũ không bao giờ bị sửa tại chỗ.
 *
 *   fold(s)                         bỏ dấu tiếng Việt + chữ thường (đ → d) để tìm không dấu
 *   catalog(V, query)               -> [{ group, label, items:[{ id, name, animated, params }] }] — 2 nhóm Color / Distortion theo thứ tự đăng ký; query lọc theo tên/mã, không dấu, nhiều từ = phải khớp đủ
 *   add(list, id, V)                -> { list } | { reason: 'MAX' | 'UNKNOWN' } — thêm vào CUỐI chuỗi (vẽ sau cùng), tham số mặc định (không ghi p)
 *   toggle(list, i) · remove(list, i) · move(list, i, dir)   dir −1 = lên (vẽ trước), +1 = xuống; ngoài biên -> trả nguyên danh sách
 *   setParam(list, i, key, value, V)  kẹp min…max, làm tròn theo bước; bằng mặc định thì GỠ khoá (giữ dữ liệu gọn, R2)
 *   resetParam(list, i, key) · resetAll(list, i)
 *   step(q)                         bước của thanh trượt: tham số rời rạc (số múi, số mức, kiểu, edge…) và góc (°) -> 1, còn lại bước tròn 1·2·5×10^k gần (max − min)/100
 *   fmt(q, v)                       chuỗi hiển thị số (dấu phẩy thập phân kiểu Việt)
 *   paramsOf(entry, V)              -> [{ key, label, min, max, def, step, value, isDef }]
 *   vState(list, V)                 -> { text, title, count, on } cho nút V (tooltip đúng chữ plan khi chưa có hiệu ứng)
 *   DND                             kiểu dữ liệu kéo thả từ Browser vào đầu lớp
 *   compAdapter(V, Comp)            (U9.6c) «V giả» cho hiệu ứng TOÀN COMPOSITION: cùng các hàm ở trên chạy được với nó — chỉ 11 hiệu ứng nhóm Màu (get/list), trần 8 (MAX_FX), chuẩn hoá bằng Comp.normList
 *   cState(list, VC)                (U9.6c) -> { text, title, count, on } cho nút «✦ FX tổng n/8» trên thanh SMIX
 */
(function (root) {
  const DND = 'application/x-sled-vfx';
  const GROUPS = [['color', 'Màu (Color)'], ['distort', 'Biến dạng (Distortion)']];
  const EMPTY_TITLE = 'Video FX: chưa có hiệu ứng – bấm để thêm';
  const isNum = v => typeof v === 'number' && Number.isFinite(v);
  const MAXN = V => (V && V.MAX_FX) || 4;

  function fold(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().trim();
  }
  const norm = (V, list) => V.normList(Array.isArray(list) ? list : []);

  function catalog(V, query) {
    const words = fold(query).split(/\s+/).filter(Boolean);
    const defs = V.list();
    return GROUPS.map(([group, label]) => ({
      group, label,
      items: defs.filter(d => d.group === group).filter(d => { const hay = fold(d.name + ' ' + d.id); return words.every(w => hay.includes(w)); })
        .map(d => ({ id: d.id, name: d.name, animated: d.animated, params: d.params.length }))
    }));
  }

  function add(list, id, V) {
    const cur = norm(V, list);
    if (!V.get(id)) return { reason: 'UNKNOWN' };
    if (cur.length >= MAXN(V)) return { reason: 'MAX' };
    return { list: norm(V, cur.concat([{ id }])) };
  }
  const inRange = (cur, i) => Number.isInteger(i) && i >= 0 && i < cur.length;
  const copy = cur => cur.map(e => Object.assign({}, e, e.p ? { p: Object.assign({}, e.p) } : {}));

  function toggle(list, i, V) {
    const cur = copy(norm(V, list)); if (!inRange(cur, i)) return cur;
    if (cur[i].on === false) delete cur[i].on; else cur[i].on = false;
    return norm(V, cur);
  }
  function remove(list, i, V) { const cur = copy(norm(V, list)); if (inRange(cur, i)) cur.splice(i, 1); return norm(V, cur); }
  function move(list, i, dir, V) {
    const cur = copy(norm(V, list)), j = i + (dir < 0 ? -1 : 1);
    if (!inRange(cur, i) || !inRange(cur, j)) return cur;
    const t = cur[i]; cur[i] = cur[j]; cur[j] = t;
    return norm(V, cur);
  }

  /** Tham số rời rạc (số đếm / kiểu chọn) và góc độ (°) đi theo bước 1; còn lại 100 nấc. */
  const DISCRETE = new Set(['levels', 'mode', 'cols', 'rows', 'flip', 'cells', 'edge', 'stretch', 'segments', 'arms']);
  function step(q) {
    const intish = [q.min, q.max, q.def].every(Number.isInteger);
    if (intish && (DISCRETE.has(q.key) || /\(°\)/.test(q.label || ''))) return 1;
    const raw = (q.max - q.min) / 100, e = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / e;
    return Math.round((m >= 5 ? 5 : m >= 2 ? 2 : 1) * e * 1e9) / 1e9;   // bước «tròn» 1 · 2 · 5 × 10^k gần (max − min)/100
  }
  function snap(q, v) {
    const s = step(q);
    if (Math.abs(v - q.def) < s / 2) return q.def;   // giá trị mặc định luôn chọn lại được dù không rơi đúng nấc
    const r = Math.min(q.max, Math.max(q.min, Math.round(v / s) * s));   // nấc là bội số của bước (số tròn), rồi kẹp
    return Math.round(r * 1e6) / 1e6;
  }
  function setParam(list, i, key, value, V) {
    const cur = copy(norm(V, list)); if (!inRange(cur, i) || !isNum(value)) return cur;
    const def = V.get(cur[i].id), q = def && def.params.find(x => x.key === key); if (!q) return cur;
    const v = snap(q, value), p = Object.assign({}, cur[i].p || {});
    if (Math.abs(v - q.def) < 1e-9) delete p[key]; else p[key] = v;
    if (Object.keys(p).length) cur[i].p = p; else delete cur[i].p;
    return norm(V, cur);
  }
  function resetParam(list, i, key, V) {
    const cur = copy(norm(V, list)); if (!inRange(cur, i) || !cur[i].p) return cur;
    delete cur[i].p[key]; if (!Object.keys(cur[i].p).length) delete cur[i].p;
    return norm(V, cur);
  }
  function resetAll(list, i, V) { const cur = copy(norm(V, list)); if (inRange(cur, i)) delete cur[i].p; return norm(V, cur); }

  function fmt(q, v) {
    const s = step(q);
    const d = s >= 1 ? 0 : s >= 0.1 ? 1 : s >= 0.01 ? 2 : 3;
    return (Math.round(v * 10 ** d) / 10 ** d).toFixed(d).replace('.', ',').replace(/^-0(,0*)?$/, '0$1');
  }
  function paramsOf(entry, V) {
    const def = entry && V.get(entry.id); if (!def) return [];
    const vals = V.resolveParams(def, entry.p);
    return def.params.map((q, k) => ({ key: q.key, label: q.label, min: q.min, max: q.max, def: q.def, step: step(q), value: vals[k], isDef: Math.abs(vals[k] - q.def) < 1e-9 }));
  }

  function vState(list, V) {
    const cur = norm(V, list);
    if (!cur.length) return { text: 'V', title: EMPTY_TITLE, count: 0, on: false };
    const names = cur.map(e => { const d = V.get(e.id); return (d ? d.name : e.id + ' (không rõ)') + (e.on === false ? ' – tắt' : ''); });
    const on = cur.some(e => e.on !== false && V.get(e.id));
    return { text: 'V' + cur.length, title: 'Video FX: ' + cur.length + '/' + MAXN(V) + ' hiệu ứng (' + names.join(', ') + ') – bấm để sửa', count: cur.length, on };
  }

  /** U9.6c: bộ chuyển để dùng lại toàn bộ hàm của lõi cho hiệu ứng toàn composition (không viết lại luật thêm/xoá/đổi chỗ/kẹp tham số). */
  function compAdapter(V, Comp) {
    const isColor = d => !!d && d.group === 'color' && Comp.IDS.includes(d.id);
    return {
      MAX_FX: Comp.MAX,
      normList: Comp.normList,
      get: id => { const d = V.get(id); return isColor(d) ? d : null; },
      list: () => V.list().filter(isColor),
      resolveParams: (def, p) => V.resolveParams(def, p)
    };
  }
  const COMP_EMPTY_TITLE = 'Composition effects: chưa có hiệu ứng – bấm để thêm (áp lên hình đã trộn của mọi lớp)';
  function cState(list, VC) {
    const cur = norm(VC, list), max = MAXN(VC);
    if (!cur.length) return { text: '✦ FX tổng 0/' + max, title: COMP_EMPTY_TITLE, count: 0, on: false };
    const names = cur.map(e => { const d = VC.get(e.id); return (d ? d.name : e.id) + (e.on === false ? ' – tắt' : ''); });
    const on = cur.some(e => e.on !== false);
    return { text: '✦ FX tổng ' + cur.length + '/' + max, title: 'Composition effects: ' + cur.length + '/' + max + ' hiệu ứng (' + names.join(', ') + ') – bấm để sửa', count: cur.length, on };
  }

  const api = { DND, GROUPS, EMPTY_TITLE, COMP_EMPTY_TITLE, compAdapter, cState, fold, catalog, add, toggle, remove, move, step, snap, setParam, resetParam, resetAll, fmt, paramsOf, vState };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.sledVfxPanel = api;
})(typeof window !== 'undefined' ? window : globalThis);

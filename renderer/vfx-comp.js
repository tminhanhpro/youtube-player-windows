'use strict';
/**
 * U9.6a — HIỆU ỨNG TOÀN COMPOSITION (Màu). Cùng 11 hiệu ứng nhóm «Màu» của Video FX (vfx-color.js) nhưng áp lên TOÀN BỘ hình đã trộn của SMIX
 * (mọi lớp chồng nhau), tối đa 8 hiệu ứng, chạy lần lượt từ trên xuống. Không dùng WebGL: chuỗi được dịch thành MỘT bộ lọc SVG (feColorMatrix /
 * feComponentTransfer / feComposite) đặt lên nhóm `#kmixbox` của cửa sổ Output (U9.6b) — nhẹ hơn 8 lượt shader trên toàn khung 1080p.
 * Chỉ nhóm Màu: nhóm Biến dạng cần lấy mẫu lại điểm ảnh (WebGL) nên KHÔNG áp toàn composition (đúng plan).
 *
 * Dữ liệu (lưu trong `kmix.compFx`, tuỳ chọn — R2): mảng ≤ 8 mục `{ id, on?:false, p?:{ khoá: số } }` giống `layer.fx`. Thiếu/hỏng = không hiệu ứng.
 * Id không thuộc nhóm Màu (kể cả id lạ) bị BỎ khi chuẩn hoá — khác `layer.fx` (giữ id lạ) vì ở đây không có bộ vẽ nào để bỏ qua an toàn (R4).
 *
 *   MAX = 8 · IDS (11 hiệu ứng Màu)
 *   normList(raw)            chuẩn hoá: chỉ id nhóm Màu, ≤ 8 mục, `on:false` chỉ ghi khi tắt, `p` ≤ 8 khoá số hữu hạn. Hỏng -> [].
 *   compile(list)            -> [{ id, steps:[…] }] chỉ các mục đang bật và không phải «đồng nhất» (mức = 0). Bước: { k:'matrix', m:[20] } · { k:'lin', s, i } ·
 *                              { k:'table', r:[], g:[], b:[] } · { k:'discrete', v:[] } · { k:'mix', a } (a·kết quả + (1−a)·đầu vào của hiệu ứng).
 *   simulate(plan, rgb01)    chạy đúng ngữ nghĩa các bước (kẹp 0..1 sau mỗi bước như SVG) -> rgb01 — để test so với bản tham chiếu GLSL/JS của vfx-color.js.
 *   toSvg(list, id)          -> chuỗi <svg><filter id=…>…</filter></svg> (chỉ số, không chứa chữ do người dùng nhập) hoặc '' khi không có hiệu ứng nào.
 *   signature(list)          chuỗi so sánh hai danh sách. count(list) -> { total, on } số mục / số mục đang bật.
 *   createHost(box, doc?)    (U9.6b) gắn bộ lọc lên phần tử `box` (nhóm lớp #kmixbox của cửa sổ Output): host.apply(list) dựng <svg><filter> mới (id tăng dần: kx-comp-1, -2… vì trình duyệt không vẽ lại khi
 *                            đổi nội dung bộ lọc cùng id), đặt `box.style.filter = url(#id)` rồi mới gỡ bộ lọc cũ; cùng chữ ký thì không làm gì; không còn hiệu ứng nào đang chạy -> gỡ bộ lọc.
 *                            host.clear() · host.info() -> { n (số bước đang chạy), id, sig }. Lỗi bất kỳ -> gỡ bộ lọc, không ném ra ngoài (màn LED không bao giờ đen vì lỗi hiệu ứng).
 * Xấp xỉ có chủ ý: «Bản đồ cầu vồng» dùng bảng 257 điểm, «Ngưỡng» bảng 1025 điểm (bảng SVG nội suy tuyến tính), nên chỉ lệch ở sát chỗ đứt của đường cong.
 */
(function (root) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const V = isNode ? require('./vfx') : root.sledVfx;
  // vfx-color.js nạp TRỄ (chỉ khi cần biên dịch/mô phỏng): main/kmix.js chỉ cần chuẩn hoá danh sách nên không được làm đăng ký hiệu ứng vào sổ của tiến trình main (vfx-core-test dựa vào sổ trống).
  let CC = null;
  const colorLib = () => CC || (CC = isNode ? require('./vfx-color') : root.sledVfxColor);
  const MAX = 8, MAX_RAW = 64, RAIN_N = 257, THR_N = 1025;
  const IDS = ['brightcontrast', 'huerotate', 'saturation', 'blackwhite', 'sepia', 'invert', 'colorize', 'duotone', 'rainbowmap', 'posterize', 'threshold'];   // = IDS của vfx-color.js (vfx-comp-test kiểm hai danh sách khớp nhau)
  const clamp01 = v => Math.min(1, Math.max(0, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const fract = x => x - Math.floor(x);
  const smooth = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
  const Y3 = [0.299, 0.587, 0.114];

  function normList(raw) {
    if (!V || !Array.isArray(raw)) return [];
    const out = [], src = raw.slice(0, MAX_RAW), ok = new Set(IDS);
    for (let i = 0; i < src.length && out.length < MAX; i += 4) {
      for (const e of V.normList(src.slice(i, i + 4))) { if (out.length < MAX && ok.has(e.id)) out.push(e); }
    }
    return out;
  }
  const signature = list => JSON.stringify(normList(list));
  const count = list => { const l = normList(list); return { total: l.length, on: l.filter(e => e.on !== false).length }; };

  // ------------------------------------------------------------------ biên dịch từng hiệu ứng -> các bước
  const ident = () => [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  /** 3×3 (hàng R,G,B) -> 20 số của feColorMatrix (giữ alpha); `off` = độ lệch cộng thêm (0..1). */
  const mat = (m3, off) => [].concat(m3[0], [0, off ? off[0] : 0], m3[1], [0, off ? off[1] : 0], m3[2], [0, off ? off[2] : 0], [0, 0, 0, 1, 0]);
  const mul3 = (a, b) => a.map((r, i) => b[0].map((_, j) => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]));
  const lumaM = () => [Y3.slice(), Y3.slice(), Y3.slice()];
  const sample = (n, f) => { const o = []; for (let k = 0; k < n; k++) o.push(f(k / (n - 1))); return o; };

  const COMPILE = {
    brightcontrast: p => [{ k: 'lin', s: 1 + p[1], i: -0.5 * p[1] + p[0] }],
    huerotate: p => {
      const a = p[0] * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a);
      const A = [Y3.slice(), [0.596, -0.274, -0.322], [0.211, -0.523, 0.312]], R = [[1, 0, 0], [0, cs, sn], [0, -sn, cs]];
      const B = [[1, 0.956, 0.621], [1, -0.272, -0.647], [1, -1.106, 1.703]];
      return [{ k: 'matrix', m: mat(mul3(B, mul3(R, A))) }];
    },
    saturation: p => [{ k: 'matrix', m: mat(ident().map((r, i) => r.map((v, j) => p[0] * v + (1 - p[0]) * Y3[j]))) }],
    blackwhite: p => [{ k: 'matrix', m: mat(ident().map((r, i) => r.map((v, j) => (1 - p[0]) * v + p[0] * Y3[j]))) }],
    sepia: p => [{ k: 'matrix', m: mat([[0.393, 0.769, 0.189], [0.349, 0.686, 0.168], [0.272, 0.534, 0.131]]) }, { k: 'mix', a: p[0] }],
    invert: p => [{ k: 'lin', s: 1 - 2 * p[0], i: p[0] }],
    colorize: p => {
      const C = colorLib(), t = C.hsv(p[0] / 360, p[1], 1), a = p[2];
      return [{ k: 'matrix', m: mat(ident().map((r, i) => r.map((v, j) => (1 - a) * v + a * t[i] * Y3[j]))) }];
    },
    duotone: p => {
      const C = colorLib(), sh = C.hsv(p[0] / 360, p[2], 0.2), li = C.hsv(p[1] / 360, p[2] * 0.6, 1);
      return [{ k: 'matrix', m: mat(li.map((v, i) => Y3.map(y => (v - sh[i]) * y)), sh) }];
    },
    rainbowmap: p => {
      const C = colorLib(), f = ch => sample(RAIN_N, x => C.hsv(fract(p[0] + x * p[1]), 1, 1)[ch]);
      return [{ k: 'matrix', m: mat(lumaM()) }, { k: 'table', r: f(0), g: f(1), b: f(2) }, { k: 'mix', a: p[2] }];
    },
    posterize: p => { const n = Math.max(2, Math.floor(p[0] + 0.5)); return [{ k: 'discrete', v: Array.from({ length: n }, (_, k) => Math.min(1, k / (n - 1))) }]; },
    threshold: p => {
      const e0 = p[0], e1 = p[0] + Math.max(p[1], 0.001), t = sample(THR_N, x => smooth(e0, e1, x));
      return [{ k: 'matrix', m: mat(lumaM()) }, { k: 'table', r: t, g: t, b: t }];
    }
  };
  /** Mức = 0 (hoặc 1 với hiệu ứng «kéo về gốc») -> không đổi gì, bỏ qua để đỡ tốn máy. */
  function isIdentity(id, p) {
    switch (id) {
      case 'brightcontrast': return p[0] === 0 && p[1] === 0;
      case 'saturation': return p[0] === 1;
      case 'blackwhite': case 'sepia': case 'invert': return p[0] === 0;
      case 'colorize': return p[2] === 0;
      case 'rainbowmap': return p[2] === 0;
      default: return false;
    }
  }
  function compile(list) {
    const C = colorLib(), out = [];
    for (const e of normList(list)) {
      if (e.on === false) continue;
      const def = V.get(e.id), fn = COMPILE[e.id]; if (!def || !fn) continue;
      const p = V.resolveParams(def, e.p);
      if (isIdentity(e.id, p)) continue;
      const steps = fn(p).filter(s => !(s.k === 'mix' && s.a >= 1));
      out.push({ id: e.id, steps });
    }
    return out;
  }

  // ------------------------------------------------------------------ mô phỏng đúng ngữ nghĩa SVG (để test bằng node)
  const tbl = (v, c) => { const n = v.length; if (n === 1) return v[0]; const x = clamp01(c) * (n - 1), k = Math.min(n - 2, Math.floor(x)); return v[k] + (x - k) * (v[k + 1] - v[k]); };
  function stepRun(s, c, saved) {
    switch (s.k) {
      case 'matrix': { const m = s.m; return [0, 1, 2].map(i => clamp01(m[i * 5] * c[0] + m[i * 5 + 1] * c[1] + m[i * 5 + 2] * c[2] + m[i * 5 + 4])); }
      case 'lin': return c.map(v => clamp01(s.s * v + s.i));
      case 'table': return [tbl(s.r, c[0]), tbl(s.g, c[1]), tbl(s.b, c[2])].map(clamp01);
      case 'discrete': return c.map(v => { const n = s.v.length; return s.v[Math.min(n - 1, Math.floor(clamp01(v) * n))]; });
      case 'mix': return c.map((v, i) => clamp01(s.a * v + (1 - s.a) * saved[i]));
      default: return c;
    }
  }
  function simulate(plan, rgb01) {
    let c = rgb01.slice();
    for (const e of plan) { const saved = c; for (const s of e.steps) c = stepRun(s, c, saved); }
    return c;
  }
  /** Tham chiếu tuần tự bằng công thức GLSL/JS gốc của vfx-color.js (để so với simulate). */
  function reference(list, rgb01) {
    const C = colorLib();
    let c = rgb01.slice();
    for (const e of normList(list)) { if (e.on === false) continue; const def = V.get(e.id); if (def && C.ref[e.id]) c = C.ref[e.id](c, V.resolveParams(def, e.p)).map(clamp01); }
    return c;
  }

  // ------------------------------------------------------------------ SVG
  const num = v => { const n = Number.isFinite(v) ? v : 0; return String(Math.round(n * 1e6) / 1e6); };
  const nums = a => a.map(num).join(' ');
  const ID_OK = /^[A-Za-z][A-Za-z0-9_-]{0,31}$/;
  function toSvg(list, id) {
    const plan = compile(list); if (!plan.length) return '';
    const fid = ID_OK.test(String(id || '')) ? id : 'sled-comp';
    let n = 0, cur = 'SourceGraphic', body = '';
    const nx = () => 'r' + (++n);
    const fn3 = (type, attrs) => ['R', 'G', 'B'].map((ch, i) => '<feFunc' + ch + ' type="' + type + '" ' + (typeof attrs === 'function' ? attrs(i) : attrs) + '/>').join('');
    for (const e of plan) {
      const saved = cur;
      for (const s of e.steps) {
        const out = nx();
        if (s.k === 'matrix') body += '<feColorMatrix in="' + cur + '" type="matrix" values="' + nums(s.m) + '" result="' + out + '"/>';
        else if (s.k === 'lin') body += '<feComponentTransfer in="' + cur + '" result="' + out + '">' + fn3('linear', 'slope="' + num(s.s) + '" intercept="' + num(s.i) + '"') + '</feComponentTransfer>';
        else if (s.k === 'table') body += '<feComponentTransfer in="' + cur + '" result="' + out + '">' + fn3('table', i => 'tableValues="' + nums([s.r, s.g, s.b][i]) + '"') + '</feComponentTransfer>';
        else if (s.k === 'discrete') body += '<feComponentTransfer in="' + cur + '" result="' + out + '">' + fn3('discrete', 'tableValues="' + nums(s.v) + '"') + '</feComponentTransfer>';
        else if (s.k === 'mix') body += '<feComposite in="' + cur + '" in2="' + saved + '" operator="arithmetic" k1="0" k2="' + num(s.a) + '" k3="' + num(1 - s.a) + '" k4="0" result="' + out + '"/>';
        else continue;
        cur = out;
      }
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute;width:0;height:0" aria-hidden="true" focusable="false">' +
      '<filter id="' + fid + '" x="0" y="0" width="100%" height="100%" filterUnits="objectBoundingBox" color-interpolation-filters="sRGB">' + body + '</filter></svg>';
  }

  // ------------------------------------------------------------------ U9.6b: gắn lên cửa sổ Output
  function createHost(box, doc) {
    const D = doc || (box && box.ownerDocument) || (typeof document !== 'undefined' ? document : null);
    const H = { sig: '', seq: 0, id: '', holder: null, n: 0 };
    function drop(h) { try { if (h && h.remove) h.remove(); } catch (e) { /* ignore */ } }
    function clear() { try { if (box && box.style) box.style.filter = ''; } catch (e) { /* ignore */ } drop(H.holder); H.holder = null; H.sig = ''; H.id = ''; H.n = 0; }
    function apply(list) {
      try {
        const cur = normList(list);
        if (!cur.length || !box || !D) { if (H.sig || H.holder) clear(); return false; }
        const sig = signature(cur); if (sig === H.sig) return !!H.holder;
        const id = 'kx-comp-' + (H.seq + 1), svg = toSvg(cur, id);
        if (!svg) { clear(); H.sig = sig; return false; }   // mọi hiệu ứng đang tắt / ở mức «không đổi»
        const holder = D.createElement('div'); holder.setAttribute('aria-hidden', 'true');
        holder.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
        holder.innerHTML = svg; (D.body || D.documentElement).appendChild(holder);
        box.style.filter = 'url(#' + id + ')';
        const old = H.holder; H.seq++; H.holder = holder; H.sig = sig; H.id = id; H.n = compile(cur).length; drop(old);
        return true;
      } catch (e) { clear(); return false; }
    }
    return { apply, clear, info: () => ({ n: H.n, id: H.id, sig: H.sig }) };
  }

  const api = { MAX, IDS, createHost, normList, signature, count, compile, simulate, reference, toSvg, RAIN_N, THR_N };
  if (isNode) module.exports = api; else root.sledVfxComp = api;
})(typeof window !== 'undefined' ? window : globalThis);

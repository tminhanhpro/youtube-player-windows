'use strict';
// GĐ16.7 — Phần thuần của trình soạn Template (test được bằng node, không đụng DOM): chọn lớp bằng chuột, nhãn lớp (16.7a);
// kéo dời, kéo góc đổi cỡ, làm sạch chữ khi sửa (16.7b); phím mũi tên dời 1 px / 10 px, thứ tự lớp, nhân bản, xoá lớp (16.7c); hoàn tác / làm lại 50 bước (16.7d); chuỗi cảnh: thêm / nhân bản / xoá / dời cảnh, thời gian mỗi cảnh (16.8a).
// Toạ độ trong file này đều là % khung (l, t, w, h); độ dày nét (strokeW) là % chiều cao khung, như trong dữ liệu mẫu.
(function (root) {
  const ASPECT = 16 / 9;          // khung ảo 1920×1080
  const FRAME_BAND = 1.2;         // % chiều cao: dải bấm trúng sát cạnh của khung viền (bên trong khung rỗng để bấm xuyên xuống lớp dưới)
  const LINE_PAD = 1;             // % chiều cao: đường kẻ rất mảnh nên cho dung sai khi bấm

  const SHAPE_NAME = { frame: 'Khung viền', rect: 'Hình chữ nhật', ellipse: 'Hình elip', line: 'Đường kẻ', diamond: 'Hình thoi' };

  const inRect = (r, x, y, padX, padY) => x >= r.l - padX && x <= r.l + r.w + padX && y >= r.t - padY && y <= r.t + r.h + padY;

  /**
   * items: [{ id, type:'text'|'shape', shape, strokeW, rect:{l,t,w,h} }] theo thứ tự vẽ (phần tử cuối nằm trên cùng).
   * (x, y): điểm bấm, % khung. Trả id lớp trên cùng bị trúng, hoặc null nếu bấm vào chỗ trống.
   */
  function hitTest(items, x, y) {
    if (!Array.isArray(items) || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    const kx = 1 / ASPECT;   // 1% chiều cao = kx % chiều rộng (cùng số điểm ảnh)
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i], r = it && it.rect;
      if (!r || !(r.w > 0) || !(r.h > 0)) continue;
      if (it.type === 'shape' && it.shape === 'frame') {
        const t = Math.max(Number(it.strokeW) || 0, 0.3) + FRAME_BAND;            // % chiều cao
        const outer = inRect(r, x, y, (FRAME_BAND / 2) * kx, FRAME_BAND / 2);
        const inner = { l: r.l + t * kx, t: r.t + t, w: r.w - 2 * t * kx, h: r.h - 2 * t };
        if (outer && !(inner.w > 0 && inner.h > 0 && inRect(inner, x, y, 0, 0))) return it.id;
      } else if (it.type === 'shape' && it.shape === 'line') {
        if (inRect(r, x, y, LINE_PAD * kx, LINE_PAD)) return it.id;
      } else if (inRect(r, x, y, 0, 0)) return it.id;
    }
    return null;
  }

  const oneLine = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  /** Nhãn ngắn của lớp cho danh sách lớp: chữ -> vài chữ đầu; hình -> tên hình. */
  function labelOf(layer, max) {
    max = max > 4 ? max : 22;
    if (!layer || typeof layer !== 'object') return '(lớp trống)';
    if (layer.type === 'text') { const s = oneLine(layer.text); return !s ? '(chữ trống)' : (s.length > max ? s.slice(0, max - 1) + '…' : s); }
    if (layer.type === 'image') return 'Hình ảnh';
    return SHAPE_NAME[layer.shape] || 'Hình';
  }
  /** Ký hiệu 1 ký tự cho danh sách lớp. */
  const iconOf = layer => (layer && layer.type === 'text' ? 'T' : layer && layer.type === 'image' ? '▣' : '▭');

  // ---------------------------------------------------------------- 16.7b: kéo dời / đổi cỡ / sửa chữ
  const MIN_W = { text: 5, shape: 1 }, MIN_H_SHAPE = 0.5, SIZE_MIN = 0.5, SIZE_MAX = 40, SNAP_TOL = 0.8;
  const HANDLE_MIN_BOX = 30, HANDLE_OVERLAP = 24, HANDLE_TINY = 20;            // px trên màn hình, xem handlesShown
  const MAX_LINE = 120, MAX_LINES = 4;                    // trùng main/templates.js: mỗi dòng ≤ 120 ký tự, ≤ 4 dòng
  const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  /** Giống `num` của bộ vẽ (tpl.js): chỉ nhận số hữu hạn hoặc chuỗi số không rỗng; null/''/chữ -> mặc định. */
  const numOr = (v, d) => { const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN); return Number.isFinite(n) ? n : d; };
  const r1 = n => Math.round(n * 10) / 10;                // toạ độ lưu tròn 0,1% cho gọn
  const r2 = n => Math.round(n * 100) / 100;

  /** Gần số đích nào trong `targets` (trong dung sai) thì dính vào số đó. Trả { v, snapped }. */
  function snap(v, targets, tol) {
    tol = tol == null ? SNAP_TOL : tol;
    for (const t of targets || []) if (Math.abs(v - t) <= tol) return { v: t, snapped: true };
    return { v, snapped: false };
  }

  /**
   * Kéo dời: (x, y) là TÂM lớp (% khung); (dx, dy) là quãng kéo (% khung). Tâm luôn nằm trong khung (0–100).
   * `snapOn` (mặc định bật): tâm dính đường giữa khung (50%) khi lại gần, để căn giữa dễ. Giữ Alt trên giao diện = tắt dính.
   */
  function moveTo(layer, dx, dy, snapOn) {
    const x0 = numOr(layer && layer.x, 50), y0 = numOr(layer && layer.y, 50);
    let x = clamp(x0 + (Number.isFinite(dx) ? dx : 0), 0, 100), y = clamp(y0 + (Number.isFinite(dy) ? dy : 0), 0, 100), sx = false, sy = false;
    if (snapOn !== false) { const a = snap(x, [50]), b = snap(y, [50]); x = a.v; y = b.v; sx = a.snapped; sy = b.snapped; }
    return { x: r1(x), y: r1(y), snapX: sx, snapY: sy };
  }

  /** Lớp xoay khác 0 thì không đổi cỡ bằng chấm (hộp đo được là hộp bao đã xoay, đổi cỡ sẽ sai); vẫn kéo dời được. */
  const canResize = layer => !!layer && (Number(layer.rotate) || 0) % 360 === 0;
  /** Chấm điều khiển dùng được: đường kẻ chỉ có trái/phải (độ dày là nét, không phải chiều cao). Lớp xoay -> không có chấm. */
  function handlesFor(layer) {
    if (!canResize(layer)) return [];
    if (layer.type === 'shape' && layer.shape === 'line') return ['e', 'w'];
    return HANDLES.slice();
  }

  /**
   * Chấm hiển thị thực sự, theo kích thước hộp trên màn hình (px): hộp quá nhỏ thì chấm che mất thân lớp, không bấm kéo dời được.
   * Hẹp < 30px: bỏ chấm trái/phải; thấp < 30px: bỏ chấm trên/dưới; thấp/hẹp < 24px: chỉ giữ chấm góc (chấm giữa cạnh sẽ chồng lên chấm góc);
   * nhỏ xíu (cả hai < 20px): bỏ hết (vẫn kéo dời được). Đường kẻ (không có chấm góc) luôn giữ chấm trái/phải.
   */
  function handlesShown(layer, wPx, hPx) {
    let hs = handlesFor(layer);
    if (!(wPx >= HANDLE_MIN_BOX)) hs = hs.filter(h => !/^[ew]$/.test(h));
    if (!(hPx >= HANDLE_MIN_BOX)) hs = hs.filter(h => !/^[ns]$/.test(h));
    if (hs.some(h => h.length === 2)) {                     // có chấm góc: hộp thấp/hẹp thì chấm giữa cạnh chồng lên chấm góc -> chỉ giữ chấm góc
      if (!(hPx >= HANDLE_OVERLAP)) hs = hs.filter(h => !/^[ew]$/.test(h));
      if (!(wPx >= HANDLE_OVERLAP)) hs = hs.filter(h => !/^[ns]$/.test(h));
    }
    if (!(wPx >= HANDLE_TINY) && !(hPx >= HANDLE_TINY)) hs = [];
    return hs;
  }

  /** Hộp mới (% khung) khi kéo chấm `h` đi (dx, dy) từ hộp gốc r0. Cạnh đối diện đứng yên; không nhỏ hơn mức tối thiểu; không ra ngoài khung. */
  function resizeRect(h, r0, dx, dy, minW, minH) {
    minW = minW > 0 ? minW : 1; minH = minH > 0 ? minH : 0.5;
    let l = r0.l, t = r0.t, rr = r0.l + r0.w, bb = r0.t + r0.h;
    if (/w/.test(h)) l = clamp(r0.l + dx, 0, rr - minW);
    if (/e/.test(h)) rr = clamp(rr + dx, l + minW, 100);
    if (/n/.test(h)) t = clamp(r0.t + dy, 0, bb - minH);
    if (/s/.test(h)) bb = clamp(bb + dy, t + minH, 100);
    return { l, t, w: rr - l, h: bb - t };
  }

  /**
   * Từ hộp gốc r0 (đo trên khung xem) + chấm đang kéo + quãng kéo -> bản vá cho dữ liệu lớp, và hộp mới để vẽ khung chọn.
   * Hình: đặt lại x, y (tâm), w, h. Đường kẻ: chỉ w (h là độ dày nét). Chữ: cạnh trái/phải đổi `w` (khung chữ rộng ra, chữ tự xuống dòng);
   * cạnh trên/dưới đổi cỡ chữ `size` theo tỉ lệ; góc đổi cả hai cùng tỉ lệ. Cạnh đối diện giữ nguyên chỗ.
   */
  function resizePatch(layer, h, r0, dx, dy) {
    if (!layer || !r0 || !HANDLES.includes(h) || !canResize(layer)) return null;
    const isText = layer.type === 'text', isLine = layer.type === 'shape' && layer.shape === 'line';
    if (isLine && !/^[ew]$/.test(h)) return null;
    if (isText) {
      const size0 = Number(layer.size) > 0 ? Number(layer.size) : 4, w0 = Number(layer.w) > 0 ? Number(layer.w) : 80;
      const horiz = /[ew]/.test(h), vert = /[ns]/.test(h), corner = horiz && vert;
      const nr = resizeRect(h, r0, horiz ? dx : 0, vert ? dy : 0, MIN_W.text, 1);
      let kw = nr.w / r0.w, kh = nr.h / r0.h;
      if (corner) kw = kh = (kw + kh) / 2;                       // góc: giữ nguyên tỉ lệ chữ
      let size = vert ? clamp(size0 * kh, SIZE_MIN, SIZE_MAX) : size0, w = horiz ? clamp(w0 * kw, MIN_W.text, 100) : w0;
      const kS = size / size0, kW = w / w0, W2 = r0.w * kW, H2 = r0.h * kS;   // hộp mới sau khi đã kẹp
      const l = /w/.test(h) ? r0.l + r0.w - W2 : /e/.test(h) ? r0.l : r0.l + (r0.w - W2) / 2;
      const t = /n/.test(h) ? r0.t + r0.h - H2 : /s/.test(h) ? r0.t : r0.t + (r0.h - H2) / 2;
      return { patch: { x: r1(clamp(l + W2 / 2, 0, 100)), y: r1(clamp(t + H2 / 2, 0, 100)), w: r1(w), size: r2(size) }, rect: { l, t, w: W2, h: H2 } };
    }
    const nr = resizeRect(h, r0, dx, isLine ? 0 : dy, MIN_W.shape, isLine ? r0.h : MIN_H_SHAPE);
    const patch = { x: r1(nr.l + nr.w / 2), y: r1(nr.t + nr.h / 2), w: r1(nr.w) };
    if (!isLine) patch.h = r1(nr.h);
    return { patch, rect: nr };
  }

  /** Làm sạch chữ người dùng gõ: bỏ \r, cắt khoảng trắng đầu/cuối mỗi dòng, bỏ dòng trống, ≤ 4 dòng, mỗi dòng ≤ 120 ký tự (như main/templates.js). Trả null nếu hết sạch chữ. */
  function cleanText(s) {
    const out = String(s == null ? '' : s).replace(/\r/g, '').split('\n').map(l => l.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').replace(/[ \t]+/g, ' ').trim().slice(0, MAX_LINE)).filter(Boolean).slice(0, MAX_LINES);
    return out.length ? out.join('\n') : null;
  }

  // ---------------------------------------------------------------- 16.7c: phím mũi tên, thứ tự lớp, nhân bản, xoá
  const FRAME_W = 1920, FRAME_H = 1080;                    // khung ảo của bộ vẽ (tpl.js): 1 px = 100/1920 % chiều rộng, 100/1080 % chiều cao
  const STEP_PX = 1, STEP_BIG_PX = 10;                      // mũi tên = 1 px, Shift + mũi tên = 10 px (điểm ảnh của khung 1920×1080)
  const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const r3 = n => Math.round(n * 1000) / 1000;
  const LAYER_ID_OK = /^[A-Za-z0-9_-]{1,20}$/;              // trùng main/templates.js

  /**
   * Phím mũi tên: dời TÂM lớp đúng 1 px (hoặc 10 px khi `big`) trên khung 1920×1080. Trả { x, y } mới (% khung, làm tròn 0,001% — mịn hơn kéo chuột
   * vì 1 px chỉ bằng ~0,05% chiều rộng); trả null nếu không phải phím mũi tên. Tâm luôn nằm trong khung; chạm mép thì đứng yên ở mép.
   */
  function nudge(layer, key, big) {
    const d = Object.prototype.hasOwnProperty.call(ARROWS, key) ? ARROWS[key] : null;
    if (!d) return null;
    const step = big ? STEP_BIG_PX : STEP_PX, x0 = numOr(layer && layer.x, 50), y0 = numOr(layer && layer.y, 50);
    const x = clamp(x0 + d[0] * step * 100 / FRAME_W, 0, 100), y = clamp(y0 + d[1] * step * 100 / FRAME_H, 0, 100);
    return { x: r3(x), y: r3(y) };
  }

  /** Tổng số lớp của cả mẫu (mọi cảnh cộng lại): main giới hạn theo tổng này (MAX_LAYERS = 40). */
  function countLayers(draft) {
    let n = 0;
    for (const sc of (draft && Array.isArray(draft.scenes) ? draft.scenes : [])) n += (sc && Array.isArray(sc.layers) ? sc.layers.length : 0);
    return n;
  }
  /** id lớp mới, chưa dùng trong cảnh (`used`: Set hoặc mảng id): lấy gốc của `base` bỏ số cuối rồi thêm số — 't2' -> 't3'; luôn hợp lệ (≤ 20 ký tự). */
  function newLayerId(used, base) {
    const set = used instanceof Set ? used : new Set(Array.isArray(used) ? used : []);
    const stem = (String(base == null ? '' : base).replace(/[^A-Za-z0-9_-]/g, '').replace(/\d+$/, '') || 'l').slice(0, 14);
    for (let n = 2; n < 100000; n++) { const id = stem + n; if (!set.has(id) && LAYER_ID_OK.test(id)) return id; }
    return 'l' + Date.now().toString(36).slice(-8);
  }

  /**
   * Chuyển thứ tự lớp: how = 'up' | 'down' (một nấc) | 'top' | 'bottom'. "Lên" = vẽ sau = nằm trên (cuối mảng; danh sách lớp hiện trên cùng ở đầu).
   * Không đổi mảng gốc. Trả { layers, index, moved }: index = vị trí mới của lớp; moved=false khi đã ở đầu/cuối hoặc không thấy lớp.
   */
  function reorder(layers, id, how) {
    const arr = Array.isArray(layers) ? layers.slice() : [], i = arr.findIndex(l => l && l.id === id);
    if (i < 0) return { layers: arr, index: -1, moved: false };
    const last = arr.length - 1;
    const j = how === 'up' ? Math.min(i + 1, last) : how === 'down' ? Math.max(i - 1, 0) : how === 'top' ? last : how === 'bottom' ? 0 : i;
    if (j === i) return { layers: arr, index: i, moved: false };
    const [it] = arr.splice(i, 1); arr.splice(j, 0, it);
    return { layers: arr, index: j, moved: true };
  }

  /** Bản sao của lớp để chèn ngay trên lớp gốc: id mới, dịch 10 px xuống-phải (sát mép thì dịch ngược lại để thấy được bản sao). Không đụng lớp gốc. */
  function duplicateLayer(layer, used) {
    if (!layer || typeof layer !== 'object') return null;
    const c = JSON.parse(JSON.stringify(layer)), x0 = numOr(layer.x, 50), y0 = numOr(layer.y, 50);
    const dx = STEP_BIG_PX * 100 / FRAME_W, dy = STEP_BIG_PX * 100 / FRAME_H;
    c.id = newLayerId(used, layer.id);
    c.x = r3(x0 + dx <= 100 ? x0 + dx : x0 - dx); c.y = r3(y0 + dy <= 100 ? y0 + dy : y0 - dy);
    return c;
  }

  /** Bỏ lớp `id`. Trả { layers, nextSel, removed }: nextSel = lớp nằm ngay dưới nó (không có thì lớp ngay trên; hết lớp thì null) để bấm Delete liên tục xoá dần. */
  function removeLayer(layers, id) {
    const arr = Array.isArray(layers) ? layers.slice() : [], i = arr.findIndex(l => l && l.id === id);
    if (i < 0) return { layers: arr, nextSel: null, removed: false };
    arr.splice(i, 1);
    const n = arr.length ? arr[Math.max(0, i - 1)] : null;
    return { layers: arr, nextSel: n ? n.id : null, removed: true };
  }

  // ---------------------------------------------------------------- 16.7d: hoàn tác / làm lại
  const HIST_LIMIT = 50, COALESCE_MS = 800;
  /**
   * Ngăn xếp hoàn tác: mỗi bước là một ảnh chụp (chuỗi) của bản nháp TRƯỚC khi sửa + nhãn. Không biết gì về giao diện, nên test được bằng node.
   *   record(state, label, key, now)  gọi NGAY TRƯỚC khi sửa. `key` giống key của lần trước và cách chưa quá COALESCE_MS thì gộp vào bước đó
   *                                   (giữ phím mũi tên 20 lần = 1 bước). Sửa mới thì xoá hết "làm lại". Quá `limit` bước thì bỏ bước cũ nhất.
   *   undo(current) / redo(current)   `current` = ảnh chụp bây giờ (để đi ngược lại được). Trả { state, label } cần khôi phục, hoặc null nếu hết.
   */
  function createHistory(limit) {
    limit = limit > 0 ? Math.floor(limit) : HIST_LIMIT;
    let undoS = [], redoS = [], lastKey = null, lastAt = 0;
    return {
      limit,
      record(state, label, key, now) {
        now = Number.isFinite(now) ? now : 0; redoS = [];
        if (key && key === lastKey && undoS.length && now - lastAt >= 0 && now - lastAt <= COALESCE_MS) { lastAt = now; return false; }
        undoS.push({ state, label: label || '' }); if (undoS.length > limit) undoS.shift();
        lastKey = key || null; lastAt = now; return true;
      },
      undo(current) { const e = undoS.pop(); if (!e) return null; redoS.push({ state: current, label: e.label }); lastKey = null; return e; },
      redo(current) { const e = redoS.pop(); if (!e) return null; undoS.push({ state: current, label: e.label }); lastKey = null; return e; },
      clear() { undoS = []; redoS = []; lastKey = null; lastAt = 0; },
      canUndo: () => undoS.length > 0, canRedo: () => redoS.length > 0,
      sizes: () => ({ undo: undoS.length, redo: redoS.length }),
      nextUndoLabel: () => (undoS.length ? undoS[undoS.length - 1].label : ''), nextRedoLabel: () => (redoS.length ? redoS[redoS.length - 1].label : '')
    };
  }

  // ---------------------------------------------------------------- 16.8a: chuỗi cảnh (thêm / nhân bản / xoá / dời cảnh, thời gian mỗi cảnh)
  // Mẫu có 1–6 cảnh; mỗi cảnh có `ms` (1,5–60 giây), phát lần lượt rồi lặp lại từ cảnh đầu. Số liệu trùng main/templates.js (test kiểm).
  const SCENE_MS_MIN = 1500, SCENE_MS_MAX = 60000, SCENE_MS_DEF = 8000, MAX_SCENES = 6, MAX_LAYERS = 40;
  const deep = o => JSON.parse(JSON.stringify(o));
  const sceneList = a => (Array.isArray(a) ? a : []);
  const sceneLayers = sc => (sc && Array.isArray(sc.layers) ? sc.layers : []);
  /** ms hợp lệ của một cảnh (làm tròn, kẹp 1,5–60 giây; thiếu/sai -> 8 giây) — giống cách bộ vẽ và main hiểu. */
  const sceneMs = sc => Math.round(clamp(numOr(sc && sc.ms, SCENE_MS_DEF), SCENE_MS_MIN, SCENE_MS_MAX));
  /** Số giây → chuỗi gọn: 8 -> "8", 8.5 -> "8,5" (dấu phẩy kiểu Việt). */
  const fmtSec = ms => String(Math.round(ms / 100) / 10).replace('.', ',');
  /** Nhãn tab cảnh: "Cảnh 2 · 8 giây". */
  const sceneLabel = (i, sc) => 'Cảnh ' + (i + 1) + ' · ' + fmtSec(sceneMs(sc)) + ' giây';
  /**
   * Đọc ô nhập thời gian (giây, nhận cả "8,5" lẫn "8.5") -> { ms, clamped } hoặc null nếu không phải số.
   * Ngoài 1,5–60 giây thì kẹp lại và `clamped: true` để giao diện báo cho người dùng biết.
   */
  function parseSeconds(str) {
    const t = String(str == null ? '' : str).trim().replace(',', '.').replace(/\s*(giây|giay|s)$/i, '');
    if (!/^\d+(\.\d+)?$/.test(t)) return null;
    const raw = Math.round(Number(t) * 1000), ms = clamp(raw, SCENE_MS_MIN, SCENE_MS_MAX);
    return { ms, clamped: ms !== raw };
  }
  /** Tổng thời gian một vòng của cả chuỗi (ms). */
  const chainMs = scenes => sceneList(scenes).reduce((n, sc) => n + sceneMs(sc), 0);
  /** Cảnh kế tiếp khi phát, hết cảnh cuối thì quay về cảnh đầu (tự lặp). */
  const nextScene = (i, n) => (n > 0 ? (i + 1) % n : 0);

  /** Cảnh mở đầu cho cảnh mới thêm: một dòng chữ để có cái mà sửa (cảnh hoàn toàn trống thì không bấm được vào đâu). */
  function starterLayer() { return { id: 't1', type: 'text', text: 'Chữ mới', font: 'BeVietnamPro', size: 6, color: '#ffffff', x: 50, y: 50, w: 80, align: 'center' }; }

  /**
   * Thêm cảnh MỚI ngay sau cảnh `after`. Cảnh mới có 1 dòng chữ mẫu (nếu còn chỗ trong giới hạn 40 lớp) và thời gian lấy theo cảnh `after`.
   * Trả { scenes, index, ok, reason }: reason = 'MAX' (đủ 6 cảnh) khi không thêm được. Không đổi mảng gốc.
   */
  /** U12.2b.a — lớp mới cho «+ Chữ» (1 lớp) và «+ Chữ lồng» (bóng phía sau + chữ phía trước, lệch nhẹ). `used`: id đang dùng trong cảnh. */
  function textLayers(nested, used) {
    const set = new Set(used), make = extra => { const l = Object.assign(starterLayer(), extra); l.id = newLayerId(set, 't'); set.add(l.id); return l; };
    return nested ? [make({ text: 'Chữ lồng', size: 9, color: '#7a4b00', x: 50.4, y: 50.7 }), make({ text: 'Chữ lồng', size: 9, color: '#ffd27a' })] : [make({})];
  }
  /**
   * U12.2b.d.b — lớp mới cho «+ Hình…». `items`: [{ src:'I_…', w?, h? }] (w,h = cỡ điểm ảnh thật của ảnh, nếu biết). Mỗi ảnh vào đúng 1 lớp, tâm khung,
   * vừa trong hộp 50 % × 50 % khung và GIỮ TỈ LỆ ảnh (h là % chiều cao khung, w là % chiều rộng khung nên w = h·9·tỉ lệ/16). Không biết cỡ thì lấy hộp vuông.
   * Ảnh thứ 2 trở đi dời nhẹ (3 %) để không chồng khít. Không đổi mảng `used`.
   */
  function imageLayers(items, used) {
    const set = new Set(used), out = [];
    for (const it of Array.isArray(items) ? items : []) {
      if (!it || typeof it.src !== 'string' || !/^I_[0-9a-f]{10}$/.test(it.src)) continue;
      const nw = Number(it.w), nh = Number(it.h), known = nw > 0 && nh > 0 && Number.isFinite(nw) && Number.isFinite(nh);
      const a = known ? nw / nh : 1;                       // không biết cỡ -> coi như ảnh vuông (vuông theo điểm ảnh)
      let h = 50, w = h * a / ASPECT;
      if (w > 50) { w = 50; h = w * ASPECT / a; }
      const r1 = n => Math.min(100, Math.max(1, Math.round(n * 100) / 100));
      const l = { id: newLayerId(set, 'i'), type: 'image', src: it.src, x: 50, y: 50, w: r1(w), h: r1(h), fit: 'contain', radius: 0, opacity: 1, rotate: 0 };
      if (out.length) { l.x += 3 * out.length; l.y += 3 * out.length; }
      set.add(l.id); out.push(l);
    }
    return out;
  }
  function addScene(scenes, after) {
    const arr = sceneList(scenes).slice(), i = Number.isInteger(after) && after >= 0 && after < arr.length ? after : arr.length - 1;
    if (arr.length >= MAX_SCENES) return { scenes: arr, index: i, ok: false, reason: 'MAX' };
    const hasRoom = countLayers({ scenes: arr }) < MAX_LAYERS;
    const sc = { ms: arr[i] ? sceneMs(arr[i]) : SCENE_MS_DEF, layers: hasRoom ? [starterLayer()] : [] };
    arr.splice(i + 1, 0, sc);
    return { scenes: arr, index: i + 1, ok: true, reason: null };
  }

  /**
   * Nhân bản cảnh `i` thành cảnh ngay sau nó (cùng thời gian, cùng lớp, id lớp giữ nguyên vì id chỉ cần khác nhau trong từng cảnh).
   * reason: 'MAX' (đủ 6 cảnh), 'LAYERS' (cộng thêm số lớp của cảnh này sẽ vượt 40 lớp), 'NONE' (không có cảnh `i`).
   */
  function duplicateScene(scenes, i) {
    const arr = sceneList(scenes).slice();
    if (!(i >= 0 && i < arr.length)) return { scenes: arr, index: -1, ok: false, reason: 'NONE' };
    if (arr.length >= MAX_SCENES) return { scenes: arr, index: i, ok: false, reason: 'MAX' };
    const add = sceneLayers(arr[i]).length;
    if (countLayers({ scenes: arr }) + add > MAX_LAYERS) return { scenes: arr, index: i, ok: false, reason: 'LAYERS', need: add, have: countLayers({ scenes: arr }) };
    arr.splice(i + 1, 0, deep(arr[i]));
    return { scenes: arr, index: i + 1, ok: true, reason: null };
  }

  /** Xoá cảnh `i`. Mẫu luôn giữ ít nhất 1 cảnh (reason 'LAST'). `index` = cảnh nên chọn sau đó (cảnh ngay trước, hoặc cảnh đầu nếu xoá cảnh đầu). */
  function removeScene(scenes, i) {
    const arr = sceneList(scenes).slice();
    if (!(i >= 0 && i < arr.length)) return { scenes: arr, index: -1, ok: false, reason: 'NONE' };
    if (arr.length <= 1) return { scenes: arr, index: 0, ok: false, reason: 'LAST' };
    arr.splice(i, 1);
    return { scenes: arr, index: Math.max(0, i - 1), ok: true, reason: null };
  }

  /** Dời cảnh `i` sang trái (dir = -1) hoặc phải (dir = +1) một vị trí. moved=false khi đã ở đầu/cuối. `index` = vị trí mới của cảnh đó. */
  function moveScene(scenes, i, dir) {
    const arr = sceneList(scenes).slice();
    if (!(i >= 0 && i < arr.length)) return { scenes: arr, index: -1, moved: false };
    const j = i + (dir < 0 ? -1 : 1);
    if (j < 0 || j >= arr.length) return { scenes: arr, index: i, moved: false };
    const [sc] = arr.splice(i, 1); arr.splice(j, 0, sc);
    return { scenes: arr, index: j, moved: true };
  }


  const api = { hitTest, labelOf, iconOf, SHAPE_NAME, ASPECT, FRAME_BAND, snap, moveTo, canResize, handlesFor, handlesShown, resizeRect, resizePatch, cleanText, HANDLES, MAX_LINE, MAX_LINES, nudge, countLayers, newLayerId, reorder, duplicateLayer, removeLayer, STEP_PX, STEP_BIG_PX, createHistory, HIST_LIMIT, COALESCE_MS,
    SCENE_MS_MIN, SCENE_MS_MAX, SCENE_MS_DEF, MAX_SCENES, sceneMs, fmtSec, sceneLabel, parseSeconds, chainMs, nextScene, starterLayer, textLayers, imageLayers, addScene, duplicateScene, removeScene, moveScene };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TplEdit = api;
})(typeof window !== 'undefined' ? window : globalThis);

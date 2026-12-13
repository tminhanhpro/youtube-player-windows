'use strict';
/**
 * U8.2 — Hộp «Cài đặt nguồn» của clip: LOGIC THUẦN (không DOM, không gọi main) để test bằng node.
 *   TAGS                  7 màu nhóm [{ n:1..7, color, name }]  (0 = không nhóm)
 *   ONCLICK_OPTIONS       [['preview','Đưa lên Preview'], ['live','Lên LED (Quick Play)'], ['cut','Cut']]
 *   FIT_OPTIONS           [['cover','Lấp đầy, cắt mép thừa'], ['contain','Vừa khung, chừa viền đen'], ['stretch','Kéo giãn cho vừa']]
 *   typeLabel(c)          'Video' | 'Ảnh' | 'Nền động' | 'Template' | 'Camera'
 *   fieldsFor(c)          { fit, vol, loop, audio, key, trim, comp }  ô nào có nghĩa với loại clip này (mẫu Template / nền động không có khung hình, âm lượng, lặp, tiếng)
 *   clickHow(c)           bấm chuột vào mặt ô -> kiểu gửi clipTake: 'preview' (mặc định) | 'live' | 'cut'
 *   keyHow(c)             phím tắt Alt+số -> kiểu gửi clipTake
 *   volText(v)            "100%"
 *   tagColor(n)           màu hex của nhóm n, hoặc '' (n = 0/lạ)
 * U8.3 — tab «Màu sắc»:
 *   COLOR_FIELDS          [{ k:'br'|'ct'|'sat'|'hue', label, min, max, def, unit }]  (khớp main/clipfx.js: độ sáng/tương phản/bão hoà 0..200 mặc định 100 · sắc độ −180..180 mặc định 0)
 *   colorVal(c, k)        giá trị hiện tại của khoá k trong c.color (thiếu/lạ = mặc định, ép vào khoảng)
 *   colorText(k, v)       "120%" · "+30°" · "−45°" · "0°"
 *   colorIsDefault(c)     clip chưa chỉnh màu? (mọi khoá = mặc định)
 *   colorPatch(pend)      bản vá gửi clipUpdate: { color:{…} } từ các khoá đang chờ; rỗng -> null
 * U8.4 — tab «Vị trí & cắt» (khớp main/clipfx.js normXf):
 *   XF_FIELDS             [{ k:'zoom'|'dx'|'dy'|'rot'|'cl'|'cr'|'ct'|'cb', label, group:'pos'|'crop', min, max, def, unit }]
 *   xfVal(c)              đối tượng ĐẦY ĐỦ 8 khoá từ c.xf (thiếu/lạ = mặc định, ép khoảng, 1 chữ số thập phân, tổng hai mép đối nhau ≤ 95)
 *   xfSet(xf, k, v)       đặt khoá k = v rồi ép lại (kéo trái thì phải co lại, kéo phải thì bị chặn — giống normXf)
 *   xfText(k, v)          "150%" · "+20%" · "−15%" · "+30°" …
 *   xfIsDefault(c)        clip chưa chỉnh vị trí/cắt?
 *   xfDiff(a, b)          các khoá khác nhau giữa hai xf đầy đủ
 *   xfPatch(xf, keys)     bản vá gửi clipUpdate: { xf:{…} } chỉ các khoá `keys`; rỗng -> null
 * U8.5 — tab «Tách phông» (khớp main/clipfx.js normKey; chỉ cho Video/Ảnh — fieldsFor(c).key):
 *   KEY_FIELDS            [{ k:'thresh'|'soft'|'spill', label, min:0, max:1, def, dp:2 }]  Ngưỡng tách 0,18 · Độ mềm viền 0,12 · Khử ám màu 0,5
 *   KEY_COLORS            [['#00ff00','Xanh lá'], ['#0000ff','Xanh dương']]  nút chọn nhanh màu phông
 *   keyVal(c)             { on, color, thresh, soft, spill } ĐẦY ĐỦ từ c.key (thiếu/lạ = mặc định, ép khoảng, 2 chữ số thập phân)
 *   keyText(v)            "0,18" (dấu phẩy thập phân kiểu Việt)
 *   keyIsDefault(c)       clip chưa chỉnh tách phông? (tắt + mọi giá trị mặc định)
 *   keyPatch(pend)        bản vá gửi clipUpdate: { key:{…} } từ các khoá đang chờ (on/color/thresh/soft/spill); rỗng -> null
 * U10.3c — tab «Cắt đầu–cuối» (TRIM; khớp main/cliptrim.js; chỉ cho clip Video — fieldsFor(c).trim):
 *   TRIM_MIN              0,1 giây — một vòng phát ngắn nhất (điểm ra luôn cách điểm vào ≥ mức này)
 *   trimVal(c, D)         { in, out } ĐẦY ĐỦ từ c.trim (out = 0 nghĩa là «tới hết»); có thời lượng D thì ép theo D (bản sao normTrim của main, test so khớp)
 *   trimSet(t, which, sec, D)  đặt 'in' hoặc 'out' = sec rồi ép: điểm vào không vượt điểm ra − 0,1 (điểm ra đứng yên), điểm ra không nhỏ hơn điểm vào + 0,1; điểm ra ≥ D = 0 (tới hết)
 *   trimText(sec)         «1:23.5» (fmtTime) · trimOutText(t) «Hết clip» khi điểm ra = 0
 *   parseTime(s)          «1:23.5» / «83,5» / «1:02:03» → giây, sai dạng → null (khớp main/cliptrim.js)
 *   trimIsDefault(c)      clip chưa cắt?
 *   trimPatch(t, keys)    bản vá gửi clipUpdate: { trim:{in?,out?} } chỉ các khoá `keys` (0 = bỏ khoá); rỗng → null
 *   trimLen(t, D)         số giây một vòng phát (null nếu chưa biết thời lượng mà chưa có điểm ra)
 * U10.4c — tab «Phát kèm» (khớp main/clipcomp.js; hiện ở mọi loại clip — fieldsFor(c).comp):
 *   COMP_MAX              4 — số clip kèm tối đa của một clip
 *   COMP_LAYERS           8 — lớp SMIX 0…7 (hiện «Lớp 1…8»)
 *   compNorm(raw)         [{layer, clipId}] hợp lệ (≤ 4, mỗi lớp một mục, bỏ mục hỏng) — bản sao normList của main
 *   compLayerText(L)      «Lớp 3» (L = 0…7)
 *   compWouldLoop(listOf, aId, bId)  thêm «A kèm B» có tạo vòng không (A = B cũng là vòng) — bản sao của main
 *   compFreeLayer(list)   lớp 0…7 nhỏ nhất chưa dùng, hết = -1
 *   compAdd(list, clipId) thêm một mục vào lớp trống đầu tiên; đủ 4 mục / hết lớp -> trả lại list cũ
 *   compSetLayer(list, i, L)  đổi lớp của mục i; lớp đã có mục khác thì KHÔNG đổi (mỗi lớp một clip)
 *   compSetClip(list, i, id)  đổi clip của mục i
 *   compRemove(list, i)   bỏ mục i
 *   compPatch(list)       bản vá gửi clipUpdate: { companions:[…] }; rỗng -> { companions:null } (gỡ khoá)
 *   compWhyText(why)      lý do bỏ (`companionsDropped`): 'LOOP' | 'SELF' | 'MISSING' -> chữ tiếng Việt
 * Quy ước kiểu gửi clipTake (khớp main/main.js): 'preview' | 'cut' | 'take' (GO, chuyển cảnh theo nút FADE) | 'live' (Quick Play lên LED).
 * Phím tắt Alt+số: trước U8.2 luôn là GO ('take'). Để clip/dự án cũ y hệt (R2), phím tắt chỉ ĐỔI khi người dùng chọn «Lên LED» ('live') hoặc «Cut»;
 * còn «Đưa lên Preview» (mặc định, cũng là khi chưa chọn gì) thì phím tắt vẫn là GO như cũ.
 */
(function (root) {
  const TAGS = [
    { n: 1, color: '#e53935', name: 'Đỏ' }, { n: 2, color: '#fb8c00', name: 'Cam' }, { n: 3, color: '#fdd835', name: 'Vàng' },
    { n: 4, color: '#43a047', name: 'Xanh lá' }, { n: 5, color: '#1e88e5', name: 'Xanh dương' }, { n: 6, color: '#8e24aa', name: 'Tím' }, { n: 7, color: '#ec407a', name: 'Hồng' }
  ];
  const ONCLICK_OPTIONS = [['preview', 'Đưa lên Preview'], ['live', 'Lên LED (Quick Play)'], ['cut', 'Cut']];
  const FIT_OPTIONS = [['cover', 'Lấp đầy, cắt mép thừa'], ['contain', 'Vừa khung, chừa viền đen'], ['stretch', 'Kéo giãn cho vừa']];
  const TYPE_LABEL = { local: 'Video', image: 'Ảnh', fx: 'Nền động', tpl: 'Template', cam: 'Camera' };

  const typeLabel = c => (c && TYPE_LABEL[c.type]) || 'Video';
  function fieldsFor(c) {
    const t = c && c.type;
    if (t === 'fx' || t === 'tpl') return { fit: false, vol: false, loop: false, audio: false, key: false, trim: false, comp: true };
    if (t === 'color') return { fit: false, vol: false, loop: false, audio: false, key: false, trim: false, comp: true };   // U10.6b: màu đơn sắc — không khung hình/tiếng/cắt/tách phông; vẫn có phím tắt + phát kèm
    if (t === 'cam') return { fit: true, vol: false, loop: false, audio: false, key: true, trim: false, comp: true };   // U10.5c-2: camera luôn chạy liên tục, không tiếng, không cắt đoạn
    if (t === 'image') return { fit: true, vol: false, loop: false, audio: false, key: true, trim: false, comp: true };
    return { fit: true, vol: true, loop: true, audio: true, key: true, trim: true, comp: true };
  }
  const how = (c, key) => { const o = c && c.onClick; return o === 'cut' ? 'cut' : o === 'live' ? 'live' : (key ? 'take' : 'preview'); };
  const clickHow = c => how(c, false);
  const keyHow = c => how(c, true);
  const volText = v => { const n = Number(v); return (Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : 100) + '%'; };
  const tagColor = n => { const t = TAGS.find(x => x.n === Number(n)); return t ? t.color : ''; };

  const COLOR_FIELDS = [
    { k: 'br', label: 'Độ sáng', min: 0, max: 200, def: 100, unit: '%' },
    { k: 'ct', label: 'Tương phản', min: 0, max: 200, def: 100, unit: '%' },
    { k: 'sat', label: 'Bão hoà màu', min: 0, max: 200, def: 100, unit: '%' },
    { k: 'hue', label: 'Sắc độ', min: -180, max: 180, def: 0, unit: '°' }
  ];
  const fieldOf = k => COLOR_FIELDS.find(f => f.k === k) || null;
  function colorVal(c, k) {
    const f = fieldOf(k); if (!f) return 0;
    const o = c && c.color && typeof c.color === 'object' ? c.color : {};
    const raw = o[k]; const n = (typeof raw === 'string' && raw.trim() === '') ? NaN : Number(raw);
    return Number.isFinite(n) ? Math.min(f.max, Math.max(f.min, Math.round(n))) : f.def;
  }
  function colorText(k, v) {
    const f = fieldOf(k); const n = Math.round(Number(v)); const x = Number.isFinite(n) ? n : (f ? f.def : 0);
    if (!f || f.unit === '%') return x + '%';
    return (x > 0 ? '+' : x < 0 ? '\u2212' : '') + Math.abs(x) + '°';
  }
  const colorIsDefault = c => COLOR_FIELDS.every(f => colorVal(c, f.k) === f.def);
  function colorPatch(pend) {
    const o = {}; let any = false;
    for (const f of COLOR_FIELDS) if (pend && pend[f.k] !== undefined) { const n = Number(pend[f.k]); if (Number.isFinite(n)) { o[f.k] = Math.min(f.max, Math.max(f.min, Math.round(n))); any = true; } }
    return any ? { color: o } : null;
  }

  const XF_FIELDS = [
    { k: 'zoom', label: 'Phóng to', group: 'pos', min: 25, max: 400, def: 100, unit: '%' },
    { k: 'dx', label: 'Dời ngang', group: 'pos', min: -100, max: 100, def: 0, unit: '%' },
    { k: 'dy', label: 'Dời dọc', group: 'pos', min: -100, max: 100, def: 0, unit: '%' },
    { k: 'rot', label: 'Xoay', group: 'pos', min: -180, max: 180, def: 0, unit: '°' },
    { k: 'cl', label: 'Cắt mép trái', group: 'crop', min: 0, max: 95, def: 0, unit: '%' },
    { k: 'cr', label: 'Cắt mép phải', group: 'crop', min: 0, max: 95, def: 0, unit: '%' },
    { k: 'ct', label: 'Cắt mép trên', group: 'crop', min: 0, max: 95, def: 0, unit: '%' },
    { k: 'cb', label: 'Cắt mép dưới', group: 'crop', min: 0, max: 95, def: 0, unit: '%' }
  ];
  const XF_SUM_MAX = 95;
  const xfField = k => XF_FIELDS.find(f => f.k === k) || null;
  const r1 = n => Math.round(n * 10) / 10;
  function xfClamp(k, raw) {
    const f = xfField(k); if (!f) return 0;
    const n = (typeof raw === 'string' && raw.trim() === '') ? NaN : Number(raw);
    return Number.isFinite(n) ? Math.min(f.max, Math.max(f.min, r1(n))) : f.def;
  }
  function xfFix(x) {   // tổng hai mép đối nhau ≤ 95: mép phải/dưới là bên co lại (kéo trái/trên thì phải/dưới co; kéo phải/dưới thì bị chặn) — đúng như normXf
    const o = { ...x };
    if (o.cl + o.cr > XF_SUM_MAX) o.cr = r1(XF_SUM_MAX - o.cl);
    if (o.ct + o.cb > XF_SUM_MAX) o.cb = r1(XF_SUM_MAX - o.ct);
    return o;
  }
  function xfVal(c) {
    const src = c && c.xf && typeof c.xf === 'object' && !Array.isArray(c.xf) ? c.xf : {};
    const o = {}; for (const f of XF_FIELDS) o[f.k] = xfClamp(f.k, src[f.k]);
    return xfFix(o);
  }
  function xfSet(xf, k, v) { const o = { ...xfVal({ xf }) }; if (!xfField(k)) return o; o[k] = xfClamp(k, v); return xfFix(o); }
  function xfText(k, v) {
    const f = xfField(k); const n = Number(v); const x = Number.isFinite(n) ? r1(n) : (f ? f.def : 0);
    const a = String(Math.abs(x));
    if (!f || f.group === 'crop' || k === 'zoom') return a + '%';
    return (x > 0 ? '+' : x < 0 ? '\u2212' : '') + a + f.unit;
  }
  const xfIsDefault = c => { const x = xfVal(c); return XF_FIELDS.every(f => x[f.k] === f.def); };
  const xfDiff = (a, b) => XF_FIELDS.map(f => f.k).filter(k => a[k] !== b[k]);
  function xfPatch(xf, keys) {
    const x = xfVal({ xf }), o = {}; let any = false;
    for (const k of Array.isArray(keys) ? keys : []) if (xfField(k)) { o[k] = x[k]; any = true; }
    return any ? { xf: o } : null;
  }

  const KEY_FIELDS = [
    { k: 'thresh', label: 'Ngưỡng tách', min: 0, max: 1, def: 0.18 },
    { k: 'soft', label: 'Độ mềm viền', min: 0, max: 1, def: 0.12 },
    { k: 'spill', label: 'Khử ám màu', min: 0, max: 1, def: 0.5 }
  ];
  const KEY_COLORS = [['#00ff00', 'Xanh lá'], ['#0000ff', 'Xanh dương']];
  const KEY_DEF_COLOR = '#00ff00', HEX6 = /^#[0-9a-fA-F]{6}$/;
  const keyField = k => KEY_FIELDS.find(f => f.k === k) || null;
  function keyClamp(k, raw) {
    const f = keyField(k); if (!f) return 0;
    const n = (typeof raw === 'string' && raw.trim() === '') ? NaN : Number(raw);
    return Number.isFinite(n) ? Math.min(f.max, Math.max(f.min, Math.round(n * 100) / 100)) : f.def;
  }
  const keyColor = v => (HEX6.test(String(v == null ? '' : v)) ? String(v).toLowerCase() : KEY_DEF_COLOR);
  function keyVal(c) {
    const o = c && c.key && typeof c.key === 'object' && !Array.isArray(c.key) ? c.key : {};
    return { on: o.on === true, color: keyColor(o.color), thresh: keyClamp('thresh', o.thresh), soft: keyClamp('soft', o.soft), spill: keyClamp('spill', o.spill) };
  }
  function keyText(v) { const n = Number(v); return (Number.isFinite(n) ? n : 0).toFixed(2).replace('.', ','); }
  const keyIsDefault = c => { const v = keyVal(c); return !v.on && v.color === KEY_DEF_COLOR && KEY_FIELDS.every(f => v[f.k] === f.def); };
  function keyPatch(pend) {
    const o = {}; let any = false; const p = pend || {};
    if (p.on !== undefined) { o.on = p.on === true; any = true; }
    if (p.color !== undefined && HEX6.test(String(p.color))) { o.color = String(p.color).toLowerCase(); any = true; }
    for (const f of KEY_FIELDS) if (p[f.k] !== undefined) { const n = Number(p[f.k]); if (Number.isFinite(n)) { o[f.k] = keyClamp(f.k, n); any = true; } }
    return any ? { key: o } : null;
  }

  // ---- U10.3c: TRIM (bản sao khớp main/cliptrim.js — scripts/clip-trim-ui-test.js so khớp trên hàng nghìn tổ hợp)
  const TRIM_MIN = 0.1, TRIM_MAX = 36000;
  const tnum = v => (typeof v === 'string' && v.trim() === '' ? NaN : (typeof v === 'number' || typeof v === 'string' ? Number(v) : NaN));
  const r3 = n => Math.round(n * 1000) / 1000;
  const tdur = d => (typeof d === 'number' && Number.isFinite(d) && d > 0 ? d : 0);
  function trimNorm(raw, duration) {
    const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}, D = tdur(duration);
    let tin = tnum(o.in), tout = tnum(o.out);
    tin = Number.isFinite(tin) ? Math.min(TRIM_MAX, Math.max(0, tin)) : 0;
    tout = Number.isFinite(tout) && tout > 0 ? Math.min(TRIM_MAX, tout) : 0;
    if (D) { if (tin > D - TRIM_MIN) tin = Math.max(0, D - TRIM_MIN); if (tout >= D) tout = 0; }
    if (tout > 0 && tout < tin + TRIM_MIN) tout = tin + TRIM_MIN;
    if (D && tout >= D) tout = 0;
    return { in: r3(tin), out: r3(tout) };
  }
  const trimVal = (c, D) => trimNorm(c && c.trim, D);
  function trimSet(t, which, sec, D) {
    const cur = trimNorm(t, D), n = tnum(sec), DD = tdur(D);
    if (which !== 'in' && which !== 'out') return cur;
    if (!Number.isFinite(n)) return cur;
    if (which === 'in') {
      let v = Math.min(TRIM_MAX, Math.max(0, n));
      const lim = cur.out > 0 ? cur.out - TRIM_MIN : (DD ? DD - TRIM_MIN : TRIM_MAX);   // điểm ra đứng yên: điểm vào bị chặn ngay trước nó
      v = Math.max(0, Math.min(v, lim));
      return trimNorm({ in: v, out: cur.out }, D);
    }
    let v = Math.min(TRIM_MAX, Math.max(0, n));
    if (v <= 0) return { in: cur.in, out: 0 };
    if (DD && v >= DD) return { in: cur.in, out: 0 };
    v = Math.max(v, cur.in + TRIM_MIN);
    return trimNorm({ in: cur.in, out: v }, D);
  }
  function trimParse(s) {
    if (typeof s === 'number') return Number.isFinite(s) && s >= 0 ? r3(Math.min(TRIM_MAX, s)) : null;
    if (typeof s !== 'string') return null;
    const t = s.trim().replace(',', '.');
    if (!/^\d+(?::\d{1,2}){0,2}(?:\.\d+)?$/.test(t)) return null;
    let sec = 0; for (const p of t.split(':').map(Number)) sec = sec * 60 + p;
    return Number.isFinite(sec) ? r3(Math.min(TRIM_MAX, sec)) : null;
  }
  function trimText(sec) {
    const n = Number.isFinite(sec) && sec > 0 ? sec : 0, tenths = Math.round(n * 10), s10 = tenths % 600, m = Math.floor(tenths / 600), ss = Math.floor(s10 / 10), d = s10 % 10;
    return (m >= 60 ? Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') : String(m)) + ':' + String(ss).padStart(2, '0') + '.' + d;
  }
  const trimOutText = t => (t && t.out > 0 ? trimText(t.out) : 'Hết clip');
  const trimIsDefault = c => { const t = trimVal(c); return t.in === 0 && t.out === 0; };
  function trimPatch(t, keys) {
    const x = trimNorm(t), o = {}; let any = false;
    for (const k of Array.isArray(keys) ? keys : []) if (k === 'in' || k === 'out') { o[k] = x[k]; any = true; }
    return any ? { trim: o } : null;
  }
  function trimLen(t, D) {
    const x = trimNorm(t, D), DD = tdur(D), end = x.out > 0 ? x.out : DD;
    return end > x.in ? r3(end - x.in) : null;
  }

  // ---- U10.4c: tab «Phát kèm» (khớp main/clipcomp.js — test so khớp)
  const COMP_MAX = 4, COMP_LAYERS = 8, COMP_ID_OK = /^k[A-Za-z0-9_-]{4,14}$/;
  const compIsObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
  const compLayerOf = v => { const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN); return Number.isInteger(n) && n >= 0 && n < COMP_LAYERS ? n : -1; };
  function compNorm(raw) {
    const out = [], layers = new Set();
    if (!Array.isArray(raw)) return out;
    for (const c of raw) {
      if (out.length >= COMP_MAX) break;
      if (!compIsObj(c)) continue;
      const L = compLayerOf(c.layer), id = typeof c.clipId === 'string' ? c.clipId : '';
      if (L < 0 || !COMP_ID_OK.test(id) || layers.has(L)) continue;
      layers.add(L); out.push({ layer: L, clipId: id });
    }
    return out;
  }
  const compLayerText = L => 'Lớp ' + (Number(L) + 1);
  function compReaches(listOf, fromId, toId) {
    if (typeof listOf !== 'function') return fromId === toId;
    const seen = new Set(), stack = [fromId];
    while (stack.length) {
      const id = stack.pop();
      if (id === toId) return true;
      if (seen.has(id)) continue;
      seen.add(id);
      let l; try { l = listOf(id); } catch (e) { l = null; }
      for (const c of Array.isArray(l) ? l : []) if (c && typeof c.clipId === 'string') stack.push(c.clipId);
    }
    return false;
  }
  const compWouldLoop = (listOf, aId, bId) => aId === bId || compReaches(listOf, bId, aId);
  function compFreeLayer(list) { const used = new Set(compNorm(list).map(m => m.layer)); for (let L = 0; L < COMP_LAYERS; L++) if (!used.has(L)) return L; return -1; }
  function compAdd(list, clipId) {
    const cur = compNorm(list), L = compFreeLayer(cur);
    if (cur.length >= COMP_MAX || L < 0 || typeof clipId !== 'string' || !COMP_ID_OK.test(clipId)) return cur;
    return cur.concat([{ layer: L, clipId }]);
  }
  function compSetLayer(list, i, L) {
    const cur = compNorm(list), n = compLayerOf(L);
    if (!(i >= 0 && i < cur.length) || n < 0 || cur.some((m, j) => j !== i && m.layer === n)) return cur;
    return cur.map((m, j) => (j === i ? { layer: n, clipId: m.clipId } : m));
  }
  function compSetClip(list, i, id) {
    const cur = compNorm(list);
    if (!(i >= 0 && i < cur.length) || typeof id !== 'string' || !COMP_ID_OK.test(id)) return cur;
    return cur.map((m, j) => (j === i ? { layer: m.layer, clipId: id } : m));
  }
  function compRemove(list, i) { const cur = compNorm(list); return i >= 0 && i < cur.length ? cur.filter((m, j) => j !== i) : cur; }
  const compPatch = list => { const l = compNorm(list); return { companions: l.length ? l : null }; };
  const COMP_WHY = { LOOP: 'tạo vòng lặp', SELF: 'tự kèm chính nó', MISSING: 'clip không còn trong lưới' };
  const compWhyText = w => COMP_WHY[w] || 'không hợp lệ';

  const api = { TAGS, ONCLICK_OPTIONS, FIT_OPTIONS, typeLabel, fieldsFor, clickHow, keyHow, volText, tagColor, COLOR_FIELDS, colorVal, colorText, colorIsDefault, colorPatch, XF_FIELDS, xfVal, xfSet, xfText, xfIsDefault, xfDiff, xfPatch, KEY_FIELDS, KEY_COLORS, keyVal, keyText, keyIsDefault, keyPatch, TRIM_MIN, trimNorm, trimVal, trimSet, parseTime: trimParse, trimText, trimOutText, trimIsDefault, trimPatch, trimLen, COMP_MAX, COMP_LAYERS, compNorm, compLayerText, compWouldLoop, compFreeLayer, compAdd, compSetLayer, compSetClip, compRemove, compPatch, compWhyText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ytpClipSrcCore = api;
})(typeof window !== 'undefined' ? window : globalThis);

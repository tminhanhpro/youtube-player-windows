'use strict';
/**
 * Template cưới (GĐ16.2): kiểm tra dữ liệu mẫu, lưu "Mẫu của tôi", lưu "Thông tin lễ", và thay chỗ trống {chuRe}, {coDau}... ngay ở main.
 *   mẫu có sẵn  – mỗi mẫu một file renderer/templates/<id>.json, liệt kê trong renderer/templates/index.json (thêm mẫu = thêm file)
 *   store 'tplUser'  = [ mẫu ×≤30 ]        (Mẫu của tôi; id 'u_xxxxxxxxxx')
 *   store 'tplEvent' = { loaiLe, chuRe, coDau, ngay:'YYYY-MM-DD', gio, diaDiem, nhaTrai, nhaGai, boNhaTrai, meNhaTrai, boNhaGai, meNhaGai, loiChuc }
 *
 * Mẫu = { id, name, group, bg:{type,colors,angle,pattern,overlay}, ambient?:{fxId,params:{color?,speed?,density?}}, scenes:[ { ms, layers:[ lớp… ] } ] }
 *   ambient (U12.4b.b, tuỳ chọn): nền động = một LED FX phủ (động cơ hạt) vẽ DƯỚI chữ; thiếu = không có
 *   lớp chữ   { id, type:'text', text, font, size, color, x, y, w, align, spacing, lineHeight, bold, italic, shadow, opacity, rotate, hideIfEmpty,
 *               paint?, color2?, gradAngle?, edge? }   (U12.4, tuỳ chọn: thiếu = một màu như cũ)
 *   mọi lớp có thể kèm  anim?:{ in:'fade'|'slide-left|right|up|down'|'zoom'|'type'|'glow'|'shimmer', delay (ms), dur (ms), loop }   (U12.4b.a, tuỳ chọn: thiếu = hiện ngay như cũ; 'type'/'shimmer' chỉ lớp chữ)
 *   lớp hình  { id, type:'shape', shape:'frame'|'rect'|'ellipse'|'line'|'diamond', x, y, w, h, stroke, fill, strokeW, radius, opacity, rotate }
 *   lớp ảnh   { id, type:'image', src:'I_<10 hex>' (id ảnh trong kho, U12.2b), x, y, w, h, fit:'contain'|'cover'|'fill', radius, opacity, rotate }   (U12.2b.c; ảnh thiếu trong kho = ô trống, không lỗi)
 *   Toạ độ x, y là TÂM lớp, tính theo % khung; w theo % chiều rộng, h và size (cỡ chữ) theo % chiều cao.
 *   Cửa sổ TV/Preview chỉ nhận mẫu ĐÃ ĐIỀN SẴN (resolve), không cần biết form. Chữ trong mẫu là chữ thường: nơi vẽ phải dùng textContent, không innerHTML.
 *
 * Không phụ thuộc Electron nên kiểm thử được bằng node.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { clean } = require('./util');
const lunar = require('./lunar');

const KEY_USER = 'tplUser', KEY_EVENT = 'tplEvent';
const MAX_USER = 30, MAX_SCENES = 6, MAX_LAYERS = 40;      // MAX_LAYERS tính cho cả mẫu (mọi cảnh cộng lại)
const MAX_NAME = 40, MAX_GROUP = 24, MAX_LINE = 120, MAX_LINES = 4;
const SCENE_MS_MIN = 1500, SCENE_MS_MAX = 60000, SCENE_MS_DEF = 8000;

/** Font cho phép. Danh sách ứng viên: GĐ16.4 chỉ giữ font nào qua được test render dấu tiếng Việt (và nhúng .woff2 vào renderer/fonts/). */
const FONTS = ['Cormorant', 'GreatVibes', 'PlayfairDisplay', 'DancingScript', 'Pacifico', 'Lobster', 'Montserrat', 'BeVietnamPro',
  // U12.3: thêm 50 họ OFL đủ dấu tiếng Việt (renderer/fonts/, giấy phép OFL-<id>.txt)
  'Charm', 'Mali', 'Itim', 'Pangolin', 'PatrickHand', 'Sriracha',
  'Pattaya', 'AmaticSC', 'SansitaSwashed', 'Lora', 'Merriweather', 'NotoSerif',
  'NotoSerifDisplay', 'CrimsonPro', 'EBGaramond', 'Spectral', 'PlayfairDisplaySC', 'SourceSerif4',
  'Literata', 'Vollkorn', 'Alegreya', 'CormorantInfant', 'CormorantSC', 'Roboto',
  'OpenSans', 'Nunito', 'Quicksand', 'Raleway', 'Barlow', 'WorkSans',
  'JosefinSans', 'Lexend', 'Inter', 'Mulish', 'Sarabun', 'ReadexPro',
  'SourceSans3', 'Archivo', 'NotoSans', 'IBMPlexSans', 'Bangers', 'Anton',
  'Oswald', 'Chonburi', 'YesevaOne', 'Lemonada', 'Comfortaa', 'Exo2',
  'ChakraPetch', 'Baloo2'];
const isFont = f => FONTS.includes(f) || /^U_[0-9a-f]{10}$/.test(f);
const DEFAULT_FONT = 'BeVietnamPro';
const SHAPES = ['frame', 'rect', 'ellipse', 'line', 'diamond'];
/** U12.2b.c — lớp ảnh: `src` = id ảnh trong kho (băm nội dung, như font 'U_…'); `fit` = cách đặt ảnh vào khung. */
const IMAGE_ID_OK = /^I_[0-9a-f]{10}$/;
const isImageId = s => typeof s === 'string' && IMAGE_ID_OK.test(s);
const FITS = ['contain', 'cover', 'fill'];
const BG_TYPES = ['solid', 'gradient', 'radial'];
const PATTERNS = ['none', 'dots', 'stripes', 'diamonds', 'lines'];
const OVERLAYS = ['none', 'sparkle-gold', 'sparkle-white', 'bokeh', 'petals'];   // lớp phủ vẽ bằng canvas ở renderer/tpl.js
const ALIGNS = ['left', 'center', 'right'];
/** U12.4 — kiểu tô chữ (trùng PAINTS của renderer/tpl.js, có test kiểm): một màu · ánh kim vàng · bạc · vàng hồng · gradient 2 màu. */
const PAINTS = ['solid', 'gold', 'silver', 'rose', 'grad'];
/** U12.4b.a — hiệu ứng xuất hiện của lớp (trùng ANIMS của renderer/tpl.js, có test kiểm). 'type' và 'shimmer' chỉ cho lớp chữ. */
const ANIMS = ['none', 'fade', 'slide-left', 'slide-right', 'slide-up', 'slide-down', 'zoom', 'type', 'glow', 'shimmer'];
const ANIM_TEXT_ONLY = ['type', 'shimmer'];
const ANIM_DELAY_MAX = 20000, ANIM_DUR_MIN = 100, ANIM_DUR_MAX = 10000;
/** Làm sạch layer.anim -> {in, delay, dur, loop} hoặc null (không hiệu ứng: không ghi trường, mẫu cũ giữ nguyên). */
function sanitizeAnim(a, type) {
  if (!a || typeof a !== 'object' || !ANIMS.includes(a.in) || a.in === 'none') return null;
  if (type !== 'text' && ANIM_TEXT_ONLY.includes(a.in)) return null;
  return { in: a.in, delay: num(a.delay, 0, 0, ANIM_DELAY_MAX, 0), dur: num(a.dur, 1000, ANIM_DUR_MIN, ANIM_DUR_MAX, 0), loop: a.loop === true };
}

/** Chỗ trống dùng được trong chữ của mẫu. Thứ tự = thứ tự trong kế hoạch. */
const PLACEHOLDERS = ['chuRe', 'coDau', 'loaiLe', 'ngayDL', 'thu', 'gio', 'amLich', 'diaDiem', 'nhaTrai', 'nhaGai', 'boNhaTrai', 'meNhaTrai', 'boNhaGai', 'meNhaGai', 'loiChuc'];
/** Ô người dùng nhập ở hộp "Thông tin lễ"; ngayDL, thu, amLich KHÔNG nhập mà tự tính từ `ngay`. Số = độ dài tối đa. */
const EVENT_TEXT = { loaiLe: 40, chuRe: 40, coDau: 40, gio: 20, diaDiem: 120, nhaTrai: 60, nhaGai: 60, boNhaTrai: 40, meNhaTrai: 40, boNhaGai: 40, meNhaGai: 40 };
const EVENT_MULTI = { loiChuc: { line: 80, lines: 3 } };
const EVENT_KEYS = [...Object.keys(EVENT_TEXT), ...Object.keys(EVENT_MULTI), 'ngay'];

const LAYER_ID_OK = /^[A-Za-z0-9_-]{1,20}$/;
const BUILTIN_ID_OK = /^[a-z0-9][a-z0-9-]{0,38}$/;       // chữ thường + số + gạch ngang: không bao giờ trùng id người dùng ('u_…')
const USER_ID_OK = /^u_[0-9a-f]{4,16}$/;
const ANY_ID_OK = id => BUILTIN_ID_OK.test(id) || USER_ID_OK.test(id);   // cả hai đều hợp REF_ID_OK của clips.js (clip loại 'tpl')
const COLOR_OK = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const newUserId = () => 'u_' + crypto.randomBytes(5).toString('hex');

/** Số hữu hạn (hoặc chuỗi số) ép vào [min,max], làm tròn `digits` số lẻ; null/rỗng/chữ/NaN/mảng -> mặc định (không ép null thành 0). */
function num(v, def, min, max, digits = 2) {
  const ok = typeof v === 'number' || (typeof v === 'string' && v.trim() !== '');
  const n = ok ? Number(v) : NaN;
  if (!Number.isFinite(n)) return def;
  const k = Math.pow(10, digits);
  return Math.round(Math.min(max, Math.max(min, n)) * k) / k;
}
/** #rgb / #rrggbb / #rrggbbaa -> chữ thường; không hợp lệ -> mặc định (có thể là null = không màu). */
function color(v, def) {
  if (typeof v !== 'string' || !COLOR_OK.test(v.trim())) return def;
  let c = v.trim().toLowerCase();
  if (c.length === 4) c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
  return c;
}
/** Nhiều dòng (giữ xuống dòng): mỗi dòng bỏ ký tự điều khiển, gộp khoảng trắng, cắt độ dài; bỏ dòng trống; tối đa `maxLines` dòng. */
function cleanLines(x, maxLine, maxLines) {
  return String(x == null ? '' : x).replace(/\r/g, '').split('\n').map(l => clean(l, maxLine)).filter(Boolean).slice(0, maxLines).join('\n');
}
const placeholdersIn = s => { const out = []; String(s).replace(/\{([A-Za-z]+)\}/g, (m, k) => { out.push(k); return m; }); return out; };

// ---------------------------------------------------------------- làm sạch (khoan dung: giá trị sai về mặc định)

function sanitizeLayer(o, used) {
  if (!o || typeof o !== 'object' || (o.type !== 'text' && o.type !== 'shape' && o.type !== 'image')) return null;
  let id = String(o.id == null ? '' : o.id);
  if (!LAYER_ID_OK.test(id) || used.has(id)) { let k = used.size + 1; while (used.has('l' + k)) k++; id = 'l' + k; }
  const base = { id, type: o.type, x: num(o.x, 50, 0, 100), y: num(o.y, 50, 0, 100), w: num(o.w, o.type === 'text' ? 80 : 50, 1, 100) };
  let out;
  if (o.type === 'text') {
    const text = cleanLines(o.text, MAX_LINE, MAX_LINES);
    if (!text) return null;
    out = {
      ...base, text, font: isFont(o.font) ? o.font : DEFAULT_FONT, size: num(o.size, 4, 0.5, 40), color: color(o.color, '#ffffff'),
      align: ALIGNS.includes(o.align) ? o.align : 'center', spacing: num(o.spacing, 0, -0.1, 1, 3), lineHeight: num(o.lineHeight, 1.2, 0.8, 2.5),
      bold: o.bold === true, italic: o.italic === true, shadow: o.shadow === true, opacity: num(o.opacity, 1, 0, 1), rotate: num(o.rotate, 0, -180, 180), hideIfEmpty: o.hideIfEmpty === true
    };
    // U12.4: chỉ ghi trường khi khác mặc định, nên mẫu cũ làm sạch ra y như trước
    if (PAINTS.includes(o.paint) && o.paint !== 'solid') out.paint = o.paint;
    if (out.paint === 'grad') { out.color2 = color(o.color2, '#ffd27a'); out.gradAngle = num(o.gradAngle, 90, 0, 360, 0); }
    if (o.edge === true) out.edge = true;
    if (o.upper === true) out.upper = true;   // S7.4c «CHỮ HOA»: chỉ đổi cách hiện, giữ nguyên chữ đã gõ
  } else if (o.type === 'image') {
    if (!isImageId(o.src)) return null;   // không có ảnh hợp lệ thì lớp vô nghĩa
    out = { ...base, src: o.src, h: num(o.h, 50, 0.1, 100), fit: FITS.includes(o.fit) ? o.fit : 'contain', radius: num(o.radius, 0, 0, 50), opacity: num(o.opacity, 1, 0, 1), rotate: num(o.rotate, 0, -180, 180) };
  } else {
    if (!SHAPES.includes(o.shape)) return null;
    let stroke = color(o.stroke, null), fill = color(o.fill, null);
    if (!stroke && !fill) { if (o.shape === 'frame' || o.shape === 'line') stroke = '#ffffff'; else fill = '#ffffff'; }   // hình không màu nào thì vô hình: cho màu mặc định
    out = { ...base, shape: o.shape, h: num(o.h, 50, 0.1, 100), stroke, fill, strokeW: num(o.strokeW, 0.3, 0, 5), radius: num(o.radius, 0, 0, 50), opacity: num(o.opacity, 1, 0, 1), rotate: num(o.rotate, 0, -180, 180) };
  }
  if (o.hidden === true) out.hidden = true;   // S7.2c: lớp bị ẩn (chỉ ghi khi bật, mẫu cũ không đổi)
  const an = sanitizeAnim(o.anim, o.type); if (an) out.anim = an;
  used.add(id);
  return out;
}

/** U12.4b.b — nền động của mẫu: ambient = { fxId, params:{ color?, speed?, density? } }. fxId là id của một LED FX phủ được (renderer/fx-*.js, động cơ hạt U11.2);
 *  id không còn trong app thì lúc vẽ bị bỏ qua (R4). Không hợp lệ -> null (không ghi trường: mẫu cũ giữ nguyên). */
const AMBIENT_ID_OK = /^[A-Za-z0-9_-]{1,40}$/;
function sanitizeAmbient(a) {
  if (!a || typeof a !== 'object' || typeof a.fxId !== 'string' || !AMBIENT_ID_OK.test(a.fxId)) return null;
  const p = a.params && typeof a.params === 'object' ? a.params : {}, params = {};
  const c = color(p.color, null); if (c && c.length === 7) params.color = c;
  if (p.speed !== undefined) params.speed = num(p.speed, 1, 0.2, 3);
  if (p.density !== undefined) params.density = num(p.density, 1, 0.25, 2);
  return { fxId: a.fxId, params };
}

function sanitizeBg(o) {
  o = o && typeof o === 'object' ? o : {};
  const colors = (Array.isArray(o.colors) ? o.colors : []).map(c => color(c, null)).filter(Boolean).slice(0, 4);
  if (!colors.length) colors.push('#000000');
  let type = BG_TYPES.includes(o.type) ? o.type : (colors.length > 1 ? 'gradient' : 'solid');
  if (colors.length === 1) type = 'solid';
  if (type === 'solid') colors.length = 1;
  return { type, colors, angle: num(o.angle, 160, 0, 360, 0), pattern: PATTERNS.includes(o.pattern) ? o.pattern : 'none', overlay: OVERLAYS.includes(o.overlay) ? o.overlay : 'none' };
}

/** Làm sạch một mẫu; null nếu hỏng hẳn (không phải object, id sai, không có cảnh nào). Số lớp cắt ở MAX_LAYERS (lớp thừa ở cuối bị bỏ). */
function sanitizeTemplate(o) {
  if (!o || typeof o !== 'object' || !ANY_ID_OK(String(o.id || ''))) return null;
  if (!Array.isArray(o.scenes) || !o.scenes.length) return null;
  let left = MAX_LAYERS;
  const scenes = [];
  for (const sc of o.scenes) {
    if (scenes.length >= MAX_SCENES) break;
    if (!sc || typeof sc !== 'object') continue;
    const used = new Set(), layers = [];
    for (const l of Array.isArray(sc.layers) ? sc.layers : []) {
      if (left <= 0) break;
      const s = sanitizeLayer(l, used);
      if (s) { layers.push(s); left--; }
    }
    scenes.push({ ms: Math.round(num(sc.ms, SCENE_MS_DEF, SCENE_MS_MIN, SCENE_MS_MAX, 0)), layers });
  }
  if (!scenes.length) return null;
  const out = { id: String(o.id), name: clean(o.name, MAX_NAME) || 'Mẫu', group: clean(o.group, MAX_GROUP) || 'Khác', bg: sanitizeBg(o.bg), scenes };
  const amb = sanitizeAmbient(o.ambient); if (amb) out.ambient = amb;      // U12.4b.b: chỉ ghi khi có nền động
  return out;
}

// ---------------------------------------------------------------- kiểm tra nghiêm (cho mẫu có sẵn do người làm app viết: báo đúng chỗ sai)

/** Danh sách lỗi của một mẫu thô (rỗng = sạch). Dùng khi nạp mẫu có sẵn và trong test; mẫu người dùng thì cứ làm sạch khoan dung. */
function problems(o) {
  const P = [];
  if (!o || typeof o !== 'object') return ['không phải object'];
  if (!ANY_ID_OK(String(o.id || ''))) P.push('id sai (chữ thường, số, gạch ngang): ' + o.id);
  if (!clean(o.name, MAX_NAME)) P.push('thiếu name');
  if (typeof o.name === 'string' && o.name.length > MAX_NAME) P.push('name dài quá ' + MAX_NAME);
  if (o.bg !== undefined) {
    const b = o.bg;
    if (!b || typeof b !== 'object') P.push('bg phải là object');
    else {
      if (b.type !== undefined && !BG_TYPES.includes(b.type)) P.push('bg.type lạ: ' + b.type);
      if (b.pattern !== undefined && !PATTERNS.includes(b.pattern)) P.push('bg.pattern lạ: ' + b.pattern);
      if (b.overlay !== undefined && !OVERLAYS.includes(b.overlay)) P.push('bg.overlay lạ: ' + b.overlay);
      if (!Array.isArray(b.colors) || !b.colors.length) P.push('bg.colors cần ít nhất 1 màu');
      else b.colors.forEach((c, i) => { if (!color(c, null)) P.push('bg.colors[' + i + '] không phải màu: ' + c); });
    }
  }
  if (o.ambient !== undefined) {
    const a = o.ambient;
    if (!a || typeof a !== 'object') P.push('ambient phải là object');
    else {
      if (typeof a.fxId !== 'string' || !AMBIENT_ID_OK.test(a.fxId)) P.push('ambient.fxId sai: ' + a.fxId);
      const q = a.params;
      if (q !== undefined) {
        if (!q || typeof q !== 'object') P.push('ambient.params phải là object');
        else {
          if (q.color !== undefined && !(color(q.color, null) && color(q.color, null).length === 7)) P.push('ambient.params.color không phải màu #rrggbb: ' + q.color);
          if (q.speed !== undefined && !(Number(q.speed) >= 0.2 && Number(q.speed) <= 3)) P.push('ambient.params.speed ngoài 0,2–3');
          if (q.density !== undefined && !(Number(q.density) >= 0.25 && Number(q.density) <= 2)) P.push('ambient.params.density ngoài 0,25–2');
        }
      }
    }
  }
  if (!Array.isArray(o.scenes) || !o.scenes.length) { P.push('scenes phải là mảng có ít nhất 1 cảnh'); return P; }
  if (o.scenes.length > MAX_SCENES) P.push('quá ' + MAX_SCENES + ' cảnh');
  let total = 0;
  o.scenes.forEach((sc, si) => {
    const at = 'scenes[' + si + ']';
    if (!sc || typeof sc !== 'object') { P.push(at + ' không phải object'); return; }
    if (sc.ms !== undefined && !(Number(sc.ms) >= SCENE_MS_MIN && Number(sc.ms) <= SCENE_MS_MAX)) P.push(at + '.ms ngoài ' + SCENE_MS_MIN + '–' + SCENE_MS_MAX);
    if (!Array.isArray(sc.layers)) { P.push(at + '.layers phải là mảng'); return; }
    const ids = new Set();
    sc.layers.forEach((l, li) => {
      total++;
      const p = at + '.layers[' + li + ']';
      if (!l || typeof l !== 'object') { P.push(p + ' không phải object'); return; }
      if (!LAYER_ID_OK.test(String(l.id || ''))) P.push(p + ' id sai: ' + l.id);
      else if (ids.has(l.id)) P.push(p + ' id trùng: ' + l.id); else ids.add(l.id);
      if (l.anim !== undefined) {
        const a = l.anim;
        if (!a || typeof a !== 'object') P.push(p + '.anim phải là object');
        else {
          if (!ANIMS.includes(a.in)) P.push(p + '.anim.in lạ: ' + a.in);
          else if (l.type !== 'text' && ANIM_TEXT_ONLY.includes(a.in)) P.push(p + '.anim.in ' + a.in + ' chỉ dùng cho lớp chữ');
          if (a.delay !== undefined && !(Number(a.delay) >= 0 && Number(a.delay) <= ANIM_DELAY_MAX)) P.push(p + '.anim.delay ngoài 0–' + ANIM_DELAY_MAX);
          if (a.dur !== undefined && !(Number(a.dur) >= ANIM_DUR_MIN && Number(a.dur) <= ANIM_DUR_MAX)) P.push(p + '.anim.dur ngoài ' + ANIM_DUR_MIN + '–' + ANIM_DUR_MAX);
        }
      }
      for (const k of ['x', 'y']) if (l[k] !== undefined && !(Number(l[k]) >= 0 && Number(l[k]) <= 100)) P.push(p + '.' + k + ' ngoài 0–100');
      if (l.w !== undefined && !(Number(l.w) >= 1 && Number(l.w) <= 100)) P.push(p + '.w ngoài 1–100');
      if (l.opacity !== undefined && !(Number(l.opacity) >= 0 && Number(l.opacity) <= 1)) P.push(p + '.opacity ngoài 0–1');
      if (l.type === 'text') {
        if (!clean(l.text, MAX_LINE)) P.push(p + ' chữ trống');
        else for (const k of placeholdersIn(l.text)) if (!PLACEHOLDERS.includes(k)) P.push(p + ' chỗ trống lạ: {' + k + '}');
        if (l.font !== undefined && !isFont(l.font)) P.push(p + ' font không nằm trong danh sách: ' + l.font);
        if (l.size !== undefined && !(Number(l.size) >= 0.5 && Number(l.size) <= 40)) P.push(p + '.size ngoài 0,5–40');
        if (l.color !== undefined && !color(l.color, null)) P.push(p + '.color không phải màu: ' + l.color);
        if (l.align !== undefined && !ALIGNS.includes(l.align)) P.push(p + '.align lạ: ' + l.align);
        if (l.paint !== undefined && !PAINTS.includes(l.paint)) P.push(p + '.paint lạ: ' + l.paint);
        if (l.color2 !== undefined && !color(l.color2, null)) P.push(p + '.color2 không phải màu: ' + l.color2);
        if (l.gradAngle !== undefined && !(Number(l.gradAngle) >= 0 && Number(l.gradAngle) <= 360)) P.push(p + '.gradAngle ngoài 0–360');
      } else if (l.type === 'shape') {
        if (!SHAPES.includes(l.shape)) P.push(p + '.shape lạ: ' + l.shape);
        for (const k of ['stroke', 'fill']) if (l[k] != null && l[k] !== '' && !color(l[k], null)) P.push(p + '.' + k + ' không phải màu: ' + l[k]);
      } else if (l.type === 'image') {
        if (!isImageId(l.src)) P.push(p + '.src không phải id ảnh: ' + l.src);
        if (l.h !== undefined && !(Number(l.h) >= 0.1 && Number(l.h) <= 100)) P.push(p + '.h ngoài 0,1–100');
        if (l.fit !== undefined && !FITS.includes(l.fit)) P.push(p + '.fit lạ: ' + l.fit);
      } else P.push(p + '.type lạ: ' + l.type);
    });
  });
  if (total > MAX_LAYERS) P.push('quá ' + MAX_LAYERS + ' lớp (có ' + total + ')');
  return P;
}

// ---------------------------------------------------------------- thông tin lễ + điền chỗ trống

/** Làm sạch thông tin lễ: đủ mọi ô (chuỗi, rỗng nếu chưa nhập); `ngay` chỉ nhận ngày dương có thật trong 1900–2199, còn lại -> ''. */
function sanitizeEvent(o) {
  o = o && typeof o === 'object' ? o : {};
  const out = {};
  for (const [k, max] of Object.entries(EVENT_TEXT)) out[k] = clean(o[k], max);
  for (const [k, m] of Object.entries(EVENT_MULTI)) out[k] = cleanLines(o[k], m.line, m.lines);
  const iso = typeof o.ngay === 'string' ? o.ngay.trim() : '';
  out.ngay = iso && lunar.describeIso(iso) ? iso : '';
  return out;
}
/** Mọi giá trị chỗ trống (15 chữ) từ thông tin lễ: ngayDL, thu, amLich tự tính từ `ngay` (chưa chọn ngày -> rỗng). */
function eventFields(event) {
  const e = sanitizeEvent(event), d = e.ngay ? lunar.describeIso(e.ngay) : null;
  const f = {};
  for (const k of [...Object.keys(EVENT_TEXT), ...Object.keys(EVENT_MULTI)]) f[k] = e[k];
  f.thu = d ? d.thu : ''; f.ngayDL = d ? d.ngayDL : ''; f.amLich = d ? d.amLich : '';
  return f;
}

const SEP = '[\\s&·•,;|–—-]';
const SEP_LEAD = new RegExp('^' + SEP + '+'), SEP_TAIL = new RegExp(SEP + '+$'), SEP_RUN = /([&·•,;|–—-])(?:\s*[&·•,;|–—-])+/g;
/** Dọn dấu nối thừa khi một chỗ trống rỗng: " · ngày 20…" -> "ngày 20…", "A & " -> "A", "A &  · B" -> "A & B". */
function tidyLine(l) { return l.replace(SEP_LEAD, '').replace(SEP_TAIL, '').replace(SEP_RUN, '$1').replace(/\s{2,}/g, ' ').trim(); }

/**
 * Điền chỗ trống cho cả mẫu -> mẫu mới (không đụng mẫu gốc). Thay MỘT lượt (giá trị người nhập có chứa "{coDau}" vẫn giữ nguyên chữ đó).
 * Lớp chữ có hideIfEmpty (và có ít nhất một chỗ trống): mọi chỗ trống đều rỗng -> bỏ cả lớp; chỉ một vài chỗ rỗng -> dọn dấu nối thừa (" · ", "&", "-"…) rồi giữ lớp.
 * Lớp không có chỗ trống nào (chữ cố định) không bao giờ bị ẩn. Chỗ trống lạ {xyz} giữ nguyên chữ.
 */
function resolve(template, event) {
  const t = sanitizeTemplate(template);
  if (!t) return null;
  const f = eventFields(event);
  for (const sc of t.scenes) {
    const out = [];
    for (const l of sc.layers) {
      if (l.type !== 'text') { out.push(l); continue; }
      let known = 0, empty = 0;
      let text = l.text.replace(/\{([A-Za-z]+)\}/g, (m, k) => { if (!PLACEHOLDERS.includes(k)) return m; known++; if (!f[k]) empty++; return f[k]; });
      if (l.hideIfEmpty && known) {
        if (empty === known) continue;                                                        // mọi chỗ trống của lớp đều rỗng -> ẩn cả lớp (kể cả chữ cố định như "Nhà trai:")
        if (empty) text = text.split('\n').map(tidyLine).filter(Boolean).join('\n');         // còn chỗ có chữ -> chỉ dọn dấu nối thừa
      }
      out.push({ ...l, text });
    }
    sc.layers = out;
  }
  return t;
}

// ---------------------------------------------------------------- mẫu có sẵn (đọc từ thư mục)

/** Nạp renderer/templates/index.json -> { list:[mẫu đã làm sạch], problems:[chuỗi] }. File lỗi bị bỏ và báo, không làm hỏng cả bộ. Tên file chỉ nhận [a-z0-9-].json (không đi ra ngoài thư mục). */
function loadBuiltin(dir) {
  const list = [], P = [], ids = new Set();
  let index;
  try { index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')); } catch (e) { return { list, problems: ['index.json không đọc được: ' + e.message] }; }
  const files = index && Array.isArray(index.templates) ? index.templates : null;
  if (!files) return { list, problems: ['index.json phải có "templates": [tên file…]'] };
  for (const f of files) {
    if (typeof f !== 'string' || !/^[a-z0-9-]+\.json$/.test(f)) { P.push('tên file không hợp lệ trong index: ' + f); continue; }
    let raw;
    try { raw = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { P.push(f + ': không đọc được (' + e.message + ')'); continue; }
    const pr = problems(raw);
    if (pr.length) { P.push(...pr.map(x => f + ': ' + x)); continue; }
    if (!BUILTIN_ID_OK.test(raw.id)) { P.push(f + ': mẫu có sẵn không được dùng id người dùng (u_…)'); continue; }
    if (raw.id + '.json' !== f) { P.push(f + ': id "' + raw.id + '" phải trùng tên file'); continue; }
    if (ids.has(raw.id)) { P.push(f + ': id trùng'); continue; }
    const t = sanitizeTemplate(raw);
    if (!t) { P.push(f + ': mẫu hỏng'); continue; }
    ids.add(t.id); list.push(t);
  }
  return { list, problems: P };
}

// ---------------------------------------------------------------- kho: Mẫu của tôi + Thông tin lễ

const summary = (t, builtin) => ({ id: t.id, name: t.name, group: t.group, builtin, scenes: t.scenes.length, layers: t.scenes.reduce((n, s) => n + s.layers.length, 0) });

class Templates {
  /** @param store có get(k, d) / set(k, v); opts.dir = thư mục mẫu có sẵn (mặc định renderer/templates). */
  constructor(store, opts) {
    this.store = store;
    this.dir = (opts && opts.dir) || path.join(__dirname, '..', 'renderer', 'templates');
    this._builtin = null;
  }

  builtin() { if (!this._builtin) this._builtin = loadBuiltin(this.dir); return this._builtin; }
  reloadBuiltin() { this._builtin = null; return this.builtin(); }

  /** Mẫu của tôi: làm sạch từng cái, bỏ cái hỏng hoặc trùng id, cắt ở MAX_USER. Không tự ghi lại. */
  userList() {
    const raw = this.store.get(KEY_USER, []), out = [], ids = new Set();
    for (const o of Array.isArray(raw) ? raw : []) {
      if (out.length >= MAX_USER) break;
      if (!o || !USER_ID_OK.test(String(o.id || ''))) continue;
      const t = sanitizeTemplate(o);
      if (!t || ids.has(t.id)) continue;
      ids.add(t.id); out.push(t);
    }
    return out;
  }

  /** Cho giao diện: { builtin:[tóm tắt], user:[tóm tắt], max:{user, scenes, layers}, problems:[…] }. */
  list() {
    const b = this.builtin();
    return { builtin: b.list.map(t => summary(t, true)), user: this.userList().map(t => summary(t, false)), max: { user: MAX_USER, scenes: MAX_SCENES, layers: MAX_LAYERS }, problems: b.problems.slice() };
  }

  /** Mẫu đầy đủ theo id (có sẵn hoặc của tôi) kèm `builtin`; không có -> null. */
  get(id) {
    id = String(id == null ? '' : id);
    const b = this.builtin().list.find(t => t.id === id);
    if (b) return { ...JSON.parse(JSON.stringify(b)), builtin: true };
    const u = this.userList().find(t => t.id === id);
    return u ? { ...JSON.parse(JSON.stringify(u)), builtin: false } : null;
  }

  /**
   * Lưu vào Mẫu của tôi. Đã có đúng id của tôi -> ghi đè; id lạ hoặc id mẫu có sẵn (sửa rồi lưu) -> thành bản mới với id u_… mới.
   * Trả { template, reason }: null | 'INVALID' | 'FULL'.
   */
  userSave(raw) {
    const t = sanitizeTemplate(raw);
    if (!t) return { template: null, reason: 'INVALID' };
    const list = this.userList(), at = USER_ID_OK.test(t.id) ? list.findIndex(x => x.id === t.id) : -1;
    if (at >= 0) list[at] = t;
    else {
      if (list.length >= MAX_USER) return { template: null, reason: 'FULL' };
      const taken = new Set([...list.map(x => x.id), ...this.builtin().list.map(x => x.id)]);
      let id = newUserId(); while (taken.has(id)) id = newUserId();
      t.id = id; list.push(t);
    }
    this.store.set(KEY_USER, list);
    return { template: { ...JSON.parse(JSON.stringify(t)), builtin: false }, reason: null };
  }

  /** Xoá một mẫu của tôi. Mẫu có sẵn không xoá được. Trả { ok, reason }: null | 'NOT_FOUND'. */
  userRemove(id) {
    const list = this.userList(), at = list.findIndex(x => x.id === String(id));
    if (at < 0) return { ok: false, reason: 'NOT_FOUND' };
    list.splice(at, 1); this.store.set(KEY_USER, list);
    return { ok: true, reason: null };
  }

  /** Thông tin lễ đã lưu + phần tự tính: { event, fields, derived:{thu,ngayDL,amLich,canChi}|null }. */
  getEvent() {
    const event = sanitizeEvent(this.store.get(KEY_EVENT, {}));
    const d = event.ngay ? lunar.describeIso(event.ngay) : null;
    return { event, fields: eventFields(event), derived: d ? { thu: d.thu, ngayDL: d.ngayDL, amLich: d.amLich, canChi: d.canChi } : null };
  }
  /** Gộp `patch` vào thông tin lễ (chỉ nhận các ô đã biết, ô không có trong patch giữ nguyên), lưu, trả như getEvent(). */
  setEvent(patch) {
    const cur = sanitizeEvent(this.store.get(KEY_EVENT, {})), p = patch && typeof patch === 'object' ? patch : {}, next = { ...cur };
    for (const k of EVENT_KEYS) if (Object.prototype.hasOwnProperty.call(p, k)) next[k] = p[k];
    this.store.set(KEY_EVENT, sanitizeEvent(next));
    return this.getEvent();
  }
  clearEvent() { this.store.set(KEY_EVENT, sanitizeEvent({})); return this.getEvent(); }

  /** Mẫu `id` đã điền thông tin lễ hiện có (cái cửa sổ TV/Preview nhận). Không có mẫu -> null. */
  resolved(id) { const t = this.get(id); return t ? resolve(t, this.store.get(KEY_EVENT, {})) : null; }
  /** Mẫu đang soạn dở (chưa lưu) đã điền thông tin lễ hiện có: cho nút "Xem chữ đã điền" của trình soạn. Mẫu hỏng -> null. */
  resolveDraft(raw) { return resolve(raw, this.store.get(KEY_EVENT, {})); }
}

module.exports = {
  Templates, ANIMS, sanitizeAnim, sanitizeAmbient, sanitizeTemplate, sanitizeLayer, sanitizeBg, sanitizeEvent, eventFields, resolve, problems, loadBuiltin, placeholdersIn,
  PLACEHOLDERS, FONTS, isFont, DEFAULT_FONT, SHAPES, FITS, IMAGE_ID_OK, isImageId, BG_TYPES, PATTERNS, OVERLAYS, ALIGNS, PAINTS, EVENT_TEXT, EVENT_MULTI, EVENT_KEYS,
  MAX_USER, MAX_SCENES, MAX_LAYERS, MAX_NAME, MAX_LINE, MAX_LINES, SCENE_MS_MIN, SCENE_MS_MAX, KEY_USER, KEY_EVENT
};

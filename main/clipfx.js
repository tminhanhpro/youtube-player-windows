'use strict';
/**
 * U8.1 — Cài đặt nguồn của clip (LOGIC THUẦN, không cần Electron/DOM). Dùng chung: main/clips.js (lưu + chuẩn hoá),
 * main/mixer.js (mang bản "kết xuất" tới cửa sổ), test bằng node. Giao diện (hộp ⚙) làm ở U8.2–U8.5; phần vẽ ở renderer/clipfx-render.js.
 *
 * Trường mới của clip (TẤT CẢ tuỳ chọn; thiếu = như cũ, R2). Chỉ ghi vào dữ liệu khi KHÁC mặc định, nên clip cũ vẫn y hệt khi lưu lại:
 *   fit     'cover' (mặc định: lấp đầy, cắt mép thừa) | 'contain' (vừa khung, có viền đen) | 'stretch' (kéo giãn)
 *   vol     0..100 (mặc định 100) âm lượng riêng của ô, nhân với âm lượng chung
 *   tag     0..7 (mặc định 0 = không nhóm) — 7 màu nhóm
 *   onClick 'preview' (mặc định) | 'live' (Quick Play lên LED) | 'cut' — bấm vào ô thì làm gì
 *   color   { br, ct, sat, hue }  độ sáng 0..200 · tương phản 0..200 · bão hoà 0..200 (mặc định 100) · sắc độ −180..180 (mặc định 0)
 *   xf      { zoom, dx, dy, rot, cl, cr, ct, cb }  phóng to % 25..400 (100) · dời ngang/dọc % −100..100 (0) · xoay ° −180..180 (0) · cắt mép trái/phải/trên/dưới % 0..95 (0; trái+phải ≤ 95, trên+dưới ≤ 95)
 *   key     { on, type:'color', color:'#rrggbb', thresh 0..1 (0,18), soft 0..1 (0,12), spill 0..1 (0,5) }  tách phông (xử lý ở U8.5; ở đây chỉ lưu + chuẩn hoá)
 *
 * R4: giá trị lạ/hỏng -> ép về mặc định hoặc ép vào khoảng, KHÔNG ném lỗi.
 *
 *   normFit/normVol/normTag/normOnClick(v)     giá trị hợp lệ (hoặc mặc định)
 *   normColor(raw) / normXf(raw) / normKey(raw) đối tượng ĐẦY ĐỦ khoá, đã ép khoảng
 *   compact(clip)                               { fit?, vol?, tag?, onClick?, color?, xf?, key? } — chỉ phần khác mặc định (đưa vào clip lưu)
 *   css(clip)                                   { filter, transform, clipPath } chuỗi CSS ('' = không đổi)
 *   render(clip)                                bản "kết xuất" gửi cho cửa sổ: { fit?, vol?, filter?, transform?, clipPath?, key? } hoặc null nếu mọi thứ mặc định
 *   normRender(raw)                             kiểm lại bản kết xuất nhận từ nơi khác (chuỗi CSS phải theo đúng dạng an toàn) hoặc null
 *   same(a, b)                                  hai bản kết xuất giống nhau?
 */

const FITS = ['cover', 'contain', 'stretch'];
const ONCLICKS = ['preview', 'live', 'cut'];
const TAG_MAX = 7;
const DEFAULT_COLOR = Object.freeze({ br: 100, ct: 100, sat: 100, hue: 0 });
const DEFAULT_XF = Object.freeze({ zoom: 100, dx: 0, dy: 0, rot: 0, cl: 0, cr: 0, ct: 0, cb: 0 });
const DEFAULT_KEY = Object.freeze({ on: false, type: 'color', color: '#00ff00', thresh: 0.18, soft: 0.12, spill: 0.5 });
const RANGE = Object.freeze({
  br: [0, 200], ct: [0, 200], sat: [0, 200], hue: [-180, 180],
  zoom: [25, 400], dx: [-100, 100], dy: [-100, 100], rot: [-180, 180], cl: [0, 95], cr: [0, 95], ctop: [0, 95], cb: [0, 95],
  thresh: [0, 1], soft: [0, 1], spill: [0, 1], vol: [0, 100]
});
const CROP_SUM_MAX = 95;   // trái+phải và trên+dưới không được ≥ 100% (không còn gì để hiện)
const COLOR_OK = /^#[0-9a-fA-F]{6}$/;
/** Chuỗi CSS do mình sinh: chỉ là dãy hàm trong danh sách trắng (brightness, contrast, saturate, hue-rotate, translate, rotate, scale, inset), cách nhau một dấu cách,
 *  đối số chỉ gồm chữ thường, số, . , % - và dấu cách (không lồng ngoặc nên không thể chèn url(...)). Kiểm lại ở nơi nhận. renderer/clipfx-render.js giữ MỘT BẢN SAO y hệt (test so khớp). */
const SAFE_CSS = /^(?:(?:brightness|contrast|saturate|hue-rotate|translate|rotate|scale|inset)\([0-9a-z.,% \-]{0,60}\)(?: (?:brightness|contrast|saturate|hue-rotate|translate|rotate|scale|inset)\([0-9a-z.,% \-]{0,60}\))*)?$/;
const SAFE_CSS_MAX = 200;
const safeCss = s => typeof s === 'string' && s.length <= SAFE_CSS_MAX && SAFE_CSS.test(s);

const num = v => (typeof v === 'string' && v.trim() === '' ? NaN : Number(v));
/** Ép số về khoảng [lo,hi]; hỏng -> mặc định `d`. Làm tròn `dp` chữ số thập phân. */
function clampNum(v, lo, hi, d, dp) {
  const n = num(v);
  if (!Number.isFinite(n)) return d;
  const k = Math.pow(10, dp || 0);
  return Math.min(hi, Math.max(lo, Math.round(n * k) / k));
}

const normFit = v => (FITS.includes(v) ? v : 'cover');
const normVol = v => clampNum(v, 0, 100, 100, 0);
const normTag = v => { const n = num(v); return Number.isInteger(n) && n >= 0 && n <= TAG_MAX ? n : 0; };
const normOnClick = v => (ONCLICKS.includes(v) ? v : 'preview');
const obj = o => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});

function normColor(raw) {
  const o = obj(raw), d = DEFAULT_COLOR;
  return {
    br: clampNum(o.br, ...RANGE.br, d.br, 0), ct: clampNum(o.ct, ...RANGE.ct, d.ct, 0),
    sat: clampNum(o.sat, ...RANGE.sat, d.sat, 0), hue: clampNum(o.hue, ...RANGE.hue, d.hue, 0)
  };
}

function normXf(raw) {
  const o = obj(raw), d = DEFAULT_XF;
  const r = {
    zoom: clampNum(o.zoom, ...RANGE.zoom, d.zoom, 1), dx: clampNum(o.dx, ...RANGE.dx, d.dx, 1), dy: clampNum(o.dy, ...RANGE.dy, d.dy, 1),
    rot: clampNum(o.rot, ...RANGE.rot, d.rot, 1),
    cl: clampNum(o.cl, ...RANGE.cl, d.cl, 1), cr: clampNum(o.cr, ...RANGE.cr, d.cr, 1), ct: clampNum(o.ct, ...RANGE.ctop, d.ct, 1), cb: clampNum(o.cb, ...RANGE.cb, d.cb, 1)
  };
  // Tổng hai mép đối nhau không vượt ngưỡng: mép nào bị vượt thì mép thứ hai bị co lại (mép thứ nhất giữ nguyên, như người dùng kéo mép đó trước)
  if (r.cl + r.cr > CROP_SUM_MAX) r.cr = Math.round((CROP_SUM_MAX - r.cl) * 10) / 10;
  if (r.ct + r.cb > CROP_SUM_MAX) r.cb = Math.round((CROP_SUM_MAX - r.ct) * 10) / 10;
  return r;
}

function normKey(raw) {
  const o = obj(raw), d = DEFAULT_KEY;
  return {
    on: o.on === true, type: 'color',
    color: COLOR_OK.test(String(o.color == null ? '' : o.color)) ? String(o.color).toLowerCase() : d.color,
    thresh: clampNum(o.thresh, ...RANGE.thresh, d.thresh, 2), soft: clampNum(o.soft, ...RANGE.soft, d.soft, 2), spill: clampNum(o.spill, ...RANGE.spill, d.spill, 2)
  };
}

const sameObj = (a, b) => Object.keys(b).every(k => a[k] === b[k]);
const isDefColor = c => sameObj(c, DEFAULT_COLOR);
const isDefXf = x => sameObj(x, DEFAULT_XF);
const isDefKey = k => sameObj(k, DEFAULT_KEY);

/**
 * Phần cài đặt nguồn của một clip (đối tượng bất kỳ có thể mang các khoá trên) ở dạng GỌN: chỉ khoá khác mặc định.
 * Trả về {} nếu mọi thứ mặc định (clip cũ). Thứ tự khoá cố định (để so sánh/ghi ổn định).
 */
function compact(clip) {
  const c = obj(clip), out = {};
  const fit = normFit(c.fit); if (fit !== 'cover') out.fit = fit;
  const vol = normVol(c.vol === undefined ? 100 : c.vol); if (vol !== 100) out.vol = vol;
  const tag = normTag(c.tag); if (tag !== 0) out.tag = tag;
  const oc = normOnClick(c.onClick); if (oc !== 'preview') out.onClick = oc;
  const color = normColor(c.color); if (!isDefColor(color)) out.color = color;
  const xf = normXf(c.xf); if (!isDefXf(xf)) out.xf = xf;
  const key = normKey(c.key); if (!isDefKey(key)) out.key = key;   // giữ cả khi tắt (người dùng đã chỉnh màu/ngưỡng, bật lại không mất)
  return out;
}

const f = n => String(Math.round(n * 100) / 100);

/** Chuỗi CSS `filter`, `transform`, `clip-path` của clip ('' = không đổi gì). Không có hiệu ứng nào = '' (không thêm khoảng trắng thừa). */
function css(clip) {
  const c = obj(clip), col = normColor(c.color), x = normXf(c.xf);
  const fl = [];
  if (col.br !== 100) fl.push('brightness(' + f(col.br / 100) + ')');
  if (col.ct !== 100) fl.push('contrast(' + f(col.ct / 100) + ')');
  if (col.sat !== 100) fl.push('saturate(' + f(col.sat / 100) + ')');
  if (col.hue !== 0) fl.push('hue-rotate(' + f(col.hue) + 'deg)');
  const tf = [];
  if (x.dx !== 0 || x.dy !== 0) tf.push('translate(' + f(x.dx) + '%, ' + f(x.dy) + '%)');
  if (x.rot !== 0) tf.push('rotate(' + f(x.rot) + 'deg)');
  if (x.zoom !== 100) tf.push('scale(' + f(x.zoom / 100) + ')');
  const crop = x.cl || x.cr || x.ct || x.cb;
  return {
    filter: fl.join(' '),
    transform: tf.join(' '),
    clipPath: crop ? 'inset(' + f(x.ct) + '% ' + f(x.cr) + '% ' + f(x.cb) + '% ' + f(x.cl) + '%)' : ''
  };
}

/**
 * Bản "kết xuất" cho cửa sổ vẽ: chỉ khoá có giá trị. `fit` ('cover' mặc định) và `vol` (100) chỉ có khi khác mặc định; `key` chỉ có khi ĐANG BẬT.
 * Mọi thứ mặc định -> null (cửa sổ vẽ y như trước).
 */
function render(clip) {
  const c = compact(clip), s = css(c), out = {};
  if (c.fit) out.fit = c.fit;
  if (c.vol !== undefined) out.vol = c.vol;
  if (s.filter) out.filter = s.filter;
  if (s.transform) out.transform = s.transform;
  if (s.clipPath) out.clipPath = s.clipPath;
  if (c.key && c.key.on) out.key = { ...c.key };
  return Object.keys(out).length ? out : null;
}

/** Kiểm lại bản kết xuất nhận từ nơi khác (không tin chuỗi CSS): chuỗi phải khớp dạng an toàn; hỏng/rỗng -> null. */
function normRender(raw) {
  const o = obj(raw), out = {};
  if (FITS.includes(o.fit) && o.fit !== 'cover') out.fit = o.fit;
  if (o.vol !== undefined) { const v = normVol(o.vol); if (v !== 100) out.vol = v; }
  for (const k of ['filter', 'transform', 'clipPath']) { if (o[k] && safeCss(o[k])) out[k] = o[k]; }
  if (o.key && typeof o.key === 'object' && o.key.on === true) out.key = normKey(o.key);
  return Object.keys(out).length ? out : null;
}

function same(a, b) {
  if (!a || !b) return !a && !b;
  return JSON.stringify(a) === JSON.stringify(b);
}

module.exports = {
  FITS, ONCLICKS, TAG_MAX, DEFAULT_COLOR, DEFAULT_XF, DEFAULT_KEY, RANGE, CROP_SUM_MAX,
  normFit, normVol, normTag, normOnClick, normColor, normXf, normKey, compact, css, render, normRender, same, SAFE_CSS, safeCss
};

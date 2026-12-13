'use strict';
/**
 * U10.3 — TRIM clip (LOGIC THUẦN, không cần Electron/DOM). Dùng chung: main/clips.js (lưu + chuẩn hoá), main/mixer.js (mang bản trim tới cửa sổ vẽ),
 * renderer/cliptrim-play.js (bản sao chạy trong cửa sổ, test so khớp), main/autorun.js (tính "chạy hết" theo điểm ra), test bằng node.
 *
 * Trường mới của clip VIDEO (loại `local`), TUỲ CHỌN, chỉ ghi khi khác mặc định (R2): trim { in?, out? } — đơn vị GIÂY.
 *   in   điểm vào  ≥ 0   (mặc định 0 = từ đầu clip)
 *   out  điểm ra   > in  (mặc định 0 = tới hết clip)
 * Phát: bắt đầu tại `in`; tới `out` thì lặp lại về `in` (clip đang lặp) hoặc coi là «đã hết» (clip chạy một lần → Tự chạy sang mục kế).
 *
 * R4: giá trị lạ/hỏng → ép về mặc định / ép vào khoảng, KHÔNG ném lỗi. Điểm ra gần sát điểm vào (< MIN_LEN) được đẩy ra xa MIN_LEN giây.
 *
 *   normTrim(raw, duration?)   { in, out } đầy đủ khoá, đã ép (có `duration` thì ép theo thời lượng thật: vào ≤ dur − MIN_LEN; ra ≥ dur coi như 0 = tới hết)
 *   compact(clip)              { trim? } — chỉ khoá khác mặc định, chỉ cho clip `local` (đưa vào clip lưu)
 *   render(clip)               { in?, out? } hoặc null — bản gửi cho cửa sổ (chỉ clip video có trim thật)
 *   normRender(raw)            kiểm lại bản nhận từ nơi khác hoặc null
 *   same(a, b)                 hai bản trim giống nhau?
 *   range(trim, duration)      { start, end } giây thật (end = duration khi không có điểm ra)
 *   length(trim, duration)     số giây phát một vòng (null nếu chưa biết thời lượng mà cũng chưa có điểm ra)
 *   step(t, trim, duration)    'play' | 'wrap' (t ≥ điểm ra) — dùng bộ phát
 *   parseTime(s) / fmtTime(sec) ô giờ giao diện: «1:23.5», «83.5», «1:02:03» ⇄ giây
 */

const MIN_LEN = 0.1;          // một vòng phát ngắn nhất (giây)
const MAX_SEC = 36000;        // 10 giờ — trần cho điểm vào/ra (giá trị phi lý bị ép)
const obj = o => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
const num = v => (typeof v === 'string' && v.trim() === '' ? NaN : (typeof v === 'number' || typeof v === 'string' ? Number(v) : NaN));
const r3 = n => Math.round(n * 1000) / 1000;
const dur = d => (typeof d === 'number' && Number.isFinite(d) && d > 0 ? d : 0);

/** Điểm vào/ra đầy đủ khoá (ra = 0 nghĩa là tới hết). */
function normTrim(raw, duration) {
  const o = obj(raw), D = dur(duration);
  let tin = num(o.in), tout = num(o.out);
  tin = Number.isFinite(tin) ? Math.min(MAX_SEC, Math.max(0, tin)) : 0;
  tout = Number.isFinite(tout) && tout > 0 ? Math.min(MAX_SEC, tout) : 0;
  if (D) {
    if (tin > D - MIN_LEN) tin = Math.max(0, D - MIN_LEN);
    if (tout >= D) tout = 0;                        // ra sau cuối clip = tới hết
  }
  if (tout > 0 && tout < tin + MIN_LEN) tout = tin + MIN_LEN;
  if (D && tout >= D) tout = 0;                      // sau khi đẩy ra xa mà chạm cuối clip = tới hết
  return { in: r3(tin), out: r3(tout) };
}

/** `trim` để ghi vào clip lưu: chỉ khoá khác 0; không có gì → {}. Chỉ clip `local`. */
function compact(clip) {
  if (!clip || typeof clip !== 'object' || clip.type !== 'local') return {};
  const t = normTrim(clip.trim), r = {};
  if (t.in > 0) r.in = t.in;
  if (t.out > 0) r.out = t.out;
  return r.in !== undefined || r.out !== undefined ? { trim: r } : {};
}

/** Bản gửi cho cửa sổ vẽ: { in?, out? } hoặc null nếu không cắt. Clip phải là video (`local` ở lưới, hoặc `kind:'video'` ở bàn LED). */
function render(clip) {
  if (!clip || typeof clip !== 'object') return null;
  const isVideo = clip.type === 'local' || clip.kind === 'video';
  if (!isVideo) return null;
  const c = compact({ type: 'local', trim: clip.trim });
  return c.trim ? { ...c.trim } : null;
}

/** Kiểm lại bản trim nhận từ nơi khác (IPC): đúng dạng { in?, out? } số hợp lệ, hoặc null. */
function normRender(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  return render({ type: 'local', trim: raw });
}

function same(a, b) {
  const x = normTrim(a), y = normTrim(b);
  return x.in === y.in && x.out === y.out;
}

/** Khoảng phát thật theo thời lượng: { start, end }. Chưa biết thời lượng (0) thì end = điểm ra (0 nếu không có). */
function range(trim, duration) {
  const D = dur(duration), t = normTrim(trim, D);
  return { start: t.in, end: t.out > 0 ? t.out : D };
}

/** Số giây của một vòng phát; chưa biết thời lượng và không có điểm ra → null. */
function length(trim, duration) {
  const r = range(trim, duration);
  return r.end > r.start ? r3(r.end - r.start) : null;
}

/** Bộ phát hỏi mỗi nhịp: 'wrap' khi đã tới/vượt điểm ra (điểm ra = 0 thì không bao giờ 'wrap' — hết clip do trình duyệt báo `ended`). */
function step(t, trim, duration) {
  const D = dur(duration), tr = normTrim(trim, D);
  const cur = Number.isFinite(t) ? t : 0;
  return tr.out > 0 && cur >= tr.out - 0.02 ? 'wrap' : 'play';
}

/** «1:23.5» / «83.5» / «1:02:03» → giây (làm tròn 0,001); trống hoặc sai dạng → null. */
function parseTime(s) {
  if (typeof s === 'number') return Number.isFinite(s) && s >= 0 ? r3(Math.min(MAX_SEC, s)) : null;
  if (typeof s !== 'string') return null;
  const t = s.trim().replace(',', '.');
  if (!/^\d+(?::\d{1,2}){0,2}(?:\.\d+)?$/.test(t)) return null;
  const parts = t.split(':').map(Number);
  let sec = 0;
  for (const p of parts) sec = sec * 60 + p;
  return Number.isFinite(sec) ? r3(Math.min(MAX_SEC, sec)) : null;
}

/** giây → «m:ss.s» (có giờ thì «h:mm:ss.s»). */
function fmtTime(sec) {
  const n = Number.isFinite(sec) && sec > 0 ? sec : 0;
  const tenths = Math.round(n * 10), s10 = tenths % 600, m = Math.floor(tenths / 600);
  const ss = Math.floor(s10 / 10), d = s10 % 10;
  const base = (m >= 60 ? Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') : String(m)) + ':' + String(ss).padStart(2, '0') + '.' + d;
  return base;
}

module.exports = { MIN_LEN, MAX_SEC, normTrim, compact, render, normRender, same, range, length, step, parseTime, fmtTime };

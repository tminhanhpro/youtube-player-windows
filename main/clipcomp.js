'use strict';
/**
 * U10.4 — VIDEO PHÁT KÈM (LOGIC THUẦN, không cần Electron/DOM). Dùng chung: main/clips.js (lưu + chuẩn hoá + chống vòng lặp),
 * main/kmix.js / kmixclock.js (U10.4b: bấm clip A thì chạy thêm clip B trên lớp khác), giao diện (U10.4c), test bằng node.
 *
 * Trường mới của clip, TUỲ CHỌN, chỉ ghi khi có ít nhất một mục (R2 — clip cũ không có khoá này):
 *   companions: [ { layer, clipId } ]   (≤ 4 mục)
 *     layer   số thứ tự lớp SMIX 0…7 (0 = lớp đầu, nằm dưới cùng) — lớp mà clip kèm sẽ chạy trên đó
 *     clipId  id clip trong lưới Bàn LED (cùng kiểu id với ô SMIX)
 *   Mỗi LỚP chỉ có MỘT clip kèm (hai clip kèm cùng lớp thì giữ cái đầu: một lớp không chạy hai clip một lúc).
 *
 * Vòng lặp (A kèm B, B kèm A — hoặc dài hơn: A→B→C→A, hoặc A kèm chính A): KHÔNG BAO GIỜ được lưu.
 *   · khi sửa: mục nào khép kín vòng thì bị bỏ khỏi bản lưu và báo lại (wouldLoop / heal)
 *   · khi đọc dữ liệu lạ/sửa tay: heal() cắt đúng các mục khép vòng (mục đứng sau, theo thứ tự clip trong lưới)
 *   · khi chạy: expand() có tập «đã đi qua» nên dù dữ liệu còn vòng cũng không bao giờ chạy vô hạn (R4)
 *
 *   normList(raw)                      [{layer, clipId}] hợp lệ (≤ 4, mỗi lớp một mục, bỏ mục hỏng) — luôn là mảng
 *   compact(clip)                      { companions? } — chỉ khi có mục (đưa vào clip lưu)
 *   same(a, b)                         hai danh sách giống nhau?
 *   reaches(listOf, fromId, toId)      từ `fromId` đi theo các clip kèm có tới `toId` không? (listOf(id) -> mảng; có tập đã đi qua nên chịu được vòng)
 *   wouldLoop(listOf, aId, bId)        thêm «A kèm B» có tạo vòng không? (A = B cũng là vòng)
 *   heal(clips)                        clips = [{id, companions?}] theo thứ tự lưới -> Map id -> danh sách sạch (bỏ clip kèm không còn, tự kèm chính mình, khép vòng)
 *   expand(startId, startLayer, listOf, opts)  kế hoạch chạy khi bấm clip `startId` trên lớp `startLayer`:
 *                                      { plays:[{layer, clipId, from}], skipped:[{layer, clipId, from, why}] }
 *                                      why: 'SAMELAYER' (trùng lớp của clip vừa bấm) | 'LAYERTAKEN' (lớp đã có clip kèm khác) | 'LOOP' (clip đã nằm trong chuỗi) | 'MAX' (quá trần)
 */

const MAX = 4;             // số clip kèm tối đa của một clip
const MAX_LAYER = 8;       // lớp SMIX 0…7
const MAX_PLAYS = MAX_LAYER - 1;   // một lần bấm chạy thêm tối đa 7 clip (mọi lớp trừ lớp vừa bấm)
const CLIP_ID_OK = /^k[A-Za-z0-9_-]{4,14}$/;   // cùng kiểu id với main/clips.js

const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);

/** Số lớp hợp lệ hoặc -1 (số nguyên 0…7; chuỗi số cũng nhận; ngoài khoảng bị BỎ chứ không kẹp — kẹp sẽ chạy nhầm sang lớp khác). */
function layerOf(v) {
  const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);
  return Number.isInteger(n) && n >= 0 && n < MAX_LAYER ? n : -1;
}

/** Danh sách clip kèm hợp lệ. Không phải mảng / hỏng hết -> []. */
function normList(raw) {
  const out = [], layers = new Set();
  if (!Array.isArray(raw)) return out;
  for (const c of raw) {
    if (out.length >= MAX) break;
    if (!isObj(c)) continue;
    const L = layerOf(c.layer), id = typeof c.clipId === 'string' ? c.clipId : '';
    if (L < 0 || !CLIP_ID_OK.test(id) || layers.has(L)) continue;
    layers.add(L); out.push({ layer: L, clipId: id });
  }
  return out;
}

/** `companions` để ghi vào clip lưu: chỉ khi có mục. */
function compact(clip) {
  if (!isObj(clip)) return {};
  const l = normList(clip.companions);
  return l.length ? { companions: l } : {};
}

function same(a, b) {
  const x = normList(a), y = normList(b);
  return x.length === y.length && x.every((c, i) => c.layer === y[i].layer && c.clipId === y[i].clipId);
}

/** Từ `fromId` đi theo các clip kèm có tới `toId` không (fromId = toId thì tính là có). Chịu được vòng nhờ tập đã đi qua. */
function reaches(listOf, fromId, toId) {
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

/** Thêm «A kèm B» có tạo vòng không: A kèm chính A, hoặc từ B đã đi tới được A. */
function wouldLoop(listOf, aId, bId) {
  return aId === bId || reaches(listOf, bId, aId);
}

/**
 * Dọn toàn bộ clip kèm của lưới. `clips` theo THỨ TỰ lưới (tab rồi ô). Bỏ: clip kèm không còn trong lưới, tự kèm chính mình, mục khép vòng.
 * Các cạnh được nhận dần theo thứ tự nên kết quả không phụ thuộc vào ngẫu nhiên. Trả Map id -> danh sách sạch (clip không còn mục nào thì không có trong Map).
 */
function heal(clips) {
  const list = Array.isArray(clips) ? clips.filter(c => isObj(c) && typeof c.id === 'string') : [];
  const ids = new Set(list.map(c => c.id)), acc = new Map();
  const listOf = id => acc.get(id) || [];
  for (const c of list) {
    const keep = [];
    for (const m of normList(c.companions)) {
      if (!ids.has(m.clipId) || wouldLoop(listOf, c.id, m.clipId)) continue;
      keep.push(m);
      acc.set(c.id, keep.slice());   // nhận cạnh ngay để cạnh sau trong cùng clip cũng được kiểm với cạnh trước
    }
  }
  return acc;
}

/**
 * Kế hoạch chạy khi bấm clip `startId` đặt ở lớp `startLayer` (0…7): đi theo clip kèm, kể cả kèm của clip kèm (theo chiều rộng).
 * Mỗi clip chỉ chạy một lần (có vòng thì bỏ mục khép vòng, báo 'LOOP'); mỗi lớp chỉ một clip (mục tới sau bị 'LAYERTAKEN'); lớp của clip vừa bấm không bị ghi đè ('SAMELAYER').
 * Hàm KHÔNG đổi dữ liệu và KHÔNG tự phát gì.
 */
function expand(startId, startLayer, listOf, opts) {
  const cap = opts && Number.isInteger(opts.max) && opts.max > 0 ? Math.min(opts.max, MAX_PLAYS) : MAX_PLAYS;
  const plays = [], skipped = [], seen = new Set([startId]), taken = new Set();
  const start = layerOf(startLayer);
  if (typeof listOf !== 'function') return { plays, skipped };
  const queue = [startId];
  while (queue.length) {
    const from = queue.shift();
    let l; try { l = listOf(from); } catch (e) { l = null; }
    for (const m of normList(l)) {
      const row = { layer: m.layer, clipId: m.clipId, from };
      if (start >= 0 && m.layer === start) { skipped.push({ ...row, why: 'SAMELAYER' }); continue; }
      if (seen.has(m.clipId)) { skipped.push({ ...row, why: 'LOOP' }); continue; }
      if (taken.has(m.layer)) { skipped.push({ ...row, why: 'LAYERTAKEN' }); continue; }
      if (plays.length >= cap) { skipped.push({ ...row, why: 'MAX' }); continue; }
      seen.add(m.clipId); taken.add(m.layer); plays.push(row); queue.push(m.clipId);
    }
  }
  return { plays, skipped };
}

module.exports = { MAX, MAX_LAYER, MAX_PLAYS, normList, compact, same, reaches, wouldLoop, heal, expand };

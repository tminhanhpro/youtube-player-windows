'use strict';
const { clean, ID_RE } = require('./util');

// Thể loại gợi ý (GĐ12.6): nằm chung menu "Danh Mục", không có khu riêng. Người dùng mới có sẵn; người dùng cũ (đã có cats2) KHÔNG bị ghi đè,
// muốn có thì bấm "Thêm thể loại gợi ý" (chỉ nối thêm cái còn thiếu vào cuối danh sách).
const SUGGESTED_CATS = [
  { name: 'Bolero', q: 'nhạc bolero', custom: false },
  { name: 'Nhạc Trịnh', q: 'nhạc trịnh công sơn', custom: false },
  { name: 'Nhạc Trẻ', q: 'nhạc trẻ hay nhất', custom: false },
  { name: 'Cưới Hỏi', q: 'nhạc đám cưới', custom: false },
  { name: 'Thiếu Nhi', q: 'nhạc thiếu nhi', custom: false },
  { name: 'Nhạc Xuân', q: 'nhạc xuân tết', custom: false },
  { name: 'Quê Hương', q: 'nhạc quê hương', custom: false },
  { name: 'Cách Mạng', q: 'nhạc cách mạng', custom: false },
  // 8 nút gợi ý nhanh (GĐ12.10) nằm chung menu này, không thêm nút lên thanh trên. "Bolero" đã có ở trên nên không lặp lại.
  // Câu tìm tự đặt. Trường `kar` (GĐ12.9): chỉ "Nền LED" ép TẮT Karaoke (nền động không cần chữ karaoke); các mục khác giữ nguyên trạng thái hiện tại.
  { name: 'Hot', q: 'nhạc trẻ hot nhất', custom: false },
  { name: 'TikTok', q: 'nhạc tiktok hot', custom: false },
  { name: 'AI', q: 'nhạc AI cover', custom: false },
  { name: 'DJ', q: 'nhạc DJ remix', custom: false },
  { name: 'Chill', q: 'nhạc chill', custom: false },
  { name: 'Instrumental', q: 'nhạc không lời', custom: false },
  { name: 'Nền LED', q: 'visual led background màn hình led', custom: false, kar: 'off' }
];

const DEFAULT_CATS = [
  { name: 'Acoustic & Hòa Tấu', q: 'nhạc acoustic hòa tấu', custom: false },
  { name: 'Saxophone Jazz', q: 'saxophone jazz thư giãn', custom: false },
  { name: 'Chill & Lofi Beats', q: 'chill lofi beats', custom: false },
  { name: 'Nhạc Trẻ & EDM', q: 'nhạc trẻ edm remix', custom: false },
  { name: 'Trữ Tình Quê Hương', q: 'nhạc trữ tình quê hương', custom: false },
  ...SUGGESTED_CATS
];

const MAX_CATS = 60;   // trần số thể loại (cùng trần với /api/cats/add)

// Trường tuỳ chọn `kar` của thể loại (GĐ12.9): 'on' = chọn thể loại này thì ép BẬT Karaoke, 'off' = ép TẮT (vd. nền LED không thêm chữ "karaoke"),
// không có = giữ nguyên trạng thái Karaoke hiện tại. Mọi giá trị khác bị bỏ (dữ liệu cũ không có trường này vẫn đọc y như trước).
const normKar = v => (v === 'on' || v === 'off') ? v : undefined;

const Cats = {
  defaults() { return DEFAULT_CATS.map(c => ({ ...c })); },
  suggested() { return SUGGESTED_CATS.map(c => ({ ...c })); },
  load(store) {
    const raw = store.get('cats2', null);
    if (Array.isArray(raw)) {
      return raw.filter(o => o && o.name && o.q).map(o => {
        const c = { name: String(o.name), q: String(o.q), custom: o.custom !== false }, kar = normKar(o.kar);
        if (kar) c.kar = kar;
        return c;
      });
    }
    return Cats.defaults();
  },
  save(store, list) { store.set('cats2', list); },
  toJson(list) { return list.map((c, i) => { const o = { index: i, name: c.name, q: c.q, custom: c.custom }, kar = normKar(c.kar); if (kar) o.kar = kar; return o; }); },
  normKar,
  /** UX.11d — đổi TÊN thể loại ở vị trí idx. Thuần: không sửa mảng truyền vào. `oldName` để chắc đúng mục (danh sách có thể đã đổi từ nơi khác).
   *  Tên mới: gọn khoảng trắng, 1–40 ký tự, không trùng tên mục khác (không phân biệt hoa thường). Giữ nguyên `custom` và `kar`.
   *  Câu tìm `q`: nếu trước đó câu tìm CHÍNH LÀ tên (thể loại tự tạo — «tên cũng là từ khoá tìm») thì đổi theo tên mới; còn lại giữ nguyên.
   *  Trả { ok, changed, reason, list }. reason: 'range' | 'stale' | 'empty' | 'dup' | undefined. Đầu vào rác không ném lỗi (R4). */
  rename(list, idx, oldName, newName) {
    const src = Array.isArray(list) ? list : [];
    const out = src.map(c => ({ ...c })), i = (typeof idx === 'number' || (typeof idx === 'string' && idx.trim() !== '')) ? Number(idx) : NaN;   // null/undefined/'' KHÔNG được ép thành 0
    const fail = reason => ({ ok: false, changed: false, reason, list: out });
    if (!Number.isInteger(i) || i < 0 || i >= out.length) return fail('range');
    if (oldName != null && out[i].name !== oldName) return fail('stale');
    const n = String(newName == null ? '' : newName).replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!n) return fail('empty');
    if (n === out[i].name) return { ok: true, changed: false, list: out };
    if (out.some((c, j) => j !== i && c.name.toLowerCase() === n.toLowerCase())) return fail('dup');
    const synced = out[i].q === out[i].name;
    out[i].name = n; if (synced) out[i].q = n;
    return { ok: true, changed: true, list: out };
  },
  /** Nối các thể loại gợi ý còn thiếu vào CUỐI danh sách (không đổi/xoá/đảo cái đã có). Thiếu = chưa có tên trùng (không phân biệt hoa thường) và chưa có câu tìm trùng.
   *  Dừng khi đủ MAX_CATS. Trả về { list: danh sách mới, added: số mục đã thêm }. Không sửa mảng truyền vào. */
  withSuggested(list, extra) {
    const out = list.map(c => ({ ...c }));
    const names = new Set(out.map(c => c.name.toLowerCase())), qs = new Set(out.map(c => c.q.toLowerCase()));
    let added = 0;
    for (const c of (extra || SUGGESTED_CATS)) {
      if (out.length >= MAX_CATS) break;
      if (names.has(c.name.toLowerCase()) || qs.has(c.q.toLowerCase())) continue;
      out.push({ ...c }); names.add(c.name.toLowerCase()); qs.add(c.q.toLowerCase()); added++;
    }
    return { list: out, added };
  }
};

const Favs = {
  MAX: 300,
  load(store) {
    const raw = store.get('favs', []);
    const out = [];
    if (Array.isArray(raw)) {
      for (const o of raw) {
        if (o && o.videoId && !out.some(x => x.videoId === o.videoId)) {
          out.push({ videoId: o.videoId, title: o.title || '', channel: o.channel || '', durationSec: o.durationSec | 0 });
        }
      }
    }
    return out;
  },
  save(store, list) { store.set('favs', list.slice(0, Favs.MAX)); }
};

module.exports = { Cats, Favs, clean, ID_RE };

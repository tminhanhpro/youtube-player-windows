'use strict';
// 12.5 — Karaoke bật: bản có "karaoke/lyrics/beat" trong tiêu đề lên trước; chỉ đổi thứ tự. Không cần mạng thật.
const assert = require('assert');
const S = require('../main/search');
const { karaokeFirst } = S;

const id = n => 'v' + String(n).padStart(10, '0');
const H = (n, title) => ({ videoId: id(n), title, channel: 'K', durationSec: 200 });

// 1) hàm thuần: ưu tiên bản có lời/beat, giữ thứ tự từng nhóm, không bỏ/thêm/sửa
const list = [
  H(1, 'Em Của Ngày Hôm Qua (Official MV)'), H(2, 'EM CỦA NGÀY HÔM QUA | KARAOKE Tone Nam'), H(3, 'The Beatles - Let It Be'),
  H(4, 'Sóng Gió Lyrics Video'), H(5, 'Beat chuẩn Đường Tình Đôi Ngã'), H(6, 'Phim hay karaokes'), H(7, 'Liên khúc nhạc vàng'), H(8, 'karaoke_tình ca')
];
const frozen = JSON.stringify(list);
const out = karaokeFirst(list);
assert.deepStrictEqual(out.map(h => h.videoId), [id(2), id(4), id(5), id(8), id(1), id(3), id(6), id(7)], 'có lời/beat lên trước; "Beatles", "karaokes" không tính; thứ tự trong nhóm giữ nguyên');
assert.strictEqual(JSON.stringify(list), frozen, 'không sửa mảng gốc');
assert.strictEqual(out.length, list.length); assert.deepStrictEqual([...out].sort((a, b) => a.videoId < b.videoId ? -1 : 1), [...list].sort((a, b) => a.videoId < b.videoId ? -1 : 1), 'đúng các kết quả cũ, không bỏ/thêm');
assert.ok(out.every(h => list.includes(h)), 'cùng đối tượng, không sao chép/sửa');
// biên: rỗng, không bản nào có lời, tất cả có lời, tiêu đề thiếu
assert.deepStrictEqual(karaokeFirst([]), []);
assert.deepStrictEqual(karaokeFirst([H(1, 'a'), H(2, 'b')]).map(h => h.videoId), [id(1), id(2)]);
assert.deepStrictEqual(karaokeFirst([H(1, 'KARAOKE a'), H(2, 'beat b')]).map(h => h.videoId), [id(1), id(2)]);
assert.doesNotThrow(() => karaokeFirst([{ videoId: id(1) }, { videoId: id(2), title: null }]));

// 2) trong search(): bật karaoke thì sắp theo từng trang, tắt thì giữ nguyên thứ tự YouTube; số kết quả không đổi
const items = [H(1, 'Bài A MV'), H(2, 'Bài B karaoke'), H(3, 'Bài C'), H(4, 'Bài D lyrics'), H(5, 'Bài E'), H(6, 'Bài F beat'), H(7, 'Bài G'), H(8, 'Bài H'),
  H(9, 'Bài I'), H(10, 'Bài J'), H(11, 'Bài K'), H(12, 'Bài L'), H(13, 'Bài M KARAOKE')];
const vr = h => ({ videoRenderer: { videoId: h.videoId, title: { runs: [{ text: h.title }] }, ownerText: { runs: [{ text: 'K' }] }, lengthText: { simpleText: '3:30' } } });
const page2 = [H(21, 'Trang hai X'), H(22, 'Trang hai Y Karaoke'), H(23, 'Trang hai Z'), H(24, 'Trang hai W'), H(25, 'T5'), H(26, 'T6'), H(27, 'T7'), H(28, 'T8'), H(29, 'T9'), H(30, 'T10'), H(31, 'T11'), H(32, 'T12')];
global.fetch = async (url, o) => {
  const b = JSON.parse(o.body);
  if (b.query) return { ok: true, json: async () => ({ x: items.map(vr).concat({ continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token: 'K' } } } }) }) };
  return { ok: true, json: async () => ({ x: page2.map(vr) }) };
};
(async () => {
  const on = await S.search('tình ca', 0, true, []);
  const off = await S.search('tình ca', 0, false, []);   // phiên khác (không có chữ karaoke trong câu) nhưng cùng dữ liệu giả
  assert.deepStrictEqual(off.hits.map(h => h.videoId), items.map(h => h.videoId), 'tắt Karaoke: giữ nguyên thứ tự YouTube');
  assert.strictEqual(on.hits.length, off.hits.length, 'bật Karaoke: số kết quả không đổi');
  assert.deepStrictEqual(on.hits.slice(0, 4).map(h => h.videoId), [id(2), id(4), id(6), id(13)], 'bật Karaoke: bản có lời/beat lên đầu, giữ thứ tự gốc');
  assert.deepStrictEqual(on.hits.slice(4).map(h => h.videoId), items.filter(h => ![2, 4, 6, 13].includes(Number(h.videoId.slice(1)))).map(h => h.videoId), 'phần còn lại giữ thứ tự gốc');
  // trang 2 sắp riêng, không lẫn trang 1
  const p2 = await S.search('tình ca', 1, true, []);
  assert.strictEqual(p2.hits[0].videoId, id(22), 'trang 2: bản karaoke lên đầu trang 2');
  assert.strictEqual(p2.hits.length, page2.length);
  assert.ok(!p2.hits.some(h => on.hits.some(x => x.videoId === h.videoId)), 'trang 2 không lặp trang 1');
  // lấy lại trang 1 từ cache: kết quả y như lần đầu (sắp xếp không làm hỏng trang đã cache)
  const again = await S.search('tình ca', 0, true, []);
  assert.deepStrictEqual(again.hits.map(h => h.videoId), on.hits.map(h => h.videoId));
  console.log('12.5 sắp xếp ưu tiên bản có lời (chỉ đổi thứ tự, theo từng trang, tắt Karaoke thì giữ nguyên): đạt');
})().catch(e => { console.error(e); process.exit(1); });

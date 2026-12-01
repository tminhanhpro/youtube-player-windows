'use strict';
// 12.1 — ghép câu tìm: câu người dùng + từ khoá chip + "karaoke". Không cần mạng.
const assert = require('assert');
const S = require('../main/search');
const { buildQuery, normFilters, FILTER_CHIPS, MAX_FILTERS } = S;

// bảng chip cố định (đúng UPDATE.md)
assert.deepStrictEqual(FILTER_CHIPS.map(c => [c.id, c.kw]), [
  ['tone_nam', 'tone nam'], ['tone_nu', 'tone nữ'], ['song_ca', 'song ca'], ['beat', 'beat chuẩn'], ['live', 'nhạc sống'], ['remix', 'remix']]);
assert.strictEqual(MAX_FILTERS, 3);

// 1) không chip: y hệt hành vi cũ (trước GĐ12)
const oldRule = (q, k) => { q = String(q).trim(); const l = q.toLowerCase(); if (k && !l.includes('karaoke') && !l.includes('beat')) q += ' karaoke'; return q.trim(); };
for (const q of ['em của ngày hôm qua', '  Sơn Tùng  ', 'karaoke tình ca', 'beat nhạc vàng', 'KARAOKE Đan Trường', ''])
  for (const k of [false, true])
    for (const f of [undefined, null, [], 'x', 5, {}, ['khong_co']])
      assert.strictEqual(buildQuery(q, k, f), oldRule(q, k), `không chip phải như cũ: "${q}" k=${k} f=${JSON.stringify(f)}`);

// 2) từng chip một, karaoke tắt / bật
for (const c of FILTER_CHIPS) {
  assert.strictEqual(buildQuery('đường tình đôi ngã', false, [c.id]), 'đường tình đôi ngã ' + c.kw);
  assert.strictEqual(buildQuery('đường tình đôi ngã', true, [c.id]), 'đường tình đôi ngã ' + c.kw + ' karaoke');
}

// 3) đủ tổ hợp 1..3 chip: thứ tự từ khoá theo bảng, không phụ thuộc thứ tự bấm
const ids = FILTER_CHIPS.map(c => c.id);
const subsets = [];
for (let m = 1; m < (1 << ids.length); m++) { const s = ids.filter((_, i) => m & (1 << i)); if (s.length <= 3) subsets.push(s); }
assert.strictEqual(subsets.length, 6 + 15 + 20);
for (const sub of subsets) for (const k of [false, true]) {
  const want = 'q ' + FILTER_CHIPS.filter(c => sub.includes(c.id)).map(c => c.kw).join(' ') + (k ? ' karaoke' : '');
  assert.strictEqual(buildQuery('q', k, sub), want);
  assert.strictEqual(buildQuery('q', k, sub.slice().reverse()), want, 'đảo thứ tự bấm vẫn cùng một câu (cùng khoá cache)');
}

// 4) quá 3 chip: chỉ lấy 3 chip đầu theo thứ tự đưa vào; bỏ trùng và id lạ
assert.deepStrictEqual(normFilters(['remix', 'live', 'beat', 'song_ca', 'tone_nu']), ['remix', 'live', 'beat']);
assert.deepStrictEqual(normFilters(['beat', 'beat', 'x', 7, null, 'live', 'beat']), ['beat', 'live']);
assert.deepStrictEqual(normFilters('beat'), []); assert.deepStrictEqual(normFilters(undefined), []);
assert.strictEqual(buildQuery('q', false, ids), 'q ' + FILTER_CHIPS.slice(0, 3).map(c => c.kw).join(' '));

// 5) quy tắc cũ giữ nguyên khi có chip: câu đã có "karaoke"/"beat" thì không thêm "karaoke"
assert.strictEqual(buildQuery('karaoke bolero', true, ['tone_nam']), 'karaoke bolero tone nam');
assert.strictEqual(buildQuery('beat bolero', true, ['live']), 'beat bolero nhạc sống');
assert.strictEqual(buildQuery('bolero', true, ['beat']), 'bolero beat chuẩn karaoke');

// 6) từ khoá chip đã có trong câu thì không ghép lại (không phân biệt hoa thường)
assert.strictEqual(buildQuery('Remix Sóng Gió', false, ['remix']), 'Remix Sóng Gió');
assert.strictEqual(buildQuery('tình ca song ca', true, ['song_ca', 'live']), 'tình ca song ca nhạc sống karaoke');

// 7) câu rỗng / khoảng trắng / null không văng lỗi
assert.strictEqual(buildQuery('   ', false, ['remix']), 'remix'); assert.strictEqual(buildQuery(null, false, []), '');
assert.strictEqual(buildQuery(undefined, true, undefined), 'karaoke');

console.log('12.1 buildQuery (chip + karaoke, đủ tổ hợp, giữ nguyên hành vi cũ): đạt');

'use strict';
// 12.3 — khoá phiên/phân trang gồm cả chip: chip khác thì phiên khác, cuộn tải thêm không lẫn kết quả. Dùng mạng giả.
const assert = require('assert');
const S = require('../main/search');

const bases = new Map();   // câu tìm -> số gốc để tạo mã video riêng cho từng câu
const baseOf = q => { if (!bases.has(q)) bases.set(q, (bases.size + 1) * 1000); return bases.get(q); };
const id = n => 'v' + String(n).padStart(10, '0');
const vr = n => ({ videoRenderer: { videoId: id(n), title: { runs: [{ text: 'Bài ' + n }] }, ownerText: { runs: [{ text: 'K' }] }, lengthText: { simpleText: '3:30' } } });
const sent = [];   // mọi yêu cầu gửi đi

global.fetch = async (url, o) => {
  const b = JSON.parse(o.body); sent.push({ query: b.query || null, continuation: b.continuation || null });
  if (b.query) {   // trang đầu của câu tìm: 14 bài + token riêng của câu đó
    const base = baseOf(b.query), items = Array.from({ length: 14 }, (_, i) => vr(base + i));
    items.push({ continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token: 'TOKEN|' + b.query } } } });
    return { ok: true, json: async () => ({ x: items }) };
  }
  const q = String(b.continuation).split('|')[1], base = baseOf(q) + 100;   // lô tiếp theo của đúng câu đó, hết token
  return { ok: true, json: async () => ({ x: Array.from({ length: 14 }, (_, i) => vr(base + i)) }) };
};
const ids = r => r.hits.map(h => h.videoId);
const overlap = (a, b) => a.some(x => b.includes(x));

(async () => {
  // 1) câu gửi đi đúng như buildQuery; không chip = y như cũ
  let plain = await S.search('bolero', 0, false, []);
  assert.strictEqual(sent[0].query, 'bolero');
  let tone = await S.search('bolero', 0, false, ['tone_nam']);
  assert.strictEqual(sent[1].query, 'bolero tone nam', 'chip làm câu tìm khác đi');
  assert.ok(!overlap(ids(plain), ids(tone)), 'chip khác thì kết quả của phiên khác, không lẫn');

  // 2) cuộn tải thêm: mỗi phiên dùng token của chính nó
  const n0 = sent.length;
  const plain2 = await S.search('bolero', 1, false, []);
  const tone2 = await S.search('bolero', 1, false, ['tone_nam']);
  assert.deepStrictEqual(sent.slice(n0).map(x => x.continuation), ['TOKEN|bolero', 'TOKEN|bolero tone nam'], 'mỗi phiên cuộn bằng token riêng');
  assert.ok(plain2.hits.length > 0 && tone2.hits.length > 0);
  assert.ok(!overlap(ids(plain2), ids(plain)) && !overlap(ids(tone2), ids(tone)), 'trang 2 không lặp trang 1');
  assert.ok(!overlap(ids(plain2), ids(tone2)) && !overlap(ids(plain2), ids(tone)) && !overlap(ids(tone2), ids(plain)), 'cuộn phiên này không lẫn bài của phiên kia');

  // 3) cùng tập chip, đảo thứ tự bấm, karaoke bật: cùng một phiên (không gọi mạng lại), cùng kết quả
  const a = await S.search('bolero', 0, true, ['live', 'remix']);
  assert.strictEqual(sent[sent.length - 1].query, 'bolero nhạc sống remix karaoke');
  const nA = sent.length;
  const b = await S.search('bolero', 0, true, ['remix', 'live']);
  assert.strictEqual(sent.length, nA, 'đảo thứ tự chip thì dùng lại phiên đã có');
  assert.deepStrictEqual(ids(b), ids(a));

  // 4) bật/tắt karaoke vẫn tách phiên như trước; gõ lại từ khoá chip vào câu cũng không nhân đôi
  await S.search('bolero', 0, true, []);
  assert.strictEqual(sent[sent.length - 1].query, 'bolero karaoke');
  const nB = sent.length;
  await S.search('bolero tone nam', 0, false, []);   // = câu đã ghép ở bước 1
  assert.strictEqual(sent.length, nB, 'gõ tay "bolero tone nam" trùng phiên của chip Tone nam');

  // 5) quá 3 chip: chỉ 3 chip đầu đi vào câu tìm
  await S.search('rock', 0, false, ['tone_nu', 'song_ca', 'beat', 'live', 'remix']);
  assert.strictEqual(sent[sent.length - 1].query, 'rock tone nữ song ca beat chuẩn');

  // 6) hasMore đúng theo phiên
  assert.strictEqual(plain.hasMore, true); assert.strictEqual(plain2.hasMore, false);
  console.log('12.3 khoá cache gồm chip (phiên riêng, cuộn không lẫn, đảo thứ tự dùng lại): đạt');
})().catch(e => { console.error(e); process.exit(1); });

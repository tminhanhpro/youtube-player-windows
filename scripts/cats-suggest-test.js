'use strict';
// 12.6 — thể loại gợi ý: có sẵn cho người dùng mới, người dùng cũ chỉ được nối thêm vào cuối (không ghi đè). Không cần mạng.
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
const { Store } = require('../main/store');
const { Cats } = require('../main/data');

const ORIG = ['Acoustic & Hòa Tấu', 'Saxophone Jazz', 'Chill & Lofi Beats', 'Nhạc Trẻ & EDM', 'Trữ Tình Quê Hương'];
const SUG8 = ['Bolero', 'Nhạc Trịnh', 'Nhạc Trẻ', 'Cưới Hỏi', 'Thiếu Nhi', 'Nhạc Xuân', 'Quê Hương', 'Cách Mạng'];
const QUICK = ['Hot', 'TikTok', 'AI', 'DJ', 'Chill', 'Instrumental', 'Nền LED'];   // 12.10: 8 nút gợi ý nhanh (Bolero đã nằm trong SUG8)
const SUG = SUG8.concat(QUICK);
const fresh = () => new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-cat-')));
const names = l => l.map(c => c.name);

// 1) người dùng mới: 5 thể loại gốc rồi đến 15 gợi ý (8 + 7 nút nhanh), đúng thứ tự; không trùng tên, không trùng câu tìm; câu tìm không rỗng
let list = Cats.load(fresh());
assert.deepStrictEqual(names(list), ORIG.concat(SUG));
assert.strictEqual(new Set(list.map(c => c.name.toLowerCase())).size, 20);
assert.strictEqual(new Set(list.map(c => c.q.toLowerCase())).size, 20);
assert.ok(list.every(c => c.q.trim() && c.custom === false), 'mọi mục mặc định/gợi ý có câu tìm và custom=false');
assert.deepStrictEqual(names(Cats.suggested()), SUG);
// mảng trả về là bản sao: sửa không làm hỏng hằng số
Cats.suggested()[0].name = 'X'; Cats.defaults()[0].name = 'X'; assert.strictEqual(Cats.suggested()[0].name, 'Bolero'); assert.strictEqual(Cats.defaults()[0].name, ORIG[0]);

// 2) người dùng cũ (đã có cats2 chỉ 5 mục gốc + 1 mục tự tạo, đã đổi thứ tự): gợi ý nối vào CUỐI, cái đã có giữ nguyên từng chữ và thứ tự
const old = [{ name: 'Rap Việt', q: 'rap viet', custom: true }, ...ORIG.map(n => ({ name: n, q: 'q ' + n, custom: false })).reverse()];
const snap = JSON.stringify(old);
let r = Cats.withSuggested(old);
assert.strictEqual(JSON.stringify(old), snap, 'không sửa mảng truyền vào');
assert.strictEqual(r.added, 15);
assert.deepStrictEqual(r.list.slice(0, old.length), old, 'phần cũ y nguyên, cùng thứ tự');
assert.deepStrictEqual(names(r.list.slice(old.length)), SUG, '15 gợi ý nối vào cuối');

// 3) bấm lần nữa: không thêm gì (idempotent)
const again = Cats.withSuggested(r.list); assert.strictEqual(again.added, 0); assert.deepStrictEqual(again.list, r.list);

// 4) trùng tên (không phân biệt hoa thường) hoặc trùng câu tìm thì bỏ qua, không ghi đè mục của người dùng
const mine = [{ name: 'bolero', q: 'bolero của tôi', custom: true }, { name: 'Nhạc đám cưới hay', q: 'NHẠC ĐÁM CƯỚI', custom: true }];
r = Cats.withSuggested(mine);
assert.strictEqual(r.added, 13, 'Bolero (trùng tên) và Cưới Hỏi (trùng câu tìm) bị bỏ qua');
assert.deepStrictEqual(r.list.slice(0, 2), mine); assert.ok(!names(r.list).includes('Bolero') && !names(r.list).includes('Cưới Hỏi'));

// 5) trần 60 thể loại (cùng trần với /api/cats/add): đầy thì dừng, không vượt
const big = Array.from({ length: 58 }, (_, i) => ({ name: 'T' + i, q: 'q' + i, custom: true }));
r = Cats.withSuggested(big); assert.strictEqual(r.list.length, 60); assert.strictEqual(r.added, 2); assert.deepStrictEqual(names(r.list.slice(58)), SUG.slice(0, 2));
r = Cats.withSuggested(big.concat([{ name: 'A', q: 'a', custom: true }, { name: 'B', q: 'b', custom: true }])); assert.strictEqual(r.added, 0, 'đã đủ 60 thì không thêm');

// 6) lưu rồi đọc lại (đúng đường main.js dùng): không mất mục nào, người dùng cũ vẫn đọc được cats2
const store = fresh(); Cats.save(store, ORIG.map(n => ({ name: n, q: 'q ' + n, custom: false })));
const loaded = Cats.load(store); assert.deepStrictEqual(names(loaded), ORIG, 'cats2 cũ chỉ 5 mục: KHÔNG tự thêm gợi ý khi chỉ mở app');
r = Cats.withSuggested(loaded); Cats.save(store, r.list);
assert.deepStrictEqual(names(Cats.load(store)), ORIG.concat(SUG)); assert.ok(Cats.load(store).every(c => typeof c.custom === 'boolean'));
assert.deepStrictEqual(Cats.toJson(Cats.load(store)).map(c => c.index), Array.from({ length: 20 }, (_, i) => i));

// 7) nguồn: main.js có catsSuggest dùng withSuggested, nút ở menu Danh Mục, nhãn khôi phục không còn ghi "5"
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
assert.ok(/catsSuggest:[\s\S]{0,200}withSuggested/.test(read('main/main.js')));
assert.ok(/id="suggestCat"[^>]*>[^<]*<span[^>]*><\/span>Thêm thể loại gợi ý/.test(read('renderer/dashboard.html')));
assert.ok(!read('renderer/dashboard.js').includes('Khôi phục 5 thể loại'));
// 12.10) 8 nút gợi ý nhanh: câu tìm tự đặt, đủ 8 nút (Hot · TikTok · AI · DJ · Bolero · Chill · Instrumental · Nền LED); chỉ "Nền LED" có kar:'off'
const byName = Object.fromEntries(Cats.load(fresh()).map(c => [c.name, c]));
assert.strictEqual(byName['Hot'].q, 'nhạc trẻ hot nhất'); assert.strictEqual(byName['TikTok'].q, 'nhạc tiktok hot'); assert.strictEqual(byName['AI'].q, 'nhạc AI cover');
assert.strictEqual(byName['DJ'].q, 'nhạc DJ remix'); assert.strictEqual(byName['Chill'].q, 'nhạc chill'); assert.strictEqual(byName['Instrumental'].q, 'nhạc không lời');
assert.strictEqual(byName['Nền LED'].q, 'visual led background màn hình led'); assert.strictEqual(byName['Nền LED'].kar, 'off');
assert.ok(byName['Bolero'], 'Bolero có sẵn (từ 12.6), không lặp');
assert.deepStrictEqual(Object.keys(byName).filter(n => byName[n].kar), ['Nền LED'], 'chỉ Nền LED ép Karaoke');
assert.ok(!/karaoke/i.test(byName['Nền LED'].q), 'Nền LED không có chữ karaoke trong câu tìm');
// người dùng cũ bấm "Thêm thể loại gợi ý": Nền LED vào cuối vẫn giữ kar, và lưu/đọc lại không rơi kar
const oldStore = fresh(); Cats.save(oldStore, ORIG.map(n => ({ name: n, q: 'q ' + n, custom: false })));
Cats.save(oldStore, Cats.withSuggested(Cats.load(oldStore)).list);
const led = Cats.load(oldStore).find(c => c.name === 'Nền LED'); assert.strictEqual(led.kar, 'off');
assert.strictEqual(Cats.toJson(Cats.load(oldStore)).find(c => c.name === 'Nền LED').kar, 'off');
// người dùng cũ đã có sẵn 7 mục nhanh từ lần bấm trước thì bấm lại không thêm gì; thiếu mục nào thì chỉ thêm mục đó
assert.strictEqual(Cats.withSuggested(Cats.load(oldStore)).added, 0);
console.log('12.6 thể loại gợi ý + 12.10 8 nút gợi ý nhanh (mặc định cho người mới, nối cuối cho người cũ, không ghi đè, trần 60, lưu/đọc lại, Nền LED kar=off): đạt');

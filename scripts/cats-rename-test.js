'use strict';
// UX.11d — đổi tên thể loại (Cats.rename, thuần) + dây nối tĩnh (main.js, dashboard.html/js). Không cần Electron/Chromium.
const assert = require('assert'), fs = require('fs'), path = require('path');
const { Cats } = require('../main/data');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const L = () => [
  { name: 'Bolero', q: 'nhạc bolero', custom: false },
  { name: 'Rap Việt', q: 'Rap Việt', custom: true },
  { name: 'Chill', q: 'nhạc chill', custom: false, kar: 'off' }
];

// 1) đổi tên thường: giữ q (câu tìm riêng), custom, kar; không sửa mảng truyền vào
{
  const a = L(), snap = JSON.stringify(a);
  const r = Cats.rename(a, 0, 'Bolero', '  Bolero   Trữ Tình ');
  assert.strictEqual(JSON.stringify(a), snap, 'không sửa mảng truyền vào');
  assert.deepStrictEqual(r, { ok: true, changed: true, list: [{ name: 'Bolero Trữ Tình', q: 'nhạc bolero', custom: false }, a[1], a[2]] });
  const k = Cats.rename(a, 2, 'Chill', 'Chill Out'); assert.strictEqual(k.list[2].kar, 'off', 'giữ trường kar'); assert.strictEqual(k.list[2].q, 'nhạc chill');
}
// 2) thể loại tự tạo mà câu tìm CHÍNH LÀ tên → câu tìm đổi theo (tên cũng là từ khoá tìm)
{
  const r = Cats.rename(L(), 1, 'Rap Việt', 'Rap 2000');
  assert.ok(r.ok && r.changed); assert.deepStrictEqual(r.list[1], { name: 'Rap 2000', q: 'Rap 2000', custom: true });
}
// 3) không đổi → ok nhưng changed=false (không ghi); đổi hoa/thường của chính nó thì được (không tính là trùng với chính nó)
{
  const same = Cats.rename(L(), 0, 'Bolero', 'Bolero'); assert.deepStrictEqual([same.ok, same.changed], [true, false]);
  const cs = Cats.rename(L(), 0, 'Bolero', 'BOLERO'); assert.deepStrictEqual([cs.ok, cs.changed, cs.list[0].name], [true, true, 'BOLERO']);
}
// 4) từ chối: trống / chỉ khoảng trắng / ký tự điều khiển; trùng tên mục khác (không phân biệt hoa thường); sai vị trí; danh sách đã đổi (stale)
for (const bad of ['', '   ', '\u0000\u0007', null, undefined]) assert.deepStrictEqual(Cats.rename(L(), 0, 'Bolero', bad).reason, 'empty', JSON.stringify(bad));
assert.strictEqual(Cats.rename(L(), 0, 'Bolero', 'rap việt').reason, 'dup');
assert.strictEqual(Cats.rename(L(), 0, 'Bolero', ' CHILL ').reason, 'dup');
for (const i of [-1, 3, 1.5, NaN, 'x', null, undefined]) assert.strictEqual(Cats.rename(L(), i, null, 'A').reason, 'range', 'idx ' + String(i));
assert.strictEqual(Cats.rename(L(), 0, 'Tên khác', 'A').reason, 'stale');
{ const r = Cats.rename(L(), 0, 'Bolero', 'rap việt'); assert.strictEqual(r.ok, false); assert.deepStrictEqual(r.list, L(), 'thất bại thì danh sách y nguyên'); }
// 5) cắt tối đa 40 ký tự; rác đầu vào (list không phải mảng) không ném lỗi (R4)
assert.strictEqual(Cats.rename(L(), 0, 'Bolero', 'x'.repeat(100)).list[0].name.length, 40);
assert.strictEqual(Cats.rename(null, 0, null, 'A').reason, 'range'); assert.strictEqual(Cats.rename(undefined, 0, null, 'A').reason, 'range');
// 6) idx là chuỗi số vẫn hiểu (IPC có thể gửi chuỗi)… nhưng không phá mục khác
assert.strictEqual(Cats.rename(L(), '2', 'Chill', 'Chill 2').list[2].name, 'Chill 2');

// 7) dây nối tĩnh
const main = read('main/main.js'), html = read('renderer/dashboard.html'), js = read('renderer/dashboard.js');
assert.ok(/catRename:\s*\(idx, oldName, newName\)/.test(main) && /Cats\.rename\(/.test(main) && /ctl\.catsChanged\(\)/.test(main.slice(main.indexOf('catRename:'), main.indexOf('catsSuggest:'))), 'main.js: catRename lưu + báo catsChanged');
assert.ok(/catsReset:[\s\S]{0,400}return miss\.length/.test(main), 'catsReset trả số mục đã đưa lại');
assert.ok(/<button id="resetCat"[^>]*\bled-only\b/.test(html), 'nút resetCat có class led-only (ẩn ở KARAOKE — R15)');
assert.ok(html.indexOf('id="suggestCat"') < html.indexOf('id="resetCat"') && html.indexOf('id="resetCat"') < html.indexOf('id="cats"'), 'resetCat nằm trong menu Danh Mục, trước danh sách');
assert.ok(/edt\.className = 'edt nav led-only'/.test(js), 'nút Sửa từng dòng có led-only');
assert.ok(/bridge\.call\('catRename'/.test(js) && /bridge\.call\('catsReset'\)/.test(js));
console.log('cats-rename-test: OK');

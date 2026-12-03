'use strict';
// GĐ14.2 — phía main: các hàm methods của lưới clip có mặt, mọi thay đổi đẩy 'clips-list', chỉ đụng dữ liệu lưới (không nhạc/hàng đợi/màn hình/Bàn LED — R11).
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
const line = name => { const l = src.split('\n').find(x => x.startsWith('  ' + name + ':')); assert.ok(l, 'methods.' + name + ' có mặt'); return l; };
assert.ok(/require\('\.\/clips'\)/.test(src) && /clips = new Clips\(store[,)]/.test(src), 'main nạp và tạo Clips từ store');
const names = ['clipFill', 'clipsList', 'clipFind', 'clipSet', 'clipUpdate', 'clipClear', 'clipMove', 'tabAdd', 'tabRename', 'tabUpdate', 'tabRemove', 'tabMove'];
for (const n of names) {
  const l = line(n);
  assert.ok(/clips\.\w+\(/.test(l), n + ' gọi Clips');
  assert.ok(!/\b(ctl|controller|screenApply|setScreen|player|mixer|tv)\b/.test(l), n + ' không đụng nhạc/màn hình/Bàn LED (R11)');
  if (!/^(clipsList|clipFind)$/.test(n)) assert.ok(/clipsChanged|clipsPush/.test(l), n + ' đẩy lưới mới sau khi sửa');
}
assert.ok(/broadcast\('clips-list', l\)/.test(src), "kênh 'clips-list' gửi lưới");
// clipPick: hộp chọn file nhiều file video/hình -> clipFill; không đưa lên sóng
{
  const i = src.indexOf('  clipPick:'), j = src.indexOf('\n  },', i), pick = src.slice(i, j);
  assert.ok(i > 0 && /showOpenDialog/.test(pick) && /multiSelections/.test(pick) && /clips\.clipFill\(/.test(pick) && /clipsPush\(\)/.test(pick), 'clipPick: hộp chọn nhiều file -> clipFill -> đẩy lưới');
  assert.ok(!/\b(ctl|controller|screenApply|setScreen|player|mixer|tv)\b/.test(pick), 'clipPick không đụng nhạc/Bàn LED');
}
// 14.4 ảnh thu nhỏ: chỉ clip có trong lưới, URL qua proxy cục bộ, ghi qua Thumbs, dọn ảnh mồ côi, không đụng nhạc/Bàn LED
{
  const body = n => { const i = src.indexOf('  ' + n + ':'); assert.ok(i > 0, n + ' có mặt'); return src.slice(i, src.indexOf('\n  },\n', i) > 0 && src.indexOf('\n  },\n', i) < src.indexOf('\n  tabAdd:') ? src.indexOf('\n  },\n', i) : src.indexOf('\n  ', i + 6 + n.length)); };
  const save = body('saveThumb'), media = body('clipMedia'), list = body('clipThumbs');
  assert.ok(/clips\.find\(clipId\)/.test(save) && /thumbs\.save\(/.test(save) && /broadcast\('clip-thumb'/.test(save), 'saveThumb: chỉ clip có trong lưới, ghi qua Thumbs, báo cửa sổ');
  assert.ok(/clips\.find\(clipId\)/.test(media) && /ledClip\(/.test(media), 'clipMedia: clip trong lưới, qua ledClip (kiểm file, URL cục bộ)');
  assert.ok(/thumbUrl\(/.test(list), 'clipThumbs trả URL');
  for (const b of [save, media, list]) assert.ok(!/\b(ctl|controller|screenApply|setScreen|player|mixer\.|tv)\b/.test(b), 'không đụng nhạc/Bàn LED (R11)');
  assert.ok(/function thumbUrl[^\n]*proxy\.localFile\(/.test(src), 'URL ảnh qua proxy cục bộ, không file://');
  assert.ok(/thumbs = new Thumbs\(path\.join\(app\.getPath\('userData'\), 'thumbs'\)\)/.test(src), 'ảnh lưu trong userData/thumbs (không phải settings.json)');
  assert.ok(/function pruneThumbs/.test(src) && /pruneThumbs\(l\)/.test(src) && /pruneThumbs\(\);/.test(src), 'dọn ảnh mồ côi khi lưới đổi và lúc khởi động');
}
// clipsChanged chỉ đẩy khi thành công (reason null và có kết quả), tránh đẩy thừa khi lỗi
const fn = src.slice(src.indexOf('function clipsChanged'), src.indexOf('\n', src.indexOf('function clipsChanged')));
assert.ok(/reason === null/.test(fn), 'chỉ đẩy khi thành công');
// mô phỏng: chạy đúng hàm clipsChanged với kết quả thành công/lỗi
let pushed = 0; const clipsPush = () => pushed++;
const clipsChanged = eval('(' + fn.replace('function clipsChanged', 'function') + ')');
clipsChanged({ clip: {}, reason: null }, 'clip'); assert.equal(pushed, 1);
clipsChanged({ clip: null, reason: 'INVALID' }, 'clip'); assert.equal(pushed, 1, 'lỗi thì không đẩy');
clipsChanged({ ok: false, reason: 'LAST' }, 'ok'); assert.equal(pushed, 1);
clipsChanged({ ok: true, reason: null }, 'ok'); assert.equal(pushed, 2);
clipsChanged(null, 'ok'); assert.equal(pushed, 2);
console.log('14.2 main (methods lưới clip + kênh clips-list, chỉ đẩy khi thành công, không đụng nhạc/Bàn LED): đạt');

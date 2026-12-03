'use strict';
// GĐ16.4 — font nhúng (không cần mạng/Electron): fonts.css chỉ trỏ file có thật, family khớp FONT_STACK của renderer/tpl.js,
// bộ phân tích CSS của scripts/fonts-fetch.js đúng, mỗi font có kèm giấy phép OFL. FONTS_STRICT=1 → bắt buộc đủ cả 8 font.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const T = require('../main/templates');
const F = require('./fonts-fetch');

const DIR = path.join(__dirname, '..', 'renderer', 'fonts');
const css = fs.readFileSync(path.join(DIR, 'fonts.css'), 'utf8');
const tplSrc = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'tpl.js'), 'utf8');

// 1) family CSS của từng id trong FONT_STACK (chữ đầu tiên trong chuỗi font) — đọc từ tpl.js, không chép tay
const stack = {};
for (const m of /^\s+(\w+): '"([^"]+)"/gm[Symbol.matchAll](tplSrc.slice(tplSrc.indexOf('const FONT_STACK'), tplSrc.indexOf('const DEFAULT_FONT')))) stack[m[1]] = m[2];
assert.deepEqual(Object.keys(stack).sort(), [...T.FONTS].sort(), 'FONT_STACK trùng danh sách FONTS');
for (const id of Object.keys(F.FAMILIES)) assert.equal(F.FAMILIES[id].family, stack[id], 'family của ' + id + ' trong fonts-fetch.js = FONT_STACK');
console.log('16.4 tên family khớp FONT_STACK (8 font): đạt');

// 2) mọi url() trong fonts.css là file cục bộ có thật, không có địa chỉ mạng
const urls = [...css.matchAll(/url\("([^"]+)"\)/g)].map(m => m[1]);
assert.ok(urls.length >= 1, 'fonts.css có ít nhất một file');
for (const u of urls) { assert.ok(!/^[a-z]+:/i.test(u) && !u.includes('..') && !u.includes('/'), 'url cục bộ, cùng thư mục: ' + u); assert.ok(fs.statSync(path.join(DIR, u)).size > 1000, 'file font có thật: ' + u); }
assert.ok(!/https?:\/\//i.test(css.replace(/\/\*[\s\S]*?\*\//g, '')), 'fonts.css không gọi mạng');
console.log('16.4 fonts.css chỉ trỏ file cục bộ có thật (' + urls.length + ' file): đạt');

// 3) mỗi khối BEGIN/END khớp nhau và có @font-face đúng family; font nào có khối thì có giấy phép
const have = [];
for (const id of T.FONTS) {
  const b = new RegExp('/\\* BEGIN ' + id + ' \\*/([\\s\\S]*?)/\\* END ' + id + ' \\*/').exec(css);
  if (!b) continue;
  assert.ok(b[1].includes('font-family: "' + stack[id] + '"'), id + ': khối đúng family');
  assert.ok(/font-display:\s*block/.test(b[1]), id + ': font-display block (không nháy chữ dự phòng khi lên LED)');
  assert.ok(fs.readdirSync(DIR).some(f => /^OFL.*\.txt$/i.test(f) && f.toLowerCase().includes(id.toLowerCase().slice(0, 6))), id + ': có file giấy phép OFL-' + id + '.txt');
  have.push(id);
}
assert.ok(have.includes('Montserrat'), 'Montserrat đã nhúng sẵn');
console.log('16.4 font đã nhúng: ' + have.join(', ') + (have.length < T.FONTS.length ? '  |  CHƯA CÓ FILE: ' + T.FONTS.filter(i => !have.includes(i)).join(', ') + ' (chạy: node scripts/fonts-fetch.js)' : '  (đủ cả ' + T.FONTS.length + ')'));
if (process.env.FONTS_STRICT === '1') assert.equal(have.length, T.FONTS.length, 'FONTS_STRICT=1: phải đủ ' + T.FONTS.length + ' font');

// 4) bộ phân tích CSS của Google Fonts (mẫu có sẵn, không cần mạng)
const SAMPLE = `/* cyrillic */
@font-face { font-family: 'Pacifico'; font-style: normal; font-weight: 400; src: url(https://fonts.gstatic.com/s/pacifico/v22/cyr.woff2) format('woff2'); unicode-range: U+0301, U+0400-045F; }
/* vietnamese */
@font-face {
  font-family: 'Pacifico'; font-style: normal; font-weight: 400;
  src: url(https://fonts.gstatic.com/s/pacifico/v22/vi.woff2) format('woff2');
  unicode-range: U+0102-0103, U+0110-0111, U+1EA0-1EF9, U+20AB;
}
/* latin-ext */
@font-face { font-family: 'Pacifico'; font-style: normal; font-weight: 400; src: url(https://fonts.gstatic.com/s/pacifico/v22/le.woff2) format('woff2'); unicode-range: U+0100-02BA; }
/* latin */
@font-face { font-family: 'Pacifico'; font-style: normal; font-weight: 400; src: url(https://fonts.gstatic.com/s/pacifico/v22/la.woff2) format('woff2'); unicode-range: U+0000-00FF; }`;
const faces = F.parseGoogleCss(SAMPLE);
assert.deepEqual(faces.map(f => f.subset), ['vietnamese', 'latin-ext', 'latin'], 'bỏ cyrillic, giữ 3 bộ ký tự, đúng thứ tự');
assert.equal(faces[0].url, 'https://fonts.gstatic.com/s/pacifico/v22/vi.woff2'); assert.ok(faces[0].range.includes('U+1EA0-1EF9'), 'giữ unicode-range của bộ vietnamese');
const block = F.buildBlock('Pacifico', 'Pacifico', faces);
assert.ok(!/https?:\/\//.test(block) && block.includes('Pacifico-vietnamese-400.woff2') && block.startsWith('/* BEGIN Pacifico */') && block.trimEnd().endsWith('/* END Pacifico */'), 'khối ra file cục bộ, không còn địa chỉ mạng');
assert.deepEqual(F.parseGoogleCss('rác <html>'), [], 'CSS rác → rỗng, không ném lỗi'); assert.deepEqual(F.parseGoogleCss(null), []);
const merged = F.upsertBlock(css, 'Pacifico', block);
assert.ok(merged.includes('/* BEGIN Montserrat */') && F.hasBlock(merged, 'Pacifico'), 'thêm khối mới, giữ khối cũ');
assert.equal(F.upsertBlock(merged, 'Pacifico', block), merged, 'thay lại cùng khối → không nhân đôi');
assert.equal((F.upsertBlock(merged, 'Pacifico', block).match(/BEGIN Pacifico/g) || []).length, 1);
console.log('16.4 bộ đọc CSS Google Fonts + thay/thêm khối (không nhân đôi, không mất khối khác): đạt');

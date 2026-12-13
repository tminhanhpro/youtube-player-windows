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

// 5) U12.3 — mỗi font nhúng thật sự có ĐỦ chữ tiếng Việt (đọc bảng cmap trong file .woff), có giấy phép OFL, và số họ nằm trong 40–60
const zlib = require('zlib');
function woffCmap(file) {
  const b = fs.readFileSync(file); assert.equal(b.toString('latin1', 0, 4), 'wOFF', file + ': không phải WOFF');
  const n = b.readUInt16BE(12); let ent = null;
  for (let i = 0; i < n; i++) { const o = 44 + i * 20; if (b.toString('latin1', o, o + 4) === 'cmap') ent = { off: b.readUInt32BE(o + 4), cl: b.readUInt32BE(o + 8), ol: b.readUInt32BE(o + 12) }; }
  assert.ok(ent, file + ': thiếu bảng cmap');
  const raw = b.slice(ent.off, ent.off + ent.cl), t = ent.cl < ent.ol ? zlib.inflateSync(raw) : raw;
  const set = new Set(), cnt = t.readUInt16BE(2);
  for (let i = 0; i < cnt; i++) {
    const pid = t.readUInt16BE(4 + i * 8), eid = t.readUInt16BE(6 + i * 8), o = t.readUInt32BE(8 + i * 8), fmt = t.readUInt16BE(o);
    if (!((pid === 3 && (eid === 1 || eid === 10)) || pid === 0)) continue;
    if (fmt === 4) { const sc = t.readUInt16BE(o + 6) / 2, ends = o + 14, starts = ends + sc * 2 + 2; for (let s = 0; s < sc; s++) { const e = t.readUInt16BE(ends + s * 2), st = t.readUInt16BE(starts + s * 2); if (st !== 0xFFFF) for (let c = st; c <= e; c++) set.add(c); } }
    else if (fmt === 12) { const g = t.readUInt32BE(o + 12); for (let k = 0; k < g; k++) { const st = t.readUInt32BE(o + 16 + k * 12), e = t.readUInt32BE(o + 20 + k * 12); for (let c = st; c <= Math.min(e, st + 70000); c++) set.add(c); } }
  }
  return set;
}
const VI = []; for (let c = 0x1EA0; c <= 0x1EF9; c++) VI.push(c); for (const ch of 'ĂăÂâĐđÊêÔôƠơƯư') VI.push(ch.codePointAt(0));
assert.ok(T.FONTS.length >= 40 && T.FONTS.length <= 60, 'U12.3: số họ font 40–60, đang có ' + T.FONTS.length);
let checked = 0;
for (const id of T.FONTS) {
  const b = new RegExp('/\\* BEGIN ' + id + ' \\*/([\\s\\S]*?)/\\* END ' + id + ' \\*/').exec(css);
  if (!b) continue;
  assert.ok(fs.existsSync(path.join(DIR, 'OFL-' + id + '.txt')) && /SIL OPEN FONT LICENSE/i.test(fs.readFileSync(path.join(DIR, 'OFL-' + id + '.txt'), 'utf8')), id + ': có OFL-' + id + '.txt đúng giấy phép OFL');
  const files = [...b[1].matchAll(/url\("([^"]+)"\)/g)].map(m => m[1]); assert.ok(files.length >= 1, id + ': có file');
  for (const f of files.filter(x => x.endsWith('.woff'))) { const cm = woffCmap(path.join(DIR, f)); const miss = VI.filter(c => !cm.has(c)); assert.equal(miss.length, 0, f + ': thiếu chữ tiếng Việt ' + miss.slice(0, 5).map(c => c.toString(16))); checked++; }
}
assert.ok(checked >= 40, 'đã kiểm dấu tiếng Việt ' + checked + ' file font');
console.log('U12.3 ' + T.FONTS.length + ' họ font, ' + checked + ' file .woff đủ dấu tiếng Việt (cmap) + giấy phép OFL: đạt');

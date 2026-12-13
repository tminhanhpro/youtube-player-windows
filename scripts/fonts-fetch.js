'use strict';
/**
 * GĐ16.4 — Tải font Template (giấy phép OFL) về renderer/fonts/ để app chạy offline.
 *   node scripts/fonts-fetch.js                 # tải các font còn thiếu
 *   node scripts/fonts-fetch.js --only GreatVibes,Pacifico
 *   node scripts/fonts-fetch.js --force         # tải lại cả font đã có
 * U12.3: 50 họ font thêm (Charm … Baloo 2) đã được cắt sẵn (latin + latin-ext + tiếng Việt) và NHÚNG trong renderer/fonts/ (nguồn: kho google/fonts, giấy phép OFL),
 *   nên KHÔNG cần chạy `npm run fonts` cho chúng; lệnh này chỉ còn để tải lại 7 họ gốc của GĐ16.4. `scripts/fonts-test.js` kiểm cmap từng file có đủ dấu tiếng Việt.
 * Chạy MỘT LẦN trên máy có mạng, rồi chạy `npm run check:ui` (test dấu tiếng Việt từng font). Không phụ thuộc gói ngoài.
 * Chỉ lấy 3 bộ ký tự latin / latin-ext / vietnamese (bỏ cyrillic, greek...) để file nhẹ. Tên family khớp FONT_STACK của renderer/tpl.js.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const FONT_DIR = path.join(__dirname, '..', 'renderer', 'fonts');
const CSS_FILE = path.join(FONT_DIR, 'fonts.css');
const KEEP_SUBSETS = ['vietnamese', 'latin-ext', 'latin'];
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

/** id trong danh sách font của Template → family CSS + tham số Google Fonts. Montserrat đã nhúng sẵn (Montserrat-vi.woff). */
const FAMILIES = {
  Cormorant: { family: 'Cormorant Garamond', q: 'Cormorant+Garamond:wght@400;600;700' },
  GreatVibes: { family: 'Great Vibes', q: 'Great+Vibes' },
  PlayfairDisplay: { family: 'Playfair Display', q: 'Playfair+Display:wght@400;700' },
  DancingScript: { family: 'Dancing Script', q: 'Dancing+Script:wght@400..700' },
  Pacifico: { family: 'Pacifico', q: 'Pacifico' },
  Lobster: { family: 'Lobster', q: 'Lobster' },
  BeVietnamPro: { family: 'Be Vietnam Pro', q: 'Be+Vietnam+Pro:wght@400;600;700' }
};

/** Đọc CSS của Google Fonts → [{subset, style, weight, range, url}] (chỉ giữ các bộ ký tự cần). Hàm thuần, có test. */
function parseGoogleCss(css) {
  const out = [], re = /\/\*\s*([a-z0-9-]+)\s*\*\/\s*@font-face\s*\{([^}]*)\}/gi;
  let m;
  while ((m = re.exec(String(css || '')))) {
    const subset = m[1].toLowerCase(), body = m[2];
    if (!KEEP_SUBSETS.includes(subset)) continue;
    const get = k => { const r = new RegExp(k + '\\s*:\\s*([^;]+);?', 'i').exec(body); return r ? r[1].trim() : ''; };
    const url = /url\((['"]?)(https:\/\/fonts\.gstatic\.com\/[^'")\s]+)\1\)/i.exec(get('src'));
    if (!url) continue;
    out.push({ subset, style: get('font-style') || 'normal', weight: get('font-weight') || '400', range: get('unicode-range'), url: url[2] });
  }
  return out;
}
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** Tên file cục bộ cho một mặt chữ (ổn định để tải lại không đẻ thêm file). */
const localName = (id, f) => `${id}-${f.subset}-${slug(f.weight)}${f.style === 'italic' ? '-i' : ''}.woff2`;
/** Khối @font-face (trỏ file cục bộ, không có địa chỉ mạng) cho một font. */
function buildBlock(id, family, faces) {
  const lines = faces.map(f => `@font-face { font-family: "${family}"; font-style: ${f.style}; font-weight: ${f.weight}; font-display: block; src: url("${localName(id, f)}") format("woff2");${f.range ? ' unicode-range: ' + f.range + ';' : ''} }`);
  return `/* BEGIN ${id} */\n${lines.join('\n')}\n/* END ${id} */\n`;
}
/** Thay (hoặc thêm cuối) khối của `id` trong fonts.css; các khối khác giữ nguyên. */
function upsertBlock(css, id, block) {
  const re = new RegExp(`/\\* BEGIN ${id} \\*/[\\s\\S]*?/\\* END ${id} \\*/\\n?`);
  return re.test(css) ? css.replace(re, block) : css.replace(/\n*$/, '\n') + block;
}
const hasBlock = (css, id) => new RegExp(`/\\* BEGIN ${id} \\*/`).test(css);

function get(url, bin) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'user-agent': UA, accept: bin ? '*/*' : 'text/css,*/*' }, timeout: 20000 }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) { res.resume(); return resolve(get(res.headers.location, bin)); }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode + ' ' + url)); }
      const chunks = []; res.on('data', c => chunks.push(c)); res.on('end', () => resolve(Buffer.concat(chunks)));
    });
    req.on('timeout', () => req.destroy(new Error('quá thời gian ' + url))); req.on('error', reject);
  });
}

async function fetchOne(id, { force } = {}) {
  const spec = FAMILIES[id];
  let css = fs.readFileSync(CSS_FILE, 'utf8');
  if (hasBlock(css, id) && !force) return 'đã có, bỏ qua';
  const faces = parseGoogleCss((await get('https://fonts.googleapis.com/css2?family=' + spec.q + '&display=swap')).toString('utf8'));
  if (!faces.some(f => f.subset === 'vietnamese')) throw new Error('Google không trả bộ ký tự vietnamese cho ' + spec.family + ' — KHÔNG dùng font này cho tiếng Việt');
  const written = [];
  try {
    for (const f of faces) {
      const buf = await get(f.url, true);
      if (buf.length < 1000 || buf.toString('latin1', 0, 4) !== 'wOF2') throw new Error('file font hỏng: ' + f.url);
      const p = path.join(FONT_DIR, localName(id, f)); fs.writeFileSync(p, buf); written.push(p);
    }
  } catch (e) { for (const p of written) try { fs.unlinkSync(p); } catch (_) {} throw e; }   // lỗi giữa chừng: không để file mồ côi
  css = fs.readFileSync(CSS_FILE, 'utf8');
  fs.writeFileSync(CSS_FILE, upsertBlock(css, id, buildBlock(id, spec.family, faces)));
  return `đã tải ${faces.length} file`;
}

async function main(argv) {
  const only = (argv.find(a => a.startsWith('--only=')) || (argv.includes('--only') ? '--only=' + argv[argv.indexOf('--only') + 1] : '')).slice(7).split(',').filter(Boolean);
  const ids = only.length ? only : Object.keys(FAMILIES), force = argv.includes('--force');
  const bad = ids.filter(i => !FAMILIES[i]); if (bad.length) { console.error('Không biết font: ' + bad.join(', ') + '. Hợp lệ: ' + Object.keys(FAMILIES).join(', ')); process.exit(2); }
  let fail = 0;
  for (const id of ids) {
    try { console.log(id.padEnd(16), await fetchOne(id, { force })); } catch (e) { fail++; console.error(id.padEnd(16), 'LỖI:', e.message); }
  }
  console.log(fail ? `\nCòn ${fail} font lỗi (kiểm tra mạng rồi chạy lại, các font đã tải được giữ nguyên).` : '\nXong. Chạy: npm run check:ui');
  process.exit(fail ? 1 : 0);
}

module.exports = { FAMILIES, parseGoogleCss, buildBlock, upsertBlock, hasBlock, localName };
if (require.main === module) main(process.argv.slice(2));

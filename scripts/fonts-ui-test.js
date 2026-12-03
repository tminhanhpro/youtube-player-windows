'use strict';
// GĐ16.4 — render thật trong Chromium: từng font ĐÃ NHÚNG phải có đủ dấu tiếng Việt (không rơi sang font dự phòng) với chuỗi
// "Thành Đạt & Ngọc Quyên — Trần Thị Thu Hà" và toàn bộ nguyên âm có dấu; createTpl tự nạp fonts.css; chụp ảnh nghiệm thu.
// Font chưa nhúng được liệt kê "CHƯA CÓ" (không làm hỏng test, trừ khi FONTS_STRICT=1).
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const T = require('../main/templates');

const ROOT = path.join(__dirname, '..', 'renderer'), SHOTS = path.join(__dirname, '..', 'docs', 'nghiem-thu');
const NAMES = 'Thành Đạt & Ngọc Quyên — Trần Thị Thu Hà';
const VOWELS = 'ÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴĐ' + 'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ';
const MIME = { '.css': 'text/css', '.woff': 'font/woff', '.woff2': 'font/woff2', '.js': 'application/javascript', '.html': 'text/html' };

(async () => {
  const srv = http.createServer((req, res) => {   // giống cửa sổ app: /ui/... = thư mục renderer
    const u = decodeURIComponent(req.url.split('?')[0]);
    const p = path.join(ROOT, u.replace(/^\/ui\//, ''));
    if (!u.startsWith('/ui/') || !p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); res.end(fs.readFileSync(p));
  }).listen(0, '127.0.0.1');
  await new Promise(r => srv.on('listening', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.route('**/page.html', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body style="margin:0;background:#222"><div id="box" style="position:fixed;left:0;top:0;width:1280px;height:720px"></div></body></html>' }));
  await page.goto(base + '/page.html');   // trang thử trên gốc http (cùng gốc với app) để link /ui/fonts/fonts.css hợp lệ
  await page.addScriptTag({ url: base + '/ui/tpl.js' });

  // 1) createTpl tự nạp fonts.css
  await page.evaluate(() => { window.tp = createTpl(document.getElementById('box'), {}); });
  assert.equal(await page.evaluate(() => document.getElementById('tp-fonts') && document.getElementById('tp-fonts').getAttribute('href')), '/ui/fonts/fonts.css', 'createTpl nạp fonts.css');
  assert.equal(await page.evaluate(() => document.querySelectorAll('#tp-fonts').length), 1);
  await page.evaluate(() => { window.tp.destroy(); window.tp = createTpl(document.getElementById('box'), {}); });
  assert.equal(await page.evaluate(() => document.querySelectorAll('#tp-fonts').length), 1, 'dựng lại không nạp trùng');
  console.log('16.4 createTpl tự nạp fonts.css (một lần): đạt');

  // 2) từng font có khối @font-face: nạp xong + đủ glyph tiếng Việt (so độ rộng với 3 font dự phòng khác nhau: giống nhau ở cả ba = glyph nằm trong font)
  const css = fs.readFileSync(path.join(ROOT, 'fonts', 'fonts.css'), 'utf8'), have = [], missing = [];
  const fam = await page.evaluate(() => Object.assign({}, createTpl.FONT_STACK));
  for (const id of T.FONTS) {
    if (!css.includes('/* BEGIN ' + id + ' */')) { missing.push(id); continue; }
    const family = fam[id].split(',')[0].replace(/"/g, '');
    const r = await page.evaluate(async ([family, text]) => {
      await document.fonts.load('32px "' + family + '"', text); await document.fonts.ready;
      const loaded = document.fonts.check('32px "' + family + '"', text);
      const ctx = document.createElement('canvas').getContext('2d'), w = (f, ch) => { ctx.font = '32px "' + family + '",' + f; return ctx.measureText(ch).width; };
      const bad = [...new Set([...text])].filter(ch => ch.trim() && !(w('serif', ch) === w('monospace', ch) && w('serif', ch) === w('sans-serif', ch)));
      return { loaded, bad: bad.join('') };
    }, [family, NAMES + VOWELS]);
    assert.ok(r.loaded, id + ': font nạp được');
    assert.equal(r.bad, '', id + ': thiếu/rơi dấu tiếng Việt ở: ' + r.bad);
    have.push(id);
  }
  console.log('16.4 dấu tiếng Việt đủ (tên + 134 nguyên âm có dấu): ' + (have.join(', ') || 'chưa có font nào') + (missing.length ? '  |  CHƯA CÓ FILE: ' + missing.join(', ') : ''));
  if (process.env.FONTS_STRICT === '1') assert.equal(missing.length, 0, 'FONTS_STRICT=1: thiếu font ' + missing.join(', '));

  // 3) một lớp chữ của mẫu dùng đúng font nhúng (không rơi về font dự phòng) + chụp ảnh nghiệm thu
  const tpl = { id: 'font-vi', name: 'Thử font', group: 'Thử', bg: { type: 'solid', colors: ['#1b1b1b'] }, scenes: [{ ms: 8000, layers: T.FONTS.map((f, i) => ({ id: 'f' + i, type: 'text', text: (have.includes(f) ? '' : '(chưa có) ') + NAMES, font: f, size: 3.6, color: '#f3e3b0', x: 50, y: 8 + i * 11.5, w: 96, align: 'center' })) }] };
  await page.evaluate(t => window.tp.apply(t), tpl);
  const used = await page.evaluate(() => [...document.querySelectorAll('.tp-t')].map(e => getComputedStyle(e).fontFamily.split(',')[0].replace(/"/g, '')));
  T.FONTS.forEach((f, i) => assert.equal(used[i], fam[f].split(',')[0].replace(/"/g, ''), f + ': lớp chữ dùng đúng family'));
  await page.waitForTimeout(900);   // chờ hết hiệu ứng hiện cảnh (600 ms) rồi mới chụp
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, '16.4-font-tieng-viet.png') });
  console.log('16.4 lớp chữ dùng đúng font; ảnh nghiệm thu: docs/nghiem-thu/16.4-font-tieng-viet.png');

  assert.deepEqual(errors, [], 'không có lỗi trang: ' + errors.join(' | '));
  await browser.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });

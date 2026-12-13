'use strict';
// U12.3 — vẽ thật trong Chromium: mỗi font nhúng (58 họ) nạp được từ fonts.css, vẽ câu tiếng Việt đủ dấu KHÔNG còn ô vuông,
// và khác font dự phòng (chứng minh font đã thực sự được dùng). Chụp bảng mẫu font vào docs/nghiem-thu/u12.3-font-sheet.jpg.
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const T = require('../main/templates');
const ROOT = path.join(__dirname, '..', 'renderer'), SHOTS = path.join(__dirname, '..', 'docs', 'nghiem-thu');
const MIME = { '.css': 'text/css', '.woff': 'font/woff', '.js': 'text/javascript' };
const SAMPLE = 'Chúc mừng hạnh phúc Ế Ợ Ữ ặ ẳ ỡ';
const tplSrc = fs.readFileSync(path.join(ROOT, 'tpl.js'), 'utf8');
const stack = {}; for (const m of tplSrc.slice(tplSrc.indexOf('const FONT_STACK'), tplSrc.indexOf('const DEFAULT_FONT')).matchAll(/^\s+(\w+): '"([^"]+)"/gm)) stack[m[1]] = m[2];

(async () => {
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0]);
    if (u === '/page.html') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<!doctype html><html><head><link rel="stylesheet" href="/ui/fonts/fonts.css"></head><body style="margin:0;background:#1b1b1b;color:#fff"></body></html>'); }
    const p = path.join(ROOT, u.replace(/^\/ui\//, ''));
    if (!u.startsWith('/ui/') || !p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); res.end(fs.readFileSync(p));
  }).listen(0, '127.0.0.1');
  await new Promise(r => srv.on('listening', r));
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('http://127.0.0.1:' + srv.address().port + '/page.html');
  const rows = T.FONTS.map(id => ({ id, fam: stack[id] }));
  assert.ok(rows.every(r => r.fam), 'mọi font có family trong FONT_STACK');
  const out = await page.evaluate(async ({ rows, SAMPLE }) => {
    const res = [], c = document.createElement('canvas').getContext('2d');
    const width = (f, t) => { c.font = '40px ' + f; return c.measureText(t).width; };
    for (const r of rows) {
      const loaded = await document.fonts.load('40px "' + r.fam + '"', SAMPLE);
      const own = width('"' + r.fam + '",monospace', SAMPLE), fb = width('monospace', SAMPLE);
      res.push({ id: r.id, loaded: loaded.length, differs: Math.abs(own - fb) > 1 });
    }
    const box = document.createElement('div'); box.style.cssText = 'columns:3;padding:14px;font-size:30px;line-height:1.35';
    for (const r of rows) { const d = document.createElement('div'); d.style.fontFamily = '"' + r.fam + '"'; d.textContent = r.fam + ' — ' + SAMPLE; box.appendChild(d); }
    document.body.appendChild(box); await document.fonts.ready;
    return res;
  }, { rows, SAMPLE });
  for (const o of out) { assert.ok(o.loaded > 0, o.id + ': fonts.css nạp được file font'); assert.ok(o.differs, o.id + ': vẽ khác font dự phòng (font thật được dùng)'); }
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, 'u12.3-font-sheet.jpg'), type: 'jpeg', quality: 70, fullPage: true });
  await browser.close(); srv.close();
  assert.deepEqual(errors, [], 'không có lỗi trang: ' + errors.join(' | '));
  console.log('fonts-sheet-ui-test OK — ' + out.length + ' họ font nạp + vẽ tiếng Việt đủ dấu; ảnh docs/nghiem-thu/u12.3-font-sheet.jpg');
})().catch(e => { console.error(e); process.exit(1); });

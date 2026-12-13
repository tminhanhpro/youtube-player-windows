'use strict';
// U9.2 (Chromium thật, WebGL2 thật) — 11 hiệu ứng Màu: shader dịch được, và kết quả GPU khớp bản tham chiếu CPU (renderer/vfx-color.js) từng điểm ảnh
// với nhiều bộ tham số; hai hiệu ứng nối nhau cho cùng kết quả như áp lần lượt trên CPU; alpha giữ nguyên. Không có WebGL2 -> BỎ QUA có ghi chú.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { chromium } = require('playwright');
const SRC = path.join(__dirname, '..', 'renderer');
const C = require('../renderer/vfx-color');
const CELLS = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255], [0, 0, 0], [30, 60, 200], [222, 170, 40], [10, 130, 90], [180, 20, 150], [95, 95, 95], [250, 200, 210], [70, 40, 20],
  [20, 220, 240], [140, 160, 30], [200, 90, 60], [33, 99, 160], [244, 244, 100], [120, 20, 200], [60, 180, 120], [210, 210, 210], [15, 15, 60], [190, 130, 220], [100, 230, 40], [240, 60, 60]];
const CASES = {
  brightcontrast: [{}, { brightness: 0.25, contrast: 0.4 }, { brightness: -0.3, contrast: -0.5 }], huerotate: [{ hue: 0 }, { hue: 70 }, { hue: -150 }], saturation: [{ amount: 0 }, { amount: 0.4 }, { amount: 1.8 }],
  blackwhite: [{}, { amount: 0.5 }], sepia: [{}, { amount: 0.6 }], invert: [{}, { amount: 0.3 }], colorize: [{}, { hue: 90, sat: 1, amount: 0.8 }, { hue: 310, sat: 0.3, amount: 1 }],
  duotone: [{}, { shadow: 120, light: 300, sat: 0.5 }], rainbowmap: [{}, { shift: 0.3, cycles: 2.5, amount: 0.7 }], posterize: [{ levels: 2 }, { levels: 5 }, { levels: 11 }], threshold: [{ level: 0.4 }, { level: 0.6, soft: 0.3 }]
};
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vfxc-')), browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 800, height: 400 } }); page.on('pageerror', e => errors.push(String(e)));
  const html = path.join(dir, 'b.html'); fs.writeFileSync(html, '<!doctype html><meta charset="utf-8"><body><div id="stage" style="position:relative;width:480px;height:240px"></div>');
  await page.goto('file://' + html);
  for (const s of ['clipfx-render.js', 'vfx.js', 'vfx-color.js']) await page.addScriptTag({ path: path.join(SRC, s) });
  if (!(await page.evaluate(() => sledVfx.supported()))) { console.log('vfx-color-ui-test: BỎ QUA — môi trường chạy test không có WebGL2.'); await browser.close(); return; }
  const run = (list) => page.evaluate(async ([list, cells]) => {
    const cw = 8, gw = 8, c = document.createElement('canvas'); c.width = gw * cw; c.height = Math.ceil(cells.length / gw) * cw; const x = c.getContext('2d');
    cells.forEach((p, i) => { x.fillStyle = 'rgb(' + p.join(',') + ')'; x.fillRect((i % gw) * cw, Math.floor(i / gw) * cw, cw, cw); });
    const img = new Image(); img.src = c.toDataURL('image/png'); await img.decode();
    const wrap = document.getElementById('stage'); wrap.textContent = ''; wrap.appendChild(img);
    const k = sledVfx.attach(img, wrap, list); if (!k) return { err: 'attach null', last: sledVfx.lastError() };
    k.drawNow(); const p = k.readPixels(); const out = cells.map((_, i) => { const px = (i % gw) * cw + 4, py = Math.floor(i / gw) * cw + 4, o = ((p.h - 1 - py) * p.w + px) * 4; return Array.from(p.data.slice(o, o + 4)); });
    const st = k.stats(); k.destroy(); return { out, bad: st.bad };
  }, [list, CELLS]);
  let n = 0, worst = 0;
  for (const id of C.IDS) for (const p of CASES[id]) {
    const r = await run([{ id, p }]); assert.ok(r.out, id + ' ' + JSON.stringify(r) ); assert.deepEqual(r.bad, [], id + ': shader dịch được');
    r.out.forEach((px, i) => { const want = C.apply(id, CELLS[i], p); for (let k = 0; k < 3; k++) { const d = Math.abs(px[k] - want[k]); worst = Math.max(worst, d); assert.ok(d <= 4, id + ' ' + JSON.stringify(p) + ' ô ' + i + ' ' + CELLS[i] + ': GPU ' + px.slice(0, 3) + ' ≠ CPU ' + want); } assert.equal(px[3], 255, id + ': alpha giữ nguyên'); }); n++;
  }
  // chuỗi: sepia rồi posterize = áp lần lượt trên CPU
  { const r = await run([{ id: 'sepia' }, { id: 'posterize', p: { levels: 6 } }, { id: 'invert', p: { amount: 0.5 } }]);
    r.out.forEach((px, i) => { let v = C.apply('sepia', CELLS[i]); v = C.apply('posterize', v, { levels: 6 }); v = C.apply('invert', v, { amount: 0.5 }); for (let k = 0; k < 3; k++) assert.ok(Math.abs(px[k] - v[k]) <= 8, 'chuỗi 3 hiệu ứng ô ' + i + ': ' + px.slice(0, 3) + ' ≠ ' + v); }); }
  await browser.close(); fs.rmSync(dir, { recursive: true, force: true }); assert.deepEqual(errors, []);
  console.log('vfx-color-ui-test: OK (' + n + ' cấu hình × ' + CELLS.length + ' màu, lệch tối đa ' + worst + '/255)');
})().catch(e => { console.error(e); process.exit(1); });

'use strict';
// U9.3 (Chromium thật, WebGL2 thật) — 6 hiệu ứng Biến dạng (A): shader dịch được, và kết quả GPU khớp bản tham chiếu CPU (renderer/vfx-distort-a.js) từng điểm ảnh
// với nhiều bộ tham số (ảnh thử 256×128: R = cột, G = 2×hàng → màu đọc ra chính là điểm nguồn); điểm «trong suốt» khớp alpha 0; Rung kiểm ở nhiều thời điểm cố định (drawNow(t));
// chuỗi hai hiệu ứng = áp lần lượt trên CPU. Không có WebGL2 -> BỎ QUA có ghi chú.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { chromium } = require('playwright');
const SRC = path.join(__dirname, '..', 'renderer');
const D = require('../renderer/vfx-distort-a');
const W = 256, H = 128, ASPECT = W / H;
const CASES = {
  mirror: [{}, { mode: 1 }, { mode: 2 }, { mode: 3 }, { mode: 4, pos: 0.4 }, { mode: 0, pos: 0.2 }, { mode: 1, pos: 0.8 }],
  tile: [{}, { cols: 3, rows: 2, flip: 1 }, { cols: 5, rows: 4 }, { cols: 1, rows: 3, flip: 1 }],
  pixelate: [{ cells: 8 }, { cells: 40 }, { cells: 100 }, { cells: 17 }],
  zoomrotate: [{}, { zoom: 2 }, { zoom: 0.5 }, { zoom: 0.5, edge: 1 }, { zoom: 0.6, edge: 2, angle: 30 }, { angle: 45, zoom: 1.5, cx: 0.3, cy: 0.6 }, { angle: -120, zoom: 0.8, edge: 1 }],
  crop: [{}, { left: 0.2, right: 0.1, top: 0.3 }, { left: 0.2, right: 0.1, top: 0.3, stretch: 0 }, { bottom: 0.4, stretch: 0 }, { left: 0.9, right: 0.9 }],
  shake: [{ amount: 0.05, speed: 6 }, { amount: 0.1, speed: 12, rotate: 8, edge: 2 }, { amount: 0.08, speed: 3, rotate: 15, edge: 0 }]
};
const TIMES = { shake: [0, 0.137, 0.5, 1.21] };
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vfxd-')), browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 800, height: 400 } }); page.on('pageerror', e => errors.push(String(e)));
  const html = path.join(dir, 'b.html'); fs.writeFileSync(html, '<!doctype html><meta charset="utf-8"><body><div id="stage" style="position:relative;width:512px;height:256px"></div>');
  await page.goto('file://' + html);
  for (const s of ['clipfx-render.js', 'vfx.js', 'vfx-color.js', 'vfx-distort-a.js']) await page.addScriptTag({ path: path.join(SRC, s) });
  if (!(await page.evaluate(() => sledVfx.supported()))) { console.log('vfx-distort-a-ui-test: BỎ QUA — môi trường chạy test không có WebGL2.'); await browser.close(); return; }
  // ảnh thử: R = chỉ số cột (0..255), G = 2 × chỉ số hàng (0..254), B = 128
  const run = (list, times) => page.evaluate(async ([list, times, W, H]) => {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), id = x.createImageData(W, H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const o = (j * W + i) * 4; id.data[o] = i; id.data[o + 1] = j * 2; id.data[o + 2] = 128; id.data[o + 3] = 255; }
    x.putImageData(id, 0, 0);
    const img = new Image(); img.src = c.toDataURL('image/png'); await img.decode();
    const wrap = document.getElementById('stage'); wrap.textContent = ''; wrap.appendChild(img);
    const k = sledVfx.attach(img, wrap, list); if (!k) return { err: 'attach null', last: sledVfx.lastError() };
    const res = [];
    for (const t of times) { k.drawNow(t); const p = k.readPixels(); res.push({ t, w: p.w, h: p.h, data: Array.from(p.data) }); }
    const st = k.stats(); k.destroy(); return { res, bad: st.bad, w: st.w, h: st.h };
  }, [list, times, W, H]);
  const at = (frame, x, y) => { const o = ((frame.h - 1 - y) * frame.w + x) * 4; return frame.data.slice(o, o + 4); };   // readPixels: hàng đầu = đáy
  let n = 0, cmp = 0, trans = 0, worst = 0;
  for (const id of D.IDS) for (const p of CASES[id]) {
    const r = await run([{ id, p }], TIMES[id] || [0]); assert.ok(r.res, id + ' ' + JSON.stringify(r)); assert.deepEqual(r.bad, [], id + ': shader dịch được'); assert.equal(r.w, W); assert.equal(r.h, H);
    for (const f of r.res) {
      const env = { t: f.t, aspect: ASPECT };
      for (let y = 1; y < H; y += 5) for (let x = 2; x < W; x += 7) {
        const uv = [(x + 0.5) / W, (y + 0.5) / H], want = D.apply(id, uv, p, env), px = at(f, x, y);
        // điểm gần chỗ đứt (ranh ô/khối, mép cắt, ranh trong suốt) thì CPU (double) và GPU (float) có thể chọn hai phía: bỏ qua nếu lân cận lấy mẫu khác nhiều
        const e = 0.004, nb = [[e, 0], [-e, 0], [0, e], [0, -e]].map(d => D.apply(id, [uv[0] + d[0], uv[1] + d[1]], p, env));
        const jump = nb.some(q => (q === null) !== (want === null) || (q && want && (Math.abs(q[0] - want[0]) > 0.02 || Math.abs(q[1] - want[1]) > 0.04)));
        if (jump) continue;
        if (want === null) { assert.equal(px[3], 0, id + ' ' + JSON.stringify(p) + ' t=' + f.t + ' (' + x + ',' + y + ') phải trong suốt, GPU alpha ' + px[3]); trans++; cmp++; continue; }
        const exR = Math.min(255, Math.max(0, want[0] * W - 0.5)), exG = Math.min(254, Math.max(0, (want[1] * H - 0.5) * 2));
        const d = Math.max(Math.abs(px[0] - exR), Math.abs(px[1] - exG) / 2);   // G lệch 1 hàng = 2 mức nên so theo hàng
        worst = Math.max(worst, d);
        assert.ok(d <= 1.5, id + ' ' + JSON.stringify(p) + ' t=' + f.t + ' (' + x + ',' + y + '): GPU ' + px.slice(0, 3) + ' ≠ CPU (' + exR.toFixed(1) + ',' + exG.toFixed(1) + ')');
        assert.equal(px[3], 255, id + ': alpha đặc'); assert.equal(px[2], 128, id + ': kênh B nguyên'); cmp++;
      }
    }
    n++;
  }
  assert.ok(cmp > 4000, 'đã so đủ nhiều điểm: ' + cmp); assert.ok(trans > 100, 'có so điểm trong suốt: ' + trans);
  // Rung: các thời điểm khác nhau cho hình khác nhau; cùng thời điểm thì giống hệt
  { const r = await run([{ id: 'shake', p: { amount: 0.1, speed: 8 } }], [0.2, 0.2, 0.37]); assert.deepEqual(r.res[0].data, r.res[1].data, 'cùng t = cùng hình'); assert.notDeepEqual(r.res[0].data, r.res[2].data, 'khác t = khác hình'); }
  // chuỗi: pixelate rồi mirror = áp lần lượt trên CPU (điểm nguồn của lượt sau tra ngược qua lượt trước)
  { const list = [{ id: 'mirror', p: { mode: 4 } }, { id: 'zoomrotate', p: { zoom: 1.5, edge: 1 } }], r = await run(list, [0]); assert.deepEqual(r.bad, []); const f = r.res[0]; let m = 0;
    for (let y = 3; y < H; y += 9) for (let x = 3; x < W; x += 11) {
      const uv = [(x + 0.5) / W, (y + 0.5) / H]; const a = D.apply('zoomrotate', uv, { zoom: 1.5, edge: 1 }, { aspect: ASPECT }), b = D.apply('mirror', a, { mode: 4 }, { aspect: ASPECT });
      const px = at(f, x, y), exR = b[0] * W - 0.5, exG = (b[1] * H - 0.5) * 2;
      const near = [[0.003, 0], [-0.003, 0], [0, 0.003], [0, -0.003]].some(d => { const a2 = D.apply('zoomrotate', [uv[0] + d[0], uv[1] + d[1]], { zoom: 1.5, edge: 1 }, { aspect: ASPECT }), b2 = D.apply('mirror', a2, { mode: 4 }, { aspect: ASPECT }); return Math.abs(b2[0] - b[0]) > 0.02 || Math.abs(b2[1] - b[1]) > 0.04; });
      if (near) continue; assert.ok(Math.abs(px[0] - exR) <= 3 && Math.abs(px[1] - exG) <= 6, 'chuỗi 2 hiệu ứng (' + x + ',' + y + '): ' + px.slice(0, 3) + ' ≠ (' + exR.toFixed(1) + ',' + exG.toFixed(1) + ')'); m++; }
    assert.ok(m > 150, 'chuỗi: đủ điểm so ' + m); }
  await browser.close(); fs.rmSync(dir, { recursive: true, force: true }); assert.deepEqual(errors, []);
  console.log('vfx-distort-a-ui-test: OK (' + n + ' cấu hình, ' + cmp + ' điểm so GPU↔CPU (' + trans + ' trong suốt), lệch tối đa ' + worst.toFixed(2) + ' mức)');
})().catch(e => { console.error(e); process.exit(1); });

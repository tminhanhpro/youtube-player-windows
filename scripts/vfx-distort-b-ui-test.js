'use strict';
// U9.4 (Chromium thật, WebGL2 thật) — 6 hiệu ứng Biến dạng (B): shader dịch được, và kết quả GPU khớp bản tham chiếu CPU (renderer/vfx-distort-b.js) từng điểm ảnh
// với nhiều bộ tham số (ảnh thử 256×128: R = cột, G = 2×hàng → màu đọc ra chính là điểm nguồn); điểm «trong suốt» khớp alpha 0; Rung kiểm ở nhiều thời điểm cố định (drawNow(t));
// chuỗi hai hiệu ứng = áp lần lượt trên CPU. Không có WebGL2 -> BỎ QUA có ghi chú.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { chromium } = require('playwright');
const SRC = path.join(__dirname, '..', 'renderer');
require('../renderer/vfx-distort-a'); const D = require('../renderer/vfx-distort-b');
const W = 256, H = 128, ASPECT = W / H;
const CASES = {
  kaleido: [{}, { segments: 2 }, { segments: 3, angle: 40 }, { segments: 8, zoom: 2 }, { segments: 5, zoom: 0.6, edge: 0 }, { segments: 16, angle: -100, zoom: 1.5, edge: 1 }],
  twirl: [{}, { angle: -300, radius: 0.8 }, { angle: 720, radius: 1.2, cx: 0.3, cy: 0.6 }, { angle: 90, radius: 0.3, edge: 0 }, { angle: 200, radius: 0.5, cx: 0.9, cy: 0.1, edge: 2 }],
  wavewarp: [{ speed: 0 }, { ampx: 0.06, ampy: 0.04, freq: 5, speed: 1 }, { ampx: 0.15, ampy: 0.15, freq: 20, speed: -2, edge: 2 }, { ampx: 0.1, freq: 3, edge: 0 }],
  ripple: [{}, { amp: 0.06, wavelength: 0.12, speed: 1.1, decay: 0.5 }, { amp: 0.08, wavelength: 0.05, speed: -1.5, decay: 5, cx: 0.2, cy: 0.7, edge: 2 }, { amp: 0.05, edge: 0 }],
  fisheye: [{}, { strength: 1, radius: 0.5 }, { strength: -0.8, radius: 0.9 }, { strength: 0.5, radius: 1.5, cx: 0.7, cy: 0.3 }, { strength: 0.7, radius: 0.2, edge: 0 }],
  tunnel: [{}, { arms: 1, depth: 0.3, speed: 1, spin: 0 }, { arms: 5, depth: 0.05, speed: -2, spin: -0.7 }, { arms: 8, depth: 1, speed: 3, spin: 1 }]
};
const TIMES = { wavewarp: [0, 0.137, 0.5, 1.21], ripple: [0, 0.2, 0.77, 1.5], tunnel: [0, 0.31, 0.9, 1.7] };
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vfxe-')), browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 800, height: 400 } }); page.on('pageerror', e => errors.push(String(e)));
  const html = path.join(dir, 'b.html'); fs.writeFileSync(html, '<!doctype html><meta charset="utf-8"><body><div id="stage" style="position:relative;width:512px;height:256px"></div>');
  await page.goto('file://' + html);
  for (const s of ['clipfx-render.js', 'vfx.js', 'vfx-color.js', 'vfx-distort-a.js', 'vfx-distort-b.js']) await page.addScriptTag({ path: path.join(SRC, s) });
  if (!(await page.evaluate(() => sledVfx.supported()))) { console.log('vfx-distort-b-ui-test: BỎ QUA — môi trường chạy test không có WebGL2.'); await browser.close(); return; }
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
  assert.ok(cmp > 4000, 'đã so đủ nhiều điểm: ' + cmp); assert.ok(trans > 50, 'có so điểm trong suốt: ' + trans);
  // hiệu ứng động: các thời điểm khác nhau cho hình khác nhau; cùng thời điểm thì giống hệt
  for (const id of ['wavewarp', 'ripple', 'tunnel']) { const r = await run([{ id, p: id === 'tunnel' ? { speed: 1 } : {} }], [0.2, 0.2, 0.37]); assert.deepEqual(r.res[0].data, r.res[1].data, id + ': cùng t = cùng hình'); assert.notDeepEqual(r.res[0].data, r.res[2].data, id + ': khác t = khác hình'); }
  // chuỗi: twirl rồi fisheye = áp lần lượt trên CPU (điểm nguồn của lượt sau tra ngược qua lượt trước; thứ tự list = lượt 1 trước)
  { const L = [{ id: 'twirl', p: { angle: 150, radius: 0.7, edge: 1 } }, { id: 'fisheye', p: { strength: 0.5, radius: 0.8 } }], r = await run(L, [0]); assert.deepEqual(r.bad, []); const f = r.res[0]; let m = 0;
    const src = uv => { const b = D.apply('fisheye', uv, L[1].p, { aspect: ASPECT }); return b && D.apply('twirl', b, L[0].p, { aspect: ASPECT }); };
    for (let y = 3; y < H; y += 9) for (let x = 3; x < W; x += 11) {
      const uv = [(x + 0.5) / W, (y + 0.5) / H], b = src(uv), px = at(f, x, y), exR = b[0] * W - 0.5, exG = (b[1] * H - 0.5) * 2;
      if ([[0.003, 0], [-0.003, 0], [0, 0.003], [0, -0.003]].some(d => { const b2 = src([uv[0] + d[0], uv[1] + d[1]]); return Math.abs(b2[0] - b[0]) > 0.02 || Math.abs(b2[1] - b[1]) > 0.04; })) continue;
      assert.ok(Math.abs(px[0] - Math.min(255, Math.max(0, exR))) <= 3 && Math.abs(px[1] - Math.min(254, Math.max(0, exG))) <= 6, 'chuỗi 2 hiệu ứng (' + x + ',' + y + '): ' + px.slice(0, 3) + ' ≠ (' + exR.toFixed(1) + ',' + exG.toFixed(1) + ')'); m++; }
    assert.ok(m > 150, 'chuỗi: đủ điểm so ' + m); }
  await browser.close(); fs.rmSync(dir, { recursive: true, force: true }); assert.deepEqual(errors, []);
  console.log('vfx-distort-b-ui-test: OK (' + n + ' cấu hình, ' + cmp + ' điểm so GPU↔CPU (' + trans + ' trong suốt), lệch tối đa ' + worst.toFixed(2) + ' mức)');
})().catch(e => { console.error(e); process.exit(1); });

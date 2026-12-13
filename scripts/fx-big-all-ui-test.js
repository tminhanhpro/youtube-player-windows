'use strict';
// U11.12b (Chromium thật) — TEST TỔNG «LED FX lớn»: CẢ 269 hiệu ứng, MỖI CÁI CHẠY 1 GIÂY trên cửa sổ TV (tv.html, đúng mã thật của Output):
//  · vai trò LỚP PHỦ trên Program, qua đúng kênh của main: LED Effect + Visual LED → `fxov` · LED viền → `fxbd` · Hiệu ứng màn → `fxsc`;
//  · rồi (riêng, không chạy chồng) nếu làm được clip nền (209 mẫu): gắn thành CLIP NỀN vào một khung riêng (ytpFx.mount không env), đo lần nữa;
//  mỗi lần đo: không lỗi vẽ, FPS ≥ 25 (và ≤ 31: trần 30), có hình thật (điểm ảnh khác nhau), CHUYỂN ĐỘNG (khung cách ~500 ms khác nhau), canvas phủ trong suốt ở mẫu LED Effect/viền/màn (còn điểm trong suốt; 5 nền Visual LED vẽ đục), clip nền đục kín.
// Chạy hết ~8 phút (CPU, không GPU). Chạy một phần: FXALL_SLICE=k/n (ví dụ FXALL_SLICE=0/4 … 3/4) — mỗi phần lấy các hiệu ứng có chỉ số % n == k.
// Cuối bài: kiểm gỡ sạch (không còn canvas/hẹn khung) + không lỗi JS.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const m = /^(\d+)\/(\d+)$/.exec(process.env.FXALL_SLICE || '0/1'); const SK = m ? +m[1] : 0, SN = m ? Math.max(1, +m[2]) : 1;
(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('console', x => { if (x.type() === 'error') errors.push(x.text()); });
  await page.addInitScript(() => { const h = {}; window.__emit = (c, d) => (h[c] || []).forEach(f => f(d)); window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: async mm => (/Get$/.test(mm) ? { on: false } : null) }; });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html')); await page.waitForTimeout(400);
  await page.evaluate(() => { const d = document.createElement('div'); d.id = 'clipHost'; d.style.cssText = 'position:fixed;right:0;bottom:0;width:320px;height:180px;z-index:1;overflow:hidden'; document.body.appendChild(d); });
  const all = await page.evaluate(() => {
    const V = window.ytpFx.visualList(), O = window.ytpFx.overlayList();
    return V.map(d => ({ id: d.id, layer: 'fxov', box: 'fxovbox', tab: 'Visual LED' })).concat(O.map(d => ({ id: d.id, layer: d.tab === 'LED viền' ? 'fxbd' : d.tab === 'Hiệu ứng màn' ? 'fxsc' : 'fxov', box: d.tab === 'LED viền' ? 'fxbdbox' : d.tab === 'Hiệu ứng màn' ? 'fxscbox' : 'fxovbox', tab: d.tab || 'LED Effect' })))
      .map(x => ({ ...x, clip: window.ytpFx.canClip(x.id), color: window.ytpFx.get(x.id).color }));
  });
  assert.equal(all.length, 269, 'đủ 269 hiệu ứng'); assert.equal(all.filter(x => x.clip).length, 209, '209 mẫu làm được clip nền');
  const mine = all.filter((_, i) => i % SN === SK);
  const sig = (sel) => page.evaluate(s => { const c = document.querySelector(s); if (!c) return null; const W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data; let op = 0, clear = 0, h = 0; for (let i = 3; i < d.length; i += 4) { if (d[i] > 20) { op++; h = (h * 31 + (i >> 2) + (d[i - 3] >> 2) * 7 + (d[i - 2] >> 2) * 13 + (d[i - 1] >> 2) * 17) >>> 0; } else clear++; } return { op, clear, h }; }, sel);
  const fpsOv = {}, fpsClip = {}; let n = 0;
  for (const x of mine) {
    const tag = x.id + ' (' + x.tab + ')';
    // ---- vai trò 1: LỚP PHỦ trên Program (đo RIÊNG, không chạy chồng với vai trò clip nền: Chromium của môi trường test vẽ bằng CPU, hai canvas cùng lúc làm FPS rơi ~⅔)
    await page.evaluate(([e]) => window.__emit(e.layer, { on: true, fx: e.id, density: 1, speed: 1, color: e.color, n: 1 }), [x]);
    await page.waitForTimeout(500);
    const sel = '#' + x.box + ' canvas', sa = [];   // lấy mẫu cách ~130 ms (mẫu «Hiệu ứng màn» như loé chỉ sáng từng lúc nên không thể chỉ nhìn một khung)
    for (let k = 0; k < 4; k++) { sa.push(await sig(sel)); await page.waitForTimeout(130); }
    if (x.tab === 'Hiệu ứng màn') for (let k = 0; k < 14 && Math.max(...sa.map(q => q.op)) <= 40; k++) { sa.push(await sig(sel)); await page.waitForTimeout(170); }   // loé sáng ≤ 3 lần/giây, có mẫu chỉ loé từng quãng: đợi tới khi thấy
    const inf = await page.evaluate(l => (0, eval)(l).info(), x.layer);
    const maxOp = Math.max(...sa.map(q => q.op)), anyClear = Math.max(...sa.map(q => q.clear)), moving = new Set(sa.map(q => q.h)).size;
    assert.equal(inf.fx, x.id, tag + ': đúng hiệu ứng'); assert.ok(inf.running, tag + ': lớp phủ đang chạy'); assert.equal(inf.error || '', '', tag + ': không lỗi vẽ (phủ)');
    assert.ok(inf.fps >= 25 && inf.fps <= 31, tag + ' (phủ): FPS ' + inf.fps + ' trong 25–31');
    assert.ok(maxOp > 40, tag + ' (phủ): có lúc nhìn thấy (' + maxOp + ' điểm)');
    if (x.tab === 'Hiệu ứng màn' && /^mn_(loe|sac)_/.test(x.id)) { /* loé / chuyển sắc phủ cả khung bằng lớp màu rất nhẹ (alpha ≤ 0,35, kiểm ở fx-screen-ui-test) */ } else if (x.tab !== 'Visual LED') assert.ok(anyClear > 0, tag + ' (phủ): còn điểm trong suốt'); else assert.ok(sa[0].op > sa[0].clear, tag + ' (phủ): nền Visual LED vẽ ĐỤC (cửa sổ hoà «screen»)');
    assert.ok(moving >= 2, tag + ' (phủ): CHUYỂN ĐỘNG (' + moving + ' khung khác nhau)');
    fpsOv[x.id] = inf.fps;
    await page.evaluate(l => window.__emit(l, { on: false }), x.layer);
    // ---- vai trò 2: CLIP NỀN (209 mẫu): ytpFx.mount không env, vẽ đục kín khung
    if (x.clip) {
      await page.evaluate(([e]) => { window.__m = window.ytpFx.mount(document.getElementById('clipHost'), e.id, { color: e.color }); }, [x]);
      await page.waitForTimeout(400);
      const sc = []; for (let k = 0; k < 3; k++) { sc.push(await sig('#clipHost canvas')); await page.waitForTimeout(130); }
      const ci = await page.evaluate(() => window.__m.info()), c0 = sc[0];
      assert.equal(ci.error, '', tag + ': không lỗi vẽ (clip nền)'); assert.ok(ci.fps >= 25 && ci.fps <= 31, tag + ' (clip nền): FPS ' + ci.fps + ' trong 25–31');
      assert.ok(c0.op > c0.clear * 5, tag + ' (clip nền): đục, phủ kín (' + c0.op + ' đục / ' + c0.clear + ' trong suốt)');
      assert.ok(new Set(sc.map(q => q.h)).size >= 2, tag + ' (clip nền): CHUYỂN ĐỘNG'); fpsClip[x.id] = ci.fps;
      await page.evaluate(() => { window.__m.destroy(); window.__m = null; });
    }
    n++;
  }
  await page.waitForTimeout(250);
  const rest = await page.evaluate(() => ({ cv: document.querySelectorAll('#fxovbox canvas, #fxbdbox canvas, #fxscbox canvas, #clipHost canvas').length, hidden: ['fxovbox', 'fxbdbox', 'fxscbox'].every(i => document.getElementById(i).hidden) }));
  assert.equal(rest.cv, 0, 'tắt hết thì không còn canvas'); assert.ok(rest.hidden, 'tắt hết thì 3 lớp phủ ẩn');
  assert.deepEqual(errors, [], errors.join(' | ')); await browser.close();
  const r = o => { const v = Object.values(o); return v.length ? Math.min(...v) + '–' + Math.max(...v) : '—'; };
  console.log('fx-big-all-ui-test (U11.12b): OK · phần ' + SK + '/' + SN + ' · ' + n + ' hiệu ứng (phủ FPS ' + r(fpsOv) + '; ' + Object.keys(fpsClip).length + ' làm clip nền, FPS ' + r(fpsClip) + ')');
})().catch(e => { console.error(e); process.exit(1); });

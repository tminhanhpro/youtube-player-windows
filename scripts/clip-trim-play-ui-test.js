'use strict';
// U10.3b (Chromium thật, tv.html) — bộ phát theo điểm vào/ra chạy thật trên cửa sổ Output (Program) và lớp SMIX, với file .webm thật dựng bằng ffmpeg:
//  1) Program, clip LẶP cắt 2–3.5 s: bắt đầu ở điểm vào, không bao giờ vượt quá điểm ra, có lặp về điểm vào, không báo `mixer-ended`;
//  2) Program, clip KHÔNG lặp cắt 1–2 s: dừng ở điểm ra, đúng 1 lần `mixer-ended` (Tự chạy dùng sự kiện này), video tạm dừng;
//  3) sửa trim của clip ĐANG CHẠY (restyle) → đổi tại chỗ (cùng phần tử), nằm ngoài khoảng mới thì nhảy về điểm vào; bỏ trim → chạy hết clip như cũ;
//  4) SMIX: lớp có trim lặp trong khoảng, lớp không lặp dừng ở điểm ra.
// Máy không có ffmpeg: ghi chú và bỏ qua (không đỏ).
const { chromium } = require('playwright');
const path = require('path'), os = require('os'), fs = require('fs'), assert = require('assert'), { spawnSync } = require('child_process');

(async () => {
  const file = path.join(os.tmpdir(), 'trim-play-test-' + process.pid + '.webm');
  const ff = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=duration=8:size=160x90:rate=15', '-c:v', 'libvpx', '-b:v', '300k', '-g', '15', '-an', file]);
  if (ff.status !== 0 || !fs.existsSync(file)) { console.log('clip-trim-play-ui-test: BỎ QUA (máy kiểm không có ffmpeg/libvpx để dựng video thử)'); return; }
  const url = 'file://' + file.replace(/\\/g, '/');
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const h = {}; window.__sent = [];
    window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
    window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: (c, d) => { window.__sent.push([c, d]); }, call: async () => null };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html'));
  await page.waitForTimeout(250);
  const emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
  const prog = () => page.evaluate(() => {
    const vs = [...document.querySelectorAll('.mx-layer>video')].filter(v => !v.closest('#kmixbox')), v = vs[vs.length - 1];
    if (!v) return null; if (!v.__mark) v.__mark = Math.random();
    return { n: vs.length, mark: v.__mark, t: v.currentTime, paused: v.paused, loop: v.loop, trimEnded: v.dataset.trimEnded || '', ready: v.readyState };
  });
  const endedCount = () => page.evaluate(() => window.__sent.filter(s => s[0] === 'mixer-ended').length);
  const sample = async (ms, step) => { const out = []; for (let t = 0; t <= ms; t += step) { out.push(await prog()); await page.waitForTimeout(step); } return out.filter(Boolean); };
  const base = { id: 'c1', name: 'Thử', kind: 'video', url, loop: true, audio: false };

  // 1) Program lặp có cắt
  await emit('mixer', { type: 'cut', clip: { ...base, trim: { in: 2, out: 3.5 } } });
  await page.waitForFunction(() => { const v = document.querySelector('.mx-layer>video'); return v && v.readyState >= 2; }, null, { timeout: 8000 });
  const s1 = await sample(3800, 100);
  assert.ok(s1[0].t >= 1.9, 'bắt đầu ở điểm vào: ' + s1[0].t); assert.equal(s1[0].loop, false, 'el.loop tắt (bộ phát tự lặp)');
  assert.ok(s1.every(s => s.t >= 1.9 && s.t <= 3.75), 'luôn nằm trong [vào, ra]: ' + JSON.stringify(s1.map(s => +s.t.toFixed(2))));
  assert.ok(s1.some((s, i) => i && s.t < s1[i - 1].t - 0.5), 'có lặp về điểm vào');
  assert.equal(await endedCount(), 0, 'clip lặp: không báo mixer-ended'); assert.equal(s1.every(s => !s.paused), true, 'không tạm dừng');

  // 1b) chỉ có điểm vào, lặp: hết clip THẬT → về điểm vào, mixer KHÔNG báo Tự chạy «đã hết»
  await emit('mixer', { type: 'toK', trans: { type: 'cut', ms: 0 } }); await page.waitForTimeout(150);
  await emit('mixer', { type: 'cut', clip: { ...base, id: 'c3', trim: { in: 6.5 } } });
  await page.waitForFunction(() => { const v = [...document.querySelectorAll('.mx-layer>video')].pop(); return v && v.readyState >= 2; }, null, { timeout: 8000 });
  const s1b = await sample(3200, 100);
  assert.ok(s1b.every(s => s.t >= 6.4), 'không bao giờ về trước điểm vào: ' + JSON.stringify(s1b.map(s => +s.t.toFixed(2)))); assert.ok(s1b.some((s, i) => i && s.t < s1b[i - 1].t - 0.5), 'hết clip thật → lặp về điểm vào');
  assert.equal(await endedCount(), 0, 'lặp: không báo mixer-ended dù trình duyệt có bắn `ended`');
  await emit('mixer', { type: 'toK', trans: { type: 'cut', ms: 0 } }); await page.waitForTimeout(150);
  await emit('mixer', { type: 'cut', clip: { ...base, trim: { in: 2, out: 3.5 } } });
  await page.waitForFunction(() => { const v = [...document.querySelectorAll('.mx-layer>video')].pop(); return v && v.readyState >= 2; }, null, { timeout: 8000 });
  await page.waitForTimeout(300);

  // 3) sửa trim tại chỗ
  const p0 = await prog();
  await emit('mixer', { type: 'restyle', clip: { ...base, trim: { in: 5, out: 6 } } }); await page.waitForTimeout(400);
  const p1 = await prog(); assert.equal(p1.mark, p0.mark, 'cùng phần tử video'); assert.equal(p1.n, 1);
  assert.ok(p1.t >= 4.9 && p1.t <= 6.1, 'ngoài khoảng mới → nhảy về điểm vào mới: ' + p1.t);
  await emit('mixer', { type: 'restyle', clip: { ...base } }); await page.waitForTimeout(100);
  const p2 = await prog(); assert.equal(p2.mark, p0.mark); assert.equal(p2.loop, true, 'bỏ trim: trả cờ lặp gốc');
  await page.waitForFunction(() => { const v = [...document.querySelectorAll('.mx-layer>video')].pop(); return v && v.currentTime > 6.3; }, null, { timeout: 6000 });
  await emit('mixer', { type: 'toK', trans: { type: 'cut', ms: 0 } }); await page.waitForTimeout(150);

  // 2) Program KHÔNG lặp có cắt
  await page.evaluate(() => { window.__sent.length = 0; });
  await emit('mixer', { type: 'cut', clip: { ...base, id: 'c2', loop: false, trim: { in: 1, out: 2 } } });
  await page.waitForFunction(() => { const v = [...document.querySelectorAll('.mx-layer>video')].pop(); return v && v.readyState >= 2; }, null, { timeout: 8000 });
  const t0 = await prog(); assert.ok(t0.t >= 0.9 && t0.t < 1.6, 'bắt đầu ở điểm vào: ' + t0.t);
  await page.waitForFunction(() => window.__sent.some(s => s[0] === 'mixer-ended'), null, { timeout: 6000 });
  await page.waitForTimeout(600);
  const e1 = await prog(); assert.equal(await endedCount(), 1, 'đúng 1 lần mixer-ended'); assert.equal(e1.paused, true, 'tạm dừng ở điểm ra'); assert.ok(e1.t >= 1.9 && e1.t <= 2.2, 'đứng ở điểm ra: ' + e1.t); assert.equal(e1.trimEnded, '1');
  assert.equal(await page.evaluate(() => window.__sent.find(s => s[0] === 'mixer-ended')[1].clipId), 'c2');
  await emit('mixer', { type: 'toK', trans: { type: 'cut', ms: 0 } }); await page.waitForTimeout(150);

  // 4) SMIX
  await emit('mode', 'SMIX').catch(() => {});
  const plan = (loop, trim) => ({ active: true, layers: [{ id: 'L1', index: 0, state: 'play', opacity: 1, blend: 'normal', clip: { ...base, id: 'k1', loop, trim } }] });
  await emit('kmix-render', plan(true, { in: 2, out: 3.2 }));
  await page.waitForFunction(() => { const v = document.querySelector('#kmixbox video'); return v && v.readyState >= 2; }, null, { timeout: 8000 });
  const kx = () => page.evaluate(() => { const v = document.querySelector('#kmixbox video'); return v ? { t: v.currentTime, paused: v.paused, trimEnded: v.dataset.trimEnded || '', mark: v.__mark || (v.__mark = Math.random()) } : null; });
  const ks = []; for (let i = 0; i < 28; i++) { ks.push(await kx()); await page.waitForTimeout(100); }
  assert.ok(ks.every(s => s.t >= 1.9 && s.t <= 3.4), 'SMIX lặp trong khoảng: ' + JSON.stringify(ks.map(s => +s.t.toFixed(2)))); assert.ok(ks.some((s, i) => i && s.t < ks[i - 1].t - 0.5), 'SMIX có lặp về điểm vào');
  const km = ks[0].mark;
  await emit('kmix-render', plan(true, { in: 5, out: 6 })); await page.waitForTimeout(500);
  const k1 = await kx(); assert.equal(k1.mark, km, 'SMIX đổi trim tại chỗ (cùng video)'); assert.ok(k1.t >= 4.9 && k1.t <= 6.1, 'SMIX nhảy về điểm vào mới: ' + k1.t);
  await emit('kmix-render', plan(false, { in: 5, out: 6 })); await page.waitForTimeout(1800);   // đổi sang KHÔNG lặp: tới điểm ra thì dừng
  const k2 = await kx(); assert.equal(k2.paused, true, 'SMIX không lặp: dừng ở điểm ra'); assert.ok(k2.t >= 5.9 && k2.t <= 6.2, 'đứng ở điểm ra: ' + k2.t); assert.equal(k2.trimEnded, '1');

  assert.deepEqual(errors, [], 'không lỗi trang');
  await browser.close(); try { fs.unlinkSync(file); } catch (e) { /* ignore */ }
  console.log('clip-trim-play-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

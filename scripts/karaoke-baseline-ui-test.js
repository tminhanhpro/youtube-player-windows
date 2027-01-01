'use strict';
// R15 (Chromium thật) — KARAOKE = giao diện cũ, bất di bất dịch. So danh sách phần tử ĐANG HIỆN (id + vị trí/kích thước làm tròn) ở 1920×1080 và 1366×768
// với đường chuẩn docs/nghiem-thu/karaoke-baseline/karaoke-baseline.json. Đỏ = có phần tử mới hiện ra / mất / xê dịch ở KARAOKE (chưa được tick bước).
//   node scripts/karaoke-baseline-ui-test.js            so với đường chuẩn
//   node scripts/karaoke-baseline-ui-test.js --update   chụp lại đường chuẩn + ảnh (CHỈ khi sửa lỗi có chủ đích và đã ghi vào nhật ký plan)
// Đường chuẩn hiện tại lấy từ bản UX.4a (KARAOKE vốn phải giống hệt bản U3.3 theo R1; zip U3.3 không còn để đối chiếu trực tiếp — ghi trong nhật ký).
const fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const DIR = path.join(__dirname, '..', 'docs', 'nghiem-thu', 'karaoke-baseline'), FILE = path.join(DIR, 'karaoke-baseline.json');
const SIZES = [[1920, 1080], [1366, 768]], update = process.argv.includes('--update'), TOL = 1;
(async () => {
  const browser = await chromium.launch(), errors = [], out = {};
  for (const [w, h] of SIZES) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
    await page.addInitScript(() => {
      const hd = {}; window.__emit = (c, d) => (hd[c] || []).forEach(f => f(d));
      window.ytp = { on: (c, cb) => { (hd[c] = hd[c] || []).push(cb); return () => {}; }, send() {}, call: async (n, a) => n === 'initial' ? { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } } : n === 'getMode' ? 'KARAOKE' : n === 'setScreen' ? a[0] : n === 'getScreen' ? 'LIVE' : n === 'getSettings' ? { tvOutput: 'AUTO' } : null };
    });
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
    await page.evaluate(() => window.__emit('state', { snap: { state: 'IDLE', nowPlaying: null, positionMs: 0, durationMs: 0, karaoke: true, netWait: false, dlVer: 0, queue: [], searchFilters: [] }, info: { ip: '1.2.3.4', port: 8080, qr: null, host: '', remoteConnected: false, who: null, net: { text: 'Wi-Fi', icon: 'wifi' }, cfg: { gridCols: 3, fullscreenSec: 0, qrHidden: false, maxHeight: 720, backend: 'AUTO' } }, ui: {} }));
    await page.waitForTimeout(400);
    // Đồng hồ đổi bề rộng theo giờ chạy, dòng «điện thoại» đổi theo phông của máy chạy test: ghim hai ô này bằng bề rộng trong đường chuẩn để chỉ bắt thay đổi bố cục thật.
    if (!update) {
      const ref = JSON.parse(fs.readFileSync(FILE, 'utf8')).sizes[w + 'x' + h].filter(x => x[0] === '#clock' || x[0] === '#remote');
      await page.addStyleTag({ content: ref.map(x => x[0] + '{box-sizing:border-box!important;width:' + x[3] + 'px!important;min-width:' + x[3] + 'px!important;max-width:' + x[3] + 'px!important;flex:none!important;overflow:hidden!important;white-space:nowrap!important}').join('') });
    }
    out[w + 'x' + h] = await page.evaluate(() => {
      const r = [], seen = new Set();
      for (const e of document.querySelectorAll('body *')) {
        const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || e.hidden || !e.offsetParent && cs.position !== 'fixed') continue;
        const b = e.getBoundingClientRect(); if (b.width < 1 || b.height < 1) continue;
        const key = e.id ? '#' + e.id : (/^(BUTTON|INPUT|SELECT|TEXTAREA|A)$/.test(e.tagName) ? e.tagName.toLowerCase() + (e.dataset && e.dataset.cmd ? '[' + e.dataset.cmd + ']' : '') + '.' + String(e.className).trim().replace(/\s+/g, '.') + ':' + (e.textContent || '').trim().slice(0, 24) : '');
        if (!key) continue; let k = key, n = 1; while (seen.has(k)) k = key + '~' + (++n); seen.add(k);
        r.push([k, Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]);
      }
      return r;
    });
    if (update) { fs.mkdirSync(DIR, { recursive: true }); await page.screenshot({ path: path.join(DIR, 'karaoke-' + w + 'x' + h + '.png') }); }
    await page.close();
  }
  await browser.close(); assert.deepEqual(errors, [], 'không lỗi JS / hộp thoại');
  if (update) { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify({ note: 'Đường chuẩn KARAOKE (R15) — phần tử đang hiện + vị trí/kích thước', source: 'bản UX.4a (R1: bằng bản U3.3)', sizes: out }, null, 1) + '\n'); console.log('karaoke-baseline: đã ghi đường chuẩn (' + Object.values(out).map(a => a.length).join(' + ') + ' phần tử)'); return; }
  assert.ok(fs.existsSync(FILE), 'thiếu đường chuẩn: chạy với --update một lần'); const base = JSON.parse(fs.readFileSync(FILE, 'utf8')).sizes;
  for (const sz of Object.keys(out)) {
    const A = new Map(base[sz].map(x => [x[0], x])), B = new Map(out[sz].map(x => [x[0], x]));
    const added = [...B.keys()].filter(k => !A.has(k)), gone = [...A.keys()].filter(k => !B.has(k));
    assert.deepEqual(added, [], sz + ': KARAOKE có phần tử MỚI hiện ra (vi phạm R15): ' + added.join(', ')); assert.deepEqual(gone, [], sz + ': KARAOKE mất phần tử: ' + gone.join(', '));
    const moved = []; for (const [k, a] of A) { const b = B.get(k); if (b.slice(1).some((v, i) => Math.abs(v - a[i + 1]) > TOL)) moved.push(k + ' ' + a.slice(1) + ' → ' + b.slice(1)); }
    assert.deepEqual(moved, [], sz + ': KARAOKE có phần tử xê dịch / đổi cỡ: ' + moved.slice(0, 6).join(' | '));
  }
  console.log('karaoke-baseline-ui-test: OK (' + Object.entries(out).map(([k, v]) => k + ': ' + v.length + ' phần tử').join(', ') + ')');
})().catch(e => { console.error(e); process.exit(1); });

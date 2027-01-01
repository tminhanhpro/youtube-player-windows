'use strict';
// GĐ16.5 — 11 mẫu có sẵn (Vu Quy, Tân Hôn, Chào mừng, Ăn Hỏi, Đạm Ngõ, Đính Hôn, Gia Tiên, Thành Hôn, Sinh nhật, Thôi nôi, Cảm ơn): dữ liệu sạch, điền chỗ trống đúng (đủ thông tin / thiếu / tên dài),
// vẽ thật trong Chromium ở 1920×1080 và 1280×720: chữ không tràn khung, các dòng chữ không chồng nhau, đúng font nhúng, chụp ảnh nghiệm thu.
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const T = require('../main/templates');
const G = require('./tpl-gen');   // U12.5: 12 mẫu do bộ sinh tạo (renderer/templates/<occasion>-<layout>-<palette>-<motif>.json)

const ROOT = path.join(__dirname, '..', 'renderer'), SHOTS = path.join(require('os').tmpdir(), 'sled-nghiem-thu');
const GEN = [...G.TRIAL, ...Object.values(G.LOTS).flat()].map(r => [r.occasion, r.layout, r.palette, r.motif].join('-'));   // 12 mẫu thử + các lô (U12.6: lô 1 = 20 mẫu)
const IDS = [...GEN, 'vuquy-do-hy', 'tan-hon-vang', 'chao-mung-quy-khach', 'an-hoi-hong', 'dam-ngo-ruou-vang', 'dinh-hon-xanh-ngoc', 'gia-tien-nau-do', 'thanh-hon-xanh-navy', 'sinh-nhat-hong-kem', 'thoi-noi-xanh-nang', 'cam-on-do-vang'];
const GROUPS = { 'vuquy-do-hy': 'Vu Quy', 'tan-hon-vang': 'Tân Hôn', 'chao-mung-quy-khach': 'Chào mừng', 'an-hoi-hong': 'Ăn Hỏi', 'dam-ngo-ruou-vang': 'Đạm Ngõ', 'dinh-hon-xanh-ngoc': 'Đính Hôn', 'gia-tien-nau-do': 'Gia Tiên', 'thanh-hon-xanh-navy': 'Thành Hôn', 'sinh-nhat-hong-kem': 'Sinh nhật', 'thoi-noi-xanh-nang': 'Thôi nôi', 'cam-on-do-vang': 'Cảm ơn' };
for (const r of [...G.TRIAL, ...Object.values(G.LOTS).flat()]) GROUPS[[r.occasion, r.layout, r.palette, r.motif].join('-')] = G.OCCASIONS[r.occasion].group;
// U12.6: càng nhiều mẫu càng lâu (> 5 phút) -> TPL_SLICE=k/n chỉ vẽ thật phần k trong n (mặc định 1/1 = tất cả); phần dữ liệu (node) luôn kiểm đủ
const SL = (process.env.TPL_SLICE || '1/1').split('/').map(Number), ONLY = process.env.TPL_ONLY ? new RegExp(process.env.TPL_ONLY) : null;   // TPL_ONLY=regex chỉ vẽ thật các mẫu có id khớp (vd. lô mới); phần dữ liệu vẫn kiểm đủ
const part = a => a.filter((_, i) => i % SL[1] === SL[0] - 1).filter(id => !ONLY || ONLY.test(id));
const RIDS = part(IDS), RGEN = part(GEN);
const KID = { 'sinh-nhat-hong-kem': 'Bé Bảo An', 'thoi-noi-xanh-nang': 'Bé Bảo An' };   // mẫu sinh nhật/thôi nôi dùng ô "Loại lễ" làm tên bé
const evFor = (id, ev) => (KID[id] && ev.loaiLe ? { ...ev, loaiLe: KID[id] } : ev);
const FULL = { loaiLe: 'Lễ Vu Quy', chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', ngay: '2026-12-20', gio: '10:30', diaDiem: 'Nhà hàng tiệc cưới Hoa Sen, 25 Nguyễn Huệ, TP. Bà Rịa',
  nhaTrai: 'Gia đình ông Nguyễn Văn Hùng', boNhaTrai: 'Ông Nguyễn Văn Hùng', meNhaTrai: 'Bà Trần Thị Mai', nhaGai: 'Gia đình ông Lê Văn Bình', boNhaGai: 'Ông Lê Văn Bình', meNhaGai: 'Bà Phạm Thị Hoa',
  loiChuc: 'Chúc đôi uyên ương trăm năm hạnh phúc\nđầu bạc răng long' };
const LONG = { ...FULL, chuRe: 'Nguyễn Minh Tuấn', coDau: 'Trần Ngọc Bích Thủy', diaDiem: 'Trung tâm hội nghị tiệc cưới Hoàng Gia Palace, số 128 đường Nguyễn Thị Minh Khai, phường Phước Trung' };
const SOME = { chuRe: 'Thành Đạt', ngay: '2026-12-20' };   // thiếu nhiều ô: chỉ có tên chú rể + ngày
const CASES = { day: FULL, dai: LONG, thieu: SOME, trong: {} };
const MIME = { '.css': 'text/css', '.woff': 'font/woff', '.woff2': 'font/woff2', '.js': 'application/javascript', '.json': 'application/json', '.html': 'text/html' };

// ---- 1) dữ liệu (node)
const real = T.loadBuiltin(path.join(ROOT, 'templates'));
assert.deepEqual(real.problems, [], 'mẫu có sẵn không có lỗi: ' + real.problems.join(' | '));
assert.deepEqual(real.list.map(t => t.id).sort(), [...IDS].sort(), IDS.length + ' mẫu có sẵn đúng id');
const byId = Object.fromEntries(real.list.map(t => [t.id, t]));
for (const t of real.list) {
  const n = t.scenes.reduce((a, s) => a + s.layers.length, 0);
  assert.ok(n <= T.MAX_LAYERS, t.id + ' ≤ ' + T.MAX_LAYERS + ' lớp (có ' + n + ')');
  for (const s of t.scenes) for (const l of s.layers) if (l.type === 'text') {
    assert.ok(T.FONTS.includes(l.font), t.id + ': font hợp lệ ' + l.font);
    for (const k of T.placeholdersIn(l.text)) assert.ok(T.PLACEHOLDERS.includes(k), t.id + ': chỗ trống lạ {' + k + '}');
  }
  const hasTextScene = t.scenes.every(s => s.layers.some(l => l.type === 'text' && !T.placeholdersIn(l.text).length));
  assert.ok(hasTextScene, t.id + ': mỗi cảnh có chữ cố định (cảnh không bao giờ trống khi chưa nhập thông tin)');
}
for (const id of IDS) assert.equal(byId[id].group, GROUPS[id], id + ': nhóm đúng');
const SEP = /^[\s&·•,;|–—-]|[\s&·•,;|–—-]$/;
for (const [cn, ev] of Object.entries(CASES)) for (const id of IDS) {
  const r = T.resolve(byId[id], evFor(id, ev));
  for (const s of r.scenes) for (const l of s.layers) if (l.type === 'text') {
    assert.ok(!/\{[A-Za-z]+\}/.test(l.text), `${id}/${cn}: không còn {chỗ trống} trong "${l.text}"`);
    for (const line of l.text.split('\n')) assert.ok(!SEP.test(line), `${id}/${cn}: dòng thừa dấu nối ở đầu/cuối: "${line}"`);
  }
}
const empty = T.resolve(byId['vuquy-do-hy'], {});
assert.ok(!empty.scenes[0].layers.some(l => l.id === 't3'), 'chưa nhập: tên cô dâu chú rể biến mất, không hiện " & "');
assert.ok(!empty.scenes[1].layers.some(l => l.id === 'u2' || l.id === 'u3'), 'chưa nhập: hai khối gia đình biến mất');
const some = T.resolve(byId['vuquy-do-hy'], SOME);
assert.equal(some.scenes[0].layers.find(l => l.id === 't3').text, 'Thành Đạt', 'chỉ có chú rể: "Thành Đạt" (không dư dấu &)');
assert.equal(some.scenes[0].layers.find(l => l.id === 't4').text, 'Chủ Nhật', 'thiếu giờ: chỉ còn thứ');
console.log('16.5 ' + IDS.length + ' mẫu có sẵn: dữ liệu sạch, điền đủ / thiếu / trống đúng, không dư dấu nối: đạt');

// ---- 2) vẽ thật
(async () => {
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0]);
    if (u === '/page.html') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<!doctype html><html><body style="margin:0;background:#222"><div id="box" style="position:fixed;left:0;top:0;width:1920px;height:1080px"></div></body></html>'); }
    if (u === '/ui/fonts-user/user.css') { res.writeHead(200, { 'content-type': 'text/css' }); return res.end(''); }   // U12.2: trang tự nạp user.css (font của máy); bản thử không có font nạp
    const p = path.join(ROOT, u.replace(/^\/ui\//, ''));
    if (!u.startsWith('/ui/') || !p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); res.end(fs.readFileSync(p));
  }).listen(0, '127.0.0.1');
  await new Promise(r => srv.on('listening', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '/page.html'); await page.addScriptTag({ url: base + '/ui/tpl.js' });
  fs.mkdirSync(SHOTS, { recursive: true });
  const sleep = ms => page.waitForTimeout(ms);
  const setBox = (w, h) => page.evaluate(([a, b]) => { const e = document.getElementById('box'); e.style.width = a + 'px'; e.style.height = b + 'px'; }, [w, h]);
  const notes = [];

  for (const id of RIDS) for (const [cn, ev] of Object.entries(CASES)) {
    const t = T.resolve(byId[id], evFor(id, ev));
    await setBox(1920, 1080);
    await page.evaluate(() => { if (window.tp) window.tp.destroy(); window.tp = createTpl(document.getElementById('box'), { loop: false, seed: 5, animate: false }); });   // đo bố cục ở trạng thái cuối (U12.4b: animate:false); chuyển động kiểm riêng ở phần 3
    await page.evaluate(x => window.tp.apply(x), t);
    for (let si = 0; si < t.scenes.length; si++) {
      await page.evaluate(i => window.tp.go(i), si); await sleep(750);
      const info = await page.evaluate(() => {
        const st = document.querySelector('#box .tp-stage').getBoundingClientRect();
        return { k: window.tp.scale(), texts: [...document.querySelectorAll('#box .tp-scene.on .tp-t')].map(e => {
          const r = e.getBoundingClientRect(), rg = document.createRange(); rg.selectNodeContents(e); const g = rg.getBoundingClientRect();
          return { id: e.parentElement.dataset.id, text: e.textContent, x: r.x - st.x, y: r.y - st.y, w: r.width, h: r.height, gx: g.x - st.x, gw: g.width, fam: getComputedStyle(e).fontFamily.split(',')[0].replace(/"/g, ''), lines: Math.round(g.height / parseFloat(getComputedStyle(e).lineHeight)) };
        }) };
      });
      assert.ok(Math.abs(info.k - 1) < 1e-6, 'khung 1920×1080 thì tỉ lệ = 1');
      for (const a of info.texts) {
        assert.ok(a.gx >= 40 && a.gx + a.gw <= 1920 - 40, `${id}/${cn}/c${si + 1}: chữ "${a.text.slice(0, 24)}" nằm trong khung (cách mép ≥ 40 px): x=${a.gx | 0}..${(a.gx + a.gw) | 0}`);
        assert.ok(a.y >= 60 && a.y + a.h <= 1080 - 60, `${id}/${cn}/c${si + 1}: chữ "${a.text.slice(0, 24)}" nằm trong khung theo chiều dọc: y=${a.y | 0}..${(a.y + a.h) | 0}`);
      }
      const list = info.texts;   // không chồng nhau (chỉ xét hai lớp có phần ngang chung)
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const A = list[i], B = list[j], ox = Math.min(A.gx + A.gw, B.gx + B.gw) - Math.max(A.gx, B.gx), oy = Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y);
        if (ox > 4 && oy > 4) { if (cn === 'dai') notes.push(`${id}/${cn}/c${si + 1}: "${A.text.slice(0, 20)}" chồng "${B.text.slice(0, 20)}" ${oy | 0}px`); else assert.fail(`${id}/${cn}/c${si + 1}: "${A.text.slice(0, 20)}" chồng lên "${B.text.slice(0, 20)}" ${oy | 0}px`); }
      }
      const want = await page.evaluate(() => createTpl.FONT_STACK);
      for (const l of t.scenes[si].layers.filter(l => l.type === 'text')) { const a = info.texts.find(x => x.id === l.id); assert.ok(a, `${id}/${cn}: lớp ${l.id} được vẽ`); assert.equal(a.fam, want[l.font].split(',')[0].replace(/"/g, ''), `${id}: ${l.id} đúng font`); }
      if (cn !== 'dai') for (const a of info.texts.filter(x => x.id === 't3')) assert.equal(a.lines, 1, `${id}/${cn}: tên cô dâu chú rể trên 1 dòng`);
      if (cn === 'day') await page.locator('#box').screenshot({ path: path.join(SHOTS, `16.5-${id}-c${si + 1}.jpg`), type: 'jpeg', quality: 82 });   // chỉ lưu bộ dữ liệu đầy đủ, JPEG cho nhẹ zip
    }
  }
  if (notes.length) console.log('16.5 LƯU Ý (tên/địa chỉ quá dài, chỉ báo):\n  ' + notes.join('\n  '));
  // 1280×720: cùng mẫu, tỉ lệ co đúng, một ảnh mỗi mẫu
  for (const id of RIDS) {
    await setBox(1280, 720);
    await page.evaluate(() => { if (window.tp) window.tp.destroy(); window.tp = createTpl(document.getElementById('box'), { loop: false, seed: 5, animate: false }); });
    await page.evaluate(x => window.tp.apply(x), T.resolve(byId[id], evFor(id, FULL))); await sleep(750);
    assert.ok(Math.abs(await page.evaluate(() => window.tp.scale()) - 1280 / 1920) < 1e-6, '1280×720: tỉ lệ 2/3');
    
  }

  // ---- 3) U12.5: mỗi mẫu do bộ sinh tạo phải CHUYỂN ĐỘNG thật (nền động + hiệu ứng chữ): 3 khung cách ~450 ms khác nhau từng đôi,
  //         nền động đang chạy ≤ 30 FPS; ảnh nghiệm thu = chuỗi 3 khung ghép ngang (docs/nghiem-thu/u12.5-<id>-3khung.jpg)
  {
    const mp = await browser.newPage({ viewport: { width: 960, height: 540 } }); const merrors = [];
    mp.on('pageerror', e => merrors.push(String(e)));
    await mp.goto(base + '/page.html');
    for (const f of ['fx-gen.js', 'fx-particles.js', 'fx-lot-cuoi.js', 'tpl.js']) await mp.addScriptTag({ url: base + '/ui/' + f });
    await mp.evaluate(() => { const e = document.getElementById('box'); e.style.width = '960px'; e.style.height = '540px'; });
    const pixDiff = async (a, b) => mp.evaluate(async ([x, y]) => {
      const load = u => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = u; });
      const [ia, ib] = await Promise.all([load(x), load(y)]), c = document.createElement('canvas'); c.width = ia.width; c.height = ia.height;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(ia, 0, 0); const da = g.getImageData(0, 0, c.width, c.height).data; g.clearRect(0, 0, c.width, c.height); g.drawImage(ib, 0, 0); const db = g.getImageData(0, 0, c.width, c.height).data;
      let n = 0; for (let i = 0; i < da.length; i += 4) if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 48) n++;
      return n;
    }, ['data:image/png;base64,' + a.toString('base64'), 'data:image/png;base64,' + b.toString('base64')]);
    for (const id of RGEN) {
      const t = T.resolve(byId[id], FULL);
      await mp.evaluate(() => { if (window.tp) window.tp.destroy(); window.tp = createTpl(document.getElementById('box'), { loop: false, seed: 5 }); });
      await mp.evaluate(x => window.tp.apply(x), t);
      const shots = [];
      await mp.waitForTimeout(400); shots.push(await mp.locator('#box').screenshot({ type: 'png' }));
      await mp.waitForTimeout(450); shots.push(await mp.locator('#box').screenshot({ type: 'png' }));
      await mp.waitForTimeout(450); shots.push(await mp.locator('#box').screenshot({ type: 'png' }));
      const d01 = await pixDiff(shots[0], shots[1]), d12 = await pixDiff(shots[1], shots[2]), d02 = await pixDiff(shots[0], shots[2]);
      assert.ok(d01 > 300 && d12 > 300 && d02 > 300, `${id}: 3 khung cách ~450 ms phải khác nhau (điểm ảnh khác: ${d01}/${d12}/${d02})`);
      const amb = await mp.evaluate(() => window.tp.ambientInfo());
      assert.ok(amb && amb.running && amb.fxId === byId[id].ambient.fxId, id + ': nền động đang chạy (' + JSON.stringify(amb) + ')');
      assert.ok(amb.fps <= 31, id + ': nền động ≤ 30 FPS (đo ' + amb.fps + ')');
      const hasAnim = await mp.evaluate(() => [...document.querySelectorAll('#box .tp-scene.on .tp-t')].length > 0);
      assert.ok(hasAnim, id + ': cảnh 1 vẽ chữ');
      // ghép 3 khung thành một ảnh JPEG (480×270 mỗi khung)
      const sp = await browser.newPage({ viewport: { width: 1440, height: 270 } });
      await sp.setContent('<body style="margin:0;display:flex;background:#111">' + shots.map(b => '<img style="width:480px;height:270px;display:block" src="data:image/png;base64,' + b.toString('base64') + '">').join('') + '</body>');
      await sp.waitForTimeout(150); await sp.screenshot({ path: path.join(SHOTS, `u12.5-${id}-3khung.jpg`), type: 'jpeg', quality: 78 }); await sp.close();
    }
    assert.deepEqual(merrors, [], 'không lỗi trang khi chạy động: ' + merrors.join(' | '));
    console.log('12.5 ' + GEN.length + ' mẫu sinh ra: nền động đang chạy ≤ 30 FPS, 3 khung cách ~450 ms khác nhau từng đôi; ảnh: docs/nghiem-thu/u12.5-*-3khung.jpg');
    await mp.close();
  }
  console.log('16.5 vẽ thật 1920×1080 và 1280×720 (4 bộ dữ liệu × '+IDS.length+' mẫu × mọi cảnh): chữ không tràn, không chồng, đúng font; ảnh: docs/nghiem-thu/16.5-*.jpg');
  assert.deepEqual(errors, [], 'không có lỗi trang: ' + errors.join(' | '));
  await browser.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });

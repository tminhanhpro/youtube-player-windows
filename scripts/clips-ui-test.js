'use strict';
require('./lib-console-led');
// GĐ14.3 — lưới clip 12 ô + tab trong ngăn Bàn LED (Chromium thật + main/clips.js THẬT làm bộ não giả):
// chỉ hiện khi ngăn mở (FULL), 3 tab mặc định, ô trống "+" chọn file, kéo file Explorer thả vào ô, kéo ô đổi chỗ, "Bị mất", thêm/đổi tên/đổi màu/dời/xoá tab (xoá bấm 2 lần), bàn phím, không tràn, KARAOKE không thấy gì mới.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { chromium } = require('playwright');
const http = require('http'), { execFileSync } = require('child_process');
const { Clips } = require('../main/clips');
const { Thumbs } = require('../main/thumbs');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clipsui-'));
  const mk = n => { const p = path.join(dir, n); fs.writeFileSync(p, 'x'); return p; };
  const files = { 'a.mp4': mk('a.mp4'), 'b.png': mk('b.png'), 'c.webm': mk('c.webm'), 'x.mp3': mk('x.mp3'), 'gone.mp4': mk('gone.mp4') };
  const newClips = () => { const m = {}; return new Clips({ get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }); };
  let clips = newClips();
  const thumbs = new Thumbs(path.join(dir, 'thumbs')); const mediaHits = [];
  // máy chủ giả cho clip thật (có Range như proxy thật, có CORS vì trang thử mở bằng file://)
  let haveFfmpeg = true;
  try { execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=10:duration=1.5', '-c:v', 'libvpx', '-b:v', '200k', path.join(dir, 'real.webm')]); execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=1:duration=1', '-frames:v', '1', path.join(dir, 'real.png')]); } catch (e) { haveFfmpeg = false; }
  const srv = http.createServer((q, r) => {
    const f = q.url.startsWith('/thumbs/') ? path.join(dir, 'thumbs', path.basename(q.url)) : path.join(dir, path.basename(q.url)); let st; try { st = fs.statSync(f); } catch (e) { r.writeHead(404); return r.end(); }
    const type = f.endsWith('.png') ? 'image/png' : f.endsWith('.webm') ? 'video/webm' : 'application/octet-stream', mm = /bytes=(\d*)-(\d*)/.exec(q.headers.range || '');
    const h = { 'content-type': type, 'access-control-allow-origin': '*', 'accept-ranges': 'bytes' };
    if (mm) { const a = Number(mm[1] || 0), b = mm[2] ? Math.min(Number(mm[2]), st.size - 1) : st.size - 1; h['content-range'] = 'bytes ' + a + '-' + b + '/' + st.size; h['content-length'] = b - a + 1; r.writeHead(206, h); fs.createReadStream(f, { start: a, end: b }).pipe(r); }
    else { h['content-length'] = st.size; r.writeHead(200, h); fs.createReadStream(f).pipe(r); }
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port + '/';
  files['real.png'] = path.join(dir, 'real.png'); files['real.webm'] = path.join(dir, 'real.webm');
  const browser = await chromium.launch(), errors = [];
  const shots = process.env.LED_SHOT ? path.join(__dirname, '..', 'docs', 'nghiem-thu') : null; if (shots) fs.mkdirSync(shots, { recursive: true });

  async function open(w, h) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', e => errors.push(String(e)));
    const calls = []; let drawer = true;
    const push = () => page.evaluate(d => window.__emit('clips-list', d), clips.list()).catch(() => {});
    await page.exposeFunction('__main', async (mm, a) => {
      calls.push([mm, a]);
      switch (mm) {
        case 'clipsList': return clips.list();
        case 'getLedDrawer': return drawer;
        case 'setLedDrawer': drawer = a[0] === true; return drawer;
        case 'clipPick': { const r = clips.clipFill(a[0], a[1], [files['a.mp4'], files['b.png'], files['x.mp3']]); if (r.added.length) await push(); return r; }
        case 'clipFill': { const r = clips.clipFill(a[0], a[1], a[2]); if (r.added.length) await push(); return r; }
        case 'clipMove': { const r = clips.clipMove(a[0], a[1], a[2], a[3]); if (r.ok) await push(); return r; }
        case 'tabAdd': { const r = clips.tabAdd(a[0], a[1]); if (r.tab) await push(); return r; }
        case 'tabRename': { const r = clips.tabRename(a[0], a[1]); if (r.tab) await push(); return r; }
        case 'tabUpdate': { const r = clips.tabUpdate(a[0], a[1]); if (r.tab) await push(); return r; }
        case 'tabRemove': { const r = clips.tabRemove(a[0]); if (r.ok) await push(); return r; }
        case 'tabMove': { const r = clips.tabMove(a[0], a[1]); if (r) await push(); return r; }
        case 'clipThumbs': { const o = {}; for (const t of clips.list().tabs) for (const c of t.slots) if (c && thumbs.has(c.id)) o[c.id] = base + 'thumbs/' + c.id + '.jpg'; return o; }
        case 'clipMedia': { mediaHits.push(a[0]); const f = clips.find(a[0]); if (!f || !f.clip.file) return null; const n = path.basename(f.clip.file); return { url: base + n, kind: /\.(png|jpe?g)$/.test(n) ? 'image' : 'video' }; }
        case 'saveThumb': { if (!clips.find(a[0]) || !thumbs.save(a[0], a[1])) return null; const u = base + 'thumbs/' + a[0] + '.jpg'; await page.evaluate(d => window.__emit('clip-thumb', d), { id: a[0], url: u }).catch(() => {}); return u; }
        default: return null;
      }
    });
    await page.exposeFunction('__pathFor', name => files[name] || '');
    await page.addInitScript(() => {
      const handlers = {}; window.__sends = [];
      window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
      const own = ['clipThumbs', 'clipMedia', 'saveThumb', 'clipsList', 'getLedDrawer', 'setLedDrawer', 'clipPick', 'clipFill', 'clipMove', 'tabAdd', 'tabRename', 'tabUpdate', 'tabRemove', 'tabMove'];
      window.ytp = {
        on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: (ch, d) => { window.__sends.push([ch, d]); },
        pathFor: f => window.__names[f.name] || '',
        call: async (mm, a) => {
          if (mm === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (mm === 'getMode') return 'FULL';
          if (mm === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
          if (mm === 'sfxList' || mm === 'dlIds') return [];
          if (own.includes(mm)) return window.__main(mm, a || []);
          return null;
        }
      };
      window.__names = {};
    });
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
    await page.evaluate(n => { window.__names = n; }, files);
    return { page, calls, setDrawer: v => { drawer = v; } };
  }

  const { page, calls } = await open(1920, 1080);
  const wait = ms => page.waitForTimeout(ms);
  const vis = sel => page.locator(sel).isVisible();
  const cell = i => page.locator('#clipGrid [data-slot="' + i + '"]');
  const tabNames = () => page.evaluate(() => [...document.querySelectorAll('#clipTabs .cliptab')].map(b => b.querySelector('.tn').textContent));
  const selTab = () => page.evaluate(() => document.querySelector('#clipTabs .cliptab[aria-selected=true] .tn').textContent);
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1);

  // 1) ngăn đã mở lần trước: lưới có mặt, 3 tab mặc định, 12 ô trống
  await wait(200);
  assert.equal(await vis('#clipBox'), true, 'ngăn mở thì có lưới clip');
  assert.deepEqual(await tabNames(), ['Tab 1', 'Tab 2', 'Tab 3'], '3 tab mặc định'); assert.equal(await selTab(), 'Tab 1');
  assert.equal(await page.locator('#clipGrid .ledcell').count(), 16); assert.equal(await page.locator('#clipGrid .ledcell.empty').count(), 16, 'toàn ô trống');
  const gb = await page.locator('#clipGrid').boundingBox(); assert.ok(gb.height > 90 && gb.height < 260, 'lưới gọn (' + gb.height + 'px)');
  const cols = await page.evaluate(() => getComputedStyle(document.getElementById('clipGrid')).gridTemplateColumns.split(' ').length); assert.equal(cols, 8, 'lưới 8 cột × 2 hàng');
  assert.equal(await overflow(), false, '1920×1080 không tràn');
  // 2) đóng ngăn thì lưới ẩn theo, mở lại hiện
  if (!(await page.evaluate(() => document.body.classList.contains('console')))) {   // S11.7v: khung Console không đóng được Bàn LED
  await page.click('#ledToggle'); await wait(60); assert.equal(await vis('#clipBox'), false, 'ngăn đóng: ẩn lưới'); assert.equal(await vis('#ledPanel'), false);
  await page.click('#ledToggle'); await wait(60); assert.equal(await vis('#clipBox'), true);
  }

  // 3) ô trống "+" → hộp chọn file: file đầu vào ô này, file sau vào ô trống kế tiếp, file sai định dạng báo bỏ
  await cell(2).click(); await wait(80); if (await page.locator('#slotMenu').isVisible()) await page.click('#slotMenu button:nth-child(1)'); await wait(250);   // S4.3: ô trống mở menu chọn nguồn
  assert.deepEqual(calls.filter(c => c[0] === 'clipPick').map(c => c[1][1]), [2], 'gửi đúng chỉ số ô');
  assert.equal(await cell(2).evaluate(e => e.classList.contains('full')), true); assert.equal(await cell(3).evaluate(e => e.classList.contains('full')), true);
  assert.equal(await cell(2).locator('.cn').textContent(), 'a'); assert.equal(await cell(3).locator('.cn').textContent(), 'b');
  assert.equal(await cell(2).locator('.ci').textContent(), '🎞'); assert.equal(await cell(3).locator('.ci').textContent(), '🖼');
  assert.equal(await cell(4).evaluate(e => e.classList.contains('empty')), true, 'file nhạc bị bỏ, ô 4 vẫn trống');
  assert.ok(/Đã thêm 2 clip · bỏ 1 file sai định dạng/.test(await page.locator('#toast').textContent()), 'báo kết quả: ' + await page.locator('#toast').textContent());
  assert.equal(await cell(2).getAttribute('draggable'), 'true'); assert.equal(await cell(4).getAttribute('draggable'), null, 'ô trống không kéo được');
  assert.ok((await cell(2).getAttribute('title')).includes(files['a.mp4']), 'tooltip có đường dẫn');

  // 4) kéo file từ Explorer thả vào ô (bridge.pathFor), thả file lạ thì báo
  const dropFiles = (i, names) => page.evaluate(([i, names]) => {
    const dt = new DataTransfer(); for (const n of names) dt.items.add(new File(['x'], n));
    const el = document.querySelector('#clipGrid [data-slot="' + i + '"]');
    el.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: dt }));
    el.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
    el.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, [i, names]);
  await dropFiles(7, ['c.webm']); await wait(250);
  assert.equal(await cell(7).locator('.cn').textContent(), 'c', 'thả file vào ô 7'); assert.deepEqual(calls.filter(c => c[0] === 'clipFill').pop()[1].slice(0, 2).map((v, k) => k ? v : 'tab'), ['tab', 7]);
  assert.ok(!calls.some(c => c[0] === 'localDrop'), 'thả lên ô clip KHÔNG đưa nhạc vào hàng đợi');
  assert.equal(await vis('#dropHint'), false, 'hộp gợi ý thả file đã tắt');
  await dropFiles(8, ['x.mp3']); await wait(200);
  assert.equal(await cell(8).evaluate(e => e.classList.contains('empty')), true); assert.ok(/Chỉ nhận video hoặc hình ảnh/.test(await page.locator('#toast').textContent()));

  // 5) kéo ô sang ô khác: chuyển vào ô trống, hoán đổi khi ô đích có clip
  await page.dragAndDrop('#clipGrid [data-slot="2"]', '#clipGrid [data-slot="10"]'); await wait(250);
  assert.equal(await cell(2).evaluate(e => e.classList.contains('empty')), true); assert.equal(await cell(10).locator('.cn').textContent(), 'a', 'chuyển vào ô trống');
  await page.dragAndDrop('#clipGrid [data-slot="10"]', '#clipGrid [data-slot="3"]'); await wait(250);
  assert.equal(await cell(10).locator('.cn').textContent(), 'b'); assert.equal(await cell(3).locator('.cn').textContent(), 'a', 'hoán đổi');

  // 6) thiếu file: hiện "Bị mất", không báo lỗi lúc vẽ
  const res = clips.clipSet(clips.list().tabs[0].id, 5, { type: 'local', file: files['gone.mp4'] }); assert.equal(res.reason, null); fs.unlinkSync(files['gone.mp4']);
  await page.evaluate(d => window.__emit('clips-list', d), clips.list()); await wait(100);
  assert.equal(await cell(5).evaluate(e => e.classList.contains('miss')), true); assert.equal(await cell(5).locator('.cm').textContent(), 'Bị mất');
  assert.ok((await cell(5).getAttribute('title')).includes('File bị mất'));
  await cell(5).click(); await wait(100);   // bấm ô có clip (14.3 chưa làm GO): không lỗi, không mở hộp chọn file
  assert.equal(calls.filter(c => c[0] === 'clipPick').length, 1, 'ô đã có clip: bấm không mở hộp chọn file');

  // 7) tab: thêm (tự chọn tab mới), mỗi tab lưới riêng, chuyển tab
  await page.click('#clipTabAdd'); await wait(200);
  assert.deepEqual(await tabNames(), ['Tab 1', 'Tab 2', 'Tab 3', 'Tab 4']); assert.equal(await selTab(), 'Tab 4', 'tab mới tự được chọn');
  assert.equal(await page.locator('#clipGrid .ledcell.empty').count(), 16, 'tab mới trống');
  await page.locator('#clipTabs .cliptab', { hasText: 'Tab 1' }).click(); await wait(80);
  assert.equal(await selTab(), 'Tab 1'); assert.equal(await cell(3).locator('.cn').textContent(), 'a', 'về tab 1: clip còn nguyên');
  for (let i = 0; i < 4; i++) { if (await page.locator('#clipTabAdd').isVisible()) { await page.click('#clipTabAdd'); await wait(120); } }
  assert.equal((await tabNames()).length, 8); assert.equal(await vis('#clipTabAdd'), false, 'đủ 8 tab thì ẩn nút +');
  assert.equal(await overflow(), false, '8 tab không tràn');

  // 8) menu ⋯: đổi tên (Enter), trùng tên báo, đổi màu, dời, Escape
  await page.locator('#clipTabs .cliptab', { hasText: 'Tab 1' }).click();
  await page.click('#clipTabMore'); await wait(80);
  assert.equal(await vis('#clipTabMenu'), true); assert.equal(await page.evaluate(() => document.activeElement.id), 'clipTabName', 'focus vào ô gõ tên');
  assert.equal(await page.inputValue('#clipTabName'), 'Tab 1');
  await page.fill('#clipTabName', 'Tab 2'); await page.keyboard.press('Enter'); await wait(150);
  assert.equal(await vis('#clipTabMenu'), true, 'trùng tên: menu vẫn mở'); assert.ok(/Đã có tab tên này/.test(await page.locator('#toast').textContent()));
  await page.fill('#clipTabName', 'Tiệc cưới'); await page.keyboard.press('Enter'); await wait(150);
  assert.equal(await vis('#clipTabMenu'), false, 'đổi tên xong đóng menu'); assert.equal((await tabNames())[0], 'Tiệc cưới'); assert.equal(await page.evaluate(() => document.activeElement.id), 'clipTabMore');
  await page.click('#clipTabMore'); await page.locator('#clipTabColors .tsw').nth(1).click(); await wait(150);
  assert.equal(await page.locator('#clipTabColors .tsw').nth(1).getAttribute('aria-checked'), 'true', 'màu đang dùng được đánh dấu');
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#clipTabs .cliptab .dot')).backgroundColor), 'rgb(30, 136, 229)');
  assert.equal(await page.locator('#clipTabL').isDisabled(), true, 'tab đầu không dời trái được');
  await page.click('#clipTabR'); await wait(150); assert.equal((await tabNames())[1], 'Tiệc cưới', 'dời sang phải'); assert.equal(await selTab(), 'Tiệc cưới', 'vẫn đang chọn tab đó');
  await page.keyboard.press('Escape'); await wait(50); assert.equal(await vis('#clipTabMenu'), false, 'Escape đóng menu'); assert.equal(await vis('#ledPanel'), true, 'Escape chỉ đóng menu, không đóng ngăn');
  await page.click('#clipTabMore'); await page.mouse.click(600, 200); await wait(60); assert.equal(await vis('#clipTabMenu'), false, 'bấm ra ngoài đóng menu');
  // bàn phím trong menu: ↓ chạy vòng
  await page.click('#clipTabMore'); await page.keyboard.press('ArrowDown'); assert.equal(await page.evaluate(() => document.activeElement.id), 'clipTabOk');
  await page.keyboard.press('Escape');

  // 9) xoá tab: bấm 2 lần, tự huỷ sau 3 giây, clip trong tab biến mất, luôn còn ≥ 1 tab
  await page.click('#clipTabMore'); await page.click('#clipTabDel'); await wait(80);
  assert.equal(await page.locator('#clipTabDel b').textContent(), 'Xoá? Bấm lần nữa'); assert.equal((await tabNames()).length, 8, 'bấm 1 lần chưa xoá');
  await wait(3200); assert.equal(await page.locator('#clipTabDel b').textContent(), 'Xoá tab', 'tự bỏ dấu sau 3 giây');
  await page.click('#clipTabDel'); await page.click('#clipTabDel'); await wait(200);
  assert.equal((await tabNames()).length, 7, 'bấm 2 lần mới xoá'); assert.equal(await vis('#clipTabMenu'), false); assert.ok(!(await tabNames()).includes('Tiệc cưới'));
  assert.equal(await vis('#clipTabAdd'), true, 'còn chỗ: hiện lại nút +');
  while ((await tabNames()).length > 1) { await page.click('#clipTabMore'); await page.click('#clipTabDel'); await page.click('#clipTabDel'); await wait(150); }
  await page.click('#clipTabMore'); assert.equal(await page.locator('#clipTabDel').isDisabled(), true, 'tab cuối không xoá được'); await page.keyboard.press('Escape');

  // 10) bàn phím: Tab/mũi tên tới ô (class nav) và Enter ở ô trống mở hộp chọn
  const before = calls.filter(c => c[0] === 'clipPick').length;
  await page.locator('#clipGrid [data-slot="0"]').focus(); await page.keyboard.press('Enter'); await wait(250);
  if (await page.locator('#slotMenu').isVisible()) await page.click('#slotMenu button:nth-child(1)'); await wait(150);   // S4.3
  assert.equal(calls.filter(c => c[0] === 'clipPick').length, before + 1, 'Enter ở ô trống mở hộp chọn file');
  assert.equal(await page.evaluate(() => { const c = document.activeElement.closest && document.activeElement.closest('#clipGrid .ledcell'); return c && c.dataset.slot; }), '0', 'vẽ lại lưới không làm mất focus ô (ô trống vừa có clip: focus sang mặt ô)');
  if (shots) await page.screenshot({ path: path.join(shots, 'gd14-3-luoi-clip.png') });

  // 11) nhiều cỡ cửa sổ: không tràn
  for (const [w, h] of [[1366, 768], [1280, 720], [1024, 768]]) { await page.setViewportSize({ width: w, height: h }); await wait(150); assert.equal(await overflow(), false, w + '×' + h + ' không tràn'); assert.equal(await vis('#clipGrid'), true); }
  await page.close();

  // 12) KARAOKE không thấy gì mới (R1/R4)
  const k = await open(1920, 1080); await k.page.evaluate(() => window.__emit('mode', 'KARAOKE')); await k.page.waitForTimeout(100);
  assert.equal(await k.page.locator('#ledDrawer').isVisible(), false); assert.equal(await k.page.locator('#clipBox').isVisible(), false, 'KARAOKE: không có lưới clip');
  await k.page.close();

  // 13) ảnh thu nhỏ (14.4): vẽ ở dashboard (hình / video tua tới 0,5 giây), main lưu jpg, ô hiện ảnh; không vẽ lại khi đã có; clip hỏng không bị thử lại mãi
  if (haveFfmpeg) {
    clips = newClips(); mediaHits.length = 0;
    const th = await open(1920, 1080), tp = th.page, T = clips.list().tabs[0].id;
    const tcell = i => tp.locator('#clipGrid [data-slot="' + i + '"]');
    await tp.evaluate(n => { window.__names = n; }, files);
    await tp.evaluate(() => { const dt = new DataTransfer(); for (const n of ['real.png', 'real.webm', 'a.mp4']) dt.items.add(new File(['x'], n)); const el = document.querySelector('#clipGrid [data-slot="0"]'); el.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); });
    for (let k = 0; k < 40 && !(thumbs.has(clips.getTab(T).slots[0].id) && thumbs.has(clips.getTab(T).slots[1].id)); k++) await tp.waitForTimeout(250);
    const [cP, cV, cJ] = clips.getTab(T).slots;
    assert.equal(cP.name, 'real'); assert.equal(thumbs.has(cP.id), true, 'ảnh thu nhỏ của hình đã lưu'); assert.equal(thumbs.has(cV.id), true, 'ảnh thu nhỏ của video đã lưu (tua tới 0,5 giây)');
    for (const id of [cP.id, cV.id]) { const b = fs.readFileSync(thumbs.file(id)); assert.equal(b[0], 0xFF); assert.equal(b[1], 0xD8); assert.ok(b.length > 600 && b.length < 40000, 'JPEG nhỏ gọn (' + b.length + ' byte)'); }
    await tp.waitForTimeout(500);
    assert.equal(await tcell(0).evaluate(e => e.classList.contains('th')), true, 'ô hiện ảnh'); assert.ok((await tcell(0).evaluate(e => e.style.backgroundImage)).includes('/thumbs/' + cP.id + '.jpg'));
    assert.equal(await tcell(1).evaluate(e => e.classList.contains('th')), true);
    // ảnh vẽ thật: không phải toàn đen (đọc lại ảnh trong trang)
    const lum = await tp.evaluate(async u => { const im = new Image(); im.crossOrigin = 'anonymous'; im.src = u; await im.decode(); const c = document.createElement('canvas'); c.width = 160; c.height = 90; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, 160, 90).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (160 * 90 * 3); }, base + 'thumbs/' + cV.id + '.jpg');
    assert.ok(lum > 15, 'ảnh thu nhỏ của video có hình thật, không đen (sáng TB ' + Math.round(lum) + ')');
    const sz = await tp.evaluate(async u => { const im = new Image(); im.crossOrigin = 'anonymous'; im.src = u; await im.decode(); return [im.naturalWidth, im.naturalHeight]; }, base + 'thumbs/' + cP.id + '.jpg'); assert.deepEqual(sz, [160, 90], 'ảnh 160×90');
    assert.equal(thumbs.has(cJ.id), false, 'file hỏng (không giải mã được): không có ảnh'); assert.equal(await tcell(2).evaluate(e => e.classList.contains('th')), false, 'ô hỏng vẫn hiện chữ như cũ');
    // clip hỏng chỉ thử 1 lần, các clip có ảnh không bị vẽ lại khi lưới đổi
    await tp.waitForTimeout(1500);
    const hits = id => mediaHits.filter(x => x === id).length;
    assert.equal(hits(cJ.id), 1, 'clip hỏng chỉ thử một lần'); assert.equal(hits(cP.id), 1); assert.equal(hits(cV.id), 1);
    await tp.evaluate(d => window.__emit('clips-list', d), clips.list()); await tp.waitForTimeout(500);
    assert.equal(hits(cJ.id), 1, 'lưới đổi: không thử lại clip hỏng'); assert.equal(hits(cP.id), 1, 'không vẽ lại clip đã có ảnh');
    if (shots) await tp.screenshot({ path: path.join(shots, 'gd14-4-anh-thu-nho.png') });
    await tp.close();
    // mở lại cửa sổ: ảnh có sẵn hiện ngay, không vẽ lại
    mediaHits.length = 0;
    const re = await open(1920, 1080); await re.page.waitForTimeout(600);
    assert.equal(await re.page.locator('#clipGrid [data-slot="0"]').evaluate(e => e.classList.contains('th')), true, 'mở lại: ảnh hiện ngay'); assert.ok(!mediaHits.includes(cP.id) && !mediaHits.includes(cV.id), 'mở lại: không vẽ lại ảnh đã lưu');
    await re.page.close();
  }

  assert.deepEqual(errors, [], 'không có lỗi JS: ' + errors.join(' | '));
  await browser.close(); srv.close();
  console.log('14.3–14.4 lưới clip 12 ô + tab + ảnh thu nhỏ (3 tab mặc định, chọn/thả file vào ô, kéo đổi chỗ, Bị mất, thêm/đổi tên/màu/dời/xoá tab 2 lần, bàn phím, không tràn, KARAOKE không đổi): đạt');
})().catch(e => { console.error(e); process.exit(1); });

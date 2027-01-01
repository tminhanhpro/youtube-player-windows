'use strict';
// GĐ11 — giao diện chọn chế độ trong cửa sổ máy tính (Chromium thật, main-process giả).
const path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');

(async () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'dashboard.html'), 'utf8');
  // R2: thanh trên cùng chỉ hơn bản gốc đúng 1 nút vĩnh viễn (bản gốc: 13 nút); các mục menu nằm trong popup
  const head0 = html.slice(html.indexOf('<header class="top">'), html.indexOf('</header>'));
  const head = head0.slice(0, head0.indexOf('<span id="prepBar"')) + head0.slice(head0.indexOf('<span id="outBar"'));   // UX.5a: ngăn CHUẨN BỊ (nhóm chỉ-FULL/SMIX, mở bằng nút prepBtn) không phải nút vĩnh viễn của KARAOKE
  const inMenu = head.slice(head.indexOf('id="modeMenu"'), head.indexOf('</div>', head.indexOf('id="modeMenu"')));
  const byMode = (head.match(/<button\b[^>]*class="[^"]*\b(?:kmix-only|full-only|led-only)\b/g) || []).length;   // GĐ18.3: nút "Mở SMIX" chỉ hiện ở SMIX (class kmix-only) nên không phải nút vĩnh viễn
  const lvBtn = (head.match(/<button\b[^>]*id="lvClose"/g) || []).length;   // GĐ21L: nút ✕ nằm trong popup Long View (lvPop, ẩn sẵn) nên không phải nút vĩnh viễn của thanh trên
  const moreBtn = (head.match(/<button\b[^>]*id="tMore"/g) || []).length;   // UX.11b: «… Thêm» chỉ hiện ở FULL/SMIX khi thanh trên hẹp (KARAOKE luôn ẩn) nên không phải nút vĩnh viễn của KARAOKE
  const grp = head.slice(head.indexOf('id="projBar"'), head.lastIndexOf('<button', head.indexOf('id="kmixOpen"')));   // U2.2/U2.4: hai nhóm chỉ-FULL/SMIX (thanh Dự án, chip Output + khung bật lên) — không phải nút vĩnh viễn của KARAOKE
  const groupBtn = (grp.match(/<button\b/g) || []).length;
  const permanent = (head.match(/<button\b/g) || []).length - (inMenu.match(/<button\b/g) || []).length - byMode - lvBtn - moreBtn - groupBtn;
  assert.equal(byMode, 3, 'thanh trên cùng có đúng 3 nút chỉ-theo-chế độ (Mở SMIX + công tắc ĐANG DIỄN liveSw của UX.6b + Dừng tiếng của T2.2)');
  assert.equal(permanent, 14, 'thanh trên cùng: 13 nút cũ + 1 nút "Chế độ" (nút Mở SMIX chỉ ở SMIX, không tính)');

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const handlers = {}; window.__calls = []; window.__mode = 'KARAOKE';
    window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {},
      call: async (m, a) => {
        window.__calls.push([m, a]);
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return window.__mode;
        if (m === 'setMode') { if (['KARAOKE', 'FULL', 'SMIX'].includes(a[0])) window.__mode = a[0]; return window.__mode; }
        if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        if (m === 'sfxList' || m === 'dlIds') return [];
        return null;
      }
    };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(700);

  const st = () => page.evaluate(() => ({
    label: document.getElementById('modeLbl').textContent,
    open: !document.getElementById('modeMenu').hidden,
    exp: document.getElementById('modeBtn').getAttribute('aria-expanded'),
    checked: [...document.querySelectorAll('#modeMenu .mitem')].filter(b => b.getAttribute('aria-checked') === 'true').map(b => b.dataset.mode)
  }));
  const calls = m => page.evaluate(n => window.__calls.filter(c => c[0] === n), m);

  let s = await st();
  assert.deepEqual(s, { label: 'KARAOKE', open: false, exp: 'false', checked: ['KARAOKE'] }, 'mới mở: KARAOKE, menu đóng');
  assert.ok((await page.locator('#modeBtn').textContent()).includes('Chế độ'), 'nút ghi "Chế độ"');
  assert.ok(await page.locator('#modeBtn').evaluate(b => b.classList.contains('nav')), 'nút có class nav (mũi tên di chuyển được)');
  assert.ok((await page.locator('#modeBtn').getAttribute('title')).length > 10, 'có title tiếng Việt');

  // mở menu: 3 mục, mỗi mục một dòng mô tả
  await page.click('#modeBtn'); await page.waitForTimeout(100);
  s = await st(); assert.ok(s.open && s.exp === 'true', 'bấm nút thì mở menu');
  const items = await page.$$eval('#modeMenu .mitem', bs => bs.map(b => [b.querySelector('b').textContent, b.querySelector('span').textContent]));
  assert.deepEqual(items, [['KARAOKE', 'Chỉ tìm và chọn bài để hát'], ['FULL', 'Karaoke + hình LED'], ['SMIX', 'Nhiều lớp, nhiều vùng LED']]);
  assert.equal(await page.locator('#modeMenu').isVisible(), true);
  // bấm ra ngoài thì đóng
  await page.mouse.click(300, 700); await page.waitForTimeout(100);
  s = await st(); assert.ok(!s.open && s.exp === 'false', 'bấm ra ngoài: đóng menu');
  // bấm nút lần nữa: mở rồi bấm nút: đóng
  await page.click('#modeBtn'); await page.click('#modeBtn'); s = await st(); assert.equal(s.open, false);

  // chọn FULL
  await page.click('#modeBtn'); await page.click('#modeMenu .mitem[data-mode=FULL]'); await page.waitForTimeout(150);
  s = await st();
  assert.deepEqual(s, { label: 'FULL', open: false, exp: 'false', checked: ['FULL'] }, 'chọn FULL: đóng menu, nút hiện FULL');
  assert.deepEqual((await calls('setMode')).pop()[1], ['FULL'], 'gọi methods.setMode("FULL")');

  // chế độ đổi từ nơi khác (điện thoại / cửa sổ khác) qua kênh "mode"
  await page.evaluate(() => window.__emit('mode', 'SMIX')); await page.waitForTimeout(80);
  s = await st(); assert.equal(s.label, 'SMIX'); assert.deepEqual(s.checked, ['SMIX']);
  await page.evaluate(() => window.__emit('mode', 'bậy bạ')); await page.waitForTimeout(80);
  assert.equal((await st()).label, 'KARAOKE', 'kênh mode gửi giá trị lạ: về KARAOKE');

  // 11.4 — class trên <body> + ẩn/hiện theo chế độ (chèn 3 phần tử thử: .led-only, .full-only, .kmix-only)
  await page.evaluate(() => {
    for (const c of ['led-only', 'full-only', 'kmix-only']) { const d = document.createElement('div'); d.id = 't-' + c; d.className = c; d.style.cssText = 'position:fixed;left:10px;bottom:10px;width:40px;height:20px;display:flex'; d.textContent = c; document.body.appendChild(d); }
  });
  const body = () => page.evaluate(() => ({ cls: [...document.body.classList].filter(c => c.startsWith('m-')), vis: ['led-only', 'full-only', 'kmix-only'].map(c => { const e = document.getElementById('t-' + c); return e.getBoundingClientRect().width > 0 && getComputedStyle(e).display !== 'none'; }) }));
  const setMode = async m => { await page.evaluate(x => window.__emit('mode', x), m); await page.waitForTimeout(60); return body(); };
  let b = await setMode('KARAOKE');
  assert.deepEqual(b, { cls: ['m-karaoke'], vis: [false, false, false] }, 'KARAOKE: không thấy gì của LED');
  b = await setMode('FULL');
  assert.deepEqual(b, { cls: ['m-full'], vis: [true, true, false] }, 'FULL: thấy .led-only và .full-only');
  b = await setMode('SMIX');
  assert.deepEqual(b, { cls: ['m-kmix'], vis: [true, false, true] }, 'SMIX: thấy .led-only và .kmix-only');
  b = await setMode('bậy bạ');
  assert.deepEqual(b, { cls: ['m-karaoke'], vis: [false, false, false] }, 'giá trị lạ: về KARAOKE');
  // chọn trong menu cũng đổi class (đi qua setMode thật của main giả)
  await page.click('#modeBtn'); await page.click('#modeMenu .mitem[data-mode=SMIX]'); await page.waitForTimeout(150);
  b = await body(); assert.deepEqual(b.cls, ['m-kmix'], 'chọn SMIX trong menu: body đổi class');
  // đổi chế độ không xoá node nào của giao diện
  const nodes = await page.evaluate(() => document.querySelectorAll('*:not(kbd.tkey):not(#stripsBtn)').length);   // S9.3: #stripsBtn chỉ có ở Console (FULL, SMIX) · UX.11c: nhãn phím trên thanh trên (kbd.tkey) cố ý thêm/gỡ theo chế độ
  await setMode('FULL'); await setMode('KARAOKE');
  assert.equal(await page.evaluate(() => document.querySelectorAll('*:not(kbd.tkey):not(#stripsBtn)').length), nodes, 'đổi chế độ không thêm/xoá phần tử nào');
  // KARAOKE: nút "Chế độ" vẫn thấy được, các nút cũ vẫn ở đó
  assert.equal(await page.locator('#modeBtn').isVisible(), true);
  for (const id of ['t-fav', 't-bnr', 't-lib', 't-sfx', 't-deck', 't-dl', 'b-mc', 'b-fade', 'qrBtn', 'gear', 'themeBtn', 'catBtn', 'karaoke']) assert.equal(await page.locator('#' + id).isVisible(), true, id + ' vẫn hiện ở KARAOKE');
  // 11.5 — chỉ dùng bàn phím: Enter mở · ↑/↓ chạy vòng · Home/End · Escape đóng · Enter/Space chọn
  const act = () => page.evaluate(() => { const a = document.activeElement; return !a ? '' : (a.dataset && a.dataset.mode) || a.id || a.tagName; });
  await setMode('KARAOKE');
  await page.focus('#modeBtn'); await page.keyboard.press('Enter'); await page.waitForTimeout(80);
  s = await st(); assert.ok(s.open, 'Enter trên nút: mở menu');
  assert.equal(await act(), 'KARAOKE', 'mở menu: focus vào mục đang dùng');
  const key = async k => { await page.keyboard.press(k); await page.waitForTimeout(40); return act(); };
  assert.equal(await key('ArrowDown'), 'FULL'); assert.equal(await key('ArrowDown'), 'SMIX');
  assert.equal(await key('ArrowDown'), 'KARAOKE', '↓ ở mục cuối: quay lại mục đầu');
  assert.equal(await key('ArrowUp'), 'SMIX', '↑ ở mục đầu: quay xuống mục cuối');
  assert.equal(await key('Home'), 'KARAOKE'); assert.equal(await key('End'), 'SMIX');
  assert.equal(await key('ArrowRight'), 'SMIX', '←/→ không làm focus lạc ra ngoài menu'); assert.equal(await key('ArrowLeft'), 'SMIX');
  assert.equal((await st()).open, true, 'phím mũi tên không làm đóng menu');
  await page.keyboard.press('Escape'); await page.waitForTimeout(60);
  s = await st(); assert.ok(!s.open && s.exp === 'false', 'Escape: đóng menu'); assert.equal(await act(), 'modeBtn', 'Escape: trả focus về nút Chế độ');
  // Enter chọn mục
  await page.keyboard.press('Enter'); await page.waitForTimeout(60); await key('ArrowDown');
  assert.equal(await act(), 'FULL'); await page.keyboard.press('Enter'); await page.waitForTimeout(150);
  s = await st(); assert.deepEqual(s, { label: 'FULL', open: false, exp: 'false', checked: ['FULL'] }, 'Enter trên mục FULL: chọn FULL, đóng menu');
  assert.deepEqual((await calls('setMode')).pop()[1], ['FULL']); assert.equal(await act(), 'modeBtn', 'chọn xong: focus về nút Chế độ');
  assert.deepEqual((await body()).cls, ['m-full']);
  // Space chọn mục
  await page.keyboard.press('Enter'); await page.waitForTimeout(60); await key('ArrowDown');
  assert.equal(await act(), 'SMIX'); await page.keyboard.press(' '); await page.waitForTimeout(150);
  assert.equal((await st()).label, 'SMIX', 'Space trên mục SMIX: chọn SMIX');
  // menu đóng: mũi tên vẫn di chuyển focus như cũ, Escape không gây lỗi
  assert.equal(await act(), 'modeBtn');
  assert.notEqual(await key('ArrowRight'), 'modeBtn', 'menu đóng: → vẫn chuyển focus sang nút bên cạnh');
  await page.keyboard.press('Escape'); await page.waitForTimeout(40);
  assert.deepEqual(errors, [], errors.join('|'));
  await browser.close();

  // mở app khi cài đặt đã là FULL: nút hiện FULL ngay
  const b2 = await chromium.launch(), p2 = await b2.newPage({ viewport: { width: 1920, height: 1080 } }), e2 = [];
  p2.on('pageerror', e => e2.push(String(e)));
  await p2.addInitScript(() => {
    window.ytp = { on: () => () => {}, send: () => {}, call: async m => (m === 'getMode' ? 'FULL' : m === 'initial' ? { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } } : m === 'bannerInit' ? { list: [], cur: null, colors: ['#ffffff'] } : (m === 'sfxList' || m === 'dlIds') ? [] : null) };
  });
  await p2.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await p2.waitForTimeout(600);
  assert.equal(await p2.locator('#modeLbl').textContent(), 'FULL', 'mở app: nhớ chế độ đã lưu');
  assert.deepEqual(e2, [], e2.join('|'));
  await b2.close();
  console.log('Chế độ (nút + menu 3 mục, chọn, đóng, đồng bộ): giao diện đạt');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

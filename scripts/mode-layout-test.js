'use strict';
// GĐ11.7 — nghiệm thu giao diện KARAOKE (R1/R10): có thêm nút "Chế độ" mà thanh trên cùng không tràn, không xuống dòng,
// các nút không chồng lên nhau ở nhiều cỡ cửa sổ; menu Chế độ mở ra nằm gọn trong cửa sổ. Chụp ảnh vào docs/nghiem-thu/ (đặt MODE_SHOT=1).
const path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const shots = process.env.MODE_SHOT ? path.join(__dirname, '..', 'docs', 'nghiem-thu') : null;
  if (shots) fs.mkdirSync(shots, { recursive: true });
  for (const [w, h] of [[1920, 1080], [1600, 900], [1366, 768], [1280, 720]]) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(() => {
      window.ytp = { on: () => () => {}, send: () => {}, call: async m => (m === 'getMode' ? 'KARAOKE' : m === 'initial' ? { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } } : m === 'bannerInit' ? { list: [], cur: null, colors: ['#ffffff'] } : (m === 'sfxList' || m === 'dlIds') ? [] : null) };
    });
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(600);
    const m = () => page.evaluate(() => {
      const top = document.querySelector('header.top'), r = top.getBoundingClientRect();
      const box = e => { const b = e.getBoundingClientRect(); return [b.left, b.right, b.top, b.bottom]; };
      const kids = [...top.children].filter(e => e.getBoundingClientRect().width > 0 && !e.classList.contains('grow'));
      return { h: r.height, sw: top.scrollWidth, cw: top.clientWidth, docSw: document.documentElement.scrollWidth, vw: innerWidth,
        kids: kids.map(e => ({ n: e.className || e.id || e.tagName, b: box(e) })) };
    });
    const a = await m();
    assert.ok(a.sw <= a.cw + 1, `${w}px: thanh trên tràn ngang (${a.sw} > ${a.cw})`);
    assert.ok(a.docSw <= a.vw + 1, `${w}px: trang bị cuộn ngang`);
    for (const k of a.kids) assert.ok(k.b[1] <= a.vw + 1 && k.b[0] >= -1, `${w}px: ${k.n} nằm ngoài cửa sổ`);
    for (let i = 1; i < a.kids.length; i++) assert.ok(a.kids[i].b[0] >= a.kids[i - 1].b[1] - 1, `${w}px: "${a.kids[i].n}" chồng lên "${a.kids[i - 1].n}"`);
    // một hàng: mọi mục cùng nằm trong chiều cao thanh trên
    for (const k of a.kids) assert.ok(k.b[3] - k.b[2] <= a.h + 1, `${w}px: ${k.n} cao hơn thanh trên (xuống dòng?)`);
    // có/không có nút Chế độ: chiều cao thanh trên không đổi
    await page.evaluate(() => { document.querySelector('.modewrap').style.display = 'none'; });
    const b = await m(); assert.equal(Math.round(b.h), Math.round(a.h), `${w}px: nút Chế độ làm thanh trên cao thêm`);
    await page.evaluate(() => { document.querySelector('.modewrap').style.display = ''; });
    if (shots) await page.screenshot({ path: path.join(shots, `karaoke-${w}x${h}.png`) });
    // menu mở ra nằm gọn trong cửa sổ
    await page.click('#modeBtn'); await page.waitForTimeout(100);
    const mb = await page.locator('#modeMenu').boundingBox();
    assert.ok(mb && mb.x >= 0 && mb.x + mb.width <= w && mb.y + mb.height <= h, `${w}px: menu Chế độ tràn ra ngoài cửa sổ`);
    if (shots) await page.screenshot({ path: path.join(shots, `karaoke-menu-${w}x${h}.png`) });
    await page.close();
  }
  assert.deepEqual(errors, [], errors.join('|'));
  await browser.close();
  console.log('Nghiệm thu giao diện KARAOKE (thanh trên không tràn/chồng/xuống dòng ở 4 cỡ cửa sổ, menu gọn trong cửa sổ): đạt');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

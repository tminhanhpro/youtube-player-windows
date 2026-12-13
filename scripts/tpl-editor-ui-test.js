'use strict';
// GĐ16.7a — cửa sổ soạn mẫu Template trong Chromium thật (main/templates.js THẬT làm bộ não giả): danh sách mẫu, khung xem 16:9 vừa mọi cỡ,
// chọn lớp bằng chuột và bằng danh sách lớp, khung chọn khớp lớp, bấm trống / Esc bỏ chọn, tab cảnh, đổi mẫu, "Xem chữ đã điền" (không sửa bản nháp),
// chỉ gọi 3 lệnh đọc (tplList/tplGet/tplResolve). Dashboard: mục "Soạn mẫu Template…" ẩn ở KARAOKE, ở FULL bấm là gọi đúng một lệnh tplEditorOpen. Ảnh: TPLED_SHOT=1.
const path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const { Templates } = require('../main/templates');

const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const EVENT = { chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', gio: '10:30', ngay: '2026-12-20' };
const ALLOWED = ['tplList', 'tplGet', 'tplResolve', 'fontList'];   // U12.2c: ô chọn font đọc danh sách font nạp từ máy (chỉ đọc)
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, msg + ' (được ' + a + ', mong ' + b + ')');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const shots = process.env.TPLED_SHOT ? path.join(__dirname, '..', 'docs', 'nghiem-thu') : null; if (shots) fs.mkdirSync(shots, { recursive: true });
  const T = new Templates(mem({ tplEvent: EVENT })), calls = [];
  const edUrl = 'file://' + path.join(__dirname, '..', 'renderer', 'tpl-editor.html');

  async function openEditor(w, h) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
    await page.exposeFunction('__main', async (m, a) => {
      calls.push(m);
      switch (m) {
        case 'tplList': return T.list();
        case 'tplGet': return T.get(a[0]);
        case 'tplResolve': return T.resolveDraft(a[0]);
        default: throw new Error('lệnh không được phép: ' + m);
      }
    });
    await page.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: (m, a) => window.__main(m, a || []) }; });
    await page.goto(edUrl);
    await page.waitForSelector('#layers .item'); await page.waitForTimeout(250);
    return page;
  }

  const page = await openEditor(1280, 780), wait = ms => page.waitForTimeout(ms);
  const rectOf = sel => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; }, sel);
  const pressed = () => page.evaluate(() => [...document.querySelectorAll('#layers .item[aria-pressed=true]')].map(b => b.dataset.id));
  const selVisible = () => page.locator('#sel').isVisible();
  const stageText = () => page.evaluate(() => document.querySelector('#stage .tp-stage').textContent);

  // 1) danh sách mẫu: 11 mẫu có sẵn chia nhóm, mẫu đầu được mở; chưa có mẫu của tôi
  const vq = T.get('vuquy-do-hy');
  assert.equal(await page.locator('#list .item[data-builtin="1"]').count(), T.list().builtin.length, 'đủ mẫu có sẵn');
  assert.ok((await page.locator('#list h2').allTextContents()).includes('VU QUY'), 'có tiêu đề nhóm Vu Quy');
  assert.ok(/Chưa có mẫu của bạn/.test(await page.locator('#list').textContent()), 'mẫu của tôi trống thì có dòng báo');
  assert.equal(await page.locator('#list .item[aria-current=true]').getAttribute('data-id'), 'vuquy-do-hy', 'mở mẫu đầu tiên');
  assert.ok(/Lễ Vu Quy/.test(await page.locator('#tname').textContent()) && /mẫu có sẵn/.test(await page.locator('#tname').textContent()), 'tên mẫu + nhãn có sẵn');
  assert.equal(await page.locator('#scenes .stab').count(), vq.scenes.length, 'một tab cho mỗi cảnh');
  assert.equal(await page.locator('#scenes .stab[aria-selected=true]').count(), 1);
  const n1 = vq.scenes[0].layers.length;
  assert.equal(await page.locator('#layers .item').count(), n1, 'danh sách lớp = số lớp của cảnh 1');
  assert.equal(await page.locator('#layers .item').first().getAttribute('data-id'), vq.scenes[0].layers[n1 - 1].id, 'lớp trên cùng đứng đầu danh sách');
  assert.equal(await page.locator('#stage .tp-stage .tp-scene').count(), vq.scenes.length, 'khung xem đã vẽ mẫu');
  assert.equal((await pressed()).length, 0, 'chưa chọn lớp nào'); assert.equal(await selVisible(), false, 'chưa có khung chọn');
  assert.ok(/Bấm vào chữ hoặc hình/.test(await page.locator('#status').textContent()), 'dòng trạng thái gợi ý');
  console.log('16.7a danh sách mẫu, tab cảnh, danh sách lớp: đạt');

  // 2) chọn bằng chuột: bấm giữa lớp trên cùng -> chọn đúng lớp, khung chọn khớp lớp
  const topId = vq.scenes[0].layers[n1 - 1].id, tr = await rectOf('#stage .tp-scene:nth-child(1) [data-id="' + topId + '"]');
  await page.mouse.click(tr.cx, tr.cy); await wait(60);
  assert.deepEqual(await pressed(), [topId], 'bấm lớp trên cùng -> chọn nó');
  assert.equal(await selVisible(), true);
  const sr = await rectOf('#sel'); near(sr.x, tr.x, 2.5, 'khung chọn khớp lớp (trái)'); near(sr.y, tr.y, 2.5, '(trên)'); near(sr.w, tr.w, 3, '(rộng)'); near(sr.h, tr.h, 3, '(cao)');
  assert.ok(/Đang chọn:/.test(await page.locator('#status').textContent()), 'trạng thái nói lớp đang chọn');
  assert.equal(await page.locator('#sel b').count(), 8, '8 chấm điều khiển');
  // bấm chỗ trống trong ruột khung -> bỏ chọn
  const st = await rectOf('#stage'); await page.mouse.click(st.x + st.w * 0.5, st.y + st.h * 0.10); await wait(60);
  assert.equal((await pressed()).length, 0, 'bấm chỗ trống -> bỏ chọn'); assert.equal(await selVisible(), false);
  // bấm sát cạnh khung viền ngoài -> chọn khung (f1), ruột khung thì không
  const f1 = await rectOf('#stage .tp-scene:nth-child(1) [data-id="f1"]');
  await page.mouse.click(f1.x + 3, f1.cy); await wait(60);
  assert.deepEqual(await pressed(), ['f1'], 'bấm cạnh khung -> chọn khung');
  await page.keyboard.press('Escape'); await wait(40);
  assert.equal((await pressed()).length, 0, 'Esc bỏ chọn'); assert.equal(await selVisible(), false);
  console.log('16.7a chọn bằng chuột (lớp trên cùng, chỗ trống, cạnh khung, Esc): đạt');

  // 3) chọn từ danh sách lớp: khung chọn dời theo; bấm lớp khác thì chuyển
  await page.locator('#layers .item[data-id="t1"]').click(); await wait(60);
  assert.deepEqual(await pressed(), ['t1']); const t1 = await rectOf('#stage .tp-scene:nth-child(1) [data-id="t1"]'), s1 = await rectOf('#sel');
  near(s1.cx, t1.cx, 2.5, 'khung chọn theo lớp t1 (tâm x)'); near(s1.cy, t1.cy, 2.5, '(tâm y)');
  await page.locator('#layers .item[data-id="d2"]').click(); await wait(60);
  assert.deepEqual(await pressed(), ['d2'], 'chọn lớp khác thì bỏ lớp cũ');
  assert.equal(await page.locator('#layers .item[data-id="d2"]').getAttribute('aria-pressed'), 'true');
  console.log('16.7a chọn từ danh sách lớp: đạt');

  // 4) tab cảnh 2: danh sách lớp đổi, bỏ chọn, khung xem đúng cảnh
  await page.locator('#scenes .stab').nth(1).click(); await wait(80);
  assert.equal(await page.locator('#scenes .stab[aria-selected=true]').getAttribute('data-scene'), '1');
  assert.equal(await page.locator('#layers .item').count(), vq.scenes[1].layers.length, 'danh sách lớp của cảnh 2');
  assert.equal((await pressed()).length, 0, 'đổi cảnh -> bỏ chọn'); assert.equal(await selVisible(), false);
  assert.equal(await page.evaluate(() => tp.sceneIndex()), 1, 'khung xem đang ở cảnh 2');
  const u1 = await rectOf('#stage .tp-scene:nth-child(2) [data-id="u1"]'); await page.mouse.click(u1.cx, u1.cy); await wait(60);
  assert.ok((await pressed())[0], 'chọn được lớp ở cảnh 2');
  await page.locator('#scenes .stab').nth(0).click(); await wait(60);
  assert.equal(await page.evaluate(() => tp.sceneIndex()), 0, 'về cảnh 1');
  console.log('16.7a tab cảnh: đạt');

  // 5) đổi mẫu: dữ liệu mẫu mới, bỏ chọn, tên mới; mẫu hỏng không làm sập
  await page.locator('#list .item[data-id="sinh-nhat-hong-kem"]').click(); await page.waitForFunction(() => /Sinh nhật/.test(document.getElementById('tname').textContent)); await wait(150);
  const sn = T.get('sinh-nhat-hong-kem');
  assert.equal(await page.locator('#layers .item').count(), sn.scenes[0].layers.length, 'danh sách lớp của mẫu mới');
  assert.equal(await page.locator('#list .item[aria-current=true]').getAttribute('data-id'), 'sinh-nhat-hong-kem');
  assert.equal(await page.locator('#list .item[aria-current=true]').count(), 1, 'chỉ một mẫu đang mở');
  assert.equal((await pressed()).length, 0);
  console.log('16.7a đổi mẫu: đạt');

  // 6) "Xem chữ đã điền": chỉ để xem — chữ đổi, danh sách lớp vẫn là chữ gốc, tắt lại thì về chỗ trống
  await page.locator('#list .item[data-id="vuquy-do-hy"]').click(); await page.waitForFunction(() => /Vu Quy/.test(document.getElementById('tname').textContent)); await wait(150);
  assert.ok(/\{chuRe\}/.test(await stageText()), 'chưa bật: thấy chỗ trống {chuRe}');
  const calls0 = calls.filter(c => c === 'tplResolve').length;
  await page.click('#viewFilled'); await page.waitForFunction(() => /Thành Đạt/.test(document.querySelector('#stage .tp-stage').textContent)); await wait(100);
  assert.equal(await page.getAttribute('#viewFilled', 'aria-pressed'), 'true');
  assert.ok(/Thành Đạt & Ngọc Quyên/.test(await stageText()), 'bật: chữ đã điền');
  assert.ok(/đang xem chữ đã điền/.test(await page.locator('#status').textContent()), 'trạng thái báo đang xem đã điền');
  assert.ok(calls.filter(c => c === 'tplResolve').length > calls0, 'có gọi tplResolve');
  assert.ok((await page.locator('#layers').textContent()).includes('{chuRe}'), 'danh sách lớp vẫn hiện chữ gốc (bản nháp không đổi)');
  await page.click('#viewFilled'); await page.waitForFunction(() => /\{chuRe\}/.test(document.querySelector('#stage .tp-stage').textContent)); await wait(60);
  assert.equal(await page.getAttribute('#viewFilled', 'aria-pressed'), 'false');
  console.log('16.7a Xem chữ đã điền (bật/tắt, bản nháp giữ nguyên): đạt');

  // 7) vừa khung ở nhiều cỡ cửa sổ; không tràn ngang
  if (shots) { await page.locator('#layers .item[data-id="t1"]').click(); await wait(80); await page.screenshot({ path: path.join(shots, '16.7a-trinh-soan-1280x780.png') }); }
  await page.close();
  for (const [w, h] of [[980, 600], [1100, 700], [1600, 900], [1920, 1080]]) {
    const p = await openEditor(w, h);
    const m = await p.evaluate(() => { const s = document.getElementById('stage').getBoundingClientRect(), wr = document.getElementById('stageWrap').getBoundingClientRect(); return { sw: s.width, sh: s.height, ww: wr.width, wh: wr.height, over: document.documentElement.scrollWidth - innerWidth, overY: document.documentElement.scrollHeight - innerHeight }; });
    near(m.sw / m.sh, 16 / 9, 0.02, w + 'x' + h + ': khung xem đúng 16:9'); assert.ok(m.sw <= m.ww + 0.5 && m.sh <= m.wh + 0.5, w + 'x' + h + ': khung xem nằm gọn trong vùng giữa');
    assert.ok(m.over <= 0 && m.overY <= 0, w + 'x' + h + ': không tràn');
    const t = await p.evaluate(() => { const l = document.querySelector('#stage [data-id="t1"]').getBoundingClientRect(), s = document.getElementById('stage').getBoundingClientRect(); return { x: l.x + l.width / 2, y: l.y + l.height / 2, ok: l.x >= s.x - 1 && l.right <= s.right + 1 }; });
    assert.ok(t.ok, w + 'x' + h + ': chữ nằm trong khung');
    await p.mouse.click(t.x, t.y); await p.waitForTimeout(60);
    assert.equal(await p.locator('#sel').isVisible(), true, w + 'x' + h + ': bấm chọn được ở cỡ này');
    if (shots && w === 1920) await p.screenshot({ path: path.join(shots, '16.7a-trinh-soan-1920x1080.png') });
    await p.close();
  }
  console.log('16.7a vừa cửa sổ 980×600 … 1920×1080, không tràn, bấm chọn đúng: đạt');

  // 8) chỉ gọi lệnh đọc
  for (const c of calls) assert.ok(ALLOWED.includes(c), 'lệnh lạ: ' + c);
  console.log('16.7a chỉ gọi ' + ALLOWED.join(' / ') + ': đạt');

  // 9) dashboard: mục mở cửa sổ soạn mẫu
  const dcalls = [];
  async function openDash(mode) {
    const p = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    p.on('pageerror', e => errors.push(String(e)));
    await p.exposeFunction('__dm', async (m, a) => { dcalls.push(m); return m === 'tplEditorOpen' ? true : null; });
    await p.addInitScript(mo => {
      window.ytp = { on: () => () => {}, send: () => {}, call: async (m, a) => {
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return mo; if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        if (m === 'sfxList' || m === 'dlIds') return []; if (m === 'getLedDrawer') return true;
        if (m === 'tplEventGet') return { event: {}, fields: {}, derived: null };
        if (m === 'tplEditorOpen') return window.__dm(m, a || []);
        return null;
      } };
    }, mode);
    await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await p.waitForTimeout(500); return p;
  }
  { const p = await openDash('KARAOKE'); assert.equal(await p.locator('#ledTplEdit').isVisible(), false, 'KARAOKE không thấy mục Soạn mẫu (R1/R9)'); await p.close(); }
  { const p = await openDash('FULL');
    await p.click('#ledGear'); assert.equal(await p.locator('#ledTplEdit').isVisible(), true, 'FULL: menu ⚙ có mục Soạn mẫu Template');
    assert.ok(/cửa sổ riêng/i.test(await p.locator('#ledTplEdit span').textContent()), 'dòng phụ nói cửa sổ riêng');
    assert.ok(await p.locator('#ledTplEdit').evaluate(b => b.classList.contains('nav') && !!b.title), 'có class nav + title (R7)');
    const n0 = dcalls.length; await p.click('#ledTplEdit'); await p.waitForTimeout(150);
    assert.deepEqual(dcalls.slice(n0), ['tplEditorOpen'], 'bấm gọi đúng một lệnh tplEditorOpen');
    assert.equal(await p.locator('#ledMenu').isVisible(), false, 'bấm xong menu đóng');
    await p.close(); }
  console.log('16.7a dashboard: ẩn ở KARAOKE, FULL bấm mở cửa sổ soạn: đạt');

  assert.deepEqual(errors, [], 'không có lỗi trang: ' + errors.join(' | '));
  await browser.close();
  console.log('tpl-editor-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

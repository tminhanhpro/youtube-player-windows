'use strict';
// GĐ14.5 — GO / soi trước / menu ⋯ trên từng ô clip (Chromium thật + main/clips.js THẬT làm bộ não giả):
// GO gửi clipTake 'take', mặt ô gửi 'preview', menu ⋯ (Cut · Lặp · Tiếng · Đổi tên · Xoá), ô đang chiếu tô đỏ / đang soi trước tô xanh,
// file mất / clip fx báo rõ, không nút lồng nút, bàn phím (Escape, ↑/↓), bấm ra ngoài đóng, không tràn, vẽ lại không mất focus.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { chromium } = require('playwright');
const { Clips } = require('../main/clips');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clipgo-'));
  const mk = n => { const p = path.join(dir, n); fs.writeFileSync(p, 'x'); return p; };
  const A = mk('a.mp4'), B = mk('b.png'), GONE = mk('gone.mp4');
  const m = {}; const clips = new Clips({ get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } });
  const tab = clips.list().tabs[0].id;
  const f = clips.clipFill(tab, 0, [A, B, GONE]); const idA = f.added[0].clip.id, idB = f.added[1].clip.id, idGone = f.added[2].clip.id;
  const fx = clips.clipSet(tab, 5, { type: 'fx', fxId: 'da_xoa' }).clip; fs.unlinkSync(GONE);   // 19.4: hiệu ứng không còn trong app = clip hỏng (nền động thật thì phát được, xem fx-clip-ui-test.js)

  const browser = await chromium.launch(), errors = [];
  async function open(w, h) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', e => errors.push(String(e)));
    const calls = [];
    const push = () => page.evaluate(d => window.__emit('clips-list', d), clips.list()).catch(() => {});
    await page.exposeFunction('__main', async (mm, a) => {
      calls.push([mm, a]);
      switch (mm) {
        case 'clipsList': return clips.list();
        case 'getLedDrawer': return true;
        case 'clipTake': { const f2 = clips.find(a[0]); return f2 && f2.clip.file && !f2.clip.missing ? { clip: { id: a[0] } } : null; }   // giống main: file mất / clip fx -> null
        case 'clipUpdate': { const r = clips.clipUpdate(a[0], a[1], a[2]); if (r.clip) await push(); return r; }
        case 'clipClear': { const r = clips.clipClear(a[0], a[1]); if (r.ok) await push(); return r; }
        default: return null;
      }
    });
    await page.addInitScript(() => {
      const handlers = {}; window.__emit = (ch, d) => (handlers[ch] || []).forEach(x => x(d));
      const own = ['clipsList', 'getLedDrawer', 'clipTake', 'clipUpdate', 'clipClear'];
      window.ytp = {
        on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {}, pathFor: () => '',
        call: async (mm, a) => {
          if (mm === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (mm === 'getMode') return 'FULL';
          if (mm === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
          if (mm === 'sfxList' || mm === 'dlIds') return [];
          if (own.includes(mm)) return window.__main(mm, a || []);
          return null;
        }
      };
    });
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
    return { page, calls, push };
  }

  const { page, calls, push } = await open(1920, 1080);
  const wait = ms => page.waitForTimeout(ms), vis = sel => page.locator(sel).isVisible();
  const cell = i => page.locator('#clipGrid [data-slot="' + i + '"]');
  const last = name => calls.filter(c => c[0] === name).pop();
  const toast = () => page.locator('#toast').textContent();
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1);
  const mixerCmd = c => page.evaluate(x => window.__emit('mixer', x), c);
  await wait(200);

  // 1) cấu trúc: ô có clip = khung + 3 nút (mặt ô · GO · ⋯); ô trống không có; không nút lồng nút
  for (const i of [0, 1, 2, 5]) {
    assert.equal(await cell(i).locator('.cface').count(), 1); assert.equal(await cell(i).locator('.cgo').textContent(), 'GO'); assert.equal(await cell(i).locator('.cmore').textContent(), '⋯');
    assert.equal(await cell(i).evaluate(e => e.tagName), 'DIV', 'ô có clip là khung, không phải nút');
  }
  assert.equal(await cell(3).locator('.cgo, .cmore, .cface').count(), 0, 'ô trống không có GO/⋯');
  assert.equal(await page.locator('#clipGrid button button').count(), 0, 'không có nút lồng nút');
  assert.equal(await page.locator('#clipGrid .cgo.nav, #clipGrid .cmore.nav, #clipGrid .cface.nav').count(), 4 * 3, 'mọi nút đều class nav (mũi tên di chuyển được)');
  assert.ok((await cell(0).locator('.cgo').getAttribute('title')).includes('FADE'), 'tooltip GO nói rõ dùng hiệu ứng nút FADE');
  assert.equal(await overflow(), false, '1920×1080 không tràn');
  // GO và ⋯ nằm trọn trong ô, tên vẫn còn chỗ
  { const cb = await cell(0).boundingBox(), gb = await cell(0).locator('.cgo').boundingBox(), mb = await cell(0).locator('.cmore').boundingBox(), fb = await cell(0).locator('.cface').boundingBox();
    assert.ok(gb.x + gb.width <= cb.x + cb.width && mb.x + mb.width <= cb.x + cb.width + 0.5, 'GO và ⋯ nằm trong ô'); assert.ok(gb.x + gb.width <= mb.x + 0.5, 'GO bên trái ⋯, không chồng'); assert.ok(fb.width > 150, 'mặt ô (icon + tên) còn chỗ rộng (' + Math.round(fb.width) + 'px)'); }

  // 2) GO → lên sóng bằng hiệu ứng đang chọn; mặt ô → chỉ soi trước
  await cell(0).locator('.cgo').click(); await wait(100);
  assert.deepEqual(last('clipTake')[1], [idA, 'take'], 'GO gửi clipTake take (chỉ gửi clipId)');
  await cell(1).locator('.cface').click(); await wait(100);
  assert.deepEqual(last('clipTake')[1], [idB, 'preview'], 'bấm mặt ô = soi trước');
  assert.equal(await page.locator('.ledcell.full .cface').first().evaluate(e => e.getAttribute('aria-label').includes('soi trước')), true);

  // 3) tô ô theo trạng thái Bàn LED (không vẽ lại lưới)
  const node0 = await cell(0).elementHandle();
  await mixerCmd({ type: 'take', clip: { id: idA, name: 'a' }, trans: { type: 'fade', ms: 800 } }); await wait(60);
  assert.equal(await cell(0).evaluate(e => e.classList.contains('live')), true, 'ô đang chiếu tô đỏ'); assert.equal(await cell(0).locator('.cgo').evaluate(e => e.classList.contains('on')), true);
  assert.equal(await cell(1).evaluate(e => e.classList.contains('live')), false);
  assert.equal(await node0.evaluate((e, n) => e === document.querySelector('#clipGrid [data-slot="0"]'), 0), true, 'tô ô không vẽ lại lưới');
  await mixerCmd({ type: 'preview', clip: { id: idB, name: 'b' } }); await wait(60);
  assert.equal(await cell(1).evaluate(e => e.classList.contains('prev')), true, 'ô đang soi trước tô xanh');
  await mixerCmd({ type: 'preview', clip: { id: idA, name: 'a' } }); await wait(60);
  assert.equal(await cell(0).evaluate(e => e.classList.contains('prev')), false, 'ô vừa chiếu vừa soi trước: chỉ tô đỏ');
  // GO trên clip đang chiếu: báo, không gửi lệnh
  const n0 = calls.filter(c => c[0] === 'clipTake').length;
  await cell(0).locator('.cgo').click(); await wait(80);
  assert.equal(calls.filter(c => c[0] === 'clipTake').length, n0, 'clip đang chiếu: GO không gửi lại'); assert.ok(/đang chiếu/.test(await toast()), await toast());
  await mixerCmd({ type: 'toK', trans: { type: 'fade', ms: 800 } }); await wait(60);
  assert.equal(await cell(0).evaluate(e => e.classList.contains('live')), false, 'về Karaoke: hết tô đỏ');

  // 4) file mất / clip fx: báo rõ
  const n1 = calls.filter(c => c[0] === 'clipTake').length;
  await cell(2).locator('.cgo').click(); await wait(80);
  assert.equal(calls.filter(c => c[0] === 'clipTake').length, n1, 'file mất: không gửi'); assert.ok(/bị mất/.test(await toast()), await toast());
  await cell(5).locator('.cgo').click(); await wait(100);
  assert.equal(calls.filter(c => c[0] === 'clipTake').length, n1, 'clip fx mất hiệu ứng: không gửi'); assert.ok(/không còn trong app/.test(await toast()), 'clip fx: ' + await toast());

  // 5) menu ⋯: mở, focus vào mục đầu, nằm trong khung, chỉ một menu
  await cell(0).locator('.cmore').click(); await wait(80);
  assert.equal(await vis('#clipMenu'), true); assert.equal(await page.evaluate(() => document.activeElement.id), 'clipMCut', 'focus vào Cut');
  assert.equal(await cell(0).locator('.cmore').getAttribute('aria-expanded'), 'true');
  { const mb = await page.locator('#clipMenu').boundingBox(), bb = await page.locator('#clipBox').boundingBox(); assert.ok(mb.x >= bb.x - 1 && mb.x + mb.width <= bb.x + bb.width + 1 && mb.y >= 0 && mb.y + mb.height <= 1080, 'menu nằm trong khung (ngang) và trong màn hình (dọc): ' + JSON.stringify(mb)); }
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#clipMenu > .mitem:not([hidden])')].map(b => b.querySelector('b').textContent)), ['Cut', 'Lặp', 'Tiếng', 'Đổi tên', 'Xoá khỏi lưới']);
  assert.equal(await page.locator('#clipMLoop').getAttribute('aria-checked'), 'true', 'mặc định lặp'); assert.equal(await page.locator('#clipMAudio').getAttribute('aria-checked'), 'false', 'mặc định tắt tiếng');
  await cell(1).locator('.cmore').click(); await wait(80);
  assert.ok((await page.locator('#clipMenu').boundingBox()).height < 140, 'menu gọn (3 hàng), vừa dưới ô hàng đầu');
  assert.equal(await page.locator('#clipMenu').evaluate(e => e.dataset.slot), '1', 'mở ô khác: menu chuyển sang ô đó'); assert.equal(await cell(0).locator('.cmore').getAttribute('aria-expanded'), 'false');
  await cell(1).locator('.cmore').click(); await wait(60); assert.equal(await vis('#clipMenu'), false, 'bấm ⋯ lần nữa đóng menu');

  // 6) Cut trong menu
  await cell(0).locator('.cmore').click(); await page.click('#clipMCut'); await wait(100);
  assert.deepEqual(last('clipTake')[1], [idA, 'cut']); assert.equal(await vis('#clipMenu'), false, 'Cut xong đóng menu');

  // 7) Lặp / Có tiếng: ghi vào lưới, menu vẫn mở và tự cập nhật
  await cell(0).locator('.cmore').click(); await page.click('#clipMLoop'); await wait(150);
  assert.deepEqual(last('clipUpdate')[1], [tab, 0, { loop: false }]); assert.equal(await page.locator('#clipMLoop').getAttribute('aria-checked'), 'false'); assert.equal(await vis('#clipMenu'), true, 'menu còn mở sau khi bật/tắt');
  await page.click('#clipMAudio'); await wait(150);
  assert.deepEqual(last('clipUpdate')[1], [tab, 0, { audio: true }]); assert.equal(await page.locator('#clipMAudio').getAttribute('aria-checked'), 'true');
  assert.equal(clips.find(idA).clip.loop, false); assert.equal(clips.find(idA).clip.audio, true, 'lưu thật trong lưới');
  await page.keyboard.press('Escape'); await wait(50);
  assert.equal(await vis('#clipMenu'), false, 'Escape đóng menu'); assert.equal(await vis('#ledPanel'), true, 'Escape chỉ đóng menu, không đóng ngăn');
  assert.equal(await page.evaluate(() => document.activeElement.className.includes('cmore') && document.activeElement.closest('.ledcell').dataset.slot), '0', 'focus về nút ⋯ của ô');

  // 8) bàn phím trong menu: ↑/↓ chạy vòng, ←/→ không làm lạc focus
  await page.keyboard.press('Enter'); await wait(60);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'clipMCut');
  await page.keyboard.press('ArrowDown'); assert.equal(await page.evaluate(() => document.activeElement.id), 'clipMLoop');
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp'); assert.equal(await page.evaluate(() => document.activeElement.id), 'clipMDel', 'chạy vòng lên cuối');
  await page.keyboard.press('ArrowRight'); assert.equal(await page.evaluate(() => !!document.activeElement.closest('#clipMenu')), true, '← → không làm focus lạc ra ngoài');
  await page.keyboard.press('Escape');
  // bấm ra ngoài đóng
  await cell(0).locator('.cmore').click(); await page.mouse.click(600, 200); await wait(60); assert.equal(await vis('#clipMenu'), false, 'bấm ra ngoài đóng menu');
  // mở menu clip rồi mở menu tab: chỉ một menu
  await cell(0).locator('.cmore').click(); await page.click('#clipTabMore'); await wait(60);
  assert.equal(await vis('#clipMenu'), false, 'mở menu tab thì menu clip đóng'); assert.equal(await vis('#clipTabMenu'), true); await page.keyboard.press('Escape');

  // 9) Đổi tên: hàng gõ tên hiện ra, Enter lưu, tên trống bị từ chối
  await cell(1).locator('.cmore').click(); await page.click('#clipMRename'); await wait(60);
  assert.equal(await vis('#clipMRow'), true); assert.equal(await page.evaluate(() => document.activeElement.id), 'clipMName'); assert.equal(await page.inputValue('#clipMName'), 'b');
  await page.fill('#clipMName', '   '); await page.keyboard.press('Enter'); await wait(100);
  assert.ok(/không được để trống/.test(await toast()), await toast()); assert.equal(await vis('#clipMenu'), true, 'tên trống: giữ menu');
  await page.fill('#clipMName', 'Hoa cưới 🌸'); await page.keyboard.press('Enter'); await wait(150);
  assert.equal(await cell(1).locator('.cn').textContent(), 'Hoa cưới 🌸', 'đổi tên (có dấu, emoji)'); assert.equal(await vis('#clipMenu'), false);
  assert.deepEqual(last('clipUpdate')[1], [tab, 1, { name: 'Hoa cưới 🌸' }]);
  await cell(1).locator('.cmore').click(); assert.equal(await vis('#clipMRow'), false, 'mở lại menu: hàng gõ tên ẩn'); await page.keyboard.press('Escape');

  // 10) vẽ lại lưới không làm mất focus ở GO / ⋯
  await cell(1).locator('.cgo').focus(); await push(); await wait(100);
  assert.equal(await page.evaluate(() => document.activeElement.className.includes('cgo') && document.activeElement.closest('.ledcell').dataset.slot), '1', 'vẽ lại: focus vẫn ở GO ô 1');
  await cell(1).locator('.cmore').focus(); await push(); await wait(100);
  assert.equal(await page.evaluate(() => document.activeElement.className.includes('cmore') && document.activeElement.closest('.ledcell').dataset.slot), '1', 'vẽ lại: focus vẫn ở ⋯ ô 1');
  // kéo thả vẫn dùng được (khung ô kéo được)
  assert.equal(await cell(1).getAttribute('draggable'), 'true');

  // 11) Xoá khỏi lưới
  await cell(1).locator('.cmore').click(); await page.click('#clipMDel'); await wait(150);
  assert.deepEqual(last('clipClear')[1], [tab, 1]); assert.equal(await cell(1).evaluate(e => e.classList.contains('empty')), true, 'ô thành trống'); assert.ok(/Đã bỏ clip/.test(await toast()) && /file vẫn còn/.test(await toast()));
  assert.equal(await vis('#clipMenu'), false); assert.equal(fs.existsSync(B), true, 'không xoá file trên máy');

  // 12) clip fx/file mất: Cut trong menu bị tắt cho clip chưa phát được
  await cell(5).locator('.cmore').click(); assert.equal(await page.locator('#clipMCut').isDisabled(), true, 'clip fx: Cut tắt'); assert.equal(await page.evaluate(() => document.activeElement.id), 'clipMFx', 'focus vào mục dùng được đầu tiên (Đổi hiệu ứng…)'); await page.keyboard.press('Escape');
  await cell(2).locator('.cmore').click(); assert.equal(await page.locator('#clipMCut').isDisabled(), true, 'file mất: Cut tắt'); await page.keyboard.press('Escape');

  // 13) hàng cuối cùng: menu không tràn đáy màn hình thấp
  const small = await open(1366, 768);
  await small.page.waitForTimeout(250);
  const sc = i => small.page.locator('#clipGrid [data-slot="' + i + '"]');
  assert.equal(await small.page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, '1366×768 không tràn ngang');
  await sc(5).locator('.cmore').scrollIntoViewIfNeeded(); await sc(5).locator('.cmore').click(); await small.page.waitForTimeout(80);
  { const mb = await small.page.locator('#clipMenu').boundingBox(); assert.ok(mb.y >= 0 && mb.y + mb.height <= 768 + 1, 'menu nằm trong màn hình thấp (' + Math.round(mb.y) + '+' + Math.round(mb.height) + ')'); }
  await small.page.close();

  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  await browser.close();
  console.log('14.5 lưới clip GO/soi trước/menu ⋯ (GO + mặt ô + Cut/Lặp/Tiếng/Đổi tên/Xoá, tô ô đang chiếu & soi trước, file mất/clip fx báo rõ, bàn phím, không nút lồng nút, không tràn): đạt');
})().catch(e => { console.error(e); process.exit(1); });

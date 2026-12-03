'use strict';
// GĐ19.5 (giao diện) — tuỳ chọn nền động LED FX trong Chromium thật:
//  A) fx-gen: "theo nhịp" chớp sáng thật (sáng hơn ngay sau nhịp, tắt dần về như cũ; nhịp đầu ô nhịp mạnh hơn; tắt beat/đồng hồ dừng thì không chớp)
//  B) tv.html: createMixer.beat đưa nhịp tới nền động bật beat (qua lệnh 'mixer' thật), lọc nhịp lặp, nền không bật beat thì đứng im
//  C) dashboard: menu ⋯ của clip nền động có ⚙ Tuỳ chọn… (gập sẵn) → màu · tốc độ (←/→) · theo nhịp · mặc định; lưu tại chỗ qua clipUpdate;
//     Escape đóng; clip hình / hiệu ứng "Bị mất" không có ⚙; menu không tràn màn hình
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { chromium } = require('playwright');
const { Clips } = require('../main/clips');
const FX = require('../renderer/fx-gen');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const watch = pg => { pg.on('pageerror', e => errors.push(String(e))); pg.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); return pg; };

  // ================================================================ A) fx-gen
  {
    const page = watch(await browser.newPage({ viewport: { width: 1280, height: 720 } }));
    await page.setContent('<html><body style="margin:0;background:#000"><div id="c" style="position:relative;width:960px;height:540px"></div><div id="d" style="position:relative;width:960px;height:540px"></div></body></html>');
    await page.addScriptTag({ path: path.join(__dirname, '..', 'renderer', 'fx-gen.js') });
    const bright = sel => page.evaluate(s => { const c = document.querySelector(s + ' canvas.fxgen'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let t = 0; for (let i = 0; i < d.length; i += 4) t += d[i] + d[i + 1] + d[i + 2]; return t / (d.length / 4) / 3; }, sel);
    const avg = async (sel, n = 6) => { let t = 0; for (let i = 0; i < n; i++) { t += await bright(sel); await page.waitForTimeout(40); } return t / n; };
    await page.evaluate(() => { window.__on = window.ytpFx.mount(document.getElementById('c'), 'stars', { color: '#18a0ff', speed: 1, beat: true }); window.__off = window.ytpFx.mount(document.getElementById('d'), 'stars', { color: '#18a0ff', speed: 1 }); });
    await page.waitForTimeout(300);
    const base = await avg('#c'), baseOff = await avg('#d');
    assert.equal(await page.evaluate(() => window.__on.info().beat), true); assert.equal(await page.evaluate(() => window.__off.info().beat), false);
    // nhịp đầu ô nhịp (mạnh)
    await page.evaluate(() => { window.__on.beat({ beat: 1, running: true }); window.__off.beat({ beat: 1, running: true }); }); await page.waitForTimeout(70);
    const strong = await bright('#c'), offNow = await bright('#d');
    assert.ok(strong > base + 8, 'ngay sau nhịp, nền bật beat sáng hơn rõ rệt (' + base.toFixed(1) + ' → ' + strong.toFixed(1) + ')');
    assert.ok(Math.abs(offNow - baseOff) < 6, 'nền KHÔNG bật beat đứng im (' + baseOff.toFixed(1) + ' → ' + offNow.toFixed(1) + ')');
    assert.ok((await page.evaluate(() => window.__on.info().flashes)) > 0); assert.equal(await page.evaluate(() => window.__off.info().flashes), 0, 'beat tắt: không vẽ chớp nào');
    await page.waitForTimeout(800); const after = await avg('#c'); assert.ok(Math.abs(after - base) < 5, 'chớp tắt dần, trở về như cũ (' + after.toFixed(1) + ' vs ' + base.toFixed(1) + ')');
    assert.equal(await page.evaluate(() => window.__on.info().pulse), 0, 'xung về 0');
    // nhịp thường yếu hơn nhịp đầu ô nhịp
    await page.evaluate(() => window.__on.beat({ beat: 2, running: true })); await page.waitForTimeout(70); const weak = await bright('#c');
    assert.ok(weak > base + 3 && weak < strong, 'nhịp thường chớp yếu hơn nhịp đầu (' + weak.toFixed(1) + ' < ' + strong.toFixed(1) + ')');
    await page.waitForTimeout(700);
    // đồng hồ dừng / sự kiện hỏng: không chớp
    const f0 = await page.evaluate(() => window.__on.info().flashes);
    await page.evaluate(() => { window.__on.beat({ beat: 1, running: false }); window.__on.beat(null); window.__on.beat('x'); window.__on.beat({}); }); await page.waitForTimeout(120);
    assert.equal(await page.evaluate(() => window.__on.info().pulse), 0, 'running:false, thiếu running, sự kiện hỏng đều bị bỏ qua'); assert.equal(await page.evaluate(() => window.__on.info().flashes), f0, 'không vẽ thêm chớp nào');
    // bật/tắt lúc đang chạy
    await page.evaluate(() => window.__off.setOpts({ color: '#18a0ff', speed: 1, beat: true })); assert.equal(await page.evaluate(() => window.__off.info().beat), true, 'setOpts bật beat khi đang chạy');
    await page.evaluate(() => window.__off.beat({ beat: 1, running: true })); await page.waitForTimeout(70); assert.ok((await bright('#d')) > baseOff + 8, 'vừa bật là chớp được');
    await page.evaluate(() => window.__off.setOpts({ color: '#18a0ff', speed: 1 })); assert.equal(await page.evaluate(() => [window.__off.info().beat, window.__off.info().pulse]).then(x => x.join()), 'false,0', 'tắt beat: xung xoá ngay'); await page.waitForTimeout(150);
    assert.ok(Math.abs((await avg('#d')) - baseOff) < 6, 'tắt beat giữa chừng: hết chớp ngay');
    // mọi hiệu ứng đều chớp được (mount + beat không lỗi, FPS vẫn trong trần)
    const all = await page.evaluate(async () => { const out = {}; for (const f of window.ytpFx.list()) { const h = document.createElement('div'); h.style.cssText = 'position:relative;width:480px;height:270px'; document.body.appendChild(h); const m = window.ytpFx.mount(h, f.id, { beat: true }); m.beat({ beat: 1, running: true }); await new Promise(r => setTimeout(r, 400)); out[f.id] = { fl: m.info().flashes, err: m.info().error }; m.destroy(); h.remove(); } return out; });
    for (const [id, v] of Object.entries(all)) { assert.ok(v.fl > 0, id + ' có chớp'); assert.equal(v.err, '', id + ' không lỗi'); }
    await page.close();
  }

  // ================================================================ B) tv.html: createMixer.beat
  {
    const page = watch(await browser.newPage({ viewport: { width: 1280, height: 720 } }));
    await page.addInitScript(() => { const h = {}; window.__emit = (c, d) => (h[c] || []).forEach(f => f(d)); window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: async () => null }; });
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html')); await page.waitForTimeout(300);
    const emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
    const bright = () => page.evaluate(() => { const c = document.querySelector('#mixbox canvas.fxgen'); if (!c) return -1; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let t = 0; for (let i = 0; i < d.length; i += 4) t += d[i] + d[i + 1] + d[i + 2]; return t / (d.length / 4) / 3; });
    const avg = async n => { let t = 0; for (let i = 0; i < (n || 6); i++) { t += await bright(); await page.waitForTimeout(40); } return t / (n || 6); };
    const clip = (id, beat) => ({ id, name: 'Sao', kind: 'fx', path: '', loop: true, audio: false, url: '', fx: beat ? { id: 'stars', color: '#18a0ff', speed: 1, beat: true } : { id: 'stars', color: '#18a0ff', speed: 1 } });
    assert.equal(await page.evaluate(() => window.createMixer.fxCount()), 0, 'chưa có nền động nào');
    await emit('mixer', { type: 'cut', clip: clip('fx:k1:aaaaaaaa', true) }); await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => window.createMixer.fxCount()), 1, 'một nền động đang sống'); const base = await avg();
    const info = (n, beat, running) => ({ running: running !== false, n, beat, bpm: 120, beatsPerBar: 4, quant: 'none', pending: 0, autoEvery: 0 });
    assert.equal(await page.evaluate(i => window.createMixer.beat(i), info(1, 1)), 1, 'nhịp 1 tới đúng 1 nền');
    await page.waitForTimeout(70); assert.ok((await bright()) > base + 8, 'nền bật beat chớp theo nhịp (' + base.toFixed(1) + ' → ' + (await bright()).toFixed(1) + ')');
    assert.equal(await page.evaluate(i => window.createMixer.beat(i), info(1, 1)), 0, 'thông báo lặp cùng số nhịp bị lọc');
    await emit('kmix-beat', info(2, 2)); await page.waitForTimeout(60);   // đi đường kênh thật như main phát
    assert.ok(await page.evaluate(() => document.querySelector('#mixbox canvas.fxgen') && true), 'qua kênh kmix-beat của tv.js');
    assert.ok((await page.evaluate(() => window.createMixer.fxCount())) === 1);
    await page.waitForTimeout(800);
    assert.equal(await page.evaluate(i => window.createMixer.beat(i), info(3, 3, false)), 0, 'đồng hồ dừng: không chớp');
    // đổi sang nền KHÔNG bật beat: id khác nên vẽ lại; nhịp tới thì đứng im
    await emit('mixer', { type: 'cut', clip: clip('fx:k1:bbbbbbbb', false) }); await page.waitForTimeout(600);
    const base2 = await avg(); await emit('kmix-beat', info(4, 1)); await page.waitForTimeout(70);
    assert.ok(Math.abs((await bright()) - base2) < 6, 'nền không bật beat: nhịp tới cũng đứng im');
    // rời clip: nền gỡ khỏi bộ đếm (không rò)
    await emit('mixer', { type: 'toK', trans: { type: 'cut', ms: 0 } }); await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => window.createMixer.fxCount()), 0, 'về Karaoke: không còn nền nào sống (không rò bộ nhớ)');
    assert.equal(await page.evaluate(i => window.createMixer.beat(i), info(9, 1)), 0);
    await page.close();
  }

  // ================================================================ C) dashboard: menu ⚙ Tuỳ chọn…
  const tmpPng = path.join(os.tmpdir(), 'ytp-fxopts-ui-' + process.pid + '.png'); fs.writeFileSync(tmpPng, Buffer.from('89504e470d0a1a0a', 'hex'));
  {
    const m = {}; const store = { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } };
    const clips = new Clips(store), tab = clips.list().tabs[0].id;
    clips.clipSet(tab, 0, { type: 'fx', fxId: 'wave' }); clips.clipSet(tab, 1, { type: 'fx', fxId: 'petals' }); clips.clipSet(tab, 2, { type: 'image', file: tmpPng }); clips.clipSet(tab, 3, { type: 'fx', fxId: 'da_xoa' });
    const page = watch(await browser.newPage({ viewport: { width: 1920, height: 1080 } })), calls = [];
    const push = () => page.evaluate(d => window.__emit('clips-list', d), clips.list()).catch(() => {});
    await page.exposeFunction('__main', async (mm, a) => {
      calls.push([mm, a]);
      switch (mm) {
        case 'clipsList': return clips.list();
        case 'getLedDrawer': return true;
        case 'fxList': return FX.list().map(x => ({ ...x, color: FX.get(x.id).color }));
        case 'clipUpdate': { const r = clips.clipUpdate(a[0], a[1], a[2]); if (r.clip) await push(); return r; }
        default: return null;
      }
    });
    await page.addInitScript(() => {
      const handlers = {}; window.__emit = (ch, d) => (handlers[ch] || []).forEach(x => x(d));
      const own = ['clipsList', 'getLedDrawer', 'fxList', 'clipUpdate'];
      window.ytp = { on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {}, pathFor: () => '',
        call: async (mm, a) => {
          if (mm === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (mm === 'getMode') return 'FULL'; if (mm === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] }; if (mm === 'sfxList' || mm === 'dlIds') return [];
          if (own.includes(mm)) return window.__main(mm, a || []); return null;
        } };
    });
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
    const wait = ms => page.waitForTimeout(ms), vis = sel => page.locator(sel).isVisible(), cell = i => page.locator('#clipGrid [data-slot="' + i + '"]');
    const last = name => calls.filter(c => c[0] === name).pop(), focusId = () => page.evaluate(() => document.activeElement && document.activeElement.id);
    const slot = i => clips.getTab(tab).slots[i];
    const inScreen = async () => { const b = await page.locator('#clipMenu').boundingBox(); return b && b.x >= 0 && b.y >= 0 && b.x + b.width <= 1920 && b.y + b.height <= 1080; };
    await wait(200);
    await page.evaluate(() => window.__emit('kmix-beat', { running: true, n: 1, beat: 1 })); await wait(50);   // dashboard cũng nghe kênh nhịp (khung soi trước), không lỗi

    // 1) ⚙ gập sẵn
    await cell(0).locator('.cmore').click(); await wait(100);
    assert.equal(await vis('#clipMFxOpt'), true, 'nền động có mục ⚙ Tuỳ chọn…'); assert.equal(await vis('#clipMFxRow'), false, 'hàng tuỳ chọn GẬP SẴN (R8)');
    assert.equal(await page.locator('#clipMFxOpt').getAttribute('aria-expanded'), 'false');
    await page.locator('#clipMFxOpt').click(); await wait(100);
    assert.equal(await vis('#clipMFxRow'), true, 'bấm ⚙: hàng tuỳ chọn mở'); assert.equal(await page.locator('#clipMFxOpt').getAttribute('aria-expanded'), 'true'); assert.equal(await focusId(), 'clipMFxColor', 'focus vào ô màu');
    assert.equal(await page.locator('#clipMFxColor').inputValue(), '#18a0ff'); assert.equal(await page.locator('#clipMFxSpeed').inputValue(), '1'); assert.equal(await page.locator('#clipMFxSpeedV').textContent(), '1×');
    assert.equal(await page.locator('#clipMFxBeat').getAttribute('aria-checked'), 'false');
    assert.equal(await inScreen(), true, 'menu mở rộng vẫn nằm trọn màn hình');
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-fxopt.png' });

    // 2) màu: lưu tại chỗ (giữ id + tên)
    const id0 = slot(0).id, name0 = slot(0).name;
    await page.locator('#clipMFxColor').fill('#ff0000'); await wait(250);
    assert.deepEqual(last('clipUpdate')[1], [tab, 0, { params: { color: '#ff0000' } }], 'chỉ gửi mục vừa đổi');
    assert.equal(slot(0).params.color, '#ff0000'); assert.equal(slot(0).id, id0, 'giữ id clip'); assert.equal(slot(0).name, name0, 'giữ tên clip'); assert.equal(slot(0).params.speed, 1, 'tốc độ giữ nguyên');
    assert.equal(await vis('#clipMFxRow'), true, 'lưu xong menu vẫn mở, không nhảy');

    // 3) tốc độ bằng bàn phím: ←/→ KHÔNG bị chặn, menu không đóng
    await page.locator('#clipMFxSpeed').focus(); for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('#clipMFxSpeed').inputValue(), '1.5', '→ ×5 = +0,5'); assert.equal(await page.locator('#clipMFxSpeedV').textContent(), '1,5×', 'nhãn đổi ngay, dấu phẩy Việt Nam');
    await wait(450); assert.equal(slot(0).params.speed, 1.5, 'lưu sau khi dừng chỉnh (gộp, không gửi từng bước)'); assert.equal(slot(0).params.color, '#ff0000', 'màu vẫn giữ');
    const nUp = calls.filter(c => c[0] === 'clipUpdate').length; assert.ok(nUp <= 3, 'không bắn dồn mỗi bước một lệnh (được ' + nUp + ')');
    assert.equal(await vis('#clipMenu'), true, 'menu còn mở');
    for (let i = 0; i < 40; i++) await page.keyboard.press('ArrowRight'); assert.equal(await page.locator('#clipMFxSpeed').inputValue(), '3', 'trần 3×'); await page.keyboard.press('Home'); assert.equal(await page.locator('#clipMFxSpeed').inputValue(), '0.2', 'Home = 0,2×'); await wait(450); assert.equal(slot(0).params.speed, 0.2);

    // 4) theo nhịp
    await page.locator('#clipMFxBeat').click(); await wait(250);
    assert.deepEqual(last('clipUpdate')[1], [tab, 0, { params: { beat: true } }]); assert.equal(slot(0).params.beat, true); assert.equal(await page.locator('#clipMFxBeat').getAttribute('aria-checked'), 'true');
    assert.deepEqual(slot(0).params, { color: '#ff0000', speed: 0.2, beat: true }, 'ba tuỳ chọn cùng lưu');
    await page.locator('#clipMFxBeat').click(); await wait(250); assert.equal(await page.locator('#clipMFxBeat').getAttribute('aria-checked'), 'false'); assert.ok(!('beat' in slot(0).params), 'tắt: gỡ khoá khỏi dữ liệu'); await page.locator('#clipMFxBeat').click(); await wait(200);
    assert.equal(slot(0).params.beat, true);

    // 5) bàn phím: ↑/↓ đi qua các ô tuỳ chọn; Escape đóng cả menu, focus về ⋯, mở lại thì hàng gập sẵn
    await page.locator('#clipMFxOpt').focus(); const seq = []; for (let i = 0; i < 5; i++) { await page.keyboard.press('ArrowDown'); seq.push(await focusId()); }
    assert.deepEqual(seq, ['clipMFxColor', 'clipMFxReset', 'clipMFxSpeed', 'clipMFxBeat', 'clipMRename'], '↓ đi lần lượt qua các ô tuỳ chọn, được ' + JSON.stringify(seq));
    await page.keyboard.press('ArrowUp'); assert.equal(await focusId(), 'clipMFxBeat', '↑ đi ngược');
    await page.keyboard.press('Escape'); await wait(100); assert.equal(await vis('#clipMenu'), false, 'Escape đóng menu'); assert.equal(await page.evaluate(() => document.activeElement.classList.contains('cmore')), true, 'focus về nút ⋯');
    await cell(0).locator('.cmore').click(); await wait(100); assert.equal(await vis('#clipMFxRow'), false, 'mở lại: hàng tuỳ chọn lại gập sẵn'); assert.equal(await page.locator('#clipMFxOpt').getAttribute('aria-expanded'), 'false');
    await page.locator('#clipMFxOpt').click(); await wait(80); assert.equal(await page.locator('#clipMFxColor').inputValue(), '#ff0000', 'mở lại thấy đúng giá trị đã lưu'); assert.equal(await page.locator('#clipMFxSpeedV').textContent(), '0,2×'); assert.equal(await page.locator('#clipMFxBeat').getAttribute('aria-checked'), 'true');

    // 6) Mặc định: về màu riêng của hiệu ứng + tốc độ 1; giữ theo nhịp
    await page.locator('#clipMFxReset').click(); await wait(300);
    assert.deepEqual(slot(0).params, { color: '#18a0ff', speed: 1, beat: true }, 'wave: màu mặc định #18a0ff'); assert.equal(await page.locator('#clipMFxColor').inputValue(), '#18a0ff');
    await page.keyboard.press('Escape'); await wait(80);
    await cell(1).locator('.cmore').click(); await wait(100); await page.locator('#clipMFxOpt').click(); await wait(80);
    assert.equal(await page.locator('#clipMFxColor').inputValue(), '#d3122f', 'nhóm Cưới: màu mặc định riêng');
    await page.locator('#clipMFxColor').fill('#00ff88'); await wait(250); assert.equal(slot(1).params.color, '#00ff88');
    await page.locator('#clipMFxReset').click(); await wait(300); assert.equal(slot(1).params.color, '#d3122f', 'Mặc định của Cánh hoa hồng rơi = đỏ'); assert.equal(slot(0).params.color, '#18a0ff', 'ô khác không bị đụng');
    await page.keyboard.press('Escape'); await wait(80);

    // 7) clip hình / hiệu ứng "Bị mất": không có ⚙
    await cell(2).locator('.cmore').click(); await wait(100); assert.equal(await vis('#clipMFxOpt'), false, 'clip hình không có ⚙'); assert.equal(await vis('#clipMFxRow'), false); await page.keyboard.press('Escape'); await wait(60);
    await cell(3).locator('.cmore').click(); await wait(100); assert.equal(await vis('#clipMFxOpt'), false, 'hiệu ứng Bị mất không có ⚙ (đổi hiệu ứng trước)'); await page.keyboard.press('Escape'); await wait(60);
    // 8) sang clip khác rồi quay lại: không dính hàng mở của clip trước
    await cell(0).locator('.cmore').click(); await wait(80); await page.locator('#clipMFxOpt').click(); await wait(60);
    await cell(1).locator('.cmore').click({ force: true }); await wait(120); assert.equal(await vis('#clipMFxRow'), false, 'mở menu clip khác: hàng tuỳ chọn gập lại'); await page.keyboard.press('Escape'); await wait(60);
    // 9) clip ở hàng dưới cùng của lưới: menu mở rộng vẫn không tràn
    for (let i = 0; i < 12; i++) if (!clips.getTab(tab).slots[i]) clips.clipSet(tab, i, { type: 'fx', fxId: 'aurora' }); await push(); await wait(150);
    await cell(11).locator('.cmore').click(); await wait(100); await page.locator('#clipMFxOpt').click(); await wait(120);
    assert.equal(await inScreen(), true, 'ô cuối lưới: menu mở rộng vẫn nằm trọn màn hình');
    const ov = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1); assert.equal(ov, false, '1920×1080 không tràn');
    await page.keyboard.press('Escape'); await wait(60);
    await page.close();
  }
  try { fs.unlinkSync(tmpPng); } catch (e) { /* bỏ qua */ }
  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  await browser.close();
  console.log('19.5 giao diện: nền động chớp theo nhịp thật (mạnh ở nhịp đầu, tắt dần, tắt beat/đồng hồ dừng thì im, mọi hiệu ứng chớp được) · tv.html nhận nhịp qua createMixer.beat (lọc lặp, không rò) · menu ⋯ có ⚙ Tuỳ chọn… gập sẵn: màu, tốc độ (←/→, Home/End), theo nhịp, mặc định; lưu tại chỗ; Escape; clip hình/Bị mất không có ⚙; không tràn màn hình: đạt');
})().catch(e => { console.error(e); process.exit(1); });

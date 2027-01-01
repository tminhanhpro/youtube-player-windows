'use strict';
// GĐ13.14 — mục Stinger trong ⚙ của Bàn LED (Chromium thật; main/mixer.js + main/store.js THẬT làm bộ não giả): 2 mục Stinger ở "Quick Play dùng", 2 hàng chọn file + ô "Cắt … ms" + ✕,
// cảnh báo file không phải .webm, file mất, ép khoảng cắt, gõ số không kích hoạt phím tắt, mũi tên bỏ qua nút khoá, nhớ khi mở cửa sổ sau, không tràn 4 cỡ, KARAOKE không thấy.
require('./_them-menu');
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { chromium } = require('playwright');
const { Mixer } = require('../main/mixer'); const { Store, Settings } = require('../main/store');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const shots = process.env.LED_SHOT ? path.join(__dirname, '..', 'docs', 'nghiem-thu') : null; if (shots) fs.mkdirSync(shots, { recursive: true });
  const settings = new Settings(new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-stui-'))));
  const mixer = new Mixer(() => {});
  const gone = new Set(); let picks = ['C:\\Clip\\Stinger_Cuoi_Hoa_Hong_Rat_Dai_Ten_File_De_Thu_Tran_Menu.mp4', 'D:\\Led\\whoosh.webm', 'D:\\Led\\whoosh2.webm'], pickN = 0;
  const info = () => settings.stingers.map((s, i) => ({ slot: i + 1, file: s.file, name: s.file ? s.file.split(/[\\/]/).pop() : '', cutMs: s.cutMs, ok: !!s.file && !gone.has(s.file), warn: !!s.file && !/\.webm$/i.test(s.file) }));   // giống stingerInfo ở main.js
  const calls = [];
  async function open(w, h, mode) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.exposeFunction('__main', async (m, a) => {
      calls.push([m, a]);
      switch (m) {
        case 'mixerSync': return mixer.syncCmd();
        case 'getLedDrawer': return true; case 'getLedAutoK': return true;
        case 'getLedQuick': return { fx: settings.quickPlayFx, sec: settings.quickPlaySec, ftb: settings.ftbSec };
        case 'setLedQuick': { const o = a[0] || {}; if (o.fx !== undefined) settings.quickPlayFx = o.fx; if (o.sec !== undefined) settings.quickPlaySec = o.sec; if (o.ftb !== undefined) settings.ftbSec = o.ftb; return { fx: settings.quickPlayFx, sec: settings.quickPlaySec, ftb: settings.ftbSec }; }
        case 'getLedStingers': return info();
        case 'ledPickStinger': { const slot = a[0] === 2 ? 2 : 1, arr = settings.stingers; if (pickN < picks.length) { arr[slot - 1] = { ...arr[slot - 1], file: picks[pickN++] }; settings.stingers = arr; } return info(); }
        case 'setLedStinger': { const slot = a[0] === 2 ? 2 : 1, o = a[1] || {}, arr = settings.stingers, cur = arr[slot - 1]; arr[slot - 1] = { file: o.file === '' ? '' : cur.file, cutMs: o.cutMs !== undefined ? o.cutMs : cur.cutMs }; settings.stingers = arr; return info(); }
        default: return null;
      }
    });
    await page.addInitScript(mm => {
      const handlers = {}; window.__sends = []; window.__calls = [];
      window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
      window.ytp = {
        on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: (ch, d) => { window.__sends.push([ch, d]); },
        call: async (m, a) => {
          window.__calls.push(m);
          if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (m === 'getMode') return mm; if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] }; if (m === 'sfxList' || m === 'dlIds') return [];
          if (['mixerSync', 'getLedDrawer', 'getLedAutoK', 'getLedQuick', 'setLedQuick', 'getLedStingers', 'ledPickStinger', 'setLedStinger'].includes(m)) return window.__main(m, a || []);
          return null;
        }
      };
    }, mode || 'FULL');
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
    return page;
  }
  const page = await open(1920, 1080);
  const wait = ms => page.waitForTimeout(ms);
  const vis = sel => page.evaluate(s => { const e = document.querySelector(s); if (!e || e.hidden) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }, sel);
  const text = sel => page.locator(sel).innerText();
  const sendsPlay = () => page.evaluate(() => window.__sends.filter(m => m[0] === 'player-event' && m[1].kind !== 'pos').length);
  const row = n => ({ pick: `#prepPop [data-stpick="${n}"]`, cut: `#prepPop [data-stcut="${n}"]`, clr: `#prepPop [data-stclr="${n}"]` });   // UX.5a: Stinger ở ngăn CHUẨN BỊ (#prepBtn), kiểu Quick Play vẫn ở ⚙ Bàn LED
  const prepOpen = async () => { await page.keyboard.press('Escape'); await wait(40); await page.click('#prepBtn'); await wait(80); };

  // 1) mặc định: 2 mục Stinger trong "Quick Play dùng", 2 hàng trống, ✕ khoá, cắt 500, không cảnh báo
  await page.click('#ledGear'); await wait(80);
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#ledOpts [data-qfx]')].map(b => b.dataset.qfx)), ['tbar', 'cut', 'fade', 'merge', 'wipe', 'cubezoom', 'stinger1', 'stinger2'], '8 kiểu Quick Play, Stinger 1/2 ở cuối');
  await prepOpen();
  for (const n of [1, 2]) { const r = row(n); assert.ok((await text(r.pick)).includes('Chưa chọn file'), 'ô ' + n + ' chưa chọn file'); assert.equal(await page.locator(r.cut).inputValue(), '500', 'cắt mặc định 500'); assert.equal(await page.locator(r.clr).isDisabled(), true, '✕ khoá khi chưa có file'); }
  assert.equal(await vis('#stWarn'), false, 'không cảnh báo khi chưa chọn file');

  // 2) chọn Stinger 1 cho Quick Play: tooltip nói Stinger 1, không nói số giây
  await page.click('#ledGear'); await wait(80); await page.click('#ledOpts [data-qfx="stinger1"]'); await wait(80);
  assert.equal(settings.quickPlayFx, 'stinger1'); assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#ledOpts [data-qfx][aria-checked=true]')].map(b => b.dataset.qfx)), ['stinger1']);
  { const t = await page.locator('#ledQuick').getAttribute('title'); assert.ok(t.includes('Stinger 1') && !t.includes('giây'), 'tooltip Quick Play theo Stinger 1, không nói giây: ' + t); }

  // 3) chọn file .mp4 cho ô 1: hiện tên, ✕ mở, cảnh báo không trong suốt + toast
  await prepOpen(); await page.click(row(1).pick); await wait(150);
  assert.ok((await text(row(1).pick)).includes('Stinger_Cuoi_Hoa_Hong'), 'ô 1 hiện tên file'); assert.equal(await page.locator(row(1).clr).isDisabled(), false, '✕ mở khi có file');
  assert.equal(await vis('#stWarn'), true, 'file .mp4: cảnh báo'); assert.ok((await text('#stWarn')).includes('Stinger 1') && (await text('#stWarn')).includes('.webm'), 'cảnh báo nêu ô và .webm');
  assert.ok((await page.locator('#toast').innerText()).includes('không trong suốt'), 'toast cảnh báo khi vừa chọn .mp4');
  assert.equal(settings.stingers[0].file, picks[0]); assert.equal(settings.stingers[0].cutMs, 500, 'chọn file giữ nguyên thời điểm cắt');
  assert.equal(await page.locator(row(1).pick).getAttribute('title'), picks[0], 'tooltip = đường dẫn đầy đủ');

  // 4) ô 2 chọn .webm: không thêm cảnh báo cho ô 2; thay ô 1 bằng .webm thì hết cảnh báo
  await page.click(row(2).pick); await wait(150);
  assert.ok((await text(row(2).pick)).includes('whoosh.webm')); assert.ok((await text('#stWarn')).startsWith('Stinger 1'), 'chỉ cảnh báo ô 1 (ô 2 là .webm)');
  await page.click(row(1).pick); await wait(150);
  assert.equal(await vis('#stWarn'), false, 'cả 2 ô .webm: hết cảnh báo'); assert.ok((await text(row(1).pick)).includes('whoosh2.webm'));

  // 5) ô "Cắt … ms": gõ số, ép khoảng, không kích hoạt phím tắt của dashboard
  const before = await sendsPlay();
  await page.fill(row(1).cut, '1234'); await page.keyboard.press('Tab'); await wait(120);
  assert.equal(settings.stingers[0].cutMs, 1234, 'cắt 1234 ms đã lưu'); assert.equal(await page.locator(row(1).cut).inputValue(), '1234');
  await page.click(row(2).cut); await page.keyboard.type('99999'); await page.keyboard.press('Tab'); await wait(120);
  assert.equal(settings.stingers[1].cutMs, 10000, 'cắt ép tối đa 10000'); assert.equal(await page.locator(row(2).cut).inputValue(), '10000', 'ô hiện lại số đã ép');
  await page.fill(row(2).cut, '-50'); await page.keyboard.press('Tab'); await wait(120); assert.equal(settings.stingers[1].cutMs, 0, 'âm -> 0'); assert.equal(await page.locator(row(2).cut).inputValue(), '0');
  await page.evaluate(() => { window.__calls.length = 0; });
  await page.click(row(1).cut); await page.keyboard.type('5 m o w f 9 + -'); await page.keyboard.press('Space'); await wait(80);
  assert.equal(await sendsPlay(), before, 'gõ trong ô cắt không phát sinh sự kiện trình phát');
  assert.deepEqual(await page.evaluate(() => window.__calls.filter(c => /^(pause|resume|setDuck|fadeOut|changeVolume|sfx|playSfx|skip|banner)/i.test(c))), [], 'gõ số/M/O/W/F/+/-/Space trong ô cắt KHÔNG kích hoạt phím tắt (hiệu ứng 1–9, MC, fade, âm lượng, tạm dừng)');
  assert.equal(await vis('#prepPop'), true, 'bảng CHUẨN BỊ vẫn mở khi gõ');
  await page.fill(row(1).cut, '1234'); await page.keyboard.press('Tab'); await wait(120); assert.equal(settings.stingers[0].cutMs, 1234);   // trả về 1234 (lúc gõ thử đã thêm số 5 vào cuối)

  // 6) bàn phím: mũi tên bỏ qua ✕ đang khoá; ✕ bỏ file
  await page.click(row(1).clr); await wait(120);
  assert.equal(settings.stingers[0].file, '', 'bỏ file ô 1'); assert.equal(settings.stingers[0].cutMs, 1234, 'bỏ file giữ thời điểm cắt'); assert.ok((await text(row(1).pick)).includes('Chưa chọn file')); assert.equal(await page.locator(row(1).clr).isDisabled(), true);
  await page.focus(row(1).pick); await page.keyboard.press('ArrowDown'); assert.notEqual(await page.evaluate(() => document.activeElement.dataset.stclr), '1', 'mũi tên không kẹt vào ✕ đang khoá');
  await page.keyboard.press('End'); assert.equal(await page.evaluate(() => document.activeElement.dataset.stclr), '2', 'End -> mục cuối của bảng CHUẨN BỊ = ✕ ô 2 (đang mở vì ô 2 có file)');
  await page.keyboard.press('ArrowUp'); assert.equal(await page.evaluate(() => document.activeElement.dataset.stpick), '2', 'ArrowUp -> chọn file Stinger 2');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); assert.equal(await page.evaluate(() => document.activeElement.id), 'prepTpl', 'ArrowDown chạy vòng về mục đầu bảng');

  // 7) file mất: báo "File bị mất", đánh dấu, vẫn bỏ được
  gone.add(picks[1]); await page.keyboard.press('Escape'); await page.click('#prepBtn'); await page.click(row(2).pick); await wait(150);   // chọn lại ô 2 -> main trả info mới (picks hết nên giữ nguyên file cũ, nay đã "mất")
  assert.ok((await text(row(2).pick)).includes('File bị mất'), 'file không còn: ghi rõ'); assert.equal(await page.locator(row(2).pick).evaluate(e => e.classList.contains('miss')), true); assert.equal(await page.locator(row(2).clr).isDisabled(), false, 'vẫn bỏ được file mất');
  gone.clear();

  // 8) cửa sổ mở sau đọc đúng
  const p2 = await open(1920, 1080); await p2.click('#prepBtn'); await p2.waitForTimeout(100);
  assert.ok((await p2.locator(row(2).pick).innerText()).includes('whoosh.webm') && (await p2.locator(row(1).pick).innerText()).includes('Chưa chọn file'), 'cửa sổ mới mở đọc đúng 2 ô');
  assert.equal(await p2.locator(row(1).cut).inputValue(), '1234'); await p2.click('#ledGear'); await p2.waitForTimeout(60); assert.deepEqual(await p2.evaluate(() => [...document.querySelectorAll('#ledOpts [data-qfx][aria-checked=true]')].map(b => b.dataset.qfx)), ['stinger1'], 'kiểu Quick Play đã nhớ');
  await p2.close();

  // 9) không tràn ở 4 cỡ (menu ⚙ dài hơn nhưng vẫn nằm trong cửa sổ, kể cả tên file rất dài)
  settings.stingers = [{ file: picks[0], cutMs: 500 }, { file: picks[1], cutMs: 500 }];
  for (const [w, h] of [[1920, 1080], [1600, 900], [1366, 768], [1280, 720]]) {
    await page.setViewportSize({ width: w, height: h }); await wait(150);
    await page.keyboard.press('Escape'); await page.reload(); await wait(500); await page.click('#prepBtn'); await wait(80);
    const mr = await page.evaluate(() => { const r = document.getElementById('prepPop').getBoundingClientRect(); const rows = [...document.querySelectorAll('#prepPop .strow')].map(e => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, h: b.height, sw: e.scrollWidth, cw: e.clientWidth }; }); return { l: r.left, t: r.top, r: r.right, b: r.bottom, vw: innerWidth, vh: innerHeight, sw: document.getElementById('prepPop').scrollWidth, cw: document.getElementById('prepPop').clientWidth, rows, docSw: document.documentElement.scrollWidth }; });
    assert.ok(mr.l >= 0 && mr.t >= 0 && mr.r <= mr.vw && mr.b <= mr.vh, `${w}px: menu ⚙ tràn ra ngoài (${JSON.stringify(mr)})`); assert.ok(mr.sw <= mr.cw + 1 && mr.docSw <= mr.vw + 1, `${w}px: tràn ngang`);
    for (const r of mr.rows) assert.ok(r.sw <= r.cw + 1 && r.r <= mr.r + 1 && r.h < 120, `${w}px: hàng Stinger gọn, không tràn/xuống dòng (${JSON.stringify(r)})`);
    if (shots && (w === 1920 || w === 1280)) await page.screenshot({ path: path.join(shots, `led-stinger-menu-${w}x${h}.png`) });
  }
  await page.setViewportSize({ width: 1920, height: 1080 });

  // 10) KARAOKE: không thấy gì (R1); suốt bài không có lệnh trình phát
  await page.keyboard.press('Escape'); await page.evaluate(() => window.__emit('mode', 'KARAOKE')); await wait(200);
  assert.equal(await vis('#ledDrawer'), false, 'KARAOKE: không thấy Bàn LED'); assert.equal(await vis('#ledOpts'), false);
  assert.equal(await sendsPlay(), 0, 'suốt bài: không có lệnh trình phát');
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close();
  console.log('13.14 giao diện Stinger (⚙: 2 mục ở Quick Play, 2 hàng chọn file + Cắt ms + ✕, cảnh báo .webm + toast, file mất, ép khoảng, gõ số không kích hoạt phím tắt, mũi tên bỏ qua nút khoá, nhớ ở cửa sổ sau, không tràn 4 cỡ, KARAOKE không thấy): đạt');
})().catch(e => { console.error(e); process.exit(1); });

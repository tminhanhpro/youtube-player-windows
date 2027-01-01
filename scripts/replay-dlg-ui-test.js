'use strict';
// GĐ21R.3 + 21R.4 (Chromium thật) — hộp thoại "Phát lại…" trong menu LED ▾. Giao diện THẬT + bộ đệm THẬT (renderer/replaybuf.js, MediaRecorder THẬT trên canvas + WebAudio thay cho cửa sổ TV)
// + cài đặt thật (main/replayconf.js + Settings); chỉ cầu main là giả. Kiểm: mục menu chỉ ở FULL · mở hộp (nhãn, mặc định 30 giây / 0,5×, 4 nút mờ kèm lời giải thích) · ép khoảng 10–60 và lưu
// · 4 tốc độ lưu · không có LED báo đúng · bật bộ đệm → chỉ số \"Đã có trong bộ đệm\" tăng, 4 nút bật · Đánh dấu điểm / Phát lại từ điểm / 5 giây / 10 giây chọn đúng đoạn · đóng hộp không tắt · tắt giải phóng + nhả luồng
// · rời FULL thì tự tắt · không đụng nhạc/hàng đợi · không lỗi JS.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { chromium } = require('playwright');
const { Store, Settings } = require('../main/store');
const RC = require('../main/replayconf');

async function run(browser, mode) {
  const errors = [], page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-rpdlg-'));
  const settings = new Settings(new Store(path.join(tmp, 'cfg')));
  const rc = RC.createReplayConfig({ getBufSec: () => settings.replayBufSec, setBufSec: v => { settings.replayBufSec = v; }, getRate: () => settings.replayRate, setRate: v => { settings.replayRate = v; } });
  let gate = { ok: true }; const calls = []; const played = []; let stops = 0, replayRes = { ok: true, segs: 3, bytes: 3000, rate: 0.5 }, stopRes = { ok: true };
  await page.exposeFunction('__main', async (m, a) => {
    calls.push(m);
    switch (m) {
      case 'getMode': return mode;
      case 'getLedDrawer': return true; case 'getLedAutoK': return true; case 'clipsList': return { max: { tabs: 8, slots: 12 }, tabs: [] }; case 'clipThumbs': return {};
      case 'captureOpen': return gate; case 'captureState': return { armed: false, lastWhy: '' };
      case 'getReplay': return rc.get(); case 'setReplay': return rc.set(a[0]);
    case 'replayPlay': played.push(a[0]); return replayRes; case 'replayStop': stops++; return stopRes;
      default: return null;
    }
  });
  await page.addInitScript(() => {
    const handlers = {}; window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    window.__tracks = [];
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {},
      call: async (name, a) => {
        if (name === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (name === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] }; if (name === 'sfxList' || name === 'dlIds') return [];
        if (name === 'replayPlay' && a && a[0] && Array.isArray(a[0].src)) a = [{ n: a[0].src.length, sizes: a[0].src.map(b => b.byteLength), allAB: a[0].src.every(b => b instanceof ArrayBuffer), mime: a[0].mime, rate: a[0].rate }];   // ArrayBuffer không đi qua exposeFunction: chỉ tóm tắt
        return window.__main(name, a || []);
      }
    };
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getDisplayMedia: async () => {
      const cv = document.createElement('canvas'); cv.width = 320; cv.height = 180; const x = cv.getContext('2d'); let n = 0;
      setInterval(() => { x.fillStyle = 'hsl(' + ((n++ * 25) % 360) + ',80%,45%)'; x.fillRect(0, 0, 320, 180); }, 40);
      const s = cv.captureStream(30);
      const ac = new AudioContext(), osc = ac.createOscillator(), dst = ac.createMediaStreamDestination(); osc.connect(dst); osc.start(); dst.stream.getAudioTracks().forEach(t => s.addTrack(t));
      s.getTracks().forEach(t => window.__tracks.push(t));
      return s;
    } } });
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
  const wait = ms => page.waitForTimeout(ms), $ = s => page.locator(s), emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
  const until = async (fn, ms, what) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 3000)) { if (await fn()) return; await wait(30); } throw new Error('hết giờ chờ: ' + (what || fn)); };
  const state = () => $('.rpdlg [data-r=state]').textContent(), stat = () => $('.rpdlg .arstat').textContent(), meter = () => $('.rpdlg [data-r=meter]').textContent();
  const openFromMenu = async () => { await page.click('#ledSys'); await wait(80); await page.click('#ledSysReplay'); await wait(150); };
  const liveTracks = () => page.evaluate(() => window.__tracks.filter(t => t.readyState === 'live').length);

  // 0) chỉ FULL có mục menu LED ▾; SMIX khoá cả cột chuyển cảnh chứa nút LED ▾ (S9.3)
  if (mode === 'SMIX') {
    const clickable = await page.evaluate(() => { const b = document.getElementById('ledSys'), r = b.getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return e === b || b.contains(e); });
    assert.equal(clickable, false, 'SMIX: LED ▾ nằm trong cột đã khoá'); assert.deepEqual(errors, [], mode + ': không lỗi JS'); await page.close(); return;
  }
  if (mode === 'KARAOKE') {
    assert.equal(await $('#ledSysReplay').isVisible(), false, mode + ': không có mục Phát lại…'); assert.equal(await $('#ledSys').isVisible(), false);
    assert.deepEqual(errors, [], mode + ': không lỗi JS'); await page.close(); fs.rmSync(tmp, { recursive: true, force: true }); return;
  }
  // 1) menu: có mục, nhãn phụ mặc định; KHÔNG có nút ở thanh trên
  await page.click('#ledSys'); await wait(80);
  assert.equal(await $('#ledSysReplay').isVisible(), true); assert.ok(/Phát lại/.test(await $('#ledSysReplay').textContent())); assert.equal(await $('#ledSysReplaySub').textContent(), 'Chiếu lại chậm vài giây vừa qua của màn LED.');
  await page.click('#ledSysReplay'); await wait(150);
  assert.equal(await $('.rpdlg').isVisible(), true); assert.equal(await $('#ledSysMenu').isHidden(), true, 'chọn mục thì menu đóng');
  assert.equal(await state(), 'Đang tắt'); assert.equal(await $('.rpdlg h2').textContent(), 'Phát lại');
  // 2) mặc định, 4 nút mờ kèm lời giải thích
  assert.equal(await $('.rpdlg [data-r=on]').isChecked(), false, 'bộ đệm mặc định TẮT'); assert.equal(await $('.rpdlg [data-r=buf]').inputValue(), '30'); assert.equal(await $('.rpdlg [data-r=rate]').inputValue(), '0.5');
  assert.deepEqual(await page.$$eval('.rpdlg [data-r=rate] option', o => o.map(e => e.textContent)), ['0,25×', '0,5×', '0,75×', '1×']);
  assert.equal(await meter(), 'Bộ đệm đang tắt'); assert.ok(/^Điểm đánh dấu: chưa có/.test(await $('.rpdlg [data-r=mark]').textContent()));
  const btns = ['btnMark', 'btnFrom', 'btn5', 'btn10']; const labels = ['ĐÁNH DẤU ĐIỂM', 'PHÁT LẠI TỪ ĐIỂM ĐÁNH DẤU', '5 GIÂY VỪA QUA', '10 GIÂY VỪA QUA'];
  for (let i = 0; i < 4; i++) { const b = $('.rpdlg [data-r=' + btns[i] + ']'); assert.equal(await b.textContent(), labels[i]); assert.equal(await b.isDisabled(), true, labels[i] + ' mờ khi bộ đệm tắt'); assert.ok(/Bật bộ đệm phát lại trước/.test(await b.getAttribute('title'))); }
  assert.ok(/Bật bộ đệm.*để dùng 4 nút/.test(await $('.rpdlg [data-r=note]').textContent())); assert.ok(/≈ 29,1 MB RAM cho 30 giây ở 8 Mbps/.test(await $('.rpdlg [data-r=ram]').textContent()));
  // 3) ép khoảng và lưu về main; tốc độ
  await $('.rpdlg [data-r=buf]').fill('99'); await $('.rpdlg [data-r=buf]').blur(); await wait(150);
  assert.equal(await $('.rpdlg [data-r=buf]').inputValue(), '60', 'ép về tối đa 60'); assert.equal(settings.replayBufSec, 60); assert.ok(/cho 60 giây/.test(await $('.rpdlg [data-r=ram]').textContent()));
  await $('.rpdlg [data-r=buf]').fill('3'); await $('.rpdlg [data-r=buf]').blur(); await wait(150); assert.equal(await $('.rpdlg [data-r=buf]').inputValue(), '10'); assert.equal(settings.replayBufSec, 10);
  await $('.rpdlg [data-r=buf]').fill(''); await $('.rpdlg [data-r=buf]').blur(); await wait(150); assert.equal(settings.replayBufSec, 10, 'để trống thì giữ nguyên'); assert.equal(await $('.rpdlg [data-r=buf]').inputValue(), '10');
  for (const r of [0.25, 0.75, 1, 0.5]) { await $('.rpdlg [data-r=rate]').selectOption(String(r)); await wait(150); assert.equal(settings.replayRate, r, 'lưu tốc độ ' + r); }
  await $('.rpdlg [data-r=rate]').selectOption('0.25'); await wait(150); assert.ok(/Tốc độ 0,25× dùng cho lần Phát lại kế tiếp/.test(await stat()), await stat());
  // 4) không có LED: báo đúng, tick bỏ lại, không giữ luồng
  gate = { ok: false, why: 'notv' }; await $('.rpdlg [data-r=on]').check({ force: true }).catch(() => {}); await until(async () => /LED/.test(await stat()), 2500, 'báo không có LED');
  assert.equal(await state(), 'Đang tắt'); assert.equal(await $('.rpdlg [data-r=on]').isChecked(), false, 'tick quay về tắt'); assert.equal(await $('.rpdlg .arstat').getAttribute('class').then(c => /lv-bad/.test(c)), true);
  assert.equal(await liveTracks(), 0, 'không có luồng nào đang sống'); assert.equal(await $('.rpdlg [data-r=btn5]').isDisabled(), true); gate = { ok: true };
  // 5) bật bộ đệm thật: số giây (10) dùng đúng số vừa gõ; ngay lúc đầu chưa có đoạn nào
  await $('.rpdlg [data-r=buf]').fill('10'); await $('.rpdlg [data-r=buf]').blur(); await wait(120);
  await $('.rpdlg [data-r=on]').check({ force: true }); await until(async () => /^● Đang đệm/.test(await state()), 4000, 'đang đệm');
  assert.equal(await $('.rpdlg [data-r=on]').isChecked(), true); assert.equal(await liveTracks() > 0, true, 'luồng đang sống');
  for (const b of btns) assert.equal(await $('.rpdlg [data-r=' + b + ']').isDisabled(), false, b + ' bấm được khi đang đệm'); assert.equal(await $('.rpdlg [data-r=note]').textContent(), '');
  assert.ok(/^Đã có trong bộ đệm: \d+ giây \(tối đa 10\)$/.test(await meter()), await meter());
  await $('.rpdlg [data-r=btn5]').click(); await wait(100); assert.ok(/chưa có hình/.test(await stat()), 'chưa có đoạn nào: ' + await stat());
  await $('.rpdlg [data-r=btnFrom]').click(); await wait(100); assert.equal(await stat(), 'Chưa đánh dấu điểm.');
  // 6) chỉ số tăng theo thời gian, tối đa bằng số giây đã chọn
  await until(async () => { const m = /Đã có trong bộ đệm: (\d+) giây/.exec(await meter()); return m && Number(m[1]) >= 2; }, 6000, 'có ≥ 2 giây');
  assert.ok(/^● Đang đệm · [2-9] giây$/.test(await state()), await state()); assert.ok(/^● Đang đệm · \d+ giây$/.test(await $('#ledSysReplaySub').textContent()), 'nhãn phụ ở menu: ' + await $('#ledSysReplaySub').textContent());
  // 7) Đánh dấu điểm → dòng "cách đây"; phát từ điểm: mới đánh dấu thì đợi, sau đó chọn được
  await $('.rpdlg [data-r=btnMark]').click(); await wait(100); assert.ok(/Đã đánh dấu điểm này/.test(await stat())); assert.ok(/^Điểm đánh dấu: cách đây [0-2] giây$/.test(await $('.rpdlg [data-r=mark]').textContent()), await $('.rpdlg [data-r=mark]').textContent());
  await $('.rpdlg [data-r=btnFrom]').click(); await wait(100); assert.ok(/còn quá mới/.test(await stat()) || /lớp phát lại/.test(await stat()), 'mốc vừa đặt: ' + await stat());
  await wait(2600); await $('.rpdlg [data-r=btnFrom]').click(); await wait(150);
  assert.ok(/^Phát lại từ điểm đánh dấu · \d+ đoạn \(\d+ giây\) · 0,25×/.test(await stat()), 'từ điểm đánh dấu, tốc độ lấy từ ô chọn: ' + await stat());
  assert.equal(played.length, 1, 'gửi đúng một lệnh replayPlay'); const p1 = played[0];
  assert.ok(p1.n >= 1 && p1.sizes.length === p1.n && p1.sizes.every(x => x > 0), 'đoạn thật, không rỗng: ' + JSON.stringify(p1)); assert.equal(p1.allAB, true, 'mọi đoạn là ArrayBuffer'); assert.equal(p1.rate, 0.25); assert.ok(/^video\/(mp4|webm)$/.test(p1.mime), 'mime gọn: ' + p1.mime);
  await $('.rpdlg [data-r=btn5]').click(); await wait(150); assert.ok(/^Phát lại 5 giây vừa qua · \d+ đoạn/.test(await stat()), '5 giây vừa qua: ' + await stat()); assert.equal(played.length, 2);
  await $('.rpdlg [data-r=btn10]').click(); await wait(150); assert.ok(/^Phát lại 10 giây vừa qua · \d+ đoạn/.test(await stat()), '10 giây vừa qua: ' + await stat()); assert.equal(played.length, 3);
  assert.ok(played[2].n >= played[1].n, '10 giây có nhiều đoạn hơn hoặc bằng 5 giây');
  // main từ chối: báo đúng lý do, không giả vờ phát
  replayRes = { ok: false, why: 'notv' }; await $('.rpdlg [data-r=btn5]').click(); await wait(150); assert.ok(/Chưa mở màn LED/.test(await stat()) && /lv-bad/.test(await $('.rpdlg .arstat').getAttribute('class')), 'notv: ' + await stat());
  replayRes = { ok: false, why: 'nomode' }; await $('.rpdlg [data-r=btn5]').click(); await wait(150); assert.ok(/chỉ dùng ở chế độ FULL hoặc SMIX/.test(await stat()), 'nomode: ' + await stat());
  replayRes = { ok: false, why: 'toobig' }; await $('.rpdlg [data-r=btn5]').click(); await wait(150); assert.ok(/quá lớn/.test(await stat()), 'toobig: ' + await stat());
  replayRes = { ok: true, segs: 1, bytes: 1, rate: 0.5 };
  // nút DỪNG PHÁT LẠI: luôn bấm được, gọi replayStop
  assert.equal(await $('.rpdlg [data-r=btnStop]').textContent(), 'DỪNG PHÁT LẠI'); assert.equal(await $('.rpdlg [data-r=btnStop]').isDisabled(), false);
  await $('.rpdlg [data-r=btnStop]').click(); await wait(120); assert.equal(stops, 1); assert.ok(/Đã dừng phát lại/.test(await stat()), await stat());
  stopRes = { ok: false, why: 'notv' }; await $('.rpdlg [data-r=btnStop]').click(); await wait(120); assert.ok(/lv-bad/.test(await $('.rpdlg .arstat').getAttribute('class')), 'dừng khi không có LED: báo lỗi'); stopRes = { ok: true };
  // 8) đóng hộp KHÔNG tắt; mở lại vẫn thấy đang đệm và điểm đánh dấu
  await $('.rpdlg [data-r=close]').click(); await wait(100); assert.equal(await $('.rpdlg').count(), 0); assert.equal(await liveTracks() > 0, true, 'đóng hộp KHÔNG tắt bộ đệm');
  await page.click('#ledSys'); await wait(80); assert.ok(/^● Đang đệm/.test(await $('#ledSysReplaySub').textContent()));
  await page.click('#ledSysReplay'); await wait(150); assert.ok(/^● Đang đệm/.test(await state())); assert.equal(await $('.rpdlg [data-r=on]').isChecked(), true); assert.ok(/^Điểm đánh dấu: cách đây \d+ giây$/.test(await $('.rpdlg [data-r=mark]').textContent()), 'điểm đánh dấu còn sau khi mở lại hộp');
  // đổi số giây khi đang đệm: lưu được, báo áp dụng lần sau
  await $('.rpdlg [data-r=buf]').fill('20'); await $('.rpdlg [data-r=buf]').blur(); await wait(150); assert.equal(settings.replayBufSec, 20); assert.ok(/lần bật bộ đệm sau/.test(await stat()), await stat());
  assert.ok(/Số giây mới áp dụng từ lần bật sau/.test(await $('.rpdlg [data-r=ram]').textContent()));
  // 9) tắt: giải phóng ngay, nhả luồng, mốc bị xoá, 4 nút mờ lại
  await $('.rpdlg [data-r=on]').uncheck({ force: true }); await until(async () => (await state()) === 'Đang tắt', 5000, 'tắt');
  await until(async () => (await liveTracks()) === 0, 3000, 'nhả luồng');
  assert.equal(await meter(), 'Bộ đệm đang tắt'); assert.ok(/^Điểm đánh dấu: chưa có/.test(await $('.rpdlg [data-r=mark]').textContent()), 'tắt thì mốc xoá'); for (const b of btns) assert.equal(await $('.rpdlg [data-r=' + b + ']').isDisabled(), true);
  assert.ok(/giải phóng/.test(await $('#toast').textContent()) && /giải phóng/.test(await stat()), 'thông báo tắt: ' + await $('#toast').textContent());
  assert.equal(await $('#ledSysReplaySub').textContent(), 'Chiếu lại chậm vài giây vừa qua của màn LED.', 'tắt thì nhãn phụ về mặc định');
  // 10) bật lại bắt đầu từ trống; rời FULL thì tự tắt
  await $('.rpdlg [data-r=on]').check({ force: true }); await until(async () => /^● Đang đệm/.test(await state()), 4000, 'đang đệm lần 2');
  assert.ok(/^Đã có trong bộ đệm: [01] giây \(tối đa 20\)$/.test(await meter()), 'bật lại: bộ đệm trống, dùng số giây mới 20: ' + await meter());
  await $('.rpdlg [data-r=close]').click(); await wait(80);
  const st0 = stops; await emit('mode', 'KARAOKE'); await until(async () => (await liveTracks()) === 0, 5000, 'tự tắt khi rời FULL'); await wait(200); assert.ok(stops > st0, 'rời FULL thì lớp phát lại trên LED cũng được dừng (replayStop)');
  assert.ok(/rời chế độ FULL/.test(await $('#toast').textContent()), await $('#toast').textContent());
  await emit('mode', 'FULL'); await wait(100); await page.click('#ledSys'); await wait(80); assert.equal(await $('#ledSysReplaySub').textContent(), 'Chiếu lại chậm vài giây vừa qua của màn LED.'); await page.keyboard.press('Escape'); await wait(60);
  // 11) Escape đóng hộp; không đụng nhạc / hàng đợi
  await openFromMenu(); assert.equal(await $('.rpdlg').isVisible(), true); await page.keyboard.press('Escape'); await wait(120); assert.equal(await $('.rpdlg').count(), 0);
  assert.ok(!calls.some(c => ['mixerCut', 'mixerTake', 'pause', 'resume', 'skip', 'changeVolume', 'enqueue', 'recStart', 'mixerFtb'].includes(c)), 'không đụng nhạc / hàng đợi / Ghi hình (R11)');
  assert.deepEqual(errors, [], mode + ': không lỗi JS: ' + errors.join(' | '));
  settings.s.flush(); await page.close(); fs.rmSync(tmp, { recursive: true, force: true });
}

(async () => {
  const browser = await chromium.launch();
  try { for (const m of ['FULL', 'KARAOKE', 'SMIX']) await run(browser, m); } finally { await browser.close(); }
  console.log('replay-dlg-ui-test: ĐẠT');
})().catch(e => { console.error(e); process.exit(1); });

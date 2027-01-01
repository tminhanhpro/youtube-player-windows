'use strict';
// GĐ21G.4 (Chromium thật) — hộp thoại "Ghi hình…" trong menu LED ▾. Giao diện THẬT + MediaRecorder THẬT (canvas + WebAudio thay cho cửa sổ TV), cài đặt thật (main/recconf.js + Settings)
// và bộ ghi file thật (main/recorder.js) ghi ra đĩa; chỉ cầu main là giả. Kiểm: mục menu chỉ ở FULL · mở hộp (nhãn, 2 cảnh báo, giá trị mặc định, ước tính dung lượng) · ép khoảng 1–50 / 0–240 và lưu
// · đổi / về mặc định thư mục (khoá khi đang ghi) · bắt đầu → nhãn thời gian/dung lượng chạy, nhãn phụ ở menu · đóng hộp không dừng ghi · dừng → thông báo + file hợp lệ trên đĩa
// · sang KARAOKE thì tự dừng · không có LED / không có tiếng báo đúng · không đụng nhạc/hàng đợi · không lỗi JS.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { chromium } = require('playwright');
const { Store, Settings } = require('../main/store');
const RC = require('../main/recconf'), RS = require('../main/recorder');

async function run(browser, mode) {
  const errors = [], page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-recdlg-')), defDir = path.join(tmp, 'Videos', 'Youtube Player'), altDir = path.join(tmp, 'Quay');
  const settings = new Settings(new Store(path.join(tmp, 'cfg')));
  let pickResult = altDir, recording = false, gate = { ok: true }, noAudio = false; const calls = [];
  const rc = RC.createRecConfig({ get: () => settings.rec, set: v => { settings.rec = v; }, defaultDir: () => defDir, pick: async () => pickResult, writable: async d => { fs.mkdirSync(d, { recursive: true }); return true; }, isRecording: () => recording });
  const sink = RS.createRecorderSink({ dir: () => rc.dirNow(), mkdir: d => fs.promises.mkdir(d, { recursive: true }), createWriteStream: f => fs.createWriteStream(f, { flags: 'wx' }), unlink: f => fs.promises.unlink(f), join: path.join });
  await page.exposeFunction('__main', async (m, a) => {
    calls.push(m);
    switch (m) {
      case 'getMode': return mode;
      case 'getLedDrawer': return true; case 'getLedAutoK': return true; case 'clipsList': return { max: { tabs: 8, slots: 12 }, tabs: [] }; case 'clipThumbs': return {};
      case 'captureOpen': return gate; case 'captureState': return { armed: false, lastWhy: '' };
      case 'getRec': return rc.get(); case 'setRec': return rc.set(a[0]); case 'recPickDir': return rc.pickDir(); case 'recResetDir': return rc.resetDir(); case 'recOpenFolder': return true;
      case 'recStart': { const r = await sink.start(a[0]); recording = r.ok; return r; }
      case 'recChunk': return sink.chunk(a[0], Buffer.from(a[1], 'base64'));
      case 'recStop': { const r = await sink.stop(a[0]); recording = false; return r; }
      default: return null;
    }
  });
  await page.exposeFunction('__noAudio', () => noAudio);
  await page.addInitScript(() => {
    const handlers = {}; window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    const b64 = ab => { let s = ''; const u = new Uint8Array(ab); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {},
      call: async (name, a) => {
        if (name === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (name === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] }; if (name === 'sfxList' || name === 'dlIds') return [];
        return window.__main(name, name === 'recChunk' ? [a[0], b64(a[1])] : (a || []));
      }
    };
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getDisplayMedia: async () => {
      const cv = document.createElement('canvas'); cv.width = 320; cv.height = 180; const x = cv.getContext('2d'); let n = 0;
      setInterval(() => { x.fillStyle = 'hsl(' + ((n++ * 25) % 360) + ',80%,45%)'; x.fillRect(0, 0, 320, 180); }, 40);
      const s = cv.captureStream(30);
      if (!(await window.__noAudio())) { const ac = new AudioContext(), osc = ac.createOscillator(), dst = ac.createMediaStreamDestination(); osc.connect(dst); osc.start(); dst.stream.getAudioTracks().forEach(t => s.addTrack(t)); }
      return s;
    } } });
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
  const wait = ms => page.waitForTimeout(ms), $ = s => page.locator(s), emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
  const until = async (fn, ms, what) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 3000)) { if (await fn()) return; await wait(30); } throw new Error('hết giờ chờ: ' + (what || fn)); };
  const state = () => $('.rcdlg [data-r=state]').textContent(), stat = () => $('.rcdlg .arstat').textContent();
  const openFromMenu = async () => { await page.click('#ledSys'); await wait(80); await page.click('#ledSysRec'); await wait(150); };

  // 0) KARAOKE không có mục ghi hình; SMIX khoá cột chuyển cảnh (S9.3), ghi hình bằng nút «● GHI HÌNH» ở hàng nhịp (smix-dock-ui-test)
  if (mode === 'SMIX') {
    const clickable = await page.evaluate(() => { const b = document.getElementById('ledSys'), r = b.getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return e === b || b.contains(e); });
    assert.equal(clickable, false, 'SMIX: LED ▾ nằm trong cột đã khoá'); assert.deepEqual(errors, [], mode + ': không lỗi JS'); await page.close(); fs.rmSync(tmp, { recursive: true, force: true }); return;
  }
  if (mode === 'KARAOKE') {
    assert.equal(await $('#ledSysRec').isVisible(), false, mode + ': không có mục Ghi hình…'); assert.equal(await $('#ledSys').isVisible(), false);
    assert.deepEqual(errors, [], mode + ': không lỗi JS'); await page.close(); fs.rmSync(tmp, { recursive: true, force: true }); return;
  }
  // 1) menu: có mục, nhãn phụ mặc định; KHÔNG có nút Ghi hình ở thanh trên
  await page.click('#ledSys'); await wait(80);
  assert.equal(await $('#ledSysRec').isVisible(), true); assert.ok(/Ghi hình/.test(await $('#ledSysRec').textContent())); assert.equal(await $('#ledSysRecSub').textContent(), 'Ghi màn LED kèm tiếng đang ra loa thành file video.');
  await page.click('#ledSysRec'); await wait(150);
  assert.equal(await $('.rcdlg').isVisible(), true); assert.equal(await $('#ledSysMenu').isHidden(), true, 'chọn mục thì menu đóng');
  assert.equal(await state(), 'Đang dừng'); assert.equal(await $('.rcdlg h2').textContent(), 'Ghi hình');
  // 2) cảnh báo, giá trị mặc định, ước tính, thư mục
  const warns = await page.$$eval('.rcdlg .rcwarn li', l => l.map(e => e.textContent)); assert.equal(warns.length, 2); assert.ok(/lớn hơn canvas.*phần đen/.test(warns[0])); assert.ok(/tiếng hệ thống Windows/.test(warns[1]));
  assert.equal(await $('.rcdlg [data-r=mbps]').inputValue(), '8'); assert.equal(await $('.rcdlg [data-r=cut]').inputValue(), '30'); assert.equal(await $('.rcdlg [data-r=dir]').textContent(), defDir);
  assert.ok(/3,41 GB mỗi giờ.*cắt mỗi 30 phút/.test(await $('.rcdlg .rchint').first().textContent())); assert.equal(await $('.rcdlg [data-r=reset]').isHidden(), true, 'đang dùng thư mục mặc định thì không có nút Mặc định');
  assert.equal(await $('.rcdlg [data-r=go]').textContent(), 'BẮT ĐẦU GHI'); assert.equal(await $('.rcdlg [data-r=pick]').isDisabled(), false);
  // 3) ép khoảng và lưu về main
  await $('.rcdlg [data-r=mbps]').fill('99'); await $('.rcdlg [data-r=mbps]').blur(); await wait(150);
  assert.equal(await $('.rcdlg [data-r=mbps]').inputValue(), '50', 'ép về tối đa 50'); assert.equal(settings.rec.mbps, 50);
  await $('.rcdlg [data-r=cut]').fill('0'); await $('.rcdlg [data-r=cut]').blur(); await wait(150); assert.equal(settings.rec.cutMin, 0); assert.ok(/không tự cắt/.test(await $('.rcdlg .rchint').first().textContent()));
  await $('.rcdlg [data-r=mbps]').fill('2'); await $('.rcdlg [data-r=mbps]').blur(); await wait(150); assert.equal(settings.rec.mbps, 2);
  await $('.rcdlg [data-r=cut]').fill('9999'); await $('.rcdlg [data-r=cut]').blur(); await wait(150); assert.equal(await $('.rcdlg [data-r=cut]').inputValue(), '240'); await $('.rcdlg [data-r=cut]').fill('0'); await $('.rcdlg [data-r=cut]').blur(); await wait(150);
  // 4) đổi / đặt lại thư mục
  await $('.rcdlg [data-r=pick]').click(); await wait(200); assert.equal(await $('.rcdlg [data-r=dir]').textContent(), altDir); assert.equal(settings.rec.dir, altDir); assert.equal(await $('.rcdlg [data-r=reset]').isVisible(), true); assert.equal(await stat(), 'Đã đổi thư mục lưu');
  await $('.rcdlg [data-r=reset]').click(); await wait(200); assert.equal(await $('.rcdlg [data-r=dir]').textContent(), defDir); assert.equal(settings.rec.dir, ''); assert.equal(await $('.rcdlg [data-r=reset]').isHidden(), true);
  pickResult = ''; await $('.rcdlg [data-r=pick]').click(); await wait(150); assert.equal(settings.rec.dir, '', 'bỏ qua hộp chọn thì không đổi'); pickResult = altDir;
  await $('.rcdlg [data-r=pick]').click(); await wait(200); assert.equal(settings.rec.dir, altDir);
  await $('.rcdlg [data-r=open]').click(); await wait(60); assert.ok(calls.includes('recOpenFolder'));

  // 5) không có LED: báo đúng, không ghi, không để file
  gate = { ok: false, why: 'notv' }; await $('.rcdlg [data-r=go]').click(); await until(async () => /LED/.test(await stat()), 2000, 'báo không có LED');
  assert.equal(await state(), 'Đang dừng'); assert.equal(await $('.rcdlg .arstat').getAttribute('class').then(c => /lv-bad/.test(c)), true); assert.ok(!fs.existsSync(altDir) || fs.readdirSync(altDir).length === 0, 'không có file'); gate = { ok: true };

  // 6) ghi thật: nhãn thời gian + dung lượng chạy, nhãn phụ ở menu, khoá đổi thư mục
  await $('.rcdlg [data-r=go]').click(); await until(async () => /^● Đang ghi/.test(await state()), 4000, 'đang ghi');
  assert.equal(await $('.rcdlg [data-r=go]').textContent(), 'DỪNG GHI'); assert.equal(await $('.rcdlg [data-r=pick]').isDisabled(), true, 'đang ghi: khoá đổi thư mục');
  await wait(2600); const s1 = await state(); assert.ok(/^● Đang ghi 0:0[2-9] · \d/.test(s1), 'nhãn thời gian + dung lượng: ' + s1); assert.ok(/Đang ghi vào: .*Ghi-hinh_.*\.(mp4|webm)/.test(await stat()), await stat());
  assert.ok(fs.readdirSync(altDir).length === 1 && fs.statSync(path.join(altDir, fs.readdirSync(altDir)[0])).size > 0, 'file đang lớn dần trên đĩa');
  await $('.rcdlg [data-r=close]').click(); await wait(100); assert.equal(await $('.rcdlg').count(), 0); assert.equal(recording, true, 'đóng hộp KHÔNG dừng ghi');
  await page.click('#ledSys'); await wait(80); assert.ok(/^● Đang ghi 0:0/.test(await $('#ledSysRecSub').textContent()), 'nhãn phụ ở menu: ' + await $('#ledSysRecSub').textContent());
  await page.click('#ledSysRec'); await wait(150); assert.ok(/^● Đang ghi/.test(await state()), 'mở lại hộp thấy đang ghi'); assert.equal(await $('.rcdlg [data-r=go]').textContent(), 'DỪNG GHI');
  // đổi chất lượng khi đang ghi: lưu được, báo áp dụng lần sau
  await $('.rcdlg [data-r=mbps]').fill('3'); await $('.rcdlg [data-r=mbps]').blur(); await wait(150); assert.equal(settings.rec.mbps, 3); assert.ok(/lần ghi sau/.test(await stat()));
  await $('.rcdlg [data-r=go]').click(); await until(async () => (await state()) === 'Đang dừng', 5000, 'dừng');
  assert.equal(recording, false); const f = fs.readdirSync(altDir); assert.equal(f.length, 1, 'đúng một file, không file rỗng'); const fp = path.join(altDir, f[0]), head = fs.readFileSync(fp).subarray(0, 12);
  assert.ok(fs.statSync(fp).size > 3000); if (fp.endsWith('.mp4')) assert.equal(head.subarray(4, 8).toString('latin1'), 'ftyp'); else assert.deepEqual(Array.from(head.subarray(0, 4)), [0x1a, 0x45, 0xdf, 0xa3]);
  assert.ok(/^Đã lưu 1 file \(.*\) trong /.test(await $('#toast').textContent()), 'thông báo kết thúc: ' + await $('#toast').textContent()); assert.ok(/^Đã lưu 1 file/.test(await stat()), 'dòng trạng thái giữ kết quả');
  assert.equal(await $('#ledSysRecSub').textContent(), 'Ghi màn LED kèm tiếng đang ra loa thành file video.', 'ghi xong thì nhãn phụ về mặc định');
  // 7) không có tiếng loopback: vẫn ghi, báo trong hộp
  noAudio = true; await $('.rcdlg [data-r=go]').click(); await until(async () => /^● Đang ghi/.test(await state()), 4000, 'đang ghi (không tiếng)');
  const w2 = await page.$$eval('.rcdlg .rcwarn li', l => l.map(e => e.textContent)); assert.equal(w2.length, 3); assert.ok(/KHÔNG có tiếng/.test(w2[2])); 
  await wait(1200); await $('.rcdlg [data-r=go]').click(); await until(async () => (await state()) === 'Đang dừng', 5000, 'dừng 2'); assert.equal((await page.$$eval('.rcdlg .rcwarn li', l => l.length)), 2, 'ghi xong thì hết cảnh báo riêng'); noAudio = false;
  assert.equal(fs.readdirSync(altDir).length, 2);

  // 8) sang KARAOKE thì tự dừng, phần đã ghi được giữ
  await $('.rcdlg [data-r=go]').click(); await until(async () => /^● Đang ghi/.test(await state()), 4000, 'đang ghi lần 3'); await wait(1500);
  await $('.rcdlg [data-r=close]').click(); await wait(80);
  await emit('mode', 'KARAOKE'); await until(() => recording === false, 5000, 'tự dừng khi sang KARAOKE'); await wait(200);
  assert.ok(/Đã dừng ghi hình vì chuyển sang KARAOKE\. Đã lưu 1 file/.test(await $('#toast').textContent()), await $('#toast').textContent()); assert.equal(fs.readdirSync(altDir).length, 3);
  for (const f2 of fs.readdirSync(altDir)) assert.ok(fs.statSync(path.join(altDir, f2)).size > 2000, f2);
  await emit('mode', 'FULL'); await wait(100);

  // 9) Escape đóng hộp; không đụng nhạc / hàng đợi
  await openFromMenu(); assert.equal(await $('.rcdlg').isVisible(), true); await page.keyboard.press('Escape'); await wait(120); assert.equal(await $('.rcdlg').count(), 0);
  assert.ok(!calls.some(c => ['mixerCut', 'mixerTake', 'pause', 'resume', 'skip', 'changeVolume', 'enqueue'].includes(c)), 'không đụng nhạc / hàng đợi (R11)');
  assert.deepEqual(errors, [], mode + ': không lỗi JS: ' + errors.join(' | '));
  await page.close(); fs.rmSync(tmp, { recursive: true, force: true });
}

(async () => {
  const browser = await chromium.launch();
  try { for (const m of ['FULL', 'KARAOKE', 'SMIX']) await run(browser, m); } finally { await browser.close(); }
  console.log('recui-dlg-ui-test: ĐẠT');
})().catch(e => { console.error(e); process.exit(1); });

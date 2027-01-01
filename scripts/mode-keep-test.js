'use strict';
// GĐ11.7a — R11: đổi chế độ KHÔNG đụng vào nhạc đang phát, hàng đợi, vị trí phát, âm lượng, chế độ màn hình. Không cần Electron/mạng.
const assert = require('assert'), path = require('path'), fs = require('fs'), os = require('os');
const { Store, Settings, UI_MODES } = require('../main/store');
const { Controller } = require('../main/controller');
const { createModeApi } = require('../main/modes');
const resolver = require('../main/resolver');

const sleep = ms => new Promise(r => setTimeout(r, ms));
const seed = path.join(__dirname, '..', 'main', 'seed.json');
resolver.resolve = async vid => ({ sources: [{ video: { url: 'http://x/' + vid }, audio: null, height: 720 }], expiresAt: Date.now() + 1e6, title: 'T', channel: 'C', durationSec: 100 });

(async () => {
  // 1) modes.js không phụ thuộc gì ngoài store (không có đường nào chạm tới controller/player/mixer/màn hình)
  {
    const src = fs.readFileSync(path.join(__dirname, '..', 'main', 'modes.js'), 'utf8');
    const reqs = [...src.matchAll(/require\(['"]([^'"]+)['"]\)/g)].map(m => m[1]);
    assert.deepEqual(reqs, ['./store'], 'modes.js chỉ được require ./store, thấy: ' + reqs.join(','));
    assert.ok(!/\b(ctl|controller|player|mixer|setScreen|screen)\b\s*[.(]/.test(src.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')), 'modes.js không gọi controller/player/mixer/screen');
    // main.js: methods.setMode chỉ gọi modeApi.set; broadcast 'mode' là việc duy nhất onChange làm
    const m = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
    assert.ok(/setMode:\s*m\s*=>\s*modeApi\.set\(m\),/.test(m), 'setMode chỉ gọi modeApi.set');
    assert.ok(/createModeApi\(settings,\s*m\s*=>\s*\{\s*broadcast\('mode',\s*m\);\s*settingsSkinPush\(\);\s*\}\)/.test(m), 'onChange chỉ broadcast + đẩy giao diện cho cửa sổ phụ');
    console.log('11.7a modes.js/main.js không chạm nhạc: đạt');
  }
  // 2) onChange nhận cả chế độ trước đó (để GĐ13/GĐ18 móc vào việc rời FULL/SMIX)
  {
    const st = new Settings(new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-k0-')))), got = [];
    const api = createModeApi(st, (m, prev) => got.push([prev, m]));
    api.set('FULL'); api.set('SMIX'); api.set('SMIX'); api.set('KARAOKE'); api.set('bậy');
    assert.deepEqual(got, [['KARAOKE', 'FULL'], ['FULL', 'SMIX'], ['SMIX', 'KARAOKE']]);
    console.log('11.7a onChange(mode, prev): đạt');
  }
  // 3) ngăn Bàn LED nhớ mở/đóng qua các lần đổi chế độ và mở lại app
  {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-k1-')); let store = new Store(dir), st = new Settings(store);
    assert.equal(st.ledDrawerOpen, false, 'mặc định ĐÓNG'); assert.equal(store.get('ledDrawerOpen', null), null, 'đọc không tự ghi');
    const api = createModeApi(st, () => {});
    st.ledDrawerOpen = true; for (const m of ['FULL', 'SMIX', 'KARAOKE', 'FULL']) { api.set(m); assert.equal(st.ledDrawerOpen, true, 'đổi sang ' + m + ' không làm đóng ngăn'); }
    for (const bad of ['true', 1, 'yes', null, undefined, {}, []]) { st.ledDrawerOpen = true; st.ledDrawerOpen = bad; assert.equal(st.ledDrawerOpen, false, 'giá trị lạ -> đóng: ' + JSON.stringify(bad)); }
    st.ledDrawerOpen = true; store.flush(); store = new Store(dir); st = new Settings(store);
    assert.equal(st.ledDrawerOpen, true, 'mở lại app vẫn nhớ ngăn đang mở');
    store.set('ledDrawerOpen', 'hỏng'); assert.equal(st.ledDrawerOpen, false, 'file sửa tay thành giá trị lạ -> đóng');
    console.log('11.7a ngăn Bàn LED nhớ mở/đóng: đạt');
  }

  // dựng Controller với trình phát giả, đang hát bài A và 3 bài chờ
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-k2-'));
  const boot = async () => {
    const store = new Store(dir), settings = new Settings(store); settings.seedAutoplay = false;
    const ctl = new Controller(settings, store, seed), cmds = []; ctl.on('player', c => cmds.push(c)); ctl.attachPlayer(true);
    return { store, settings, ctl, cmds };
  };
  let { store, settings, ctl, cmds } = await boot();
  for (const id of ['aaaaaaaaaaa', 'bbbbbbbbbbb', 'ccccccccccc', 'ddddddddddd']) ctl.add(id, id, '', 100, 'u', 'end', false);
  await sleep(60);
  const load = cmds.filter(c => c.type === 'load').pop(); assert.equal(load.videoId, 'aaaaaaaaaaa');
  ctl.playerEvent('started', load.key); ctl.playerEvent('pos', load.key, 30000, 100000);
  assert.equal(ctl.state, 'PLAYING');
  const bcast = [], modeApi = createModeApi(settings, (m, prev) => bcast.push([prev, m]));
  const view = () => { const s = ctl.snapshot(); return { state: s.state, cur: s.nowPlaying && s.nowPlaying.itemId, curStatus: s.nowPlaying && s.nowPlaying.status, q: s.queue.map(i => i.itemId), qv: s.queueVersion, vol: s.volume, repeat: s.repeat, duck: s.duck, pv: s.playedVer }; };

  // (a) đang PLAYING + 3 bài chờ, đổi qua lại 3 vòng
  {
    const v0 = view(), n0 = cmds.length, order = ['FULL', 'SMIX', 'KARAOKE'];
    assert.equal(v0.q.length, 3);
    let pos = 30000;
    for (let round = 0; round < 3; round++) for (const m of order) {
      modeApi.set(m);
      assert.deepEqual(view(), v0, `(a) vòng ${round + 1}, sang ${m}: bài đang hát, hàng đợi, âm lượng, playedVer phải y nguyên`);
      assert.equal(cmds.length, n0, `(a) sang ${m}: không được phát sinh lệnh load/seek/pause/volume nào cho trình phát`);
      pos += 1000; ctl.playerEvent('pos', load.key, pos, 100000);                         // trình phát vẫn chạy tiếp
      assert.equal(ctl.progress()[0], pos, '(a) vị trí phát tăng liên tục, không bị đặt lại');
    }
    assert.equal(bcast.length, 9, '(a) chỉ phát đúng 9 lần báo đổi chế độ (3 vòng × 3)');
    console.log('11.7a (a) đang hát + 3 bài chờ, đổi 3 vòng: đạt');
  }
  // (b) tạm dừng ở 1:10 → đổi chế độ → vẫn tạm dừng ở 1:10
  {
    ctl.pause(); ctl.playerEvent('pos', load.key, 70000, 100000);
    assert.equal(ctl.state, 'PAUSED'); const v0 = view(), n0 = cmds.length;
    for (const m of ['FULL', 'SMIX', 'KARAOKE', 'SMIX', 'FULL']) {
      modeApi.set(m);
      assert.equal(ctl.state, 'PAUSED', '(b) vẫn tạm dừng sau khi sang ' + m); assert.equal(ctl.progress()[0], 70000, '(b) vẫn ở 1:10');
      assert.deepEqual(view(), v0); assert.equal(cmds.length, n0, '(b) không có lệnh nào gửi cho trình phát');
    }
    console.log('11.7a (b) tạm dừng ở 1:10, đổi chế độ: đạt');
  }
  // (c) tắt/mở lại app → đúng chế độ đã lưu; hàng đợi khôi phục theo restoreQueue như cũ
  {
    const before = ctl.snapshot(); const ids = [before.nowPlaying.videoId, ...before.queue.map(i => i.videoId)];
    assert.equal(settings.uiMode, 'FULL'); store.flush();
    {
      const r = await boot(); r.ctl.start();
      assert.equal(r.settings.uiMode, 'FULL', '(c) mở lại app: đúng chế độ đã lưu');
      await sleep(60); const rs = r.ctl.snapshot();   // mở lại app: bài đầu hàng được lấy ra phát luôn nên nằm ở nowPlaying
      assert.deepEqual([rs.nowPlaying && rs.nowPlaying.videoId, ...rs.queue.map(i => i.videoId)], ids, '(c) restoreQueue bật: khôi phục đủ bài và đúng thứ tự (bài đang hát đứng đầu)');
      r.ctl.stop && r.ctl.stop();
    }
    settings.restoreQueue = false; store.flush();
    {
      const r = await boot(); r.ctl.start();
      assert.equal(r.settings.uiMode, 'FULL', '(c) tắt restoreQueue không ảnh hưởng chế độ giao diện');
      await sleep(60); const rs = r.ctl.snapshot();
      assert.deepEqual([rs.nowPlaying, rs.queue], [null, []], '(c) restoreQueue tắt: không khôi phục gì như cũ');
      r.ctl.stop && r.ctl.stop();
    }
    console.log('11.7a (c) tắt/mở lại app: đạt');
  }
  console.log('mode-keep-test OK');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

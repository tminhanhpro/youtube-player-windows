'use strict';
// GĐ15.1 — Khoá âm lượng Master: Settings.masterLock + chặn ở controller (LOCKED). Không cần Electron, không cần mạng.
const assert = require('assert'), os = require('os'), path = require('path'), fs = require('fs');
const { Store, Settings } = require('../main/store');
const { Controller } = require('../main/controller');
const { ApiError } = require('../main/util');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-mlock-'));
const mk = (dir) => {
  const store = new Store(dir || tmp()), settings = new Settings(store);
  settings.seedAutoplay = false;
  const ctl = new Controller(settings, store, path.join(__dirname, '..', 'main', 'seed.json'));
  const cmds = []; ctl.on('player', c => cmds.push(c));
  return { store, settings, ctl, cmds };
};
const vols = cmds => cmds.filter(c => c.type === 'volume');
const locked = fn => { try { fn(); } catch (e) { assert.ok(e instanceof ApiError, 'phải là ApiError'); assert.equal(e.code, 'LOCKED'); assert.equal(e.status, 423); return true; } return false; };

// 1) Settings.masterLock: mặc định MỞ, đọc không tự ghi, chỉ đúng `true` mới khoá, nhớ sau khi mở lại app
{
  const dir = tmp(); let store = new Store(dir), st = new Settings(store);
  assert.equal(st.masterLock, false, 'mặc định MỞ');
  assert.equal(store.get('masterLock', null), null, 'đọc không tự ghi vào settings.json');
  st.masterLock = true; assert.equal(st.masterLock, true);
  for (const bad of [1, 'true', 'yes', null, undefined, {}, [], [true], 0, '']) { st.masterLock = true; st.masterLock = bad; assert.equal(st.masterLock, false, 'chỉ đúng true mới khoá: ' + JSON.stringify(bad)); }
  store.set('masterLock', 'hack'); assert.equal(st.masterLock, false, 'file sửa tay giá trị lạ -> MỞ');
  store.set('masterLock', 1); assert.equal(st.masterLock, false);
  st.masterLock = true; store.flush();
  store = new Store(dir); st = new Settings(store);
  assert.equal(st.masterLock, true, 'mở lại app vẫn khoá');
  const old = tmp(); fs.writeFileSync(path.join(old, 'settings.json'), JSON.stringify({ theme: 'light', gridCols: 2, token: 'abc' }));
  const st2 = new Settings(new Store(old));
  assert.equal(st2.masterLock, false); assert.equal(st2.theme, 'light'); assert.equal(st2.gridCols, 2); assert.equal(st2.token, 'abc');
  console.log('15.1 Settings.masterLock: đạt');
}
// 2) Mở khoá: đổi âm lượng như cũ
{
  const { ctl, cmds } = mk();
  assert.equal(ctl.setVolumeAbs(40), 40); assert.equal(ctl.changeVolume(10), 50); assert.equal(ctl.changeVolume(-100), 0); assert.equal(ctl.setVolumeAbs(150), 100);
  assert.equal(vols(cmds).length, 4, 'mỗi lần đổi gửi đúng một lệnh volume');
}
// 3) Khoá: setVolumeAbs/changeVolume ném LOCKED, âm lượng KHÔNG đổi, KHÔNG gửi lệnh volume, KHÔNG phát 'volume'
{
  const { ctl, cmds, settings } = mk();
  ctl.setVolumeAbs(60);
  const evs = []; ctl.on('volume', v => evs.push(v));
  const n = vols(cmds).length;
  assert.equal(ctl.setMasterLock(true), true); assert.equal(settings.masterLock, true); assert.equal(ctl.isVolumeLocked(), true);
  assert.ok(locked(() => ctl.setVolumeAbs(10)), 'setVolumeAbs bị chặn');
  assert.ok(locked(() => ctl.changeVolume(5)), 'changeVolume (+) bị chặn');
  assert.ok(locked(() => ctl.changeVolume(-5)), 'changeVolume (-) bị chặn');
  assert.ok(locked(() => ctl.setVolumeAbs(0)), 'kể cả tắt tiếng bằng setVolumeAbs(0)');
  assert.ok(locked(() => ctl.setVolumeAbs(NaN)), 'giá trị lạ cũng LOCKED, không lọt');
  assert.equal(ctl.volume, 60, 'âm lượng giữ nguyên'); assert.equal(vols(cmds).length, n, 'không gửi lệnh volume'); assert.equal(evs.length, 0, 'không phát sự kiện volume');
  assert.equal(ctl.snapshot().masterLock, true, 'snapshot báo khoá'); assert.equal(ctl.snapshot().volume, 60);
  // mở khoá: dùng lại được, âm lượng cũ còn nguyên
  assert.equal(ctl.setMasterLock(false), false); assert.equal(ctl.snapshot().masterLock, false);
  assert.equal(ctl.changeVolume(5), 65); assert.equal(ctl.setVolumeAbs(30), 30);
  console.log('15.1 chặn setVolumeAbs/changeVolume khi khoá: đạt');
}
// 4) Khoá/mở khoá không đụng nhạc: không gửi lệnh player nào (volume/gain/pause/load...), chỉ publish trạng thái; giá trị lạ -> không khoá
{
  const { ctl, cmds, settings } = mk();
  const pubs = []; ctl.on('ui', () => pubs.push(1));
  const before = cmds.length;
  ctl.setMasterLock(true); ctl.setMasterLock(true); ctl.setMasterLock(false);
  assert.equal(cmds.length, before, 'không có lệnh player nào');
  const ev = []; ctl.on('masterLock', v => ev.push(v));
  ctl.setMasterLock(true); ctl.setMasterLock(true); ctl.setMasterLock(false);
  assert.deepEqual(ev, [true, false], 'chỉ báo khi thật sự đổi');
  for (const bad of [1, 'true', null, undefined, {}, []]) { ctl.setMasterLock(bad); assert.equal(settings.masterLock, false, 'chỉ true mới khoá: ' + JSON.stringify(bad)); }
  console.log('15.1 khoá/mở khoá không đụng nhạc: đạt');
}
// 5) Tắt/mở lại app: vẫn khoá và vẫn chặn; âm lượng không bị khoá "lọt" khi khởi động
{
  const dir = tmp(); const a = mk(dir); a.ctl.setMasterLock(true); a.store.flush();
  const b = mk(dir);
  assert.equal(b.ctl.isVolumeLocked(), true); assert.ok(locked(() => b.ctl.changeVolume(5)));
  console.log('15.1 nhớ khoá qua lần mở lại: đạt');
}
// 6) Điện thoại (server thật): POST /api/player/volume khi khoá -> 423 LOCKED, mở khoá -> 200; các lệnh khác (duck, fadeout, pause) vẫn chạy
(async () => {
  const { KaraokeServer } = require('../main/server');
  const { settings, store, ctl } = mk();
  const srv = new KaraokeServer({ ctl, settings, store, webDir: path.join(__dirname, '..', 'web'), uiDir: path.join(__dirname, '..', 'renderer') });
  const port = await srv.listen(); ctl.start();
  const base = 'http://127.0.0.1:' + port;
  const H = { 'content-type': 'application/json', authorization: 'Bearer ' + settings.token, 'x-device': 'Test' };
  const j = async (m, p, b) => { const r = await fetch(base + p, { method: m, headers: H, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, b: await r.json().catch(() => null) }; };
  try {
    let r = await j('POST', '/api/player/volume', { level: 70 }); assert.equal(r.s, 200); assert.equal(r.b.level, 70);
    ctl.setMasterLock(true);
    r = await j('POST', '/api/player/volume', { level: 10 }); assert.equal(r.s, 423); assert.equal(r.b.error && r.b.error.code || r.b.code, 'LOCKED', JSON.stringify(r.b));
    r = await j('POST', '/api/player/volume', { delta: -5 }); assert.equal(r.s, 423, 'delta cũng bị chặn');
    assert.equal(ctl.volume, 70, 'âm lượng giữ nguyên');
    r = await j('POST', '/api/player/duck', { on: false }); assert.equal(r.b.state.masterLock, true, 'state gửi cho điện thoại báo đang khoá'); assert.equal(r.b.state.volume, 70);
    r = await j('POST', '/api/player/duck', { on: true }); assert.equal(r.s, 200, 'MC nói vẫn dùng được khi khoá');
    r = await j('POST', '/api/player/duck', { on: false }); assert.equal(r.s, 200);
    ctl.setMasterLock(false);
    r = await j('POST', '/api/player/volume', { delta: -20 }); assert.equal(r.s, 200); assert.equal(r.b.level, 50);
    console.log('15.1 điện thoại: 423 LOCKED khi khoá, mở khoá chạy lại: đạt');
  } finally { srv.close(); ctl.stop(); }
  console.log('master-lock-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

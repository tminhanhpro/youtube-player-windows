'use strict';
// GĐ15.6 — Loa ra: Settings.audioSink + logic chọn thiết bị (sinks.js). Không cần Electron, không cần mạng.
const assert = require('assert'), os = require('os'), path = require('path'), fs = require('fs');
const { Store, Settings, SINK_DEFAULT, normSink } = require('../main/store');
const S = require('../renderer/sinks');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-sink-'));
const dev = (id, label, kind) => ({ kind: kind || 'audiooutput', deviceId: id, label: label == null ? '' : label });

// 1) Settings.audioSink: mặc định 'default', đọc không tự ghi, giá trị lạ về 'default', nhớ sau khi mở lại app
{
  const dir = tmp(); let store = new Store(dir), st = new Settings(store);
  assert.equal(SINK_DEFAULT, 'default');
  assert.equal(st.audioSink, 'default'); assert.equal(store.get('audioSink', null), null, 'đọc không tự ghi');
  st.audioSink = 'abc123'; assert.equal(st.audioSink, 'abc123');
  for (const bad of [null, undefined, 5, true, {}, [], ['x'], '', '   ', 'communications', 'x'.repeat(301)]) { st.audioSink = 'abc123'; st.audioSink = bad; assert.equal(st.audioSink, 'default', 'lạ -> default: ' + JSON.stringify(bad)); }
  st.audioSink = '  dev-1  '; assert.equal(st.audioSink, 'dev-1', 'cắt khoảng trắng');
  store.set('audioSink', 42); assert.equal(st.audioSink, 'default', 'file sửa tay giá trị lạ -> default');
  st.audioSink = 'dev-2'; store.flush(); store = new Store(dir); st = new Settings(store);
  assert.equal(st.audioSink, 'dev-2', 'mở lại app vẫn nhớ');
  const old = tmp(); fs.writeFileSync(path.join(old, 'settings.json'), JSON.stringify({ theme: 'light', token: 'abc', masterLock: true }));
  const st2 = new Settings(new Store(old));
  assert.equal(st2.audioSink, 'default'); assert.equal(st2.theme, 'light'); assert.equal(st2.masterLock, true); assert.equal(st2.token, 'abc');
  assert.equal(normSink('x'.repeat(300)).length, 300);
  console.log('15.6 Settings.audioSink: đạt');
}

// 2) outputs(): bỏ default/communications/id rỗng/kind khác, bỏ trùng, nhãn rỗng -> tên tạm
{
  const list = S.outputs([dev('default', 'Default - Loa'), dev('communications', 'Comm'), dev('', 'Rỗng'), dev('a', 'Loa Realtek'), dev('a', 'Trùng'), dev('b', ''), dev('v', 'Camera', 'videoinput'), dev('m', 'Mic', 'audioinput'), null, undefined, 5]);
  assert.deepEqual(list.map(x => x.id), ['a', 'b']);
  assert.equal(list[0].label, 'Loa Realtek'); assert.equal(list[0].named, true);
  assert.equal(list[1].label, 'Thiết bị âm thanh 2'); assert.equal(list[1].named, false);
  assert.deepEqual(S.outputs(null), []); assert.deepEqual(S.outputs('x'), []);
  console.log('15.6 outputs(): đạt');
}

// 3) resolve(): tự động ưu tiên HDMI (chỉ khi cho phép), chọn tay thắng tự động, thiết bị mất -> về tự động + missing
{
  const devs = [dev('default', 'Default'), dev('spk', 'Speakers (Realtek)'), dev('hd', 'NVIDIA High Definition Audio (HDMI)'), dev('hp', 'Headphones (USB)')];
  assert.deepEqual(S.resolve('default', devs, { allowHdmi: true }), { id: 'hd', mode: 'auto', missing: false });
  assert.deepEqual(S.resolve('default', devs, { allowHdmi: false }), { id: 'default', mode: 'default', missing: false }, 'cửa sổ không cho HDMI thì dùng mặc định');
  assert.deepEqual(S.resolve('default', [dev('spk', 'Speakers')], { allowHdmi: true }), { id: 'default', mode: 'default', missing: false }, 'không có HDMI -> mặc định');
  assert.deepEqual(S.resolve('hp', devs, { allowHdmi: true }), { id: 'hp', mode: 'manual', missing: false }, 'chọn tay thắng HDMI tự động');
  assert.deepEqual(S.resolve('spk', devs, {}), { id: 'spk', mode: 'manual', missing: false });
  // thiết bị chọn tay đã rút: còn thiết bị khác trong danh sách -> về tự động và báo missing
  assert.deepEqual(S.resolve('gone', devs, { allowHdmi: true }), { id: 'hd', mode: 'auto', missing: true });
  assert.deepEqual(S.resolve('gone', [dev('spk', 'Speakers')], { allowHdmi: false }), { id: 'default', mode: 'default', missing: true });
  // chưa có quyền media (Chromium không liệt kê id thật): KHÔNG kết luận "mất", cứ thử áp dụng
  assert.deepEqual(S.resolve('hp', [dev('', '')], {}), { id: 'hp', mode: 'manual', missing: false });
  assert.deepEqual(S.resolve('hp', [], {}), { id: 'hp', mode: 'manual', missing: false });
  assert.deepEqual(S.resolve('hp', [dev('default', 'Default')], {}), { id: 'hp', mode: 'manual', missing: false }, 'chỉ có default: chưa đủ để kết luận');
  // tên HDMI rỗng không được đoán bừa
  assert.deepEqual(S.resolve('default', [dev('x1', ''), dev('x2', '')], { allowHdmi: true }), { id: 'default', mode: 'default', missing: false });
  for (const bad of [null, undefined, 5, '', 'communications', {}]) assert.equal(S.resolve(bad, devs, { allowHdmi: false }).id, 'default', 'pref lạ -> tự động');
  console.log('15.6 resolve(): đạt');
}

// 3b) 15.7: previewSink/previewMonitor + luật chặn previewBlock
{
  const dir = tmp(); let store = new Store(dir), st = new Settings(store);
  assert.equal(st.previewSink, 'default'); assert.equal(st.previewMonitor, false); assert.equal(store.get('previewMonitor', null), null, 'đọc không tự ghi');
  st.previewSink = 'hp'; st.previewMonitor = true; assert.equal(st.previewSink, 'hp'); assert.equal(st.previewMonitor, true);
  for (const bad of [1, 'true', null, {}, [], 'yes']) { st.previewMonitor = true; st.previewMonitor = bad; assert.equal(st.previewMonitor, false, 'chỉ đúng true mới bật: ' + JSON.stringify(bad)); }
  for (const bad of [null, 5, '', 'communications', {}]) { st.previewSink = 'hp'; st.previewSink = bad; assert.equal(st.previewSink, 'default'); }
  store.set('previewMonitor', 'hack'); assert.equal(st.previewMonitor, false);
  st.previewSink = 'hp'; st.previewMonitor = true; store.flush(); st = new Settings(new Store(dir));
  assert.equal(st.previewSink, 'hp'); assert.equal(st.previewMonitor, true, 'nhớ sau khi mở lại');
  assert.equal(S.previewBlock('hp', 'default', 'hd'), null, 'khác loa ra: được bật');
  assert.equal(S.previewBlock('default', 'spk', 'spk'), 'NO_DEVICE'); assert.equal(S.previewBlock('', 'spk'), 'NO_DEVICE'); assert.equal(S.previewBlock(null, 'spk'), 'NO_DEVICE'); assert.equal(S.previewBlock('communications', 'x'), 'NO_DEVICE');
  assert.equal(S.previewBlock('spk', 'spk'), 'SAME_AS_PROGRAM', 'trùng loa ra chọn tay');
  assert.equal(S.previewBlock('hd', 'default', 'hd'), 'SAME_AS_PROGRAM', 'loa ra tự động đang dùng HDMI mà nghe trước cũng HDMI');
  assert.equal(S.previewBlock('hp', 'default', 'default'), null); assert.equal(S.previewBlock('hp', 'default', undefined), null);
  console.log('15.7 previewSink/previewMonitor + previewBlock: đạt');
}

// 4) createSinkApplier: áp lên mọi target ('' = mặc định), một target lỗi không phá target khác, báo missing, devicechange áp lại, lần gọi cũ bị bỏ
(async () => {
  let devices = [dev('default', 'Default'), dev('hd', 'Intel Display Audio'), dev('hp', 'Headphones')];
  const listeners = [];
  const md = { enumerateDevices: async () => devices, addEventListener: (ev, cb) => { if (ev === 'devicechange') listeners.push(cb); } };
  const got = { a: [], b: [], c: [] }, missing = [], applied = [];
  const A = { setSink: id => { got.a.push(id); return Promise.resolve(true); } };
  const B = { setSink: () => { throw new Error('hỏng'); } };
  const C = { setSink: id => { got.c.push(id); return Promise.reject(new Error('reject')); } };
  const ap = S.createSinkApplier([A, B, C, null, {}], { mediaDevices: md, allowHdmi: true, onMissing: id => missing.push(id), onApplied: r => applied.push(r) });
  let r = await ap.apply('default');
  assert.equal(r.id, 'hd'); assert.deepEqual(got.a, ['hd']); assert.deepEqual(got.c, ['hd'], 'target hỏng/reject không chặn target khác');
  r = await ap.apply('hp'); assert.equal(r.mode, 'manual'); assert.equal(got.a.at(-1), 'hp');
  // rút tai nghe -> devicechange tự áp lại, về tự động (HDMI) và báo missing đúng 1 lần cho id đó
  devices = [dev('default', 'Default'), dev('hd', 'Intel Display Audio')];
  assert.equal(listeners.length, 1); listeners[0](); await new Promise(r2 => setTimeout(r2, 20));
  assert.equal(got.a.at(-1), 'hd'); assert.deepEqual(missing, ['hp']);
  assert.equal(ap.pref(), 'hp', 'bộ áp dụng chưa tự đổi pref: main mới là nơi đổi (qua audio-sink-missing)');
  // main trả về default -> áp lại, không báo thêm
  await ap.apply('default'); assert.deepEqual(missing, ['hp']);
  // đang áp dở mà có lệnh mới: kết quả cũ bị bỏ
  const releases = []; const slow = { enumerateDevices: () => new Promise(res => { releases.push(() => res([dev('hp', 'H'), dev('sp', 'S')])); }), addEventListener() {} };
  const g2 = []; const ap2 = S.createSinkApplier([{ setSink: id => g2.push(id) }], { mediaDevices: slow });
  const p1 = ap2.apply('hp'); const p2 = ap2.apply('sp'); releases.forEach(f => f()); await p1; await p2;
  assert.deepEqual(g2, ['sp'], 'chỉ lần gọi mới nhất được áp');
  // không có mediaDevices: không ném lỗi, về mặc định
  const g3 = []; const ap3 = S.createSinkApplier([{ setSink: id => g3.push(id) }], { mediaDevices: null });
  await ap3.apply('hp'); assert.deepEqual(g3, ['hp'], 'không liệt kê được thì vẫn thử áp deviceId đã chọn');
  // enumerateDevices ném lỗi
  const ap4 = S.createSinkApplier([{ setSink: id => g3.push(id) }], { mediaDevices: { enumerateDevices: async () => { throw new Error('x'); } } });
  await ap4.apply('default'); assert.equal(g3.at(-1), '', 'lỗi liệt kê -> mặc định');
  console.log('15.6 createSinkApplier: đạt');
})().catch(e => { console.error(e); process.exit(1); });

// 5) GĐ15.8: needNames (khi nào cần nút) + revealNames (xin quyền đúng một lần, luôn stop track)
(async () => {
  // needNames: rỗng/nhãn trống -> cần; đủ nhãn -> không cần
  assert.equal(S.needNames([]), true, 'không liệt kê được thiết bị ra thật -> cần');
  assert.equal(S.needNames(null), true);
  assert.equal(S.needNames([dev('default', 'Default'), dev('', ''), dev('x', '', 'audioinput')]), true, 'chỉ có id rỗng (chưa có quyền) -> cần');
  assert.equal(S.needNames([dev('a', 'Speakers'), dev('b', '')]), true, 'còn một thiết bị trống nhãn -> cần');
  assert.equal(S.needNames([dev('a', 'Speakers'), dev('b', 'HDMI'), dev('m', '', 'audioinput')]), false, 'đủ nhãn (micro trống nhãn không tính) -> không cần');
  console.log('15.8 needNames: đạt');

  // revealNames: thành công -> hỏi đúng 1 lần với { audio:true }, stop mọi track
  const mkStream = () => { const t = [{ stopped: 0, stop() { this.stopped++; } }, { stopped: 0, stop() { this.stopped++; } }]; return { t, getTracks: () => t }; };
  let st = mkStream(), asked = [];
  let r = await S.revealNames({ getUserMedia: async c => { asked.push(c); return st; } });
  assert.deepEqual(r, { ok: true }); assert.deepEqual(asked, [{ audio: true }], 'chỉ xin âm thanh, đúng một lần');
  assert.ok(st.t.every(x => x.stopped === 1), 'dừng mọi track ngay: không giữ micro');
  // stop() ném lỗi vẫn ổn
  st = { getTracks: () => [{ stop() { throw new Error('x'); } }, { stop() { this.s = 1; } }] };
  r = await S.revealNames({ getUserMedia: async () => st }); assert.equal(r.ok, true);
  // stream lạ/không có getTracks
  assert.deepEqual(await S.revealNames({ getUserMedia: async () => ({}) }), { ok: true });
  assert.deepEqual(await S.revealNames({ getUserMedia: async () => null }), { ok: true });
  // lỗi -> mã lý do
  const err = n => ({ getUserMedia: async () => { const e = new Error(n); e.name = n; throw e; } });
  assert.deepEqual(await S.revealNames(err('NotAllowedError')), { ok: false, reason: 'DENIED' });
  assert.deepEqual(await S.revealNames(err('SecurityError')), { ok: false, reason: 'DENIED' });
  assert.deepEqual(await S.revealNames(err('NotFoundError')), { ok: false, reason: 'NO_MIC' });
  assert.deepEqual(await S.revealNames(err('AbortError')), { ok: false, reason: 'FAIL' });
  assert.deepEqual(await S.revealNames({ getUserMedia: () => { throw new Error('đồng bộ'); } }), { ok: false, reason: 'FAIL' }, 'ném lỗi đồng bộ cũng bắt được');
  assert.deepEqual(await S.revealNames(null), { ok: false, reason: 'UNSUPPORTED' });
  assert.deepEqual(await S.revealNames({}), { ok: false, reason: 'UNSUPPORTED' });
  // quá hạn: báo TIMEOUT; nếu sau đó stream mới về thì vẫn stop
  let late; const lateStream = mkStream();
  r = await S.revealNames({ getUserMedia: () => new Promise(res => { late = () => res(lateStream); }) }, { timeoutMs: 30 });
  assert.deepEqual(r, { ok: false, reason: 'TIMEOUT' }); late(); await new Promise(x => setTimeout(x, 20));
  assert.ok(lateStream.t.every(x => x.stopped === 1), 'stream về trễ vẫn bị dừng, không rò micro');
  console.log('15.8 revealNames (xin quyền một lần, stop track, các mã lỗi, quá hạn): đạt');
})().catch(e => { console.error(e); process.exit(1); });

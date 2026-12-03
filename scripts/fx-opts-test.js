'use strict';
// GĐ19.5 — tuỳ chọn nền động LED FX: màu · tốc độ · "theo nhịp" (logic thuần + dữ liệu, không cần Electron/DOM).
//  - normOpts: `beat` chỉ có khi đúng `true` (tắt = không có khoá → dữ liệu/id/test cũ giữ nguyên)
//  - createPulse: nhịp đầu ô nhịp chớp mạnh hơn, giảm dần về 0, nhịp dồn lấy MAX (không cháy sáng)
//  - createBeatGate: chỉ cho qua nhịp THẬT (đồng hồ chạy + số nhịp đổi), lọc thông báo lặp/đổi BPM/dừng
//  - Clips.clipUpdate: sửa params TẠI CHỖ (giữ id + tên), gộp với tham số cũ, ép khoảng, bỏ qua clip không phải fx
//  - fxClip/normClip (mixer): id đổi khi bật beat, id KHÔNG đổi khi beat tắt (bản cũ vẫn trùng), beat đi tới cửa sổ vẽ
const assert = require('assert');
const F = require('../renderer/fx-gen');
const { Clips } = require('../main/clips');
const { fxClip, normClip } = require('../main/mixer');

// ---- normOpts + beat
assert.deepEqual(F.normOpts({ color: '#F0A', speed: '2.5', beat: true }), { color: '#ff00aa', speed: 2.5, beat: true });
for (const off of [undefined, false, 'true', 1, 'yes', null, {}, []]) assert.ok(!('beat' in F.normOpts({ beat: off })), 'beat chỉ bật khi đúng true: ' + JSON.stringify(off));
assert.deepEqual(F.normOpts(null), { color: '#18a0ff', speed: 1 }, 'không có beat thì dạng cũ');
assert.deepEqual(F.normOpts({ color: 'hỏng', speed: 99, beat: true }, '#d3122f'), { color: '#d3122f', speed: 3, beat: true }, 'hỏng -> mặc định riêng, vẫn giữ beat');

// ---- createPulse
{
  const p = F.createPulse(); assert.equal(p.level(), 0);
  p.hit(true); assert.equal(p.level(), 1, 'nhịp đầu ô nhịp: 1,0'); p.reset(); p.hit(false); assert.equal(p.level(), 0.6, 'nhịp thường: 0,6');
  p.hit(false); assert.equal(p.level(), 0.6, 'nhịp dồn không cộng dồn'); p.hit(true); assert.equal(p.level(), 1); p.hit(false); assert.equal(p.level(), 1, 'nhịp yếu tới sau không làm xung mạnh tụt đi');
  let v = p.level(); for (let i = 0; i < 5; i++) { const n = p.step(0.05); assert.ok(n < v, 'giảm dần'); v = n; }
  assert.ok(Math.abs(p.level() - (1 - 0.25 / F.PULSE_SEC)) < 1e-9, 'giảm tuyến tính theo PULSE_SEC');
  for (let i = 0; i < 20; i++) p.step(0.1); assert.equal(p.level(), 0, 'tắt hẳn, không âm');
  p.hit(true); for (const bad of [0, -1, NaN, undefined, 'x', Infinity]) { p.step(bad); } assert.ok(p.level() > 0 && p.level() <= 1, 'dt hỏng không làm xung nhảy lung tung');
  assert.ok(F.FLASH_MAX > 0 && F.FLASH_MAX <= 0.35, 'độ chớp tối đa vừa phải (không loá màn LED)');
}

// ---- createBeatGate (info đúng dạng main/kmixclock.js)
{
  const g = F.createBeatGate(), info = (running, n, beat) => ({ running, n, beat, bpm: 120, beatsPerBar: 4 });
  assert.equal(g.feed(null), null); assert.equal(g.feed('x'), null); assert.equal(g.feed({}), null);
  assert.equal(g.feed(info(false, 3, 3)), null, 'đồng hồ dừng: không chớp');
  assert.deepEqual(g.feed(info(true, 1, 1)), { n: 1, beat: 1, running: true }, 'nhịp 1 qua cổng');
  assert.equal(g.feed(info(true, 1, 1)), null, 'thông báo lặp cùng số nhịp (đổi BPM giữa hai nhịp) bị lọc');
  assert.deepEqual(g.feed(info(true, 2, 2)), { n: 2, beat: 2, running: true });
  assert.deepEqual(g.feed(info(true, 5, 1)), { n: 5, beat: 1, running: true }, 'lỡ nhịp thì nhảy thẳng, vẫn chớp một lần');
  assert.equal(g.feed(info(false, 5, 1)), null); assert.deepEqual(g.feed(info(true, 5, 1)), { n: 5, beat: 1, running: true }, 'dừng rồi chạy lại: nhịp đầu chớp ngay (cổng đã quên)');
  assert.deepEqual(g.feed(info(true, 7, 0)), { n: 7, beat: 1, running: true }, 'beat hỏng -> coi như nhịp thường 1');
  for (const bad of [0, -2, NaN, undefined, 'a']) assert.equal(g.feed(info(true, bad, 1)), null, 'n hỏng bị lọc: ' + bad);
  g.reset(); assert.deepEqual(g.feed(info(true, 7, 1)), { n: 7, beat: 1, running: true }, 'reset quên nhịp cũ');
}

// ---- Clips: params có beat + clipUpdate tại chỗ
const mem = {}; const store = { get: (k, d) => (mem[k] === undefined ? d : mem[k]), set: (k, v) => { mem[k] = JSON.parse(JSON.stringify(v)); } };
const cl = new Clips(store); const tab = cl.list().tabs[0].id;
let r = cl.clipSet(tab, 0, { type: 'fx', fxId: 'wave', params: { color: '#00ff88', speed: 2, beat: true } });
assert.deepEqual(r.clip.params, { color: '#00ff88', speed: 2, beat: true }, 'clipSet giữ beat');
r = cl.clipSet(tab, 1, { type: 'fx', fxId: 'wave', params: { beat: 'true' } }); assert.deepEqual(r.clip.params, { color: '#18a0ff', speed: 1 }, 'beat không phải true -> bỏ');
const id0 = cl.getTab(tab).slots[0].id, name0 = cl.getTab(tab).slots[0].name;

r = cl.clipUpdate(tab, 0, { params: { speed: 0.5 } });
assert.equal(r.reason, null); assert.deepEqual(r.clip.params, { color: '#00ff88', speed: 0.5, beat: true }, 'đổi riêng tốc độ: màu + beat giữ nguyên');
assert.equal(r.clip.id, id0, 'giữ id clip'); assert.equal(r.clip.name, name0, 'giữ tên clip'); assert.equal(r.clip.type, 'fx'); assert.equal(r.clip.fxId, 'wave');
r = cl.clipUpdate(tab, 0, { params: { color: '#FF0000' } }); assert.deepEqual(r.clip.params, { color: '#ff0000', speed: 0.5, beat: true }, 'đổi riêng màu (chuẩn hoá chữ thường)');
r = cl.clipUpdate(tab, 0, { params: { beat: false } }); assert.deepEqual(r.clip.params, { color: '#ff0000', speed: 0.5 }, 'beat:false gỡ khoá khỏi dữ liệu');
assert.ok(!('beat' in cl.getTab(tab).slots[0].params), 'đọc lại từ store cũng không còn khoá beat');
r = cl.clipUpdate(tab, 0, { params: { beat: true } }); assert.deepEqual(r.clip.params, { color: '#ff0000', speed: 0.5, beat: true });
r = cl.clipUpdate(tab, 0, { params: { color: '#0000ff' } }); assert.equal(r.clip.params.beat, true, 'bản vá không nhắc beat -> giữ nguyên beat');
r = cl.clipUpdate(tab, 0, { params: { speed: 999 } }); assert.equal(r.clip.params.speed, 3, 'tốc độ quá lớn ép về 3'); r = cl.clipUpdate(tab, 0, { params: { speed: -5 } }); assert.equal(r.clip.params.speed, 0.2, 'quá nhỏ ép về 0,2'); r = cl.clipUpdate(tab, 0, { params: { speed: '1.5' } }); assert.equal(r.clip.params.speed, 1.5, 'chuỗi số hợp lệ nhận');
{ // giá trị HỎNG trong bản vá bị bỏ qua, GIỮ giá trị đang có (không xoá màu người dùng đã chọn)
  const before = JSON.stringify(cl.getTab(tab).slots[0].params);
  for (const bad of [{ color: 'hỏng' }, { color: 'red' }, { color: '#12' }, { color: 5 }, { color: null }, { speed: 'x' }, { speed: NaN }, { speed: '' }, { speed: null }, { speed: {} }]) { const x = cl.clipUpdate(tab, 0, { params: bad }); assert.equal(JSON.stringify(x.clip.params), before, 'bỏ qua giá trị hỏng ' + JSON.stringify(bad)); }
  const y = cl.clipUpdate(tab, 0, { params: { color: 'hỏng', speed: 2 } }); assert.deepEqual(y.clip.params, { color: '#0000ff', speed: 2, beat: true }, 'mục hỏng bị bỏ, mục tốt vẫn nhận');
  const z = cl.clipUpdate(tab, 0, { params: { beat: 'true' } }); assert.ok(!('beat' in z.clip.params), 'beat không phải đúng true -> tắt'); cl.clipUpdate(tab, 0, { params: { beat: true, speed: 1 } });
}
for (const bad of [null, 'x', 5, [], undefined]) { const before = JSON.stringify(cl.getTab(tab).slots[0]); const x = cl.clipUpdate(tab, 0, { params: bad }); assert.equal(x.reason, null); assert.equal(JSON.stringify(cl.getTab(tab).slots[0]), before, 'params hỏng không đổi gì: ' + JSON.stringify(bad)); }
r = cl.clipUpdate(tab, 0, { name: 'Nền sân khấu', loop: false, audio: true }); assert.equal(r.clip.name, 'Nền sân khấu'); assert.deepEqual(r.clip.params, { color: '#0000ff', speed: 1, beat: true }, 'đổi tên không đụng params');
assert.equal(cl.clipUpdate(tab, 5, { params: { beat: true } }).reason, 'EMPTY'); assert.equal(cl.clipUpdate('zzz', 0, { params: {} }).reason, 'NO_TAB'); assert.equal(cl.clipUpdate(tab, 99, { params: {} }).reason, 'BAD_SLOT');
{ // clip KHÔNG phải fx: params bị bỏ qua, không bị gắn thêm vào
  const t2 = cl.list().tabs[1].id; const fs = require('fs'), os = require('os'), pa = require('path'); const f = pa.join(os.tmpdir(), 'ytp-fxopts-' + process.pid + '.png'); fs.writeFileSync(f, Buffer.from('89504e470d0a1a0a', 'hex'));
  const put = cl.clipSet(t2, 0, { type: 'image', file: f }); assert.ok(put.clip, 'tạo được clip hình'); const x = cl.clipUpdate(t2, 0, { params: { beat: true, color: '#fff' } });
  assert.equal(x.reason, null); assert.ok(!('params' in x.clip), 'clip hình không có params'); fs.unlinkSync(f);
}
// lưu hỏng: beat rác trong store -> bỏ, không ném lỗi
{ const stored = JSON.parse(JSON.stringify(store.get('clips', {}))); stored.tabs[0].slots[0].params = { color: '#00ff88', speed: 2, beat: 'có' }; store.set('clips', stored);
  assert.deepEqual(new Clips(store).getTab(tab).slots[0].params, { color: '#00ff88', speed: 2 }, 'file lưu có beat rác -> coi như tắt'); }

// ---- mixer: id + clip gửi lên LED
{
  const gc = { id: 'kAbC123', name: 'Sóng', fxId: 'wave', params: { color: '#18a0ff', speed: 1 } };
  const off = fxClip(gc, 'x'), offExplicit = fxClip({ ...gc, params: { ...gc.params, beat: false } }, 'x'), on = fxClip({ ...gc, params: { ...gc.params, beat: true } }, 'x');
  assert.equal(offExplicit.id, off.id, 'beat tắt: id y như bản cũ (không vẽ lại vô cớ)'); assert.ok(/^fx:kAbC123:[0-9a-f]{8}$/.test(off.id)); assert.deepEqual(off.fx, { id: 'wave', color: '#18a0ff', speed: 1 }, 'beat tắt: không có khoá');
  assert.notEqual(on.id, off.id, 'bật theo nhịp -> id đổi để cửa sổ vẽ lại'); assert.ok(on.id.length <= 80); assert.deepEqual(on.fx, { id: 'wave', color: '#18a0ff', speed: 1, beat: true });
  assert.equal(on.audio, false); assert.equal(on.url, '', 'vẫn không file/URL/tiếng');
  assert.deepEqual(normClip({ id: 'ok1', kind: 'fx', fx: { id: 'wave', beat: true } }).fx, { id: 'wave', color: '#18a0ff', speed: 1, beat: true }, 'normClip giữ beat true');
  assert.ok(!('beat' in normClip({ id: 'ok1', kind: 'fx', fx: { id: 'wave', beat: 'true' } }).fx), 'beat không phải true -> bỏ');
}
console.log('19.5 tuỳ chọn nền động (normOpts beat · xung chớp · cổng nhịp · clipUpdate params tại chỗ giữ id/tên, gộp, ép khoảng · mixer id/clip theo beat): đạt');

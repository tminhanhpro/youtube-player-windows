'use strict';
// GĐ14.5 — phía main: methods.clipTake(clipId, how) đưa clip trong lưới lên Bàn LED bằng mixer THẬT (take/cut/preview),
// chỉ tin clipId (tra trong lưới, kiểm file qua prepClip), clip hỏng/thiếu file/loại chưa phát được -> null và KHÔNG phát lệnh, không đụng nhạc (R11).
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert');
const { Clips } = require('../main/clips');
const { Mixer, prepClip, fxClip } = require('../main/mixer');
const src = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');

// 1) mã nguồn: đúng chữ ký, không đụng nhạc/hàng đợi/màn hình/player/tv
const i = src.indexOf('  clipTake:'); assert.ok(i > 0, 'methods.clipTake có mặt');
const j = src.indexOf('\n  },\n', i), body = src.slice(i, j + 5);
assert.ok(/clipTake: \(clipId, how\) =>/.test(body), 'chỉ nhận clipId + cách lên sóng (không nhận đường dẫn từ cửa sổ)');
assert.ok(/clips\.find\(clipId\)/.test(body) && /gridLedClip\(/.test(body), 'tra trong lưới rồi qua gridLedClip (video/hình kiểm file + URL cục bộ qua ledClip; nền fx và mẫu dựng riêng)');
assert.ok(!/\b(ctl|controller|screenApply|setScreen|player|tv)\b/.test(body), 'không đụng nhạc/màn hình (R11)');

// 2) chạy đúng thân hàm với Clips + Mixer thật
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cliptake-'));
const mk = n => { const p = path.join(dir, n); fs.writeFileSync(p, 'x'); return p; };
const m = {}; const store = { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } };
const clips = new Clips(store);
const tab = clips.list().tabs[0].id;
const A = mk('a.mp4'), B = mk('b.png'), GONE = mk('gone.mp4');
const r = clips.clipFill(tab, 0, [A, B, GONE]); assert.equal(r.added.length, 3);
const idA = r.added[0].clip.id, idB = r.added[1].clip.id, idGone = r.added[2].clip.id;
const fx = clips.clipSet(tab, 5, { type: 'fx', fxId: 'aurora' }); assert.ok(fx.clip, 'clip fx (chưa có file) vào lưới được');
fs.unlinkSync(GONE);
const sent = []; const mixer = new Mixer(c => sent.push(c), () => 1000);
const ledClip = c => prepClip(c, { isAbs: p => path.isAbsolute(p), kindOf: p => /\.(png|jpe?g)$/i.test(p) ? 'image' : /\.(mp4|webm)$/i.test(p) ? 'video' : null, isFile: p => fs.statSync(p).isFile(), urlFor: p => 'http://127.0.0.1:1/local/' + path.basename(p) });
const tplLedClip = () => null;   // 16.10: clip tpl có test riêng ở clips-tpl-test.js
const gridLedClip = c => !c ? null : c.type === 'tpl' ? tplLedClip(c) : c.type === 'fx' ? fxClip(c, c.name) : ledClip({ id: c.id, name: c.name, path: c.file || '', loop: c.loop, audio: c.audio });   // 19.4: như main.js
const clipTake = eval('(' + body.slice(body.indexOf('(clipId, how)'), body.lastIndexOf('}') + 1).replace(/^\(clipId, how\) =>/, '(clipId, how) =>') + ')');

// take: dùng kiểu chuyển cảnh đang chọn ở nút FADE; clip mang URL cục bộ, loop/audio theo clip
mixer.setTrans({ type: 'wipe', ms: 1500, dir: 'right' });
let out = clipTake(idA, 'take');
assert.ok(out && out.clip.id === idA && out.clip.url.endsWith('a.mp4'), 'take trả clip');
assert.deepEqual(sent.map(c => c.type), ['take']); assert.equal(sent[0].trans.type, 'wipe'); assert.equal(sent[0].trans.ms, 1500); assert.equal(sent[0].trans.dir, 'right');
assert.equal(sent[0].clip.loop, true); assert.equal(sent[0].clip.audio, false, 'mặc định lặp + tắt tiếng');
assert.equal(mixer.state().onAir, 'CLIP'); assert.equal(mixer.state().program.clipId, idA);
// cut: không hiệu ứng
sent.length = 0; out = clipTake(idB, 'cut'); assert.ok(out); assert.deepEqual(sent.map(c => c.type), ['cut']); assert.equal(sent[0].clip.kind, 'image');
// preview: chỉ soi trước, không đổi cảnh đang chiếu
sent.length = 0; const before = JSON.stringify(mixer.state().program);
out = clipTake(idA, 'preview'); assert.ok(out); assert.deepEqual(sent.map(c => c.type), ['preview']);
assert.equal(JSON.stringify(mixer.state().program), before, 'soi trước không đổi chương trình đang chiếu'); assert.equal(mixer.state().preview.clipId, idA);
// loop/audio sửa trong lưới đi theo lần lên sóng sau
clips.clipUpdate(tab, 0, { loop: false, audio: true });
sent.length = 0; clipTake(idA, 'take'); assert.equal(sent[0].clip.loop, false); assert.equal(sent[0].clip.audio, true, 'loop/audio của clip đi theo');
// cách lạ -> coi như take
sent.length = 0; assert.ok(clipTake(idB, 'bậy')); assert.equal(sent[0].type, 'take');

// hỏng: không phát lệnh, không đổi trạng thái
const snap = JSON.stringify(mixer.state());
for (const [id, why] of [['khong-co', 'id lạ'], [idGone, 'file đã mất'], ['', 'rỗng'], [undefined, 'thiếu id'], [{ id: idA }, 'object thay vì id']]) {
  sent.length = 0;
  for (const how of ['take', 'cut', 'preview']) assert.equal(clipTake(id, how), null, why + ' → null (' + how + ')');
  assert.deepEqual(sent, [], why + ': không phát lệnh');
}
assert.equal(JSON.stringify(mixer.state()), snap, 'clip hỏng không đổi trạng thái Bàn LED');
// 19.4: clip nền fx (chưa có file) lên sóng được: id mixer 'fx:<id clip>:<hash>', không URL, tắt tiếng
sent.length = 0; out = clipTake(fx.clip.id, 'take'); assert.ok(out && out.clip.kind === 'fx' && out.clip.url === '' && out.clip.fx.id === 'aurora', 'fx lên Bàn LED'); assert.equal(out.clip.audio, false);
assert.ok(out.clip.id.startsWith('fx:' + fx.clip.id + ':'), 'id mixer theo id clip lưới'); assert.deepEqual(sent.map(c => c.type), ['take']);
console.log('14.5 main (clipTake: take/cut/preview qua mixer thật, tra theo clipId, file mất / id lạ → null không phát lệnh, không đụng nhạc; 19.4: nền fx lên sóng được): đạt');

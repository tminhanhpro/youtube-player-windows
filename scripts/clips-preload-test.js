'use strict';
// GĐ14.7 — phía main: chọn clip KẾ TIẾP trong lưới (Clips.nextAfter) + gắn danh sách tải sẵn `warm` vào lệnh mixer (Mixer.nextOf).
// Chỉ là gợi ý: không đổi trạng thái Bàn LED, không đụng nhạc (R11), hỏng/ném lỗi thì lệnh vẫn đi như cũ.
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert');
const { Clips } = require('../main/clips');
const { Mixer, prepClip, MAX_WARM } = require('../main/mixer');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clippre-'));
const mk = n => { const p = path.join(dir, n); fs.writeFileSync(p, 'x'); return p; };
const m = {}; const store = { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } };
const clips = new Clips(store);
const tabs = clips.list().tabs, T1 = tabs[0].id, T2 = tabs[1].id;

// ---- 1) Clips.nextAfter ----
const [A, B, C, D, E] = ['a.mp4', 'b.png', 'c.mp4', 'd.mp4', 'e.webm'].map(mk);
const idAt = (t, i) => clips.getTab(t).slots[i].id;
clips.clipSet(T1, 0, { type: 'local', file: A }); clips.clipSet(T1, 2, { type: 'image', file: B });   // ô 1 trống giữa
clips.clipSet(T1, 3, { type: 'fx', fxId: 'aurora' });                                                  // clip fx: bỏ qua
clips.clipSet(T1, 5, { type: 'local', file: C }); clips.clipSet(T1, 11, { type: 'local', file: D });
clips.clipSet(T2, 0, { type: 'local', file: E });
const a = idAt(T1, 0), b = idAt(T1, 2), c = idAt(T1, 5), d = idAt(T1, 11), e = idAt(T2, 0);
assert.equal(clips.nextAfter(a).id, b, 'bỏ ô trống: a → b');
assert.equal(clips.nextAfter(b).id, c, 'bỏ clip fx: b → c');
assert.equal(clips.nextAfter(c).id, d);
assert.equal(clips.nextAfter(d).id, a, 'tới cuối tab thì vòng về đầu tab');
assert.equal(clips.nextAfter(e), null, 'tab chỉ có 1 clip: không có clip kế tiếp (không trả chính nó)');
assert.equal(clips.nextAfter('khong-co'), null); assert.equal(clips.nextAfter(undefined), null); assert.equal(clips.nextAfter({ id: a }), null, 'không nhận object');
// không sang tab khác
assert.notEqual(clips.nextAfter(d).id, e);
// file mất -> bỏ qua
fs.unlinkSync(C);
assert.equal(clips.nextAfter(b).id, d, 'clip c mất file: b → d');
fs.unlinkSync(D); fs.unlinkSync(B);
assert.equal(clips.nextAfter(a), null, 'mọi clip còn lại đều mất file: không có kế tiếp');
fs.writeFileSync(B, 'x'); fs.writeFileSync(C, 'x'); fs.writeFileSync(D, 'x');   // trả file lại cho phần sau

// ---- 2) Mixer: lệnh mang `warm` ----
const kindOf = p => /\.(png|jpe?g)$/i.test(p) ? 'image' : /\.(mp4|webm)$/i.test(p) ? 'video' : null;
const lc = x => prepClip(x, { isAbs: p => path.isAbsolute(p), kindOf, isFile: p => fs.statSync(p).isFile(), urlFor: p => 'http://127.0.0.1:1/local/' + path.basename(p) });
const nextOf = id => { const n = clips.nextAfter(id); const c2 = n && lc({ id: n.id, name: n.name, path: n.file || '', loop: n.loop, audio: n.audio }); return c2 ? [c2] : []; };
const cl = id => { const f = clips.find(id); return lc({ id: f.clip.id, name: f.clip.name, path: f.clip.file, loop: f.clip.loop, audio: f.clip.audio }); };
const sent = []; const mixer = new Mixer(x => sent.push(x), () => 1000);
assert.equal(MAX_WARM, 2);

// chưa gắn nextOf: lệnh y như cũ (không có trường warm)
mixer.take(cl(a), { type: 'cut' }); assert.ok(!('warm' in sent[0]), 'không có nextOf: không thêm trường warm');
mixer.toK(); sent.length = 0;
mixer.nextOf = nextOf;

// preview: tải sẵn chính clip đang soi + clip kế tiếp
mixer.doPreview(cl(a));
assert.deepEqual(sent[0].warm.map(x => x.id), [a, b], 'preview a → warm [a, b]');
assert.ok(sent[0].warm.every(x => /^http:\/\/127\.0\.0\.1:1\//.test(x.url)), 'warm mang URL cục bộ do proxy cấp');
// take: clip đang chiếu không tự tải sẵn; giữ clip đang soi trước + clip kế tiếp
sent.length = 0; mixer.take(cl(a), { type: 'cut' });
assert.deepEqual(sent[0].warm.map(x => x.id), [b], 'take a (a cũng là clip đang soi) → warm [b]: a đã lên sóng nên bỏ');
sent.length = 0; mixer.doPreview(cl(c));
assert.deepEqual(sent[0].warm.map(x => x.id), [c, d], 'soi c → warm [c, d]');
sent.length = 0; mixer.cut(cl(d));
assert.deepEqual(sent[0].warm.map(x => x.id), [c, a], 'cut d (đang soi c) → giữ c + kế tiếp của d (a, vòng đầu tab)');
sent.length = 0; mixer.cut(cl(b));
assert.deepEqual(sent[0].warm.map(x => x.id), [c], 'cut b (đang soi c): kế tiếp của b cũng là c → bỏ trùng');
// tối đa 2, bỏ trùng
sent.length = 0; mixer.nextOf = () => [cl(a), cl(b), cl(c), cl(a)]; mixer.take(cl(d), { type: 'cut' });
assert.ok(sent[0].warm.length <= MAX_WARM && new Set(sent[0].warm.map(x => x.id)).size === sent[0].warm.length, 'tối đa 2 clip, không trùng');
// nextOf hỏng / ném lỗi / trả rác: lệnh vẫn đi, không có warm
for (const bad of [() => { throw new Error('boom'); }, () => null, () => 'rác', () => [null, { id: 'x' }, { id: '../x', url: 'http://127.0.0.1:1/x' }, { id: 'ok', url: 'file:///c:/x.mp4' }]]) {
  mixer.nextOf = bad; sent.length = 0; mixer.toK(); sent.length = 0;
  const r = mixer.take(cl(d), { type: 'cut' }); assert.ok(r && sent.length === 1 && sent[0].type === 'take', 'nextOf hỏng không làm hỏng lần lên sóng');
  assert.ok(!sent[0].warm || sent[0].warm.every(x => x.id !== 'x' && x.id !== 'ok' && /^http:\/\/127\.0\.0\.1/.test(x.url)), 'rác không lọt vào warm');
}
mixer.nextOf = nextOf;

// không đổi trạng thái / không phát thêm lệnh
mixer.toK(); sent.length = 0;
const snap = JSON.stringify(mixer.state());
mixer.doPreview(cl(a)); assert.equal(sent.length, 1, 'mỗi lệnh vẫn chỉ MỘT lần phát (warm đi kèm, không phát lệnh riêng)');
mixer.nextOf = () => { throw new Error('x'); }; mixer.doPreview(cl(a));
assert.equal(JSON.stringify(mixer.state()), snap.replace(/"preview":\{[^}]*\}/, '"preview":' + JSON.stringify(mixer.state().preview)), 'warm không thêm trường vào state()');
assert.ok(!('warm' in mixer.state()));
mixer.nextOf = nextOf;

// sync: cửa sổ vừa mở nhận đúng danh sách tải sẵn gần nhất
mixer.doPreview(cl(c));
const sy = mixer.syncCmd(); assert.deepEqual(sy.warm.map(x => x.id), [c, d]);
sy.warm[0].id = 'sửa'; assert.equal(mixer.syncCmd().warm[0].id, c, 'sync trả bản sao');
const fresh = new Mixer(() => {}); assert.ok(!('warm' in fresh.syncCmd()), 'chưa tải sẵn gì: sync không có warm');

// tbar / toK không mang warm
sent.length = 0; mixer.tbar(0.5, cl(a)); assert.ok(!('warm' in sent[0])); mixer.toK(); assert.ok(sent.every(x => !('warm' in x)));

// ---- 3) mã nguồn main.js: chỉ gắn gợi ý, không đụng nhạc ----
const src = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
const i = src.indexOf('mixer.nextOf ='); assert.ok(i > 0, 'main.js gắn mixer.nextOf');
const body = src.slice(i, src.indexOf('\n', i));
assert.ok(/clips\.nextAfter\(clipId\)/.test(body) && /ledClip\(/.test(body), 'tra lưới rồi qua ledClip (kiểm file, URL cục bộ)');
assert.ok(!/\b(ctl|controller|screenApply|setScreen|player|tv)\b/.test(body), 'không đụng nhạc/màn hình (R11)');
console.log('14.7 main (Clips.nextAfter: bỏ trống/fx/mất file, vòng cuối tab; Mixer gắn warm ≤ 2 vào preview/take/cut/sync, nextOf hỏng không ảnh hưởng, không đụng nhạc): đạt');

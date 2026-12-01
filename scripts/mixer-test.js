'use strict';
// 13.1 — Bàn LED: trạng thái + chuỗi lệnh (take/cut/toK/ftb/sync). Không cần Electron/mạng.
const assert = require('assert'), fs = require('fs'), path = require('path');
const { Mixer, normTrans, normClip, prepClip, DEFAULT_TRANS } = require('../main/mixer');

const clipA = { id: 'clip-a', name: 'Nền sao', kind: 'video', path: 'D:\\led\\sao.mp4' }, clipB = { id: 'clip-b', name: 'Ảnh cưới', kind: 'image', path: 'D:\\led\\c.jpg', loop: false };
let t = 1000; const out = []; const m = new Mixer(c => out.push(c), () => t);

// 1) khởi đầu: đang Karaoke, chưa có clip nào, tắt FTB, kiểu mặc định = fade 800ms
let s = m.state();
assert.deepStrictEqual(s, { v: 1, onAir: 'K', program: { clipId: null, startedAt: 0 }, preview: { clipId: null }, trans: { type: 'fade', ms: 800 }, ftb: false });
assert.deepStrictEqual(DEFAULT_TRANS, { type: 'fade', ms: 800 });
// chưa soi/chưa có clip: take/cut không làm gì, không phát lệnh
assert.strictEqual(m.take(), null); assert.strictEqual(m.cut(), null); assert.strictEqual(m.toK(), false); assert.strictEqual(out.length, 0);

// 2) preview: chỉ ghi nhớ clip soi trước, KHÔNG lên sóng
const pc = m.doPreview(clipA);
assert.strictEqual(pc.id, 'clip-a'); assert.deepStrictEqual(out.pop(), { type: 'preview', clip: pc });
s = m.state(); assert.strictEqual(s.preview.clipId, 'clip-a'); assert.strictEqual(s.onAir, 'K'); assert.strictEqual(s.program.clipId, null);
assert.strictEqual(m.doPreview({ name: 'không id' }), null); assert.strictEqual(m.doPreview({ id: 'a b/c' }), null); assert.strictEqual(out.length, 0, 'clip hỏng: không phát lệnh, không đổi preview'); assert.strictEqual(m.state().preview.clipId, 'clip-a');

// 3) take không truyền clip = lấy clip đang soi; dùng kiểu mặc định; ghi giờ lên sóng
t = 5000; let r = m.take();
assert.strictEqual(r.clip.id, 'clip-a'); assert.deepStrictEqual(r.trans, { type: 'fade', ms: 800 });
assert.deepStrictEqual(out.pop(), { type: 'take', clip: r.clip, trans: { type: 'fade', ms: 800 } });
s = m.state(); assert.strictEqual(s.onAir, 'CLIP'); assert.deepStrictEqual(s.program, { clipId: 'clip-a', startedAt: 5000 }); assert.strictEqual(s.preview.clipId, 'clip-a', 'preview giữ nguyên sau khi take');

// 4) take clip khác với kiểu riêng (wipe phải, 500ms)
t = 6000; r = m.take(clipB, { type: 'wipe', ms: 500, dir: 'right' });
assert.deepStrictEqual(r.trans, { type: 'wipe', ms: 500, dir: 'right' }); assert.strictEqual(m.state().program.clipId, 'clip-b'); assert.strictEqual(m.state().program.startedAt, 6000);
assert.strictEqual(r.clip.loop, false, 'clip đặt loop=false thì giữ'); assert.strictEqual(r.clip.audio, false, 'clip mặc định tắt tiếng');
out.length = 0;

// 5) cut: lên sóng ngay, lệnh `cut` (không có trans)
t = 7000; r = m.cut(clipA);
assert.deepStrictEqual(out.pop(), { type: 'cut', clip: r.clip }); assert.deepStrictEqual(m.state().program, { clipId: 'clip-a', startedAt: 7000 });

// 6) sync cho cửa sổ vừa mở: có state + clip đang lên sóng để dựng lại; chỉ chứa JSON thuần
let sy = m.syncCmd(); assert.strictEqual(sy.type, 'sync'); assert.strictEqual(sy.state.onAir, 'CLIP'); assert.strictEqual(sy.clip.id, 'clip-a'); assert.strictEqual(sy.previewClip.id, 'clip-a');
assert.deepStrictEqual(JSON.parse(JSON.stringify(sy)), sy, 'sync ghi/đọc JSON được');
sy.clip.name = 'bị sửa'; sy.state.onAir = 'K'; assert.strictEqual(m.programClip.name, 'Nền sao'); assert.strictEqual(m.state().onAir, 'CLIP', 'sửa bản gửi không làm hỏng trạng thái');

// 7) toK: về Karaoke (có chuyển cảnh), xoá clip đang lên sóng; gọi lần nữa khi đã ở K thì không phát lệnh thừa
out.length = 0; assert.strictEqual(m.toK({ type: 'merge', ms: 300 }), true);
assert.deepStrictEqual(out.pop(), { type: 'toK', trans: { type: 'merge', ms: 300 } });
s = m.state(); assert.strictEqual(s.onAir, 'K'); assert.deepStrictEqual(s.program, { clipId: null, startedAt: 0 }); assert.strictEqual(m.syncCmd().clip, null);
assert.strictEqual(m.toK(), false); assert.strictEqual(out.length, 0);

// 8) FTB: bật/tắt, thời gian ép khoảng, không đổi onAir
out.length = 0; assert.deepStrictEqual(m.ftb(true, 2000), { on: true, ms: 2000 }); assert.deepStrictEqual(out.pop(), { type: 'ftb', on: true, ms: 2000 }); assert.strictEqual(m.state().ftb, true);
assert.deepStrictEqual(m.ftb(false, 'abc'), { on: false, ms: 1000 }, 'thời gian rác -> mặc định 1000'); assert.deepStrictEqual(m.ftb(true, 999999), { on: true, ms: 10000 }); assert.deepStrictEqual(m.ftb(true, -5), { on: true, ms: 0 });
assert.strictEqual(m.state().onAir, 'K'); assert.strictEqual(m.syncCmd().state.ftb, true, 'FTB đang bật cũng có trong sync');

// 9) làm sạch kiểu chuyển cảnh: kiểu lạ -> fade, thời gian ép 0..10000, cut luôn 0ms, hướng wipe lạ -> left, null/rác không ném lỗi
assert.deepStrictEqual(normTrans({ type: 'cube' }), { type: 'fade', ms: 800 }); assert.deepStrictEqual(normTrans(null), { type: 'fade', ms: 800 }); assert.deepStrictEqual(normTrans('x'), { type: 'fade', ms: 800 });
assert.deepStrictEqual(normTrans({ type: 'cut', ms: 900 }), { type: 'cut', ms: 0 }); assert.deepStrictEqual(normTrans({ type: 'fade', ms: 99999 }), { type: 'fade', ms: 10000 }); assert.deepStrictEqual(normTrans({ type: 'fade', ms: -1 }), { type: 'fade', ms: 0 });
assert.deepStrictEqual(normTrans({ type: 'wipe', ms: 400, dir: 'diag' }), { type: 'wipe', ms: 400, dir: 'left' }); assert.deepStrictEqual(normTrans({ type: 'merge', ms: 1.6 }), { type: 'merge', ms: 2 });
assert.deepStrictEqual(m.setTrans({ type: 'merge', ms: 1000 }), { type: 'merge', ms: 1000 }); assert.deepStrictEqual(m.state().trans, { type: 'merge', ms: 1000 });
m.doPreview(clipA); out.length = 0; m.take(); assert.deepStrictEqual(out.pop().trans, { type: 'merge', ms: 1000 }, 'take dùng kiểu mặc định đã đặt');

// 10) làm sạch clip: id an toàn, tên không chứa xuống dòng, kind lạ -> video, path quá dài bị cắt
assert.strictEqual(normClip(null), null); assert.strictEqual(normClip({ id: '' }), null); assert.strictEqual(normClip({ id: 5 }), null); assert.strictEqual(normClip({ id: 'x'.repeat(81) }), null);
const nc = normClip({ id: 'ok_1', name: 'a\nb', kind: 'flash', path: 'p'.repeat(2000), audio: 'yes' });
assert.strictEqual(nc.kind, 'video'); assert.ok(!nc.name.includes('\n')); assert.strictEqual(nc.path.length, 1024); assert.strictEqual(nc.audio, false, 'audio chỉ bật khi đúng true'); assert.strictEqual(nc.loop, true);

// 11) R11: mixer.js không đụng controller/hàng đợi/trình phát/màn hình
const src = fs.readFileSync(path.join(__dirname, '..', 'main', 'mixer.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
for (const w of ['controller', 'setScreen', 'require(\'electron\')', 'player', 'queue']) assert.ok(!src.includes(w), 'mixer.js không dùng ' + w);

console.log('13.1 mixer.js (trạng thái, preview/take/cut/toK/ftb/sync, làm sạch kiểu + clip, không đụng nhạc): đạt');

// ---- 13.2 — nối vào main.js: kiểm clip ở main (đường dẫn, định dạng, file thật), URL cục bộ do proxy cấp, các lệnh mixer*, sync khi cửa sổ mở
// url: chỉ nhận URL cục bộ; file:// hay địa chỉ ngoài bị bỏ
assert.strictEqual(normClip({ id: 'a', url: 'file:///C:/x.mp4' }).url, ''); assert.strictEqual(normClip({ id: 'a', url: 'https://evil.example/x.mp4' }).url, ''); assert.strictEqual(normClip({ id: 'a', url: 'http://127.0.0.1.evil.com/x' }).url, '');
assert.strictEqual(normClip({ id: 'a', url: 'http://127.0.0.1:5000/internal/f/abc' }).url, 'http://127.0.0.1:5000/internal/f/abc'); assert.strictEqual(normClip({ id: 'a' }).url, '');
const files = { 'C:\\led\\sao.mp4': 'video', 'C:\\led\\c.jpg': 'image' };
const deps = { isAbs: p => /^[A-Za-z]:\\/.test(p), kindOf: p => files[p] || null, isFile: p => { if (p === 'C:\\led\\loi.mp4') throw new Error('EACCES'); return p in files; }, urlFor: p => 'http://127.0.0.1:5000/internal/f/' + Buffer.from(p).toString('hex').slice(0, 8) };
let pcl = prepClip({ id: 'k1', name: 'Sao', kind: 'image', path: 'C:\\led\\sao.mp4', url: 'file:///hack.mp4' }, deps);
assert.strictEqual(pcl.kind, 'video', 'kind theo đuôi file, không theo lời giao diện'); assert.ok(pcl.url.startsWith('http://127.0.0.1:5000/internal/f/'), 'url do proxy cấp, url giao diện bị bỏ');
assert.strictEqual(prepClip({ id: 'k2', path: 'C:\\led\\c.jpg' }, deps).kind, 'image');
assert.strictEqual(prepClip({ id: 'k3', path: 'led\\sao.mp4' }, deps), null, 'đường dẫn tương đối bị từ chối');
assert.strictEqual(prepClip({ id: 'k4', path: 'C:\\led\\sao.exe' }, deps), null, 'sai định dạng bị từ chối');
assert.strictEqual(prepClip({ id: 'k5', path: 'C:\\led\\khong-co.mp4' }, { ...deps, kindOf: () => 'video' }), null, 'file không có thật bị từ chối');
assert.strictEqual(prepClip({ id: 'k6', path: 'C:\\led\\loi.mp4' }, { ...deps, kindOf: () => 'video' }), null, 'lỗi đọc file không làm sập, bị từ chối');
assert.strictEqual(prepClip({ id: 'k7' }, deps), null); assert.strictEqual(prepClip(null, deps), null);
// Mixer giữ url trong clip khi take/sync (cửa sổ cần url để phát)
{ const o = []; const mm = new Mixer(c => o.push(c)); mm.doPreview(pcl); assert.strictEqual(o.pop().clip.url, pcl.url); mm.take(); assert.strictEqual(o.pop().clip.url, pcl.url); assert.strictEqual(mm.syncCmd().clip.url, pcl.url); }

// main.js: có đủ lệnh mixer*, báo qua kênh 'mixer', gửi sync khi cửa sổ sẵn sàng, clip luôn đi qua ledClip (kiểm tra ở main)
const mainSrc = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
for (const k of ['mixerPreview', 'mixerTake', 'mixerCut', 'mixerToK', 'mixerFtb', 'mixerSetTrans', 'mixerState']) assert.ok(new RegExp('\\n  ' + k + ':').test(mainSrc), 'methods có ' + k);
assert.ok(/new Mixer\(cmd => broadcast\('mixer', cmd\)\)/.test(mainSrc), 'mixer phát qua kênh mixer');
assert.ok(/mixerPreview: clip => \{ const c = ledClip\(clip\)/.test(mainSrc) && /mixerTake:[^\n]*ledClip\(clip\)/.test(mainSrc) && /mixerCut:[^\n]*ledClip\(clip\)/.test(mainSrc), 'preview/take/cut đều kiểm clip bằng ledClip');
assert.ok(/player-ready[\s\S]{0,900}send\('mixer', mixer\.syncCmd\(\)\)/.test(mainSrc), 'cửa sổ vừa mở nhận sync của mixer');
// R11: các lệnh mixer* trong main.js không gọi controller/hàng đợi
const block = mainSrc.slice(mainSrc.indexOf('  mixerPreview:'), mainSrc.indexOf('  getScreen:'));
assert.ok(block.length > 100 && !/ctl\.|setScreen|screenApply|tv\./.test(block), 'lệnh mixer* không đụng ctl/màn hình/TV');
console.log('13.2 nối main.js (ledClip kiểm clip + url cục bộ, mixer* chỉ đổi cảnh, kênh mixer, sync khi mở cửa sổ, không đụng nhạc): đạt');

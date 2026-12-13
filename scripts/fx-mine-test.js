'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const M = require('../main/fxmine');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fxmine-'));
const dir = path.join(root, 'fxmine');
const mk = (n) => { const p = path.join(root, n); fs.writeFileSync(p, 'x'); return p; };
const lib = M.create(dir);

assert.deepStrictEqual(lib.list(), []);
const r = lib.add([mk('Hoa.PNG'), mk('a.webm'), mk('b.txt'), path.join(root, 'khong-co.gif'), null]);
assert.strictEqual(r.added.length, 2);
assert.deepStrictEqual(r.skipped.map((s) => s.reason), ['type', 'read', 'type']);
let [img, vid] = lib.list();
assert.strictEqual(img.name, 'Hoa');
assert.strictEqual(img.missing, false);
assert.ok(lib.update(vid.id, { blend: 'screen', name: 'Lửa' }));
lib.update(img.id, { blend: 'screen' });
[img, vid] = lib.list();
assert.deepStrictEqual([img.blend, vid.blend, vid.name], ['', 'screen', 'Lửa']);

fs.unlinkSync(img.path);
assert.strictEqual(lib.list()[0].missing, true);
assert.ok(lib.remove(img.id));
assert.ok(!lib.remove('la'));
assert.strictEqual(lib.list().length, 1);
assert.ok(fs.existsSync(path.join(root, 'a.webm')), 'file gốc còn nguyên');

assert.deepStrictEqual(M.normalize({ items: [{ file: '../x.png' }, null, { file: 'C:\\a.png' }] }).items, []);
const many = lib.add(Array(M.MAX).fill(mk('c.gif')));
assert.strictEqual(lib.list().length, M.MAX);
assert.deepStrictEqual(many.skipped.map((s) => s.reason), ['full']);

fs.writeFileSync(path.join(dir, 'index.json'), '{hỏng');
assert.deepStrictEqual(lib.list(), []);
assert.ok(fs.existsSync(path.join(dir, 'index.bad.json')));
fs.rmSync(root, { recursive: true, force: true });

// ---------------------------------------------------------------- U11.11b: lõi lớp phủ nhận mẫu «Của tôi» + nối dây ở main (đọc mã nguồn, không cần Electron)
{
  const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const { createFxOv, normMine } = require('../main/fxov');
  assert.deepStrictEqual(normMine({ url: 'http://127.0.0.1:5/internal/f/abc', type: 'video', blend: 'screen' }), { url: 'http://127.0.0.1:5/internal/f/abc', type: 'video', blend: 'screen' });
  assert.deepStrictEqual(normMine({ url: 'http://127.0.0.1:5/a', type: 'image', blend: 'screen' }).blend, '', 'ảnh không có bỏ nền đen');
  assert.deepStrictEqual(normMine({ url: 'http://127.0.0.1:5/a', type: 'video', blend: 'multiply' }).blend, '', 'blend lạ -> bỏ');
  for (const bad of [null, 5, {}, { url: 'file:///C:/a.png' }, { url: 'javascript:alert(1)' }, { url: 'http://x y' }, { url: 'http://' + 'a'.repeat(500) }]) assert.strictEqual(normMine(bad), null, 'url lạ bị từ chối: ' + JSON.stringify(bad));
  const out = []; let mode = 'FULL', def = { overlay: true, color: '#ffffff', mine: { url: 'http://127.0.0.1:5/a.webm', type: 'video', blend: 'screen' } };
  const ov = createFxOv({ fxDef: (id) => (id === 'm0123456789ab' ? def : null), mode: () => mode, send: (s) => out.push(s) });
  const r1 = ov.on('m0123456789ab', { speed: 2, density: 9 });
  assert.ok(r1.ok && r1.state.mine.type === 'video' && r1.state.mine.blend === 'screen' && r1.state.speed === 2 && r1.state.density === 2, 'state mang mine, tuỳ chọn ép an toàn');
  assert.strictEqual(ov.set({ speed: 1 }).state.mine.url, 'http://127.0.0.1:5/a.webm', 'đổi tốc độ: giữ mine');
  def = { overlay: true, color: '#ffffff', mine: { url: 'file:///x.mp4', type: 'video' } };
  assert.deepStrictEqual(ov.on('m0123456789ab'), { ok: false, why: 'fx' }, 'mine hỏng -> không phủ');
  def = { overlay: true, color: '#ffffff' };
  assert.strictEqual(ov.on('m0123456789ab').state.mine, undefined, 'mẫu hạt: không có mine');
  def = { overlay: true, color: '#ffffff', mine: { url: 'http://127.0.0.1:5/a.png', type: 'image' } };
  ov.on('m0123456789ab'); mode = 'KARAOKE'; assert.strictEqual(ov.on('m0123456789ab').why, 'nomode'); ov.onMode('KARAOKE'); assert.deepStrictEqual(out[out.length - 1], { on: false }, 'KARAOKE: tự tắt');

  const main = rd('main/main.js');
  assert.ok(main.includes("fxDef: id => visualDef(id) || FXGEN.get(id) || mineDef(id), mode: () => settings.uiMode, send: st => broadcast('fxov', st)"), 'lớp LED Effect nhận mẫu «Của tôi»');
  assert.ok(/fxDef: id => FXGEN\.get\(id\), mode: \(\) => settings\.uiMode, send: st => broadcast\('fxbd', st\)/.test(main) && /fxDef: id => FXGEN\.get\(id\), mode: \(\) => settings\.uiMode, send: st => broadcast\('fxsc', st\)/.test(main), 'viền/màn KHÔNG nhận mẫu «Của tôi»');
  assert.ok(main.includes("require('./fxmine').create(path.join(app.getPath('userData'), 'fxmine'))"), 'kho ở userData/fxmine');
  assert.ok(/mine: \{ url: proxy\.localFile\(it\.path, bgMimeOf\(it\.path\)\), type: it\.type, blend: it\.blend \}/.test(main) && /if \(!it \|\| it\.missing\) return null;/.test(main), 'URL do proxy cục bộ cấp, file mất không phủ');
  for (const m of ['fxminePick: async () =>', 'fxmineAdd: paths =>', 'fxmineUpdate: (id, patch) =>', 'fxmineRemove: id =>']) assert.ok(main.includes(m), 'lệnh ' + m);
  assert.strictEqual((main.match(/const b = mineBlock\(\); if \(b\) return b;/g) || []).length, 4, 'cả 4 lệnh «Của tôi» từ chối ở KARAOKE');
  assert.ok(/uiMode === 'KARAOKE' \? \{ ok: false, why: 'nomode' \} : null/.test(main));
  assert.ok(main.includes('slice(0, 20)'), 'tối đa 20 file mỗi lần nạp');
  assert.ok(/if \(removed\) _fxOv\.off\(\); else _fxOv\.on\(id, \{ density: st\.density, speed: st\.speed, color: st\.color \}\)/.test(main), 'xoá mẫu đang phủ -> tắt; đổi bỏ nền -> bật lại cùng tuỳ chọn');
  for (const f of ['main/server.js', 'web/app.js', 'main/preload.js', 'main/mixer.js', 'main/kmix.js', 'main/controller.js']) assert.ok(!/fxmine/i.test(rd(f)), f + ': không có đường «Của tôi» (R3/R11)');

  const panel = rd('renderer/ledfx-panel.js'), fxo = rd('renderer/fxov.js'), dash = rd('renderer/dashboard.js');
  assert.ok(/bridge\.call\(name, a\)/.test(panel) && !/bridge\.call\(name, \.\.\.a\)/.test(panel), 'bảng gọi lệnh với MẢNG đối số (preload: call(method, args[]))');
  assert.ok(/e\.ledfxMine = true/.test(panel) && /if \(e\.ledfxMine\) return;/.test(dash), 'thả file vào lưới «Của tôi» không lọt vào hàng đợi nhạc');
  assert.ok(/host\.style\.mixBlendMode = video && MINE_BLEND\[m\.blend\]/.test(fxo) && /host\.style\.mixBlendMode = ''/.test(fxo), 'Bỏ nền đen: mix-blend-mode đặt trên HOST và trả lại khi gỡ');
  assert.ok(!/localStorage|fetch\(|XMLHttpRequest/.test(fxo), 'lớp vẽ không tự gọi mạng');

  const P = require('../renderer/ledfx-panel');
  assert.ok(P.mineHere('LED Effect', 'Của tôi') && !P.mineHere('LED viền', 'Của tôi') && !P.mineHere('LED Effect', 'Cưới'));
  assert.strictEqual(P.addMsg({ ok: true, added: [1, 2], skipped: [] }), 'Đã thêm 2 mẫu');
  assert.strictEqual(P.addMsg({ ok: true, added: [1], skipped: [{ name: 'a.txt', reason: 'type' }] }), 'Đã thêm 1 mẫu · bỏ qua 1: a.txt (sai định dạng)');
  assert.strictEqual(P.addMsg({ ok: true, added: [], skipped: [{ name: 'b.png', reason: 'full' }] }), 'Chưa thêm được · bỏ qua 1: b.png (kho đã đủ 100)');
  assert.strictEqual(P.addMsg({ ok: false, why: 'nomode' }), 'LED FX không dùng ở chế độ KARAOKE');
  assert.strictEqual(P.addMsg(null), '');

  const pkg = JSON.parse(rd('package.json')).scripts;
  assert.ok(pkg['check:ui'].includes('scripts/fx-mine-ui-test.js'), 'fx-mine-ui-test trong check:ui');
}

console.log('fx-mine-test OK');

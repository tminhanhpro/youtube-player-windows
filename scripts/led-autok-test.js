'use strict';
// GĐ13.8 — "Tự về Karaoke khi có bài mới": Settings.ledAutoK (mặc định BẬT), Mixer.onNewSong, nối main.js (chỉ đổi cảnh LED, không đụng nhạc).
const assert = require('assert'), path = require('path'), fs = require('fs'), os = require('os');
const { Store, Settings } = require('../main/store');
const { Mixer, normClip } = require('../main/mixer');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-autok-'));

// 1) Settings.ledAutoK: mặc định bật, đọc không tự ghi, chỉ `false` mới tắt, giá trị lạ -> bật, nhớ sau khi mở lại app
{
  const dir = tmp(); let store = new Store(dir), st = new Settings(store);
  assert.equal(st.ledAutoK, true, 'mặc định BẬT'); assert.equal(store.get('ledAutoK', null), null, 'đọc không tự ghi vào settings.json');
  st.ledAutoK = false; assert.equal(st.ledAutoK, false); st.ledAutoK = true; assert.equal(st.ledAutoK, true);
  for (const bad of ['false', 0, null, undefined, 'no', {}, []]) { st.ledAutoK = false; st.ledAutoK = bad; assert.equal(st.ledAutoK, true, 'giá trị lạ -> bật: ' + JSON.stringify(bad)); }
  store.set('ledAutoK', 'hack'); assert.equal(st.ledAutoK, true, 'settings.json sửa tay thành giá trị lạ -> bật'); store.set('ledAutoK', 0); assert.equal(st.ledAutoK, true);
  st.ledAutoK = false; store.flush(); store = new Store(dir); st = new Settings(store); assert.equal(st.ledAutoK, false, 'mở lại app vẫn nhớ đã tắt');
  // settings.json cũ (chưa có key) vẫn chạy, các key khác không đổi
  const old = tmp(); fs.writeFileSync(path.join(old, 'settings.json'), JSON.stringify({ duckLevel: 33 })); const s2 = new Settings(new Store(old));
  assert.equal(s2.ledAutoK, true); assert.equal(s2.duckLevel, 33);
}

// 2) Mixer.onNewSong
const A = normClip({ id: 'ca', name: 'A', kind: 'image', path: 'x' }), B = normClip({ id: 'cb', name: 'B', kind: 'image', path: 'x' });
{
  const out = []; const m = new Mixer(c => out.push(c));
  assert.strictEqual(m.onNewSong('s1', true), false, 'bài đầu tiên, đang Karaoke: không có gì để làm'); assert.strictEqual(m.lastSongKey, 's1');
  m.cut(A); out.length = 0;
  assert.strictEqual(m.onNewSong('s1', true), false, 'nạp lại CÙNG bài (thử lại/đổi nguồn): không tính bài mới'); assert.strictEqual(m.onAir, 'CLIP'); assert.strictEqual(out.length, 0);
  assert.strictEqual(m.onNewSong('s2', true), true, 'bài mới + đang chiếu clip: về Karaoke'); assert.strictEqual(m.onAir, 'K');
  assert.deepStrictEqual(out.map(c => c.type), ['toK']); assert.deepStrictEqual(out[0].trans, { type: 'fade', ms: 800 }, 'dùng kiểu chuyển cảnh đang chọn (mặc định fade 0,8 s)');
  // đang Karaoke rồi: bài mới không phát lệnh thừa
  out.length = 0; assert.strictEqual(m.onNewSong('s3', true), false); assert.strictEqual(out.length, 0);
  // tắt tuỳ chọn: giữ nguyên hình LED qua bài mới, nhưng vẫn ghi nhận khoá bài
  m.cut(A); out.length = 0; assert.strictEqual(m.onNewSong('s4', false), false); assert.strictEqual(m.onAir, 'CLIP'); assert.strictEqual(out.length, 0); assert.strictEqual(m.lastSongKey, 's4');
  assert.strictEqual(m.onNewSong('s4', true), false, 'bài s4 đã ghi nhận lúc tắt: bật lại giữa bài không làm gì'); assert.strictEqual(m.onAir, 'CLIP');
  assert.strictEqual(m.onNewSong('s5', true), true, 'bài kế tiếp (đã bật lại) thì về Karaoke'); assert.strictEqual(m.onAir, 'K');
  // dùng kiểu đang chọn (wipe phải 1 s) và nhận khoá dạng số
  m.setTrans({ type: 'wipe', ms: 1000, dir: 'right' }); m.cut(A); out.length = 0; assert.strictEqual(m.onNewSong(6, true), true);
  assert.deepStrictEqual(out[0], { type: 'toK', trans: { type: 'wipe', ms: 1000, dir: 'right' } }, 'về Karaoke bằng kiểu đã chọn');
  // khoá hỏng: bỏ qua, không đổi gì
  m.cut(A); out.length = 0; for (const bad of [null, undefined, '']) assert.strictEqual(m.onNewSong(bad, true), false); assert.strictEqual(m.onAir, 'CLIP'); assert.strictEqual(m.lastSongKey, '6', 'khoá hỏng không ghi đè khoá cũ'); assert.strictEqual(out.length, 0);
  // T-bar đang kéo dở từ Karaoke + bài mới: huỷ T-bar (về Karaoke kiểu cắt)
  m.toK({ type: 'cut' }); m.doPreview(B); m.tbar(0.4); assert.ok(m.tb); out.length = 0;
  assert.strictEqual(m.onNewSong('s7', true), true); assert.strictEqual(m.tb, null, 'T-bar dở bị huỷ'); assert.deepStrictEqual(out[0], { type: 'toK', trans: { type: 'cut', ms: 0 } });
  // FTB không bị đụng
  m.cut(A); m.ftb(true, 0); assert.strictEqual(m.onNewSong('s8', true), true); assert.strictEqual(m.state().ftb, true, 'bài mới không bật/tắt FTB');
}

// 3) nối main.js: tuỳ chọn có API, hook ở lệnh `load`, chỉ chạm Bàn LED (R11)
{
  const src = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
  const line = n => { const l = src.split('\n').find(x => new RegExp('^\\s*' + n + ':').test(x)); assert.ok(l, n + ' có trong methods'); return l; };
  assert.ok(/settings\.ledAutoK/.test(line('getLedAutoK'))); const set = line('setLedAutoK'); assert.ok(/settings\.ledAutoK\s*=\s*v\s*!==\s*false/.test(set));
  for (const l of [line('getLedAutoK'), set]) assert.ok(!/\b(ctl|controller|screenApply|setScreen|player|mixer)\b/.test(l), 'API tuỳ chọn không đụng nhạc/hàng đợi/màn hình/cảnh LED (R11)');
  const hook = src.split('\n').find(l => /mixer\.onNewSong\(/.test(l)); assert.ok(hook, 'có gọi mixer.onNewSong'); assert.ok(/c\.type === 'load'/.test(hook) && /c\.key/.test(hook) && /settings\.ledAutoK/.test(hook), 'chỉ khi lệnh load, theo khoá bài, theo tuỳ chọn: ' + hook.trim());
  const i = src.indexOf("ctl.on('player'"), j = src.indexOf('});', i); const blk = src.slice(i, j);
  assert.ok(blk.indexOf('tv.broadcastPlayer(r)') >= 0 && blk.indexOf('tv.broadcastPlayer(r)') < blk.indexOf('mixer.onNewSong('), 'lệnh phát nhạc đi trước, đổi cảnh LED sau (không làm trễ bài mới)');
  assert.ok(!/ctl\.(skip|pause|resume|play|add|next|seek)/.test(blk), 'hook không điều khiển nhạc');
}
console.log('13.8 tự về Karaoke khi có bài mới (Settings mặc định bật + ép giá trị, onNewSong: bài mới/nạp lại cùng bài/đang Karaoke/tắt/T-bar dở/FTB, nối main.js không đụng nhạc): đạt');

'use strict';
// GĐ13.14 — Stinger, phần main (không cần Electron): Settings.stingers (2 ô, ép giá trị), normStingerTrans (chỉ URL cục bộ), resolveQuick/Mixer.quickPlay với stinger,
// stinger không lọt vào đường chọn kiểu từ giao diện, nối main.js (không đụng nhạc, R11).
const assert = require('assert'), fs = require('fs'), path = require('path'), os = require('os');
const { Mixer, normClip, normTrans, normStingerTrans, resolveQuick, TRANS_TYPES } = require('../main/mixer');
const { Store, Settings, normStingers, STINGER_CUT_DEF, STINGER_CUT_MAX } = require('../main/store');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-st-'));
const A = normClip({ id: 'ca', name: 'A', kind: 'image', path: 'x' }), B = normClip({ id: 'cb', name: 'B', kind: 'image', path: 'x' });
const URL1 = 'http://127.0.0.1:5555/local/abc.webm';

// 1) Settings.stingers: luôn đủ 2 ô, mặc định rỗng + cắt 500 ms, ép giá trị, đọc không ghi, nhớ lại
{
  const dir = tmp(), st = new Settings(new Store(dir));
  assert.deepEqual(st.stingers, [{ file: '', cutMs: 500 }, { file: '', cutMs: 500 }], 'mặc định: 2 ô trống, cắt 500 ms');
  assert.equal(STINGER_CUT_DEF, 500); assert.equal(STINGER_CUT_MAX, 10000);
  st.s.flush(); assert.ok(!fs.existsSync(path.join(dir, 'settings.json')) || !('stingers' in JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8'))), 'đọc không ghi vào settings.json');
  st.stingers = [{ file: 'C:\\a\\s1.webm', cutMs: 250 }, { file: '/x/s2.mp4', cutMs: 99999 }];
  assert.deepEqual(st.stingers, [{ file: 'C:\\a\\s1.webm', cutMs: 250 }, { file: '/x/s2.mp4', cutMs: 10000 }], 'cắt ép 0–10000');
  st.s.flush(); const st2 = new Settings(new Store(dir)); assert.deepEqual(st2.stingers, st.stingers, 'nhớ lại sau khi mở app');
  for (const [v, want] of [[null, [{ file: '', cutMs: 500 }, { file: '', cutMs: 500 }]], [undefined, null], ['rác', null], [{}, null], [123, null], [[], null]]) assert.deepEqual(normStingers(v), want || normStingers(null), 'lạ -> mặc định: ' + JSON.stringify(v));
  assert.deepEqual(normStingers([{ file: 'a.webm' }]), [{ file: 'a.webm', cutMs: 500 }, { file: '', cutMs: 500 }], 'thiếu ô thứ 2 -> ô trống; thiếu cutMs -> 500');
  assert.equal(normStingers([{ file: 'a', cutMs: 0 }])[0].cutMs, 0, 'cắt 0 là hợp lệ (đổi hình ngay)');
  for (const bad of [-5, 'abc', NaN, Infinity, null, [], {}, true, '']) { const c = normStingers([{ file: 'a', cutMs: bad }])[0].cutMs; assert.ok(c === 500 || c === 0, 'cắt lạ -> 500 (hoặc ép về 0 nếu âm): ' + JSON.stringify(bad) + ' => ' + c); }
  assert.equal(normStingers([{ file: 'a', cutMs: -5 }])[0].cutMs, 0, 'âm -> 0');
  assert.equal(normStingers([{ file: 'a', cutMs: '750' }])[0].cutMs, 750, 'chuỗi số được nhận'); assert.equal(normStingers([{ file: 'a', cutMs: 333.6 }])[0].cutMs, 334, 'làm tròn ms');
  assert.equal(normStingers([{ file: 'x'.repeat(5000) }])[0].file.length, 1024, 'đường dẫn tối đa 1024'); assert.equal(normStingers([{ file: 42 }])[0].file, '', 'file không phải chuỗi -> rỗng');
  assert.equal(normStingers([{ file: 'a' }, { file: 'b' }, { file: 'c' }]).length, 2, 'dư ô -> bỏ');
}

// 2) normStingerTrans: chỉ URL cục bộ do proxy cấp
{
  assert.deepEqual(normStingerTrans({ type: 'stinger', slot: 2, cutMs: 300, url: URL1 }), { type: 'stinger', ms: 0, slot: 2, cutMs: 300, url: URL1 });
  assert.equal(normStingerTrans({ type: 'stinger', slot: 7, cutMs: 300, url: URL1 }).slot, 1, 'ô lạ -> 1');
  assert.equal(normStingerTrans({ type: 'stinger', url: URL1 }).cutMs, 500, 'thiếu cutMs -> 500');
  assert.equal(normStingerTrans({ type: 'stinger', cutMs: 99999, url: URL1 }).cutMs, 10000, 'cutMs ép 10000');
  for (const bad of ['file:///C:/a.webm', 'http://evil.com/a.webm', 'https://127.0.0.1/a.webm', '', null, 5, 'http://127.0.0.1.evil.com/x', 'javascript:alert(1)', 'http://127.0.0.1:1/' + 'a'.repeat(2100)]) assert.strictEqual(normStingerTrans({ type: 'stinger', slot: 1, cutMs: 1, url: bad }), null, 'URL không hợp lệ -> null: ' + String(bad).slice(0, 30));
  for (const bad of [null, undefined, 'stinger', 3, [], { type: 'fade', url: URL1 }]) assert.strictEqual(normStingerTrans(bad), null);
  assert.deepEqual(TRANS_TYPES, ['cut', 'fade', 'merge', 'wipe', 'cubezoom'], 'stinger KHÔNG phải kiểu người dùng tự chọn ở nút FADE');
  assert.deepEqual(normTrans({ type: 'stinger', slot: 1, cutMs: 1, url: URL1 }), { type: 'fade', ms: 800 }, 'normTrans (đường giao diện) không bao giờ cho ra stinger');
}

// 3) resolveQuick với stinger
{
  const ok = slot => ({ url: URL1 + '?s=' + slot, cutMs: slot === 1 ? 400 : 900 });
  assert.deepEqual(resolveQuick('stinger1', 3, null, ok), { type: 'stinger', ms: 0, slot: 1, cutMs: 400, url: URL1 + '?s=1' }, 'ô 1, bỏ qua số giây của Quick Play');
  assert.deepEqual(resolveQuick('stinger2', 1, { type: 'wipe', ms: 800, dir: 'up' }, ok), { type: 'stinger', ms: 0, slot: 2, cutMs: 900, url: URL1 + '?s=2' }, 'ô 2, không bị kiểu đang chọn ảnh hưởng');
  // dùng không được -> fade với thời gian Quick Play
  for (const fn of [undefined, null, 'x', () => null, () => undefined, () => ({}), () => ({ url: 'file:///x.webm', cutMs: 1 }), () => ({ url: 'http://evil.com/x.webm', cutMs: 1 }), () => { throw new Error('boom'); }]) assert.deepEqual(resolveQuick('stinger1', 2, null, fn), { type: 'fade', ms: 2000 }, 'stinger không dùng được -> fade');
  // các kiểu khác không gọi stFn
  let calls = 0; const spy = () => { calls++; return ok(1); };
  for (const fx of ['cut', 'fade', 'merge', 'wipe', 'cubezoom', 'tbar', 'lạ']) resolveQuick(fx, 1, null, spy); assert.equal(calls, 0, 'chỉ stinger1/2 mới hỏi ô stinger');
  resolveQuick('stinger2', 1, null, slot => { assert.equal(slot, 2, 'hỏi đúng ô'); return null; });
}

// 4) Mixer.quickPlay với stinger + stinger không lọt vào đường giao diện
{
  const out = []; const m = new Mixer(c => out.push(c));
  const stFn = slot => ({ url: URL1, cutMs: slot === 1 ? 350 : 800 });
  m.doPreview(A); out.length = 0;
  const r = m.quickPlay(null, 'stinger1', 1, stFn); assert.ok(r && r.clip.id === 'ca');
  assert.deepEqual(out.map(c => c.type), ['take']); assert.deepEqual(out[0].trans, { type: 'stinger', ms: 0, slot: 1, cutMs: 350, url: URL1 }, 'lệnh take mang kiểu stinger');
  assert.deepEqual(r.trans, out[0].trans); assert.equal(m.onAir, 'CLIP'); assert.equal(m.program.clipId, 'ca', 'lên sóng ngay trong trạng thái; cửa sổ lo phần đổi hình');
  assert.deepEqual(m.trans, { type: 'fade', ms: 800 }, 'Quick Play stinger KHÔNG đổi kiểu mặc định của nút FADE');
  assert.deepEqual(m.state().trans, { type: 'fade', ms: 800 }); assert.ok(!JSON.stringify(m.state()).includes('127.0.0.1'), 'state() không chứa URL stinger');
  assert.ok(!JSON.stringify(m.syncCmd()).includes('stinger'), 'sync cửa sổ mới mở không mang stinger');
  // cùng clip đang chiếu -> không làm gì
  out.length = 0; assert.strictEqual(m.quickPlay(null, 'stinger1', 1, stFn), null); assert.equal(out.length, 0);
  // ô trống -> fade
  m.doPreview(B); out.length = 0; assert.ok(m.quickPlay(null, 'stinger2', 2, () => null)); assert.deepEqual(out[0].trans, { type: 'fade', ms: 2000 }, 'ô chưa có file -> Quick Play chạy fade');
  // đường giao diện: take/setTrans không bao giờ nhận stinger
  m.doPreview(A); out.length = 0;
  const forged = { type: 'stinger', slot: 1, cutMs: 0, url: URL1 };
  assert.deepEqual(m.take(A, forged).trans, { type: 'fade', ms: 800 }, 'take từ giao diện: stinger giả -> fade'); assert.deepEqual(out[0].trans, { type: 'fade', ms: 800 });
  assert.deepEqual(m.setTrans(forged), { type: 'fade', ms: 800 }, 'setTrans không nhận stinger'); assert.deepEqual(m.trans, { type: 'fade', ms: 800 });
  // T-bar vẫn theo kiểu đang chọn (không thành stinger)
  m.toK(); m.doPreview(B); out.length = 0; m.tbar(0.5); assert.notEqual(out[0].trans.type, 'stinger');
}

// 5) nối main.js: không đụng nhạc/hàng đợi/màn hình; chỉ main dựng URL stinger
const main = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
const line = n => (main.split('\n').find(l => l.trim().startsWith(n + ':')) || '');
const block = n => { const i = main.indexOf('  ' + n + ':'); assert.ok(i >= 0, 'có ' + n); const j = main.indexOf('\n  },', i); const k = main.indexOf('\n  ', i + 5); return main.slice(i, j > 0 && j < i + 1500 ? j : k); };
assert.ok(line('mixerQuickPlay').includes('stingerFor'), 'mixerQuickPlay đưa stingerFor cho Quick Play');
assert.ok(!/stinger/i.test(line('mixerTake')) && !/stinger/i.test(line('mixerSetTrans')), 'mixerTake/mixerSetTrans không biết stinger (từ giao diện không thể ép stinger)');
for (const n of ['getLedStingers', 'ledPickStinger', 'setLedStinger']) assert.ok(!/ctl\.|controller|setScreen|player\./.test(block(n)), n + ' không đụng nhạc/hàng đợi/màn hình');
assert.ok(/function stingerFor\(/.test(main) && main.includes('proxy.localFile(s.file, bgMimeOf(s.file))'), 'URL stinger do proxy cục bộ cấp (không file://)');
assert.ok(/function stingerOk\(/.test(main) && /bgKindOf\(s\.file\) === 'video'/.test(main) && /isAbsolute\(s\.file\)/.test(main), 'ô stinger chỉ nhận video, đường dẫn tuyệt đối, file có thật');
{ const info = main.slice(main.indexOf('function stingerInfo'), main.indexOf('function deckEnv')); assert.ok(!info.includes('url') && !info.includes('localFile'), 'stingerInfo (gửi giao diện) không chứa URL'); assert.ok(info.includes("'.webm'") && info.includes('warn'), 'có cờ cảnh báo file không phải .webm'); }
assert.ok(block('setLedStinger').includes("o.file === ''") && !/o\.file\b(?!\s*===\s*'')/.test(block('setLedStinger').replace(/o\.file === ''/g, '')), 'setLedStinger chỉ cho BỎ file, không cho đặt đường dẫn bất kỳ từ giao diện');
console.log('13.14 Stinger (main): Settings.stingers 2 ô ép giá trị + nhớ + đọc không ghi, normStingerTrans chỉ URL cục bộ, resolveQuick/Mixer.quickPlay (ô 1/2, ô trống/file hỏng -> fade, cùng clip -> null, không đổi kiểu mặc định), giao diện không ép được stinger, nối main.js không đụng nhạc: đạt');

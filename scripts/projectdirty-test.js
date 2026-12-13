'use strict';
// U2.1 — main/projectdirty.js: trạng thái "chưa lưu" của dự án (logic thuần).
//  1) băm chuẩn hoá: thứ tự khoá không ảnh hưởng, thứ tự mảng có ảnh hưởng, undefined bị bỏ;
//  2) mở app = sạch; tên mặc định "Dự án mới"; đổi ô -> dirty; Lưu -> sạch; sửa rồi hoàn lại đúng như cũ -> sạch;
//  3) chạy với dữ liệu THẬT của 6 khoá (project.collect): sửa bộ bài/clip/kmix/Map LED/mẫu/thông tin lễ đều thành dirty; âm lượng/token (ngoài 6 khoá) thì không;
//  4) đổi tên không làm dirty; tên lạ được làm sạch; Mở / Mới đặt ảnh gốc mới; Hoàn tác trả ảnh gốc + tên cũ (cả khi trước đó đang chưa lưu), không hoàn tác hai lần;
//  5) collect hỏng -> coi là chưa lưu (không ném lỗi); không ghi gì vào store; main/dashboard chưa nối (U2.2 mới nối).
const assert = require('assert'), fs = require('fs'), path = require('path');
const D = require('../main/projectdirty'), P = require('../main/project');
const { Decks } = require('../main/decks'), { Clips } = require('../main/clips'), T = require('../main/templates'), K = require('../main/kmix');

// 1) canon / hashOf
assert.equal(D.canon({ b: 1, a: [1, { d: 2, c: 3 }] }), D.canon({ a: [1, { c: 3, d: 2 }], b: 1 }), 'thứ tự khoá không ảnh hưởng');
assert.notEqual(D.hashOf({ a: [1, 2] }), D.hashOf({ a: [2, 1] }), 'thứ tự mảng có ảnh hưởng');
assert.equal(D.hashOf({ a: 1, b: undefined }), D.hashOf({ a: 1 }), 'khoá undefined bị bỏ');
assert.notEqual(D.hashOf({ a: '1' }), D.hashOf({ a: 1 }), 'chuỗi khác số');
assert.notEqual(D.hashOf({ a: null }), D.hashOf({}), 'null khác thiếu khoá');
assert.match(D.hashOf({}), /^[0-9a-f]{64}$/);
assert.equal(D.hashOf({ ten: 'Dự án đẹp 🎉' }), D.hashOf({ ten: 'Dự án đẹp 🎉' }), 'Unicode ổn định');

// 2) vòng đời cơ bản với dữ liệu giả
{
  let data = { decks: [], n: 1 };
  const t = D.createTracker({ collect: () => data });
  assert.equal(D.DEFAULT_NAME, 'Dự án mới'); assert.equal(t.name(), 'Dự án mới', 'tên mặc định');
  assert.equal(t.isDirty(), false, 'mở app mới = sạch'); assert.deepEqual(t.state(), { name: 'Dự án mới', dirty: false });
  data = { decks: [], n: 2 }; assert.equal(t.isDirty(), true, 'đổi dữ liệu -> chưa lưu');
  data = { n: 1, decks: [] }; assert.equal(t.isDirty(), false, 'hoàn về đúng như cũ (khác thứ tự khoá) -> sạch');
  data = { decks: [{ id: 'a' }], n: 1 }; assert.equal(t.isDirty(), true);
  assert.deepEqual(t.markSaved('Đám cưới A'), { name: 'Đám cưới A', dirty: false }, 'Lưu -> sạch + đặt tên');
  data = { decks: [{ id: 'a' }, { id: 'b' }], n: 1 }; assert.equal(t.state().dirty, true);
  t.markSaved(); assert.equal(t.name(), 'Đám cưới A', 'Lưu không kèm tên giữ tên cũ'); assert.equal(t.isDirty(), false);
  assert.throws(() => D.createTracker({}), /collect/); assert.throws(() => D.createTracker(), /collect/);
}

// 3) dữ liệu THẬT của 6 khoá
const mem = init => { const m = Object.assign({}, init); return { m, get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
{
  const st = mem({ volume: 70, token: 'bi-mat' });
  const clips = new Clips(st), decks = new Decks(st), tpl = new T.Templates(st);
  const km = new K.Kmix(st, { clipHas: id => clips.list().tabs.some(t => t.slots.some(c => c && c.id === id)) });
  const tab = clips.list().tabs[0].id;
  // store trống: Clips/Kmix sinh id ngẫu nhiên và chỉ ghi lần đọc đầu -> phải "mồi" (như main sẽ làm), không thì hai lần collect khác nhau
  const unprimed = D.createTracker({ collect: () => P.collect(mem({})) }); unprimed.state();
  assert.equal(unprimed.isDirty(), true, 'không mồi: store trống luôn thấy khác (đã biết — vì vậy main phải truyền prime)');
  let primeCalls = 0;
  const t = D.createTracker({ collect: () => P.collect(st), prime: () => { primeCalls++; clips.list(); km.get(); } });
  assert.equal(t.isDirty(), false, 'store trống + prime: sạch'); t.isDirty(); t.markSaved(); assert.equal(primeCalls, 1, 'prime chạy đúng một lần');
  const sets = {
    'thêm bộ bài': () => decks.create('Bộ 1', '🎉'),
    'thêm clip vào lưới': () => clips.clipSet(tab, 0, { type: 'fx', fxId: 'wave', params: { color: '#ff8800', speed: 2 } }),
    'sửa lớp SMIX': () => km.layerSet(km.get().layers[0].id, { alpha: 0.5 }),
    'sửa Map LED': () => st.set('ledMaps', [{ id: 'mA', name: 'Sân khấu', canvas: { w: 1920, h: 1080 }, zones: [] }]),
    'sửa thông tin lễ': () => tpl.setEvent({ chuRe: 'Nam', coDau: 'Lan', ngay: '2026-12-20' })
  };
  for (const [ten, fn] of Object.entries(sets)) { fn(); assert.equal(t.isDirty(), true, ten + ' -> chưa lưu'); t.markSaved(); assert.equal(t.isDirty(), false, 'Lưu sau "' + ten + '" -> sạch'); }
  // ngoài 6 khoá: không làm dirty
  st.set('volume', 10); st.set('token', 'khac'); st.set('ledCanvas', { mode: 'custom', w: 1280, h: 384 }); st.set('khoa-la', { x: 1 });
  assert.equal(t.isDirty(), false, 'âm lượng/token/kích thước đầu ra/khoá lạ không làm dự án thành chưa lưu');
  // không ghi gì vào store
  const before = JSON.stringify(st.m); t.isDirty(); t.state(); t.markSaved('X'); assert.equal(JSON.stringify(st.m), before, 'tracker chỉ đọc');
  // dữ liệu hỏng trong store bị làm sạch giống nhau -> không dirty giả
  st.set('decks', 'hong'); const a = t.isDirty(); st.set('decks', 12345); assert.equal(t.isDirty(), a, 'hai kiểu hỏng cùng làm sạch về trống -> trạng thái như nhau');
}

// 4) tên · Mở · Mới · Hoàn tác
{
  let data = { v: 'A' };
  const t = D.createTracker({ collect: () => data });
  t.state();
  assert.equal(t.rename('  Lễ   cưới \n 2026  '), 'Lễ cưới 2026', 'gộp khoảng trắng/xuống dòng'); assert.equal(t.isDirty(), false, 'đổi tên một mình không làm dirty');
  for (const bad of [undefined, null, 5, {}, '', '   ', '\u0000\u0007']) assert.equal(t.rename(bad), 'Dự án mới', 'tên lạ -> mặc định: ' + JSON.stringify(bad));
  assert.equal(t.rename('x'.repeat(200)).length, 60, 'tối đa 60 ký tự');
  t.rename('Dự án A');
  // A đang chưa lưu (người dùng chọn "Không lưu"), mở B
  data = { v: 'A-sua' }; assert.equal(t.isDirty(), true);
  data = { v: 'B' }; assert.deepEqual(t.markOpened('Dự án B'), { name: 'Dự án B', dirty: false }, 'Mở xong -> sạch, đúng tên file');
  data = { v: 'B2' }; assert.equal(t.isDirty(), true);
  // hoàn tác mở: dữ liệu về A-sua; ảnh gốc về A cũ -> vẫn chưa lưu, tên về A
  data = { v: 'A-sua' }; assert.equal(t.undoLoad(), true); assert.deepEqual(t.state(), { name: 'Dự án A', dirty: true }, 'hoàn tác: trước đó chưa lưu thì vẫn chưa lưu');
  assert.equal(t.undoLoad(), false, 'không hoàn tác hai lần');
  // trường hợp trước đó sạch
  data = { v: 'A' }; t.markSaved('Dự án A'); assert.equal(t.isDirty(), false);
  data = { v: 'C' }; t.markOpened('Dự án C'); data = { v: 'A' }; t.undoLoad(); assert.deepEqual(t.state(), { name: 'Dự án A', dirty: false }, 'trước đó sạch -> hoàn tác xong sạch');
  // Mới
  data = { v: 'rong' }; assert.deepEqual(t.markNew(), { name: 'Dự án mới', dirty: false });
  data = { v: 'rong+1' }; assert.equal(t.isDirty(), true); data = { v: 'A' }; t.undoLoad(); assert.deepEqual(t.state(), { name: 'Dự án A', dirty: false }, 'hoàn tác Mới');
  // mở hai dự án liên tiếp: hoàn tác chỉ lùi một bước
  data = { v: 'D' }; t.markOpened('D'); data = { v: 'E' }; t.markOpened('E'); data = { v: 'D' }; assert.equal(t.undoLoad(), true); assert.equal(t.name(), 'D'); assert.equal(t.undoLoad(), false);
  // tên file lạ khi Mở
  t.markOpened(undefined); assert.equal(t.name(), 'Dự án mới');
}

// 5) collect hỏng
{
  let boom = false, data = { a: 1 };
  const t = D.createTracker({ collect: () => { if (boom) throw new Error('hỏng'); return data; } });
  assert.equal(t.isDirty(), false); boom = true;
  assert.doesNotThrow(() => t.isDirty()); assert.equal(t.isDirty(), true, 'không đọc được -> coi là chưa lưu (an toàn)');
  boom = false; assert.equal(t.isDirty(), false, 'đọc lại được thì so bình thường');
  const t2 = D.createTracker({ collect: () => { throw new Error('x'); } }); assert.equal(t2.isDirty(), true); assert.doesNotThrow(() => t2.markSaved('a'));
  const t3 = D.createTracker({ collect: () => ({ a: 1 }), prime: () => { throw new Error('prime hỏng'); } }); assert.equal(t3.isDirty(), false, 'prime ném lỗi vẫn chạy tiếp');
}

// 6) phạm vi bước: logic thuần, chưa nối (U2.2 mới nối vào main/giao diện); dùng đúng 6 khoá của project.collect; đã vào package.json
{
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const src = read('main/projectdirty.js');
  assert.ok(!/require\('electron'\)|require\('fs'\)|require\('http|setTimeout|setInterval/.test(src), 'module thuần: không Electron/đĩa/mạng/hẹn giờ');
  assert.deepEqual(P.KEYS, ['decks', 'clips', 'tplUser', 'tplEvent', 'kmix', 'ledMaps', 'outputs'], '7 khoá dự án');
  for (const f of ['main/server.js', 'web/app.js', 'web/boot.js', 'main/controller.js']) assert.ok(!/projectdirty/.test(read(f)), f + ' không dùng projectdirty (R3)');
  assert.ok(read('package.json').includes('projectdirty-test.js'), 'đã đưa vào package.json');
}
console.log('projectdirty-test: OK');

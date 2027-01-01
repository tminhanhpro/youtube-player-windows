'use strict';
// U10.2c-3b (node) — kéo mục «Thư viện Video & Nhóm» vào ô SMIX + chuột phải → «Cài đặt nguồn…».
// Lõi thuần: Clips.sameSrc/findBySrc/ensureSrcs (dùng lại clip đã có · tạo ở ô trống đầu tiên · hết chỗ), Kmix.cellCheck/cellsFill (ô đầu đúng chỗ thả · ô trống kế tiếp cùng lớp · lớp khoá · clip không còn),
// và dây nối ở main.js (chốt chế độ, kiểm ô TRƯỚC khi tạo clip, chỉ đẩy khi có đổi, không ghi kho/xoá file, điện thoại không có đường tới).
const assert = require('assert'), fs = require('fs'), path = require('path'), os = require('os');
const { Clips, sameSrc } = require('../main/clips');
const { Kmix } = require('../main/kmix');
const { MediaLibCtl } = require('../main/medialibctl');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mlsmix-'));
const mk = n => { const p = path.join(dir, n); fs.writeFileSync(p, 'x'); return p; };
const A = mk('a.mp4'), B = mk('b.png'), C = mk('c.webm');

// ---------------------------------------------------------------- 1) sameSrc
assert.equal(sameSrc({ type: 'local', file: A }, { type: 'local', file: A }), true, 'cùng file = cùng nguồn');
assert.equal(sameSrc({ type: 'local', file: A.toUpperCase() }, { type: 'local', file: A }), true, 'đường dẫn so không phân biệt hoa/thường (Windows)');
assert.equal(sameSrc({ type: 'local', file: A }, { type: 'image', file: A }), false, 'khác loại thì khác nguồn');
assert.equal(sameSrc({ type: 'fx', fxId: 'x1' }, { type: 'fx', fxId: 'x1' }), true); assert.equal(sameSrc({ type: 'fx', fxId: 'x1' }, { type: 'fx', fxId: 'x2' }), false);
assert.equal(sameSrc({ type: 'tpl', tplId: 't1' }, { type: 'tpl', tplId: 't1' }), true); assert.equal(sameSrc({ type: 'tpl', tplId: 't1' }, { type: 'tpl', tplId: 't2' }), false);
for (const bad of [null, undefined, 5, 'x', [], {}, { type: 'local' }, { type: 'color', color: '#fff' }]) { assert.equal(sameSrc(bad, { type: 'local', file: A }), false, 'rác không khớp'); assert.equal(sameSrc({ type: 'local', file: A }, bad), false, 'rác không khớp (nguồn)'); }
assert.equal(sameSrc({ type: 'local', file: A }, { type: 'local' }), false, 'thiếu file không khớp');

// ---------------------------------------------------------------- 2) Clips.ensureSrcs / findBySrc
const clips = new Clips(mem());
const tabs0 = clips.list().tabs; assert.equal(tabs0.length, 3, '3 tab mặc định');
let e = clips.ensureSrcs([{ type: 'local', file: A, name: 'a' }, { type: 'image', file: B, name: 'b' }]);
assert.equal(e.reason, null); assert.equal(e.items.length, 2); assert.ok(e.items.every(x => x.created), 'cả hai là clip mới');
assert.deepEqual(e.items.map(x => [x.tabId === tabs0[0].id, x.index]), [[true, 0], [true, 1]], 'đặt vào ô trống đầu tiên của tab đầu tiên');
assert.equal(clips.list().tabs[0].count, 2);
// dùng lại, không tạo bản trùng
const e2 = clips.ensureSrcs([{ type: 'local', file: A.toUpperCase() }, { type: 'local', file: C }]);
assert.equal(e2.items[0].created, false, 'nguồn đã có -> dùng lại'); assert.equal(e2.items[0].clipId, e.items[0].clipId, 'đúng clip cũ');
assert.equal(e2.items[1].created, true); assert.equal(e2.items[1].index, 2, 'clip mới vào ô trống kế');
assert.equal(clips.list().tabs.reduce((n, t) => n + t.count, 0), 3, 'tổng 3 clip (không trùng)');
// cùng một nguồn hai lần trong MỘT lô chỉ tạo một clip
const dupDir = new Clips(mem()); const e3 = dupDir.ensureSrcs([{ type: 'local', file: A }, { type: 'local', file: A }]);
assert.equal(e3.items.length, 2); assert.equal(e3.items[0].clipId, e3.items[1].clipId, 'lặp trong lô: một clip'); assert.equal(e3.items[0].created, true); assert.equal(e3.items[1].created, false);
assert.equal(dupDir.list().tabs.reduce((n, t) => n + t.count, 0), 1);
// findBySrc
const f = clips.findBySrc({ type: 'local', file: C }); assert.ok(f && f.clip.id === e2.items[1].clipId && f.index === 2 && f.tabId === tabs0[0].id, 'findBySrc trả đúng chỗ');
assert.equal(clips.findBySrc({ type: 'local', file: path.join(dir, 'zzz.mp4') }), null, 'chưa có -> null'); assert.equal(clips.findBySrc(null), null); assert.equal(clips.findBySrc('x'), null);
// tab đầu đầy -> sang tab kế
const big = new Clips(mem()); const many = []; for (let i = 0; i < 16; i++) many.push({ type: 'fx', fxId: 'fx' + i });
const bt = big.list().tabs; const r12 = big.ensureSrcs(many); assert.equal(r12.items.length, 16); assert.ok(r12.items.every(x => x.tabId === bt[0].id), 'tab đầu đủ 16 ô');
const r13 = big.ensureSrcs([{ type: 'fx', fxId: 'fxNEW' }]); assert.equal(r13.items[0].tabId, bt[1].id, 'tab đầu đầy -> tab thứ hai'); assert.equal(r13.items[0].index, 0);
// nguồn hỏng -> skipped; mảng rác -> không lỗi; hết chỗ mọi tab -> full
const bad = big.ensureSrcs([{ type: 'local', file: 'tuongdoi.mp4' }, { type: 'nope' }, null, 7]); assert.equal(bad.items.length, 0); assert.equal(bad.skipped, 4, 'nguồn hỏng/rác -> skipped, không tạo clip');
assert.deepEqual(big.ensureSrcs('rác').items, []); assert.deepEqual(big.ensureSrcs(undefined).items, []);
const tiny = new Clips(mem()); tiny.list(); const fill = []; for (let t = 0; t < 48; t++) fill.push({ type: 'fx', fxId: 'a' + t }); // 3 tab × 16 = 48
for (let k = 0; k < 3; k++) tiny.ensureSrcs(fill.slice(k * 16, k * 16 + 16));
assert.equal(tiny.list().tabs.reduce((n, t) => n + t.count, 0), 48, 'lưới đầy 48 clip');
const over = tiny.ensureSrcs([{ type: 'fx', fxId: 'moi' }, { type: 'fx', fxId: 'a3' }]); assert.equal(over.full, 1, 'hết chỗ -> full'); assert.equal(over.items.length, 1, 'nguồn đã có vẫn dùng lại được khi lưới đầy'); assert.equal(over.items[0].created, false);
assert.equal(tiny.list().tabs.reduce((n, t) => n + t.count, 0), 48, 'lưới đầy: không tạo thêm');
// tối đa 16 nguồn (một tab) mỗi lần
const cap = new Clips(mem()); const x20 = []; for (let i = 0; i < 20; i++) x20.push({ type: 'fx', fxId: 'q' + i }); assert.equal(cap.ensureSrcs(x20).items.length, 16, 'tối đa 16 mỗi lần');
// không đổi dữ liệu khi không có gì mới (không ghi)
let writes = 0; const st = mem(), spy = { get: st.get, set: (k, v) => { writes++; st.set(k, v); } }; const c2 = new Clips(spy); c2.ensureSrcs([{ type: 'fx', fxId: 'k1' }]); const w1 = writes; c2.ensureSrcs([{ type: 'fx', fxId: 'k1' }]); assert.equal(writes, w1, 'chỉ dùng lại clip cũ thì không ghi lại');

// ---------------------------------------------------------------- 3) Kmix.cellCheck / cellsFill
const grid = new Clips(mem()); const made = grid.ensureSrcs([{ type: 'local', file: A }, { type: 'image', file: B }, { type: 'local', file: C }, { type: 'fx', fxId: 'f1' }]).items.map(x => x.clipId);
const km = new Kmix(mem(), { clipHas: id => !!grid.find(id) });
const deck = km.get().deck, nCols = km.get().decks[0].cols.length; assert.equal(nCols, 6); assert.ok(km.get().layers.length >= 3);
assert.deepEqual(km.cellCheck(deck, 0, 2), { reason: null, room: 6 }, 'lớp trống: ô thả + 5 ô trống = 6');
assert.equal(km.cellCheck('khong-co', 0, 0).reason, 'NOTFOUND'); assert.equal(km.cellCheck(deck, 99, 0).reason, 'RANGE'); assert.equal(km.cellCheck(deck, 0, 99).reason, 'RANGE'); assert.equal(km.cellCheck(deck, -1, 0).reason, 'RANGE'); assert.equal(km.cellCheck(deck, 0.5, 0).reason, 'RANGE');
// gán 3 clip bắt đầu ở cột 4: 4, 5, rồi vòng về 0
let fr = km.cellsFill(deck, 0, 4, made.slice(0, 3)); assert.equal(fr.reason, null); assert.deepEqual(fr.placed.map(p => p.c), [4, 5, 0], 'ô đầu đúng chỗ thả, các ô sau vòng quanh'); assert.equal(fr.full, 0);
assert.equal(km.cellOf(deck, 0, 4), made[0]); assert.equal(km.cellOf(deck, 0, 5), made[1]); assert.equal(km.cellOf(deck, 0, 0), made[2]);
// thả lên ô đã có clip -> thay; ô trống kế tiếp bỏ qua ô đã có
fr = km.cellsFill(deck, 0, 4, [made[3], made[0]]); assert.deepEqual(fr.placed.map(p => p.c), [4, 1], 'ô 4 bị thay; mục sau vào ô TRỐNG đầu tiên kế tiếp (5 và 0 đã có clip -> 1)'); assert.equal(km.cellOf(deck, 0, 4), made[3]);
// lớp khác không bị đụng
for (let c = 0; c < nCols; c++) assert.equal(km.cellOf(deck, 1, c), null, 'lớp khác không đổi');
// lớp đầy: chỉ ô đầu đổi, phần còn lại full
for (let c = 0; c < nCols; c++) km.cellSet(deck, 1, c, made[0]);
assert.equal(km.cellCheck(deck, 1, 3).room, 1, 'lớp đầy: chỉ còn ô thả (thay clip cũ)');
fr = km.cellsFill(deck, 1, 3, [made[1], made[2]]); assert.deepEqual(fr.placed.map(p => p.c), [3]); assert.equal(fr.full, 1, 'hết ô trống -> full'); assert.equal(km.cellOf(deck, 1, 3), made[1]);
// clip không còn trong lưới / id rác -> skipped, ô đầu là clip hợp lệ đầu tiên
fr = km.cellsFill(deck, 2, 2, ['kKHONGCO', 5, null, made[0], made[1]]); assert.equal(fr.skipped, 3, 'id không còn/rác bị bỏ'); assert.deepEqual(fr.placed.map(p => p.c), [2, 3], 'clip hợp lệ đầu tiên vào đúng ô thả'); assert.equal(km.cellOf(deck, 2, 2), made[0]);
// mảng rỗng / không phải mảng: không đổi, không ghi
let kw = 0; const ks = mem(), kspy = { get: ks.get, set: (k, v) => { kw++; ks.set(k, v); } }; const km2 = new Kmix(kspy, { clipHas: () => true }); const d2 = km2.get().deck; const k0 = kw;
assert.deepEqual(km2.cellsFill(d2, 0, 0, []).placed, []); assert.deepEqual(km2.cellsFill(d2, 0, 0, 'rác').placed, []); assert.equal(kw, k0, 'không có gì gán thì không ghi');
// lớp khoá: từ chối, không đổi gì
assert.equal(km.layerLock(km.get().layers[0].id, true).reason, null); const before = JSON.stringify(km.get().decks);
assert.equal(km.cellCheck(deck, 0, 0).reason, 'LOCKED'); fr = km.cellsFill(deck, 0, 0, [made[1]]); assert.equal(fr.reason, 'LOCKED'); assert.deepEqual(fr.placed, []); assert.equal(JSON.stringify(km.get().decks), before, 'lớp khoá: ô không đổi');
// ô sai -> RANGE/NOTFOUND, không đổi
assert.equal(km.cellsFill(deck, 99, 0, [made[0]]).reason, 'RANGE'); assert.equal(km.cellsFill('khong-co', 0, 0, [made[0]]).reason, 'NOTFOUND');
// cellSet cũ vẫn như trước (không đụng)
assert.equal(km.cellSet(deck, 2, 0, made[0]).reason, null, 'cellSet (cách cũ) vẫn chạy');

// ---------------------------------------------------------------- 4) mục thư viện -> nguồn -> clip (đúng đường main.js đi)
const lib = new MediaLibCtl(mem(), {}); lib.addPaths([A, B]); lib.addSpec({ type: 'color', color: '#ff8800', name: 'Cam' });
const idOf = q => lib.view({ q }).items[0].id; const it = { a: idOf('a'), b: idOf('b'), cam: idOf('Cam') };
const cs = lib.clipSrcs([it.a, it.b, it.cam, 'khong-co']); assert.equal(cs.srcs.length, 2); assert.equal(cs.unsupported, 1, 'màu đơn sắc chưa vào ô được'); assert.equal(cs.unknown, 1);
const g2 = new Clips(mem()); const first = g2.ensureSrcs(cs.srcs); const again = g2.ensureSrcs(lib.clipSrcs([it.a]).srcs); assert.equal(again.items[0].clipId, first.items[0].clipId, 'kéo lại mục đã dùng -> cùng clip');
assert.equal(g2.findBySrc(lib.clipSrcs([it.b]).srcs[0]).clip.id, first.items[1].clipId, 'findBySrc từ mục thư viện -> đúng clip (cho «Cài đặt nguồn…»)');
assert.equal(g2.findBySrc(lib.clipSrcs([it.cam]).srcs[0] || null), null);

// ---------------------------------------------------------------- 5) dây nối main.js
const main = rd('main/main.js');
const cell = main.slice(main.indexOf('  mlToCell:'), main.indexOf('  // U10.2c-3b — chuột phải mục thư viện'));
assert.ok(cell.includes('mlToCell: (deckId, L, C, ids)') && /settings\.uiMode !== 'SMIX'\) return \{ reason: 'NOMODE' \}/.test(cell), 'mlToCell chỉ chạy ở SMIX (KARAOKE/FULL -> NOMODE)');
assert.ok(cell.indexOf('kmix.cellCheck(') > 0 && cell.indexOf('kmix.cellCheck(') < cell.indexOf('clips.ensureSrcs('), 'kiểm ô (lớp khoá…) TRƯỚC khi tạo clip trong lưới');
assert.ok(/mediaLib\.clipSrcs\(ids\)/.test(cell) && /slice\(0, chk\.room\)/.test(cell), 'id -> nguồn do main đổi; chỉ lấy đúng số ô nhận được');
assert.ok(/if \(created\) clipsPush\(\)/.test(cell) && /f\.placed\.length\) kmixPush\(\)/.test(cell), 'chỉ đẩy lưới khi có clip mới và chỉ đẩy SMIX khi có ô đổi');
assert.ok(!/mediaLib\.(update|remove|add|setGroup)|mlDo\(|store\.set|unlink|rmSync|broadcast\(/.test(cell), 'kéo vào ô không ghi kho / không xoá file');
const cso = main.slice(main.indexOf('  mlClipSrc:'), main.indexOf('  mlRelink: async'));
assert.ok(cso.includes('mlClipSrc: id =>') && /uiMode === 'KARAOKE'\) return \{ reason: 'NOMODE' \}/.test(cso), 'mlClipSrc chốt KARAOKE');
assert.ok(/clips\.findBySrc\(m\.srcs\[0\]\)/.test(cso) && /reason: 'NOCLIP'/.test(cso), 'mlClipSrc tìm clip theo nguồn; chưa có clip -> NOCLIP (không tự tạo)');
assert.ok(/webContents\.send\('open-clipsrc', f\.clip\.id\)/.test(cso), 'chỉ gửi id clip cho cửa sổ chính');
assert.ok(!/ensureSrcs|clipFillSrcs|mediaLib\.(update|remove|add|setGroup)|mlDo\(|store\.set|unlink|rmSync/.test(cso), 'mlClipSrc không tạo clip / không ghi kho / không xoá file');
for (const f of ['main/server.js', 'main/controller.js']) assert.ok(!/mlToCell|mlClipSrc|ensureSrcs|cellsFill/.test(rd(f)), 'điện thoại không có đường tới (' + f + ')');
assert.ok(!/medialib|mlToCell|mlClipSrc/i.test(rd('main/preload.js')), 'không thêm kênh preload mới');
console.log('medialib-smix-test: OK');

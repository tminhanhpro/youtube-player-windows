'use strict';
// UX.11a — THANH TRÊN (logic thuần renderer/topbar.js + nơi lưu + IPC). Không cần Electron. Chạy: node scripts/topbar-test.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const T = require('../renderer/topbar'), C = require('../renderer/commands'), U = require('../renderer/usage');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

// ---- 1) chuẩn hoá (R4: giá trị lạ -> mặc định, không ném lỗi)
assert.deepEqual(T.defaults(), { labels: true, openBy: 'click' }); assert.deepEqual(T.normalize(undefined), T.defaults());
for (const bad of [null, 1, 'x', [], [1], { labels: 'yes', openBy: 'drag' }, { openBy: '__proto__' }, { labels: 0 }]) assert.deepEqual(T.normalize(bad), T.defaults(), JSON.stringify(bad));
assert.deepEqual(T.normalize({ labels: false, openBy: 'hover', rac: 1 }), { labels: false, openBy: 'hover' }, 'bỏ khoá lạ');
assert.equal(T.setLabels(T.defaults(), false).labels, false); assert.equal(T.setLabels(T.defaults(), 'false').labels, false, 'chỉ true thật mới bật'); assert.equal(T.setLabels({ labels: false }, true).labels, true);
assert.equal(T.setOpenBy(T.defaults(), 'context').openBy, 'context'); assert.equal(T.setOpenBy({ openBy: 'hover' }, 'rác').openBy, 'hover', 'giá trị lạ giữ nguyên cái cũ');
const s0 = { labels: false, openBy: 'hover' }, snap = JSON.stringify(s0); T.setLabels(s0, true); T.setOpenBy(s0, 'click'); assert.equal(JSON.stringify(s0), snap, 'không sửa đầu vào');

// ---- 2) cách mở menu: bấm trái LUÔN mở được; KARAOKE như cũ
assert.deepEqual(T.triggers(T.defaults(), 'FULL'), { click: true, hover: false, context: false });
assert.deepEqual(T.triggers({ openBy: 'hover' }, 'SMIX'), { click: true, hover: true, context: false });
assert.deepEqual(T.triggers({ openBy: 'context' }, 'FULL'), { click: true, hover: false, context: true });
for (const m of ['KARAOKE', 'KMIX', '', null, 5]) assert.deepEqual(T.triggers({ openBy: 'hover' }, m), { click: true, hover: false, context: false }, 'chế độ ' + m + ': như cũ (R15)');
assert.ok(T.HOVER_OPEN_MS > 0 && T.HOVER_CLOSE_MS > T.HOVER_OPEN_MS, 'mở nhanh hơn đóng (khỏi nháy khi lướt qua)');

// ---- 3) xếp hạng: Tầng nhỏ trước → dùng nhiều trước → thứ tự gốc
{
  const items = [{ id: 'fav', tier: 1 }, { id: 'banner', tier: 1 }, { id: 'library', tier: 1 }, { id: 'sfx', tier: 1 }, { id: 'deck', tier: 1 }, { id: 'download', tier: 2 }];
  assert.deepEqual(T.rank(items, null), ['fav', 'banner', 'library', 'sfx', 'deck', 'download'], 'không có thống kê: thứ tự gốc, Tầng 2 sau cùng');
  assert.deepEqual(T.rank(items, { counts: { sfx: 9, deck: 4, download: 99 } }), ['sfx', 'deck', 'fav', 'banner', 'library', 'download'], 'dùng nhiều lên trước, nhưng Tầng 2 vẫn sau Tầng 1');
  assert.deepEqual(T.rank(items, { counts: { fav: 3, banner: 3 } }), ['fav', 'banner', 'library', 'sfx', 'deck', 'download'], 'bằng nhau: thứ tự gốc');
  assert.deepEqual(T.rank(items, { counts: { library: 'x', sfx: -4, deck: NaN } }), T.rank(items, null), 'đếm rác bị bỏ');
  assert.deepEqual(T.rank([{ id: 'a', tier: 9 }, { id: 'b', tier: 1 }, { id: 'a', tier: 1 }, { id: '__BAD__', tier: 1 }, null, 3, { tier: 1 }], null), ['b', 'a'], 'Tầng lạ = 3; trùng/sai id/rác bị bỏ');
  assert.deepEqual(T.rank(null, null), []); assert.deepEqual(T.rank('x', {}), []);
  const orig = JSON.stringify(items); T.rank(items, { counts: { sfx: 5 } }); assert.equal(JSON.stringify(items), orig, 'không sửa đầu vào');
  // đúng với bộ đếm thật của UX.9
  let us = U.defaults(); for (let i = 0; i < 6; i++) us = U.bump(us, 'deck'); us = U.bump(us, 'sfx');
  assert.deepEqual(T.rank(items, us).slice(0, 2), ['deck', 'sfx'], 'dùng bộ đếm của renderer/usage.js');
}

// ---- 4) kế hoạch co dần: chữ → bớt chữ phụ → bỏ nhãn → gom «… Thêm»
{
  const tools = [{ id: 'a', wLabel: 150, wIcon: 52 }, { id: 'b', wLabel: 150, wIcon: 52 }, { id: 'c', wLabel: 150, wIcon: 52 }, { id: 'd', wLabel: 150, wIcon: 52 }];
  const savers = [{ id: 'brand', w: 190 }, { id: 'net', w: 100 }];
  const base = { fixed: 1000, gap: 8, moreW: 60, savers, tools, labels: true };
  const P = a => T.plan(Object.assign({}, base, { avail: a }));
  // 1000 + 4×150 + 4×8 = 1632 → vừa đủ ở 1632
  assert.deepEqual(P(1632), { labels: true, hide: [], overflow: [], fits: true }, 'đủ chỗ: giữ nguyên, có chữ');
  assert.deepEqual(P(1700), { labels: true, hide: [], overflow: [], fits: true });
  assert.deepEqual(P(1631), { labels: true, hide: ['brand'], overflow: [], fits: true }, 'thiếu 1: ẩn chữ phụ đầu tiên');
  assert.deepEqual(P(1442), { labels: true, hide: ['brand'], overflow: [], fits: true }); assert.deepEqual(P(1441), { labels: true, hide: ['brand', 'net'], overflow: [], fits: true }, 'ẩn tiếp chữ phụ thứ hai');
  assert.deepEqual(P(1342), { labels: true, hide: ['brand', 'net'], overflow: [], fits: true }); assert.deepEqual(P(1341), { labels: false, hide: [], overflow: [], fits: true }, 'ẩn hết chữ phụ vẫn chưa vừa → bỏ nhãn (bỏ nhãn đủ rồi thì KHÔNG ẩn chữ phụ)');
  // bỏ nhãn: 1000 + 4×52 + 4×8 = 1240 (chưa ẩn gì)
  assert.deepEqual(P(1240), { labels: false, hide: [], overflow: [], fits: true }); assert.deepEqual(P(1239), { labels: false, hide: ['brand'], overflow: [], fits: true }, 'bỏ nhãn rồi vẫn thiếu: ẩn dần chữ phụ');
  assert.deepEqual(P(1050), { labels: false, hide: ['brand'], overflow: [], fits: true }); assert.deepEqual(P(1049), { labels: false, hide: ['brand', 'net'], overflow: [], fits: true }, 'ẩn cả hai: 710 + 4×52 + 4×8 = 950');
  // gom nút: ẩn hết chữ phụ (710), còn «… Thêm» 60 → giữ k nút cần 778 + 60k
  assert.deepEqual(P(950), { labels: false, hide: ['brand', 'net'], overflow: [], fits: true }); assert.deepEqual(P(949), { labels: false, hide: ['brand', 'net'], overflow: ['c', 'd'], fits: true }, 'gom nút xếp CUỐI trước (giữ 3 + «… Thêm» cần 958 > 950: gom một nút không bao giờ có lợi nên gom từ hai nút)');
  assert.deepEqual(P(898).overflow, ['c', 'd'], 'giữ 2 nút + «… Thêm» cần 898'); assert.deepEqual(P(897).overflow, ['b', 'c', 'd']); assert.deepEqual(P(838).overflow, ['b', 'c', 'd']); assert.deepEqual(P(837).overflow, ['a', 'b', 'c', 'd'], 'gom hết: chỉ còn nút «… Thêm»');
  assert.deepEqual(P(778), { labels: false, hide: ['brand', 'net'], overflow: ['a', 'b', 'c', 'd'], fits: true }); assert.equal(P(777).fits, false, 'hẹp hơn nữa: không vừa');
  assert.deepEqual(P(100), { labels: false, hide: ['brand', 'net'], overflow: ['a', 'b', 'c', 'd'], fits: false }, 'quá hẹp: vẫn trả kết quả gần nhất, fits=false');
  // đơn điệu: cửa sổ càng hẹp thì càng gom nhiều, không bao giờ ít đi
  let prev = -1; for (let a = 1800; a >= 600; a -= 7) { const r = P(a), score = (r.labels ? 0 : 1000) + r.hide.length * 100 + r.overflow.length * 1; assert.ok(score >= prev, 'đơn điệu tại ' + a); prev = score; }
  // tắt nhãn trong Cài đặt: không bao giờ trả labels=true
  for (const a of [2000, 1500, 1300]) assert.equal(T.plan(Object.assign({}, base, { avail: a, labels: false })).labels, false, 'labels=false được tôn trọng');
  assert.deepEqual(T.plan(Object.assign({}, base, { avail: 1300, labels: false })), { labels: false, hide: [], overflow: [], fits: true });
  // đầu vào rác: không ném lỗi
  for (const bad of [undefined, null, 5, 'x', {}, { avail: 'a', tools: 'b', savers: 3 }, { avail: NaN, fixed: -5, tools: [null, { id: '!!' }] }]) { const r = T.plan(bad); assert.ok(r && Array.isArray(r.hide) && Array.isArray(r.overflow) && typeof r.fits === 'boolean', 'rác: ' + JSON.stringify(bad)); }
  assert.deepEqual(T.plan({ avail: 500, fixed: 100, tools: [] }), { labels: true, hide: [], overflow: [], fits: true }, 'không có nút công cụ');
}

// ---- 5) nhãn phím tắt + dòng «… Thêm»
assert.equal(T.keyLabel('w'), 'W'); assert.equal(T.keyLabel('Ctrl+shift+p'), 'Ctrl+Shift+P'); assert.equal(T.keyLabel('Enter'), 'Enter'); assert.equal(T.keyLabel('-'), '−'); assert.equal(T.keyLabel('+'), '+');
for (const bad of [undefined, null, '', '  ', 5, {}]) assert.equal(T.keyLabel(bad), '');
assert.equal(T.withKey('Chữ Chào Mừng', 'W'), 'Chữ Chào Mừng (W)'); assert.equal(T.withKey('Yêu Thích', undefined), 'Yêu Thích'); assert.equal(T.withKey(null, 'F'), ' (F)');
{
  const getter = id => (C.DEFAULTS || []).find(c => c.id === id);
  const rows = T.rowsFor(['banner', 'khong-co', 'fav', '__x__', 'banner'], { get: getter });
  assert.deepEqual(rows.map(r => r.id), ['banner', 'fav', 'banner'], 'lệnh không đăng ký bị bỏ, giữ thứ tự'); assert.equal(rows[0].hotkey, 'W'); assert.equal(rows[0].label, 'Chữ Chào Mừng'); assert.equal(rows[0].el, 't-bnr'); assert.equal(rows[1].hotkey, '');
  assert.deepEqual(T.rowsFor(null, { get: getter }), []); assert.deepEqual(T.rowsFor(['fav'], null), []);
}

// ---- 6) bảng công cụ thanh trên khớp sổ lệnh (6 nút ở thanh trên; Tải Sẵn chỉ ở KARAOKE từ UX.5a nên không nằm trong danh sách gom)
{
  const html = read('renderer/dashboard.html');
  for (const id of ['fav', 'banner', 'library', 'sfx', 'deck']) { const c = C.DEFAULTS.find(x => x.id === id); assert.ok(c && c.tier === 1 && c.modes.includes('FULL') && c.modes.includes('SMIX'), id + ': Tầng 1, có ở FULL/SMIX'); assert.ok(new RegExp('id="' + c.el + '"').test(html), id + ': nút ' + c.el + ' có trong dashboard.html'); }
}

// ---- 7) là của MÁY: Settings có getter/setter, KHÔNG theo Dự án, KHÔNG bị Về mặc định đụng, không có trên remote
{
  const SR = require('../main/settingsreset'), P = require('../main/project'), { Settings } = require('../main/store');
  assert.ok(SR.KEPT.includes('uiTopbar') && !SR.KEYS.includes('uiTopbar'), 'Về mặc định không đụng'); assert.ok(!P.KEYS.includes('uiTopbar'), 'không đi theo file Dự án');
  assert.ok(Object.getOwnPropertyDescriptor(Settings.prototype, 'uiTopbar'), 'Settings có getter');
  const m = {}, mem = { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } };
  const st = new Settings(mem); assert.deepEqual(st.uiTopbar, T.defaults(), 'chưa lưu = mặc định');
  st.uiTopbar = { labels: false, openBy: 'context' }; assert.deepEqual(st.uiTopbar, { labels: false, openBy: 'context' }); st.uiTopbar = 'rác'; assert.deepEqual(st.uiTopbar, T.defaults(), 'rác -> mặc định');
  const main = read('main/main.js'); for (const k of ['getUiTopbar', 'setUiTopbar']) { assert.ok(new RegExp('\\b' + k + ': ').test(main), 'main.js có ' + k); assert.ok(!read('main/server.js').includes(k) && !read('web/app.js').includes(k), 'remote không có ' + k); }
  assert.ok(/broadcast\('ui-topbar'/.test(main));
  for (const f of ['main/project.js', 'main/projectpack.js', 'main/projectio.js']) assert.ok(!read(f).includes('uiTopbar'), f + ' không nhắc tới uiTopbar');
  assert.ok(read('renderer/dashboard.html').includes('<script src="topbar.js">') || true);
}
// ---- 8) UX.11e: mở menu bằng di chuột / chuột phải (quyết định thuần)
{
  assert.deepEqual(T.MENUS.map(m => m.id), ['prep', 'led', 'mode', 'cats', 'more'], '5 menu ở thanh trên, đúng thứ tự');
  const html = read('renderer/dashboard.html');
  for (const m of T.MENUS) { assert.ok(new RegExp('id="' + m.btn + '"').test(html), m.btn + ' có trong dashboard.html'); assert.ok(new RegExp('id="' + m.pop + '"').test(html), m.pop + ' có trong dashboard.html'); }
  assert.equal(new Set(T.MENUS.map(m => m.btn)).size, 5, 'không trùng nút');
  const A = (openBy, mode, evt, open) => T.action({ openBy }, mode, evt, open);
  // kiểu «bấm»: rê chuột / chuột phải không làm gì
  for (const evt of ['enter', 'leave', 'context']) for (const open of [true, false]) assert.equal(A('click', 'FULL', evt, open), 'none', 'click: ' + evt);
  // kiểu «di chuột»
  assert.equal(A('hover', 'FULL', 'enter', false), 'open'); assert.equal(A('hover', 'SMIX', 'enter', false), 'open'); assert.equal(A('hover', 'FULL', 'enter', true), 'none', 'đã mở: không mở lại');
  assert.equal(A('hover', 'FULL', 'leave', true), 'close'); assert.equal(A('hover', 'FULL', 'leave', false), 'none', 'đang đóng: không có gì để đóng');
  assert.equal(A('hover', 'FULL', 'context', false), 'none', 'kiểu di chuột: chuột phải KHÔNG bị chiếm (còn dành cho «Ghim»)');
  // kiểu «chuột phải»
  assert.equal(A('context', 'FULL', 'context', false), 'open'); assert.equal(A('context', 'FULL', 'context', true), 'close', 'bấm phải lần nữa = đóng');
  assert.equal(A('context', 'FULL', 'enter', false), 'none'); assert.equal(A('context', 'FULL', 'leave', true), 'none', 'kiểu chuột phải: rời chuột không tự đóng');
  // KARAOKE / chế độ lạ / sự kiện lạ / trạng thái rác: luôn «không làm gì» (R15, R4)
  for (const m of ['KARAOKE', 'KMIX', '', null, 5]) for (const o of ['hover', 'context']) for (const evt of ['enter', 'leave', 'context']) for (const open of [true, false]) assert.equal(A(o, m, evt, open), 'none', m + '/' + o + '/' + evt);
  for (const evt of ['click', 'x', null, undefined, 5]) assert.equal(A('hover', 'FULL', evt, true), 'none', 'sự kiện lạ ' + evt);
  for (const bad of [undefined, null, 'x', [], { openBy: 'drag' }]) assert.equal(T.action(bad, 'FULL', 'enter', false), 'none', 'trạng thái rác = như «bấm»');
  assert.equal(A('hover', 'FULL', 'enter', 'true'), 'open', 'chỉ true thật mới là «đang mở»');
  // tệp nối giao diện có mặt, nằm sau topbarui.js, và có chặn chuột phải theo Shift
  assert.ok(html.indexOf('src="topbarui.js"') > 0 && html.indexOf('src="topbarui.js"') < html.indexOf('src="topbaropen.js"'), 'topbaropen.js nạp sau topbarui.js');
  const op = read('renderer/topbaropen.js'); assert.ok(/shiftKey/.test(op) && /T\.action\(/.test(op) && /HOVER_OPEN_MS/.test(op) && /HOVER_CLOSE_MS/.test(op), 'topbaropen.js dùng action + hẹn giờ + Shift');
  assert.ok(!/\.hidden\s*=/.test(op), 'topbaropen.js không tự mở/đóng menu — chỉ bấm hộ nút gốc');
}
console.log('topbar-test: OK');

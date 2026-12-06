'use strict';
// UX.3 (logic thuần) — trạng thái đầu ra (CHƯA XUẤT · ĐANG XUẤT · MÀN CHỜ · BLACKOUT · KARAOKE · TEST · FTB), nhãn ô clip LIVE/PREVIEW/TIẾP, dòng «Tiếp theo»,
// «Tự chạy» báo mục kế (main/autorun.js + autorunctl.js), và dữ liệu lạ không làm hỏng.
const assert = require('assert'), fs = require('fs'), path = require('path');
const O = require('../renderer/outstate.js'), A = require('../main/autorun.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

// 1) outputState: một nguồn «active» (chip U2.4); các trạng thái còn lại chỉ NỐI THÊM
const on = o => O.outputState(Object.assign({ active: true, mode: 'AUTO', screen: 'LIVE', onAir: 'CLIP', ftb: false, liveName: 'Hoa hồng rơi', target: { label: 'Màn 2 · HDMI' } }, o || {}));
let s = O.outputState({ active: false, mode: 'AUTO' });
assert.equal(s.key, 'none'); assert.equal(s.text, 'CHƯA XUẤT'); assert.equal(s.extra, false, 'chip U2.4 đã nói «Chưa xuất» — không nhãn thêm'); assert.equal(s.now, '—');
assert.ok(/TẮT/.test(O.outputState({ active: false, mode: 'OFF' }).tip), 'Output TẮT có lời giải thích');
s = on(); assert.equal(s.key, 'out'); assert.equal(s.text, 'ĐANG XUẤT · MÀN A'); assert.equal(s.extra, false); assert.equal(s.now, 'Hoa hồng rơi'); assert.ok(s.tip.includes('Màn 2'), 'tip nói rõ màn nào');
assert.equal(on({ screen: 'BLACK' }).text, 'BLACKOUT'); assert.equal(on({ screen: 'BLACK' }).extra, true);
assert.equal(on({ screen: 'STANDBY' }).text, 'MÀN CHỜ'); assert.equal(on({ screen: 'TEST' }).key, 'test');
assert.equal(on({ onAir: 'K', liveName: '' }).text, 'KARAOKE'); assert.equal(on({ onAir: 'K' }).now, 'Karaoke');
assert.equal(on({ ftb: true }).key, 'ftb');
// ưu tiên: màn đè chương trình (Blackout > Màn chờ > Test) > FTB > Karaoke > clip
assert.equal(on({ screen: 'BLACK', ftb: true, onAir: 'K' }).key, 'black'); assert.equal(on({ screen: 'STANDBY', ftb: true }).key, 'standby');
assert.equal(on({ screen: 'TEST', onAir: 'K' }).key, 'test'); assert.equal(on({ ftb: true, onAir: 'K' }).key, 'ftb'); assert.equal(on({ onAir: 'K' }).key, 'karaoke');
// chưa xuất thì mọi thứ khác bị che: vẫn «CHƯA XUẤT» dù đang Blackout trong cài đặt
assert.equal(O.outputState({ active: false, screen: 'BLACK', onAir: 'K', ftb: true }).key, 'none');
// giá trị lạ -> an toàn (R4)
for (const bad of [undefined, null, 5, 'x', [], true, { active: 'yes' }, { active: true, screen: 'WAT', onAir: 7, target: 5, liveName: 12 }]) {
  const r = O.outputState(bad); assert.ok(typeof r.key === 'string' && typeof r.text === 'string' && typeof r.tip === 'string' && typeof r.now === 'string', 'không ném lỗi: ' + JSON.stringify(bad));
}
assert.equal(O.outputState({ active: true, screen: 'WAT', onAir: 7 }).key, 'karaoke', 'màn lạ -> LIVE, onAir lạ -> Karaoke');
assert.ok(!/[\u0000-\u001f]/.test(on({ liveName: 'a\u0000b\nc' }).now), 'tên clip bị lọc ký tự điều khiển'); assert.ok(on({ liveName: 'x'.repeat(500) }).now.length <= 60, 'tên dài bị cắt');
// «chỉ nối thêm»: số trạng thái nhãn thêm đúng 5 (MÀN CHỜ, BLACKOUT, KARAOKE, TEST, FTB)
const extras = [on({ screen: 'BLACK' }), on({ screen: 'STANDBY' }), on({ screen: 'TEST' }), on({ ftb: true }), on({ onAir: 'K' })]; assert.ok(extras.every(x => x.extra === true));

// 2) marks: live > prev > next, không trùng; chỉ LIVE khi đang ở CLIP
const same = (a, b) => !!a && !!b && a.id === b.id, c1 = { id: 'kclip1' }, c2 = { id: 'kclip2' }, c3 = { id: 'kclip3' }, c4 = { id: 'kclip4' };
const ctx = { liveClip: c1, prevClip: c2, nextId: 'kclip3', onAir: 'CLIP', same };
assert.deepEqual(O.marks(c1, ctx), { live: true, prev: false, next: false }); assert.deepEqual(O.marks(c2, ctx), { live: false, prev: true, next: false });
assert.deepEqual(O.marks(c3, ctx), { live: false, prev: false, next: true }); assert.deepEqual(O.marks(c4, ctx), { live: false, prev: false, next: false });
assert.deepEqual(O.marks(c1, Object.assign({}, ctx, { onAir: 'K' })), { live: false, prev: false, next: false }, 'đang ở Karaoke thì không clip nào LIVE');
assert.deepEqual(O.marks(c1, Object.assign({}, ctx, { nextId: 'kclip1' })), { live: true, prev: false, next: false }, 'vừa LIVE vừa kế -> chỉ LIVE');
assert.deepEqual(O.marks(c2, Object.assign({}, ctx, { nextId: 'kclip2' })), { live: false, prev: true, next: false }, 'vừa soi trước vừa kế -> chỉ PREVIEW');
const fxSame = (c, m) => !!m && typeof m.id === 'string' && (c.type === 'fx' ? m.id.startsWith('fx:' + c.id + ':') : m.id === c.id);
assert.equal(O.marks({ id: 'kclip9', type: 'fx' }, { nextId: 'fx:kclip9:123', same: fxSame }).next, true, 'nền động: id kế dạng fx:<id>:… vẫn khớp');
assert.equal(O.marks({ id: 'kclip9', type: 'fx' }, { nextId: 'kclip9', same: fxSame }).next, true, '… và id ô lưới trơn cũng khớp');
for (const bad of [null, undefined, 5, 'x']) assert.deepEqual(O.marks(bad, ctx), { live: false, prev: false, next: false });
assert.deepEqual(O.marks(c1, null), { live: false, prev: false, next: false }); assert.deepEqual(O.marks(c1, { nextId: 5 }), { live: false, prev: false, next: false });
assert.deepEqual(O.marks(c1, { nextId: '' }), { live: false, prev: false, next: false }, 'id kế rỗng không tô nhầm');

// 3) next(): Tự chạy dẫn khi đang chạy; nếu không thì lá kế của Kịch Bản; thêm bài kế ở hàng đợi
const names = { kclip3: 'Pháo hoa' }, nm = id => names[id] || '';
let n = O.next({ autorun: { running: true, nextClipId: 'kclip3' }, deck: { status: 'running', nextLabel: 'Chữ chào mừng', nextClipId: 'kclip7' }, queue: [{ title: 'Xin Chào Việt Nam' }], clipName: nm });
assert.equal(n.clipId, 'kclip3', 'Tự chạy đang chạy thì nó dẫn, không phải GO'); assert.equal(n.text, 'Tiếp theo: Tự chạy: Pháo hoa · Bài kế: Xin Chào Việt Nam');
n = O.next({ autorun: { running: false, nextClipId: 'kclip3' }, deck: { status: 'running', nextLabel: 'Chữ chào mừng', nextClipId: 'kclip7' }, queue: [], clipName: nm });
assert.equal(n.clipId, 'kclip7'); assert.equal(n.text, 'Tiếp theo: Lá kế: Chữ chào mừng', 'Tự chạy không chạy thì dùng lá kế Kịch Bản');
n = O.next({ deck: { status: 'ready', nextLabel: 'Mở màn', nextClipId: '' } }); assert.equal(n.clipId, '', 'lá không phải clip thì không tô ô nào'); assert.equal(n.text, 'Tiếp theo: Lá kế: Mở màn');
for (const st of ['end', 'none', 'empty']) assert.equal(O.next({ deck: { status: st, nextLabel: 'X', nextClipId: 'k' } }).text, 'Tiếp theo: —', 'Kịch Bản «' + st + '» không có lá kế');
assert.equal(O.next({ autorun: { running: true, nextClipId: '' } }).text, 'Tiếp theo: Tự chạy: mục cuối', 'Tự chạy ở mục cuối');
assert.equal(O.next({ autorun: { running: true, nextClipId: 'kzzz' }, clipName: nm }).text, 'Tiếp theo: Tự chạy: mục kế', 'tên clip không tra được -> chữ chung');
assert.equal(O.next({ queue: [{ title: 'B' }, { title: 'C' }] }).text, 'Tiếp theo: Bài kế: B', 'chỉ bài ĐẦU hàng đợi');
assert.equal(O.next({}).text, 'Tiếp theo: —'); for (const bad of [null, undefined, 5, 'x', { queue: 5, deck: 5, autorun: 5 }, { queue: [null, 5] }]) assert.equal(O.next(bad).clipId, '');
assert.ok(O.next({ queue: [{ title: 'a'.repeat(300) }] }).parts[0].length <= 'Bài kế: '.length + 60, 'tên bài dài bị cắt');

// 4) Tự chạy báo mục kế (nextClipId) — bỏ qua clip mất file, vòng lặp, trộn ngẫu nhiên
const clips = { kclip1: { id: 'kclip1' }, kclip2: { id: 'kclip2', missing: true }, kclip3: { id: 'kclip3' } }, items = ['kclip1', 'kclip2', 'kclip3'].map(id => ({ clipId: id, sec: 5 }));
const mk = o => A.createRunner(Object.assign({ config: { items, fx: 'cut', loop: false, shuffle: false }, getClip: id => clips[id] || null, take: () => true, setTimer: () => 1, clearTimer: () => {}, seed: 1 }, o || {}));
let r = mk(); assert.equal(r.state().nextClipId, '', 'chưa chạy: không có mục kế'); r.start();
assert.equal(r.state().clipId, 'kclip1'); assert.equal(r.state().nextClipId, 'kclip3', 'bỏ qua mục kclip2 bị mất file');
r.next(); assert.equal(r.state().clipId, 'kclip3'); assert.equal(r.state().nextClipId, '', 'mục cuối, không lặp: không có mục kế');
r.stop(); assert.equal(r.state().nextClipId, '', 'dừng rồi thì rỗng');
r = mk({ config: { items, fx: 'cut', loop: true, shuffle: false } }); r.start(); r.next(); assert.equal(r.state().clipId, 'kclip3'); assert.equal(r.state().nextClipId, 'kclip1', 'lặp: vòng sau bắt đầu lại từ đầu');
r = mk({ config: { items, fx: 'cut', loop: true, shuffle: true } }); r.start(); r.next(); assert.equal(r.state().nextClipId, '', 'trộn + lặp: vòng sau xáo lại nên chưa biết');
r = mk({ config: { items: [{ clipId: 'kclip1', sec: 5 }], fx: 'cut', loop: true, shuffle: false } }); r.start(); assert.equal(r.state().nextClipId, 'kclip1', 'một mục lặp: kế là chính nó');
// ... và autorunctl chuyển sang id clip lưới cho cả bộ bài
const ctl = read('main/autorunctl.js'); assert.ok(/nextClipId: deck \? nextOfCard\(s\.nextClipId\) : s\.nextClipId/.test(ctl), 'view của Tự chạy có nextClipId (bộ bài: đổi lá -> clip lưới)');

// 5) nối giao diện: script nạp trước go.js, phần tử có mặt, KARAOKE không thấy (led-only), chữ ≥ 14 px
const html = read('renderer/dashboard.html'), js = read('renderer/dashboard.js'), css = read('renderer/dashboard.src.css');
assert.ok(html.indexOf('outstate.js') > 0 && html.indexOf('outstate.js') < html.indexOf('go.js'), 'outstate.js nạp trước go.js/dashboard.js');
for (const id of ['stateBar', 'stBadge', 'stNow', 'stNext', 'outState']) assert.ok(html.includes('id="' + id + '"'), 'có #' + id);
assert.ok(/id="stateBar" class="statebar led-only"/.test(html), 'dải trạng thái chỉ FULL/SMIX');
assert.ok(js.includes('window.ytpOut') && js.includes('function outStateDraw') && js.includes('window.__goNextInfo'), 'dashboard.js nối outstate');
const fsOf = sel => { const m = css.match(new RegExp(sel.replace(/[.]/g, '\\.') + '\\{[^}]*font-size:(\\d+)px')); return m ? Number(m[1]) : 0; };
for (const sel of ['.stbadge', '.sttag', '.stcell b', '.ostate']) assert.ok(fsOf(sel) >= 14, sel + ' chữ ≥ 14 px');
assert.ok(fsOf('.ledcell.full .ctag') >= 12, 'nhãn LIVE/PREVIEW/TIẾP nằm trong ô clip nhỏ: ≥ 12 px (đo lại bằng trình duyệt ở test UI)');
const pk = JSON.parse(read('package.json')); assert.ok(pk.scripts.check.includes('outstate-test.js') && pk.scripts['check:ui'].includes('outstate-ui-test.js'), 'đã đưa vào package.json');
console.log('UX.3 trạng thái đầu ra: đạt');

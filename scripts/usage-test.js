'use strict';
// UX.9a — mức dùng lệnh + ghim (logic thuần): chuẩn hoá (R4), đếm, ngưỡng gợi ý, trần số nút ghim, luật ghim (không Tầng 1, không nguy hiểm, không ngữ cảnh),
// xoá thống kê giữ ghim, nhãn gọn; nối vào Settings/KEPT/IPC; là của MÁY (không đi theo Dự án, không bị Về mặc định đụng, không có trên remote).
const assert = require('assert'), fs = require('fs'), path = require('path');
const U = require('../renderer/usage'), C = require('../renderer/commands'), PAL = require('../renderer/palette');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

// sổ lệnh thật (101 lệnh mặc định) + vài lệnh thử
const reg = C.create(); for (const d of C.DEFAULTS) reg.register(Object.assign({}, d, { run() {} }));
const hid = id => PAL.hidden(id);

// 1) mặc định + chuẩn hoá: rác -> an toàn, không ném lỗi
const D = U.defaults(); assert.deepEqual(D, { on: true, pins: [], counts: {}, hinted: [], since: null });
for (const bad of [undefined, null, 5, 'x', [], {}, { pins: 'no' }, { counts: [] }, { counts: 'x', hinted: 7 }, { on: 'yes', since: 12 }]) assert.deepEqual(U.normalize(bad), D, JSON.stringify(bad));
{
  const n = U.normalize({ on: false, pins: ['tpl-edit', 'tpl-edit', 'BAD ID', 3, null, 'download'], counts: { 'tpl-edit': 9.7, x: -3, y: 0, z: 'abc', 'Bad Id': 5, download: 2 }, hinted: ['qr', 'qr', '??'], since: '2026-12-05T01:00:00Z' });
  assert.equal(n.on, false); assert.deepEqual(n.pins, ['tpl-edit', 'download'], 'bỏ trùng + id hỏng'); assert.deepEqual(n.counts, { 'tpl-edit': 9, download: 2 }, 'số lẻ làm tròn xuống, <=0/chữ/id hỏng bị bỏ');
  assert.deepEqual(n.hinted, ['qr']); assert.equal(n.since, '2026-12-05T01:00:00.000Z');
  assert.equal(U.normalize({ since: 'không phải ngày' }).since, null);
  const big = { pins: ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7'] }; assert.equal(U.normalize(big).pins.length, U.PIN_MAX, 'trần số nút ghim');
  assert.equal(U.normalize({ counts: { huge: 1e12 } }).counts.huge, U.COUNT_CAP, 'trần số đếm');
  const many = {}; for (let i = 0; i < U.MAX_KEYS + 50; i++) many['c' + i] = i + 1; const nm = U.normalize({ counts: many });
  assert.equal(Object.keys(nm.counts).length, U.MAX_KEYS); assert.ok(nm.counts['c' + (U.MAX_KEYS + 49)], 'quá trần thì giữ lệnh dùng nhiều nhất');
  assert.deepEqual(U.normalize(U.normalize(n)), U.normalize(n), 'chuẩn hoá lặp lại không đổi');
}

// 2) đếm
{
  let s = D; const t0 = new Date('2026-12-05T08:00:00Z');
  s = U.bump(s, 'tpl-edit', t0); assert.equal(s.counts['tpl-edit'], 1); assert.equal(s.since, t0.toISOString()); s = U.bump(s, 'tpl-edit', new Date('2027-01-01T00:00:00Z'));
  assert.equal(s.counts['tpl-edit'], 2); assert.equal(s.since, t0.toISOString(), 'since chỉ đặt lần đầu');
  assert.deepEqual(U.bump(s, 'Bad Id!'), s, 'id sai dạng: không đổi'); assert.deepEqual(U.bump(s, 42), s);
  assert.ok(!('mutated' in D) && Object.keys(D.counts).length === 0, 'không sửa state cũ');
  const cap = U.bump({ counts: { a1: U.COUNT_CAP } }, 'a1'); assert.equal(cap.counts.a1, U.COUNT_CAP);
}

// 3) luật ghim
assert.equal(U.pinCheck(reg.get('download'), { hidden: hid }), null, 'Tầng 2 bình thường ghim được');
assert.equal(U.pinCheck(reg.get('go'), { hidden: hid }), 'tier1', 'Tầng 1 đã ở ngoài');
for (const id of ['reset-defaults', 'led-close', 'proj-open', 'proj-new', 'tab-del', 'out-fs']) assert.equal(U.pinCheck(reg.get(id), { hidden: hid }), 'danger', id + ' nguy hiểm không được ghim (R13)');
for (const id of ['clip-del', 'clip-rename', 'search-go']) assert.ok(U.pinCheck(reg.get(id), { hidden: hid }), id + ' phụ thuộc ngữ cảnh/nguy hiểm: không ghim');
assert.equal(U.pinCheck(reg.get('clip-loop'), { hidden: hid }), 'context', 'menu chuột phải của clip');
assert.equal(U.pinCheck(reg.get('clip-loop'), {}), null, 'không có hidden() thì chỉ xét luật chung');
assert.equal(U.pinCheck(null), 'unknown'); assert.equal(U.pinCheck({ id: 'x1', tier: 2, modes: ['KARAOKE'] }), 'mode', 'chỉ-KARAOKE không ghim được (ghim chỉ ở FULL/SMIX)');
for (const c of reg.list({ tier: 1 })) assert.equal(U.pinCheck(c, { hidden: hid }), 'tier1');
// không lệnh khẩn cấp / Tầng 1 nào lọt vào danh sách ghim được
const pinnableAll = reg.list().filter(c => !U.pinCheck(c, { hidden: hid })); assert.ok(pinnableAll.length > 10 && pinnableAll.every(c => c.tier >= 2 && !c.danger && !c.confirm && !['blackout', 'standby'].includes(c.id)));

{
  let r = U.pin(D, 'tpl-edit', reg, { hidden: hid }); assert.ok(r.ok); assert.deepEqual(r.state.pins, ['tpl-edit']);
  assert.equal(U.pin(r.state, 'tpl-edit', reg, { hidden: hid }).reason, 'already'); assert.equal(U.pin(D, 'khong-co', reg).reason, 'unknown'); assert.equal(U.pin(D, 'go', reg).reason, 'tier1'); assert.equal(U.pin(D, 'led-close', reg).reason, 'danger');
  let s = D; const ids = ['tpl-edit', 'download', 'prep-check', 'record', 'live']; for (const id of ids) { r = U.pin(s, id, reg, { hidden: hid }); assert.ok(r.ok, id); s = r.state; }
  assert.deepEqual(s.pins, ids, 'giữ thứ tự ghim'); assert.equal(U.pin(s, 'qr', reg, { hidden: hid }).reason, 'full', 'đủ ' + U.PIN_MAX + ' nút thì từ chối');
  assert.deepEqual(U.unpin(s, 'download').pins, ['tpl-edit', 'prep-check', 'record', 'live']); assert.deepEqual(U.unpin(s, 'khong-co').pins, ids, 'bỏ ghim lệnh chưa ghim: không đổi');
  const t = U.togglePin(D, 'download', reg, { hidden: hid }); assert.ok(t.ok && t.state.pins[0] === 'download'); const t2 = U.togglePin(t.state, 'download', reg); assert.ok(t2.ok && t2.unpinned && t2.state.pins.length === 0);
  assert.equal(U.togglePin(D, 'go', reg).ok, false);
  // ghim ra: chỉ lệnh hợp chế độ, theo thứ tự ghim; lệnh đã bị gỡ khỏi sổ thì bỏ qua; KARAOKE luôn rỗng (R15)
  const st = { pins: ['record', 'prep-test', 'qr', 'ma-da-xoa'] };
  assert.deepEqual(U.pinned(st, reg, 'FULL').map(c => c.id), ['record', 'prep-test', 'qr']); assert.deepEqual(U.pinned(st, reg, 'SMIX').map(c => c.id), ['qr'], 'record/prep-test chỉ có ở FULL');
  assert.deepEqual(U.pinned(st, reg, 'KARAOKE'), []); assert.deepEqual(U.pinned(st, reg, 'KMIX'), []); assert.deepEqual(U.pinned(st, null, 'FULL'), []);
}

// 4) gợi ý theo mức dùng
{
  const o = { mode: 'FULL', hidden: hid };
  let s = D; for (let i = 0; i < U.THRESHOLD - 1; i++) s = U.bump(s, 'tpl-edit'); assert.equal(U.suggest(s, reg, o), null, 'chưa đủ ngưỡng');
  s = U.bump(s, 'tpl-edit'); let g = U.suggest(s, reg, o); assert.ok(g && g.cmd.id === 'tpl-edit' && g.count === U.THRESHOLD);
  assert.equal(U.hintText(g.cmd, g.count), 'Bạn dùng «Soạn mẫu Template» 8 lần — ghim ra ngoài?');
  // nhiều ứng viên: lấy cái dùng nhiều nhất
  let s2 = s; for (let i = 0; i < 12; i++) s2 = U.bump(s2, 'download'); g = U.suggest(s2, reg, o); assert.equal(g.cmd.id, 'download');
  // Tầng 1 / nguy hiểm / ngữ cảnh không bao giờ được gợi ý dù dùng nhiều
  let s3 = D; for (let i = 0; i < 30; i++) for (const id of ['go', 'blackout', 'led-close', 'reset-defaults', 'clip-loop', 'proj-open']) s3 = U.bump(s3, id); assert.equal(U.suggest(s3, reg, o), null);
  // đã ghim / đã gợi ý rồi → không gợi ý lại; gợi ý một lần
  assert.equal(U.suggest(U.pin(s, 'tpl-edit', reg, o).state, reg, o), null, 'đã ghim');
  const d = U.dismiss(s, 'tpl-edit'); assert.deepEqual(d.hinted, ['tpl-edit']); assert.equal(U.suggest(d, reg, o), null, 'đã gợi ý một lần'); assert.deepEqual(U.dismiss(d, 'tpl-edit').hinted, ['tpl-edit'], 'không thêm trùng'); assert.deepEqual(U.dismiss(s, 'Bad Id').hinted, []);
  // tắt gợi ý / KARAOKE / chế độ lạ / hết chỗ ghim
  assert.equal(U.suggest(U.setOn(s, false), reg, o), null, 'tắt gợi ý'); assert.equal(U.suggest(s, reg, { mode: 'KARAOKE', hidden: hid }), null, 'KARAOKE không gợi ý (R15)'); assert.equal(U.suggest(s, reg, { mode: 'KMIX' }), null);
  assert.equal(U.suggest(s, reg, { mode: 'SMIX', hidden: hid }), null, 'Soạn mẫu chỉ có ở FULL nên SMIX không gợi ý'); assert.equal(U.suggest(s, null, o), null);
  let full = s; for (const id of ['download', 'prep-check', 'record', 'live', 'qr']) full = U.pin(full, id, reg, o).state; assert.equal(U.suggest(full, reg, o), null, 'hết chỗ ghim thì thôi gợi ý');
  assert.equal(U.suggest(s, reg, { mode: 'FULL', hidden: hid, threshold: 5 }).count, 8); assert.equal(U.suggest(U.bump(D, 'tpl-edit'), reg, { mode: 'FULL', hidden: hid, threshold: 1 }).cmd.id, 'tpl-edit', 'đổi ngưỡng');
}

// 5) xoá thống kê: bỏ đếm + «đã gợi ý» + since, GIỮ ghim và công tắc
{
  let s = U.pin(D, 'download', reg, { hidden: hid }).state; for (let i = 0; i < 9; i++) s = U.bump(s, 'tpl-edit'); s = U.dismiss(s, 'tpl-edit'); s = U.setOn(s, false);
  const c = U.clearStats(s); assert.deepEqual(c.counts, {}); assert.deepEqual(c.hinted, []); assert.equal(c.since, null); assert.deepEqual(c.pins, ['download'], 'giữ ghim'); assert.equal(c.on, false, 'giữ công tắc');
  assert.equal(U.setOn(D, 'x').on, true, 'giá trị lạ không đổi công tắc');
  const t = U.top(U.bump(U.bump(U.bump(D, 'download'), 'tpl-edit'), 'tpl-edit'), reg, 5); assert.deepEqual(t.map(r => [r.cmd.id, r.count]), [['tpl-edit', 2], ['download', 1]]); assert.deepEqual(U.top({ counts: { 'ma-da-xoa': 9 } }, reg, 5), []);
}

// 6) nhãn gọn cho nút ghim
assert.equal(U.shortLabel('Soạn mẫu Template…'), 'Soạn mẫu Template'); assert.equal(U.shortLabel('Test pattern ▸'), 'Test pattern'); assert.equal(U.shortLabel('CHUẨN BỊ ▾ (mở ngăn việc làm trước giờ diễn)'), 'CHUẨN BỊ');
assert.equal(U.shortLabel('Long View (L)'), 'Long View'); assert.equal(U.shortLabel('Tải Sẵn Về Máy'), 'Tải Sẵn Về Máy'); assert.equal(U.shortLabel('(chỉ ngoặc)'), '(chỉ ngoặc)', 'nhãn chỉ có ngoặc: giữ nguyên'); assert.equal(U.shortLabel(null), '');
assert.ok(U.shortLabel('Một cái nhãn rất rất rất rất dài để thử cắt').length <= U.MAX_LABEL);
for (const c of pinnableAll) assert.ok(U.shortLabel(c.label).length > 0 && U.shortLabel(c.label).length <= U.MAX_LABEL, 'nhãn gọn cho ' + c.id);

// 7) là của MÁY: có getter/setter ở Settings, KHÔNG đi theo Dự án, KHÔNG bị Về mặc định đụng, không có trên remote
{
  const SR = require('../main/settingsreset'), P = require('../main/project'), { Settings } = require('../main/store');
  assert.ok(SR.KEPT.includes('uiUsage') && !SR.KEYS.includes('uiUsage'), 'Về mặc định không đụng'); assert.ok(!P.KEYS.includes('uiUsage'), 'không đi theo file Dự án');
  assert.ok(Object.getOwnPropertyDescriptor(Settings.prototype, 'uiUsage'), 'Settings có getter');
  const m = {}, mem = { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } };
  const st = new Settings(mem); assert.deepEqual(st.uiUsage, D, 'chưa lưu = mặc định');
  st.uiUsage = { pins: ['tpl-edit'], counts: { 'tpl-edit': 3 } }; assert.deepEqual(st.uiUsage.pins, ['tpl-edit']); assert.equal(st.uiUsage.counts['tpl-edit'], 3);
  st.uiUsage = 'rác'; assert.deepEqual(st.uiUsage, D, 'rác -> mặc định');
  const main = read('main/main.js'); for (const k of ['getUiUsage', 'setUiUsage', 'clearUiUsage', 'setUiUsageOn']) { assert.ok(new RegExp('\\b' + k + ': ').test(main), 'main.js có ' + k); assert.ok(!read('main/server.js').includes(k), 'remote không có ' + k); }
  assert.ok(/broadcast\('ui-usage'/.test(main));
  for (const f of ['main/project.js', 'main/projectpack.js', 'main/projectio.js']) assert.ok(!read(f).includes('uiUsage'), f + ' không nhắc tới uiUsage');
}
// 8) UX.9b — mục menu chuột phải (menuFor): đúng lệnh, đúng chế độ, đủ chỗ / hết chỗ, đã ghim -> Bỏ ghim
{
  const o = { hidden: hid }, M = (s, id, mode) => U.menuFor(s, reg.get(id), reg, mode || 'FULL', o);
  assert.deepEqual(M(D, 'tpl-edit'), { action: 'pin', label: 'Ghim ra ngoài «Soạn mẫu Template»' });
  const pinned1 = U.pin(D, 'tpl-edit', reg, o).state; assert.deepEqual(M(pinned1, 'tpl-edit'), { action: 'unpin', label: 'Bỏ ghim «Soạn mẫu Template»' });
  assert.equal(M(D, 'tpl-edit', 'KARAOKE'), null, 'KARAOKE: không có menu ghim (R15)'); assert.equal(M(D, 'tpl-edit', 'KMIX'), null);
  assert.equal(M(D, 'record', 'SMIX'), null, 'lệnh chỉ có ở FULL: SMIX không hiện');
  for (const id of ['go', 'blackout', 'standby', 'cut', 'led-close', 'reset-defaults', 'proj-open', 'tab-del', 'clip-loop', 'clip-del']) assert.equal(M(D, id), null, id + ': không hiện mục ghim');
  assert.equal(U.menuFor(D, null, reg, 'FULL', o), null); assert.equal(U.menuFor(D, undefined, reg, 'FULL'), null);
  let full = D; for (const id of ['tpl-edit', 'download', 'prep-check', 'record', 'live']) full = U.pin(full, id, reg, o).state;
  const m5 = M(full, 'qr'); assert.equal(m5.action, 'pin'); assert.equal(m5.disabled, true); assert.ok(/đủ 5 nút/.test(m5.why), 'hết chỗ: mục mờ + lý do');
  assert.equal(M(full, 'download').action, 'unpin', 'đã ghim vẫn Bỏ ghim được khi đầy chỗ'); assert.equal(M(full, 'download').disabled, undefined);
  assert.equal(U.menuFor(pinned1, Object.assign({}, reg.get('tpl-edit'), { modes: ['KARAOKE'] }), reg, 'FULL', o), null, 'lệnh không hợp chế độ');
}

// 9) UX.9b — nối vào giao diện: hàng #pinBar (led-only, ẩn mặc định), usage.js nạp trước dashboard.js, đếm qua reg.onRun + click nút gốc, menu chuột phải dùng khung có sẵn, KARAOKE không đếm/không menu
{
  const html = read('renderer/dashboard.html'), js = read('renderer/dashboard.js'), css = read('renderer/dashboard.src.css'), outCss = read('renderer/dashboard.css');
  assert.ok(/<section id="pinBar" class="pinbar led-only"[^>]*\bhidden\b/.test(html), '#pinBar: led-only + hidden'); assert.ok(/id="pinList"/.test(html));
  assert.ok(html.indexOf('src="usage.js"') > html.indexOf('src="commands.js"') && html.indexOf('src="usage.js"') < html.indexOf('src="dashboard.js"'), 'usage.js nạp sau commands.js, trước dashboard.js');
  assert.deepEqual([...html.matchAll(/<button[^>]*\bid="(pin[A-Za-z]*)"/g)].map(m => m[1]), ['pinHintOk', 'pinHintLater', 'pinHintOff'], 'chỉ 3 nút của thanh gợi ý 9c có id pin* (đã vào bảng kiểm kê, tầng phụ)');
  for (const k of ['ytpUsage', 'reg.onRun', "bridge.call('setUiUsage'", "bridge.call('getUiUsage'", "bridge.on('ui-usage'", "addEventListener('contextmenu'", 'U.menuFor', 'ytpLiveSetPinned', 'inKar()']) assert.ok(js.includes(k), 'dashboard.js có ' + k);
  assert.ok(/function openCardMenu\(h, ev, anchor, spec\)/.test(js), 'dùng lại khung menu chuột phải (không viết menu thứ hai)');
  for (const s of ['.pinbar{', '.pinbar[hidden]{display:none}', '.pinbtn{', 'body.m-live .pinbtn']) { assert.ok(css.includes(s), 'CSS nguồn có ' + s); }
  assert.ok(/\.pinbar\{/.test(outCss) && /\.pinbtn\{/.test(outCss), 'dashboard.css đã sinh lại (px2rem)');
  const fs14 = /\.pinbtn\{[^}]*font-size:(\d+)px/.exec(css); assert.ok(fs14 && +fs14[1] >= 14, 'chữ nút ghim >= 14px'); const h40 = /\.pinbtn\{[^}]*height:(\d+)px/.exec(css); assert.ok(h40 && +h40[1] >= 40, 'nút ghim cao >= 40px');
  for (const f of fs.readdirSync(path.join(__dirname, '..', 'web')).filter(f => /\.(html|js)$/.test(f))) assert.ok(!/uiUsage|ytpUsage|setUiUsage/.test(read('web/' + f)), 'web/' + f + ' không nhắc tới mức dùng (không có đường từ remote/điện thoại)');
}
console.log('usage-test: OK (' + pinnableAll.length + ' lệnh ghim được trên ' + reg.size() + ')');

// 10) UX.9c-1 — gợi ý ghim một lần: thanh #pinHintBar (led-only, ẩn mặc định, ẩn khi ĐANG DIỄN), dùng đúng usage.suggest/dismiss/hintText, không tự ghim, không thêm lệnh vào sổ
{
  const html = read('renderer/dashboard.html'), js = read('renderer/dashboard.js'), css = read('renderer/dashboard.src.css'), outCss = read('renderer/dashboard.css');
  assert.ok(/<section id="pinHintBar" class="pinhint led-only"[^>]*\bhidden\b/.test(html), '#pinHintBar: led-only + hidden');
  assert.ok(html.indexOf('id="pinHintBar"') > html.indexOf('id="pinBar"') && html.indexOf('id="pinHintBar"') < html.indexOf('id="goBar"'), 'thanh gợi ý nằm giữa hàng ĐÃ GHIM và hàng GO');
  for (const k of ['U.suggest(st, reg', 'U.dismiss(st, hintId)', 'U.hintText(', 'U.setOn(st, false)', 'function drawHint()', 'bumpFns.push(drawHint)']) assert.ok(js.includes(k), 'dashboard.js có ' + k);
  assert.ok(js.indexOf('U.dismiss(st, hintId)') < js.indexOf('hbar.hidden = false;') + 200 && /hbar\.hidden = false;\s*\n\s*st = U\.dismiss/.test(js), '«đã gợi ý» ghi ngay lúc hiện thanh (mỗi lệnh đúng một lần)');
  assert.ok(/if \(inKar\(\) \|\| live\)/.test(js), 'KARAOKE và ĐANG DIỄN: không hiện');
  assert.ok(!/hint\.ok = .*U\.pin\(/.test(js) && js.includes('if (c) toggle(c)'), 'chỉ ghim khi người dùng bấm «Ghim ra ngoài» (đi qua cùng hàm ghim của chuột phải)');
  for (const s of ['.pinhint{', '.pinhint[hidden]{display:none}', 'body.m-live .pinhint{display:none}']) assert.ok(css.includes(s), 'CSS nguồn có ' + s);
  assert.ok(/\.pinhint\{/.test(outCss), 'dashboard.css đã sinh lại (px2rem)');
  assert.ok(read('package.json').includes('pin-hint-ui-test.js'), 'đã đưa pin-hint-ui-test vào check:ui');
}

'use strict';
// UX.7 — «Kiểm trước giờ G»: logic thuần (renderer/preflight.js) + phần gom dữ kiện ở main (preflightFacts, chạy trong vm với đồ giả) + kiểm nối dây.
// Chạy: node scripts/preflight-test.js
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const P = require('../renderer/preflight.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const GB = 1073741824;

const GOOD = () => ({
  output: { external: 1, active: false, canvasMode: 'auto', displayW: 1920, displayH: 1080, crop: false },
  missing: { clips: 0, cards: 0 }, net: { online: true, remoteYt: 0 }, ffmpeg: { needed: false },
  disk: { freeBytes: 120 * GB }, battery: { present: true, charging: true, level: 0.9 }, volume: { level: 70, locked: false },
  wedding: { used: true, chuRe: 'Minh', coDau: 'Lan' }
});
const by = (r, id) => r.items.find(i => i.id === id);
const lv = (f, id) => by(P.evaluate(f), id).level;
const mut = fn => { const f = GOOD(); fn(f); return f; };

// ---------- tất cả ổn
let r = P.evaluate(GOOD());
assert.deepEqual(r.items.map(i => i.id), ['output', 'size', 'files', 'net', 'ffmpeg', 'disk', 'power', 'volume', 'wedding'], 'đủ 9 mục, đúng thứ tự');
assert.equal(r.worst, 'ok'); assert.equal(r.counts.bad + r.counts.warn, 0); assert.match(r.headline, /Mọi thứ ổn/);
assert.equal(r.counts.skip, 1, 'ffmpeg không dùng = xám'); assert.equal(by(r, 'ffmpeg').level, 'skip');
for (const i of r.items) { assert.ok(['ok', 'warn', 'bad', 'skip'].includes(i.level)); assert.ok(i.title.length > 0); assert.ok(i.fix === null || (i.fix.id && i.fix.label)); }

// ---------- màn Output
assert.equal(lv(mut(f => { f.output.external = 0; }), 'output'), 'bad', 'không có màn thứ hai = đỏ');
assert.match(by(P.evaluate(mut(f => { f.output.external = 0; })), 'output').detail, /Win\+P/);
assert.equal(by(P.evaluate(mut(f => { f.output.external = 0; })), 'output').fix.id, 'out-refresh');
assert.equal(lv(mut(f => { f.output.external = 0; f.output.active = true; }), 'output'), 'ok', 'đang xuất ra màn = ổn (kể cả chỉ có một màn, chế độ thử toàn màn hình)');
assert.equal(lv(mut(f => { f.output = null; }), 'output'), 'warn', 'không đọc được màn hình = vàng');
assert.equal(lv(mut(f => { f.output.external = null; }), 'output'), 'warn');

// ---------- kích thước ra
assert.equal(lv(GOOD(), 'size'), 'ok');
assert.equal(lv(mut(f => { f.output.canvasMode = 'custom'; f.output.canvasW = 3840; f.output.canvasH = 2160; f.output.crop = true; }), 'size'), 'warn', 'canvas lớn hơn màn = vàng');
assert.equal(by(P.evaluate(mut(f => { f.output.canvasMode = 'custom'; f.output.canvasW = 3840; f.output.canvasH = 2160; f.output.crop = true; })), 'size').fix.id, 'settings-size');
assert.equal(lv(mut(f => { f.output.canvasMode = 'custom'; f.output.canvasW = 100; f.output.canvasH = 50; }), 'size'), 'warn', 'canvas bé xíu = vàng');
assert.equal(lv(mut(f => { f.output.canvasMode = 'custom'; f.output.canvasW = 1920; f.output.canvasH = 1080; }), 'size'), 'ok');
assert.equal(lv(mut(f => { f.output = null; }), 'size'), 'skip');

// ---------- file thiếu
assert.equal(lv(mut(f => { f.missing.clips = 2; }), 'files'), 'bad');
assert.equal(by(P.evaluate(mut(f => { f.missing.clips = 2; f.missing.cards = 1; })), 'files').title, '3 mục đang thiếu file');
assert.equal(by(P.evaluate(mut(f => { f.missing.clips = 2; })), 'files').fix.id, 'open-clips');
assert.equal(by(P.evaluate(mut(f => { f.missing.cards = 1; })), 'files').fix, null, 'chỉ lá bài thiếu: không có nút sửa giả');

// ---------- mạng
assert.equal(lv(mut(f => { f.net.remoteYt = 0; f.net.online = false; }), 'net'), 'ok', 'mất mạng mà không bài nào cần mạng = ổn');
assert.equal(lv(mut(f => { f.net.remoteYt = 3; f.net.online = true; }), 'net'), 'warn');
assert.equal(lv(mut(f => { f.net.remoteYt = 3; f.net.online = false; }), 'net'), 'bad');
assert.equal(lv(mut(f => { f.net.remoteYt = 3; f.net.online = null; }), 'net'), 'warn');
assert.equal(by(P.evaluate(mut(f => { f.net.remoteYt = 3; })), 'net').fix.id, 'download');

// ---------- ffmpeg
assert.equal(lv(mut(f => { f.ffmpeg = { needed: true, found: true }; }), 'ffmpeg'), 'ok');
assert.equal(lv(mut(f => { f.ffmpeg = { needed: true, found: false, why: 'none' }; }), 'ffmpeg'), 'bad');
assert.match(by(P.evaluate(mut(f => { f.ffmpeg = { needed: true, found: false, why: 'run' }; })), 'ffmpeg').title, /không chạy được/);
assert.match(by(P.evaluate(mut(f => { f.ffmpeg = { needed: true, found: false, why: 'noh264' }; })), 'ffmpeg').title, /H\.264/);
assert.match(by(P.evaluate(mut(f => { f.ffmpeg = { needed: true, found: false, why: 'noaac' }; })), 'ffmpeg').title, /AAC/);
assert.equal(lv(mut(f => { f.ffmpeg = { needed: true, found: null }; }), 'ffmpeg'), 'warn');
assert.equal(by(P.evaluate(mut(f => { f.ffmpeg = { needed: true, found: false }; })), 'ffmpeg').fix.id, 'live');

// ---------- ổ đĩa
assert.equal(lv(mut(f => { f.disk.freeBytes = 50 * GB; }), 'disk'), 'ok');
assert.equal(lv(mut(f => { f.disk.freeBytes = 5 * GB; }), 'disk'), 'warn');
assert.equal(lv(mut(f => { f.disk.freeBytes = 1 * GB; }), 'disk'), 'bad');
assert.equal(lv(mut(f => { f.disk.freeBytes = null; }), 'disk'), 'skip');
assert.equal(lv(mut(f => { f.disk.freeBytes = -5; }), 'disk'), 'skip', 'số âm = không tin');
assert.match(by(P.evaluate(mut(f => { f.disk.freeBytes = 1.5 * GB; })), 'disk').title, /1,50 GB/, 'dấu phẩy thập phân kiểu Việt');

// ---------- pin
assert.equal(lv(mut(f => { f.battery = null; }), 'power'), 'skip');
assert.equal(lv(GOOD(), 'power'), 'ok');
assert.equal(lv(mut(f => { f.battery = { present: true, charging: false, level: 0.6 }; }), 'power'), 'warn', 'chạy pin = vàng');
assert.equal(lv(mut(f => { f.battery = { present: true, charging: false, level: 0.1 }; }), 'power'), 'bad', 'pin yếu chưa sạc = đỏ');
assert.equal(lv(mut(f => { f.battery = { present: true, charging: true, level: 0.1 }; }), 'power'), 'ok', 'đang sạc thì pin thấp vẫn ổn');
assert.match(by(P.evaluate(mut(f => { f.battery = { present: true, charging: false, level: 0.18 }; })), 'power').title, /18%/);

// ---------- âm lượng
assert.equal(lv(mut(f => { f.volume.level = 0; }), 'volume'), 'warn');
assert.equal(by(P.evaluate(mut(f => { f.volume.level = 0; })), 'volume').fix.id, 'volume-up');
assert.equal(by(P.evaluate(mut(f => { f.volume.level = 0; })), 'volume').fix.label, 'Đặt ' + P.VOL_FIX + '%');
assert.equal(by(P.evaluate(mut(f => { f.volume.level = 0; f.volume.locked = true; })), 'volume').fix, null, 'Master đang khoá: không hứa sửa được');
assert.equal(lv(mut(f => { f.volume.level = null; }), 'volume'), 'skip');
assert.equal(lv(mut(f => { f.volume.level = 1; }), 'volume'), 'ok');

// ---------- tên cô dâu chú rể
assert.equal(lv(mut(f => { f.wedding.coDau = ''; }), 'wedding'), 'warn');
assert.match(by(P.evaluate(mut(f => { f.wedding.coDau = ''; f.wedding.chuRe = ''; })), 'wedding').title, /chú rể và tên cô dâu/);
assert.equal(by(P.evaluate(mut(f => { f.wedding.coDau = '  '; })), 'wedding').fix.id, 'event-info', 'toàn dấu cách = trống');
assert.equal(lv(mut(f => { f.wedding.used = false; f.wedding.coDau = ''; }), 'wedding'), 'skip', 'không dùng mẫu cưới = không nhắc');
assert.match(by(P.evaluate(GOOD()), 'wedding').title, /Minh & Lan/);

// ---------- tổng hợp: đỏ thắng vàng; câu tóm tắt đúng
r = P.evaluate(mut(f => { f.missing.clips = 1; f.volume.level = 0; f.battery = { present: true, charging: false, level: 0.5 }; }));
assert.equal(r.worst, 'bad'); assert.equal(r.counts.bad, 1); assert.equal(r.counts.warn, 2); assert.equal(r.headline, 'Có 1 mục đỏ, 2 mục vàng — xem và sửa trước khi diễn.');
assert.equal(P.evaluate(mut(f => { f.volume.level = 0; })).worst, 'warn');
assert.equal(P.headline({ bad: 0, warn: 3 }), 'Có 3 mục vàng — xem và sửa trước khi diễn.');
assert.equal(P.headline(null), 'Mọi thứ ổn — sẵn sàng diễn.');

// ---------- R4: dữ liệu lạ không ném lỗi, ra «không biết»
for (const bad of [undefined, null, 0, 'x', [], [1], { output: 'x', missing: 5, net: [], ffmpeg: null, disk: 'a', battery: 7, volume: [], wedding: 3 },
  { output: { external: NaN, canvasW: -5, displayW: 'a' }, missing: { clips: -1, cards: 'x' }, disk: { freeBytes: NaN }, volume: { level: 'loud' }, battery: { present: true, level: 9 }, wedding: { used: true, chuRe: 5, coDau: {} } }]) {
  const e = P.evaluate(bad);
  assert.equal(e.items.length, 9, 'luôn đủ 9 mục'); assert.ok(['ok', 'warn', 'bad'].includes(e.worst));
}
assert.equal(P.normFacts({ battery: { present: true, level: 9 } }).battery.level, 1, 'mức pin ép về 0..1');
assert.equal(P.normFacts({ volume: { level: 250 } }).volume.level, 100); assert.equal(P.normFacts({ missing: { clips: -4 } }).missing.clips, 0);
assert.equal(P.normFacts({ wedding: { used: true, chuRe: 'A\u0000\nB' } }).wedding.chuRe, 'A  B', 'ký tự điều khiển bị thay');
assert.equal(P.evaluate(undefined).items.find(i => i.id === 'output').level, 'warn', 'không có dữ kiện màn hình = vàng, không phải xanh giả');

// ---------- tự chạy mỗi ngày một lần
assert.equal(P.dayKey(new Date(2026, 11, 5, 23, 59)), '2026-12-05'); assert.equal(P.dayKey(new Date(2026, 0, 9)), '2026-01-09');
assert.match(P.dayKey(undefined), /^\d{4}-\d{2}-\d{2}$/); assert.match(P.dayKey(new Date('x')), /^\d{4}-\d{2}-\d{2}$/);
assert.equal(P.autoDue({ enabled: true, lastDay: '' }, '2026-12-05'), true, 'chưa kiểm hôm nay');
assert.equal(P.autoDue({ enabled: true, lastDay: '2026-12-05' }, '2026-12-05'), false, 'đã kiểm hôm nay');
assert.equal(P.autoDue({ enabled: true, lastDay: '2026-12-04' }, '2026-12-05'), true, 'qua ngày mới');
assert.equal(P.autoDue({ enabled: false, lastDay: '' }, '2026-12-05'), false, 'đã tắt');
assert.equal(P.autoDue(null, '2026-12-05'), true); assert.equal(P.autoDue({}, 'bậy'), true, 'ngày lạ: dùng hôm nay');

// ---------- mọi nút «Sửa» có hành động tương ứng ở dashboard.js
const dash = read('renderer/dashboard.js'), fixKeys = [...dash.matchAll(/^\s{2}'([a-z-]+)': \(\) =>/gm)].map(m => m[1]);
const used = new Set(); const probe = [mut(f => { f.output.external = 0; f.output.canvasMode = 'custom'; f.output.canvasW = 3840; f.output.canvasH = 2160; f.output.crop = true; f.missing.clips = 1; f.net.remoteYt = 1; f.net.online = false;
  f.ffmpeg = { needed: true, found: false, why: 'none' }; f.disk.freeBytes = 1 * GB; f.volume.level = 0; f.wedding.coDau = ''; })];
for (const e of probe) for (const i of P.evaluate(e).items) if (i.fix) used.add(i.fix.id);
assert.ok(used.size >= 8, 'ca xấu nhất phải gọi hết các nút Sửa: ' + [...used]);
for (const id of used) assert.ok(fixKeys.includes(id), 'dashboard.js thiếu hành động cho nút Sửa «' + id + '»');

// ---------- preflightFacts ở main: chạy hàm thật trong vm với đồ giả
const mainSrc = read('main/main.js'), a = mainSrc.indexOf('async function preflightFacts()'), b = mainSrc.indexOf('\n}\n', a) + 3;   // hết hàm = dòng «}» đầu tiên ở đầu dòng
assert.ok(a > 0 && b > a, 'tìm thấy preflightFacts');
function runFacts(over) {
  const world = Object.assign({
    tv: { info: () => ({ displays: [{ id: 1, host: true }, { id: 2, host: false }], active: false, target: { pw: 1920, ph: 1080 } }) },
    ledOutputInfo: () => ({ effective: { canvas: { mode: 'custom', w: 1280, h: 384 } }, display: { w: 1920, h: 1080 }, crop: null }),
    clips: { list: () => ({ tabs: [{ slots: [{ type: 'local', missing: true, file: 'a.mp4' }, { type: 'tpl', tplId: 't1' }] }] }) },
    decks: { list: () => [{ cards: [{ type: 'yt', videoId: 'AAAAAAAAAAA' }, { type: 'yt', videoId: 'BBBBBBBBBBB' }, { type: 'local', missing: true }] }] },
    projectio: { countMissing: (c, d) => require('../main/projectio.js').countMissing(c, d) },
    ctl: { current: { videoId: 'CCCCCCCCCCC' }, queue: [{ videoId: 'AAAAAAAAAAA' }, { local: true }, { videoId: 'DDDDDDDDDDD', local: false }] },
    dl: { library: { missing: ids => ids.filter(i => i !== 'BBBBBBBBBBB') } },
    liveConf: { get: () => ({ hasKey: true, keyEnc: 'SECRET-SHOULD-NOT-LEAK' }) }, liveCmd: { check: async () => ({ ok: false, why: 'noh264', path: 'C:\\ff\\ffmpeg.exe' }) },
    recConf: { get: () => ({ dir: path.join(__dirname, 'khong-co-thu-muc', 'con') }) },
    templates: { getEvent: () => ({ event: { chuRe: 'Minh', coDau: '' } }) }, fs, path
  }, over);
  const ctx = vm.createContext(world);
  return vm.runInContext('(' + mainSrc.slice(a, b).trim().replace(/^async function preflightFacts/, 'async function') + ')()', ctx);
}
(async () => {
  const f = await runFacts({});
  assert.equal(f.output.external, 1, 'đếm màn ngoài (bỏ màn điều khiển)'); assert.equal(f.output.canvasMode, 'custom'); assert.equal(f.output.canvasW, 1280); assert.equal(f.output.displayW, 1920); assert.equal(f.output.crop, false);
  assert.deepEqual({ ...f.missing }, { clips: 1, cards: 1, total: 2 }, 'đếm file thiếu bằng projectio.countMissing');
  assert.equal(f.net.remoteYt, 3, 'bài YouTube chưa tải: A (trùng hàng đợi + Kịch Bản tính 1), C, D; B đã tải; bài trong máy không tính');
  assert.equal(f.ffmpeg.needed, true); assert.equal(f.ffmpeg.found, false); assert.equal(f.ffmpeg.why, 'noh264');
  assert.ok(f.disk && f.disk.freeBytes > 0, 'thư mục Ghi chưa tạo: lấy ổ của thư mục cha còn tồn tại');
  assert.deepEqual({ ...f.wedding }, { used: true, chuRe: 'Minh', coDau: '' });
  assert.ok(!JSON.stringify(f).includes('SECRET'), 'không để lọt khoá luồng'); assert.ok(!JSON.stringify(f).includes('ffmpeg.exe'), 'không đưa đường dẫn ffmpeg ra');
  const full = P.evaluate(Object.assign({}, f, { net: { online: true, remoteYt: f.net.remoteYt }, volume: { level: 50 } }));
  assert.equal(full.items.find(i => i.id === 'wedding').level, 'warn'); assert.equal(full.items.find(i => i.id === 'ffmpeg').level, 'bad');

  // hỏng từng phần: không ném lỗi, phần khác vẫn có
  const broken = await runFacts({ tv: { info: () => { throw new Error('x'); } }, dl: null, liveConf: { get: () => { throw new Error('y'); } }, recConf: { get: () => { throw new Error('z'); } } });
  assert.equal(broken.output, undefined); assert.equal(broken.net, undefined); assert.equal(broken.ffmpeg, undefined); assert.equal(broken.disk, undefined);
  assert.equal(broken.missing.total, 2); assert.equal(broken.wedding.used, true, 'phần còn lại vẫn đọc được');
  assert.equal(P.evaluate(broken).items.length, 9);
  const noKey = await runFacts({ liveConf: { get: () => ({ hasKey: false }) }, liveCmd: { check: async () => { throw new Error('không được gọi khi chưa có khoá'); } } });
  assert.deepEqual({ ...noKey.ffmpeg }, { needed: false }, 'chưa có khoá thì không chạy ffmpeg');
  const noTpl = await runFacts({ clips: { list: () => ({ tabs: [{ slots: [{ type: 'local' }] }] }) }, decks: { list: () => [] } });
  assert.equal(noTpl.wedding.used, false);

  // ---------- nối dây
  const html = read('renderer/dashboard.html');
  assert.ok(/<script src="preflight\.js"><\/script>/.test(html), 'dashboard.html nạp preflight.js');
  assert.ok(!/id="prepCheck"[^>]*\bdisabled\b/.test(html), 'nút «Kiểm tra trước khi diễn» đã mở khoá');
  assert.ok(html.indexOf('preflight.js') < html.indexOf('dashboard.js'), 'preflight.js nạp trước dashboard.js');
  assert.ok(/prepCheck'\)\.onclick = \(\) => \{ close\(\); openPreflightDialog\(\); \}/.test(dash), 'nút mở hộp kiểm');
  assert.ok(/preflightFacts: \(\) => preflightFacts\(\)/.test(mainSrc), 'main có lệnh preflightFacts');
  assert.ok(/inKaraoke\(\)\) return;/.test(dash.slice(dash.indexOf('function pfAutoRun'))), 'tự kiểm không chạy ở KARAOKE (R15)');
  assert.ok(!/preflight/i.test(read('main/preload.js')), 'không thêm kênh preload mới (R3: dùng ytp.call có sẵn)');
  assert.ok(!/\b(writeFile|setSetting|store\.set|unlink|rmSync)\b/.test(mainSrc.slice(a, b)), 'preflightFacts chỉ ĐỌC');
  assert.ok(/id: 'prep-check'[^\n]*tier: 2/.test(read('renderer/commands.js')), 'lệnh prep-check ở Tầng 2');
  console.log('preflight-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

// ---------- tự kiểm im lặng khi main không trả dữ kiện (không làm phiền, không tính là «đã kiểm hôm nay»)
{
  const d = read('renderer/dashboard.js'), a = d.indexOf('function pfAutoRun(');
  assert.ok(/res\.noFacts = !got/.test(d), 'gatherPreflight đánh dấu noFacts');
  assert.ok(/if \(res\.noFacts\) return;[\s\S]*?pfMarkToday\(\)/.test(d.slice(a)), 'noFacts → thoát trước pfMarkToday');
  console.log('preflight-test: tự kiểm im lặng khi không có dữ kiện: OK');
}

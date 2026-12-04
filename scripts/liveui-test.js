'use strict';
// GĐ21P.4 — renderer/liveui.js (logic thuần của hộp "Phát trực tiếp…"): ép khoảng, ước tính, nhãn trạng thái, số liệu, cảnh báo, báo lỗi, KHÔNG chứa khoá; hằng số khớp main.
const assert = require('assert'), fs = require('fs'), path = require('path');
const U = require('../renderer/liveui'), LC = require('../main/liveconf'), LS = require('../main/livesink');

// 1) hằng số khớp main
assert.equal(U.KBPS_MIN, LC.KBPS_MIN); assert.equal(U.KBPS_MAX, LC.KBPS_MAX); assert.equal(U.KBPS_DEF, LC.KBPS_DEF); assert.equal(U.FPS_DEF, LC.FPS_DEF);
assert.deepEqual(U.FPS_LIST, LC.FPS_LIST); assert.equal(U.KEY_MIN, LC.KEY_MIN); assert.equal(U.KEY_MAX, LC.KEY_MAX); assert.equal(U.RETRY_MAX, LS.BACKOFF.length);

// 2) ép khoảng
assert.equal(U.normMbps('99'), 20); assert.equal(U.normMbps('0'), 0.5); assert.equal(U.normMbps('4,5'), 4.5); assert.equal(U.normMbps('4.54'), 4.5); assert.equal(U.normMbps('abc', 6), 6); assert.equal(U.normMbps(''), 4.5); assert.equal(U.normMbps(null, 3), 3);
assert.equal(U.normFps('29'), 30); assert.equal(U.normFps('100'), 60); assert.equal(U.normFps('1'), 24); assert.equal(U.normFps('x', 25), 25); assert.equal(U.normFps(undefined), 30);
assert.equal(U.fmtMbps(4.5), '4,5'); assert.equal(U.fmtMbps(6), '6'); assert.equal(U.fmtMbps(0.5), '0,5');
const h = U.uploadHint(4.5); assert.ok(/1,9\d GB dữ liệu tải lên mỗi giờ/.test(h), h); assert.ok(/từ 5,9 Mbps/.test(h), h); assert.ok(/lần phát sau/.test(h));
assert.ok(/MB|GB/.test(U.uploadHint(0.5)));

// 3) khoá luồng: trạng thái + lỗi, không có khoá
assert.equal(U.keyState({ hasKey: true, canEncrypt: true }).kind, 'ok'); assert.ok(/không hiển thị lại/.test(U.keyState({ hasKey: true }).text));
assert.equal(U.keyState({ hasKey: false, canEncrypt: true }).text, 'Chưa có khoá luồng'); assert.equal(U.keyState({ hasKey: false, canEncrypt: false }).kind, 'bad');
for (const w of ['busy', 'empty', 'bad', 'nosafe', 'fail', undefined]) assert.ok(U.keyFailText(w).length > 10);
assert.ok(/không bao giờ lưu chữ rõ/.test(U.keyFailText('nosafe'))); assert.ok(/4–100/.test(U.keyFailText('bad')));

// 4) ffmpeg
assert.equal(U.ffLine({ ffmpeg: 'C:\\tools\\ffmpeg.exe' }), 'C:\\tools\\ffmpeg.exe'); assert.ok(/thư mục bin/.test(U.ffLine({ ffmpeg: '' })));
assert.deepEqual(U.ffCheckText({ ok: true, source: 'bin', version: '6.1' }), { text: 'ffmpeg dùng được (phiên bản 6.1) · H.264 có · AAC có · lấy từ thư mục bin', kind: 'ok' });
assert.ok(/file đã chọn/.test(U.ffCheckText({ ok: true, source: 'user' }).text)); assert.ok(/PATH/.test(U.ffCheckText({ ok: true, source: 'path' }).text));
for (const why of ['none', 'usermissing', 'run', 'noh264', 'noaac']) { const t = U.ffCheckText({ ok: false, why }); assert.equal(t.kind, 'bad'); assert.ok(t.text.length > 10, why); }
assert.equal(U.ffCheckText(null).kind, 'bad'); for (const w of ['busy', 'bad', 'missing', 'x']) assert.ok(U.ffFailText(w).length > 5);

// 5) nhãn trạng thái
const off = { running: false };
assert.deepEqual(U.stateText(off, null, false), { text: 'Đang dừng', kind: 'idle' }); assert.deepEqual(U.stateText(off, null, true), { text: 'Đang bắt đầu phát…', kind: 'wait' });
assert.deepEqual(U.stateText({ running: true, ms: 1500 }, { status: 'connecting' }, false), { text: '● Đang kết nối tới YouTube…', kind: 'wait' });
assert.deepEqual(U.stateText({ running: true, ms: 1500 }, null, false), { text: '● Đang kết nối tới YouTube…', kind: 'wait' }, 'chưa có số liệu từ main thì coi như đang kết nối');
assert.deepEqual(U.stateText({ running: true, ms: 99000 }, { status: 'live', liveMs: 75000 }, false), { text: '● ĐANG PHÁT 1:15', kind: 'run' });
assert.equal(U.stateText({ running: true, ms: 3725000 }, { status: 'live', liveMs: 0 }, false).text, '● ĐANG PHÁT 1:02:05');
assert.deepEqual(U.stateText({ running: true, ms: 1 }, { status: 'retrying', retries: 2, maxRetry: 5, retryInMs: 3200 }, false), { text: '● Mất kết nối, đang nối lại (lần 2/5, sau 4 giây)', kind: 'hold' });
assert.equal(U.stateText({ running: true, ms: 1 }, { status: 'retrying', retries: 0, retryInMs: 0 }, false).text, '● Mất kết nối, đang nối lại (lần 1/5)');
assert.equal(U.menuSub(off, null), 'Phát màn LED lên YouTube Live (cần ffmpeg và khoá luồng).'); assert.equal(U.menuSub({ running: true, ms: 0 }, { status: 'live', liveMs: 5000 }), '● ĐANG PHÁT 0:05');

// 6) số liệu + tải máy
assert.equal(U.statLine({ status: 'connecting', stats: { fps: 30 } }), '');
assert.equal(U.statLine({ status: 'live', stats: { fps: 30, kbps: 4480.2, speed: 1.01 }, bytesIn: 5 * 1048576 }), '30 khung/giây · gửi 4480 kbps · mã hoá 1,01× · 5,0 MB đã nhận');
assert.equal(U.statLine({ status: 'live', stats: {} }), '');
assert.equal(U.loadNote({ status: 'live', load: 'ok', stats: { speed: 1 } }), null); assert.equal(U.loadNote({ status: 'connecting', load: 'bad' }), null);
const lb = U.loadNote({ status: 'live', load: 'bad', stats: { speed: 0.6 } }); assert.equal(lb.kind, 'bad'); assert.ok(/không mã hoá kịp.*0,60×/.test(lb.text));
const ls2 = U.loadNote({ status: 'live', load: 'slow', stats: { speed: 0.85 } }); assert.equal(ls2.kind, 'hold'); assert.ok(/hơi chậm.*0,85×/.test(ls2.text));

// 7) cảnh báo cố định (3) + riêng khi không có tiếng
const w = U.warnings(); assert.equal(w.length, 3); assert.ok(/YouTube Studio/.test(w[0])); assert.ok(/BÍ MẬT/.test(w[1]) && /không bao giờ hiện lại/.test(w[1]) && /Dự án/.test(w[1])); assert.ok(/tiếng hệ thống Windows/.test(w[2]) && /CPU/.test(w[2]));
const w2 = U.warnings({ noAudio: true }); assert.equal(w2.length, 4); assert.ok(/KHÔNG có tiếng/.test(w2[3]));

// 8) chặn sớm + báo khi không bắt đầu được
assert.equal(U.startGuard({ hasKey: false, canEncrypt: true }), 'nokey'); assert.equal(U.startGuard({ hasKey: true, canEncrypt: false }), 'nosafe'); assert.equal(U.startGuard({ hasKey: true, canEncrypt: true }), ''); assert.equal(U.startGuard(null), 'nokey');
assert.ok(/LƯU KHOÁ/.test(U.startFailText({ why: 'nokey' }))); assert.ok(/ffmpeg/.test(U.startFailText({ why: 'none' }))); assert.ok(/H\.264/.test(U.startFailText({ why: 'noh264', text: 'x' })));
assert.equal(U.startFailText({ why: 'lost-source', text: 'Cửa sổ LED chưa mở.' }), 'Cửa sổ LED chưa mở.'); assert.equal(U.startFailText(null), 'Không bắt đầu được phát trực tiếp.');

// 9) báo khi kết thúc
assert.deepEqual(U.endText({ why: 'user', ms: 125000 }), { text: 'Đã dừng phát trực tiếp. Đã phát 2:05.', kind: 'ok' });
assert.deepEqual(U.endText({ why: 'mode', ms: 0 }), { text: 'Đã dừng phát trực tiếp vì rời chế độ FULL.', kind: 'ok' });
assert.deepEqual(U.endText({ why: 'lost', msg: 'Màn LED đã đóng nên buổi phát dừng.', ms: 61000 }), { text: 'Màn LED đã đóng nên buổi phát dừng. Đã phát 1:01.', kind: 'bad' });
assert.deepEqual(U.endText({ why: 'net' }), { text: 'Buổi phát đã dừng.', kind: 'bad' }); assert.equal(U.endText(null).kind, 'bad');

// 10) không hàm nào nhận/in khoá: mã nguồn không nhắc `takeKey`, `keyEnc`, `liveSetKey`
const src = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'liveui.js'), 'utf8'); assert.ok(!/takeKey|keyEnc|liveSetKey|decrypt/.test(src), 'liveui.js không đụng khoá');
console.log('21P.4 liveui: hằng số khớp main, ép khoảng, ước tính, khoá/ffmpeg, nhãn trạng thái, số liệu, cảnh báo, báo lỗi, không đụng khoá: đạt');

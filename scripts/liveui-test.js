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

// 11) U14.1d — đích phát: danh sách khớp main/liveconf.TARGETS, tên, chữ hướng dẫn khoá theo đích, địa chỉ RTMP khác, chặn sớm, báo lỗi
assert.deepEqual(U.TARGETS.map(t => t.id), LC.TARGET_IDS); assert.equal(U.TARGET_DEF, LC.TARGET_DEF);
for (const t of U.TARGETS) assert.equal(t.name, LC.TARGETS[t.id].name, 'tên đích khớp main: ' + t.id);
assert.equal(U.targetOf(null), 'youtube'); assert.equal(U.targetOf({ target: 'facebook' }), 'facebook'); assert.equal(U.targetOf({ target: 'custom' }), 'custom'); assert.equal(U.targetOf({ target: 'hack' }), 'youtube'); assert.equal(U.targetOf({ target: 5 }), 'youtube');
assert.equal(U.targetName({ target: 'facebook' }), 'Facebook'); assert.equal(U.targetName({ target: 'custom' }), 'RTMP khác'); assert.equal(U.placeName({ target: 'custom' }), 'máy chủ RTMP'); assert.equal(U.placeName(undefined), 'YouTube');
assert.equal(U.needsUrl({ target: 'custom' }), true); assert.equal(U.needsUrl({ target: 'facebook' }), false); assert.equal(U.needsUrl(null), false);
assert.equal(U.hasServer({ target: 'youtube' }), true); assert.equal(U.hasServer({ target: 'custom', server: '' }), false); assert.equal(U.hasServer({ target: 'custom' }), false); assert.equal(U.hasServer({ target: 'custom', server: 'rtmp://a.b/c' }), true);
assert.equal(U.normUrlInput('  rtmp://a.b/c  '), 'rtmp://a.b/c'); assert.equal(U.normUrlInput(''), ''); assert.equal(U.normUrlInput(null), ''); assert.equal(U.normUrlInput('rtmp://' + 'a'.repeat(300)), ''); assert.equal(U.URL_MAX, 200);
assert.deepEqual(U.urlState({ target: 'youtube', customUrl: 'rtmp://x.y/z' }), { text: '', kind: '' }); assert.equal(U.urlState({ target: 'custom', customUrl: '' }).kind, 'idle');
const us = U.urlState({ target: 'custom', customUrl: 'rtmps://a.example.com:443/app' }); assert.equal(us.kind, 'ok'); assert.ok(/rtmps:\/\/a\.example\.com:443\/app/.test(us.text) && /KHÔNG nằm trong địa chỉ/.test(us.text));
for (const why of ['busy', 'empty', 'bad', 'x', undefined]) assert.ok(U.urlFailText(why).length > 10, String(why)); assert.ok(/KHÔNG gồm khoá/.test(U.urlFailText('bad'))); for (const why of ['busy', 'bad', 'x']) assert.ok(U.targetFailText(why).length > 10);
assert.equal(U.keyLabel({ target: 'facebook' }), 'Khoá luồng Facebook'); assert.equal(U.keyLabel(null), 'Khoá luồng YouTube'); assert.ok(/Facebook/.test(U.keyPlaceholder({ target: 'facebook' }))); assert.ok(/máy chủ RTMP/.test(U.keyPlaceholder({ target: 'custom' }))); assert.ok(/bí mật/.test(U.keyAria({ target: 'custom' })));
assert.ok(/a\.rtmp\.youtube\.com\/live2/.test(U.keyHelp({ target: 'youtube' })) && /live-api-s\.facebook\.com:443\/rtmp/.test(U.keyHelp({ target: 'facebook' })) && /rtmp:\/\/ hoặc rtmps:\/\//.test(U.keyHelp({ target: 'custom' })));
assert.ok(U.keyHelp({ target: 'youtube' }).includes(LC.TARGETS.youtube.server) && U.keyHelp({ target: 'facebook' }).includes(LC.TARGETS.facebook.server), 'chữ hướng dẫn nêu đúng máy chủ ghim sẵn của main');
// cảnh báo theo đích: vẫn 3 dòng cố định, dòng đầu nói đúng nơi phát; mặc định (không đích) = YouTube như cũ
for (const [t, re, no] of [['youtube', /YouTube Studio/, /Facebook/], ['facebook', /Facebook/, /YouTube Studio/], ['custom', /MÁY CHỦ RTMP/, /YouTube Studio/]]) { const ww = U.warnings({ target: t }); assert.equal(ww.length, 3, t); assert.ok(re.test(ww[0]) && !no.test(ww[0]), t); assert.ok(/BÍ MẬT/.test(ww[1])); }
assert.equal(U.warnings({ target: 'hack' })[0], U.warnings()[0]); assert.ok(/rtmp:\/\/ thì KHÔNG mã hoá/.test(U.warnings({ target: 'custom' })[0]));
// nhãn trạng thái + menu theo tên đích (không truyền tên = YouTube như cũ)
assert.equal(U.stateText({ running: true, ms: 1 }, { status: 'connecting' }, false, 'Facebook').text, '● Đang kết nối tới Facebook…'); assert.equal(U.stateText({ running: true, ms: 1 }, { status: 'connecting' }, false, '').text, '● Đang kết nối tới YouTube…');
assert.equal(U.menuSub(off, null, 'Facebook'), 'Phát màn LED lên Facebook (cần ffmpeg và khoá luồng).'); assert.equal(U.menuSub(off, null, 'máy chủ RTMP'), 'Phát màn LED lên máy chủ RTMP (cần ffmpeg và khoá luồng).'); assert.equal(U.menuSub(off, null, 'YouTube'), U.menuSub(off, null));
assert.equal(U.menuSub({ running: true, ms: 1 }, { status: 'connecting' }, 'Facebook'), '● Đang kết nối tới Facebook…');
// chặn sớm: thứ tự nokey → nosafe → nourl; RTMP khác chưa có máy chủ thì không bắt đầu
assert.equal(U.startGuard({ hasKey: true, canEncrypt: true, target: 'custom', server: '' }), 'nourl'); assert.equal(U.startGuard({ hasKey: true, canEncrypt: true, target: 'custom', server: 'rtmp://a.b/c' }), ''); assert.equal(U.startGuard({ hasKey: true, canEncrypt: true, target: 'facebook', server: 'rtmps://live-api-s.facebook.com:443/rtmp' }), '');
assert.equal(U.startGuard({ hasKey: false, canEncrypt: true, target: 'custom', server: '' }), 'nokey'); assert.equal(U.startGuard({ hasKey: true, canEncrypt: false, target: 'custom', server: '' }), 'nosafe');
assert.ok(/khoá luồng Facebook/.test(U.startFailText({ why: 'nokey' }, { target: 'facebook' }))); assert.ok(/khoá luồng cho máy chủ RTMP/.test(U.startFailText({ why: 'nokey' }, { target: 'custom' }))); assert.ok(/LƯU KHOÁ/.test(U.startFailText({ why: 'nokey' }, null)));
for (const why of ['noserver', 'nourl']) assert.ok(/địa chỉ máy chủ RTMP/.test(U.startFailText({ why })) && /LƯU ĐỊA CHỈ/.test(U.startFailText({ why }, { target: 'custom' })), why);
// các chữ mới không rò khoá, không nhắc hàm bí mật (kiểm cả bằng mã nguồn ở mục 10)
for (const id of LC.TARGET_IDS) for (const f of [U.keyLabel, U.keyPlaceholder, U.keyAria, U.keyHelp]) assert.ok(!/[A-Za-z0-9_-]{30,}/.test(f({ target: id, hasKey: true })), 'chữ hướng dẫn không chứa chuỗi giống khoá');

// 10) không hàm nào nhận/in khoá: mã nguồn không nhắc `takeKey`, `keyEnc`, `liveSetKey`
const src = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'liveui.js'), 'utf8'); assert.ok(!/takeKey|keyEnc|liveSetKey|decrypt/.test(src), 'liveui.js không đụng khoá');
console.log('21P.4 liveui: hằng số khớp main, ép khoảng, ước tính, khoá/ffmpeg, nhãn trạng thái, số liệu, cảnh báo, báo lỗi, không đụng khoá: đạt');
console.log('U14.1d liveui đích phát: danh sách/tên khớp main, nhãn khoá + hướng dẫn theo đích, địa chỉ RTMP khác, cảnh báo/menu/trạng thái theo đích, chặn sớm nourl, báo lỗi: đạt');

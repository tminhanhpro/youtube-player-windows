'use strict';
// 21R.5 — test tổng Phát lại (Replay) (node, không cần Electron/mạng): tài liệu không lệch code, hằng số khớp giữa main / giao diện / bộ đệm / lớp phát lại / hướng dẫn,
// đủ test Phát lại nằm trong chuỗi check / check:ui, không có nút mới ở thanh trên (R2), điện thoại không có đường vào,
// Về mặc định và file Dự án không đụng Phát lại, các mục khác của GĐ21 (Phát trực tiếp, MIDI...) vẫn ghi là chưa làm.
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const g = read('HUONG_DAN_WINDOWS.md'), pkg = JSON.parse(read('package.json'));
const RC = require('../main/replayconf'), RP = require('../main/replaycmd'), RB = require('../renderer/replaybuf'), RL = require('../renderer/replaylayer'),
  UI = require('../renderer/replayui'), CAP = require('../main/capture'), SR = require('../main/settingsreset');

// 1) tiến độ: GĐ21R đã xong, nêu đủ 21R.1–21R.5 và các quyết định chính; dòng GĐ21 / GĐ21G / GĐ21A / GĐ20 còn nguyên
const lines = g.split('\n');
const line = lines.find(l => /^- \[x\] GĐ21R \(xong\)/.test(l)); assert.ok(line, 'tiến độ có dòng GĐ21R đã đánh dấu xong');
for (const w of ['21R.1', '21R.2', '21R.3', '21R.4', '21R.5', 'đoạn 2 giây', '256 MB', '**10–60**', '**30**', '**0,25 / 0,5 / 0,75 / 1**', '**0,5**', '**31**', 'tắt tiếng', 'giải phóng ngay',
  'không lưu', 'chỉ trong RAM', 'điện thoại **không có đường vào**', 'không đi theo file Dự án', 'không bị Về mặc định xoá', 'không đụng nhạc và hàng đợi', 'LED ▾ → Phát lại…', '#replaybox',
  'replaybuf-test', 'replaybuf-src-test', 'replayconf-test', 'replayui-test', 'replaycmd-test', 'replaylayer-src-test', 'replay-doc-test', 'replaybuf-ui-test', 'replay-dlg-ui-test', 'replaylayer-ui-test'])
  assert.ok(line.includes(w), 'dòng tiến độ GĐ21R nhắc tới: ' + w);
assert.ok(!lines.some(l => /^- \[ \] GĐ21R/.test(l)), 'không còn dòng GĐ21R chưa xong');
const l21 = lines.find(l => /^- \[[ x]\] GĐ21 \(/.test(l));
assert.ok(l21 && l21.startsWith('- [ ] GĐ21 ('), 'GĐ21 còn mục dở nên dòng tổng vẫn chưa đánh dấu xong');
assert.ok(l21.includes('21L.1–21L.4') && l21.includes('Tự chạy đã xong') && l21.includes('Ghi hình đã xong') && l21.includes('Phát lại (Replay) đã xong') && l21.includes('chưa làm'), 'dòng GĐ21 nói Long View, Tự chạy, Ghi hình, Phát lại xong, mục khác chưa làm');
assert.ok(/Các mục khác của GĐ21 \((Phát trực tiếp, )?phím tắt MIDI/.test(l21) && l21.includes('phím tắt MIDI') && l21.includes('mật khẩu điều khiển') && l21.includes('cập nhật phần mềm'), 'danh sách mục chưa làm: Phát trực tiếp, MIDI, mật khẩu, cập nhật');
assert.ok(!/Các mục khác của GĐ21 \((Replay|Ghi hình|Tự chạy)/.test(g) && !/mới làm tới 21R/.test(g) && !/còn 21R\.5/.test(g) && !/Còn lại: 21R/.test(g), 'không còn chữ nói Phát lại dang dở');
assert.ok(lines.some(l => /^- \[x\] GĐ21G \(xong\)/.test(l)) && lines.some(l => /^- \[x\] GĐ21A \(xong\)/.test(l)) && g.includes('**Ghi hình (21G) đã xong.**') && g.includes('**Tự chạy (21A) đã xong.**') && g.includes('**Long View (21L) đã xong.**') && g.includes('- [x] GĐ20 (xong)'), 'GĐ21G, GĐ21A, Long View, GĐ20 còn nguyên');

// 2) mục hướng dẫn + con số = hằng số trong code
const i = g.indexOf('## Phát lại (chiếu lại chậm vài giây vừa qua của màn LED)'); assert.ok(i >= 0, 'có mục Phát lại');
const sec = g.slice(i, g.indexOf('\n## ', i + 5));
assert.equal(RC.BUF_MIN, 10); assert.equal(RC.BUF_MAX, 60); assert.equal(RC.BUF_DEF, 30); assert.deepEqual([...RC.RATES], [0.25, 0.5, 0.75, 1]); assert.equal(RC.RATE_DEF, 0.5);
for (const k of ['BUF_MIN', 'BUF_MAX', 'BUF_DEF']) { assert.equal(UI[k], RC[k], 'giao diện khớp main: ' + k); assert.equal(RB[k], RC[k], 'bộ đệm khớp main: ' + k); }
assert.deepEqual([...UI.RATES], [...RC.RATES], 'giao diện khớp main (các tốc độ)'); assert.equal(UI.RATE_DEF, RC.RATE_DEF, 'giao diện khớp main (tốc độ mặc định)');
assert.equal(RB.SEG_MS, 2000, 'đoạn 2 giây'); assert.equal(Math.ceil(5 / (RB.SEG_MS / 1000)), 3, '5 giây làm tròn lên thành 3 đoạn (6 giây)');
assert.equal(RB.MAX_BYTES, 256 * 1024 * 1024, 'trần RAM 256 MB'); assert.equal(RP.MAX_BYTES, RB.MAX_BYTES, 'lệnh gửi lên LED cùng trần RAM với bộ đệm');
assert.ok((RB.BPS_MAX + 128000) / 8 * RB.BUF_MAX < RB.MAX_BYTES, '20 Mbps × 60 giây vẫn dưới trần 256 MB (đúng như hướng dẫn)');
assert.equal(RP.MAX_SEGS, 31, 'tối đa 31 đoạn gửi lên LED'); assert.ok(RP.MAX_SEGS >= Math.ceil(RB.BUF_MAX / (RB.SEG_MS / 1000)), '31 đoạn đủ cho 60 giây / 2 giây');
assert.equal(RB.BPS_DEF, 8000000, 'ước tính RAM trong hộp tính ở 8 Mbps');
assert.equal(CAP.ARM_MS, 10000, 'cổng capture dùng chung với Ghi hình');
for (const w of ['LED ▾ → Phát lại…', '**Esc**', '**ĐÓNG**', 'đóng hộp không tắt bộ đệm', '**Bật bộ đệm phát lại**', '**TẮT**', 'không được nhớ', 'Đang tắt', 'Đang bật bộ đệm…', '● Đang đệm · 12 giây', '**Bỏ tick là giải phóng bộ nhớ ngay**',
  '**Giữ tối đa … giây:**', '**10 đến 60**', '**30**', '≈ 29,1 MB RAM cho 30 giây ở 8 Mbps', 'chỉ áp dụng từ lần bật sau', '**Tốc độ phát lại:**', '**0,25×**', '**0,5×**', '**0,75×**', '**1×**', 'áp dụng từ lần Phát lại kế tiếp',
  'Đã có trong bộ đệm: 12 giây (tối đa 30)', 'Bộ đệm đang tắt', '**mờ**', '**ĐÁNH DẤU ĐIỂM**', '**PHÁT LẠI TỪ ĐIỂM ĐÁNH DẤU**', '**5 GIÂY VỪA QUA**', '**10 GIÂY VỪA QUA**', '**DỪNG PHÁT LẠI**',
  'Phát lại 5 giây vừa qua · 3 đoạn (6 giây) · 0,5×', '**đoạn 2 giây**', '**làm tròn lên**', 'hụt hoặc trùng vài khung hình', 'bộ đệm chưa đủ nên phát phần đang có',
  '**Điểm đánh dấu:**', 'Điểm đánh dấu đã quá cũ.', '**không phát bậy**', '**2 giây**', 'Chưa đánh dấu điểm.', '**lớp riêng**', '**dưới** FTB / Stinger / hiệu ứng', '**tắt tiếng**', '**tự ẩn và hiện lại hình cũ**', '**thay thế**',
  'Màn đen, màn chờ hoặc Test pattern', '**KARAOKE** hoặc **SMIX**', 'Đã tắt bộ đệm phát lại vì rời chế độ FULL.', '**Đóng màn LED**', 'Chưa mở màn LED nên không chiếu lại được.', '**cùng một luồng**', '**chỉ giữ hình trong RAM**',
  '**nặng máy**', '**trần 256 MB**', '**31 đoạn**', 'hãy giảm số giây bộ đệm', 'không có đường nào từ điện thoại', 'không đụng nhạc và hàng đợi', 'không đi theo file Dự án', 'Về mặc định',
  'camera PTZ', '**hát lại bài đang phát từ đầu**', '**MỞ TV/LED**', '**Phát lại (21R) đã xong.**'])
  assert.ok(sec.includes(w), 'mục Phát lại nêu: ' + w);
for (const w of ['capture-test', 'replaybuf-test', 'replaybuf-src-test', 'replayconf-test', 'replayui-test', 'replaycmd-test', 'replaylayer-src-test', 'replay-doc-test', 'replaybuf-ui-test', 'replay-dlg-ui-test', 'replaylayer-ui-test'])
  assert.ok(sec.includes(w), 'mục Phát lại liệt kê test: ' + w);
// chữ trong hướng dẫn = chữ giao diện thật (mã hoá tiếng Việt, không lệch dấu)
assert.equal(UI.ramHint(30).split('.')[0], '≈ 29,1 MB RAM cho 30 giây ở 8 Mbps', 'ví dụ RAM trong hướng dẫn đúng với công thức'); assert.ok(UI.ramHint(30).includes('tốn thêm CPU'));
assert.equal(UI.bufferLabel({ running: true, sec: 12, bufSec: 30 }), 'Đã có trong bộ đệm: 12 giây (tối đa 30)'); assert.equal(UI.bufferLabel({ running: false }), 'Bộ đệm đang tắt');
assert.equal(UI.stateText({ running: true, sec: 12 }).text, '● Đang đệm · 12 giây'); assert.equal(UI.stateText({ running: false }).text, 'Đang tắt'); assert.equal(UI.stateText({ running: false }, true).text, 'Đang bật bộ đệm…');
assert.equal(UI.pickText('last5', { segs: [1, 2, 3], ms: 6000 }, 0.5), 'Phát lại 5 giây vừa qua · 3 đoạn (6 giây) · 0,5×'); assert.ok(UI.pickText('last10', { segs: [1], ms: 2000, short: true }, 1).includes('bộ đệm chưa đủ nên phát phần đang có'));
assert.equal(UI.failText('old'), 'Điểm đánh dấu đã quá cũ.'); assert.equal(UI.failText('nomark'), 'Chưa đánh dấu điểm.'); assert.equal(UI.failText('notv'), 'Chưa mở màn LED nên không chiếu lại được.'); assert.ok(UI.failText('toobig').includes('hãy giảm số giây bộ đệm'));
assert.ok(UI.failText('wait').includes('2 giây'), 'mốc còn quá mới: đợi tối đa 2 giây');
assert.equal(UI.stopText({ why: 'mode' }).text, 'Đã tắt bộ đệm phát lại vì rời chế độ FULL.'); assert.ok(UI.stopText({ why: 'lost' }).text.includes('Màn LED đã đóng'));
assert.ok(UI.markText(1000, { running: true, oldestAt: 5000 }, 9000).includes('đã quá cũ') && UI.markText(null, { running: true }, 0) === 'Điểm đánh dấu: chưa có', 'nhãn điểm đánh dấu');
const b = UI.btnState({ running: false }); assert.ok(b.mark.disabled && b.from.disabled && b.last5.disabled && b.last10.disabled && /Bật bộ đệm phát lại trước/.test(b.mark.title), '4 nút mờ kèm lời giải thích khi bộ đệm tắt');
const b2 = UI.btnState({ running: true }); assert.ok(!b2.mark.disabled && !b2.from.disabled && !b2.last5.disabled && !b2.last10.disabled, '4 nút bấm được khi bộ đệm bật');
// chuẩn hoá: dữ liệu lạ về mặc định, số ngoài khoảng bị ép (đúng như hướng dẫn)
assert.equal(RC.normBufSec(5), 10); assert.equal(RC.normBufSec(999), 60); assert.equal(RC.normBufSec(null), 30); assert.equal(RC.normBufSec('abc'), 30); assert.equal(RC.normRate(null), 0.5); assert.equal(RC.normRate(2), 1); assert.equal(RC.normRate(0.1), 0.25);
assert.deepEqual(RC.createReplayConfig({}).get().limits, { bufMin: 10, bufMax: 60, rates: [0.25, 0.5, 0.75, 1] });
assert.deepEqual(UI.RATES.map(UI.fmtRate), ['0,25×', '0,5×', '0,75×', '1×'], 'tốc độ hiển thị đúng như hướng dẫn');
// lớp phát lại trên màn LED: hằng số + lệnh gửi lên chỉ tới cửa sổ TV
assert.equal(RL.START_WAIT, 4000); assert.equal(RL.MAX_SEG_MS, 6000);
{ let sent = []; const rp = RP.createReplayPlay({ hasTv: () => true, mode: () => 'FULL', send: c => { sent.push(c); return true; } }); const r = rp.play({ src: [new ArrayBuffer(8)], mime: 'video/mp4;codecs=avc1', rate: 0.6 });
  assert.ok(r.ok && sent.length === 1 && sent[0].type === 'replay' && sent[0].mime === 'video/mp4' && sent[0].rate === 0.5, 'lệnh phát lại chuẩn hoá tốc độ + định dạng');
  assert.equal(RP.createReplayPlay({ hasTv: () => false, mode: () => 'FULL', send() { return true; } }).play({ src: [new ArrayBuffer(8)] }).why, 'notv', 'chưa mở màn LED thì không chiếu');
  assert.equal(RP.createReplayPlay({ hasTv: () => true, mode: () => 'KARAOKE', send() { return true; } }).play({ src: [new ArrayBuffer(8)] }).why, 'nomode', 'KARAOKE thì không chiếu');
  assert.equal(rp.play({ src: new Array(32).fill(new ArrayBuffer(1)) }).why, 'toomany', 'quá 31 đoạn thì từ chối'); }

// 3) Về mặc định và Dự án không đụng Phát lại; cài đặt Phát lại nằm trong KEPT
assert.ok(SR.KEPT.includes('replayBufSec') && SR.KEPT.includes('replayRate') && !SR.KEYS.includes('replayBufSec') && !SR.KEYS.includes('replayRate'), 'Về mặc định không đụng cài đặt Phát lại');
assert.ok(!/replay/i.test(read('main/project.js')) && !/replay/i.test(read('main/projectio.js')), 'file Dự án không chứa cài đặt Phát lại (đúng như hướng dẫn)');
assert.ok(!/replay/i.test(read('main/mixer.js')), 'main/mixer.js không giữ trạng thái Phát lại (lệnh đi thẳng tới cửa sổ TV)');

// 4) menu LED nêu Phát lại…; nút/nhãn nêu trong tài liệu có thật; KHÔNG nút mới ở thanh trên (R2); điện thoại không có đường vào
assert.ok(/\| \*\*Phát lại…\*\* \|/.test(g), 'bảng menu LED có dòng Phát lại…');
const html = read('renderer/dashboard.html'), js = read('renderer/dashboard.js'), srv = read('main/server.js'), mainJs = read('main/main.js'), tvHtml = read('renderer/tv.html'), tvJs = read('renderer/tv.js');
assert.ok(html.includes('id="ledSysReplay"') && html.includes('<b>Phát lại…</b>') && html.includes('<script src="replaybuf.js">') && html.includes('<script src="replayui.js">') && html.includes('<script src="capture.js">'), 'menu LED có mục Phát lại… và nạp capture / replaybuf / replayui');
const topS = html.indexOf('<header class="top">'), topE = html.indexOf('</header>', topS); assert.ok(topS >= 0 && topE > topS);
assert.ok(!/id="(replayBtn|btnReplay|ledReplay|rpBtn|replayBufBtn)"/.test(html), 'không có nút Phát lại LED riêng ở thanh trên (R2)');
assert.ok(html.includes('id="b-replay"') && html.includes('Phát lại bài đang phát từ đầu') && /\$\('b-replay'\)\.onclick = async \(\) => \{[^\n]*seekTo/.test(js), 'nút Phát lại ở khung phát vẫn chỉ hát lại bài từ đầu (khác Phát lại LED)');
for (const w of ['Bật bộ đệm phát lại', 'Giữ tối đa <input', '> giây<', 'Tốc độ phát lại <select', 'ĐÁNH DẤU ĐIỂM', 'PHÁT LẠI TỪ ĐIỂM ĐÁNH DẤU', '5 GIÂY VỪA QUA', '10 GIÂY VỪA QUA', 'DỪNG PHÁT LẠI', "'ĐÓNG'",
  'Số giây mới áp dụng từ lần bật bộ đệm sau', 'Số giây mới áp dụng từ lần bật sau', 'dùng cho lần Phát lại kế tiếp', 'Đã đánh dấu điểm này', 'Đã dừng phát lại, hình LED trở về như cũ', 'min="10" max="60"'])
  assert.ok(js.includes(w), 'giao diện có: ' + w);
assert.ok(js.includes("rpOnMode") && js.includes("m !== 'FULL'") && js.includes("bridge.call('replayStop')") && js.includes("'mode'"), 'rời FULL thì bộ đệm tự tắt, việc chiếu lại dừng và báo why=mode');
assert.ok(/getReplayBuffer\(rpOnStop\)/.test(js) && /rpGet\(\)\.start\(\{ bufSec: cfg\.bufSec \}\)/.test(js), 'hộp bật bộ đệm bằng số giây vừa lưu');
for (const m of ['getReplay', 'setReplay', 'replayPlay', 'replayStop']) assert.ok(mainJs.includes(m + ':'), 'main có lệnh ' + m);
assert.ok(!/replayPlay|replayStop|getReplay|setReplay|replayBuf|getReplayBuffer/.test(srv), 'điện thoại (server.js) không có đường vào Phát lại');
assert.ok(!/replayPlay|replayStop|getReplay|setReplay|replayBuf|getReplayBuffer/.test(read('web/app.js')), 'điện thoại (web/app.js) không có đường vào Phát lại');
// lớp #replaybox: thứ tự trong DOM (trên hộp clip và SMIX, dưới FTB / Stinger / FX) + tầng z-index đúng như hướng dẫn
const at = id => tvHtml.indexOf('<div id="' + id + '"');
assert.ok(at('mixbox') >= 0 && at('mixbox') < at('kmixbox') && at('kmixbox') < at('replaybox') && at('replaybox') < at('ftb') && at('ftb') < at('stinger') && at('stinger') < at('fx'), '#replaybox nằm sau hộp clip / SMIX, trước FTB / Stinger / FX');
const z = id => Number((tvHtml.match(new RegExp('#' + id + '\\{[^}]*z-index:(\\d+)')) || [])[1]);
assert.ok(z('replaybox') >= z('mixbox') && z('replaybox') < z('ftb') && z('ftb') < z('fx'), 'tầng z-index: Phát lại trên hộp clip, dưới FTB và FX');
assert.ok(tvHtml.includes('<script src="replaylayer.js">') && tvJs.includes("c.type === 'replay'") && tvJs.includes('replay.setScreenHidden'), 'cửa sổ TV nạp lớp phát lại, và màn đen / chờ / Test pattern che nó');
assert.ok(/v\.muted = true/.test(read('renderer/replaylayer.js')), 'video chiếu lại tắt tiếng');
// Ghi hình và Phát lại dùng chung một nguồn capture (owner khác nhau)
assert.ok(/getCaptureSource\(\)/.test(read('renderer/replaybuf.js')) && /getCaptureSource\(\)/.test(read('renderer/recorder.js')), 'Ghi hình và Phát lại cùng xin hình từ getCaptureSource()');
assert.ok(/'replay'/.test(read('renderer/replaybuf.js')) && /'record'/.test(read('renderer/recorder.js')), 'hai owner khác nhau: record / replay');

// 5) chuỗi check đủ test Phát lại (node + giao diện) và các file test có thật; test tài liệu chạy sau các test logic
const chk = pkg.scripts.check.split(' && '), ui = pkg.scripts['check:ui'].split(' && ');
const NODE_T = ['replaybuf-test', 'replaybuf-src-test', 'replayconf-test', 'replayui-test', 'replaycmd-test', 'replaylayer-src-test', 'replay-doc-test'];
const UI_T = ['replaybuf-ui-test', 'replay-dlg-ui-test', 'replaylayer-ui-test'];
for (const t of NODE_T) { assert.ok(chk.includes('node scripts/' + t + '.js'), 'npm run check có ' + t); assert.ok(fs.existsSync(path.join(__dirname, t + '.js')), t + ' có file'); }
for (const t of UI_T) { assert.ok(ui.includes('node scripts/' + t + '.js'), 'npm run check:ui có ' + t); assert.ok(fs.existsSync(path.join(__dirname, t + '.js')), t + ' có file'); }
for (const t of NODE_T.slice(0, -1)) assert.ok(chk.indexOf('node scripts/replay-doc-test.js') > chk.indexOf('node scripts/' + t + '.js'), 'test tài liệu chạy sau ' + t);
assert.ok(chk.indexOf('node scripts/replaybuf-test.js') > chk.indexOf('node scripts/rec-doc-test.js'), 'chuỗi Phát lại nằm sau chuỗi Ghi hình');
assert.equal(new Set(chk).size, chk.length, 'chuỗi check không có test trùng'); assert.equal(new Set(ui).size, ui.length, 'chuỗi check:ui không có test trùng');

console.log('21R.5 Phát lại (test tổng): tiến độ GĐ21R xong + hướng dẫn khớp hằng số code (10–60 giây mặc định 30, tốc độ 0,25/0,5/0,75/1 mặc định 0,5, đoạn 2 giây, trần 256 MB, tối đa 31 đoạn), chữ trong hướng dẫn = chữ giao diện, #replaybox đúng tầng, Về mặc định và file Dự án không đụng Phát lại, không nút mới ở thanh trên, điện thoại không có đường vào, đủ 7 test trong check + 3 trong check:ui: đạt');

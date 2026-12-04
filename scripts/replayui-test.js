'use strict';
// GĐ21R.3 — logic thuần của hộp "Phát lại…" (renderer/replayui.js) + đối chiếu hằng số với main/replayconf.js và renderer/replaybuf.js + nối giao diện (menu, hộp, hook chế độ).
const assert = require('assert'), fs = require('fs'), path = require('path');
const U = require('../renderer/replayui'), RC = require('../main/replayconf'), BUF = require('../renderer/replaybuf');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

// 1) hằng số khớp main và bộ đệm
assert.equal(U.BUF_MIN, RC.BUF_MIN); assert.equal(U.BUF_MAX, RC.BUF_MAX); assert.equal(U.BUF_DEF, RC.BUF_DEF); assert.deepEqual(U.RATES, RC.RATES); assert.equal(U.RATE_DEF, RC.RATE_DEF);
assert.equal(U.BUF_MIN, BUF.BUF_MIN); assert.equal(U.BUF_MAX, BUF.BUF_MAX);
for (const v of [-5, 0, 7, 10.4, 33, '45', '12,6', 61, 1e9, 'x', null, undefined, '', {}, [], NaN]) assert.equal(U.normBufSec(v), RC.normBufSec(v), 'normBufSec khớp main: ' + JSON.stringify(v));
for (const v of [-5, 0, 0.1, 0.25, 0.4, 0.6, 0.8, 1, 2, '0,5', 'x', null, '', {}, NaN]) assert.equal(U.normRate(v), RC.normRate(v), 'normRate khớp main: ' + JSON.stringify(v));

// 2) định dạng tốc độ
assert.deepEqual(U.RATES.map(U.fmtRate), ['0,25×', '0,5×', '0,75×', '1×']);

// 3) chỉ số bộ đệm + nhãn trạng thái
assert.equal(U.bufferLabel({ running: false }), 'Bộ đệm đang tắt'); assert.equal(U.bufferLabel(null), 'Bộ đệm đang tắt');
assert.equal(U.bufferLabel({ running: true, sec: 12, bufSec: 30 }), 'Đã có trong bộ đệm: 12 giây (tối đa 30)');
assert.equal(U.bufferLabel({ running: true, sec: 0, bufSec: 10 }), 'Đã có trong bộ đệm: 0 giây (tối đa 10)'); assert.equal(U.bufferLabel({ running: true, sec: -3 }), 'Đã có trong bộ đệm: 0 giây');
assert.deepEqual(U.stateText({ running: false }, false), { text: 'Đang tắt', kind: 'idle' });
assert.deepEqual(U.stateText({ running: false }, true), { text: 'Đang bật bộ đệm…', kind: 'wait' });
assert.deepEqual(U.stateText({ running: true, sec: 7 }, false), { text: '● Đang đệm · 7 giây', kind: 'run' });
assert.equal(U.menuSub({ running: false }), 'Chiếu lại chậm vài giây vừa qua của màn LED.'); assert.equal(U.menuSub({ running: true, sec: 4 }), '● Đang đệm · 4 giây');

// 4) ước tính RAM (cùng công thức bitrate mặc định 8 Mbps + tiếng 128 kbps) và ép khoảng
assert.ok(/^≈ 29,1 MB RAM cho 30 giây ở 8 Mbps\. Bật bộ đệm tốn thêm CPU/.test(U.ramHint(30)), U.ramHint(30));
assert.ok(/cho 60 giây/.test(U.ramHint(999)) && /cho 10 giây/.test(U.ramHint(1)) && /cho 30 giây/.test(U.ramHint('abc')));
assert.equal(BUF.BPS_DEF, 8000000, 'ước tính RAM dựa đúng bitrate mặc định của bộ đệm');

// 5) dòng điểm đánh dấu
assert.equal(U.markText(null, { running: true }, 1000), 'Điểm đánh dấu: chưa có'); assert.equal(U.markText(undefined, null, 1000), 'Điểm đánh dấu: chưa có'); assert.equal(U.markText('x', null, 1000), 'Điểm đánh dấu: chưa có');
assert.equal(U.markText(1000, { running: true, oldestAt: 500 }, 13000), 'Điểm đánh dấu: cách đây 12 giây');
assert.equal(U.markText(1000, { running: true, oldestAt: 2000 }, 13000), 'Điểm đánh dấu: đã quá cũ (đã rớt khỏi bộ đệm)');
assert.equal(U.markText(5000, { running: true, oldestAt: 0 }, 4000), 'Điểm đánh dấu: cách đây 0 giây', 'đồng hồ lùi không ra số âm');

// 6) 4 nút: tắt thì mờ kèm lời giải thích, bật thì bấm được
{
  const off = U.btnState({ running: false }), on = U.btnState({ running: true });
  for (const k of ['mark', 'from', 'last5', 'last10']) { assert.equal(off[k].disabled, true); assert.ok(/Bật bộ đệm phát lại trước.*màn LED/.test(off[k].title), 'lời giải thích khi mờ: ' + k); assert.equal(on[k].disabled, false); assert.ok(on[k].title && !/Bật bộ đệm/.test(on[k].title)); }
  assert.ok(/5 giây/.test(on.last5.title) && /10 giây/.test(on.last10.title) && /đoạn 2 giây/.test(on.last5.title));
  assert.ok(/4 nút/.test(U.offNote()) && /màn LED/.test(U.offNote()));
}

// 7) thông báo chọn đoạn + lý do lỗi (khớp chữ của bộ đệm 21R.2 cho các lý do chung)
assert.equal(U.pickText('last5', { segs: [{}, {}, {}], ms: 6000, short: false }, 0.5), 'Phát lại 5 giây vừa qua · 3 đoạn (6 giây) · 0,5×');
assert.equal(U.pickText('last10', { segs: [{}], ms: 2000, short: true }, 0.25), 'Phát lại 10 giây vừa qua · 1 đoạn (2 giây) · 0,25× · bộ đệm chưa đủ nên phát phần đang có');
assert.equal(U.pickText('mark', { segs: [{}, {}], ms: 4000 }, 1), 'Phát lại từ điểm đánh dấu · 2 đoạn (4 giây) · 1×');
for (const w of ['off', 'empty', 'old', 'wait', 'nomark', 'running', 'busy', 'mime', 'recorder', 'lost']) assert.equal(U.failText(w), BUF.failText(w), 'cùng chữ với bộ đệm: ' + w);
assert.equal(U.failText('old'), 'Điểm đánh dấu đã quá cũ.');
assert.ok(/lớp phát lại/.test(U.failText('nolayer')) && !/21R/.test(U.failText('nolayer')) && U.failText('nostream') && U.failText('zzz') === 'Không bật được bộ đệm phát lại.');
// 21R.4: lý do main từ chối khi gửi lên màn LED
assert.equal(U.failText('notv'), 'Chưa mở màn LED nên không chiếu lại được.'); assert.equal(U.failText('nomode'), 'Phát lại chỉ dùng ở chế độ FULL hoặc SMIX.');
assert.equal(U.failText('toobig'), U.failText('toomany')); assert.ok(/quá lớn/.test(U.failText('toobig')));
assert.equal(U.failText('badseg'), U.failText('args')); assert.equal(U.failText('empty'), 'Bộ đệm chưa có hình, đợi vài giây.', 'empty vẫn là của bộ đệm'); assert.ok(/không hợp lệ/.test(U.failText('badseg')));
assert.equal(U.stopText({ why: 'user' }).kind, 'ok'); assert.ok(/giải phóng/.test(U.stopText({ why: 'user' }).text));
assert.ok(/rời chế độ FULL/.test(U.stopText({ why: 'mode' }).text) && U.stopText({ why: 'mode' }).kind === 'ok');
assert.equal(U.stopText({ why: 'lost' }).kind, 'bad'); assert.equal(U.stopText({ why: 'recorder' }).kind, 'bad'); assert.equal(U.stopText(null).kind, 'bad');

// 8) nối giao diện: menu, hộp, hook chế độ, không nút mới ở thanh trên, điện thoại không có đường vào, không đụng nhạc / hàng đợi
{
  const html = read('renderer/dashboard.html'), js = read('renderer/dashboard.js'), css = read('renderer/dashboard.css');
  const menu = html.slice(html.indexOf('id="ledSysMenu"'), html.indexOf('</div></span>', html.indexOf('id="ledSysMenu"')));
  assert.ok(menu.includes('id="ledSysReplay"') && menu.includes('id="ledSysReplaySub"'), 'mục Phát lại… nằm trong menu LED ▾');
  assert.ok(/<button id="ledSysReplay" class="mitem nav" role="menuitem" title="[^"]+"><b>Phát lại…<\/b>/.test(menu), 'có class nav + title tiếng Việt (R7)');
  assert.ok(menu.indexOf('id="ledSysRec"') < menu.indexOf('id="ledSysReplay"') && menu.indexOf('id="ledSysReplay"') < menu.indexOf('id="ledSysLong"'), 'nằm giữa Ghi hình và Long View');
  assert.ok(html.indexOf('replaybuf.js') < html.indexOf('replayui.js') && html.indexOf('recui.js') < html.indexOf('replayui.js') && html.indexOf('replayui.js') < html.indexOf('dashboard.js'), 'replayui.js nạp sau recui.js/replaybuf.js, trước dashboard.js');
  const hs = html.indexOf('<header class="top">'), top = html.slice(hs, html.indexOf('</header>', hs)); assert.ok(!/replay|Phát lại/i.test(top), 'R2: thanh trên không thêm nút Phát lại');
  assert.ok(js.includes('function openReplayDialog') && js.includes("$('ledSysReplay').onclick") && js.includes('rpOnMode(UI_MODES.includes(m)'), 'có hộp thoại + hook chế độ');
  const blk = js.slice(js.indexOf('function openReplayDialog'), js.indexOf("$('ledSysReplay').onclick"));
  const calls = [...blk.matchAll(/bridge\.call\('(\w+)'/g)].map(m => m[1]); assert.deepEqual([...new Set(calls)].sort(), ['getReplay', 'replayStop', 'setReplay'], 'hộp chỉ gọi 2 lệnh cài đặt + nút Dừng phát lại: ' + calls);
  const dl = js.slice(js.indexOf('async function rpDeliver'), js.indexOf('function openReplayDialog')); assert.ok(/bridge\.call\('replayPlay'/.test(dl) && /arrayBuffer\(\)/.test(dl), '21R.4: rpDeliver đổi Blob -> ArrayBuffer rồi gọi replayPlay');
  assert.ok(!/mixerCut|mixerTake|pause|resume|enqueue|changeVolume|skip/.test(blk), 'không đụng nhạc / hàng đợi (R11)');
  assert.ok(/rbInst|rpInst/.test(js) && /window\.getReplayBuffer\(rpOnStop\)/.test(js), 'dùng bộ đệm dùng chung getReplayBuffer');
  assert.ok(!/localStorage/.test(blk), 'tick bật bộ đệm không được lưu (mặc định TẮT mỗi lần mở app)');
  assert.ok(/\.rpdlg\{/.test(css) && /\.rpbtns\{/.test(css), 'có kiểu giao diện');
  for (const w of ['rpOnStop', 'rpOnMode']) assert.ok(js.includes('function ' + w), w);
  assert.ok(/rpModeStop/.test(js), 'rời FULL tự tắt có nhãn riêng');
  for (const f of ['main/server.js', 'web/app.js']) assert.ok(!/getReplay|setReplay|replayBuf|replayRate|ledSysReplay|ReplayUI|replayPlay|replayStop|replaycmd/.test(read(f)), f + ': điện thoại không có đường vào (nút "Hát lại" cũ của điện thoại là phát lại BÀI HÁT, không liên quan)');
}
console.log('21R.3 logic hộp Phát lại (hằng số khớp main/bộ đệm, chỉ số bộ đệm, điểm đánh dấu, 4 nút mờ/bật, thông báo, nối giao diện R2/R7/R11): đạt');
console.log('replayui-test: ĐẠT');

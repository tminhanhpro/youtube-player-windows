'use strict';
// 21P.5 — test tổng Phát trực tiếp (node, không cần Electron/mạng/ffmpeg): tài liệu không lệch code, hằng số khớp giữa main / giao diện / hướng dẫn,
// khoá luồng không lọt ra ngoài (thử bằng bộ mã hoá giả), Về mặc định và file Dự án không đụng tới, không nút mới ở thanh trên (R2),
// điện thoại không có đường vào, đủ test Phát trực tiếp nằm trong chuỗi check / check:ui.
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const g = read('HUONG_DAN_WINDOWS.md'), pkg = JSON.parse(read('package.json'));
const LC = require('../main/liveconf'), CMD = require('../main/livecmd'), LS = require('../main/livesink'), UI = require('../renderer/liveui'), SR = require('../main/settingsreset');

// 1) tiến độ: GĐ21P đã xong, nêu đủ 21P.1–21P.5; dòng GĐ21 nói Phát trực tiếp xong, còn MIDI / mật khẩu / cập nhật
const lines = g.split('\n');
const line = lines.find(l => /^- \[x\] GĐ21P \(xong\)/.test(l)); assert.ok(line, 'tiến độ có dòng GĐ21P đã đánh dấu xong');
for (const w of ['21P.1', '21P.2', '21P.3', '21P.4', '21P.5', '**500–20000**', '**4500**', 'safeStorage', 'libx264', '5 lần', '16 MB', 'Dự án', 'điện thoại không có đường vào',
  'liveconf-test', 'livecmd-test', 'livesink-test', 'livestream-test', 'liveui-test', 'live-doc-test', 'livestream-ui-test', 'liveui-dlg-ui-test'])
  assert.ok(line.includes(w), 'dòng tiến độ GĐ21P nhắc tới: ' + w);
assert.ok(!lines.some(l => /^- \[ \] GĐ21P/.test(l)) && !/Còn lại: 21P/.test(g) && !/GĐ21P \(đang làm\)/.test(g), 'không còn chữ nói Phát trực tiếp dang dở');
const l21 = lines.find(l => /^- \[[ x]\] GĐ21 \(/.test(l));
assert.ok(l21 && l21.startsWith('- [ ] GĐ21 (') && l21.includes('Phát trực tiếp đã xong') && l21.includes('Phát lại (Replay) đã xong') && l21.includes('Ghi hình đã xong') && l21.includes('Tự chạy đã xong') && l21.includes('21L.1–21L.4'), 'dòng GĐ21 nói Long View, Tự chạy, Ghi hình, Phát lại, Phát trực tiếp xong');
assert.ok(/Các mục khác của GĐ21 \(phím tắt MIDI, mật khẩu điều khiển, cập nhật phần mềm/.test(l21) && l21.includes('chưa làm'), 'danh sách mục chưa làm chỉ còn MIDI, mật khẩu, cập nhật');
assert.ok(!/Các mục khác của GĐ21 \((Phát trực tiếp|Replay|Ghi hình|Tự chạy)/.test(g), 'danh sách mục chưa làm không còn Phát trực tiếp');
assert.ok(lines.some(l => /^- \[x\] GĐ21A \(xong\)/.test(l)) && lines.some(l => /^- \[x\] GĐ21G \(xong\)/.test(l)) && lines.some(l => /^- \[x\] GĐ21R \(xong\)/.test(l)) && g.includes('- [x] GĐ20 (xong)'), 'GĐ21A, GĐ21G, GĐ21R, GĐ20 còn nguyên');
const plan = read('docs/update_windows.md');
assert.ok(/- \[x\] 21P\.5 /.test(plan) && !/- \[ \] 21P\./.test(plan), 'tài liệu kế hoạch đánh dấu xong 21P.1–21P.5');

// 2) mục hướng dẫn + con số = hằng số trong code
const i = g.indexOf('## Phát trực tiếp (phát màn LED lên YouTube Live)'); assert.ok(i >= 0, 'có mục Phát trực tiếp');
const sec = g.slice(i, g.indexOf('\n## ', i + 5));
assert.equal(LC.KBPS_MIN, 500); assert.equal(LC.KBPS_MAX, 20000); assert.equal(LC.KBPS_DEF, 4500); assert.deepEqual([...LC.FPS_LIST], [24, 25, 30, 50, 60]); assert.equal(LC.FPS_DEF, 30);
assert.equal(LC.KEY_MIN, 4); assert.equal(LC.KEY_MAX, 100); assert.equal(LC.SERVER, 'rtmp://a.rtmp.youtube.com/live2');
assert.equal(UI.KBPS_MIN, LC.KBPS_MIN, 'giao diện khớp main (kbps nhỏ nhất)'); assert.equal(UI.KBPS_MAX, LC.KBPS_MAX, 'giao diện khớp main (kbps lớn nhất)'); assert.equal(UI.KBPS_DEF, LC.KBPS_DEF);
assert.deepEqual([...UI.FPS_LIST], [...LC.FPS_LIST]); assert.equal(UI.FPS_DEF, LC.FPS_DEF); assert.equal(UI.KEY_MIN, LC.KEY_MIN); assert.equal(UI.KEY_MAX, LC.KEY_MAX);
assert.equal(LS.BACKOFF.length, 5); assert.equal(UI.RETRY_MAX, LS.BACKOFF.length, 'giao diện khớp main (số lần nối lại)'); assert.deepEqual([...LS.BACKOFF], [2000, 4000, 8000, 15000, 30000]);
assert.equal(LS.STABLE_MS, 30000); assert.equal(LS.STOP_WAIT_MS, 4000); assert.equal(LS.IDLE_MS, 15000); assert.equal(LS.MAX_BACKLOG, 16 * 1024 * 1024);
assert.equal(CMD.RES_MAX_W, 1920); assert.equal(CMD.RES_MAX_H, 1080); assert.equal(CMD.AUDIO_KBPS, 128); assert.equal(CMD.GOP_SEC, 2);
assert.equal(CMD.load(0.95), 'ok'); assert.equal(CMD.load(0.94), 'slow'); assert.equal(CMD.load(0.8), 'slow'); assert.equal(CMD.load(0.79), 'bad', 'ngưỡng 0,95× / 0,8× đúng như hướng dẫn');
assert.ok(/SLICE_MS = 1000\b/.test(read('renderer/livestream.js')) && /vp8/.test(read('renderer/livestream.js')) && /opus/.test(read('renderer/livestream.js')), 'mảnh WebM vp8 + opus 1 giây');
assert.ok(/'live'/.test(read('renderer/livestream.js')), 'bộ phát dùng nguồn capture chung với owner live');
for (const w of ['LED ▾ → Phát trực tiếp…', '**Esc**', '**ĐÓNG**', 'đóng hộp không dừng phát', '**LƯU KHOÁ**', '**Xoá khoá**', '**BẮT ĐẦU PHÁT**', '**DỪNG PHÁT**', '**Chọn…**', '**Tự tìm**', '**Kiểm tra**',
  'ffmpeg.exe', 'không đóng gói ffmpeg'.replace('không đóng gói ffmpeg', '**không đóng gói ffmpeg**'), 'GPL', '**bí mật**'.replace('**bí mật**', 'BÍ MẬT'), '4–100 ký tự', '`safeStorage`', 'không bao giờ hiện lại', 'không lưu', 'chữ rõ',
  '`rtmp://a.rtmp.youtube.com/live2`', '**0,5 đến 20**', '**4,5**', '**24 / 25 / 30 / 50 / 60**', '**30**', '≈ 1,94 GB dữ liệu tải lên mỗi giờ', 'chỉ áp dụng từ lần phát sau', '1920×1080', '**mỗi 2 giây**', '**128 kbps**',
  'file đã chọn → thư mục `bin` của app → PATH', 'không âm thầm dùng ffmpeg khác', 'H.264 + AAC', 'chặn sớm', 'Đang dừng', '● Đang kết nối tới YouTube…', '● ĐANG PHÁT 1:15', '● Mất kết nối, đang nối lại (lần 2/5)',
  '**4 giây**', 'chưa từng lên sóng', 'dừng ngay và báo lý do', '**nối lại tối đa 5 lần**', '**2 · 4 · 8 · 15 · 30 giây**', '**30 giây**', '**0,95×**', '**0,8×**', '**16 MB**', 'Máy không mã hoá kịp',
  'phần đen', 'tiếng hệ thống Windows', 'loopback', 'không có tiếng từ máy', 'KARAOKE', 'SMIX', 'Đã dừng phát trực tiếp vì rời chế độ FULL', '**15 giây**', 'tắt app',
  'settings.json', '`***`', 'file Dự án', 'không có đường vào', 'cùng một luồng', 'Ghi hình', 'Phát lại', 'nặng máy', 'không có đường nào từ điện thoại', 'không đụng nhạc và hàng đợi', 'không đi theo file Dự án', 'Về mặc định', '**Phát trực tiếp (21P) đã xong.**'])
  assert.ok(sec.includes(w), 'mục Phát trực tiếp nêu: ' + w);
for (const w of ['liveconf-test', 'livecmd-test', 'livesink-test', 'livestream-test', 'liveui-test', 'live-doc-test', 'livestream-ui-test', 'liveui-dlg-ui-test'])
  assert.ok(sec.includes(w), 'mục Phát trực tiếp liệt kê test: ' + w);
// ví dụ và thông báo trong hướng dẫn = chữ thật của giao diện
assert.ok(UI.uploadHint(4.5).startsWith('≈ 1,94 GB dữ liệu tải lên mỗi giờ'), 'ví dụ ước tính dữ liệu đúng với 4,5 Mbps');
assert.equal(UI.stateText({ running: false }, {}, false).text, 'Đang dừng'); assert.equal(UI.stateText({ running: true }, { status: 'connecting' }, false).text, '● Đang kết nối tới YouTube…');
assert.equal(UI.stateText({ running: true }, { status: 'retrying', retries: 2, maxRetry: 5 }, false).text, '● Mất kết nối, đang nối lại (lần 2/5)'); assert.ok(UI.stateText({ running: true }, { status: 'live', ms: 75000 }, false).text.startsWith('● ĐANG PHÁT'));
assert.ok(UI.endText({ why: 'mode', ms: 1000 }).text.startsWith('Đã dừng phát trực tiếp vì rời chế độ FULL'), 'chữ rời FULL khớp hướng dẫn');
assert.equal(UI.keyState({ hasKey: true, canEncrypt: true }).text, 'Đã lưu khoá luồng (đã mã hoá, không hiển thị lại)'); assert.ok(sec.includes('Đã lưu khoá luồng (đã mã hoá, không hiển thị lại)'));
assert.ok(/Máy không mã hoá kịp/.test(LS.END_TEXT.overflow), 'lý do dồn 16 MB khớp hướng dẫn');
// ba lưu ý trong hộp khớp hướng dẫn (+1 khi không có tiếng loopback)
const warns = UI.warnings({ noAudio: true }); assert.equal(warns.length, 4, '3 lưu ý cố định + 1 khi không có tiếng loopback'); assert.equal(UI.warnings({}).length, 3);
assert.ok(/YouTube Studio/.test(warns[0]) && /BÍ MẬT/.test(warns[1]) && /tiếng hệ thống Windows/.test(warns[2]) && /phần đen/.test(warns[2]) && /loopback/.test(warns[3]), 'chữ lưu ý trong hộp khớp các ý trong hướng dẫn');
assert.ok(/không bao giờ hiện lại/.test(warns[1]) && /không đưa vào file Dự án/.test(warns[1]), 'lưu ý nói rõ khoá không hiện lại / không vào Dự án');

// 3) KHOÁ LUỒNG không lọt ra ngoài (thử hành vi thật bằng bộ mã hoá giả)
(async () => {
  const fakeEnc = t => Buffer.from(t.split('').reverse().join('') + '#').toString('base64'), fakeDec = b => Buffer.from(b, 'base64').toString().slice(0, -1).split('').reverse().join('');
  const st = { live: null };
  const lc = LC.createLiveConfig({ get: () => st.live, set: v => { st.live = JSON.parse(JSON.stringify(v)); }, crypt: { available: () => true, encrypt: fakeEnc, decrypt: fakeDec },
    pickFile: async () => '', exists: () => true, isLive: () => false });
  const KEY = 'zq81-secret-KEY_4455-abcd';
  const r = await lc.setKey(KEY); assert.ok(r.ok, 'lưu khoá được');
  assert.ok(!JSON.stringify(r).includes(KEY) && !JSON.stringify(lc.get()).includes(KEY) && !JSON.stringify(lc.get()).includes('keyEnc'), 'giá trị trả về giao diện không chứa khoá / khoá mã hoá');
  assert.equal(lc.get().hasKey, true);
  assert.ok(!JSON.stringify(st.live).includes(KEY), 'cái ghi vào settings không chứa chữ rõ của khoá'); assert.ok(st.live.keys.youtube && st.live.keys.youtube !== KEY, 'chỉ lưu bản mã hoá');
  assert.equal(lc.takeKey(), KEY, 'chỉ main lấy lại được khoá');
  assert.ok(!lc.redact('lỗi rtmp://a.rtmp.youtube.com/live2/' + KEY + ' bị từ chối').includes(KEY), 'redact che khoá trong mọi chuỗi');
  assert.ok(!CMD.describe(CMD.buildArgs({ kbps: 4500, fps: 30, audio: 'input', key: KEY })).includes(KEY), 'describe (log / hiện lỗi) luôn che khoá');
  const stNo = { live: null }, lcNo = LC.createLiveConfig({ get: () => stNo.live, set: v => { stNo.live = v; }, crypt: { available: () => false, encrypt: fakeEnc, decrypt: fakeDec }, pickFile: async () => '', exists: () => true, isLive: () => false });
  const rn = await lcNo.setKey(KEY); assert.ok(!rn.ok && rn.why === 'nosafe' && !JSON.stringify(stNo.live || {}).includes(KEY), 'máy không mã hoá được thì từ chối lưu, không rơi về chữ rõ');
  // takeKey chỉ cho main: không có trong `methods`, giao diện, preload, điện thoại
  const mainJs = read('main/main.js');
  assert.ok(!/^\s+\w+:[^\n]*takeKey/m.test(mainJs), 'không lệnh nào trong methods trả khoá');
  for (const f of ['renderer/dashboard.js', 'renderer/liveui.js', 'renderer/livestream.js', 'main/preload.js', 'main/server.js', 'web/app.js']) assert.ok(!/takeKey|keyEnc/.test(read(f)), f + ' không đụng khoá luồng');
  for (const m of ['getLive', 'setLive', 'liveSetKey', 'liveClearKey', 'livePickFfmpeg', 'liveResetFfmpeg', 'liveCheck', 'liveStart', 'liveChunk', 'liveStop', 'liveState', 'liveLog']) assert.ok(mainJs.includes(m + ':'), 'main có lệnh ' + m);

  // 4) Về mặc định và Dự án không đụng Phát trực tiếp; chuẩn hoá đúng như hướng dẫn
  assert.ok(SR.KEPT.includes('live') && !SR.KEYS.includes('live'), 'Về mặc định không đụng cài đặt Phát trực tiếp');
  for (const f of ['main/project.js', 'main/projectio.js', 'main/projectpack.js']) assert.ok(!/\blive\b|keyEnc/.test(read(f).replace(/liveOf|getLive|decks\.live/g, '')), f + ' không chứa cài đặt Phát trực tiếp (đúng như hướng dẫn)');
  assert.deepEqual(LC.normLive(null), { kbps: 4500, fps: 30, ffmpeg: '', target: 'youtube', customUrl: '', keys: { youtube: '', facebook: '', custom: '' } }); assert.equal(LC.normLive({ kbps: 1 }).kbps, 500); assert.equal(LC.normLive({ kbps: 99999 }).kbps, 20000); assert.equal(LC.normLive({ fps: 29 }).fps, 30);
  assert.equal(LC.normKey('rtmp://a.rtmp.youtube.com/live2/abcd-efgh-ijkl'), 'abcd-efgh-ijkl'); assert.equal(LC.normKey('abc'), ''); assert.equal(LC.normKey('x'.repeat(101)), '');

  // 5) menu LED có mục Phát trực tiếp…; KHÔNG nút mới ở thanh trên (R2); điện thoại không có đường vào
  assert.ok(/\| \*\*Phát trực tiếp…\*\* \|/.test(g), 'bảng menu LED có dòng Phát trực tiếp…');
  const html = read('renderer/dashboard.html'), js = read('renderer/dashboard.js'), srv = read('main/server.js');
  assert.ok(html.includes('id="ledSysLive"') && html.includes('<b>Phát trực tiếp…</b>') && html.includes('<script src="liveui.js">') && html.includes('<script src="livestream.js">'), 'menu LED có mục Phát trực tiếp… và nạp liveui / livestream');
  const topS = html.indexOf('<header class="top">'), topE = html.indexOf('</header>', topS); assert.ok(topS >= 0 && topE > topS);
  assert.ok(!/id="(liveBtn|goLiveBtn|btnLive|ledLive|streamBtn)"/.test(html) && !/ledSysLive/.test(html.slice(topS, topE)), 'không có nút Phát trực tiếp riêng ở thanh trên (R2)');
  for (const w of ['BẮT ĐẦU PHÁT', 'DỪNG PHÁT', 'LƯU KHOÁ', 'Xoá khoá', 'Chọn…', 'Tự tìm', 'Kiểm tra', 'Chất lượng mới áp dụng từ lần phát sau', 'Số khung hình mới áp dụng từ lần phát sau', 'Đang phát: dừng phát rồi mới đổi khoá luồng', 'Đã lưu khoá luồng (mã hoá). Khoá không hiển thị lại.'])
    assert.ok(js.includes(w), 'giao diện có: ' + w);
  assert.ok(js.includes('type="password"') && js.includes("keyIn.value = ''"), 'ô khoá luồng là ô mật khẩu và được xoá ngay khi gửi');
  assert.ok(js.includes("lvOnMode(UI_MODES.includes(m) ? m : 'KARAOKE')"), 'rời FULL thì Phát trực tiếp tự dừng');
  assert.ok(!/live(Start|Chunk|Stop|State|Log|Check|SetKey|ClearKey|PickFfmpeg|ResetFfmpeg)|getLive|setLive/.test(srv), 'điện thoại (server.js) không có đường vào Phát trực tiếp');
  assert.ok(!/liveStart|liveChunk|liveStop|liveSetKey|getLive|setLive|Phát trực tiếp|khoá luồng/.test(read('web/app.js')), 'điện thoại (web/app.js) không có đường vào Phát trực tiếp');

  // 5b) U14.1e — mục «Nơi phát» khớp code: máy chủ ghim sẵn, 3 đích, lệnh cửa sổ chủ, khoá riêng từng đích, CHỜ BẠN THỬ
  const tsec = g.slice(g.indexOf('### Nơi phát: YouTube · Facebook · RTMP khác (U14.1)')); assert.ok(g.includes('### Nơi phát: YouTube · Facebook · RTMP khác (U14.1)'), 'có mục Nơi phát');
  const tsec2 = tsec.slice(0, tsec.indexOf('\n## ') > 0 ? tsec.indexOf('\n## ') : undefined);
  assert.deepEqual([...LC.TARGET_IDS], ['youtube', 'facebook', 'custom']); assert.equal(LC.TARGET_DEF, 'youtube');
  assert.ok(tsec2.includes('`' + LC.TARGETS.youtube.server + '`') && tsec2.includes('`' + LC.TARGETS.facebook.server + '`'), 'hướng dẫn nêu đúng máy chủ ghim sẵn của code');
  for (const t of UI.TARGETS) assert.ok(tsec2.includes('**' + t.name + '**'), 'hướng dẫn nêu đích: ' + t.name);
  for (const w of ['**Phát lên**', '**LƯU ĐỊA CHỈ**', '**Xoá địa chỉ**', '`rtmps://`', 'không gồm khoá luồng', 'riêng từng đích', '`safeStorage`', 'không bao giờ hiện lại', 'Đang phát thì không đổi được', 'CHỜ BẠN THỬ', 'bản quyền nhạc', 'live-target-test.js'])
    assert.ok(tsec2.includes(w), 'mục Nơi phát nêu: ' + w);
  assert.equal(LC.normServer('rtmps://live.example.com:443/app/'), 'rtmps://live.example.com:443/app'); assert.equal(LC.normServer('http://x.y/z'), ''); assert.equal(LC.normServer('rtmp://u@h/a'), ''); assert.equal(LC.normServer('rtmp://h/a?x=1'), ''); assert.equal(LC.normServer('rtmp://h/a b'), '', 'địa chỉ đúng như hướng dẫn: chỉ rtmp(s), không user@, ?, dấu cách');
  for (const m of ['liveSetTarget', 'liveSetCustomUrl', 'liveClearCustomUrl']) assert.ok(mainJs.includes(m + ':'), 'main có lệnh ' + m);
  assert.ok(!/liveSetTarget|liveSetCustomUrl|liveClearCustomUrl|takeServer/.test(srv) && !/liveSetTarget|liveSetCustomUrl|takeServer/.test(read('web/app.js')), 'điện thoại không có đường vào đổi đích / địa chỉ');
  for (const f of ['main/project.js', 'main/projectio.js', 'main/projectpack.js']) assert.ok(!/customUrl|liveSetTarget/.test(read(f)), f + ' không chứa đích phát / địa chỉ (không đi theo file Dự án)');
  assert.ok(!/takeServer|takeKey/.test(read('renderer/liveui.js')) && !/takeServer/.test(js), 'giao diện không lấy máy chủ/khoá chữ rõ');
  const pl = read('plan_updater_v2.md'); assert.ok(/- \[x\] \*\*U14\.1 — Chọn đích phát\./.test(pl) && /- \[x\] \*\*U14\.1[abcde] /.test(pl) && !/- \[ \] \*\*U14\.1[a-e] /.test(pl), 'plan tick U14.1 và 5 bước con');

  // 6) chuỗi check đủ test Phát trực tiếp (node + giao diện), file test có thật; test tài liệu chạy sau các test logic
  const chk = pkg.scripts.check.split(' && '), ui = pkg.scripts['check:ui'].split(' && ');
  const NODE_T = ['liveconf-test', 'livecmd-test', 'livesink-test', 'livestream-test', 'liveui-test', 'live-doc-test'], UI_T = ['livestream-ui-test', 'liveui-dlg-ui-test'];
  for (const t of NODE_T) { assert.ok(chk.includes('node scripts/' + t + '.js'), 'npm run check có ' + t); assert.ok(fs.existsSync(path.join(__dirname, t + '.js')), t + ' có file'); }
  for (const t of UI_T) { assert.ok(ui.includes('node scripts/' + t + '.js'), 'npm run check:ui có ' + t); assert.ok(fs.existsSync(path.join(__dirname, t + '.js')), t + ' có file'); }
  for (const t of NODE_T.slice(0, -1)) assert.ok(chk.indexOf('node scripts/live-doc-test.js') > chk.indexOf('node scripts/' + t + '.js'), 'test tài liệu chạy sau ' + t);
  assert.ok(chk.indexOf('node scripts/liveconf-test.js') > chk.indexOf('node scripts/replay-doc-test.js'), 'chuỗi Phát trực tiếp nằm sau chuỗi Phát lại');
  assert.equal(new Set(chk).size, chk.length, 'chuỗi check không có test trùng'); assert.equal(new Set(ui).size, ui.length, 'chuỗi check:ui không có test trùng');

  console.log('21P.5 Phát trực tiếp (test tổng): tiến độ GĐ21P xong + hướng dẫn khớp hằng số code (0,5–20 Mbps mặc định 4,5, 24–60 khung hình mặc định 30, khoá 4–100 ký tự, nối lại 5 lần 2·4·8·15·30 giây, dừng cứng 4 giây, dồn 16 MB, ngưỡng 0,95×/0,8×, ≤ 1920×1080), khoá luồng không lọt ra giao diện / settings / log, Về mặc định và file Dự án không đụng tới, không nút mới ở thanh trên, điện thoại không có đường vào, đủ 6 test trong check + 2 trong check:ui: đạt');
})().catch(e => { console.error(e); process.exit(1); });

'use strict';
// UX.12b-1 — hướng dẫn lần đầu (logic thuần): chuẩn hoá (R4), máy mới / người dùng cũ, «chỉ hiện một lần», KARAOKE không bao giờ (R15),
// bỏ qua / xem lại, bước nhắm vào phần tử không hiện thì bị bỏ, nối Store/Settings/KEPT/IPC; là của MÁY (không theo Dự án, không bị Về mặc định đụng, không có trên remote).
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const O = require('../renderer/onboard');
const { Store, Settings } = require('../main/store');
const SR = require('../main/settingsreset'), P = require('../main/project');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

// 1) mặc định + chuẩn hoá: rác -> an toàn, không ném lỗi
const D = O.defaults(); assert.deepEqual(D, { v: 1, status: null, step: 0, at: null });
for (const bad of [undefined, null, 5, 'x', [], {}, { status: 'lạ' }, { status: 7 }, { status: null, step: 9 }]) assert.deepEqual(O.normalize(bad), D, JSON.stringify(bad));
assert.deepEqual(O.normalize({ status: 'finished', step: 4.9, at: '2026-12-06T01:00:00Z' }), { v: 1, status: 'finished', step: 4, at: '2026-12-06T01:00:00.000Z' });
assert.equal(O.normalize({ status: 'shown', step: 999 }).step, O.MAX_STEP, 'step bị chặn trên');
assert.equal(O.normalize({ status: 'shown', step: -3 }).step, 0); assert.equal(O.normalize({ status: 'shown', at: 'không phải ngày' }).at, null);
assert.deepEqual(O.normalize(O.normalize({ status: 'skipped', step: 2 })), O.normalize({ status: 'skipped', step: 2 }), 'chuẩn hoá hai lần = một lần');

// 2) máy mới / người dùng cũ
const fresh = O.markFresh(null, new Date('2026-12-06T02:00:00Z'));
assert.equal(fresh.status, 'pending'); assert.equal(fresh.at, '2026-12-06T02:00:00.000Z');
assert.equal(O.markFresh({ status: 'finished' }).status, 'finished', 'đã có kết cục thì không bị đè thành pending');
assert.equal(O.decide(fresh, 'FULL'), 'tour'); assert.equal(O.decide(fresh, 'SMIX'), 'tour'); assert.equal(O.decide(fresh, 'KMIX'), 'tour', "'KMIX' cũ = SMIX");
assert.equal(O.decide(null, 'FULL'), 'ask', 'người dùng cũ (chưa ghi gì) -> hỏi, không ép');
assert.equal(O.decide(undefined, 'SMIX'), 'ask');

// 3) KARAOKE không bao giờ (R15), chế độ lạ cũng không
for (const st of [null, fresh, { status: 'asked' }, { status: 'finished' }]) for (const m of ['KARAOKE', 'karaoke', '', null, undefined, 'XYZ', 5]) assert.equal(O.decide(st, m), 'none', JSON.stringify(st) + ' @ ' + m);
assert.equal(O.canReplay('KARAOKE'), false); assert.equal(O.canReplay('FULL'), true); assert.equal(O.canReplay('KMIX'), true); assert.equal(O.canReplay('lạ'), false);

// 4) «chỉ hiện một lần»: đã hiện thì không tự hiện lại, kể cả khi tắt app giữa chừng
{
  let s = O.begin(fresh, 'tour', new Date('2026-12-06T02:01:00Z')); assert.equal(s.status, 'shown'); assert.equal(O.decide(s, 'FULL'), 'none', 'đã bắt đầu = không hiện lại');
  s = O.finish(s, 'finished', 4); assert.equal(s.status, 'finished'); assert.equal(s.step, 4); assert.equal(O.decide(s, 'FULL'), 'none');
  let a = O.begin(null, 'ask'); assert.equal(a.status, 'asked'); assert.equal(O.decide(a, 'FULL'), 'none', 'đã hỏi rồi thì không hỏi lại');
  assert.equal(O.finish(a, 'declined').status, 'declined'); assert.equal(O.decide(O.finish(a, 'declined'), 'SMIX'), 'none');
  assert.equal(O.begin(null, 'tour').status, null, 'begin tour không đổi trạng thái máy cũ'); assert.equal(O.begin(fresh, 'ask').status, 'pending', 'begin ask không đổi máy mới');
  assert.equal(O.begin(null, 'lạ').status, null);
}

// 5) bỏ qua · xem lại: xem lại bằng tay không đổi «đã xem xong»; «Để sau» chỉ hợp lệ với câu hỏi
{
  const done = O.finish(O.begin(fresh, 'tour'), 'finished', 4);
  assert.equal(O.finish(done, 'skipped', 1).status, 'finished', 'xem lại rồi bỏ qua không hạ xuống skipped');
  assert.equal(O.begin(done, 'tour').status, 'finished', 'xem lại không đổi trạng thái đã lưu');
  assert.equal(O.finish(O.begin(fresh, 'tour'), 'skipped', 1).status, 'skipped');
  assert.equal(O.finish({ status: 'shown' }, 'declined').status, 'shown', '«Để sau» không áp cho hướng dẫn đang chạy');
  assert.equal(O.finish(fresh, 'lạ', 2).status, 'pending', 'kết cục lạ -> không đổi');
  assert.equal(O.finish(O.begin(null, 'ask'), 'finished', 99).step, O.MAX_STEP);
}

// 6) kế hoạch 5 bước: đúng thứ tự bản phác, bước nhắm phần tử không hiện thì bỏ, luôn còn ít nhất bước «tìm lệnh»
assert.deepEqual(O.STEPS.map(s => s.id), ['mode', 'show', 'go', 'prep', 'palette']);
{
  const all = O.plan(() => true); assert.equal(all.length, 5); assert.deepEqual(all.map(s => [s.n, s.of]), [[1, 5], [2, 5], [3, 5], [4, 5], [5, 5]]);
  // S11.7e: hàng cũ ẩn mà có chỗ thay thế thì vẫn đủ bước, chỉ vào chỗ thay thế
  const alt = O.plan(sel => sel !== '#goBar' && sel !== '#showBar'); assert.deepEqual(alt.map(s => [s.id, s.target]), [['mode', '#modeBtn'], ['show', '#cmdBar'], ['go', '#cmdMore'], ['prep', '#prepBtn'], ['palette', null]]);
  const noGo = O.plan(sel => sel !== '#goBar' && sel !== '#cmdMore'); assert.deepEqual(noGo.map(s => s.id), ['mode', 'show', 'prep', 'palette']); assert.deepEqual(noGo.map(s => s.n), [1, 2, 3, 4]); assert.ok(noGo.every(s => s.of === 4));
  const none = O.plan(() => false); assert.deepEqual(none.map(s => s.id), ['palette'], 'bước không có target luôn còn');
  assert.equal(O.plan().length, 5, 'không truyền hàm = hiện hết');
  for (const s of O.STEPS) { assert.ok(s.title.length > 3 && s.text.length > 20 && s.text.length < 260, s.id + ' có chữ, không quá dài'); assert.ok(s.target === null || /^#[A-Za-z]\w*$/.test(s.target), s.id + ' target là #id hoặc null'); }
  assert.ok(Object.isFrozen(O.STEPS) && Object.isFrozen(O.STEPS[0]), 'bảng bước đóng băng');
  // mọi #id được chỉ vào có thật trong dashboard.html
  const html = read('renderer/dashboard.html'); for (const s of O.STEPS) if (s.target) assert.ok(html.includes('id="' + s.target.slice(1) + '"'), s.target + ' có trong dashboard.html');
}
assert.deepEqual([O.move(0, 1, 5), O.move(3, 1, 5), O.move(4, 1, 5), O.move(2, -1, 5), O.move(0, -1, 5), O.move(0, 1, 0), O.move('x', 1, 3)], [1, 4, -1, 1, 0, -1, 1]);
assert.ok(O.ASK.title && O.ASK.yes && O.ASK.no && O.ASK.text.length < 300);

// 7) Store/Settings: máy mới được đánh dấu, đọc lại đúng; rác -> mặc định
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'onb-'));
  const s1 = new Store(dir); assert.equal(s1.fresh, true, 'chưa có settings.json = máy mới');
  const st1 = new Settings(s1); assert.deepEqual(st1.onboarding, D, 'chưa lưu = mặc định (người dùng cũ sẽ được hỏi)');
  st1.onboarding = O.markFresh(null); assert.equal(st1.onboarding.status, 'pending'); s1.flush();
  const s2 = new Store(dir); assert.equal(s2.fresh, false, 'lần mở sau: file đã có = không còn «mới»'); assert.equal(new Settings(s2).onboarding.status, 'pending', 'pending được nhớ qua lần mở sau (chưa vào FULL thì chưa hiện)');
  const st2 = new Settings(s2); st2.onboarding = 'rác'; assert.deepEqual(st2.onboarding, D, 'rác -> mặc định');
  const old = fs.mkdtempSync(path.join(os.tmpdir(), 'onb-')); fs.writeFileSync(path.join(old, 'settings.json'), JSON.stringify({ uiMode: 'FULL' }));
  const so = new Store(old); assert.equal(so.fresh, false, 'có settings.json từ bản trước = người dùng cũ'); assert.equal(O.decide(new Settings(so).onboarding, 'FULL'), 'ask');
  const broken = fs.mkdtempSync(path.join(os.tmpdir(), 'onb-')); fs.writeFileSync(path.join(broken, 'settings.json'), '{hỏng'); assert.equal(new Store(broken).fresh, false, 'file hỏng vẫn là máy cũ (không ép hướng dẫn)');
}
assert.ok(Object.getOwnPropertyDescriptor(Settings.prototype, 'onboarding'), 'Settings có getter');

// 8) của MÁY: không đi theo Dự án, không bị «Về mặc định» đụng, không nằm trong file dự án/gói
assert.ok(SR.KEPT.includes('onboarding') && !SR.KEYS.includes('onboarding'), 'Về mặc định không đụng'); assert.ok(!P.KEYS.includes('onboarding'), 'không đi theo file Dự án');
for (const f of ['main/project.js', 'main/projectpack.js', 'main/projectio.js']) assert.ok(!read(f).includes('onboarding'), f + ' không nhắc tới onboarding');

// 9) IPC: chỉ ở cửa sổ chủ (ctl), KHÔNG có trên remote; KARAOKE không hiện (decide theo uiMode)
{
  const m = read('main/main.js');
  for (const k of ['onboardingGet', 'onboardingBegin', 'onboardingFinish']) assert.ok(new RegExp('^\\s*' + k + ':', 'm').test(m), 'ctl có ' + k);
  assert.ok(/onboard\.decide\(settings\.onboarding, settings\.uiMode\)/.test(m), 'action tính theo chế độ hiện tại');
  assert.ok(/store\.fresh && store\.get\('onboarding', undefined\) === undefined/.test(m), 'chỉ máy mới được đánh dấu pending');
  const sv = read('main/server.js'); assert.ok(!/onboarding/i.test(sv), 'remote/điện thoại không có đường tới hướng dẫn');
}
// 10) logic thuần không đụng DOM/Electron/đĩa
{ const src = read('renderer/onboard.js'); assert.ok(!/\b(document|require\(['"](electron|fs)['"]\)|localStorage)\b/.test(src), 'onboard.js thuần'); }

// 11) UX.12b-2: vị trí khung sáng + thẻ chữ (thuần) và nối giao diện
{
  const V = { w: 1920, h: 1080 }, C = { w: 440, h: 200 };
  const R = (l, t, w, h) => ({ left: l, top: t, width: w, height: h });
  // hole: đệm 6, ép trong màn hình, rect rỗng/lạ -> null
  assert.deepEqual(O.hole(R(100, 50, 200, 40), 6, V), { left: 94, top: 44, width: 212, height: 52 });
  assert.deepEqual(O.hole(R(0, 0, 50, 20), 6, V), { left: 0, top: 0, width: 56, height: 26 }, 'sát mép: không tràn ra ngoài màn');
  assert.deepEqual(O.hole(R(1900, 1060, 100, 100), 6, V), { left: 1894, top: 1054, width: 26, height: 26 }, 'tràn mép phải/dưới thì cắt');
  for (const bad of [null, undefined, 5, 'x', {}, R(0, 0, 0, 10), R(0, 0, NaN, 10), R(10, 10, -5, 5)]) assert.equal(O.hole(bad, 6, V), null, 'rect lạ -> null');
  assert.equal(O.hole(R(1, 1, 10, 10), 6, { w: 0, h: 0 }), null, 'màn hình rỗng -> null');
  assert.equal(O.hole(R(1, 1, 10, 10), -3, V).width, 10, 'đệm âm -> 0');
  // place: dưới → trên → bên cạnh → giữa; luôn trong màn hình, không đè lên phần tử
  const inV = p => p.left >= 0 && p.top >= 0 && p.left + C.w <= V.w && p.top + C.h <= V.h;
  let p = O.place(R(100, 10, 200, 30), C, V); assert.equal(p.side, 'below'); assert.equal(p.top, 54); assert.equal(p.left, 8, 'căn giữa theo phần tử nhưng không ra ngoài lề trái'); assert.ok(inV(p));
  p = O.place(R(100, 1000, 1700, 60), C, V); assert.equal(p.side, 'above'); assert.equal(p.top, 1000 - 14 - 200); assert.ok(inV(p), 'hàng ở đáy màn → thẻ nằm trên');
  p = O.place(R(1800, 10, 100, 30), C, V); assert.equal(p.side, 'below'); assert.equal(p.left, 1920 - 440 - 8, 'phần tử sát mép phải → thẻ không tràn ra phải');
  p = O.place(R(10, 8, 300, 1064), C, V); assert.equal(p.side, 'right', 'phần tử cao gần hết màn → đặt bên phải'); assert.ok(inV(p) && p.left >= 10 + 300);
  p = O.place(R(1610, 8, 300, 1064), C, V); assert.equal(p.side, 'left', 'sát mép phải, cao hết màn → đặt bên trái'); assert.ok(inV(p) && p.left + C.w <= 1610);
  p = O.place(R(0, 0, 1920, 1080), C, V); assert.equal(p.side, 'center', 'phần tử phủ cả màn → giữa'); assert.ok(inV(p));
  p = O.place(null, C, V); assert.deepEqual(p, { left: 740, top: 440, side: 'center' }, 'không có phần tử → giữa màn hình');
  p = O.place(R(10, 10, 50, 20), { w: 5000, h: 5000 }, { w: 800, h: 600 }); assert.ok(p.left >= 0 && p.top >= 0, 'thẻ to hơn màn hình không ném lỗi, không âm');
  p = O.place('lạ', C, { w: NaN, h: undefined }); assert.equal(p.side, 'center', 'giá trị lạ -> an toàn (R4)');
  // nối giao diện
  const html = read('renderer/dashboard.html'), ui = read('renderer/onboardui.js'), css = read('renderer/dashboard.src.css'), rem = read('renderer/dashboard.css');
  assert.ok(html.indexOf('<script src="onboard.js"></script>') > 0 && html.indexOf('<script src="onboard.js"></script>') < html.indexOf('<script src="dashboard.js"></script>'), 'onboard.js nạp trước dashboard.js');
  assert.ok(html.indexOf('<script src="onboardui.js"></script>') > html.indexOf('<script src="commands.js"></script>'), 'onboardui.js nạp sau sổ lệnh');
  assert.ok(!/id="ob[A-Z]/.test(html), 'lớp hướng dẫn dựng bằng JS — không thêm nút vào dashboard.html (bảng kiểm kê nút không đổi, KARAOKE không có gì để ẩn)');
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(ui), 'chữ chèn bằng textContent');
  for (const k of ['onboardingGet', 'onboardingBegin', 'onboardingFinish']) assert.ok(ui.includes("'" + k + "'"), 'onboardui gọi ' + k);
  assert.ok(/O\.MODES\.includes\(curMode\(\)\)/.test(ui) && /inLive\(\)/.test(ui), 'chỉ FULL/SMIX và không khi ĐANG DIỄN (R15)');
  assert.ok(src_has(css, '.obcard') && src_has(rem, '.obcard') && src_has(rem, '.obhole'), 'CSS có ở .src.css và đã chạy px2rem (R7)');
  assert.ok(Number((css.match(/\.obroot\{[^}]*z-index:(\d+)/) || [])[1]) > 2600, 'lớp hướng dẫn nằm trên mọi hộp thoại hiện có (z-index > 2600)');
  function src_has(t, k) { return t.includes(k); }
  // UX.12b-3: «Xem lại hướng dẫn» (Cài đặt → Thông tin)
  const mainSrc = read('main/main.js'), dash = read('renderer/dashboard.js'), setj = read('renderer/settings.js');
  const i = mainSrc.indexOf('uiOnboardReplay: () =>'); assert.ok(i > 0, 'main.js có lệnh uiOnboardReplay');
  const blk = mainSrc.slice(i, mainSrc.indexOf('\n  },', i));
  assert.ok(/settings\.uiMode === 'KARAOKE'\) return false/.test(blk), 'KARAOKE: không làm gì (R15)');
  assert.ok(blk.indexOf('settingsMgr.close()') > 0 && blk.indexOf('settingsMgr.close()') < blk.indexOf("send('onboard-replay')"), 'đóng Cài đặt (modal) trước rồi mới báo cửa sổ chính');
  assert.ok(!/settings\.onboarding\s*=/.test(blk), 'xem lại KHÔNG tự ghi trạng thái hướng dẫn');
  assert.ok(/bridge\.on\('onboard-replay', \(\) => \{ if \(inKaraoke\(\)\) return;/.test(dash) && dash.includes("ytpOnboardUI.start('replay')"), 'dashboard nhận onboard-replay, KARAOKE bỏ qua');
  assert.ok(setj.includes("id: 'aboutTour'") && setj.includes("call('uiOnboardReplay')"), 'Thông tin có nút Xem lại hướng dẫn');
  for (const f of ['main/server.js', 'web/app.js', 'web/boot.js', 'web/index.html', 'main/controller.js']) assert.ok(!/uiOnboardReplay|onboard-replay/.test(read(f)), f + ' không có đường xem lại hướng dẫn từ điện thoại (R3)');
}

console.log('onboarding-test: OK');

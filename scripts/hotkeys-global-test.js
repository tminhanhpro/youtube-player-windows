'use strict';
// U17.3a (node) — lõi phím toàn cục: đổi phím sang kiểu Electron, kế hoạch (chỉ phím an toàn, gộp trùng), đăng ký/gỡ theo công tắc + focus,
// phím bị giữ/không hợp lệ không ném lỗi, mặc định TẮT, bản lưu trong store + KEPT.
const assert = require('assert'), fs = require('fs'), path = require('path');
const G = require('../main/hotkeysglobal'), H = require('../main/hotkeys');
let n = 0; const ok = (c, m) => { n++; assert.ok(c, m); }, eq = (a, b, m) => { n++; assert.deepStrictEqual(a, b, m); };

// ---- toElectronAccel
eq(G.toElectronAccel('Ctrl+Alt+Shift+F5'), 'Ctrl+Alt+Shift+F5'); eq(G.toElectronAccel('alt+q'), 'Alt+Q'); eq(G.toElectronAccel('F9'), 'F9');
eq(G.toElectronAccel('Ctrl+Num1'), 'Ctrl+num1'); eq(G.toElectronAccel('Alt+NumAdd'), 'Alt+numadd'); eq(G.toElectronAccel('Ctrl+NumDec'), 'Ctrl+numdec');
eq(G.toElectronAccel('Ctrl+Plus'), 'Ctrl+Plus'); eq(G.toElectronAccel('Ctrl+Up'), 'Ctrl+Up'); eq(G.toElectronAccel('Ctrl+,'), 'Ctrl+,');
for (const bad of ['', null, undefined, 5, 'Win+A', 'Ctrl+', 'Ctrl+Ctrl+A', 'A+B', 'Ctrl+@']) eq(G.toElectronAccel(bad), null, 'từ chối: ' + String(bad));

// ---- plan
const L = [
  { id: 'a', action: 'cut', arg: null, accel: 'Ctrl+Alt+X' },            // an toàn
  { id: 'b', action: 'fade', arg: null, accel: 'F9' },                   // F đứng một mình: an toàn
  { id: 'c', action: 'blackout', arg: null, accel: 'Q' },                // phím chữ trơn: không toàn cục
  { id: 'd', action: 'standby', arg: null, accel: 'Shift+Q' },           // Shift+chữ: không
  { id: 'e', action: 'clip-play', arg: { n: 1 }, accel: 'Ctrl+Alt+1' },  // cùng phím với f nhưng khác chế độ
  { id: 'f', action: 'smix-col', arg: { col: 1 }, accel: 'Ctrl+Alt+1' },
  { id: 'g', action: 'longview', arg: null, accel: 'Space' },            // trùng phím cố định -> không có hiệu lực -> không xuất hiện
  { id: 'h', action: 'ftb', arg: null, accel: 'Ctrl+Num2' }
];
const P = G.plan(L);
eq(P.groups.map(g => g.accel), ['Ctrl+Alt+X', 'F9', 'Ctrl+Alt+1', 'Ctrl+Num2'], 'chỉ phím an toàn, thứ tự theo danh sách');
eq(P.groups.find(g => g.accel === 'Ctrl+Alt+1').ids, ['e', 'f'], 'cùng tổ hợp (khác chế độ) chỉ đăng ký một lần');
eq(P.groups.find(g => g.accel === 'Ctrl+Num2').electron, 'Ctrl+num2');
eq(P.skipped.map(s => s.id), ['c', 'd'], 'phím chữ trơn / Shift+chữ bị bỏ khỏi toàn cục'); ok(P.skipped.every(s => s.why === 'NOT_GLOBAL'));
ok(!P.groups.some(g => g.accel === 'Space') && !P.skipped.some(s => s.id === 'g'), 'mục trùng phím cố định không có hiệu lực nên không xét');
eq(G.plan(null), { groups: [], skipped: [] }); eq(G.plan('x'), { groups: [], skipped: [] }); eq(G.plan([{ action: 'nope', accel: 'F9' }]), { groups: [], skipped: [] }, 'mục hỏng bị bỏ');
{ const before = JSON.stringify(L); G.plan(L); eq(JSON.stringify(L), before, 'không sửa danh sách đầu vào'); }

// ---- isAppFocused (U17.3b): cửa sổ chủ / Cài đặt = «đang trong app»; cửa sổ khác thì không
{
  const main = { id: 'main' }, other = { id: 'tv' };
  eq(G.isAppFocused(null, main, ''), false, 'không cửa sổ nào được chọn'); eq(G.isAppFocused(undefined, main, ''), false);
  eq(G.isAppFocused(main, main, 'http://127.0.0.1:8080/ui/dashboard.html'), true, 'cửa sổ chủ');
  eq(G.isAppFocused(other, main, 'http://127.0.0.1:8080/ui/settings.html#hotkeys'), true, 'Cài đặt (đang bấm phím để gán)');
  eq(G.isAppFocused(other, main, 'http://127.0.0.1:8080/ui/settings.html'), true);
  eq(G.isAppFocused(other, main, 'http://127.0.0.1:8080/ui/tv.html'), false, 'cửa sổ Output/TV: không có bộ phân phối phím -> toàn cục vẫn chạy');
  eq(G.isAppFocused(other, main, 'http://127.0.0.1:8080/ui/kmix.html'), false);
  eq(G.isAppFocused(other, main, 'https://evil.example/ui/settings.html'), false, 'chỉ trang cục bộ'); eq(G.isAppFocused(other, main, 'http://127.0.0.1:8080/ui/settings.html.evil'), false);
  eq(G.isAppFocused(other, null, ''), false); eq(G.isAppFocused(other, main, 5), false);
}

// ---- createGlobal với globalShortcut giả
function fakeGs(o) {
  o = o || {}; const reg = new Map(), calls = [];
  return {
    reg, calls,
    register(a, cb) { calls.push(['register', a]); if (o.throwOn && o.throwOn.includes(a)) throw new Error('bad'); if (o.takenBy && o.takenBy.includes(a)) return false; reg.set(a, cb); return true; },
    unregister(a) { calls.push(['unregister', a]); reg.delete(a); },
    unregisterAll() { calls.push(['unregisterAll']); reg.clear(); }
  };
}
assert.throws(() => G.createGlobal({}), /globalShortcut/); n++; assert.throws(() => G.createGlobal({ gs: {} }), /globalShortcut/); n++;
{
  const gs = fakeGs(), fired = [], g = G.createGlobal({ gs, fire: a => fired.push(a) });
  eq(g.status(), { enabled: false, focused: false, active: false, registered: [], failed: [], skipped: [] }, 'chưa gọi gì: trạng thái rỗng');
  // mặc định TẮT: enabled=false -> không đăng ký gì
  let st = g.sync(L, false, false); eq(gs.calls, [], 'công tắc tắt: không đụng Windows'); eq(st.active, false); eq(st.enabled, false);
  // bật + app không được chọn -> đăng ký
  st = g.sync(L, true, false); eq(gs.calls.map(c => c[1]), ['Ctrl+Alt+X', 'F9', 'Ctrl+Alt+1', 'Ctrl+num2']); eq(st.registered, ['Ctrl+Alt+X', 'F9', 'Ctrl+Alt+1', 'Ctrl+Num2']); eq(st.active, true);
  eq(st.skipped.map(s => s.id), ['c', 'd']);
  // bấm phím -> gửi accel chuẩn (không phải chuỗi Electron)
  gs.reg.get('Ctrl+num2')(); gs.reg.get('Ctrl+Alt+1')(); eq(fired, ['Ctrl+Num2', 'Ctrl+Alt+1'], 'fire nhận phím chuẩn của app');
  // đồng bộ lại y hệt: không đăng ký lại
  gs.calls.length = 0; g.sync(L, true, false); eq(gs.calls, [], 'không đổi gì thì không gọi lại');
  // app được chọn -> gỡ hết (gõ chữ trong app không bị cướp, phím không chạy hai lần)
  st = g.sync(L, true, true); eq(gs.reg.size, 0, 'đang đứng trong app: gỡ sạch'); eq(st.active, false); eq(st.focused, true); eq(st.enabled, true);
  // rời app -> đăng ký lại
  st = g.sync(L, true, false); eq(gs.reg.size, 4); eq(st.active, true);
  // xoá bớt một phím -> chỉ gỡ phím đó
  gs.calls.length = 0; g.sync(L.filter(x => x.id !== 'b'), true, false); eq(gs.calls, [['unregister', 'F9']], 'chỉ gỡ phần thừa');
  // thêm phím mới -> chỉ đăng ký phím mới
  gs.calls.length = 0; g.sync(L, true, false); eq(gs.calls, [['register', 'F9']]);
  // tắt công tắc -> gỡ hết
  st = g.sync(L, false, false); eq(gs.reg.size, 0); eq(st.active, false);
  // release
  g.sync(L, true, false); st = g.release(); eq(gs.reg.size, 0); eq(st.enabled, false); eq(st.active, false);
  // fire ném lỗi không làm hỏng
  const g2 = G.createGlobal({ gs: fakeGs(), fire: () => { throw new Error('x'); } }); g2.sync(L, true, false);
}
{
  // phím bị chương trình khác giữ / Windows từ chối: ghi lại, phần còn lại vẫn đăng ký
  const gs = fakeGs({ takenBy: ['F9'], throwOn: ['Ctrl+num2'] }), g = G.createGlobal({ gs });
  const st = g.sync(L, true, false);
  eq(st.registered, ['Ctrl+Alt+X', 'Ctrl+Alt+1']); eq(st.failed.map(f => [f.accel, f.why, f.ids]), [['F9', 'TAKEN', ['b']], ['Ctrl+Num2', 'INVALID', ['h']]]);
  ok(st.active, 'còn phím đăng ký được thì vẫn «đang chạy»');
  // lần sau cái bị giữ được thử lại (gs giả không còn giữ nữa)
  gs.calls.length = 0; const st2 = g.sync(L, true, false); eq(gs.calls.map(c => c[1]), ['F9', 'Ctrl+num2'], 'phím thất bại được thử lại lần đồng bộ sau');
  eq(st2.failed.length, 2);
  // trạng thái trả về là bản sao
  st2.registered.push('zzz'); st2.failed[0].ids.push('zzz'); eq(g.status().registered.includes('zzz'), false); eq(g.status().failed[0].ids, ['b']);
}
{
  // danh sách rỗng / hỏng -> không đăng ký, không lỗi
  const gs = fakeGs(), g = G.createGlobal({ gs }); eq(g.sync([], true, false).registered, []); eq(g.sync(null, true, false).active, false); eq(gs.calls, []);
}

// ---- cài đặt: mặc định TẮT, lưu đúng, không bị «Về mặc định», không vào Dự án
const Store = require('../main/store');
const SR = require('../main/settingsreset');
ok(SR.KEPT.includes('hotkeysGlobal') && !SR.KEYS.includes('hotkeysGlobal'), 'công tắc toàn cục được GIỮ khi Về mặc định');
const storeSrc = fs.readFileSync(path.join(__dirname, '..', 'main', 'store.js'), 'utf8');
ok(/get hotkeysGlobal\(\) \{ return this\.s\.get\('hotkeysGlobal', false\) === true; \}/.test(storeSrc), 'mặc định false');
ok(/set hotkeysGlobal\(v\) \{ this\.s\.set\('hotkeysGlobal', v === true\); \}/.test(storeSrc), 'chỉ nhận đúng true');
{
  const Settings = Store.Settings || (Store.default && Store.default.Settings);
  if (Settings) {
    const mem = new Map(), fake = { get: (k, d) => (mem.has(k) ? mem.get(k) : d), set: (k, v) => mem.set(k, v) }, s = new Settings(fake);
    eq(s.hotkeysGlobal, false, 'mặc định tắt'); s.hotkeysGlobal = true; eq(s.hotkeysGlobal, true); s.hotkeysGlobal = 'yes'; eq(s.hotkeysGlobal, false, 'giá trị lạ -> tắt'); s.hotkeysGlobal = 1; eq(s.hotkeysGlobal, false);
  }
}
const P2 = require('../main/project');
ok(!P2.KEYS.includes('hotkeysGlobal') && !P2.KEYS.includes('hotkeys'), 'không đi theo file Dự án');

// ---- đột biến: bỏ kiểm an toàn / bỏ gộp trùng thì test phải bắt
{
  const src = fs.readFileSync(path.join(__dirname, '..', 'main', 'hotkeysglobal.js'), 'utf8');
  const run = code => { const m = { exports: {} }; new Function('module', 'require', code)(m, p => (p === './hotkeys' ? H : require(p))); return m.exports; };
  const bad1 = run(src.replace('if (!HOTKEYS.canBeGlobal(e.accel))', 'if (false)'));
  ok(bad1.plan(L).groups.some(g => g.accel === 'Q'), 'đột biến 1 (bỏ lọc an toàn) lộ ra: phím Q lọt vào toàn cục'); ok(P.groups.every(g => g.accel !== 'Q'));
  const bad2 = run(src.replace('const g = groups.find(x => x.accel === e.accel);', 'const g = null;'));
  ok(bad2.plan(L).groups.filter(g => g.accel === 'Ctrl+Alt+1').length === 2, 'đột biến 2 (bỏ gộp) lộ ra');
  const bad3 = run(src.replace('const want = enabled && !focused ? pl.groups : [];', 'const want = enabled ? pl.groups : [];'));
  { const gs = fakeGs(), g = bad3.createGlobal({ gs }); g.sync(L, true, true); ok(gs.reg.size > 0, 'đột biến 3 (bỏ gỡ khi đang trong app) lộ ra'); }
  const bad4 = run(src.replace('const want = enabled && !focused ? pl.groups : [];', 'const want = !focused ? pl.groups : [];'));
  { const gs = fakeGs(), g = bad4.createGlobal({ gs }); g.sync(L, false, false); ok(gs.reg.size > 0, 'đột biến 4 (bỏ công tắc) lộ ra'); }
}
console.log('hotkeys-global-test: OK (' + n + ' phép kiểm)');

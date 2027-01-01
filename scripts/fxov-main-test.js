'use strict';
// U11.1 — nối dây lớp phủ LED FX: main giữ trạng thái + broadcast 'fxov'; cửa sổ TV và khung Program của bảng điều khiển chỉ vẽ;
// tầng đúng (trên clip/SMIX/Phát lại, dưới FTB/Stinger/hiệu ứng cổ vũ); sang KARAOKE tự tắt; không đường từ điện thoại, không kênh preload mới, không đụng nhạc/Bàn LED.
const fs = require('fs'), path = require('path'), assert = require('assert');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const main = rd('main/main.js'), tvh = rd('renderer/tv.html'), tvj = rd('renderer/tv.js'), dh = rd('renderer/dashboard.html'), dj = rd('renderer/dashboard.js'), core = rd('main/fxov.js'), lay = rd('renderer/fxov.js');

// main
assert.ok(/require\('\.\/fxov'\)\.createFxOv\(\{ fxDef: id => visualDef\(id\) \|\| FXGEN\.get\(id\) \|\| mineDef\(id\), mode: fxMode, send: st => broadcast\('fxov', st\) \}\)/.test(main), 'một nguồn trạng thái ở main, broadcast fxov (U11.11b: thêm mẫu «Của tôi» qua mineDef; U11.12: nền «Visual LED» qua visualDef)');
for (const m of ['fxovGet: () => fxOv().get()', "fxovList: () => (fxMode() === 'KARAOKE' ? FXGEN.visualList().concat(FXGEN.overlayList()) : FXGEN.visualList().concat(FXGEN.overlayList(), mineList()))", "fxovOn: (id, o) => (isBorderFx(id) || isScreenFx(id) ? { ok: false, why: 'fx' } : fxOv().on(id, o))", 'fxovSet: o => fxOv().set(o)', 'fxovOff: () => fxOv().off()']) assert.ok(main.includes(m), 'methods: ' + m);
assert.ok(/if \(_fxOv\) _fxOv\.onMode\(fxMode\(\)\)/.test(main) && /const fxMode = \(\) => \(settings\.uiMode === 'KARAOKE' && \(karNew \?\? settings\.karLayout !== 'classic'\) \? 'FULL' : settings\.uiMode\)/.test(main) && /let karNew = null/.test(main), 'đổi chế độ (mọi nơi) báo lớp phủ: KARAOKE tự tắt');
assert.ok(!/require\(|ipc|electron|fs\./.test(core), 'main/fxov.js thuần (không Electron, không ghi file)');
assert.ok(!/fxov/i.test(rd('main/mixer.js')) && !/fxov/i.test(rd('main/kmix.js')) && !/fxov/i.test(rd('main/controller.js')), 'không đụng Bàn LED/SMIX/nhạc');
for (const f of ['main/server.js', 'web/app.js']) assert.ok(!/fxov/i.test(rd(f)), f + ': điện thoại không có đường vào (R3)');
assert.ok(!/fxov/i.test(rd('main/preload.js')), 'không thêm kênh preload');
for (const f of ['main/project.js', 'main/settingsreset.js', 'main/projectpack.js']) assert.ok(!/fxov/i.test(rd(f)), f + ': không lưu dự án (R9)');

// tv.html: tầng + thứ tự DOM + script
assert.ok(/<div id="fxovbox" hidden><\/div>/.test(tvh) && /#fxovbox\{[^}]*z-index:3/.test(tvh), '#fxovbox z3, ẩn sẵn');
const at = id => tvh.indexOf('id="' + id + '"');
assert.ok(at('mixbox') < at('fxovbox') && at('kmixbox') < at('fxovbox') && at('replaybox') < at('fxovbox') && at('fxovbox') < at('ftb') && at('fxovbox') < at('stinger') && at('fxovbox') < at('fx'), 'trên clip/SMIX/Phát lại, dưới FTB/Stinger/cổ vũ');
assert.ok(tvh.indexOf('fx-gen.js') < tvh.indexOf('fxov.js') && tvh.indexOf('fxov.js') < tvh.indexOf('tv.js'), 'fxov.js sau fx-gen.js, trước tv.js');
assert.ok(/createFxOverlay\(\$\('fxovbox'\), \{ fx: window\.ytpFx, fpsCap: 30 \}\)/.test(tvj) && /bridge\.on\('fxov', st => fxov\.apply\(st\)\)/.test(tvj), 'TV vẽ theo gói, ≤ 30 khung/giây');
assert.ok(/fxov\.setScreenHidden\(c\.mode === 'BLACK' \|\| c\.mode === 'STANDBY' \|\| c\.mode === 'TEST'\)/.test(tvj), 'Blackout/Màn chờ/Test che lớp phủ');
assert.ok(/bridge\.call\('fxovGet'\)\.then\(st => fxov\.apply\(st\)/.test(tvj), 'TV vừa mở: phủ lại hiệu ứng đang chạy');
// bảng điều khiển: khung Program thấy cùng hiệu ứng, nhẹ hơn
assert.ok(/<div id="mixbox" class="mixbox"><\/div>\s*<div id="fxovl" hidden><\/div>\s*(?:<div id="fxbdl" hidden><\/div>\s*)?(?:<div id="fxscl" hidden><\/div>\s*)?<div id="ftb" class="ftbl"><\/div>/.test(dh), 'khung Program: sau hộp clip, trước FTB, ẩn sẵn (KARAOKE không thêm phần tử hiện ra — R15)');
assert.ok(dh.indexOf('fx-gen.js') < dh.indexOf('fxov.js') && dh.indexOf('fxov.js') < dh.indexOf('dashboard.js'));
assert.ok(/createFxOverlay\(\$\('fxovl'\), \{ fx: window\.ytpFx, fpsCap: 15 \}\)/.test(dj) && /bridge\.on\('fxov', st => fxovMon\.apply\(st\)\)/.test(dj) && /fxovMon\.setScreenHidden\(!!m && m !== 'LIVE'\)/.test(dj), 'khung Program 15 khung/giây, che theo màn');
assert.ok(!/bridge\.(send|call)/.test(lay) && !/ytp\b/.test(lay.replace(/ytpFx/g, '')), 'lớp vẽ không gửi gì lên main');

// lõi thật: trạng thái qua main giả
const { createFxOv } = require('../main/fxov'), FXGEN = require('../renderer/fx-gen');
const settings = { uiMode: 'FULL' }, out = [];
const ov = createFxOv({ fxDef: id => FXGEN.get(id), mode: () => settings.uiMode, send: st => out.push(['fxov', st]) });
assert.ok(ov.on('petals', { density: 0.5 }).ok); assert.equal(out.length, 1); assert.equal(out[0][1].fx, 'petals');
settings.uiMode = 'KARAOKE'; ov.onMode(settings.uiMode); assert.deepEqual(out[1], ['fxov', { on: false }]);

// check có đủ
const pkg = JSON.parse(rd('package.json')).scripts;
for (const t of ['fxov-core-test', 'fxov-main-test']) assert.ok(pkg.check.includes('scripts/' + t + '.js'), t + ' trong check');
assert.ok(pkg['check:ui'].includes('scripts/fxov-ui-test.js'), 'fxov-ui-test trong check:ui');
console.log('fxov-main-test (U11.1): OK');

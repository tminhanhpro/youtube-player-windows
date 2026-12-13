'use strict';
// U18.2 — Ưu tiên GPU qua Windows (logic thuần, KHÔNG chạm registry thật): chuẩn hoá giá trị, đọc settings.json trước app.ready, cờ Chromium,
// dựng lệnh reg (mảng đối số, không qua shell), đọc kết quả reg query, lưu → ghi/xoá registry, cần khởi động lại, bản chạy từ mã nguồn,
// lệnh hỏng không ném lỗi, «Về mặc định» giữ nguyên khoá gpuPref, main.js nối đúng chỗ.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const G = require('../main/gpupref');
const EXE = 'C:\\Users\\Me\\AppData\\Local\\Temp\\abc123\\SLED Control Center.exe';

// 1) chuẩn hoá (R4)
assert.deepEqual(G.normPref(null), { render: 'auto', decode: 'auto' });
assert.deepEqual(G.normPref({ render: 'high', decode: 'off' }), { render: 'high', decode: 'off' });
assert.deepEqual(G.normPref({ render: 'turbo', decode: 1 }), { render: 'auto', decode: 'auto' }, 'giá trị lạ → tự động');
assert.deepEqual(G.normPref('high'), { render: 'auto', decode: 'auto' });
assert.deepEqual(G.normPref({ render: ['high'] }), { render: 'auto', decode: 'auto' });

// 2) cờ Chromium chỉ khi tắt giải mã
assert.deepEqual(G.startupSwitches({ decode: 'off' }), ['disable-accelerated-video-decode']);
assert.deepEqual(G.startupSwitches({ decode: 'auto', render: 'high' }), [], 'chọn card không thêm cờ nào');
assert.deepEqual(G.startupSwitches(undefined), []);

// 3) đọc settings.json đồng bộ, hỏng/thiếu = mặc định
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gp-')), f = path.join(dir, 'settings.json');
  assert.deepEqual(G.readPrefFile(f), { render: 'auto', decode: 'auto' }, 'chưa có file');
  fs.writeFileSync(f, '{ hỏng'); assert.deepEqual(G.readPrefFile(f), { render: 'auto', decode: 'auto' }, 'file hỏng không ném lỗi');
  fs.writeFileSync(f, JSON.stringify({ other: 1, gpuPref: { render: 'saving', decode: 'off' } })); assert.deepEqual(G.readPrefFile(f), { render: 'saving', decode: 'off' });
  fs.writeFileSync(f, JSON.stringify({ gpuPref: 'x' })); assert.deepEqual(G.readPrefFile(f), { render: 'auto', decode: 'auto' });
  fs.rmSync(dir, { recursive: true, force: true });
}

// 4) đường dẫn exe + lệnh reg (mảng đối số: tên có dấu cách không cần nháy; ký tự nguy hiểm bị từ chối)
assert.ok(G.exeOk(EXE) && G.exeOk('D:\\a\\b.EXE'));
for (const bad of ['', null, 5, 'C:\\x\\y.txt', 'relative\\a.exe', 'C:\\a"b.exe', 'C:\\a&b|c.exe', 'C:\\a\nb.exe', '/usr/bin/x.exe', 'C:\\' + 'a'.repeat(300) + '.exe']) assert.equal(G.exeOk(bad), false, 'từ chối: ' + String(bad).slice(0, 20));
assert.deepEqual(G.regAddArgs(EXE, 'high'), ['add', 'HKCU\\Software\\Microsoft\\DirectX\\UserGpuPreferences', '/v', EXE, '/t', 'REG_SZ', '/d', 'GpuPreference=2;', '/f']);
assert.equal(G.regAddArgs(EXE, 'saving')[7], 'GpuPreference=1;');
assert.equal(G.regAddArgs(EXE, 'auto'), null, '«tự động» không ghi giá trị mà xoá');
assert.equal(G.regAddArgs('C:\\a"b.exe', 'high'), null);
assert.deepEqual(G.regDeleteArgs(EXE), ['delete', G.KEY, '/v', EXE, '/f']);
assert.deepEqual(G.regQueryArgs(EXE), ['query', G.KEY, '/v', EXE]);
assert.equal(G.regDeleteArgs('x'), null); assert.equal(G.regQueryArgs('x'), null);

// 5) đọc kết quả reg query
const q = v => '\r\nHKEY_CURRENT_USER\\Software\\Microsoft\\DirectX\\UserGpuPreferences\r\n    ' + EXE + '    REG_SZ    ' + v + '\r\n\r\n';
assert.equal(G.parseRegQuery(q('GpuPreference=2;'), EXE), 'high');
assert.equal(G.parseRegQuery(q('GpuPreference=1;'), EXE), 'saving');
assert.equal(G.parseRegQuery(q('GpuPreference=0;'), EXE), 'other');
assert.equal(G.parseRegQuery(q('SwapEffectUpgradeEnable=1;GpuPreference=2;'), EXE), 'high', 'có giá trị khác đi kèm vẫn đọc đúng');
assert.equal(G.parseRegQuery('ERROR: The system was unable to find the specified registry key or value.', EXE), 'none');
assert.equal(G.parseRegQuery(q('GpuPreference=2;').replace(EXE, 'C:\\Other\\app.exe'), EXE), 'none', 'dòng của exe khác không tính');
assert.equal(G.parseRegQuery(null, EXE), 'none'); assert.equal(G.parseRegQuery(q('GpuPreference=2;'), 'bad'), 'none');

// 6) lưu + ghi registry (giả lập)
function mk(over) {
  const calls = [], mem = { v: null }, reg = { val: null };
  const o = Object.assign({
    platform: 'win32', packaged: true, execPath: EXE, startup: { render: 'auto', decode: 'auto' },
    load: () => mem.v, save: v => { mem.v = v; },
    runReg: async args => {
      calls.push(args);
      if (args[0] === 'add') { reg.val = args[7]; return { code: 0, out: '' }; }
      if (args[0] === 'delete') { if (reg.val == null) return { code: 1, out: '' }; reg.val = null; return { code: 0, out: '' }; }
      if (args[0] === 'query') return reg.val == null ? { code: 1, out: '' } : { code: 0, out: q(reg.val) };
      return { code: -1, out: '' };
    }
  }, over || {});
  return { c: G.createGpuPref(o), calls, mem, reg };
}
(async () => {
  {
    const { c, calls, mem, reg } = mk();
    let g = await c.get(); assert.deepEqual(g.pref, { render: 'auto', decode: 'auto' }); assert.equal(g.needsRestart, false); assert.equal(g.canRegistry, true); assert.equal(g.registry, 'none'); assert.equal(g.reason, undefined);
    let r = await c.set({ render: 'high' });
    assert.ok(r.ok && r.regOk); assert.deepEqual(mem.v, { render: 'high', decode: 'auto' }, 'đã lưu'); assert.equal(reg.val, 'GpuPreference=2;'); assert.equal(r.needsRestart, true, 'khác lúc mở app → cần khởi động lại'); assert.equal(r.registry, 'high');
    assert.ok(G.describeRestart(r).includes('KHỞI ĐỘNG LẠI'));
    assert.ok(!/Output (đang mở )?sẽ mở lại|chớp/.test(G.describeRestart(r)), 'không hứa «Output mở lại, chớp màn hình» vì không làm được');
    // chỉ đổi ô giải mã: không đụng registry
    const n0 = calls.length; r = await c.set({ decode: 'off' });
    assert.deepEqual(mem.v, { render: 'high', decode: 'off' }, 'ô kia giữ nguyên khi chỉ gửi một ô');
    assert.ok(calls.slice(n0).every(a => a[0] !== 'delete') && reg.val === 'GpuPreference=2;', 'đổi giải mã không xoá ưu tiên card đã đặt (ghi lại cùng giá trị cho chắc)');
    // về tự động: xoá giá trị
    r = await c.set({ render: 'auto', decode: 'auto' }); assert.equal(reg.val, null); assert.equal(r.needsRestart, false, 'trở về đúng trạng thái lúc mở app → khỏi khởi động lại'); assert.equal(r.registry, 'none');
    // xoá khi chưa có giá trị (mã 1) vẫn tốt
    { const t = mk({ load: () => ({ render: 'high', decode: 'auto' }) });   // đã lưu «high» nhưng registry bị ai đó xoá: reg delete trả mã 1
      const r1 = await t.c.set({ render: 'auto' }); assert.ok(r1.ok && r1.regOk === true, 'xoá giá trị không tồn tại (mã 1) không phải lỗi'); assert.ok(t.calls.some(a => a[0] === 'delete'), 'có gọi reg delete'); }
    // giá trị lạ → tự động, không ném lỗi
    r = await c.set({ render: 'xyz', decode: 7 }); assert.deepEqual(r.pref, { render: 'auto', decode: 'auto' });
    r = await c.set(null); assert.ok(r.ok);
  }
  // đổi lại về đúng như lúc mở app thì không cần khởi động lại; cờ giải mã tính theo lúc mở app
  {
    const { c } = mk({ startup: { render: 'saving', decode: 'off' }, load: () => ({ render: 'saving', decode: 'off' }) });
    assert.equal(c.needsRestart(), false); assert.deepEqual(c.started(), { render: 'saving', decode: 'off' });
  }
  // chạy từ mã nguồn: vẫn lưu, KHÔNG ghi registry (sẽ đổi ưu tiên của electron.exe dùng chung)
  {
    const { c, calls, mem } = mk({ packaged: false });
    const g = await c.get(); assert.equal(g.reason, 'DEV'); assert.equal(g.canRegistry, false); assert.equal(g.registry, null);
    const r = await c.set({ render: 'high', decode: 'off' });
    assert.ok(r.ok); assert.equal(r.regOk, false); assert.equal(r.regReason, 'DEV'); assert.deepEqual(mem.v, { render: 'high', decode: 'off' }, 'giải mã vẫn lưu được');
    assert.deepEqual(calls, [], 'không gọi reg nào');
  }
  // không phải Windows
  {
    const { c, calls } = mk({ platform: 'linux' });
    const g = await c.get(); assert.equal(g.reason, 'PLATFORM'); const r = await c.set({ render: 'high' }); assert.equal(r.regOk, false); assert.equal(r.regReason, 'PLATFORM'); assert.deepEqual(calls, []);
  }
  // đường dẫn exe lạ → không gọi reg
  {
    const { c, calls } = mk({ execPath: 'C:\\a"b.exe' }); const r = await c.set({ render: 'high' }); assert.equal(r.regOk, false); assert.equal(r.regReason, 'NOEXE'); assert.deepEqual(calls, []);
  }
  // reg lỗi / ném lỗi: không ném, báo regOk:false, cài đặt vẫn lưu
  {
    const { c, mem } = mk({ runReg: async () => ({ code: 5, out: '' }) });
    const r = await c.set({ render: 'high' }); assert.ok(r.ok); assert.equal(r.regOk, false); assert.equal(r.regReason, 'REG'); assert.deepEqual(mem.v, { render: 'high', decode: 'auto' });
    const t = mk({ runReg: async () => { throw new Error('boom'); } }); const r2 = await t.c.set({ render: 'saving' }); assert.ok(r2.ok); assert.equal(r2.regOk, false);
    const g = await t.c.get(); assert.equal(g.registry, 'none', 'không đọc được registry → coi như chưa đặt, không ném');
  }
  // lưu lỗi → báo, không ghi registry
  {
    const { c, calls } = mk({ save: () => { throw new Error('disk'); } }); const r = await c.set({ render: 'high' }); assert.equal(r.ok, false); assert.equal(r.reason, 'SAVE'); assert.deepEqual(calls, []);
  }

  // 7) nối main.js + Về mặc định
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const main = read('main/main.js');
  const iSw = main.indexOf('gpuprefMod.startupSwitches'), iReady = main.indexOf('app.whenReady()');
  assert.ok(iSw > 0 && iSw < iReady, 'cờ Chromium đặt TRƯỚC app.whenReady');
  assert.ok(/readPrefFile\(path\.join\(app\.getPath\('userData'\), 'settings\.json'\)\)/.test(main), 'đọc thẳng settings.json trước khi Store tồn tại');
  for (const m of ['gpuPrefGet', 'gpuPrefSet', 'gpuPrefRestart']) assert.ok(new RegExp('\\n  ' + m + ':').test(main), 'có lệnh ' + m);
  assert.ok(!/gpuPref/.test(read('main/server.js')), 'không có đường từ điện thoại (R3)');
  assert.ok(/execFile\('reg\.exe', args/.test(main), 'chạy reg.exe bằng execFile (không qua shell)');
  assert.ok(/will-quit'[^\n]*relaunchOnQuit[^\n]*PORTABLE_EXECUTABLE_FILE/.test(main), 'khởi động lại từ file .exe gốc của bản portable, sau khi thoát thật');
  const body = main.slice(main.indexOf('  gpuPrefRestart:'), main.indexOf('  gpuPrefRestart:') + 1200);
  assert.ok(/reason: 'REC'/.test(body) && /reason: 'LIVE'/.test(body) && /reason: 'DIRTY'/.test(body), 'chặn khi đang ghi hình / phát trực tiếp / dự án chưa lưu');
  assert.ok(body.indexOf("'DIRTY'") < body.indexOf('relaunchOnQuit = true'), 'kiểm trước rồi mới đặt cờ khởi động lại');
  const SR = require('../main/settingsreset');
  assert.ok(SR.KEPT.includes('gpuPref') && !SR.KEYS.includes('gpuPref'), '«Về mặc định» không đụng ưu tiên card (gắn với phần cứng máy)');
  assert.ok(!/gpuPref/.test(read('main/project.js')), 'không đi theo file dự án (là thiết lập của máy)');
  console.log('gpu-pref-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

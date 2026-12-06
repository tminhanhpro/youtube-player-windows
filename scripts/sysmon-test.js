'use strict';
// U3.1 — main/sysmon.js: CPU/RAM/GPU. Phân tích thuần bằng dữ liệu mẫu (2 card Intel HD 630 + NVIDIA Quadro M1200, mẫu rỗng, mẫu hỏng) + bộ đo với `os`/PowerShell GIẢ.
const assert = require('assert'), fs = require('fs'), path = require('path');
const S = require('../main/sysmon');

// ---- CPU / RAM ----
const cpus = (idle, busy) => [{ times: { user: busy, nice: 0, sys: 0, idle, irq: 0 } }, { times: { user: busy, nice: 0, sys: 0, idle, irq: 0 } }];
const a = S.cpuTimes(cpus(1000, 1000)), b = S.cpuTimes(cpus(1900, 1100));
assert.deepEqual(a, { idle: 2000, total: 4000 });
assert.equal(S.cpuPercent(a, b), 10, 'bận 200 / tổng 2000 = 10%');
assert.equal(S.cpuPercent(null, b), null, 'lần đo đầu: chưa có'); assert.equal(S.cpuPercent(a, a), null, 'không tăng: null');
assert.equal(S.cpuPercent(b, a), null, 'đồng hồ lùi: null');
assert.equal(S.cpuTimes([]), null); assert.equal(S.cpuTimes(null), null); assert.equal(S.cpuTimes([{}]), null); assert.equal(S.cpuTimes('x'), null);
assert.equal(S.ramPercent(1000, 640), 36); assert.equal(S.ramPercent(0, 0), null); assert.equal(S.ramPercent(100, 200), null); assert.equal(S.ramPercent('a', 1), null); assert.equal(S.ramPercent(100, -1), null);

// ---- GPU: mẫu 2 card ----
const inst = (luid, eng, type) => 'pid_4_luid_' + luid + '_phys_0_eng_' + eng + '_engtype_' + type;
const L1 = '0x00000000_0x0000d2b0', L2 = '0x00000000_0x0000e1f4';   // card Intel và NVIDIA
const sample = JSON.stringify([
  { InstanceName: inst(L1, 0, '3D'), CookedValue: 3.2 }, { InstanceName: inst(L1, 0, '3D').replace('pid_4', 'pid_88'), CookedValue: 1.4 },   // hai tiến trình cùng engine: cộng dồn (4.6)
  { InstanceName: inst(L1, 1, 'VideoDecode'), CookedValue: 1.0 },
  { InstanceName: inst(L2, 0, '3D'), CookedValue: 47.6 }, { InstanceName: inst(L2, 3, 'Copy'), CookedValue: 12 },
  { InstanceName: 'khong_dung_dinh_dang', CookedValue: 50 }, { InstanceName: inst(L2, 0, 'Compute'), CookedValue: 'abc' }
]);
let u = S.parseGpuUsage(sample);
assert.deepEqual(u, [{ luid: L1, pct: 5 }, { luid: L2, pct: 48 }], 'gộp theo card, lấy engine bận nhất, bỏ dòng hỏng');
assert.deepEqual(S.parseGpuUsage(JSON.stringify({ InstanceName: inst(L1, 0, '3D'), CookedValue: 250 })), [{ luid: L1, pct: 100 }], 'một dòng (đối tượng, không phải mảng) + ép trần 100');
assert.deepEqual(S.parseGpuUsage('\uFEFF' + sample), u, 'BOM đầu file');
for (const bad of ['', '   ', null, undefined, 42, '{hỏng', '[]', '[{}]', 'null', '"x"', '[1,2]', JSON.stringify([{ InstanceName: 'x', CookedValue: 1 }])]) assert.equal(S.parseGpuUsage(bad), null, 'mẫu rỗng/hỏng -> null: ' + String(bad));
assert.equal(S.parseGpuUsage('['.repeat(10) + 'x'.repeat(2.1e6)), null, 'quá lớn -> null');

const names = S.parseGpuNames(JSON.stringify([{ Name: 'Intel(R) HD Graphics 630' }, { Name: 'NVIDIA Quadro M1200' }]));
assert.deepEqual(names, ['Intel(R) HD Graphics 630', 'NVIDIA Quadro M1200']);
assert.deepEqual(S.parseGpuNames(JSON.stringify({ Name: 'Chỉ một card' })), ['Chỉ một card']);
for (const bad of ['', null, '{x', '[]', '[{}]', '[{"Name":5}]']) assert.equal(S.parseGpuNames(bad), null);
assert.deepEqual(S.buildGpus(u, names), [{ name: 'Intel(R) HD Graphics 630', pct: 5 }, { name: 'NVIDIA Quadro M1200', pct: 48 }]);
assert.deepEqual(S.buildGpus(u, null), [{ name: 'GPU 1', pct: 5 }, { name: 'GPU 2', pct: 48 }], 'không có tên: GPU n');
assert.deepEqual(S.buildGpus(u, ['Chỉ tên 1']), [{ name: 'Chỉ tên 1', pct: 5 }, { name: 'GPU 2', pct: 48 }]);
assert.equal(S.buildGpus(null, names), null); assert.equal(S.buildGpus([], names), null);

// ---- Bộ đo ----
(async () => {
  let t = 0, free = 640, cpuTick = 0; const calls = [], changes = [];
  const os = { cpus: () => cpus(1000 + 900 * cpuTick, 1000 + 100 * cpuTick++), totalmem: () => 1000, freemem: () => free };
  let visible = true, gpuText = sample, nameText = JSON.stringify([{ Name: 'Intel(R) HD Graphics 630' }, { Name: 'NVIDIA Quadro M1200' }]);
  const mk = o => S.createSysmon(Object.assign({ os, platform: 'win32', now: () => ++t, isVisible: () => visible, onChange: s => changes.push(s),
    runPS: async sc => { calls.push(sc); if (gpuText instanceof Error) throw gpuText; return sc === S.NAME_SCRIPT ? nameText : gpuText; } }, o || {}));
  let m = mk();
  assert.deepEqual(m.get(), { cpu: null, ram: null, gpus: null, at: 0 }, 'chưa đo: toàn null');
  let s = await m.tick();
  assert.equal(s.cpu, null, 'lần đầu chưa có CPU (cần hai lần đo)'); assert.equal(s.ram, 36);
  assert.deepEqual(s.gpus, [{ name: 'Intel(R) HD Graphics 630', pct: 5 }, { name: 'NVIDIA Quadro M1200', pct: 48 }]);
  s = await m.tick(); assert.equal(s.cpu, 10, 'lần hai có CPU');
  assert.equal(calls.filter(c => c === S.NAME_SCRIPT).length, 1, 'tên card chỉ đọc MỘT lần'); assert.equal(calls.filter(c => c === S.GPU_SCRIPT).length, 2);
  assert.ok(/Get-Counter/.test(S.GPU_SCRIPT) && /GPU Engine/.test(S.GPU_SCRIPT) && /Utilization Percentage/.test(S.GPU_SCRIPT), 'đúng bộ đếm Windows');
  assert.ok(changes.length >= 1 && changes[0].ram === 36, 'onChange khi số đo đổi');
  const n = changes.length; free = 640; cpuTick = 2; await m.tick(); await m.tick();   // đủ hai lần, số không đổi nhiều
  // cửa sổ ẩn: không chạy PowerShell
  calls.length = 0; visible = false; s = await m.tick();
  assert.equal(calls.length, 0, 'cửa sổ ẩn: KHÔNG chạy PowerShell'); assert.equal(s.gpus, null); assert.equal(s.ram, 36, 'CPU/RAM vẫn đo');
  visible = true;
  // máy không đọc được -> null, không ném lỗi
  gpuText = new Error('boom'); s = await m.tick(); assert.equal(s.gpus, null, 'PowerShell lỗi -> null');
  gpuText = ''; s = await m.tick(); assert.equal(s.gpus, null, 'mẫu rỗng -> null');
  gpuText = '{hỏng'; s = await m.tick(); assert.equal(s.gpus, null, 'mẫu hỏng -> null');
  // không phải Windows / không có runPS
  calls.length = 0; m = mk({ platform: 'linux' }); s = await m.tick(); assert.equal(calls.length, 0); assert.equal(s.gpus, null); assert.equal(s.ram, 36);
  m = mk({ runPS: undefined }); s = await m.tick(); assert.equal(s.gpus, null);
  // os hỏng
  m = S.createSysmon({ os: { cpus: () => { throw new Error('x'); }, totalmem: () => { throw new Error('y'); }, freemem: () => 0 }, platform: 'linux' });
  s = await m.tick(); assert.deepEqual([s.cpu, s.ram, s.gpus], [null, null, null], 'os lỗi -> null hết, không ném');
  // không chạy chồng: tick đang chạy thì tick sau trả số cũ
  const pend = []; const slow = S.createSysmon({ os, platform: 'win32', isVisible: () => true, runPS: () => new Promise(r => pend.push(r)) });
  const p1 = slow.tick(); const p2 = await slow.tick(); assert.equal(p2.at, 0, 'đang bận: không chạy chồng');
  while (pend.length) { pend.shift()(''); await new Promise(r => setImmediate(r)); } await p1;
  // start/stop: đo định kỳ, ẩn thì không đo, stop thì dừng
  const timers = []; let ticks = 0, vis = true;
  const tm = S.createSysmon({ os: { cpus: () => { ticks++; return cpus(1, 1); }, totalmem: () => 10, freemem: () => 5 }, platform: 'linux', isVisible: () => vis, intervalMs: 5, setInterval: (fn, ms) => { timers.push([fn, ms]); return timers.length; }, clearInterval: id => { timers[id - 1] = null; } });
  tm.start(); tm.start(); assert.equal(timers.length, 1, 'start hai lần chỉ một bộ hẹn giờ'); assert.equal(timers[0][1], 2000, 'khoảng đo < 500 ms là giá trị lạ -> về mặc định 2 giây'); assert.equal(tm.running(), true);
  timers[0][0](); await new Promise(r => setImmediate(r)); assert.equal(ticks, 1);
  vis = false; timers[0][0](); await new Promise(r => setImmediate(r)); assert.equal(ticks, 1, 'cửa sổ ẩn: không đo');
  tm.stop(); assert.equal(tm.running(), false); assert.equal(timers[0], null);
  assert.equal(S.createSysmon({ os, platform: 'linux' }).get().at, 0);

  // ---- nối ở main.js ----
  const main = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
  assert.ok(/createSysmon\(\{/.test(main) && /sysmon\.start\(\)/.test(main), 'main tạo và chạy bộ đo');
  assert.ok(/isVisible: \(\) => !!win && !win\.isDestroyed\(\) && win\.isVisible\(\) && !win\.isMinimized\(\)/.test(main), 'chỉ đo khi cửa sổ chính đang hiện (R5)');
  assert.ok(/\n  sysmon: \(\) =>/.test(main), 'IPC sysmon'); assert.ok(/if \(sysmon\) sysmon\.stop\(\)/.test(main), 'dừng khi thoát');
  assert.ok(/execFile\('powershell\.exe'/.test(main) && !/exec\(/.test(main.slice(main.indexOf('createSysmon({'), main.indexOf('sysmon.start()'))), 'chạy PowerShell bằng execFile với lệnh cố định, không ghép chuỗi người dùng');
  const srv = fs.readFileSync(path.join(__dirname, '..', 'main', 'server.js'), 'utf8'); assert.ok(!srv.includes('sysmon'), 'không có đường từ điện thoại (R3)');
  console.log('sysmon-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

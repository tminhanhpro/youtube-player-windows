'use strict';
// U18.1 — main/gpulist.js: liệt kê card đồ hoạ (tên + dung lượng + % tải). Phân tích bằng dữ liệu mẫu (Intel HD 630 + NVIDIA Quadro M1200, một card, thiếu dung lượng, mẫu rỗng/hỏng),
// ghép % tải theo tên/thứ tự, bộ đọc với PowerShell GIẢ (nhớ lại, thử lại sau lỗi, không chạy trùng, không phải Windows). Kiểm thêm dây nối: mục Cài đặt CHỈ ĐỌC (không gọi lệnh ghi nào).
const assert = require('assert'), fs = require('fs'), path = require('path');
const G = require('../main/gpulist');

// ---- phân tích ----
const two = JSON.stringify([{ Name: 'Intel(R) HD Graphics 630', AdapterRAM: 1073741824 }, { Name: 'NVIDIA Quadro M1200', AdapterRAM: 4293918720 }]);
let l = G.parseGpuList(two);
assert.deepEqual(l, [{ name: 'Intel(R) HD Graphics 630', bytes: 1073741824 }, { name: 'NVIDIA Quadro M1200', bytes: 4293918720 }]);
assert.deepEqual(G.parseGpuList(JSON.stringify({ Name: 'Chỉ một card', AdapterRAM: 134217728 })), [{ name: 'Chỉ một card', bytes: 134217728 }], 'PowerShell trả MỘT đối tượng (không phải mảng) khi chỉ có một dòng');
assert.deepEqual(G.parseGpuList('\uFEFF' + two), l, 'BOM đầu file');
assert.deepEqual(G.parseGpuList(JSON.stringify([{ Name: 'A' }, { Name: 'B', AdapterRAM: 0 }, { Name: 'C', AdapterRAM: -5 }, { Name: 'D', AdapterRAM: 'abc' }, { Name: 'E', AdapterRAM: null }])).map(g => g.bytes), [null, null, null, null, null], 'thiếu/0/âm/không phải số: không rõ dung lượng (không bịa)');
assert.deepEqual(G.parseGpuList(JSON.stringify([{ Name: '  Card\u0000 \n  lạ \u0007 ' + 'x'.repeat(200) }]))[0].name.length <= 80, true, 'tên bị cắt ≤ 80 ký tự');
assert.equal(G.parseGpuList(JSON.stringify([{ Name: 'Card\u0000\u0007 lạ' }]))[0].name, 'Card lạ', 'ký tự điều khiển bị thay bằng dấu cách rồi gộp');
assert.deepEqual(G.parseGpuList(JSON.stringify([{ Name: '' }, { Name: '   ' }, { AdapterRAM: 5 }, null, 7, 'x', { Name: 5 }, { Name: 'Còn lại', AdapterRAM: 2048 }])), [{ name: 'Còn lại', bytes: 2048 }], 'bỏ dòng hỏng, giữ dòng tốt');
for (const bad of ['', '   ', null, undefined, 42, '{hỏng', '[]', '[{}]', 'null', '"x"', '[1,2]', JSON.stringify([{ AdapterRAM: 1 }])]) assert.equal(G.parseGpuList(bad), null, 'đầu vào xấu → null: ' + String(bad).slice(0, 20));
assert.equal(G.parseGpuList('['.repeat(10) + 'x'.repeat(2.1e6)), null, 'quá lớn → null');

// ---- định dạng dung lượng ----
assert.equal(G.formatMb(128), '128 MB'); assert.equal(G.formatMb(1024), '1.024 MB'); assert.equal(G.formatMb(4095), '4.095 MB'); assert.equal(G.formatMb(1234567), '1.234.567 MB');
assert.equal(G.formatMb(0), '0 MB'); assert.equal(G.formatMb(-1), ''); assert.equal(G.formatMb(NaN), ''); assert.equal(G.formatMb('x'), '');
assert.deepEqual(G.memText(134217728), { mb: 128, capped: false, text: '128 MB' });
assert.deepEqual(G.memText(1073741824), { mb: 1024, capped: false, text: '1.024 MB' });
assert.deepEqual(G.memText(4293918720), { mb: 4095, capped: true, text: '≥ 4.095 MB' }, 'card ≥ 4 GB: Windows chỉ báo tối đa ~4 GB (số 32 bit) nên ghi «≥»');
assert.deepEqual(G.memText(4294967295), { mb: 4096, capped: true, text: '≥ 4.096 MB' }, 'trần 32 bit');
assert.equal(G.memText(4293918719).capped, false, 'ngay dưới ngưỡng thì chưa ghi «≥»');
for (const bad of [null, undefined, 0, -1, NaN, 'x', Infinity]) assert.equal(G.memText(bad), null);

// ---- ghép view + % tải ----
let v = G.buildView(l, [{ name: 'Intel(R) HD Graphics 630', pct: 5 }, { name: 'NVIDIA Quadro M1200', pct: 48 }]);
assert.equal(v.ok, true);
assert.equal(v.text, 'GPU 1: Intel(R) HD Graphics 630 (1.024 MB) · GPU 2: NVIDIA Quadro M1200 (≥ 4.095 MB)');
assert.deepEqual(v.gpus.map(g => [g.n, g.pct, g.capped, g.memText]), [[1, 5, false, '1.024 MB'], [2, 48, true, '≥ 4.095 MB']]);
v = G.buildView(l, [{ name: 'NVIDIA Quadro M1200', pct: 48 }, { name: 'Intel(R) HD Graphics 630', pct: 5 }]);
assert.deepEqual(v.gpus.map(g => g.pct), [5, 48], 'tên duy nhất ở cả hai bên → ghép theo TÊN dù thứ tự khác nhau');
v = G.buildView(l, [{ name: 'GPU 1', pct: 7 }, { name: 'GPU 2', pct: 9 }]);
assert.deepEqual(v.gpus.map(g => g.pct), [7, 9], 'tên không khớp nhưng cùng số card → ghép theo THỨ TỰ (gần đúng)');
v = G.buildView(l, [{ name: 'GPU 1', pct: 7 }]);
assert.deepEqual(v.gpus.map(g => g.pct), [null, null], 'tên không khớp và khác số card → không đoán (null = «—»)');
const twin = [{ name: 'Card X', bytes: 1048576 }, { name: 'Card X', bytes: 2097152 }];
assert.deepEqual(G.buildView(twin, [{ name: 'Card X', pct: 1 }, { name: 'Card X', pct: 2 }]).gpus.map(g => g.pct), [1, 2], 'hai card trùng tên: theo thứ tự');
assert.deepEqual(G.buildView(twin, [{ name: 'Card X', pct: 1 }]).gpus.map(g => g.pct), [null, null], 'trùng tên mà khác số card: không đoán');
for (const bad of [null, undefined, 'x', 5, [{ name: 'A', pct: 'abc' }], [{}], [null]]) { const w = G.buildView(l, bad); assert.equal(w.ok, true); assert.ok(w.gpus.every(g => g.pct === null), 'dữ liệu tải xấu → «—», không ném lỗi'); }
assert.equal(G.buildView([{ name: 'Không rõ', bytes: null }], null).text, 'GPU 1: Không rõ', 'không rõ dung lượng thì không có ngoặc');
assert.deepEqual(G.buildView([], null), { ok: false, gpus: [], text: '', reason: 'NONE' }); assert.equal(G.buildView(null, null).reason, 'NONE');
const many = Array.from({ length: 12 }, (_, i) => ({ name: 'C' + i, bytes: 1048576 })); assert.equal(G.buildView(many, null).gpus.length, G.MAX_GPUS, 'trần số card hiện ra');

// ---- bộ đọc với PowerShell giả ----
(async () => {
  let runs = 0, out = two, clock = 1000, use = [{ name: 'Intel(R) HD Graphics 630', pct: 3 }, { name: 'NVIDIA Quadro M1200', pct: 40 }];
  const mk = (extra) => G.createGpuList({ platform: 'win32', runPS: async s => { runs++; assert.equal(s, G.LIST_SCRIPT, 'chỉ chạy đúng câu lệnh ĐỌC'); return out; }, usage: () => use, now: () => clock, ...extra });
  assert.ok(/^Get-CimInstance Win32_VideoController \| Select-Object Name,AdapterRAM \| ConvertTo-Json -Compress$/.test(G.LIST_SCRIPT) && !/Set-|Remove-|New-|reg |Invoke-|Start-|Stop-/.test(G.LIST_SCRIPT), 'câu lệnh PowerShell chỉ đọc');
  let c = mk(), r = await c.get();
  assert.equal(r.ok, true); assert.deepEqual(r.gpus.map(g => g.pct), [3, 40]); assert.equal(runs, 1);
  use = [{ name: 'Intel(R) HD Graphics 630', pct: 9 }, { name: 'NVIDIA Quadro M1200', pct: 77 }];
  r = await c.get(); assert.deepEqual(r.gpus.map(g => g.pct), [9, 77], '% tải lấy mới mỗi lần'); assert.equal(runs, 1, 'danh sách card nhớ lại, không chạy PowerShell lại');
  const rs = await Promise.all([c.get(), c.get(), c.get()]); assert.equal(runs, 1); assert.ok(rs.every(x => x.ok));
  clock += 11 * 60 * 1000; await c.get(); assert.equal(runs, 2, 'quá 10 phút thì đọc lại (cắm/rút card)');
  // đọc hỏng: báo UNREADABLE, chờ vài giây rồi mới thử lại
  runs = 0; out = null; clock = 50000; c = mk();
  r = await c.get(); assert.deepEqual([r.ok, r.reason, runs], [false, 'UNREADABLE', 1]);
  r = await c.get(); assert.deepEqual([r.ok, runs], [false, 1], 'bấm liên tục không chạy PowerShell liên tục');
  clock += 6000; out = two; r = await c.get(); assert.deepEqual([r.ok, runs], [true, 2], 'sau 5 giây thử lại được');
  c.reset(); await c.get(); assert.equal(runs, 3, 'reset() bắt đọc lại');
  // PowerShell ném lỗi → UNREADABLE, không ném ra ngoài
  c = mk({ runPS: async () => { throw new Error('boom'); } }); r = await c.get(); assert.deepEqual([r.ok, r.reason], [false, 'UNREADABLE']);
  c = mk({ usage: () => { throw new Error('boom'); } }); out = two; r = await c.get(); assert.equal(r.ok, true); assert.ok(r.gpus.every(g => g.pct === null), 'bộ đo tải lỗi → vẫn liệt kê card, % là «—»');
  // không phải Windows
  runs = 0; c = G.createGpuList({ platform: 'linux', runPS: async () => { runs++; return two; } }); r = await c.get(); assert.deepEqual([r.ok, r.reason, runs], [false, 'PLATFORM', 0], 'không chạy PowerShell ngoài Windows');
  c = G.createGpuList({ platform: 'win32' }); r = await c.get(); assert.deepEqual([r.ok, r.reason], [false, 'UNREADABLE'], 'thiếu runPS → không ném lỗi');

  // ---- dây nối (R3: chỉ đọc, không có đường ghi) ----
  const root = path.join(__dirname, '..'), main = fs.readFileSync(path.join(root, 'main/main.js'), 'utf8'), ui = fs.readFileSync(path.join(root, 'renderer/settings.js'), 'utf8');
  assert.ok(/gpuList: \(\) => \(gpuListCtl \? gpuListCtl\.get\(\)/.test(main), 'main.js có IPC gpuList');
  assert.ok(/createGpuList\(\{ platform: process\.platform, runPS,/.test(main), 'main.js tạo bộ đọc với runPS');
  assert.equal((main.match(/runPS =/g) || []).length, 1, 'chỉ một bộ chạy PowerShell dùng chung cho sysmon và gpulist');
  const a = ui.indexOf('CONTENT.gpu = function'), b = ui.indexOf('// ------------------------------------------------------------------ U3.3 — Thông tin');
  assert.ok(a > 0 && b > a, 'có CONTENT.gpu'); const blk = ui.slice(a, b);
  assert.deepEqual([...new Set([...blk.matchAll(/call\('([A-Za-z]+)'/g)].map(m => m[1]))], ['gpuList', 'gpuPrefGet', 'gpuPrefSet', 'gpuPrefRestart'], 'mục Card đồ hoạ chỉ gọi gpuList (chỉ đọc) + ba lệnh ưu tiên GPU của U18.2 (test riêng ở gpu-pref-test)');
  assert.ok(!/innerHTML|insertAdjacentHTML|document\.write/.test(blk), 'dựng bằng textContent (tên card không chèn HTML)');
  assert.ok(/ready: true,  stage: 'U18\.1'/.test(fs.readFileSync(path.join(root, 'main/settingswin.js'), 'utf8')) && /id: 'gpu', label: 'Card đồ hoạ', ready: true/.test(ui), 'mục Card đồ hoạ đã có nội dung ở cả main và renderer');
  console.log('gpu-list-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

'use strict';
// U3.3 — main/aboutinfo.js (thuần) + nối main/settings. Không cần Electron.
const assert = require('assert'), fs = require('fs'), path = require('path');
const A = require('../main/aboutinfo');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

// 1) đọc phiên bản công cụ từ kết quả --version
assert.equal(A.parseToolVersion('yt-dlp', '2025.01.15\n'), '2025.01.15'); assert.equal(A.parseToolVersion('yt-dlp', '2024.8.6'), '2024.8.6');
assert.equal(A.parseToolVersion('deno', 'deno 2.1.4 (stable, release, x86_64-pc-windows-msvc)\nv8 13.0\ntypescript 5.6'), '2.1.4');
assert.equal(A.parseToolVersion('ffmpeg', 'ffmpeg version 7.1-essentials_build-www.gyan.dev Copyright (c) 2000-2024'), '7.1-essentials_build-www.gyan.dev');
for (const bad of [undefined, null, 5, '', 'lỗi gì đó', '{}']) for (const t of ['yt-dlp', 'deno', 'ffmpeg', 'x']) assert.equal(A.parseToolVersion(t, bad), '', 'lạ -> rỗng');
// 2) che thư mục người dùng
assert.equal(A.maskHome('C:\\Users\\An Nguyen\\AppData\\Roaming\\SLED', 'C:\\Users\\An Nguyen'), '%USERPROFILE%\\AppData\\Roaming\\SLED');
assert.equal(A.maskHome('c:/users/an nguyen/x', 'C:\\Users\\An Nguyen'), '%USERPROFILE%/x', 'không phân biệt hoa/thường và kiểu gạch');
assert.equal(A.maskHome('abc', ''), 'abc'); assert.equal(A.maskHome('abc', 'a'), 'abc', 'thư mục quá ngắn: không đụng'); assert.equal(A.maskHome(5, 'C:\\Users\\x'), '');
// 3) gom thông tin với deps giả: đủ dòng, đúng nhãn, tên cố định
const calls = [];
const mkDeps = o => Object.assign({
  app: { name: 'SLED Control Center', version: '1.0.0', author: 'Savify' }, electron: '33.2.1', os: 'Windows_NT 10.0.19045 x64', home: 'C:\\Users\\An',
  tool: async n => { calls.push(n); return n === 'yt-dlp' ? { found: true, version: '2025.01.15', source: 'bin' } : n === 'deno' ? { found: false } : { found: true, version: '7.1', source: 'path' }; },
  project: () => ({ name: 'Tiệc cưới', dirty: true }), output: () => ({ state: 'Đang xuất 1920×1080', display: 'Màn 2 1920×1080', canvas: '1280 × 384' }),
  gpus: () => ['Intel(R) HD Graphics 630', 'NVIDIA Quadro M1200'], logDir: () => 'C:\\Users\\An\\AppData\\Roaming\\SLED Control Center'
}, o || {});
(async () => {
  const ab = A.createAbout(mkDeps()); let r = await ab.get();
  assert.deepEqual(r.rows.map(x => x.id), ['app', 'dev', 'sys', 'ytdlp', 'deno', 'ffmpeg', 'project', 'output', 'display', 'canvas', 'gpu', 'log']);
  const v = id => r.rows.find(x => x.id === id).value;
  assert.equal(v('app'), 'SLED Control Center 1.0.0'); assert.equal(v('dev'), 'Savify'); assert.equal(v('ytdlp'), '2025.01.15 · bin'); assert.equal(v('deno'), 'THIẾU'); assert.equal(v('ffmpeg'), '7.1 · path');
  assert.equal(v('project'), 'Tiệc cưới (có thay đổi chưa lưu)'); assert.equal(v('gpu'), 'GPU 1: Intel(R) HD Graphics 630 · GPU 2: NVIDIA Quadro M1200'); assert.equal(v('log'), '%USERPROFILE%\\AppData\\Roaming\\SLED Control Center', 'đường dẫn đã che tên tài khoản');
  assert.ok(r.text.startsWith('=== THÔNG TIN CHẨN ĐOÁN ===') && r.text.includes('Card đồ hoạ: GPU 1') && !r.text.includes('C:\\Users\\An'), 'văn bản chẩn đoán đã che thư mục người dùng');
  // phiên bản công cụ chỉ đọc một lần
  const n = calls.length; await ab.get(); assert.equal(calls.length, n, 'không chạy lại công cụ lần hai');
  // 4) không ném lỗi khi deps hỏng / thiếu (R4)
  const bad = A.createAbout({ tool: async () => { throw new Error('x'); }, project: () => { throw new Error('y'); }, output: () => null, gpus: () => 'không phải mảng', logDir: () => { throw new Error('z'); }, app: null }); r = await bad.get();
  assert.equal(r.rows.length, 12); assert.ok(r.rows.every(x => typeof x.value === 'string' && x.value));
  assert.equal(r.rows.find(x => x.id === 'gpu').value, 'không đọc được'); assert.equal(r.rows.find(x => x.id === 'ytdlp').value, 'THIẾU');
  const empty = await A.createAbout().get(); assert.equal(empty.rows.length, 12);
  // 5) KHÔNG lộ bí mật: dù deps trả thêm trường lạ (khoá, token, PIN), văn bản chỉ chứa trường cố định
  const sneaky = A.createAbout(mkDeps({ project: () => ({ name: 'P', dirty: false, streamKey: 'abcd-efgh-SECRET', token: 'TOKEN123' }), output: () => ({ state: 'x', pin: '123456', licenseKey: 'LIC-999' }) }));
  r = await sneaky.get(); for (const secret of ['SECRET', 'TOKEN123', '123456', 'LIC-999']) assert.ok(!r.text.includes(secret) && !JSON.stringify(r.rows).includes(secret), 'không có ' + secret);
  // ký tự điều khiển / chuỗi dài bị cắt
  const long = await A.createAbout(mkDeps({ project: () => ({ name: 'a\nb' + 'x'.repeat(500) }) })).get(); assert.ok(!/\n.*x{90}/.test(long.rows.find(x => x.id === 'project').value) && long.rows.find(x => x.id === 'project').value.length <= 100);

  // 6) nối vào main / settings
  const main = read('main/main.js'), set = read('renderer/settings.js'), sw = require('../main/settingswin');
  for (const k of ['aboutInfo', 'aboutCopy', 'aboutOpenLogDir']) assert.ok(new RegExp(k + ': async').test(main), 'main.js có ' + k);
  assert.ok(/clipboard\.writeText\(r\.text\)/.test(main) && !/aboutCopy: async \([a-z]/.test(main), 'aboutCopy dùng văn bản do main dựng, không nhận chuỗi từ giao diện');
  assert.ok(!/aboutInfo|aboutCopy|aboutOpenLogDir/.test(read('main/server.js')), 'không có đường từ điện thoại (R3)');
  assert.ok(/shell\.openPath\(path\.dirname\(p\)\)/.test(main), 'mở thư mục nhật ký bằng shell.openPath');
  assert.ok(sw.listSections().find(s => s.id === 'about').ready && /id: 'about'[^}]*ready: true/.test(set), 'mục Thông tin đã sẵn sàng ở cả main và renderer');
  assert.equal(JSON.parse(read('package.json')).author, 'Savify', 'tác giả lấy từ package.json');
  assert.ok(/pkg\.author/.test(main), 'main đọc tác giả từ package.json');
  console.log('about-info-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

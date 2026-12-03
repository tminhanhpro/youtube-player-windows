'use strict';
// GĐ16.9b — Xuất PNG, phần không cần Electron: tên file, kho token một lần, trình tự xuất (hỏi nơi lưu trước, huỷ thì không vẽ), nối dây main.js.
const assert = require('assert'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const X = require('../main/tplexport');
const { Templates } = require('../main/templates');
const root = path.join(__dirname, '..');

// PNG giả hợp lệ w×h (chỉ chữ ký + IHDR + đệm)
const fakePng = (w, h) => { const b = Buffer.alloc(200); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0); b.writeUInt32BE(13, 8); b.write('IHDR', 12); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };

// 1) tên file
assert.equal(X.fileName('Lễ Vu Quy · Đỏ hỷ', 0, 1), 'Lễ Vu Quy · Đỏ hỷ.png', 'giữ dấu tiếng Việt');
assert.equal(X.fileName('Lễ Vu Quy · Đỏ hỷ', 1, 2), 'Lễ Vu Quy · Đỏ hỷ - cảnh 2.png', 'nhiều cảnh: thêm số cảnh');
assert.equal(X.fileName('Mẫu', 0, 1), 'Mẫu.png'); assert.equal(X.fileName('Mẫu', 2, 3), 'Mẫu - cảnh 3.png');
assert.equal(X.fileName('A/B\\C:D*E?F"G<H>I|J', 0, 1), 'A B C D E F G H I J.png', 'ký tự Windows cấm bị bỏ');
assert.equal(X.fileName('  tên   nhiều   khoảng  ', 0, 1), 'tên nhiều khoảng.png'); assert.equal(X.fileName('chấm...', 0, 1), 'chấm.png', 'Windows không cho tên kết thúc bằng dấu chấm');
assert.equal(X.fileName('', 0, 1), 'template.png'); assert.equal(X.fileName(null, 0, 1), 'template.png'); assert.equal(X.fileName('???', 0, 1), 'template.png');
assert.equal(X.fileName('con', 0, 1), '_con.png'); assert.equal(X.fileName('NUL', 0, 1), '_NUL.png'); assert.equal(X.fileName('COM1', 0, 1), '_COM1.png'); assert.equal(X.fileName('console', 0, 1), 'console.png', 'chỉ tên dành riêng nguyên chữ');
assert.ok(X.fileName('x'.repeat(200), 0, 1).length <= X.NAME_MAX + 4); assert.ok(X.fileName('x'.repeat(200), 4, 6).endsWith(' - cảnh 5.png'));
assert.equal(X.withPng('a'), 'a.png'); assert.equal(X.withPng('a.PNG'), 'a.PNG'); assert.equal(X.withPng('a.jpg'), 'a.jpg.png');
console.log('16.9b tên file gợi ý (dấu Việt, ký tự cấm, tên dành riêng, độ dài, số cảnh): đạt');

// 2) PNG
assert.ok(X.isPng(fakePng(1920, 1080))); assert.ok(!X.isPng(Buffer.alloc(300))); assert.ok(!X.isPng(null)); assert.ok(!X.isPng(Buffer.from('PNG')));
assert.deepEqual(X.pngSize(fakePng(1920, 1080)), { w: 1920, h: 1080 }); assert.equal(X.pngSize(Buffer.alloc(300)), null);
console.log('16.9b nhận diện PNG + đọc kích thước: đạt');

// 3) kho token một lần
let now = 1000; const R = new X.RenderData(5000, () => now);
const k = R.put({ a: 1 }); assert.ok(/^[0-9a-f]{16}$/.test(k)); assert.deepEqual(R.take(k), { a: 1 }); assert.equal(R.take(k), null, 'chỉ lấy được một lần');
assert.equal(R.take('khong-co'), null); assert.equal(R.take(undefined), null);
const k2 = R.put({ b: 2 }); now += 5001; assert.equal(R.take(k2), null, 'quá hạn thì mất'); assert.equal(R.size, 0);
const k3 = R.put(1), k4 = R.put(2); assert.notEqual(k3, k4); R.drop(k3); assert.equal(R.take(k3), null); assert.equal(R.size, 1);
console.log('16.9b token xuất ảnh: dùng một lần, hết hạn, huỷ: đạt');

// 4) trình tự xuất với đồ giả
const T = new Templates({ get: (k, d) => (k === 'tplEvent' ? { chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', ngay: '2026-12-20' } : d), set() {} });
const draft = () => { const t = T.get('vuquy-do-hy'); return { id: t.id, name: t.name, group: t.group, bg: t.bg, scenes: t.scenes }; };
const mk = over => { const log = []; const d = Object.assign({
  resolve: dr => T.resolveDraft(dr),
  ask: async n => { log.push(['ask', n]); return 'C:\\Anh\\' + n; },
  render: async (t, i) => { log.push(['render', i, JSON.stringify(t).includes('Thành Đạt & Ngọc Quyên')]); return fakePng(1920, 1080); },
  write: async (p, b) => { log.push(['write', p, b.length]); }
}, over); return { x: X.createExporter(d), log }; };
(async () => {
  let { x, log } = mk(); let r = await x.run(draft(), 1);
  assert.ok(r.ok); assert.equal(r.w, 1920); assert.equal(r.h, 1080); assert.equal(r.path, 'C:\\Anh\\Lễ Vu Quy · Đỏ hỷ - cảnh 2.png'); assert.equal(r.bytes, 200);
  assert.deepEqual(log.map(l => l[0]), ['ask', 'render', 'write'], 'hỏi nơi lưu trước, rồi vẽ, rồi ghi'); assert.equal(log[1][1], 1, 'vẽ đúng cảnh 2'); assert.equal(log[1][2], true, 'chữ đã điền theo Thông tin lễ');
  // huỷ hộp thoại: không vẽ, không ghi
  ({ x, log } = mk({ ask: async n => { log.push(['ask', n]); return null; } })); r = await x.run(draft(), 0); assert.deepEqual(r, { ok: false, reason: 'CANCEL' }); assert.deepEqual(log.map(l => l[0]), ['ask'], 'huỷ thì không vẽ gì');
  // thêm .png khi người dùng gõ tên không đuôi
  ({ x, log } = mk({ ask: async () => 'D:\\x\\anh cuoi' })); r = await x.run(draft(), 0); assert.equal(r.path, 'D:\\x\\anh cuoi.png');
  // chỉ số cảnh sai -> kẹp
  ({ x, log } = mk()); r = await x.run(draft(), 99); assert.ok(r.ok); assert.equal(log[1][1], 1, 'cảnh 99 -> cảnh cuối'); r = await x.run(draft(), -5); assert.equal(log.filter(l => l[0] === 'render').pop()[1], 0); r = await x.run(draft(), 'x'); assert.equal(log.filter(l => l[0] === 'render').pop()[1], 0); r = await x.run(draft()); assert.ok(r.ok);
  // mẫu hỏng
  ({ x, log } = mk()); for (const bad of [null, undefined, {}, { id: 'x', scenes: [] }, 'chuỗi']) { r = await x.run(bad, 0); assert.deepEqual(r, { ok: false, reason: 'INVALID' }); } assert.equal(log.length, 0, 'mẫu hỏng: không mở hộp thoại');
  // lỗi hộp thoại / vẽ / ghi
  ({ x } = mk({ ask: async () => { throw new Error('boom'); } })); r = await x.run(draft(), 0); assert.equal(r.reason, 'DIALOG'); assert.equal(r.message, 'boom');
  ({ x } = mk({ render: async () => { throw new Error('Vẽ mẫu quá 15 giây'); } })); r = await x.run(draft(), 0); assert.equal(r.reason, 'RENDER'); assert.ok(/15 giây/.test(r.message));
  ({ x } = mk({ render: async () => Buffer.alloc(500) })); r = await x.run(draft(), 0); assert.equal(r.reason, 'RENDER', 'ảnh vẽ ra không phải PNG -> báo lỗi, không ghi file rác');
  let wrote = false; ({ x } = mk({ render: async () => Buffer.from('xx'), write: async () => { wrote = true; } })); r = await x.run(draft(), 0); assert.equal(r.reason, 'RENDER'); assert.equal(wrote, false);
  ({ x } = mk({ write: async () => { throw new Error('EACCES'); } })); r = await x.run(draft(), 0); assert.equal(r.reason, 'WRITE'); assert.ok(/EACCES/.test(r.message)); assert.ok(r.path.endsWith('.png'));
  // bận: lần gọi thứ hai khi đang xuất bị từ chối; xong thì xuất lại được, kể cả sau lỗi
  let release; const gate = new Promise(res => { release = res; });
  ({ x } = mk({ render: async () => { await gate; return fakePng(1920, 1080); } })); const p1 = x.run(draft(), 0); await new Promise(r2 => setTimeout(r2, 10));
  assert.equal(x.isBusy(), true); assert.deepEqual(await x.run(draft(), 0), { ok: false, reason: 'BUSY' }); release(); assert.ok((await p1).ok); assert.equal(x.isBusy(), false);
  ({ x } = mk({ render: async () => { throw new Error('x'); } })); await x.run(draft(), 0); assert.equal(x.isBusy(), false, 'sau lỗi vẫn xuất lại được');
  // lệnh resolve ném lỗi
  ({ x } = mk({ resolve: () => { throw new Error('x'); } })); assert.equal((await x.run(draft(), 0)).reason, 'INVALID');
  console.log('16.9b trình tự xuất: hỏi trước vẽ sau, huỷ không vẽ, thêm .png, kẹp cảnh, mẫu hỏng, lỗi hộp thoại / vẽ / ghi, chống xuất chồng: đạt');

  // 5) nối dây main.js
  const main = fs.readFileSync(path.join(root, 'main', 'main.js'), 'utf8'), ed = fs.readFileSync(path.join(root, 'renderer', 'tpl-editor.js'), 'utf8');
  assert.ok(/require\('\.\/tplexport'\)/.test(main)); assert.ok(/tplExportPng:\s*\(draft, scene\)/.test(main)); assert.ok(/tplRenderData:\s*k\s*=>/.test(main));
  assert.ok(/capturePage\(\)/.test(main) && /showSaveDialog/.test(main) && /\.resize\(\{ width: tplexport\.OUT_W/.test(main), 'chụp, hộp thoại lưu, thu về 1920×1080');
  assert.ok(/show: false, width: tplexport\.OUT_W, height: tplexport\.OUT_H/.test(main), 'cửa sổ chụp ẩn, 1920×1080');
  assert.ok(/finally \{ tplRenderData\.drop\(token\); if \(!w\.isDestroyed\(\)\) w\.destroy\(\)/.test(main), 'luôn đóng cửa sổ ẩn và huỷ token, kể cả khi lỗi');
  const fn = main.slice(main.indexOf('async function renderTplPng'), main.indexOf('function tplExporter'));
  assert.ok(!/ctl\.|player|mixer|setScreen|queue/.test(fn), 'xuất ảnh không đụng nhạc / hàng đợi / cảnh đang chiếu (R11)');
  for (const m of new Set([...ed.matchAll(/bridge\.call\('(\w+)'/g)].map(m2 => m2[1]))) assert.ok(new RegExp('\\b' + m + ':\\s').test(main), 'main.js thiếu lệnh ' + m);
  assert.ok(fs.existsSync(path.join(root, 'renderer', 'tpl-render.html')) && fs.existsSync(path.join(root, 'renderer', 'tpl-render.js')));
  assert.ok(/"renderer\/\*\*\/\*"/.test(fs.readFileSync(path.join(root, 'package.json'), 'utf8')), 'package.json đóng gói renderer/**/*');
  console.log('16.9b main.js: lệnh tplExportPng / tplRenderData, cửa sổ ẩn 1920×1080, chụp + hộp thoại lưu, dọn dẹp, không đụng nhạc: đạt');
  console.log('tplexport-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

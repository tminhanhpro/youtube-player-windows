'use strict';
// U7.7 (node) — xuất/nhập sơ đồ Map LED: JSON (build/parse qua ĐÚNG outputs.normMap như Mở dự án), tên file an toàn, kiểm PNG đúng cỡ canvas, bộ vẽ PNG + bảng vùng X/Y/W/H (canvas giả), nối IPC (R3).
const assert = require('assert'), fs = require('fs'), path = require('path');
const X = require('../main/mapexport.js'), O = require('../main/outputs.js'), P = require('../main/project.js'), D = require('../renderer/mapexport.js');
const root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8');

const map = { id: 'm1', name: 'Sân khấu A', canvas: { w: 1920, h: 1080 }, zones: [
  { id: 'z1', name: 'Giữa', x: 384, y: 0, w: 1152, h: 1080 },
  { id: 'z2', name: 'Cánh trái', x: 0, y: 0, w: 384, h: 1080, shape: 'star' },
  { id: 'z3', name: 'Cánh phải', x: 1536, y: 0, w: 384, h: 1080, shape: 'ellipse' }] };
const fixedNow = new Date('2026-12-07T10:00:00Z');

// ---- build
{
  const text = X.build(map, { now: fixedNow }), j = JSON.parse(text);
  assert.equal(j.format, 'sled-ledmap'); assert.equal(j.v, 1); assert.equal(j.name, 'Sân khấu A'); assert.equal(j.exportedAt, '2026-12-07T10:00:00.000Z');
  assert.deepEqual(j.canvas, { w: 1920, h: 1080 }); assert.equal(j.zones.length, 3);
  assert.equal(j.zones[1].shape, 'star'); assert.equal('shape' in j.zones[0], false, 'hình chữ nhật không ghi khoá shape (R2)');
  assert.ok(text.endsWith('\n') && text.includes('\n  '), 'JSON thụt lề, dễ đọc');
  assert.equal(JSON.stringify(Object.keys(j)), JSON.stringify(['format', 'v', 'name', 'exportedAt', 'canvas', 'zones']));
  for (const bad of [null, undefined, 5, 'x', {}, { id: 'm', canvas: { w: 'a', h: 2 } }, { id: 'bad id!', canvas: { w: 100, h: 100 }, zones: [] }]) assert.throws(() => X.build(bad), e => e.code === 'BAD_MAP', 'bản hỏng -> BAD_MAP');
  // vùng hỏng trong bản nháp bị làm sạch trước khi ghi (cùng luật outputs)
  const j2 = JSON.parse(X.build({ ...map, zones: [...map.zones, { id: 'bad', name: 'x', x: 0, y: 0, w: 4, h: 4 }, { id: 'out', name: 'y', x: 1900, y: 0, w: 100, h: 100 }] }));
  assert.equal(j2.zones.length, 3, 'vùng < 16 px và vùng ngoài canvas không được xuất');
}

// ---- parse: đi vòng + cùng hàm kiểm tra như Mở dự án
{
  const text = X.build(map, { now: fixedNow });
  const r = X.parse(text, []);
  assert.equal(r.ok, true); assert.equal(r.dropped, 0); assert.equal(r.clamped, false);
  assert.notEqual(r.map.id, 'm1', 'luôn cấp id mới (không đè cấu hình đang có)'); assert.ok(O.normMap(r.map), 'id mới hợp lệ với outputs');
  assert.deepEqual({ ...r.map, id: 'm1' }, O.normMap(map), 'nội dung giống hệt sau khi đi một vòng');
  assert.notEqual(X.parse(text, []).map.id, X.parse(text, []).map.id, 'mỗi lần nhập một id khác nhau');
  assert.equal(X.parse(text, [{ name: 'sân khấu a' }, { name: 'Sân khấu A (2)' }]).map.name, 'Sân khấu A (3)', 'tên trùng (không phân biệt hoa/thường) thêm « (n)»');
  assert.equal(X.parse('\uFEFF' + text, []).ok, true, 'BOM đầu file được bỏ');
  assert.equal(X.parse(Buffer.from(text, 'utf8'), []).ok, true, 'nhận cả Buffer');
  // CÙNG HÀM với Mở dự án: nhập một file dự án chứa đúng dữ liệu này cho vùng/canvas y hệt
  const dirty = { format: 'sled-ledmap', v: 1, name: 'T', canvas: { w: '1280', h: 720.4 }, zones: [
    { id: 'a', name: 'ok', x: '10', y: 10.6, w: '200', h: 100, shape: 'hex' }, { id: 'a', name: 'trùng id', x: 0, y: 0, w: 50, h: 50 },
    { id: 'b', name: 'nhỏ', x: 0, y: 0, w: 5, h: 50 }, { id: 'c', name: 'ngoài', x: 1200, y: 0, w: 200, h: 50 }, 'rác', null, { id: 'd e', name: 'id xấu', x: 0, y: 0, w: 50, h: 50 }, { id: 'f', name: 'lạ', x: 0, y: 0, w: 50, h: 50, shape: 'zzz' }] };
  const a = X.parse(JSON.stringify(dirty), []);
  const proj = P.parse(JSON.stringify({ v: 1, decks: [], ledMaps: [{ id: 'm9', name: 'T', canvas: dirty.canvas, zones: dirty.zones }] }));
  assert.equal(a.ok, true); assert.equal(proj.ok, true);
  assert.deepEqual({ ...a.map, id: 'm9' }, proj.project.ledMaps[0], 'nhập JSON và Mở dự án cho CÙNG kết quả (cùng outputs.normMap)');
  assert.deepEqual(a.map.zones.map(z => z.id), ['a', 'f']); assert.equal(a.map.zones[0].shape, 'hex'); assert.equal('shape' in a.map.zones[1], false, 'hình lạ -> bỏ (R4)');
  assert.equal(a.dropped, 6, 'đếm vùng bị bỏ: trùng id, nhỏ, ngoài, rác, null, id xấu'); assert.equal(a.clamped, false);
}
{ // quá 12 vùng, canvas ngoài giới hạn, không còn vùng dùng được
  const many = Array.from({ length: 15 }, (_, i) => ({ id: 'z' + i, name: 'V' + i, x: i * 10, y: 0, w: 20, h: 20 }));
  const r = X.parse(JSON.stringify({ canvas: { w: 1920, h: 1080 }, zones: many }), []);
  assert.equal(r.map.zones.length, 12); assert.equal(r.dropped, 3, 'quá 12 vùng: bỏ phần thừa và báo');
  const big = X.parse(JSON.stringify({ canvas: { w: 99999, h: 99999 }, zones: [] }), []);
  assert.equal(big.ok, true); assert.equal(big.clamped, true, 'cỡ ngoài giới hạn bị ép và báo'); assert.ok(big.map.canvas.w * big.map.canvas.h <= O.CANVAS_MAX_AREA);
  assert.equal(big.map.zones.length, 1, 'không có vùng -> 1 vùng toàn canvas (như Mở dự án)'); assert.equal(big.dropped, 0);
  const none = X.parse(JSON.stringify({ canvas: { w: 800, h: 600 }, zones: [{ id: 'x', x: 0, y: 0, w: 1, h: 1 }] }), []);
  assert.equal(none.map.zones.length, 1); assert.equal(none.dropped, 1, 'toàn vùng hỏng: vùng toàn canvas tự thêm không bị tính là giữ');
}

// ---- parse: lý do từ chối (không ném lỗi, không đoán)
{
  const why = t => { const r = X.parse(t, []); assert.equal(r.ok, false); return r.reason; };
  assert.equal(why('{ không phải json'), 'BAD_JSON'); assert.equal(why(''), 'BAD_JSON'); assert.equal(why(undefined), 'BAD_JSON'); assert.equal(why(42), 'BAD_JSON');
  assert.equal(why('[]'), 'NOT_MAP'); assert.equal(why('null'), 'NOT_MAP'); assert.equal(why('"x"'), 'NOT_MAP'); assert.equal(why('{}'), 'NOT_MAP');
  assert.equal(why(JSON.stringify({ canvas: { w: 10, h: 10 } })), 'NOT_MAP', 'thiếu zones'); assert.equal(why(JSON.stringify({ zones: [] })), 'NOT_MAP', 'thiếu canvas');
  assert.equal(why(JSON.stringify({ canvas: { w: 'a', h: 'b' }, zones: [] })), 'NOT_MAP', 'canvas không phải số');
  assert.equal(why(JSON.stringify({ format: 'khac', v: 1, canvas: { w: 100, h: 100 }, zones: [] })), 'NOT_MAP', 'sai định dạng');
  assert.equal(why(JSON.stringify({ format: 'sled-ledmap', v: 2, canvas: { w: 100, h: 100 }, zones: [] })), 'VERSION');
  assert.equal(why(JSON.stringify({ v: 1, decks: [], clips: {}, ledMaps: [] })), 'IS_PROJECT', 'file dự án -> bảo dùng Mở dự án');
  assert.equal(why('{"a":"' + 'x'.repeat(X.MAX_BYTES) + '"}'), 'TOO_BIG');
  assert.equal(X.MAX_BYTES, 1024 * 1024);
}

// ---- tên file (R10)
{
  assert.equal(X.fileName('Sân khấu A', X.EXT), 'San khau A.ledmap.json'); assert.equal(X.fileName('Đèn/Đỏ:*?"<>|', '.png'), 'DenDo.png');
  assert.equal(X.fileName('', '.png'), 'map-led.png'); assert.equal(X.fileName(null, '.png'), 'map-led.png'); assert.equal(X.fileName('...', '.png'), 'map-led.png');
  assert.equal(X.fileName('a'.repeat(100), '.png').length, 44); assert.ok(/^[A-Za-z0-9 ._-]+$/.test(X.fileName('Tiệc cưới ❤ 2026', X.EXT)));
}

// ---- PNG đúng cỡ canvas
{
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const png = (w, h) => { const b = Buffer.alloc(40); sig.copy(b); b.writeUInt32BE(13, 8); b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };
  assert.deepEqual(X.pngSize(png(1920, 1080)), { w: 1920, h: 1080 }); assert.equal(X.pngSize(Buffer.alloc(40)), null); assert.equal(X.pngSize('x'), null); assert.equal(X.pngSize(Buffer.alloc(10)), null);
  const ok = X.checkPng(png(1920, 1080).toString('base64'), map); assert.equal(ok.ok, true); assert.equal(ok.buf.length, 40);
  assert.equal(X.checkPng('data:image/png;base64,' + png(1920, 1080).toString('base64'), map).ok, true, 'nhận data URL');
  assert.equal(X.checkPng(png(1920, 1079).toString('base64'), map).reason, 'SIZE', 'sai 1 điểm ảnh = từ chối (đúng cỡ canvas)');
  assert.equal(X.checkPng(png(1080, 1920).toString('base64'), map).reason, 'SIZE');
  assert.equal(X.checkPng(Buffer.alloc(40, 1).toString('base64'), map).reason, 'BAD_PNG', 'không phải PNG');
  assert.equal(X.checkPng('***', map).reason, 'BAD_PNG'); assert.equal(X.checkPng('', map).reason, 'BAD_PNG'); assert.equal(X.checkPng(null, map).reason, 'BAD_PNG'); assert.equal(X.checkPng(5, map).reason, 'BAD_PNG');
  assert.equal(X.checkPng(png(1, 1).toString('base64'), null).reason, 'BAD_MAP');
  assert.equal(X.checkPng('A'.repeat(Math.ceil(X.MAX_PNG_BYTES * 1.4) + 8), map).reason, 'TOO_BIG');
}

// ---- bảng vùng + bộ vẽ trên canvas giả
function fakeCtx(w, h) {
  const calls = [], texts = [];
  const ctx = {
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '10px x', textAlign: '', textBaseline: '', globalAlpha: 1, globalCompositeOperation: 'source-over',
    save() { calls.push('save'); }, restore() { calls.push('restore'); }, beginPath() { calls.push('beginPath'); }, closePath() {}, rect(...a) { calls.push(['rect', ...a]); }, clip() { calls.push('clip'); },
    ellipse() { calls.push('ellipse'); }, moveTo() { calls.push('moveTo'); }, lineTo() { calls.push('lineTo'); }, fill() { calls.push('fill'); }, stroke() { calls.push('stroke'); },
    fillRect(x, y, a, b) { calls.push(['fillRect', x, y, a, b, this.fillStyle, this.globalAlpha]); }, strokeRect(x, y, a, b) { calls.push(['strokeRect', x, y, a, b]); },
    fillText(t, x, y) { texts.push({ t: String(t), x, y, font: this.font }); },
    measureText(t) { const px = Number((/(\d+)px/.exec(this.font) || [0, 10])[1]); return { width: String(t).length * px * 0.55 }; }
  };
  return { ctx, calls, texts };
}
{
  const plan = X.pngPlan(map);
  assert.equal(plan.w, 1920); assert.equal(plan.h, 1080); assert.equal(plan.name, 'Sân khấu A');
  assert.deepEqual(plan.rows.map(r => [r.n, r.id, r.x, r.y, r.w, r.h, r.shape]), [[1, 'z1', 384, 0, 1152, 1080, 'rect'], [2, 'z2', 0, 0, 384, 1080, 'star'], [3, 'z3', 1536, 0, 384, 1080, 'ellipse']]);
  assert.equal(X.pngPlan(null), null);
  const f = fakeCtx(1920, 1080), r = D.draw(f.ctx, plan);
  assert.equal(r.table, true); assert.equal(r.fontPx, Math.round(1080 / 40), 'chữ co theo cạnh ngắn của canvas');
  assert.deepEqual(f.calls.find(c => Array.isArray(c) && c[0] === 'fillRect'), ['fillRect', 0, 0, 1920, 1080, '#0b0b12', 1], 'nền phủ đúng cả canvas W×H');
  assert.ok(f.calls.some(c => Array.isArray(c) && c[0] === 'strokeRect' && c[3] === 1919 && c[4] === 1079), 'viền canvas ở mép');
  const T = f.texts.map(q => q.t);
  assert.ok(T.some(t => t.includes('1920 × 1080') && t.includes('Sân khấu A')), 'tiêu đề bảng có tên + cỡ canvas');
  for (const h of ['#', 'Tên', 'X', 'Y', 'Rộng', 'Cao']) assert.ok(T.includes(h), 'cột ' + h);
  for (const z of plan.rows) for (const v of [z.name, z.x, z.y, z.w, z.h]) assert.ok(T.includes(String(v)), 'bảng có ' + v + ' của ' + z.name);
  assert.ok(T.includes('1152') && T.includes('384') && T.includes('1536'));
  assert.ok(T.includes('1 · Giữa') && T.includes('2 · Cánh trái') && T.includes('1152 × 1080'), 'nhãn vùng: số thứ tự · tên, và cỡ');
  assert.ok(f.calls.filter(c => c === 'lineTo').length >= 9 && f.calls.includes('ellipse'), 'vùng vẽ ĐÚNG hình (sao = đa giác, elip)');
  assert.ok(r.panel && r.panel.x > 0 && r.panel.y > 0 && r.panel.x + r.panel.w < 1920 && r.panel.y + r.panel.h < 1080, 'bảng nằm trọn trong canvas');
  const rows = f.texts.filter(q => q.t === '2'); assert.ok(rows.length >= 1);
  assert.equal(f.calls.filter(c => c === 'save').length, f.calls.filter(c => c === 'restore').length, 'save/restore cân nhau');
}
{ // tên dài bị cắt; canvas nhỏ -> chữ ≥ 9 px; canvas quá nhỏ -> bỏ bảng nhưng vẫn vẽ vùng
  const small = O.normMap({ id: 'm2', name: 'N', canvas: { w: 1280, h: 384 }, zones: [{ id: 'a', name: 'Tên rất rất dài vượt quá mười tám ký tự', x: 0, y: 0, w: 640, h: 384 }, { id: 'b', name: 'B', x: 640, y: 0, w: 640, h: 384 }] });
  const f = fakeCtx(1280, 384), r = D.draw(f.ctx, X.pngPlan(small));
  assert.equal(r.fontPx, Math.max(9, Math.round(384 / 40))); assert.ok(f.texts.some(q => q.t === 'Tên rất rất dài v…'), 'tên dài cắt ở 18 ký tự + …');
  const tiny = O.normMap({ id: 'm3', name: 'N', canvas: { w: 64, h: 48 }, zones: [{ id: 'a', name: 'A', x: 0, y: 0, w: 32, h: 48 }, { id: 'b', name: 'B', x: 32, y: 0, w: 32, h: 48 }] });
  const g = fakeCtx(64, 48), s = D.draw(g.ctx, X.pngPlan(tiny));
  assert.equal(s.table, false, 'canvas 64×48 không đủ chỗ cho bảng'); assert.equal(s.panel, null); assert.equal(s.fontPx, 9);
  assert.ok(g.texts.some(q => q.t === '1 · A'), 'vẫn vẽ vùng + nhãn');
  assert.equal(D.fontFor({ w: 7680, h: 4320 }), 40, 'trần chữ 40 px');
}

// ---- nối vào ứng dụng (R3: chỉ cửa sổ máy tính; điện thoại không có đường vào)
{
  const main = rd('main/main.js'), srv = rd('main/server.js'), html = rd('renderer/mapled.html'), js = rd('renderer/mapled.js'), pkg = rd('package.json');
  for (const c of ['ledMapExportJson', 'ledMapExportPng', 'ledMapImportJson']) { assert.ok(main.includes(c + ':'), 'main.js có lệnh ' + c); assert.ok(!srv.includes(c), 'server.js (điện thoại) KHÔNG biết ' + c); assert.ok(js.includes(c), 'Map LED gọi ' + c); }
  for (const id of ['xpPng', 'xpJson', 'xpImp']) assert.ok(html.includes('id="' + id + '"'), 'có nút ' + id);
  assert.ok(html.indexOf('mapexport.js') > 0 && html.indexOf('mapexport.js') < html.indexOf('mapled.js'), 'nạp mapexport.js trước mapled.js');
  assert.ok(main.includes("require('./mapexport')"));
  assert.ok(!/ledMapImportJson[^\n]*ledMapSave|settings\.ledMaps\s*=[^\n]*mapexport/.test(main), 'nhập JSON không tự ghi cấu hình (chỉ trả bản nháp)');
  assert.ok(pkg.includes('node scripts/mapled-export-test.js'), 'test đã vào npm run check');
}
console.log('mapled-export-test: OK');

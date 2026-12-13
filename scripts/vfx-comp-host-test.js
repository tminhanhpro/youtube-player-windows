'use strict';
// U9.6b (node, DOM giả) — bộ gắn bộ lọc toàn composition lên nhóm lớp của cửa sổ Output (renderer/vfx-comp.js → createHost) + dây nối vào kmixlayers.js / tv.html:
//  1) không hiệu ứng = không bộ lọc; có hiệu ứng = <svg><filter id="kx-comp-N"> đặt vào trang và box.style.filter = url(#kx-comp-N);
//  2) cùng chữ ký thì không dựng lại; đổi nội dung thì dùng id MỚI rồi mới gỡ bộ lọc cũ (không để lọt khung không lọc); id không bao giờ lặp lại;
//  3) mọi hiệu ứng tắt / mức «không đổi» / chỉ có Biến dạng -> gỡ bộ lọc; gỡ nhiều lần không lỗi;
//  4) lỗi bất kỳ (createElement ném lỗi) -> gỡ bộ lọc, không ném ra ngoài;
//  5) kmixlayers.js nối đúng (apply gọi host, clearAll gỡ, info báo comp); tv.html nạp vfx-comp.js sau vfx-color.js và trước kmixlayers.js; không có đường từ điện thoại (R3).
const assert = require('assert'), fs = require('fs'), path = require('path');
const CP = require('../renderer/vfx-comp'); require('../renderer/vfx-color');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

function fakeDoc(opts) {
  const body = { children: [], appendChild(h) { this.children.push(h); return h; } };
  const doc = { body, created: 0, createElement(tag) {
    if (opts && opts.throwOnCreate) throw new Error('boom');
    doc.created++;
    const h = { tag, style: {}, attrs: {}, innerHTML: '', removed: false, setAttribute(k, v) { this.attrs[k] = v; }, remove() { this.removed = true; body.children = body.children.filter(x => x !== this); } };
    return h;
  } };
  return doc;
}
const mkBox = doc => ({ style: { filter: '' }, ownerDocument: doc });

// 1) cơ bản
{
  const doc = fakeDoc(), box = mkBox(doc), h = CP.createHost(box, doc);
  assert.equal(h.apply(undefined), false); assert.equal(h.apply([]), false); assert.equal(h.apply('rác'), false);
  assert.equal(box.style.filter, '', 'không hiệu ứng: không có bộ lọc'); assert.equal(doc.body.children.length, 0); assert.equal(doc.created, 0, 'không dựng gì');
  assert.deepEqual(h.info(), { n: 0, id: '', sig: '' });
  assert.equal(h.apply([{ id: 'sepia', p: { amount: 0.6 } }, { id: 'posterize', p: { levels: 5 } }]), true);
  assert.equal(box.style.filter, 'url(#kx-comp-1)'); assert.equal(doc.body.children.length, 1);
  const holder = doc.body.children[0]; assert.ok(holder.innerHTML.includes('<filter id="kx-comp-1"'), 'svg mang đúng id'); assert.equal(holder.attrs['aria-hidden'], 'true'); assert.ok(/pointer-events:none/.test(holder.style.cssText));
  assert.ok(h.info().n >= 2, 'đếm số bước đang chạy (sepia 2 bước + posterize 1)');
  assert.equal(h.info().id, 'kx-comp-1');
  // cùng chữ ký (khoá thừa không tính) -> không dựng lại
  assert.equal(h.apply([{ id: 'sepia', p: { amount: 0.6 }, zz: 1 }, { id: 'posterize', p: { levels: 5 } }]), true);
  assert.equal(doc.created, 1, 'không dựng lại khi không đổi'); assert.equal(box.style.filter, 'url(#kx-comp-1)');
}

// 2) đổi nội dung -> id mới, gỡ cũ sau; id không lặp
{
  const doc = fakeDoc(), box = mkBox(doc), h = CP.createHost(box, doc);
  h.apply([{ id: 'invert' }]); const first = doc.body.children[0];
  h.apply([{ id: 'invert', p: { amount: 0.4 } }]);
  assert.equal(box.style.filter, 'url(#kx-comp-2)', 'id mới (trình duyệt không vẽ lại khi đổi nội dung cùng id)'); assert.ok(first.removed, 'bộ lọc cũ đã gỡ'); assert.equal(doc.body.children.length, 1, 'chỉ còn một bộ lọc trong trang');
  assert.ok(doc.body.children[0].innerHTML.includes('id="kx-comp-2"'));
  h.apply([{ id: 'invert', on: false }]); assert.equal(box.style.filter, '', 'tắt hết -> gỡ'); assert.equal(doc.body.children.length, 0);
  h.apply([{ id: 'invert' }]); assert.equal(box.style.filter, 'url(#kx-comp-3)', 'id không bao giờ lặp lại sau khi gỡ');
  h.apply(null); assert.equal(box.style.filter, '', 'null -> gỡ'); assert.equal(doc.body.children.length, 0); assert.equal(h.info().n, 0);
  for (let i = 0; i < 3; i++) h.clear(); assert.equal(box.style.filter, '', 'gỡ nhiều lần không lỗi');
  h.apply([{ id: 'invert' }]); h.clear(); assert.equal(doc.body.children.length, 0, 'clear gỡ cả phần tử svg'); assert.equal(h.info().id, '');
  for (let i = 0; i < 40; i++) h.apply([{ id: 'invert', p: { amount: 0.1 + i / 100 } }]);
  assert.equal(doc.body.children.length, 1, 'đổi liên tục 40 lần vẫn chỉ còn một phần tử svg (không rò)');
}

// 3) không còn gì để chạy
{
  const doc = fakeDoc(), box = mkBox(doc), h = CP.createHost(box, doc);
  h.apply([{ id: 'saturation' }, { id: 'brightcontrast' }, { id: 'sepia', p: { amount: 0 } }]); assert.equal(box.style.filter, '', 'toàn mức «không đổi» -> không bộ lọc'); assert.equal(doc.body.children.length, 0);
  h.apply([{ id: 'kaleido' }, { id: 'twirl' }]); assert.equal(box.style.filter, '', 'chỉ có Biến dạng -> không bộ lọc');
  h.apply([{ id: 'sepia' }]); assert.ok(box.style.filter.startsWith('url(#kx-comp-')); h.apply([{ id: 'sepia' }, { id: 'kaleido' }]); assert.ok(box.style.filter.startsWith('url(#kx-comp-'), 'Biến dạng bị bỏ nhưng Màu còn chạy');
}

// 4) lỗi
{
  const doc = fakeDoc({ throwOnCreate: true }), box = mkBox(doc), h = CP.createHost(box, doc);
  let r; assert.doesNotThrow(() => { r = h.apply([{ id: 'sepia' }]); }); assert.equal(r, false); assert.equal(box.style.filter, '', 'lỗi dựng -> không để lại bộ lọc hỏng');
  assert.equal(CP.createHost(null, null).apply([{ id: 'sepia' }]), false, 'không có box/trang -> bỏ qua');
  const o3 = {}, d3 = fakeDoc(o3), b3 = mkBox(d3), h3 = CP.createHost(b3, d3); assert.equal(h3.apply([{ id: 'sepia' }]), true); assert.ok(b3.style.filter);
  o3.throwOnCreate = true; assert.doesNotThrow(() => { r = h3.apply([{ id: 'invert' }]); }); assert.equal(r, false); assert.equal(b3.style.filter, '', 'đang chạy mà lỗi giữa chừng -> gỡ bộ lọc cũ (không để hình lệch với dữ liệu)'); assert.equal(d3.body.children.length, 0, 'và gỡ cả phần tử svg cũ');
  const d2 = fakeDoc(), b2 = mkBox(d2), h2 = CP.createHost(b2, d2); h2.apply([{ id: 'sepia' }]);
  const bad = { get style() { throw new Error('x'); } }; assert.doesNotThrow(() => CP.createHost(bad, d2).apply([{ id: 'sepia' }]), 'box hỏng không ném lỗi');
}

// 5) dây nối
{
  const kl = read('renderer/kmixlayers.js'), tv = read('renderer/tv.html');
  assert.ok(/root\.sledVfxComp \? root\.sledVfxComp\.createHost\(box\) : null/.test(kl), 'kmixlayers tạo host (không có vfx-comp.js thì bỏ qua)');
  assert.ok(/compHost\.apply\(plan\.compFx\)/.test(kl), 'apply truyền plan.compFx (không có = gỡ)');
  assert.ok(/function clearAll\(\) \{[^}]*compHost\.clear\(\)/s.test(kl), 'clearAll/destroy gỡ bộ lọc');
  assert.ok(/comp: compHost \? compHost\.info\(\)\.n : 0/.test(kl), 'info() báo số bước đang chạy');
  const a = tv.indexOf('vfx-color.js'), b = tv.indexOf('vfx-comp.js'), c = tv.indexOf('kmixlayers.js'); assert.ok(a > 0 && b > a && b < c, 'tv.html nạp vfx-comp.js sau vfx-color.js, trước kmixlayers.js');
  const applyBody = kl.slice(kl.indexOf('function apply(plan)'), kl.indexOf('function clearAll()'));
  assert.ok(applyBody.indexOf('compHost.apply') > applyBody.indexOf('plan.active === false'), 'plan không active thì chỉ clearAll (đã gỡ bộ lọc)');
  for (const f of ['main/server.js', 'web/app.js', 'web/index.html', 'main/controller.js']) if (fs.existsSync(path.join(__dirname, '..', f))) assert.ok(!/compFx/.test(read(f)), f + ' không đụng compFx (R3)');
  assert.ok(read('package.json').includes('vfx-comp-host-test.js'), 'đã đưa vào package.json (check)');
}
console.log('vfx-comp-host-test: OK');

'use strict';
// GĐ17.4 (node) — clip có `zoneId` TUỲ CHỌN: main giữ khi đúng dạng id vùng, bỏ khi lạ; clip cũ (không zoneId) không đổi một chữ; zoneId đi qua prepClip/tplClip.
const assert = require('assert'), fs = require('fs'), path = require('path');
const { normClip, prepClip, tplClip } = require('../main/mixer');
const base = { id: 'k1', name: 'A', kind: 'video', path: 'C:\\a.mp4', loop: true, audio: false, url: 'http://127.0.0.1:3000/x' };

// clip cũ: không có khoá zoneId (deepEqual với dạng cũ không đổi)
{ const n = normClip(base); assert.equal('zoneId' in n, false, 'không zoneId -> không có khoá'); assert.deepEqual(Object.keys(n), ['id', 'name', 'kind', 'path', 'loop', 'audio', 'url']); }
// zoneId hợp lệ giữ nguyên
for (const z of ['trai', 'z_full', 'a-b_9', 'x'.repeat(24)]) assert.equal(normClip({ ...base, zoneId: z }).zoneId, z, 'giữ ' + z);
// zoneId lạ bị bỏ (không ép thành chuỗi rỗng, không có khoá)
for (const z of ['', ' ', 'a b', 'a/b', '../x', 'x'.repeat(25), 'tiếng việt', 7, null, undefined, [], {}, true, '<script>']) { const n = normClip({ ...base, zoneId: z }); assert.equal('zoneId' in n, false, 'bỏ zoneId lạ: ' + JSON.stringify(z)); assert.ok(n.id === 'k1', 'clip vẫn dùng được'); }
// prepClip giữ zoneId (đường đi của clip từ giao diện)
{
  const deps = { isAbs: () => true, kindOf: () => 'video', isFile: () => true, urlFor: () => 'http://127.0.0.1:3000/f' };
  assert.equal(prepClip({ id: 'k2', path: 'C:\\a.mp4', zoneId: 'phai' }, deps).zoneId, 'phai');
  assert.equal('zoneId' in prepClip({ id: 'k2', path: 'C:\\a.mp4', zoneId: 'bad id' }, deps), false);
  assert.equal('zoneId' in prepClip({ id: 'k2', path: 'C:\\a.mp4' }, deps), false);
}
// clip Template (main dựng): zoneId qua normClip cũng giữ; không có thì không có khoá
{
  const tpl = { id: 't1', name: 'M', scenes: [{ ms: 1000, layers: [] }] };
  const c = tplClip(tpl, 'Mẫu'); assert.equal('zoneId' in c, false);
  const z = normClip({ ...c, zoneId: 'giua' }); assert.equal(z.zoneId, 'giua'); assert.equal(z.kind, 'tpl');
  assert.equal('zoneId' in normClip({ ...c, zoneId: '!!' }), false);
}
// phía renderer: có setZones/zoneOf, và 3 chỗ gọi (tv.js, dashboard.js) — chỉ vẽ, không gửi lệnh
{
  const r = f => fs.readFileSync(path.join(__dirname, '..', 'renderer', f), 'utf8');
  assert.ok(/setZones,/.test(r('mixer.js')) && /function place\(/.test(r('mixer.js')), 'mixer.js có setZones + place');
  assert.ok(/led\.mixer\(\)\.setZones\(/.test(r('tv.js')), 'tv.js chuyển vùng cho bộ vẽ');
  const d = r('dashboard.js'), i = d.indexOf('function applyLedZones'); assert.ok(i > 0 && /ledPrevMx\.setZones/.test(d.slice(i, i + 200)) && !/bridge\.(send|call)\('(mixer|take|cut)/.test(d.slice(i, i + 400)), 'dashboard: Program + Preview theo vùng, chỉ vẽ');
}
console.log('17.4 clip zoneId (tuỳ chọn, giữ đúng dạng id, bỏ giá trị lạ, clip cũ không đổi, qua prepClip/tplClip): đạt');

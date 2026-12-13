'use strict';
// U7.8 (node) — chế độ nội dung của Map LED: «Theo vùng» (mặc định, như cũ) / «Trải dài» (một hình chạy cả canvas, chỉ hiện trong các vùng).
// Phủ: mặt nạ SVG (zoneshape), chuẩn hoá (outputs.normMap / effective), xuất-nhập JSON (mapexport), bản nháp (mapled-core), dự án cũ, bộ vẽ (đọc mã nguồn).
const assert = require('assert'), fs = require('fs'), path = require('path');
const Z = require('../renderer/zoneshape.js'), O = require('../main/outputs.js'), X = require('../main/mapexport.js'), P = require('../main/project.js'), C = require('../renderer/mapled-core.js');
const root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const decode = css => { const m = /^url\("data:image\/svg\+xml,(.*)"\)$/.exec(css); assert.ok(m, 'dạng url(data:image/svg+xml,...)'); return decodeURIComponent(m[1]); };

const zones = [
  { id: 'a', name: 'Trái', x: 0, y: 0, w: 384, h: 1080 },
  { id: 'b', name: 'Giữa', x: 384, y: 0, w: 1152, h: 1080, shape: 'ellipse' },
  { id: 'c', name: 'Phải', x: 1536, y: 0, w: 384, h: 1080, shape: 'star' }];
const map = { id: 'm1', name: 'Sân khấu A', canvas: { w: 1920, h: 1080 }, zones };

// ---- 1) mặt nạ: hợp các vùng, đúng hình từng vùng, tọa độ canvas
{
  const svg = Z.spanMaskSvg(zones, 1920, 1080);
  assert.ok(svg.startsWith('<svg ') && svg.includes('viewBox="0 0 1920 1080"') && svg.includes('preserveAspectRatio="none"'));
  assert.ok(svg.includes('<rect x="0" y="0" width="384" height="1080"/>'), 'vùng chữ nhật');
  assert.ok(svg.includes('<ellipse cx="960" cy="540" rx="576" ry="540"/>'), 'vùng elip');
  assert.ok(svg.includes('<polygon points="'), 'vùng sao là đa giác');
  assert.equal((svg.match(/<polygon/g) || []).length, 1);
  const star = Z.unitPoints('star'), first = star[0];
  assert.ok(svg.includes('points="' + (Math.round((1536 + first[0] * 384) * 100) / 100) + ',' + (Math.round((0 + first[1] * 1080) * 100) / 100)), 'đỉnh đầu của sao đúng chỗ');
  const rr = Z.spanMaskSvg([{ x: 10, y: 20, w: 100, h: 50, shape: 'round' }], 400, 300);
  assert.ok(rr.includes('rx="18"') && rr.includes('ry="9"'), 'bo góc 18% cạnh');
  const css = Z.spanMaskCss(zones, 1920, 1080);
  assert.ok(decode(css) === svg, 'CSS = SVG đã mã hoá, giải mã lại đúng');
  assert.ok(!/[ "<>]/.test(css.slice(5, -2)), 'dữ liệu trong url đã mã hoá');
  // R4: vùng hỏng/canvas lạ -> không mặt nạ (bộ vẽ rơi về hành vi cũ)
  assert.equal(Z.spanMaskSvg([], 1920, 1080), ''); assert.equal(Z.spanMaskSvg(zones, 0, 1080), ''); assert.equal(Z.spanMaskSvg(null, 100, 100), '');
  assert.equal(Z.spanMaskCss([{ x: 'a', y: 0, w: 1, h: 1 }, null, { x: 0, y: 0, w: 0, h: 5 }], 100, 100), '');
  const mixed = Z.spanMaskSvg([{ x: 'a', y: 0, w: 1, h: 1 }, { x: 5, y: 5, w: 10, h: 10, shape: 'lạ' }], 100, 100);
  assert.equal((mixed.match(/<rect/g) || []).length, 1, 'bỏ vùng hỏng, hình lạ = chữ nhật');
}

// ---- 2) chuẩn hoá ở main (R2/R4)
{
  assert.deepEqual(O.CONTENT_MODES.map(m => m.id), ['zones', 'span']); assert.deepEqual(O.CONTENT_MODES.map(m => m.name), ['Theo vùng', 'Trải dài']);
  assert.ok(Object.isFrozen(O.CONTENT_MODES) && Object.isFrozen(O.CONTENT_MODES[0]));
  for (const v of ['span']) assert.equal(O.normContent(v), 'span');
  for (const v of [undefined, null, '', 'zones', 'SPAN', 'Span', 1, true, {}, [], 'lạ']) assert.equal(O.normContent(v), 'zones', 'giá trị lạ -> Theo vùng: ' + JSON.stringify(v));
  assert.equal('content' in O.normMap(map), false, 'Map cũ không có khoá content (R2)');
  assert.equal('content' in O.normMap({ ...map, content: 'zones' }), false, 'Theo vùng không ghi khoá');
  assert.equal('content' in O.normMap({ ...map, content: 'rác' }), false);
  assert.equal(O.normMap({ ...map, content: 'span' }).content, 'span');
  // Trải dài không đổi vùng/canvas
  assert.deepEqual(O.normMap({ ...map, content: 'span' }).zones, O.normMap(map).zones);
  // effective: chỉ có `content` khi Trải dài và có Map đang dùng
  const e0 = O.effective({ mode: 'auto' }, [map], 'm1'); assert.equal('content' in e0, false);
  const e1 = O.effective({ mode: 'auto' }, [{ ...map, content: 'span' }], 'm1'); assert.equal(e1.content, 'span'); assert.equal(e1.zones.length, 3); assert.equal(e1.mapId, 'm1');
  assert.equal('content' in O.effective({ mode: 'auto' }, [{ ...map, content: 'span' }], ''), false, 'không dùng Map nào -> không Trải dài');
  assert.equal('content' in O.effective({ mode: 'custom', w: 1920, h: 1080 }, [], ''), false);
  // lưu qua upsertMap giữ khoá; đổi lại Theo vùng thì bỏ khoá
  const u = O.upsertMap([], { ...map, content: 'span' }); assert.ok(u.ok && u.map.content === 'span' && u.maps[0].content === 'span');
  const u2 = O.upsertMap(u.maps, { ...map, content: 'zones' }); assert.equal('content' in u2.maps[0], false);
}

// ---- 3) xuất / nhập JSON
{
  const fixedNow = new Date('2026-12-07T10:00:00Z');
  const j0 = JSON.parse(X.build(map, { now: fixedNow }));
  assert.equal(JSON.stringify(Object.keys(j0)), JSON.stringify(['format', 'v', 'name', 'exportedAt', 'canvas', 'zones']), 'Theo vùng: file y như U7.7');
  const text = X.build({ ...map, content: 'span' }, { now: fixedNow }), j1 = JSON.parse(text);
  assert.equal(j1.content, 'span'); assert.equal(JSON.stringify(Object.keys(j1)), JSON.stringify(['format', 'v', 'name', 'exportedAt', 'canvas', 'zones', 'content']));
  const r = X.parse(text, []); assert.ok(r.ok); assert.equal(r.map.content, 'span', 'nhập lại giữ Trải dài');
  const r0 = X.parse(X.build(map, { now: fixedNow }), []); assert.ok(r0.ok); assert.equal('content' in r0.map, false, 'file cũ nhập vào = Theo vùng');
  const bad = JSON.parse(text); bad.content = { x: 1 }; const rb = X.parse(JSON.stringify(bad), []); assert.ok(rb.ok); assert.equal('content' in rb.map, false, 'content hỏng -> Theo vùng, không từ chối file');
}

// ---- 4) dự án: Mở dự án giữ content; dự án cũ vẫn mở như cũ
{
  const proj = P.parse(JSON.stringify({ v: 1, decks: [], ledMaps: [{ ...map, content: 'span' }, { ...map, id: 'm2', name: 'B' }] }));
  assert.ok(proj && proj.ok !== false, 'mở được');
  const maps = (proj.data || proj.project || proj).ledMaps || (proj.settings && proj.settings.ledMaps);
  assert.ok(Array.isArray(maps) && maps.length === 2, 'có 2 cấu hình');
  assert.equal(maps[0].content, 'span'); assert.equal('content' in maps[1], false);
}

// ---- 5) bản nháp ở cửa sổ Map LED (mapled-core)
{
  assert.deepEqual(C.CONTENT_MODES.map(m => m.id), ['zones', 'span']);
  assert.equal(C.normContent('span'), 'span'); assert.equal(C.normContent('x'), 'zones');
  const d = C.draftOf(map); assert.equal('content' in d, false);
  const s = C.withContent(d, 'span'); assert.equal(s.content, 'span'); assert.equal(s.zones, d.zones, 'chia sẻ vùng, không nhân đôi'); assert.equal('content' in d, false, 'không sửa bản gốc');
  assert.notEqual(C.canon(s), C.canon(d), 'đổi chế độ = có thay đổi chưa lưu');
  assert.equal(C.canon(C.withContent(s, 'zones')), C.canon(d), 'đổi lại = hết thay đổi');
  assert.equal('content' in C.withContent(s, 'zones'), false);
  assert.equal(C.canon(C.draftOf({ ...map, content: 'span' })), C.canon(s), 'mở bản đã lưu Trải dài = đúng bản nháp');
  assert.equal(C.canon(C.draftOf({ ...map, content: 'span' })) === C.canon(d), false);
  assert.equal(C.draftOf({ ...map, content: 'span' }).content, 'span');
  assert.equal(C.snapOf(s), C.snapOf(d), 'Hoàn tác không ghi chế độ nội dung (như tên cấu hình)');
}

// ---- 6) bộ vẽ + giao diện (đọc mã nguồn; chạy Chromium thật nằm ở test UI)
{
  const mx = rd('renderer/mixer.js');
  assert.ok(/zoneCfg\.content = 'span'/.test(mx) && /spanMaskCss\(zoneCfg\.list, zoneCfg\.w, zoneCfg\.h\)/.test(mx), 'mixer dựng mặt nạ từ vùng của Map khi Trải dài');
  assert.ok(/const z = spanOn\(\) \? null : zoneOf\(layer\.clip\)/.test(mx), 'Trải dài bỏ qua zoneId của clip (chiếu cả canvas)');
  assert.ok(/maskImage/.test(mx) && /maskSize = mk \? '100% 100%'/.test(mx), 'mặt nạ kéo giãn đúng khung');
  assert.ok(/if \(\(layer\.maskCss \|\| ''\) !== mk\)/.test(mx), 'chỉ đụng style khi mặt nạ đổi');
  const kx = rd('renderer/kmixlayers.js'); assert.ok(/L\.mx\.setZones\(eff\)/.test(kx), 'lớp SMIX dùng chung mixer nên cũng nhận Trải dài');
  const html = rd('renderer/mapled.html'), js = rd('renderer/mapled.js');
  for (const id of ['cmBtns', 'cmZones', 'cmSpan', 'cmInfo']) assert.ok(html.includes('id="' + id + '"'), 'thiếu #' + id);
  assert.ok(html.includes('NỘI DUNG CHIẾU') && html.includes('Theo vùng') && html.includes('Trải dài'));
  assert.ok(/function setContent\(v\)/.test(js) && /C\.withContent\(S\.draft, next\)/.test(js));
  assert.ok(js.includes("'Lưu và dùng bộ này'") && !/'Lưu và dùng'\s*:/.test(js), 'nút trên thanh trên: «Lưu và dùng bộ này»');
}
console.log('mapled-content-mode-test: OK');

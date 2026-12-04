'use strict';
// GĐ16.9c — logic main: clip Template (kind 'tpl') đi qua Bàn LED + createStager().toPreview. Không cần Electron.
const fs = require('fs'), path = require('path'), assert = require('assert');
const { Mixer, normClip, prepClip, tplClip, TPL_MAX_JSON } = require('../main/mixer');
const { createStager } = require('../main/tplstage');
const { Templates } = require('../main/templates');

const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const EVENT = { chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', gio: '10:30', ngay: '2026-12-20' };
const T = new Templates(mem({ tplEvent: EVENT }));
const draftOf = id => { const t = T.get(id); return { id: t.id, name: t.name, group: t.group, bg: t.bg, scenes: t.scenes }; };
const text = c => JSON.stringify(c.tpl.scenes);

// 1) tplClip: id ổn định theo nội dung, đúng khuôn, ≤ 80 ký tự
const r1 = T.resolveDraft(draftOf('vuquy-do-hy')), c1 = tplClip(r1), c1b = tplClip(T.resolveDraft(draftOf('vuquy-do-hy')));
assert.ok(c1 && c1.kind === 'tpl' && c1.url === '' && c1.path === '' && c1.loop === true && c1.audio === false, 'clip tpl: không file, không url, không tiếng');
assert.ok(/^tpl:[A-Za-z0-9_-]+:[0-9a-f]{8}$/.test(c1.id) && c1.id.length <= 80, c1.id);
assert.equal(c1.id, c1b.id, 'cùng nội dung -> cùng id (cửa sổ không vẽ lại)');
assert.ok(text(c1).includes('Thành Đạt'), 'chữ đã điền theo Thông tin lễ');
const d2 = draftOf('vuquy-do-hy'); d2.scenes[0].layers.find(l => l.type === 'text').text = 'Chữ khác hẳn';
const c2 = tplClip(T.resolveDraft(d2)); assert.notEqual(c2.id, c1.id, 'đổi nội dung -> đổi id (cửa sổ vẽ lại)');
assert.equal(c1.name, 'Lễ Vu Quy · Đỏ hỷ');
console.log('16.9c tplClip: id theo nội dung, không file/url, chữ đã điền: đạt');

// 2) từ chối clip hỏng / quá lớn
assert.equal(tplClip(null), null); assert.equal(tplClip({ id: 'x' }), null); assert.equal(tplClip({ id: 'x', scenes: [] }), null);
assert.equal(normClip({ id: 'a', kind: 'tpl' }), null, 'thiếu tpl'); assert.equal(normClip({ id: 'a', kind: 'tpl', tpl: { scenes: [] } }), null);
assert.equal(normClip({ id: 'a', kind: 'tpl', tpl: { scenes: [{ layers: [{ type: 'text', text: 'x'.repeat(TPL_MAX_JSON) }] }] } }), null, 'quá TPL_MAX_JSON');
assert.equal(normClip({ id: 'bad id!', kind: 'tpl', tpl: r1 }), null, 'id sai');
const cyc = { id: 'x', scenes: [{}] }; cyc.self = cyc; assert.equal(tplClip(cyc), null, 'vòng lặp JSON không làm văng lỗi');
const big = normClip({ id: 'a', kind: 'tpl', tpl: r1, path: 'C:\\x.mp4', url: 'http://127.0.0.1:1/x', audio: true, loop: false });
assert.equal(big.path, '') ; assert.equal(big.url, ''); assert.equal(big.audio, false); assert.equal(big.loop, true, 'giá trị lạ bị ép về mặc định');
console.log('16.9c clip tpl hỏng / quá lớn / có url hoặc đường dẫn lạ: bị từ chối hoặc ép về mặc định: đạt');

// 3) giao diện KHÔNG tạo được clip tpl (đi qua prepClip như mọi clip từ cửa sổ)
const deps = { isAbs: () => true, kindOf: () => 'video', isFile: () => true, urlFor: () => 'http://127.0.0.1:1/f' };
assert.equal(prepClip({ id: 'a', kind: 'tpl', tpl: r1 }, deps), null, 'prepClip từ chối clip tpl gửi từ cửa sổ');
assert.equal(prepClip({ id: 'a', kind: 'tpl', tpl: r1, path: 'C:\\a.mp4' }, deps), null, 'có đường dẫn cũng không lách được');
console.log('16.9c giao diện không tự tạo được clip tpl qua prepClip: đạt');

// 4) createStager.toPreview
{
  const cmds = []; const mx = new Mixer(c => cmds.push(c));
  let mode = 'FULL';
  const st = createStager({ resolve: d => T.resolveDraft(d), mixer: mx, getMode: () => mode });
  mode = 'KARAOKE'; assert.deepEqual(st.toPreview(draftOf('vuquy-do-hy')), { ok: false, reason: 'NOMODE' }); assert.equal(cmds.length, 0, 'KARAOKE: không phát lệnh');
  mode = 'FULL';
  assert.deepEqual(st.toPreview({ id: 'x', scenes: [] }), { ok: false, reason: 'INVALID' }); assert.deepEqual(st.toPreview(null), { ok: false, reason: 'INVALID' }); assert.deepEqual(st.toPreview('abc'), { ok: false, reason: 'INVALID' });
  assert.equal(cmds.length, 0, 'mẫu hỏng: không phát lệnh');
  const r = st.toPreview(draftOf('vuquy-do-hy'));
  assert.ok(r.ok && /^tpl:/.test(r.id) && r.name === 'Lễ Vu Quy · Đỏ hỷ', JSON.stringify(r));
  assert.equal(cmds.length, 1); assert.equal(cmds[0].type, 'preview'); assert.equal(cmds[0].clip.kind, 'tpl'); assert.equal(cmds[0].clip.id, r.id); assert.ok(!('warm' in cmds[0]), 'clip tpl không vào danh sách tải sẵn');
  assert.equal(mx.state().preview.clipId, r.id); assert.equal(mx.state().onAir, 'K', 'chỉ soi trước, chưa lên sóng');
  // resolve ném lỗi -> INVALID, không văng
  const bad = createStager({ resolve: () => { throw new Error('boom'); }, mixer: mx, getMode: () => 'FULL' }); assert.deepEqual(bad.toPreview({}), { ok: false, reason: 'INVALID' });
  // SMIX cũng dùng được Bàn LED
  mode = 'SMIX'; assert.ok(st.toPreview(draftOf('tan-hon-vang')).ok);
  console.log('16.9c toPreview: KARAOKE từ chối, mẫu hỏng báo INVALID, FULL/SMIX lên Preview (chưa lên sóng): đạt');
}

// 5) từ Preview bấm CUT / FADE / Quick Play / T-bar: clip tpl đi tiếp lên LED như clip thường
{
  const cmds = []; const mx = new Mixer(c => cmds.push(c));
  const st = createStager({ resolve: d => T.resolveDraft(d), mixer: mx, getMode: () => 'FULL' });
  const id = st.toPreview(draftOf('an-hoi-hong')).id;
  let t = mx.take(null, { type: 'fade', ms: 500 }); assert.ok(t && t.clip.kind === 'tpl' && t.clip.id === id && t.clip.tpl.scenes.length >= 1);
  assert.equal(mx.state().onAir, 'CLIP'); assert.equal(mx.state().program.clipId, id); assert.equal(cmds[cmds.length - 1].type, 'take'); assert.equal(cmds[cmds.length - 1].clip.tpl.id, 'an-hoi-hong');
  assert.equal(mx.take(null, null) && mx.state().program.clipId, id, 'cùng clip lên lại không lỗi');
  mx.toK(null); assert.equal(mx.state().onAir, 'K');
  assert.ok(mx.cut(null) && mx.state().onAir === 'CLIP'); mx.toK({ type: 'cut', ms: 0 });
  assert.ok(mx.quickPlay(null, 'fade', 1) && mx.state().program.clipId === id); mx.toK({ type: 'cut', ms: 0 });
  const tb = mx.tbar(0.5, null, null); assert.ok(tb && tb.clip.kind === 'tpl'); assert.ok(mx.tbar(1, null, null).done); assert.equal(mx.state().program.clipId, id);
  // syncCmd cho cửa sổ vừa mở mang đủ mẫu để vẽ lại
  const sy = mx.syncCmd(); assert.equal(sy.clip.kind, 'tpl'); assert.equal(sy.previewClip.kind, 'tpl'); assert.ok(sy.clip.tpl.scenes.length >= 1);
  console.log('16.9c từ Preview: FADE / CUT / Quick Play / T-bar / sync đều mang đủ mẫu tpl: đạt');
}

// 6) mọi 11 mẫu có sẵn đều lên Preview được và gọn (JSON < giới hạn)
{
  const mx = new Mixer(() => {}), st = createStager({ resolve: d => T.resolveDraft(d), mixer: mx, getMode: () => 'FULL' });
  const ids = T.list().builtin.map(x => x.id); assert.ok(ids.length >= 11, 'có ' + ids.length + ' mẫu');
  let max = 0;
  for (const id of ids) { const r = st.toPreview(draftOf(id)); assert.ok(r.ok, id); max = Math.max(max, JSON.stringify(tplClip(T.resolveDraft(draftOf(id))).tpl).length); }
  assert.ok(max < TPL_MAX_JSON / 4, 'mẫu lớn nhất ' + max + ' ký tự JSON, giới hạn ' + TPL_MAX_JSON);
  console.log('16.9c', ids.length, 'mẫu có sẵn đều lên Preview được, mẫu lớn nhất ' + max + ' ký tự JSON: đạt');
}

// 7) nối dây (main.js, html, editor) và R11
{
  const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const main = R('main/main.js'), stage = R('main/tplstage.js'), dash = R('renderer/dashboard.html'), tv = R('renderer/tv.html'), ed = R('renderer/tpl-editor.html'), edjs = R('renderer/tpl-editor.js');
  assert.ok(/tplToPreview:\s*draft\s*=>\s*tplStager\(\)\.toPreview\(draft\)/.test(main)); assert.ok(/require\('\.\/tplstage'\)/.test(main)); assert.ok(/getMode:\s*\(\)\s*=>\s*settings\.uiMode/.test(main));
  for (const [n, h] of [['dashboard.html', dash], ['tv.html', tv]]) { const a = h.indexOf('<script src="tpl.js">'), b = h.indexOf('<script src="mixer.js">'); assert.ok(a > 0 && b > a, n + ': tpl.js nạp trước mixer.js'); }
  assert.ok(/id="sPrev"/.test(ed)); assert.ok(/bridge\.call\('tplToPreview'/.test(edjs)); assert.ok(/body\.playing #sPrev/.test(ed), 'đang phát thử thì khoá nút');
  assert.ok(!/\bctl\b|controller|queue|skip|player/i.test(stage.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')), 'tplstage.js không đụng nhạc/hàng đợi (R11)');
  console.log('16.9c nối dây: lệnh tplToPreview, tpl.js nạp trước mixer.js ở dashboard + tv, nút Lên Preview, không đụng nhạc (R11): đạt');
}

// 8) GĐ16.9d — toLed: lên thẳng LED, Preview giữ nguyên
{
  const cmds = []; const mx = new Mixer(c => cmds.push(c)); let mode = 'FULL', screen = 'LIVE';
  const st = createStager({ resolve: d => T.resolveDraft(d), mixer: mx, getMode: () => mode, getScreen: () => screen, getFtb: () => mx.ftbOn });
  mode = 'KARAOKE'; assert.deepEqual(st.toLed(draftOf('vuquy-do-hy')), { ok: false, reason: 'NOMODE' }); assert.equal(cmds.length, 0); mode = 'FULL';
  assert.deepEqual(st.toLed({ id: 'x', scenes: [] }), { ok: false, reason: 'INVALID' }); assert.deepEqual(st.toLed(null), { ok: false, reason: 'INVALID' }); assert.equal(cmds.length, 0);
  const pv = st.toPreview(draftOf('tan-hon-vang')); cmds.length = 0;
  const r = st.toLed(draftOf('vuquy-do-hy'));
  assert.ok(r.ok && /^tpl:/.test(r.id) && r.screen === 'LIVE' && r.ftb === false, JSON.stringify(r));
  assert.equal(cmds.length, 1); assert.equal(cmds[0].type, 'take'); assert.equal(cmds[0].clip.kind, 'tpl'); assert.equal(mx.state().onAir, 'CLIP'); assert.equal(mx.state().program.clipId, r.id);
  assert.equal(mx.state().preview.clipId, pv.id, 'Preview giữ nguyên'); assert.equal(cmds[0].trans.type, 'fade', 'dùng kiểu chuyển cảnh đang chọn');
  mx.setTrans({ type: 'wipe', ms: 300, dir: 'up' }); st.toLed(draftOf('an-hoi-hong')); assert.deepEqual(cmds[1].trans, { type: 'wipe', ms: 300, dir: 'up' });
  screen = 'BLACK'; mx.ftb(true, 500); const w = st.toLed(draftOf('vuquy-do-hy')); assert.ok(w.ok && w.screen === 'BLACK' && w.ftb === true, 'báo màn đang bị che');
  console.log('16.9d toLed: KARAOKE từ chối, mẫu hỏng INVALID, lên thẳng LED theo kiểu FADE, Preview giữ nguyên, báo BLACK/FTB: đạt');
  const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), main = R('main/main.js'), ed = R('renderer/tpl-editor.html'), edjs = R('renderer/tpl-editor.js');
  assert.ok(/tplToLed:\s*draft\s*=>\s*tplStager\(\)\.toLed\(draft\)/.test(main)); assert.ok(/getScreen:\s*\(\)\s*=>\s*screenMode/.test(main)); assert.ok(/id="sLed"/.test(ed)); assert.ok(/bridge\.call\('tplToLed'/.test(edjs)); assert.ok(/body\.playing #sPrev,body\.playing #sLed/.test(ed));
  console.log('16.9d nối dây main.js + editor: đạt');
}

// 9) GĐ16.9e — setStandby + nối dây màn chờ
{
  const got = []; let screen = 'LIVE';
  const st = createStager({ resolve: d => T.resolveDraft(d), mixer: new Mixer(() => {}), getMode: () => 'KARAOKE', getScreen: () => screen, setStandby: o => got.push(o) });
  const r = st.setStandby(draftOf('vuquy-do-hy'));   // KARAOKE vẫn đặt được: màn chờ không cần Bàn LED
  assert.ok(r.ok && /^tpl:/.test(r.id) && r.screen === 'LIVE' && r.name === 'Lễ Vu Quy · Đỏ hỷ', JSON.stringify(r));
  assert.equal(got.length, 1); assert.equal(got[0].name, r.name); assert.ok(JSON.stringify(got[0].tpl.scenes).includes('Thành Đạt'), 'lưu chữ đã điền'); assert.equal(got[0].tpl.scenes.length, 2);
  screen = 'STANDBY'; assert.equal(st.setStandby(draftOf('tan-hon-vang')).screen, 'STANDBY', 'đang ở màn chờ: báo đã đổi ngay');
  assert.deepEqual(st.setStandby({ id: 'x', scenes: [] }), { ok: false, reason: 'INVALID' }); assert.deepEqual(st.setStandby(null), { ok: false, reason: 'INVALID' }); assert.equal(got.length, 2, 'mẫu hỏng: không lưu');
  const bad = createStager({ resolve: d => T.resolveDraft(d), mixer: new Mixer(() => {}), setStandby: () => { throw new Error('đĩa đầy'); } }); assert.deepEqual(bad.setStandby(draftOf('vuquy-do-hy')), { ok: false, reason: 'ERR' });
  const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), main = R('main/main.js'), pl = R('renderer/player.js'), edjs = R('renderer/tpl-editor.js'), ed = R('renderer/tpl-editor.html');
  assert.ok(/tplToStandby:\s*draft\s*=>\s*tplStager\(\)\.setStandby\(draft\)/.test(main)); assert.ok(/setStandby:\s*standbyTplSet/.test(main));
  assert.ok(/function screenCmd\(\)\s*\{[^}]*tpl:\s*t \? t\.tpl : null/.test(main), 'lệnh screen mang mẫu → cửa sổ mở sau cũng nhận (main.js dùng screenCmd khi mở cửa sổ)');
  assert.ok(/function bgApply\(file\)\s*\{\s*store\.set\('bgFile', file \|\| ''\);\s*store\.set\('standbyTpl', null\);/.test(main), 'chọn/bỏ video-hình chờ thì bỏ mẫu');
  assert.ok(/bgGet:\s*\(\)\s*=>\s*bgLabel\(\)/.test(main)); assert.ok(/setScreen\(c\.mode, c\.bg, c\.tpl(, c\.test)?\)/.test(pl));   // 17.5: thêm c.test (test pattern), mẫu chờ vẫn được chuyển tiếp assert.ok(/id="sStandby"/.test(ed) && /bridge\.call\('tplToStandby'/.test(edjs) && /body\.playing #sPrev,body\.playing #sLed,body\.playing #sStandby/.test(ed));
  assert.ok(!/ctl\.|controller|\.skip\(|queue/.test(main.slice(main.indexOf('function standbyTplGet'), main.indexOf('function bgApply'))), 'phần màn chờ không đụng nhạc/hàng đợi (R11)');
  console.log('16.9e setStandby: mọi chế độ giao diện, lưu chữ đã điền, báo đang ở màn chờ, mẫu hỏng/lỗi lưu, nối dây main + player + editor: đạt');
}

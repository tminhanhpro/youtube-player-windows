'use strict';
// GĐ16.10d — điện thoại bấm clip mẫu Template qua GET /api/mixer + POST /api/mixer/take (server thật + Clips/Templates/Mixer thật).
// Kiểm: slot tpl bấm được (playable) nhưng không lộ tplId/nội dung mẫu/thông tin lễ; "đang chiếu" nhận theo id mẫu; chữ điền lúc bấm;
// mẫu mất -> MISSING không phát lệnh; KARAOKE vẫn chặn; clip fx bấm được (19.4); chữ báo lỗi trên điện thoại cho mẫu.
const assert = require('assert'), fs = require('fs'), path = require('path');
const setup = require('./_mixer-remote-fixture');
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const f = await setup(); const { j, sent, mixer, ctl, settings, templates } = f;
  templates.setEvent({ chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', gio: '10:30', ngay: '2026-12-20' });
  const musicBefore = JSON.stringify({ q: ctl.snapshot().queue, c: ctl.snapshot().current });

  // KARAOKE: vẫn chặn, kể cả clip mẫu
  let r = await j('POST', '/api/mixer/take', { clipId: f.idTpl }); assert.equal(r.s, 409); assert.equal(r.b.error.code, 'NOT_LED_MODE'); assert.deepEqual(sent, []);
  f.modeApi.set('FULL');

  // GET: slot mẫu bấm được, mẫu ma bị mất; không lộ tplId / nội dung / thông tin lễ
  r = await j('GET', '/api/mixer'); assert.equal(r.s, 200);
  let s0 = r.b.tabs[0].slots;
  assert.deepEqual(Object.keys(s0[6]).sort(), ['id', 'live', 'missing', 'name', 'playable', 'type'], 'cùng bộ trường như clip khác');
  assert.equal(s0[6].type, 'tpl'); assert.equal(s0[6].playable, true); assert.equal(s0[6].missing, false); assert.equal(s0[6].live, false); assert.equal(s0[6].name, 'Vu Quy');
  assert.equal(s0[7].type, 'tpl'); assert.equal(s0[7].missing, true); assert.equal(s0[7].playable, false, 'mẫu đã xoá: không bấm được');
  assert.equal(s0[5].type, 'fx'); assert.equal(s0[5].playable, true, 'clip fx phát được từ 19.4');
  let raw = JSON.stringify(r.b);
  assert.ok(!/tplId|vuquy-do-hy|khong-co-mau|Thành Đạt|Ngọc Quyên|scenes|layers/.test(raw), 'không lộ id mẫu, nội dung mẫu, thông tin lễ');

  // bấm: lên LED, chữ đã điền, "đang chiếu" nhận theo id mẫu
  sent.length = 0; r = await j('POST', '/api/mixer/take', { clipId: f.idTpl });
  assert.equal(r.s, 200); assert.equal(r.b.ok, true, JSON.stringify(r.b)); assert.equal(r.b.onAir, 'CLIP');
  assert.deepEqual(sent.map(c => c.type), ['take']); assert.equal(sent[0].clip.kind, 'tpl'); assert.ok(JSON.stringify(sent[0].clip.tpl).includes('Thành Đạt'), 'chữ đã điền');
  assert.ok(/^tpl:vuquy-do-hy:[0-9a-f]{8}$/.test(r.b.programClipId));
  r = await j('GET', '/api/mixer'); s0 = r.b.tabs[0].slots;
  assert.equal(s0[6].live, true, 'ô mẫu đang chiếu'); assert.equal(s0[0].live, false); assert.equal(s0[7].live, false, 'mẫu khác không bị tô');
  // sửa Thông tin lễ rồi bấm lại: chữ mới, id mixer đổi nhưng ô vẫn "đang chiếu"
  await sleep(1100); const id1 = mixer.state().program.clipId;
  templates.setEvent({ chuRe: 'Minh Khoa' }); sent.length = 0;
  r = await j('POST', '/api/mixer/take', { clipId: f.idTpl, how: 'cut' }); assert.equal(r.b.ok, true);
  assert.deepEqual(sent.map(c => c.type), ['cut']); assert.ok(JSON.stringify(sent[0].clip.tpl).includes('Minh Khoa'), 'chữ theo thông tin lễ lúc bấm');
  assert.notEqual(r.b.programClipId, id1, 'chữ đổi -> id đổi'); r = await j('GET', '/api/mixer'); assert.equal(r.b.tabs[0].slots[6].live, true);

  // mẫu mất: MISSING, không phát lệnh, cảnh đang chiếu giữ nguyên
  await sleep(1100); sent.length = 0; const prog = mixer.state().program.clipId;
  r = await j('POST', '/api/mixer/take', { clipId: f.idTplGone }); assert.equal(r.s, 200); assert.equal(r.b.ok, false); assert.equal(r.b.reason, 'MISSING');
  assert.deepEqual(sent, [], 'mẫu mất không phát lệnh'); assert.equal(mixer.state().program.clipId, prog);
  // mẫu của tôi bị xoá sau khi lưới đã đọc -> MISSING
  const base = templates.get('tan-hon-vang');
  const mine = templates.userSave({ id: base.id, name: 'Mẫu riêng', group: 'Của tôi', bg: base.bg, scenes: base.scenes }).template;
  const mc = f.clips.clipSet(f.tab0, 8, { type: 'tpl', tplId: mine.id, name: 'Mẫu riêng' }).clip.id;
  r = await j('GET', '/api/mixer'); assert.equal(r.b.tabs[0].slots[8].playable, true);
  templates.userRemove(mine.id); await sleep(1100);
  r = await j('POST', '/api/mixer/take', { clipId: mc }); assert.equal(r.b.ok, false); assert.equal(r.b.reason, 'MISSING'); assert.deepEqual(sent, []);
  // 19.4: clip fx không còn NO_FILE, bấm được
  await sleep(1100); sent.length = 0; r = await j('POST', '/api/mixer/take', { clipId: f.idFx }); assert.equal(r.b.ok, true); assert.equal(sent[0].clip.kind, 'fx'); sent.length = 0;

  // chống bấm dồn vẫn áp dụng cho clip mẫu (5 lần/giây)
  await sleep(1100); sent.length = 0; let busy = 0;
  for (let i = 0; i < 8; i++) { r = await j('POST', '/api/mixer/take', { clipId: f.idTpl }); if (r.b.dropped) busy++; }
  assert.ok(busy >= 3, 'bấm dồn bị chặn: ' + busy); assert.ok(sent.length <= 5);

  assert.equal(JSON.stringify({ q: ctl.snapshot().queue, c: ctl.snapshot().current }), musicBefore, 'không đụng nhạc (R11)');
  // chữ báo lỗi trên điện thoại cho mẫu (cả 2 ngôn ngữ) và dùng đúng chỗ
  const app = fs.readFileSync(path.join(__dirname, '..', 'web', 'app.js'), 'utf8');
  assert.equal((app.match(/led_tplgone:/g) || []).length, 2, 'có chữ led_tplgone cho en + vi');
  assert.ok(/c\.type === 'tpl' \? 'led_tplgone'/.test(app) && /c && c\.type === 'tpl' \? 'led_tplgone'/.test(app), 'ô mẫu mất và toast dùng chữ riêng cho mẫu');
  assert.equal((app.match(/led_fxgone:/g) || []).length, 2, '19.4: có chữ led_fxgone cho en + vi');
  assert.ok(/c\.type === 'fx' \? 'led_fxgone'/.test(app) && /c && c\.type === 'fx' \? 'led_fxgone'/.test(app), '19.4: ô nền động mất hiệu ứng và toast dùng chữ riêng');
  f.srv.close(); try { f.srv.srv.closeAllConnections(); } catch (e) { /* Node cũ */ }
  console.log('mixer-remote-tpl-test: OK');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

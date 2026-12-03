'use strict';
// GĐ14.8 — API cho điện thoại: GET /api/mixer (lưới clip, không lộ đường dẫn), POST /api/mixer/take, POST /api/mixer/tok.
// Chạy server thật + Clips + Mixer thật. Kiểm: chặn ở KARAOKE, clip lạ/không file/mất file, chống bấm dồn 5 lần/giây, không đụng nhạc (R11).
const assert = require('assert'), fs = require('fs'), path = require('path');
const setup = require('./_mixer-remote-fixture');
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  // ---- 0) mã nguồn: main.js nối đúng hàm có sẵn, không đụng nhạc/hàng đợi (R11)
  const msrc = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
  const i = msrc.indexOf('mixerApi:'); assert.ok(i > 0, 'main.js có mixerApi');
  const line = msrc.slice(i, msrc.indexOf('\n', i));
  assert.ok(/methods\.clipTake/.test(line) && /methods\.mixerToK/.test(line), 'dùng lại clipTake/mixerToK của cửa sổ máy tính');
  assert.ok(!/\b(ctl|controller|screenApply|setScreen|tv)\b/.test(line), 'mixerApi không đụng nhạc/màn hình (R11)');

  // ---- 1) server không có mixerApi thì không lộ đường này
  { const f0 = await setup({ noMixerApi: true });
    let r = await f0.j('GET', '/api/mixer'); assert.equal(r.s, 404);
    r = await f0.j('POST', '/api/mixer/take', { clipId: f0.idA }); assert.equal(r.s, 404);
    f0.srv.close(); try { f0.srv.srv.closeAllConnections(); } catch (e) { /* Node cũ */ } await sleep(100); }   // đóng cả kết nối giữ sẵn để server kế tiếp (cùng cổng) không bị dùng nhầm

  const f = await setup(); const { j, sent, mixer, ctl, settings } = f;
  const musicBefore = JSON.stringify({ q: ctl.snapshot().queue, c: ctl.snapshot().current });

  // ---- 3) KARAOKE: xem được (để điện thoại biết chế độ), nhưng không bấm được
  assert.equal(settings.uiMode, 'KARAOKE');
  let r = await j('GET', '/api/mixer'); assert.equal(r.s, 200); assert.equal(r.b.mode, 'KARAOKE');
  r = await j('POST', '/api/mixer/take', { clipId: f.idA }); assert.equal(r.s, 409); assert.equal(r.b.error.code, 'NOT_LED_MODE');
  r = await j('POST', '/api/mixer/tok', {}); assert.equal(r.s, 409); assert.equal(r.b.error.code, 'NOT_LED_MODE');
  assert.deepEqual(sent, [], 'KARAOKE: không phát lệnh nào');

  // ---- 4) FULL: lưới clip, chỉ những trường điện thoại cần
  f.modeApi.set('FULL');
  r = await j('GET', '/api/mixer'); assert.equal(r.s, 200); assert.equal(r.b.mode, 'FULL');
  assert.deepEqual(Object.keys(r.b).sort(), ['ftb', 'mode', 'onAir', 'programClipId', 'tabs']);
  assert.equal(r.b.onAir, 'K'); assert.equal(r.b.programClipId, null); assert.equal(r.b.ftb, false);
  assert.equal(r.b.tabs.length, 3); assert.ok(r.b.tabs.every(t => t.slots.length === 12));
  assert.deepEqual(Object.keys(r.b.tabs[0]).sort(), ['color', 'id', 'name', 'slots']);
  const s0 = r.b.tabs[0].slots;
  assert.deepEqual(Object.keys(s0[0]).sort(), ['id', 'live', 'missing', 'name', 'playable', 'type']);
  assert.equal(s0[0].id, f.idA); assert.equal(s0[0].playable, true); assert.equal(s0[0].missing, false); assert.equal(s0[0].live, false);
  assert.equal(s0[1].id, f.idB); assert.equal(s0[1].type, 'image'); assert.equal(s0[1].playable, true);
  assert.equal(s0[2].missing, true); assert.equal(s0[2].playable, false, 'file mất: không bấm được');
  assert.equal(s0[3], null, 'ô trống = null'); assert.equal(s0[5].type, 'fx'); assert.equal(s0[5].playable, true, 'clip fx (nền động vẽ bằng code, không cần file) bấm được từ 19.4');
  const raw = JSON.stringify(r.b);
  assert.ok(!raw.includes(f.dir) && !raw.includes(f.dir.replace(/\\/g, '\\\\')), 'không lộ đường dẫn thư mục');
  assert.ok(!/"file"|"url"|"path"|127\.0\.0\.1/.test(raw), 'không có trường file/url/path');

  // ---- 5) bấm clip: đưa lên LED, trạng thái "đang chiếu" đổi
  r = await j('POST', '/api/mixer/take', { clipId: f.idA });
  assert.equal(r.s, 200); assert.equal(r.b.ok, true); assert.equal(r.b.dropped, false); assert.equal(r.b.reason, null);
  assert.deepEqual(Object.keys(r.b).sort(), ['dropped', 'ftb', 'ok', 'onAir', 'programClipId', 'reason']);
  assert.equal(r.b.onAir, 'CLIP'); assert.equal(r.b.programClipId, f.idA);
  assert.deepEqual(sent.map(c => c.type), ['take']); assert.equal(sent[0].clip.id, f.idA);
  r = await j('GET', '/api/mixer'); assert.equal(r.b.onAir, 'CLIP'); assert.equal(r.b.tabs[0].slots[0].live, true); assert.equal(r.b.tabs[0].slots[1].live, false);
  // cut thẳng
  sent.length = 0; r = await j('POST', '/api/mixer/take', { clipId: f.idB, how: 'cut' });
  assert.equal(r.b.ok, true); assert.deepEqual(sent.map(c => c.type), ['cut']); assert.equal(r.b.programClipId, f.idB);
  // cách lạ -> take thường
  sent.length = 0; r = await j('POST', '/api/mixer/take', { clipId: f.idA, how: 'bậy' }); assert.equal(r.b.ok, true); assert.deepEqual(sent.map(c => c.type), ['take']);

  // ---- 6) clip lạ / không file / mất file: không phát lệnh
  sent.length = 0;
  r = await j('POST', '/api/mixer/take', { clipId: 'kKHONGCO123' }); assert.equal(r.s, 404); assert.equal(r.b.error.code, 'CLIP_MISSING');
  r = await j('POST', '/api/mixer/take', {}); assert.equal(r.s, 404); assert.equal(r.b.error.code, 'CLIP_MISSING');
  r = await j('POST', '/api/mixer/take', { clipId: { x: 1 } }); assert.equal(r.s, 404);
  r = await j('POST', '/api/mixer/take', { clipId: f.idGone }); assert.equal(r.s, 200); assert.equal(r.b.ok, false); assert.equal(r.b.reason, 'MISSING');
  assert.deepEqual(sent, [], 'yêu cầu hỏng không phát lệnh'); assert.equal(mixer.state().program.clipId, f.idA, 'cảnh đang chiếu giữ nguyên');
  // file vừa mất sau khi lưới đã đọc (main không dựng được clip): báo MISSING, không phát
  fs.unlinkSync(f.B); await sleep(1100);
  r = await j('POST', '/api/mixer/take', { clipId: f.idB }); assert.equal(r.b.ok, false); assert.equal(r.b.reason, 'MISSING'); assert.deepEqual(sent, []);

  // ---- 6b) 19.4: clip nền động (fx) bấm được từ điện thoại; lệnh mang fx{id,color,speed}, không file/URL
  await sleep(1100); sent.length = 0;
  r = await j('POST', '/api/mixer/take', { clipId: f.idFx }); assert.equal(r.s, 200); assert.equal(r.b.ok, true, JSON.stringify(r.b)); assert.equal(r.b.onAir, 'CLIP');
  assert.deepEqual(sent.map(c => c.type), ['take']); assert.equal(sent[0].clip.kind, 'fx'); assert.equal(sent[0].clip.url, ''); assert.equal(sent[0].clip.fx.id, 'aurora');
  assert.ok(/^fx:[A-Za-z0-9_-]+:[0-9a-f]{8}$/.test(r.b.programClipId), 'id mixer của clip fx: ' + r.b.programClipId);
  r = await j('GET', '/api/mixer'); assert.equal(r.b.tabs[0].slots[5].live, true, 'ô fx đang chiếu được tô'); assert.equal(r.b.tabs[0].slots[0].live, false);
  assert.ok(!/aurora|fxId|params/.test(JSON.stringify(r.b)), 'điện thoại không nhận id/tham số hiệu ứng, chỉ type + tên');
  sent.length = 0;
  // ---- 7) đường/phương thức sai, origin lạ
  r = await j('GET', '/api/mixer/take'); assert.equal(r.s, 404, 'take chỉ nhận POST');
  r = await j('POST', '/api/mixer/xyz', {}); assert.equal(r.s, 404);
  r = await j('POST', '/api/mixer/take/x', { clipId: f.idA }); assert.equal(r.s, 404);
  r = await j('POST', '/api/mixer', {}); assert.equal(r.s, 404);
  r = await j('POST', '/api/mixer/take', { clipId: f.idA }, { origin: 'http://evil.example' }); assert.equal(r.s, 403, 'origin lạ bị chặn'); assert.deepEqual(sent, []);

  // ---- 8) về Karaoke
  await sleep(1100);
  r = await j('POST', '/api/mixer/tok', {}); assert.equal(r.s, 200); assert.equal(r.b.ok, true); assert.equal(r.b.onAir, 'K'); assert.equal(r.b.programClipId, null);
  assert.deepEqual(sent.map(c => c.type), ['toK']);
  sent.length = 0; r = await j('POST', '/api/mixer/tok', {}); assert.equal(r.b.ok, true); assert.deepEqual(sent, [], 'đang ở Karaoke: không phát lại lệnh');
  r = await j('GET', '/api/mixer'); assert.equal(r.b.onAir, 'K'); assert.ok(r.b.tabs[0].slots.every(s => !s || !s.live));

  // ---- 9) chống bấm dồn: tối đa 5 lần mỗi giây từ mọi điện thoại; lần bị chặn không phát gì
  await sleep(1100); sent.length = 0; let ok = 0, dropped = 0;
  for (let k = 0; k < 8; k++) { const x = await j('POST', '/api/mixer/take', { clipId: f.idA }); if (x.b.dropped) { dropped++; assert.equal(x.b.reason, 'BUSY'); assert.equal(x.b.ok, false); } else ok++; }
  assert.equal(ok, 5); assert.equal(dropped, 3); assert.equal(sent.length, 5);
  r = await j('POST', '/api/mixer/tok', {}); assert.equal(r.b.dropped, true, '"về Karaoke" cũng nằm trong giới hạn'); assert.equal(mixer.state().onAir, 'CLIP');
  await sleep(1100); r = await j('POST', '/api/mixer/tok', {}); assert.equal(r.b.ok, true); assert.equal(mixer.state().onAir, 'K');
  // yêu cầu hỏng (404/409) không ăn vào hạn mức
  await sleep(1100); for (let k = 0; k < 6; k++) await j('POST', '/api/mixer/take', { clipId: 'kKHONGCO123' });
  r = await j('POST', '/api/mixer/take', { clipId: f.idA }); assert.equal(r.b.dropped, false); assert.equal(r.b.ok, true);

  // ---- 10) KMIX cũng dùng được; về KARAOKE thì lại bị chặn (R1)
  await sleep(1100); f.modeApi.set('KMIX'); r = await j('POST', '/api/mixer/take', { clipId: f.idA }); assert.equal(r.b.ok, true);
  await sleep(1100); f.modeApi.set('KARAOKE'); r = await j('POST', '/api/mixer/take', { clipId: f.idA }); assert.equal(r.s, 409);

  // ---- 11) R11: nhạc và hàng đợi không đổi
  assert.equal(JSON.stringify({ q: ctl.snapshot().queue, c: ctl.snapshot().current }), musicBefore, 'nhạc/hàng đợi giữ nguyên');
  f.srv.close();
  console.log('mixer-remote-test: OK');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

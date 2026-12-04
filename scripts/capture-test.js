'use strict';
// GĐ21R.1 — main/capture.js: nguồn capture dùng chung. Không cần Electron, không cần mạng.
const assert = require('assert'), fs = require('fs'), path = require('path');
const C = require('../main/capture');

const LOCAL = 'http://127.0.0.1:4545';
const DASH = LOCAL + '/ui/dashboard.html';
const good = (over) => Object.assign({ securityOrigin: LOCAL, frame: { url: DASH }, videoRequested: true, audioRequested: true }, over || {});
const TVSRC = { id: 'window:1234:0', name: 'SLED Control Center - TV' };

function mk(over) {
  let t = 1000; const calls = { list: 0 };
  const env = Object.assign({
    hasTv: () => true, tvSourceId: () => TVSRC.id,
    listWindows: async () => { calls.list++; return [{ id: 'window:9:0', name: 'Notepad' }, TVSRC, { id: 'screen:0:0', name: 'Màn hình' }]; },
    now: () => t
  }, over || {});
  return { cap: C.createCapture(env), calls, tick: ms => { t += ms; } };
}
const run = async (cap, req) => { let got, n = 0; const r = await cap.handle(req, v => { got = v; n++; }); return { r, got, n }; };

(async () => {
  // pickSource: so sánh chính xác, không lùi sang nguồn khác
  assert.deepEqual(C.pickSource([{ id: 'a' }, { id: 'b' }], 'b'), { id: 'b' });
  for (const bad of [null, undefined, '', 5, {}]) assert.equal(C.pickSource([{ id: 'a' }], bad), null, 'id lạ: ' + String(bad));
  for (const bad of [null, undefined, 'x', {}, 5]) assert.equal(C.pickSource(bad, 'a'), null);
  assert.equal(C.pickSource([{ id: 'window:12:0' }], 'window:1:0'), null, 'không khớp một phần');
  assert.equal(C.pickSource([null, { name: 'x' }, { id: 7 }], 'a'), null);
  console.log('21R.1 pickSource: đạt');

  // frameOk: chỉ bảng điều khiển cục bộ
  assert.equal(C.frameOk(LOCAL, DASH), true);
  for (const [o, u] of [[LOCAL, LOCAL + '/ui/tv.html'], [LOCAL, LOCAL + '/ui/kmix.html'], [LOCAL, LOCAL + '/ui/dashboard.html.evil'], ['https://www.youtube.com', 'https://www.youtube.com/embed/x'],
    [LOCAL, 'https://evil.com/ui/dashboard.html'], ['https://evil.com', DASH], ['', DASH], [LOCAL, ''], [null, null], [LOCAL, 'file:///C:/ui/dashboard.html']]) assert.equal(C.frameOk(o, u), false, o + ' | ' + u);
  console.log('21R.1 frameOk: đạt');

  // open: cần LED đang mở
  { const { cap } = mk({ hasTv: () => false }); assert.deepEqual(cap.open(), { ok: false, why: 'notv' }); assert.equal(cap.state().lastWhy, 'notv'); assert.equal(cap.state().armed, false); }
  { const { cap } = mk({ hasTv: () => { throw new Error('hỏng'); } }); assert.deepEqual(cap.open(), { ok: false, why: 'notv' }, 'hỏng thì coi như chưa mở LED'); }
  { const { cap } = mk(); assert.deepEqual(cap.open(), { ok: true }); assert.equal(cap.state().armed, true); }
  console.log('21R.1 open: đạt');

  // đường chính: có cổng -> trả đúng cửa sổ TV + tiếng loa, callback đúng một lần
  { const { cap, calls } = mk(); cap.open(); const o = await run(cap, good());
    assert.equal(o.n, 1); assert.deepEqual(o.got, { video: TVSRC, audio: 'loopback' }); assert.equal(o.r.ok, true); assert.equal(calls.list, 1);
    assert.equal(cap.state().armed, false, 'cổng đóng sau một lần dùng'); assert.equal(cap.state().lastWhy, '');
    const o2 = await run(cap, good()); assert.deepEqual(o2.got, {}, 'lần hai không có cổng thì bị từ chối'); assert.equal(o2.n, 1); assert.equal(cap.state().lastWhy, 'notarmed'); }
  console.log('21R.1 đường chính (cửa sổ TV + loopback, dùng một lần): đạt');

  // không xin tiếng thì không kèm audio; video:false thì từ chối
  { const { cap } = mk(); cap.open(); const o = await run(cap, good({ audioRequested: false })); assert.deepEqual(o.got, { video: TVSRC }); }
  { const { cap } = mk(); cap.open(); const o = await run(cap, good({ audioRequested: undefined })); assert.equal(o.got.audio, 'loopback', 'không nói rõ thì coi như có xin tiếng'); }
  { const { cap } = mk(); cap.open(); const o = await run(cap, good({ videoRequested: false })); assert.deepEqual(o.got, {}); assert.equal(cap.state().lastWhy, 'novideo'); }
  console.log('21R.1 tiếng / video: đạt');

  // cổng hết hạn sau ARM_MS
  { const { cap, tick } = mk(); cap.open(); tick(C.ARM_MS - 1); assert.equal(cap.state().armed, true); const a = await run(cap, good()); assert.equal(a.got.video.id, TVSRC.id, 'sát hạn vẫn được'); }
  { const { cap, tick } = mk(); cap.open(); tick(C.ARM_MS + 1); assert.equal(cap.state().armed, false); const a = await run(cap, good()); assert.deepEqual(a.got, {}); assert.equal(cap.state().lastWhy, 'notarmed'); }
  console.log('21R.1 cổng hết hạn: đạt');

  // sai nơi xin: từ chối VÀ vẫn đốt cổng (không cho thử lại bằng cổng cũ)
  for (const bad of [good({ frame: { url: LOCAL + '/ui/tv.html' } }), good({ frame: { url: 'https://www.youtube.com/embed/x' }, securityOrigin: 'https://www.youtube.com' }),
    good({ frame: null }), good({ securityOrigin: 'https://evil.com' }), null, undefined, 'lạ', 5]) {
    const { cap, calls } = mk(); cap.open(); const o = await run(cap, bad);
    assert.deepEqual(o.got, {}, 'phải từ chối: ' + JSON.stringify(bad)); assert.equal(o.n, 1); assert.equal(cap.state().lastWhy, 'frame'); assert.equal(calls.list, 0, 'chưa kịp liệt kê cửa sổ đã từ chối');
    const o2 = await run(cap, good()); assert.deepEqual(o2.got, {}, 'cổng đã bị đốt');
  }
  console.log('21R.1 từ chối nơi xin lạ: đạt');

  // KHÔNG BAO GIỜ ghi cửa sổ khác
  { const { cap } = mk({ listWindows: async () => [{ id: 'window:9:0', name: 'SLED Control Center - TV' }, { id: 'screen:0:0' }] });   // trùng TÊN nhưng khác id
    cap.open(); const o = await run(cap, good()); assert.deepEqual(o.got, {}, 'không khớp id thì từ chối, không đoán theo tên'); assert.equal(cap.state().lastWhy, 'nowin'); }
  { const { cap } = mk({ tvSourceId: () => '' }); cap.open(); const o = await run(cap, good()); assert.deepEqual(o.got, {}); assert.equal(cap.state().lastWhy, 'nowin'); }
  { const { cap } = mk({ tvSourceId: () => { throw new Error('cửa sổ đã huỷ'); } }); cap.open(); const o = await run(cap, good()); assert.deepEqual(o.got, {}); assert.equal(cap.state().lastWhy, 'nowin'); }
  { const { cap } = mk({ listWindows: async () => [] }); cap.open(); const o = await run(cap, good()); assert.deepEqual(o.got, {}); assert.equal(cap.state().lastWhy, 'nowin'); }
  { const { cap } = mk({ listWindows: async () => { throw new Error('desktopCapturer hỏng'); } }); cap.open(); const o = await run(cap, good()); assert.deepEqual(o.got, {}); assert.equal(o.n, 1); assert.equal(cap.state().lastWhy, 'nowin'); }
  { let t = 0; const { cap } = mk({ listWindows: () => new Promise(() => {}), timeoutMs: 30, now: () => t });   // treo mãi
    cap.open(); const st = Date.now(); const o = await run(cap, good()); assert.deepEqual(o.got, {}); assert.ok(Date.now() - st < 1500, 'không treo mãi'); assert.equal(cap.state().lastWhy, 'nowin'); }
  // LED đóng giữa lúc đang xin
  { let has = true; const { cap } = mk({ hasTv: () => has }); cap.open(); has = false; const o = await run(cap, good()); assert.deepEqual(o.got, {}); assert.equal(cap.state().lastWhy, 'notv'); }
  console.log('21R.1 không bao giờ lùi sang cửa sổ khác: đạt');

  // callback ném lỗi thì không làm hỏng; callback chỉ gọi một lần dù đường nào
  { const { cap } = mk(); cap.open(); let n = 0; const r = await cap.handle(good(), () => { n++; throw new Error('cb hỏng'); }); assert.equal(n, 1); assert.equal(r.ok, true); }
  console.log('21R.1 callback an toàn: đạt');

  // install: gắn đúng handler, KHÔNG truyền useSystemPicker (nó bỏ qua handler)
  { let handler, extra; const ses = { setDisplayMediaRequestHandler: (h, ...rest) => { handler = h; extra = rest; } };
    const { cap } = mk(); C.install(ses, cap); assert.equal(typeof handler, 'function'); assert.equal(extra.length, 0, 'không truyền tuỳ chọn (không useSystemPicker)');
    cap.open(); let got; handler(good(), v => { got = v; }); await new Promise(r => setTimeout(r, 20)); assert.equal(got.video.id, TVSRC.id); }
  console.log('21R.1 install: đạt');

  // nối vào main.js (đối chiếu mã nguồn)
  const mainSrc = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
  assert.ok(/desktopCapturer/.test(mainSrc.split('\n')[1]), 'main.js nhập desktopCapturer');
  assert.ok(/captureOpen:\s*\(\)\s*=>\s*captureCtl\.open\(\)/.test(mainSrc) && /captureState:\s*\(\)\s*=>\s*captureCtl\.state\(\)/.test(mainSrc), 'có hai lệnh captureOpen / captureState');
  assert.ok(/captureMod\.install\(session\.defaultSession,\s*captureCtl\)/.test(mainSrc), 'cài handler vào session mặc định');
  assert.ok(/getMediaSourceId\(\)/.test(mainSrc) && /types:\s*\['window'\]/.test(mainSrc), 'nguồn = cửa sổ (không phải màn hình)');
  assert.ok(!/types:\s*\[[^\]]*'screen'/.test(mainSrc), 'không bao giờ liệt kê nguồn "screen"');
  const serverSrc = fs.readFileSync(path.join(__dirname, '..', 'main', 'server.js'), 'utf8');
  assert.ok(!/capture(Open|State)/.test(serverSrc), 'điện thoại không có đường vào');
  console.log('21R.1 nối vào main.js, điện thoại không có đường vào: đạt');
})().catch(e => { console.error(e); process.exit(1); });

'use strict';
// GĐ21R.1 — renderer/capture.js (logic thuần, luồng giả): dùng chung một luồng, đếm người dùng, mất luồng giữa chừng, lỗi.
const assert = require('assert'), fs = require('fs'), path = require('path');
const R = require('../renderer/capture');

function fakeTrack(kind, settings) {
  const t = { kind, readyState: 'live', stopped: 0, _l: [], getSettings: () => settings || {},
    addEventListener(ev, f) { if (ev === 'ended') t._l.push(f); },
    stop() { if (t.readyState !== 'ended') { t.readyState = 'ended'; t.stopped++; } },          // stop() thật KHÔNG bắn 'ended'
    die() { t.readyState = 'ended'; for (const f of t._l) f(); } };                              // nguồn mất (đóng cửa sổ TV) thì có bắn 'ended'
  return t;
}
function fakeStream(withAudio) {
  const v = fakeTrack('video', { width: 1920, height: 1080, frameRate: 30 }), a = withAudio === false ? null : fakeTrack('audio');
  return { v, a, getVideoTracks: () => [v], getAudioTracks: () => (a ? [a] : []), getTracks: () => (a ? [v, a] : [v]) };
}
function mk(over) {
  const log = { calls: [], gdm: [], streams: [] };
  const env = Object.assign({
    call: async (m) => { log.calls.push(m); return m === 'captureOpen' ? { ok: true } : { armed: false, lastWhy: '' }; },
    getDisplayMedia: async (c) => { log.gdm.push(c); const s = fakeStream(); log.streams.push(s); return s; }
  }, over || {});
  return { src: R.createCaptureSource(env), log };
}

(async () => {
  // normFps / failText
  assert.equal(R.normFps(undefined), 30); assert.equal(R.normFps('abc'), 30); assert.equal(R.normFps(0), 30); assert.equal(R.normFps(-5), 30);
  assert.equal(R.normFps(1), 5); assert.equal(R.normFps(1000), 60); assert.equal(R.normFps(24.4), 24); assert.equal(R.normFps('25'), 25);
  for (const w of ['notv', 'nowin', 'notarmed', 'frame', 'novideo', 'denied', 'nostream', 'owner', 'released', 'failed', 'lạ', undefined]) { const t = R.failText(w); assert.ok(typeof t === 'string' && t.length > 10, String(w)); }
  assert.ok(/LED/.test(R.failText('notv')) && /TV/.test(R.failText('nowin')));
  console.log('21R.1 normFps / failText: đạt');

  // một luồng cho nhiều nơi dùng; hỏi main đúng một lần
  { const { src, log } = mk();
    const a = await src.acquire('record'), b = await src.acquire('replay');
    assert.equal(a.ok, true); assert.equal(b.ok, true); assert.equal(a.stream, b.stream, 'cùng một MediaStream');
    assert.equal(log.gdm.length, 1, 'getDisplayMedia đúng một lần'); assert.deepEqual(log.calls, ['captureOpen']);
    assert.deepEqual(src.owners().sort(), ['record', 'replay']); assert.equal(src.active(), true);
    assert.deepEqual(a.info, { width: 1920, height: 1080, fps: 30, audio: true });
    assert.deepEqual(log.gdm[0], { video: { frameRate: { ideal: 30, max: 30 } }, audio: true });
    assert.equal(src.release('record'), true); assert.equal(src.active(), true, 'còn Replay thì luồng vẫn sống'); assert.equal(log.streams[0].v.readyState, 'live');
    assert.equal(src.release('record'), false, 'nhả hai lần: lần hai báo false'); assert.equal(src.active(), true);
    assert.equal(src.release('replay'), true); assert.equal(src.active(), false); assert.equal(log.streams[0].v.readyState, 'ended'); assert.equal(log.streams[0].a.readyState, 'ended');
    assert.equal(log.streams[0].v.stopped, 1, 'tắt track đúng một lần'); assert.equal(src.stream(), null); assert.equal(src.info(), null); assert.deepEqual(src.owners(), []);
  }
  console.log('21R.1 dùng chung một luồng, tắt khi người cuối nhả: đạt');

  // cùng owner xin hai lần không đếm đôi; xin sau khi nhả thì mở luồng mới
  { const { src, log } = mk();
    await src.acquire('record'); const again = await src.acquire('record'); assert.equal(again.ok, true); assert.deepEqual(src.owners(), ['record']);
    src.release('record'); assert.equal(src.active(), false, 'một lần nhả là hết');
    const c = await src.acquire('record'); assert.equal(c.ok, true); assert.equal(log.gdm.length, 2); assert.notEqual(c.stream, log.streams[0]);
  }
  console.log('21R.1 không đếm đôi, mở lại sau khi nhả: đạt');

  // hai nơi xin cùng lúc: chỉ một lần mở
  { const { src, log } = mk({ getDisplayMedia: async (c) => { await new Promise(r => setTimeout(r, 30)); const s = fakeStream(); logRef.push(s); logRef2.push(c); return s; } });
    var logRef = [], logRef2 = [];
    const [a, b, c] = await Promise.all([src.acquire('record'), src.acquire('replay'), src.acquire('live')]);
    assert.ok(a.ok && b.ok && c.ok); assert.equal(logRef.length, 1, 'chỉ một getDisplayMedia'); assert.equal(a.stream, b.stream); assert.equal(b.stream, c.stream); assert.equal(log.calls.filter(x => x === 'captureOpen').length, 1);
  }
  console.log('21R.1 xin đồng thời chỉ mở một lần: đạt');

  // nhả khi đang mở dở: không để luồng mồ côi
  { const stre = []; const { src } = mk({ getDisplayMedia: async () => { await new Promise(r => setTimeout(r, 30)); const s = fakeStream(); stre.push(s); return s; } });
    const p = src.acquire('record'); src.release('record'); const r = await p;
    assert.equal(r.ok, false); assert.equal(r.why, 'released'); assert.equal(src.active(), false); assert.equal(stre[0].v.readyState, 'ended', 'luồng vừa mở được tắt ngay'); assert.deepEqual(src.owners(), []);
    // một nơi nhả, nơi kia ở lại: luồng sống
    const p1 = src.acquire('record'), p2 = src.acquire('replay'); src.release('record'); const [r1, r2] = await Promise.all([p1, p2]);
    assert.equal(r1.ok, false); assert.equal(r2.ok, true); assert.equal(src.active(), true); assert.deepEqual(src.owners(), ['replay']);
  }
  console.log('21R.1 nhả khi đang mở dở: đạt');

  // mất luồng giữa chừng (đóng màn LED): mọi owner được báo đúng một lần, luồng bỏ, xin lại thì mở mới
  { const { src, log } = mk(); const lostA = [], lostB = [];
    await src.acquire('record', { onLost: w => lostA.push(w) }); await src.acquire('replay', { onLost: w => lostB.push(w) });
    log.streams[0].v.die();
    assert.deepEqual(lostA, ['ended']); assert.deepEqual(lostB, ['ended']); assert.equal(src.active(), false); assert.deepEqual(src.owners(), []); assert.equal(log.streams[0].a.readyState, 'ended', 'track tiếng cũng tắt');
    log.streams[0].v.die(); assert.deepEqual(lostA, ['ended'], 'không báo lần hai');
    const r = await src.acquire('record'); assert.equal(r.ok, true); assert.equal(log.gdm.length, 2);
    // sự kiện ended của luồng CŨ không phá luồng mới
    log.streams[0].v.die(); assert.equal(src.active(), true); assert.deepEqual(src.owners(), ['record']);
  }
  { const { src, log } = mk(); await src.acquire('record', { onLost: () => { throw new Error('cb hỏng'); } }); await src.acquire('replay', { onLost: () => { } });
    assert.doesNotThrow(() => log.streams[0].v.die()); assert.equal(src.active(), false); }
  // luồng chết mà chưa ai biết: owner mới xin thì dọn (báo owner cũ, KHÔNG báo owner mới) rồi mở lại
  { const { src, log } = mk(); const old = [], nw = []; await src.acquire('record', { onLost: w => old.push(w) });
    log.streams[0].v.readyState = 'ended';                                                  // chết ngầm, không bắn sự kiện
    const r = await src.acquire('replay', { onLost: w => nw.push(w) }); assert.equal(r.ok, true); assert.deepEqual(old, ['ended']); assert.deepEqual(nw, []); assert.deepEqual(src.owners(), ['replay']); assert.equal(log.gdm.length, 2); }
  console.log('21R.1 mất luồng giữa chừng: đạt');

  // lỗi: main từ chối cổng (chưa mở LED)
  { const { src, log } = mk({ call: async (m) => (m === 'captureOpen' ? { ok: false, why: 'notv' } : null) });
    const r = await src.acquire('record'); assert.deepEqual(r, { ok: false, why: 'notv' }); assert.deepEqual(src.owners(), []); assert.equal(log.gdm.length, 0, 'không gọi getDisplayMedia khi cổng chưa mở'); }
  { const { src } = mk({ call: async () => null }); assert.deepEqual(await src.acquire('record'), { ok: false, why: 'failed' }); }
  { const { src } = mk({ call: async () => { throw new Error('IPC hỏng'); } }); assert.deepEqual(await src.acquire('record'), { ok: false, why: 'failed' }); }
  { const { src } = mk({ call: async () => ({ ok: 'true' }) }); assert.equal((await src.acquire('record')).ok, false, 'chỉ ok === true mới qua'); }
  // lỗi: getDisplayMedia bị từ chối -> lấy lý do từ main
  { const { src } = mk({ call: async (m) => (m === 'captureOpen' ? { ok: true } : { armed: false, lastWhy: 'nowin' }), getDisplayMedia: async () => { const e = new Error('x'); e.name = 'NotFoundError'; throw e; } });
    const r = await src.acquire('record'); assert.deepEqual(r, { ok: false, why: 'nowin' }); assert.deepEqual(src.owners(), []); assert.equal(src.active(), false); }
  { const { src } = mk({ call: async (m) => (m === 'captureOpen' ? { ok: true } : null), getDisplayMedia: async () => { const e = new Error('x'); e.name = 'NotAllowedError'; throw e; } });
    assert.deepEqual(await src.acquire('record'), { ok: false, why: 'denied' }); }
  { const { src } = mk({ call: async (m) => (m === 'captureOpen' ? { ok: true } : { lastWhy: '' }), getDisplayMedia: async () => { throw new Error('lạ'); } });
    assert.deepEqual(await src.acquire('record'), { ok: false, why: 'failed' }); }
  // lỗi: luồng không có hình -> tắt luôn
  { const empty = { getVideoTracks: () => [], getAudioTracks: () => [], getTracks: () => [] }; const { src } = mk({ getDisplayMedia: async () => empty });
    assert.deepEqual(await src.acquire('record'), { ok: false, why: 'nostream' }); assert.equal(src.active(), false); }
  { const { src } = mk({ getDisplayMedia: async () => null }); assert.deepEqual(await src.acquire('record'), { ok: false, why: 'nostream' }); }
  // lỗi một lần rồi xin lại được (không kẹt `pending`)
  { let n = 0; const { src } = mk({ getDisplayMedia: async () => { if (++n === 1) throw new Error('lần đầu hỏng'); return fakeStream(); } });
    assert.equal((await src.acquire('record')).ok, false); assert.equal((await src.acquire('record')).ok, true); }
  // owner không hợp lệ
  { const { src, log } = mk(); for (const bad of ['', '1abc', 'có dấu', 'a b', 'x'.repeat(40), null, undefined, 5, {}]) assert.deepEqual(await src.acquire(bad), { ok: false, why: 'owner' }, String(bad)); assert.equal(log.calls.length, 0); }
  // luồng không có tiếng: vẫn ok, info.audio = false (để Ghi hình cảnh báo)
  { const { src } = mk({ getDisplayMedia: async () => fakeStream(false) }); const r = await src.acquire('record'); assert.equal(r.ok, true); assert.equal(r.info.audio, false); }
  console.log('21R.1 lỗi (cổng, getDisplayMedia, không hình, owner lạ, không tiếng): đạt');

  // dashboard.html nạp capture.js trước dashboard.js
  const html = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'dashboard.html'), 'utf8');
  assert.ok(html.indexOf('<script src="capture.js"></script>') > 0 && html.indexOf('capture.js') < html.indexOf('src="dashboard.js"'), 'capture.js nạp trước dashboard.js');
  assert.equal((html.match(/capture\.js/g) || []).length, 1);
  // chưa có nút mới ở thanh trên (R2): dashboard.js chưa gọi nguồn capture ở bước này
  console.log('21R.1 dashboard.html nạp capture.js: đạt');
})().catch(e => { console.error(e); process.exit(1); });

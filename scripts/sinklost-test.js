'use strict';
// T1.1: mất loa chọn tay -> giữ im lặng ngay + bộ não tạm dừng, nhớ vị trí, không cho phát ra loa khác.
const assert = require('assert');
const sinks = require('../renderer/sinks');
const { Controller, S } = require('../main/controller');

(async () => {
  let devices = [{ kind: 'audiooutput', deviceId: 'usb', label: 'Loa USB' }];
  const log = []; let missing = 0;
  const target = { setSink: id => { log.push('sink:' + id); }, setHold: on => { log.push('hold:' + on); } };
  const md = { enumerateDevices: async () => devices, addEventListener() {} };
  const a = sinks.createSinkApplier([target], { mediaDevices: md, holdOnMissing: true, onMissing: () => missing++ });
  await a.apply('usb');
  assert.deepStrictEqual(log, ['sink:usb']);
  devices = [{ kind: 'audiooutput', deviceId: 'lap', label: 'Loa laptop' }];
  await a.apply(); await a.apply();
  assert.deepStrictEqual(log, ['sink:usb', 'hold:true'], 'không chuyển loa khác, chỉ giữ im');
  assert.strictEqual(missing, 1);

  const ctl = new Controller({ duckLevel: 20, fadeInSec: 0, restoreQueue: false }, { get: (k, d) => d, set() {} }, 'x');
  const cmds = []; ctl.on('player', c => cmds.push(c));
  ctl.current = { itemId: 'a', title: 't', local: 'f', status: 'PLAYING' }; ctl.state = S.PLAYING; ctl.pos = 42000;
  ctl.blockOutput();
  assert.strictEqual(ctl.state, S.PAUSED);
  assert.strictEqual(ctl.pos, 42000);
  ctl.resume(); ctl.forceResume();
  assert.strictEqual(ctl.state, S.PAUSED, 'đang mất loa thì Phát không có tác dụng');
  ctl.unblockOutput(); cmds.length = 0; ctl.resume();
  assert.strictEqual(ctl.state, S.PLAYING);
  assert.deepStrictEqual(cmds[0], { type: 'gain', target: 1, from: 0, ms: 2000 });
  // T1.3: rút rồi cắm lại -> chọn lại đúng loa, không tự phát, bấm Phát thì vào dần 2 giây
  log.length = 0; let backs = 0;
  devices = [{ kind: 'audiooutput', deviceId: 'usb', label: 'Loa USB' }];
  const b2 = sinks.createSinkApplier([target], { mediaDevices: md, holdOnMissing: true, onBack: () => backs++ });
  await b2.apply('usb'); devices = []; devices = [{ kind: 'audiooutput', deviceId: 'lap', label: 'L' }]; await b2.apply();
  devices.push({ kind: 'audiooutput', deviceId: 'usb', label: 'Loa USB' }); log.length = 0; await b2.apply();
  assert.strictEqual(backs, 1); assert.deepStrictEqual(log, ['sink:usb'], 'chọn lại loa nhưng chưa mở tiếng');

  const { createSpeaker } = require('../main/speaker');
  const sent = []; const st = { audioSink: 'usb', sinkLostMode: 'pause' };
  const sp = createSpeaker({ settings: st, ctl: () => ctl, broadcast: (c, d) => sent.push([c, d]), pushState() {} });
  ctl.removeAllListeners('player'); cmds.length = 0; ctl.on('player', c => { cmds.push(c); sp.onPlayer(c); });
  ctl.state = S.PLAYING; ctl.userPaused = false;
  sp.missing('usb'); assert.strictEqual(sp.state(), 'lost'); assert.strictEqual(ctl.state, S.PAUSED);
  sp.back('usb'); assert.strictEqual(sp.state(), 'back'); assert.strictEqual(ctl.state, S.PAUSED, 'không tự phát');
  assert.ok(!sent.some(x => x[0] === 'audio-hold'));
  ctl.resume(); assert.strictEqual(sp.state(), null); assert.ok(sent.some(x => x[0] === 'audio-hold' && x[1] === false));
  assert.ok(cmds.some(c => c.type === 'gain' && c.from === 0 && c.ms === 2000));
  sp.missing('usb'); sp.fallback(); assert.strictEqual(sp.state(), 'temp'); assert.strictEqual(sp.effective(), 'default'); assert.strictEqual(ctl.state, S.PLAYING);
  sp.back('usb'); assert.strictEqual(sp.state(), null); assert.strictEqual(st.audioSink, 'usb');
  st.sinkLostMode = 'auto'; sp.missing('usb'); assert.strictEqual(st.audioSink, 'default'); assert.strictEqual(sp.state(), null);
  console.log('sinklost-test: đạt');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

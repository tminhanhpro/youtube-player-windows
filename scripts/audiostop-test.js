'use strict';
// T2.1: lệnh dừng mọi âm thanh -> nhạc dừng giữ vị trí, hiệu ứng tắt, clip câm, tự chạy dừng.
const assert = require('assert');
const { stopAllAudio } = require('../main/audiostop');
const { Controller, S } = require('../main/controller');
const ctl = new Controller({ duckLevel: 20, fadeInSec: 0, fadeOutSec: 4, restoreQueue: false }, { get: (k, d) => d, set() {} }, 'x');
const cmds = [], sent = []; let stopped = 0;
const run = () => stopAllAudio({ ctl, autorun: { stop: () => stopped++ }, broadcast: c => sent.push(c) });
ctl.on('player', c => cmds.push(c));
run(); assert.strictEqual(ctl.userPaused, false, 'không có bài: bài thêm sau vẫn phát bình thường');
ctl.current = { itemId: 'a', title: 't', local: 'f' }; ctl.state = S.PLAYING; ctl.pos = 5000;
ctl.fadeOut(); cmds.length = 0; sent.length = 0;
run();
assert.strictEqual(ctl.state, S.PAUSED); assert.strictEqual(ctl.pos, 5000); assert.strictEqual(ctl.fading, false);
assert.ok(cmds.some(c => c.type === 'pause'));
assert.deepStrictEqual(sent, ['sfx-stop', 'audio-silence']); assert.strictEqual(stopped, 2);
// T2.3: có trong phím tắt tuỳ chỉnh, không gán sẵn, gán được không xung đột
const H = require('../main/hotkeys');
assert.ok(H.actionList().some(a => JSON.stringify(a).includes('stop-all')));
const r = H.add([], { action: 'stop-all', accel: 'Ctrl+Shift+F12' });
assert.ok(JSON.stringify(r).includes('stop-all'));
assert.deepStrictEqual(H.effective(H.normList(r.list || r)).map(e => e.action), ['stop-all']);
const reg = require('../renderer/commands'); const calls = []; const c = reg.bindDom(reg.create(), { defaultView: { ytp: { call: async m => calls.push(m) } }, getElementById: () => null });
assert.ok(c.run('stop-all', { mode: 'FULL' }).ok); assert.deepStrictEqual(calls, ['audioStopAll']);
console.log('audiostop-test: đạt'); process.exit(0);

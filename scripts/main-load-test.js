// Nạp main/main.js với Electron giả: bắt lỗi làm app chết ngay khi mở (vd dùng `settings` trước khi tạo).
const Module = require('module'), path = require('path');
const fake = () => new Proxy(function () {}, {
  get: (t, k) => (k === 'then' ? undefined : (k === 'getPath' || k === 'getAppPath') ? () => require('os').tmpdir() : k === Symbol.toPrimitive ? () => '' : k === 'whenReady' ? () => new Promise(() => {}) : k === 'requestSingleInstanceLock' ? () => true : fake()),
  apply: () => fake(), construct: () => fake()
});
const load = Module._load, electron = fake();
Module._load = function (req, ...a) { return req === 'electron' ? electron : load.call(this, req, ...a); };
try { require(path.join(__dirname, '..', 'main', 'main.js')); console.log('main-load-test: đạt'); process.exit(0); }
catch (e) { console.error('main-load-test: ĐỎ —', e.stack.split('\n').slice(0, 4).join('\n')); process.exit(1); }

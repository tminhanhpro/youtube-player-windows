'use strict';
// S8.8 — cửa sổ ra hình (TV, TV 2) không được nạp kiểu giao diện điều khiển: hiển thị ra LED giữ nguyên.
const fs = require('fs'), path = require('path'), assert = require('assert');
const dir = path.join(__dirname, '..', 'renderer');
for (const f of ['tv.html', 'mirror.html']) {
  const s = fs.readFileSync(path.join(dir, f), 'utf8');
  for (const bad of ['ui-tokens', '-std.css', 'ui-kit', 'tooltip.css', 'console.css']) assert.ok(!s.includes(bad), f + ' không được nạp ' + bad);
}
assert.ok(!/tvWin|mirrorWin/.test(fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8').match(/function settingsSkinPush[\s\S]*?\n}/)[0]));
console.log('output-pure-test OK');

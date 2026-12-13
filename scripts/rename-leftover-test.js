'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), bad = [];
const ALLOW = { 'main/names.js': 1, 'main/main.js': 1 };   // đường dẫn dữ liệu cũ (cố ý giữ)
for (const dir of ['main', 'renderer', 'web']) for (const f of fs.readdirSync(path.join(root, dir))) {
  if (!/\.(js|html|css|json|webmanifest)$/.test(f) || ALLOW[dir + '/' + f]) continue;
  if (/Youtube Player|youtube-player\.log/i.test(fs.readFileSync(path.join(root, dir, f), 'utf8')) && !(dir + '/' + f === 'main/downloads.js')) bad.push(dir + '/' + f);
}
assert.deepEqual(bad.filter(x => x !== 'main/names.js'), [], 'còn tên cũ: ' + bad.join(', '));
console.log('rename-leftover-test: OK');

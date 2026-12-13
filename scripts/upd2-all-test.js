'use strict';
// U22.1 — chạy lần lượt mọi test trong `check`, không dừng ở cái đỏ đầu tiên.
const { spawnSync } = require('child_process'), path = require('path');
const root = path.join(__dirname, '..'), pkg = require('../package.json');
const list = pkg.scripts.check.split('&&').map(s => s.trim()).filter(Boolean), bad = [];
for (const cmd of list) {
  const r = spawnSync(cmd, { cwd: root, shell: true, encoding: 'utf8', timeout: 60000 });
  if (r.status !== 0) bad.push(cmd.replace('node scripts/', '') + ' :: ' + ((/(Error[^\n]*)/.exec(r.stderr || '') || [])[1] || 'lỗi/quá giờ').slice(0, 110));
}
console.log((list.length - bad.length) + '/' + list.length + ' đạt');
for (const b of bad) console.log('ĐỎ ' + b);
process.exitCode = bad.length ? 1 : 0;

// Chạy lần lượt các bài test ghi trong package.json (scripts.check / check:ui).
// Lý do: Windows cmd chỉ nhận dòng lệnh khoảng 8191 ký tự, nên `npm run check` báo "The command line is too long".
// Dùng: node scripts/run-check.js [check|check:ui]
const path = require('path');
const { spawnSync } = require('child_process');
const root = path.join(__dirname, '..');
const name = process.argv[2] || 'check';
const line = require('../package.json').scripts[name];
if (!line) { console.error('Khong co script: ' + name); process.exit(1); }
const failed = [];
const list = line.split('&&').map(s => s.trim()).filter(Boolean);
for (const cmd of list) {
  const [bin, ...args] = cmd.split(/\s+/);
  if (bin !== 'node') { console.error('Lenh khong ho tro: ' + cmd); process.exit(1); }
  const r = spawnSync(process.execPath, ['-r', path.join(__dirname, 'lf-read.js'), ...args], { cwd: root, stdio: 'inherit' });
  if (r.status !== 0) { failed.push(args[0]); console.error('LOI: ' + args[0]); }
}
console.log('\n' + name + ': ' + (list.length - failed.length) + '/' + list.length + ' bai dat');
if (failed.length) { console.error('Bai loi:\n  ' + failed.join('\n  ')); process.exit(1); }

'use strict';
// U20.4 — chạy THẬT script thay file trong thư mục tạm bằng PowerShell. Máy không có pwsh thì bỏ qua.
// Trên Windows chỉ chạy khi đặt SLED_PS_TEST=1 (chưa thử ở đó).
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawn, spawnSync } = require('child_process');
const { SCRIPT } = require('../main/updateapply');
const win = process.platform === 'win32', ps = process.env.SLED_PWSH || (win ? 'powershell.exe' : 'pwsh');
if ((win && !process.env.SLED_PS_TEST) || spawnSync(ps, ['-NoProfile', '-Command', 'exit 0']).status !== 0) { console.log('update-script-test: BỎ QUA (không chạy PowerShell)'); process.exit(0); }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sled up [1] ')), ps1 = path.join(dir, 'u.ps1');
fs.writeFileSync(ps1, '\ufeff' + SCRIPT);
const ext = win ? '.cmd' : '.sh', target = path.join(dir, 'SLED app [x]' + ext), next = target + '.new', mark = path.join(dir, 'mark.txt');
const app = v => win ? `@echo ${v}>"%~dp0mark.txt"\r\n` : `#!/bin/sh\necho ${v} > "$(dirname "$0")/mark.txt"\n`;
const put = (f, v) => fs.writeFileSync(f, app(v), { mode: 0o755 });
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function run() {
  fs.rmSync(mark, { force: true });
  const old = spawn(process.execPath, ['-e', 'setTimeout(()=>{},2500)']), t0 = Date.now();   // «app» đang chạy
  // phải chạy bất đồng bộ: spawnSync chặn node, «app» giả không được thu dọn nên Wait-Process đợi mãi (trên Linux)
  const r = await new Promise(res => {
    const c = spawn(ps, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ps1, '-AppPid', String(old.pid), '-New', next, '-Target', target], { stdio: 'ignore', timeout: 60000 });
    c.on('close', status => res({ status }));
  });
  const waited = Date.now() - t0;
  for (let i = 0; i < 100 && !(fs.existsSync(mark) && fs.statSync(mark).size); i++) await sleep(100);
  return { r, waited, ran: fs.existsSync(mark) ? fs.readFileSync(mark, 'utf8').trim() : '' };
}
(async () => {
  put(target, 'cu'); put(next, 'moi');
  let x = await run();
  assert.strictEqual(x.ran, 'moi', 'mở bản mới: ' + x.r.status);
  assert.ok(x.waited >= 2000, 'đợi app thoát rồi mới thay');
  assert.strictEqual(fs.readFileSync(target, 'utf8'), app('moi'));
  assert.ok(!fs.existsSync(next) && !fs.existsSync(target + '.old'), 'không để lại file thừa');
  // không có file mới → trả bản cũ về chỗ và mở lại
  put(target, 'cu');
  x = await run();
  assert.strictEqual(x.ran, 'cu', 'lỗi thì mở lại bản cũ: ' + x.r.status);
  assert.strictEqual(fs.readFileSync(target, 'utf8'), app('cu'));
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('update-script-test: OK (đợi ' + x.waited + ' ms)');
})().catch(e => { console.error(e.message); process.exit(1); });

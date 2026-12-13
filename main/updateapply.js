'use strict';
// U20.4 — tải exe (kiểm kích thước + SHA-256) và script thay file sau khi app thoát. Không dùng Electron (test bằng node).
const fs = require('fs'), crypto = require('crypto');
const MAX = 800 * 1024 * 1024;
async function download({ url, sha256, size, dest, fetchFn = fetch, onProgress }) {
  if (!/^https:\/\//i.test(url || '') || !/^[0-9a-f]{64}$/i.test(sha256 || '') || !(size > 0 && size <= MAX)) return { ok: false, why: 'BAD_DATA' };
  const hash = crypto.createHash('sha256'), ac = new AbortController();
  let fd = null, n = 0, pct = -1, idle = null, why = 'NET';
  const alive = () => { clearTimeout(idle); idle = setTimeout(() => ac.abort(), 30000); };   // 30 giây không có dữ liệu thì bỏ
  try {
    alive();
    const r = await fetchFn(url, { signal: ac.signal, redirect: 'follow' });
    if (!r.ok || (r.url && !/^https:/i.test(r.url))) throw new Error('NET');
    fd = fs.openSync(dest, 'w');
    for await (const c of r.body) {
      alive(); n += c.length;
      if (n > size) { why = 'BAD_HASH'; throw new Error(why); }
      hash.update(c); fs.writeSync(fd, c);
      const p = Math.floor(n * 100 / size); if (p !== pct && onProgress) { pct = p; onProgress(p); }
    }
    if (n !== size || hash.digest('hex') !== sha256.toLowerCase()) { why = 'BAD_HASH'; throw new Error(why); }
    fs.closeSync(fd); fd = null;
    return { ok: true };
  } catch (e) {
    if (fd !== null) fs.closeSync(fd);
    fs.rmSync(dest, { force: true });
    return { ok: false, why };
  } finally { clearTimeout(idle); }
}
// Đường dẫn đi vào bằng tham số (-File), không ghép vào mã lệnh.
const SCRIPT = `param([int]$AppPid, [string]$New, [string]$Target)
Wait-Process -Id $AppPid -Timeout 600 -ErrorAction SilentlyContinue
if (Get-Process -Id $AppPid -ErrorAction SilentlyContinue) { Remove-Item -LiteralPath $New -Force; exit 1 }
$Old = "$Target.old"
for ($i = 0; $i -lt 60; $i++) {
  try { Move-Item -LiteralPath $Target -Destination $Old -Force -ErrorAction Stop; break } catch { Start-Sleep -Seconds 1 }
}
if (Test-Path -LiteralPath $Target) { Remove-Item -LiteralPath $New -Force; Start-Process -FilePath $Target; exit 1 }
try { Move-Item -LiteralPath $New -Destination $Target -Force -ErrorAction Stop }
catch { Move-Item -LiteralPath $Old -Destination $Target -Force }
Start-Process -FilePath $Target
Remove-Item -LiteralPath $Old -Force -ErrorAction SilentlyContinue
`;
module.exports = { MAX, download, SCRIPT };

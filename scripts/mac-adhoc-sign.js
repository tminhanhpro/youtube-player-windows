// afterPack: ký ad-hoc bản macOS (không có chứng chỉ Apple), nếu không máy Apple Silicon sẽ không mở được.
const path = require('path');
const { execFileSync } = require('child_process');
module.exports = async ctx => {
  if (ctx.electronPlatformName !== 'darwin') return;
  const app = path.join(ctx.appOutDir, ctx.packager.appInfo.productFilename + '.app');
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
};

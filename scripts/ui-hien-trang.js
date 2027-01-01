// S0.2: chụp hiện trạng FULL & SMIX (Electron thật) ở 1920×1080 và 1366×768.
const path = require('path'), fs = require('fs'), os = require('os');
const { _electron } = require('playwright');
const root = path.join(__dirname, '..'), out = path.join(root, 'docs/ui-chuan/hien-trang');
(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'sled-'));
  const app = await _electron.launch({ executablePath: require(path.join(root, 'node_modules/electron')), args: [root, '--no-sandbox', '--user-data-dir=' + data] });
  try {
    const win = await app.firstWindow(); await win.waitForSelector('#ledFxBtn', { state: 'visible', timeout: 30000 });
    await win.waitForTimeout(1500); await win.evaluate(() => document.getElementById('obRoot')?.remove());
    for (const mode of ['FULL', 'SMIX']) {
      await win.evaluate(m => document.querySelector('[data-mode="' + m + '"]').click(), mode); await win.waitForTimeout(1500);
      console.log('chế độ:', await win.textContent('#modeLbl'));
      for (const [w, h] of [[1920, 1080], [1366, 768]]) {
        await app.evaluate(({ BrowserWindow }, [w, h]) => { const x = BrowserWindow.getAllWindows().find(v => /dashboard\.html/.test(v.webContents.getURL())); x.unmaximize(); x.setMinimumSize(100, 100); x.setContentSize(w, h); }, [w, h]);
        await win.waitForTimeout(1200);
        const f = mode.toLowerCase() + '-' + w + 'x' + h + '.png';
        await win.screenshot({ path: path.join(out, f) });
        console.log(f, JSON.stringify(await win.evaluate(() => [innerWidth, innerHeight])));
      }
    }
  } finally { await app.close(); }
})().catch(e => { console.error(String(e.message || e).split('\n').slice(0, 8).join('\n')); process.exit(1); });

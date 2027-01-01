// S3.7d: app Electron thật — nút ⊗ gỡ clip khỏi Program, clip vẫn còn trên pad.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { _electron } = require('playwright');
const root = path.join(__dirname, '..');
(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'sled-'));
  const app = await _electron.launch({ executablePath: require(path.join(root, 'node_modules/electron')), args: [root, '--no-sandbox', '--user-data-dir=' + data] });
  try {
    const win = await app.firstWindow(); await win.waitForSelector('#b-clear', { state: 'attached', timeout: 30000 });
    await win.waitForTimeout(1500); await win.evaluate(() => document.getElementById('obRoot')?.remove());
    const img = path.join(data, 'mau.png');
    fs.writeFileSync(img, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
    assert.strictEqual(await win.isDisabled('#b-clear'), true, 'chưa có clip thì ⊗ phải mờ');
    const slot = () => win.evaluate(async () => (await window.ytp.call('clipsList')).tabs[0].slots[0]);
    await win.evaluate(async f => { const t = (await window.ytp.call('clipsList')).tabs[0]; await window.ytp.call('clipFill', [t.id, 0, [f]]); }, img);
    const c = await slot(); assert.ok(c, 'đã có clip');
    await win.evaluate(id => window.ytp.call('clipTake', [id, 'cut']), c.id); await win.waitForTimeout(900);
    assert.strictEqual(await win.getAttribute('#ledK', 'aria-pressed'), 'true', 'clip đã lên Program');
    assert.strictEqual(await win.isVisible('#b-clear'), true); assert.strictEqual(await win.isDisabled('#b-clear'), false);
    await win.click('#b-clear'); await win.waitForTimeout(900);
    assert.strictEqual(await win.getAttribute('#ledK', 'aria-pressed'), 'false', 'Program đã gỡ clip');
    assert.strictEqual(await win.isDisabled('#b-clear'), true);
    assert.strictEqual((await slot()).id, c.id, 'clip vẫn còn trên pad');
    console.log('pgclear-test: đạt');
  } finally {
    // dự án «chưa lưu» làm app.close() treo ở hộp hỏi lưu -> thoát thẳng app thử (dữ liệu nằm trong thư mục tạm)
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
    await app.close().catch(() => {});
  }
})().catch(e => { console.error(String(e.message || e).split('\n').slice(0, 8).join('\n')); process.exit(1); });

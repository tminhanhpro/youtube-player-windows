// S11.1 — app Electron thật, không có mạng YouTube: card Tìm bài báo lỗi tiếng Việt + nút «Thử lại»; Playlist trống có câu hướng dẫn.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { _electron } = require('playwright');
const root = path.join(__dirname, '..');
(async () => {
  const app = await _electron.launch({ executablePath: require(path.join(root, 'node_modules/electron')), args: [root, '--no-sandbox', '--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'sled-'))] });
  try {
    const w = await app.firstWindow(); await w.waitForSelector('#ledFxBtn', { state: 'visible', timeout: 30000 });
    await w.waitForTimeout(1500); await w.evaluate(() => document.getElementById('obRoot')?.remove());
    await w.evaluate(() => { search = { query: 'abc', results: [], error: 'fetch failed', loading: false }; renderSearch(); });
    assert.ok((await w.textContent('#status')).includes('kiểm tra mạng'));
    assert.equal(await w.locator('#searchRetry').count(), 1);
    assert.ok(await w.evaluate(() => { const b = document.getElementById('searchRetry').getBoundingClientRect(), c = document.getElementById('cardSearch').getBoundingClientRect(); return b.width > 0 && b.right <= c.right && b.bottom <= c.bottom; }), 'nút Thử lại nằm trong card');
    await w.evaluate(() => { search = { query: '', results: [], error: '', loading: false }; renderSearch(); });
    assert.ok((await w.textContent('#status')).includes('bấm Enter'));
    assert.ok((await w.textContent('#qlist')).includes('Chưa có bài trong Playlist'));
    console.log('states-app-test: đạt');
  } finally { await app.close(); }
})().catch(e => { console.error(e); process.exit(1); });

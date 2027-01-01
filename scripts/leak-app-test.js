// S11.3 — app Electron thật: đổi FULL ⇄ SMIX ⇄ KARAOKE nhiều vòng, số listener và node DOM không tăng dần. (FPS phải đo trên máy thật.)
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { _electron } = require('playwright');
const root = path.join(__dirname, '..');
(async () => {
  const app = await _electron.launch({ executablePath: require(path.join(root, 'node_modules/electron')), args: [root, '--no-sandbox', '--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'sled-'))] });
  try {
    const w = await app.firstWindow(); await w.waitForSelector('#ledFxBtn', { state: 'visible', timeout: 30000 });
    await w.waitForTimeout(2000); await w.keyboard.press('Escape');
    const cdp = await w.context().newCDPSession(w); await cdp.send('Performance.enable');
    const count = async () => { await cdp.send('HeapProfiler.collectGarbage'); const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value])); return { listeners: m.JSEventListeners, nodes: m.Nodes, frames: m.Frames }; };
    const round = async n => { for (let i = 0; i < n; i++) for (const mode of ['SMIX', 'KARAOKE', 'FULL']) { await w.evaluate(x => window.ytp.call('setMode', [x]), mode); await w.waitForTimeout(350); } await w.waitForTimeout(1500); };
    await round(3); const a = await count(); await round(6); const b = await count();
    console.log('sau 3 vòng', a, '· sau 9 vòng', b);
    assert.ok(b.listeners - a.listeners <= 20, 'listener tăng dần'); assert.ok(b.nodes - a.nodes <= 500, 'node tăng dần'); assert.ok(b.frames - a.frames <= 1, 'iframe tăng dần');
    console.log('leak-app-test: đạt');
  } finally { await app.close(); }
})().catch(e => { console.error(e.message); process.exit(1); });

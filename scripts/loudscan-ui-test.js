'use strict';
// T6.2 (Chromium thật): đo file WAV giả qua fetch + decodeAudioData; tắt công tắc thì không hỏi việc.
const path = require('path'), assert = require('assert'), http = require('http'), fs = require('fs');
const { chromium } = require('playwright');
function wav(amp, sec) {
  const sr = 22050, n = sr * sec, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(amp * 32767 * Math.sin(2 * Math.PI * 440 * i / sr)), 44 + i * 2);
  return b;
}
(async () => {
  const R = path.join(__dirname, '..', 'renderer');
  const srv = http.createServer((q, r) => {
    if (q.url === '/loud.wav') return r.end(wav(0.5, 2));
    if (q.url === '/bad.wav') return r.end('không phải âm thanh');
    const m = /^\/(loudness|loudscan)\.js$/.exec(q.url);
    if (m) { r.setHeader('content-type', 'text/javascript'); return r.end(fs.readFileSync(path.join(R, m[1] + '.js'))); }
    r.setHeader('content-type', 'text/html'); r.end('<script src="loudness.js"></script><script src="loudscan.js"></script>');
  });
  await new Promise(res => srv.listen(0, '127.0.0.1', res));
  const browser = await chromium.launch(), page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('http://127.0.0.1:' + srv.address().port + '/');
  const run = (url, on) => page.evaluate(async ([u, o]) => {
    const calls = [];
    const scan = window.createLoudScan({ on: () => o, call: async (m, a) => { calls.push([m, ...a]); return m === 'loudNext' ? (u ? { key: 'k', url: u } : null) : true; } });
    await scan.tick(); return calls;
  }, [url, on]);
  assert.deepEqual(await run('/loud.wav', false), []);
  const a = await run('/loud.wav', true);
  assert.ok(Math.abs(a[1][2] - Math.pow(10, (-16 + 9.03) / 20)) < 0.02, JSON.stringify(a));
  assert.deepEqual((await run('/bad.wav', true))[1], ['loudDone', 'k', 1]);
  assert.deepEqual(await run(null, true), [['loudNext']]);
  assert.deepEqual(errors, []);
  await browser.close(); srv.close();
  console.log('loudscan-ui-test: đạt');
})().catch(e => { console.error(e); process.exit(1); });

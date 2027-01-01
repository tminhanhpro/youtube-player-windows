'use strict';
// T6.3 (Chromium thật): hệ số cân độ to nhân vào âm lượng; MC nói và tắt dần vẫn đúng.
const path = require('path'), assert = require('assert'), http = require('http'), fs = require('fs');
const { chromium } = require('playwright');
(async () => {
  const js = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'player.js'));
  const srv = http.createServer((q, r) => {
    if (q.url === '/player.js') { r.setHeader('content-type', 'text/javascript'); return r.end(js); }
    r.setHeader('content-type', 'text/html'); r.end(q.url === '/' ? '<div id="b"></div><script src="player.js"></script>' : '');
  });
  await new Promise(res => srv.listen(0, '127.0.0.1', res));
  const browser = await chromium.launch(), page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('http://127.0.0.1:' + srv.address().port + '/');
  await page.evaluate(() => { window.p = window.createPlayer(document.getElementById('b'), () => {}); });
  const cmd = c => page.evaluate(x => window.p.command(x), c);
  const vol = () => page.evaluate(() => document.querySelector('#b video').volume);
  const near = async (v, why) => { const got = await vol(); assert.ok(Math.abs(got - v) < 0.011, why + ': ' + got + ' ≠ ' + v); };
  const load = extra => cmd(Object.assign({ type: 'load', mode: 'stream', key: 'k', volume: 80, src: { video: { url: '/x' }, audio: null } }, extra));
  await load({}); await near(0.8, 'không cân');
  await load({ norm: 0.5 }); await near(0.4, 'cân 0,5');
  await cmd({ type: 'gain', target: 0.2, ms: 0 }); await near(0.08, 'MC nói');
  await cmd({ type: 'gain', target: 0, ms: 0 }); await near(0, 'tắt dần');
  await cmd({ type: 'gain', target: 1, ms: 0 }); await near(0.4, 'trả nhạc');
  await cmd({ type: 'norm', key: 'khác', v: 1, ms: 0 }); await near(0.4, 'lệnh bài khác bị bỏ');
  await cmd({ type: 'norm', key: 'k', v: 1, ms: 200 }); await page.waitForTimeout(500); await near(0.8, 'đổi êm');
  await load({ norm: 7 }); await near(0.8, 'giá trị lạ');
  assert.deepEqual(errors, []);
  await browser.close(); srv.close();
  console.log('loudnorm-player-ui-test: đạt');
})().catch(e => { console.error(e); process.exit(1); });

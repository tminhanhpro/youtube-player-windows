'use strict';
// S3.5c — Playlist ở FULL: kéo thả gọi moveTo, ✕ gọi remove; KARAOKE không kéo được.
const fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const s = fs.readFileSync(path.join(__dirname, 'master-pop-ui-test.js'), 'utf8');
  const init = s.slice(s.indexOf('addInitScript(') + 14, s.indexOf('\n  });\n  await page.goto') + 4);
  const b = await chromium.launch();
  for (const mode of ['FULL', 'KARAOKE']) {
    const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
    await p.addInitScript(eval('(' + init.replace("return 'KARAOKE'", "return '" + mode + "'") + ')'));
    await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html'));
    await p.waitForTimeout(700); await p.evaluate(() => window.__push()); await p.waitForTimeout(300);
    const r = await p.evaluate(() => {
      const calls = []; const old = bridge.call; 
      try { bridge.call = (n, a) => { calls.push([n, a]); return Promise.resolve(); }; } catch (e) { return { err: String(e) }; }
      const patched = bridge.call !== old;
      snap.queue = ['a', 'b', 'c'].map(x => ({ itemId: x, videoId: x, title: x, durationSec: 60 })); renderQueue();
      const rows = [...document.querySelectorAll('#qlist .q')], drag = rows.map(x => x.draggable);
      if (drag[0]) { const dt = new DataTransfer(); rows[2].dispatchEvent(new DragEvent('dragstart', { dataTransfer: dt, bubbles: true })); rows[0].dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }
      rows[1].querySelector('.qx').click();
      rows[2].click();
      return { patched, drag, calls: calls.filter(c => c[0] === 'moveTo' || c[0] === 'remove' || c[0] === 'playNow') };
    });
    assert.deepStrictEqual(r.calls, mode === 'FULL' ? [['moveTo', ['c', 0]], ['remove', ['b']], ['playNow', ['c']]] : [['remove', ['b']], ['playNow', ['c']]], JSON.stringify(r));
    assert.deepStrictEqual(r.drag, Array(3).fill(mode === 'FULL'));
    await p.close();
  }
  await b.close(); console.log('queue-drag-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });

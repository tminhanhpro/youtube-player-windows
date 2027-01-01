'use strict';
// S6.1 — bảng LED FX ở Console: 4 tab, chip có số, mọi ô đang hiện đều chuyển động, kéo thả vào Program, không che Program, «Mở menu» (main giả).
const fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const s = fs.readFileSync(path.join(__dirname, 'master-pop-ui-test.js'), 'utf8');
  const FX = require('../renderer/fx-gen');
  const ids = (FX.list ? FX.list() : FX.LIST).slice(0, 30).map(f => ({ id: f.id, name: f.name, group: 'Cưới' }));
  const fake = "if (m === 'fxovList') return " + JSON.stringify(ids) + "; if (/^fx(ov|bd|sc)Get$/.test(m)) return { on: false }; if (/^fx(ov|bd|sc)On$/.test(m)) return { ok: true, state: { on: true, fx: (a && a[0]) } };\n        if (m === 'initial')";
  const init = s.slice(s.indexOf('addInitScript(') + 14, s.indexOf('\n  });\n  await page.goto') + 4).replace("return 'KARAOKE'", "return 'FULL'").replace("if (m === 'initial')", () => fake);
  const b = await chromium.launch(), errors = [];
  for (const [w, h] of [[1920, 1080], [1366, 768]]) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    p.on('pageerror', e => errors.push(String(e)));
    await p.addInitScript(eval('(' + init + ')'));
    await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html'));
    await p.waitForTimeout(700); await p.evaluate(() => window.__push()); await p.waitForTimeout(400);
    await p.click('#ledFxBtn'); await p.waitForTimeout(900);
    assert.strictEqual(await p.locator('.ledfx-tabs button').count(), 4);
    assert.ok(/\(\d+\)/.test(await p.locator('.ledfx-chips button').first().textContent()));
    // mọi ô đang hiện (kể cả ló một phần) đều có canvas đang đổi hình
    const shot = () => p.evaluate(() => { const g = document.querySelector('.ledfx-grid').getBoundingClientRect(); return [...document.querySelectorAll('.ledfx-card')].filter(c => { const r = c.getBoundingClientRect(); return Math.min(r.bottom, g.bottom) - Math.max(r.top, g.top) > 4; }).map(c => { const v = c.querySelector('canvas'); return v ? v.toDataURL() : ''; }); });
    const a = await shot(); await p.waitForTimeout(900); const z = await shot();
    assert.ok(a.length >= 8, 'số ô hiện ' + a.length);
    assert.deepStrictEqual(a.map((x, i) => (x && x !== z[i] ? '' : i)).filter(x => x !== ''), [], 'ô đứng yên/đen');
    const box = await p.locator('#ledFxPanel').boundingBox(), pg = await p.locator('#fxovl').evaluate(e => e.parentElement.getBoundingClientRect().toJSON());
    assert.ok(box.x >= 0 && box.y + box.height <= h && box.x + box.width <= pg.x, w + ' che Program ' + JSON.stringify([box, pg]));
    await p.screenshot({ path: '/tmp/fx' + w + '.png' });
    await p.evaluate(() => { const c = document.querySelector('.ledfx-card'), t = document.getElementById('fxovl').parentElement, dt = new DataTransfer(); c.dispatchEvent(new DragEvent('dragstart', { dataTransfer: dt, bubbles: true })); t.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); });
    await p.waitForTimeout(100);
    assert.ok(await p.evaluate(() => window.__calls.some(c => c[0] === 'fxovOn')), 'kéo thả vào Program');
    await p.keyboard.press('Escape'); assert.ok(await p.locator('#ledFxPanel').isHidden());
    // mặc định: rê chuột là mở, rời ra thì đóng; chọn «Chuột phải» thì rê không mở
    await p.mouse.move(w / 2, h - 5); await p.hover('#ledFxBtn'); await p.waitForTimeout(400); assert.ok(await p.locator('#ledFxPanel').isVisible(), 'rê chuột mở');
    await p.mouse.move(w - 5, h - 5); await p.waitForTimeout(600); assert.ok(await p.locator('#ledFxPanel').isHidden(), 'rời ra đóng');
    await p.click('#ledFxBtn'); await p.check('input[name="ledfx-menu"][value="context"]'); await p.keyboard.press('Escape');
    await p.mouse.move(w / 2, h - 5); await p.hover('#ledFxBtn'); await p.waitForTimeout(400); assert.ok(await p.locator('#ledFxPanel').isHidden(), 'chế độ chuột phải');
    await p.click('#ledFxBtn', { button: 'right' }); assert.ok(await p.locator('#ledFxPanel').isVisible(), 'chuột phải mở');
    await p.evaluate(() => localStorage.clear());
    await p.close();
  }
  assert.deepStrictEqual(errors, []);
  await b.close();
  console.log('ledfx-console-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });

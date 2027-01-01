'use strict';
// S8.7 — Kho màn chờ + hộp Chọn mẫu theo kiểu chuẩn ở FULL/SMIX (main giả).
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const skin = require('../main/settingsskin').script;
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 780 } });
  await p.setContent('<link rel="stylesheet" href="about:blank">');
  const css = require('fs').readFileSync(path.join(__dirname, '..', 'renderer', 'tpl-kho-std.css'), 'utf8');
  await p.addStyleTag({ content: css });
  await p.evaluate(() => { document.body.innerHTML = '<div id="khoBox"><button class="lbtn" id="khoSave">Lưu vào kho</button></div>'; });
  const bg = () => p.evaluate(() => getComputedStyle(document.getElementById('khoSave')).backgroundColor);
  await p.evaluate(skin('FULL', 'dark')); assert.strictEqual(await bg(), 'rgb(255, 138, 31)');
  await p.evaluate(skin('SMIX', 'light')); assert.strictEqual(await bg(), 'rgb(180, 87, 0)');
  await p.evaluate(skin('KARAOKE', 'dark')); assert.notStrictEqual(await bg(), 'rgb(255, 138, 31)');
  for (const f of ['tpl-editor.html', 'dashboard.html']) assert.ok(require('fs').readFileSync(path.join(__dirname, '..', 'renderer', f), 'utf8').includes('tpl-kho-std.css'), f);
  await b.close(); console.log('tpl-kho-std-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });

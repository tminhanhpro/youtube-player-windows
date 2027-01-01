// SA.4c: đối chiếu chuyển cảnh và nguồn SMIX (Generators, Colors) giữa mã và giao diện (Chromium, bridge giả).
const assert = require('assert'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const G = require('../renderer/fx-gen');
for (const n of ['cuoi', 'letet', 'sankhau', 'anhsang', 'thiennhien', 'vuinhon', 'congnghe']) require('../renderer/fx-lot-' + n).register(G, require('../renderer/fx-particles'));
require('../renderer/fx-lot-vien').register(G, require('../renderer/fx-border'));
require('../renderer/fx-lot-man').register(G, require('../renderer/fx-screen'));
const { TBAR_FX, QUICK_FX } = require('../main/store');
const R = f => path.join(__dirname, '..', f);
(async () => {
  const gens = G.clipList().map(x => ({ ...x, color: G.get(x.id).color }));
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1600, height: 900 } }), errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.exposeFunction('__m', c => c === 'fxList' ? gens : null);
  await p.addInitScript(() => { window.ytp = { on: () => () => {}, send() {}, call: c => window.__m(c) }; });

  await p.goto('file://' + R('renderer/dashboard.html')); await p.waitForTimeout(600);
  const ui = await p.evaluate(() => ({
    fade: [...new Set([...document.querySelectorAll('[data-fx]')].map(e => e.dataset.fx))].filter(x => ['fade', 'merge', 'wipe', 'cubezoom'].includes(x)),
    quick: [...document.querySelectorAll('[data-qfx]')].map(e => e.dataset.qfx),
  }));
  assert.deepStrictEqual(ui.fade.sort(), [...TBAR_FX].sort(), 'menu chuyển cảnh thiếu kiểu');
  assert.deepStrictEqual(ui.quick.sort(), [...QUICK_FX].sort(), 'menu Quick Play thiếu kiểu');

  errors.length = 0;
  await p.goto('file://' + R('renderer/kmix.html')); await p.waitForTimeout(600);
  const count = async tab => { await p.evaluate(t => document.getElementById(t).click(), tab); await p.waitForTimeout(400); return p.locator('#brwSrcList button[data-spec]').count(); };
  await p.evaluate(() => document.getElementById('bBrowser').click());
  const nGen = await count('brwTabGen'), nCol = await count('brwTabCol');
  await p.evaluate(() => document.getElementById('brwTabFx').click()); await p.waitForTimeout(400);
  const nVfx = await p.locator('#brw button.bi[data-fx]').count(), allVfx = await p.evaluate(() => window.sledVfx.list().length);
  await b.close();
  assert.strictEqual(nVfx, allVfx, 'Video FX: ' + nVfx + '/' + allVfx);
  assert.strictEqual(nGen, gens.length, 'Generators: ' + nGen + '/' + gens.length + ' ' + errors.join(' | '));
  assert.strictEqual(nCol, 6, 'Colors');

  const f = R('docs/ui-chuan/kiem-ke-hieu-ung.md'), old = fs.readFileSync(f, 'utf8').split('\n## SA.4c')[0]
    .replace(/\nChuyển cảnh khai báo cho T-bar:[\s\S]*$/, '\n').replace(/CHƯA kiểm kê: Video FX[^\n]*\n/, '');
  const md = '\n## SA.4c\n\n| Loại | Trong mã | Thấy trên giao diện | Mở từ đâu |\n|---|---|---|---|\n'
    + `| Chuyển cảnh (T-bar) | ${TBAR_FX.length} | ${ui.fade.length} | Menu nút FADE |\n`
    + `| Chuyển cảnh Quick Play | ${QUICK_FX.length} | ${ui.quick.length} | Menu Quick Play |\n`
    + `| Video FX (SMIX, đếm ô thật) | ${allVfx} | ${nVfx} | SMIX → Browser → Effects |\n`
    + `| Generators SMIX | ${gens.length} | ${nGen} | SMIX → Browser → Generators |\n`
    + `| Colors SMIX | 6 | ${nCol} | SMIX → Browser → Colors |\n`
    + '\nCamera và Files phụ thuộc máy người dùng nên không đếm. Đếm bằng bridge giả, chưa phải Electron thật.\n';
  fs.writeFileSync(f, old + md); console.log(md);
})().catch(e => { console.error(e.message); process.exit(1); });

// SA.4: đếm hiệu ứng trong mã và số ô giao diện thật sự dựng ra; ghi docs/ui-chuan/kiem-ke-hieu-ung.md
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const G = require('../renderer/fx-gen'), { Templates } = require('../main/templates');
const R = f => path.join(__dirname, '..', f);
for (const n of ['cuoi', 'letet', 'sankhau', 'anhsang', 'thiennhien', 'vuinhon', 'congnghe']) require('../renderer/fx-lot-' + n).register(G, require('../renderer/fx-particles'));
require('../renderer/fx-lot-vien').register(G, require('../renderer/fx-border'));
require('../renderer/fx-lot-man').register(G, require('../renderer/fx-screen'));
const partA = (async () => {
  const T = new Templates({ get: (k, d) => d, set: () => {} }), fx = G.visualList().concat(G.overlayList());
  const tabs = {}; for (const f of fx) (tabs[f.tab || 'LED Effect'] = tabs[f.tab || 'LED Effect'] || []).push(f);
  const b = await chromium.launch(), rows = [];
  const open = async page => {
    const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
    await p.exposeFunction('__m', (c, a) => c === 'fxovList' ? fx : c === 'tplList' ? T.list() : c === 'tplGet' ? T.get(a[0]) : c === 'tplResolve' ? T.resolveDraft(a[0]) : c === 'fontList' ? [] : null);
    await p.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: (c, a) => window.__m(c, a || []) }; });
    await p.goto('file://' + R('renderer/' + page)); return p;
  };
  const d = await open('dashboard.html'); await d.waitForTimeout(500);
  await d.evaluate(() => { document.getElementById('modeLbl').textContent = 'FULL'; }); await d.waitForTimeout(100);
  await d.evaluate(() => document.getElementById('ledFxBtn').click()); await d.waitForSelector('.ledfx-card');
  for (const [tab, list] of Object.entries(tabs)) {
    await d.evaluate(t => [...document.querySelectorAll('.ledfx button')].find(x => x.textContent === t).click(), tab);
    rows.push([tab, list.length, await d.locator('.ledfx-card').count(), 'Nút LED FX → tab «' + tab + '»']);
  }
  const e = await open('tpl-editor.html'); await e.waitForSelector('#litems .item');
  rows.push(['Template cưới', fs.readdirSync(R('renderer/templates')).filter(n => n.endsWith('.json') && n !== 'index.json').length, await e.locator('#litems .item[data-builtin="1"]').count(), 'Nút Template']);
  await b.close();
  const md = '# Kiểm kê hiệu ứng (SA.4)\n\nSinh bằng `node scripts/fx-inventory.js` (Chromium, bridge giả, chưa phải Electron thật).\n\n| Loại | Trong mã | Thấy trên giao diện | Mở từ đâu |\n|---|---|---|---|\n'
    + rows.map(r => '| ' + r.join(' | ') + ' |').join('\n') + '\n\nCHƯA kiểm kê: Video FX, hiệu ứng cổ vũ, chuyển cảnh, hiệu ứng/nguồn trong SMIX.\n';
  fs.mkdirSync(R('docs/ui-chuan'), { recursive: true }); fs.writeFileSync(R('docs/ui-chuan/kiem-ke-hieu-ung.md'), md); console.log(md);
})().catch(e => { console.error(e.message); process.exit(1); });

// SA.4b: Video FX (SMIX), cổ vũ, chuyển cảnh
partA.then(async () => {
  const b = await chromium.launch(), out = [];
  const p = await b.newPage();
  await p.addInitScript(() => { window.ytp = { on: () => () => {}, send() {}, call: async () => null }; });
  await p.goto('file://' + R('renderer/kmix.html')); await p.waitForTimeout(600);
  const v = await p.evaluate(() => { const V = window.sledVfx, P = window.sledVfxPanel; return [V.list().length, P.catalog(V, '').reduce((n, g) => n + (g.items || g.list || []).length, 0)]; });
  out.push(['Video FX (SMIX)', v[0], v[1], 'SMIX → Thư viện → Hiệu ứng (đếm theo danh mục, chưa đếm ô DOM)']);
  await p.goto('file://' + R('renderer/dashboard.html')); await p.waitForTimeout(600);
  const c = await p.evaluate(() => [window.REACTIONS.length, document.querySelectorAll('#fxGrid .fxb').length, [...document.querySelectorAll('[data-mode]')].length]);
  out.push(['Hiệu ứng cổ vũ', c[0], c[1], 'Nút HIỆU ỨNG (cổ vũ)']);
  await b.close();
  const { TBAR_FX } = require('../main/store');
  const md = '\n## SA.4b\n\n| Loại | Trong mã | Thấy trên giao diện | Mở từ đâu |\n|---|---|---|---|\n' + out.map(r => '| ' + r.join(' | ') + ' |').join('\n')
    + '\n\nChuyển cảnh khai báo cho T-bar: ' + TBAR_FX.join(', ') + ' (chưa đối chiếu với giao diện).\nNguồn/Generators trong SMIX: dùng lại danh sách `fxList` + màu/camera/file, chưa đối chiếu.\n';
  fs.appendFileSync(R('docs/ui-chuan/kiem-ke-hieu-ung.md'), md); console.log(md);
}).catch(e => { console.error(e.message); process.exit(1); });

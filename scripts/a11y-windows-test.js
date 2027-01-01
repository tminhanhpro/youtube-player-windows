'use strict';
// S11.2b — app Electron thật: cửa sổ phụ và khung SMIX không có nút/ô đang thấy nào thiếu tên. Soi mọi tab của cửa sổ phụ: tên, vòng focus (8 lần Tab), tương phản chữ nút trên nền đặc.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { _electron } = require('playwright');
const root = path.join(__dirname, '..');
const audit = () => [...document.querySelectorAll('button,input,select,textarea,[role=button],[role=tab]')].filter(e => e.type !== 'hidden' && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'
  && !((e.tagName === 'SELECT' ? '' : e.textContent.trim()) || e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.title || (e.labels && [...e.labels].some(l => l.textContent.trim())) || e.placeholder || (e.type === 'button' && e.value))).map(e => e.outerHTML.slice(0, 130));
// tab, vòng focus, tương phản (chỉ đo chữ nút trên nền đặc)
const thap = [], vong = [];
const deep = async (name, p) => {
  const names = [], low = [], noRing = [];
  const n = await p.locator('[role=tab]:visible').count();
  for (let i = -1; i < n; i++) {
    if (i >= 0) { try { await p.locator('[role=tab]:visible').nth(i).click({ timeout: 2000 }); await p.waitForTimeout(500); } catch (e) { continue; } }
    names.push(...await p.evaluate(audit));
    low.push(...await p.evaluate(() => { const rgb = c => (c.match(/[\d.]+/g) || []).map(Number), l = c => { const [r, g, b] = c.slice(0, 3).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
      return [...document.querySelectorAll('button')].filter(e => e.getClientRects().length && !e.disabled && e.textContent.trim()).map(e => { const cs = getComputedStyle(e), bg = rgb(cs.backgroundColor), fg = rgb(cs.color);
        if (cs.backgroundImage !== 'none' || bg.length < 3 || (bg.length > 3 && bg[3] < 1) || (fg.length > 3 && fg[3] < 1) || Number(cs.opacity) < 1) return null;
        const a = l(fg), b = l(bg), r = (Math.max(a, b) + .05) / (Math.min(a, b) + .05); return r < 4.5 ? (e.id || e.className) + ' «' + e.textContent.trim().slice(0, 18) + '» ' + r.toFixed(2) + ' nền ' + cs.backgroundColor : null; }).filter(Boolean); }));
  }
  for (let i = 0; i < 8; i++) { await p.keyboard.press('Tab'); const x = await p.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const cs = getComputedStyle(e); return (cs.outlineStyle === 'none' || cs.outlineWidth === '0px') && cs.boxShadow === 'none' ? (e.id || e.className || e.tagName) : null; }); if (x) noRing.push(x); }
  thap.push(...new Set(low)); vong.push(...noRing);
  console.log(name, 'tab', n, '| thiếu tên', new Set(names).size, '| không vòng focus', [...new Set(noRing)].join(','), '| tương phản thấp', JSON.stringify([...new Set(low)].slice(0, 8)), new Set(low).size);
};
(async () => {
  const app = await _electron.launch({ executablePath: require(path.join(root, 'node_modules/electron')), args: [root, '--no-sandbox', '--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'sled-'))] });
  try {
    const w = await app.firstWindow(); await w.waitForSelector('#ledFxBtn', { state: 'visible', timeout: 30000 });
    await w.waitForTimeout(1500); await w.evaluate(() => document.getElementById('obRoot')?.remove());
    const bad = [];
    const check = async (name, target) => { const r = await target.evaluate(audit); console.log(name, 'thiếu tên:', r.length); bad.push(...r.map(x => name + ' ' + x)); };
    const windows = async list => {
      for (const m of list) {
        const [p] = await Promise.all([app.waitForEvent('window', { timeout: 15000 }), w.evaluate(n => window.ytp.call(n, []), m)]);
        await p.waitForLoadState(); await p.waitForTimeout(2000); await check(m, p); await deep(m, p); await p.close();
      }
    };
    await windows(['tplEditorOpen', 'ledMapOpen', 'settingsOpen', 'mlOpen', 'licenseOpen']);
    await w.evaluate(() => window.ytp.call('setMode', ['SMIX'])); await w.waitForTimeout(3000);
    await check('SMIX (cửa sổ chính)', w);
    for (const f of w.frames().slice(1)) await check('SMIX (khung nhúng)', f);
    await windows(['kmixOpen', 'layerMapOpen']);
    assert.deepStrictEqual(bad, [], 'có nút/ô thiếu tên'); assert.deepStrictEqual(vong, [], 'Tab không có vòng focus'); assert.deepStrictEqual(thap, [], 'chữ nút tương phản < 4.5');
    console.log('a11y-windows-test: đạt');
  } finally { await app.close(); }
})().catch(e => { console.error(String(e.message || e).slice(0, 1500)); process.exit(1); });

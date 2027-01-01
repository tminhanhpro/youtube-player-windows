'use strict';
// GĐ15.7 — Tai nghe nghe trước: (A) mixer role preview chỉ có tiếng khi bật nghe trước, program bỏ qua; (B) dashboard: bật/tắt, chọn tai nghe,
// chặn khi chưa chọn hoặc trùng loa ra, setAudioSink trùng thì main tắt, thiết bị mất -> báo.
require('./_them-menu');
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const S = require('../renderer/sinks');

(async () => {
  const browser = await chromium.launch(), errors = [];
  // ---------- A ----------
  {
    const page = await browser.newPage(); page.on('pageerror', e => errors.push(String(e)));
    await page.setContent('<!doctype html><body><div id="pv" style="width:200px;height:112px"></div><div id="pg" style="width:200px;height:112px"></div></body>');
    await page.evaluate(() => { window.__s = []; HTMLMediaElement.prototype.setSinkId = function (id) { window.__s.push(id); return Promise.resolve(); }; });
    await page.addScriptTag({ path: path.join(__dirname, '..', 'renderer', 'mixer.js') });
    await page.evaluate(async () => {
      window.__webm = await new Promise(res => { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 36; const x = cv.getContext('2d'); const rec = new MediaRecorder(cv.captureStream(15), { mimeType: 'video/webm' }), parts = []; rec.ondataavailable = e => parts.push(e.data); rec.onstop = () => res(URL.createObjectURL(new Blob(parts, { type: 'video/webm' }))); rec.start(); let n = 0; const t = setInterval(() => { x.fillStyle = 'hsl(' + (n * 30) + ',90%,50%)'; x.fillRect(0, 0, 64, 36); if (++n > 12) { clearInterval(t); rec.stop(); } }, 60); });
      window.pv = createMixer(document.getElementById('pv'), { role: 'preview' }); window.pg = createMixer(document.getElementById('pg'), { role: 'program' });
      const clip = { id: 'c', name: 'c', kind: 'video', path: 'x', loop: true, audio: true, url: window.__webm };
      window.pv.apply({ type: 'preview', clip }); window.pv.apply({ type: 'take', clip, trans: { type: 'cut', ms: 0 } }); window.pg.apply({ type: 'take', clip, trans: { type: 'cut', ms: 0 } });
    });
    await page.waitForTimeout(200);
    const muted = sel => page.evaluate(s => { const v = document.querySelector(s + ' video'); return v ? v.muted : null; }, sel);
    assert.equal(await muted('#pv'), true, 'mặc định Preview câm (như cũ)');
    assert.equal(await page.evaluate(() => window.pv.monitor()), false);
    await page.evaluate(() => window.pv.setMonitor(true)); assert.equal(await muted('#pv'), false, 'bật nghe trước: clip có tiếng'); assert.equal(await page.evaluate(() => window.pv.monitor()), true);
    await page.evaluate(() => window.pv.setMonitor(false)); assert.equal(await muted('#pv'), true, 'tắt: câm lại');
    const pgBefore = await muted('#pg'); await page.evaluate(() => window.pg.setMonitor(true));
    assert.equal(await muted('#pg'), pgBefore, 'program bỏ qua setMonitor'); assert.equal(await page.evaluate(() => window.pg.monitor()), false);
    // clip không có tiếng (audio:false) vẫn câm dù bật
    await page.evaluate(() => { window.pv.setMonitor(true); window.pv.apply({ type: 'preview', clip: { id: 'd', name: 'd', kind: 'video', path: 'x', loop: true, audio: false, url: window.__webm } }); });
    await page.waitForTimeout(200); assert.equal(await muted('#pv'), true, 'clip audio:false vẫn câm');
    console.log('15.7 mixer preview monitor (Chromium): đạt'); await page.close();
  }
  // ---------- B ----------
  {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }); page.on('pageerror', e => errors.push(String(e)));
    await page.exposeFunction('__block', (p, a, g) => S.previewBlock(p, a, g));
    await page.addInitScript(() => {
      const handlers = {}; window.__calls = []; window.__mode = 'FULL'; window.__sink = 'default'; window.__pv = { on: false, sink: 'default' };
      window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
      window.__devs = [{ kind: 'audiooutput', deviceId: 'default', label: 'Default' }, { kind: 'audiooutput', deviceId: 'spk', label: 'Speakers' }, { kind: 'audiooutput', deviceId: 'hp', label: 'Headphones' }];
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { enumerateDevices: async () => window.__devs, addEventListener() {} } });
      HTMLMediaElement.prototype.setSinkId = function () { return Promise.resolve(); };
      window.ytp = { on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: (ch, d) => window.__calls.push(['send:' + ch, [d]]),
        call: async (m, a) => {
          window.__calls.push([m, a]);
          if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (m === 'getMode') return window.__mode; if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] }; if (m === 'sfxList' || m === 'dlIds') return [];
          if (m === 'getAudioSink') return window.__sink; if (m === 'setAudioSink') { window.__sink = a[0]; return a[0]; }
          if (m === 'getPreviewMonitor') return window.__pv;
          if (m === 'setPreviewMonitor') {   // bản giả của main: cùng luật previewBlock
            const o = a[0] || {}; if (o.sink !== undefined) window.__pv.sink = o.sink;
            let on = o.on === undefined ? window.__pv.on : o.on === true, block = null;
            if (on) { block = await window.__block(window.__pv.sink, window.__sink, o.programId || ''); if (block) on = false; }
            window.__pv.on = on; return { ...window.__pv, block };
          }
          if (m === 'getSettings') return { backend: 'AUTO', maxHeight: 720, seedAutoplay: true, gridCols: 3, fullscreenSec: 5, qrHidden: false, tickerMode: 'ALWAYS', tvOutput: 'AUTO', tvActive: false, duckLevel: 20, fadeInSec: 2, fadeOutSec: 4, sfxDuck: false, dlDir: '', dlMode: 'video', theme: 'dark', masterLock: false, audioSink: window.__sink };
          return null;
        } };
    });
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(700);
    const calls = m => page.evaluate(n => window.__calls.filter(c => c[0] === n).map(c => c[1]), m);
    const labels = () => page.evaluate(() => [...document.querySelectorAll('#modal .dlist button')].map(b => b.textContent));
    const modalText = () => page.evaluate(() => document.getElementById('modal').innerText);
    const click = t => page.click('#modal .dlist button:has-text("' + t + '")');
    const w = () => page.waitForTimeout(300);
    const monitor = () => page.evaluate(() => document.querySelector('#ledPrev') && true);
    await page.click('#gear'); await w(); await click('Loa ra'); await w();
    let L = await labels();
    assert.ok(L.includes('Tai nghe nghe trước (Preview): TẮT') && L.includes('Thiết bị tai nghe: chưa chọn'), L.join(' | '));
    // bật khi chưa chọn tai nghe -> chặn NO_DEVICE
    await click('Tai nghe nghe trước'); await w();
    assert.ok((await modalText()).includes('Chưa chọn tai nghe'), 'chặn khi chưa chọn tai nghe'); assert.equal((await page.evaluate(() => window.__pv.on)), false);
    await click('Chọn tai nghe'); await w();
    L = await labels(); assert.deepEqual(L.slice(0, 2), ['Speakers', 'Headphones']);
    await click('Headphones'); await w();   // chọn xong về hộp Loa ra
    assert.equal((await page.evaluate(() => window.__pv.sink)), 'hp'); L = await labels(); assert.ok(L.includes('Thiết bị tai nghe: Headphones'), L.join(' | '));
    await click('Tai nghe nghe trước'); await w();
    assert.equal(await page.evaluate(() => window.__pv.on), true, 'bật được khi khác loa ra'); L = await labels(); assert.ok(L.includes('Tai nghe nghe trước (Preview): BẬT'));
    assert.equal(await page.evaluate(() => window.ytp && true), true);
    // trùng loa ra: chọn loa ra = tai nghe thì (main) tắt; ở đây kiểm đường chọn tai nghe trùng loa ra khi đang tắt rồi bật
    await click('Tai nghe nghe trước'); await w();   // tắt
    assert.equal(await page.evaluate(() => window.__pv.on), false);
    await page.evaluate(() => { window.__sink = 'hp'; });   // loa ra chọn tay = hp (như setAudioSink)
    await click('Tai nghe nghe trước'); await w();
    assert.ok((await modalText()).includes('trùng loa ra'), 'trùng loa ra: chặn và báo rõ'); assert.equal(await page.evaluate(() => window.__pv.on), false);
    await page.keyboard.press('Escape'); await page.waitForTimeout(100);
    // main báo 'preview-monitor' bật -> mixer Preview ở dashboard hết câm khi có clip có tiếng
    await page.evaluate(() => window.__emit('preview-monitor', { on: true, sink: 'hp' })); await page.waitForTimeout(150);
    // main báo thiết bị mất/blocked -> toast
    await page.evaluate(() => window.__emit('preview-sink-lost', 'hp')); await page.waitForTimeout(100);
    assert.ok((await page.evaluate(() => document.getElementById('toast').textContent)).includes('Tai nghe nghe trước đã bị rút'));
    await page.evaluate(() => window.__emit('preview-sink-blocked')); await page.waitForTimeout(100);
    assert.ok((await page.evaluate(() => document.getElementById('toast').textContent)).includes('Loa ra đổi sang đúng tai nghe'));
    // áp tai nghe không thấy thiết bị -> báo main
    await page.evaluate(() => { window.__calls.length = 0; window.__emit('preview-monitor', { on: true, sink: 'gone' }); }); await w();
    assert.deepEqual((await calls('send:preview-sink-missing')).pop(), [{ id: 'gone' }]);
    console.log('15.7 dashboard nghe trước (Chromium): đạt'); await page.close();
  }
  await browser.close();
  assert.deepEqual(errors, [], errors.join('; '));
})().catch(e => { console.error(e); process.exit(1); });

'use strict';
// S8.5 — hộp Tự chạy / Ghi / Replay / Phát trực tiếp (.dlg.ardlg) theo kiểu chuẩn ở FULL/SMIX; KARAOKE không đụng. Chỉ kiểm CSS.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1366, height: 768 } });
  await p.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: async () => null }; });
  await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await p.waitForTimeout(500);
  const set = mode => p.evaluate(mode => {
    document.body.classList.remove('m-full', 'm-karaoke', 'm-kmix'); document.body.classList.add(mode);
    const m = document.getElementById('modal'); m.hidden = false;
    m.innerHTML = '<div class="dlg ardlg"><div class="arhead"><h2>Ghi hình</h2><span class="arstate" data-kind="run">Đang ghi</span></div><div class="arlist"><div class="arrow"><span class="arname"><b>A</b></span><button class="sbtn" id="up">▲</button></div></div>'
      + '<div class="artool rcrow"><label><input type="checkbox" id="ck"> MP4</label><span class="rcdir">/tmp</span></div><div class="dbtns"><button class="dbtn" aria-pressed="true" id="stop">DỪNG</button></div></div>';
  }, mode);
  const css = (sel, prop) => p.evaluate(([s, k]) => getComputedStyle(document.querySelector(s))[k], [sel, prop]);
  await set('m-full');
  // S8.5a
  assert.equal(await css('.arstate', 'borderTopLeftRadius'), '999px');
  assert.equal(await css('.arlist', 'borderTopLeftRadius'), '10px');
  assert.equal(await css('.rcdir', 'borderTopLeftRadius'), '10px');
  await set('m-karaoke'); assert.notEqual(await css('.arlist', 'borderTopLeftRadius'), '10px', 'KARAOKE không đổi');
  // S8.5b
  await set('m-full');
  assert.equal(await css('#up', 'width'), '34px');
  assert.equal(await css('#stop', 'backgroundColor'), 'rgb(255, 59, 78)');
  // S8.5c
  assert.equal(await css('#ck', 'width'), '18px');
  //@@MORE
  await b.close(); console.log('autorec-std-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });

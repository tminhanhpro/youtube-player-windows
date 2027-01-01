'use strict';
// S8.6 — Chat + Long View dùng kiểu chuẩn ở FULL/SMIX, KARAOKE giữ nguyên (main giả).
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1366, height: 768 } });
  await p.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: async () => null }; });
  await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html'));
  await p.waitForTimeout(600);
  const look = cls => p.evaluate(c => {
    document.body.classList.remove('m-full', 'm-kmix', 'm-karaoke'); document.body.classList.add(c);
    let s = document.getElementById('t86');
    if (!s) { s = document.createElement('div'); s.id = 't86'; s.innerHTML = '<section class="chatbox"><button class="chatsend">Gửi</button></section>'; document.body.appendChild(s); }
    const lv = document.getElementById('lvPop'); lv.hidden = false;
    return { send: getComputedStyle(s.querySelector('.chatsend')).backgroundColor, lv: getComputedStyle(lv).borderTopLeftRadius };
  }, cls);
  for (const m of ['m-full', 'm-kmix']) assert.deepStrictEqual(await look(m), { send: 'rgb(255, 138, 31)', lv: '10px' });
  const k = await look('m-karaoke');
  assert.notStrictEqual(k.send, 'rgb(255, 138, 31)'); assert.notStrictEqual(k.lv, '10px');
  await b.close(); console.log('chat-lv-std-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });

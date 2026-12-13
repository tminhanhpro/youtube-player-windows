'use strict';
// U19.2d (Chromium thật, máy chủ giả) — điện thoại gửi/nhận chat, không chèn HTML, KARAOKE ẩn.
const fs = require('fs'), path = require('path'), assert = require('assert'), { chromium } = require('playwright');
const web = path.join(__dirname, '..', 'web');
(async () => {
  const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 390, height: 800 } });
  const msgs = [{ seq: 1, from: 'host', name: 'Máy chủ', text: '<img src=x>' }]; let mode = 'FULL';
  await page.route('http://sled.test/**', async route => {
    const u = new URL(route.request().url()), p = u.pathname, json = o => route.fulfill({ contentType: 'application/json', body: JSON.stringify(o) });
    if (p === '/api/chat') {
      if (route.request().method() === 'POST') { msgs.push({ seq: msgs.length + 1, from: 'phone', name: 'ĐT', text: route.request().postDataJSON().text }); return json({ ok: true }); }
      return json({ msgs: msgs.filter(m => m.seq > Number(u.searchParams.get('since'))) });
    }
    if (p === '/api/state') return json({ state: { state: 'IDLE', queue: [], searchFilters: [] }, mode, chatSeq: msgs.length });
    if (p.startsWith('/api/')) return json({});
    const f = path.join(web, p === '/' ? 'index.html' : p.replace('/static/', ''));
    if (!fs.existsSync(f)) return route.fulfill({ status: 404 });
    return route.fulfill({ path: f });
  });
  await page.goto('http://sled.test/');
  await page.waitForFunction(() => document.getElementById('chatfab').textContent.includes('1'));
  await page.click('#chatfab');
  assert.equal(await page.locator('#chatbox img').count(), 0);
  await page.fill('#chatbox input', 'xin chào'); await page.press('#chatbox input', 'Enter');
  await page.waitForFunction(() => document.querySelector('.chatlist').textContent.includes('xin chào'));
  await page.screenshot({ path: '/tmp/chat.png' });
  await page.click('#chatbox .plain'); mode = 'KARAOKE';
  await page.waitForSelector('#chatfab', { state: 'hidden' });
  await browser.close(); console.log('chat-phone-ui-test: OK');
})().catch(e => { console.error(e.message); process.exit(1); });

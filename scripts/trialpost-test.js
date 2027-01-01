'use strict';
// U21.1c: gửi đăng ký qua chuyển hướng 302, và bộ nhận Code.gs (Google giả).
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm'), { EventEmitter } = require('events');
const { post } = require('../main/trialpost');
const fake = replies => {
  const log = [];
  return { log, request(u, o, cb) {
    log.push([o.method, String(u)]); const r = replies.shift(), req = new EventEmitter();
    req.end = () => { const res = new EventEmitter(); res.statusCode = r.code; res.headers = r.headers || {}; cb(res); if (r.text) res.emit('data', r.text); res.emit('end'); };
    return req;
  } };
};
const moved = { code: 302, headers: { location: 'https://b.example/echo' } };
(async () => {
  let f = fake([{ code: 204 }]); assert.equal(await post('https://a.example/x', '{}', f.request), 204);
  f = fake([moved, { code: 200, text: '{"ok":true}' }]);
  assert.equal(await post('https://a.example/x', '{}', f.request), 200);
  assert.deepEqual(f.log.map(x => x[0]), ['POST', 'GET']);
  for (const text of ['{"ok":false}', '<html>lỗi</html>']) { f = fake([moved, { code: 200, text }]); assert.equal(await post('https://a.example/x', '{}', f.request), 500); }
  await assert.rejects(post('http://a.example/x', '{}', fake([]).request));

  const rows = [];
  const sheet = { getLastRow: () => rows.length, appendRow: r => rows.push(r), getRange: () => ({ getDisplayValues: () => rows.map(r => [r[3]]) }) };
  const box = { LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheets: () => [sheet] }) },
    ContentService: { MimeType: { JSON: 'j' }, createTextOutput: t => ({ setMimeType: () => t }) } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'tools', 'trial-receiver', 'Code.gs'), 'utf8'), box);
  const send = d => JSON.parse(box.doPost({ postData: { contents: JSON.stringify(d) } })).ok;
  const d = { name: '=HYPERLINK("x")', phone: '0901234567', machine: 'AAAA-BBBB' };
  assert.equal(send(d), true); assert.equal(send(d), true);
  assert.equal(rows.length, 2, 'tiêu đề + một dòng, gửi lại không thêm');
  assert.equal(rows[1][1][0], "'"); assert.equal(rows[1][2], "'0901234567");
  assert.equal(send({ name: '', phone: '1', machine: 'x' }), false);
  console.log('trialpost-test: đạt');
})().catch(e => { console.error(e); process.exit(1); });

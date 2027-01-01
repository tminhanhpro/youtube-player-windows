'use strict';
// S7.2c (node): lớp ẩn chỉ lưu khi bật; trình vẽ bỏ hiện lớp ẩn.
const assert = require('assert'), T = require('../main/templates');
const run = v => JSON.stringify(T.sanitizeTemplate({ id: 't1', name: 'x', scenes: [{ layers: [{ type: 'text', text: 'a', hidden: v }] }] }));
assert.ok(run(true).includes('"hidden":true'));
for (const v of [false, 'yes', undefined]) assert.ok(!run(v).includes('"hidden"'));
assert.ok(require('fs').readFileSync(require('path').join(__dirname, '..', 'renderer', 'tpl.js'), 'utf8').includes("l.hidden === true) el.style.display = 'none'"));
console.log('tpl-hidden-test OK');

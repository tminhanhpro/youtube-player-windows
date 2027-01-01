'use strict';
// K21 — bộ đếm và nhãn PRO.
const assert = require('assert'), fs = require('fs'), path = require('path');
const { counts } = require('../renderer/licbadge.js');
assert.strictEqual(counts({ queue: 5, queueMax: 7, cheerLeft: 12 }, false), 'hàng chờ 5/7 · cổ vũ còn 12');
assert.strictEqual(counts({ queue: [1, 2], queueMax: 7, cheerLeft: 40 }, true), '', 'KARAOKE còn xa giới hạn thì ẩn');
assert.strictEqual(counts({ queue: 5, queueMax: 7, cheerLeft: 40 }, true), 'hàng chờ 5/7');
assert.strictEqual(counts({ queue: 0, queueMax: 7, cheerLeft: 10 }, true), 'cổ vũ còn 10');
assert.strictEqual(counts({ queue: 3, queueMax: null, cheerLeft: null }, false), '', 'Pro không có bộ đếm');
const admin = o => require('../main/remoteadmin').createAdmin({ layers: () => [], eff: () => ({}), maps: () => [], live: () => false, ...o }).state();
assert.strictEqual(admin({ free: () => true }).free, true); assert(!('free' in admin({})));
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
for (const k of ['tabQueueText', 'q_count', 'isKaraokeUi']) assert(read('web/app.js').includes(k), k);
assert(read('web/admin.js').includes("' · PRO'"));
const badge = read('renderer/licbadge.js'); for (const id of ['ledSysMap', 'ledSysAuto', 'ledSysReplay', 'projSave', 'ledTplEdit']) assert(badge.includes("'" + id + "'"), id);
console.log('license-badge-test OK');

'use strict';
// S4.1 (node) — dự án .ytp.json cũ (tab 12 ô) mở ở bản 16 ô: clip giữ nguyên chỗ, 4 ô cuối trống; lưu lại rồi mở vẫn thế (R2, R21).
const assert = require('assert');
const P = require('../main/project');
const { Clips, SLOTS } = require('../main/clips');
const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const A = mem(), clips = new Clips(A), tab = clips.list().tabs[0].id;
clips.clipSet(tab, 0, { type: 'fx', fxId: 'wave' });
clips.clipSet(tab, 11, { type: 'fx', fxId: 'hearts' });
const old = JSON.parse(P.serialize(A, { name: 'Cũ' }));
for (const t of old.clips.tabs) t.slots = t.slots.slice(0, 12);
assert.ok(old.clips.tabs.every(t => t.slots.length === 12));
const open = text => { const r = P.parse(text); assert.strictEqual(r.ok, true); assert.strictEqual(r.droppedTotal, 0); const s = mem(); P.apply(s, r.project); return s; };
const check = s => {
  const slots = new Clips(s).list().tabs[0].slots;
  assert.strictEqual(SLOTS, 16); assert.strictEqual(slots.length, 16);
  assert.strictEqual(slots[0].fxId, 'wave'); assert.strictEqual(slots[11].fxId, 'hearts');
  assert.deepStrictEqual(slots.slice(12), [null, null, null, null]);
};
const B = open(JSON.stringify(old)); check(B); check(open(P.serialize(B, { name: 'Cũ' })));
console.log('project-12slots-test OK');

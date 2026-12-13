'use strict';
const assert = require('assert');
const { createMultiWin } = require('../main/multiwin');
let displays = [{ id: 2, bounds: { x: 0 } }], made = [];
const m = createMultiWin({ outputs: () => [{ id: 'B', displayId: 2 }], displays: () => displays, busy: () => 1,
  create: () => { const w = { dead: false, sets: 0, setBounds() { this.sets++; }, destroy() { this.dead = true; }, on(_e, f) { this.close = f; } }; made.push(w); return w; } });
m.sync(); assert.strictEqual(made.length, 0);
assert.strictEqual(m.setWanted('B', true), true);
displays = [{ id: 2, bounds: { x: 9 } }]; m.sync(); assert.strictEqual(made[0].sets, 1);
displays = []; m.sync(); assert(made[0].dead && !m.isOpen('B'));
displays = [{ id: 2, bounds: {} }]; m.sync(); assert.strictEqual(made.length, 2);   // cắm lại thì mở lại
made[1].close(); m.sync(); assert.strictEqual(made.length, 2);                    // người dùng đóng thì không tự mở
m.closeAll();
console.log('multiwin-test: OK');

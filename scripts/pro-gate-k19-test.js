'use strict';
// K19 — cổng Pro: Tự chạy, Phát lại, soạn mẫu, lưu/mở dự án.
const assert = require('assert'), fs = require('fs'), path = require('path');
const G = require('../main/licensegate'), { createFlow } = require('../main/projectflow');
for (const m of ['autoRunStart', 'replayPlay', 'tplEditorOpen', 'tplUserSave', 'tplKhoSave', 'tplExportPng', 'tplImgPick', 'projectSave', 'projectOpen', 'projectNew']) assert(G.isPro(m, []), m);
for (const m of ['autoRunStop', 'autoRunNext', 'getAutoRun', 'setAutoRun', 'replayStop', 'getReplay', 'tplUserRemove', 'tplKhoUse', 'tplKhoRemove', 'tplEventSet', 'projectState', 'projectUndo', 'projectCancel']) assert(!G.isPro(m, []), 'Free vẫn dùng được: ' + m);
assert(require('../renderer/autorunui.js').startFailText('LICENSE').includes('Pro'));
assert(require('../renderer/autoswitch.js').failText('LICENSE').includes('Pro'));
assert(require('../renderer/replayui.js').failText('license').includes('Pro'));
assert(require('../renderer/tpl-kho.js').saveMsg({ ok: false, reason: 'LICENSE', message: G.WHY }) === G.WHY);
const main = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
assert(main.includes('locked: () => licState().locked === true') && main.includes('askLocked:'));

(async () => {
  let locked = true, dirty = true, answer = false; const calls = [], asked = [];
  const io = new Proxy({}, { get: (_, k) => async () => { calls.push(k); return { ok: true, name: 'A' }; } });
  const flow = createFlow({
    tracker: { state: () => ({ name: 'A', dirty }), isDirty: () => dirty, name: () => 'A', markSaved() {}, markOpened() {}, markNew() {}, undoLoad() {} },
    io, locked: () => locked, askLocked: async q => { asked.push(q.kind); return answer; },
    askUnsaved: async () => 'yes'
  });
  for (const f of ['save', 'open', 'newProject']) assert.strictEqual((await flow[f]()).reason, 'LICENSE', f);
  assert.deepStrictEqual(calls, [], 'Free không chạm file'); assert.deepStrictEqual(asked, []);
  assert.strictEqual((await flow.confirmLeave('quit')).reason, 'CANCEL', 'chọn Ở lại');
  answer = true; assert((await flow.confirmLeave('quit')).ok, 'chọn Thoát');
  assert.deepStrictEqual(asked, ['quit', 'quit']); assert.deepStrictEqual(calls, [], 'không lưu lén');
  dirty = false; assert((await flow.confirmLeave('quit')).ok); assert.strictEqual(asked.length, 2, 'sạch thì không hỏi');
  assert((await flow.undo()).ok, 'hoàn tác vẫn được');
  locked = false; dirty = true; calls.length = 0;
  assert((await flow.confirmLeave('quit')).ok); assert.deepStrictEqual(calls, ['save'], 'Pro: hộp Lưu như cũ');
  console.log('pro-gate-k19-test OK');
})().catch(e => { console.error(e); process.exit(1); });

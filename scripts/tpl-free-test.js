'use strict';
// K15 — bản Free: chỉ 10 mẫu có sẵn cố định được lên LED / màn chờ; mọi đường ở main đều phải hỏi.
const assert = require('assert'), fs = require('fs'), path = require('path');
const G = require('../main/licensegate');
const { loadBuiltin } = require('../main/templates');
const { createService } = require('../main/standbykho');
const { runCard } = require('../main/deckrun');
const ids = loadBuiltin(path.join(__dirname, '..', 'renderer', 'templates')).list.map(t => t.id);
assert.strictEqual(G.FREE_TEMPLATES.length, G.LIMITS.freeTemplates);
assert(G.FREE_TEMPLATES.every(id => ids.includes(id)), 'mẫu Free phải có thật');
assert(G.templateAllowed({ locked: true }, G.FREE_TEMPLATES[0]) && !G.templateAllowed({ locked: true }, ids.find(i => !G.FREE_TEMPLATES.includes(i))));
assert(!G.templateAllowed({ locked: true }, 'u_abc') && G.templateAllowed({ locked: false }, 'u_abc'));
// Kho màn chờ: mục Pro không đặt được, vẫn còn trong kho
let set = 0;
const svc = createService({ kho: { get: id => ({ id, name: 'n', tpl: { id: 'u_x' } }) }, setStandby: () => set++, refuse: () => ({ ok: false, reason: 'FREE' }) });
assert.strictEqual(svc.use('a').reason, 'FREE'); assert.strictEqual(set, 0);
// Lá bài
for (const card of [{ id: 'c', type: 'tpl', tplId: 'u_x', label: 'x' }, { id: 'c', type: 'clip', clipId: 'k', label: 'x' }]) {
  const r = runCard({ cards: [card] }, 'c', { tpl: () => 'free', clip: () => 'free' });
  assert.deepStrictEqual([r.ok, r.reason, r.msg], [false, 'FREE_TPL', G.freeMsg('freeTemplates')]);
}
// main.js: mọi chỗ dựng mẫu cho LED / màn chờ đều kiểm
const main = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8').split('\n');
assert(main.some(l => l.includes('createStager({ guard:')), 'Preview / LED / màn chờ từ trình soạn');
assert(main.some(l => /tplAllowed\(c\.tplId\)/.test(l)), 'Tự chạy'); assert(main.some(l => /^function tplLedClip.*tplAllowed/.test(l)), 'clip mẫu trong lưới');
// Trình đưa mẫu lên từ chối trước khi đụng Bàn LED
const { createStager } = require('../main/tplstage');
const st = createStager({ guard: () => ({ ok: false, reason: 'FREE' }), resolve: () => { throw new Error('không được dựng'); }, mixer: {}, getMode: () => 'FULL' });
for (const fn of ['toPreview', 'toLed', 'setStandby']) assert.strictEqual(st[fn]({ id: 'u_x' }).reason, 'FREE', fn);
assert(main.some(l => l.includes('refuse: tpl =>')));
assert(/function playTpl[\s\S]{0,200}tplAllowed/.test(main.join('\n')));
console.log('tpl-free-test OK');

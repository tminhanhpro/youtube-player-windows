'use strict';
// K14 — bản Free: 1 kịch bản; chặn tạo, nhân bản, tạo từ mẫu, lưu từ hàng đợi. Kịch bản đã có vẫn giữ và sửa được.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { Store } = require('../main/store');
const { Decks } = require('../main/decks');
const G = require('../main/licensegate');
const decks = new Decks(new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'decklim-'))), {});
let free = true; decks.limit = () => G.limit({ locked: free }, 'scripts');
const queue = [{ videoId: 'abcdefghijk', title: 't' }];
const first = decks.create('Một', '').deck; assert(first);
for (const r of [decks.create('Hai'), decks.createFromTemplate('wedding'), decks.duplicate(first.id), decks.createFromQueue('q', queue)]) {
  assert.deepStrictEqual([r.deck, r.reason, r.message], [null, 'FREE', G.freeMsg('scripts')]);
}
assert(decks.addCard(first.id, { type: 'empty', label: 'x' }).card, 'vẫn sửa được');
free = false; assert(decks.duplicate(first.id).deck); assert(decks.createFromTemplate('wedding').deck);
free = true; assert.strictEqual(decks.list().length, 3, 'dữ liệu vượt giới hạn vẫn giữ');
for (const d of decks.list()) decks.removeDeck(d.id);
assert(decks.createFromTemplate('wedding').deck);
assert(/decks\.limit = \(\) => freeLimit\('scripts'\)/.test(fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8')));
console.log('deck-limit-test OK');
process.exit(0);

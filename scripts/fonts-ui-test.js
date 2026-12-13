'use strict';
// Kiểm phần thuần của ô chọn font (chưa mở cửa sổ thật).
const assert = require('assert');
const F = require('../renderer/tpl-font');
const T = require('../main/templates');
assert.deepStrictEqual(F.BUILTIN.map(f => f.id).sort(), [...T.FONTS].sort());
assert(F.BUILTIN.every(f => F.GROUPS.includes(f.group)));
assert.deepStrictEqual(F.filter(F.BUILTIN, 'vibes', '').map(f => f.id), ['GreatVibes']);
assert.strictEqual(F.filter(F.BUILTIN, '', 'Không chân').length, F.BUILTIN.filter(f => f.group === 'Không chân').length);
assert.deepStrictEqual(F.GROUPS.map(g => F.BUILTIN.filter(f => f.group === g).length), [12, 16, 19, 11], 'U12.3: 58 họ chia 4 nhóm');
assert.ok(F.filter(F.BUILTIN, 'roboto', '').length === 1 && F.filter(F.BUILTIN, 'noto', '').length === 3, 'tìm không dấu, không phân biệt hoa/thường');
assert.strictEqual(F.filter([{ name: 'Đẹp Quá' }], 'dep qua', '').length, 1);
console.log('fonts-ui-test OK');

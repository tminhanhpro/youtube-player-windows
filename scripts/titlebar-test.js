// S2.1: lệnh cửa sổ chỉ cửa sổ chính gọi được.
const assert = require('assert'), { handle } = require('../main/winctl');
const log = []; let max = false; const wc = {};
const win = { webContents: wc, isDestroyed: () => false, isMaximized: () => max, maximize: () => { max = true; log.push('max'); }, unmaximize: () => { max = false; log.push('unmax'); }, minimize: () => log.push('min'), close: () => log.push('close') };
assert.strictEqual(handle('getMode', wc, win), undefined);
assert.strictEqual(handle('winClose', {}, win), null);
assert.deepStrictEqual(handle('winState', wc, win), { frameless: true });
for (const m of ['winMin', 'winMax', 'winMax', 'winClose']) handle(m, wc, win);
assert.deepStrictEqual(log, ['min', 'max', 'unmax', 'close']);
console.log('titlebar-test: đạt');

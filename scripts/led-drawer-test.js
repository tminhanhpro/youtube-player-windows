'use strict';
// GĐ13.6 — phía main: mixerSync / ledPickClip có mặt, chỉ chạm Bàn LED (không controller/hàng đợi/trình phát/màn hình — R11), clip qua ledClip (kiểm file + URL cục bộ).
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
const body = name => { const i = src.indexOf('  ' + name + ':'); assert.ok(i >= 0, name + ' có trong methods'); const j = src.indexOf('\n  },', i); const k = src.indexOf('\n  ', i + 4 + name.length); return src.slice(i, Math.max(j, k) > i ? (name === 'ledPickClip' ? j : k) : i + 400); };

const sync = body('mixerSync'); assert.ok(/mixer\.syncCmd\(\)/.test(sync), 'mixerSync trả syncCmd của Mixer');
const pick = body('ledPickClip');
assert.ok(/showOpenDialog/.test(pick) && /ledClip\(/.test(pick) && /mixer\.doPreview\(/.test(pick), 'ledPickClip: hộp chọn file → ledClip (kiểm tra) → chỉ soi trước');
assert.ok(!/mixer\.(take|cut|toK)\b/.test(pick), 'ledPickClip KHÔNG đưa clip lên sóng');
for (const b of [sync, pick]) assert.ok(!/\b(ctl|controller|screenApply|setScreen|player)\b/.test(b), 'không đụng nhạc/hàng đợi/màn hình (R11)');
assert.ok(/idFor/.test(src.split('\n').find(l => /require\('\.\/localfiles'\)/.test(l))), 'đã nạp idFor');
// ngăn nhớ mở/đóng đã có từ 11.7a
assert.ok(/getLedDrawer:\s*\(\)\s*=>\s*settings\.ledDrawerOpen/.test(src) && /setLedDrawer:/.test(src));
console.log('13.6 main (mixerSync, ledPickClip chỉ soi trước, qua ledClip, không đụng nhạc): đạt');

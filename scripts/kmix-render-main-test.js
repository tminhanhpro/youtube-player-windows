'use strict';
// GĐ18.4 (node) — nối bộ vẽ nhiều lớp vào main + cửa sổ TV: kênh 'kmix-render', lệnh kmixRender (chỉ đọc), clip đi qua ledClip (không tin đường dẫn từ cửa sổ),
// rời SMIX thì kế hoạch rỗng, tv.html nạp kmixlayers.js sau mixer.js, #kmixbox đúng tầng, R11 (không đụng nhạc/hàng đợi/Bàn LED).
const assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const main = rd('main/main.js'), tvh = rd('renderer/tv.html'), tvj = rd('renderer/tv.js'), kl = rd('renderer/kmixlayers.js'), led = rd('renderer/ledout.js'), mx = rd('renderer/mixer.js');

// main
assert.ok(/function kmixClip\(clipId\) \{[\s\S]*?ledClip\(\{ id: f\.clip\.id[\s\S]*?\}\n/.test(main), 'clip SMIX đi qua ledClip (kiểm file thật, URL cục bộ do proxy cấp)');
assert.ok(/f\.clip\.missing\) return null/.test(main), 'clip mất file -> null (lớp trống, không phát clip ma)');
assert.ok(/function kmixPlan\(\) \{ return kmix\.plan\(kmixClip, settings\.uiMode === 'SMIX'\); \}/.test(main), "kế hoạch rỗng khi không ở chế độ SMIX");
assert.ok(/function kmixRenderPush\(\) \{[^\n]*broadcast\('kmix-render', kmixPlan\(\)\)/.test(main), "kênh 'kmix-render'");
assert.ok(/function kmixPush\(\) \{[^\n]*\}\s*kmixRenderPush\(\); \}/.test(main), 'mọi lần SMIX đổi (kmixDone/lưới clip đổi) đều đẩy kế hoạch vẽ');
const l = main.split('\n').find(x => /^\s{2}kmixRender:/.test(x)); assert.ok(l && /kmixPlan\(\)/.test(l) && !/ctl\.|mixer\.|screen|player|tv\./.test(l), 'kmixRender chỉ đọc kế hoạch (R11)');
const fnBlock = main.slice(main.indexOf('function kmixClip('), main.indexOf('function kmixRenderPush'));
assert.ok(!/ctl\.|mixer\.|screenApply|setScreen/.test(fnBlock), 'phần vẽ SMIX không đụng nhạc/hàng đợi/Bàn LED (R11)');
// GĐ18.6: gán lớp -> vùng: chỉ nhận vùng có trong Map LED/canvas đang dùng
const lp = main.slice(main.indexOf('function kmixLayerPatch('), main.indexOf('/** GĐ18.4: clip trong lưới'));
assert.ok(/outputs\.effective\(settings\.ledCanvas, settings\.ledMaps, settings\.ledMapActive\)\.zones\.some\(x => x\.id === z\)/.test(lp) && /reason: 'NOZONE'/.test(lp), 'vùng không có trong Map đang dùng -> NOZONE');
assert.ok(/z !== ''/.test(lp) && /kmix\.layerSet\(id, patch\)/.test(lp), "zoneId '' (toàn khung) luôn được; trường khác đi thẳng vào Kmix");
assert.ok(!/ctl\.|mixer\.|screenApply|setScreen|tv\./.test(lp), 'gán vùng không đụng nhạc/hàng đợi/Bàn LED (R11)');
assert.ok(/kmixLayerSet: \(id, patch\) => kmixDone\(kmixLayerPatch\(id, patch\)\)/.test(main), 'lệnh kmixLayerSet đi qua kiểm vùng');
// cửa sổ TV
assert.ok(tvh.indexOf('src="mixer.js"') > 0 && tvh.indexOf('src="kmixlayers.js"') > tvh.indexOf('src="mixer.js"') && tvh.indexOf('src="kmixlayers.js"') < tvh.indexOf('src="tv.js"'), 'kmixlayers.js nạp sau mixer.js, trước tv.js');
assert.ok(tvh.indexOf('id="kmixbox"') > tvh.indexOf('id="mixbox"') && tvh.indexOf('id="kmixbox"') < tvh.indexOf('id="ftb"'), '#kmixbox nằm sau #mixbox, trước #ftb (FTB phủ lên)');
assert.ok(/#kmixbox\{[^}]*z-index:3/.test(tvh), '#kmixbox z-index 3');
assert.ok(/bridge\.on\('kmix-render', p => kx\.apply\(p\)\)/.test(tvj) && /bridge\.call\('kmixRender'\)/.test(tvj), 'TV nghe kênh + hỏi kế hoạch khi mở/đổi chế độ');
assert.ok(/led\.attach\(kx\)/.test(tvj), 'âm lượng/loa ra của các lớp đi theo cửa sổ TV');
assert.ok(/kx\.setZones\(/.test(tvj), 'vùng LED đi theo cho các lớp');
assert.deepEqual([...new Set([...tvj.matchAll(/bridge\.call\('(\w+)'/g)].map(m => m[1]))], ['kmixRender', 'fxovGet', 'fxbdGet', 'fxscGet'], 'TV chỉ gọi một lệnh mới: kmixRender (+ fxovGet, fxbdGet chỉ đọc, U11.1/U11.9)');
// bộ vẽ
assert.ok(/createMixer\(wrap, \{ role: 'program'/.test(kl), 'mỗi lớp tái dùng createMixer');
assert.ok(/add: 'plus-lighter'/.test(kl) && /multiply: 'multiply'/.test(kl) && /screen: 'screen'/.test(kl), 'blend: cộng = plus-lighter');
assert.ok(/isolation = 'isolate'/.test(kl), 'nhóm lớp cô lập');
assert.ok(!/bridge|ytp|ipc/i.test(kl.replace(/\/\*[\s\S]*?\*\//g, '')), 'bộ vẽ không tự nói chuyện với main');
assert.ok(/attach\(e\)/.test(led) && /extras\.forEach/.test(led), 'ledout có bộ vẽ phụ');
assert.ok(/setPaused\(on\)/.test(mx) && /autoplay = !paused/.test(mx), 'mixer có tạm dừng cho lớp độ mờ 0');
// chuỗi test
const pkg = JSON.parse(rd('package.json'));
for (const t of ['kmix-plan-test.js', 'kmix-render-main-test.js']) assert.ok(pkg.scripts.check.includes(t), t + ' nằm trong check');
assert.ok(pkg.scripts['check:ui'].includes('kmix-layers-ui-test.js'), 'kmix-layers-ui-test nằm trong check:ui');
console.log('18.4 vẽ nhiều lớp SMIX (kế hoạch thuần, kênh kmix-render, clip qua ledClip, rời SMIX thì rỗng, #kmixbox đúng tầng, âm lượng theo TV, R11): đạt');

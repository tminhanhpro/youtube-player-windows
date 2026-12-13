'use strict';
// U10.2a (node) — phần nối main.js của kho thư viện: khởi tạo MediaLibCtl sau Templates, đủ lệnh ml*, mọi lệnh bị từ chối ở KARAOKE (R1, reason NOMODE),
// đổi kho thì phát sự kiện 'medialib', điện thoại không có đường tới (server.js/controller.js không nhắc ml*), KEPT giữ khoá, không thêm kênh preload mới.
const assert = require('assert'), fs = require('fs'), path = require('path');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const main = rd('main/main.js');

assert.ok(/const \{ MediaLibCtl \} = require\('\.\/medialibctl'\)/.test(main), 'main.js nạp MediaLibCtl');
assert.ok(/mediaLib = new MediaLibCtl\(store, \{ hasTpl: id => !!templates\.get\(id\) \}\)/.test(main), 'khởi tạo kho với hasTpl');
assert.ok(main.indexOf('templates = new Templates(store)') < main.indexOf('mediaLib = new MediaLibCtl('), 'kho khởi tạo SAU Templates');
assert.ok(/function mediaLibPush\(\)[^\n]*broadcast\('medialib'/.test(main), 'có mediaLibPush phát kênh medialib');
const doFn = main.slice(main.indexOf('function mlDo('), main.indexOf('function clipsChanged('));
assert.ok(/uiMode === 'KARAOKE'\) return \{ reason: 'NOMODE' \}/.test(doFn), 'mlDo từ chối ở KARAOKE');
assert.ok(/r\.reason === null/.test(doFn) && /mediaLibPush\(\)/.test(doFn), 'chỉ phát sự kiện khi ghi thành công');

const names = ['mlView', 'mlPick', 'mlAddPaths', 'mlAddCam', 'mlRemove', 'mlUpdate', 'mlGroupAdd', 'mlGroupRename', 'mlGroupRemove', 'mlSetGroup', 'mlRelink', 'mlThumbs', 'mlMedia', 'mlSaveThumb'];
for (const n of names) {
  const i = main.indexOf('  ' + n + ':'); assert.ok(i > 0, 'có lệnh ' + n);
  const seg = main.slice(i, main.indexOf('\n  ml', i + 5) > 0 && main.indexOf('\n  ml', i + 5) - i < 1500 ? main.indexOf('\n  ml', i + 5) : i + 900);
  assert.ok(/mlDo\(|NOMODE/.test(seg), n + ' phải có chốt KARAOKE (mlDo hoặc NOMODE)');
}
assert.ok(/mlRemove: ids => mlDo\(\(\) => mediaLib\.remove\(ids\)/.test(main), 'remove chỉ bỏ dòng (không có fs.unlink)');
const block = main.slice(main.indexOf('  // U10.2a — kho'), main.indexOf("  tabAdd: (name, color)"));
assert.ok(!/unlink|rmSync|rmdir/.test(block), 'khối ml* không xoá file thật');
assert.ok(!/ml[A-Z]/.test(rd('main/server.js')) && !/ml[A-Z]/.test(rd('main/controller.js')), 'điện thoại không có đường tới lệnh ml*');
assert.ok(!/medialib/i.test(rd('main/preload.js')), 'không thêm kênh preload riêng (dùng ytp.call + ytp.on)');
assert.ok(require('../main/settingsreset').KEPT.includes('mediaLib'), 'KEPT giữ mediaLib');
// U10.2b — mở cửa sổ thư viện: lệnh mlOpen chốt KARAOKE, một cửa sổ duy nhất, nạp trang qua máy chủ nội bộ, ba lối mở (LED ▾, nút ▤ Thư viện của SMIX) chỉ gọi mlOpen
assert.ok(/mlOpen: \(\) => \(settings\.uiMode === 'KARAOKE' \? false : openMediaLib\(\)\)/.test(main), 'mlOpen: KARAOKE trả false, không mở');
const om = main.slice(main.indexOf('function openMediaLib()'), main.indexOf('/** GĐ18.3: cửa sổ SMIX'));
assert.ok(/if \(mlWin && !mlWin\.isDestroyed\(\)\)/.test(om) && /\/ui\/medialib\.html/.test(om) && /setWindowOpenHandler\(\(\) => \(\{ action: 'deny' \}\)\)/.test(om) && /contextIsolation: true, nodeIntegration: false/.test(om), 'một cửa sổ, nạp /ui/medialib.html, chặn cửa sổ con, cách ly renderer');
assert.ok(/id="ledSysLib"/.test(rd('renderer/dashboard.html')) && /\$\('ledSysLib'\)\.onclick[^\n]*bridge\.call\('mlOpen'\)/.test(rd('renderer/dashboard.js')), 'LED ▾ → Thư viện Video… gọi mlOpen');
assert.ok(/id="bLibOpen"/.test(rd('renderer/kmix.html')) && /\$\('bLibOpen'\)\.onclick[^\n]*call\('mlOpen'\)/.test(rd('renderer/kmix.js')), 'SMIX → ▤ Thư viện gọi mlOpen');
const mlw = rd('renderer/medialib.js');
assert.ok(!/innerHTML|insertAdjacentHTML|eval\(|new Function/.test(mlw), 'cửa sổ thư viện chỉ dùng textContent (không chèn HTML)');
const used = [...new Set([...mlw.matchAll(/call\('(\w+)'/g)].map(m => m[1]))].sort();
assert.deepEqual(used, ['getMode', 'mlAddCam', 'mlAddPaths', 'mlClipSrc', 'mlGroupAdd', 'mlGroupRemove', 'mlGroupRename', 'mlMedia', 'mlPick', 'mlRelink', 'mlRemove', 'mlSaveThumb', 'mlSetGroup', 'mlThumbs', 'mlUpdate', 'mlView'], 'cửa sổ thư viện chỉ gọi lệnh kho + getMode (R3): ' + used.join(','));
// U10.2c-2 — ảnh thu nhỏ mục thư viện: kho ảnh riêng (libthumbs), 3 lệnh chốt KARAOKE, chỉ video/hình có file thật, URL do proxy cấp, không đụng kho/settings
assert.ok(/libThumbs = new Thumbs\(path\.join\(app\.getPath\('userData'\), 'libthumbs'\), LIB_ID_OK\)/.test(main), 'kho ảnh thư viện ở userData/libthumbs, id m…');
assert.ok(main.indexOf('mediaLib = new MediaLibCtl(') < main.indexOf('libThumbs = new Thumbs('), 'kho ảnh khởi tạo SAU kho thư viện (để dọn ảnh mồ côi đọc được kho)');
assert.ok(/function pruneLibThumbs\(\)[^\n]*mediaLib\.lib\(\)\.items\.map\(i => i\.id\)/.test(main), 'dọn ảnh theo danh sách mục của kho');
assert.ok(/pruneLibThumbs\(\); mediaLibPush\(\)/.test(doFn), 'đổi kho thì dọn ảnh của mục đã bỏ rồi mới báo');
assert.ok(!/pruneThumbs\(\)/.test(doFn), 'ảnh clip (lưới) không bị đụng khi kho đổi');
const tb = main.slice(main.indexOf('  mlThumbs:'), main.indexOf('  mlRelink: async'));
for (const n of ['mlThumbs', 'mlMedia', 'mlSaveThumb']) { const s = tb.slice(tb.indexOf('  ' + n + ':')); assert.ok(tb.includes('  ' + n + ':'), 'có lệnh ' + n); assert.ok(/uiMode === 'KARAOKE'\) return \{ reason: 'NOMODE' \}/.test(s), n + ' chốt KARAOKE'); }
for (const n of ['mlMedia', 'mlSaveThumb']) { const s = tb.slice(tb.indexOf('  ' + n + ':')); const e = s.indexOf('\n  },'); assert.ok(/it\.type !== 'video' && it\.type !== 'image'/.test(s.slice(0, e > 0 ? e : s.length)), n + ': chỉ video/hình mới có ảnh thu nhỏ'); }
assert.ok(/it\.missing/.test(tb) && /ledClip\(\{ id: it\.id, name: it\.name, path: it\.file \}\)/.test(tb), 'mlMedia: mục mất file bị từ chối; nguồn qua ledClip (file thật, URL proxy) — giao diện không gửi đường dẫn');
assert.ok(/libThumbs\.save\(id, dataUrl\)/.test(tb) && /broadcast\('ml-thumb'/.test(tb), 'mlSaveThumb lưu JPEG rồi báo ml-thumb');
assert.ok(!/mediaLib\.(update|remove|add|setGroup)|mlDo\(/.test(tb) && !/store\.set|settings\./.test(tb.replace(/settings\.uiMode/g, '')), 'lệnh ảnh không ghi vào kho/settings.json');
assert.ok(!/unlink|rmSync|rmdir/.test(tb), 'lệnh ảnh không xoá file');
assert.ok(!/ml(Thumbs|Media|SaveThumb)/.test(rd('main/server.js')) && !/ml(Thumbs|Media|SaveThumb)/.test(rd('main/controller.js')), 'điện thoại không có đường tới lệnh ảnh');
// U10.2c-3a — kéo mục thư viện vào ô lưới: lệnh mlToClip chốt KARAOKE, chỉ nhận id mục (main tự đổi sang nguồn), không ghi kho, chỉ đẩy lưới khi có clip mới, điện thoại không có đường tới
const tc = main.slice(main.indexOf('  mlToClip:'), main.indexOf('  mlRelink: async'));
assert.ok(tc.includes('mlToClip: (tabId, index, ids)') && /uiMode === 'KARAOKE'\) return \{ reason: 'NOMODE' \}/.test(tc), 'mlToClip chốt KARAOKE');
assert.ok(/mediaLib\.clipSrcs\(ids\)/.test(tc) && /clips\.clipFillSrcs\(tabId, index, m\.srcs\)/.test(tc), 'mlToClip: id -> nguồn do main đổi, rồi đặt vào lưới');
assert.ok(/r\.reason === null && r\.added\.length\) clipsPush\(\)/.test(tc), 'chỉ đẩy lưới khi thật sự có clip mới');
assert.ok(!/mediaLib\.(update|remove|add|setGroup)|mlDo\(|store\.set|unlink|rmSync/.test(tc), 'kéo vào lưới không ghi kho / không xoá file');
assert.ok(!/mlToClip/.test(rd('main/server.js')) && !/mlToClip/.test(rd('main/controller.js')), 'điện thoại không có đường tới mlToClip');
const dash = rd('renderer/dashboard.js');
assert.ok(/hasLibItems = e => [^\n]*'text\/x-medialib'/.test(dash) && /clipCall\('mlToClip', \[tabId, index, ids\]\)/.test(dash), 'lưới clip nhận mục kéo (text/x-medialib) và gọi mlToClip');
assert.ok(/text\/x-medialib/.test(mlw) && /JSON\.stringify\(ids\)/.test(mlw) && !/\.file/.test(mlw.slice(mlw.indexOf('function dragStart'), mlw.indexOf('function renderItems'))), 'cửa sổ thư viện chỉ gửi id mục khi kéo (không gửi đường dẫn)');
assert.ok(/e\.dataTransfer\.effectAllowed = 'copy'/.test(mlw), 'kéo kiểu sao chép (không dời mục khỏi thư viện)');
// U10.2c-3b — kéo mục vào ô SMIX + «Cài đặt nguồn…»: xem thêm medialib-smix-test (logic) · ở đây chỉ chốt nối dây giữa các cửa sổ
assert.ok(/mlToCell/.test(rd('renderer/kmix.js')) && /text\/x-medialib/.test(rd('renderer/kmix.js')), 'ô SMIX nhận mục kéo (text/x-medialib) và gọi mlToCell');
assert.ok(/bridge\.on\('open-clipsrc', id => \{ if \(inKaraoke\(\)/.test(dash), 'cửa sổ chính mở hộp Cài đặt nguồn khi nhận open-clipsrc (KARAOKE không làm gì)');
console.log('medialib-main-test: OK');

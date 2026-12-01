'use strict';
// 12.11 — dòng trạng thái ghi câu tìm THẬT (câu gõ + chip + karaoke). Không cần Electron/mạng.
const os = require('os'), path = require('path'), fs = require('fs'), assert = require('assert');
const { Store, Settings } = require('../main/store');
const { Controller } = require('../main/controller');

const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'sr-'))), settings = new Settings(store); settings.seedAutoplay = false;
const ctl = new Controller(settings, store, path.join(__dirname, '..', 'main', 'seed.json'));
const hit = id => ({ videoId: id, title: 't' + id, channel: 'c', durationSec: 100 });

// 1) không Karaoke, không chip: câu thật = câu gõ
ctl.searchBegin('bolero', 'tv'); assert.strictEqual(ctl.search.real, 'bolero');
ctl.searchDone('bolero', 'tv', 0, [hit('aaaaaaaaaa1')], true); assert.strictEqual(ctl.search.real, 'bolero');

// 2) bật Karaoke + 2 chip: câu thật đủ từ khoá theo thứ tự bảng, ở cả lúc đang tìm, tìm xong, tải thêm
ctl.setKaraoke(true); ctl.setSearchFilters(['remix', 'tone_nam']);
ctl.searchBegin('bolero', 'tv'); assert.strictEqual(ctl.search.real, 'bolero tone nam remix karaoke');
ctl.searchDone('bolero', 'tv', 0, [hit('aaaaaaaaaa1')], true); assert.strictEqual(ctl.search.real, 'bolero tone nam remix karaoke');
// 3) đổi chip/Karaoke giữa chừng: các trang cuộn của lần tìm đang xem vẫn ghi đúng câu của lần tìm đó
ctl.setKaraoke(false); ctl.setSearchFilters(['song_ca']);
ctl.searchLoadingMore(); assert.strictEqual(ctl.search.real, 'bolero tone nam remix karaoke');
ctl.searchDone('bolero', 'tv', 1, [hit('aaaaaaaaaa2')], false); assert.strictEqual(ctl.search.real, 'bolero tone nam remix karaoke');
// 4) lỗi mạng vẫn ghi câu thật; câu mới dùng bộ mới
ctl.searchFail('bolero', 'tv', 'mất mạng'); assert.strictEqual(ctl.search.real, 'bolero tone nam remix karaoke');
ctl.searchBegin('nhạc xuân', 'remote'); assert.strictEqual(ctl.search.real, 'nhạc xuân song ca');
// 5) câu đã có chữ karaoke thì không ghép thừa (cùng quy tắc buildQuery)
ctl.setKaraoke(true); ctl.setSearchFilters([]); ctl.searchBegin('xuân karaoke', 'tv'); assert.strictEqual(ctl.search.real, 'xuân karaoke');
// 6) cho cửa sổ: payload mang `real`, dashboard dùng nó
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
assert.ok(/real: s\.real \|\| s\.query/.test(read('main/main.js')));
assert.ok(/'Đang tìm: ' \+ real/.test(read('renderer/dashboard.js')));
console.log('12.11 câu tìm thật trong trạng thái (controller: gõ + chip + karaoke, giữ đúng khi cuộn/đổi chip giữa chừng): đạt');
process.exit(0);

'use strict';
// 12.2 — Controller giữ chip lọc: làm sạch, báo khi đổi, có trong snapshot()/searchJson(), runSearch ghép đúng. Không cần mạng.
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
const { Store, Settings } = require('../main/store');
const { Controller } = require('../main/controller');
const S = require('../main/search');

const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-flt-'))), settings = new Settings(store);
settings.seedAutoplay = false;
const ctl = new Controller(settings, store, path.join(__dirname, '..', 'main', 'seed.json'));

// thay S.search bằng bản giả để xem controller gọi với đối số gì
const calls = [];
S.search = async (...a) => { calls.push(a); return { hits: [], hasMore: false }; };

(async () => {
  // mặc định: không chip
  assert.deepStrictEqual(ctl.searchFilters, []);
  assert.deepStrictEqual(ctl.snapshot().searchFilters, []);
  assert.deepStrictEqual(ctl.searchJson().filters, []);

  // đặt chip: trả về danh sách sạch, có trong snapshot và searchJson, báo đúng 1 lần
  const ev = []; ctl.on('searchFilters', l => ev.push(l));
  assert.deepStrictEqual(ctl.setSearchFilters(['tone_nam', 'remix']), ['tone_nam', 'remix']);
  assert.deepStrictEqual(ctl.snapshot().searchFilters, ['tone_nam', 'remix']);
  assert.deepStrictEqual(ctl.searchJson().filters, ['tone_nam', 'remix']);
  assert.strictEqual(ev.length, 1);

  // đặt lại đúng như cũ: không báo lại
  ctl.setSearchFilters(['tone_nam', 'remix']); assert.strictEqual(ev.length, 1, 'không đổi thì không báo');

  // id lạ, trùng, kiểu sai → bị bỏ; quá 3 chip → chỉ giữ 3 chip đầu
  assert.deepStrictEqual(ctl.setSearchFilters(['live', 'live', 'khong_co', 5, null, 'beat', 'song_ca', 'remix']), ['live', 'beat', 'song_ca']);
  assert.deepStrictEqual(ctl.setSearchFilters('beat'), [], 'không phải mảng → bỏ lọc');
  assert.deepStrictEqual(ctl.setSearchFilters(undefined), []);
  assert.strictEqual(ev.length, 3, 'báo đúng 3 lần: [tone_nam,remix] → [live,beat,song_ca] → []; đặt undefined khi đã rỗng thì không báo');

  // snapshot trả bản sao: sửa bên ngoài không làm hỏng trạng thái
  ctl.setSearchFilters(['song_ca']);
  ctl.snapshot().searchFilters.push('remix'); ctl.searchJson().filters.length = 0;
  assert.deepStrictEqual(ctl.searchFilters, ['song_ca']);

  // runSearch: gửi chip hiện tại cho tìm kiếm; karaoke vẫn đi kèm
  calls.length = 0; ctl.setKaraoke(true);
  await ctl.runSearch('tình ca', 0, 'tv');
  assert.deepStrictEqual(calls[0], ['tình ca', 0, true, ['song_ca']]);
  // tìm theo kênh: không ghép chip
  await ctl.runSearch('Thúy Nga', 0, 'tv', { noFilters: true });
  assert.deepStrictEqual(calls[1], ['Thúy Nga', 0, true, []]);
  // đổi chip rồi tìm tiếp: dùng chip mới
  ctl.setSearchFilters(['beat', 'live']); await ctl.runSearch('bolero', 1, 'remote');
  assert.deepStrictEqual(calls[2], ['bolero', 1, true, ['beat', 'live']]);

  // đổi chip không đụng nhạc, hàng đợi, âm lượng
  const before = JSON.stringify({ q: ctl.queue, c: ctl.current, v: ctl.volume, st: ctl.state });
  ctl.setSearchFilters([]); ctl.setSearchFilters(['remix']);
  assert.strictEqual(JSON.stringify({ q: ctl.queue, c: ctl.current, v: ctl.volume, st: ctl.state }), before);

  console.log('12.2 setSearchFilters + snapshot/searchJson + runSearch: đạt');

  // ---- 12.3: cuộn tải thêm dùng đúng bộ Karaoke + chip của lần tìm đang xem
  calls.length = 0; ctl.setKaraoke(true); ctl.setSearchFilters(['tone_nam']);
  ctl.searchBegin('tình ca', 'tv'); await ctl.runSearch('tình ca', 0, 'tv');
  ctl.setSearchFilters(['remix', 'live']); ctl.setKaraoke(false);                 // người dùng đổi chip + tắt Karaoke giữa chừng, chưa kịp tìm lại
  await ctl.runSearch('tình ca', 1, 'tv');                                       // cuộn tải thêm: vẫn là lần tìm cũ
  assert.deepStrictEqual(calls[0], ['tình ca', 0, true, ['tone_nam']]);
  assert.deepStrictEqual(calls[1], ['tình ca', 1, true, ['tone_nam']], 'trang 2 phải dùng chip + Karaoke của trang 1, không lẫn');
  await ctl.runSearch('tình ca', 0, 'tv');                                       // tìm lại trang đầu: dùng giá trị hiện tại
  assert.deepStrictEqual(calls[2], ['tình ca', 0, false, ['remix', 'live']]);
  ctl.searchBegin('tình ca', 'tv'); await ctl.runSearch('tình ca', 1, 'tv');     // lần tìm mới bắt đầu sau khi đổi chip: nhớ bộ mới
  assert.deepStrictEqual(calls[3], ['tình ca', 1, false, ['remix', 'live']]);
  await ctl.runSearch('bài khác', 1, 'tv');                                      // câu khác lần tìm đang xem: dùng giá trị hiện tại
  assert.deepStrictEqual(calls[4], ['bài khác', 1, false, ['remix', 'live']]);
  ctl.searchBegin('Thúy Nga', 'tv'); await ctl.runSearch('Thúy Nga', 1, 'tv', { noFilters: true });   // tìm theo kênh vẫn không ghép chip ở mọi trang
  assert.deepStrictEqual(calls[5], ['Thúy Nga', 1, false, []]);
  console.log('12.3 cuộn tải thêm giữ đúng chip + Karaoke của lần tìm (không lẫn khi đổi giữa chừng): đạt');
  ctl.stop(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

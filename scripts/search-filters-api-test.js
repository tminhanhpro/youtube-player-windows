'use strict';
// 12.7 — POST /api/search-filters (điện thoại đổi chip lọc Karaoke): làm sạch, báo cho máy tính, có trong /api/state, chặn body sai, cần đăng nhập. Server thật, không cần mạng.
const os = require('os'), path = require('path'), fs = require('fs'), assert = require('assert');
const { Store, Settings } = require('../main/store');
const { Controller } = require('../main/controller');
const { KaraokeServer } = require('../main/server');

(async () => {
  const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'sfapi-'))), settings = new Settings(store);
  settings.seedAutoplay = false;
  const ctl = new Controller(settings, store, path.join(__dirname, '..', 'main', 'seed.json'));
  const srv = new KaraokeServer({ ctl, settings, store, webDir: path.join(__dirname, '..', 'web'), uiDir: path.join(__dirname, '..', 'renderer') });
  const port = await srv.listen(); ctl.start();
  const base = 'http://127.0.0.1:' + port, events = [];
  ctl.on('searchFilters', l => events.push(l));
  const call = async (method, p, body, auth = true) => {
    const r = await fetch(base + p, { method, headers: Object.assign({ 'content-type': 'application/json' }, auth ? { authorization: 'Bearer ' + settings.token } : {}), body: body === undefined ? undefined : JSON.stringify(body) });
    let b = null; try { b = await r.json(); } catch (e) {}
    return { s: r.status, b };
  };

  // 1) mặc định: không chip; /api/state có trường searchFilters
  let r = await call('GET', '/api/state'); assert.strictEqual(r.s, 200); assert.deepStrictEqual(r.b.state.searchFilters, []);

  // 2) đặt chip: trả về state mới, controller đổi, báo đúng 1 lần
  r = await call('POST', '/api/search-filters', { ids: ['tone_nam', 'song_ca'] });
  assert.strictEqual(r.s, 200); assert.deepStrictEqual(r.b.state.searchFilters, ['tone_nam', 'song_ca']);
  assert.deepStrictEqual(ctl.searchFilters, ['tone_nam', 'song_ca']); assert.deepStrictEqual(events, [['tone_nam', 'song_ca']]);
  r = await call('GET', '/api/state'); assert.deepStrictEqual(r.b.state.searchFilters, ['tone_nam', 'song_ca'], 'điện thoại khác hỏi trạng thái cũng thấy');

  // 3) gửi lại đúng danh sách cũ: không báo thêm lần nào (không làm máy tính tìm lại vô ích)
  await call('POST', '/api/search-filters', { ids: ['tone_nam', 'song_ca'] }); assert.strictEqual(events.length, 1);

  // 4) làm sạch phía máy chủ: id lạ, trùng, không phải chuỗi bị bỏ; tối đa 3 chip
  r = await call('POST', '/api/search-filters', { ids: ['remix', 'remix', 'hack', 7, null, 'live', 'beat', 'tone_nu'] });
  assert.deepStrictEqual(r.b.state.searchFilters, ['remix', 'live', 'beat']);

  // 5) bỏ lọc: mảng rỗng
  r = await call('POST', '/api/search-filters', { ids: [] }); assert.strictEqual(r.s, 200); assert.deepStrictEqual(r.b.state.searchFilters, []); assert.deepStrictEqual(ctl.searchFilters, []);

  // 6) body sai: 400 INVALID_FILTERS, không đổi gì
  await call('POST', '/api/search-filters', { ids: ['beat'] }); const n = events.length;
  for (const bad of [{}, { ids: 'beat' }, { ids: { 0: 'beat' } }, { ids: null }, { x: 1 }]) {
    r = await call('POST', '/api/search-filters', bad); assert.strictEqual(r.s, 400, JSON.stringify(bad)); assert.strictEqual(r.b.error && r.b.error.code || r.b.code, 'INVALID_FILTERS');
  }
  assert.deepStrictEqual(ctl.searchFilters, ['beat']); assert.strictEqual(events.length, n);

  // 7) điện thoại từ mạng LAN (không phải localhost): không có/sai token thì 403 và không đổi được; đúng token thì đổi được. (Localhost là cửa sổ của chính app, không cần token.)
  const lan = Object.values(os.networkInterfaces()).flat().find(i => i && i.family === 'IPv4' && !i.internal);
  if (lan) {
    const lcall = async (tok, body) => { const r = await fetch('http://' + lan.address + ':' + port + '/api/search-filters' + (tok ? '?token=' + tok : ''), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return r.status; };
    assert.strictEqual(await lcall('', { ids: ['remix'] }), 403, 'không token');
    assert.strictEqual(await lcall('sai-token', { ids: ['remix'] }), 403, 'sai token');
    assert.deepStrictEqual(ctl.searchFilters, ['beat'], 'bị chặn thì không đổi gì');
    assert.strictEqual(await lcall(settings.token, { ids: ['remix'] }), 200, 'đúng token');
    assert.deepStrictEqual(ctl.searchFilters, ['remix']); await call('POST', '/api/search-filters', { ids: ['beat'] });
  } else console.log('  (máy thử không có địa chỉ LAN: bỏ qua phần kiểm token)');
  r = await call('GET', '/api/search-filters'); assert.strictEqual(r.s, 404);

  // 8) đường tìm của điện thoại dùng đúng chip đã đặt (qua runSearch -> search), và tìm theo kênh thì không ghép chip
  const S = require('../main/search'), seen = [];
  const orig = S.search; S.search = async (q, page, karaoke, filters) => { seen.push({ q, page, karaoke, filters }); return { hits: [], hasMore: false }; };
  try {
    await call('POST', '/api/search-filters', { ids: ['tone_nu', 'live'] });
    await call('GET', '/api/search?q=' + encodeURIComponent('bolero') + '&page=0');
    assert.deepStrictEqual(seen.pop(), { q: 'bolero', page: 0, karaoke: false, filters: ['tone_nu', 'live'] });
    await call('GET', '/api/search?q=' + encodeURIComponent('Quang Linh') + '&page=0&channel=' + encodeURIComponent('Quang Linh'));
    assert.ok(seen.length > 0 && seen.every(x => x.filters.length === 0), 'tìm theo kênh: không ghép chip');
  } finally { S.search = orig; }

  await srv.close && srv.close();
  console.log('12.7 /api/search-filters (đặt, làm sạch, tối đa 3, không báo thừa, body sai 400, cần đăng nhập, tìm dùng đúng chip): đạt');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

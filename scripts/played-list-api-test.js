'use strict';
// U13.2c — «Đã hát» trên điện thoại (server thật, HTTP thật, không cần Chromium): GET /api/sung, POST /api/sung/:id/add,
// KHÔNG có đường xoá, không lộ đường dẫn file, mã lỗi rõ; kiểm nối dây trang web (nút led-only, chữ vi/en, CSS).
const os = require('os'), path = require('path'), fs = require('fs'), assert = require('assert');
const { Store, Settings } = require('../main/store');
const { Controller } = require('../main/controller');
const { KaraokeServer } = require('../main/server');
const resolver = require('../main/resolver');
const root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  resolver.resolve = async () => { throw new Error('không gọi yt-dlp'); }; resolver.meta = async () => null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sungapi-'));
  const store = new Store(dir), settings = new Settings(store); settings.seedAutoplay = false;
  const ctl = new Controller(settings, store, path.join(root, 'main', 'seed.json'));
  const srv = new KaraokeServer({ ctl, settings, store, webDir: path.join(root, 'web'), uiDir: path.join(root, 'renderer') });
  const port = await srv.listen(); ctl.start();
  const base = 'http://127.0.0.1:' + port;
  const call = async (method, p, body) => {
    const r = await fetch(base + p, { method, headers: { authorization: 'Bearer ' + settings.token, 'content-type': 'application/json', 'x-device': encodeURIComponent('Điện thoại A') }, body: body && method !== 'GET' ? JSON.stringify(body) : undefined });
    return { status: r.status, json: await r.json().catch(() => ({})) };
  };

  // rỗng
  let r = await call('GET', '/api/sung'); assert.equal(r.status, 200); assert.deepStrictEqual(r.json.items, []); assert.equal(typeof r.json.ver, 'number');
  // (xác thực token cho máy khác trong mạng do lớp route chung lo, giống mọi đường /api; localhost không cần)

  // có dữ liệu: 1 bài YouTube + 1 bài trong máy
  const f = path.join(dir, 'nhac-rieng.mp3'); fs.writeFileSync(f, Buffer.alloc(100));
  ctl.sung.record({ videoId: 'AAAAAAAAAAA', title: 'Bài A', channel: 'Kênh A', durationSec: 200 }, 1000);
  ctl.sung.record({ videoId: 'local-x', title: 'File B', channel: 'Trong máy', durationSec: 0, local: f, trim: { in: 5 } }, 2000);
  r = await call('GET', '/api/sung'); assert.deepStrictEqual(r.json.items.map(i => i.title), ['File B', 'Bài A']);
  assert.ok(!JSON.stringify(r.json).includes('nhac-rieng') && !JSON.stringify(r.json).includes(dir), 'không lộ đường dẫn file');
  assert.equal(r.json.items[0].local, true);
  const idA = r.json.items[1].id, idB = r.json.items[0].id;
  assert.equal((await call('GET', '/api/state')).json.state.sungCount, 2, 'trạng thái chung có sungCount');

  // thêm lại: hàng đợi trống thì bài đầu phát luôn; bài sau xếp hàng
  r = await call('POST', '/api/sung/' + idB + '/add', { position: 'end' }); assert.equal(r.status, 200); assert.equal(r.json.item.local, true); await sleep(30);
  assert.equal(ctl.current && ctl.current.local, f, 'bài trong máy phát luôn'); assert.deepStrictEqual(ctl.current.trim, { in: 5 }, 'giữ đoạn cắt');
  assert.ok(ctl.current.addedBy && /Điện thoại A/.test(ctl.current.addedBy), 'ghi tên điện thoại đã thêm');
  r = await call('POST', '/api/sung/' + idA + '/add', { position: 'end' }); assert.equal(r.status, 200); assert.equal(r.json.item.videoId, 'AAAAAAAAAAA'); assert.ok(r.json.state && r.json.state.sungCount === 2);
  r = await call('POST', '/api/sung/' + idA + '/add', {}); assert.equal(r.status, 409); assert.equal(r.json.error.code, 'DUPLICATE_PENDING');
  r = await call('POST', '/api/sung/' + idB + '/add', { position: 'next' }); assert.equal(r.status, 200); assert.equal(ctl.queue[0].local, f, '«next» lên đầu hàng đợi');
  r = await call('POST', '/api/sung/khong-co/add', {}); assert.equal(r.status, 404); assert.equal(r.json.error.code, 'SUNG_NOT_FOUND');
  fs.unlinkSync(f); ctl.queue.length = 0; ctl.current = null;
  r = await call('POST', '/api/sung/' + idB + '/add', {}); assert.equal(r.status, 409); assert.equal(r.json.error.code, 'SUNG_FILE_MISSING');
  ctl.queue.length = 0; for (let i = 0; i < 200; i++) ctl.queue.push({ itemId: 'q' + i, videoId: 'Q' + i, title: 'q', status: 'PENDING' });
  r = await call('POST', '/api/sung/' + idA + '/add', {}); assert.equal(r.status, 409); assert.equal(r.json.error.code, 'QUEUE_FULL'); ctl.queue.length = 0;

  // điện thoại KHÔNG xoá được (cả một dòng lẫn xoá hết) và không có đường lạ
  for (const [m, p] of [['DELETE', '/api/sung/' + idA], ['DELETE', '/api/sung'], ['POST', '/api/sung/clear'], ['POST', '/api/sung/' + idA + '/remove'], ['POST', '/api/sung'], ['GET', '/api/sung/' + idA]]) {
    const x = await call(m, p, {}); assert.equal(x.status, 404, m + ' ' + p + ' phải 404');
  }
  assert.equal(ctl.sungList().length, 2, 'danh sách còn nguyên');

  // nối dây trang điện thoại
  const html = rd('web/index.html'), js = rd('web/app.js'), css = rd('web/styles.css');
  assert.ok(/<button id="sung-open" class="[^"]*\bled-only\b/.test(html) && /<ul id="sung-list" class="[^"]*\bled-only\b/.test(html), 'nút/danh sách «Đã hát» có led-only (KARAOKE không hiện)');
  assert.ok(/body\.m-karaoke :is\(\.led-only/.test(css), 'luật ẩn ở KARAOKE còn nguyên');
  for (const k of ['sung_open', 'sung_none', 'sung_added', 'sung_nf', 'sung_missing', 'sung_dup']) assert.equal((js.match(new RegExp('\\b' + k + ':', 'g')) || []).length, 2, k + ' có đủ tiếng Anh + tiếng Việt');
  assert.ok(js.includes("api('GET', '/api/sung')") && js.includes("'/add'") && js.includes('syncSung(s)'));
  assert.ok(!/api\('DELETE', '\/api\/sung/.test(js), 'trang điện thoại không gọi xoá');
  assert.ok(css.includes('.sung-open') && css.includes('.sung-row'));
  srv.close && srv.close(); ctl.stop();
  console.log('played-list-api-test OK');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

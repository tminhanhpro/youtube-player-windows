'use strict';
// K10 — bản Free chỉ chờ được 7 bài: mọi đường thêm (máy tính, file trong máy, kho tải, Kịch bản, «Đã hát», điện thoại); lặp danh sách và ⏮ không bị chặn.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { Store, Settings } = require('../main/store');
const { Controller } = require('../main/controller');
const { KaraokeServer } = require('../main/server');
const { runCard, makeEnv } = require('../main/deckrun');
const resolver = require('../main/resolver');
const G = require('../main/licensegate');

const id = n => 'abcdefgh' + String(n).padStart(3, '0');
(async () => {
  resolver.resolve = async () => { throw new Error('test không lên mạng'); };
  resolver.meta = async () => null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qlimit-'));
  const store = new Store(dir), settings = new Settings(store); settings.seedAutoplay = false;
  const ctl = new Controller(settings, store, path.join(__dirname, '..', 'main', 'seed.json'));
  let free = true; const notices = [];
  ctl.queueLimit = () => G.limit({ locked: free }, 'queue'); ctl.on('limit', n => notices.push(n));
  const add = (n, pos) => ctl.addFromTv(id(n), 'Bài ' + n, '', 100, pos === 'next');

  assert.strictEqual(add(0), 0);                                   // phát ngay, không tính là chờ
  for (let n = 1; n <= 7; n++) assert.strictEqual(add(n), 1);
  assert.strictEqual(add(8), 3); assert.strictEqual(add(8, 'next'), 3); assert.strictEqual(ctl.queue.length, 7);
  assert.deepStrictEqual(notices, ['queue', 'queue']);
  assert.strictEqual(add(1), 2, 'bài trùng vẫn báo «đã có»');
  const song = path.join(dir, 'a.mp3'); fs.writeFileSync(song, 'x');
  assert.strictEqual(ctl.addLocalFromTv(song, false), 3);
  assert.strictEqual(ctl.freeQueueFull(), true);

  // Kịch bản: báo đúng lý do Free
  const env = makeEnv({ ctl, checkedLocal: f => f });
  const r = runCard({ cards: [{ id: 'c', type: 'yt', mode: 'queue', videoId: id(20), title: 't', label: 't' }] }, 'c', env);
  assert.strictEqual(r.reason, 'FREE'); assert.strictEqual(r.msg, G.freeMsg('queue'));

  // Điện thoại
  const srv = new KaraokeServer({ ctl, settings, store, webDir: path.join(__dirname, '..', 'web'), uiDir: path.join(__dirname, '..', 'renderer') });
  const port = await srv.listen();
  const post = async (p, b) => { const x = await fetch('http://127.0.0.1:' + port + p, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + settings.token, 'x-device': 'T' }, body: JSON.stringify(b) }); return { s: x.status, b: await x.json() }; };
  let h = await post('/api/queue', { videoId: id(30), title: 'x', force: true });
  assert.strictEqual(h.s, 409); assert.strictEqual(h.b.error.code, 'FREE_QUEUE_LIMIT'); assert.strictEqual(h.b.error.message, G.freeMsg('queue'));
  ctl.sung.record({ videoId: id(40), title: 'đã hát', channel: '', durationSec: 100, source: 'USER' }, Date.now());
  const sid = ctl.sungList()[0]; assert(sid, 'có bài đã hát');
  h = await post('/api/sung/' + encodeURIComponent(sid.id) + '/add', {});
  assert.strictEqual(h.b.error.code, 'FREE_QUEUE_LIMIT');

  // Phát ngay không bị chặn, hàng chờ giữ nguyên
  assert.strictEqual(ctl.playYoutubeNow(id(50), 'ngay', '', 100), 0); assert.strictEqual(ctl.current.videoId, id(50)); assert.strictEqual(ctl.queue.length, 7);
  // ⏮ đưa bài đang hát về hàng đợi, không bị chặn và không mất bài
  ctl.pos = 0; assert.strictEqual(ctl.previous(), true); assert.strictEqual(ctl.queue.length, 8);
  // Lặp danh sách: hết bài thì về cuối hàng, không bị chặn
  ctl.setRepeatList(true); const before = ctl.queue.length, sung = ctl.current.videoId; ctl.current.source = 'USER';
  ctl.pos = 0; ctl.dur = 0; ctl.current.durationSec = 0; ctl.playerEvent('ended', ctl.current.itemId);
  assert.strictEqual(ctl.queue.length, before); assert.strictEqual(ctl.queue[ctl.queue.length - 1].videoId, sung, 'bài hát xong về cuối hàng');
  // Hát bớt thì thêm tiếp được
  ctl.setRepeatList(false);
  while (ctl.queue.length > 6) ctl.remove(ctl.queue[ctl.queue.length - 1].itemId);
  assert.strictEqual(before, 8); assert.strictEqual(add(60), 1); assert.strictEqual(add(61), 3);
  // Pro / dùng thử: không giới hạn
  free = false; for (let n = 70; n < 80; n++) assert.strictEqual(add(n), 1);
  assert(ctl.queue.length > 7);
  // main.js có gắn giới hạn vào controller
  const main = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
  assert(/ctl\.queueLimit = /.test(main) && /ctl\.on\('limit'/.test(main));
  srv.close();
  console.log('queue-limit-test OK');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

'use strict';
// U13.1a — cắt đoạn phát bài TRONG MÁY của hàng đợi (lõi controller): setTrim, bắt đầu ở điểm vào, hết ở điểm ra, lặp/restart/tua trong đoạn, lưu-khôi phục, bài YouTube không đổi.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { Store, Settings } = require('../main/store');
const { Controller, itemJson } = require('../main/controller');
const resolver = require('../main/resolver');

function wav(sec) {
  const sr = 8000, n = sr * sec, b = Buffer.alloc(44 + n);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34);
  b.write('data', 36); b.writeUInt32LE(n, 40); b.fill(128, 44);
  return b;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-trim-'));
  const mk = n => { const f = path.join(root, n); fs.writeFileSync(f, wav(30)); return f; };
  const f1 = mk('a.wav'), f2 = mk('b.wav'), f3 = mk('c.wav');
  resolver.resolve = async () => { throw new Error('không gọi yt-dlp cho file trong máy'); };
  const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-trim-s-'))), settings = new Settings(store); settings.seedAutoplay = false;
  const ctl = new Controller(settings, store, path.join(__dirname, '..', 'main', 'seed.json'));
  const cmds = []; ctl.on('player', c => cmds.push(c)); ctl.attachPlayer(true);
  const lastLoad = () => cmds.filter(c => c.type === 'load').pop(), lastSeek = () => cmds.filter(c => c.type === 'seek').pop();

  // --- không cắt gì: y như cũ (R2)
  assert.equal(ctl.addLocalFromTv(f1, false), 0); await sleep(30);
  let load = lastLoad(); assert.equal(load.startMs, 0); assert.ok(!('trimOutMs' in load), 'không cắt thì không kèm trimOutMs');
  ctl.playerEvent('started', load.key); assert.ok(!('trim' in itemJson(ctl.current)), 'không cắt thì JSON không có trim');
  assert.equal(ctl.addLocalFromTv(f2, false), 1); assert.equal(ctl.addLocalFromTv(f3, false), 1);
  const [q2, q3] = ctl.queue;

  // --- setTrim: bài đang chờ
  assert.deepStrictEqual(ctl.setTrim('khong-co', { in: 1 }), { ok: false, reason: 'NOTFOUND' });
  let r = ctl.setTrim(q2.itemId, { in: '5', out: 12.5 }); assert.deepStrictEqual(r, { ok: true, trim: { in: 5, out: 12.5 } });
  assert.deepStrictEqual(itemJson(q2).trim, { in: 5, out: 12.5 });
  assert.deepStrictEqual(ctl.setTrim(q2.itemId, { in: 10, out: 10.01 }).trim, { in: 10, out: 10.1 }, 'điểm ra sát điểm vào bị đẩy ra MIN_LEN');
  assert.deepStrictEqual(ctl.setTrim(q2.itemId, { in: 'abc', out: -3 }), { ok: true, trim: null }, 'giá trị lạ -> phát cả bài');
  assert.deepStrictEqual(ctl.setTrim(q2.itemId, { in: 5, out: 12.5 }).trim, { in: 5, out: 12.5 });
  assert.deepStrictEqual(ctl.setTrim(q3.itemId, { out: 20 }).trim, { out: 20 }, 'chỉ điểm ra');
  assert.deepStrictEqual(ctl.setTrim(q3.itemId, {}).trim, null, 'rỗng = bỏ cắt');
  // bài YouTube không cắt được
  ctl.add('dQw4w9WgXcQ', 'Bài YT', 'k', 200, 'TV', 'end', true); const yt = ctl.queue[ctl.queue.length - 1];
  assert.deepStrictEqual(ctl.setTrim(yt.itemId, { in: 5 }), { ok: false, reason: 'NOLOCAL' }); assert.ok(!('trim' in itemJson(yt)));
  ctl.remove ? ctl.remove(yt.itemId) : ctl.queue.pop();

  // --- lưu / khôi phục hàng đợi giữ đoạn cắt
  const saved = store.get('queue', []); assert.deepStrictEqual(saved.find(o => o.localPath === f2).trim, { in: 5, out: 12.5 });
  const ctl2 = new Controller(settings, store, path.join(__dirname, '..', 'main', 'seed.json')); ctl2.restore();
  assert.deepStrictEqual(ctl2.queue.find(i => i.local === f2).trim, { in: 5, out: 12.5 }); assert.equal(ctl2.queue.find(i => i.local === f3).trim, null);

  // --- sang bài có cắt: bắt đầu ở điểm vào (fade-in như đầu bài), kèm trimOutMs
  ctl.skip(); await sleep(30);
  load = lastLoad(); assert.equal(load.src.local, f2); assert.equal(load.startMs, 5000); assert.equal(load.trimOutMs, 12500); assert.equal(load.fadeInMs, ctl.fadeInMs(), 'vào đúng điểm vào = đầu đoạn thì vẫn fade-in như đầu bài');
  ctl.playerEvent('started', load.key); assert.equal(ctl.state, 'PLAYING');

  // --- tới điểm ra -> sang bài kế (lưới an toàn theo vị trí); bài kế không cắt -> bắt đầu từ 0
  ctl.playerEvent('pos', load.key, 11000, 30000); assert.equal(ctl.current.local, f2, 'chưa tới điểm ra');
  ctl.playerEvent('pos', load.key, 12600, 30000); await sleep(30);
  assert.equal(ctl.current.local, f3); load = lastLoad(); assert.equal(load.src.local, f3); assert.equal(load.startMs, 0); assert.ok(!('trimOutMs' in load));

  // --- lặp: về điểm vào, không sang bài khác; restart cũng về điểm vào; tua kẹp trong đoạn
  ctl.setTrim(ctl.current.itemId, { in: 4, out: 9 }); ctl.playerEvent('started', load.key);
  ctl.setRepeat(true); ctl.playerEvent('pos', load.key, 9100, 30000);
  assert.equal(ctl.current.local, f3); assert.equal(lastSeek().ms, 4000); assert.equal(ctl.pos, 4000);
  ctl.restart(); assert.equal(lastSeek().ms, 4000);
  ctl.seekTo(1000); assert.equal(lastSeek().ms, 4000, 'tua trước điểm vào bị kẹp'); ctl.seekTo(25000); assert.equal(lastSeek().ms, 8500, 'tua sau điểm ra bị kẹp');
  ctl.setRepeat(false);

  // --- đặt đoạn cắt cho bài ĐANG phát: đang nghe trước điểm vào mới thì tua tới điểm vào
  ctl.pos = 1500; ctl.setTrim(ctl.current.itemId, { in: 6, out: 20 }); assert.equal(lastSeek().ms, 6000);
  // bỏ cắt khi đang phát: không tua, phát tiếp bình thường
  const nseek = cmds.filter(c => c.type === 'seek').length; ctl.setTrim(ctl.current.itemId, {}); assert.equal(cmds.filter(c => c.type === 'seek').length, nseek);
  ctl.playerEvent('pos', load.key, 29000, 30000); assert.equal(ctl.current.local, f3, 'không cắt thì không tự sang bài ở giữa bài');

  console.log('queue-trim-test (13.1a lõi): OK');
})().catch(e => { console.error(e); process.exit(1); });

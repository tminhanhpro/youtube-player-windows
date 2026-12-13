'use strict';
// U13.2a — danh sách «ĐÃ HÁT» (lõi): ghi khi bắt đầu phát, tối đa 100, không nhân đôi, lưu/khôi phục, thêm lại vào hàng đợi, xoá, không lộ đường dẫn file
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { Store, Settings } = require('../main/store');
const { Controller, itemJson } = require('../main/controller');
const { SungList, rowJson, normRow, CAP } = require('../main/sung');
const resolver = require('../main/resolver');
const SR = require('../main/settingsreset');

function wav(sec) {
  const sr = 8000, n = sr * sec, b = Buffer.alloc(44 + n);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34);
  b.write('data', 36); b.writeUInt32LE(n, 40); b.fill(128, 44);
  return b;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const mkStore = () => new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-sung-s-')));

(async () => {
  // ---- phần thuần: SungList
  {
    const st = mkStore(), L = new SungList(st); L.load();
    assert.equal(L.count, 0); assert.deepStrictEqual(L.list(), []);
    assert.equal(L.record(null), null); assert.equal(L.record({ title: 'x' }), null, 'thiếu videoId -> bỏ');
    const a = L.record({ videoId: 'AAAAAAAAAAA', title: 'Bài A', channel: 'K', durationSec: 200 }, 1000);
    assert.equal(a.local, null); assert.equal(a.trim, null); assert.equal(a.at, 1000);
    L.record({ videoId: 'BBBBBBBBBBB', title: 'Bài B', channel: 'K', durationSec: 100 }, 2000);
    assert.deepStrictEqual(L.list().map(r => r.title), ['Bài B', 'Bài A'], 'mới nhất ở đầu');
    const again = L.record({ videoId: 'AAAAAAAAAAA', title: 'Bài A (đổi tên)', channel: 'K', durationSec: 200 }, 3000);
    assert.equal(again.id, a.id, 'hát lại cùng bài giữ nguyên id'); assert.equal(L.count, 2, 'không nhân đôi');
    assert.deepStrictEqual(L.list().map(r => r.title), ['Bài A (đổi tên)', 'Bài B'], 'bài hát lại lên đầu');
    // bài trong máy: đường dẫn không lộ ra JSON, có trim
    const lc = L.record({ videoId: 'local-1', title: 'File', channel: 'Trong máy', durationSec: 0, local: 'C:\\nhac\\a.mp3', trim: { in: 5, out: 20 } }, 4000);
    const j = L.list()[0]; assert.equal(j.local, true); assert.deepStrictEqual(j.trim, { in: 5, out: 20 });
    assert.ok(!JSON.stringify(j).includes('nhac'), 'JSON không chứa đường dẫn file'); assert.ok(!('localPath' in j) && !('path' in j));
    assert.deepStrictEqual(rowJson(lc), j);
    // bài YouTube không có trim dù truyền vào
    const yt = L.record({ videoId: 'CCCCCCCCCCC', title: 'C', trim: { in: 3 } }, 5000); assert.equal(yt.trim, null); assert.ok(!('trim' in rowJson(yt)));
    // trần 100
    for (let i = 0; i < 130; i++) L.record({ videoId: 'v' + i, title: 'T' + i }, 6000 + i);
    assert.equal(L.count, CAP); assert.equal(L.list()[0].title, 'T129'); assert.equal(L.list()[CAP - 1].title, 'T30', 'bài cũ nhất bị cắt');
    // lưu / khôi phục (+ dòng hỏng bị bỏ)
    st.flush(); const L2 = new SungList(new Store(path.dirname(st.file))); L2.load();
    assert.equal(L2.count, CAP); assert.equal(L2.list()[0].title, 'T129');
    const bad = mkStore(); bad.set('sung', [null, 5, { title: 'thiếu mã' }, { videoId: 'ok1', title: 'Tốt', trim: { in: 9 }, local: 'D:\\x.mp3', at: 'abc' }, { videoId: 'ok2', title: 'YT', local: 3 }]);
    const L3 = new SungList(bad); L3.load(); assert.equal(L3.count, 2); assert.equal(L3.list()[0].atEpochMs, 0); assert.deepStrictEqual(L3.list()[0].trim, { in: 9 });
    assert.equal(L3.list()[1].local, false);
    const none = mkStore(); none.set('sung', 'hỏng'); const L4 = new SungList(none); L4.load(); assert.equal(L4.count, 0, 'dữ liệu lạ -> rỗng, không ném lỗi');
    // xoá
    const v0 = L.ver; assert.equal(L.remove('khong-co'), false); assert.equal(L.ver, v0);
    const id = L.list()[0].id; assert.equal(L.remove(id), true); assert.equal(L.count, CAP - 1); assert.ok(L.ver > v0);
    assert.equal(L.clear(), CAP - 1); assert.equal(L.count, 0); assert.equal(L.clear(), 0);
    assert.equal(normRow({ videoId: 'x'.repeat(500), title: 'y'.repeat(900) }).title.length, 500);
  }

  // ---- «Về mặc định» không đụng tới danh sách
  assert.ok(SR.KEPT.includes('sung') && !SR.KEYS.includes('sung'));

  // ---- trong Controller
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-sung-'));
  const mk = n => { const f = path.join(root, n); fs.writeFileSync(f, wav(30)); return f; };
  const f1 = mk('a.wav'), f2 = mk('b.wav');
  resolver.resolve = async () => { throw new Error('không gọi yt-dlp cho file trong máy'); };
  resolver.meta = async () => null;
  const store = mkStore(), settings = new Settings(store); settings.seedAutoplay = false; settings.restoreQueue = false;
  const ctl = new Controller(settings, store, path.join(__dirname, '..', 'main', 'seed.json'));
  const cmds = []; ctl.on('player', c => cmds.push(c)); ctl.attachPlayer(true);
  const lastLoad = () => cmds.filter(c => c.type === 'load').pop();
  let sungEvents = 0; ctl.on('sung', () => sungEvents++);
  ctl.start();   // restoreQueue tắt: danh sách «Đã hát» vẫn được nạp
  assert.equal(ctl.snapshot().sungCount, 0); const v0 = ctl.snapshot().sungVer;

  // chưa 'started' thì chưa ghi
  assert.equal(ctl.addLocalFromTv(f1, false), 0); await sleep(30);
  let load = lastLoad(); assert.equal(ctl.sungList().length, 0, 'mới nạp bài, chưa phát được thì chưa tính là đã hát');
  ctl.playerEvent('started', load.key); assert.equal(ctl.sungList().length, 1); assert.equal(sungEvents, 1);
  assert.equal(ctl.snapshot().sungCount, 1); assert.ok(ctl.snapshot().sungVer > v0);
  const row = ctl.sungList()[0]; assert.equal(row.local, true); assert.equal(row.title, 'a'); assert.ok(row.atEpochMs > 0);
  ctl.playerEvent('started', load.key); assert.equal(ctl.sungList().length, 1, 'báo started lần nữa không ghi thêm');
  // lặp lại bài: không ghi thêm
  ctl.setRepeat(true); ctl.playerEvent('ended', load.key); assert.equal(ctl.sungList().length, 1); ctl.setRepeat(false);
  // bài YouTube (không cần mạng: dùng trình phát giả)
  ctl.add('dQw4w9WgXcQ', 'Bài YT', 'Kênh', 200, 'TV', 'end', true);
  ctl.skip(); await sleep(30); assert.equal(ctl.current.videoId, 'dQw4w9WgXcQ');
  ctl.state = 'RESOLVING'; ctl.playerEvent('started', ctl.current.itemId);   // trình phát YouTube giả báo đã chạy
  assert.deepStrictEqual(ctl.sungList().map(r => r.title), ['Bài YT', 'a']);

  // bài gợi ý tự động (SEED) không tính là «đã hát»
  const seedItem = { itemId: 's', videoId: 'SEEDSEEDSEE', title: 'Gợi ý', source: 'SEED' };
  const before = ctl.sungList().length; ctl.current = seedItem; ctl.state = 'RESOLVING'; ctl.playerEvent('started', 's');
  assert.equal(ctl.sungList().length, before, 'bài gợi ý không ghi');

  // ---- lưu rồi nạp lại ở lần mở sau (kể cả khi tắt «khôi phục hàng đợi»)
  store.flush();
  const ctl2 = new Controller(settings, new Store(path.dirname(store.file)), path.join(__dirname, '..', 'main', 'seed.json')); ctl2.sung.load();
  assert.deepStrictEqual(ctl2.sungList().map(r => r.title), ['Bài YT', 'a']);

  // ---- thêm lại vào hàng đợi
  ctl.queue.length = 0; ctl.current = null; ctl.state = 'IDLE';
  const idYt = ctl.sungList().find(r => r.title === 'Bài YT').id, idLocal = ctl.sungList().find(r => r.title === 'a').id;
  assert.deepStrictEqual(ctl.sungAdd('khong-co', 'end'), { ok: false, reason: 'NOTFOUND' });
  ctl.setTrim; // (đã kiểm ở queue-trim-test)
  ctl.sung.rows.find(r => r.id === idLocal).trim = { in: 4, out: 9 };
  let r = ctl.sungAdd(idLocal, 'end'); assert.equal(r.ok, true); assert.equal(r.item.local, true); await sleep(30);
  assert.ok(ctl.current && ctl.current.local === f1, 'hàng đợi trống -> phát luôn'); assert.deepStrictEqual(ctl.current.trim, { in: 4, out: 9 }, 'giữ đoạn cắt đã đặt');
  assert.equal(lastLoad().startMs, 4000);
  r = ctl.sungAdd(idYt, 'end'); assert.equal(r.ok, true); assert.equal(ctl.queue.length, 1);
  assert.deepStrictEqual(ctl.sungAdd(idYt, 'end'), { ok: false, reason: 'DUPLICATE' }, 'đã có trong hàng đợi');
  r = ctl.sungAdd(idLocal, 'next'); assert.equal(r.ok, true); assert.equal(ctl.queue[0].local, f1, 'next = lên đầu hàng đợi');
  // file đã bị xoá / đổi chỗ
  fs.unlinkSync(f1); assert.deepStrictEqual(ctl.sungAdd(idLocal, 'end'), { ok: false, reason: 'MISSING' });
  // hàng đợi đầy
  ctl.queue.length = 0; for (let i = 0; i < 200; i++) ctl.queue.push({ itemId: 'q' + i, videoId: 'Q' + i, title: 'q', status: 'PENDING' });
  assert.deepStrictEqual(ctl.sungAdd(idYt, 'end'), { ok: false, reason: 'FULL' }); ctl.queue.length = 0;

  // ---- xoá
  const ev = sungEvents; assert.equal(ctl.sungRemove('khong-co'), false); assert.equal(ctl.sungRemove(idYt), true); assert.ok(sungEvents > ev);
  assert.equal(ctl.sungList().some(r => r.id === idYt), false);
  assert.ok(ctl.sungClear() >= 1); assert.deepStrictEqual(ctl.sungList(), []); assert.equal(ctl.sungClear(), 0);
  assert.equal(ctl.snapshot().sungCount, 0);
  ctl.stop();
  console.log('played-list-test OK');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

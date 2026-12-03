'use strict';
// GĐ14.10 — Tải bài YouTube làm clip LED (không cần Electron): DownloadQueue + yt-dlp giả + Clips THẬT.
// Kiểm: video:true luôn lấy bản hình dù cài đặt "chỉ tiếng", file chỉ-tiếng cũ thì tải lại bản hình, tải xong vào ô trống ĐẦU TIÊN của tab đang mở,
// tab đầy / tab bị xoá / chỉ có tiếng / tải lỗi / huỷ, bấm lại khi đang chờ, đã có file thì đặt ngay, nối main.js + dashboard, KARAOKE không có mục.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { DownloadLibrary } = require('../main/downloads');
const { DownloadQueue } = require('../main/downloader');
const { DownloadService } = require('../main/dlservice');
const { ClipDownloads } = require('../main/clipdl');
const { Clips } = require('../main/clips');
const FAKE = path.join(__dirname, 'fake-ytdlp.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const id = c => c.repeat(11);
const [V1, V2, V3, V4, V5, ERR, AUDONLY, HAVE, FULLV, GONE] = 'abcdefghij'.split('').map(id);
const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };

(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-clipdl-')), dir = path.join(root, 'Youtube Player'), logf = path.join(root, 'fake.log');
  fs.mkdirSync(dir, { recursive: true });
  const beh = { [ERR]: 'fail' };
  let mode = 'audio';   // cài đặt tải đang là "chỉ tiếng": clip LED vẫn phải lấy bản hình
  const lib = new DownloadLibrary(() => dir);
  const svc = new DownloadService({
    settings: { dlDir: dir, get dlMode() { return mode; }, set dlMode(v) { mode = v; } }, musicDir: root,
    tools: () => ({ ytdlp: process.execPath, prefix: [FAKE], deno: null, ffmpeg: 'C:\\ffmpeg.exe', env: { FAKE_BEHAVIOR: JSON.stringify(beh), FAKE_LOG: logf } })
  });
  // DownloadService tự dựng library riêng: dùng chính library của nó
  const L = svc.library;
  const clips = new Clips(mem());
  const [t1, t2, t3] = clips.list().tabs.map(t => t.id);
  const results = [];
  const cd = new ClipDownloads({ clips, library: L, start: it => svc.startVideo(it), onResult: r => results.push(r) });
  svc.queue.on('done', j => cd.onDone(j));
  svc.on('update', j => { if (j.status === 'error') cd.onFail(j); else if (j.status === 'canceled') cd.onCancel(j); });
  const idle = () => new Promise(r => svc.queue.once('idle', r));
  const runs = i => fs.existsSync(logf) ? fs.readFileSync(logf, 'utf8').split('\n').filter(Boolean).map(JSON.parse).filter(r => r.start && r.id === i) : [];
  const slotNames = t => clips.getTab(t).slots.map(c => c && c.name);

  // 1) cài đặt "chỉ tiếng" nhưng clip LED vẫn tải bản hình; tải xong vào ô trống ĐẦU TIÊN của tab đang mở
  clips.clipFill(t2, 0, [(() => { const p = path.join(dir, 'x.mp4'); fs.writeFileSync(p, 'x'.repeat(2000)); return p; })()]);   // ô 0 của tab 2 đã có clip
  let r = cd.request({ videoId: V1, title: 'Nền hoa đào  tết' }, t2);
  assert.deepEqual([r.ok, r.state], [true, 'queued']);
  await idle();
  const a = runs(V1)[0].args;
  assert.ok(a.includes('--merge-output-format') && !(a[a.indexOf('-f') + 1] === 'ba[ext=m4a]/ba/b'), 'dù cài đặt là chỉ tiếng vẫn lấy bản hình: ' + a[a.indexOf('-f') + 1]);
  assert.ok(L.fileFor(V1).endsWith('.mp4'));
  assert.equal(results.length, 1); const res = results[0];
  assert.deepEqual([res.ok, res.placed, res.tabId, res.tabName, res.index, res.name], [true, true, t2, clips.getTab(t2).name, 1, 'Nền hoa đào tết'], 'vào ô trống đầu tiên (ô 1, vì ô 0 đã có) của tab đang mở');
  assert.equal(clips.getTab(t2).slots[1].type, 'local'); assert.equal(clips.getTab(t2).slots[1].file, L.fileFor(V1)); assert.equal(clips.getTab(t1).count, 0, 'tab khác không bị đụng');
  // lưới có ô trống ở giữa: lần sau lấp ô trống đầu tiên
  clips.clipClear(t2, 0);
  cd.request({ videoId: V2, title: 'Bài hai' }, t2); await idle();
  assert.equal(results.at(-1).index, 0, 'ô 0 trống lại thì lấp ô 0 trước'); assert.equal(clips.getTab(t2).slots[0].name, 'Bài hai');

  // 2) đã có file hình: đặt ngay, không tải lại
  const before = fs.existsSync(logf) ? fs.readFileSync(logf, 'utf8').length : 0;
  { const p = path.join(dir, 'Có sẵn [' + HAVE + '].mp4'); fs.writeFileSync(p, 'x'.repeat(4000)); await svc.rescan(); }
  r = cd.request({ videoId: HAVE, title: 'Có sẵn' }, t1);
  assert.deepEqual([r.ok, r.state], [true, 'placed']); assert.equal(results.at(-1).ok, true); assert.equal(results.at(-1).tabId, t1); assert.equal(results.at(-1).index, 0);
  assert.equal(fs.existsSync(logf) ? fs.readFileSync(logf, 'utf8').length : 0, before, 'không chạy yt-dlp');

  // 3) file chỉ có tiếng cũ -> tải lại bản hình (không dùng file tiếng)
  { const p = path.join(dir, 'Chỉ tiếng [' + AUDONLY + '].m4a'); fs.writeFileSync(p, 'x'.repeat(4000)); await svc.rescan(); }
  assert.equal(L.info(AUDONLY).kind, 'audio');
  r = cd.request({ videoId: AUDONLY, title: 'Chỉ tiếng' }, t1); assert.equal(r.state, 'queued', 'file tiếng không đủ làm clip: tải bản hình');
  await idle(); assert.equal(L.info(AUDONLY).kind, 'video'); assert.equal(results.at(-1).ok, true); assert.equal(results.at(-1).index, 1);

  // 4) bấm lại khi đang chờ -> không tải hai lần, đổi tab đích; huỷ thì quên
  r = cd.request({ videoId: V3, title: 'Ba' }, t1); assert.equal(r.state, 'queued');
  r = cd.request({ videoId: V4, title: 'Bốn' }, t1);
  r = cd.request({ videoId: V4, title: 'Bốn' }, t3); assert.equal(r.state, 'already');
  await idle();
  assert.equal(runs(V4).length >= 1 && runs(V4).filter(x => x.start).length <= 2, true);
  assert.equal(results.filter(x => x.videoId === V4).length, 1, 'chỉ một kết quả'); assert.equal(results.filter(x => x.videoId === V4)[0].tabId, t3, 'theo tab bấm sau cùng');
  // huỷ khi đang chờ
  const n0 = results.length;
  svc.queue.enqueue([{ videoId: V5 }]); // job khác đang chạy trước nó
  cd.request({ videoId: V5, title: 'Năm' }, t1); svc.cancel(V5); await idle(); await sleep(50);
  assert.equal(results.length, n0, 'huỷ thì không báo kết quả'); assert.equal(cd.pending.has(V5), false);

  // 5) tải lỗi -> báo một lần
  r = cd.request({ videoId: ERR, title: 'Lỗi' }, t1); await idle(); await sleep(50);
  assert.deepEqual([results.at(-1).ok, results.at(-1).reason, results.at(-1).name], [false, 'FAILED', 'Lỗi']); assert.equal(cd.pending.size, 0);

  // 6) tab đầy: không rải sang tab khác; file vẫn còn nên bấm lại là đặt ngay (không tải lại)
  for (let i = 0; i < 12; i++) if (!clips.getTab(t3).slots[i]) { const p = path.join(dir, 'f' + i + '.mp4'); fs.writeFileSync(p, 'x'.repeat(2000)); clips.clipSet(t3, i, { type: 'local', file: p }); }
  assert.equal(clips.firstEmpty(t3), -1);
  r = cd.request({ videoId: V2, title: 'Bài hai' }, t3);   // V2 đã tải ở bước 1
  assert.deepEqual([r.state, results.at(-1).ok, results.at(-1).reason, results.at(-1).tabName], ['placed', false, 'FULL', clips.getTab(t3).name]);
  clips.clipClear(t3, 7); r = cd.request({ videoId: V2, title: 'Bài hai' }, t3);
  assert.equal(results.at(-1).ok, true); assert.equal(results.at(-1).index, 7, 'xoá bớt một ô rồi bấm lại là vào đúng ô trống đó, không tải lại');

  // 7) tab đích đã bị xoá: dùng tab đầu tiên còn ô trống; không còn tab nào trống -> NO_TAB
  const T = clips.tabAdd('Tạm').tab.id; r = cd.request({ videoId: V1, title: 'Hoa đào' }, T); clips.tabRemove(T);
  // (V1 đã tải: đặt ngay vào tab T trước khi bị xoá) -> kiểm riêng bằng tab id lạ
  r = cd.request({ videoId: V1, title: 'Hoa đào' }, 'tGhost12345'); assert.equal(results.at(-1).ok, true); assert.equal(results.at(-1).tabId, t1, 'tab lạ -> tab đầu tiên còn ô trống');
  for (const tb of [t1, t2]) for (let i = 0; i < 12; i++) if (!clips.getTab(tb).slots[i]) clips.clipSet(tb, i, { type: 'local', file: L.fileFor(V1) });
  r = cd.request({ videoId: V1, title: 'Hoa đào' }, 'tGhost12345'); assert.equal(results.at(-1).reason, 'NO_TAB');

  // 8) dữ liệu xấu / giới hạn
  for (const bad of [null, {}, { videoId: '' }, { videoId: 'quá ngắn' }, { videoId: '../../etc/passwd' }]) assert.equal(cd.request(bad, t1).reason, 'BAD');
  assert.equal(new ClipDownloads({ clips, library: L, start() { throw new Error('x'); } }).request({ videoId: V1 }, t1).reason, 'ERROR');
  const c2 = new ClipDownloads({ clips, library: L, start: () => ({ added: ['x'], have: [], queued: [], bad: 0 }) });
  for (let i = 0; i < 50; i++) c2.request({ videoId: String(i).padStart(11, 'z') }, t1);
  assert.equal(c2.request({ videoId: 'newwwwwwwww' }, t1).reason, 'BUSY', 'tối đa 50 bài chờ');
  assert.equal(c2.request({ videoId: String(3).padStart(11, 'z') }, t1).ok, true, 'bài đã chờ thì vẫn cho đổi tab đích');
  cd.onDone(null); cd.onFail(undefined); cd.onCancel({}); cd.onDone({ id: 'khongco12345' });

  // 9) hàng tải: video:true không đổi cách tải thường
  const q = new DownloadQueue({ library: new DownloadLibrary(() => dir), getDir: () => dir, getMode: () => 'audio', tools: () => ({ ytdlp: process.execPath, prefix: [FAKE], deno: null, ffmpeg: null, env: { FAKE_LOG: logf } }) });
  q.enqueue([{ videoId: id('p'), title: 'Tiếng' }]); const jn = q.snapshot().jobs[0]; assert.equal(jn.mode, 'video', 'job mới mặc định hiển thị video; chế độ thật chốt lúc chạy');
  await new Promise(r => q.once('idle', r)); assert.equal(q.snapshot().jobs[0].mode, 'audio', 'tải thường vẫn theo cài đặt chỉ tiếng');
  q.enqueue([{ videoId: id('q'), video: true }]); await new Promise(r => q.once('idle', r)); assert.equal(q.snapshot().jobs.find(j => j.id === id('q')).mode, 'video');

  // 10) nối main.js + dashboard (R1, R11)
  const main = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
  assert.ok(/new ClipDownloads\(\{[\s\S]*start: it => dl\.startVideo\(it\)/.test(main) && main.includes("dl.queue.on('done', j => clipdl.onDone(j))"), 'main nối ClipDownloads với hàng tải');
  const m = main.slice(main.indexOf('clipFromYoutube:'), main.indexOf('clipThumbs:'));
  assert.ok(m.includes("settings.uiMode === 'KARAOKE'") && !/ctl\.|mixer\./.test(m), 'KARAOKE từ chối; không đụng nhạc/Bàn LED');
  const ui = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'dashboard.js'), 'utf8');
  assert.ok(ui.includes("uiMode !== 'KARAOKE' ? [{ icon: 'download', label: 'Tải về làm clip LED'"), 'menu chỉ có ở FULL/KMIX (R1: KARAOKE giữ nguyên)');
  console.log('clipdl-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

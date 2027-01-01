'use strict';
// K12 — bản Free: kho tải tối đa 10 bài, tính cả bài đang chờ tải; tải hàng loạt chỉ nhận đủ số còn lại.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { Store, Settings } = require('../main/store');
const { DownloadService } = require('../main/dlservice');
const { ClipDownloads } = require('../main/clipdl');
const G = require('../main/licensegate');
const id = n => 'vid_abcd' + String(n).padStart(3, '0');
const items = (a, b) => Array.from({ length: b - a }, (_, i) => ({ videoId: id(a + i), title: 'Bài ' + (a + i) }));

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dlim-'));
const store = new Store(path.join(root, 'ud')), settings = new Settings(store);
let free = true; const notices = [];
const svc = new DownloadService({ settings, musicDir: path.join(root, 'm'), getLimit: () => G.limit({ locked: free }, 'downloads'), tools: () => ({ ytdlp: null }) });
svc.queue._pump = () => {};   // giữ bài ở trạng thái chờ, không chạy yt-dlp
svc.on('limit', n => notices.push(n));
for (let i = 0; i < 4; i++) { const file = path.join(root, i + '.mp4'); fs.writeFileSync(file, Buffer.alloc(200000)); svc.library.map.set(id(i), { path: file, kind: 'video' }); }   // đã có 4 bài

let r = svc.start({ type: 'ids', items: items(0, 20) });
assert.deepStrictEqual([r.have, r.added, r.blocked], [4, 6, 10]); assert.strictEqual(r.message, G.freeMsg('downloads'));
r = svc.start({ type: 'ids', items: items(30, 31) });
assert.deepStrictEqual([r.added, r.blocked], [0, 1], 'bài đang chờ cũng chiếm chỗ');
r = svc.start({ type: 'ids', items: items(4, 6) });
assert.deepStrictEqual([r.queued, r.blocked], [2, undefined], 'bài đang chờ bấm lại không bị báo hết chỗ');
assert.deepStrictEqual(notices, ['downloads', 'downloads']);
// Tải làm clip LED cũng tính
const clip = new ClipDownloads({ library: svc.library, clips: {}, start: it => svc.startVideo(it) });
assert.strictEqual(clip.request({ videoId: id(40), title: 'x' }, 't').reason, 'FREE'); assert.strictEqual(clip.pending.size, 0);
// Xoá file thì có chỗ lại
fs.unlinkSync(path.join(root, '0.mp4')); assert.deepStrictEqual([svc.start({ type: 'ids', items: items(35, 36) }).added], [1]);
// Huỷ bớt thì tải tiếp được
svc.cancel(id(4)); r = svc.start({ type: 'ids', items: items(40, 42) }); assert.deepStrictEqual([r.added, r.blocked], [1, 1]);
free = false; r = svc.start({ type: 'ids', items: items(50, 80) }); assert.deepStrictEqual([r.added, r.blocked], [30, undefined]);
assert(/getLimit: \(\) => freeLimit\('downloads'\)/.test(fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8')));
console.log('download-limit-test OK');
process.exit(0);

'use strict';
// GĐ20.6 (node) — "Về mặc định": main/settingsreset.js (logic thuần) + Store.remove + main.js:
//  1) danh sách khoá cố định: không trùng, mỗi khoá có getter trong Settings, KHÔNG khoá nào thuộc danh sách GIỮ (decks, clips, tplUser, tplEvent, kmix, ledMaps, hàng đợi, token...);
//  2) reset: mọi khoá trong danh sách về đúng mặc định (đọc qua Settings), dữ liệu người dùng giữ y nguyên từng byte; khoá chưa đặt thì không đếm;
//  3) Store thật: xoá khoá rồi ghi file thì khoá biến mất khỏi settings.json;
//  4) luồng: không có gì để đặt lại -> không hỏi/không ghi; Huỷ -> không đổi gì, không ghi sao lưu; sao lưu lỗi -> KHÔNG đặt lại; thành công -> sao lưu đủ giá trị cũ rồi mới bỏ khoá; bấm dồn -> BUSY;
//  5) lời xác nhận; main.js nối đúng; điện thoại (server.js) không có đường nào.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const SR = require('../main/settingsreset'), P = require('../main/project');
const { Store, Settings } = require('../main/store');
const same = (a, b, m) => assert.deepStrictEqual(a, b, m);
const clone = v => JSON.parse(JSON.stringify(v));
const mem = init => { const m = {}; for (const k of Object.keys(init || {})) m[k] = clone(init[k]); return { get: (k, d) => (m[k] === undefined ? d : clone(m[k])), set: (k, v) => { m[k] = v === undefined ? undefined : clone(v); }, remove: k => { delete m[k]; }, raw: m }; };

// 1) danh sách cố định
assert.equal(new Set(SR.KEYS).size, SR.KEYS.length, 'khoá không trùng');
same(SR.KEYS.length, SR.GROUPS.reduce((n, g) => n + g.keys.length, 0));
for (const k of SR.KEYS) assert.ok(Object.getOwnPropertyDescriptor(Settings.prototype, k), 'Settings có getter cho ' + k);
for (const k of SR.KEPT) assert.ok(!SR.KEYS.includes(k), k + ' phải được GIỮ, không nằm trong danh sách đặt lại');
for (const k of ['decks', 'clips', 'tplUser', 'tplEvent', 'kmix', 'ledMaps']) { assert.ok(SR.KEPT.includes(k)); assert.ok(P.KEYS.includes(k), 'đúng 6 khoá dữ liệu của dự án'); }
for (const k of ['volume', 'token', 'uiMode', 'projectRecent']) assert.ok(!SR.KEYS.includes(k), k + ' không bị đặt lại');
for (const k of ['duckLevel', 'audioSink', 'ledCanvas', 'stingers', 'tbarSlots', 'quickPlayFx', 'ftbSec', 'masterLock']) assert.ok(SR.KEYS.includes(k), 'phải có ' + k + ' (plan 20.6)');

// 2) reset
const NONDEF = { duckLevel: 50, sfxDuck: true, fadeInSec: 7, fadeOutSec: 9, masterLock: true, audioSink: 'dev-abc', previewSink: 'dev-xyz', previewMonitor: true,
  quickPlayFx: 'cut', quickPlaySec: 3, ftbSec: 6, tbarSlots: [{ fx: 'merge', ms: 1500, dir: 'up' }, { fx: 'wipe', ms: 900, dir: 'down' }, { fx: 'fade', ms: 400, dir: 'left' }, { fx: 'cubezoom', ms: 2000, dir: 'right' }], tbarActive: 2, ledAutoK: false,
  stingers: [{ file: 'C:\\s1.webm', cutMs: 900 }, { file: '', cutMs: 500 }], ledCanvas: { mode: 'custom', w: 1280, h: 384 }, ledMapActive: 'm1', ledTestCab: { w: 200, h: 200 }, projectPack: true };
const DATA = { decks: [{ id: 'd1', name: 'Cưới', cards: [] }], clips: { tabs: [{ id: 't1', name: 'A', slots: [null] }] }, tplUser: [{ id: 'u1' }], tplEvent: { bride: 'Lan', groom: 'Minh' }, kmix: { x: 1 },
  ledMaps: [{ id: 'm1', name: 'Map 1', canvas: { w: 100, h: 50 }, zones: [] }], queue: { items: [1, 2] }, favs: ['a'], cats2: ['b'], localFiles: ['c'], token: 'tok', uiMode: 'KMIX', projectRecent: ['C:\\a.ytp.json'], theme: 'light', ledDrawerOpen: true, dlDir: 'D:\\x', backend: 'STREAM' };
{
  const st = mem({ ...NONDEF, ...DATA }), before = clone(st.raw), fresh = new Settings(mem({})), s = new Settings(st);
  same(Object.keys(SR.current(st)).sort(), Object.keys(NONDEF).sort(), 'current = đúng các khoá đang đặt trong danh sách');
  const n = SR.reset(st); assert.equal(n, Object.keys(NONDEF).length);
  for (const k of SR.KEYS) same(s[k], fresh[k], k + ' về đúng mặc định');
  for (const k of Object.keys(DATA)) same(st.raw[k], before[k], k + ' giữ nguyên');
  assert.equal(SR.reset(st), 0, 'chạy lại: không còn gì để bỏ');
  same(Object.keys(st.raw).sort(), Object.keys(DATA).sort(), 'chỉ còn đúng dữ liệu người dùng');
  // chỉ đặt vài khoá: chỉ đếm khoá đó; khoá chưa đặt không thành "đã đặt lại"
  const st2 = mem({ duckLevel: 40, decks: DATA.decks }); assert.equal(SR.reset(st2), 1); same(st2.raw, { decks: DATA.decks });
  // store không có remove: dùng set(undefined)
  const raw = { duckLevel: 40 }, st3 = { get: (k, d) => (raw[k] === undefined ? d : raw[k]), set: (k, v) => { raw[k] = v; } }; assert.equal(SR.reset(st3), 1); assert.equal(st3.get('duckLevel', 'mặc định'), 'mặc định');
}

// 3) Store thật
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sr-')), st = new Store(dir);
  st.set('duckLevel', 50); st.set('decks', [{ id: 'd' }]); st.flush();
  assert.ok(JSON.parse(fs.readFileSync(st.file, 'utf8')).duckLevel === 50);
  SR.reset(st); st.flush(); const j = JSON.parse(fs.readFileSync(st.file, 'utf8'));
  assert.ok(!('duckLevel' in j), 'khoá biến mất khỏi settings.json'); same(j.decks, [{ id: 'd' }], 'dữ liệu còn');
  assert.equal(new Settings(new Store(dir)).duckLevel, 20, 'mở lại app: mặc định 20'); fs.rmSync(dir, { recursive: true, force: true });
}

// 4) luồng
(async () => {
  const files = new Map(), BK = 'C:\\App\\settings.backup.json';
  const rig = (store, o) => { o = o || {}; const log = { confirm: 0, applied: 0, info: null, writes: [] };
    const r = SR.createReset({ store, backupFile: 'noBackup' in o ? undefined : BK, confirm: async info => { log.confirm++; log.info = info; return 'confirm' in o ? o.confirm : true; },
      writeFile: async (p, t) => { log.writes.push(p); if (o.writeFail) throw new Error('EACCES'); if (o.slow) await new Promise(r => setTimeout(r, 40)); files.set(p, t); }, onApplied: res => { log.applied++; log.res = res; } });
    return { r, log }; };
  // không có gì để đặt lại
  { const st = mem(DATA), { r, log } = rig(st); const x = await r.run(); same(x, { ok: true, changed: 0, nothing: true }); assert.equal(log.confirm, 0); assert.equal(log.writes.length, 0); assert.equal(log.applied, 0); }
  // Huỷ
  { const st = mem({ ...NONDEF, ...DATA }), before = clone(st.raw), { r, log } = rig(st, { confirm: false }); same(await r.run(), { ok: false, reason: 'CANCEL' }); same(st.raw, before, 'Huỷ: không đổi gì'); assert.equal(log.writes.length, 0, 'Huỷ: không ghi sao lưu'); assert.equal(log.applied, 0); assert.equal(log.info.count, Object.keys(NONDEF).length); }
  // sao lưu lỗi -> không đặt lại
  { const st = mem({ ...NONDEF, ...DATA }), before = clone(st.raw), { r, log } = rig(st, { writeFail: true }); same(await r.run(), { ok: false, reason: 'BACKUP' }); same(st.raw, before, 'sao lưu lỗi: KHÔNG đặt lại'); assert.equal(log.applied, 0); }
  // thành công
  { files.clear(); const st = mem({ ...NONDEF, ...DATA }), { r, log } = rig(st); const x = await r.run();
    same(x, { ok: true, changed: Object.keys(NONDEF).length, backup: true }); assert.equal(log.applied, 1); same(log.res, x); same(log.writes, [BK], 'chỉ ghi đúng file sao lưu');
    const b = JSON.parse(files.get(BK)); assert.equal(b.v, 1); assert.equal(b.kind, 'settings-backup'); assert.ok(!Number.isNaN(new Date(b.savedAt).getTime())); same(b.values, NONDEF, 'sao lưu đủ giá trị cũ');
    for (const k of Object.keys(DATA)) assert.ok(!(k in b.values), 'dữ liệu người dùng không nằm trong bản sao lưu cài đặt');
    for (const k of Object.keys(NONDEF)) assert.ok(!(k in st.raw), k + ' đã bỏ'); for (const k of Object.keys(DATA)) same(st.raw[k], DATA[k], k + ' giữ'); }
  // không cấu hình file sao lưu: vẫn đặt lại được (backup:false)
  { const st = mem({ duckLevel: 50 }), { r } = rig(st, { noBackup: true }); same(await r.run(), { ok: true, changed: 1, backup: false }); }
  // bấm dồn -> BUSY, và chỉ một lần đặt lại
  { const st = mem({ duckLevel: 50, decks: DATA.decks }), { r, log } = rig(st, { slow: true }); const [a, b] = await Promise.all([r.run(), r.run()]);
    const oks = [a, b].filter(x => x.ok), busy = [a, b].filter(x => x.reason === 'BUSY'); assert.equal(oks.length, 1); assert.equal(busy.length, 1); assert.equal(log.applied, 1);
    // xong rồi thì chạy lại được
    same(await r.run(), { ok: true, changed: 0, nothing: true }); }
  // onApplied ném lỗi: không làm hỏng kết quả
  { const st = mem({ duckLevel: 50 }); const r = SR.createReset({ store: st, confirm: async () => true, onApplied: () => { throw new Error('x'); } }); assert.equal((await r.run()).ok, true); }

  // 5) lời xác nhận + nối main.js + điện thoại
  const t = SR.describe({ count: 7 }); assert.ok(t.message.includes('mặc định')); for (const w of ['7 cài đặt', 'bộ bài', 'lưới clip', 'mẫu của tôi', 'KMIX', 'Map LED', 'settings.backup.json', 'Nhạc đang phát']) assert.ok((t.message + t.detail).includes(w), 'lời xác nhận có «' + w + '»');
  const main = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8'), server = fs.readFileSync(path.join(__dirname, '..', 'main', 'server.js'), 'utf8');
  assert.ok(/settingsReset:\s*\(\)\s*=>\s*settingsResetter\(\)\.run\(\)/.test(main), 'methods.settingsReset nối đúng');
  assert.ok(main.includes("broadcast('settings-reset'") && main.includes('settingsreset.createReset'), 'main báo lại cửa sổ sau khi đặt lại');
  assert.ok(/onApplied[\s\S]{0,700}ledOutputPush\(\)[\s\S]{0,200}pushState\(\)/.test(main), 'đẩy lại khung LED + trạng thái');
  assert.ok(!/ctl\.(setVolumeAbs|changeVolume)|setScreen|controller\.(next|stop|pause)/.test(main.slice(main.indexOf('function settingsResetter'), main.indexOf('// ---- GĐ20.2'))), 'Về mặc định không đụng âm lượng hiện tại / nhạc / màn hình (R11)');
  assert.ok(!/settingsReset|settings-reset|resetSettings/.test(server), 'điện thoại không có đường nào tới Về mặc định');
  console.log('20.6 Về mặc định (danh sách khoá cố định, giữ nguyên bộ bài/clip/mẫu/KMIX/Map LED/hàng đợi/token, Store.remove, Huỷ không đổi gì, sao lưu lỗi thì không đặt lại, BUSY, nối main, điện thoại không chạm được): đạt');
})().catch(e => { console.error(e); process.exit(1); });

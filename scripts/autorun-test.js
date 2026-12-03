'use strict';
// 21A.1 — Tự chạy: logic thuần (main/autorun.js) + Settings.autoRun. Đồng hồ/hẹn giờ giả; không cần Electron/mạng.
const fs = require('fs'), path = require('path'), assert = require('assert'), os = require('os');
const A = require('../main/autorun'), { Store, Settings, normQuickFx } = require('../main/store'), SR = require('../main/settingsreset');

// ---- đồng hồ + hẹn giờ giả
function clock() {
  let t = 1000, id = 0; const q = new Map();
  return {
    now: () => t, setTimer: (fn, ms) => { q.set(++id, { at: t + ms, fn }); return id; }, clearTimer: i => q.delete(i), pending: () => q.size,
    advance(ms) { const end = t + ms; for (;;) { let best = null; for (const [i, x] of q) if (x.at <= end && (!best || x.at < best[1].at)) best = [i, x]; if (!best) break; q.delete(best[0]); t = Math.max(t, best[1].at); best[1].fn(); } t = end; },
    lateBy(ms) { t += ms; }   // máy đứng: đồng hồ nhảy mà chưa chạy hẹn giờ
  };
}
const K = n => 'kclip' + n;
const clips = { kclip1: { type: 'local' }, kclip2: { type: 'image' }, kclip3: { type: 'fx' }, kclip4: { type: 'local', loop: true }, kclip5: { type: 'local', missing: true } };
function mk(cfg, extra) {
  const c = clock(), taken = [], skipped = [], states = [];
  const r = A.createRunner(Object.assign({ config: cfg, getClip: id => clips[id] || null, take: (id, fx) => { taken.push([id, fx]); return true; }, onSkip: (it, why) => skipped.push([it.clipId, why]), onState: s => states.push(s), now: c.now, setTimer: c.setTimer, clearTimer: c.clearTimer, seed: 7 }, extra || {}));
  return { c, r, taken, skipped, states };
}
const ids = t => t.map(x => x[0]);

// 1) normConfig: giá trị lạ -> mặc định, giới hạn
{
  const d = A.normConfig(null, normQuickFx); assert.deepEqual(d, { items: [], fx: 'tbar', loop: false, shuffle: false });
  for (const bad of [undefined, 5, 'x', [], true]) assert.deepEqual(A.normConfig(bad, normQuickFx), d, 'lạ -> mặc định: ' + JSON.stringify(bad));
  const n = A.normConfig({ items: [{ clipId: 'kclip1', sec: 5 }, { clipId: 'kclip2', sec: '7.26' }, { clipId: 'kclip3', sec: -4 }, { clipId: 'kclip4', sec: 9999 }, { clipId: 'kclip5', sec: NaN }, { clipId: 'kclip6' }, { clipId: '../x', sec: 1 }, { clipId: 7, sec: 1 }, null, 'x', [], { sec: 3 }], fx: 'cut', loop: true, shuffle: 'yes' }, normQuickFx);
  assert.deepEqual(n.items, [{ clipId: 'kclip1', sec: 5 }, { clipId: 'kclip2', sec: 7.3 }, { clipId: 'kclip3', sec: 0 }, { clipId: 'kclip4', sec: 600 }, { clipId: 'kclip5', sec: 0 }, { clipId: 'kclip6', sec: 0 }], 'sec ép 0–600, id lạ bỏ');
  assert.equal(n.fx, 'cut'); assert.equal(n.loop, true); assert.equal(n.shuffle, false, 'chỉ đúng true mới bật');
  assert.equal(A.normConfig({ fx: 'lạ' }, normQuickFx).fx, 'tbar', 'fx lạ -> Theo ô T-Bar');
  const many = Array.from({ length: 80 }, (_, i) => ({ clipId: 'kclip' + (i % 9), sec: 1 })); assert.equal(A.normConfig({ items: many }, normQuickFx).items.length, A.MAX_ITEMS); assert.equal(A.MAX_ITEMS, 50);
  assert.equal(A.SEC_MAX, 600); assert.equal(A.DEFAULT_HOLD_MS, 10000);
  const src = { items: [{ clipId: 'kclip1', sec: 3 }] }; A.normConfig(src, normQuickFx); assert.deepEqual(src, { items: [{ clipId: 'kclip1', sec: 3 }] }, 'không sửa đầu vào');
}

// 2) holdMs: sec>0 đúng giây; sec=0: video chạy hết (null), còn lại 10 giây (kể cả video lặp)
assert.equal(A.holdMs({ sec: 4 }, clips.kclip1), 4000); assert.equal(A.holdMs({ sec: 0 }, clips.kclip1), null, 'video sec=0 chờ ended');
for (const k of ['kclip2', 'kclip3', 'kclip4']) assert.equal(A.holdMs({ sec: 0 }, clips[k]), 10000, 'ảnh/nền/video lặp sec=0 -> 10 giây: ' + k);
assert.equal(A.holdMs({ sec: 0 }, { type: 'tpl' }), 10000); assert.equal(A.holdMs({ sec: 0 }, null), 10000); assert.equal(A.holdMs({ sec: 2.5 }, clips.kclip2), 2500);

// 3) thứ tự: không trộn giữ nguyên; trộn theo seed cố định -> cố định + là hoán vị; seed khác -> (thường) khác
{
  const items = Array.from({ length: 10 }, (_, i) => ({ clipId: K(i + 1), sec: i }));
  assert.deepEqual(A.orderFor(items, false, 1), items); const a = A.orderFor(items, true, 42), b = A.orderFor(items, true, 42), c = A.orderFor(items, true, 43);
  assert.deepEqual(a, b, 'cùng seed cùng thứ tự'); assert.notDeepEqual(a, items, 'có trộn'); assert.notDeepEqual(a, c, 'seed khác -> thứ tự khác');
  assert.deepEqual(a.map(x => x.clipId).sort(), items.map(x => x.clipId).sort(), 'là hoán vị'); assert.equal(items[0].clipId, 'kclip1', 'không sửa mảng gốc');
}

// 4) chạy tuần tự đúng giờ: 1 -> 2 -> 3, mỗi mục theo `sec`, xong thì dừng (không lặp) và không còn hẹn giờ
{
  const { c, r, taken, states } = mk({ items: [{ clipId: 'kclip2', sec: 5 }, { clipId: 'kclip3', sec: 3 }, { clipId: 'kclip2', sec: 2 }], fx: 'fade' });
  assert.deepEqual(r.start(), { ok: true }); assert.deepEqual(taken, [['kclip2', 'fade']]); assert.equal(r.state().running, true); assert.equal(r.state().index, 0);
  c.advance(4999); assert.equal(taken.length, 1); c.advance(1); assert.deepEqual(ids(taken), ['kclip2', 'kclip3']);
  c.advance(3000); assert.deepEqual(ids(taken), ['kclip2', 'kclip3', 'kclip2']); c.advance(2000);
  assert.equal(r.state().running, false); assert.equal(r.state().reason, 'done'); assert.equal(c.pending(), 0, 'không còn hẹn giờ'); assert.equal(taken.length, 3);
  assert.ok(states.length >= 4 && states.every(s => typeof s.running === 'boolean'), 'onState được gọi');
}

// 5) lặp lại: hết danh sách quay về đầu; Dừng thì không còn hẹn giờ mồ côi
{
  const { c, r, taken } = mk({ items: [{ clipId: 'kclip2', sec: 2 }, { clipId: 'kclip3', sec: 2 }], loop: true });
  r.start(); c.advance(2000 * 5); assert.deepEqual(ids(taken), ['kclip2', 'kclip3', 'kclip2', 'kclip3', 'kclip2', 'kclip3'], 'lặp vòng'); assert.equal(r.state().running, true);
  assert.equal(r.stop(), true); assert.equal(c.pending(), 0, 'dừng giữa chừng: không còn hẹn giờ'); const n = taken.length; c.advance(60000); assert.equal(taken.length, n, 'dừng rồi không chạy tiếp'); assert.equal(r.state().reason, 'stopped');
  assert.equal(r.stop(), false, 'dừng lần hai: không có gì'); assert.equal(r.next(), false, 'chưa chạy thì Sang mục kế không làm gì');
}

// 6) video sec=0: chờ `ended` (không hẹn giờ), ended sai clip/lặp lại bị bỏ, ended đúng thì sang mục kế
{
  const { c, r, taken } = mk({ items: [{ clipId: 'kclip1', sec: 0 }, { clipId: 'kclip2', sec: 3 }] });
  r.start(); assert.equal(r.state().waitingEnded, true); assert.equal(c.pending(), 0, 'đang chờ ended: không hẹn giờ'); c.advance(3600000); assert.equal(taken.length, 1, 'chờ bao lâu cũng không tự sang');
  assert.equal(r.ended('kclip2'), false, 'ended của clip khác bị bỏ'); assert.equal(taken.length, 1);
  assert.equal(r.ended('kclip1'), true); assert.deepEqual(ids(taken), ['kclip1', 'kclip2']); assert.equal(r.ended('kclip1'), false, 'ended thứ hai (muộn) bị bỏ'); assert.equal(taken.length, 2);
  assert.equal(r.state().waitingEnded, false);
}

// 7) Sang mục kế dùng được cả khi đang chờ hẹn giờ lẫn đang chờ ended; hẹn giờ cũ bị huỷ (không nhảy hai mục)
{
  const { c, r, taken } = mk({ items: [{ clipId: 'kclip2', sec: 10 }, { clipId: 'kclip1', sec: 0 }, { clipId: 'kclip3', sec: 10 }] });
  r.start(); c.advance(3000); assert.equal(r.next(), true); assert.deepEqual(ids(taken), ['kclip2', 'kclip1']); assert.equal(c.pending(), 0, 'hẹn giờ cũ đã huỷ');
  c.advance(10000); assert.equal(taken.length, 2, 'mục video chờ ended, không tự sang'); assert.equal(r.next(), true); assert.deepEqual(ids(taken), ['kclip2', 'kclip1', 'kclip3']);
  c.advance(10000); assert.equal(r.state().running, false);
  // hết giờ mục cũ không tính cho mục mới: Sang mục kế rồi mục mới giữ đủ 10 s kể từ lúc bấm
  const m = mk({ items: [{ clipId: 'kclip2', sec: 10 }, { clipId: 'kclip3', sec: 10 }, { clipId: 'kclip2', sec: 10 }] }); m.r.start(); m.c.advance(9000); m.r.next(); m.c.advance(9999); assert.equal(m.taken.length, 2); m.c.advance(1); assert.equal(m.taken.length, 3);
}

// 8) clip mất file / không đưa lên LED được: bỏ qua + báo, không kẹt; cả vòng không chạy được thì tự dừng
{
  const { c, r, taken, skipped } = mk({ items: [{ clipId: 'kclip5', sec: 2 }, { clipId: 'kclip9', sec: 2 }, { clipId: 'kclip2', sec: 2 }] });
  r.start(); assert.deepEqual(ids(taken), ['kclip2'], 'mất file (cờ missing) và clip không còn trong lưới bị bỏ qua'); assert.deepEqual(skipped, [['kclip5', 'missing'], ['kclip9', 'missing']]);
  const bad = mk({ items: [{ clipId: 'kclip2', sec: 2 }, { clipId: 'kclip3', sec: 2 }] }, { take: id => id !== 'kclip2' }); bad.r.start(); assert.deepEqual(bad.skipped, [['kclip2', 'take']]); assert.equal(bad.r.state().clipId, 'kclip3');
  const thr = mk({ items: [{ clipId: 'kclip2', sec: 2 }, { clipId: 'kclip3', sec: 2 }] }, { take: id => { if (id === 'kclip2') throw new Error('x'); return true; } }); thr.r.start(); assert.equal(thr.r.state().clipId, 'kclip3', 'take ném lỗi thì bỏ qua');
  const none = mk({ items: [{ clipId: 'kclip5', sec: 2 }, { clipId: 'kclip9', sec: 2 }], loop: true }); none.r.start(); assert.equal(none.r.state().running, false); assert.equal(none.r.state().reason, 'nothing'); assert.equal(none.c.pending(), 0, 'lặp vô tận toàn mục hỏng: tự dừng, không quay vòng mãi');
  const half = mk({ items: [{ clipId: 'kclip2', sec: 1 }, { clipId: 'kclip5', sec: 1 }], loop: true }); half.r.start(); half.c.advance(5000); assert.equal(half.r.state().running, true, 'còn mục chạy được thì lặp tiếp'); assert.ok(half.taken.length >= 5);
}

// 9) bắt đầu: danh sách trống -> từ chối; đang chạy -> từ chối; chạy lại sau khi xong được
{
  const e = mk({ items: [] }); assert.deepEqual(e.r.start(), { ok: false, reason: 'empty' }); assert.equal(e.r.state().running, false); assert.equal(e.taken.length, 0);
  const { c, r } = mk({ items: [{ clipId: 'kclip2', sec: 1 }] }); r.start(); assert.deepEqual(r.start(), { ok: false, reason: 'running' }); c.advance(1000); assert.equal(r.state().running, false); assert.deepEqual(r.start(), { ok: true });
}

// 10) BÙ TRÔI: hẹn giờ chạy trễ vài ms không làm cả danh sách lệch dần; máy đứng > 1 giây thì tính lại từ bây giờ
{
  const c = clock(), fired = [], tm = [];
  const r = A.createRunner({ config: { items: Array.from({ length: 6 }, () => ({ clipId: 'kclip2', sec: 10 })) }, getClip: id => clips[id], take: () => { fired.push(c.now()); return true; }, now: c.now, setTimer: (fn, ms) => c.setTimer(() => { c.lateBy(30); fn(); }, ms), clearTimer: c.clearTimer, seed: 1 });
  r.start(); const t0 = fired[0]; c.advance(60000);
  assert.deepEqual(fired.map(t => Math.round((t - t0) / 10) * 10 === 0 ? 0 : t - t0).length, 6);
  for (let k = 1; k < 6; k++) assert.ok(Math.abs(fired[k] - (t0 + k * 10000)) < 100, 'mục ' + k + ' đúng mốc, không cộng dồn trễ: ' + (fired[k] - t0));
  // máy đứng 5 giây ở mục đầu: mục kế tính lại, không bắn dồn
  const c2 = clock(), f2 = []; const r2 = A.createRunner({ config: { items: [{ clipId: 'kclip2', sec: 10 }, { clipId: 'kclip3', sec: 10 }, { clipId: 'kclip2', sec: 10 }] }, getClip: id => clips[id], take: () => { f2.push(c2.now()); return true; }, now: c2.now, setTimer: c2.setTimer, clearTimer: c2.clearTimer, seed: 1 });
  r2.start(); c2.lateBy(15000); c2.advance(0); assert.equal(f2.length, 2, 'hẹn giờ quá hạn chạy đúng một mục'); c2.advance(9999); assert.equal(f2.length, 2, 'mục sau giữ đủ 10 giây kể từ lúc thật sự bắt đầu'); c2.advance(1); assert.equal(f2.length, 3);
}

// 11) trộn: mỗi vòng xáo lại, mọi mục xuất hiện đúng một lần mỗi vòng
{
  const items = Array.from({ length: 6 }, (_, i) => ({ clipId: K(i + 1 > 3 ? i - 2 : i + 1), sec: 1 })).map((x, i) => ({ clipId: ['kclip1', 'kclip2', 'kclip3', 'kclip2', 'kclip3', 'kclip2'][i], sec: 1 }));
  clips.kclip1.type = 'image';
  const { c, r, taken } = mk({ items, shuffle: true, loop: true }); r.start(); c.advance(11000); assert.equal(taken.length, 12);
  const cnt = a => a.reduce((m, x) => (m[x] = (m[x] || 0) + 1, m), {}); assert.deepEqual(cnt(ids(taken.slice(0, 6))), { kclip1: 1, kclip2: 3, kclip3: 2 }); assert.deepEqual(cnt(ids(taken.slice(6, 12))), { kclip1: 1, kclip2: 3, kclip3: 2 });
  const again = mk({ items, shuffle: true, loop: true }); again.r.start(); again.c.advance(11000); assert.deepEqual(ids(again.taken), ids(taken), 'cùng seed -> cùng chuỗi chạy (test lặp lại được)');
  r.stop();
}

// 12) onState/onSkip ném lỗi không làm hỏng bộ chạy
{
  const { c, r, taken } = mk({ items: [{ clipId: 'kclip2', sec: 1 }, { clipId: 'kclip5', sec: 1 }, { clipId: 'kclip3', sec: 1 }] }, { onState: () => { throw new Error('ui'); }, onSkip: () => { throw new Error('ui'); } });
  r.start(); c.advance(1000); assert.deepEqual(ids(taken), ['kclip2', 'kclip3']);
}

// 13) Settings.autoRun: mặc định, đọc không tự ghi, ép giá trị lạ, nhớ lại; Về mặc định KHÔNG đụng (dữ liệu người dùng)
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-ar-')), store = new Store(tmp), st = new Settings(store);
  assert.deepEqual(st.autoRun, { items: [], fx: 'tbar', loop: false, shuffle: false }); assert.equal(store.get('autoRun', null), null, 'đọc không tự ghi');
  st.autoRun = { items: [{ clipId: 'kclip2', sec: 12 }, { clipId: 'bad', sec: 1 }], fx: 'wipe', loop: true, shuffle: true }; store.flush();
  assert.deepEqual(new Settings(new Store(tmp)).autoRun, { items: [{ clipId: 'kclip2', sec: 12 }], fx: 'wipe', loop: true, shuffle: true }, 'nhớ qua lần mở sau, mục sai bị bỏ');
  st.autoRun = 'hỏng'; assert.deepEqual(st.autoRun, { items: [], fx: 'tbar', loop: false, shuffle: false });
  const old = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-ar-')); fs.writeFileSync(path.join(old, 'settings.json'), JSON.stringify({ duckLevel: 33 })); assert.deepEqual(new Settings(new Store(old)).autoRun.items, [], 'file cũ không có khoá vẫn chạy');
  assert.ok(SR.KEPT.includes('autoRun') && !SR.KEYS.includes('autoRun')); assert.equal(SR.KEYS.length, 19);
}
// 14) module thuần: không kéo Electron
assert.ok(!/require\(['"]electron['"]\)/.test(fs.readFileSync(path.join(__dirname, '..', 'main', 'autorun.js'), 'utf8')), 'autorun.js không dùng Electron');
console.log('21A.1 Tự chạy (logic thuần): chuẩn hoá (≤50 mục, sec 0–600, fx chung), thứ tự/lặp/trộn cố định seed, sec=0 chờ ended (ảnh/video lặp 10 s), Sang mục kế, bỏ qua clip mất file, tự dừng khi cả vòng hỏng, bù trôi, dừng không để hẹn giờ mồ côi, Settings.autoRun: đạt');

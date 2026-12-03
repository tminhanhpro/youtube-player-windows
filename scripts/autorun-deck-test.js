'use strict';
// 21A.4 — Tự chạy cả BỘ BÀI (Kịch bản): lá clip / tpl có `holdSec`, bộ chạy thứ hai dùng chung mã định thời với danh sách clip.
// Kiểm: decks.js (holdSec chỉ clip/tpl, ép 0–600, đổi nội dung vẫn giữ, nhân bản/xuất nhập đi qua sanitize) · autorun.js (itemsFromDeck, id lá) ·
// autorunctl.startDeck với Bàn LED thật (main/mixer.js): đúng thứ tự + holdSec + 0 = chờ `ended`/10 giây, nhạc/chữ/hiệu ứng/ô trống bỏ qua, lá mất bị bỏ qua + báo,
// loại trừ với danh sách clip, khoá MC, ended theo lá, bài karaoke mới/KARAOKE thì dừng, đánh dấu "đã chạy", không hẹn giờ mồ côi. Không cần Electron/mạng.
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const A = require('../main/autorun'), { createAutoRunCtl } = require('../main/autorunctl'), { Mixer } = require('../main/mixer');
const { Decks, sanitizeCard, cleanHold, HOLD_MAX, HOLD_TYPES } = require('../main/decks');
const { normQuickFx } = require('../main/store');

const memStore = () => { const m = new Map(); return { get: (k, d) => (m.has(k) ? JSON.parse(JSON.stringify(m.get(k))) : d), set: (k, v) => m.set(k, JSON.parse(JSON.stringify(v))), raw: m }; };
function clock() {
  let t = 1000, id = 0; const q = new Map();
  return {
    now: () => t, setTimer: (fn, ms) => { q.set(++id, { at: t + ms, fn }); return id; }, clearTimer: i => q.delete(i), pending: () => q.size,
    advance(ms) { const end = t + ms; for (;;) { let best = null; for (const [i, x] of q) if (x.at <= end && (!best || x.at < best[1].at)) best = [i, x]; if (!best) break; q.delete(best[0]); t = Math.max(t, best[1].at); best[1].fn(); } t = end; }
  };
}

// ---- 1) decks.js: holdSec
{
  assert.equal(HOLD_MAX, 600); assert.deepEqual(HOLD_TYPES, ['clip', 'tpl']);
  assert.equal(cleanHold(7.26), 7.3); assert.equal(cleanHold('12'), 12); assert.equal(cleanHold(9999), 600); assert.equal(cleanHold(-5), 0);
  for (const bad of ['abc', '', ' ', true, null, undefined, NaN, {}, [], Infinity]) assert.equal(cleanHold(bad), 0, 'giá trị lạ -> 0: ' + String(bad));

  const st = memStore(), d = new Decks(st), dk = d.create('Cưới').deck;
  const clip = d.addCard(dk.id, { type: 'clip', clipId: 'kabcde', holdSec: '7.26' }).card;
  assert.equal(clip.holdSec, 7.3, 'lá clip nhận holdSec');
  const tpl = d.addCard(dk.id, { type: 'tpl', tplId: 'wedding1', holdSec: 20 }).card; assert.equal(tpl.holdSec, 20);
  for (const src of [{ type: 'banner', banner: { text: 'Chào' } }, { type: 'sfx', sfxId: 'sABCDEF' }, { type: 'local', file: process.platform === 'win32' ? 'C:\\a.mp3' : '/a.mp3' }, { type: 'yt', videoId: 'dQw4w9WgXcQ' }]) {
    const r = d.addCard(dk.id, { ...src, holdSec: 5 }); assert.ok(r.card, src.type); assert.ok(!('holdSec' in r.card), src.type + ' không có holdSec');
  }
  assert.ok(!('holdSec' in d.addCard(dk.id, { type: 'clip', clipId: 'kzzzzz' }).card), 'không đặt thì không ghi (dữ liệu cũ không đổi hình dạng)');
  assert.ok(!('holdSec' in d.addCard(dk.id, { type: 'clip', clipId: 'kyyyyy', holdSec: 0 }).card), 'holdSec 0 không ghi');
  assert.equal(d.updateCard(dk.id, clip.id, { holdSec: 9999 }).holdSec, 600, 'ép trần 600');
  assert.equal(d.updateCard(dk.id, clip.id, { holdSec: 'abc' }).holdSec, undefined, 'giá trị lạ = bỏ (tự động)');
  assert.equal(d.updateCard(dk.id, clip.id, { holdSec: 4 }).holdSec, 4); assert.equal(d.updateCard(dk.id, clip.id, { holdSec: 0 }).holdSec, undefined, '0 = bỏ');
  const ban = d.get(dk.id).cards.find(c => c.type === 'banner'); assert.ok(!('holdSec' in d.updateCard(dk.id, ban.id, { holdSec: 9 })), 'lá chữ không nhận holdSec');
  assert.equal(d.updateCard(dk.id, tpl.id, { label: 'Đổi tên' }).holdSec, 20, 'đổi tên không mất holdSec');
  assert.equal(d.assignCard(dk.id, tpl.id, { type: 'clip', clipId: 'kqwert' }).holdSec, 20, 'đổi sang clip khác vẫn giữ số giây');
  d.updateCard(dk.id, clip.id, { holdSec: 6 }); assert.ok(!('holdSec' in d.assignCard(dk.id, clip.id, { type: 'banner', banner: { text: 'X' } })), 'đổi sang loại khác thì bỏ holdSec');
  const cp = d.duplicate(dk.id).deck; assert.equal(cp.cards.find(c => c.type === 'clip' && c.clipId === 'kqwert').holdSec, 20, 'nhân bản giữ holdSec');
  assert.equal(sanitizeCard({ id: 'cAAAAAA', type: 'clip', clipId: 'kabcde', holdSec: 12.34 }).holdSec, 12.3);
  // đọc lại từ kho (bộ bài lưu bằng phiên bản cũ không có holdSec vẫn đọc được)
  st.raw.set('decks', [{ id: 'dOLDAAA', name: 'Cũ', cards: [{ id: 'cOLDAAA', type: 'clip', clipId: 'kabcde', label: 'x' }] }]);
  const old = new Decks(st).get('dOLDAAA'); assert.equal(old.cards.length, 1); assert.ok(!('holdSec' in old.cards[0]));
}

// ---- 2) autorun.js: itemsFromDeck + id lá
{
  assert.ok(A.CARD_ID_OK.test('cAbc123') && !A.CARD_ID_OK.test('kAbc123') && !A.CARD_ID_OK.test('c1'));
  const deck = { cards: [
    { id: 'cAAAAAA', type: 'clip', clipId: 'kaaaaa', holdSec: 7 }, { id: 'cBBBBBB', type: 'local', file: '/x.mp3' }, { id: 'cCCCCCC', type: 'tpl', tplId: 't1' },
    { id: 'cDDDDDD', type: 'banner' }, { id: 'cEEEEEE', type: 'empty' }, { id: 'cFFFFFF', type: 'sfx' }, { id: 'cGGGGGG', type: 'yt' }, { id: 'cHHHHHH', type: 'clip', clipId: 'kbbbbb', holdSec: 9999 }, null, { id: 5, type: 'clip' }
  ] };
  const r = A.itemsFromDeck(deck);
  assert.deepEqual(r.items, [{ clipId: 'cAAAAAA', sec: 7 }, { clipId: 'cCCCCCC', sec: 0 }, { clipId: 'cHHHHHH', sec: 600 }], 'chỉ lá clip/tpl, đúng thứ tự, sec = holdSec ép 0–600');
  assert.equal(r.ignored, 7, 'nhạc, YouTube, chữ, ô trống, hiệu ứng + 2 mục hỏng');
  assert.deepEqual(A.itemsFromDeck(null), { items: [], ignored: 0 }); assert.deepEqual(A.itemsFromDeck({ cards: 'x' }), { items: [], ignored: 0 });
  const many = { cards: Array.from({ length: 60 }, (_, i) => ({ id: 'c' + String(i).padStart(6, '0'), type: 'clip', clipId: 'kaaaaa' })) };
  const m = A.itemsFromDeck(many); assert.equal(m.items.length, A.MAX_ITEMS); assert.equal(m.ignored, 10, 'quá 50 mục thì phần dư bị bỏ và đếm');
  assert.equal(deck.cards.length, 10, 'không sửa bộ bài');
  assert.deepEqual(A.normItems([{ clipId: 'cAAAAAA', sec: 3 }, { clipId: 'kaaaaa', sec: 3 }], A.CARD_ID_OK), [{ clipId: 'cAAAAAA', sec: 3 }], 'idOk đổi cách kiểm id');
  assert.deepEqual(A.normItems([{ clipId: 'cAAAAAA', sec: 3 }, { clipId: 'kaaaaa', sec: 3 }]), [{ clipId: 'kaaaaa', sec: 3 }], 'mặc định vẫn là id clip');
}

// ---- 3) autorunctl.startDeck với Bàn LED thật
const GRID = { kvid01: { type: 'local', loop: false }, kvid02: { type: 'local', loop: true }, kimg01: { type: 'image', loop: true }, kfx001: { type: 'fx', loop: true }, kgone1: null };
const TPLS = { tpl001: true };
const card = (id, type, o) => Object.assign({ id, label: 'Lá ' + id, type, missing: false }, o || {});
function rig(deck, listCfg, extra) {
  const c = clock(), cmds = [], states = [], skips = [], marks = [], mixer = new Mixer(cmd => cmds.push(cmd));
  let cfg = listCfg || { items: [], fx: 'cut', loop: false, shuffle: false };
  const env = Object.assign({
    getConfig: () => cfg, setConfig: v => { cfg = A.normConfig(v, normQuickFx); return cfg; }, normFx: normQuickFx,
    resolve: id => { const g = GRID[id]; return g ? { type: g.type, clip: { id, kind: g.type === 'image' ? 'image' : 'video', loop: g.loop, url: 'http://127.0.0.1:1/' + id, name: id, path: '', audio: false } } : null; },
    getDeck: id => (deck && id === deck.id ? deck : null),
    resolveCard: cd => {
      if (cd.type === 'clip') { const g = GRID[cd.clipId]; return g ? { type: g.type, clip: { id: cd.clipId, kind: g.type === 'image' ? 'image' : 'video', loop: g.loop, url: 'http://127.0.0.1:1/' + cd.clipId, name: cd.clipId, path: '', audio: false } } : null; }
      if (cd.type === 'tpl') return TPLS[cd.tplId] ? { type: 'tpl', clip: { id: 'tpl:' + cd.tplId, kind: 'image', loop: true, url: 'http://127.0.0.1:1/tpl', name: cd.tplId, path: '', audio: false } } : null;
      return null;
    },
    onCard: (d, k) => marks.push([d, k]),
    onAir: () => { const st = mixer.state(); return st.onAir === 'CLIP' ? st.program.clipId : ''; },
    toK: () => mixer.toK({ type: 'cut', ms: 0 }),
    play: (clip, fx) => mixer.quickPlay(clip, fx, 1, () => null, null),
    isMcOn: () => env.mc === true, getMode: () => env.mode,
    onState: v => states.push(v), onSkip: o => skips.push(o), now: c.now, setTimer: c.setTimer, clearTimer: c.clearTimer, seed: 5, mc: false, mode: 'FULL'
  }, extra || {});
  const ar = createAutoRunCtl(env);
  return { c, ar, env, cmds, states, skips, marks, mixer, prog: () => (mixer.state().onAir === 'CLIP' ? mixer.state().program.clipId : '') };
}
const DECK = () => ({ id: 'dAAAAAA', name: 'Tiệc cưới', cards: [
  card('cA00001', 'banner'), card('cA00002', 'clip', { clipId: 'kimg01', holdSec: 5 }), card('cA00003', 'local', { file: '/x.mp3' }), card('cA00004', 'tpl', { tplId: 'tpl001' }),
  card('cA00005', 'empty'), card('cA00006', 'clip', { clipId: 'kfx001', holdSec: 3 }), card('cA00007', 'sfx'), card('cA00008', 'yt')
] });

// 3a) đúng thứ tự + holdSec + lá tpl 10 giây mặc định, lá không phải LED bị bỏ, báo ignored
{
  const { c, ar, prog, marks, states } = rig(DECK());
  const r = ar.startDeck('dAAAAAA'); assert.deepEqual(r, { ok: true, ignored: 5, total: 3 });
  assert.equal(prog(), 'kimg01'); let v = ar.view(); assert.equal(v.running, true); assert.equal(v.source, 'deck'); assert.equal(v.deckId, 'dAAAAAA'); assert.equal(v.deckName, 'Tiệc cưới'); assert.equal(v.cardId, 'cA00002'); assert.equal(v.clipId, ''); assert.equal(v.total, 3); assert.equal(v.ignored, 5);
  c.advance(4900); assert.equal(prog(), 'kimg01', 'holdSec 5: chưa tới giờ'); c.advance(200); assert.equal(prog(), 'tpl:tpl001', 'hết 5 giây -> lá tpl'); assert.equal(ar.view().cardId, 'cA00004');
  c.advance(9700); assert.equal(prog(), 'tpl:tpl001', 'lá tpl không có holdSec: giữ 10 giây (bù trôi: mốc hết giờ tính từ mốc của lá trước)'); c.advance(300); assert.equal(prog(), 'kfx001'); assert.equal(ar.view().index, 2);
  c.advance(3000); assert.equal(ar.view().running, false); assert.equal(ar.view().reason, 'done'); assert.equal(c.pending(), 0, 'xong: không còn hẹn giờ');
  assert.deepEqual(marks, [['dAAAAAA', 'cA00002'], ['dAAAAAA', 'cA00004'], ['dAAAAAA', 'cA00006']], 'mỗi lá đã lên LED được đánh dấu "đã chạy", đúng thứ tự');
  assert.ok(states.every(s => s.source === 'deck'), 'mọi trạng thái báo nguồn là bộ bài');
}

// 3b) video không lặp + holdSec 0: chờ `ended` của đúng clip; ended sai clip bị bỏ; sec > 0 thì không chờ
{
  const deck = { id: 'dAAAAAA', name: 'V', cards: [card('cV00001', 'clip', { clipId: 'kvid01' }), card('cV00002', 'clip', { clipId: 'kimg01', holdSec: 2 })] };
  const { c, ar, prog } = rig(deck);
  ar.startDeck('dAAAAAA'); assert.equal(prog(), 'kvid01'); assert.equal(ar.view().waitingEnded, true); c.advance(3600000); assert.equal(prog(), 'kvid01', 'chờ bao lâu cũng không tự sang');
  assert.equal(ar.ended('kimg01'), false, 'ended của clip khác bị bỏ'); assert.equal(ar.ended('cV00001'), false, 'id lá bài không phải id clip'); assert.equal(ar.ended(''), false); assert.equal(ar.ended(null), false);
  assert.equal(ar.ended('kvid01'), true); assert.equal(prog(), 'kimg01'); assert.equal(ar.view().cardId, 'cV00002'); assert.equal(ar.ended('kvid01'), false, 'ended của mục cũ không sang tiếp lần nữa');
  c.advance(2000); assert.equal(ar.view().running, false);
  const b = rig({ id: 'dAAAAAA', name: 'V', cards: [card('cV00001', 'clip', { clipId: 'kvid01', holdSec: 4 }), card('cV00002', 'clip', { clipId: 'kimg01', holdSec: 1 })] });
  b.ar.startDeck('dAAAAAA'); assert.equal(b.ar.view().waitingEnded, false, 'có holdSec thì không chờ ended'); b.c.advance(4000); assert.equal(b.prog(), 'kimg01');
  const l = rig({ id: 'dAAAAAA', name: 'V', cards: [card('cV00001', 'clip', { clipId: 'kvid02' })] }, { items: [], fx: 'cut', loop: true, shuffle: false });
  l.ar.startDeck('dAAAAAA'); assert.equal(l.ar.view().waitingEnded, false, 'video lặp vòng + 0: giữ 10 giây, không kẹt'); l.c.advance(10000); assert.equal(l.ar.view().running, true);
}

// 3c) lá mất file / clip bị xoá: bỏ qua + báo (kèm tên lá), cả bộ hỏng thì tự dừng 'nothing'
{
  const deck = { id: 'dAAAAAA', name: 'M', cards: [card('cM00001', 'clip', { clipId: 'kgone1' }), card('cM00002', 'tpl', { tplId: 'nope' }), card('cM00003', 'clip', { clipId: 'kimg01', holdSec: 2 })] };
  const { c, ar, skips, prog } = rig(deck);
  ar.startDeck('dAAAAAA'); assert.equal(prog(), 'kimg01'); assert.equal(skips.length, 2); assert.deepEqual(skips.map(s => [s.cardId, s.name, s.why, s.source]), [['cM00001', 'Lá cM00001', 'missing', 'deck'], ['cM00002', 'Lá cM00002', 'missing', 'deck']]);
  c.advance(2000);
  const bad = rig({ id: 'dAAAAAA', name: 'M', cards: [card('cM00001', 'clip', { clipId: 'kgone1' }), card('cM00002', 'tpl', { tplId: 'nope' })] });
  assert.deepEqual(bad.ar.startDeck('dAAAAAA'), { ok: true, ignored: 0, total: 2 }); assert.equal(bad.ar.view().running, false); assert.equal(bad.ar.view().reason, 'nothing'); assert.equal(bad.c.pending(), 0);
}

// 3d) từ chối: không có bộ / không có lá clip-tpl / KARAOKE / MC / đang chạy; danh sách clip và bộ bài loại trừ nhau
{
  const { c, ar, env, cmds } = rig({ id: 'dAAAAAA', name: 'N', cards: [card('cN00001', 'banner'), card('cN00002', 'local', { file: '/a.mp3' }), card('cN00003', 'empty')] });
  assert.deepEqual(ar.startDeck('dKHONGC'), { ok: false, reason: 'nodeck' }); assert.deepEqual(ar.startDeck(''), { ok: false, reason: 'nodeck' }); assert.deepEqual(ar.startDeck(null), { ok: false, reason: 'nodeck' }); assert.deepEqual(ar.startDeck({}), { ok: false, reason: 'nodeck' });
  assert.deepEqual(ar.startDeck('dAAAAAA'), { ok: false, reason: 'nocards', ignored: 3 }); assert.equal(cmds.length, 0, 'bộ không có lá LED: không phát lệnh nào'); assert.equal(ar.view().running, false);
  env.mode = 'KARAOKE'; assert.deepEqual(ar.startDeck('dAAAAAA'), { ok: false, reason: 'nomode' }); env.mode = 'FULL';
  env.mc = true; assert.deepEqual(ar.startDeck('dAAAAAA'), { ok: false, reason: 'mc' }); env.mc = false; assert.equal(c.pending(), 0);
  const x = rig(DECK(), { items: [{ clipId: 'kimg01', sec: 5 }], fx: 'cut', loop: false, shuffle: false });
  assert.equal(x.ar.startDeck('dAAAAAA').ok, true); assert.deepEqual(x.ar.start(), { ok: false, reason: 'running' }, 'đang chạy bộ bài: danh sách bị từ chối'); assert.deepEqual(x.ar.startDeck('dAAAAAA'), { ok: false, reason: 'running' });
  assert.deepEqual(x.ar.stop('stopped'), { ok: true }); assert.equal(x.c.pending(), 0); assert.equal(x.ar.view().source, 'deck'); assert.equal(x.ar.view().reason, 'stopped');
  assert.deepEqual(x.ar.start(), { ok: true }); assert.equal(x.ar.view().source, 'list', 'chạy danh sách: nguồn trở về danh sách'); assert.equal(x.ar.view().deckId, ''); assert.equal(x.ar.view().cardId, '');
  assert.deepEqual(x.ar.startDeck('dAAAAAA'), { ok: false, reason: 'running' }, 'đang chạy danh sách: bộ bài bị từ chối'); x.ar.stop('stopped');
  assert.equal(x.ar.startDeck('dAAAAAA').ok, true, 'dừng rồi chạy bộ bài lại được'); x.ar.dispose(); assert.equal(x.c.pending(), 0, 'dispose không để hẹn giờ mồ côi');
}

// 3e) chuyển cảnh + Lặp lại dùng chung với danh sách; Trộn KHÔNG áp dụng (kịch bản giữ thứ tự)
{
  const deck = { id: 'dAAAAAA', name: 'L', cards: [card('cL00001', 'clip', { clipId: 'kimg01', holdSec: 1 }), card('cL00002', 'clip', { clipId: 'kfx001', holdSec: 1 }), card('cL00003', 'tpl', { tplId: 'tpl001', holdSec: 1 })] };
  const { c, ar, cmds, prog } = rig(deck, { items: [], fx: 'cut', loop: true, shuffle: true });
  ar.startDeck('dAAAAAA'); const seen = [prog()]; for (let i = 0; i < 6; i++) { c.advance(1000); seen.push(prog()); }
  assert.deepEqual(seen, ['kimg01', 'kfx001', 'tpl:tpl001', 'kimg01', 'kfx001', 'tpl:tpl001', 'kimg01'], 'lặp vòng, đúng thứ tự dù tick Trộn'); assert.ok(ar.view().cycle >= 2);
  assert.ok(cmds.some(x => x.type === 'cut'), 'dùng fx của danh sách (cut)'); ar.stop('stopped'); assert.equal(c.pending(), 0);
  const n = rig(deck, { items: [], fx: 'cut', loop: false, shuffle: true }); n.ar.startDeck('dAAAAAA'); n.c.advance(3000); assert.equal(n.ar.view().reason, 'done', 'không lặp: hết bộ thì dừng');
}

// 3f) khoá MC (đứng chờ, không bỏ lá) · Sang mục kế · bài karaoke mới / KARAOKE thì dừng · bấm Dừng khi chờ MC
{
  const { c, ar, env, prog } = rig(DECK());
  ar.startDeck('dAAAAAA'); env.mc = true; assert.deepEqual(ar.next(), { ok: false, reason: 'mc' }); c.advance(5000); assert.equal(prog(), 'kimg01', 'MC đang nói: giữ nguyên hình'); assert.equal(ar.view().holding, true);
  c.advance(60000); assert.equal(ar.view().cardId, 'cA00002', 'MC nói bao lâu cũng chờ, không bỏ lá'); env.mc = false; c.advance(200); assert.equal(ar.view().cardId, 'cA00004', 'MC thả -> sang lá kế, không nhảy cóc');
  assert.deepEqual(ar.next(), { ok: true }); assert.equal(prog(), 'kfx001'); assert.equal(ar.view().index, 2);
  assert.equal(ar.onNewSong('s1', true), true); assert.equal(ar.view().running, false); assert.equal(ar.view().reason, 'karaoke'); assert.equal(c.pending(), 0);
  ar.startDeck('dAAAAAA'); assert.equal(ar.onNewSong('s1', true), false, 'cùng bài: không dừng'); assert.equal(ar.onNewSong('s2', false), false, 'tắt "Tự về Karaoke": không dừng'); assert.equal(ar.view().running, true);
  env.mode = 'KARAOKE'; assert.equal(ar.onMode('KARAOKE'), true); assert.equal(ar.view().reason, 'nomode'); assert.equal(c.pending(), 0); env.mode = 'FULL';
  ar.startDeck('dAAAAAA'); env.mc = true; c.advance(5000); assert.equal(ar.view().holding, true); assert.deepEqual(ar.stop('stopped'), { ok: true }); assert.equal(c.pending(), 0, 'dừng khi chờ MC: không còn hẹn giờ'); env.mc = false;
}

// 3g) bản chụp: sửa/xoá bộ bài khi đang chạy không làm hỏng lần chạy; chạy lại thì lấy bản mới
{
  const deck = DECK(), { c, ar, prog } = rig(deck);
  ar.startDeck('dAAAAAA'); deck.cards = []; deck.name = 'Đổi tên'; c.advance(5000); assert.equal(prog(), 'tpl:tpl001', 'bản chụp lúc bắt đầu vẫn chạy tiếp'); assert.equal(ar.view().deckName, 'Tiệc cưới');
  ar.stop('stopped'); assert.deepEqual(ar.startDeck('dAAAAAA'), { ok: false, reason: 'nocards', ignored: 0 }, 'chạy lại lấy bộ bài mới (đã trống)');
}

// 3h) danh sách clip không đổi: id `k…` vẫn chạy như 21A.2 và view.source = 'list'
{
  const { c, ar, prog } = rig(null, { items: [{ clipId: 'kimg01', sec: 2 }, { clipId: 'kfx001', sec: 2 }], fx: 'cut', loop: false, shuffle: false });
  assert.deepEqual(ar.start(), { ok: true }); assert.equal(prog(), 'kimg01'); assert.equal(ar.view().source, 'list'); assert.equal(ar.view().clipId, 'kimg01'); assert.equal(ar.view().cardId, ''); c.advance(2000); assert.equal(prog(), 'kfx001');
  assert.equal(ar.get().config.items.length, 2, 'get() vẫn trả cấu hình danh sách'); ar.stop('stopped');
}

// ---- 4) nối main + giao diện (kiểm tĩnh)
{
  const main = rd('main/main.js'), dash = rd('renderer/dashboard.js'), css = rd('renderer/dashboard.src.css'), rem = rd('renderer/dashboard.css');
  assert.ok(/autoRunStart: deckId => \(typeof deckId === 'string' && deckId \? autorunCtl\.startDeck\(deckId\) : autorunCtl\.start\(\)\)/.test(main), 'methods.autoRunStart nhận deckId tuỳ chọn');
  assert.ok(/getDeck: id => decks\.get\(id\)/.test(main) && /resolveCard: c =>/.test(main) && /onCard: \(deckId, cardId\) => \{ if \(decks\.markPlayed\(deckId, cardId\)\) livePush\(\); \}/.test(main), 'main nối getDeck / resolveCard / onCard');
  assert.ok(/c\.type === 'tpl'\) \{ const r = templates\.resolved\(c\.tplId\), lc = r && tplClip\(r\)/.test(main), 'lá tpl điền Thông tin lễ hiện có (như playTpl)');
  assert.ok(/'khold'/.test(dash) && /cardUpdate', \[d\.id, c\.id, \{ holdSec:/.test(dash), 'lá clip/tpl có ô số giây gửi cardUpdate holdSec');
  assert.ok(/data-r=\\?"src\\?"/.test(dash) && /autoRunStart', srcDeck \? \[srcDeck\] : \[\]/.test(dash) && /setDecks\(l\)/.test(dash) && /arDlg\.setDecks\(l\)/.test(dash), 'hộp Tự chạy có ô chọn nguồn + nhận danh sách bộ bài');
  assert.ok(css.includes('input.khold') && css.includes('.arrow.ardeck.skip') && rem.includes('input.khold') && rem.includes('.arrow.ardeck.skip'), 'CSS có ở cả bản px và bản rem (chạy scripts/px2rem.py)');
  assert.ok(!/autoRun/.test(rd('web/app.js')) && !/autorun/i.test(rd('main/server.js')), 'điện thoại vẫn không có đường vào Tự chạy');
  for (const f of ['main/autorunctl.js', 'main/autorun.js']) assert.ok(!/require\(['"]electron['"]\)/.test(rd(f)), f + ' không dùng Electron');
  // Tự chạy chỉ đổi cảnh LED: không đụng nhạc / hàng đợi (R11)
  const ctl = rd('main/autorunctl.js'); assert.ok(!/addLocal|addFromTv|playYoutube|playLocal|queue/i.test(ctl.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')), 'bộ nối không gọi lệnh nhạc / hàng đợi');
}
console.log('21A.4 Tự chạy cả bộ bài: holdSec (chỉ clip/tpl, 0–600, giữ khi đổi nội dung), itemsFromDeck, chạy đúng thứ tự + holdSec + chờ ended/10 giây, bỏ lá không phải LED và lá mất file, loại trừ với danh sách clip, khoá MC, dừng khi bài karaoke mới/KARAOKE, đánh dấu đã chạy, bản chụp, không hẹn giờ mồ côi: đạt');

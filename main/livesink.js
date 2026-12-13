'use strict';
/**
 * GĐ21P.3 — BỘ PHÁT TRỰC TIẾP (phía main). Chạy MỘT tiến trình ffmpeg (dòng lệnh do `livecmd.prepare` dựng), nhận từng mảnh WebM từ bảng điều khiển
 * và đẩy thẳng vào stdin của ffmpeg; ffmpeg mã hoá H.264/AAC rồi phát lên đích đã chọn (YouTube / Facebook / RTMP khác). Không giữ video trong RAM (chỉ mảnh đang đẩy).
 *
 * Không dùng Electron/child_process trực tiếp: mọi thứ ngoài truyền vào `env` nên test bằng node.
 *   const live = createLiveSink(env)
 *   env = {
 *     prepare({audio}) -> Promise<{ ok:true, file, args, shown } | { ok:false, why }>   (livecmd.prepare: kiểm ffmpeg + khoá, dựng dòng lệnh; `args` có khoá)
 *     spawn(file, args) -> tiến trình: { stdin (Writable), stderr (Readable), on('close',code) · on('error',e) }    (stdout bỏ qua)
 *     kill(proc)        -> dừng cứng cả cây tiến trình (Windows: taskkill /T /F)
 *     redact(text)      -> che khoá luồng trong mọi chuỗi (liveconf.redact) — MỌI chuỗi lưu/trả ra/ghi log đều đi qua đây
 *     onEnd(info)       (tuỳ chọn) gọi ĐÚNG MỘT lần khi phiên kết thúc vì bất cứ lý do gì: { id, why, msg, ms, everLive, retries }
 *     log(text)         (tuỳ chọn) ghi nhật ký (đã che khoá)
 *     now() · setTimeout/clearTimeout · idleMs · stopWaitMs · backoffMs[]   (tuỳ chọn; test dùng đồng hồ giả / rút ngắn)
 *   }
 *   live.start({audio}) -> { ok:true, id, gen, audio } | { ok:false, why }     audio: 'input' (có tiếng trong luồng) | 'silent' (thêm tiếng im lặng)
 *       why: running · nokey · noserver · none · usermissing · run · noh264 · noaac · spawn
 *   live.chunk(id, gen, data) -> Promise<{ ok:true, gen, bytes?, wait?, stale? } | { ok:false, why:'noid'|'ended'|'data'|'toobig', end? }>
 *       `gen` tăng mỗi lần ffmpeg được nối lại: ffmpeg mới cần đầu WebM MỚI, nên bảng điều khiển thấy gen tăng thì tạo MediaRecorder mới (mảnh đầu có tiêu đề).
 *       wait = ffmpeg đang chờ nối lại (mảnh bị bỏ) · stale = mảnh của đời cũ (bị bỏ).
 *   live.stop(id, why) -> Promise<{ ok:true, why, ms } | { ok:false, why }>     why: 'user' | 'lost' | 'recorder' (mặc định user)
 *   live.state() -> { active, status:'idle'|'connecting'|'live'|'retrying', gen, startedAt, ms, liveMs, retries, maxRetry, retryInMs, everLive, bytesIn, backlog, audio, stats:{frame,fps,kbps,speed}, load, lastError, lastEnd }
 *       KHÔNG có dòng lệnh, KHÔNG có khoá. lastError/lastEnd: { code, msg } đã che khoá.
 *   live.log() -> các dòng ffmpeg gần nhất (đã che khoá)     live.sweep() · live.closeAll()
 *
 * Nối lại (chỉ sau khi ĐÃ từng lên sóng): ffmpeg thoát bất ngờ → thử lại tối đa 5 lần (chờ 2·4·8·15·30 giây), nối được ≥ 30 giây thì đếm lại từ đầu.
 * Chưa từng lên sóng mà hỏng (khoá sai, không có mạng, thiếu H.264...) thì DỪNG NGAY và báo lý do, không thử lại mù quáng.
 * `noh264` / `badin` không bao giờ thử lại. Dừng: đóng stdin cho ffmpeg tự kết thúc (máy chủ nhận đóng luồng sạch), quá 4 giây thì dừng cứng.
 * Lý do kết thúc (why): user · lost · recorder · idle · quit · overflow · noh264 · badin · net · drop · refused · exit · spawn
 */
const crypto = require('crypto');
const { parseProgress, load, classify } = require('./livecmd');
const { toBuffer, MAX_CHUNK } = require('./recorder');

const IDLE_MS = 15000, STOP_WAIT_MS = 4000, MAX_BACKLOG = 16 * 1024 * 1024, STABLE_MS = 30000;
const BACKOFF = [2000, 4000, 8000, 15000, 30000];
const TAIL_MAX = 30, LINE_MAX = 400, PARTIAL_MAX = 4000;
const STOP_WHY = ['user', 'lost', 'recorder'];
const NO_RETRY = new Set(['noh264', 'badin']);

const END_TEXT = {
  user: '', lost: 'Màn LED đã đóng nên buổi phát dừng.', recorder: 'Bộ lấy hình gặp lỗi nên buổi phát dừng.', idle: 'Bảng điều khiển ngừng gửi hình nên buổi phát dừng.',
  quit: 'Ứng dụng đóng nên buổi phát dừng.', overflow: 'Máy không mã hoá kịp (ffmpeg bị dồn việc) nên buổi phát dừng. Hạ chất lượng hoặc tắt bớt hiệu ứng.',
  exit: 'ffmpeg tự thoát bất ngờ.', spawn: 'Không chạy được ffmpeg.'
};

function createLiveSink(env) {
  env = env || {};
  const fn = (k, d) => (typeof env[k] === 'function' ? env[k] : d);
  const now = () => { try { const t = fn('now', Date.now)(); return Number.isFinite(t) ? t : Date.now(); } catch (e) { return Date.now(); } };
  const setT = fn('setTimeout', (f, ms) => { const t = setTimeout(f, ms); if (t && t.unref) t.unref(); return t; }), clrT = fn('clearTimeout', t => clearTimeout(t));
  const idleMs = Number.isFinite(env.idleMs) && env.idleMs > 0 ? env.idleMs : IDLE_MS;
  const stopWait = Number.isFinite(env.stopWaitMs) && env.stopWaitMs > 0 ? env.stopWaitMs : STOP_WAIT_MS;
  const backoff = Array.isArray(env.backoffMs) && env.backoffMs.length ? env.backoffMs.filter(n => Number.isFinite(n) && n >= 0) : BACKOFF;
  const red = t => { try { return String(fn('redact', x => x)(String(t == null ? '' : t))); } catch (e) { return '***'; } };   // redact hỏng thì che hết, không để lộ
  const log = t => { try { fn('log', () => {})(red(t)); } catch (e) { /* bỏ qua */ } };

  let cur = null, starting = false, lastEnd = null, lastTail = [], closing = Promise.resolve();

  function spawnProc(c) {
    let proc = null;
    try { proc = env.spawn(c.file, c.args); } catch (e) { return false; }
    if (!proc) return false;
    const p = { proc, partial: '' };
    let closedRes; p.closed = new Promise(res => { closedRes = res; });
    p.done = code => { closedRes(code); };
    c.p = p; c.status = 'connecting'; c.stats = { frame: 0, fps: 0, kbps: 0, speed: 0 };
    try { proc.stdin.on('error', () => { /* ffmpeg đã thoát: 'close' sẽ báo */ }); } catch (e) { /* bỏ qua */ }
    try { proc.stderr.on('data', d => onStderr(c, p, d)); } catch (e) { /* bỏ qua */ }
    try { proc.on('error', e => onExit(c, p, -1, e && e.message)); proc.on('close', code => onExit(c, p, code == null ? -1 : code)); } catch (e) { return false; }
    return true;
  }

  function onStderr(c, p, d) {
    if (c.p !== p) return;
    p.partial += String(d);
    const parts = p.partial.split(/[\r\n]+/); p.partial = parts.pop();
    if (p.partial.length > PARTIAL_MAX) p.partial = p.partial.slice(-PARTIAL_MAX);
    for (const raw of parts) {
      if (!raw.trim()) continue;
      const line = red(raw).slice(0, LINE_MAX), pr = parseProgress(line);
      if (pr) {
        c.stats = pr;
        if (c.status === 'connecting' && pr.frame > 0) { c.status = 'live'; c.everLive = true; c.liveSince = now(); log('LIVE đã lên sóng'); }
        if (c.status === 'live' && c.retries > 0 && now() - c.liveSince >= STABLE_MS) c.retries = 0;   // nối ổn ≥ 30 giây thì đếm lại
        continue;
      }
      c.tail.push(line); if (c.tail.length > TAIL_MAX) c.tail.shift();
      const k = classify(line, c.name);
      if (k && k.fatal) c.lastError = { code: k.code, msg: k.msg };
      else if (k && !c.lastError) c.warn = { code: k.code, msg: k.msg };
    }
  }

  function onExit(c, p, code, errText) {
    if (c.p !== p) return;
    p.done(code);
    c.p = null; c.backlog = 0;
    if (errText) { c.tail.push(red(errText).slice(0, LINE_MAX)); if (!c.lastError) c.lastError = { code: 'spawn', msg: END_TEXT.spawn }; }
    if (c.ending) return;                                  // do mình dừng: end() lo
    const e = c.lastError || { code: 'exit', msg: END_TEXT.exit + (code ? ' (mã ' + code + ')' : '') };
    log('LIVE ffmpeg thoát (mã ' + code + ', ' + e.code + ')');
    if (!c.everLive || NO_RETRY.has(e.code) || c.retries >= backoff.length) {
      let why = e.code === 'timing' ? 'exit' : e.code, msg = e.msg;
      if (c.everLive && !NO_RETRY.has(e.code)) { why = 'drop'; msg = 'Mất kết nối và đã thử nối lại ' + c.retries + ' lần không được. ' + e.msg; }   // hết lượt nối lại
      end(c, why, msg);
      return;
    }
    const delay = backoff[c.retries]; c.retries++;
    c.status = 'retrying'; c.retryAt = now() + delay; c.lastError = e;
    log('LIVE nối lại lần ' + c.retries + ' sau ' + delay + ' ms');
    c.retryTimer = setT(() => {
      c.retryTimer = null;
      if (cur !== c || c.ending) return;
      c.gen++; c.lastError = null; c.warn = null;
      if (!spawnProc(c)) end(c, 'spawn', END_TEXT.spawn);
    }, delay);
  }

  /** Dừng ffmpeg nhẹ nhàng: đóng stdin cho nó tự kết thúc; quá hạn thì dừng cứng. */
  async function closeProc(c) {
    const p = c.p; if (!p) return;
    try { p.proc.stdin.end(); } catch (e) { /* bỏ qua */ }
    let t1 = null, t2 = null;
    const hard = new Promise(res => { t1 = setT(() => { try { fn('kill', () => {})(p.proc); } catch (e) { /* bỏ qua */ } t2 = setT(res, 1500); }, stopWait); });
    await Promise.race([p.closed, hard]);
    if (t1) clrT(t1); if (t2) clrT(t2);
    if (c.p === p) { c.p = null; p.done(-1); }
  }

  /** Kết thúc phiên đúng một lần: từ giờ `cur` là null (chunk báo `ended`), hẹn giờ nối lại bị huỷ, ffmpeg được dừng. */
  function end(c, why, msg) {
    if (c.ending) return c.ending;
    const text = red(msg != null && msg !== '' ? msg : (END_TEXT[why] || ''));
    const info = { id: c.id, why, msg: text, ms: Math.max(0, now() - c.startedAt), everLive: c.everLive, retries: c.retries };
    lastEnd = { id: c.id, why, msg: text, ms: info.ms };
    if (cur === c) cur = null;
    lastTail = c.tail;
    if (c.retryTimer) { clrT(c.retryTimer); c.retryTimer = null; }
    log('LIVE kết thúc: ' + why + (text ? ' — ' + text : ''));
    c.ending = (async () => {
      await closeProc(c);
      if (typeof env.onEnd === 'function') { try { env.onEnd(info); } catch (e) { /* bỏ qua */ } }
      return info;
    })();
    closing = c.ending.catch(() => {});
    return c.ending;
  }

  async function start(opts) {
    if (cur || starting) return { ok: false, why: 'running' };
    starting = true;
    try {
      await closing;                                       // phiên trước còn đang đóng ffmpeg thì đợi (không để hai ffmpeg cùng phát một khoá)
      const audio = opts && opts.audio === 'silent' ? 'silent' : 'input';
      let p = null;
      try { p = await env.prepare({ audio }); } catch (e) { p = null; }
      if (!p || p.ok !== true) return { ok: false, why: (p && typeof p.why === 'string' && p.why) || 'run' };
      const t = now();
      const c = { id: crypto.randomBytes(12).toString('hex'), audio, file: p.file, args: p.args, name: typeof p.name === 'string' ? p.name : '', gen: 1, p: null, status: 'connecting', startedAt: t, lastAt: t, liveSince: 0, bytesIn: 0, backlog: 0, retries: 0, retryAt: 0, everLive: false,
        stats: { frame: 0, fps: 0, kbps: 0, speed: 0 }, lastError: null, warn: null, tail: [], retryTimer: null, ending: null };
      if (!spawnProc(c)) return { ok: false, why: 'spawn' };
      cur = c; lastEnd = null;
      log('LIVE bắt đầu (' + (p.shown ? red(p.shown) : '') + ')');
      return { ok: true, id: c.id, gen: c.gen, audio };
    } finally { starting = false; }
  }

  function chunk(id, gen, data) {
    const c = cur;
    if (!c || typeof id !== 'string' || id !== c.id) return Promise.resolve(lastEnd && id === lastEnd.id ? { ok: false, why: 'ended', end: lastEnd } : { ok: false, why: 'noid' });
    const buf = toBuffer(data);
    if (!buf) return Promise.resolve({ ok: false, why: 'data' });
    if (buf.length > MAX_CHUNK) return Promise.resolve({ ok: false, why: 'toobig' });
    c.lastAt = now();
    if (c.status === 'retrying' || !c.p) return Promise.resolve({ ok: true, wait: true, gen: c.gen });
    if (gen !== c.gen) return Promise.resolve({ ok: true, stale: true, gen: c.gen });
    if (buf.length === 0) return Promise.resolve({ ok: true, gen: c.gen, bytes: c.bytesIn });
    c.bytesIn += buf.length; c.backlog += buf.length;
    if (c.backlog > MAX_BACKLOG) { end(c, 'overflow'); return Promise.resolve({ ok: false, why: 'ended', end: lastEnd }); }
    const p = c.p, n = buf.length;
    try { p.proc.stdin.write(buf, () => { if (c.p === p) c.backlog = Math.max(0, c.backlog - n); }); } catch (e) { c.backlog = Math.max(0, c.backlog - n); }
    return Promise.resolve({ ok: true, gen: c.gen, bytes: c.bytesIn });
  }

  async function stop(id, why) {
    const c = cur;
    if (!c || typeof id !== 'string' || id !== c.id) return { ok: false, why: lastEnd && id === lastEnd.id ? 'ended' : 'noid' };
    const w = STOP_WHY.includes(why) ? why : 'user';
    const info = await end(c, w);
    return { ok: true, why: w, ms: info.ms };
  }

  async function sweep() {
    const c = cur;
    if (!c || now() - c.lastAt < idleMs) return 0;
    await end(c, 'idle'); return 1;
  }
  async function closeAll() {
    const c = cur;
    if (!c) { await closing; return 0; }
    await end(c, 'quit'); return 1;
  }

  function state() {
    const c = cur, t = now();
    if (!c) return { active: false, status: 'idle', gen: 0, startedAt: 0, ms: 0, liveMs: 0, retries: 0, maxRetry: backoff.length, retryInMs: 0, everLive: false, bytesIn: 0, backlog: 0, audio: '', stats: { frame: 0, fps: 0, kbps: 0, speed: 0 }, load: 'ok', lastError: null, lastEnd };
    return { active: true, status: c.status, gen: c.gen, startedAt: c.startedAt, ms: Math.max(0, t - c.startedAt), liveMs: c.status === 'live' ? Math.max(0, t - c.liveSince) : 0, retries: c.retries, maxRetry: backoff.length,
      retryInMs: c.status === 'retrying' ? Math.max(0, c.retryAt - t) : 0, everLive: c.everLive, bytesIn: c.bytesIn, backlog: c.backlog, audio: c.audio, stats: Object.assign({}, c.stats),
      load: c.status === 'live' ? load(c.stats.speed) : 'ok', lastError: c.lastError ? Object.assign({}, c.lastError) : (c.warn ? Object.assign({ warn: true }, c.warn) : null), lastEnd: null };
  }
  const logLines = () => (cur ? cur.tail : lastTail).slice();

  return { start, chunk, stop, sweep, closeAll, state, log: logLines };
}

module.exports = { IDLE_MS, STOP_WAIT_MS, MAX_BACKLOG, STABLE_MS, BACKOFF, STOP_WHY, END_TEXT, createLiveSink };

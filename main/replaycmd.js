'use strict';
/**
 * GĐ21R.4 — LỆNH PHÁT LẠI GỬI TỚI CỬA SỔ TV, LOGIC THUẦN (không đụng Electron: mọi thứ đưa vào qua `env`).
 *   buildReplayCmd(input)  -> { ok:true, cmd:{ type:'replay', src:[ArrayBuffer…], mime, rate, segs, bytes } } | { ok:false, why }
 *        input = { src:[ArrayBuffer|TypedArray…], mime?, rate? }
 *        why: args · empty · toomany (> 31 đoạn) · toobig (> 256 MB) · badseg (đoạn rỗng / không phải dữ liệu nhị phân)
 *   const rp = createReplayPlay(env)      env = { hasTv() · mode() · send(cmd) }
 *   rp.play(input)  -> { ok:true, segs, bytes, rate } | { ok:false, why }   why còn có: nomode (KARAOKE) · notv (chưa mở màn LED) · nosend
 *   rp.stop()       -> { ok:true } | { ok:false, why:'notv' }               gửi { type:'replay', stop:true }; gọi nhiều lần vẫn an toàn
 * Quy ước: lệnh đi bằng kênh `mixer` nhưng CHỈ gửi cho cửa sổ TV (không broadcast: dữ liệu video lớn, và đây không phải trạng thái Bàn LED nên main/mixer.js không giữ).
 */
const { normRate } = require('./replayconf');

const MAX_SEGS = 31;                          // bộ đệm tối đa 60 giây / 2 giây = 30 đoạn (+1 dư)
const MAX_BYTES = 256 * 1024 * 1024;          // cùng trần RAM với bộ đệm (renderer/replaybuf.js)

function toArrayBuffer(x) {
  if (x instanceof ArrayBuffer) return x;
  if (ArrayBuffer.isView(x)) return x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength);
  return null;
}
/** 'video/mp4;codecs=avc1…' -> 'video/mp4'; chỉ nhận mp4/webm, còn lại về webm (trình phát tự dò). */
function normMime(m) {
  const base = typeof m === 'string' ? m.split(';')[0].trim().toLowerCase() : '';
  return base === 'video/mp4' || base === 'video/webm' ? base : 'video/webm';
}

function buildReplayCmd(input) {
  const o = input && typeof input === 'object' ? input : null;
  if (!o || !Array.isArray(o.src)) return { ok: false, why: 'args' };
  if (!o.src.length) return { ok: false, why: 'empty' };
  if (o.src.length > MAX_SEGS) return { ok: false, why: 'toomany' };
  const src = []; let bytes = 0;
  for (const x of o.src) {
    const b = toArrayBuffer(x);
    if (!b || b.byteLength === 0) return { ok: false, why: 'badseg' };
    bytes += b.byteLength;
    if (bytes > MAX_BYTES) return { ok: false, why: 'toobig' };
    src.push(b);
  }
  const rate = normRate(o.rate);
  return { ok: true, cmd: { type: 'replay', src, mime: normMime(o.mime), rate, segs: src.length, bytes } };
}

function createReplayPlay(env) {
  env = env || {};
  const call = (f, d) => { try { return typeof env[f] === 'function' ? env[f]() : d; } catch (e) { return d; } };
  function play(input) {
    if (call('mode', '') === 'KARAOKE') return { ok: false, why: 'nomode' };
    if (!call('hasTv', false)) return { ok: false, why: 'notv' };
    const b = buildReplayCmd(input);
    if (!b.ok) return b;
    try { if (typeof env.send !== 'function' || env.send(b.cmd) === false) return { ok: false, why: 'nosend' }; } catch (e) { return { ok: false, why: 'nosend' }; }
    return { ok: true, segs: b.cmd.segs, bytes: b.cmd.bytes, rate: b.cmd.rate };
  }
  function stop() {
    if (!call('hasTv', false)) return { ok: false, why: 'notv' };
    try { if (typeof env.send === 'function') env.send({ type: 'replay', stop: true }); } catch (e) { /* ignore */ }
    return { ok: true };
  }
  return { play, stop };
}

module.exports = { MAX_SEGS, MAX_BYTES, normMime, buildReplayCmd, createReplayPlay };

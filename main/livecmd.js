'use strict';
/**
 * GĐ21P.2 — TÌM ffmpeg + DỰNG DÒNG LỆNH PHÁT TRỰC TIẾP (logic thuần: mọi thứ ngoài — đĩa, PATH, chạy tiến trình — truyền vào `env`, test bằng node).
 *
 * Luồng hình: cửa sổ TV -> MediaRecorder (WebM vp8/vp9 + opus, bước 21P.3) -> stdin của ffmpeg -> x264 + aac -> FLV -> <máy chủ của đích>/<khoá> (YouTube · Facebook · RTMP khác; máy chủ chỉ lấy từ liveconf.TARGETS / normServer).
 * Không đóng gói ffmpeg kèm app (nặng 80–100 MB, x264 có ràng buộc GPL): người dùng chọn `ffmpeg.exe`, hoặc để vào `bin\`, hoặc có sẵn trong PATH.
 *
 *   findFfmpeg({ user, binDir, pathDirs, isWin, exists }) -> { ok:true, path, source:'user'|'bin'|'path' } | { ok:false, why:'usermissing'|'none', path? }
 *       Thứ tự: file người dùng chọn -> bin\ffmpeg.exe -> PATH. File người dùng chọn mà mất thì BÁO (không âm thầm dùng ffmpeg khác).
 *   parseProbe(versionText, encodersText) -> { version, h264, aac }
 *   encodeArgs({ kbps, fps, audio }) -> mảng đối số ffmpeg (KHÔNG có đích ra; không đi qua shell nên không có chuyện chèn lệnh)
 *   buildArgs({ kbps, fps, audio, key, server }) -> encodeArgs + ['-f','flv', '<server>/<khoá>']   (khoá là phần tử cuối cùng; `server` thiếu = YouTube; `server` phải là máy chủ sạch: ném lỗi nếu không)
 *   describe(args) -> chuỗi để ghi log/hiện lỗi, khoá luôn bị thay bằng *** (mọi địa chỉ rtmp/rtmps, không riêng YouTube)
 *   parseProgress(line) -> { frame, fps, kbps, speed } | null        classify(line, name?) -> { code, msg, fatal } | null  (name = tên đích để câu báo nói đúng nơi, mặc định «máy chủ phát»)        load(speed) -> 'ok'|'slow'|'bad'
 *   const lc = createLiveCmd(env)
 *   env = { conf (liveconf: get(), takeKey()), binDir() -> thư mục bin | null, pathDirs() -> [], isWin, exists(p) -> bool, run(file, args, timeoutMs) -> Promise<{ code, stdout, stderr }> }
 *   lc.check()          -> Promise<{ ok, why?, path, source, version, h264, aac }>     why: 'none'|'usermissing'|'run'|'noh264'|'noaac'   (path là đường dẫn ffmpeg, không phải bí mật)
 *   lc.prepare({audio}) -> Promise<{ ok:true, file, args, shown, source, name } | { ok:false, why:'nokey'|'noserver'|<why của check> }>   (noserver: đích «RTMP khác» chưa nhập địa chỉ)   CHỈ cho bộ phát ở main (`args` chứa khoá); KHÔNG đưa vào `methods`
 */
const path = require('path');
const { SERVER, TARGETS, normServer } = require('./liveconf');

const RES_MAX_W = 1920, RES_MAX_H = 1080;   // YouTube Full HD; màn LED lớn hơn thì thu nhỏ (4,5 Mbps không đủ cho 4K)
const AUDIO_KBPS = 128, AUDIO_HZ = 44100, GOP_SEC = 2;   // YouTube yêu cầu khung chính mỗi ≤ 4 giây (khuyến nghị 2)
const PROBE_MS = 8000;

function exeNames(isWin) { return isWin ? ['ffmpeg.exe'] : ['ffmpeg']; }
function join(isWin, a, b) { return (isWin ? path.win32 : path.posix).join(a, b); }

function findFfmpeg(o) {
  o = o || {};
  const exists = typeof o.exists === 'function' ? o.exists : () => false, isWin = !!o.isWin;
  const has = p => { try { return exists(p) === true; } catch (e) { return false; } };
  if (typeof o.user === 'string' && o.user) return has(o.user) ? { ok: true, path: o.user, source: 'user' } : { ok: false, why: 'usermissing', path: o.user };
  if (typeof o.binDir === 'string' && o.binDir) for (const n of exeNames(isWin)) { const p = join(isWin, o.binDir, n); if (has(p)) return { ok: true, path: p, source: 'bin' }; }
  for (const d of Array.isArray(o.pathDirs) ? o.pathDirs : []) {
    if (typeof d !== 'string' || !d) continue;
    for (const n of exeNames(isWin)) { const p = join(isWin, d, n); if (has(p)) return { ok: true, path: p, source: 'path' }; }
  }
  return { ok: false, why: 'none' };
}

function parseProbe(versionText, encodersText) {
  const v = /ffmpeg version\s+(\S+)/i.exec(String(versionText || ''));
  const enc = String(encodersText || '');
  return { version: v ? v[1] : '', h264: /^\s*V\S*\s+libx264\b/m.test(enc), aac: /^\s*A\S*\s+aac\b/m.test(enc) };
}

/** Phần mã hoá (chưa có đích ra). `audio`: 'input' = lấy tiếng trong luồng WebM (có thì dùng, không có thì bỏ) · 'silent' = thêm tiếng im lặng (YouTube cần có đường tiếng). */
function encodeArgs(o) {
  o = o || {};
  const kbps = Math.min(20000, Math.max(500, Math.round(Number(o.kbps)) || 4500));
  const fps = [24, 25, 30, 50, 60].includes(Number(o.fps)) ? Number(o.fps) : 30;
  const silent = o.audio === 'silent', gop = fps * GOP_SEC;
  const a = ['-hide_banner', '-loglevel', 'warning', '-stats', '-fflags', '+genpts', '-thread_queue_size', '512', '-f', 'webm', '-i', 'pipe:0'];
  if (silent) a.push('-f', 'lavfi', '-i', 'anullsrc=r=' + AUDIO_HZ + ':cl=stereo', '-shortest');
  // fps=… ép tốc độ khung đều (MediaRecorder cho khung thất thường); scale về chẵn + không quá 1920×1080; yuv420p cho YouTube
  // min(…) chỉ THU NHỎ khi nguồn lớn hơn 1920×1080; nguồn nhỏ giữ nguyên (không phóng to làm tốn CPU và băng thông)
  const vf = 'fps=' + fps + ",scale=w='min(" + RES_MAX_W + ",iw)':h='min(" + RES_MAX_H + ",ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,format=yuv420p";
  a.push('-map', '0:v:0', '-map', silent ? '1:a:0' : '0:a:0?', '-vf', vf,
    '-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'zerolatency', '-b:v', kbps + 'k', '-maxrate', kbps + 'k', '-bufsize', (kbps * 2) + 'k',
    '-g', String(gop), '-keyint_min', String(gop), '-sc_threshold', '0',
    '-c:a', 'aac', '-b:a', AUDIO_KBPS + 'k', '-ar', String(AUDIO_HZ), '-ac', '2', '-flvflags', 'no_duration_filesize');
  return a;
}

function buildArgs(o) {
  const k = o && typeof o.key === 'string' ? o.key : '';
  if (!/^[A-Za-z0-9_-]{4,100}$/.test(k)) throw new Error('khoá luồng không hợp lệ');   // khoá đi vào dòng lệnh: chỉ chữ/số/-/_ (liveconf đã lọc, kiểm lại lần nữa ở đây)
  const server = o && o.server != null ? o.server : SERVER;
  if (typeof server !== 'string' || !server || normServer(server) !== server) throw new Error('máy chủ phát không hợp lệ');   // chỉ rtmp(s):// sạch, đã chuẩn hoá (không user@, ?, dấu cách…)
  return encodeArgs(o).concat(['-f', 'flv', server + '/' + k]);
}

function describe(args) {
  // địa chỉ đầy đủ rtmp(s)://…/<khoá>: thay đoạn cuối (khoá) bằng ***, bất kể máy chủ nào
  return (Array.isArray(args) ? args : []).map(x => String(x).replace(/(rtmps?:\/\/[^\s]*\/)[^\s/]+/gi, '$1***')).join(' ');
}

/** "frame=  120 fps= 30 q=28.0 size=  1024kB time=00:00:04.00 bitrate=2097.2kbits/s speed=1.01x" */
function parseProgress(line) {
  const s = String(line || '');
  const f = /frame=\s*(\d+)/.exec(s), r = /bitrate=\s*([\d.]+)\s*kbits\/s/.exec(s), sp = /speed=\s*([\d.]+)x/.exec(s), fp = /fps=\s*([\d.]+)/.exec(s);
  if (!f || !sp) return null;
  return { frame: Number(f[1]), fps: fp ? Number(fp[1]) : 0, kbps: r ? Number(r[1]) : 0, speed: Number(sp[1]) };
}
/** Tốc độ mã hoá so với thời gian thật: ≥ 0,95 ổn · 0,8–0,95 chậm · < 0,8 không theo kịp (YouTube sẽ giật / ngắt). */
function load(speed) { const s = Number(speed); return !Number.isFinite(s) || s >= 0.95 ? 'ok' : s >= 0.8 ? 'slow' : 'bad'; }

const RULES = [
  [/Unknown encoder 'libx264'|Encoder libx264 not found/i, 'noh264', 'ffmpeg này không có bộ mã hoá H.264 (libx264). Hãy dùng bản ffmpeg "full" hoặc "essentials".', true],
  [/Invalid data found when processing input|EBML header parsing failed|Error while decoding stream/i, 'badin', 'ffmpeg không đọc được hình từ cửa sổ LED.', true],
  [/Could not resolve|Failed to resolve|getaddrinfo|Name or service not known|Network is unreachable|No route to host/i, 'net', 'Không nối được tới {n}. Kiểm tra mạng Internet.', true],
  [/Connection reset|Broken pipe|Error writing|av_interleaved_write_frame|Input\/output error|Connection timed out|Error muxing/i, 'drop', 'Mất kết nối tới {n} giữa chừng.', true],
  [/RTMP_Connect|rtmp.*(error|failed)|Handshake|Cannot open connection|Connection refused|Server returned [45]\d\d|Unknown error occurred|Error opening output/i, 'refused', '{n} không nhận luồng. Kiểm tra khoá luồng, địa chỉ máy chủ và buổi phát trực tiếp đã bật chưa.', true],
  [/non[- ]?monoton|Past duration .* too large|buffer underflow|Queue input is backward/i, 'timing', 'Hình/tiếng bị lệch nhịp (máy hơi chậm).', false]
];
function classify(line, name) {
  const s = String(line || '');
  if (!s.trim()) return null;
  const n = typeof name === 'string' && name.trim() ? name.trim().slice(0, 40) : 'máy chủ phát';
  for (const [re, code, msg, fatal] of RULES) if (re.test(s)) return { code, msg: msg.split('{n}').join(n), fatal };
  return null;
}

function createLiveCmd(env) {
  env = env || {};
  const safe = (f, d) => { try { return typeof f === 'function' ? f() : d; } catch (e) { return d; } };
  const isWin = env.isWin === true;
  async function check() {
    const conf = safe(() => env.conf.get(), { ffmpeg: '' }) || {};
    const f = findFfmpeg({ user: conf.ffmpeg, binDir: safe(env.binDir, null), pathDirs: safe(env.pathDirs, []), isWin, exists: env.exists });
    if (!f.ok) return { ok: false, why: f.why, path: f.path || '', source: '', version: '', h264: false, aac: false };
    let v, e;
    try { v = await env.run(f.path, ['-version'], PROBE_MS); e = await env.run(f.path, ['-hide_banner', '-encoders'], PROBE_MS); } catch (x) { v = null; }
    if (!v || v.code !== 0 || !e || e.code !== 0) return { ok: false, why: 'run', path: f.path, source: f.source, version: '', h264: false, aac: false };
    const p = parseProbe(v.stdout, e.stdout);
    const why = !p.h264 ? 'noh264' : !p.aac ? 'noaac' : '';
    return { ok: !why, why, path: f.path, source: f.source, version: p.version, h264: p.h264, aac: p.aac };
  }
  async function prepare(o) {
    const key = safe(() => env.conf.takeKey(), '');
    if (!key) return { ok: false, why: 'nokey' };
    const c = await check(); if (!c.ok) return { ok: false, why: c.why };
    const cf = safe(() => env.conf.get(), {}) || {};
    const server = typeof env.conf.takeServer === 'function' ? safe(() => env.conf.takeServer(), '') : SERVER;   // conf cũ (không có takeServer) = YouTube
    if (!server) return { ok: false, why: 'noserver' };
    let args; try { args = buildArgs({ kbps: cf.kbps, fps: cf.fps, audio: o && o.audio, key, server }); } catch (e) { return { ok: false, why: typeof e.message === 'string' && /máy chủ/.test(e.message) ? 'noserver' : 'nokey' }; }
    const name = TARGETS[cf.target] ? TARGETS[cf.target].name : TARGETS.youtube.name;
    return { ok: true, file: c.path, args, shown: describe(args), source: c.source, name };
  }
  return { check, prepare };
}

module.exports = { RES_MAX_W, RES_MAX_H, AUDIO_KBPS, GOP_SEC, PROBE_MS, findFfmpeg, parseProbe, encodeArgs, buildArgs, describe, parseProgress, load, classify, createLiveCmd };

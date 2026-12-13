'use strict';
/** U14.2a — đổi file ghi WebM → MP4 (logic thuần). KHÔNG BAO GIỜ xoá hay ghi đè file WebM.
 *  env = { ffmpeg() -> đường dẫn | '' · run(path,args,ms) -> Promise<{code,stderr}> · exists(p) · size(p) · unlink(p) }
 *  convert(webm) -> { ok:true, file, copied } | { ok:false, why:'input'|'noffmpeg'|'name'|'fail' } */
const PROBE_MS = 15000, CONVERT_MS = 6 * 3600 * 1000, MAX_NAMES = 50;

function createToMp4(env) {
  const safe = async (f, d) => { try { return await f(); } catch (e) { return d; } };
  async function convert(webm) {
    if (typeof webm !== 'string' || !/\.webm$/i.test(webm) || !(await safe(() => env.exists(webm), false))) return { ok: false, why: 'input' };
    const ff = await safe(() => env.ffmpeg(), '');
    if (!ff) return { ok: false, why: 'noffmpeg' };
    const base = webm.slice(0, -5);
    let out = '';
    for (let n = 1; n <= MAX_NAMES && !out; n++) {
      const p = base + (n > 1 ? ' (' + n + ')' : '') + '.mp4';
      if (!(await safe(() => env.exists(p), true))) out = p;
    }
    if (!out) return { ok: false, why: 'name' };
    // `ffmpeg -i` không có đầu ra trả mã lỗi nhưng vẫn in thông tin luồng ra stderr
    const info = await safe(() => env.run(ff, ['-hide_banner', '-i', webm], PROBE_MS), null);
    const text = String((info && info.stderr) || '');
    const h264 = /Video:\s*h264/i.test(text), aac = /Audio:\s*aac/i.test(text);
    const video = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2'];
    const audio = ['-c:a', aac ? 'copy' : 'aac'];
    const attempt = async v => {
      const args = ['-hide_banner', '-loglevel', 'error', '-n', '-i', webm, ...v, ...audio, '-movflags', '+faststart', out];
      const r = await safe(() => env.run(ff, args, CONVERT_MS), null);
      if (r && r.code === 0 && (await safe(() => env.size(out), 0)) > 0) return true;
      await safe(() => env.unlink(out));   // chỉ xoá MP4 dở do chính lần này tạo
      return false;
    };
    if (h264 && await attempt(['-c:v', 'copy'])) return { ok: true, file: out, copied: true };
    if (await attempt(video)) return { ok: true, file: out, copied: false };
    return { ok: false, why: 'fail' };
  }
  return { convert };
}
module.exports = { createToMp4 };

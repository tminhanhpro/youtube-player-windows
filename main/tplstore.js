'use strict';
// U20.5a — lõi Thư viện Mẫu tải về (thuần). templates.json + templates.json.sig:
//   { "items":[{ "id","name","category","ext","url","sha256","size","seconds","width","height",
//                "thumb","thumbSha256","thumbSize" }] }        ← ảnh xem trước (tuỳ chọn): JPG/PNG/WebP ≤ 300 KB
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { read, TIMEOUT } = require('./updatecheck');
const { download } = require('./updateapply');
const { verify } = require('./manifestsig');
const { normalize } = require('./supporturl');
const EXT = ['mp4', 'webm', 'jpg', 'png'], MAX_ITEMS = 500;
const LIST_MAX = 512 * 1024, THUMB_MAX = 300 * 1024, HEX = /^[0-9a-f]{64}$/i;
const text = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : '';
const num = v => Number.isFinite(v) && v > 0 ? v : 0;
// id chỉ gồm a-z 0-9 - nên tên file không thể thoát khỏi thư mục; tiền tố m- tránh tên cấm của Windows (con, nul…).
function item(x) {
  if (!x || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(x.id) || !EXT.includes(x.ext) || !normalize(x.url) || !/^[0-9a-f]{64}$/i.test(x.sha256) || !num(x.size)) return null;
  // ảnh sai định dạng thì chỉ bỏ ảnh, mẫu vẫn dùng được
  const tu = normalize(x.thumb), thumb = tu && HEX.test(x.thumbSha256) && num(x.thumbSize) && x.thumbSize <= THUMB_MAX ? { url: tu, sha256: x.thumbSha256.toLowerCase(), size: x.thumbSize } : null;
  return { thumb, id: x.id, name: text(x.name, 80) || x.id, category: text(x.category, 40) || 'Khác', ext: x.ext, url: normalize(x.url), sha256: x.sha256.toLowerCase(), size: x.size, seconds: num(x.seconds), width: num(x.width), height: num(x.height) };
}
const fileOf = (dir, it) => path.join(dir, 'm-' + it.id + '.' + it.ext);
const have = (dir, it) => { try { return fs.statSync(fileOf(dir, it)).size === it.size; } catch (e) { return false; } };
async function list({ url, publicKey, fetchFn = fetch, timeout = TIMEOUT }) {
  const u = normalize(url);
  if (!u) return { state: 'NO_URL', items: [] };
  if (!String(publicKey || '').trim()) return { state: 'NO_KEY', items: [] };
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), timeout);
  try {
    const s = new URL(u); s.pathname += '.sig';
    const data = await read(fetchFn, u, ac.signal, LIST_MAX), sig = await read(fetchFn, s.href, ac.signal);
    if (!verify(data, sig.toString('utf8'), publicKey)) return { state: 'BAD_SIG', items: [] };
    let j; try { j = JSON.parse(data.toString('utf8')); } catch (e) { return { state: 'BAD_DATA', items: [] }; }
    if (!j || !Array.isArray(j.items)) return { state: 'BAD_DATA', items: [] };
    const seen = new Set();
    return { state: 'OK', items: j.items.slice(0, MAX_ITEMS).map(item).filter(x => x && !seen.has(x.id) && seen.add(x.id)) };
  } catch (e) { return { state: e && e.message === 'BIG' ? 'BIG' : 'NET', items: [] }; }
  finally { clearTimeout(t); }
}
async function get({ dir, it, fetchFn = fetch, onProgress }) {
  const x = item(it);
  if (!x) return { ok: false, why: 'BAD_DATA' };
  try {
    fs.mkdirSync(dir, { recursive: true });
    const dest = fileOf(dir, x), part = dest + '.part';
    const r = await download({ url: x.url, sha256: x.sha256, size: x.size, dest: part, fetchFn, onProgress });
    if (!r.ok) return r;
    fs.renameSync(part, dest);
    return { ok: true, file: dest };
  } catch (e) { return { ok: false, why: 'DISK' }; }
}
// Loại ảnh nhận theo byte đầu file, không tin đuôi tên.
function mime(b) {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 8 && b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'image/png';
  if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return '';
}
const good = (b, t) => b.length === t.size && crypto.createHash('sha256').update(b).digest('hex') === t.sha256 && !!mime(b);
const dataUrl = b => ({ ok: true, data: 'data:' + mime(b) + ';base64,' + b.toString('base64') });
/** Ảnh xem trước: lấy từ bộ nhớ đệm (tên = SHA-256), chưa có thì tải, kiểm rồi lưu. -> { ok, data } | { ok:false, why } */
async function thumb({ cacheDir, it, fetchFn = fetch, timeout = TIMEOUT }) {
  const t = it && it.thumb;
  if (!t || !HEX.test(t.sha256)) return { ok: false, why: 'NONE' };
  const file = path.join(cacheDir, t.sha256);
  try { const b = fs.readFileSync(file); if (good(b, t)) return dataUrl(b); } catch (e) { /* chưa có */ }
  const ac = new AbortController(), timer = setTimeout(() => ac.abort(), timeout);
  try {
    const b = await read(fetchFn, t.url, ac.signal, THUMB_MAX);
    if (!good(b, t)) return { ok: false, why: 'BAD_HASH' };
    try { fs.mkdirSync(cacheDir, { recursive: true }); fs.writeFileSync(file, b); } catch (e) { /* không lưu được vẫn hiện ảnh */ }
    return dataUrl(b);
  } catch (e) { return { ok: false, why: e && e.message === 'BIG' ? 'BIG' : 'NET' }; }
  finally { clearTimeout(timer); }
}
module.exports = { THUMB_MAX, item, fileOf, have, list, get, thumb };

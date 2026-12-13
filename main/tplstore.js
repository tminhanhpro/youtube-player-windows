'use strict';
// U20.5a — lõi Thư viện Mẫu tải về (thuần). templates.json + templates.json.sig:
//   { "items":[{ "id","name","category","ext","url","sha256","size","seconds","width","height" }] }
const fs = require('fs'), path = require('path');
const { read, TIMEOUT } = require('./updatecheck');
const { download } = require('./updateapply');
const { verify } = require('./manifestsig');
const { normalize } = require('./supporturl');
const EXT = ['mp4', 'webm', 'jpg', 'png'], MAX_ITEMS = 500;
const text = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : '';
const num = v => Number.isFinite(v) && v > 0 ? v : 0;
// id chỉ gồm a-z 0-9 - nên tên file không thể thoát khỏi thư mục; tiền tố m- tránh tên cấm của Windows (con, nul…).
function item(x) {
  if (!x || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(x.id) || !EXT.includes(x.ext) || !normalize(x.url) || !/^[0-9a-f]{64}$/i.test(x.sha256) || !num(x.size)) return null;
  return { id: x.id, name: text(x.name, 80) || x.id, category: text(x.category, 40) || 'Khác', ext: x.ext, url: normalize(x.url), sha256: x.sha256.toLowerCase(), size: x.size, seconds: num(x.seconds), width: num(x.width), height: num(x.height) };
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
    const data = await read(fetchFn, u, ac.signal), sig = await read(fetchFn, s.href, ac.signal);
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
module.exports = { item, fileOf, have, list, get };

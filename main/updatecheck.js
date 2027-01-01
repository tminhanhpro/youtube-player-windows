'use strict';
// U20.3 — kiểm tra bản mới (thuần; fetch đưa vào được). Chỉ https, ≤ 100 KB, quá 10 giây thì bỏ, chữ ký .sig phải đúng.
const { verify } = require('./manifestsig');
const { normalize } = require('./supporturl');
const MAX = 100 * 1024, TIMEOUT = 10000, VER = /^\d+\.\d+\.\d+$/;
function newer(a, b) {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}
async function read(fetchFn, url, signal, max = MAX) {
  const r = await fetchFn(url, { signal, redirect: 'follow', cache: 'no-store' });
  if (!r.ok || (r.url && !/^https:/i.test(r.url))) throw new Error('NET');
  const parts = []; let n = 0;
  for await (const c of r.body) { n += c.length; if (n > max) throw new Error('BIG'); parts.push(Buffer.from(c)); }
  return Buffer.concat(parts);
}
/** -> { state: 'NO_URL'|'NO_KEY'|'NET'|'BIG'|'BAD_SIG'|'BAD_DATA'|'LATEST'|'NEW', version?, notes? } */
async function check({ url, current, publicKey, fetchFn = fetch, timeout = TIMEOUT }) {
  const u = normalize(url);
  if (!u) return { state: 'NO_URL' };
  if (!String(publicKey || '').trim()) return { state: 'NO_KEY' };
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), timeout);
  try {
    const sigUrl = new URL(u); sigUrl.pathname += '.sig';
    const data = await read(fetchFn, u, ac.signal), sig = await read(fetchFn, sigUrl.href, ac.signal);
    if (!verify(data, sig.toString('utf8'), publicKey)) return { state: 'BAD_SIG' };
    let j; try { j = JSON.parse(data.toString('utf8')); } catch (e) { return { state: 'BAD_DATA' }; }
    if (!j || !VER.test(j.version)) return { state: 'BAD_DATA' };
    return newer(j.version, current) ? { state: 'NEW', version: j.version, notes: String(j.notes || '').slice(0, 500), file: { url: j.url, sha256: j.sha256, size: j.size } } : { state: 'LATEST' };
  } catch (e) { return { state: e && e.message === 'BIG' ? 'BIG' : 'NET' }; }
  finally { clearTimeout(t); }
}
// Địa chỉ điền sẵn: cái người dùng đã nhập, chưa có thì cái workflow ghi vào package.json lúc build.
const address = (saved, pkg) => normalize(saved) || normalize((pkg || {}).sledUpdateUrl);
module.exports = { MAX, TIMEOUT, newer, check, read, address };

'use strict';
/**
 * GĐ21G.2 — BỘ GHI FILE của Ghi hình (phía main). Nhận từng mảnh ~1 giây từ bảng điều khiển và NỐI THẲNG vào file,
 * không giữ cả video trong RAM (mỗi lúc chỉ có mảnh đang ghi).
 *
 * Không dùng Electron/fs trực tiếp: mọi thứ ngoài truyền vào `env` nên test bằng node.
 *   const rec = createRecorderSink(env)
 *   env = {
 *     dir() -> string                      thư mục lưu (main quyết định; renderer KHÔNG được chọn đường dẫn)
 *     mkdir(dir) -> Promise                tạo thư mục nếu chưa có (recursive)
 *     createWriteStream(file) -> stream    mở file MỚI (cờ 'wx': có rồi thì lỗi EEXIST, không bao giờ ghi đè)
 *     unlink(file) -> Promise              xoá file rỗng khi dừng mà chưa có byte nào
 *     join(dir, name) -> string            path.join
 *     now() -> ms                          (tuỳ chọn; test dùng đồng hồ giả)
 *     idleMs                               (tuỳ chọn) quá ngần này không có mảnh nào thì coi như bảng điều khiển đã mất → tự đóng file (mặc định 15 giây)
 *   }
 *   rec.start({ ext })      -> { ok:true, id, file, name } | { ok:false, why }       ext: 'mp4' | 'webm'
 *   rec.chunk(id, data)     -> Promise<{ ok:true, bytes } | { ok:false, why }>       bytes = tổng đã ghi; data: ArrayBuffer | Uint8Array | Buffer
 *   rec.stop(id)            -> Promise<{ ok:true, file, bytes, removed } | { ok:false, why }>
 *   rec.state()             -> { active, id, file, bytes, startedAt }
 *   rec.sweep()             -> Promise<number>   đóng mọi bản ghi bị bỏ rơi (main gọi theo nhịp); trả số bản ghi đã đóng
 *   rec.closeAll()          -> Promise<number>   đóng hết (lúc thoát app)
 *
 * Lý do lỗi (why): running · ext · dir · open · noid · data · toobig · write · closed
 * Quy tắc: (a) chỉ MỘT bản ghi chạy một lúc; (b) `id` là mã ngẫu nhiên do main cấp, không đoán được; (c) tên file do main đặt
 * (`Ghi-hinh_YYYY-MM-DD_HH-MM-SS.ext`, trùng thì thêm `-2`, `-3`...), renderer chỉ chọn đuôi trong danh sách trắng;
 * (d) các mảnh của một bản ghi được ghi ĐÚNG THỨ TỰ gọi dù gọi dồn; (e) lỗi ghi (đầy ổ đĩa...) thì bản ghi bị đóng ngay và báo `write`.
 */
const crypto = require('crypto');

const EXTS = ['mp4', 'webm'];
const MAX_CHUNK = 64 * 1024 * 1024;    // một mảnh 1 giây ở 50 Mbps chỉ ~6 MB; lớn hơn nhiều là sai
const IDLE_MS = 15000;
const MAX_NAME_TRIES = 50;

const pad = n => String(n).padStart(2, '0');
/** Tên file theo giờ máy (không có ký tự cấm của Windows: không `:`). */
function fileName(ms, ext, n) {
  const d = new Date(ms);
  const base = 'Ghi-hinh_' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + '_' + pad(d.getHours()) + '-' + pad(d.getMinutes()) + '-' + pad(d.getSeconds());
  return base + (n > 1 ? '-' + n : '') + '.' + ext;
}

/** Đổi dữ liệu IPC (ArrayBuffer / Uint8Array / Buffer) thành Buffer, không sao chép khi có thể. Không hợp lệ thì null. */
function toBuffer(data) {
  try {
    if (Buffer.isBuffer(data)) return data;
    if (data instanceof ArrayBuffer) return Buffer.from(data);
    if (ArrayBuffer.isView(data)) return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  } catch (e) { /* rơi xuống null */ }
  return null;
}

function createRecorderSink(env) {
  env = env || {};
  const fn = (k, d) => (typeof env[k] === 'function' ? env[k] : d);
  const now = () => { try { const t = fn('now', Date.now)(); return Number.isFinite(t) ? t : Date.now(); } catch (e) { return Date.now(); } };
  const idleMs = Number.isFinite(env.idleMs) && env.idleMs > 0 ? env.idleMs : IDLE_MS;
  let cur = null;        // { id, file, stream, bytes, startedAt, lastAt, queue:Promise, failed:bool, closing:Promise|null }
  let starting = false;

  /** Ghi một mảnh và chờ ghi xong (tôn trọng áp lực ghi của stream). */
  function writeOne(stream, buf) {
    return new Promise((resolve, reject) => {
      let done = false;
      const ok = e => { if (done) return; done = true; e ? reject(e) : resolve(); };
      try { stream.write(buf, ok); } catch (e) { ok(e); }
    });
  }
  function endStream(stream) {
    return new Promise(resolve => {
      let done = false; const fin = () => { if (!done) { done = true; resolve(); } };
      try { stream.once('error', fin); } catch (e) { /* bỏ qua */ }
      try { stream.end(fin); } catch (e) { fin(); }
    });
  }

  async function start(opts) {
    const ext = opts && typeof opts.ext === 'string' ? opts.ext : '';
    if (!EXTS.includes(ext)) return { ok: false, why: 'ext' };
    if (cur || starting) return { ok: false, why: 'running' };
    starting = true;
    try {
      let dir = '';
      try { dir = String(fn('dir', () => '')() || ''); } catch (e) { dir = ''; }
      if (!dir) return { ok: false, why: 'dir' };
      try { await fn('mkdir', async () => {})(dir); } catch (e) { return { ok: false, why: 'dir' }; }
      const t0 = now();
      for (let n = 1; n <= MAX_NAME_TRIES; n++) {
        const name = fileName(t0, ext, n), file = fn('join', (a, b) => a + '/' + b)(dir, name);
        let stream = null;
        try { stream = fn('createWriteStream', () => { throw new Error('no fs'); })(file); } catch (e) { return { ok: false, why: 'open' }; }
        // createWriteStream báo lỗi mở file (kể cả EEXIST) qua sự kiện, nên chờ 'open' hoặc 'error'.
        const r = await new Promise(res => {
          let done = false; const fin = v => { if (!done) { done = true; res(v); } };
          try { stream.once('open', () => fin({ ok: true })); stream.once('error', e => fin({ ok: false, code: e && e.code })); } catch (e) { fin({ ok: false, code: '' }); }
        });
        if (!r.ok) { if (r.code === 'EEXIST') continue; return { ok: false, why: 'open' }; }
        const id = crypto.randomBytes(12).toString('hex');
        const c = { id, file, name, stream, bytes: 0, startedAt: t0, lastAt: t0, queue: Promise.resolve(), failed: false, closing: null };
        // Lỗi đến SAU khi đã mở (đầy ổ đĩa, rút USB): ghi nhận để mảnh sau báo `write`.
        try { stream.on('error', () => { c.failed = true; }); } catch (e) { /* bỏ qua */ }
        cur = c;
        return { ok: true, id, file, name };
      }
      return { ok: false, why: 'open' };
    } finally { starting = false; }
  }

  /** Đóng bản ghi `c`: chờ các mảnh còn xếp hàng, đóng file, xoá nếu rỗng. Gọi nhiều lần vẫn chỉ đóng một lần. */
  function close(c) {
    if (c.closing) return c.closing;
    if (cur === c) cur = null;                       // từ giờ bản ghi mới có thể bắt đầu
    c.closing = (async () => {
      try { await c.queue; } catch (e) { /* mảnh lỗi đã được ghi nhận bằng c.failed */ }
      await endStream(c.stream);
      let removed = false;
      if (c.bytes === 0) { try { await fn('unlink', async () => {})(c.file); removed = true; } catch (e) { /* bỏ qua */ } }
      if (!removed && c.bytes > 0) { try { fn('closed', () => {})(c.file); } catch (e) { /* U14.2b: việc sau khi ghi không được làm hỏng bộ ghi */ } }
      return { ok: true, file: c.file, bytes: c.bytes, removed, failed: c.failed };
    })();
    return c.closing;
  }

  function chunk(id, data) {
    const c = cur;
    if (!c || typeof id !== 'string' || id !== c.id) return Promise.resolve({ ok: false, why: 'noid' });
    if (c.failed) { close(c); return Promise.resolve({ ok: false, why: 'write' }); }
    const buf = toBuffer(data);
    if (!buf) return Promise.resolve({ ok: false, why: 'data' });
    if (buf.length > MAX_CHUNK) return Promise.resolve({ ok: false, why: 'toobig' });
    c.lastAt = now();
    if (buf.length === 0) return Promise.resolve({ ok: true, bytes: c.bytes });
    // Xếp hàng theo thứ tự gọi: mảnh sau chỉ ghi khi mảnh trước đã xong (gọi dồn cũng không đảo thứ tự).
    const p = c.queue.then(async () => {
      if (c.failed) return { ok: false, why: 'write' };
      try { await writeOne(c.stream, buf); } catch (e) { c.failed = true; return { ok: false, why: 'write' }; }
      c.bytes += buf.length;
      return { ok: true, bytes: c.bytes };
    });
    c.queue = p.catch(() => {});
    return p.then(r => { if (!r.ok) close(c); return r; });
  }

  async function stop(id) {
    const c = cur;
    if (!c || typeof id !== 'string' || id !== c.id) return { ok: false, why: 'noid' };
    const r = await close(c);
    return { ok: true, file: r.file, bytes: r.bytes, removed: r.removed };
  }

  async function sweep() {
    const c = cur;
    if (!c || now() - c.lastAt < idleMs) return 0;
    await close(c); return 1;
  }
  async function closeAll() {
    const c = cur;
    if (!c) return 0;
    await close(c); return 1;
  }

  return { start, chunk, stop, sweep, closeAll, state: () => (cur ? { active: true, id: cur.id, file: cur.file, bytes: cur.bytes, startedAt: cur.startedAt } : { active: false, id: '', file: '', bytes: 0, startedAt: 0 }) };
}

module.exports = { EXTS, MAX_CHUNK, IDLE_MS, fileName, toBuffer, createRecorderSink };

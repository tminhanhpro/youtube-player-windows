'use strict';
/**
 * U18.2 — Ưu tiên GPU qua Windows. LOGIC THUẦN (không Electron, không chạy lệnh thật): lệnh `reg` và nơi lưu đưa vào qua `deps`.
 *
 * Thực tế kỹ thuật (nói đúng với người dùng): Electron/Chromium dùng MỘT tiến trình đồ hoạ chung cho cả app, nên KHÔNG chọn riêng card cho cửa sổ Output.
 * Việc làm được là (1) đặt «ưu tiên GPU» của Windows cho file .exe đang chạy (registry HKCU\...\DirectX\UserGpuPreferences, giống Cài đặt → Hiển thị → Đồ hoạ),
 * Windows áp cho cả app ở lần mở kế tiếp → phải KHỞI ĐỘNG LẠI app; (2) tắt giải mã video bằng phần cứng bằng cờ Chromium (đọc từ settings.json trước app.ready).
 *
 *   normPref(raw)              -> { render:'auto'|'high'|'saving', decode:'auto'|'off' }   (R4: giá trị lạ → 'auto')
 *   readPrefFile(file, fsLike) -> pref   (đọc ĐỒNG BỘ settings.json trước app.ready; không ném lỗi)
 *   startupSwitches(pref)      -> ['disable-accelerated-video-decode'] | []
 *   exeOk(p)                   -> true nếu là đường dẫn .exe tuyệt đối kiểu Windows, không ký tự điều khiển/dấu nháy kép
 *   regAddArgs / regDeleteArgs / regQueryArgs (exe, render) -> mảng đối số cho reg.exe (KHÔNG qua shell) hoặc null nếu không hợp lệ
 *   parseRegQuery(text, exe)   -> 'high' | 'saving' | 'other' | 'none'
 *   describeRestart(...)       -> chữ giải thích
 *   createGpuPref(deps)        -> { get(), set(partial), needsRestart(), started() }
 * deps = { platform, packaged, execPath, load() -> raw, save(pref), runReg(args) -> Promise<{ code, out }>, startup?: pref }
 */
const KEY = 'HKCU\\Software\\Microsoft\\DirectX\\UserGpuPreferences';
const RENDER = Object.freeze(['auto', 'high', 'saving']);
const DECODE = Object.freeze(['auto', 'off']);
const REG_VALUE = Object.freeze({ high: 'GpuPreference=2;', saving: 'GpuPreference=1;' });
const DECODE_SWITCH = 'disable-accelerated-video-decode';
const SETTINGS_KEY = 'gpuPref';

const normPref = raw => {
  const r = raw && typeof raw === 'object' ? raw : {};
  return { render: RENDER.includes(r.render) ? r.render : 'auto', decode: DECODE.includes(r.decode) ? r.decode : 'auto' };
};

/** Đọc ĐỒNG BỘ một file settings.json (trước app.ready, lúc Store chưa tạo). Hỏng/thiếu = mặc định. */
function readPrefFile(file, fsLike) {
  try {
    const f = fsLike || require('fs');
    const t = f.readFileSync(file, 'utf8');
    if (typeof t !== 'string' || t.length > 8e6) return normPref(null);
    const j = JSON.parse(t);
    return normPref(j && typeof j === 'object' ? j[SETTINGS_KEY] : null);
  } catch (e) { return normPref(null); }
}

const startupSwitches = pref => (normPref(pref).decode === 'off' ? [DECODE_SWITCH] : []);

function exeOk(p) {
  if (typeof p !== 'string' || p.length < 7 || p.length > 259) return false;
  if (/[\u0000-\u001f\u007f"<>|*?]/.test(p)) return false;
  return /^[A-Za-z]:\\/.test(p) && /\.exe$/i.test(p);
}

function regAddArgs(exe, render) {
  if (!exeOk(exe) || !REG_VALUE[render]) return null;
  return ['add', KEY, '/v', exe, '/t', 'REG_SZ', '/d', REG_VALUE[render], '/f'];
}
function regDeleteArgs(exe) { return exeOk(exe) ? ['delete', KEY, '/v', exe, '/f'] : null; }
function regQueryArgs(exe) { return exeOk(exe) ? ['query', KEY, '/v', exe] : null; }

/** Đọc kết quả `reg query`: dòng «    <tên>    REG_SZ    GpuPreference=2;». Không có dòng của exe này = 'none'. */
function parseRegQuery(text, exe) {
  if (typeof text !== 'string' || !exeOk(exe)) return 'none';
  const want = exe.toLowerCase();
  for (const line of text.split(/\r?\n/)) {
    const i = line.toLowerCase().indexOf(want);
    if (i < 0) continue;
    const rest = line.slice(i + exe.length);
    const m = /\bREG_SZ\s+(.*?)\s*$/i.exec(rest);
    if (!m) continue;
    const v = m[1];
    if (/(^|;)\s*GpuPreference=2\s*;?/i.test(v)) return 'high';
    if (/(^|;)\s*GpuPreference=1\s*;?/i.test(v)) return 'saving';
    return 'other';
  }
  return 'none';
}

const RENDER_LABEL = { auto: 'Tự động (để Windows quyết định)', high: 'Hiệu năng cao', saving: 'Tiết kiệm điện' };
const DECODE_LABEL = { auto: 'Tự động', off: 'Tắt giải mã bằng phần cứng' };

function createGpuPref(deps) {
  const d = deps || {};
  const win = d.platform === 'win32';
  const startPref = normPref(d.startup || (typeof d.load === 'function' ? d.load() : null));
  const run = async args => { try { const r = await d.runReg(args); return r && typeof r === 'object' ? r : { code: -1, out: '' }; } catch (e) { return { code: -1, out: '' }; } };
  const canReg = () => win && d.packaged === true && exeOk(d.execPath) && typeof d.runReg === 'function';
  const saved = () => normPref(typeof d.load === 'function' ? d.load() : null);
  const restartNeeded = p => p.render !== startPref.render || p.decode !== startPref.decode;

  async function registryState() {
    if (!canReg()) return null;
    const r = await run(regQueryArgs(d.execPath));
    if (r.code !== 0) return 'none';   // reg query trả mã 1 khi chưa có giá trị
    return parseRegQuery(String(r.out || ''), d.execPath);
  }

  return {
    started: () => ({ ...startPref }),
    needsRestart: () => restartNeeded(saved()),
    /** -> { pref, startedWith, needsRestart, canRegistry, registry, reason? }  (reason: 'PLATFORM' | 'DEV' khi không ghi được ưu tiên Windows) */
    async get() {
      const pref = saved();
      const reason = !win ? 'PLATFORM' : d.packaged !== true ? 'DEV' : '';
      return { pref, startedWith: { ...startPref }, needsRestart: restartNeeded(pref), canRegistry: canReg(), registry: await registryState(), reason: reason || undefined };
    },
    /** Đổi một hoặc cả hai ô. Lưu TRƯỚC, rồi ghi/xoá registry; registry lỗi thì báo nhưng cài đặt vẫn lưu (ô giải mã vẫn có tác dụng). */
    async set(partial) {
      const p = partial && typeof partial === 'object' ? partial : {};
      const cur = saved();
      const next = normPref({ render: p.render === undefined ? cur.render : p.render, decode: p.decode === undefined ? cur.decode : p.decode });
      try { d.save(next); } catch (e) { return { ok: false, reason: 'SAVE', pref: cur }; }
      let regOk = true, regReason = '';
      if (next.render !== cur.render || (next.render !== 'auto' && canReg())) {
        if (!win) { regOk = false; regReason = 'PLATFORM'; }
        else if (d.packaged !== true) { regOk = false; regReason = 'DEV'; }
        else if (!canReg()) { regOk = false; regReason = 'NOEXE'; }
        else if (next.render === 'auto') {
          const r = await run(regDeleteArgs(d.execPath));
          regOk = r.code === 0 || r.code === 1;   // 1 = không có giá trị để xoá: cũng là «đã tự động»
          if (!regOk) regReason = 'REG';
        } else {
          const r = await run(regAddArgs(d.execPath, next.render));
          regOk = r.code === 0;
          if (!regOk) regReason = 'REG';
        }
      }
      return { ok: true, pref: next, needsRestart: restartNeeded(next), regOk, regReason: regReason || undefined, registry: await registryState() };
    }
  };
}

/** Câu nói đúng với cái làm được (không hứa «Output mở lại»): chỉ khởi động lại cả app mới đổi được. */
function describeRestart(info) {
  const i = info && typeof info === 'object' ? info : {};
  if (!i.needsRestart) return '';
  return 'Đã lưu. Cần KHỞI ĐỘNG LẠI app để áp dụng (Windows chỉ đổi card cho tiến trình lúc nó mở; cả app và cửa sổ Output dùng chung một tiến trình đồ hoạ nên không đổi riêng Output được).';
}

module.exports = { KEY, RENDER, DECODE, REG_VALUE, DECODE_SWITCH, SETTINGS_KEY, RENDER_LABEL, DECODE_LABEL, normPref, readPrefFile, startupSwitches, exeOk, regAddArgs, regDeleteArgs, regQueryArgs, parseRegQuery, createGpuPref, describeRestart };

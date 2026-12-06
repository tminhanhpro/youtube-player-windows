'use strict';
/**
 * U3.3 — Thông tin ứng dụng (mục «Thông tin» trong Cài đặt). Logic THUẦN: mọi thứ ngoài (đọc phiên bản công cụ, màn hình, dự án...) đưa vào qua `deps`.
 *   parseToolVersion(tool, text) -> chuỗi ngắn | ''      tool: 'yt-dlp' | 'deno' | 'ffmpeg' (đọc từ kết quả `--version`)
 *   maskHome(text, home)         -> thay thư mục người dùng bằng %USERPROFILE% (không để lộ tên tài khoản Windows khi gửi chẩn đoán)
 *   rows(info)                   -> [{ id, label, value }] để vẽ lên màn hình
 *   diagnosticText(info, {home}) -> văn bản sao chép gửi người hỗ trợ
 *   createAbout(deps)            -> { get() -> Promise<{ info, rows, text }> }   (phiên bản công cụ chỉ đọc một lần rồi nhớ)
 * An toàn: info chỉ được dựng từ DANH SÁCH TRƯỜNG CỐ ĐỊNH bên dưới (không đọc khoá luồng, token ghép nối, PIN, mã bản quyền); không đọc được thì «không rõ», không ném lỗi (R4).
 * deps = { app:{name,version,author}, electron, os, tool(name)->Promise<{found, version, source?}>, project()->{name,dirty}, output()->{state, display?, canvas?}, gpus()->[tên], logDir()->string, home? }
 */
const clip = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : '');

function parseToolVersion(tool, text) {
  const t = typeof text === 'string' ? text.slice(0, 4000) : '';
  let m;
  if (tool === 'yt-dlp') { m = /^\s*(\d{4}\.\d{1,2}\.\d{1,2}(?:\.\d+)?)/.exec(t); return m ? m[1] : ''; }
  if (tool === 'deno') { m = /^\s*deno\s+(\d+\.\d+\.\d+\S*)/im.exec(t); return m ? m[1] : ''; }
  if (tool === 'ffmpeg') { m = /ffmpeg version\s+(\S+)/i.exec(t); return m ? m[1].slice(0, 40) : ''; }
  return '';
}

function maskHome(text, home) {
  const s = typeof text === 'string' ? text : '';
  const h = typeof home === 'string' ? home.trim() : '';
  if (h.length < 4) return s;
  const esc = [...h].map(c => (c === '\\' || c === '/' ? '[\\\\/]' : c.replace(/[.*+?^${}()|[\]]/g, '\\$&'))).join('');
  return s.replace(new RegExp(esc, 'gi'), '%USERPROFILE%');
}

const toolText = t => (!t || !t.found ? 'THIẾU' : (t.version ? t.version : 'có (không đọc được phiên bản)') + (t.source ? ' · ' + t.source : ''));

function rows(info) {
  const i = info && typeof info === 'object' ? info : {};
  const a = i.app || {}, tl = i.tools || {}, o = i.output || {}, p = i.project || {};
  const gp = Array.isArray(i.gpus) ? i.gpus.filter(x => typeof x === 'string' && x) : [];
  const out = [
    { id: 'app', label: 'Ứng dụng', value: (clip(a.name, 60) + ' ' + clip(a.version, 24)).trim() || 'không rõ' },
    { id: 'dev', label: 'Phát triển bởi', value: clip(a.author, 60) || 'không rõ' },
    { id: 'sys', label: 'Hệ thống', value: (clip(i.os, 120) + (i.electron ? ' · Electron ' + clip(i.electron, 24) : '')).replace(/^ · /, '') || 'không rõ' },
    { id: 'ytdlp', label: 'yt-dlp', value: toolText(tl.ytdlp) },
    { id: 'deno', label: 'deno', value: toolText(tl.deno) },
    { id: 'ffmpeg', label: 'ffmpeg', value: toolText(tl.ffmpeg) },
    { id: 'project', label: 'Dự án', value: (clip(p.name, 80) || 'không rõ') + (p.dirty ? ' (có thay đổi chưa lưu)' : '') },
    { id: 'output', label: 'Output', value: clip(o.state, 60) || 'không rõ' },
    { id: 'display', label: 'Màn hình Output', value: clip(o.display, 120) || 'chưa có' },
    { id: 'canvas', label: 'Kích thước đầu ra', value: clip(o.canvas, 60) || 'không rõ' },
    { id: 'gpu', label: 'Card đồ hoạ', value: gp.length ? gp.slice(0, 4).map((n, k) => 'GPU ' + (k + 1) + ': ' + clip(n, 80)).join(' · ') : 'không đọc được' },
    { id: 'log', label: 'Thư mục nhật ký', value: clip(i.logDir, 260) || 'không rõ' }
  ];
  return out;
}

function diagnosticText(info, opt) {
  const home = opt && opt.home;
  const body = rows(info).map(r => r.label + ': ' + r.value).join('\n');
  return maskHome('=== THÔNG TIN CHẨN ĐOÁN ===\n' + body + '\n(Không chứa khoá luồng, mã ghép nối điện thoại hay mã bản quyền.)', home);
}

function createAbout(d) {
  d = d || {};
  const safe = async (f, def) => { try { const v = typeof f === 'function' ? await f() : def; return v === undefined ? def : v; } catch (e) { return def; } };
  let tools = null;
  async function readTools() {
    if (tools) return tools;
    const names = [['ytdlp', 'yt-dlp'], ['deno', 'deno'], ['ffmpeg', 'ffmpeg']], out = {};
    for (const [k, n] of names) {
      const r = await safe(() => d.tool(n), null);
      out[k] = r && typeof r === 'object' ? { found: r.found === true, version: clip(r.version, 40), source: clip(r.source, 12) } : { found: false, version: '', source: '' };
    }
    tools = out; return out;
  }
  async function get() {
    const app = Object.assign({ name: '', version: '', author: '' }, await safe(() => d.app, {}));
    const info = {
      app: { name: clip(app.name, 60), version: clip(app.version, 24), author: clip(app.author, 60) },
      electron: clip(await safe(() => d.electron, ''), 24), os: clip(await safe(() => d.os, ''), 120),
      tools: await readTools(),
      project: await safe(d.project, {}), output: await safe(d.output, {}),
      gpus: await safe(d.gpus, []), logDir: clip(await safe(d.logDir, ''), 260)
    };
    return { info, rows: rows(info).map(r => ({ id: r.id, label: r.label, value: maskHome(r.value, d.home) })), text: diagnosticText(info, { home: d.home }) };
  }
  return { get };
}

module.exports = { parseToolVersion, maskHome, rows, diagnosticText, createAbout };

'use strict';
/**
 * U18.1 — Liệt kê card đồ hoạ cho mục Cài đặt «Card đồ hoạ (GPU)»: «GPU 1: Intel(R) HD Graphics 630 (1.024 MB) · GPU 2: NVIDIA Quadro M1200 (≥ 4.095 MB)».
 * Hàm phân tích/ghép là THUẦN (không Electron/đĩa/mạng) để test bằng dữ liệu mẫu. Chỉ ĐỌC — không đổi gì ở máy (việc ghi ưu tiên GPU là U18.2).
 *   parseGpuList(text)         -> [{ name, bytes|null }] | null    (JSON của Win32_VideoController: Name, AdapterRAM)
 *   formatMb(mb)               -> '4.095 MB'                       (dấu chấm ngăn hàng nghìn kiểu Việt)
 *   memText(bytes)             -> { mb, capped, text } | null      (capped: Windows chỉ báo tối đa ~4 GB trong AdapterRAM nên card ≥ 4 GB hiện «≥ 4.095 MB»)
 *   buildView(list, usageGpus) -> { ok, gpus:[{ n, name, mb, capped, memText, pct }], text, reason? }
 *   createGpuList(deps)        -> { get(), reset() }
 * Ghép % tải từ sysmon (U3.1): theo TÊN nếu tên duy nhất ở cả hai bên, nếu không thì theo THỨ TỰ khi số card bằng nhau, nếu không thì «—» (null).
 * Cách ghép này là GẦN ĐÚNG — chưa kiểm chứng trên máy Windows có 2 card (xem tài liệu U18.3). Không đọc được thì trả `ok:false` (giao diện hiện lời giải thích), KHÔNG ném lỗi (R4).
 * deps = { platform, runPS(script) -> Promise<string|null>, usage?() -> [{name,pct}]|null, now?() }
 */
const LIST_SCRIPT = 'Get-CimInstance Win32_VideoController | Select-Object Name,AdapterRAM | ConvertTo-Json -Compress';
const MAX_GPUS = 6;                       // trần số card hiện ra (máy bình thường có 1–2)
const CAP_BYTES = 4293918720;             // AdapterRAM là số 32 bit: card ≥ 4 GB báo ~4.095 MB (hoặc 4.294.967.295 byte)
const RETRY_MS = 5000, MAX_AGE_MS = 10 * 60 * 1000;

const fin = v => typeof v === 'number' && Number.isFinite(v);

function jsonRows(text) {
  if (typeof text !== 'string') return null;
  const t = text.trim().replace(/^\uFEFF/, '');
  if (!t || t.length > 2e6) return null;
  let v; try { v = JSON.parse(t); } catch (e) { return null; }
  if (Array.isArray(v)) return v;
  return v && typeof v === 'object' ? [v] : null;   // PowerShell trả MỘT đối tượng (không phải mảng) khi chỉ có một dòng
}

function parseGpuList(text) {
  const rows = jsonRows(text); if (!rows) return null;
  const out = [];
  for (const r of rows) {
    if (!r || typeof r !== 'object' || typeof r.Name !== 'string') continue;
    const name = r.Name.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!name) continue;
    const b = r.AdapterRAM;
    out.push({ name, bytes: fin(b) && b > 0 ? Math.floor(b) : null });   // thiếu/0/âm/không phải số: không rõ dung lượng
  }
  return out.length ? out : null;
}

function formatMb(mb) {
  if (!fin(mb) || mb < 0) return '';
  return String(Math.round(mb)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' MB';
}

function memText(bytes) {
  if (!fin(bytes) || bytes <= 0) return null;
  const mb = Math.round(bytes / 1048576), capped = bytes >= CAP_BYTES;
  return { mb, capped, text: (capped ? '≥ ' : '') + formatMb(mb) };
}

function pickPct(name, i, list, usage) {
  if (!Array.isArray(usage) || !usage.length) return null;
  const same = usage.filter(u => u && u.name === name);
  if (same.length === 1 && list.filter(g => g.name === name).length === 1 && fin(same[0].pct)) return same[0].pct;   // tên duy nhất ở cả hai bên
  if (usage.length === list.length && usage[i] && fin(usage[i].pct)) return usage[i].pct;                              // cùng số card: theo thứ tự
  return null;
}

function buildView(list, usageGpus) {
  if (!Array.isArray(list) || !list.length) return { ok: false, gpus: [], text: '', reason: 'NONE' };
  const use = Array.isArray(usageGpus) ? usageGpus : null;
  const gpus = list.slice(0, MAX_GPUS).map((g, i) => {
    const m = memText(g.bytes);
    return { n: i + 1, name: g.name, mb: m ? m.mb : null, capped: m ? m.capped : false, memText: m ? m.text : '', pct: pickPct(g.name, i, list, use) };
  });
  const text = gpus.map(g => 'GPU ' + g.n + ': ' + g.name + (g.memText ? ' (' + g.memText + ')' : '')).join(' · ');
  return { ok: true, gpus, text };
}

function createGpuList(d) {
  const run = async s => { try { return await d.runPS(s); } catch (e) { return null; } };
  const now = () => (typeof d.now === 'function' ? d.now() : Date.now());
  const usage = () => { try { return typeof d.usage === 'function' ? d.usage() : null; } catch (e) { return null; } };
  let list = null, at = 0, tried = 0, pending = null;
  async function load() {
    if (d.platform !== 'win32' || typeof d.runPS !== 'function') return null;
    const t = now();
    if (list && t - at < MAX_AGE_MS) return list;                 // tên + dung lượng không đổi: nhớ lại, khỏi chạy PowerShell nhiều lần
    if (!list && tried && t - tried < RETRY_MS) return null;      // vừa đọc hỏng: chờ vài giây rồi thử lại (tránh bấm liên tục)
    if (pending) return pending;
    tried = t;
    pending = (async () => { const p = parseGpuList(await run(LIST_SCRIPT)); if (p) { list = p; at = now(); } return list; })();
    try { return await pending; } finally { pending = null; }
  }
  return {
    async get() {
      if (d.platform !== 'win32') return { ok: false, gpus: [], text: '', reason: 'PLATFORM' };
      const l = await load();
      if (!l) return { ok: false, gpus: [], text: '', reason: 'UNREADABLE' };
      return buildView(l, usage());
    },
    reset() { list = null; at = 0; tried = 0; }
  };
}

module.exports = { LIST_SCRIPT, MAX_GPUS, CAP_BYTES, parseGpuList, formatMb, memText, buildView, createGpuList };

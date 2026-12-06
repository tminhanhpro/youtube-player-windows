'use strict';
/**
 * U3.1 — Bộ đo hệ thống (CPU %, RAM %, GPU % từng card). Hàm phân tích là THUẦN (không Electron/đĩa/mạng) để test bằng dữ liệu mẫu.
 *   cpuTimes(cpus)            -> { idle, total } | null        (từ `os.cpus()`)
 *   cpuPercent(prev, cur)     -> 0..100 | null                 (so hai lần đo; không có/không tăng -> null)
 *   ramPercent(total, free)   -> 0..100 | null
 *   parseGpuUsage(text)       -> [{ luid, pct }] | null        (JSON của Get-Counter '\GPU Engine(*)\Utilization Percentage': gộp theo card (luid), mỗi card lấy engine bận nhất, như Task Manager)
 *   parseGpuNames(text)       -> [tên] | null                  (JSON của Win32_VideoController)
 *   buildGpus(usage, names)   -> [{ name, pct }] | null        (xếp card theo luid tăng dần ghép với danh sách tên theo thứ tự — GẦN ĐÚNG, chưa kiểm chứng trên máy Windows thật)
 *   createSysmon(deps)        -> { tick, start, stop, get }
 * Không đọc được thì trả `null` (giao diện hiện «—»), KHÔNG ném lỗi (R4).
 * deps = { os, platform, runPS(script) -> Promise<string>, isVisible() -> bool, onChange?(snap), intervalMs? (mặc định 2000), setInterval?, clearInterval? }
 * CPU/RAM đo mỗi lần; GPU (PowerShell) CHỈ khi cửa sổ chính đang hiện (R5) và chỉ trên Windows. Tên card đọc một lần rồi nhớ.
 */
const GPU_SCRIPT = "(Get-Counter '\\GPU Engine(*)\\Utilization Percentage' -ErrorAction SilentlyContinue).CounterSamples | Select-Object InstanceName,CookedValue | ConvertTo-Json -Compress";
const NAME_SCRIPT = 'Get-CimInstance Win32_VideoController | Select-Object Name | ConvertTo-Json -Compress';

const fin = v => typeof v === 'number' && Number.isFinite(v);
const clampPct = v => Math.max(0, Math.min(100, Math.round(v)));

function cpuTimes(cpus) {
  if (!Array.isArray(cpus) || !cpus.length) return null;
  let idle = 0, total = 0;
  for (const c of cpus) {
    const t = c && c.times;
    if (!t || !fin(t.idle)) return null;
    idle += t.idle;
    for (const k of ['user', 'nice', 'sys', 'idle', 'irq']) if (fin(t[k])) total += t[k];
  }
  return { idle, total };
}
function cpuPercent(prev, cur) {
  if (!prev || !cur || !fin(prev.total) || !fin(cur.total)) return null;
  const dt = cur.total - prev.total, di = cur.idle - prev.idle;
  if (!(dt > 0) || di < 0) return null;
  return clampPct((1 - di / dt) * 100);
}
function ramPercent(total, free) {
  if (!fin(total) || !fin(free) || total <= 0 || free < 0 || free > total) return null;
  return clampPct((1 - free / total) * 100);
}

function jsonRows(text) {
  if (typeof text !== 'string') return null;
  const t = text.trim().replace(/^\uFEFF/, '');
  if (!t || t.length > 2e6) return null;
  let v; try { v = JSON.parse(t); } catch (e) { return null; }
  if (Array.isArray(v)) return v;
  return v && typeof v === 'object' ? [v] : null;   // PowerShell trả MỘT đối tượng (không phải mảng) khi chỉ có một dòng
}
function parseGpuUsage(text) {
  const rows = jsonRows(text); if (!rows) return null;
  const byLuid = new Map();   // luid -> Map(engtype -> tổng %)
  for (const r of rows) {
    if (!r || typeof r.InstanceName !== 'string' || !fin(r.CookedValue)) continue;
    const m = /_luid_(0x[0-9a-f]+_0x[0-9a-f]+)_phys_\d+_eng_\d+_engtype_([^\s]+)/i.exec(r.InstanceName);
    if (!m) continue;
    const luid = m[1].toLowerCase(), eng = m[2].toLowerCase();
    if (!byLuid.has(luid)) byLuid.set(luid, new Map());
    const e = byLuid.get(luid); e.set(eng, (e.get(eng) || 0) + Math.max(0, r.CookedValue));
  }
  if (!byLuid.size) return null;
  return [...byLuid.keys()].sort().map(luid => ({ luid, pct: clampPct(Math.max(...byLuid.get(luid).values())) }));
}
function parseGpuNames(text) {
  const rows = jsonRows(text); if (!rows) return null;
  const names = rows.map(r => (r && typeof r.Name === 'string' ? r.Name.trim().slice(0, 80) : '')).filter(Boolean);
  return names.length ? names : null;
}
function buildGpus(usage, names) {
  if (!Array.isArray(usage) || !usage.length) return null;
  const nm = Array.isArray(names) ? names : [];
  return usage.map((u, i) => ({ name: nm[i] || 'GPU ' + (i + 1), pct: u.pct }));
}

function createSysmon(d) {
  const os = d.os, every = fin(d.intervalMs) && d.intervalMs >= 500 ? d.intervalMs : 2000;
  const setI = d.setInterval || setInterval, clrI = d.clearInterval || clearInterval;
  let prev = null, timer = null, busy = false, names = null, namesTried = false;
  let snap = { cpu: null, ram: null, gpus: null, at: 0 };
  const visible = () => { try { return typeof d.isVisible === 'function' ? d.isVisible() === true : true; } catch (e) { return false; } };
  const run = async s => { try { return await d.runPS(s); } catch (e) { return null; } };

  async function tick() {
    if (busy) return snap;
    busy = true;
    try {
      let cpu = null, ram = null;
      try { const cur = cpuTimes(os.cpus()); cpu = cpuPercent(prev, cur); prev = cur || prev; } catch (e) { /* null */ }
      try { ram = ramPercent(os.totalmem(), os.freemem()); } catch (e) { /* null */ }
      let gpus = null;
      if (d.platform === 'win32' && typeof d.runPS === 'function' && visible()) {
        if (!namesTried) { namesTried = true; names = parseGpuNames(await run(NAME_SCRIPT)); }
        gpus = buildGpus(parseGpuUsage(await run(GPU_SCRIPT)), names);
      }
      const next = { cpu, ram, gpus, at: typeof d.now === 'function' ? d.now() : Date.now() };
      const changed = JSON.stringify([next.cpu, next.ram, next.gpus]) !== JSON.stringify([snap.cpu, snap.ram, snap.gpus]);
      snap = next;
      if (changed && typeof d.onChange === 'function') { try { d.onChange(snap); } catch (e) { /* bỏ qua */ } }
    } finally { busy = false; }
    return snap;
  }
  function start() { if (timer) return; prev = null; timer = setI(() => { if (visible()) tick().catch(() => {}); }, every); if (timer && timer.unref) timer.unref(); }   // cửa sổ ẩn: không đo gì
  function stop() { if (timer) { clrI(timer); timer = null; } }
  return { tick, start, stop, get: () => snap, running: () => !!timer };
}

module.exports = { GPU_SCRIPT, NAME_SCRIPT, cpuTimes, cpuPercent, ramPercent, parseGpuUsage, parseGpuNames, buildGpus, createSysmon };

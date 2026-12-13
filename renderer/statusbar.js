'use strict';
/**
 * U3.2 — Thanh trạng thái dưới đáy: `SLED Control Center <phiên bản> · CPU 1% · GPU 1 5% · GPU 2 0% · RAM 36% · FPS 22`.
 * Hai phần: (1) LOGIC THUẦN `build()` (test bằng node) · (2) bộ điều khiển DOM `create()` (test bằng Chromium).
 *
 *   build({ version, snap:{cpu,ram,gpus:[{name,pct}]|null}, fps }) -> [{ id, text, level, title? }]
 *     level: 'ok' | 'warn' (vàng) | 'bad' (đỏ) | 'na' (không đọc được -> hiện «—»)
 *     Ngưỡng: CPU/GPU ≥ 70% vàng, ≥ 90% đỏ · RAM ≥ 80% vàng, ≥ 92% đỏ · FPS < 24 vàng, < 15 đỏ (FPS = nhịp vẽ của cửa sổ Output; chưa mở Output thì «—»).
 *   Số lạ/thiếu -> «—», không ném lỗi (R4).
 *
 *   create({ root, call, on, doc?, setInterval?, clearInterval?, intervalMs? }) -> { setMode, setConf, refresh, visible, stop }
 *     Chỉ hỏi số liệu khi thanh đang HIỆN và cửa sổ không bị ẩn (R5); KARAOKE mặc định không hiện nên không tốn gì (R1).
 *     Đọc qua IPC có sẵn: `sysmon` (U3.1), `kmixFpsGet` (bộ đo FPS của cửa sổ Output), `appVersion`, `getStatusBar`; nghe sự kiện 'sysmon' và 'statusbar-conf'.
 */
(function (root) {
  const NAME = 'SLED Control Center';
  const TH = Object.freeze({ cpu: [70, 90], gpu: [70, 90], ram: [80, 92] });
  const fin = v => typeof v === 'number' && Number.isFinite(v);
  const pct = v => (fin(v) && v >= 0 ? Math.min(100, Math.round(v)) : null);
  const lvHigh = (v, [w, b]) => (v == null ? 'na' : v >= b ? 'bad' : v >= w ? 'warn' : 'ok');
  const lvFps = v => (v == null ? 'na' : v < 15 ? 'bad' : v < 24 ? 'warn' : 'ok');

  function build(o) {
    o = o && typeof o === 'object' ? o : {};
    const snap = o.snap && typeof o.snap === 'object' ? o.snap : {};
    const ver = typeof o.version === 'string' && /^[0-9A-Za-z.+-]{1,24}$/.test(o.version) ? o.version : '';
    const out = [{ id: 'app', text: NAME + (ver ? ' ' + ver : ''), level: 'ok' }];
    const cpu = pct(snap.cpu); out.push({ id: 'cpu', text: 'CPU ' + (cpu == null ? '—' : cpu + '%'), level: lvHigh(cpu, TH.cpu) });
    const gpus = Array.isArray(snap.gpus) ? snap.gpus.filter(g => g && typeof g === 'object').slice(0, 4) : [];
    if (!gpus.length) out.push({ id: 'gpu1', text: 'GPU —', level: 'na' });
    else gpus.forEach((g, i) => { const p = pct(g.pct); out.push({ id: 'gpu' + (i + 1), text: 'GPU ' + (i + 1) + ' ' + (p == null ? '—' : p + '%'), level: lvHigh(p, TH.gpu), title: typeof g.name === 'string' ? g.name.slice(0, 80) : undefined }); });
    const ram = pct(snap.ram); out.push({ id: 'ram', text: 'RAM ' + (ram == null ? '—' : ram + '%'), level: lvHigh(ram, TH.ram) });
    const fps = fin(o.fps) && o.fps >= 0 && o.fps < 1000 ? Math.round(o.fps) : null;
    out.push({ id: 'fps', text: 'FPS ' + (fps == null ? '—' : fps), level: lvFps(fps) });
    if (o.snap && o.snap.lic) out.push({ id: 'lic', text: String(o.snap.lic), level: 'ok' });
    return out;
  }

  function create(d) {
    const doc = d.doc || document, el = d.root, call = d.call, on = d.on || (() => () => {});
    const every = fin(d.intervalMs) && d.intervalMs >= 500 ? d.intervalMs : 2000;
    const setI = d.setInterval || setInterval.bind(root), clrI = d.clearInterval || clearInterval.bind(root);
    const DEF = { KARAOKE: false, FULL: true, SMIX: true };
    let conf = Object.assign({}, DEF), mode = 'KARAOKE', snap = {}, fps = null, version = '', timer = null, busy = false, dead = false;
    const visible = () => conf[mode] === true;

    const IDS = ['app', 'cpu', 'gpu1', 'gpu2', 'gpu3', 'gpu4', 'ram', 'fps', 'lic'], spans = {};
    for (const id of IDS) { const sp = doc.createElement('span'); sp.className = 'sbseg sb-ok'; sp.dataset.seg = id; sp.textContent = ''; el.appendChild(sp); spans[id] = sp; }   // thẻ cố định: đổi chế độ không thêm/xoá phần tử nào
    const setHidden = (sp, h) => { if (typeof sp.removeAttribute === 'function' && !h) sp.removeAttribute('hidden'); sp.hidden = h; };
    function draw() {
      el.hidden = !visible();
      if (el.hidden) return;
      const segs = build({ version, snap, fps }), seen = {};
      for (const s of segs) {
        const sp = spans[s.id]; if (!sp) continue; seen[s.id] = true;
        sp.textContent = s.text; sp.className = 'sbseg sb-' + s.level; setHidden(sp, false);
        if (s.title) sp.title = s.title; else if (typeof sp.removeAttribute === 'function') sp.removeAttribute('title');
      }
      for (const id of IDS) if (!seen[id]) { spans[id].textContent = ''; setHidden(spans[id], true); }
    }
    async function refresh() {
      if (dead || busy || !visible() || (doc.visibilityState && doc.visibilityState === 'hidden')) return;
      busy = true;
      try {
        const [s, f] = await Promise.all([Promise.resolve().then(() => call('sysmon')).catch(() => null), Promise.resolve().then(() => call('kmixFpsGet')).catch(() => null)]);
        if (s && typeof s === 'object') snap = s;
        fps = f && typeof f === 'object' && fin(f.raf) && !f.hidden ? f.raf : null;
      } finally { busy = false; }
      if (!dead) draw();
    }
    function sync() {
      draw();
      if (visible()) { if (!timer) { timer = setI(() => { refresh(); }, every); refresh(); } }
      else if (timer) { clrI(timer); timer = null; fps = null; }
    }
    if (typeof on === 'function') {
      on('sysmon', s => { if (s && typeof s === 'object') { snap = s; if (visible()) draw(); } });
      on('statusbar-conf', c => { if (c && typeof c === 'object') { for (const k of Object.keys(DEF)) if (typeof c[k] === 'boolean') conf[k] = c[k]; sync(); } });
    }
    Promise.resolve().then(() => call('appVersion')).then(v => { if (typeof v === 'string') { version = v; draw(); } }, () => {});
    Promise.resolve().then(() => call('getStatusBar')).then(c => { if (c && typeof c === 'object') { for (const k of Object.keys(DEF)) if (typeof c[k] === 'boolean') conf[k] = c[k]; sync(); } }, () => {});
    sync();
    return {
      setMode(m) { mode = DEF.hasOwnProperty(m) ? m : 'KARAOKE'; sync(); },
      setConf(c) { if (c && typeof c === 'object') for (const k of Object.keys(DEF)) if (typeof c[k] === 'boolean') conf[k] = c[k]; sync(); },
      refresh, visible, stop() { dead = true; if (timer) { clrI(timer); timer = null; } }
    };
  }

  const api = { build, create, TH, NAME };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.StatusBar = api;
})(typeof window !== 'undefined' ? window : globalThis);

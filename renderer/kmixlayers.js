'use strict';
/**
 * GĐ18.4 — SMIX: bộ vẽ NHIỀU LỚP cho cửa sổ TV. Mỗi lớp là một ô chứa (div) có MỘT `createMixer` riêng (tái dùng toàn bộ phần tải/dọn clip,
 * không rò video), xếp chồng theo số thứ tự lớp (lớp 0 dưới cùng). Độ mờ + chế độ trộn đặt trên ô chứa của lớp; `#kmixbox` là một nhóm
 * `isolation:isolate` có nền đen phía dưới nên add/multiply/screen trộn với đen chứ không lộ karaoke bên dưới.
 *
 *   const kx = createKmixLayers(box, { muted })
 *   kx.apply(plan)         plan = kết quả renderPlan() của main/kmix.js: { active, layers:[{ id, index, state, clip, opacity, blend, zoneId }] }
 *   kx.setGain(0..100, ms) · kx.setMuted(on) · kx.setSink(id) · kx.setZones(eff)    (đi theo âm lượng/loa ra của cửa sổ TV)
 *   kx.setScreenHidden(on)  BLACK/STANDBY/TEST che nhóm lớp, clip vẫn chạy bên dưới
 *   kx.info() -> { active, layers, videos, ids:[layerId…] } · kx.destroy()
 *   kx.videos() -> [{ id, el, playing }]   (GĐ18.8: video đang hiện của từng lớp, cho đồng hồ FPS)
 *   (U4.6) plan.layers[i].audio (true/false, tuỳ chọn) = nút A của lớp: ép lớp có/không tiếng bằng mixer.setAudioForce; không có = theo clip. Đổi tại chỗ, không dựng lại video.
 *   kx.command({ layerId, op:'restart'|'seek', t })   U4.4: lệnh một lần cho video của MỘT lớp (restart = về giây 0; seek = tới giây t, kẹp trong thời lượng). Lớp không có video (hình tĩnh/Template/nền động) -> false.
 *   kx.transportInfo() -> [{ id, t, d, state }]       U4.4: báo ngược giờ phát từng lớp (state: play | pause | ended | loading | static). Tạm dừng/lặp là TRẠNG THÁI nên đi theo kế hoạch: layer.paused (true) · layer.loop (true/false = ghi đè cờ lặp của clip).
 *
 * Quy tắc: state 'play' = vẽ; 'pause' = giữ clip nhưng tạm dừng video (opacity 0); 'skip'/'empty' = dọn lớp (nhả file ngay).
 * Lớp bị xoá khỏi kế hoạch -> huỷ bộ vẽ + gỡ ô chứa. Không active -> dọn hết. Không đụng trình phát karaoke, hàng đợi, Bàn LED (R11).
 */
(function (root) {
  const BLEND_CSS = { normal: 'normal', add: 'plus-lighter', multiply: 'multiply', screen: 'screen', lighten: 'lighten', overlay: 'overlay', difference: 'difference', 'color-dodge': 'color-dodge' };   // 'cộng' = plus-lighter (CSS)

  function injectStyle() {
    if (document.getElementById('kx-style')) return;
    const st = document.createElement('style'); st.id = 'kx-style';
    st.textContent =
      '.kx-base{position:absolute;inset:0;background:#000}' +
      '.kx-layer{position:absolute;inset:0;overflow:hidden}';
    document.head.appendChild(st);
  }

  function createKmixLayers(box, opts) {
    opts = opts || {};
    injectStyle();
    box.style.isolation = 'isolate';
    const base = document.createElement('div'); base.className = 'kx-base'; base.hidden = true; box.appendChild(base);
    const layers = new Map();   // layerId -> { wrap, mx, clipId, state }
    let gain = 100, gainMs = 0, muted = !!opts.muted, sink = '', zones = null, on = false;

    function make(id) {
      const wrap = document.createElement('div'); wrap.className = 'kx-layer'; wrap.dataset.layer = id;
      box.appendChild(wrap);
      const mx = root.createMixer(wrap, { role: 'program', muted, onError: clip => { if (opts.onError) { try { opts.onError(id, clip); } catch (e) { /* ignore */ } } } });
      mx.setGain(gain); if (sink) mx.setSink(sink); if (zones) mx.setZones(zones);
      const L = { wrap, mx, clipId: null, state: 'empty' };
      layers.set(id, L); return L;
    }
    function drop(id) {
      const L = layers.get(id); if (!L) return;
      layers.delete(id);
      try { L.mx.destroy(); } catch (e) { /* ignore */ }
      try { L.wrap.remove(); } catch (e) { /* ignore */ }
    }
    /** <video> của clip đang hiện ở lớp (cùng cách chọn với videos()); không có -> null. */
    function videoOf(L) {
      const sel = L.clipId != null ? '.mx-layer[data-clip="' + String(L.clipId).replace(/["\\]/g, '') + '"] video' : 'video';
      return L.wrap.querySelector(sel) || (L.clipId != null ? null : L.wrap.querySelector('video'));
    }
    /** U4.4: ghi đè cờ lặp của video theo kế hoạch (null/không có = cờ gốc của clip). Bật lặp khi clip đã chạy hết thì chạy lại từ đầu. Phải đọc `ended` TRƯỚC khi đổi `loop` (đổi xong trình duyệt coi như chưa hết). */
    function applyLoop(L, p) {
      const el = videoOf(L); if (!el) return;
      const ov = p.loop === true || p.loop === false ? p.loop : null, want = ov === null ? p.clip.loop !== false : ov;
      const wasEnded = el.ended, wasLoop = el.loop;
      if (wasLoop !== want) el.loop = want;
      if (want && !wasLoop && wasEnded && !L.userPaused) { try { el.currentTime = 0; const r = el.play(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* ignore */ } }
    }
    function unload(L) { if (L.clipId != null) { L.mx.apply({ type: 'toK', trans: { type: 'cut', ms: 0 } }); L.clipId = null; } L.mx.setPaused(false); }

    function apply(plan) {
      if (!plan || typeof plan !== 'object' || plan.active === false || !Array.isArray(plan.layers)) { clearAll(); return; }
      on = true;
      const want = new Set(plan.layers.map(l => l && l.id));
      for (const id of [...layers.keys()]) if (!want.has(id)) drop(id);
      let live = false;
      for (const p of plan.layers) {
        if (!p || typeof p.id !== 'string') continue;
        const L = layers.get(p.id) || make(p.id), s = L.wrap.style;
        s.zIndex = String(Math.max(0, p.index | 0));
        const op = Math.min(1, Math.max(0, Number(p.opacity) || 0));
        s.opacity = String(op); s.mixBlendMode = BLEND_CSS[p.blend] || 'normal'; s.visibility = op > 0 ? '' : 'hidden';
        L.state = p.state; L.op = op;
        if ((p.state === 'play' || p.state === 'pause') && p.clip) {
          L.userPaused = p.paused === true;   // U4.4: người dùng tạm dừng riêng lớp này (clip vẫn giữ, không gỡ)
          L.mx.setPaused(p.state === 'pause' || L.userPaused);
          // clip mới hoặc đổi vùng: mixer tự biết cùng clip đang hiện thì chỉ đặt lại vùng, không dựng lại/không phát lại từ đầu (17.4)
          if (L.clipId !== p.clip.id || L.url !== p.clip.url || (L.zone || '') !== (p.clip.zoneId || '')) { L.mx.apply({ type: 'cut', clip: p.clip }); L.clipId = p.clip.id; L.url = p.clip.url; L.zone = p.clip.zoneId || ''; }
          applyLoop(L, p);
          L.mx.setAudioForce(typeof p.audio === 'boolean' ? p.audio : null);   // U4.6
          if (p.state === 'play' && op > 0) live = true;
        } else { unload(L); L.url = null; L.zone = ''; L.userPaused = false; }
      }
      base.hidden = !live;
      // đủ thứ tự DOM theo số thứ tự lớp (z-index đã đặt; DOM giữ nguyên thứ tự tạo để không dựng lại video)
    }
    function clearAll() {
      on = false; for (const id of [...layers.keys()]) drop(id);
      base.hidden = true;
    }

    return {
      apply,
      setGain(v, ms) { gain = Math.min(100, Math.max(0, Number(v) || 0)); gainMs = ms; layers.forEach(L => L.mx.setGain(gain, ms)); },
      setMuted(m) { muted = !!m; layers.forEach(L => L.mx.setMuted(muted)); },
      setSink(id) { sink = typeof id === 'string' ? id : ''; layers.forEach(L => L.mx.setSink(sink)); },
      setZones(eff) { zones = eff || null; layers.forEach(L => L.mx.setZones(eff)); },
      setScreenHidden(h) { box.hidden = !!h; },
      info() { return { active: on, layers: layers.size, videos: root.createMixer.videoCount(), ids: [...layers.keys()] }; },
      /** GĐ18.8: video đang hiện của từng lớp để đo FPS: [{ id, el, playing }]. playing = lớp đang vẽ thật (state 'play', độ mờ > 0), lớp tạm dừng/ẩn thì false. Hình tĩnh/Template không có video nên bị bỏ. */
      videos() {
        const out = [];
        layers.forEach((L, id) => {
          const sel = L.clipId != null ? '.mx-layer[data-clip="' + String(L.clipId).replace(/["\\]/g, '') + '"] video' : 'video';
          const el = L.wrap.querySelector(sel) || (L.clipId != null ? null : L.wrap.querySelector('video'));
          if (el) out.push({ id, el, playing: L.state === 'play' && (L.op || 0) > 0 });
        });
        return out;
      },
      command(c) {
        if (!c || typeof c !== 'object' || typeof c.layerId !== 'string') return false;
        const L = layers.get(c.layerId); if (!L) return false;
        const el = videoOf(L); if (!el) return false;
        try {
          if (c.op === 'restart') { el.currentTime = 0; if (!L.mx.paused()) { const r = el.play(); if (r && r.catch) r.catch(() => {}); } return true; }
          if (c.op === 'seek') {
            const t = Number(c.t); if (!Number.isFinite(t) || t < 0) return false;
            const d = Number.isFinite(el.duration) ? el.duration : t;
            el.currentTime = Math.min(t, Math.max(0, d - 0.05)); return true;   // chừa 0,05 giây để tua tới cuối vẫn thấy khung cuối, không bị coi là đã hết
          }
        } catch (e) { /* ignore */ }
        return false;
      },
      transportInfo() {
        const out = [];
        layers.forEach((L, id) => {
          if (L.clipId == null) return;
          const el = videoOf(L);
          if (!el) { out.push({ id, t: 0, d: 0, state: 'static', clip: String(L.clipId) }); return; }
          const d = Number.isFinite(el.duration) ? el.duration : 0;
          out.push({ id, t: el.currentTime || 0, d, state: el.ended ? 'ended' : el.readyState < 2 ? 'loading' : el.paused ? 'pause' : 'play', clip: String(L.clipId) });
        });
        return out;
      },
      destroy: clearAll
    };
  }
  const api = { createKmixLayers, BLEND_CSS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.createKmixLayers = createKmixLayers;
})(typeof window !== 'undefined' ? window : globalThis);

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
 *   (U5.2) plan.layers[i].wing = { src:{x,y,w,h}, lead, from } = lớp CÁNH GÀ dùng chung MỘT bộ giải mã: lớp `lead` giữ <video>/<img> thật, mọi cánh vẽ lát `src` (0..1) của nó vào <canvas class="kx-wing"> đúng vùng LED của lớp
 *     (≤ 30 khung/giây, kiểu «cover» như clip thường). Cánh không phải lead KHÔNG tự tải clip. Không có `wing` = lớp thường như cũ.
 *
 *   (U6.2) plan.layers[i].map = Mapping riêng của lớp (main/layermap.js: x,y,w,h px của canvas LED · rot · corners · crop · radius · border · input). Có map -> ô của lớp thành MỘT HỘP w×h (px canvas, co theo cỡ khung thật)
 *     đặt ở (x,y), xoay quanh tâm, kéo 4 góc bằng matrix3d, cắt/bo bằng clip-path, viền bằng lớp phủ, vùng nguồn (input) bằng object-view-box (video/ảnh) hoặc dịch lát cắt (cánh gà). Lớp có map BỎ QUA vùng LED (zoneId):
 *     clip lấp đầy hộp kiểu «cover». Canvas LED «Tự động» (không có w×h) thì 1 px map = 1 px khung. Không có map (hoặc map hỏng) = lớp thường như cũ (R2/R4).
 *
 *   (U9.1) plan.layers[i].fx = chuỗi Video FX của lớp ([{id,on?,p?}], ≤ 4; xem renderer/vfx.js). Lớp có hiệu ứng dùng được: video/hình của lớp được vẽ qua các lượt shader WebGL2 vào <canvas class="mx-vfx"> đặt ngay SAU phần tử gốc trong ô clip
 *     (cùng chỗ, cùng thứ tự đè, cùng blend/độ mờ/vùng/Mapping/chuyển cảnh — vì canvas nằm trong ô clip), phần tử gốc bị giấu nhưng vẫn chạy. Lớp không hiệu ứng vẫn là <video> như cũ. Không áp cho lớp cánh gà (U5) và clip đang bật Tách phông (U8.5) — ghi trong tài liệu.
 *     Lỗi vẽ 3 khung liên tiếp/mất WebGL -> bộ vẽ tự gỡ, video hiện lại, không thử lại cùng danh sách hiệu ứng. kx.videos() đưa vật đo (`meter`) của bộ vẽ để đồng hồ FPS đo số khung hiệu ứng THẬT.
 *
 *   (U9.6b) plan.compFx = hiệu ứng TOÀN COMPOSITION (nhóm Màu, ≤ 8; xem renderer/vfx-comp.js): dịch thành MỘT bộ lọc SVG đặt lên cả nhóm lớp `box` (sau khi các lớp đã trộn với nhau). Không có compFx / không hiệu ứng nào đang chạy = gỡ bộ lọc (R2).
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
      '.kx-layer{position:absolute;inset:0;overflow:hidden}' +
      '.kx-dec>.mx-layer{visibility:hidden}' +   // U5.2: lớp dẫn đầu chỉ làm bộ giải mã (video vẫn chạy, chỉ không hiện); hình do canvas lát cắt vẽ
      '.kx-wing{position:absolute;display:block;background:#000}' +
      '.kx-in .mx-layer video,.kx-in .mx-layer img,.kx-in .mx-layer canvas.mx-vfx{object-view-box:var(--kx-ovb)}' +   // U6.2: vùng nguồn (Input Mapping)
      '.kx-bd{position:absolute;box-sizing:border-box;pointer-events:none;z-index:1000}';   // U6.2: viền của Mapping
    document.head.appendChild(st);
  }

  /** U5.2: vùng nguồn (px) để vẽ lát `src` (0..1) của clip rộng vw×vh vào ô cw×ch theo kiểu «cover» (lấp đầy, cắt thừa ở giữa, như object-fit:cover của clip thường). Số lạ -> null. */
  function coverSource(vw, vh, src, cw, ch) {
    if (![vw, vh, cw, ch].every(n => typeof n === 'number' && isFinite(n) && n > 0) || !src) return null;
    const sx0 = src.x * vw, sy0 = src.y * vh, sw0 = src.w * vw, sh0 = src.h * vh;
    if (!(sw0 > 0 && sh0 > 0)) return null;
    const k = Math.max(cw / sw0, ch / sh0), sw = cw / k, sh = ch / k;
    return { sx: sx0 + (sw0 - sw) / 2, sy: sy0 + (sh0 - sh) / 2, sw, sh };
  }
  /** U5.2: chuẩn hoá `wing` của một hàng kế hoạch (giá trị lạ -> null = lớp thường, R4). */
  function normWing(w) {
    if (!w || typeof w !== 'object' || typeof w.from !== 'string' || !w.src) return null;
    const s = w.src, ok = n => typeof n === 'number' && isFinite(n);
    if (![s.x, s.y, s.w, s.h].every(ok) || s.w <= 0 || s.h <= 0 || s.x < 0 || s.y < 0 || s.x + s.w > 1.000001 || s.y + s.h > 1.000001) return null;
    return { src: { x: s.x, y: s.y, w: s.w, h: s.h }, lead: w.lead === true, from: w.from };
  }
  const isFullSrc = s => s.x === 0 && s.y === 0 && s.w === 1 && s.h === 1;
  const WING_MAX_PX = 2048;   // trần cạnh dài của canvas lát cắt (R5)

  const LM = typeof module !== 'undefined' && module.exports ? require('./layermap-core') : root.LayerMap;   // U6.2

  /**
   * U6.2: Mapping -> kiểu CSS (hàm thuần, kiểm bằng số). map = kết quả normMap; canvas {w,h} = cỡ canvas LED (px); box {w,h} = cỡ khung thật (px).
   * -> { width, height (px, cỡ hộp theo px canvas), transform, clipPath, border:{inset,width,color,radius}|null, ovb } hoặc null nếu map/khung lạ (-> lớp thường).
   * transform (gốc 0 0) = scale(khung/canvas) · translate(x,y) · [quay quanh tâm hộp] · [matrix3d 4 góc].
   */
  function layerMapStyle(map, canvas, box) {
    const m = LM && LM.normMap(map); if (!m) return null;
    const ok = n => typeof n === 'number' && isFinite(n) && n > 0;
    if (!canvas || !box || ![canvas.w, canvas.h, box.w, box.h].every(ok)) return null;
    const f = v => String(Math.round(v * 1e6) / 1e6);
    let t = 'scale(' + f(box.w / canvas.w) + ',' + f(box.h / canvas.h) + ') translate(' + f(m.x) + 'px,' + f(m.y) + 'px)';
    if (m.rot) t += ' translate(' + f(m.w / 2) + 'px,' + f(m.h / 2) + 'px) rotate(' + f(m.rot) + 'deg) translate(' + f(-m.w / 2) + 'px,' + f(-m.h / 2) + 'px)';
    if (m.corners) { const H = LM.homography(m.corners, m.w, m.h); if (H) t += ' ' + LM.matrix3d(H); }
    const pc = v => f(v * 100) + '%', c = m.crop;
    const clipPath = c || m.radius ? 'inset(' + (c ? [c.t, c.r, c.b, c.l].map(pc).join(' ') : '0') + (m.radius ? ' round ' + f(m.radius) + 'px' : '') + ')' : '';
    const border = m.border ? { inset: c ? [c.t, c.r, c.b, c.l].map(pc).join(' ') : '0', width: m.border.w, color: m.border.color, radius: m.radius || 0 } : null;
    const i = m.input, ovb = i ? 'inset(' + [i.y, 1 - i.x - i.w, 1 - i.y - i.h, i.x].map(pc).join(' ') + ')' : '';
    return { width: m.w, height: m.h, transform: t, clipPath, border, ovb };
  }
  /** U6.2: vùng nguồn của cánh gà sau khi áp `input` (0..1 của clip). */
  function inputSrc(src, inp) { return inp ? { x: src.x + src.w * inp.x, y: src.y + src.h * inp.y, w: src.w * inp.w, h: src.h * inp.h } : src; }

  function createKmixLayers(box, opts) {
    opts = opts || {};
    injectStyle();
    box.style.isolation = 'isolate';
    const base = document.createElement('div'); base.className = 'kx-base'; base.hidden = true; box.appendChild(base);
    const compHost = root.sledVfxComp ? root.sledVfxComp.createHost(box) : null;   // U9.6b: hiệu ứng toàn composition
    const layers = new Map();   // layerId -> { wrap, mx, clipId, state }
    let gain = 100, gainMs = 0, muted = !!opts.muted, sink = '', zones = null, on = false, holdOn = false;
    let zoneCfg = { w: 0, h: 0, list: [] }, raf = 0, lastDraw = 0;   // U5.2: hình học vùng LED (giống createMixer.setZones) + vòng vẽ lát cắt

    function make(id) {
      const wrap = document.createElement('div'); wrap.className = 'kx-layer'; wrap.dataset.layer = id;
      box.appendChild(wrap);
      const mx = root.createMixer(wrap, { role: 'program', muted, onError: clip => { if (opts.onError) { try { opts.onError(id, clip); } catch (e) { /* ignore */ } } }, onCam: (clip, lost) => { if (opts.onCam) { try { opts.onCam(id, clip, lost); } catch (e) { /* ignore */ } } } });   // U10.5b: camera mất/có lại ở lớp này
      mx.setGain(gain); if (holdOn) mx.setHold(true); if (sink) mx.setSink(sink); if (zones) mx.setZones(zones);
      const L = { wrap, mx, clipId: null, state: 'empty' };
      layers.set(id, L); return L;
    }
    function drop(id) {
      const L = layers.get(id); if (!L) return;
      layers.delete(id); detachFx(L);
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
      const tc = el.__sledTrim;   // U10.3b: clip có cắt đầu–cuối → bộ phát tự lặp về điểm vào (el.loop luôn false), nên đổi cờ lặp MONG MUỐN ở bộ phát
      if (tc && tc.active()) {
        const was = tc.isEnded() || el.ended; tc.setLoop(want);
        if (want && was && !L.userPaused) { tc.restart(); try { const r = el.play(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* ignore */ } }
        return;
      }
      const wasEnded = el.ended, wasLoop = el.loop;
      if (wasLoop !== want) el.loop = want;
      if (want && !wasLoop && wasEnded && !L.userPaused) { try { el.currentTime = 0; const r = el.play(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* ignore */ } }
    }
    function unload(L) { detachFx(L); L.cfxKey = undefined; if (L.clipId != null) { L.mx.apply({ type: 'toK', trans: { type: 'cut', ms: 0 } }); L.clipId = null; } L.mx.setPaused(false); }

    // ---- U6.2: Mapping từng lớp ----
    const canvasSize = () => (zoneCfg.w > 0 ? { w: zoneCfg.w, h: zoneCfg.h } : { w: box.clientWidth, h: box.clientHeight });
    function clearMap(L) {
      if (!L.map && !L.bd) return;
      const st = L.wrap.style; st.inset = '0'; st.width = st.height = st.transform = st.transformOrigin = st.clipPath = ''; st.removeProperty('--kx-ovb');
      L.wrap.classList.remove('kx-in'); if (L.bd) { try { L.bd.remove(); } catch (e) { /* ignore */ } L.bd = null; }
      L.map = null; L.mapSig = ''; L.dirty = true;
    }
    /** Đặt/cập nhật Mapping của lớp (map null/hỏng/khung chưa có cỡ -> lớp thường). Gọi lại khi đổi map, đổi canvas LED hoặc đổi cỡ khung. */
    function layoutMap(L, force) {
      const raw = L.mapRaw, sty = raw ? layerMapStyle(raw, canvasSize(), { w: box.clientWidth, h: box.clientHeight }) : null;
      if (!sty) { clearMap(L); return; }
      const sig = JSON.stringify(sty); if (!force && sig === L.mapSig) return;
      const st = L.wrap.style;
      st.inset = 'auto'; st.left = st.top = '0'; st.width = sty.width + 'px'; st.height = sty.height + 'px'; st.transformOrigin = '0 0'; st.transform = sty.transform; st.clipPath = sty.clipPath;
      L.wrap.classList.toggle('kx-in', !!sty.ovb); if (sty.ovb) st.setProperty('--kx-ovb', sty.ovb); else st.removeProperty('--kx-ovb');
      if (sty.border) {
        if (!L.bd) { L.bd = document.createElement('div'); L.bd.className = 'kx-bd'; L.wrap.appendChild(L.bd); }
        const b = L.bd.style; b.inset = sty.border.inset; b.border = sty.border.width + 'px solid ' + sty.border.color; b.borderRadius = sty.border.radius ? sty.border.radius + 'px' : '';
      } else if (L.bd) { try { L.bd.remove(); } catch (e) { /* ignore */ } L.bd = null; }
      L.map = LM.normMap(raw); L.mapSig = sig; L.dirty = true;
    }
    const relayoutMaps = () => layers.forEach(L => { if (L.mapRaw) layoutMap(L); });
    if (typeof ResizeObserver === 'function') { try { new ResizeObserver(relayoutMaps).observe(box); } catch (e) { /* ignore */ } }

    // ---- U5.2: cánh gà dùng chung bộ giải mã ----
    function zoneBox(id) {   // vùng LED -> % của khung; không có vùng/canvas Tự động = toàn khung (như clip thường)
      const z = id && zoneCfg.w > 0 ? zoneCfg.list.find(q => q.id === id) : null; if (!z) return null;
      const pct = v => (Math.round(v * 1e6) / 1e4) + '%';
      return { l: pct(z.x / zoneCfg.w), t: pct(z.y / zoneCfg.h), w: pct(z.w / zoneCfg.w), h: pct(z.h / zoneCfg.h), shape: z.shape || '' };
    }
    function placeView(L) {
      const st = L.view.style, b = zoneBox(L.zoneId);
      if (!b) { st.left = st.top = '0'; st.width = st.height = '100%'; st.clipPath = ''; return; }
      st.left = b.l; st.top = b.t; st.width = b.w; st.height = b.h;
      st.clipPath = b.shape && window.sledZoneShape ? window.sledZoneShape.clipPath(b.shape) : '';   // U7.4: lát cắt cánh gà cũng theo hình của vùng
    }
    function setView(L, wing, zoneId) {
      if (!L.view) { L.view = document.createElement('canvas'); L.view.className = 'kx-wing'; L.wrap.appendChild(L.view); }
      L.wing = wing; L.zoneId = zoneId || ''; L.dirty = true; placeView(L);
      L.wrap.classList.toggle('kx-dec', wing.lead);
      ensureLoop();
    }
    function dropView(L) {
      if (L.view) { try { L.view.remove(); } catch (e) { /* ignore */ } L.view = null; }
      L.wing = null; L.wrap.classList.remove('kx-dec');
    }
    /** Nguồn thật của nhóm cánh: <video> (hoặc <img>) của clip đang hiện ở lớp dẫn đầu. */
    function sourceOf(L) {
      if (!L || L.clipId == null) return null;
      const w = L.wrap.querySelector('.mx-layer[data-clip="' + String(L.clipId).replace(/["\\]/g, '') + '"]');
      return w ? w.querySelector('video, img') : null;
    }
    function drawViews() {
      layers.forEach(L => {
        if (!L.view || !L.wing) return;
        const el = sourceOf(layers.get(L.wing.from)); if (!el) return;
        const isV = el.tagName === 'VIDEO';
        const vw = isV ? el.videoWidth : el.naturalWidth, vh = isV ? el.videoHeight : el.naturalHeight;
        if (!vw || !vh || (isV && el.readyState < 2)) return;
        let cw = Math.round(L.view.clientWidth), ch = Math.round(L.view.clientHeight); if (!(cw > 0 && ch > 0)) return;
        const k = Math.min(1, WING_MAX_PX / Math.max(cw, ch)); cw = Math.max(1, Math.round(cw * k)); ch = Math.max(1, Math.round(ch * k));
        if (L.view.width !== cw || L.view.height !== ch) { L.view.width = cw; L.view.height = ch; L.dirty = true; }
        const stamp = isV ? el.currentTime + ':' + el.readyState : 'img';
        if (!L.dirty && L.stamp === stamp) return;   // video đang dừng/hình tĩnh: không vẽ lại
        const r = coverSource(vw, vh, inputSrc(L.wing.src, L.map && L.map.input), cw, ch); if (!r) return;
        try { L.view.getContext('2d').drawImage(el, r.sx, r.sy, r.sw, r.sh, 0, 0, cw, ch); L.stamp = stamp; L.dirty = false; } catch (e) { /* khung chưa sẵn sàng: thử lại ở lượt sau */ }
      });
    }
    const anyView = () => { for (const L of layers.values()) if (L.view) return true; return false; };
    function tick(ts) {
      raf = 0; if (!anyView()) return;
      if (!box.hidden && ts - lastDraw >= 33) { lastDraw = ts; drawViews(); }   // ≤ 30 khung/giây; cửa sổ ẩn thì trình duyệt tự dừng rAF
      raf = requestAnimationFrame(tick);
    }
    function ensureLoop() { if (!raf && typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(tick); }

    // ---- U9.1: Video FX theo lớp ----
    function detachFx(L) { if (L && L.fxCtl) { try { L.fxCtl.destroy(); } catch (e) { /* ignore */ } L.fxCtl = null; } }
    /** Gắn/đổi/gỡ bộ vẽ Video FX của lớp cho đúng phần tử của clip đang hiện. wing = lớp cánh gà (không áp hiệu ứng). */
    function syncFx(L, fxRaw, cfx0, wing) {
      const cfx = cfx0 || null, V = root.sledVfx, list = V && !wing && fxRaw ? V.normList(fxRaw) : [];
      if (!list.length || !V.plan(list).length) { L.fxBlock = null; detachFx(L); return; }
      const src = sourceOf(L), par = src && src.parentNode, sig = V.signature(list);
      if (!src || !par || (par.querySelector && par.querySelector('canvas.mx-key'))) { detachFx(L); return; }   // chưa có phần tử / đang tách phông: hình hiện bình thường
      if (L.fxBlock && L.fxBlock.sig === sig && Date.now() < L.fxBlock.until) return;                            // vừa lỗi với đúng danh sách này: đừng thử lại liên tục
      const c = L.fxCtl;
      if (c && !c.isDead() && c.el === src) { if (!c.update(list, cfx)) { L.fxCtl = null; L.fxBlock = { sig, until: Date.now() + 5000 }; } return; }
      const opt = { cfx, onFail: () => { L.fxCtl = null; L.fxBlock = { sig, until: Infinity }; } };   // lỗi lúc chạy: không thử lại đúng danh sách này
      let n = V.attach(src, par, list, opt);                                                           // clip mới: dựng bộ vẽ mới TRƯỚC khi gỡ bộ cũ (không nháy hình gốc)
      if (!n && c) { detachFx(L); n = V.attach(src, par, list, opt); }                                 // hết chỗ: nhả bộ cũ rồi thử lại
      if (n && n.isDead()) n = null;                                                                   // lỗi ngay lúc dựng (onFail đã ghi chặn)
      if (n) { if (c && L.fxCtl === c) detachFx(L); L.fxCtl = n; L.fxBlock = null; return; }
      if (L.fxCtl) detachFx(L);
      if (!(L.fxBlock && L.fxBlock.sig === sig)) L.fxBlock = { sig, until: Date.now() + 5000 };       // không dựng được (không WebGL/hết chỗ): thử lại sau vài giây
    }

    function apply(plan) {
      if (!plan || typeof plan !== 'object' || plan.active === false || !Array.isArray(plan.layers)) { clearAll(); return; }
      on = true;
      if (compHost) compHost.apply(plan.compFx);   // U9.6b: không có compFx = gỡ bộ lọc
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
        const wing = normWing(p.wing);   // U5.2
        L.mapRaw = p.map || null; layoutMap(L);   // U6.2: Mapping (đổi map mới vẽ lại; không có map = gỡ về lớp thường)
        const pc = L.map && p.clip ? { ...p.clip, zoneId: '' } : p.clip;   // U6.2: lớp có Mapping bỏ qua vùng LED (clip lấp đầy hộp)
        if ((p.state === 'play' || p.state === 'pause') && p.clip && wing && !wing.lead) {
          // cánh theo bộ giải mã của lớp dẫn đầu: KHÔNG tự tải clip (mixer của lớp này rỗng), chỉ vẽ lát cắt
          unload(L); L.url = null; L.zone = ''; L.userPaused = false;   // unload cũng gỡ Video FX (cánh theo lớp dẫn đầu: không áp hiệu ứng)
          setView(L, wing, pc.zoneId);
          if (p.state === 'play' && op > 0) live = true;
        } else if ((p.state === 'play' || p.state === 'pause') && p.clip) {
          L.userPaused = p.paused === true;   // U4.4: người dùng tạm dừng riêng lớp này (clip vẫn giữ, không gỡ)
          L.mx.setPaused(p.state === 'pause' || L.userPaused);
          // clip mới hoặc đổi vùng: mixer tự biết cùng clip đang hiện thì chỉ đặt lại vùng, không dựng lại/không phát lại từ đầu (17.4)
          const ck = JSON.stringify([pc.cfx || null, pc.trim || null]);   // U8.6: sửa cài đặt nguồn của clip đang chạy ở lớp -> mixer đổi tại chỗ (cùng clip: không dựng lại, không phát lại từ đầu)
          if (L.clipId !== pc.id || L.url !== pc.url || (L.zone || '') !== (pc.zoneId || '')) { L.mx.apply({ type: 'cut', clip: pc }); L.clipId = pc.id; L.url = pc.url; L.zone = pc.zoneId || ''; L.cfxKey = ck; }
          else if (L.cfxKey !== ck) { L.mx.apply({ type: 'restyle', clip: pc }); L.cfxKey = ck; }
          applyLoop(L, p);
          L.mx.setAudioForce(typeof p.audio === 'boolean' ? p.audio : null);   // U4.6
          if (p.state === 'play' && op > 0) live = true;
          if (wing && !isFullSrc(wing.src)) setView(L, wing, pc.zoneId); else dropView(L);
          syncFx(L, p.fx, pc.cfx, !!wing);   // U9.1   // lớp dẫn đầu: chỉ cần canvas khi phải vẽ lát cắt (chia); nhân đôi thì hiện thẳng video
          if (wing && wing.lead && p.state === 'play') for (const w of plan.layers) if (w && w.wing && w.state === 'play' && w.opacity > 0) { live = true; break; }
        } else { unload(L); L.url = null; L.zone = ''; L.userPaused = false; dropView(L); }
      }
      base.hidden = !live;
      // đủ thứ tự DOM theo số thứ tự lớp (z-index đã đặt; DOM giữ nguyên thứ tự tạo để không dựng lại video)
    }
    function clearAll() {
      on = false; for (const id of [...layers.keys()]) drop(id);
      if (compHost) compHost.clear();   // U9.6b
      base.hidden = true;
    }

    return {
      apply,
      setGain(v, ms) { gain = Math.min(100, Math.max(0, Number(v) || 0)); gainMs = ms; layers.forEach(L => L.mx.setGain(gain, ms)); },
      setMuted(m) { muted = !!m; layers.forEach(L => L.mx.setMuted(muted)); },
      silence() { layers.forEach(L => L.mx.silence()); },
      setHold(h) { holdOn = !!h; layers.forEach(L => L.mx.setHold(holdOn)); },
      setSink(id) { sink = typeof id === 'string' ? id : ''; layers.forEach(L => L.mx.setSink(sink)); },
      setZones(eff) {
        zones = eff || null; layers.forEach(L => L.mx.setZones(eff));
        const c = eff && eff.canvas, zs = eff && Array.isArray(eff.zones) ? eff.zones : [];   // U5.2: cùng quy tắc với createMixer.setZones
        const ok = z => z && typeof z.id === 'string' && [z.x, z.y, z.w, z.h].every(n => typeof n === 'number' && isFinite(n)) && z.w > 0 && z.h > 0;
        zoneCfg = c && c.mode === 'custom' && c.w > 0 && c.h > 0 ? { w: c.w, h: c.h, list: zs.filter(ok) } : { w: 0, h: 0, list: [] };
        layers.forEach(L => { if (L.view) { placeView(L); L.dirty = true; } });
        relayoutMaps();   // U6.2: cỡ canvas LED đổi -> đặt lại hộp Mapping
      },
      setScreenHidden(h) { box.hidden = !!h; },
      info() { return { active: on, layers: layers.size, videos: root.createMixer.videoCount(), ids: [...layers.keys()], wings: [...layers.values()].filter(L => L.view).length, mapped: [...layers.values()].filter(L => L.map).length, comp: compHost ? compHost.info().n : 0, fx: [...layers.values()].filter(L => L.fxCtl && !L.fxCtl.isDead()).length }; },
      /** GĐ18.8: video đang hiện của từng lớp để đo FPS: [{ id, el, playing }]. playing = lớp đang vẽ thật (state 'play', độ mờ > 0), lớp tạm dừng/ẩn thì false. Hình tĩnh/Template không có video nên bị bỏ. */
      videos() {
        const out = [];
        layers.forEach((L, id) => {
          const sel = L.clipId != null ? '.mx-layer[data-clip="' + String(L.clipId).replace(/["\\]/g, '') + '"] video' : 'video';
          const el = L.wrap.querySelector(sel) || (L.clipId != null ? null : L.wrap.querySelector('video'));
          if (el) { const fxc = L.fxCtl && !L.fxCtl.isDead() ? L.fxCtl : null; out.push({ id, el: fxc ? fxc.meter : el, playing: L.state === 'play' && (L.op || 0) > 0, fx: !!fxc }); }   // U9.1: lớp có hiệu ứng -> đo số khung hiệu ứng thật đưa lên màn
        });
        return out;
      },
      command(c) {
        if (!c || typeof c !== 'object' || typeof c.layerId !== 'string') return false;
        const L = layers.get(c.layerId); if (!L) return false;
        const el = videoOf(L); if (!el) return false;
        try {
          if (c.op === 'restart') { const tc = el.__sledTrim; if (tc && tc.active()) tc.restart(); else el.currentTime = 0; if (!L.mx.paused()) { const r = el.play(); if (r && r.catch) r.catch(() => {}); } return true; }
          if (c.op === 'seek') {
            const t = Number(c.t); if (!Number.isFinite(t) || t < 0) return false;
            const tc = el.__sledTrim, cut = tc && tc.active();   // U10.3b: có cắt → t tính từ điểm vào, tối đa tới điểm ra
            const d = cut ? (tc.end() || (Number.isFinite(el.duration) ? el.duration : t)) : (Number.isFinite(el.duration) ? el.duration : t), base = cut ? tc.start() : 0;
            el.currentTime = Math.min(base + t, Math.max(0, d - 0.05)); return true;   // chừa 0,05 giây để tua tới cuối vẫn thấy khung cuối, không bị coi là đã hết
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
          const tc = el.__sledTrim, cut = !!(tc && tc.active() && Number.isFinite(el.duration));   // U10.3b: có cắt → báo giờ/độ dài TÍNH TỪ điểm vào, 'ended' khi chạy hết khoảng cắt
          const d = cut ? (tc.length() || 0) : (Number.isFinite(el.duration) ? el.duration : 0), t0 = cut ? Math.max(0, Math.min(d, (el.currentTime || 0) - tc.start())) : (el.currentTime || 0), isEnd = el.ended || (!!tc && tc.isEnded());
          out.push({ id, t: t0, d, state: isEnd ? 'ended' : el.readyState < 2 ? 'loading' : el.paused ? 'pause' : 'play', clip: String(L.clipId) });
        });
        return out;
      },
      destroy: clearAll
    };
  }
  const api = { createKmixLayers, BLEND_CSS, coverSource, normWing, layerMapStyle, inputSrc };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.createKmixLayers = createKmixLayers;
})(typeof window !== 'undefined' ? window : globalThis);

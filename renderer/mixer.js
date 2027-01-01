'use strict';
/**
 * Bàn LED — phần vẽ (GĐ13.3). Mỗi clip là MỘT lớp (div chứa <video> hoặc <img>) trong khung `box`; chỉ dựng lớp khi cần
 * và DỌN SẠCH khi bỏ (pause + bỏ src + load(), giống clearMedia của player.js) để không rò bộ nhớ / không giữ file mở.
 * Trạng thái nằm ở main (main/mixer.js); file này chỉ vẽ theo lệnh `mixer` rồi quên. Không đụng trình phát karaoke (R11).
 *
 *   const mx = createMixer(box, { role: 'program' | 'preview', muted, onError(clip), onEnded(clip) })
 *   onCam (U10.5b): onCam(clip, lost) khi clip camera đổi giữa «đang chạy» và «Mất camera» (không mở được / rút thiết bị). Chữ «Mất camera» tự hiện trên lớp; mx.camState() cho biết.
 *   onEnded (21A.2): chỉ role 'program'; clip VIDEO đang lên sóng (không phải lớp cũ đang mờ dần / lớp tải sẵn) chạy hết (video lặp thì không bao giờ báo).
 *   mx.apply(cmd)      lệnh: preview · take · cut · toK · tbar · ftb · sync   (role 'program' bỏ qua 'preview'; role 'preview' chỉ nhận 'preview'/'sync')
 *   mx.setGain(0..100) âm lượng cho các clip có tiếng (chỉ khi role 'program' và không muted)
 *   mx.current() · mx.count() · mx.destroy()
 *
 * Chuyển cảnh (13.5): Cut = đổi ngay; Fade = lớp mới hiện dần (opacity 0→1) trên lớp cũ rồi dọn lớp cũ; về Karaoke có Fade = lớp clip mờ dần để lộ karaoke bên dưới.
 * CubeZoom (13.17): clip cũ và clip mới là hai mặt khối lập phương xoay sang trái, vừa xoay vừa thu nhỏ/phóng lại (CSS 3D); từ/về Karaoke chạy như Fade.
 * Merge/Wipe (13.7): Merge = hai clip chồng sáng (chế độ trộn `screen`, clip cũ mờ đi khi clip mới hiện ra, có nền đen phía dưới để không lộ karaoke);
 * từ/về Karaoke thì Merge chạy như Fade (không có clip cũ để trộn). Wipe = clip mới lộ dần theo hướng left/right/up/down bằng `clip-path`
 * (về Karaoke thì clip đang chiếu bị quét đi theo hướng đó). Tiếng của clip nhích theo cùng nhịp với hình (lớp mới lên, lớp cũ xuống).
 * T-bar kéo tay (13.7): lệnh `tbar` {p, clip, trans} dùng đúng các hoạt ảnh trên nhưng TẠM DỪNG và đặt `currentTime = p × 1000` (không chạy theo đồng hồ).
 * p=1 lên sóng hẳn, p=0 huỷ (dọn lớp mới, giữ nguyên hình cũ). Mọi lệnh take/cut/toK/sync tới giữa chừng đều huỷ T-bar trước rồi mới làm.
 * Lớp đang chờ tải khung đầu luôn ẨN (opacity 0) — không che hình đang hiện bằng nền đen trong lúc tải.
 * Bấm dồn khi đang chuyển cảnh: chuyển cảnh đang chạy được nhảy tới cuối ngay, rồi mới làm lệnh mới. Tối đa 3 lớp cùng lúc
 * (đang hiện + lớp đang rời đi + lớp chờ tải), nên đổi clip liên tục không phình bộ nhớ.
 * Tải sẵn (14.7): lệnh take/cut/preview/sync có thể mang `warm: [clip…]` (≤ 2: clip đang soi trước + clip kế tiếp trong lưới), lệnh `preload` mang đúng danh sách đó.
 * Mỗi clip được dựng sẵn thành một lớp RỜI (chưa gắn vào khung, tạm dừng, không tiếng) để lần lên sóng sau dùng lại ngay, không chờ tải. Danh sách mới thay hẳn danh sách cũ
 * (clip không còn trong danh sách: pause + gỡ src ngay). TRẦN 4 VIDEO cho cả cửa sổ (mọi bộ vẽ cộng lại): lớp đang dùng luôn được dựng (chuyển cảnh cần), còn lớp tải sẵn
 * chỉ nhận phần chỗ còn lại và bị đuổi trước khi một lớp đang dùng cần chỗ. Ảnh không tính vào trần video (nhưng vẫn nằm trong 2 chỗ tải sẵn).
 * setGain(v, ms): ms > 0 thì nhích êm (dùng cho FTB: tiếng tắt dần cùng lúc hình tối).
 */
(function () {
  const MAX_VIDEOS = 4;        // 14.7: tối đa 4 video giải mã cùng lúc trong một cửa sổ (đang dùng + tải sẵn, mọi bộ vẽ cộng lại)
  const MAX_WARM = 2;          // 14.7: tối đa 2 lớp tải sẵn mỗi bộ vẽ
  const liveVideos = new Set();   // mọi lớp <video> còn sống trong cửa sổ này
  const liveFx = new Set();       // 19.5: mọi nền LED FX còn sống trong cửa sổ này (để chuyển nhịp BPM cho cái nào bật "theo nhịp")
  const beatGate = window.ytpFx && window.ytpFx.createBeatGate ? window.ytpFx.createBeatGate() : null;
  const warmPool = [];            // mọi lớp tải sẵn (cũ nhất ở đầu), của mọi bộ vẽ
  const READY_TIMEOUT_MS = 2500;   // clip lâu không ra khung đầu thì vẫn đổi (không treo màn LED mãi ở clip cũ)
  const TB_MS = 1000;              // T-bar: độ dài "ảo" của hoạt ảnh; kéo tới p thì đặt currentTime = p × TB_MS
  const FULL = 'inset(0px 0px 0px 0px)';
  // Wipe: hướng = hướng đường biên chạy. VÀO: clip mới lộ ra từ phía sau đường biên; RA (về Karaoke): clip bị quét đi theo cùng hướng.
  const WIPE_IN = { left: 'inset(0px 0px 0px 100%)', right: 'inset(0px 100% 0px 0px)', up: 'inset(100% 0px 0px 0px)', down: 'inset(0px 0px 100% 0px)' };
  const WIPE_OUT = { left: 'inset(0px 100% 0px 0px)', right: 'inset(0px 0px 0px 100%)', up: 'inset(0px 0px 100% 0px)', down: 'inset(100% 0px 0px 0px)' };
  const kindOf = t => (t && (t.type === 'merge' || t.type === 'wipe' || t.type === 'cubezoom')) ? t.type : 'fade';
  const dirOf = t => (t && WIPE_IN[t.dir]) ? t.dir : 'left';
  // 16.9c: clip Template cưới (kind 'tpl') không có file/URL: cửa sổ tự vẽ mẫu bằng createTpl (renderer/tpl.js). Phát được khi có `tpl` + có bộ vẽ.
  const isTpl = c => !!c && c.kind === 'tpl';
  // 19.4: clip nền LED FX (kind 'fx') cũng không có file/URL: cửa sổ tự vẽ bằng window.ytpFx (renderer/fx-gen.js, canvas thấp phân giải phóng to, tối đa 30 khung/giây). Không dùng bộ giải mã video nên không tính vào trần MAX_VIDEOS.
  const isFx = c => !!c && c.kind === 'fx';
  const fxOk = c => !!c && !!c.fx && !!window.ytpFx && !!window.ytpFx.get(c.fx.id);
  // U10.5b: clip camera (kind 'cam') cũng không có file/URL: cửa sổ tự mở thiết bị bằng getUserMedia (chỉ hình, không tiếng). Có <video> sống nên TÍNH VÀO trần MAX_VIDEOS.
  // Thiết bị mất/không mở được -> lớp vẫn lên sóng (nền đen) kèm chữ «Mất camera», tự thử lại mỗi CAM_RETRY_MS và khi Windows báo đổi thiết bị.
  const CAM_RETRY_MS = 3000;
  const isCam = c => !!c && c.kind === 'cam';
  // U10.6b: clip màu đơn sắc (kind 'color'): không file/URL, không video — chỉ một <div> tô màu `clip.color.hex` kín lớp; không tính vào trần video.
  const isColor = c => !!c && c.kind === 'color';
  const colorHex = c => (c && c.color && typeof c.color.hex === 'string' && /^#[0-9a-f]{6}$/i.test(c.color.hex)) ? c.color.hex : '';
  const camId = c => (c && c.cam && typeof c.cam.deviceId === 'string' && c.cam.deviceId) || '';
  const camOk = c => !!camId(c) && !!navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function';
  const camStop = st => { try { st && st.getTracks().forEach(t => t.stop()); } catch (e) { /* ignore */ } };
  const playable = c => !!c && (isTpl(c) ? !!c.tpl && typeof window.createTpl === 'function' : isFx(c) ? fxOk(c) : isCam(c) ? camOk(c) : isColor(c) ? !!colorHex(c) : !!c.url);

  function injectStyle() {
    if (document.getElementById('mx-style')) return;
    const st = document.createElement('style'); st.id = 'mx-style';
    st.textContent =
      '.mx-layer{position:absolute;inset:0;overflow:hidden;background:#000}' +
      '.mx-layer>video,.mx-layer>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}' +
      '.mx-base{position:absolute;inset:0;background:#000}' +
      '.mx-layer>.mx-color{position:absolute;inset:0}' +
      '.mx-layer>.mx-tpl,.mx-layer>.mx-fx{position:absolute;inset:0;overflow:hidden}' +
      '.mx-layer>.mx-camlost{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:#000;color:#fff;font:600 clamp(14px,3vmin,48px) system-ui,sans-serif;text-align:center}';
    document.head.appendChild(st);
  }

  /** Bỏ hẳn một lớp: dừng, nhả tài nguyên, gỡ khỏi trang. Gọi nhiều lần vẫn an toàn. */
  function dispose(layer) {
    if (!layer || layer.dead) return;
    layer.dead = true; clearTimeout(layer.timer);
    liveVideos.delete(layer); const wi = warmPool.indexOf(layer); if (wi >= 0) warmPool.splice(wi, 1);
    const el = layer.el;
    if (layer.keyer) { try { layer.keyer.destroy(); } catch (e) { /* ignore */ } layer.keyer = null; }   // U8.5: gỡ canvas tách phông + nhả ngữ cảnh WebGL
    if (layer.fxm) { liveFx.delete(layer.fxm); try { layer.fxm.destroy(); } catch (e) { /* ignore */ } layer.fxm = null; }   // 19.4: lớp nền LED FX — dừng vẽ, gỡ canvas
    if (layer.camDrop) { try { layer.camDrop(); } catch (e) { /* ignore */ } layer.camDrop = null; }   // U10.5b: nhả camera (dừng luồng, gỡ hẹn thử lại + nghe devicechange)
    if (layer.tp) { try { layer.tp.destroy(); } catch (e) { /* ignore */ } layer.tp = null; }   // 16.9c: lớp Template — dừng hẹn giờ cảnh + hiệu ứng nền, gỡ khỏi trang
    if (el.tagName === 'VIDEO') { try { el.pause(); } catch (e) { /* ignore */ } try { el.srcObject = null; } catch (e) { /* ignore */ } el.removeAttribute('src'); try { el.load(); } catch (e) { /* ignore */ } }
    else el.removeAttribute('src');
    try { layer.wrap.remove(); } catch (e) { /* ignore */ }
  }

  /** Đuổi lớp tải sẵn cũ nhất (của mọi bộ vẽ) để nhường chỗ video. Không còn lớp tải sẵn nào -> false. */
  function evictOneWarm() { const w = warmPool[0]; if (!w) return false; dispose(w); return true; }
  /** Nhường chỗ cho MỘT video đang dùng: đuổi lớp tải sẵn tới khi còn chỗ (hết lớp tải sẵn mà vẫn đầy thì thôi: lớp đang dùng không bao giờ bị từ chối). */
  function makeRoom() { while (liveVideos.size >= MAX_VIDEOS && evictOneWarm()) { /* đuổi dần */ } }

  function createMixer(box, opts) {
    opts = opts || {};
    injectStyle();
    const role = opts.role === 'preview' ? 'preview' : 'program';
    let extMuted = !!opts.muted;   // cửa sổ không phải "chủ" thì tắt tiếng (đổi được khi có/không có màn hình lớn)
    let monitor = false;   // GĐ15.7: chỉ role preview; bật thì clip có tiếng trong Preview được nghe (ra thiết bị đã chọn bằng setSink)
    const isMuted = () => (role === 'preview' ? !monitor : extMuted);
    let gain = 100, shown = null, pending = null, seq = 0;   // (leaving/anim/gainT khai báo ngay dưới applyAudio)

    let audioForce = null;   // U4.6 (SMIX, nút A của lớp): true = lớp có tiếng · false = lớp câm · null = theo cờ `audio` của clip (như cũ). Vẫn tôn trọng tắt tiếng của cửa sổ (muted) và âm lượng.
    const audible = clip => !isMuted() && (audioForce === null ? !!(clip && clip.audio) : audioForce);
    let holdOn = false;   // T1.4: mất loa -> video có tiếng bị tạm dừng + câm
    const applyAudio = layer => {
      if (layer.el.tagName !== 'VIDEO') return;
      const wants = audible(layer.clip);
      layer.el.muted = !wants || holdOn || !!layer.silenced;
      if (holdOn && wants && !layer.warm) { layer.holdPaused = true; layer.el.autoplay = false; try { layer.el.pause(); } catch (e) { /* ignore */ } }
      layer.el.volume = Math.min(1, Math.max(0, gain / 100 * (layer.mul == null ? 1 : layer.mul) * (window.sledClipFx ? window.sledClipFx.gain(layer.clip && layer.clip.cfx) : 1)));   // U8.1: nhân thêm âm lượng riêng của ô
    };
    const allLayers = () => [shown, pending, leaving].filter(l => l && !l.dead);
    // Loa ra (GĐ15.6): thiết bị âm thanh cho mọi <video> của bộ vẽ này ('' = mặc định). Lớp dựng sau cũng theo (build gọi applySink).
    let sink = '';
    const applySink = layer => {
      if (!layer || !layer.el || layer.el.tagName !== 'VIDEO' || typeof layer.el.setSinkId !== 'function') return;
      try { const p = layer.el.setSinkId(sink); if (p && p.catch) p.catch(() => {}); } catch (e) { /* thiết bị lỗi: giữ loa cũ */ }
    };
    let paused = false;   // GĐ18.4: SMIX tạm dừng video của lớp có độ mờ 0 (clip vẫn giữ để hiện lại ngay)
    const held = new Set();   // S4.4b: id clip đang bị «Tạm dừng» riêng
    const stopped = l => paused || !!l.holdPaused || held.has(l.clip && l.clip.id);
    const applyPause = () => allLayers().forEach(l => { if (l.fxm) { try { if (stopped(l)) l.fxm.pause(); else l.fxm.resume(); } catch (e) { /* ignore */ } return; } if (l.el.tagName !== 'VIDEO') return; if (stopped(l)) { try { l.el.pause(); } catch (e) { /* ignore */ } } else { try { const pr = l.el.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) { /* ignore */ } } });
    let leaving = null, anim = null, gainT = null, tb = null;   // tb: T-bar đang kéo dở { clip, layer, old, t, p, ready, fx }

    // ---- Vùng LED (17.4): clip có `zoneId` chiếu đúng hình chữ nhật của vùng (theo % của khung nên Preview/Program co giãn thế nào cũng đúng). Không có vùng/ id lạ = toàn khung như trước.
    let zoneCfg = { w: 0, h: 0, list: [] };
    const zoneOf = clip => { const id = clip && clip.zoneId; return id && zoneCfg.w > 0 ? zoneCfg.list.find(z => z.id === id) || null : null; };
    const pct = v => (Math.round(v * 1e6) / 1e4) + '%';
    const shapeCss = z => (z && z.shape && window.sledZoneShape ? window.sledZoneShape.clipPath(z.shape) : '');   // U7.4: hình của vùng (thiếu/chữ nhật = '' = không cắt)
    const spanOn = () => zoneCfg.content === 'span' && !!zoneCfg.mask;   // U7.8: Trải dài — clip chạy cả canvas, chỉ hiện trong các vùng (zoneId của clip bị bỏ qua)
    function place(layer) {
      if (!layer || !layer.wrap) return;
      const z = spanOn() ? null : zoneOf(layer.clip), st = layer.wrap.style, sc = shapeCss(z);
      const mk = spanOn() ? zoneCfg.mask : '';
      if ((layer.maskCss || '') !== mk) { layer.maskCss = mk; st.webkitMaskImage = st.maskImage = mk; st.webkitMaskSize = st.maskSize = mk ? '100% 100%' : ''; st.webkitMaskRepeat = st.maskRepeat = mk ? 'no-repeat' : ''; }
      if (!z) { st.left = st.top = st.right = st.bottom = st.width = st.height = ''; delete layer.wrap.dataset.zone; }
      else { st.left = pct(z.x / zoneCfg.w); st.top = pct(z.y / zoneCfg.h); st.width = pct(z.w / zoneCfg.w); st.height = pct(z.h / zoneCfg.h); st.right = 'auto'; st.bottom = 'auto'; layer.wrap.dataset.zone = z.id; }
      if ((layer.shapeCss || '') !== sc) { layer.shapeCss = sc; st.clipPath = sc; }   // chỉ đụng clip-path khi hình đổi (chuyển cảnh Wipe cũng dùng clip-path của wrap)
    }
    function setZones(eff) {
      const c = eff && eff.canvas, zs = eff && Array.isArray(eff.zones) ? eff.zones : [];
      const ok = z => z && typeof z.id === 'string' && [z.x, z.y, z.w, z.h].every(n => typeof n === 'number' && isFinite(n)) && z.w > 0 && z.h > 0;
      zoneCfg = c && c.mode === 'custom' && c.w > 0 && c.h > 0 ? { w: c.w, h: c.h, list: zs.filter(ok) } : { w: 0, h: 0, list: [] };
      if (zoneCfg.w > 0 && eff && eff.content === 'span' && zoneCfg.list.length && window.sledZoneShape) { zoneCfg.content = 'span'; zoneCfg.mask = window.sledZoneShape.spanMaskCss(zoneCfg.list, zoneCfg.w, zoneCfg.h); }   // U7.8
      allLayers().forEach(place); myWarm().forEach(place);
    }

    function build(clip) {
      const wrap = document.createElement('div'); wrap.className = 'mx-layer'; wrap.dataset.clip = clip.id; wrap.style.opacity = '0';   // ẩn tới khi có khung đầu
      let el, tp = null;
      if (clip.kind !== 'image' && !isTpl(clip) && !isFx(clip) && !isColor(clip)) makeRoom();   // 14.7: nhường chỗ (đuổi lớp tải sẵn) trước khi thêm video đang dùng
      if (isColor(clip)) { el = document.createElement('div'); el.className = 'mx-color'; el.style.background = colorHex(clip) || '#000'; }   // U10.6b
      else if (isFx(clip)) { el = document.createElement('div'); el.className = 'mx-fx'; }   // 19.4: canvas do ytpFx.mount gắn vào lúc startLoad
      else if (isTpl(clip)) { el = document.createElement('div'); el.className = 'mx-tpl'; tp = window.createTpl(el, { loop: true, seed: 1 }); }   // 16.9c: mẫu tự lặp chuỗi cảnh
      else if (clip.kind === 'image') { el = document.createElement('img'); el.alt = ''; el.draggable = false; }
      else {
        el = document.createElement('video');
        el.preload = 'auto'; el.loop = clip.loop !== false; el.playsInline = true; el.disablePictureInPicture = true; el.setAttribute('playsinline', '');
        el.autoplay = !paused && !held.has(clip.id);
        if (clip.trim && window.sledClipTrim) { try { window.sledClipTrim.attach(el, clip.trim, { loop: clip.loop !== false }); } catch (e) { /* ignore */ } }   // U10.3b: bắt đầu tại điểm vào, tới điểm ra thì lặp/báo hết — không có trim = như cũ
      }
      wrap.appendChild(el);
      const layer = { clip, wrap, el, tp, dead: false, ready: false, timer: 0, warm: false, warmReady: false, warmErr: null };
      if (el.tagName === 'VIDEO') liveVideos.add(layer);
      if (el.tagName === 'VIDEO' && role === 'program' && typeof opts.onEnded === 'function') el.addEventListener('ended', () => { if (!layer.dead && shown === layer) { if (el.__sledTrim && el.__sledTrim.swallowEnded()) return; try { opts.onEnded(layer.clip); } catch (e) { /* ignore */ } } });   // 21A.2: Tự chạy chờ video chạy hết
      applyAudio(layer); if (sink) applySink(layer); place(layer);
      if (window.sledClipFx) window.sledClipFx.apply(el, clip.cfx);   // U8.1: khung kết xuất chung — fit / màu / vị trí / cắt (không có cfx = như cũ)
      if (window.sledChroma && clip.cfx && clip.cfx.key) { try { layer.keyer = window.sledChroma.attach(el, wrap, clip.cfx); } catch (e) { layer.keyer = null; } }   // U8.5: tách phông (WebGL) — không bật / không có WebGL / lỗi = phần tử hiện bình thường
      return layer;
    }

    /**
     * U8.6: áp cài đặt nguồn MỚI (`clip.cfx`) lên lớp đang có TẠI CHỖ — không dựng lại, video không phát lại từ đầu, không nháy hình.
     * fit / màu / vị trí / cắt = đổi CSS của chính phần tử media (cùng sledClipFx.apply như lúc dựng); âm lượng riêng = applyAudio;
     * tách phông: đang có bộ tách thì update (tắt = gỡ, phần tử hiện lại), chưa có mà vừa bật thì gắn mới. Trả true nếu có đổi gì.
     */
    function restyle(layer, clip) {
      if (!layer || layer.dead || !clip) return false;
      const fx = window.sledClipFx, old = layer.clip && layer.clip.cfx, nw = clip.cfx, oldTrim = layer.clip && layer.clip.trim;
      layer.clip = clip;
      let trimChanged = false;   // U10.3b: đổi điểm vào/ra của clip đang chạy → bộ phát đổi TẠI CHỖ (không dựng lại; ngoài khoảng mới thì nhảy về điểm vào)
      if (window.sledClipTrim && layer.el && layer.el.tagName === 'VIDEO' && !window.sledClipTrim.same(oldTrim, clip.trim)) { window.sledClipTrim.sync(layer.el, clip.trim, clip.loop !== false); trimChanged = true; }
      if (!fx || fx.same(old, nw)) return trimChanged;
      fx.apply(layer.el, nw); applyAudio(layer);
      const k = fx.keyOf(nw);
      if (layer.keyer) {
        let alive = false; try { alive = k ? layer.keyer.update(nw) !== false : false; } catch (e) { alive = false; }
        if (!alive) { try { layer.keyer.destroy(); } catch (e) { /* ignore */ } layer.keyer = null; }
        else if (layer.keyer.canvas) fx.apply(layer.keyer.canvas, nw);
      }
      if (!layer.keyer && k && window.sledChroma) { try { layer.keyer = window.sledChroma.attach(layer.el, layer.wrap, nw); } catch (e) { layer.keyer = null; } }
      return true;
    }

    /**
     * U10.5b: mở camera cho lớp `cam`. Có khung đầu thì <video> báo 'loadeddata' như video thường (lên sóng bình thường); không mở được thì KHÔNG báo lỗi
     * (không để lớp bị đuổi) mà đánh dấu «Mất camera» (chữ trên nền đen, data-cam="lost") và thử lại. Luồng bị rút giữa chừng (track 'ended') cũng vậy.
     * Hàm gỡ `layer.camDrop` được dispose gọi: dừng luồng + hẹn giờ + bộ nghe devicechange.
     */
    function camOpen(layer, clip) {
      if (layer.camStarted) return; layer.camStarted = true;
      const el = layer.el, md = navigator.mediaDevices, id = camId(clip);
      let timer = 0, lab = null, busy = false;
      const mark = lost => {
        if (layer.dead) return;
        const was = layer.camLost; layer.camLost = lost; layer.wrap.dataset.cam = lost ? 'lost' : 'ok';
        if (lost && !lab) { lab = document.createElement('div'); lab.className = 'mx-camlost'; lab.textContent = 'Mất camera'; layer.wrap.appendChild(lab); }
        else if (!lost && lab) { lab.remove(); lab = null; }
        if (was !== lost && typeof opts.onCam === 'function') { try { opts.onCam(layer.clip, lost); } catch (e) { /* ignore */ } }
      };
      const drop = () => { clearTimeout(timer); timer = 0; if (layer.camStream) { camStop(layer.camStream); layer.camStream = null; } try { el.srcObject = null; } catch (e) { /* ignore */ } };
      const retry = () => { if (layer.dead) return; clearTimeout(timer); timer = setTimeout(attempt, CAM_RETRY_MS); };
      const lose = () => { drop(); mark(true); retry(); };
      function attempt() {
        if (layer.dead || busy || layer.camStream) return; busy = true;
        let p; try { p = md.getUserMedia({ video: { deviceId: { exact: id } }, audio: false }); } catch (e) { p = Promise.reject(e); }
        Promise.resolve(p).then(st => {
          busy = false;
          if (layer.dead) { camStop(st); return; }
          layer.camStream = st; el.srcObject = st; mark(false);
          const t = st.getVideoTracks()[0];
          if (t) t.addEventListener('ended', () => { if (layer.camStream === st) lose(); });
          if (!paused) { try { const pr = el.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) { /* ignore */ } }
        }, () => { busy = false; if (layer.dead) return; mark(true); retry(); });
      }
      const onDev = () => { if (layer.camLost && !layer.camStream) { clearTimeout(timer); attempt(); } };   // cắm lại thiết bị: thử ngay, khỏi chờ hẹn giờ
      try { md.addEventListener('devicechange', onDev); } catch (e) { /* ignore */ }
      layer.camDrop = () => { try { md.removeEventListener('devicechange', onDev); } catch (e) { /* ignore */ } drop(); if (lab) { lab.remove(); lab = null; } };
      attempt();
    }

    /** Bắt đầu tải/vẽ nội dung của lớp. Video/hình: đặt src (lớp tải sẵn đã có src thì không đặt lại) + play. Template: vẽ mẫu, xong thì báo 'load' (lỗi -> 'error') như hình. */
    function startLoad(layer, clip) {
      const el = layer.el;
      if (isFx(clip)) {   // 19.4: dựng hiệu ứng (vẽ khung đầu ngay), xong thì báo 'load' như hình; không dựng được -> 'error'
        if (layer.fxStarted) return; layer.fxStarted = true;
        let m = null; try { const f = clip.fx || {}; m = window.ytpFx && window.ytpFx.mount(el, f.id, { color: f.color, speed: f.speed, beat: f.beat === true }); } catch (e) { m = null; }
        if (!m) { Promise.resolve().then(() => { if (!layer.dead) el.dispatchEvent(new Event('error')); }); return; }
        layer.fxm = m; liveFx.add(m); if (stopped(layer)) { try { m.pause(); } catch (e) { /* ignore */ } }
        Promise.resolve().then(() => { if (!layer.dead) el.dispatchEvent(new Event('load')); });
        return;
      }
      if (isCam(clip)) { camOpen(layer, clip); return; }   // U10.5b
      if (isColor(clip)) { if (layer.colorStarted) return; layer.colorStarted = true; Promise.resolve().then(() => { if (!layer.dead) el.dispatchEvent(new Event(colorHex(clip) ? 'load' : 'error')); }); return; }   // U10.6b: màu sẵn sàng ngay, báo 'load' như hình
      if (layer.tp) {
        if (layer.tpStarted) return; layer.tpStarted = true;
        let p; try { p = layer.tp.apply(clip.tpl); } catch (e) { p = Promise.resolve(false); }
        Promise.resolve(p).then(ok => { if (layer.dead) return; el.dispatchEvent(new Event(ok ? 'load' : 'error')); }, () => { if (!layer.dead) el.dispatchEvent(new Event('error')); });
        return;
      }
      if (!el.getAttribute('src')) el.src = clip.url;
      if (el.tagName === 'VIDEO' && !paused && !held.has(clip.id)) { try { const pr = el.play(); if (pr && pr.catch) pr.catch(() => { /* chưa phát được: autoplay vẫn thử lại khi sẵn sàng */ }); } catch (e) { /* ignore */ } }
    }

    // ---- Tải sẵn (14.7) ----
    const sameClip = (a, b) => !!a && !!b && a.id === b.id && a.url === b.url;
    const sameProps = (a, b) => (a.loop !== false) === (b.loop !== false) && !!a.audio === !!b.audio && (a.zoneId || '') === (b.zoneId || '') && (!window.sledClipFx || window.sledClipFx.same(a.cfx, b.cfx)) && (!window.sledClipTrim || window.sledClipTrim.same(a.trim, b.trim));   // đổi lặp/tiếng sau khi tải sẵn -> lớp cũ không còn đúng, dựng lại
    const myWarm = () => warmPool.filter(l => l.owner === self);
    const self = {};
    /** Lấy lớp tải sẵn đúng clip ra dùng (rời khỏi hồ, thành lớp đang dùng). Không có/lỗi thời -> null. */
    function adopt(clip) {
      const w = myWarm().find(l => sameClip(l.clip, clip));
      if (!w) return null;
      if (!sameProps(w.clip, clip)) { dispose(w); return null; }
      warmPool.splice(warmPool.indexOf(w), 1);
      if (w.warmErr) w.el.removeEventListener('error', w.warmErr);
      w.warmErr = null; w.warm = false; w.owner = null; w.clip = clip;
      if (w.el.tagName === 'VIDEO') w.el.autoplay = true;
      applyAudio(w);
      return w;
    }
    /** Dựng một lớp tải sẵn: rời khỏi khung, tạm dừng, chỉ để tải dữ liệu + khung đầu. */
    function buildWarm(clip) {
      if (clip.kind !== 'image' && !isColor(clip)) {
        if (liveVideos.size >= MAX_VIDEOS) return null;   // hết chỗ: lớp tải sẵn KHÔNG đuổi ai cả (kể cả lớp tải sẵn ưu tiên hơn đã dựng); bỏ qua, lần lên sóng sẽ tải bình thường
      }
      const layer = build(clip);
      if (layer.el.tagName === 'VIDEO') { layer.el.autoplay = false; layer.el.muted = true; }
      layer.warm = true; layer.owner = self;
      const ok = () => { layer.warmReady = true; };
      layer.el.addEventListener(layer.el.tagName === 'VIDEO' ? 'loadeddata' : 'load', ok);
      layer.warmErr = () => dispose(layer);   // file hỏng: bỏ lớp tải sẵn, KHÔNG báo lỗi (chưa ai cần clip này)
      layer.el.addEventListener('error', layer.warmErr);
      warmPool.push(layer);
      layer.el.src = clip.url;   // chỉ đặt src, KHÔNG play(): giữ tạm dừng, không tốn giải mã liên tục
      return layer;
    }
    /** Đặt danh sách tải sẵn: clip còn trong danh sách giữ nguyên, clip khác bị bỏ (pause + gỡ src), clip mới được dựng nếu còn chỗ. */
    function warm(list) {
      const want = [];
      for (const c of Array.isArray(list) ? list : []) {
        if (!c || !c.url || want.length >= MAX_WARM || want.some(x => x.id === c.id)) continue;
        if (shown && !shown.dead && sameClip(shown.clip, c)) continue;      // đang hiện rồi
        if (pending && !pending.dead && sameClip(pending.clip, c)) continue; // đang chờ lên sóng rồi
        want.push(c);
      }
      for (const l of myWarm()) if (!want.some(c => sameClip(c, l.clip) && sameProps(c, l.clip))) dispose(l);
      for (const c of want) { if (!myWarm().some(l => sameClip(l.clip, c))) buildWarm(c); }
    }

    /** Chạy một đường nhích 0→1 trong `ms` (rAF-free, 30 lần/giây), gọi step(p) rồi done(). Trả về hàm kết thúc sớm (nhảy tới cuối). */
    function ramp(ms, step, done) {
      const t0 = performance.now(); let fin = false;
      const end = () => { if (fin) return; fin = true; clearInterval(t); step(1); if (done) done(); };
      const t = setInterval(() => { const p = Math.min(1, (performance.now() - t0) / ms); if (p >= 1) end(); else step(p); }, 33);
      step(0);
      return end;
    }

    /** Kết thúc ngay chuyển cảnh đang chạy (nếu có): hình + tiếng nhảy tới trạng thái cuối, lớp cũ bị dọn. */
    function finishAnim() { if (anim) { const a = anim; anim = null; a.finish(); } }

    /** Dựng các hoạt ảnh chuyển cảnh VÀO: lớp mới `layer` lên trên `old` (có thể null = từ Karaoke). Trả { anims, base } để dọn bằng endFx. */
    function fxIn(layer, old, t, ms) {
      const kind = kindOf(t), o = { duration: ms, easing: 'linear', fill: 'forwards' }, anims = [];
      const an = (el, kf) => { if (el.animate) anims.push(el.animate(kf, o)); };
      let base = null;
      if (kind === 'wipe') {
        const from = WIPE_IN[dirOf(t)];
        layer.wrap.style.opacity = '1'; layer.wrap.style.clipPath = from;
        an(layer.wrap, [{ clipPath: from }, { clipPath: FULL }]);
      } else if (kind === 'cubezoom' && old && !old.dead) {
        // CubeZoom (13.17): hai mặt của một khối lập phương xoay quanh trục dọc, vừa xoay vừa thu nhỏ rồi phóng lại (CSS 3D, không cần WebGL).
        // Mặt cũ quay sang trái 0→-90°, mặt mới từ phải 90°→0°; giữa chừng thu còn 80%. Nền đen phía dưới để không lộ karaoke.
        // Từ/về Karaoke không có "mặt cũ" để xoay nên chạy như Fade (giống Merge).
        base = document.createElement('div'); base.className = 'mx-base'; box.insertBefore(base, box.firstChild);
        const W = box.clientWidth || 1920, H = W / 2, P = Math.round(W * 1.5);
        const face = (a, sc) => 'perspective(' + P + 'px) scale(' + sc + ') translateZ(' + (-H) + 'px) rotateY(' + a + 'deg) translateZ(' + H + 'px)';
        layer.wrap.style.opacity = '1'; layer.wrap.style.transform = face(90, 1);
        an(layer.wrap, [{ transform: face(90, 1), offset: 0 }, { transform: face(45, 0.8), offset: 0.5 }, { transform: face(0, 1), offset: 1 }]);
        an(old.wrap, [{ transform: face(0, 1), offset: 0 }, { transform: face(-45, 0.8), offset: 0.5 }, { transform: face(-90, 1), offset: 1 }]);
      } else if (kind === 'merge' && old && !old.dead) {
        base = document.createElement('div'); base.className = 'mx-base'; box.insertBefore(base, box.firstChild);   // nền đen dưới cùng: hai lớp chồng sáng lên đen, không lộ karaoke
        layer.wrap.style.mixBlendMode = 'screen'; layer.wrap.style.opacity = '0';
        an(layer.wrap, [{ opacity: 0 }, { opacity: 1 }]); an(old.wrap, [{ opacity: 1 }, { opacity: 0 }]);
      } else {
        layer.wrap.style.opacity = '0';
        an(layer.wrap, [{ opacity: 0 }, { opacity: 1 }]);
      }
      return { anims, base };
    }
    /** Kết thúc/huỷ hoạt ảnh VÀO: bỏ hoạt ảnh, trả kiểu dáng của lớp về mặc định (hiện hẳn), gỡ nền đen. */
    function endFx(fx, layer) {
      for (const a of fx.anims) { try { a.cancel(); } catch (e) { /* ignore */ } }
      if (layer && layer.wrap) { layer.wrap.style.opacity = '1'; layer.wrap.style.clipPath = layer.shapeCss || ''; layer.wrap.style.mixBlendMode = ''; layer.wrap.style.transform = ''; }
      if (fx.base) { try { fx.base.remove(); } catch (e) { /* ignore */ } fx.base = null; }
    }

    /** Đổi lớp đang hiện sang `layer` (đã có khung đầu). trans: { type, ms, dir } hoặc null = cắt thẳng. */
    function swap(layer, trans) {
      finishAnim();
      const old = shown; shown = layer; pending = null;
      layer.wrap.style.opacity = '1';
      if (stopped(layer) && layer.el.tagName === 'VIDEO') { try { layer.el.pause(); } catch (e) { /* ignore */ } }
      if (stopped(layer) && layer.fxm) { try { layer.fxm.pause(); } catch (e) { /* ignore */ } }
      const ms = trans && trans.type !== 'cut' ? Number(trans.ms) || 0 : 0;
      if (ms <= 0) { if (old) dispose(old); return; }
      // lớp mới nằm trên (thứ tự DOM), lớp cũ ở dưới tới khi xong
      leaving = old || null;
      layer.mul = 0; applyAudio(layer);
      const fx = fxIn(layer, old, trans, ms);
      let done = false;
      const tok = {};
      const finish = () => {
        if (done) return; done = true; if (anim === tok) anim = null;
        endFx(fx, layer); layer.mul = 1; applyAudio(layer);
        if (leaving) { dispose(leaving); leaving = null; }
      };
      const stop = ramp(ms, p => { layer.mul = p; applyAudio(layer); if (leaving && !leaving.dead) { leaving.mul = 1 - p; applyAudio(leaving); } }, finish);
      tok.finish = () => { stop(); finish(); }; anim = tok;
    }

    /** Về Karaoke: lớp clip đang hiện mờ dần (hoặc bị quét đi nếu Wipe) rồi bị dọn (Cut: dọn ngay). */
    function toKarao(trans) {
      seq++;
      tbarCancel();
      if (pending) { dispose(pending); pending = null; }
      finishAnim();
      const cur = shown; shown = null;
      if (!cur || cur.dead) return;
      const ms = trans && trans.type !== 'cut' ? Number(trans.ms) || 0 : 0;
      if (ms <= 0) { dispose(cur); return; }
      leaving = cur;
      const el = cur.wrap, o = { duration: ms, easing: 'linear', fill: 'forwards' };
      const kf = kindOf(trans) === 'wipe' ? [{ clipPath: FULL }, { clipPath: WIPE_OUT[dirOf(trans)] }] : [{ opacity: 1 }, { opacity: 0 }];
      const a = el.animate ? el.animate(kf, o) : null;
      let done = false;
      const tok = {};
      const finish = () => { if (done) return; done = true; if (anim === tok) anim = null; if (a) { try { a.cancel(); } catch (e) { /* ignore */ } } dispose(cur); if (leaving === cur) leaving = null; };
      const stop = ramp(ms, p => { cur.mul = 1 - p; applyAudio(cur); }, finish);
      tok.finish = () => { stop(); finish(); }; anim = tok;
    }

    // ---- T-bar kéo tay (13.7) ----
    /** Đặt tiến độ p (0..1) cho T-bar đang kéo dở: hình (currentTime của hoạt ảnh tạm dừng) + tiếng nhích theo p. Tới 1 thì lên sóng hẳn. */
    function tbarStep() {
      const s = tb; if (!s || !s.ready) return;
      const p = s.p;
      for (const a of s.fx.anims) { try { a.currentTime = p * TB_MS; } catch (e) { /* ignore */ } }
      s.layer.mul = p; applyAudio(s.layer);
      if (s.old && !s.old.dead) { s.old.mul = 1 - p; applyAudio(s.old); }
      if (p >= 1) tbarCommit();
    }
    function tbarCommit() {
      const s = tb; if (!s) return; tb = null;
      endFx(s.fx, s.layer);
      s.layer.mul = 1; applyAudio(s.layer);
      if (s.old && !s.old.dead) dispose(s.old);
      shown = s.layer;
    }
    /** Huỷ T-bar đang kéo dở: dọn lớp mới, trả hình + tiếng cũ về nguyên vẹn. An toàn khi không có T-bar. */
    function tbarCancel() {
      const s = tb; if (!s) return; tb = null;
      seq++;
      clearTimeout(s.layer.timer);
      if (s.fx) endFx(s.fx, s.layer);
      dispose(s.layer);
      if (s.old && !s.old.dead) { s.old.wrap.style.opacity = '1'; s.old.mul = 1; applyAudio(s.old); }
    }
    function tbar(cmd) {
      const clip = cmd.clip, p = Math.min(1, Math.max(0, Number(cmd.p) || 0));
      if (p <= 0) { tbarCancel(); return; }
      if (!playable(clip)) return;
      if (tb) { if (tb.clip.id !== clip.id || tb.clip.url !== clip.url) tbarCancel(); else { tb.p = p; tbarStep(); return; } }
      if (shown && !shown.dead && shown.clip.id === clip.id && shown.clip.url === clip.url) return;   // đã lên sóng rồi
      finishAnim();
      if (pending) { dispose(pending); pending = null; }
      const layer = adopt(clip) || build(clip), my = ++seq;
      const s = tb = { clip, layer, old: null, t: cmd.trans || null, p, ready: false, fx: null };
      const go = () => {
        if (layer.dead || s.ready || tb !== s || my !== seq) return;
        s.ready = true; clearTimeout(layer.timer);
        s.old = shown && !shown.dead ? shown : null;
        s.fx = fxIn(layer, s.old, s.t, TB_MS);
        for (const a of s.fx.anims) { try { a.pause(); } catch (e) { /* ignore */ } }
        tbarStep();
      };
      const fail = () => {
        if (layer.dead) return;
        if (tb === s) { tb = null; if (s.fx) endFx(s.fx, layer); }
        else if (shown === layer) shown = null;
        dispose(layer);
        try { if (opts.onError) opts.onError(clip); } catch (e) { /* ignore */ }
      };
      layer.el.addEventListener(layer.el.tagName === 'VIDEO' ? 'loadeddata' : 'load', go);
      layer.el.addEventListener('error', fail);
      layer.timer = setTimeout(go, READY_TIMEOUT_MS);
      box.appendChild(layer.wrap);
      startLoad(layer, clip);   // lớp tải sẵn đã có src: không đặt lại (sẽ tải lại từ đầu)
      if (layer.warmReady) go();   // tải sẵn xong từ trước: có khung đầu ngay, không chờ
    }

    function show(clip, trans, gate) {
      tbarCancel();
      if (!playable(clip)) return false;
      if (shown && !shown.dead && shown.clip.id === clip.id && shown.clip.url === clip.url) { const zc = (shown.clip.zoneId || '') !== (clip.zoneId || ''); restyle(shown, clip); if (zc) place(shown); return true; }   // cùng clip đang hiện: không dựng lại, không phát lại từ đầu (chỉ đổi vùng / cài đặt nguồn nếu cần — U8.6)
      if (pending && pending.clip.id === clip.id && pending.clip.url === clip.url) return true;           // đang chờ đúng clip này
      if (pending) { dispose(pending); pending = null; }                                                  // bấm dồn: bỏ cái đang chờ, chỉ giữ cái mới nhất
      const layer = adopt(clip) || build(clip), my = ++seq; pending = layer;
      const go = () => { if (layer.dead || layer.ready || my !== seq) return; layer.ready = true; clearTimeout(layer.timer); if (pending === layer && (!gate || gate.open)) swap(layer, trans); };
      if (gate) gate.release = () => { gate.open = true; if (layer.ready && !layer.dead && pending === layer) swap(layer, trans); };   // Stinger: clip đã tải sẵn, chờ tới điểm cắt mới đổi hình
      const fail = () => {
        if (layer.dead) return;
        const wasPending = pending === layer; dispose(layer);
        if (wasPending) pending = null; else if (shown === layer) shown = null;
        try { if (opts.onError) opts.onError(clip); } catch (e) { /* ignore */ }
      };
      layer.el.addEventListener(layer.el.tagName === 'VIDEO' ? 'loadeddata' : 'load', go);
      layer.el.addEventListener('error', fail);
      layer.timer = setTimeout(go, READY_TIMEOUT_MS);
      box.appendChild(layer.wrap);
      startLoad(layer, clip);   // lớp tải sẵn đã có src: không đặt lại
      if (layer.warmReady) go();   // tải sẵn xong từ trước: lên sóng ngay
      return true;
    }

    function clear() {
      seq++;
      tbarCancel();
      finishAnim();
      if (pending) { dispose(pending); pending = null; }
      if (shown) { dispose(shown); shown = null; }
      if (leaving) { dispose(leaving); leaving = null; }
    }
    const clearWarm = () => myWarm().forEach(dispose);

    return {
      apply(cmd) {
        if (!cmd || typeof cmd !== 'object') return;
        if (cmd.type === 'hold') {   // S4.4b
          if (cmd.target !== role) return;
          if (cmd.on) held.add(cmd.id); else held.delete(cmd.id);
          applyPause(); return;
        }
        // Lệnh đưa clip lên thì clip đó chạy lại; cửa sổ vừa mở (sync) giữ đúng trạng thái dừng
        const nc = role === 'preview' ? (cmd.type === 'preview' ? cmd.clip : cmd.type === 'sync' ? cmd.previewClip : null) : (cmd.type === 'take' || cmd.type === 'cut' || cmd.type === 'sync' ? cmd.clip : null);
        if (nc) { if (nc.held) held.add(nc.id); else held.delete(nc.id); }
        if (role === 'preview') {   // bộ vẽ soi trước không tải sẵn (đã đủ nhẹ: tối đa 2 lớp)
          if (cmd.type === 'preview') show(cmd.clip);
          else if (cmd.type === 'sync') { if (cmd.previewClip) show(cmd.previewClip); else clear(); }
          if (nc) applyPause();
          return;
        }
        switch (cmd.type) {
          case 'take': show(cmd.clip, cmd.trans); break;
          case 'cut': show(cmd.clip, null); break;
          case 'toK': toKarao(cmd.trans); break;
          case 'tbar': tbar(cmd); break;
          case 'sync': if (cmd.state && cmd.state.onAir === 'CLIP' && cmd.clip) show(cmd.clip, null); else clear(); break;   // cửa sổ vừa mở: dựng ngay, không hiệu ứng
          case 'preload': break;   // 14.7: chỉ tải sẵn (xử lý ngay dưới)
          case 'restyle': if (cmd.clip && shown && !shown.dead && shown.clip.id === cmd.clip.id && shown.clip.url === cmd.clip.url) restyle(shown, cmd.clip); if (cmd.clip && pending && !pending.dead && pending.clip.id === cmd.clip.id && pending.clip.url === cmd.clip.url) restyle(pending, cmd.clip); break;   // U8.6: sửa cài đặt nguồn của clip đang lên sóng -> đổi tại chỗ
          default: break;   // 'preview' không hiện trên Program; 'ftb' làm ở 13.5
        }
        if (nc) applyPause();
        if (Array.isArray(cmd.warm) && cmd.type !== 'toK' && cmd.type !== 'tbar') warm(cmd.warm);   // 14.7: danh sách tải sẵn đi kèm lệnh (sau khi show đã lấy lớp cần dùng)
        else if (cmd.type === 'preload') warm(cmd.clips || cmd.warm);
      },
      setGain(v, ms) {
        const to = Math.min(100, Math.max(0, Number(v) || 0));
        clearInterval(gainT); gainT = null;
        const each = () => allLayers().forEach(applyAudio);
        if (!(ms > 0) || Math.abs(to - gain) < 0.01) { gain = to; each(); return; }
        const g0 = gain, t0 = performance.now();
        gainT = setInterval(() => {
          const p = Math.min(1, (performance.now() - t0) / ms);
          gain = g0 + (to - g0) * (p * p * (3 - 2 * p)); each();
          if (p >= 1) { clearInterval(gainT); gainT = null; gain = to; each(); }
        }, 33);
      },
      /**
       * Stinger (13.14): tải sẵn `clip` ở lớp chờ (ẨN, không đổi hình) rồi đổi bằng release() đúng điểm cắt. Trả { release() } hoặc null nếu clip hỏng.
       * Có lệnh khác (take/cut/toK/tbar/sync/destroy) tới giữa chừng thì lớp chờ bị bỏ và release() không làm gì. Cùng clip đang hiện: release() không làm gì.
       * Role preview không dùng.
       */
      prepare(clip) {
        if (role !== 'program' || !playable(clip)) return null;
        const gate = { open: false, release() { gate.open = true; } };
        if (shown && !shown.dead && shown.clip.id === clip.id && shown.clip.url === clip.url) { gate.open = true; return gate; }
        show(clip, null, gate);
        return gate;
      },
      current() { return shown && !shown.dead ? shown.clip.id : null; },
      /** U8.6: cài đặt nguồn của lớp đang hiện (để test / chẩn đoán). */
      currentCfx() { return shown && !shown.dead ? (shown.clip.cfx || null) : null; },
      count() { return box.querySelectorAll('.mx-layer').length; },
      transitioning() { return !!anim || !!tb; },
      tbarActive() { return !!tb; },
      setMuted(on) { extMuted = !!on; allLayers().forEach(applyAudio); },
      /** T1.4: giữ im + tạm dừng các video có tiếng khi mất loa; nhả ra thì chạy tiếp đúng những video đó. */
      /** T2.1: câm các video đang có (hình vẫn chạy). Lớp dựng sau có tiếng bình thường; unsilence(id) khi người dùng đưa lại đúng clip đó. */
      silence() { allLayers().forEach(l => { l.silenced = true; applyAudio(l); }); },
      unsilence(id) { allLayers().forEach(l => { if (l.silenced && l.clip && l.clip.id === id) { l.silenced = false; applyAudio(l); } }); },
      setHold(on) {
        holdOn = !!on;
        const mine = allLayers();
        if (holdOn) { mine.forEach(applyAudio); return; }
        mine.forEach(l => { applyAudio(l); if (!l.holdPaused) return; l.holdPaused = false; if (!stopped(l)) { try { const pr = l.el.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) { /* ignore */ } } });
      },
      setAudioForce(v) { const nv = v === true || v === false ? v : null; if (nv === audioForce) return; audioForce = nv; allLayers().forEach(l => { l.silenced = false; applyAudio(l); }); },   // U4.6: đổi tại chỗ, không dựng lại/không phát lại từ đầu
      /** Nghe trước (15.7): chỉ role preview có tác dụng; program bỏ qua. */
      setMonitor(on) { if (role !== 'preview') return; monitor = !!on; allLayers().forEach(applyAudio); myWarm().forEach(applyAudio); },
      monitor() { return role === 'preview' && monitor; },
      /** Chọn thiết bị âm thanh ra cho mọi video của bộ vẽ (lớp đang hiện, lớp chờ, lớp tải sẵn). '' / null = mặc định. */
      setSink(id) { sink = typeof id === 'string' ? id : ''; allLayers().forEach(applySink); myWarm().forEach(applySink); },
      sink() { return sink; },
      warm,
      /** GĐ18.4: tạm dừng/chạy tiếp mọi video của bộ vẽ này (lớp SMIX độ mờ 0). Clip không bị gỡ. */
      setPaused(on) { on = !!on; if (on === paused) return; paused = on; applyPause(); },
      paused() { return paused; },
      /** Vùng LED (17.4): eff = { canvas:{mode,w,h}, zones:[{id,x,y,w,h}] } (kết quả `effective` của main). Canvas Tự động/lạ -> mọi clip toàn khung. Đặt lại cả lớp đang hiện/chờ/tải sẵn, không dựng lại. */
      setZones,
      zoneOf(clipOrId) { const c = typeof clipOrId === 'string' ? { zoneId: clipOrId } : clipOrId; return zoneOf(c); },
      warmCount() { return myWarm().length; },
      warmIds() { return myWarm().map(l => l.clip.id); },
      videoCount() { return liveVideos.size; },
      /** U10.5b: trạng thái camera của lớp đang hiện: null (không phải camera) · { lost:boolean }. */
      camState() { const l = shown && !shown.dead ? shown : null; return l && isCam(l.clip) ? { lost: l.camLost === true } : null; },
      destroy() { clear(); clearWarm(); clearInterval(gainT); gainT = null; },
      role
    };
  }

  /** 19.5: nhịp từ đồng hồ BPM (kênh 'kmix-beat', info của main/kmixclock.js). Mỗi nền động bật "theo nhịp" chớp một lần; thông báo lặp/đổi BPM giữa hai nhịp bị cổng lọc. Trả số nền đã chớp. */
  createMixer.beat = info => { const ev = beatGate ? beatGate.feed(info) : null; if (!ev) return 0; let k = 0; liveFx.forEach(m => { try { m.beat(ev); k++; } catch (e) { /* ignore */ } }); return k; };
  createMixer.fxCount = () => liveFx.size;
  createMixer.videoCount = () => liveVideos.size;   // 14.7: tổng video còn sống trong cửa sổ (mọi bộ vẽ)
  createMixer.MAX_VIDEOS = MAX_VIDEOS;
  window.createMixer = createMixer;
})();

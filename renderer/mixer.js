'use strict';
/**
 * Bàn LED — phần vẽ (GĐ13.3). Mỗi clip là MỘT lớp (div chứa <video> hoặc <img>) trong khung `box`; chỉ dựng lớp khi cần
 * và DỌN SẠCH khi bỏ (pause + bỏ src + load(), giống clearMedia của player.js) để không rò bộ nhớ / không giữ file mở.
 * Trạng thái nằm ở main (main/mixer.js); file này chỉ vẽ theo lệnh `mixer` rồi quên. Không đụng trình phát karaoke (R11).
 *
 *   const mx = createMixer(box, { role: 'program' | 'preview', muted, onError(clip) })
 *   mx.apply(cmd)      lệnh: preview · take · cut · toK · tbar · ftb · sync   (role 'program' bỏ qua 'preview'; role 'preview' chỉ nhận 'preview'/'sync')
 *   mx.setGain(0..100) âm lượng cho các clip có tiếng (chỉ khi role 'program' và không muted)
 *   mx.current() · mx.count() · mx.destroy()
 *
 * Chuyển cảnh (13.5): Cut = đổi ngay; Fade = lớp mới hiện dần (opacity 0→1) trên lớp cũ rồi dọn lớp cũ; về Karaoke có Fade = lớp clip mờ dần để lộ karaoke bên dưới.
 * Merge/Wipe (13.7): Merge = hai clip chồng sáng (chế độ trộn `screen`, clip cũ mờ đi khi clip mới hiện ra, có nền đen phía dưới để không lộ karaoke);
 * từ/về Karaoke thì Merge chạy như Fade (không có clip cũ để trộn). Wipe = clip mới lộ dần theo hướng left/right/up/down bằng `clip-path`
 * (về Karaoke thì clip đang chiếu bị quét đi theo hướng đó). Tiếng của clip nhích theo cùng nhịp với hình (lớp mới lên, lớp cũ xuống).
 * T-bar kéo tay (13.7): lệnh `tbar` {p, clip, trans} dùng đúng các hoạt ảnh trên nhưng TẠM DỪNG và đặt `currentTime = p × 1000` (không chạy theo đồng hồ).
 * p=1 lên sóng hẳn, p=0 huỷ (dọn lớp mới, giữ nguyên hình cũ). Mọi lệnh take/cut/toK/sync tới giữa chừng đều huỷ T-bar trước rồi mới làm.
 * Lớp đang chờ tải khung đầu luôn ẨN (opacity 0) — không che hình đang hiện bằng nền đen trong lúc tải.
 * Bấm dồn khi đang chuyển cảnh: chuyển cảnh đang chạy được nhảy tới cuối ngay, rồi mới làm lệnh mới. Tối đa 3 lớp cùng lúc
 * (đang hiện + lớp đang rời đi + lớp chờ tải), nên đổi clip liên tục không phình bộ nhớ.
 * setGain(v, ms): ms > 0 thì nhích êm (dùng cho FTB: tiếng tắt dần cùng lúc hình tối).
 */
(function () {
  const READY_TIMEOUT_MS = 2500;   // clip lâu không ra khung đầu thì vẫn đổi (không treo màn LED mãi ở clip cũ)
  const TB_MS = 1000;              // T-bar: độ dài "ảo" của hoạt ảnh; kéo tới p thì đặt currentTime = p × TB_MS
  const FULL = 'inset(0px 0px 0px 0px)';
  // Wipe: hướng = hướng đường biên chạy. VÀO: clip mới lộ ra từ phía sau đường biên; RA (về Karaoke): clip bị quét đi theo cùng hướng.
  const WIPE_IN = { left: 'inset(0px 0px 0px 100%)', right: 'inset(0px 100% 0px 0px)', up: 'inset(100% 0px 0px 0px)', down: 'inset(0px 0px 100% 0px)' };
  const WIPE_OUT = { left: 'inset(0px 100% 0px 0px)', right: 'inset(0px 0px 0px 100%)', up: 'inset(0px 0px 100% 0px)', down: 'inset(100% 0px 0px 0px)' };
  const kindOf = t => (t && (t.type === 'merge' || t.type === 'wipe')) ? t.type : 'fade';
  const dirOf = t => (t && WIPE_IN[t.dir]) ? t.dir : 'left';

  function injectStyle() {
    if (document.getElementById('mx-style')) return;
    const st = document.createElement('style'); st.id = 'mx-style';
    st.textContent =
      '.mx-layer{position:absolute;inset:0;overflow:hidden;background:#000}' +
      '.mx-layer>video,.mx-layer>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}' +
      '.mx-base{position:absolute;inset:0;background:#000}';
    document.head.appendChild(st);
  }

  /** Bỏ hẳn một lớp: dừng, nhả tài nguyên, gỡ khỏi trang. Gọi nhiều lần vẫn an toàn. */
  function dispose(layer) {
    if (!layer || layer.dead) return;
    layer.dead = true; clearTimeout(layer.timer);
    const el = layer.el;
    if (el.tagName === 'VIDEO') { try { el.pause(); } catch (e) { /* ignore */ } el.removeAttribute('src'); try { el.load(); } catch (e) { /* ignore */ } }
    else el.removeAttribute('src');
    try { layer.wrap.remove(); } catch (e) { /* ignore */ }
  }

  function createMixer(box, opts) {
    opts = opts || {};
    injectStyle();
    const role = opts.role === 'preview' ? 'preview' : 'program';
    let extMuted = !!opts.muted;   // cửa sổ không phải "chủ" thì tắt tiếng (đổi được khi có/không có màn hình lớn)
    const isMuted = () => role === 'preview' || extMuted;
    let gain = 100, shown = null, pending = null, seq = 0;   // (leaving/anim/gainT khai báo ngay dưới applyAudio)

    const audible = clip => !isMuted() && !!(clip && clip.audio);
    const applyAudio = layer => {
      if (layer.el.tagName !== 'VIDEO') return;
      layer.el.muted = !audible(layer.clip);
      layer.el.volume = Math.min(1, Math.max(0, gain / 100 * (layer.mul == null ? 1 : layer.mul)));
    };
    const allLayers = () => [shown, pending, leaving].filter(l => l && !l.dead);
    let leaving = null, anim = null, gainT = null, tb = null;   // tb: T-bar đang kéo dở { clip, layer, old, t, p, ready, fx }

    function build(clip) {
      const wrap = document.createElement('div'); wrap.className = 'mx-layer'; wrap.dataset.clip = clip.id; wrap.style.opacity = '0';   // ẩn tới khi có khung đầu
      let el;
      if (clip.kind === 'image') { el = document.createElement('img'); el.alt = ''; el.draggable = false; }
      else {
        el = document.createElement('video');
        el.preload = 'auto'; el.loop = clip.loop !== false; el.playsInline = true; el.disablePictureInPicture = true; el.setAttribute('playsinline', '');
        el.autoplay = true;
      }
      wrap.appendChild(el);
      const layer = { clip, wrap, el, dead: false, ready: false, timer: 0 };
      applyAudio(layer);
      return layer;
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
      if (layer && layer.wrap) { layer.wrap.style.opacity = '1'; layer.wrap.style.clipPath = ''; layer.wrap.style.mixBlendMode = ''; }
      if (fx.base) { try { fx.base.remove(); } catch (e) { /* ignore */ } fx.base = null; }
    }

    /** Đổi lớp đang hiện sang `layer` (đã có khung đầu). trans: { type, ms, dir } hoặc null = cắt thẳng. */
    function swap(layer, trans) {
      finishAnim();
      const old = shown; shown = layer; pending = null;
      layer.wrap.style.opacity = '1';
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
      if (!clip || !clip.url) return;
      if (tb) { if (tb.clip.id !== clip.id || tb.clip.url !== clip.url) tbarCancel(); else { tb.p = p; tbarStep(); return; } }
      if (shown && !shown.dead && shown.clip.id === clip.id && shown.clip.url === clip.url) return;   // đã lên sóng rồi
      finishAnim();
      if (pending) { dispose(pending); pending = null; }
      const layer = build(clip), my = ++seq;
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
      layer.el.src = clip.url;
      if (layer.el.tagName === 'VIDEO') { try { const pr = layer.el.play(); if (pr && pr.catch) pr.catch(() => { /* chưa phát được */ }); } catch (e) { /* ignore */ } }
    }

    function show(clip, trans, gate) {
      tbarCancel();
      if (!clip || !clip.url) return false;
      if (shown && !shown.dead && shown.clip.id === clip.id && shown.clip.url === clip.url) return true;   // cùng clip đang hiện: không dựng lại, không phát lại từ đầu
      if (pending && pending.clip.id === clip.id && pending.clip.url === clip.url) return true;           // đang chờ đúng clip này
      if (pending) { dispose(pending); pending = null; }                                                  // bấm dồn: bỏ cái đang chờ, chỉ giữ cái mới nhất
      const layer = build(clip), my = ++seq; pending = layer;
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
      layer.el.src = clip.url;
      if (layer.el.tagName === 'VIDEO') { try { const p = layer.el.play(); if (p && p.catch) p.catch(() => { /* chưa phát được: autoplay vẫn thử lại khi sẵn sàng */ }); } catch (e) { /* ignore */ } }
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

    return {
      apply(cmd) {
        if (!cmd || typeof cmd !== 'object') return;
        if (role === 'preview') {
          if (cmd.type === 'preview') show(cmd.clip);
          else if (cmd.type === 'sync') { if (cmd.previewClip) show(cmd.previewClip); else clear(); }
          return;
        }
        switch (cmd.type) {
          case 'take': show(cmd.clip, cmd.trans); break;
          case 'cut': show(cmd.clip, null); break;
          case 'toK': toKarao(cmd.trans); break;
          case 'tbar': tbar(cmd); break;
          case 'sync': if (cmd.state && cmd.state.onAir === 'CLIP' && cmd.clip) show(cmd.clip, null); else clear(); break;   // cửa sổ vừa mở: dựng ngay, không hiệu ứng
          default: break;   // 'preview' không hiện trên Program; 'ftb' làm ở 13.5
        }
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
        if (role !== 'program' || !clip || !clip.url) return null;
        const gate = { open: false, release() { gate.open = true; } };
        if (shown && !shown.dead && shown.clip.id === clip.id && shown.clip.url === clip.url) { gate.open = true; return gate; }
        show(clip, null, gate);
        return gate;
      },
      current() { return shown && !shown.dead ? shown.clip.id : null; },
      count() { return box.querySelectorAll('.mx-layer').length; },
      transitioning() { return !!anim || !!tb; },
      tbarActive() { return !!tb; },
      setMuted(on) { extMuted = !!on; allLayers().forEach(applyAudio); },
      destroy() { clear(); clearInterval(gainT); gainT = null; },
      role
    };
  }

  window.createMixer = createMixer;
})();

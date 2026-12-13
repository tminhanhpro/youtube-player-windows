'use strict';
/**
 * U11.1 — Lớp phủ LED FX (cửa sổ vẽ). Chỉ VẼ theo gói 'fxov' của main (main/fxov.js giữ trạng thái); không gửi gì lên main, không đụng nhạc/Bàn LED/SMIX.
 *
 *   const ov = createFxOverlay(host, { fx: window.ytpFx, fpsCap })   // host = <div> phủ kín khung; fpsCap: Output 30, khung nhỏ ở bảng điều khiển 15 (R5)
 *   ov.apply(state)            state = { on:false } | { on:true, fx, density, speed, color, n }
 *   ov.setScreenHidden(bool)   Blackout / Màn chờ / Test che lớp phủ: ẩn VÀ tạm dừng vẽ (không tốn máy); bỏ che thì chạy tiếp
 *   ov.info()                  -> { on, fx, shown, running, fps }
 *
 * U11.11b — «Của tôi»: state có thêm `mine:{ url, type:'image'|'video', blend:''|'screen'|'lighten' }` -> dựng <img> (PNG/GIF/WebP, nền trong suốt) hoặc <video muted loop> (MP4/WebM) thay cho canvas hạt.
 *   Video có `blend` (Bỏ nền đen): `mix-blend-mode` đặt trên HOST (host có z-index nên là một ngăn xếp riêng; đặt trên phần tử con thì chỉ hoà với bên trong host, không hoà với clip bên dưới).
 *   Phủ kín khung, cắt phần thừa (object-fit: cover — như clip trên cửa sổ LED thật; tv.html còn ép cover cho mọi video trong #vbox).
 *   Tốc độ -> playbackRate của video; mật độ/màu không có nghĩa với ảnh/video. Che màn (Blackout/Màn chờ/Test) thì video tạm dừng, bỏ che thì chạy tiếp.
 * Tầng: host nằm SAU hộp clip/SMIX/Phát lại và TRƯỚC #ftb trong DOM, cùng z-index 3 -> trên clip/template/SMIX, dưới FTB/Stinger/hiệu ứng cổ vũ.
 * U11.12 — nền «Visual LED» (đục, ytpFx.visualList): canvas gắn cờ data-visual -> host đặt mix-blend-mode:screen (như «Bỏ nền đen»), gỡ hiệu ứng thì trả lại.
 * Không có hiệu ứng -> host `hidden` (không thêm phần tử hiện ra nào: KARAOKE giữ y như cũ — R15).
 */
(function (root) {
  const MINE_BLEND = { screen: 'screen', lighten: 'lighten' };
  const mineKey = m => (m && typeof m === 'object' ? [m.url, m.type, m.blend || ''].join('|') : '');
  /** U11.11b: gắn ảnh/video của người dùng vào host; trả cùng dạng tay cầm với ytpFx.mount (canvas = phần tử vừa gắn, setOpts, setDensity, pause, resume, info, destroy). */
  function mountMine(host, m, opts) {
    const doc = host.ownerDocument || document, video = m.type === 'video', el = doc.createElement(video ? 'video' : 'img');
    el.className = 'fxmine'; el.dataset.fx = 'mine';
    el.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;display:block;pointer-events:none;background:transparent';
    let running = true, speed = 1;
    const play = () => { if (!video) return; try { const p = el.play(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* bỏ qua */ } };
    if (video) { el.muted = true; el.loop = true; el.autoplay = true; el.playsInline = true; el.setAttribute('muted', ''); el.preload = 'auto'; }
    else el.alt = '';
    el.src = m.url;
    host.appendChild(el);
    host.style.mixBlendMode = video && MINE_BLEND[m.blend] ? MINE_BLEND[m.blend] : '';
    const setSpeed = s => { speed = Math.min(3, Math.max(0.2, Number(s) || 1)); if (video) { try { el.playbackRate = speed; } catch (e) { /* bỏ qua */ } } };
    setSpeed(opts && opts.speed); play();
    return {
      canvas: el,
      info: () => ({ running, fps: 0, speed, paused: video ? el.paused : false }),
      setOpts(n) { setSpeed(n && n.speed); },
      setDensity() { /* ảnh/video không có mật độ */ },
      pause() { running = false; if (video) { try { el.pause(); } catch (e) { /* bỏ qua */ } } },
      resume() { running = true; play(); },
      destroy() { running = false; if (video) { try { el.pause(); } catch (e) { /* bỏ qua */ } el.removeAttribute('src'); try { el.load(); } catch (e) { /* bỏ qua */ } } host.style.mixBlendMode = ''; el.remove(); }
    };
  }

  function createFxOverlay(host, o) {
    o = o || {};
    const fx = o.fx || root.ytpFx, cap = o.fpsCap;
    if (!host) throw new Error('createFxOverlay: thiếu host');
    host.style.position = 'absolute'; host.style.inset = '0'; host.style.overflow = 'hidden'; host.style.pointerEvents = 'none';
    if (!host.style.zIndex) host.style.zIndex = '3';
    host.hidden = true;
    let h = null, cur = { on: false }, screenHidden = false, curKey = '', vis = false;   // vis: đang hoà «screen» cho nền Visual LED
    const kill = () => { if (h) { try { h.destroy(); } catch (e) { /* bỏ qua */ } h = null; } if (vis) { host.style.mixBlendMode = ''; vis = false; } };
    const sync = () => {
      const show = !!h && !screenHidden;
      host.hidden = !show;
      if (h) { if (show) h.resume(); else h.pause(); }
    };
    return {
      apply(st) {
        st = st && typeof st === 'object' ? st : { on: false };
        if (st.on !== true || typeof st.fx !== 'string') { kill(); cur = { on: false }; sync(); return; }
        const opts = { color: st.color, speed: st.speed };
        const key = mineKey(st.mine);
        if (!h || cur.fx !== st.fx || curKey !== key) {
          kill();
          try { h = st.mine ? mountMine(host, st.mine, opts) : (fx && fx.mount ? fx.mount(host, st.fx, opts, { overlay: true, density: st.density, fpsCap: cap }) : null); } catch (e) { h = null; }
          if (h && h.canvas) h.canvas.classList.add('fxov');
          if (h && !st.mine && h.canvas && h.canvas.dataset && h.canvas.dataset.visual) { host.style.mixBlendMode = 'screen'; vis = true; }   // U11.12: nền «Visual LED» đục -> hoà «screen» trên HOST (chỗ đen trong suốt, hình bên dưới vẫn thấy)
          curKey = h ? key : '';
        } else { h.setOpts(opts); h.setDensity(st.density); }
        cur = h ? { ...st } : { on: false };
        sync();
      },
      setScreenHidden(v) { screenHidden = v === true; sync(); },
      info() { const i = h ? h.info() : null; return { on: !!h, fx: h ? cur.fx : '', shown: !host.hidden, running: !!(i && i.running), fps: i ? i.fps : 0 }; }
    };
  }
  root.createFxOverlay = createFxOverlay;
  if (typeof module !== 'undefined' && module.exports) module.exports = { createFxOverlay };
})(typeof window !== 'undefined' ? window : globalThis);

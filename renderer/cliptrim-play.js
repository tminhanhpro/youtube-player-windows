'use strict';
/**
 * U10.3b — BỘ PHÁT THEO ĐIỂM VÀO/RA (TRIM) của clip video, DÙNG CHUNG cho Preview, Program (cửa sổ Output) và các lớp SMIX
 * (cùng gọi window.sledClipTrim, qua renderer/mixer.js — không bộ phát nào tự viết lại). Nhận bản kết xuất `trim` { in?, out? } (giây)
 * do main sinh (main/cliptrim.js `render`); thiếu/hỏng = phát cả clip như cũ (R2, R4).
 *
 *   sledClipTrim.attach(el, trim, { loop, setTimer?, clearTimer? }) -> ctl   gắn vào <video>; ctl cũng được cất ở el.__sledTrim
 *   sledClipTrim.sync(el, trim, loop)  clip đang chạy đổi trim/lặp: gắn mới, cập nhật tại chỗ, hoặc để trống (không còn cắt)
 *   sledClipTrim.of(el)                ctl của phần tử (hoặc null)
 *   sledClipTrim.same(a, b)            hai bản trim giống nhau?
 *
 *   ctl.update(trim)    đổi điểm vào/ra tại chỗ (đang nằm ngoài khoảng mới thì nhảy về điểm vào)
 *   ctl.setLoop(bool)   cờ lặp MONG MUỐN (khi có cắt, bộ phát tự lặp về điểm vào; `el.loop` luôn false)
 *   ctl.active()        có cắt thật (điểm vào > 0 hoặc có điểm ra)
 *   ctl.start()         giây đầu vòng phát (điểm vào) · ctl.length() số giây một vòng (null nếu chưa biết) · ctl.end() giây cuối vòng
 *   ctl.restart()       về điểm vào + xoá cờ «đã hết» (nơi gọi tự play) · ctl.isEnded() đã chạy hết khoảng cắt (clip KHÔNG lặp)
 *   ctl.swallowEnded()  true khi sự kiện `ended` là do bộ phát tự xử lý (đang lặp) — mixer bỏ qua, KHÔNG báo Tự chạy «đã hết»
 *   ctl.tick()          một nhịp kiểm tra (hẹn giờ gọi mỗi 40 ms khi đang phát; test gọi tay)
 *   ctl.detach()
 *
 * Tới điểm ra: clip LẶP → về điểm vào và chạy tiếp; clip KHÔNG lặp → tạm dừng ở điểm ra, `dataset.trimEnded='1'` và bắn sự kiện `ended`
 * (Tự chạy dùng đúng sự kiện này nên «chạy hết» tính theo điểm ra). Không có điểm ra: hết clip thật thì lặp về điểm vào / báo `ended`.
 * `step`, `normTrim` là bản sao y hệt main/cliptrim.js (test clip-trim-play-test.js so khớp hai bản).
 */
(function (root) {
  const MIN_LEN = 0.1, MAX_SEC = 36000, TICK_MS = 40;
  const obj = o => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
  const num = v => (typeof v === 'string' && v.trim() === '' ? NaN : (typeof v === 'number' || typeof v === 'string' ? Number(v) : NaN));
  const r3 = n => Math.round(n * 1000) / 1000;
  const dur = d => (typeof d === 'number' && Number.isFinite(d) && d > 0 ? d : 0);

  function normTrim(raw, duration) {
    const o = obj(raw), D = dur(duration);
    let tin = num(o.in), tout = num(o.out);
    tin = Number.isFinite(tin) ? Math.min(MAX_SEC, Math.max(0, tin)) : 0;
    tout = Number.isFinite(tout) && tout > 0 ? Math.min(MAX_SEC, tout) : 0;
    if (D) {
      if (tin > D - MIN_LEN) tin = Math.max(0, D - MIN_LEN);
      if (tout >= D) tout = 0;
    }
    if (tout > 0 && tout < tin + MIN_LEN) tout = tin + MIN_LEN;
    if (D && tout >= D) tout = 0;
    return { in: r3(tin), out: r3(tout) };
  }
  function step(t, trim, duration) {
    const D = dur(duration), tr = normTrim(trim, D);
    const cur = Number.isFinite(t) ? t : 0;
    return tr.out > 0 && cur >= tr.out - 0.02 ? 'wrap' : 'play';
  }
  const same = (a, b) => { const x = normTrim(a), y = normTrim(b); return x.in === y.in && x.out === y.out; };

  function attach(el, trim, opts) {
    if (!el || typeof el.addEventListener !== 'function') return null;
    const o = obj(opts);
    const setT = typeof o.setTimer === 'function' ? o.setTimer : (f, ms) => setInterval(f, ms);
    const clrT = typeof o.clearTimer === 'function' ? o.clearTimer : h => clearInterval(h);
    let tr = normTrim(trim), wantLoop = o.loop !== false, ended = false, synth = false, timer = null, seeded = false, dead = false;
    const D = () => dur(el.duration);
    const cur = () => (Number.isFinite(el.currentTime) ? el.currentTime : 0);
    const nt = () => normTrim(tr, D());
    const active = () => tr.in > 0 || tr.out > 0;
    const setEnded = v => { ended = v; if (el.dataset) { if (v) el.dataset.trimEnded = '1'; else delete el.dataset.trimEnded; } };
    const seek = t => { try { el.currentTime = t; } catch (e) { /* chưa sẵn sàng: loadedmetadata sẽ đặt lại */ } };
    const play = () => { try { const r = el.play(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* ignore */ } };

    function applyLoopFlag() { try { el.loop = active() ? false : wantLoop; } catch (e) { /* ignore */ } }
    function wrapNow() {   // tới điểm ra (hoặc hết clip thật khi chỉ có điểm vào)
      const t = nt();
      if (wantLoop) { setEnded(false); seek(t.in); if (el.paused || el.ended) play(); return; }
      if (ended) return;
      try { el.pause(); } catch (e) { /* ignore */ }
      if (t.out > 0) seek(t.out);
      setEnded(true);
      synth = true; try { el.dispatchEvent(new Event('ended')); } finally { synth = false; }
      sched();   // đã hết: dừng hẹn giờ (chạy lại thì `play` hẹn lại)
    }
    function tick() {
      if (dead || !active() || ended) return;
      if (el.paused || el.seeking) return;
      const t = nt();
      if (step(cur(), t, D()) === 'wrap') wrapNow();
    }
    function sched() {
      const need = !dead && active() && !ended;
      if (need && timer === null) timer = setT(tick, TICK_MS);
      else if (!need && timer !== null) { clrT(timer); timer = null; }
    }
    function seedStart() {   // lần đầu biết thời lượng: nhảy tới điểm vào (nếu đang ở trước nó)
      if (seeded || !active()) return;
      if (el.readyState < 1) return;
      seeded = true;
      const t = nt();
      if (cur() < t.in - 0.01) seek(t.in);
    }

    const on = {
      loadedmetadata: () => { applyLoopFlag(); seedStart(); sched(); },
      play: () => { if (!active()) return; const t = nt(); if (ended || (t.out > 0 && cur() >= t.out - 0.02)) { setEnded(false); seek(t.in); } sched(); },
      pause: () => sched(),
      seeked: () => { if (ended) { const t = nt(); if (!(t.out > 0 && cur() >= t.out - 0.02)) setEnded(false); } sched(); },
      ended: () => {   // `ended` THẬT của trình duyệt (hết clip): chỉ gặp khi không có điểm ra (hoặc điểm ra sát cuối)
        if (synth || !active()) return;
        if (wantLoop) { setEnded(false); seek(nt().in); play(); } else setEnded(true);
        sched();
      }
    };
    Object.keys(on).forEach(k => el.addEventListener(k, on[k]));

    const ctl = {
      update(next) {
        tr = normTrim(next); applyLoopFlag();
        if (!active()) { setEnded(false); sched(); return; }
        const t = nt(), c = cur();
        if (c < t.in - 0.01 || (t.out > 0 && c >= t.out - 0.02)) { setEnded(false); seek(t.in); }
        else if (ended) setEnded(false);
        seeded = false; seedStart(); sched();
      },
      setLoop(v) { wantLoop = v !== false; applyLoopFlag(); },
      active, tick,
      start() { return nt().in; },
      end() { const t = nt(), d = D(); return t.out > 0 ? t.out : d; },
      length() { const s = nt().in, e = ctl.end(); return e > s ? r3(e - s) : null; },
      restart() { setEnded(false); seek(nt().in); sched(); },
      isEnded() { return ended; },
      swallowEnded() { return active() && wantLoop && !synth; },
      detach() { dead = true; if (timer !== null) { clrT(timer); timer = null; } Object.keys(on).forEach(k => { try { el.removeEventListener(k, on[k]); } catch (e) { /* ignore */ } }); if (el.__sledTrim === ctl) delete el.__sledTrim; }
    };
    el.__sledTrim = ctl;
    applyLoopFlag(); seedStart(); sched();
    return ctl;
  }

  const of = el => (el && el.__sledTrim) || null;
  function sync(el, trim, loop) {
    const c = of(el), has = normTrim(trim); const cut = has.in > 0 || has.out > 0;
    if (c) { c.setLoop(loop); c.update(trim); return c; }
    return cut ? attach(el, trim, { loop }) : null;
  }

  const api = { MIN_LEN, MAX_SEC, TICK_MS, normTrim, step, same, attach, sync, of };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.sledClipTrim = api;
})(typeof window !== 'undefined' ? window : globalThis);

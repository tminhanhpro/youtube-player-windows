'use strict';
/**
 * Keo dán Bàn LED cho một cửa sổ hiển thị (GĐ13.4): nối hộp clip `#mixbox` với lệnh `mixer` (từ main) và theo dõi lệnh `player`
 * để âm lượng clip đi theo âm lượng/gain của nhạc (MC hạ nhạc thì clip cũng hạ — quyết định kiến trúc 4).
 *
 *   const led = createLedOut({ mixbox, ftb, player, role: 'program', muted, onEnded(clip) })   // onEnded (21A.2): clip video đang lên sóng chạy hết
 *   bridge.on('mixer', c => led.onMixer(c));
 *   bridge.on('player', c => player.command(led.onPlayer(c)));   // onPlayer trả về lệnh đã chỉnh cho trình phát (đang FTB thì gain về 0)
 *   led.mixer()  -> bộ vẽ clip (createMixer)
 *
 * FTB (13.5): lớp #ftb (đen) mờ→đặc trong `ms`, tiếng nhạc + clip tắt dần CÙNG LÚC bằng chính lệnh `gain` của trình phát
 * (đường ramp có sẵn). Trong lúc FTB bật, mọi lệnh load/gain từ controller bị nhân 0 để nhạc không bật lại giữa chừng; tắt FTB thì trả
 * đúng hệ số controller đang muốn. Chỉ đụng phía cửa sổ hiển thị, không gọi controller (R11).

 * Stinger (13.14): lệnh `take` kiểu stinger { slot, cutMs, url } -> phát video stinger (`o.stinger`, <video> phủ trên hộp clip + FTB, dưới hiệu ứng), clip mới được TẢI SẴN
 * ở lớp chờ (ẩn) rồi đổi hình đúng lúc video chạy tới `cutMs` (kiểm bằng requestVideoFrameCallback, không có thì theo timeupdate), hết video thì ẩn. Stinger chạy KHÔNG tiếng.
 * Không có phần tử stinger (khung Program thu nhỏ ở dashboard): chỉ đổi hình sau `cutMs` ms để thấy cùng nhịp. Lệnh take/cut/toK/tbar/sync tới giữa chừng huỷ stinger đang chạy (không đổi hình thừa).
 *
 * Chế độ màn hình BLACK/STANDBY/TEST (lệnh player `screen`; TEST = test pattern GĐ17.5) phủ lên mọi thứ như trước: hộp clip tạm ẩn (clip vẫn chạy bên dưới), về LIVE thì hiện lại.
 * Không gọi controller, không sửa trình phát (R11).
 */
(function () {
  function createLedOut(o) {
    const mixbox = o.mixbox;
    const mx = window.createMixer(mixbox, { role: o.role === 'preview' ? 'preview' : 'program', muted: !!o.muted, onEnded: typeof o.onEnded === 'function' ? o.onEnded : undefined, onCam: typeof o.onCam === 'function' ? o.onCam : undefined });
    let vol = 100, gain = 1;          // âm lượng chính (0..100) và hệ số mềm (0..1) theo lệnh player gần nhất (của controller)
    let ftbMul = 1, ftbAnim = null;   // 0 khi FTB đang bật
    const level = () => Math.round(vol * gain * ftbMul);
    const extras = [];   // GĐ18.4: bộ vẽ phụ (các lớp SMIX) đi theo cùng âm lượng / loa ra / tắt tiếng với hộp clip
    const push = ms => { mx.setGain(level(), ms); extras.forEach(e => { try { e.setGain(level(), ms); } catch (x) { /* ignore */ } }); };

    /** Đưa #ftb tới đặc (on) hoặc trong suốt (off) trong ms; thời gian tỉ lệ với đoạn còn lại nên đảo chiều giữa chừng vẫn êm. */
    function ftbVisual(on, ms) {
      const el = o.ftb; if (!el) return;
      const from = parseFloat(getComputedStyle(el).opacity) || 0, to = on ? 1 : 0;
      if (ftbAnim) { try { ftbAnim.cancel(); } catch (e) { /* ignore */ } ftbAnim = null; }
      const dur = ms * Math.abs(to - from);
      if (!(dur > 0) || !el.animate) { el.style.opacity = String(to); return; }
      el.style.opacity = String(from);
      const a = ftbAnim = el.animate([{ opacity: from }, { opacity: to }], { duration: dur, easing: 'linear', fill: 'forwards' });
      a.onfinish = () => { if (ftbAnim === a) { el.style.opacity = String(to); try { a.cancel(); } catch (e) { /* ignore */ } ftbAnim = null; } };
    }
    function ftbSet(on, ms) {
      on = !!on; ms = Math.max(0, Number(ms) || 0);
      ftbMul = on ? 0 : 1;
      ftbVisual(on, ms);
      push(ms);
      if (o.player) o.player.command({ type: 'gain', target: gain * ftbMul, ms });
    }

    // ---- Stinger (13.14) ----
    const st = o.stinger || null;
    let sj = null;   // stinger đang chạy: { gate, t, done, timer, ended }
    let scrHide = false;
    const stShow = on => { if (st) { st.hidden = !on; st.style.visibility = on && !scrHide ? 'visible' : 'hidden'; } };
    function stinger(clip, t) {
      stingerStop();
      const gate = mx.prepare(clip);
      if (!gate) return;
      const job = sj = { gate, done: false, timer: 0 };
      const cut = () => {
        if (job.done) return; job.done = true; clearTimeout(job.timer); try { gate.release(); } catch (e) { /* ignore */ }
        if (sj === job) job.timer = setTimeout(() => end(), 15000);   // đã đổi hình: stinger phải tự ẩn trong 15 giây dù video treo
      };
      const end = () => { clearTimeout(job.timer); cut(); if (sj === job) { sj = null; if (st) { try { st.pause(); } catch (e) { /* ignore */ } st.removeAttribute('src'); try { st.load(); } catch (e) { /* ignore */ } stShow(false); } } };
      job.cut = cut; job.end = end;
      const cutMs = Math.max(0, Number(t.cutMs) || 0);
      if (!st) { job.timer = setTimeout(end, cutMs); return; }   // khung thu nhỏ: không có video, chỉ giữ nhịp
      const onTime = () => { if (!job.done && st.currentTime * 1000 >= cutMs) cut(); };
      const tick = () => { onTime(); if (!job.done && sj === job && st.requestVideoFrameCallback) st.requestVideoFrameCallback(tick); };
      st.onended = () => { if (sj === job) end(); };
      st.onerror = () => { if (sj === job) end(); };   // file hỏng: đổi hình ngay, không treo màn
      st.ontimeupdate = () => { if (sj === job) onTime(); };
      st.onloadeddata = () => { if (sj !== job) return; stShow(true); if (st.requestVideoFrameCallback) st.requestVideoFrameCallback(tick); };
      job.timer = setTimeout(() => { if (sj === job && !job.done) { cut(); } }, cutMs + 4000);   // dây an toàn: video treo thì vẫn đổi hình, không kẹt
      st.muted = true; st.playsInline = true; st.preload = 'auto'; st.loop = false;
      st.src = t.url; try { const pr = st.play(); if (pr && pr.catch) pr.catch(() => { /* autoplay thử lại khi sẵn sàng */ }); } catch (e) { /* ignore */ }
      if (cutMs === 0) cut();
    }
    /** Huỷ stinger đang chạy (lệnh khác tới giữa chừng): dọn video, KHÔNG release (lớp chờ sẽ do lệnh mới xử lý). */
    function stingerStop() {
      const job = sj; if (!job) return; sj = null; job.done = true; clearTimeout(job.timer);
      if (st) { st.onended = st.onerror = st.ontimeupdate = st.onloadeddata = null; try { st.pause(); } catch (e) { /* ignore */ } st.removeAttribute('src'); try { st.load(); } catch (e) { /* ignore */ } stShow(false); }
    }

    return {
      stingerActive: () => !!sj,
      mixer: () => mx,
      level,
      ftbOn: () => ftbMul === 0,
      setMuted: on => { mx.setMuted(on); extras.forEach(e => { if (e.setMuted) e.setMuted(on); }); },
      silence: () => { mx.silence(); extras.forEach(e => { if (e.silence) e.silence(); }); },
      setHold: on => { mx.setHold(on); extras.forEach(e => { if (e.setHold) e.setHold(on); }); },
      setSink: id => { mx.setSink(id); extras.forEach(e => { if (e.setSink) e.setSink(id); }); },
      /** GĐ18.4: gắn bộ vẽ phụ ({ setGain, setMuted?, setSink? }); nhận ngay âm lượng hiện tại. */
      attach(e) { if (e && typeof e.setGain === 'function' && !extras.includes(e)) { extras.push(e); e.setGain(level(), 0); } },   // GĐ15.6: loa ra cho video của Bàn LED
      onMixer(cmd) {
        if (!cmd || typeof cmd !== 'object') return;
        if (cmd.type === 'ftb') { ftbSet(cmd.on, cmd.ms); return; }
        if (cmd.type === 'take' && cmd.trans && cmd.trans.type === 'stinger' && cmd.clip && cmd.trans.url && o.role !== 'preview') { stinger(cmd.clip, cmd.trans); return; }
        if (cmd.type !== 'preview') stingerStop();   // lệnh khác (take thường/cut/toK/tbar/sync) thắng stinger đang chạy
        if (cmd.type === 'sync' && cmd.state && (!!cmd.state.ftb) !== (ftbMul === 0)) ftbSet(cmd.state.ftb, 0);   // cửa sổ vừa mở: đúng trạng thái FTB ngay, không nhích
        if (cmd.type === 'take' && cmd.clip) mx.unsilence(cmd.clip.id);   // T2.1
        mx.apply(cmd);
      },
      /** Gọi cho MỌI lệnh `player` nhận được; trả về lệnh để đưa cho player.command (cùng lệnh, hoặc bản đã nhân FTB). */
      onPlayer(c) {
        if (!c || typeof c !== 'object') return c;
        switch (c.type) {
          case 'load': if (c.volume != null) vol = Number(c.volume) || 0; gain = c.gain == null ? 1 : Number(c.gain); push(); break;   // gain = hệ số ĐÍCH (kể cả khi bài vào bằng fade-in: trình phát tự nhích lên, FTB tắt xong phải trả đúng đích này)
          case 'volume': vol = Number(c.v) || 0; push(); break;
          case 'gain': gain = Math.min(1, Math.max(0, Number(c.target) || 0)); push(c.ms); break;
          case 'screen': mixbox.hidden = c.mode === 'BLACK' || c.mode === 'STANDBY' || c.mode === 'TEST'; scrHide = mixbox.hidden; if (st && !st.hidden) st.style.visibility = scrHide ? 'hidden' : 'visible'; break;
          default: break;
        }
        if (ftbMul === 0) {   // đang FTB: nhạc phải im, bất kể controller gửi hệ số nào
          if (c.type === 'load') return { ...c, gain: 0, fadeInMs: 0 };
          if (c.type === 'gain') return { ...c, target: 0 };
        }
        return c;
      },
      destroy() { stingerStop(); mx.destroy(); }
    };
  }
  window.createLedOut = createLedOut;
})();

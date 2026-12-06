'use strict';

const tvpick = require('./tvpick');
const send = (win, ch, data) => { try { if (win && !win.isDestroyed()) win.webContents.send(ch, data); } catch (e) { /* ignore */ } };

/**
 * Quản lý "màn hình lớn" (HDMI/máy chiếu):
 *  - Có thêm màn hình (chế độ Mở rộng) -> mở cửa sổ TV toàn màn hình chỉ chứa khung phát (không có giao diện 3 cột)
 *  - Rút HDMI -> đóng cửa sổ TV, khung nhỏ trên laptop tự phát tiếp (có tiếng)
 *  - Cửa sổ TV là "chủ": có tiếng + báo trạng thái về bộ não; khung nhỏ trên laptop chạy song song (tắt tiếng, tự đồng bộ)
 * Phụ thuộc được truyền vào để kiểm thử được mà không cần Electron.
 */
class TvManager {
  /** d: { screen, makeWindow(display), getDash(), ctl, getMode(), getPick?() -> bản ghi màn đã chọn tay | null, setPick?(rec|null) } (U2.4: getPick/setPick tuỳ chọn; thiếu = chỉ nhớ trong bộ nhớ) */
  constructor(d) {
    this.d = d;
    this.tv = null;
    this.tvReady = false;
    this.displayId = null;
    this.displayBounds = null;
    this.lastLoad = null;
    this.memPick = null;
    this.lastSig = '';
    this.armed = false;   // U2.6: phủ màn điều khiển chỉ có hiệu lực SAU KHI người dùng bật công tắc / bấm Bật Output trong phiên này (mở app lại không tự che giao diện)
  }

  // ---- U2.6: xuất toàn màn hình trên màn chính ----
  readFs() { try { return typeof this.d.getFullscreen === 'function' ? this.d.getFullscreen() === true : this.memFs === true; } catch (e) { return false; } }
  writeFs(on) { try { if (typeof this.d.setFullscreen === 'function') this.d.setFullscreen(on === true); else this.memFs = on === true; } catch (e) { /* ghi không được: vẫn dùng được trong phiên */ } }
  /** Công tắc đang bật VÀ đã "vũ trang" trong phiên này -> Output phủ màn điều khiển. */
  coverHost() { return this.readFs() && this.armed; }
  /** Bật/tắt công tắc «Toàn màn hình». Bật = vũ trang luôn (người dùng vừa đồng ý hộp thoại). Tắt = trả Output về màn ngoài (nếu có). */
  setFullscreen(on) {
    this.writeFs(on === true); this.armed = on === true;
    this.sync();
    return { ok: true, info: this.info() };
  }
  /** Esc / Tắt Output: huỷ vũ trang (công tắc vẫn nhớ nhưng lần mở sau chỉ phủ khi người dùng bấm Bật Output). */
  disarm() { this.armed = false; }

  // ---- U2.4: chọn màn hình Output ----
  readPick() { try { return tvpick.normPick(typeof this.d.getPick === 'function' ? this.d.getPick() : this.memPick); } catch (e) { return null; } }
  writePick(rec) { try { if (typeof this.d.setPick === 'function') this.d.setPick(rec); else this.memPick = rec; } catch (e) { /* ghi không được: bỏ qua, vẫn dùng được trong phiên */ } }
  hostId() {
    const dash = this.d.getDash();
    if (!dash || dash.isDestroyed()) return null;
    const host = this.d.screen.getDisplayMatching(dash.getBounds());
    return host ? host.id : null;
  }
  /** Màn hình Output đang áp dụng (đặt tay nếu còn, không thì màn ngoài đầu tiên) + lý do. Nhận lại màn đã chọn khi đổi cổng (id đổi nhưng đúng vị trí/cỡ cũ). */
  resolveTarget() {
    const dash = this.d.getDash();
    if (!dash || dash.isDestroyed()) return { target: null, via: null, lost: false, pick: this.readPick() };
    const r = tvpick.resolve({ displays: this.d.screen.getAllDisplays(), hostId: this.hostId(), pick: this.readPick(), fullscreen: this.coverHost() });
    const old = this.readPick();
    if (r.pick && old && JSON.stringify(r.pick) !== JSON.stringify(old)) this.writePick(r.pick);   // id/vị trí mới của đúng màn đã chọn
    return r;
  }
  /** Màn hình xuất ra (theo lựa chọn). Tên cũ `external` giữ để main.js (Scale/cảnh báo cắt) tự theo lựa chọn mới. */
  external() { return this.resolveTarget().target; }

  /** Thông tin cho giao diện: danh sách màn hình, màn đang xuất, trạng thái. */
  info() {
    const dash = this.d.getDash(), scr = this.d.screen;
    const alive = !!dash && !dash.isDestroyed();
    const all = alive ? scr.getAllDisplays() : [];
    const r = this.resolveTarget(), pick = this.readPick();
    let primaryId = null; try { primaryId = scr.getPrimaryDisplay ? scr.getPrimaryDisplay().id : null; } catch (e) { /* bỏ qua */ }
    const rows = tvpick.list(all, this.hostId(), pick, primaryId);
    const target = r.target ? rows.find(x => x.id === r.target.id) || null : null;
    const mode = this.d.getMode() === 'OFF' ? 'OFF' : 'AUTO';
    const out = { mode, active: this.active(), windowOpen: !!this.tv, displays: rows, target, pickId: pick ? pick.id : null, lost: r.lost, via: r.via, fullscreen: this.readFs(), onHost: r.via === 'host' };
    out.chip = tvpick.chip(out);
    return out;
  }

  /** Đặt tay màn hình Output (id = số id Electron) hoặc null = Tự động. Chỉ nhận màn KHÔNG phải màn điều khiển. */
  setPick(id) {
    if (id === null || id === undefined || id === '') { this.writePick(null); this.sync(); return { ok: true, info: this.info() }; }
    const n = Number(id), dash = this.d.getDash();
    if (!Number.isFinite(n) || !dash || dash.isDestroyed()) return { ok: false, reason: 'BAD', info: this.info() };
    const d = this.d.screen.getAllDisplays().find(x => x && x.id === n);
    if (!d || n === this.hostId()) return { ok: false, reason: d ? 'HOST' : 'GONE', info: this.info() };
    const rec = tvpick.resolve({ displays: [d], hostId: null, pick: null }).target;   // chỉ để lấy bounds chuẩn hoá
    const b = rec && rec.bounds ? rec.bounds : {};
    this.writePick(tvpick.normPick({ id: n, x: b.x, y: b.y, w: b.width, h: b.height }));
    this.sync();
    return { ok: true, info: this.info() };
  }

  /** Bấm «Mở TV/LED»/«Bật Output»: dò lại màn hình; không có màn ngoài thì báo để main hiện hộp hướng dẫn. */
  open() {
    if (this.readFs()) this.armed = true;   // U2.6: bấm Bật Output khi công tắc «Toàn màn hình» đang bật = đồng ý phủ màn điều khiển
    this.sync();
    const t = this.external();
    return { ok: !!t, noScreen: !t, info: this.info() };
  }

  /** Gọi mỗi khi màn hình thay đổi / cửa sổ chính di chuyển / đổi cài đặt. */
  sync() {
    const want = this.d.getMode() === 'OFF' ? null : this.external();
    if (want && !this.tv) {
      const w = this.d.makeWindow(want);
      this.tv = w; this.displayId = want.id; this.displayBounds = JSON.stringify(want.bounds || null); this.tvReady = false;
      w.on('closed', () => { if (this.tv === w) { this.tv = null; this.tvReady = false; this.notifyDash(); } });
      this.place(w, want);
    } else if (want && this.tv && (this.displayId !== want.id || this.displayBounds !== JSON.stringify(want.bounds || null))) {
      this.tv.setBounds(want.bounds); this.displayId = want.id; this.displayBounds = JSON.stringify(want.bounds || null);   // đổi màn, hoặc đổi độ phân giải/vị trí của đúng màn đó
      this.place(this.tv, want);
    } else if (!want && this.tv) {
      const t = this.tv; this.tv = null; this.tvReady = false;
      try { t.destroy(); } catch (e) { /* ignore */ }
      send(this.d.getDash(), 'tv-state', { active: false });
    }
    this.pushOutput();
  }

  /** U2.6: báo main cửa sổ Output đang ở màn điều khiển hay màn ngoài (để main cho nhận phím Esc / lấy tiêu điểm). */
  place(w, display) {
    try { if (typeof this.d.afterPlace === 'function') this.d.afterPlace(w, !!display && display.id === this.hostId()); } catch (e) { /* bỏ qua */ }
  }

  active() { return !!this.tv && this.tvReady; }

  notifyDash() { send(this.d.getDash(), 'tv-state', { active: this.active() }); this.pushOutput(); try { if (typeof this.d.onActive === 'function') this.d.onActive(this.active()); } catch (e) { /* bỏ qua: không làm hỏng luồng phát */ } }   // UX.6: báo Output mở/tắt cho bộ chống ngủ máy

  pushOutput() {
    // U2.4: bảng Output trên thanh trên. Chỉ đẩy khi nội dung đổi (sync chạy cả khi chỉ kéo cửa sổ chính).
    let inf = null; try { inf = this.info(); } catch (e) { /* bỏ qua: không làm hỏng luồng phát */ }
    const sig = inf ? JSON.stringify(inf) : '';
    if (inf && sig !== this.lastSig) { this.lastSig = sig; send(this.d.getDash(), 'tv-output', inf); }
  }

  masterId() {
    if (this.active()) return this.tv.webContents.id;
    const dash = this.d.getDash();
    return dash && !dash.isDestroyed() ? dash.webContents.id : null;
  }

  /** Một cửa sổ phát vừa sẵn sàng. */
  onPlayerReady(senderId) {
    const ctl = this.d.ctl;
    if (this.tv && senderId === this.tv.webContents.id) {
      this.tvReady = true;
      // cho cửa sổ TV phát tiếp đúng bài/vị trí đang phát
      if (this.lastLoad && ctl.current) {
        send(this.tv, 'player', {
          ...this.lastLoad, startMs: ctl.pos, paused: ctl.state === 'PAUSED' || ctl.userPaused, volume: ctl.volume,
          gain: typeof ctl.currentGain === 'function' ? ctl.currentGain() : 1, fadeInMs: 0
        });
      }
    }
    this.notifyDash();
  }

  /** Báo cáo từ trình phát: chỉ nhận từ cửa sổ "chủ". Trả về true nếu được nhận. */
  onPlayerEvent(senderId, e) {
    if (senderId !== this.masterId()) return false;
    const ctl = this.d.ctl;
    ctl.playerEvent(e.kind, e.key, e.a, e.b);
    if (this.active() && e.kind === 'pos') send(this.d.getDash(), 'player', { type: 'sync', ms: e.a, paused: ctl.state === 'PAUSED' });
    return true;
  }

  /** Mọi lệnh phát từ bộ não đi qua đây để nhớ bài hiện tại. */
  onCtlPlayer(cmd) {
    if (cmd.type === 'load') this.lastLoad = cmd;
    else if (cmd.type === 'stop') this.lastLoad = null;
  }

  /** Gửi lệnh tới mọi cửa sổ phát (laptop + TV). */
  broadcastPlayer(cmd) {
    send(this.d.getDash(), 'player', cmd);
    if (this.tv) send(this.tv, 'player', cmd);
  }

  destroy() { if (this.tv) { try { this.tv.destroy(); } catch (e) { /* ignore */ } this.tv = null; } }
}

module.exports = { TvManager };

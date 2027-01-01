'use strict';
// GĐ15.6 — Chọn thiết bị âm thanh ra (Loa ra). Phần logic thuần (test được bằng node) + bộ áp dụng cho một cửa sổ.
// Quy ước: pref 'default' = Tự động (HDMI nếu cửa sổ này cho phép, không thì mặc định Windows); pref khác = deviceId chọn tay -> chọn tay THẮNG tự động.
// Không dùng createMediaElementSource (đồng hồ mức dùng captureStream) nên setSinkId vẫn đúng đường ra.
(function (root) {
  const HDMI_RE = /hdmi|display audio|nvidia high definition|amd high definition|intel.*display/i;
  const isReal = d => d && d.kind === 'audiooutput' && typeof d.deviceId === 'string' && d.deviceId !== '' && d.deviceId !== 'default' && d.deviceId !== 'communications';

  /** Danh sách thiết bị ra thật [{ id, label }] (bỏ 'default'/'communications'/id rỗng). Nhãn rỗng (chưa có quyền media) -> "Thiết bị âm thanh n". */
  function outputs(devices) {
    const out = []; const seen = new Set();
    for (const d of Array.isArray(devices) ? devices : []) {
      if (!isReal(d) || seen.has(d.deviceId)) continue;
      seen.add(d.deviceId);
      const label = typeof d.label === 'string' ? d.label.trim() : '';
      out.push({ id: d.deviceId, label: label || ('Thiết bị âm thanh ' + (out.length + 1)), named: !!label });
    }
    return out;
  }
  const hdmiOf = list => { const h = list.find(x => x.named && HDMI_RE.test(x.label)); return h ? h.id : null; };

  /**
   * Quyết định thiết bị cho một cửa sổ. Trả { id, mode:'manual'|'auto'|'default', missing }.
   *  - pref 'default' (hoặc lạ): auto -> HDMI nếu allowHdmi và tìm thấy, ngược lại 'default'.
   *  - pref là deviceId: còn trong danh sách -> dùng. Không còn (rút tai nghe) -> về tự động, missing=true.
   *    Chỉ kết luận "mất" khi danh sách có ít nhất 1 thiết bị thật (chưa có quyền media thì Chromium không liệt kê id -> không đoán bừa, cứ thử áp dụng).
   */
  function resolve(pref, devices, opts) {
    const list = outputs(devices), allowHdmi = !!(opts && opts.allowHdmi);
    const auto = () => { const h = allowHdmi ? hdmiOf(list) : null; return h ? { id: h, mode: 'auto' } : { id: 'default', mode: 'default' }; };
    if (typeof pref !== 'string' || pref === '' || pref === 'default' || pref === 'communications') return { ...auto(), missing: false };
    if (list.some(x => x.id === pref)) return { id: pref, mode: 'manual', missing: false };
    if (list.length > 0) return { ...auto(), missing: true };
    return { id: pref, mode: 'manual', missing: false };
  }

  /**
   * Bộ áp dụng cho MỘT cửa sổ: targets = [{ setSink(id) }] (player, sfx, led/mixer). apply(pref) -> liệt kê thiết bị -> resolve -> áp lên mọi target.
   * Cắm/rút thiết bị (devicechange) thì tự áp lại. `onMissing(id)` báo thiết bị chọn tay đã biến mất (main sẽ về 'default').
   * Một target lỗi không làm hỏng target khác. Trả kết quả resolve (hoặc null nếu không liệt kê được).
   */
  function createSinkApplier(targets, o) {
    o = o || {};
    const md = o.mediaDevices || (typeof navigator !== 'undefined' ? navigator.mediaDevices : null);
    let pref = 'default', applied = null, seq = 0, lost = null, reported = false;
    const hold = on => { for (const t of targets) { try { if (t && t.setHold) t.setHold(on); } catch (e) { /* target lỗi: bỏ qua */ } } };
    async function apply(p) {
      if (p !== undefined) pref = typeof p === 'string' ? p : 'default';
      const my = ++seq;
      let devices = [];
      try { devices = md && md.enumerateDevices ? await md.enumerateDevices() : []; } catch (e) { devices = []; }
      if (my !== seq) return applied;   // có lần gọi mới hơn: bỏ kết quả cũ
      const r = resolve(pref, devices, { allowHdmi: !!o.allowHdmi });
      applied = r;
      // T1: loa chọn tay biến mất -> im lặng + tạm dừng NGAY (không chuyển sang loa khác); main quyết định tiếp rồi mới release()
      if (o.holdOnMissing && r.missing) {
        lost = pref;
        if (!reported) { reported = true; hold(true); if (typeof o.onMissing === 'function') { try { o.onMissing(pref); } catch (e) { /* ignore */ } } }
        return r;
      }
      if (lost && outputs(devices).some(d => d.id === lost)) {
        const back = lost; lost = null; reported = false;
        if (typeof o.onBack === 'function') { try { o.onBack(back); } catch (e) { /* ignore */ } }
      }
      for (const t of targets) { try { const p2 = t && t.setSink ? t.setSink(r.id === 'default' ? '' : r.id) : null; if (p2 && p2.catch) p2.catch(() => {}); } catch (e) { /* target lỗi: bỏ qua */ } }
      if (r.missing && typeof o.onMissing === 'function') { try { o.onMissing(pref); } catch (e) { /* ignore */ } }
      if (typeof o.onApplied === 'function') { try { o.onApplied(r); } catch (e) { /* ignore */ } }
      return r;
    }
    if (md && typeof md.addEventListener === 'function') md.addEventListener('devicechange', () => { apply(); });
    return { apply, pref: () => pref, applied: () => applied, release: () => { reported = false; hold(false); } };
  }

  /**
   * Luật nghe trước (GĐ15.7): trả null nếu được bật, hoặc mã chặn:
   *  'NO_DEVICE' = chưa chọn tai nghe ('default'/rỗng: sẽ ra loa mặc định, dễ lọt ra sân khấu);
   *  'SAME_AS_PROGRAM' = trùng thiết bị loa ra (audioSink chọn tay, hoặc thiết bị mà loa ra đang thực sự dùng: programId).
   */
  function previewBlock(previewSink, audioSink, programId) {
    if (typeof previewSink !== 'string' || previewSink === '' || previewSink === 'default' || previewSink === 'communications') return 'NO_DEVICE';
    if (previewSink === audioSink) return 'SAME_AS_PROGRAM';
    if (typeof programId === 'string' && programId !== '' && programId !== 'default' && previewSink === programId) return 'SAME_AS_PROGRAM';
    return null;
  }

  /**
   * GĐ15.8 — Có cần xin quyền để thấy tên thiết bị không? Chromium giấu nhãn (và cả id) của thiết bị ra khi chưa có quyền media:
   * danh sách rỗng, hoặc có thiết bị nhưng nhãn trống -> true. Đủ nhãn -> false (không hiện nút thừa).
   */
  function needNames(devices) {
    const list = outputs(devices);
    return list.length === 0 || list.some(d => !d.named);
  }

  /**
   * GĐ15.8 — Xin quyền micro ĐÚNG MỘT LẦN chỉ để Chromium cho thấy tên thiết bị, rồi dừng track ngay (không giữ micro, không ghi âm).
   * Trả { ok:true } hoặc { ok:false, reason }: UNSUPPORTED (không có getUserMedia) · DENIED (bị từ chối) · NO_MIC (máy không có micro) · TIMEOUT · FAIL.
   * Dù thành công, quá hạn hay lỗi, mọi track nhận được đều bị stop().
   */
  async function revealNames(md, o) {
    const ms = o && o.timeoutMs > 0 ? o.timeoutMs : 8000;
    if (!md || typeof md.getUserMedia !== 'function') return { ok: false, reason: 'UNSUPPORTED' };
    const stopAll = st => { try { for (const t of (st && st.getTracks ? st.getTracks() : [])) { try { t.stop(); } catch (e) { /* ignore */ } } } catch (e) { /* ignore */ } };
    let timedOut = false, timer = null;
    const ask = Promise.resolve().then(() => md.getUserMedia({ audio: true })).then(st => { if (timedOut) { stopAll(st); return null; } return st; });
    const limit = new Promise(res => { timer = setTimeout(() => { timedOut = true; res('TIMEOUT'); }, ms); });
    try {
      const st = await Promise.race([ask, limit]);
      if (st === 'TIMEOUT') return { ok: false, reason: 'TIMEOUT' };
      stopAll(st);
      return { ok: true };
    } catch (e) {
      const n = e && e.name;
      if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError') return { ok: false, reason: 'DENIED' };
      if (n === 'NotFoundError' || n === 'OverconstrainedError' || n === 'DevicesNotFoundError') return { ok: false, reason: 'NO_MIC' };
      return { ok: false, reason: 'FAIL' };
    } finally { clearTimeout(timer); }
  }

  const api = { outputs, hdmiOf, resolve, createSinkApplier, previewBlock, needNames, revealNames, HDMI_RE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpSinks = api;
})(typeof window !== 'undefined' ? window : globalThis);

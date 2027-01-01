'use strict';
(function () {
  // K20: chữ cho 7 mã lỗi (thứ tự kiểm của spec) + các lỗi riêng của app. Kèm việc người dùng cần làm.
  const ERRORS = {
    not_found: 'Khoá không đúng: thiếu hoặc gõ sai ký tự. Hãy sao chép rồi dán cả chuỗi bắt đầu bằng SLED-.',
    bad_signature: 'Khoá không hợp lệ (chữ ký sai). Hãy xin lại khoá từ người bán.',
    machine_mismatch: 'Khoá này cấp cho máy khác. Gửi Mã máy ở trên cho người bán để nhận khoá đúng. Đổi tên máy tính cũng làm đổi Mã máy.',
    customer_mismatch: 'Khoá này thuộc khách hàng khác với khoá đã kích hoạt trên máy. Liên hệ người bán.',
    disabled: 'Khoá đã bị vô hiệu. Liên hệ người bán.',
    clock_back: 'Ngày giờ máy tính bị lùi quá 2 ngày. Chỉnh lại đúng ngày giờ rồi mở lại cửa sổ này.',
    expired: 'Khoá đã hết hạn. Nhập khoá mới để dùng tiếp bản Pro.',
    RELEASED: 'Khoá này đã chuyển sang máy khác, không dùng lại trên máy này được.',
    SAVE: 'Không lưu được khoá. Kiểm tra quyền ghi và ổ đĩa rồi thử lại.',
    NOPUB: 'Bản này chưa có khoá công khai nên chưa kích hoạt được.'
  };
  const errorText = reason => ERRORS[reason] || 'Không kích hoạt được. Thử lại.';
  const dmy = iso => String(iso || '').split('-').reverse().join('/');
  /** Tình trạng hiện tại từ licenseInfo -> { tone:'ok'|'warn'|'bad'|'', title, detail, active } */
  function view(info) {
    const i = info || {}, k = i.license || {}, t = i.trial || {};
    if (k.ok) {
      const title = 'Đã kích hoạt bản Pro · ' + (k.until ? 'hạn dùng đến ' + dmy(k.until) : 'vĩnh viễn');
      if (!k.warn) return { tone: 'ok', title, detail: '', active: true };
      return { tone: 'warn', title, detail: (k.daysLeft > 0 ? 'Còn ' + k.daysLeft + ' ngày là hết hạn.' : 'Hôm nay là ngày cuối.') + ' Nhập khoá mới để không bị gián đoạn.', active: true };
    }
    if (i.nopub) return { tone: '', title: 'Bản này chưa khoá tính năng nào', detail: '', active: false };
    const bad = k.reason && k.reason !== 'NONE' ? errorText(k.reason) : '';
    const trial = t.started && t.left > 0 && k.reason !== 'clock_back';
    const now = trial ? 'Dùng thử: còn ' + t.left + ' ngày' : t.started ? 'Đã hết hạn dùng thử · đang dùng Bản Free' : 'Chưa kích hoạt · đang dùng Bản Free';
    if (!bad) return { tone: trial ? 'warn' : 'bad', title: now, detail: '', active: false };
    const head = k.reason === 'expired' && k.until ? 'Khoá đã hết hạn ngày ' + dmy(k.until) : 'Khoá trên máy không dùng được';
    return { tone: 'bad', title: head + (trial ? ' · ' + now : ' · đang dùng Bản Free'), detail: bad, active: false };
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { ERRORS, errorText, view }; return; }

  const $ = id => document.getElementById(id), call = (m, a) => window.ytp.call(m, a || []);
  let regOn = false;
  const TONE = { ok: '#14532d', warn: '#5c4310', bad: '#4a1d22', '': '#18222a' };
  const moved = t => { $('licTransfer').value = t || ''; $('licTransfer').hidden = !t; };
  function draw(info) {
    const v = view(info), t = info.trial || {};
    $('licState').textContent = v.title; $('licState').style.background = TONE[v.tone];
    $('licDetail').textContent = v.detail; $('licDetail').hidden = !v.detail;
    const offer = !v.active && !t.started;
    $('licTrial').hidden = !offer || regOn; $('licTrialBox').hidden = $('licTrial').hidden;
    $('licRegBox').hidden = !offer || !regOn;
    $('licRelease').hidden = !v.active;
    moved(v.active ? '' : info.transfer);
  }
  async function refresh(trial) {
    const r = await call('licenseInfo');
    if (trial) r.trial = trial;
    regOn = !!(r.reg && r.reg.enabled); $('licRegNotice').textContent = regOn ? r.reg.notice : '';
    draw(r); $('licCode').textContent = r.code;
    if (r.contact) { $('licContact').textContent = 'Liên hệ mua key: ' + r.contact; $('licContact').hidden = false; }
  }
  $('licReg').onclick = async () => {
    $('licReg').disabled = true;
    const r = await call('licenseRegister', [{ name: $('licName').value, phone: $('licPhone').value }]);
    $('licReg').disabled = false;
    if (!r.ok) { $('licMsg').textContent = r.message || 'Không đăng ký được.'; return; }
    await refresh(r.trial || { started: true, left: 7 });
    if (r.pending) $('licMsg').textContent = 'Đã bắt đầu dùng thử. Thông tin sẽ được gửi khi có mạng.';
  };
  $('licTrial').onclick = async () => { const r = await call('licenseTrial'); await refresh(r && r.started ? r : undefined); };
  $('licRelease').onclick = async () => {
    if (!confirm('Huỷ kích hoạt trên máy này để chuyển sang máy khác?')) return;
    const r = await call('licenseRelease');
    if (!r.ok) { $('licMsg').textContent = r.message; return; }
    await refresh(); moved(r.transfer);
    $('licMsg').textContent = 'Gửi mã này cùng Mã máy mới cho người bán để nhận Key.';
  };
  refresh();
  $('licCopy').onclick = async () => { await call('licenseCopy'); $('licMsg').textContent = 'Đã sao chép Mã máy.'; };
  $('licActivate').onclick = async () => {
    const key = $('licKey').value.trim();
    if (!key) { $('licMsg').textContent = 'Dán khoá vào ô trước.'; return; }
    const r = await call('licenseActivate', [key]);
    if (r.ok) { $('licKey').value = ''; await refresh(); }
    $('licMsg').textContent = r.ok ? 'Đã kích hoạt.' : errorText(r.reason);
  };
  $('licExit').onclick = () => window.close();
})();

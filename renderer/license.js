'use strict';
(function () {
  const $ = id => document.getElementById(id), call = (m, a) => window.ytp.call(m, a || []);
  let regOn = false;
  const showTrial = t => {
    $('licTrial').hidden = t.started || regOn; $('licRegBox').hidden = t.started || !regOn;
    if (t.started) $('licState').textContent = t.left ? 'Dùng thử: còn ' + t.left + ' ngày' : 'Đã hết hạn dùng thử';
  };
  $('licReg').onclick = async () => {
    $('licReg').disabled = true;
    const r = await call('licenseRegister', [{ name: $('licName').value, phone: $('licPhone').value }]);
    $('licReg').disabled = false;
    if (!r.ok) { $('licMsg').textContent = r.message || 'Không đăng ký được.'; return; }
    showTrial(r.trial || { started: true, left: 7 });
    if (r.pending) $('licMsg').textContent = 'Đã bắt đầu dùng thử. Thông tin sẽ được gửi khi có mạng.';
  };
  $('licTrial').onclick = async () => showTrial(await call('licenseTrial'));
  const moved = t => { $('licTransfer').value = t; $('licTransfer').hidden = !t; };
  $('licRelease').onclick = async () => {
    if (!confirm('Huỷ kích hoạt trên máy này để chuyển sang máy khác?')) return;
    const r = await call('licenseRelease');
    if (!r.ok) { $('licMsg').textContent = r.message; return; }
    $('licState').textContent = 'Chưa kích hoạt'; $('licState').style.background = ''; $('licRelease').hidden = true; moved(r.transfer);
    $('licMsg').textContent = 'Gửi mã này cùng Mã máy mới cho người bán để nhận Key.';
  };
  const active = r => { $('licTrial').hidden = true; $('licRegBox').hidden = true; $('licRelease').hidden = false; moved(''); $('licState').textContent = 'Đã kích hoạt' + (r.until ? ' đến ' + r.until : ''); $('licState').style.background = '#14532d'; };
  call('licenseInfo').then(r => { regOn = !!(r.reg && r.reg.enabled); $('licRegNotice').textContent = regOn ? r.reg.notice : ''; if (r.license.ok) { active(r.license); $('licRegBox').hidden = true; } else { moved(r.transfer); showTrial(r.trial); } $('licCode').textContent = r.code; if (r.contact) { $('licContact').textContent = 'Liên hệ mua key: ' + r.contact; $('licContact').hidden = false; } });
  $('licCopy').onclick = async () => { await call('licenseCopy'); $('licMsg').textContent = 'Đã sao chép Mã máy.'; };
  $('licActivate').onclick = async () => { const r = await call('licenseActivate', [$('licKey').value]); if (r.ok) active(r); $('licMsg').textContent = r.ok ? 'Đã kích hoạt.' : r.message; };
  $('licExit').onclick = () => window.close();
})();

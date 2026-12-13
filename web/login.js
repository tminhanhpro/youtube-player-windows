/* U16.2 — trang nhập PIN trên điện thoại (mở địa chỉ không kèm token).
 * PIN chỉ gửi bằng POST /api/login (JSON), không bao giờ nằm trên địa chỉ, không lưu vào localStorage/log.
 * Đăng nhập đúng → máy chủ đặt cookie (như quét QR) → tải lại «/» để vào app. */
(function () {
  'use strict';
  var T = {
    vi: { sub: 'Điều khiển từ điện thoại', label: 'Nhập mã PIN 6 số', go: 'Vào', busy: 'Đang kiểm tra…',
      bad: 'PIN không đúng. Hãy xem PIN trên máy tính: Cài đặt → Điều khiển điện thoại.', short: 'PIN gồm đúng 6 chữ số.',
      locked: 'Nhập sai nhiều lần. Thử lại sau {n} giây.', nopins: 'Máy tính chưa bật đăng nhập bằng PIN. Hãy quét mã QR trên máy tính.',
      net: 'Không kết nối được tới máy tính. Kiểm tra Wi-Fi rồi thử lại.', err: 'Có lỗi, hãy thử lại.', qr: 'Hoặc quét mã QR hiện trên màn hình máy tính.' },
    en: { sub: 'Phone remote', label: 'Enter the 6-digit PIN', go: 'Enter',  busy: 'Checking…',
      bad: 'Wrong PIN. Look it up on the computer: Settings → Phone remote.', short: 'The PIN has exactly 6 digits.',
      locked: 'Too many wrong tries. Try again in {n} seconds.', nopins: 'PIN login is not available. Scan the QR code on the computer.',
      net: 'Cannot reach the computer. Check Wi-Fi and try again.', err: 'Something went wrong, try again.', qr: 'Or scan the QR code shown on the computer screen.' }
  };
  var lang = 'vi';
  try { lang = localStorage.getItem('k_lang') || (((navigator.language || 'en').slice(0, 2) === 'vi') ? 'vi' : 'en'); } catch (e) { lang = ((navigator.language || 'en').slice(0, 2) === 'vi') ? 'vi' : 'en'; }
  if (!T[lang]) lang = 'en';
  var L = T[lang];
  function $(id) { return document.getElementById(id); }
  var pin = $('lg-pin'), go = $('lg-go'), msg = $('lg-msg'), busy = false, lockTimer = 0, lockUntil = 0;
  document.documentElement.lang = lang;
  $('lg-sub').textContent = L.sub; $('lg-label').textContent = L.label; go.textContent = L.go; $('lg-qr').textContent = L.qr;

  function say(text) { msg.textContent = text || ''; msg.hidden = !text; }
  function valid() { return /^\d{6}$/.test(pin.value); }
  function refresh() { go.disabled = busy || !valid() || Date.now() < lockUntil; }
  function startLock(sec) {
    clearInterval(lockTimer); lockUntil = Date.now() + sec * 1000;
    function tick() {
      var left = Math.ceil((lockUntil - Date.now()) / 1000);
      if (left <= 0) { clearInterval(lockTimer); say(''); refresh(); return; }
      say(L.locked.replace('{n}', String(left))); refresh();
    }
    tick(); lockTimer = setInterval(tick, 500);
  }
  function submit() {
    if (busy || Date.now() < lockUntil) return;
    if (!valid()) { say(L.short); return; }
    busy = true; say(''); go.textContent = L.busy; refresh();
    var v = pin.value;
    fetch('/api/login', { method: 'POST', credentials: 'same-origin', cache: 'no-store',
      headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify({ pin: v }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { s: r.status, j: j }; }); })
      .then(function (r) {
        if (r.s === 200 && r.j && r.j.ok) { pin.value = ''; location.replace(location.pathname === '/admin' ? '/admin' : '/'); return; }
        pin.value = '';
        var code = r.j && r.j.error && r.j.error.code;
        if (r.s === 429) startLock(Math.max(1, Number(r.j && r.j.retryAfter) || 30));
        else if (code === 'BAD_PIN') say(L.bad);
        else if (code === 'INVALID_PIN') say(L.short);
        else if (code === 'NO_PINS') say(L.nopins);
        else say(L.err);
      })
      .catch(function () { pin.value = ''; say(L.net); })
      .then(function () { busy = false; go.textContent = L.go; refresh(); if (!pin.disabled) { try { pin.focus(); } catch (e) { /* bỏ qua */ } } });
  }
  pin.addEventListener('input', function () { pin.value = pin.value.replace(/\D/g, '').slice(0, 6); if (msg.textContent && Date.now() >= lockUntil) say(''); refresh(); });
  pin.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
  go.addEventListener('click', submit);
  refresh();
})();

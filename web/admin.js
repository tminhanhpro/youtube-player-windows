/* U16.5 — Admin trên điện thoại. Cần PIN Admin (nếu đang là Operator thì hỏi PIN Admin ngay trên trang).
 * Mọi chữ hiện ra đều đi qua textContent (không chèn HTML); số liệu lấy từ GET /api/admin/state; PIN chỉ gửi bằng POST /api/login, không lưu.
 * Phạm vi: ẩn/hiện layer · số X/Y/Rộng/Cao của Mapping layer · số X/Y/Rộng/Cao của vùng trong Map LED đang dùng · chọn nhóm (bộ Map LED). */
(function () {
  'use strict';
  var T = {
    vi: { title: 'Admin', back: '← Quay lại', refresh: 'Làm mới',
      gate: 'Trang này cần PIN Admin (khác PIN Operator). Xem PIN trên máy tính: Cài đặt → Điều khiển điện thoại.', pinl: 'PIN Admin (6 số)', go: 'Mở khoá', busy: 'Đang kiểm tra…',
      notAdmin: 'Đây là PIN Operator, không phải PIN Admin.', badPin: 'PIN không đúng.', short: 'PIN gồm đúng 6 chữ số.', locked: 'Nhập sai nhiều lần. Thử lại sau {n} giây.', net: 'Không kết nối được tới máy tính.', err: 'Có lỗi, hãy thử lại.',
      live: 'ĐANG DIỄN: không sửa được Map/Mapping. Ẩn/hiện layer vẫn dùng được.',
      hGroup: 'Nhóm (bộ Map LED)', groupL: 'Đang dùng', groupNone: 'Canvas trong Cài đặt (không dùng Map)',
      hLayers: 'Layer', layersHint: 'Số tính bằng điểm ảnh của canvas LED. Layer chưa có Mapping bắt đầu từ toàn khung.', noLayers: 'Chưa có layer nào.',
      hZones: 'Vùng trong Map LED', zonesNone: 'Chưa chọn bộ Map LED nên chưa sửa được vùng. Hãy chọn nhóm ở trên.', zonesHint: 'Vùng phải nằm trọn trong canvas, không nhỏ hơn mức tối thiểu.', noZones: 'Bộ Map này chưa có vùng nào.',
      hide: 'Ẩn', show: 'Hiện', hidden: 'đang ẩn', locked2: 'đã khoá', fullFrame: 'toàn khung', apply: 'Áp dụng',
      x: 'X', y: 'Y', w: 'Rộng', h: 'Cao',
      saved: 'Đã áp dụng.', okGroup: 'Đã đổi nhóm.',
      e_LICENSE: 'Tính năng Pro: nhập Key trên máy tính.', e_SHOW_LOCK: 'Đang diễn: không sửa được Map/Mapping.', e_LOCKED: 'Layer đang khoá trên máy tính.', e_INVALID: 'Số không hợp lệ (ngoài canvas, quá nhỏ hoặc không phải số).', e_NOTFOUND: 'Không tìm thấy (đã bị xoá trên máy tính?). Đã làm mới.',
      e_NOMAP: 'Chưa chọn bộ Map LED.', e_NOCANVAS: 'Canvas đang ở chế độ tự động: hãy nhập đủ X, Y, Rộng, Cao.', e_BAD_MAP: 'Không lưu được vùng này.', e_FULL: 'Đã đủ số Map tối đa.', e_AUTH: 'Phiên Admin đã hết. Hãy nhập lại PIN Admin.' },
    en: { title: 'Admin', back: '← Back', refresh: 'Refresh',
      gate: 'This page needs the Admin PIN (not the Operator PIN). Look it up on the computer: Settings → Phone remote.', pinl: 'Admin PIN (6 digits)', go: 'Unlock', busy: 'Checking…',
      notAdmin: 'That is the Operator PIN, not the Admin PIN.', badPin: 'Wrong PIN.', short: 'The PIN has exactly 6 digits.', locked: 'Too many wrong tries. Try again in {n} seconds.', net: 'Cannot reach the computer.', err: 'Something went wrong, try again.',
      live: 'LIVE: Map/Mapping cannot be changed. Showing/hiding layers still works.',
      hGroup: 'Group (LED Map set)', groupL: 'In use', groupNone: 'Canvas from Settings (no Map)',
      hLayers: 'Layers', layersHint: 'Numbers are pixels of the LED canvas. A layer without Mapping starts from the full frame.', noLayers: 'No layers yet.',
      hZones: 'Zones in the LED Map', zonesNone: 'No LED Map is selected, so zones cannot be edited. Choose a group above.', zonesHint: 'A zone must stay inside the canvas and not be smaller than the minimum.', noZones: 'This Map has no zones.',
      hide: 'Hide', show: 'Show', hidden: 'hidden', locked2: 'locked', fullFrame: 'full frame', apply: 'Apply',
      x: 'X', y: 'Y', w: 'Width', h: 'Height',
      saved: 'Applied.', okGroup: 'Group changed.',
      e_LICENSE: 'Pro feature: enter a Key on the computer.', e_SHOW_LOCK: 'Live: Map/Mapping cannot be changed.', e_LOCKED: 'This layer is locked on the computer.', e_INVALID: 'Invalid numbers (outside the canvas, too small, or not numbers).', e_NOTFOUND: 'Not found (removed on the computer?). Refreshed.',
      e_NOMAP: 'No LED Map selected.', e_NOCANVAS: 'Canvas is automatic: enter all of X, Y, Width, Height.', e_BAD_MAP: 'Could not save this zone.', e_FULL: 'Maximum number of Maps reached.', e_AUTH: 'Admin session expired. Enter the Admin PIN again.' }
  };
  var lang = 'vi';
  try { lang = localStorage.getItem('k_lang') || (((navigator.language || 'en').slice(0, 2) === 'vi') ? 'vi' : 'en'); } catch (e) { lang = ((navigator.language || 'en').slice(0, 2) === 'vi') ? 'vi' : 'en'; }
  if (!T[lang]) lang = 'en';
  var L = T[lang], BOX = ['x', 'y', 'w', 'h'];
  document.documentElement.lang = lang;
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  var S = null, busy = false, pollTimer = 0, lockTimer = 0, lockUntil = 0;

  function say(text, ok) { var m = $('ad-msg'); m.textContent = text || ''; m.className = 'ad-msg' + (ok ? ' ok' : ''); m.hidden = !text; }
  function setText() {
    $('ad-title').textContent = L.title; $('ad-back').textContent = L.back; $('ad-refresh').textContent = L.refresh;
    $('ad-gate-text').textContent = L.gate; $('ad-pin-l').textContent = L.pinl; $('ad-go').textContent = L.go;
    $('ad-h-group').textContent = L.hGroup; $('ad-group-l').textContent = L.groupL;
    $('ad-h-layers').textContent = L.hLayers; $('ad-layers-hint').textContent = L.layersHint;
    $('ad-h-zones').textContent = L.hZones;
  }

  // ------------------------------------------------------------ mạng
  function call(method, path, body) {
    var o = { method: method, credentials: 'same-origin', cache: 'no-store', headers: {} };
    if (body !== undefined) { o.headers['Content-Type'] = 'application/json; charset=utf-8'; o.body = JSON.stringify(body); }
    return fetch(path, o).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { s: r.status, j: j }; }); });
  }
  function errText(r) {
    if (r.s === 401 || r.s === 403) return L.e_AUTH;
    var code = r.j && r.j.error && r.j.error.code || '';
    return L['e_' + code.replace(/^ADMIN_/, '')] || L.err;
  }

  // ------------------------------------------------------------ cổng PIN
  function showGate(on) { $('ad-gate').hidden = !on; $('ad-app').hidden = on; if (on) { $('ad-pin').focus(); } }
  function pinValid() { return /^\d{6}$/.test($('ad-pin').value); }
  function refreshGo() { $('ad-go').disabled = busy || !pinValid() || Date.now() < lockUntil; }
  function startLock(sec) {
    clearInterval(lockTimer); lockUntil = Date.now() + sec * 1000;
    function tick() { var left = Math.ceil((lockUntil - Date.now()) / 1000); if (left <= 0) { clearInterval(lockTimer); say(''); refreshGo(); return; } say(L.locked.replace('{n}', String(left))); refreshGo(); }
    tick(); lockTimer = setInterval(tick, 500);
  }
  function submitPin() {
    if (busy || Date.now() < lockUntil) return;
    if (!pinValid()) { say(L.short); return; }
    busy = true; say(''); $('ad-go').textContent = L.busy; refreshGo();
    var v = $('ad-pin').value;
    call('POST', '/api/login', { pin: v }).then(function (r) {
      $('ad-pin').value = '';
      if (r.s === 200 && r.j && r.j.ok) { if (r.j.role === 'admin') { say(''); start(false); } else say(L.notAdmin); return; }
      var code = r.j && r.j.error && r.j.error.code;
      if (r.s === 429) startLock(Math.max(1, Number(r.j && r.j.retryAfter) || 30));
      else if (code === 'BAD_PIN') say(L.badPin); else if (code === 'INVALID_PIN') say(L.short); else say(L.err);
    }).catch(function () { $('ad-pin').value = ''; say(L.net); })
      .then(function () { busy = false; $('ad-go').textContent = L.go; refreshGo(); });
  }

  // ------------------------------------------------------------ vẽ
  function numInputs(vals, disabled, prefix) {
    var grid = el('div', 'ad-box'), inputs = {};
    BOX.forEach(function (k) {
      var lab = el('label', '', L[k]), inp = el('input', 'ad-num'); inp.type = 'number'; inp.inputMode = 'numeric'; inp.step = '1'; inp.autocomplete = 'off';
      inp.setAttribute('aria-label', prefix + ' ' + L[k]);
      if (vals && typeof vals[k] === 'number') inp.value = String(Math.round(vals[k] * 100) / 100);
      inp.disabled = disabled; lab.appendChild(inp); grid.appendChild(lab); inputs[k] = inp;
    });
    return { grid: grid, inputs: inputs };
  }
  function readBox(inputs, all) {
    var b = {};
    for (var i = 0; i < BOX.length; i++) {
      var k = BOX[i], t = inputs[k].value.trim();
      if (t === '') { if (all) return null; continue; }
      var n = Number(t); if (!isFinite(n)) return null; b[k] = n;
    }
    return Object.keys(b).length ? b : null;
  }
  function row(name, tags) { var li = el('li', 'ad-row'), head = el('div', 'ad-head'); head.appendChild(el('span', 'ad-name', name)); if (tags) head.appendChild(el('span', 'ad-tag', tags)); li.appendChild(head); return { li: li, head: head }; }

  function renderGroup() {
    var tag = S.free ? ' · PRO' : '';   // K21: chọn bộ Map, sửa vùng và khung layer là tính năng Pro
    $('ad-h-group').textContent = L.hGroup + tag; $('ad-h-zones').textContent = L.hZones + tag;
    var sel = $('ad-group'); sel.textContent = '';
    var o0 = el('option', '', L.groupNone); o0.value = ''; sel.appendChild(o0);
    (S.maps || []).forEach(function (m) { var o = el('option', '', m.name); o.value = m.id; sel.appendChild(o); });
    sel.value = S.active || ''; sel.disabled = !!S.live;
  }
  function renderLayers() {
    var ul = $('ad-layers'); ul.textContent = '';
    if (!S.layers.length) { ul.appendChild(el('li', 'ad-hint', L.noLayers)); return; }
    S.layers.forEach(function (l) {
      var r = row(l.name, [l.hidden ? L.hidden : '', l.locked ? L.locked2 : '', l.map ? '' : L.fullFrame].filter(Boolean).join(' · '));
      if (l.hidden) r.li.className += ' hid';
      var tog = el('button', 'ad-tog', l.hidden ? L.show : L.hide); tog.type = 'button'; tog.setAttribute('aria-pressed', l.hidden ? 'true' : 'false');
      tog.addEventListener('click', function () { act('POST', '/api/admin/layer/' + encodeURIComponent(l.id) + '/hidden', { hidden: !l.hidden }); });
      r.head.appendChild(tog);
      var dis = !!S.live || l.locked, ni = numInputs(l.map || (S.canvas ? { x: 0, y: 0, w: S.canvas.w, h: S.canvas.h } : null), dis, l.name);
      r.li.appendChild(ni.grid);
      var a = el('div', 'ad-act'), ok = el('button', 'ad-btn', L.apply); ok.type = 'button'; ok.disabled = dis;
      ok.addEventListener('click', function () { var b = readBox(ni.inputs, !l.map && !S.canvas); if (!b) { say(L.e_INVALID); return; } act('POST', '/api/admin/layer/' + encodeURIComponent(l.id) + '/box', b, L.saved); });
      a.appendChild(ok); r.li.appendChild(a); ul.appendChild(r.li);
    });
  }
  function renderZones() {
    var ul = $('ad-zones'); ul.textContent = '';
    $('ad-zones-hint').textContent = S.zonesEditable ? L.zonesHint : L.zonesNone;
    if (!S.zonesEditable) return;
    if (!S.zones.length) { ul.appendChild(el('li', 'ad-hint', L.noZones)); return; }
    S.zones.forEach(function (z) {
      var r = row(z.name, ''), dis = !!S.live, ni = numInputs(z, dis, z.name);
      r.li.appendChild(ni.grid);
      var a = el('div', 'ad-act'), ok = el('button', 'ad-btn', L.apply); ok.type = 'button'; ok.disabled = dis;
      ok.addEventListener('click', function () { var b = readBox(ni.inputs, true); if (!b) { say(L.e_INVALID); return; } act('POST', '/api/admin/zone/' + encodeURIComponent(z.id) + '/box', b, L.saved); });
      a.appendChild(ok); r.li.appendChild(a); ul.appendChild(r.li);
    });
  }
  function render() {
    var live = $('ad-live'); live.textContent = L.live; live.hidden = !S.live;
    renderGroup(); renderLayers(); renderZones();
  }

  // ------------------------------------------------------------ thao tác
  function load(keepMsg) {
    return call('GET', '/api/admin/state').then(function (r) {
      if (r.s === 401 || r.s === 403) { showGate(true); say(keepMsg ? '' : L.e_AUTH); return; }
      if (r.s !== 200 || !r.j || !r.j.ok) { say(L.err); return; }
      S = r.j; showGate(false); render();
    }).catch(function () { say(L.net); });
  }
  function act(method, path, body, okText) {
    if (busy) return; busy = true;
    call(method, path, body).then(function (r) {
      if (r.s === 200 && r.j && r.j.ok) { say(okText || '', true); return load(true); }
      say(errText(r)); if (r.s === 404 || r.s === 409) return load(true);
    }).catch(function () { say(L.net); }).then(function () { busy = false; });
  }
  function start(quiet) { load(!!quiet); clearInterval(pollTimer); pollTimer = setInterval(function () { var a = document.activeElement; if (busy || document.hidden || (a && a.tagName === 'INPUT')) return; load(true); }, 5000); }

  setText();
  $('ad-refresh').addEventListener('click', function () { say(''); load(false); });
  $('ad-group').addEventListener('change', function () { act('POST', '/api/admin/map/active', { id: $('ad-group').value }, L.okGroup); });
  $('ad-pin').addEventListener('input', function () { var p = $('ad-pin'); p.value = p.value.replace(/\D/g, '').slice(0, 6); refreshGo(); });
  $('ad-pin').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); submitPin(); } });
  $('ad-go').addEventListener('click', submitPin);
  refreshGo(); start(true);
})();

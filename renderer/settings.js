'use strict';
// U1.1 — khung cửa sổ Cài đặt: menu trái 9 mục, mục chưa làm hiện "Sắp có". Các giai đoạn sau cắm nội dung vào CONTENT[id].
// U1.2 — mục "Kích thước đầu ra" (CONTENT.size): chỉ là vỏ giao diện, dùng đúng IPC hiện có getLedOutput / setLedSize (logic ở main/outputs.js).
(function () {
  // Danh sách mục khớp main/settingswin.js (SECTIONS). Test settingswin-test.js kiểm hai danh sách giống nhau.
  const SECTIONS = [
    { id: 'size', label: 'Kích thước đầu ra', ready: true, stage: 'U1.2' },
    { id: 'wings', label: 'Chế độ cánh gà', ready: false, stage: 'U5.3' },
    { id: 'mapping', label: 'Mapping', ready: false, stage: 'U6.7' },
    { id: 'gpu', label: 'Card đồ hoạ', ready: false, stage: 'U18.1' },
    { id: 'remote', label: 'Điều khiển điện thoại', ready: false, stage: 'U16.3' },
    { id: 'hotkeys', label: 'Phím tắt', ready: false, stage: 'U17.3' },
    { id: 'project', label: 'Dự án', ready: true, stage: 'UX.5b' },
    { id: 'rec', label: 'Ghi hình & Phát trực tiếp', ready: true, stage: 'UX.4c' },
    { id: 'ui', label: 'Giao diện', ready: true, stage: 'U3.2' },
    { id: 'update', label: 'Cập nhật', ready: false, stage: 'U20.3' },
    { id: 'about', label: 'Thông tin', ready: true, stage: 'U3.3' }
  ];
  /** Nội dung từng mục đã làm: CONTENT[id] = (pane) => void | hàm dọn (gọi khi rời mục). Mục không có hàm ở đây thì hiện "Sắp có". */
  const CONTENT = {};
  window.SettingsUI = { SECTIONS, CONTENT, select: null };

  // ------------------------------------------------------------------ U1.2 — Kích thước đầu ra
  // Hiển thị/chỉnh cỡ canvas xuất ra LED: Tự động · 5 cỡ có sẵn · nhập Rộng × Cao. Không có logic mới:
  // getLedOutput đọc trạng thái, setLedSize('auto' | '1280x384') ghi (main/outputs.js.parseSizeText kiểm và ép về khoảng cho phép).
  // Map LED đang dùng thì cỡ theo Map đó; cỡ chọn ở đây áp dụng khi bỏ Map (giống hộp \"Kích thước xuất ra LED\" ở Bàn LED).
  CONTENT.size = function (pane) {
    const bridge = window.ytp;
    const mk = (tag, props, text) => { const e = document.createElement(tag); if (props) Object.assign(e, props); if (text != null) e.textContent = text; return e; };
    const root = mk('div', { id: 'sizePane' });
    root.appendChild(mk('h1', null, 'Kích thước đầu ra'));
    root.appendChild(mk('p', null, 'Số điểm ảnh của màn LED. Hình xuất ở góc trên bên trái cửa sổ LED, đúng vùng bộ xử lý LED lấy hình; phần còn lại của cửa sổ để đen. Chọn Tự động để lấp đầy cả cửa sổ LED.'));
    const now = mk('div', { id: 'sizeNow', className: 'sizenow' });
    const notes = mk('div', { id: 'sizeNotes' });
    const group = mk('div', { id: 'sizeOpts', className: 'opts' }); group.setAttribute('role', 'radiogroup'); group.setAttribute('aria-label', 'Chọn kích thước đầu ra');
    const custom = mk('div', { className: 'custom' });
    custom.appendChild(mk('div', { className: 'ctitle' }, 'Nhập kích thước riêng'));
    const row = mk('div', { className: 'crow' });
    const wIn = mk('input', { id: 'sizeW', type: 'text', inputMode: 'numeric', placeholder: 'Rộng', maxLength: 6, autocomplete: 'off' }); wIn.setAttribute('aria-label', 'Rộng (điểm ảnh)');
    const hIn = mk('input', { id: 'sizeH', type: 'text', inputMode: 'numeric', placeholder: 'Cao', maxLength: 6, autocomplete: 'off' }); hIn.setAttribute('aria-label', 'Cao (điểm ảnh)');
    const apply = mk('button', { id: 'sizeApply', type: 'button', className: 'tbtn primary' }, 'Áp dụng');
    row.append(wIn, mk('span', { className: 'times' }, '×'), hIn, apply);
    custom.append(row, mk('div', { className: 'hint' }, 'Ví dụ 10 × 3 tấm P3 = 1280 × 384. Cho phép từ 16 đến 16384 × 8192 điểm ảnh (tối đa 8K).'));
    // U2.5: lệch X/Y của canvas + lấy cỡ theo màn hình Output
    const offBox = mk('div', { className: 'custom', id: 'offBox' });
    offBox.appendChild(mk('div', { className: 'ctitle' }, 'Vị trí trên màn LED (lệch)'));
    const orow = mk('div', { className: 'crow' });
    const xIn = mk('input', { id: 'sizeX', type: 'text', inputMode: 'numeric', placeholder: 'X', maxLength: 5, autocomplete: 'off' }); xIn.setAttribute('aria-label', 'Lệch X (điểm ảnh)');
    const yIn = mk('input', { id: 'sizeY', type: 'text', inputMode: 'numeric', placeholder: 'Y', maxLength: 5, autocomplete: 'off' }); yIn.setAttribute('aria-label', 'Lệch Y (điểm ảnh)');
    const offApply = mk('button', { id: 'offApply', type: 'button', className: 'tbtn primary' }, 'Áp dụng lệch');
    orow.append(mk('span', { className: 'times' }, 'X'), xIn, mk('span', { className: 'times' }, 'Y'), yIn, offApply);
    const fit = mk('button', { id: 'sizeFit', type: 'button', className: 'tbtn' }, 'Lấy theo màn hình Output');
    offBox.append(orow, mk('div', { className: 'hint' }, 'Lệch tính từ góc trên bên trái của màn LED (điểm ảnh); phần còn lại của màn để đen. Dùng khi bộ xử lý LED lấy hình từ một vùng không nằm ở góc. Chỉ dùng được khi đã chọn một cỡ cụ thể (không phải Tự động).'), fit, mk('div', { className: 'hint' }, 'Nút này đặt cỡ = độ phân giải thật của màn hình Output đang xuất (đã nhân Scale Windows), lệch 0, 0.'));
    const msg = mk('div', { id: 'sizeMsg', className: 'smsg' }); msg.setAttribute('role', 'status'); msg.setAttribute('aria-live', 'polite');
    root.append(now, notes, group, custom, offBox, msg);
    pane.appendChild(root);

    let alive = true, busy = false, last = null;
    const say = (t, bad) => { msg.textContent = t || ''; msg.className = 'smsg' + (bad ? ' bad' : ''); };
    const call = async (m, a) => { if (!bridge || typeof bridge.call !== 'function') throw new Error('no bridge'); return bridge.call(m, a || []); };

    function render(info, opts) {
      last = info;
      group.textContent = ''; notes.textContent = '';
      if (!info || typeof info !== 'object' || !info.canvas) {
        now.textContent = 'Không đọc được kích thước hiện tại.'; apply.disabled = false; return;
      }
      const cv = info.canvas.mode === 'custom' ? info.canvas : null;
      const size = info.size || { label: cv ? cv.w + ' × ' + cv.h : 'Tự động', source: 'SETTING' };
      now.textContent = '';
      const ox = info.offset && info.offset.x > 0 ? info.offset.x : 0, oy = info.offset && info.offset.y > 0 ? info.offset.y : 0;
      now.append('Đang xuất: ', mk('b', { id: 'sizeNowLabel' }, size.label + (size.source === 'MAP' ? ' (theo Map LED)' : '') + (ox || oy ? ' · lệch ' + ox + ', ' + oy : '')));
      if (size.source === 'MAP') notes.appendChild(mk('div', { id: 'sizeMapNote', className: 'note warn' }, 'Đang dùng cấu hình Map LED "' + (size.name || '') + '" (' + size.label + ') nên kích thước theo cấu hình đó. Cỡ chọn ở đây áp dụng khi bỏ cấu hình trong Map LED.'));
      if (info.scale && info.scale.warn) notes.appendChild(mk('div', { id: 'sizeScaleNote', className: 'note warn' }, info.scale.warn));
      if (info.crop && info.crop.text) notes.appendChild(mk('div', { id: 'sizeCropNote', className: 'note warn' }, '⚠ ' + info.crop.text));
      const choices = [{ key: 'auto', label: 'Tự động (lấp đầy cửa sổ LED)', text: 'auto', on: !cv, name: 'Tự động' }];
      for (const p of Array.isArray(info.presets) ? info.presets : []) choices.push({ key: p.id, label: p.name, text: p.w + 'x' + p.h, on: info.presetId === p.id, name: p.w + ' × ' + p.h });
      for (const c of choices) {
        const b = mk('button', { type: 'button', className: 'opt' + (c.on ? ' on' : '') }, (c.on ? '✓ ' : '') + c.label);
        b.dataset.size = c.key; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(c.on));
        b.onclick = () => applyText(c.text, c.name);
        group.appendChild(b);
      }
      // ô nhập: không ghi đè khi người dùng đang gõ dở
      const typing = document.activeElement === wIn || document.activeElement === hIn;
      const typingOff = document.activeElement === xIn || document.activeElement === yIn;
      if (!typingOff && !(opts && opts.keepInputs)) { xIn.value = String(ox); yIn.value = String(oy); }
      const canOff = !!cv; xIn.disabled = yIn.disabled = offApply.disabled = !canOff;   // Tự động: không có canvas để lệch
      if (!typing && !(opts && opts.keepInputs)) { wIn.value = cv ? String(cv.w) : ''; hIn.value = cv ? String(cv.h) : ''; }
    }

    async function applyText(text, name, fromInputs) {
      if (busy) return; busy = true;
      let r = null;
      try { r = await call('setLedSize', [text]); } catch (e) { r = null; }
      busy = false;
      if (!alive) return;
      if (!r || r.error) {
        if (r && r.canvas) render(r, { keepInputs: true });
        say('Không đặt được kích thước này. Nhập Rộng × Cao, ví dụ 1280 × 384 (từ 16 đến 16384 × 8192 điểm ảnh).', true);
        return;
      }
      render(r);
      if (fromInputs && r.canvas && r.canvas.mode === 'custom') { wIn.value = String(r.canvas.w); hIn.value = String(r.canvas.h); }   // số bị ép thì ô nhập hiện cỡ thật đã đặt
      say('Xuất ra LED: ' + (name || (r.size ? r.size.label : '')) + (r.clamped ? ' (đã chỉnh về cỡ cho phép)' : '') + (r.crop && r.crop.over ? ' — lớn hơn màn LED, hình bị cắt' : ''));
    }
    async function applyOffset() {
      if (busy) return; busy = true;
      let r = null;
      try { r = await call('setLedOffset', [xIn.value.trim(), yIn.value.trim()]); } catch (e) { r = null; }
      busy = false;
      if (!alive) return;
      if (!r || r.error) {
        if (r && r.canvas) render(r, { keepInputs: true });
        say(r && r.error === 'AUTO' ? 'Đang để Tự động nên chưa có canvas để lệch. Chọn một cỡ cụ thể trước.' : 'Không đặt được lệch này. Nhập số điểm ảnh, ví dụ X = 0, Y = 0.', true);
        return;
      }
      render(r);
      if (r.offset) { xIn.value = String(r.offset.x); yIn.value = String(r.offset.y); }
      say('Lệch: ' + (r.offset ? r.offset.x + ', ' + r.offset.y : '0, 0') + (r.clamped ? ' (đã chỉnh về khoảng cho phép)' : '') + (r.crop && r.crop.over ? ' — vượt ra ngoài màn LED, hình bị cắt' : ''));
    }
    async function fitDisplay() {
      if (busy) return; busy = true;
      let r = null;
      try { r = await call('ledFitDisplay'); } catch (e) { r = null; }
      busy = false;
      if (!alive) return;
      if (!r || r.error) { if (r && r.canvas) render(r, { keepInputs: true }); say(r && r.error === 'NOSCREEN' ? 'Chưa thấy màn hình Output (màn LED thứ hai). Cắm HDMI, nhấn Win+P và chọn Mở rộng, rồi bấm lại.' : 'Không lấy được cỡ màn hình Output.', true); return; }
      render(r); wIn.value = String(r.canvas.w); hIn.value = String(r.canvas.h);
      say('Đã đặt theo màn hình Output: ' + (r.size ? r.size.label : r.canvas.w + ' × ' + r.canvas.h) + ', lệch 0, 0');
    }
    offApply.onclick = applyOffset; fit.onclick = fitDisplay;
    for (const i of [xIn, yIn]) i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); applyOffset(); } });
    const applyInputs = () => applyText(wIn.value.trim() + ' x ' + hIn.value.trim(), null, true);
    apply.onclick = applyInputs;
    for (const i of [wIn, hIn]) i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); applyInputs(); } });

    // Map LED / nơi khác đổi cỡ khi cửa sổ đang mở → vẽ lại
    let off = null;
    if (bridge && typeof bridge.on === 'function') off = bridge.on('led-output', info => { if (alive) render(info); });
    if (!bridge) { now.textContent = 'Không kết nối được với ứng dụng.'; apply.disabled = true; fit.disabled = true; }
    else call('getLedOutput').then(info => { if (alive && !last) render(info); }, () => { if (alive) { now.textContent = 'Không đọc được kích thước hiện tại.'; } });
    return () => { alive = false; if (typeof off === 'function') off(); };
  };


  // ------------------------------------------------------------------ U3.2 — Giao diện: thanh trạng thái dưới đáy
  // Bật/tắt theo từng chế độ (mặc định: KARAOKE tắt để giữ giao diện cũ, FULL/SMIX bật). IPC: getStatusBar / setStatusBar(mode, on); logic ở main/statusbarconf.js.
  CONTENT.ui = function (pane) {
    const bridge = window.ytp;
    const mk = (tag, props, text) => { const e = document.createElement(tag); if (props) Object.assign(e, props); if (text != null) e.textContent = text; return e; };
    const MODES = [
      { id: 'KARAOKE', label: 'KARAOKE', hint: 'Mặc định tắt để giao diện giữ nguyên như cũ.' },
      { id: 'FULL', label: 'FULL', hint: 'Mặc định bật.' },
      { id: 'SMIX', label: 'SMIX', hint: 'Mặc định bật.' }
    ];
    const root = mk('div', { id: 'uiPane' });
    root.appendChild(mk('h1', null, 'Giao diện'));
    root.appendChild(mk('p', null, 'Thanh trạng thái dưới đáy cửa sổ chính: phiên bản, CPU, từng card đồ hoạ (GPU), RAM và FPS. Chuyển vàng khi bắt đầu nặng, đỏ khi quá tải.'));
    const group = mk('div', { id: 'sbOpts', className: 'opts' }); group.setAttribute('role', 'group'); group.setAttribute('aria-label', 'Hiện thanh trạng thái ở chế độ');
    const btns = {};
    for (const m of MODES) {
      const b = mk('button', { type: 'button', className: 'opt', id: 'sb-' + m.id }, ''); b.dataset.mode = m.id; b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', 'false');
      btns[m.id] = b; b.title = m.hint; group.appendChild(b);
    }
    const msg = mk('div', { id: 'sbMsg', className: 'smsg' }); msg.setAttribute('role', 'status'); msg.setAttribute('aria-live', 'polite');
    root.append(group, mk('div', { className: 'hint' }, 'FPS là nhịp vẽ của cửa sổ Output nên hiện «—» khi chưa mở Output hoặc cửa sổ đang ẩn. GPU đọc từ bộ đếm của Windows; máy không đọc được thì hiện «—». Tuỳ chọn này nhớ theo máy, không đi theo file Dự án và không bị «Về mặc định» đụng tới.'), msg);

    // ---- UX.2c: Đoạn của buổi tiệc & bảng «đoạn → nút gợi ý» (IPC: getSections / setSections(cfg) / resetSections; logic thuần ở renderer/sections.js)
    const SEC = window.ytpSections; let cfg = SEC.defaults(), sbusy = false, armedDel = null;
    const sec = mk('div', { id: 'secPane' });
    sec.append(mk('h2', null, 'Gợi ý nút theo đoạn của buổi tiệc'),
      mk('p', null, 'Trong hộp Kịch Bản, đánh dấu lá đầu mỗi đoạn (Đón khách, Khai tiệc, Phát biểu…). Khi chạy tới đoạn đó, hàng GO hiện vài nút liên quan để bạn tự bấm. Chỉ gợi ý: không tự bấm, không tự đổi bố cục. Mỗi đoạn tối đa ' + SEC.MAX_HINTS + ' nút; chỉ có các lệnh không nguy hiểm.'));
    const onBtn = mk('button', { type: 'button', className: 'opt', id: 'sec-on' }); onBtn.setAttribute('role', 'switch');
    const secList = mk('div', { id: 'secList' });
    const addIn = mk('input', { type: 'text', id: 'secAddName', maxLength: SEC.MAX_NAME, placeholder: 'Tên đoạn mới…' }); addIn.setAttribute('aria-label', 'Tên đoạn mới');
    const addBtn = mk('button', { type: 'button', className: 'opt', id: 'secAdd' }, '＋ Thêm đoạn'), resetBtn = mk('button', { type: 'button', className: 'opt', id: 'secReset' }, 'Khôi phục 7 đoạn mẫu');
    const secMsg = mk('div', { id: 'secMsg', className: 'smsg' }); secMsg.setAttribute('role', 'status'); secMsg.setAttribute('aria-live', 'polite');
    sec.append(onBtn, secList, mk('div', { className: 'secadd' }, null), secMsg);
    sec.querySelector('.secadd').append(addIn, addBtn, resetBtn);
    root.appendChild(sec);

    // ---- UX.9c-2: Ghim ra ngoài & mức dùng (IPC: getUiUsage / setUiUsage(state) / clearUiUsage / setUiUsageOn(bool); logic thuần ở renderer/usage.js). Chỉ trên máy này, không gửi đi đâu.
    const U = window.ytpUsage, CM = window.ytpCommands; let us = U.defaults(), ubusy = false, armedClear = false, ureg = null;
    if (CM) { ureg = CM.create(); for (const d of CM.DEFAULTS) ureg.register(Object.assign({}, d, { run: () => {} })); }   // chỉ để tra tên lệnh (run rỗng — Cài đặt không chạy lệnh nào)
    const pinsec = mk('div', { id: 'pinPane' });
    pinsec.append(mk('h2', null, 'Ghim nút ra ngoài & mức dùng'),
      mk('p', null, 'Chuột phải vào một lệnh ở cửa sổ chính (FULL / SMIX) → «Ghim ra ngoài» (tối đa ' + U.PIN_MAX + ' nút). App đếm số lần dùng mỗi lệnh ngay trên máy này — không gửi đi đâu, không theo file Dự án — và khi một lệnh Tầng 2/3 được dùng từ ' + U.THRESHOLD + ' lần thì gợi ý ghim MỘT lần. Không bao giờ tự ghim, không tự đổi bố cục.'));
    const uOn = mk('button', { type: 'button', className: 'opt', id: 'pin-on' }); uOn.setAttribute('role', 'switch');
    const uPins = mk('div', { id: 'pinSet' }), uTop = mk('div', { id: 'pinTop' });
    const uClear = mk('button', { type: 'button', className: 'opt', id: 'pinClear' }, 'Xoá thống kê');
    const uMsg = mk('div', { id: 'pinMsg', className: 'smsg' }); uMsg.setAttribute('role', 'status'); uMsg.setAttribute('aria-live', 'polite');
    pinsec.append(uOn, mk('h3', null, 'Đang ghim'), uPins, mk('h3', null, 'Dùng nhiều nhất'), uTop, uClear, uMsg,
      mk('div', { className: 'hint' }, 'Xoá thống kê chỉ bỏ số đếm và dấu «đã gợi ý» (lệnh có thể được gợi ý lại khi dùng đủ nhiều); các nút đã ghim được giữ nguyên.'));
    root.appendChild(pinsec);

    // ---- UX.10c: Bố cục & kích thước (IPC: uiLayoutInfo / applyUiLayoutPreset(id) / setUiLayoutLock(on) / resetUiLayout(mode); logic thuần ở renderer/layout.js). Theo CHẾ ĐỘ ĐANG DÙNG; KARAOKE giữ bố cục cũ (R15) nên mọi nút mờ.
    const LY = window.ytpLayout; let li = { mode: 'KARAOKE', live: false, state: LY.defaults() }, lbusy = false;
    const laysec = mk('div', { id: 'layPane' });
    laysec.append(mk('h2', null, 'Bố cục & kích thước'),
      mk('p', null, 'Ba bố cục mẫu cho cửa sổ chính, nhớ riêng cho FULL và SMIX: «Karaoke lớn» (cột tìm bài rộng), «Cưới» (lưới clip lớn, Bàn LED mở sẵn), «Sân khấu» (Bàn LED lớn). Chọn xong vẫn kéo thanh chia chỉnh tiếp được. Bố cục là tuỳ chọn của máy này, không đi theo file Dự án và không bị «Về mặc định» đụng tới.'));
    const lMode = mk('div', { id: 'layMode', className: 'hint' });
    const lPresets = mk('div', { id: 'layPresets', className: 'opts' }); lPresets.setAttribute('role', 'group'); lPresets.setAttribute('aria-label', 'Bố cục mẫu');
    for (const p of LY.presetList()) { const b = mk('button', { type: 'button', className: 'opt', id: 'lay-preset-' + p.id }, p.label); b.dataset.preset = p.id; b.title = p.desc; b.setAttribute('aria-pressed', 'false'); lPresets.appendChild(b); }
    const lLock = mk('button', { type: 'button', className: 'opt', id: 'lay-lock' }); lLock.setAttribute('role', 'switch');
    const lReset = mk('button', { type: 'button', className: 'opt', id: 'lay-reset' }, 'Về kích thước mặc định');
    const lRow = mk('div', { className: 'lrow' }); lRow.append(lLock, lReset);
    const lMsg = mk('div', { id: 'layMsg', className: 'smsg' }); lMsg.setAttribute('role', 'status'); lMsg.setAttribute('aria-live', 'polite');
    laysec.append(lMode, lPresets, lRow, lMsg, mk('div', { className: 'hint' }, 'Khoá kích thước: không kéo thanh chia, không thu gọn Hàng đợi, không đổi bố cục mẫu cho tới khi mở khoá. Khi ĐANG DIỄN bố cục tự khoá. Cưới và Sân khấu tự mở Bàn LED ở chế độ FULL.'));
    root.appendChild(laysec);
    pane.appendChild(root);
    const LWHY = { mode: 'KARAOKE giữ nguyên bố cục cũ — chuyển sang FULL hoặc SMIX để dùng bố cục mẫu.', locked: 'Bố cục đang khoá — mở khoá kích thước trước.', live: 'Đang ĐANG DIỄN nên bố cục tự khoá — chuyển về CHUẨN BỊ để chỉnh.', unknown: 'Không có bố cục mẫu này.' };
    const sayL = (t, bad) => { lMsg.textContent = t || ''; lMsg.className = 'smsg' + (bad ? ' bad' : ''); };
    function renderLay() {
      const m = li.mode, kar = !LY.MODES.includes(m), s = LY.slotOf(li.state, m), can = LY.canEdit(li.state, m, { live: li.live });
      lMode.textContent = kar ? 'Chế độ hiện tại: KARAOKE — giữ nguyên bố cục cũ, không có bố cục mẫu hay thanh chia kéo được (chuyển sang FULL hoặc SMIX để dùng).'
        : 'Chế độ hiện tại: ' + m + ' — bố cục nhớ riêng cho chế độ này.' + (li.live ? ' Đang ĐANG DIỄN nên tự khoá.' : (s.lock ? ' Đang khoá kích thước.' : ''));
      for (const b of lPresets.querySelectorAll('[data-preset]')) { const on = !kar && s.preset === b.dataset.preset, p = LY.PRESETS[b.dataset.preset]; b.setAttribute('aria-pressed', String(on)); b.className = 'opt' + (on ? ' on' : ''); b.textContent = (on ? '✓ ' : '') + p.label; b.disabled = !can.ok; }
      lLock.setAttribute('aria-checked', String(!kar && s.lock)); lLock.className = 'opt' + (!kar && s.lock ? ' on' : ''); lLock.textContent = (!kar && s.lock ? '✓ ' : '') + 'Khoá kích thước'; lLock.disabled = kar;
      lReset.disabled = !can.ok || LY.isDefault(s);
    }
    async function layCall(fn, okText) {
      if (lbusy || !bridge) return; lbusy = true; let r = null;
      try { r = await fn(); } catch (e) { r = null; }
      lbusy = false; if (!alive) return;
      if (!r || typeof r !== 'object' || !r.state) { sayL('Không lưu được.', true); return; }
      li = { mode: r.mode || li.mode, live: r.live === true, state: LY.normalize(r.state) }; renderLay();
      if (r.ok === false) sayL(LWHY[r.reason] || 'Không áp được bố cục.', true); else if (okText) sayL(typeof okText === 'function' ? okText(r) : okText);
    }
    for (const b of lPresets.querySelectorAll('[data-preset]')) b.onclick = () => layCall(() => bridge.call('applyUiLayoutPreset', [b.dataset.preset]), r => 'Đã áp bố cục «' + (r.preset ? r.preset.label : b.textContent) + '» cho ' + li.mode + '.');
    lLock.onclick = () => layCall(() => bridge.call('setUiLayoutLock', [lLock.getAttribute('aria-checked') !== 'true']), r => LY.slotOf(r.state, r.mode).lock ? 'Đã khoá kích thước bố cục.' : 'Đã mở khoá kích thước bố cục.');
    lReset.onclick = () => layCall(async () => { await bridge.call('resetUiLayout', [li.mode]); return bridge.call('uiLayoutInfo'); }, 'Đã về kích thước mặc định.');
    renderLay();

    // ---- UX.11e: Thanh trên (IPC: getUiTopbar / setUiTopbar(state) + sự kiện 'ui-topbar'; logic thuần ở renderer/topbar.js). Của MÁY NÀY: không theo file Dự án, «Về mặc định» không đụng. KARAOKE giữ thanh trên như cũ (R15).
    const TB = window.ytpTopbar; let tb = TB.defaults(), tbusy = false;
    const tbsec = mk('div', { id: 'tbPane' });
    tbsec.append(mk('h2', null, 'Thanh trên'),
      mk('p', null, 'Áp cho FULL và SMIX; KARAOKE giữ thanh trên như cũ. «Hiện chữ cạnh biểu tượng» chỉ có tác dụng khi đủ chỗ — cửa sổ hẹp thì chữ tự bỏ và nút xếp cuối được gom vào «… Thêm». «Mở menu» là THÊM một cách mở cho 5 menu (CHUẨN BỊ, LED ▾, Chế độ, Danh Mục, «… Thêm»): bấm chuột trái luôn dùng được.'));
    const tLab = mk('button', { type: 'button', className: 'opt', id: 'tb-labels' }); tLab.setAttribute('role', 'switch');
    const OPEN_OPTS = [{ id: 'click', label: 'Bấm chuột trái (mặc định)', hint: 'Chỉ bấm chuột trái mới mở menu (như trước).' }, { id: 'hover', label: 'Di chuột vào nút', hint: 'Rê chuột vào nút khoảng 0,25 giây là menu mở; rời đi khoảng 0,4 giây thì đóng. Bấm trái vẫn dùng được.' }, { id: 'context', label: 'Bấm chuột phải', hint: 'Chuột phải vào nút để mở / đóng menu. Muốn «Ghim ra ngoài» trên 5 nút này thì giữ Shift khi bấm chuột phải.' }];
    const tOpen = mk('div', { id: 'tbOpen', className: 'opts' }); tOpen.setAttribute('role', 'radiogroup'); tOpen.setAttribute('aria-label', 'Mở menu ở thanh trên bằng');
    for (const o of OPEN_OPTS) { const b = mk('button', { type: 'button', className: 'opt', id: 'tb-open-' + o.id }, o.label); b.dataset.open = o.id; b.title = o.hint; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false'); tOpen.appendChild(b); }
    const tHint = mk('div', { id: 'tbHint', className: 'hint' });
    const tMsg = mk('div', { id: 'tbMsg', className: 'smsg' }); tMsg.setAttribute('role', 'status'); tMsg.setAttribute('aria-live', 'polite');
    tbsec.append(tLab, mk('h3', null, 'Mở menu bằng'), tOpen, tHint, tMsg);
    root.insertBefore(tbsec, laysec);
    const sayT = (t, bad) => { tMsg.textContent = t || ''; tMsg.className = 'smsg' + (bad ? ' bad' : ''); };
    function renderTb() {
      tLab.setAttribute('aria-checked', String(tb.labels)); tLab.className = 'opt' + (tb.labels ? ' on' : ''); tLab.textContent = (tb.labels ? '✓ ' : '') + 'Hiện chữ cạnh biểu tượng (khi đủ chỗ)';
      for (const b of tOpen.querySelectorAll('[data-open]')) { const on = tb.openBy === b.dataset.open, o = OPEN_OPTS.find(x => x.id === b.dataset.open); b.setAttribute('aria-checked', String(on)); b.className = 'opt' + (on ? ' on' : ''); b.textContent = (on ? '✓ ' : '') + o.label; }
      tHint.textContent = (OPEN_OPTS.find(x => x.id === tb.openBy) || OPEN_OPTS[0]).hint;
    }
    async function tbSave(next, okText) {
      if (tbusy || !bridge) return; tbusy = true; let r = null;
      try { r = await bridge.call('setUiTopbar', [next]); } catch (e) { r = null; }
      tbusy = false; if (!alive) return;
      if (!r || typeof r !== 'object') { sayT('Không lưu được.', true); return; }
      tb = TB.normalize(r); renderTb(); if (okText) sayT(typeof okText === 'function' ? okText(tb) : okText);
    }
    tLab.onclick = () => tbSave(TB.setLabels(tb, !tb.labels), n => (n.labels ? 'Đã bật chữ cạnh biểu tượng.' : 'Đã tắt chữ cạnh biểu tượng — thanh trên chỉ còn biểu tượng.'));
    for (const b of tOpen.querySelectorAll('[data-open]')) b.onclick = () => tbSave(TB.setOpenBy(tb, b.dataset.open), n => 'Đã chọn mở menu bằng: ' + (OPEN_OPTS.find(x => x.id === n.openBy) || OPEN_OPTS[0]).label.replace(' (mặc định)', '') + '.');
    renderTb();
    const sayU = (t, bad) => { uMsg.textContent = t || ''; uMsg.className = 'smsg' + (bad ? ' bad' : ''); };
    const nameOf = id => { const c = ureg && ureg.get(id); return c ? U.shortLabel(c.label) : id; };
    function renderUsage() {
      uOn.setAttribute('aria-checked', String(us.on)); uOn.className = 'opt' + (us.on ? ' on' : ''); uOn.textContent = (us.on ? '✓ ' : '') + 'Gợi ý ghim nút khi dùng nhiều (FULL / SMIX)';
      uPins.textContent = '';
      if (!us.pins.length) uPins.appendChild(mk('div', { className: 'hint' }, 'Chưa ghim nút nào.'));
      for (const id of us.pins) {
        const row = mk('div', { className: 'pinrow' }); row.dataset.id = id;
        const un = mk('button', { type: 'button', className: 'opt pinun' }, 'Bỏ ghim'); un.setAttribute('aria-label', 'Bỏ ghim ' + nameOf(id));
        un.onclick = () => saveU(() => bridge.call('setUiUsage', [U.unpin(us, id)]), 'Đã bỏ ghim «' + nameOf(id) + '».');
        row.append(mk('span', { className: 'pinnm' }, nameOf(id)), un); uPins.appendChild(row);
      }
      uTop.textContent = '';
      const top = U.top(us, ureg, 5);
      if (!top.length) uTop.appendChild(mk('div', { className: 'hint' }, 'Chưa có thống kê.' + (us.since ? '' : '')));
      for (const r of top) { const row = mk('div', { className: 'toprow' }); row.dataset.id = r.cmd.id; row.append(mk('span', { className: 'pinnm' }, nameOf(r.cmd.id)), mk('span', { className: 'topn' }, r.count + ' lần' + (us.pins.includes(r.cmd.id) ? ' · đã ghim' : ''))); uTop.appendChild(row); }
      uClear.className = 'opt' + (armedClear ? ' danger' : ''); uClear.textContent = armedClear ? 'Xoá thống kê? Bấm lần nữa' : 'Xoá thống kê'; uClear.disabled = !top.length && !us.hinted.length;
    }
    async function saveU(fn, okText) {
      if (ubusy || !bridge) return; ubusy = true; let r = null;
      try { r = await fn(); } catch (e) { r = null; }
      ubusy = false; if (!alive) return;
      if (!r || typeof r !== 'object') { sayU('Không lưu được.', true); return; }
      us = U.normalize(r); armedClear = false; renderUsage(); if (okText) sayU(okText);
    }
    uOn.onclick = () => saveU(() => bridge.call('setUiUsageOn', [!us.on]), us.on ? 'Đã tắt gợi ý ghim.' : 'Đã bật gợi ý ghim.');
    uClear.onclick = () => { if (!armedClear) { armedClear = true; renderUsage(); setTimeout(() => { if (armedClear) { armedClear = false; renderUsage(); } }, 3000); return; } saveU(() => bridge.call('clearUiUsage'), 'Đã xoá thống kê (các nút đã ghim được giữ).'); };
    renderUsage();
    const sayS = (t, bad) => { secMsg.textContent = t || ''; secMsg.className = 'smsg' + (bad ? ' bad' : ''); };
    async function saveSec(next, okText) {
      if (sbusy || !bridge) return; sbusy = true; let r = null;
      try { r = await bridge.call('setSections', [next]); } catch (e) { r = null; }
      sbusy = false; if (!alive) return;
      if (!r || typeof r !== 'object') { sayS('Không lưu được.', true); return; }
      cfg = SEC.normalize(r); renderSec(); if (okText) sayS(okText);
    }
    function renderSec() {
      onBtn.setAttribute('aria-checked', String(cfg.on)); onBtn.className = 'opt' + (cfg.on ? ' on' : ''); onBtn.textContent = (cfg.on ? '✓ ' : '') + 'Hiện thanh gợi ý ở hàng GO (FULL / SMIX)';
      secList.textContent = '';
      for (const s of cfg.sections) {
        const row = mk('div', { className: 'secrow' }); row.dataset.id = s.id;
        const nm = mk('input', { type: 'text', className: 'secname', value: s.name, maxLength: SEC.MAX_NAME }); nm.setAttribute('aria-label', 'Tên đoạn ' + s.name);
        nm.onchange = () => saveSec(SEC.renameSection(cfg, s.id, nm.value), 'Đã đổi tên đoạn.');
        const chips = mk('span', { className: 'secchips' }); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Nút gợi ý của đoạn ' + s.name);
        for (const id of Object.keys(SEC.HINT_LABELS)) {
          const on = s.hints.includes(id), c = mk('button', { type: 'button', className: 'chip' + (on ? ' on' : '') }, SEC.labelOf(id)); c.dataset.cmd = id; c.setAttribute('aria-pressed', String(on));
          c.onclick = () => {
            if (!on && s.hints.length >= SEC.MAX_HINTS) { sayS('Mỗi đoạn tối đa ' + SEC.MAX_HINTS + ' nút gợi ý — bỏ bớt một nút trước.', true); return; }
            saveSec(SEC.setHints(cfg, s.id, on ? s.hints.filter(h => h !== id) : s.hints.concat(id)));
          };
          chips.appendChild(c);
        }
        const del = mk('button', { type: 'button', className: 'opt secdel' }, armedDel === s.id ? 'Xoá?' : '✕'); del.title = armedDel === s.id ? 'Bấm lần nữa để xoá đoạn (các lá đã đánh dấu đoạn này thành «theo lá trước»)' : 'Xoá đoạn'; del.disabled = cfg.sections.length <= 1;
        del.onclick = () => { if (armedDel !== s.id) { armedDel = s.id; renderSec(); return; } armedDel = null; saveSec(SEC.removeSection(cfg, s.id), 'Đã xoá đoạn.'); };
        row.append(nm, chips, del); secList.appendChild(row);
      }
    }
    onBtn.onclick = () => saveSec(SEC.setOn(cfg, !cfg.on), cfg.on ? 'Đã tắt thanh gợi ý.' : 'Đã bật thanh gợi ý.');
    addBtn.onclick = () => { const r = SEC.addSection(cfg, addIn.value); if (!r.id) { sayS(addIn.value.trim() ? 'Đã đủ ' + SEC.MAX_SECTIONS + ' đoạn.' : 'Gõ tên đoạn trước.', true); return; } addIn.value = ''; saveSec(r.cfg, 'Đã thêm đoạn.'); };
    resetBtn.onclick = async () => { if (sbusy || !bridge) return; sbusy = true; let r = null; try { r = await bridge.call('resetSections'); } catch (e) { r = null; } sbusy = false; if (r && alive) { cfg = SEC.normalize(r); renderSec(); sayS('Đã khôi phục 7 đoạn mẫu.'); } };
    renderSec();

    let alive = true, busy = false;
    const say = (t, bad) => { msg.textContent = t || ''; msg.className = 'smsg' + (bad ? ' bad' : ''); };
    function render(c) {
      if (!c || typeof c !== 'object') return;
      for (const m of MODES) { const on = c[m.id] === true; const b = btns[m.id]; b.setAttribute('aria-checked', String(on)); b.className = 'opt' + (on ? ' on' : ''); b.textContent = (on ? '✓ ' : '') + 'Hiện ở chế độ ' + m.label; }
    }
    async function toggle(id) {
      if (busy || !bridge) return; busy = true;
      const want = btns[id].getAttribute('aria-checked') !== 'true';
      let r = null; try { r = await bridge.call('setStatusBar', [id, want]); } catch (e) { r = null; }
      busy = false;
      if (!alive) return;
      if (!r || typeof r !== 'object') { say('Không lưu được tuỳ chọn này.', true); return; }
      render(r); say((r[id] ? 'Đã bật' : 'Đã tắt') + ' thanh trạng thái ở chế độ ' + id + '.');
    }
    for (const m of MODES) btns[m.id].onclick = () => toggle(m.id);
    let off = null;
    let off2 = null, off3 = null; const offs = [];   // offs: người nghe của khối «Bố cục & kích thước» (UX.10c)
    if (bridge && typeof bridge.on === 'function') { off = bridge.on('statusbar-conf', c => { if (alive) render(c); }); off2 = bridge.on('sections-conf', c => { if (alive) { cfg = SEC.normalize(c); renderSec(); } }); off3 = bridge.on('ui-usage', v => { if (alive) { us = U.normalize(v); renderUsage(); } }); offs.push(bridge.on('ui-topbar', v => { if (alive) { tb = TB.normalize(v); renderTb(); } })); const refLay = () => bridge.call('uiLayoutInfo').then(v => { if (alive && v && v.state) { li = { mode: v.mode, live: v.live === true, state: LY.normalize(v.state) }; renderLay(); } }, () => {}); offs.push(bridge.on('ui-layout', refLay), bridge.on('mode', refLay), bridge.on('show-mode', refLay)); refLay(); }
    if (!bridge) { say('Không kết nối được với ứng dụng.', true); for (const m of MODES) btns[m.id].disabled = true; for (const e of sec.querySelectorAll('button,input')) e.disabled = true; for (const e of pinsec.querySelectorAll('button')) e.disabled = true; for (const e of laysec.querySelectorAll('button')) e.disabled = true; for (const e of tbsec.querySelectorAll('button')) e.disabled = true; }
    else { bridge.call('getStatusBar').then(c => { if (alive) render(c); }, () => { if (alive) say('Không đọc được tuỳ chọn hiện tại.', true); }); bridge.call('getUiUsage').then(v => { if (alive) { us = U.normalize(v); renderUsage(); } }, () => {}); bridge.call('getUiTopbar').then(v => { if (alive) { tb = TB.normalize(v); renderTb(); } }, () => { if (alive) sayT('Không đọc được tuỳ chọn thanh trên.', true); }); bridge.call('getSections').then(c => { if (alive) { cfg = SEC.normalize(c); renderSec(); } }, () => { if (alive) sayS('Không đọc được bảng gợi ý.', true); }); }
    return () => { alive = false; if (typeof off === 'function') off(); if (typeof off2 === 'function') off2(); if (typeof off3 === 'function') off3(); for (const f of offs) { if (typeof f === 'function') f(); } };
  };


  // ------------------------------------------------------------------ U3.3 — Thông tin
  // IPC: aboutInfo -> { rows:[{id,label,value}], text } · aboutCopy (main tự chép text do main dựng vào clipboard) · aboutOpenLogDir. Logic ở main/aboutinfo.js.
  CONTENT.about = function (pane) {
    const bridge = window.ytp;
    const mk = (tag, props, text) => { const e = document.createElement(tag); if (props) Object.assign(e, props); if (text != null) e.textContent = text; return e; };
    const root = mk('div', { id: 'aboutPane' });
    root.appendChild(mk('h1', null, 'Thông tin'));
    const table = mk('dl', { id: 'aboutRows', className: 'krows' });
    const btns = mk('div', { className: 'crow', id: 'aboutBtns' });
    const openLog = mk('button', { type: 'button', id: 'aboutOpenLog', className: 'tbtn' }, 'Mở thư mục nhật ký');
    const copy = mk('button', { type: 'button', id: 'aboutCopy', className: 'tbtn primary' }, 'Sao chép thông tin chẩn đoán');
    const tour = mk('button', { type: 'button', id: 'aboutTour', className: 'tbtn' }, 'Xem lại hướng dẫn');
    btns.append(tour, openLog, copy);
    const msg = mk('div', { id: 'aboutMsg', className: 'smsg' }); msg.setAttribute('role', 'status'); msg.setAttribute('aria-live', 'polite');
    root.append(table, btns, mk('div', { className: 'hint' }, 'Thông tin chẩn đoán chỉ gồm phiên bản, hệ thống, màn hình, card đồ hoạ và tên dự án; không chứa khoá luồng, mã ghép nối điện thoại hay mã bản quyền. Gửi cho người hỗ trợ khi cần.'), msg);
    pane.appendChild(root);
    let alive = true, busy = false;
    const say = (t, bad) => { msg.textContent = t || ''; msg.className = 'smsg' + (bad ? ' bad' : ''); };
    const call = async (m, a) => { if (!bridge || typeof bridge.call !== 'function') throw new Error('no bridge'); return bridge.call(m, a || []); };
    function render(r) {
      table.textContent = '';
      const rows = r && Array.isArray(r.rows) ? r.rows : [];
      if (!rows.length) { table.appendChild(mk('dd', null, 'Không đọc được thông tin.')); return; }
      for (const x of rows) { if (!x || typeof x.label !== 'string') continue; const dt = mk('dt', null, x.label), dd = mk('dd', null, String(x.value == null ? '' : x.value)); dd.dataset.row = x.id; table.append(dt, dd); }
    }
    openLog.onclick = async () => { if (busy) return; busy = true; let ok = false; try { ok = (await call('aboutOpenLogDir')) === true; } catch (e) { ok = false; } busy = false; if (alive) say(ok ? 'Đã mở thư mục nhật ký.' : 'Chưa có thư mục nhật ký để mở.', !ok); };
    copy.onclick = async () => { if (busy) return; busy = true; let r = null; try { r = await call('aboutCopy'); } catch (e) { r = null; } busy = false; if (alive) say(r && r.ok ? 'Đã sao chép thông tin chẩn đoán (' + r.chars + ' ký tự). Dán vào tin nhắn gửi người hỗ trợ.' : 'Không sao chép được.', !(r && r.ok)); };
    // UX.12b-3: IPC uiOnboardReplay -> true khi cửa sổ chính nhận (Cài đặt tự đóng để lớp hướng dẫn bấm được) · false khi không chạy được (KARAOKE / đang diễn / không có phần tử để chỉ).
    tour.onclick = async () => { if (busy) return; busy = true; let ok = false; try { ok = (await call('uiOnboardReplay')) === true; } catch (e) { ok = false; } busy = false; if (alive) say(ok ? '' : 'Chưa mở được hướng dẫn. Hãy ở chế độ FULL hoặc SMIX rồi thử lại.', !ok); };
    if (!bridge) { say('Không kết nối được với ứng dụng.', true); openLog.disabled = copy.disabled = tour.disabled = true; }
    else { table.appendChild(mk('dd', null, 'Đang đọc…')); call('aboutInfo').then(r => { if (alive) render(r); }, () => { if (alive) render(null); }); }
    return () => { alive = false; };
  };


  // ------------------------------------------------------------------ UX.5b — Dự án (Tầng 3): Về mặc định
  // Chuyển từ ⚙ Bàn LED sang đây (việc nguy hiểm, hiếm dùng). Mới/Lưu/Mở dự án vẫn ở thanh «Dự án» của cửa sổ chính.
  // Xác nhận 2 bước như cũ: bấm lần 1 nút đỏ «Bấm lần nữa» (3 giây tự bỏ), lần 2 main mới hiện hộp xác nhận và tự sao lưu (settingsReset). Không đụng bộ bài, clip, mẫu, SMIX, Map LED, nhạc (R11).
  CONTENT.project = function (pane) {
    const bridge = window.ytp;
    const mk = (tag, props, text) => { const e = document.createElement(tag); if (props) Object.assign(e, props); if (text != null) e.textContent = text; return e; };
    const root = mk('div', { id: 'projPane' });
    root.appendChild(mk('h1', null, 'Dự án'));
    root.appendChild(mk('p', null, 'Mới / Lưu / Mở dự án nằm ở thanh «Dự án» trên cùng cửa sổ chính (chế độ FULL và SMIX). Mục này gom việc hiếm dùng: hoàn tác lần mở dự án, lưu kèm file, mở lại dự án gần đây và «Về mặc định».'));

    // ---- UX.5c: Hoàn tác mở dự án · Lưu kèm file · Dự án gần đây (dời từ ⚙ Bàn LED). Ở đây chỉ ĐỌC trạng thái và ghi tuỳ chọn «lưu kèm file»;
    // việc chạy thật (hoàn tác, mở lại) nhờ cửa sổ chính qua uiProjectRun để dùng chung hộp xác nhận, tiến độ và thông báo (R3). Không gửi đường dẫn từ đây: main tự tra theo số thứ tự trong danh sách gần đây.
    const call = async (m, a) => { if (!bridge || typeof bridge.call !== 'function') throw new Error('no bridge'); return bridge.call(m, a || []); };
    const when = iso => { const d = new Date(iso); if (typeof iso !== 'string' || !iso || Number.isNaN(d.getTime())) return ''; const z = n => String(n).padStart(2, '0'); return z(d.getDate()) + '/' + z(d.getMonth() + 1) + ' ' + z(d.getHours()) + ':' + z(d.getMinutes()); };
    const file = mk('div', { id: 'projFile' });
    file.appendChild(mk('h2', null, 'Lưu & mở lại'));
    const undoRow = mk('div', { className: 'recrow', id: 'projUndoRow' }); undoRow.hidden = true;
    const undoBtn = mk('button', { type: 'button', id: 'projUndo', className: 'tbtn' }, 'Hoàn tác mở dự án');
    undoBtn.title = 'Đưa bộ bài, lưới clip, mẫu của tôi, thông tin lễ cưới, SMIX và Map LED về như trước lần Mở dự án gần nhất (hỏi xác nhận trước). Thay đổi làm sau đó sẽ mất';
    const undoSub = mk('div', { id: 'projUndoSub', className: 'hint' }, '');
    undoRow.append(undoBtn, undoSub);
    const packBtn = mk('button', { type: 'button', id: 'projPack', className: 'opt' }, 'Lưu kèm file nhạc/clip vào thư mục dự án');
    packBtn.setAttribute('role', 'switch'); packBtn.setAttribute('aria-checked', 'false');
    packBtn.title = 'Khi Lưu dự án: chép các file nhạc/clip đang dùng vào thư mục «media» cạnh file dự án và ghi đường dẫn tương đối. Tốn thêm dung lượng ổ đĩa.';
    const packHint = mk('div', { className: 'hint' }, 'Chép vào thư mục «media» cạnh file .ytp.json để mang sang máy khác không mất file. Tắt = chỉ nhớ đường dẫn.');
    const recHead = mk('h3', { id: 'projRecentHead' }, 'Dự án gần đây'); recHead.hidden = true;
    const recList = mk('div', { id: 'projRecent', className: 'recentlist' }); recList.hidden = true;
    const fmsg = mk('div', { id: 'projFileMsg', className: 'smsg' }); fmsg.setAttribute('role', 'status'); fmsg.setAttribute('aria-live', 'polite');
    file.append(undoRow, packBtn, packHint, recHead, recList, fmsg);
    root.appendChild(file);
    root.appendChild(mk('h2', { id: 'projDangerHead' }, 'Việc nguy hiểm'));
    const row = mk('div', { className: 'recrow' });
    const btn = mk('button', { type: 'button', id: 'projReset', className: 'tbtn' }, 'Về mặc định');
    const sub = mk('div', { id: 'projResetSub', className: 'hint' }, 'Đưa âm thanh, chuyển cảnh, ô T-Bar, Stinger, cỡ màn LED về mặc định (hỏi xác nhận, tự sao lưu trước). Không đụng bộ bài, lưới clip, mẫu của tôi, SMIX, Map LED và nhạc.');
    row.append(btn, sub);
    const msg = mk('div', { id: 'projMsg', className: 'smsg' }); msg.setAttribute('role', 'status'); msg.setAttribute('aria-live', 'polite');
    root.append(row, msg);
    pane.appendChild(root);
    const IDLE = sub.textContent;
    let alive = true, armed = false, running = false, timer = 0;
    const say = (t, bad) => { msg.textContent = t || ''; msg.className = 'smsg' + (bad ? ' bad' : ''); };
    const draw = () => { btn.classList.toggle('warn', armed); btn.textContent = armed ? 'Về mặc định? Bấm lần nữa' : 'Về mặc định'; sub.textContent = armed ? 'Bấm lần nữa để mở hộp xác nhận (3 giây tự bỏ).' : IDLE; };
    const disarm = () => { armed = false; clearTimeout(timer); if (alive) draw(); };
    const text = r => {
      if (!r || typeof r !== 'object') return ['Không thực hiện được, thử lại', true];
      if (r.ok) return [r.nothing ? 'Cài đặt đang là mặc định, không có gì để đặt lại' : 'Đã đưa ' + r.changed + ' cài đặt về mặc định' + (r.backup ? ' (cài đặt cũ lưu ở settings.backup.json)' : ''), false];
      switch (r.reason) {
        case 'CANCEL': return ['', false];
        case 'BUSY': return ['Đang đặt lại, đợi một chút', true];
        case 'BACKUP': return ['Không tạo được bản sao lưu nên chưa đặt lại (kiểm tra quyền ghi, ổ đĩa đầy)', true];
        default: return ['Không thực hiện được, thử lại', true];
      }
    };
    btn.onclick = async () => {
      if (running) return;
      if (!armed) { armed = true; clearTimeout(timer); timer = setTimeout(disarm, 3000); say(''); draw(); return; }
      disarm(); running = true; let r = null;
      try { if (!bridge || typeof bridge.call !== 'function') throw new Error('no bridge'); r = await bridge.call('settingsReset', []); } catch (e) { r = null; }
      running = false;
      if (alive) { const [t, bad] = text(r); say(t, bad); }
    };
    // ---- UX.5c: nạp + vẽ 3 khối «Lưu & mở lại»
    const sayF = (t, bad) => { fmsg.textContent = t || ''; fmsg.className = 'smsg' + (bad ? ' bad' : ''); };
    let pack = false, fbusy = false;
    const drawUndo = u => { const ok = !!u && u.has === true && typeof u.name === 'string' && u.name; undoRow.hidden = !ok; undoSub.textContent = ok ? '«' + u.name + '»' + (when(u.savedAt) ? ' · mở lúc ' + when(u.savedAt) : '') : ''; };
    const drawPack = () => packBtn.setAttribute('aria-checked', String(pack)), classOn = () => packBtn.classList.toggle('on', pack);
    const drawRecent = r => {
      recList.textContent = '';
      const items = Array.isArray(r) ? r.slice(0, 5).map((x, i) => ({ x, i })).filter(o => o.x && typeof o.x.path === 'string' && o.x.path && typeof o.x.name === 'string') : [];
      recHead.hidden = recList.hidden = items.length === 0;
      for (const { x, i } of items) {
        const b = mk('button', { type: 'button', className: 'opt' }); b.dataset.index = String(i);
        b.title = 'Mở lại dự án này (hỏi xác nhận trước): ' + x.path;
        b.append(mk('b', null, x.name), mk('span', null, x.path));   // textContent: tên/đường dẫn lạ không chèn được HTML
        b.onclick = () => run('open', i);
        recList.appendChild(b);
      }
    };
    async function run(kind, index) {
      if (fbusy) return; fbusy = true; let ok = false;
      try { ok = (await call('uiProjectRun', kind === 'open' ? [kind, index] : [kind])) === true; } catch (e) { ok = false; }
      fbusy = false;
      if (alive && !ok) sayF('Chưa chạy được. Việc này chỉ có ở chế độ FULL hoặc SMIX — hãy chuyển chế độ rồi thử lại.', true);
    }
    undoBtn.onclick = () => run('undo');
    packBtn.onclick = async () => {
      if (fbusy) return; fbusy = true; let v = null;
      try { v = await call('setProjectPack', [!pack]); } catch (e) { v = null; }
      fbusy = false; if (typeof v === 'boolean') pack = v; if (alive) { drawPack(); classOn(); }
    };
    (async () => {
      let u = null, p = null, r = null;
      try { u = await call('projectUndoInfo'); } catch (e) { /* giữ ẩn */ }
      try { p = await call('getProjectPack'); } catch (e) { /* giữ mặc định: tắt */ }
      try { r = await call('projectRecent'); } catch (e) { /* giữ ẩn */ }
      if (!alive) return;
      pack = p === true; drawUndo(u); drawPack(); classOn(); drawRecent(r);
    })();
    if (!bridge) { say('Không kết nối được với ứng dụng.', true); btn.disabled = true; undoBtn.disabled = true; packBtn.disabled = true; }
    return () => { alive = false; clearTimeout(timer); };
  };

  // ------------------------------------------------------------------ UX.4c — Ghi hình & Phát trực tiếp (Tầng 3)
  // Chỉ là lối vào: 3 nút nhờ cửa sổ chính mở đúng các hộp có sẵn (thư mục, bitrate, khoá luồng, thời lượng đệm vẫn nằm trong các hộp đó, không có bản sao thứ hai).
  // IPC: uiOpenDialog('rec' | 'replay' | 'live') -> true khi cửa sổ chính nhận (Cài đặt tự đóng để hộp bấm được) · false khi không mở được (ví dụ đang KARAOKE).
  CONTENT.rec = function (pane) {
    const bridge = window.ytp;
    const mk = (tag, props, text) => { const e = document.createElement(tag); if (props) Object.assign(e, props); if (text != null) e.textContent = text; return e; };
    const root = mk('div', { id: 'recPane' });
    root.appendChild(mk('h1', null, 'Ghi hình & Phát trực tiếp'));
    root.appendChild(mk('p', null, 'Mở các hộp cài đặt ghi hình, phát lại và phát trực tiếp của cửa sổ chính. Bấm nút thì cửa sổ Cài đặt đóng lại và hộp tương ứng hiện ra ở cửa sổ chính; việc bắt đầu ghi hay phát vẫn do bạn bấm trong hộp đó.'));
    const items = [
      ['rec', 'recOpenRec', 'Ghi hình…', 'Thư mục lưu, chất lượng (Mb/giây), tự cắt file theo số phút, bắt đầu/dừng ghi.'],
      ['replay', 'recOpenReplay', 'Phát lại…', 'Số giây giữ lại, tốc độ chiếu lại chậm, chiếu lại vài giây vừa qua của màn LED.'],
      ['live', 'recOpenLive', 'Phát trực tiếp…', 'Khoá luồng YouTube (lưu mã hoá trên máy), bitrate, bắt đầu/dừng phát. Cần ffmpeg.']
    ];
    const list = mk('div', { id: 'recItems', className: 'recitems' });
    const btns = [];
    for (const [name, id, label, sub] of items) {
      const row = mk('div', { className: 'recrow' });
      const b = mk('button', { type: 'button', id, className: 'tbtn primary' }, label); b.dataset.dlg = name; btns.push(b);
      row.append(b, mk('div', { className: 'hint' }, sub));
      list.appendChild(row);
    }
    const msg = mk('div', { id: 'recMsg', className: 'smsg' }); msg.setAttribute('role', 'status'); msg.setAttribute('aria-live', 'polite');
    root.append(list, msg, mk('div', { className: 'hint' }, 'Các hộp này cũng mở được từ menu LED ▾ của Bàn LED. Khi đang ghi hay phát trực tiếp, đèn ● GHI / ● LIVE hiện ngoài mặt; bấm đèn là dừng (có hỏi lại).'));
    pane.appendChild(root);
    let alive = true, busy = false;
    const say = (t, bad) => { msg.textContent = t || ''; msg.className = 'smsg' + (bad ? ' bad' : ''); };
    const call = async (m, a) => { if (!bridge || typeof bridge.call !== 'function') throw new Error('no bridge'); return bridge.call(m, a || []); };
    for (const b of btns) b.onclick = async () => {
      if (busy) return; busy = true; let ok = false;
      try { ok = (await call('uiOpenDialog', [b.dataset.dlg])) === true; } catch (e) { ok = false; }
      busy = false;
      if (alive && !ok) say('Chưa mở được hộp này. Hộp chỉ có ở chế độ FULL hoặc SMIX — hãy chuyển chế độ rồi thử lại.', true);
    };
    if (!bridge) { say('Không kết nối được với ứng dụng.', true); for (const b of btns) b.disabled = true; }
    return () => { alive = false; };
  };

  const $ = id => document.getElementById(id);
  const menu = $('menu'), pane = $('pane');
  const norm = id => (SECTIONS.some(s => s.id === id) ? id : SECTIONS[0].id);
  let cur = null, cleanup = null;

  function drawMenu() {
    menu.textContent = '';
    for (const s of SECTIONS) {
      const b = document.createElement('button');
      b.className = 'mi'; b.type = 'button'; b.dataset.sec = s.id; b.setAttribute('role', 'tab');
      b.id = 'tab-' + s.id; b.setAttribute('aria-selected', 'false'); b.setAttribute('aria-controls', 'pane'); b.tabIndex = -1;
      const t = document.createElement('span'); t.textContent = s.label; b.appendChild(t);
      if (!CONTENT[s.id]) { const k = document.createElement('span'); k.className = 'soon'; k.textContent = 'Sắp có'; b.appendChild(k); }
      b.onclick = () => select(s.id);
      menu.appendChild(b);
    }
  }
  function select(id) {
    id = norm(id); cur = id;
    if (cleanup) { try { cleanup(); } catch (e) { /* bỏ qua */ } cleanup = null; }   // rời mục cũ: huỷ đăng ký sự kiện
    for (const b of menu.querySelectorAll('.mi')) { const on = b.dataset.sec === id; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; }
    const s = SECTIONS.find(x => x.id === id);
    pane.textContent = ''; pane.setAttribute('aria-labelledby', 'tab-' + id); pane.dataset.sec = id;
    if (CONTENT[id]) { const off = CONTENT[id](pane); cleanup = typeof off === 'function' ? off : null; return; }
    const h = document.createElement('h1'); h.textContent = s.label; pane.appendChild(h);
    const p = document.createElement('p'); p.textContent = 'Mục này đang được hoàn thiện, sẽ có ở bản cập nhật sau.'; pane.appendChild(p);
    const k = document.createElement('span'); k.className = 'badge'; k.id = 'soonBadge'; k.textContent = 'Sắp có'; pane.appendChild(k);
  }
  window.SettingsUI.select = select;

  // mũi tên lên/xuống đổi mục khi đang đứng ở menu
  menu.addEventListener('keydown', e => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const i = SECTIONS.findIndex(s => s.id === cur), n = SECTIONS.length;
    const j = (i + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
    select(SECTIONS[j].id); const b = menu.querySelector('[data-sec="' + SECTIONS[j].id + '"]'); b && b.focus();
  });
  $('close').onclick = () => window.close();
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); window.close(); } });
  window.addEventListener('hashchange', () => select(location.hash.slice(1)));   // main đổi mục khi cửa sổ đã mở

  drawMenu();
  select(location.hash.slice(1));
})();

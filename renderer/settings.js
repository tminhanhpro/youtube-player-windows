'use strict';
// U1.1 — khung cửa sổ Cài đặt: menu trái 9 mục, mục chưa làm hiện "Sắp có". Các giai đoạn sau cắm nội dung vào CONTENT[id].
// U1.2 — mục "Kích thước đầu ra" (CONTENT.size): chỉ là vỏ giao diện, dùng đúng IPC hiện có getLedOutput / setLedSize (logic ở main/outputs.js).
(function () {
  // Danh sách mục khớp main/settingswin.js (SECTIONS). Test settingswin-test.js kiểm hai danh sách giống nhau.
  const SECTIONS = [
    { id: 'size', label: 'Kích thước đầu ra', ready: true, stage: 'U1.2' },
    { id: 'wings', label: 'Chế độ cánh gà', ready: true, stage: 'U5.3' },
    { id: 'mapping', label: 'Mapping', ready: true, stage: 'U6.7' },
    { id: 'gpu', label: 'Card đồ hoạ', ready: true, stage: 'U18.1' },
    { id: 'remote', label: 'Điều khiển điện thoại', ready: true, stage: 'U16.3b' },
    { id: 'hotkeys', label: 'Phím tắt', ready: true, stage: 'U17.3c' },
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

    // ---- S9.2d: Bố cục KARAOKE Mới / Cổ điển (IPC: getKarLayout / karNewSet; sự kiện 'kar-layout')
    const kar = mk('div', { id: 'karPane' }), karOpts = mk('div', { className: 'opts' }); karOpts.setAttribute('role', 'radiogroup'); karOpts.setAttribute('aria-label', 'Bố cục KARAOKE');
    const karMsg = mk('div', { id: 'karMsg', className: 'smsg' }); karMsg.setAttribute('role', 'status');
    const KAR = [['classic', 'Cổ điển'], ['new', 'Mới (mặc định): Tìm bài · Playlist · Program']];
    const karShow = v => { for (const [i, el] of [...karOpts.children].entries()) { const sel = KAR[i][0] === (v === 'classic' ? 'classic' : 'new'); el.setAttribute('aria-checked', String(sel)); el.className = 'opt' + (sel ? ' on' : ''); el.textContent = (sel ? '✓ ' : '') + KAR[i][1]; } };
    for (const [id] of KAR) {
      const b = mk('button', { type: 'button', className: 'opt', id: 'kar-' + id }); b.setAttribute('role', 'radio'); karOpts.appendChild(b);
      b.onclick = async () => { if (!bridge) return; try { await bridge.call('karNewSet', [id === 'new']); karShow(id); karMsg.textContent = 'Đã lưu.'; karMsg.className = 'smsg'; } catch (e) { karMsg.textContent = 'Không lưu được.'; karMsg.className = 'smsg bad'; } };
    }
    karShow('new');
    kar.append(mk('h2', null, 'Bố cục KARAOKE'), mk('p', null, 'Áp dụng khi ở chế độ KARAOKE và cửa sổ rộng từ 1280 px.'), karOpts, karMsg);
    root.appendChild(kar);
    if (bridge) Promise.resolve(bridge.call('getKarLayout')).then(v => { if (alive) karShow(v); }, () => {});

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


  // ------------------------------------------------------------------ U16.3b — Điều khiển điện thoại (Tầng 3)
  // IPC (logic ở main/remotecfg.js + main/main.js): remoteGet · remoteSet({enabled?,host?,port?}) · remoteRescan · remoteNewPin('operator'|'admin') · remoteDisconnectAll.
  // Mọi lệnh trả trạng thái đầy đủ { cfg, on, host, port, clients, error, adapters[], picked, url, qr, pins }. PIN mặc định che (••••••), bấm «Hiện PIN» mới thấy.
  // Việc có thể làm gián đoạn buổi diễn (tắt Remote khi đang có điện thoại nối, Ngắt tất cả) cần bấm lần nữa trong 3 giây.
  CONTENT.remote = function (pane) {
    const bridge = window.ytp;
    const mk = (tag, props, text) => { const e = document.createElement(tag); if (props) Object.assign(e, props); if (text != null) e.textContent = text; return e; };
    const root = mk('div', { id: 'remPane' });
    root.appendChild(mk('h1', null, 'Điều khiển điện thoại'));
    const onBtn = mk('button', { type: 'button', className: 'opt', id: 'remOn' }); onBtn.setAttribute('role', 'switch'); onBtn.setAttribute('aria-checked', 'false');
    const status = mk('div', { id: 'remStatus', className: 'note' }); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    const clients = mk('div', { id: 'remClients', className: 'hint' }, 'Đang kết nối: 0 thiết bị');
    const hostSel = mk('select', { id: 'remHost' }); hostSel.setAttribute('aria-label', 'Địa chỉ mạng LAN');
    const portIn = mk('input', { id: 'remPort', type: 'text', inputMode: 'numeric', maxLength: 5, placeholder: 'Tự chọn', autocomplete: 'off' }); portIn.setAttribute('aria-label', 'Cổng (1024–65535, để trống = tự chọn)');
    const portApply = mk('button', { type: 'button', id: 'remPortApply', className: 'tbtn primary' }, 'Áp dụng cổng');
    const rescan = mk('button', { type: 'button', id: 'remRescan', className: 'tbtn' }, 'Quét lại mạng');
    const pinOp = mk('b', { id: 'remPinOp' }), pinAd = mk('b', { id: 'remPinAd' });
    const showPins = mk('button', { type: 'button', id: 'remShowPins', className: 'tbtn' }, 'Hiện PIN');
    const newOp = mk('button', { type: 'button', id: 'remNewOp', className: 'tbtn' }, 'Đổi PIN Operator'), newAd = mk('button', { type: 'button', id: 'remNewAd', className: 'tbtn' }, 'Đổi PIN Admin');
    const kick = mk('button', { type: 'button', id: 'remKick', className: 'tbtn warn' }, 'Ngắt tất cả');
    const qr = mk('img', { id: 'remQr', alt: 'Mã QR để điện thoại vào', hidden: true }), url = mk('div', { id: 'remUrl', className: 'hint' });
    const btBox = mk('div', { id: 'remBt' });
    const msg = mk('div', { id: 'remMsg', className: 'smsg' }); msg.setAttribute('role', 'status'); msg.setAttribute('aria-live', 'polite');
    const row = (...k) => { const r = mk('div', { className: 'crow' }); r.append(...k); return r; };
    root.append(onBtn, status, clients,
      mk('h2', null, 'Địa chỉ và cổng'), row(mk('label', { htmlFor: 'remHost' }, 'Mạng:'), hostSel, rescan), row(mk('label', { htmlFor: 'remPort' }, 'Cổng:'), portIn, portApply),
      mk('div', { className: 'hint' }, 'Để «Tự chọn» là đủ cho đa số máy. Chọn tay khi máy có nhiều mạng (Wi-Fi + dây, hoặc mạng ảo). Cổng tự chọn nằm trong 8080–8099.'),
      mk('h2', null, 'PIN vào bằng điện thoại'), row(mk('span', null, 'Operator (điều khiển phát):'), pinOp), row(mk('span', null, 'Admin (Mapping, cấu hình):'), pinAd), row(showPins, newOp, newAd),
      mk('div', { className: 'hint' }, 'Mở địa chỉ bên dưới trên điện thoại không kèm mã, rồi nhập PIN. Quét QR thì vào ngay với quyền Operator.'),
      mk('h2', null, 'Mã QR'), qr, url, row(kick),
      mk('div', { className: 'hint' }, '«Ngắt tất cả» cắt mọi điện thoại đang nối và đổi mã QR; điện thoại phải quét lại hoặc nhập PIN.'),
      mk('h2', null, 'Bluetooth (khi Wi-Fi kém)'), btBox, msg);
    pane.appendChild(root);

    let alive = true, busy = false, st = null, reveal = false, optKey = '', btKey = '', armed = '', armTimer = null, timer = null;
    const say = (t, bad) => { msg.textContent = t || ''; msg.className = 'smsg' + (bad ? ' bad' : ''); };
    const call = async (m, a) => { if (!bridge || typeof bridge.call !== 'function') throw new Error('no bridge'); return bridge.call(m, a || []); };
    const ERR = {
      NO_NETWORK: 'Không thấy mạng Wi-Fi/LAN để mở cổng. Hãy kết nối mạng rồi bấm «Quét lại mạng».',
      PORT_BUSY: 'Cổng này đang bị chương trình khác dùng nên Remote chưa bật được. Chọn cổng khác hoặc để trống (tự chọn).',
      ERROR: 'Không mở được cổng cho điện thoại. Thử «Quét lại mạng» hoặc đổi cổng.'
    };
    const arm = (key, text, btn, label) => { armed = key; btn.textContent = text; clearTimeout(armTimer); armTimer = setTimeout(() => { armed = ''; btn.textContent = label; }, 3000); };
    function render(r) {
      if (!r || typeof r !== 'object') { status.textContent = 'Không đọc được trạng thái Remote.'; return; }
      st = r;
      const on = r.cfg ? r.cfg.enabled !== false : !!r.on;
      onBtn.setAttribute('aria-checked', String(on)); onBtn.className = 'opt' + (on ? ' on' : ''); onBtn.textContent = (on ? '✓ ' : '') + 'Remote: ' + (on ? 'Bật' : 'Tắt');
      let t;
      if (!on) t = 'Remote đang tắt: máy tính không nghe điện thoại nào. Cửa sổ của ứng dụng vẫn chạy bình thường.';
      else if (r.error) t = ERR[r.error] || ERR.ERROR;
      else if (r.on) t = 'Đang nghe ở ' + r.url + (r.picked && r.picked.lost ? ' (địa chỉ đã chọn không còn, đang dùng địa chỉ tự chọn)' : '');
      else t = 'Chưa nghe.';
      status.textContent = t; status.className = 'note' + (on && (r.error || !r.on) ? ' warn' : '');
      clients.textContent = 'Đang kết nối: ' + (r.on ? Number(r.clients) || 0 : 0) + ' thiết bị';
      const ads = Array.isArray(r.adapters) ? r.adapters : [], chosen = r.cfg && r.cfg.host ? r.cfg.host : '';
      const key = JSON.stringify([ads.map(a => a.id), chosen]);
      if (key !== optKey && document.activeElement !== hostSel) {
        optKey = key; hostSel.textContent = '';
        hostSel.appendChild(mk('option', { value: '' }, 'Tự chọn (khuyên dùng)' + (r.picked && r.picked.ip ? ' — ' + r.picked.ip : '')));
        for (const a of ads) hostSel.appendChild(mk('option', { value: a.ip }, a.label));
        if (chosen && !ads.some(a => a.ip === chosen)) hostSel.appendChild(mk('option', { value: chosen }, chosen + ' (không còn trên máy)'));
        hostSel.value = chosen;
      }
      if (document.activeElement !== portIn) portIn.value = r.cfg && r.cfg.port ? String(r.cfg.port) : '';
      const pins = r.pins || {};
      pinOp.textContent = reveal ? String(pins.operator || '') : '••••••'; pinAd.textContent = reveal ? String(pins.admin || '') : '••••••'; showPins.textContent = reveal ? 'Ẩn PIN' : 'Hiện PIN';
      if (r.on && r.qr) { if (qr.getAttribute('src') !== r.qr) qr.src = r.qr; qr.hidden = false; url.textContent = r.url; } else { qr.hidden = true; qr.removeAttribute('src'); url.textContent = r.on ? '' : 'Bật Remote để có mã QR.'; }
      kick.disabled = !r.on; rescan.disabled = false;
      renderBt(r.bt);
    }
    // U16.4: Bluetooth — địa chỉ riêng + QR cho từng bộ điều hợp Bluetooth, kèm hướng dẫn 4 bước (ghép đôi / chia sẻ / tham gia mạng cá nhân / quét lại). Không viết driver.
    function renderBt(bt) {
      const items = bt && Array.isArray(bt.items) ? bt.items : [], guide = bt && Array.isArray(bt.guide) ? bt.guide : [];
      const key = JSON.stringify([items.map(x => [x.ip, x.listening, !!x.qr, x.url]), guide.length]);
      if (key === btKey) return; btKey = key; btBox.textContent = '';
      if (!items.length) btBox.appendChild(mk('div', { id: 'remBtNone', className: 'note' }, 'Chưa thấy bộ điều hợp mạng Bluetooth. Làm theo 4 bước dưới đây, rồi bấm «Quét lại mạng».'));
      for (const x of items) {
        const box = mk('div', { className: 'btitem' }); box.dataset.ip = x.ip;
        box.appendChild(mk('div', { className: 'note' }, x.name + ' — ' + x.url + (x.listening ? '' : ' (chưa nghe ở địa chỉ này: bật Remote hoặc bấm «Quét lại mạng»)')));
        if (x.qr) box.appendChild(mk('img', { className: 'btqr', src: x.qr, alt: 'Mã QR Bluetooth ' + x.ip }));
        btBox.appendChild(box);
      }
      if (guide.length) { const ol = mk('ol', { id: 'remBtGuide', className: 'hint' }); for (const t of guide) ol.appendChild(mk('li', null, String(t))); btBox.appendChild(ol); }
    }
    async function act(fn, okText) {
      if (busy) return null; busy = true; let r = null;
      try { r = await fn(); } catch (e) { r = null; }
      busy = false;
      if (!alive) return r;
      if (!r) { say('Không thực hiện được. Thử lại sau.', true); return null; }
      render(r);
      if (r.ok === false) say(r.error ? ERR[r.error] || ERR.ERROR : 'Không thực hiện được.', true); else say(okText || '');
      return r;
    }
    onBtn.onclick = () => {
      const turningOff = onBtn.getAttribute('aria-checked') === 'true';
      if (turningOff && st && st.on && Number(st.clients) > 0 && armed !== 'off') { arm('off', 'Đang có ' + st.clients + ' điện thoại nối — bấm lần nữa để tắt', onBtn, onBtn.textContent); return; }
      armed = ''; act(() => call('remoteSet', [{ enabled: !turningOff }]), turningOff ? 'Đã tắt Remote.' : 'Đã bật Remote.');
    };
    hostSel.onchange = () => act(() => call('remoteSet', [{ host: hostSel.value }]), hostSel.value ? 'Đã chọn địa chỉ ' + hostSel.value + '.' : 'Đã đặt tự chọn địa chỉ.');
    portApply.onclick = () => {
      const raw = portIn.value.trim();
      if (raw !== '' && !(/^\d{1,5}$/.test(raw) && Number(raw) >= 1024 && Number(raw) <= 65535)) { say('Cổng phải từ 1024 đến 65535, hoặc để trống để tự chọn.', true); return; }
      act(() => call('remoteSet', [{ port: raw === '' ? 0 : Number(raw) }]), raw === '' ? 'Đã đặt tự chọn cổng.' : 'Đã đổi cổng sang ' + raw + '.');
    };
    portIn.onkeydown = e => { if (e.key === 'Enter') portApply.onclick(); };
    rescan.onclick = () => act(() => call('remoteRescan', []), 'Đã quét lại mạng.');
    showPins.onclick = () => { reveal = !reveal; render(st); };
    newOp.onclick = () => act(() => call('remoteNewPin', ['operator']), 'Đã đổi PIN Operator.');
    newAd.onclick = () => act(() => call('remoteNewPin', ['admin']), 'Đã đổi PIN Admin. Phiên Admin trên điện thoại bị thu hồi.');
    kick.onclick = () => {
      if (armed !== 'kick') { arm('kick', 'Bấm lần nữa để ngắt tất cả', kick, 'Ngắt tất cả'); return; }
      armed = ''; clearTimeout(armTimer); kick.textContent = 'Ngắt tất cả'; act(() => call('remoteDisconnectAll', []), 'Đã ngắt mọi điện thoại và đổi mã QR.');
    };
    if (!bridge) { say('Không kết nối được với ứng dụng.', true); for (const e of root.querySelectorAll('button,input,select')) e.disabled = true; status.textContent = ''; }
    else {
      call('remoteGet').then(r => { if (alive) render(r); }, () => { if (alive) say('Không đọc được trạng thái Remote.', true); });
      timer = setInterval(() => { if (busy || !alive || (typeof document !== 'undefined' && document.hidden)) return; call('remoteGet').then(r => { if (alive && !busy) render(r); }, () => {}); }, 2500);
    }
    return () => { alive = false; clearInterval(timer); clearTimeout(armTimer); };
  };


  // ------------------------------------------------------------------ U18.1 — Card đồ hoạ (GPU)
  // U18.1 (chỉ ĐỌC): liệt kê card + dung lượng + % tải (IPC gpuList, logic ở main/gpulist.js).
  // U18.2: ưu tiên GPU của Windows (IPC gpuPrefGet / gpuPrefSet / gpuPrefRestart, logic ở main/gpupref.js). Lưu rồi ghi registry; cần KHỞI ĐỘNG LẠI app mới có tác dụng.
  // gpuList -> { ok, gpus:[{ n, name, mb, capped, memText, pct }], text, reason? } — pct lấy từ bộ đo của thanh trạng thái (null = «—»).
  CONTENT.gpu = function (pane) {
    const bridge = window.ytp;
    const mk = (tag, props, text) => { const e = document.createElement(tag); if (props) Object.assign(e, props); if (text != null) e.textContent = text; return e; };
    const root = mk('div', { id: 'gpuPane' });
    root.appendChild(mk('h1', null, 'Card đồ hoạ'));
    root.appendChild(mk('p', null, 'Các card đồ hoạ Windows nhìn thấy trên máy này, kèm dung lượng bộ nhớ và mức tải hiện tại. Phía dưới có thể đặt ưu tiên card của Windows cho app này.'));
    const list = mk('div', { id: 'gpuList', className: 'gpulist' }); list.setAttribute('aria-live', 'polite');
    const btns = mk('div', { className: 'crow', id: 'gpuBtns' });
    const refresh = mk('button', { type: 'button', id: 'gpuRefresh', className: 'tbtn' }, 'Làm mới');
    btns.appendChild(refresh);
    const msg = mk('div', { id: 'gpuMsg', className: 'smsg' }); msg.setAttribute('role', 'status'); msg.setAttribute('aria-live', 'polite');
    root.append(list, btns, mk('div', { className: 'hint' }, 'Mức tải (%) lấy từ bộ đếm của Windows và cũng là số hiện ở thanh trạng thái dưới đáy cửa sổ chính; máy không đọc được thì hiện «—». Windows chỉ báo tối đa khoảng 4 GB cho mỗi card nên card từ 4 GB trở lên hiện «≥ 4.095 MB». Việc ghép số % với từng card theo thứ tự là gần đúng; máy có hai card nên đối chiếu thêm với Trình quản lý tác vụ.'), msg);
    // ---- U18.2: ưu tiên card của Windows
    root.appendChild(mk('h2', null, 'Ưu tiên card của Windows'));
    const opt = (v, t) => mk('option', { value: v }, t);
    const rRow = mk('div', { className: 'crow' }), dRow = mk('div', { className: 'crow' });
    const rSel = mk('select', { id: 'gpuRender' }); rSel.setAttribute('aria-label', 'Dựng hình (cả app, gồm cửa sổ Output)');
    rSel.append(opt('auto', 'Tự động (để Windows quyết định)'), opt('high', 'Hiệu năng cao'), opt('saving', 'Tiết kiệm điện'));
    const dSel = mk('select', { id: 'gpuDecode' }); dSel.setAttribute('aria-label', 'Giải mã video');
    dSel.append(opt('auto', 'Tự động'), opt('off', 'Tắt giải mã bằng phần cứng'));
    rRow.append(mk('label', { htmlFor: 'gpuRender' }, 'Dựng hình: '), rSel); dRow.append(mk('label', { htmlFor: 'gpuDecode' }, 'Giải mã video: '), dSel);
    const pBtns = mk('div', { className: 'crow', id: 'gpuPrefBtns' });
    const apply = mk('button', { type: 'button', id: 'gpuApply', className: 'tbtn' }, 'Áp dụng');
    const restart = mk('button', { type: 'button', id: 'gpuRestart', className: 'tbtn' }, 'Khởi động lại app'); restart.hidden = true;
    pBtns.append(apply, restart);
    const pMsg = mk('div', { id: 'gpuPrefMsg', className: 'smsg' }); pMsg.setAttribute('role', 'status'); pMsg.setAttribute('aria-live', 'polite');
    const pState = mk('div', { id: 'gpuPrefState', className: 'hint' });
    root.append(rRow, dRow, pBtns, pMsg, pState, mk('div', { className: 'hint' }, 'Windows chỉ đổi card cho một ứng dụng lúc ứng dụng mở, và app này dùng MỘT tiến trình đồ hoạ chung — nên «Dựng hình» áp cho cả app (gồm cửa sổ Output), không riêng Output, và phải khởi động lại app mới có tác dụng. «Tự động» = bỏ ưu tiên riêng, Windows tự chọn. Việc này giống Cài đặt Windows → Hệ thống → Màn hình → Đồ hoạ; chỉ có tác dụng với bản .exe đã đóng gói. «Tắt giải mã bằng phần cứng» dùng khi video đen hoặc giật trên một số card; cũng cần khởi động lại.'));
    pane.appendChild(root);
    let alive = true, busy = false, timer = null;
    const say = (t, bad) => { msg.textContent = t || ''; msg.className = 'smsg' + (bad ? ' bad' : ''); };
    const call = async (m, a) => { if (!bridge || typeof bridge.call !== 'function') throw new Error('no bridge'); return bridge.call(m, a || []); };
    const REASON = { PLATFORM: 'Chỉ đọc được danh sách card đồ hoạ trên Windows.', UNREADABLE: 'Không đọc được danh sách card đồ hoạ (Windows không trả lời). Bấm «Làm mới» để thử lại.', NONE: 'Windows không báo card đồ hoạ nào.' };
    function render(v) {
      list.textContent = '';
      const gpus = v && v.ok && Array.isArray(v.gpus) ? v.gpus : [];
      if (!gpus.length) { say(REASON[v && v.reason] || REASON.UNREADABLE, true); return; }
      say('');
      for (const g of gpus) {
        if (!g || typeof g.name !== 'string') continue;
        const row = mk('div', { className: 'gpurow' }); row.dataset.n = String(g.n);
        const title = mk('div', { className: 'gpuname' }, 'GPU ' + g.n + ': ' + g.name);
        const mem = mk('div', { className: 'gpumem' }, g.memText ? 'Bộ nhớ: ' + g.memText : 'Bộ nhớ: không rõ'); mem.dataset.role = 'mem';
        const use = mk('div', { className: 'gpuuse' }, 'Mức tải: ' + (typeof g.pct === 'number' ? g.pct + '%' : '—')); use.dataset.role = 'use';
        row.append(title, mem, use); list.appendChild(row);
      }
    }
    async function load(manual) {
      if (busy) return; busy = true; refresh.disabled = true;
      let v = null; try { v = await call('gpuList'); } catch (e) { v = null; }
      busy = false; if (!alive) return; refresh.disabled = false;
      render(v); if (manual && v && v.ok) say('Đã làm mới.');
    }
    // ---- U18.2: logic ô ưu tiên
    let prefSaved = null, prefBusy = false;
    const pSay = (t, bad) => { pMsg.textContent = t || ''; pMsg.className = 'smsg' + (bad ? ' bad' : ''); };
    const RL = { auto: 'Tự động', high: 'Hiệu năng cao', saving: 'Tiết kiệm điện' }, DL = { auto: 'Tự động', off: 'Tắt giải mã bằng phần cứng' };
    const REG_WHY = { PLATFORM: 'Chỉ ghi được ưu tiên card trên Windows.', DEV: 'Đang chạy từ mã nguồn (npm start): chưa ghi ưu tiên của Windows để không ảnh hưởng mọi ứng dụng Electron khác. Ô «Giải mã video» vẫn có tác dụng.', NOEXE: 'Không xác định được đường dẫn file .exe của app.', REG: 'Windows không cho ghi ưu tiên card (thử chạy app bằng quyền người dùng bình thường rồi áp dụng lại).' };
    function showPref(v) {
      if (!v || !v.pref) { pState.textContent = 'Không đọc được ưu tiên card hiện tại.'; apply.disabled = true; return; }
      prefSaved = v.pref; rSel.value = v.pref.render; dSel.value = v.pref.decode;
      rSel.disabled = !v.canRegistry; apply.disabled = false;
      const reg = v.registry === 'high' ? 'Hiệu năng cao' : v.registry === 'saving' ? 'Tiết kiệm điện' : v.registry === 'other' ? 'giá trị khác' : v.registry === 'none' ? 'chưa đặt (Tự động)' : null;
      pState.textContent = 'Đã lưu: Dựng hình «' + RL[v.pref.render] + '» · Giải mã video «' + DL[v.pref.decode] + '».' + (reg ? ' Windows đang ghi cho app này: ' + reg + '.' : '') + (!v.canRegistry && v.reason ? ' ' + (REG_WHY[v.reason] || '') : '');
      restart.hidden = !v.needsRestart;
      if (v.needsRestart) pSay('Cần khởi động lại app để áp dụng.');
    }
    async function loadPref() {
      let v = null; try { v = await call('gpuPrefGet'); } catch (e) { v = null; }
      if (alive) showPref(v);
    }
    apply.onclick = async () => {
      if (prefBusy) return; prefBusy = true; apply.disabled = true; pSay('');
      let r = null; try { r = await call('gpuPrefSet', [{ render: rSel.value, decode: dSel.value }]); } catch (e) { r = null; }
      prefBusy = false; if (!alive) return; apply.disabled = false;
      if (!r || !r.ok) { pSay('Không lưu được cài đặt card đồ hoạ.', true); return; }
      await loadPref();
      if (r.regOk === false) pSay('Đã lưu, nhưng chưa ghi được ưu tiên của Windows. ' + (REG_WHY[r.regReason] || ''), true);
      else pSay(r.needsRestart ? (r.note || 'Đã lưu. Cần khởi động lại app để áp dụng.') : 'Đã lưu. Không có gì cần đổi.');
    };
    restart.onclick = async () => {
      if (prefBusy) return; prefBusy = true; restart.disabled = true;
      let r = null; try { r = await call('gpuPrefRestart'); } catch (e) { r = null; }
      prefBusy = false; if (!alive) return; restart.disabled = false;
      if (r && r.ok) { pSay('Đang khởi động lại…'); return; }
      const WHY = { DIRTY: 'Dự án đang chưa lưu: hãy lưu dự án (Ctrl+S) rồi bấm lại.', REC: 'Đang ghi hình: dừng ghi rồi bấm lại.', LIVE: 'Đang phát trực tiếp: dừng phát rồi bấm lại.' };
      pSay((r && WHY[r.reason]) || 'Không khởi động lại được. Hãy đóng và mở lại app bằng tay.', true);
    };
    refresh.onclick = () => load(true);
    if (!bridge) { say('Không kết nối được với ứng dụng.', true); refresh.disabled = true; apply.disabled = true; rSel.disabled = true; dSel.disabled = true; }
    else { list.appendChild(mk('div', { className: 'hint' }, 'Đang đọc…')); load(false); loadPref(); timer = setInterval(() => { if (!document.hidden) load(false); }, 4000); }   // mức tải đổi theo thời gian; danh sách card main nhớ lại nên không chạy PowerShell lại
    return () => { alive = false; if (timer) clearInterval(timer); };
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
    const lic = mk('button', { type: 'button', id: 'aboutLicense', className: 'tbtn' }, 'Bản quyền…');
    lic.onclick = () => { window.ytp.call('licenseOpen', []); };   // U21.1
    btns.append(tour, openLog, copy, lic);
    const msg = mk('div', { id: 'aboutMsg', className: 'smsg' }); msg.setAttribute('role', 'status'); msg.setAttribute('aria-live', 'polite');
    // U19.3: địa chỉ trang hỗ trợ (để trống = ẩn nút «Hỗ trợ»).
    const sup = mk('input', { type: 'text', id: 'supportUrl', maxLength: 500, placeholder: 'https://zalo.me/…' });
    const supSave = mk('button', { type: 'button', id: 'supportSave', className: 'tbtn' }, 'Lưu');
    const supRow = mk('div', { className: 'crow' }); supRow.append(mk('label', { htmlFor: 'supportUrl' }, 'Địa chỉ trang hỗ trợ'), sup, supSave);
    supSave.onclick = async () => { let r = null; try { r = await call('supportSet', [sup.value]); } catch (e) { r = null; } if (!alive) return; if (r && r.ok) sup.value = r.url; say(r && r.ok ? (r.url ? 'Đã lưu địa chỉ hỗ trợ.' : 'Đã xoá địa chỉ, nút «Hỗ trợ» được ẩn.') : 'Chỉ nhận địa chỉ https (ví dụ zalo.me/…, m.me/…).', !(r && r.ok)); };
    // U20.3: cập nhật.
    const upUrl = mk('input', { type: 'text', id: 'updateUrl', maxLength: 500, placeholder: 'https://github.com/<tài khoản>/<kho>/releases/latest/download/latest.json' });
    const upBtn = mk('button', { type: 'button', id: 'updateCheck', className: 'tbtn' }, 'Kiểm tra cập nhật');
    const upState = mk('div', { id: 'updateState', className: 'hint' }, 'Chưa kiểm tra');
    const upRow = mk('div', { className: 'crow' }); upRow.append(mk('label', { htmlFor: 'updateUrl' }, 'Địa chỉ latest.json'), upUrl, upBtn);
    // nút cài chỉ hiện khi có bản mới
    const UP = { NO_URL: 'Nhập địa chỉ https của latest.json.', NO_KEY: 'Bản này chưa cài khoá công khai nên chưa kiểm tra được.', NET: 'Không tải được. Kiểm tra mạng và địa chỉ.', BIG: 'File quá lớn, đã bỏ qua.', BAD_SIG: 'Chữ ký không đúng, đã bỏ qua.', BAD_DATA: 'Nội dung không hợp lệ.', LATEST: 'Đã mới nhất' };
    const upGo = mk('button', { type: 'button', id: 'updateApply', className: 'tbtn primary', hidden: true }, 'Tải và cài bản mới');
    const UPA = { NOT_PORTABLE: 'Chỉ tự cài được với bản .exe portable.', BUSY: 'Đang ghi hình hoặc phát trực tiếp, hãy dừng trước.', CANCEL: 'Đã huỷ.', NET: 'Tải lỗi, hãy thử lại.', BAD_HASH: 'File tải về không khớp SHA-256, đã xoá.', DISK: 'Không ghi được vào thư mục chứa app.' };
    upGo.onclick = async () => { upGo.disabled = true; let r = null; try { r = await call('updateApply'); } catch (e) { r = null; } if (!alive) return; upGo.disabled = false; upState.textContent = r && r.ok ? 'Đã tải xong, app sẽ đóng và mở lại…' : (r && UPA[r.why]) || 'Không cài được.'; };
    if (bridge && typeof bridge.on === 'function') bridge.on('update-progress', p => { if (alive) upState.textContent = 'Đang tải ' + p + '%'; });
    upBtn.onclick = async () => { upBtn.disabled = true; upState.textContent = 'Đang kiểm tra…'; let r = null; try { r = await call('updateCheck', [upUrl.value]); } catch (e) { r = null; } if (!alive) return; upBtn.disabled = false; upGo.hidden = !(r && r.state === 'NEW'); upState.textContent = r && r.state === 'NEW' ? 'Có bản ' + r.version : (r && UP[r.state]) || UP.NET; };
    root.append(supRow, upRow, upState, upGo, table, btns, mk('div', { className: 'hint' }, 'Thông tin chẩn đoán chỉ gồm phiên bản, hệ thống, màn hình, card đồ hoạ và tên dự án; không chứa khoá luồng, mã ghép nối điện thoại hay mã bản quyền. Gửi cho người hỗ trợ khi cần.'), msg);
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
    if (bridge) call('supportGet').then(r => { if (alive && r) sup.value = r.url || ''; }, () => {});
    if (bridge) call('updateGet').then(r => { if (alive && r) { upUrl.value = r.url || ''; upState.textContent = 'Phiên bản đang dùng: ' + r.version + ' · Chưa kiểm tra'; } }, () => {});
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
  // ------------------------------------------------------------------ U5.3 — Chế độ cánh gà
  // Chọn cách các lớp «cánh gà» (đánh dấu ở menu chuột phải tên lớp trong cửa sổ SMIX) dùng hình: Độc lập (như trước) · Nhân đôi · Chia video (trải dài).
  // Chỉ là vỏ giao diện: đọc kmixGet, ghi kmixWingModeSet (logic ở main/kmix.js: setWingMode / wingPlan). Đổi chế độ KHÔNG mất Mapping và KHÔNG tự phát.
  const WING_OPTS = [
    { id: 'independent', label: 'Độc lập', desc: 'Mỗi cánh một clip riêng (như trước đây: mỗi lớp một vùng LED). Mặc định.' },
    { id: 'duplicate', label: 'Nhân đôi', desc: 'Một clip chạy trên mọi cánh, cả clip hiện đủ ở từng cánh. Các cánh dùng chung một video (chỉ tính một bộ giải mã).' },
    { id: 'split', label: 'Chia video (trải dài)', desc: 'Một clip chia đều theo chiều ngang cho các cánh: cánh 1 nhận phần đầu, cánh cuối nhận phần cuối. Các cánh dùng chung một video.' }
  ];
  CONTENT.wings = function (pane) {
    const bridge = window.ytp;
    const mk = (tag, props, text) => { const e = document.createElement(tag); if (props) Object.assign(e, props); if (text != null) e.textContent = text; return e; };
    const root = mk('div', { id: 'wingPane' });
    root.appendChild(mk('h1', null, 'Chế độ cánh gà'));
    root.appendChild(mk('p', null, 'Lớp «cánh gà» hiện hình lên một vùng LED riêng (cánh trái, cánh phải…). Chọn cách các cánh dùng hình. Đổi chế độ không làm mất Mapping và không tự phát gì.'));
    const group = mk('div', { id: 'wingOpts', className: 'opts' }); group.setAttribute('role', 'radiogroup'); group.setAttribute('aria-label', 'Chế độ cánh gà');
    const btns = {};
    for (const o of WING_OPTS) {
      const b = mk('button', { type: 'button', className: 'opt', id: 'wingOpt-' + o.id });
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false'); b.dataset.mode = o.id;
      b.appendChild(mk('div', { className: 'otitle' }, o.label)); b.appendChild(mk('div', { className: 'hint' }, o.desc));
      group.appendChild(b); btns[o.id] = b;
    }
    const info = mk('div', { id: 'wingInfo', className: 'sizenow' });
    const msg = mk('div', { id: 'wingMsg', className: 'smsg' }); msg.setAttribute('role', 'status'); msg.setAttribute('aria-live', 'polite');
    root.append(group, info, mk('div', { className: 'hint' }, 'Cách đánh dấu cánh gà: trong cửa sổ SMIX, chuột phải vào tên lớp → «Là cánh gà». Cần từ 2 cánh trở lên thì Nhân đôi / Chia video mới dùng chung được một video.'), msg);
    pane.appendChild(root);

    let alive = true, busy = false;
    const say = (t, bad) => { msg.textContent = t || ''; msg.className = 'smsg' + (bad ? ' bad' : ''); };
    const call = async (m, a) => { if (!bridge || typeof bridge.call !== 'function') throw new Error('no bridge'); return bridge.call(m, a || []); };
    function draw(v) {
      const mode = v && (v.wingMode === 'duplicate' || v.wingMode === 'split') ? v.wingMode : 'independent';
      for (const o of WING_OPTS) { const on = o.id === mode; btns[o.id].classList.toggle('on', on); btns[o.id].setAttribute('aria-checked', String(on)); btns[o.id].disabled = busy; }
      const n = v && Array.isArray(v.layers) ? v.layers.filter(l => l && l.role === 'wing').length : 0;
      info.textContent = n ? 'Đang có ' + n + ' lớp cánh gà.' : 'Chưa có lớp nào là cánh gà.';
    }
    async function load() {
      try { const v = await call('kmixGet'); if (alive) draw(v); } catch (e) { if (alive) say('Không đọc được cấu hình SMIX.', true); }
    }
    for (const o of WING_OPTS) btns[o.id].onclick = async () => {
      if (busy) return; busy = true;
      try {
        const r = await call('kmixWingModeSet', [o.id]);
        if (r && r.reason) say('Không đổi được chế độ cánh gà.', true); else say('Đã chọn: ' + o.label + '.');
      } catch (e) { say('Không đổi được chế độ cánh gà.', true); }
      busy = false; await load();
    };
    load();
    return () => { alive = false; };
  };

  // ------------------------------------------------------------------ U6.7 — Mapping từng layer
  // Cửa vào thứ ba của hộp Mapping (hai cửa kia: menu chuột phải tên lớp + nút «▭ Mapping» trên thanh SMIX). Chọn lớp rồi «Mở hộp thoại Mapping».
  // Chỉ là vỏ giao diện: đọc kmixGet, mở bằng layerMapOpen (chỉ cửa sổ chủ gọi được), «Bỏ Mapping» ghi kmixLayerSet({ map: null }) — bấm hai lần mới xoá. Mapping nằm trong dự án cùng SMIX và KHÔNG bị «Về mặc định» đụng.
  const mapSummary = m => {
    if (!m) return 'Chưa có Mapping — lớp vẽ theo vùng LED như bình thường.';
    const bits = [];
    if (typeof m.w === 'number' && typeof m.h === 'number') bits.push('hộp ' + Math.round(m.w) + '×' + Math.round(m.h) + ' tại ' + Math.round(m.x || 0) + ',' + Math.round(m.y || 0));
    if (m.rot) bits.push('xoay ' + Math.round(m.rot * 10) / 10 + '°');
    if (Array.isArray(m.corners)) bits.push('4 góc tự do');
    if (m.crop) bits.push('cắt mép');
    if (m.radius) bits.push('bo góc ' + Math.round(m.radius) + ' px');
    if (m.border && m.border.w) bits.push('viền ' + Math.round(m.border.w) + ' px');
    if (m.input) bits.push('vùng nguồn riêng');
    return 'Đang có Mapping' + (bits.length ? ': ' + bits.join(' · ') : '') + '.';
  };
  CONTENT.mapping = function (pane) {
    const bridge = window.ytp;
    const mk = (tag, props, text) => { const e = document.createElement(tag); if (props) Object.assign(e, props); if (text != null) e.textContent = text; return e; };
    const root = mk('div', { id: 'mapPane' });
    root.appendChild(mk('h1', null, 'Mapping từng layer'));
    root.appendChild(mk('p', null, 'Đặt riêng từng lớp trong khung LED: vị trí, kích thước, xoay, kéo 4 góc, cắt mép, bo góc, viền màu và vùng nguồn của video. Mapping nằm lên trên vùng của Map LED (không thay Map LED) và được lưu cùng SMIX trong dự án.'));
    const row = mk('div', { className: 'crow' });
    const lab = mk('label', { htmlFor: 'mapLayer', className: 'ctitle' }, 'Layer');
    const sel = mk('select', { id: 'mapLayer', className: 'nav' }); sel.setAttribute('aria-label', 'Chọn layer');
    const open = mk('button', { id: 'mapOpen', type: 'button', className: 'tbtn primary' }, 'Mở hộp thoại Mapping');
    const clr = mk('button', { id: 'mapClear', type: 'button', className: 'tbtn' }, 'Bỏ Mapping');
    row.append(lab, sel, open, clr);
    const info = mk('div', { id: 'mapInfo', className: 'sizenow' });
    const all = mk('div', { id: 'mapList', className: 'hint' });
    const msg = mk('div', { id: 'mapMsg', className: 'smsg' }); msg.setAttribute('role', 'status'); msg.setAttribute('aria-live', 'polite');
    root.append(row, info, all, mk('div', { className: 'hint' }, 'Hộp Mapping chỉ mở ở chế độ SMIX. Các cách mở khác: chuột phải tên lớp → «Mapping layer này…», hoặc nút «▭ Mapping» trên thanh SMIX. «Bỏ Mapping» đưa lớp về vùng LED như trước (bấm hai lần để xác nhận); các clip và cài đặt khác của lớp giữ nguyên.'), msg);
    pane.appendChild(root);

    let alive = true, busy = false, arm = false, layers = [];
    const say = (t, bad) => { msg.textContent = t || ''; msg.className = 'smsg' + (bad ? ' bad' : ''); };
    const call = async (m, a) => { if (!bridge || typeof bridge.call !== 'function') throw new Error('no bridge'); return bridge.call(m, a || []); };
    const cur = () => layers.find(l => l.id === sel.value) || null;
    function draw() {
      const keep = sel.value; sel.textContent = '';
      for (const l of [...layers].reverse()) { const o = mk('option', { value: l.id }, (l.name || 'Lớp') + (l.map ? ' · có Mapping' : '')); sel.appendChild(o); }
      if (layers.some(l => l.id === keep)) sel.value = keep;
      else { const first = [...layers].reverse().find(l => l.map) || layers[layers.length - 1]; if (first) sel.value = first.id; }
      const l = cur();
      info.textContent = l ? l.name + ' — ' + mapSummary(l.map) : 'Chưa có layer nào.';
      const n = layers.filter(x => x.map).length;
      all.textContent = n ? 'Đang có ' + n + ' / ' + layers.length + ' lớp có Mapping.' : 'Chưa lớp nào có Mapping.';
      open.disabled = busy || !l; clr.disabled = busy || !l || !l.map || l.locked === true;
      clr.textContent = arm ? 'Bấm lần nữa để bỏ Mapping' : 'Bỏ Mapping'; clr.classList.toggle('arm', arm);
      clr.title = l && l.locked ? 'Lớp đang khoá: mở khoá trước' : 'Đưa lớp về vùng LED như trước (bấm hai lần)';
    }
    async function load() {
      try { const v = await call('kmixGet'); layers = v && Array.isArray(v.layers) ? v.layers : []; if (alive) draw(); } catch (e) { if (alive) say('Không đọc được cấu hình SMIX.', true); }
    }
    sel.onchange = () => { arm = false; draw(); say(''); };
    open.onclick = async () => {
      const l = cur(); if (!l || busy) return; arm = false;
      try { const r = await call('layerMapOpen', [l.id]); if (!alive) return; say(r && r.reason === 'LICENSE' ? 'Đây là tính năng Pro. Hãy dùng thử hoặc nhập Key.' : r === false ? 'Hộp Mapping chỉ mở được ở chế độ SMIX — hãy chuyển sang SMIX rồi thử lại.' : 'Đã mở hộp Mapping cho ' + l.name + '.', r === false || !!(r && r.reason)); } catch (e) { if (alive) say('Chưa mở được hộp Mapping.', true); }
    };
    clr.onclick = async () => {
      const l = cur(); if (!l || !l.map || busy) return;
      if (!arm) { arm = true; draw(); return; }
      arm = false; busy = true; draw();
      try { const r = await call('kmixLayerSet', [l.id, { map: null }]); say(r && r.reason ? 'Không bỏ được Mapping (lớp có thể đang khoá).' : 'Đã bỏ Mapping của ' + l.name + '.', !!(r && r.reason)); } catch (e) { say('Không bỏ được Mapping.', true); }
      busy = false; await load();
    };
    const offSel = bridge && typeof bridge.on === 'function' ? bridge.on('kmix', () => { if (!busy) load(); }) : null;
    if (!bridge) { say('Không kết nối được với ứng dụng.', true); open.disabled = true; clr.disabled = true; }
    load();
    return () => { alive = false; if (typeof offSel === 'function') { try { offSel(); } catch (e) { /* bỏ qua */ } } };
  };

  // ------------------------------------------------------------------ U17.3c — Phím tắt (Tầng 3)
  // IPC (logic ở main/hotkeys.js + main/hotkeysglobal.js): hotkeysGet() · hotkeysAdd({action,arg?,accel}) · hotkeysRemove(id) · hotkeysClear() · hotkeysGlobalSet(bool);
  // mọi lệnh trả view { list, conflicts, active, max, actions, global } (hotkeysAdd lỗi: { ok:false, why, text?, view }). Kênh 'hotkeys-conf' báo khi danh sách/công tắc đổi.
  // «Thêm phím»: bấm nút rồi bấm tổ hợp phím muốn dùng (Esc = huỷ); phím chuẩn hoá bằng ytpHotkeysRun.eventToAccel (cùng bộ đọc phím với cửa sổ chính).
  // Phím cố định của app luôn được ưu tiên: phím trùng bị main từ chối (FIXED/DUP) — ở đây chỉ hiện lý do. «Xoá hết» bấm lần nữa trong 3 giây.
  CONTENT.hotkeys = function (pane) {
    const bridge = window.ytp, HR = window.ytpHotkeysRun;
    const mk = (tag, props, text) => { const e = document.createElement(tag); if (props) Object.assign(e, props); if (text != null) e.textContent = text; return e; };
    // khoảng số hợp lệ (khớp main/hotkeys.js MAX_CLIP/MAX_LAYER/MAX_COL và 1–25 cho bước Master; main vẫn là nơi kiểm cuối)
    const RANGE = { n: [1, 16, 'Số clip'], layer: [1, 8, 'Lớp'], col: [1, 16, 'Cột'], step: [1, 25, 'Bước (%)'] };
    const ARG_FIELDS = { clip: ['n'], cell: ['layer', 'col'], col: ['col'], layer: ['layer'], step: ['step'] };
    const MODE_TEXT = { KARAOKE: 'KARAOKE', FULL: 'FULL', SMIX: 'SMIX' };
    const root = mk('div', { id: 'hkPane' });
    root.appendChild(mk('h1', null, 'Phím tắt'));
    root.appendChild(mk('p', { id: 'hkIntro' }, 'Không có phím gán sẵn: bạn tự chọn chức năng, số video hoặc lớp (nếu có), rồi bấm «Thêm phím» và bấm phím muốn dùng. Phím cố định của ứng dụng (M, O, W, F, V, L, Space, +/−, Alt+1…) luôn được ưu tiên và không đổi được.'));
    const act = mk('select', { id: 'hkAction' }); act.setAttribute('aria-label', 'Chức năng');
    const argBox = mk('span', { id: 'hkArgs', className: 'hkargs' });
    const inputs = {};
    for (const k of Object.keys(RANGE)) {
      const lab = mk('label', { className: 'hkarg', hidden: true }, RANGE[k][2] + ' (' + RANGE[k][0] + '–' + RANGE[k][1] + '): ');
      const inp = mk('input', { id: 'hkArg-' + k, type: 'text', inputMode: 'numeric', maxLength: 3, autocomplete: 'off' }); inp.setAttribute('aria-label', RANGE[k][2]);
      lab.appendChild(inp); argBox.appendChild(lab); inputs[k] = { lab, inp };
    }
    const cap = mk('button', { id: 'hkCapture', type: 'button', className: 'tbtn primary' }, 'Thêm phím');
    const capHint = mk('div', { id: 'hkCapHint', className: 'note', hidden: true }); capHint.setAttribute('role', 'status');
    const count = mk('div', { id: 'hkCount', className: 'hint' });
    const list = mk('div', { id: 'hkList' }); list.setAttribute('role', 'list');
    const clr = mk('button', { id: 'hkClear', type: 'button', className: 'tbtn warn' }, 'Xoá hết');
    const gOn = mk('button', { id: 'hkGlobalOn', type: 'button', className: 'opt' }); gOn.setAttribute('role', 'switch'); gOn.setAttribute('aria-checked', 'false');
    const gStat = mk('div', { id: 'hkGlobalStatus', className: 'note' }); gStat.setAttribute('role', 'status');
    const msg = mk('div', { id: 'hkMsg', className: 'smsg' }); msg.setAttribute('role', 'status'); msg.setAttribute('aria-live', 'polite');
    const row = (...k) => { const r = mk('div', { className: 'crow' }); r.append(...k); return r; };
    root.append(
      mk('h2', null, 'Thêm phím mới'), row(mk('label', { htmlFor: 'hkAction' }, 'Chức năng:'), act), row(argBox), row(cap), capHint,
      mk('h2', null, 'Phím đã gán'), count, list, row(clr),
      mk('h2', null, 'Phím toàn cục'), gOn, gStat,
      mk('div', { className: 'hint' }, 'Mặc định TẮT để khỏi cướp phím của chương trình khác. Khi bật, chỉ phím có Ctrl hoặc Alt, hoặc F1–F24 đứng một mình, mới chạy được khi bạn đang ở ứng dụng khác. Khi cửa sổ chính hoặc Cài đặt đang được chọn, phím đi đường thường nên không bị nuốt và không chạy hai lần. Không áp dụng cho điện thoại.'),
      msg);
    pane.appendChild(root);

    let alive = true, busy = false, view = null, capturing = false, armed = false, armTimer = null, actKey = '';
    const say = (t, bad) => { msg.textContent = t || ''; msg.className = 'smsg' + (bad ? ' bad' : ''); };
    const call = async (m, a) => { if (!bridge || typeof bridge.call !== 'function') throw new Error('no bridge'); return bridge.call(m, a || []); };
    const modesText = ms => (Array.isArray(ms) && ms.length >= 3 ? 'mọi chế độ' : (ms || []).map(m => MODE_TEXT[m] || m).join(' / '));
    const actionOf = id => (view && Array.isArray(view.actions) ? view.actions.find(a => a.id === id) : null) || null;
    /** Tên dễ đọc — khớp main/hotkeys.js describe (test so sánh từng hành động). */
    function describeEntry(e) {
      const a = actionOf(e.action); if (!a) return String(e.action || '');
      const g = e.arg || {};
      switch (e.action) {
        case 'clip-play': return 'Phát clip lưới số ' + g.n;
        case 'smix-cell': return 'Phát ô SMIX: lớp ' + g.layer + ', cột ' + g.col;
        case 'smix-col': return 'Chạy cột SMIX ' + g.col;
        case 'layer-hide': return 'Ẩn/hiện lớp ' + g.layer;
        case 'layer-play': return 'Phát/Dừng lớp ' + g.layer;
        case 'master-up': return 'Tăng Master ' + g.step + '%';
        case 'master-down': return 'Giảm Master ' + g.step + '%';
        default: return a.label;
      }
    }
    function syncArgs() {
      const a = actionOf(act.value), fields = a && a.arg ? ARG_FIELDS[a.arg] || [] : [];
      for (const k of Object.keys(inputs)) { const on = fields.includes(k); inputs[k].lab.hidden = !on; if (on && inputs[k].inp.value === '' && k === 'step') inputs[k].inp.value = '5'; }
    }
    /** Đọc số kèm theo từ ô nhập -> { arg } | { error }. arg = null nếu hành động không cần số. */
    function readArg() {
      const a = actionOf(act.value); if (!a) return { error: 'Chọn một chức năng trước.' };
      if (!a.arg) return { arg: null };
      const o = {};
      for (const k of ARG_FIELDS[a.arg] || []) {
        const raw = inputs[k].inp.value.trim(), [lo, hi, name] = RANGE[k];
        if (!/^\d{1,3}$/.test(raw) || Number(raw) < lo || Number(raw) > hi) return { error: name + ' phải là số từ ' + lo + ' đến ' + hi + '.' };
        o[k] = Number(raw);
      }
      return { arg: o };
    }
    const ERR = {
      BAD_ACTION: 'Chọn một chức năng trước.', BAD_ARG: 'Số kèm theo không hợp lệ.', BAD_ACCEL: 'Phím này không dùng được làm phím tắt. Hãy thử phím khác.',
      FULL: 'Đã đủ số phím cho phép. Xoá bớt rồi thêm.', NOTFOUND: 'Phím này không còn trong danh sách.'
    };
    function globalNote(en, g) {
      if (!g || !g.enabled) return '';
      if ((g.registered || []).includes(en.accel)) return 'toàn cục: đang giữ';
      const f = (g.failed || []).find(x => x.accel === en.accel);
      if (f) return f.why === 'TAKEN' ? 'toàn cục: chương trình khác đang giữ phím này' : 'toàn cục: phím không hợp lệ';
      if ((g.skipped || []).some(x => x.id === en.id)) return 'toàn cục: không dùng được (cần Ctrl/Alt hoặc F1–F24)';
      return '';
    }
    function render(v) {
      if (!v || typeof v !== 'object' || !Array.isArray(v.list)) { count.textContent = 'Không đọc được danh sách phím tắt.'; return; }
      view = v;
      const key = JSON.stringify((v.actions || []).map(a => a.id));
      if (key !== actKey) {
        actKey = key; const keep = act.value; act.textContent = '';
        for (const a of v.actions || []) act.appendChild(mk('option', { value: a.id }, a.label + ' — ' + modesText(a.modes)));
        if (keep && (v.actions || []).some(a => a.id === keep)) act.value = keep;
        syncArgs();
      }
      const conf = new Map((v.conflicts || []).map(c => [c.id, c]));
      count.textContent = v.list.length + ' / ' + v.max + ' phím' + (v.list.length ? '' : ' — chưa có phím nào.');
      list.textContent = '';
      for (const en of v.list) {
        const a = actionOf(en.action), c = conf.get(en.id);
        const r = mk('div', { className: 'hkrow' + (c ? ' bad' : '') }); r.dataset.id = en.id; r.setAttribute('role', 'listitem');
        const left = mk('div', { className: 'hkleft' });
        left.appendChild(mk('div', { className: 'hkname' }, describeEntry(en)));
        const meta = [modesText(a && a.modes)];
        const gn = globalNote(en, v.global); if (gn && !c) meta.push(gn);
        left.appendChild(mk('div', { className: 'hint hkmeta' }, meta.filter(Boolean).join(' · ')));
        if (c) left.appendChild(mk('div', { className: 'hkwhy' }, 'Không có hiệu lực: ' + (c.why || (c.kind === 'FIXED' ? 'trùng phím cố định' : 'trùng phím khác')) + '. Xoá phím này rồi chọn phím khác.'));
        const del = mk('button', { type: 'button', className: 'tbtn hkdel' }, 'Xoá'); del.dataset.id = en.id; del.setAttribute('aria-label', 'Xoá phím ' + en.accel + ': ' + describeEntry(en));
        r.append(left, mk('kbd', { className: 'hkkey' }, en.accel), del);
        list.appendChild(r);
      }
      clr.disabled = !v.list.length;
      if (!armed) clr.textContent = 'Xoá hết';
      const g = v.global || {}, on = g.enabled === true;
      gOn.setAttribute('aria-checked', String(on)); gOn.className = 'opt' + (on ? ' on' : ''); gOn.textContent = (on ? '✓ ' : '') + 'Phím toàn cục: ' + (on ? 'Bật' : 'Tắt');
      let t;
      if (!on) t = 'Đang tắt: phím tắt chỉ chạy khi cửa sổ của ứng dụng đang được chọn.';
      else if (g.active) t = 'Đang giữ ' + (g.registered || []).length + ' phím trên toàn máy.';
      else t = 'Bật, đang chờ: bạn đang ở cửa sổ chính hoặc Cài đặt nên phím chạy theo đường thường. Rời sang chương trình khác thì phím toàn cục tự giữ.';
      const bad = on ? (g.failed || []) : [];
      for (const f of bad) t += ' Phím ' + f.accel + (f.why === 'TAKEN' ? ' đang bị chương trình khác giữ.' : ' không hợp lệ.');
      const sk = on ? (g.skipped || []) : [];
      if (sk.length) t += ' ' + sk.length + ' phím không dùng làm toàn cục được (cần Ctrl hoặc Alt, hoặc F1–F24 đứng một mình): chúng vẫn chạy khi cửa sổ app được chọn.';
      gStat.textContent = t; gStat.className = 'note' + (on && bad.length ? ' warn' : '');
    }
    async function doCall(fn, okText) {
      if (busy) return null; busy = true; let r = null;
      try { r = await fn(); } catch (e) { r = null; }
      busy = false;
      if (!alive) return r;
      if (!r) { say('Không thực hiện được. Thử lại sau.', true); return null; }
      render(r.view || r);
      if (r.ok === false) say(r.text ? 'Không thêm được: ' + r.text + '. Hãy chọn phím khác.' : ERR[r.why] || 'Không thực hiện được.', true); else say(okText || '');
      return r;
    }
    // ---- bắt phím
    function stopCapture(text) {
      if (!capturing) return;
      capturing = false; window.removeEventListener('keydown', onKey, true); window.removeEventListener('blur', onBlur);
      cap.textContent = 'Thêm phím'; cap.setAttribute('aria-pressed', 'false'); capHint.hidden = true; if (text) say(text);
    }
    const MODS = ['Control', 'Alt', 'Shift', 'Meta', 'AltGraph', 'OS'];
    function onKey(e) {
      if (!capturing) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();   // Esc không đóng cửa sổ, Tab không nhảy ô trong lúc bắt phím
      if (e.repeat || MODS.includes(e.key)) return;                              // giữ phím / mới bấm phím bổ trợ: chờ tiếp
      if (e.key === 'Escape') { stopCapture('Đã huỷ.'); return; }
      const accel = HR && typeof HR.eventToAccel === 'function' ? HR.eventToAccel(e) : null;
      if (!accel) { capHint.textContent = 'Phím này không dùng được làm phím tắt (phím Windows, AltGr hoặc phím lạ). Bấm phím khác, hoặc Esc để huỷ.'; return; }
      const a = readArg(); stopCapture();
      if (a.error) { say(a.error, true); return; }
      const name = describeEntry({ action: act.value, arg: a.arg });
      doCall(() => call('hotkeysAdd', [{ action: act.value, arg: a.arg, accel }]), 'Đã thêm ' + accel + ' → ' + name + '.');
    }
    const onBlur = () => stopCapture('Đã huỷ vì cửa sổ mất focus.');
    cap.onclick = () => {
      if (capturing) { stopCapture('Đã huỷ.'); return; }
      const a = readArg(); if (a.error) { say(a.error, true); return; }
      say(''); capturing = true; cap.textContent = 'Đang chờ phím… (Esc để huỷ)'; cap.setAttribute('aria-pressed', 'true');
      capHint.textContent = 'Bấm tổ hợp phím muốn dùng cho «' + describeEntry({ action: act.value, arg: a.arg }) + '».'; capHint.hidden = false;
      window.addEventListener('keydown', onKey, true); window.addEventListener('blur', onBlur);
    };
    act.onchange = () => { syncArgs(); say(''); };
    list.onclick = e => {
      const b = e.target && e.target.closest ? e.target.closest('.hkdel') : null; if (!b) return;
      doCall(() => call('hotkeysRemove', [b.dataset.id]), 'Đã xoá phím.');
    };
    clr.onclick = () => {
      if (!armed) { armed = true; clr.textContent = 'Bấm lần nữa để xoá hết'; clearTimeout(armTimer); armTimer = setTimeout(() => { armed = false; clr.textContent = 'Xoá hết'; }, 3000); return; }
      armed = false; clearTimeout(armTimer); clr.textContent = 'Xoá hết'; doCall(() => call('hotkeysClear', []), 'Đã xoá hết phím tắt.');
    };
    gOn.onclick = () => { const turnOn = gOn.getAttribute('aria-checked') !== 'true'; doCall(() => call('hotkeysGlobalSet', [turnOn]), turnOn ? 'Đã bật phím toàn cục.' : 'Đã tắt phím toàn cục.'); };
    const off = bridge && typeof bridge.on === 'function' ? bridge.on('hotkeys-conf', v => { if (alive && !busy) render(v); }) : null;
    if (!bridge) { say('Không kết nối được với ứng dụng.', true); for (const e of root.querySelectorAll('button,input,select')) e.disabled = true; }
    else call('hotkeysGet').then(v => { if (alive) render(v); }, () => { if (alive) say('Không đọc được danh sách phím tắt.', true); });
    return () => { alive = false; stopCapture(); clearTimeout(armTimer); if (typeof off === 'function') { try { off(); } catch (e) { /* bỏ qua */ } } };
  };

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

'use strict';
// S7.4: cột phải «Lớp chữ»: ô Nội dung, chip chèn, số font, nút «Xong». Font/cỡ/canh/màu dùng bảng sẵn có.
(function () {
  const $ = id => document.getElementById(id), fb = $('fontBox');
  if (!fb) return;
  const mk = (t, p) => Object.assign(document.createElement(t), p || {});
  const box = mk('div', { id: 'textBox', hidden: true }), ta = mk('textarea', { id: 'txtIn', rows: 3, maxLength: 500 }), chips = mk('div', { id: 'txtChips' });
  ta.setAttribute('aria-label', 'Nội dung của lớp chữ');
  const sel = () => (S.draft ? curLayers().find(l => l.id === S.sel && l.type === 'text') : null);
  function commit() {
    const l = sel(); if (!l || S.play) return;
    const t = E.cleanText(ta.value);
    if (t == null) { say('Chữ không được để trống nên giữ nguyên chữ cũ.', true); ta.value = l.text; return; }
    if (t === l.text) return;
    rec('sửa chữ'); l.text = t; markDirty(); drawLayers(); redraw();
  }
  ta.onchange = commit;
  for (const [key, name] of [['loaiLe', 'Tên lễ'], ['chuRe', 'Chú rể'], ['coDau', 'Cô dâu'], ['gio', 'Giờ'], ['thu', 'Thứ'], ['ngayDL', 'Ngày'], ['amLich', 'Âm lịch'], ['diaDiem', 'Địa điểm']]) {
    const b = mk('button', { type: 'button', className: 'lbtn', textContent: name, title: 'Chèn {' + key + '}' });
    b.onclick = () => { if (!sel() || S.play) return; ta.setRangeText('{' + key + '}', ta.selectionStart, ta.selectionEnd, 'end'); commit(); ta.focus(); };
    chips.append(b);
  }
  box.append(mk('h2', { textContent: 'Lớp chữ' }), mk('div', { className: 'empty', textContent: 'Nội dung' }), ta, chips);
  // phím trong ô không lọt xuống trình soạn (Delete, mũi tên không được xoá/dời lớp)
  box.addEventListener('keydown', e => e.stopPropagation());
  fb.before(box);
  const done = mk('button', { id: 'txtDone', type: 'button', className: 'lbtn', textContent: 'Xong', hidden: true });
  done.onclick = () => select(null);
  $('layers').append(done);
  const q = fb.querySelector('input[type=search]');
  const base = drawTools;
  drawTools = function () {
    base();
    const l = sel(); box.hidden = done.hidden = !l; if (!l) return;
    if (document.activeElement !== ta) ta.value = l.text;
    ta.disabled = !!S.play;
  };
  // số font thật = số mục khi chưa lọc
  const list = fb.querySelector('select[size]');
  new MutationObserver(() => { if (!q.value && !fb.querySelector('select:not([size])').value) q.placeholder = 'Tìm font… (' + list.options.length + ' font)'; }).observe(list, { childList: true });
})();

'use strict';
// Trang xem thử nội bộ: dựng mọi loại nút ở mọi trạng thái.
(function () {
  const host = document.getElementById('buttons');
  const kinds = [['primary', 'Xong'], ['', 'Phụ'], ['danger', 'Tắt LED'], ['icon', '⚙'], ['tile', '1']];
  for (const [kind, label] of kinds) {
    const row = document.createElement('div'); row.className = 'row';
    for (const state of ['', 'is-hover', 'is-active', 'is-focus', 'disabled']) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
      b.className = ['s-btn', kind && 's-btn--' + kind, state !== 'disabled' && state].filter(Boolean).join(' ');
      b.disabled = state === 'disabled'; b.title = state || 'thường'; b.setAttribute('aria-label', label + ' · ' + b.title);
      row.appendChild(b);
    }
    host.appendChild(row);
  }
})();
// S1.3: mọi loại thành phần nhập.
(function () {
  const host = document.getElementById('inputs');
  const row = (...kids) => { const d = document.createElement('div'); d.className = 'row'; d.append(...kids); host.appendChild(d); };
  const make = (tag, cls, props) => Object.assign(document.createElement(tag), { className: cls }, props);
  const text = make('input', 's-input', { type: 'text', placeholder: 'Tên nguồn' });
  text.setAttribute('aria-label', 'Tên nguồn');
  const select = make('select', 's-input', {}); select.setAttribute('aria-label', 'Khung hình');
  for (const t of ['Lấp đầy', 'Vừa khung', 'Kéo giãn']) select.add(new Option(t));
  const check = make('label', 's-check', {});
  check.append(make('input', '', { type: 'checkbox', checked: true }), 'Lặp lại');
  row(text, select, check);
  row(SUI.slider({ label: 'Độ sáng', min: 0, max: 200, value: 100 }).el);
  row(SUI.tabs({ label: 'Cài đặt nguồn', items: ['Chung', 'Màu sắc', 'Vị trí & cắt', 'Tách phông'] }).el);
  const chips = ['Tone nam', 'Song ca'].map((t, i) => {
    const c = make('button', 's-chip', { type: 'button', textContent: t });
    c.setAttribute('aria-pressed', String(i === 0));
    c.addEventListener('click', () => c.setAttribute('aria-pressed', String(c.getAttribute('aria-pressed') !== 'true')));
    return c;
  });
  row(...chips, make('span', 's-pill', { textContent: 'Video' }));
})();
// S1.5: mở hộp mẫu và hộp thông báo.
document.getElementById('openDlg').addEventListener('click', () => SUI.dialog({ title: 'Cài đặt nguồn', pill: 'Video', body: SUI.slider({ label: 'Độ sáng', max: 200, value: 100 }).el }));
document.getElementById('openAlert').addEventListener('click', () => SUI.alert('Chưa thấy màn hình TV/LED thứ hai.'));
// S1.6: hai popover mẫu.
for (const [id, title, text] of [['popA', 'Thể loại nhạc', 'Bolero'], ['popB', 'LED FX', 'Wave']]) {
  SUI.popover(document.getElementById(id), { id, title, content: Object.assign(document.createElement('button'), { type: 'button', className: 's-chip', textContent: text }) });
}

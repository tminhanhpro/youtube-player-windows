'use strict';
// S1.5: hộp thoại chuẩn (SUI.dialog) và hộp thông báo (SUI.alert), dựa trên <dialog>.
(function () {
  let seq = 0;
  const el = (tag, cls, props) => Object.assign(document.createElement(tag), { className: cls }, props);
  // body: Node hoặc chuỗi. modal:false = không chặn phần còn lại (dùng cho Cài đặt nguồn). onClose gọi đúng 1 lần.
  function dialog({ title, pill, body, okText = 'Xong', modal = true, onClose } = {}) {
    const d = el('dialog', 's-dlg'), head = el('div', 's-dlg-head');
    const h = el('h3', 's-dlg-title', { textContent: title, id: 's-dlg-' + (++seq) });
    const x = el('button', 's-btn s-btn--icon', { type: 'button', textContent: '✕' }); x.setAttribute('aria-label', 'Đóng');
    const main = el('div', 's-dlg-body'), ok = el('button', 's-btn s-btn--primary s-dlg-ok', { type: 'button', textContent: okText });
    head.append(h); if (pill) head.append(el('span', 's-pill', { textContent: pill })); head.append(x);
    main.append(body == null ? '' : body); d.append(head, main, ok); d.setAttribute('aria-labelledby', h.id);
    const back = document.activeElement;
    let done = false;
    const close = () => {
      if (done) return; done = true;
      if (d.open) d.close(); d.remove();
      if (back && back.isConnected) back.focus();
      if (onClose) onClose();
    };
    x.addEventListener('click', close); ok.addEventListener('click', close);
    d.addEventListener('cancel', e => { e.preventDefault(); close(); });
    d.addEventListener('close', close);
    // Esc chỉ đóng hộp, không lọt xuống phím tắt của app (vd thoát toàn màn hình).
    d.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } });
    document.body.appendChild(d);
    if (modal) d.showModal(); else d.show();
    ok.focus();
    return { el: d, body: main, close };
  }
  const alert = message => new Promise(resolve => dialog({ title: 'SLED Control Center', body: message, okText: 'OK', onClose: resolve }));
  window.SUI = Object.assign(window.SUI || {}, { dialog, alert });
})();

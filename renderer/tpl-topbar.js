'use strict';
// S7.1: thanh trên trình soạn Template theo plan. Chỉ DỜI nút cũ (giữ id, sự kiện — R18).
(function () {
  const $ = id => document.getElementById(id), bar = $('bar');
  bar.querySelector('strong').textContent = '♥ Template cưới';
  const sp = bar.querySelector('.sp'); sp.style.flex = '1';
  for (const [id, ch, name] of [['hUndo', '↶', 'Hoàn tác'], ['hRedo', '↷', 'Làm lại']]) { $(id).textContent = ch; $(id).setAttribute('aria-label', name); }
  const close = Object.assign(document.createElement('button'), { id: 'hClose', type: 'button', className: 'tbtn', textContent: '✕', title: 'Đóng trình soạn' });
  close.setAttribute('aria-label', 'Đóng'); close.onclick = () => window.close();
  $('sStandby').textContent = '+ Kho màn chờ';
  const right = [$('hUndo'), $('hRedo'), $('hSave'), $('sPng'), $('sStandby'), $('sPrev'), $('sLed'), close];
  for (const b of right) { b.classList.remove('lbtn'); b.classList.add('tbtn'); }
  // Lưu bản mới, Xoá mẫu, Xem chữ đã điền ở giữa (trước khoảng trống) để không mất chức năng.
  sp.before($('hSaveAs'), $('hDel'), $('viewFilled'));
  bar.append(...right);
  $('tname').after(bar.querySelector('label[for=nameIn]'), $('nameIn'));
})();

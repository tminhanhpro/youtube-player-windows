'use strict';
// S2.2: trạng thái remote chuyển từ thanh trên xuống thanh trạng thái (FULL/SMIX); đọc lại từ #remote.
(function () {
  const src = document.getElementById('remote'), bar = document.getElementById('statusBar');
  if (!src || !bar) return;
  const chip = document.createElement('span'); chip.id = 'sbRemote';
  const draw = () => {
    chip.textContent = src.textContent; chip.classList.toggle('on', src.classList.contains('on'));
    if (chip.parentNode !== bar) bar.appendChild(chip);
  };
  new MutationObserver(draw).observe(src, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  new MutationObserver(() => { if (chip.parentNode !== bar) draw(); }).observe(bar, { childList: true });
  draw();
})();

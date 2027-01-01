'use strict';
// S2.3: thử hiện nhãn trước; thanh trên tràn thì thu gọn (FULL/SMIX).
(function () {
  const top = document.querySelector('header.top');
  if (!top) return;
  let queued = false;
  const over = () => [...top.children].some(e => e.offsetParent === top && getComputedStyle(e).position !== 'absolute' && e.getBoundingClientRect().right > top.getBoundingClientRect().right + 1);
  const fit = () => {
    queued = false;
    top.classList.remove('tb-compact');
    if (!document.body.classList.contains('m-karaoke') && over()) top.classList.add('tb-compact');
  };
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(fit); } };
  new MutationObserver(later).observe(top, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  new MutationObserver(later).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('resize', later);
  later();
})();

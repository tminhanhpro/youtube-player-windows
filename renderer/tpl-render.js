'use strict';
// GĐ16.9b — trang vẽ MỘT cảnh của mẫu để chụp thành PNG (cửa sổ ẩn 1920×1080 do main mở). Cùng bộ vẽ tpl.js nên ảnh giống hệt trên LED.
// Mẫu đã điền chữ lấy từ main bằng token một lần (?k=…), cảnh cần chụp ở ?scene=… . Main chờ `window.__tplPromise` rồi mới chụp.
// Không chuyển cảnh (không có hiệu ứng mờ dần), hiệu ứng nền chỉ vẽ một khung hình.
(function () {
  const q = new URLSearchParams(location.search), k = q.get('k') || '', want = Number(q.get('scene')) || 0;
  const raf2 = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  window.__tplPromise = (async () => {
    const t = await window.ytp.call('tplRenderData', [k]);
    if (!t) throw new Error('Không có dữ liệu mẫu (token hết hạn hoặc đã dùng)');
    const tp = window.createTpl(document.getElementById('box'), { loop: false, animate: false, seed: 1 });
    window.__tp = tp;
    if (!(await tp.apply(t))) throw new Error('Không vẽ được mẫu');
    const i = Math.max(0, Math.min(want, tp.sceneCount() - 1));
    tp.go(i); tp.pause();
    await raf2(); await new Promise(r => setTimeout(r, 60)); await raf2();
    return { w: window.innerWidth, h: window.innerHeight, scene: tp.sceneIndex(), scale: tp.scale() };
  })();
  window.__tplPromise.catch(() => {});
})();

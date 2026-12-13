'use strict';
/* global S, $, el, bridge, E, curLayers, rec, markDirty, redraw, say, endEdit, drawLayers, maxLayers, drawTools:writable */
// U12.2b.d.b — nút «+ Hình…» trong cột lớp của trình soạn Template: chọn ảnh PNG/JPG từ máy (hộp chọn file của hệ thống, đường dẫn không đi qua giao diện),
// ảnh vào kho (main/imagestore.js, thu nhỏ ≤ 1920 px) rồi thành lớp `image` đúng tỉ lệ ảnh ở giữa khung. Nhiều ảnh chọn một lúc = một bước Hoàn tác.
// Chung phạm vi với tpl-editor.js (như tpl-font.js). Phần tính cỡ/đặt lớp là hàm thuần `TplEdit.imageLayers` (tpl-edit.js), test bằng node.
(function (root) {
  const btn = el('button', 'lbtn', '+ Hình…'); btn.type = 'button'; btn.id = 'lImg'; btn.disabled = true;
  btn.title = 'Thêm hình ảnh (PNG/JPG) từ máy vào cảnh đang xem';
  $('lNest').after(btn);

  /** Đo cỡ thật của ảnh trong kho (nạp từ /ui/tplimg/<id>); không đo được (trang không chạy qua http, ảnh lỗi, quá 2 giây) thì trả null — lớp dùng hộp vuông. */
  const measure = id => new Promise(done => {
    let fin = false; const end = v => { if (!fin) { fin = true; done(v); } };
    try {
      const im = new Image(); const t = setTimeout(() => end(null), 2000);
      im.onload = () => { clearTimeout(t); end(im.naturalWidth > 0 && im.naturalHeight > 0 ? { w: im.naturalWidth, h: im.naturalHeight } : null); };
      im.onerror = () => { clearTimeout(t); end(null); };
      im.src = '/ui/tplimg/' + id;
    } catch (_) { end(null); }
  });

  let busy = false;
  async function pick() {
    if (busy || S.play || !S.draft) return;
    busy = true; btn.disabled = true;
    try {
      const r = await bridge.call('tplImgPick', []);
      const got = (r && Array.isArray(r.images)) ? r.images : [];
      if (r && r.error && !got.length) { say(String(r.error), true); return; }
      if (!got.length) return;                                   // bấm Huỷ trong hộp chọn file
      if (S.play || !S.draft) return;                            // trong lúc chọn file mà chuyển sang Phát thử/đóng mẫu: bỏ qua
      const L = curLayers(), room = Math.max(0, maxLayers() - E.countLayers(S.draft));
      if (room <= 0) { say('Mẫu chỉ chứa tối đa ' + maxLayers() + ' lớp (tính cả các cảnh). Xoá bớt rồi thử lại.', true); return; }
      const use = got.slice(0, room), sizes = await Promise.all(use.map(x => measure(x.id)));
      const add = E.imageLayers(use.map((x, i) => ({ src: x.id, w: sizes[i] && sizes[i].w, h: sizes[i] && sizes[i].h })), curLayers().map(l => l.id));
      if (!add.length) { say('Không thêm được hình.', true); return; }
      endEdit(true);
      rec(add.length > 1 ? 'thêm ' + add.length + ' hình' : 'thêm hình');
      curLayers().push(...add); S.sel = add[add.length - 1].id; markDirty(); drawLayers();
      const cut = got.length - use.length;
      await redraw();
      say(add.length > 1 ? 'Đã thêm ' + add.length + ' hình.' : 'Đã thêm hình. Kéo để dời, kéo chấm để đổi cỡ.');
      if (cut > 0) say('Đã thêm ' + add.length + ' hình; ' + cut + ' hình chưa thêm vì mẫu đã đủ ' + maxLayers() + ' lớp.', true);
      if (r && r.error) say(String(r.error), true);
    } catch (_) { say('Không thêm được hình.', true); }
    finally { busy = false; drawTools(); const h = $('hit'); if (h) h.focus({ preventScroll: true }); }
  }
  btn.onclick = pick;
  const base = drawTools;
  drawTools = function () { base(); btn.disabled = busy || !S.draft || !!S.play; };
  root.tplImageUi = { pick };
})(typeof window !== 'undefined' ? window : globalThis);

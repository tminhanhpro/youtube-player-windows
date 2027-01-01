'use strict';
// S7.4b: cột phải khi CHƯA chọn lớp: nền & hiệu ứng phủ · hoa văn phủ · chuỗi cảnh.
(function () {
  const $ = id => document.getElementById(id), amb = $('ambBox');
  const mk = (t, p) => Object.assign(document.createElement(t), p || {});
  const box = mk('div', { id: 'bgBox', hidden: true }), note = t => mk('div', { className: 'empty', textContent: t });
  const sel = (id, label, opts) => { const s = mk('select', { id }); s.setAttribute('aria-label', label); for (const [v, t] of opts) s.append(new Option(t, v)); return s; };
  const kind = sel('bgType', 'Kiểu nền', [['solid', 'Một màu'], ['gradient', 'Chuyển màu'], ['radial', 'Toả tròn']]);
  const c1 = mk('input', { id: 'bgC1', type: 'color', title: 'Màu nền 1' }), c2 = mk('input', { id: 'bgC2', type: 'color', title: 'Màu nền 2' });
  const over = sel('bgOverlay', 'Hiệu ứng phủ', [['none', 'Không'], ['sparkle-gold', 'Lấp lánh vàng'], ['sparkle-white', 'Lấp lánh trắng'], ['bokeh', 'Bokeh'], ['petals', 'Cánh hoa']]);
  const pat = sel('bgPattern', 'Hoa văn', [['none', 'Không'], ['dots', 'Chấm bi'], ['stripes', 'Sọc'], ['diamonds', 'Hình thoi'], ['lines', 'Kẻ ngang']]);
  const scenes = note('');
  const row = mk('div', { id: 'bgColors' }); row.append(c1, c2);
  box.append(mk('h2', { textContent: 'Nền & hiệu ứng phủ' }), note('Kiểu nền'), kind, row, note('Hiệu ứng phủ'), over);
  if (amb) box.append(amb);
  box.append(mk('h2', { textContent: 'Hoa văn phủ' }), pat, note('Hoa văn vẽ mờ trên màu nền.'),
    mk('h2', { textContent: 'Chuỗi cảnh' }), scenes, note('Nhiều cảnh sẽ tự chạy lần lượt rồi lặp lại. Thêm cảnh ở thanh trên khung vẽ.'));
  // phím trong bảng không xoá/dời lớp; riêng Ctrl+Z / Ctrl+Y vẫn hoàn tác / làm lại
  box.addEventListener('keydown', e => {
    e.stopPropagation();
    if ((e.ctrlKey || e.metaKey) && !e.altKey && /^[zy]$/i.test(e.key) && !S.play) { e.preventDefault(); travel(e.key.toLowerCase() === 'y' || e.shiftKey ? 1 : -1); }
  });
  $('layers').prepend(box);
  function set(label, fn, key) {
    if (!S.draft || S.play) return;
    endEdit(true); rec(label, key); fn(S.draft.bg); markDirty(); redraw(); paint();
  }
  kind.onchange = () => set('đổi kiểu nền', bg => { bg.type = kind.value; if (kind.value === 'solid') bg.colors = [bg.colors[0]]; else if (bg.colors.length < 2) bg.colors = [bg.colors[0], '#000000']; });
  c1.onchange = () => set('đổi màu nền', bg => { bg.colors[0] = c1.value; });
  c2.onchange = () => set('đổi màu nền', bg => { bg.colors[1] = c2.value; });
  over.onchange = () => set('đổi hiệu ứng phủ', bg => { bg.overlay = over.value; });
  pat.onchange = () => set('đổi hoa văn', bg => { bg.pattern = pat.value; });
  const hex = c => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#000000');
  function paint() {
    const d = S.draft; box.hidden = !d || !!S.sel; if (box.hidden) return;
    const bg = d.bg || {}, cs = bg.colors || [];
    kind.value = cs.length < 2 ? 'solid' : bg.type || 'gradient'; c1.value = hex(cs[0]); c2.value = hex(cs[1]); c2.hidden = cs.length < 2;
    over.value = bg.overlay || 'none'; pat.value = bg.pattern || 'none';
    scenes.textContent = 'Số cảnh: ' + d.scenes.length;
    for (const x of [kind, c1, c2, over, pat]) x.disabled = !!S.play;
  }
  const base = drawTools;
  drawTools = function () { base(); paint(); };
  paint();
})();

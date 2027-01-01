'use strict';
/* global S, $, el, bridge, curLayers, rec, markDirty, redraw, say, endEdit, drawTools:writable */
// U12.2c — chọn font cho lớp chữ đang chọn: tìm, 4 nhóm, nạp font từ máy. Dùng chung phạm vi với tpl-editor.js.
(function (root) {
  const GROUPS = ['Chữ viết tay', 'Có chân sang trọng', 'Không chân', 'Trang trí'];
  const BUILTIN = [
    ['GreatVibes', 'Great Vibes', 0], ['DancingScript', 'Dancing Script', 0], ['Pacifico', 'Pacifico', 0], ['Charm', 'Charm', 0],
    ['Mali', 'Mali', 0], ['Itim', 'Itim', 0], ['Pangolin', 'Pangolin', 0], ['PatrickHand', 'Patrick Hand', 0],
    ['Sriracha', 'Sriracha', 0], ['Pattaya', 'Pattaya', 0], ['AmaticSC', 'Amatic SC', 0], ['SansitaSwashed', 'Sansita Swashed', 0],
    ['Cormorant', 'Cormorant Garamond', 1], ['PlayfairDisplay', 'Playfair Display', 1], ['Lora', 'Lora', 1], ['Merriweather', 'Merriweather', 1],
    ['NotoSerif', 'Noto Serif', 1], ['NotoSerifDisplay', 'Noto Serif Display', 1], ['CrimsonPro', 'Crimson Pro', 1], ['EBGaramond', 'EB Garamond', 1],
    ['Spectral', 'Spectral', 1], ['PlayfairDisplaySC', 'Playfair Display SC', 1], ['SourceSerif4', 'Source Serif 4', 1], ['Literata', 'Literata', 1],
    ['Vollkorn', 'Vollkorn', 1], ['Alegreya', 'Alegreya', 1], ['CormorantInfant', 'Cormorant Infant', 1], ['CormorantSC', 'Cormorant SC', 1],
    ['Montserrat', 'Montserrat', 2], ['BeVietnamPro', 'Be Vietnam Pro', 2], ['Roboto', 'Roboto', 2], ['OpenSans', 'Open Sans', 2],
    ['Nunito', 'Nunito', 2], ['Quicksand', 'Quicksand', 2], ['Raleway', 'Raleway', 2], ['Barlow', 'Barlow', 2],
    ['WorkSans', 'Work Sans', 2], ['JosefinSans', 'Josefin Sans', 2], ['Lexend', 'Lexend', 2], ['Inter', 'Inter', 2],
    ['Mulish', 'Mulish', 2], ['Sarabun', 'Sarabun', 2], ['ReadexPro', 'Readex Pro', 2], ['SourceSans3', 'Source Sans 3', 2],
    ['Archivo', 'Archivo', 2], ['NotoSans', 'Noto Sans', 2], ['IBMPlexSans', 'IBM Plex Sans', 2], ['Lobster', 'Lobster', 3],
    ['Bangers', 'Bangers', 3], ['Anton', 'Anton', 3], ['Oswald', 'Oswald', 3], ['Chonburi', 'Chonburi', 3],
    ['YesevaOne', 'Yeseva One', 3], ['Lemonada', 'Lemonada', 3], ['Comfortaa', 'Comfortaa', 3], ['Exo2', 'Exo 2', 3],
    ['ChakraPetch', 'Chakra Petch', 3], ['Baloo2', 'Baloo 2', 3]]
    .map(a => ({ id: a[0], name: a[1], group: GROUPS[a[2]] }));
  const plain = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
  const filter = (all, q, group) => all.filter(f => (!group || f.group === group) && plain(f.name).includes(plain(q || '').trim()));
  if (typeof module !== 'undefined' && module.exports) { module.exports = { GROUPS, BUILTIN, filter }; return; }

  let user = [];
  const box = el('div', ''); box.id = 'fontBox'; box.hidden = true;
  box.style.cssText = 'display:flex;flex-direction:column;gap:6px;margin:8px 0';
  const q = el('input', ''); q.type = 'search'; q.placeholder = 'Tìm font…';
  const grp = el('select', '');
  for (const g of ['', ...GROUPS, 'Font của tôi']) { const o = el('option', '', g || 'Tất cả nhóm'); o.value = g; grp.appendChild(o); }
  const list = el('select', ''); list.size = 7; list.setAttribute('aria-label', 'Font của lớp chữ');
  const note = el('div', 'empty', 'Máy này thiếu font của lớp, đang dùng font mặc định.');
  const add = el('button', 'lbtn', 'Nạp font từ máy'); add.type = 'button';
  box.append(q, grp, list, note, add);
  box.addEventListener('keydown', e => e.stopPropagation()); // gõ/Delete trong ô font không xoá lớp
  $('ltools').after(box);

  const sel = () => (S.draft ? curLayers().find(l => l.id === S.sel && l.type === 'text') : null);
  function paint() {
    const l = sel(); box.hidden = !l; if (!l) return;
    const all = BUILTIN.concat(user.map(f => ({ id: f.id, name: f.name, group: 'Font của tôi' })));
    list.textContent = '';
    for (const f of filter(all, q.value, grp.value)) { const o = el('option', '', f.name); o.value = f.id; list.appendChild(o);
      // S7.4d: mỗi dòng viết bằng chính font đó để xem trước (font của máy chưa nạp thì hiện kiểu mặc định)
      const stack = root.createTpl && root.createTpl.FONT_STACK && root.createTpl.FONT_STACK[f.id];
      if (stack) { o.style.fontFamily = stack; o.style.fontSize = '17px'; } }
    list.value = l.font;
    note.hidden = all.some(f => f.id === l.font);
  }
  q.oninput = grp.onchange = paint;
  list.onchange = () => {
    const l = sel(); if (!l || S.play || !list.value || l.font === list.value) return;
    endEdit(true); rec('đổi font'); l.font = list.value; markDirty(); paint(); redraw();
  };
  add.onclick = async () => {
    try {
      const r = await bridge.call('fontAdd', []);
      if (r && r.fonts) user = r.fonts;
      if (r && r.error) say(r.error, true); else if (r && r.added) say('Đã nạp ' + r.added + ' font.');
      paint();
    } catch (_) { say('Không nạp được font.', true); }
  };
  const base = drawTools;
  drawTools = function () { base(); paint(); };
  Promise.resolve(bridge.call('fontList', [])).then(r => { user = (r && r.fonts) || []; paint(); }).catch(() => {});
})(typeof window !== 'undefined' ? window : globalThis);

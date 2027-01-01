'use strict';
// S2.4: nhóm nhạc & hiệu ứng trên thanh trên (FULL/SMIX): Hot · LED FX · Map LED · Template.
// LED FX, Template là hai nút đã có (SA.3). Hot và Map LED không viết lại chức năng: chỉ bấm hộ phần tử cũ (R18).
(function () {
  const $ = id => document.getElementById(id);
  const fx = $('ledFxBtn'), tpl = $('tplTopBtn'), cats = $('cats');
  if (!fx || !tpl || !cats || !window.SUI || !SUI.popover) return;
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
  const top = (id, icon, name) => {
    const b = el('button', 'topfx nav led-only'); b.id = id; b.type = 'button';
    b.append(el('span', 'topfx-ic', icon), el('span', '', name)); b.title = name; b.setAttribute('aria-label', name);
    return b;
  };
  const hot = top('hotBtn', '🔥', 'Hot'), map = top('mapTopBtn', '▦', 'Map LED');
  fx.before(hot); tpl.before(map);
  // S2.7: chú thích khi rê chuột (tên đọc màn hình vẫn là aria-label)
  hot.title = 'Thể loại nhạc: chọn nhanh để tìm bài, thêm hoặc sửa thể loại';
  fx.title = 'Hiệu ứng phủ lên màn LED: hạt, viền, hiệu ứng toàn màn';
  map.title = 'Chia màn LED thành các vùng và căn chỉnh';
  tpl.title = 'Mở trình soạn Template cưới, tiệc';

  const body = el('div', 'hot'), grid = el('div', 'hot-grid'), bar = el('div', 'hot-bar');
  let editing = false, pop = null;
  const act = (text, fn, id) => { const b = el('button', 'hot-act nav', text); b.type = 'button'; b.id = id; b.onclick = fn; bar.append(b); return b; };
  // hộp nhập/xác nhận mở sau khi đã đóng popover để không bị che
  const run = target => { pop.close(); target.click(); };
  act('＋ Thêm thể loại', () => run($('addCat')), 'hotAdd');
  const edit = act('Sửa / xoá', () => { editing = !editing; draw(); }, 'hotEdit');
  act('Khôi phục mặc định', () => $('resetCat').click(), 'hotReset');
  body.append(grid, bar);
  function draw() {
    edit.setAttribute('aria-pressed', String(editing)); edit.textContent = editing ? 'Xong sửa' : 'Sửa / xoá';
    grid.replaceChildren(...[...cats.children].map(row => {
      const cell = el('div', 'hot-cell'), name = row.querySelector('.nm').textContent;
      const b = el('button', 'hot-cat nav' + (row.classList.contains('sel') ? ' sel' : ''), name); b.type = 'button'; b.title = name;
      b.onclick = () => run(row);
      cell.append(b);
      if (editing) for (const [cls, icon, verb] of [['edt', '✎', 'Đổi tên'], ['del', '✕', 'Xoá']]) {
        const o = el('button', 'hot-op nav ' + cls, icon); o.type = 'button'; o.setAttribute('aria-label', verb + ' ' + name);
        o.onclick = () => run(row.querySelector('.' + cls));
        cell.append(o);
      }
      return cell;
    }));
    if (!grid.children.length) grid.append(el('p', 'hot-empty', 'Chưa có thể loại. Bấm «Khôi phục mặc định».'));
    grid.classList.toggle('editing', editing);
  }
  // S6.2 — bảng Map LED: trạng thái + 5 nút, chỉ bấm hộ lệnh có sẵn (R18)
  const mb = el('div', 'mappop'), prog = el('p', 'mp-prog'), out = el('p', 'mp-out'), dot = el('span', 'mp-dot'), outText = el('span');
  out.append(dot, outText);
  let mpop = null;
  const mbtn = (id, text, fn, cls) => { const b = el('button', 'nav' + (cls ? ' ' + cls : ''), text); b.type = 'button'; b.id = id; b.onclick = fn; return b; };
  const pattern = async id => {   // bấm lần nữa mẫu đang hiện = tắt mẫu
    await ledSysRefresh();
    const b = $('ledSysTestBox').querySelector('[data-tp="' + id + '"]'); if (!b) return;
    (b.getAttribute('aria-checked') === 'true' ? $('ledSysTestBox').querySelector('[data-tp-stop]') : b).click();
  };
  const goTab = tab => bridge.call('ledMapTab', [tab]).catch(() => {});
  const openMap = tab => { mpop.close(); $('ledSysMap').click(); goTab(tab || 'map'); };   // S10.8: mở đúng tab
  mb.append(prog, out, mbtn('mpOpen', 'Mở trình Map LED', () => openMap('map'), 'mp-main'), mbtn('mpAlign', 'Căn vùng trên LED', () => openMap('map')),
    mbtn('mpChecker', 'Checker 1px', async () => { await pattern('checker1px'); openMap('cal'); }), mbtn('mpCabin', 'Số cabin', async () => { await pattern('cabin'); openMap('cal'); }),
    // Blackout là việc khẩn cấp: không mở thêm cửa sổ che bàn điều khiển, chỉ chuyển tab nếu Map LED đang mở
    mbtn('mpBlack', 'Blackout', () => { $('scrOff').click(); goTab('out'); }));
  const mapDraw = async () => {
    let i = null; try { i = await bridge.call('getLedOutput'); } catch (e) { i = null; }
    const eff = i && i.effective, n = eff && Array.isArray(eff.zones) ? eff.zones.length : 0, d = i && i.display;
    prog.textContent = 'Program: ' + (i && i.active && n ? 'đang dùng map (' + n + ' vùng)' : 'chưa dùng map');
    dot.classList.toggle('on', !!d); outText.textContent = 'Output A: ' + (d ? d.w + ' × ' + d.h : 'chưa thấy màn LED');
  };
  mpop = SUI.popover(map, { id: 'map', title: 'Map LED', content: mb, onOpen: mapDraw });
  bridge.on('led-output', () => { if (mpop.isOpen) mapDraw(); });
  pop = SUI.popover(hot, { id: 'hot', title: 'Thể loại nhạc', content: body, onOpen: () => { editing = false; draw(); } });
  new MutationObserver(() => { if (pop.isOpen) draw(); }).observe(cats, { childList: true });
  // S9.2h/i: Hot, Map LED hiện thêm ở KARAOKE bố cục mới (≥1280 px); Cổ điển vẫn ẩn và đóng bảng
  const wide = matchMedia('(min-width:1280px)');
  function karHot() {
    const c = document.body.classList, kar = wide.matches && c.contains('m-karaoke') && c.contains('kn');
    for (const x of [hot, map]) x.classList.toggle('led-only', !kar);
    if (c.contains('m-karaoke') && !kar) { pop.close(); mpop.close(); }
  }
  wide.addEventListener('change', karHot);
  new MutationObserver(karHot).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  karHot();
})();

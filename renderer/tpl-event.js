'use strict';
// S7.3: khung giữa có dòng «Xem hiệu ứng» + khối «Thông tin lễ cưới» (dùng lệnh tplEventGet/Set sẵn có).
(function () {
  const $ = id => document.getElementById(id), bridge = window.ytp;
  const mk = (t, p) => Object.assign(document.createElement(t), p || {});
  const fx = $('sFx');
  if (fx) {
    const row = mk('div', { id: 'fxRow' });
    row.append(fx, mk('span', { textContent: 'Xem hiệu ứng vào cảnh và nền động ngay trên khung vẽ.' }));
    $('stageWrap').before(row);
  }
  const F = [['loaiLe', 'Loại lễ', 40], ['chuRe', 'Chú rể', 40], ['coDau', 'Cô dâu', 40], ['ngay', 'Ngày', 0, 'date'], ['gio', 'Giờ', 20],
    ['diaDiem', 'Địa điểm', 120], ['nhaTrai', 'Nhà trai', 60], ['nhaGai', 'Nhà gái', 60], ['boNhaTrai', 'Bố nhà trai', 40], ['meNhaTrai', 'Mẹ nhà trai', 40],
    ['boNhaGai', 'Bố nhà gái', 40], ['meNhaGai', 'Mẹ nhà gái', 40], ['loiChuc', 'Lời chúc (tối đa 3 dòng)', 242, 'multi']];
  const box = mk('details', { id: 'evbox', open: innerHeight >= 850 }), grid = mk('div', { id: 'evgrid' }), note = mk('span', { id: 'evnote' });
  note.setAttribute('role', 'status');
  const sum = mk('summary', { textContent: 'Thông tin lễ cưới ' }); sum.append(note); box.append(sum, grid);
  const inp = {};
  for (const [k, label, max, kind] of F) {
    const l = mk('label', { textContent: label }), el = mk(kind === 'multi' ? 'textarea' : 'input', { id: 'ev-' + k });
    if (kind === 'date') el.type = 'date'; else el.maxLength = max;
    if (kind === 'multi') { el.rows = 2; l.className = 'wide'; }
    l.append(el); grid.append(l); inp[k] = el; el.addEventListener('change', save);
  }
  $('center').append(box);
  const fill = ev => { for (const k in inp) if (document.activeElement !== inp[k]) inp[k].value = (ev && ev[k]) || ''; };
  async function load() { try { const r = await bridge.call('tplEventGet'); fill(r && r.event); } catch (_) { note.textContent = '· chưa đọc được thông tin đã lưu'; } }
  async function save() {
    const v = {}; for (const k in inp) v[k] = inp[k].value;
    let r = null; try { r = await bridge.call('tplEventSet', [v]); } catch (_) { r = null; }
    if (!r || r.ok === false) { note.textContent = '· CHƯA lưu được'; return; }
    note.textContent = '· đã lưu';
    // bật (hoặc vẽ lại) «Xem chữ đã điền» để thấy mẫu tự điền
    const b = $('viewFilled'); if (b.getAttribute('aria-pressed') === 'true') b.click(); b.click();
  }
  window.addEventListener('focus', load);
  if (bridge) load();
})();

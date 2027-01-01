'use strict';
/* global S, $, el, say, bridge, keepFocus, endEdit, disarmLed */
// U12.13c-b — nút «Kho màn chờ» trong trình soạn Template: Lưu mẫu đang mở (đã điền chữ) vào kho có tên · chọn lại làm màn chờ · xoá khỏi kho.
// Chung phạm vi với tpl-editor.js (như tpl-font.js). Lệnh main: tplKhoList / tplKhoSave / tplKhoUse / tplKhoRemove (main/standbykho.js). Không tự bật màn chờ (R11).
(function (root) {
  const MSG = {
    INVALID: 'Mẫu này không hợp lệ nên chưa lưu vào kho được.',
    FULL: 'Kho màn chờ đã đầy. Xoá bớt một mục hoặc lưu đè lên mục cùng tên.',
    NOTFOUND: 'Mục này không còn trong kho.',
    ERR: 'Không thực hiện được. Thử lại sau.'
  };
  /** Câu báo cho kết quả lưu (thuần, test được). */
  const saveMsg = r => (r && r.ok ? (r.replaced ? 'Đã cập nhật \"' + r.name + '\" trong kho màn chờ.' : 'Đã lưu \"' + r.name + '\" vào kho màn chờ.') : r && r.reason === 'LICENSE' ? r.message : MSG[(r && r.reason) || 'ERR'] || MSG.ERR);
  /** Câu báo cho kết quả chọn làm màn chờ. */
  const useMsg = r => (r && r.ok ? 'Đã đặt \"' + r.name + '\" làm màn chờ' + (r.screen === 'STANDBY' ? ': màn hình đang ở chế độ màn chờ nên đã đổi ngay.' : '. Bấm nút Màn chờ ở điều khiển màn hình để hiện.') : r && r.reason === 'FREE' ? r.message : MSG[(r && r.reason) || 'ERR'] || MSG.ERR);
  if (typeof module !== 'undefined' && module.exports) { module.exports = { MSG, saveMsg, useMsg }; return; }

  const btn = el('button', 'lbtn', 'Kho màn chờ ▾'); btn.id = 'sKho'; btn.type = 'button'; btn.setAttribute('aria-haspopup', 'true'); btn.setAttribute('aria-expanded', 'false');
  btn.title = 'Kho màn chờ: lưu mẫu đang mở (chữ đã điền) vào danh sách có tên, rồi chọn lại nhanh làm màn chờ. Tối đa 12 mục.';
  $('sStandby').after(btn);
  const box = el('div', ''); box.id = 'khoBox'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Kho màn chờ');
  const name = el('input', ''); name.id = 'khoName'; name.type = 'text'; name.maxLength = 40; name.autocomplete = 'off'; name.spellcheck = false; name.setAttribute('aria-label', 'Tên trong kho');
  const save = el('button', 'lbtn', 'Lưu vào kho'); save.id = 'khoSave'; save.type = 'button';
  save.title = 'Lưu mẫu đang mở (chữ đã điền theo Thông tin lễ cưới) vào kho. Trùng tên thì ghi đè mục cũ. Không đổi màn chờ đang đặt.';
  const head = el('div', 'kh', ''), rowIn = el('div', 'kr', ''), list = el('div', ''); list.id = 'khoList';
  const count = el('span', '', ''); count.id = 'khoCount'; head.append(el('b', '', 'Kho màn chờ'), count);
  rowIn.append(name, save); box.append(head, rowIn, list); document.body.appendChild(box);
  box.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); btn.focus(); } });

  let items = [], max = 12, armed = null, armT = 0, busy = false;
  const open = () => !box.hidden;
  const draftOf = () => { const d = S.draft; return d ? { id: d.id, name: d.name, group: d.group, bg: d.bg, ...(d.ambient ? { ambient: d.ambient } : {}), scenes: d.scenes } : null; };
  function place() { const r = btn.getBoundingClientRect(); box.style.top = Math.round(r.bottom + 6) + 'px'; box.style.left = Math.max(8, Math.min(Math.round(r.left), window.innerWidth - 348)) + 'px'; }
  function close() { box.hidden = true; btn.setAttribute('aria-expanded', 'false'); armed = null; clearTimeout(armT); }
  function draw() {
    list.textContent = ''; count.textContent = items.length + '/' + max;
    save.disabled = busy || !S.draft || !!S.play;
    if (!items.length) { list.appendChild(el('div', 'empty', 'Kho còn trống. Mở một mẫu, đặt tên rồi bấm «Lưu vào kho».')); return; }
    for (const it of items) {
      const row = el('div', 'ki', ''); row.dataset.id = it.id;
      const nm = el('span', 'kn', it.name); nm.title = it.name;
      const use = el('button', 'lbtn ku', 'Đặt làm màn chờ'); use.type = 'button'; use.disabled = busy;
      const del = el('button', 'lbtn kd', armed === it.id ? 'Bấm lại để xoá' : 'Xoá'); del.type = 'button'; del.disabled = busy; del.classList.toggle('armed', armed === it.id);
      use.onclick = () => useCmd(it.id); del.onclick = () => delCmd(it.id);
      row.append(nm, use, del); list.appendChild(row);
    }
  }
  async function refresh() {
    let r = null; try { r = await bridge.call('tplKhoList'); } catch (e) { r = null; }
    if (r && r.ok) { items = r.items || []; max = r.max || 12; } else say(MSG.ERR, true);
    draw();
  }
  async function toggle() {
    if (S.play) return;
    if (open()) { close(); return; }
    endEdit(true); disarmLed(); place(); box.hidden = false; btn.setAttribute('aria-expanded', 'true');
    name.value = S.draft ? S.draft.name || '' : ''; await refresh(); name.focus(); name.select();
  }
  async function run(fn) { if (busy) return null; busy = true; draw(); let r = null; try { r = await fn(); } catch (e) { r = { ok: false, reason: 'ERR' }; } busy = false; return r; }
  async function saveCmd() {
    const d = draftOf(); if (!d || S.play) return;
    const r = await run(() => bridge.call('tplKhoSave', [d, name.value]));
    say(saveMsg(r), !(r && r.ok)); await refresh();
  }
  async function useCmd(id) { const r = await run(() => bridge.call('tplKhoUse', [id])); say(useMsg(r), !(r && r.ok)); if (r && r.reason === 'NOTFOUND') await refresh(); else draw(); }
  async function delCmd(id) {
    if (armed !== id) { armed = id; clearTimeout(armT); armT = setTimeout(() => { armed = null; draw(); }, 5000); draw(); say('Xoá khỏi kho màn chờ? Bấm lại trong 5 giây để xác nhận. Màn chờ đang đặt không đổi.'); return; }
    armed = null; clearTimeout(armT);
    const r = await run(() => bridge.call('tplKhoRemove', [id]));
    say(r && r.ok ? 'Đã xoá khỏi kho màn chờ.' : MSG.NOTFOUND, !(r && r.ok)); await refresh();
  }
  btn.onclick = () => { toggle(); };
  save.onclick = () => { saveCmd(); };
  name.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); saveCmd(); } });
  document.addEventListener('mousedown', e => { if (open() && !box.contains(e.target) && e.target !== btn) close(); });
  window.addEventListener('resize', () => { if (open()) place(); });
  new MutationObserver(() => { if (document.body.classList.contains('playing') && open()) close(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
})(typeof window !== 'undefined' ? window : globalThis);

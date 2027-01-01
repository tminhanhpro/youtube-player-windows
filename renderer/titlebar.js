'use strict';
// S2.1: thanh tiêu đề 40 px. Chỉ dựng khi main báo cửa sổ không viền (winState).
(async function () {
  let st = null;
  try { st = await window.ytp.call('winState'); } catch (_) { return; }
  if (!st || !st.frameless) return;
  const bar = document.createElement('div'); bar.id = 'titleBar';
  const name = document.createElement('span'); name.className = 'tb-name'; name.textContent = 'SLED CONTROL CENTER';
  bar.append(name);
  for (const [id, cmd, icon, label] of [['tbMin', 'winMin', '─', 'Thu nhỏ'], ['tbMax', 'winMax', '▢', 'Phóng to / khôi phục'], ['tbClose', 'winClose', '✕', 'Đóng']]) {
    const b = document.createElement('button'); b.type = 'button'; b.id = id; b.textContent = icon; b.title = label; b.setAttribute('aria-label', label);
    b.addEventListener('click', () => window.ytp.call(cmd));
    bar.append(b);
  }
  document.body.prepend(bar); document.body.classList.add('has-titlebar');
})();

'use strict';
// U21.3 + K21 — chip «Dùng thử còn N ngày», nhãn PRO, bộ đếm «hàng chờ 5/7 · cổ vũ còn 12».
// Chip và nhãn PRO không hiện ở KARAOKE (R15); ở KARAOKE bộ đếm chỉ hiện khi gần chạm giới hạn.
(function () {
  const NEAR_QUEUE = 2, NEAR_CHEER = 10;
  /** snap: { queue, queueMax, cheerLeft } (queueMax/cheerLeft = null khi không giới hạn) -> chữ bộ đếm ('' = ẩn). */
  function counts(snap, karaoke) {
    const s = snap || {}, out = [];
    const n = Array.isArray(s.queue) ? s.queue.length : Number(s.queue) || 0;
    if (typeof s.queueMax === 'number' && (!karaoke || n >= s.queueMax - NEAR_QUEUE)) out.push('hàng chờ ' + n + '/' + s.queueMax);
    if (typeof s.cheerLeft === 'number' && (!karaoke || s.cheerLeft <= NEAR_CHEER)) out.push('cổ vũ còn ' + s.cheerLeft);
    return out.join(' · ');
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { counts }; return; }

  const IDS = ['kmixOpen', 'ledSysRec', 'ledSysLive', 'ledFxBtn', 'ledSysMap', 'ledSysAuto', 'ledSysReplay', 'sbAuto', 'ledTplEdit', 'prepTpl', 'projNew', 'projSave', 'projOpen'];
  const css = document.createElement('style');
  css.textContent = 'body.m-karaoke #licChip{display:none}body:not(.m-karaoke) [data-pro]::after{content:"PRO";margin-left:.3em;font-size:.65em;opacity:.7}#licCounts{padding:2px 10px;font-size:12px;opacity:.85}#licCounts[hidden]{display:none}';
  document.head.appendChild(css);
  let chip = null, row = null, last = null;
  const karaoke = () => document.body.classList.contains('m-karaoke');
  function drawCounts() {
    if (!row) {
      const head = document.querySelector('.card.queue .qh'); if (!head) return;
      row = document.createElement('div'); row.id = 'licCounts'; row.setAttribute('role', 'status'); head.after(row);
    }
    const t = counts(last, karaoke());
    if (row.textContent !== t) row.textContent = t;
    row.hidden = !t;
  }
  async function draw() {
    if (!window.ytp) return;
    const r = await window.ytp.call('licenseBadge', []).catch(() => null);
    if (!r) return;
    last = { queue: r.queue, queueMax: r.queueMax, cheerLeft: r.cheerLeft };
    drawCounts();
    for (const id of IDS) { const b = document.getElementById(id); if (b) b.toggleAttribute('data-pro', !!r.label); }
    if (karaoke()) return;
    const at = document.getElementById('homeBtn');
    if (!chip && at) { chip = document.createElement('span'); chip.id = 'licChip'; chip.className = 'ochip led-only'; at.after(chip); }
    if (chip) { chip.textContent = String(r.label || '').replace(/^Dùng thử còn/, 'Dùng thử: còn'); chip.hidden = !r.label; }
  }
  if (window.ytp && window.ytp.on) window.ytp.on('state', d => { if (d && d.snap) { last = d.snap; drawCounts(); } });
  setInterval(draw, 30000);
  new MutationObserver(draw).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  draw();
})();

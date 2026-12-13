'use strict';
// U21.3 — chip «Dùng thử còn N ngày» trên thanh trên + nhãn PRO. Không hiện ở KARAOKE (R15).
(function () {
  const IDS = ['kmixOpen', 'ledSysRec', 'ledSysLive', 'ledFxBtn'];
  const css = document.createElement('style');
  css.textContent = 'body.m-karaoke #licChip{display:none}body:not(.m-karaoke) [data-pro]::after{content:"PRO";margin-left:.3em;font-size:.65em;opacity:.7}';
  document.head.appendChild(css);
  let chip = null;
  async function draw() {
    if (document.body.classList.contains('m-karaoke') || !window.ytp) return;
    const r = await window.ytp.call('licenseBadge', []).catch(() => null);
    if (!r) return;
    const at = document.getElementById('prepBtn');
    if (!chip && at) { chip = document.createElement('span'); chip.id = 'licChip'; chip.className = 'ochip led-only'; at.before(chip); }
    if (chip) { chip.textContent = r.label; chip.hidden = !r.label; }
    for (const id of IDS) { const b = document.getElementById(id); if (b) b.toggleAttribute('data-pro', !!r.label); }
  }
  setInterval(draw, 30000);
  new MutationObserver(draw).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  draw();
})();

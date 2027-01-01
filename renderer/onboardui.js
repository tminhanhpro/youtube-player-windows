'use strict';
/**
 * UX.12b-2 — HƯỚNG DẪN LẦN ĐẦU: LỚP GIAO DIỆN (làm mờ nền, khung sáng chỉ vào đúng nút, thẻ chữ + Lùi/Tiếp/Bỏ qua).
 * Logic quyết định/lưu nằm ở onboard.js (thuần) + IPC onboardingGet/Begin/Finish (main, chỉ cửa sổ chủ).
 *
 * - Chỉ FULL/SMIX; KARAOKE KHÔNG BAO GIỜ (R15): không dựng node nào, không gọi IPC. ĐANG DIỄN (body.m-live) cũng không tự hiện.
 * - Dựng hoàn toàn bằng JS lúc cần (không có nút nào trong dashboard.html → bảng kiểm kê nút không đổi, KARAOKE không có gì để ẩn).
 * - Chữ chèn bằng textContent (không chèn HTML).
 * - Phím khi đang mở: Enter/→ tiếp · ← lùi · Esc bỏ qua · Tab xoay vòng trong thẻ; mọi phím khác bị chặn (Enter không chạy nút GO bên dưới).
 * - Kết cục ghi qua onboardingFinish: hết bước = 'finished', Bỏ qua/Esc = 'skipped', «Để sau» ở câu hỏi người dùng cũ = 'declined'.
 * - Đổi sang KARAOKE hoặc vào ĐANG DIỄN khi đang mở → tự đóng (ghi 'skipped').
 *
 * API: window.ytpOnboardUI = { start(kind: 'tour'|'ask'|'replay') -> bool, isOpen(), state(), close(how?) }
 *   'tour'/'ask' = như tự động (không ghi «đã hiện»: việc đó do auto() làm qua onboardingBegin) · 'replay' = xem lại bằng tay (Cài đặt → Thông tin, UX.12b-3).
 */
(function (root) {
  const O = root.ytpOnboard, bridge = root.ytp, doc = root.document;
  if (!O || !bridge || !doc || !doc.body) return;
  const body = doc.body;
  const curMode = () => (root.ytpCommands && root.ytpCommands.curMode ? root.ytpCommands.curMode(doc) : 'KARAOKE');
  const inLive = () => body.classList.contains('m-live');
  const allowed = () => O.MODES.includes(curMode());
  const call = (m, a) => { try { return Promise.resolve(bridge.call(m, a || [])).catch(() => null); } catch (e) { return Promise.resolve(null); } };

  let ui = null;      // { kind, steps, i, root, hole, card, ..., prevFocus }
  let busy = false, timer = null, lastNone = null;   // lastNone: chế độ mà main đã trả 'none' → không hỏi lại mỗi lần body đổi class

  const el = (tag, cls, text) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  // S2.6: phần tử nằm trong menu «Thêm» đang đóng thì chỉ vào nút «Thêm».
  const target = sel => { const n = doc.querySelector(sel); return n && n.closest('#moreBox') && !n.getClientRects().length ? doc.getElementById('cmdMore') : n; };
  const shown = sel => { const n = target(sel); return !!n && !n.hidden && n.getClientRects().length > 0; };
  const vp = () => ({ w: root.innerWidth || doc.documentElement.clientWidth, h: root.innerHeight || doc.documentElement.clientHeight });

  function build(kind) {
    const rootEl = el('div', 'obroot'); rootEl.id = 'obRoot';
    const dim = el('div', 'obdim'), hole = el('div', 'obhole'); hole.hidden = true;
    const card = el('div', 'obcard'); card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-labelledby', 'obTitle'); card.setAttribute('aria-describedby', 'obText');
    const cnt = el('div', 'obcount'), title = el('h2', 'obtitle'), text = el('p', 'obtext'); title.id = 'obTitle'; text.id = 'obText'; cnt.id = 'obCount';
    const row = el('div', 'obrow');
    const skip = el('button', 'obbtn ghost', 'Bỏ qua'), back = el('button', 'obbtn', 'Lùi'), next = el('button', 'obbtn primary', 'Tiếp');
    for (const [b, id] of [[skip, 'obSkip'], [back, 'obBack'], [next, 'obNext']]) { b.type = 'button'; b.id = id; }
    row.append(skip, el('span', 'obsp'), back, next);
    card.append(cnt, title, text, row); rootEl.append(dim, hole, card); body.appendChild(rootEl);
    return { rootEl, dim, hole, card, cnt, title, text, skip, back, next, row, kind };
  }

  function place(step) {
    const u = ui; if (!u) return;
    let rect = null;
    if (step && step.target && shown(step.target)) { const n = target(step.target); try { n.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { /* bỏ qua */ } rect = n.getBoundingClientRect(); }
    const V = vp(), h = O.hole(rect, 6, V);
    u.hole.hidden = !h; u.dim.hidden = !!h;                 // có khung sáng thì khung tự làm mờ phần còn lại (box-shadow); không có thì mờ cả màn
    if (h) { u.hole.style.left = h.left + 'px'; u.hole.style.top = h.top + 'px'; u.hole.style.width = h.width + 'px'; u.hole.style.height = h.height + 'px'; }
    const cr = u.card.getBoundingClientRect(), p = O.place(rect, { w: cr.width, h: cr.height }, V, 14);
    u.card.style.left = p.left + 'px'; u.card.style.top = p.top + 'px'; u.card.dataset.side = p.side;
  }

  function render() {
    const u = ui; if (!u) return;
    if (u.kind === 'ask') {
      u.cnt.textContent = ''; u.cnt.hidden = true; u.title.textContent = O.ASK.title; u.text.textContent = O.ASK.text;
      u.skip.textContent = O.ASK.no; u.back.textContent = O.ASK.yes; u.back.className = 'obbtn primary'; u.next.hidden = true;
      u.skip.className = 'obbtn ghost';
      place(null); return;
    }
    const st = u.steps[u.i];
    u.cnt.hidden = false; u.cnt.textContent = 'Bước ' + st.n + '/' + st.of;
    u.title.textContent = st.title; u.text.textContent = st.text;
    u.back.disabled = u.i === 0; u.next.textContent = u.i === u.steps.length - 1 ? 'Xong' : 'Tiếp';
    u.card.dataset.id = st.id;
    place(st);
    u.next.focus({ preventScroll: true });
  }

  function finishWith(how) {
    const u = ui; if (!u) return;
    const step = u.kind === 'ask' ? 0 : u.i;
    teardown();
    call('onboardingFinish', [how, step]);
  }
  function teardown() {
    const u = ui; if (!u) return; ui = null;
    root.removeEventListener('keydown', onKey, true); root.removeEventListener('resize', onResize);
    if (u.rootEl.parentNode) u.rootEl.parentNode.removeChild(u.rootEl);
    try { if (u.prevFocus && u.prevFocus.focus && doc.contains(u.prevFocus)) u.prevFocus.focus({ preventScroll: true }); } catch (e) { /* bỏ qua */ }
  }
  function go(dir) {
    const u = ui; if (!u || u.kind === 'ask') return;
    const to = O.move(u.i, dir, u.steps.length);
    if (to < 0) { finishWith('finished'); return; }
    u.i = to; render();
  }
  const onResize = () => { if (ui) render(); };
  function onKey(e) {
    const u = ui; if (!u) return;
    const k = e.key, inCard = e.target && u.card.contains(e.target);
    if (k === 'Tab') {                                       // xoay vòng trong thẻ
      const bs = [...u.card.querySelectorAll('button')].filter(b => !b.disabled && !b.hidden); if (!bs.length) return;
      const at = bs.indexOf(doc.activeElement); let to = e.shiftKey ? at - 1 : at + 1;
      if (at < 0) to = 0; if (to < 0) to = bs.length - 1; if (to >= bs.length) to = 0;
      e.preventDefault(); e.stopPropagation(); bs[to].focus(); return;
    }
    e.stopImmediatePropagation();                            // mọi phím khác: không lọt xuống app (Enter không chạy GO, Ctrl+Shift+P không mở hộp tìm lệnh…)
    if (k === 'Escape') { e.preventDefault(); finishWith(u.kind === 'ask' ? 'declined' : 'skipped'); return; }
    if (u.kind === 'ask') { if (k === 'Enter' && !inCard) { e.preventDefault(); u.back.click(); } return; }
    if (k === 'ArrowRight') { e.preventDefault(); go(1); return; }
    if (k === 'ArrowLeft') { e.preventDefault(); go(-1); return; }
    if (k === 'Enter' && !(inCard && e.target.tagName === 'BUTTON')) { e.preventDefault(); go(1); }   // Enter trên nút thì để nút tự bấm (Bỏ qua/Lùi/Tiếp)
  }

  function open(kind, steps) {
    const u = build(kind); u.steps = steps || []; u.i = 0; u.prevFocus = doc.activeElement; ui = u;
    if (kind === 'ask') {
      u.skip.onclick = () => finishWith('declined');
      u.back.onclick = () => { teardown(); const st = O.plan(shown); if (st.length) open('tour', st); };   // «Xem hướng dẫn» → chạy 5 bước, kết thúc ghi 'finished'
    } else {
      u.skip.onclick = () => finishWith('skipped'); u.back.onclick = () => go(-1); u.next.onclick = () => go(1);
    }
    root.addEventListener('keydown', onKey, true); root.addEventListener('resize', onResize);
    render();
    return true;
  }

  function start(kind) {
    if (ui || !allowed() || inLive()) return false;
    if (kind === 'ask') return open('ask');
    if (kind === 'tour' || kind === 'replay') { const steps = O.plan(shown); return steps.length ? open('tour', steps) : false; }
    return false;
  }

  /** Tự chạy: hỏi main xem có cần hiện không (máy mới → tour, máy cũ → ask, còn lại none). Ghi «đã hiện» NGAY (onboardingBegin) rồi mới dựng. */
  async function auto() {
    if (ui || busy || !allowed() || inLive() || lastNone === curMode()) return;
    busy = true;
    try {
      const mode = curMode(), g = await call('onboardingGet');
      if (!g || ui || curMode() !== mode || inLive()) return;
      if (g.action !== 'tour' && g.action !== 'ask') { lastNone = mode; return; }
      if (g.action === 'tour') { if (!O.plan(shown).length) return; await call('onboardingBegin', ['tour']); if (!ui && allowed() && !inLive()) start('tour'); }
      else if (g.action === 'ask') { await call('onboardingBegin', ['ask']); if (!ui && allowed() && !inLive()) start('ask'); }
    } finally { busy = false; }
  }
  const later = ms => { clearTimeout(timer); timer = setTimeout(auto, ms); };

  new MutationObserver(() => {
    if (ui && (!allowed() || inLive())) { finishWith('skipped'); return; }
    if (!ui) later(500);
  }).observe(body, { attributes: true, attributeFilter: ['class'] });

  root.ytpOnboardUI = {
    start, isOpen: () => !!ui,
    state: () => (ui ? { kind: ui.kind, i: ui.i, n: ui.steps.length, id: ui.kind === 'ask' ? 'ask' : ui.steps[ui.i].id } : null),
    close: how => { if (ui) finishWith(how || 'skipped'); }
  };
  later(900);
})(typeof window !== 'undefined' ? window : globalThis);

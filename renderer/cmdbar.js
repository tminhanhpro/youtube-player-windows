'use strict';
// S2.5 + S2.6 (FULL/SMIX): 11 nút lệnh bên phải thanh trên và menu «Thêm».
// Không viết lại chức năng: mỗi nút bấm hộ nút cũ; menu «Thêm» CHỨA CHÍNH các phần tử cũ (giữ id, sự kiện — R18).
// Về KARAOKE thì trả mọi phần tử đúng chỗ cũ (R15).
(function () {
  const $ = id => document.getElementById(id);
  const top = document.querySelector('header.top'), grow = top && top.querySelector(':scope>.grow');
  if (!grow) return;
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };

  const bar = el('span', 'cmdbar led-only'); bar.id = 'cmdBar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Lệnh sân khấu');
  // [id, biểu tượng, nhãn, chú thích, nút cũ, lớp thêm]
  const CMDS = [
    ['cmdAuto', 'play', 'Tự chạy', 'Tự phát lần lượt theo danh sách, không cần bấm từng bài', 'ledSysAuto', 'full-only'],
    ['cmdLive', 'wifi', 'Phát trực tiếp', 'Phát hình màn LED lên YouTube', 'ledSysLive', 'full-only'],
    ['cmdRec', 'dot', 'Ghi', 'Ghi lại hình màn LED thành file video', 'ledSysRec', 'full-only tb-red'],
    ['cmdReplay', 'replay', 'Replay', 'Chiếu lại vài giây vừa qua trên màn LED', 'ledSysReplay', 'full-only tb-purple'],
    ['cmdLed', 'fullscreen', 'Mở LED', 'Mở xuất hình ra TV/LED và hiện lại hình đang phát', 'scrOn', 'tb-blue'],
    ['cmdTv2', 'fullscreen', 'TV 2', 'Mở hoặc đóng màn hình thứ hai chiếu lại màn LED', 'ledTv2', 'tb-blue'],
    ['cmdStandby', 'pause', 'Màn chờ', 'Màn LED hiện hình chờ, nhạc vẫn phát', 'scrStandby', ''],
    ['cmdLong', 'eq', 'Long View', 'Đếm ngược bài đang phát bằng chữ lớn (phím L)', 'ledSysLong', 'full-only'],
    ['cmdOff', 'cut', 'Tắt LED', 'Đóng cửa sổ LED, nhạc vẫn phát', 'ledSysOff', 'tb-red'],
    ['cmdChat', 'note', 'Chat', 'Nhắn qua lại với điện thoại đang kết nối', 'prepChat', '']
  ];
  const make = (id, icon, name, tip, cls) => {
    const b = el('button', ('topfx nav ' + cls).trim()), ic = el('span', 'topfx-ic ic'); b.id = id; b.type = 'button';
    ic.innerHTML = (window.ICONS && window.ICONS[icon]) || '';
    b.append(ic, el('span', '', name)); b.title = tip; b.setAttribute('aria-label', name); bar.append(b); return b;
  };
  for (const [id, icon, name, tip, target, cls] of CMDS) make(id, icon, name, tip, cls).onclick = () => { closeMore(); const t = $(target); if (t) t.click(); };
  const more = make('cmdMore', 'more', 'Thêm', 'Các lệnh còn lại: dự án, chuẩn bị, công cụ, cài đặt', '');
  more.setAttribute('aria-haspopup', 'dialog'); more.setAttribute('aria-expanded', 'false');

  const box = el('div', 'morebox'); box.id = 'moreBox'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Thêm');
  grow.after(bar); top.append(box);
  // thứ tự trong menu; mỗi mục một hàng
  const MOVE = ['#projBar', '#prepBar', ':scope>.tools', '#outBar', '#kmixOpen', '#liveSw', ':scope>.mcgrp:not(.tgrp)', ':scope>.tgrp', ':scope>.chip'];
  const items = MOVE.map(s => top.querySelector(s)).filter(Boolean).map(node => ({ node, mark: document.createComment('s26') }));
  for (const it of items) it.node.before(it.mark);

  // S11.8u: FULL/SMIX đồng hồ luôn hiện ở cuối thanh trên; KARAOKE bố cục mới giữ trong «Thêm», Cổ điển giữ chỗ cũ.
  const clk = $('clock'), clkMark = document.createComment('clock'); clk.before(clkMark);
  function placeClock() {
    if (karNewOn()) { if (clk.parentNode !== box) box.append(clk); }
    else if (!document.body.classList.contains('m-karaoke')) { if (bar.nextSibling !== clk) bar.after(clk); }
    else if (clkMark.nextSibling !== clk) clkMark.after(clk);
  }
  function closeMore() { if (box.hidden) return; box.hidden = true; more.setAttribute('aria-expanded', 'false'); }
  function openMore() { box.hidden = false; more.setAttribute('aria-expanded', 'true'); }
  more.onclick = () => (box.hidden ? openMore() : closeMore());
  // hộp thoại mở từ một mục trong menu nằm ngoài menu: bấm vào đó không đóng menu
  document.addEventListener('pointerdown', e => { if (!box.hidden && !box.contains(e.target) && !more.contains(e.target) && !e.target.closest('#modal,#qrPop,.s-pop')) closeMore(); }, true);
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || box.hidden) return;
    if (box.querySelector('.opop:not([hidden]),.ledmenu:not([hidden]),.tmorepop:not([hidden])') || ($('modal') && !$('modal').hidden)) return;   // lớp trong đóng trước
    e.preventDefault(); e.stopPropagation(); closeMore(); more.focus();
  });

  let inBox = false;
  // S9.2g/j/k: KARAOKE bố cục mới có lệnh màn LED, Chat và «Thêm»; Cổ điển giữ ẩn cả thanh
  const wide = matchMedia('(min-width:1280px)');
  const karNewOn = () => { const c = document.body.classList; return wide.matches && c.contains('m-karaoke') && c.contains('kn'); };
  function karBar() {
    const on = karNewOn();
    bar.classList.toggle('kn-bar', on); bar.classList.toggle('led-only', !on);
    $('cmdLong').classList.toggle('full-only', !on);
  }
  wide.addEventListener('change', () => place());
  function place() {
    karBar(); placeClock();
    const want = !document.body.classList.contains('m-karaoke') || karNewOn();
    if (want === inBox) return;
    inBox = want; closeMore();
    for (const it of items) { if (want) box.append(it.node); else it.mark.after(it.node); }
  }
  new MutationObserver(place).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  place();
  const tv2 = $('ledTv2');
  if (tv2) new MutationObserver(() => $('cmdTv2').setAttribute('aria-pressed', tv2.getAttribute('aria-pressed'))).observe(tv2, { attributes: true, attributeFilter: ['aria-pressed'] });
  // S11.7m: khung Console ẩn dải «Đang lên LED» (đèn GHI/LIVE, công tắc Tự chạy) nên chính nút trên thanh phải báo đang chạy.
  // Chỉ soi lại đèn / mục menu sẵn có (không giữ trạng thái riêng). Giờ chạy nằm ở chú thích để nút không đổi bề rộng, thanh trên không xô.
  function mirror(btnId, srcId, running, tipOf) {
    const b = $(btnId), src = $(srcId);
    if (!b || !src) return;
    const label = b.lastChild, name = label.textContent, tip = b.title;
    const sync = () => {
      const run = running(src);
      b.classList.toggle('run', !!run); b.classList.toggle('run-wait', !!run && run.wait === true);
      const text = run ? run.text : name;
      if (label.textContent !== text) label.textContent = text;
      b.title = run ? tipOf(src) : tip; b.setAttribute('aria-label', run ? name + ': ' + text : name);
    };
    new MutationObserver(sync).observe(src, { attributes: true, childList: true, characterData: true, subtree: true });
    sync();
  }
  mirror('cmdRec', 'lampRec', l => !l.hidden && { text: 'Đang ghi' }, l => l.textContent.replace('●', '').trim() + ' — bấm để mở hộp Ghi hình (dừng ở đó)');
  mirror('cmdLive', 'lampLive', l => !l.hidden && (l.classList.contains('k-hold') ? { text: 'Đang nối lại', wait: true } : l.classList.contains('k-wait') ? { text: 'Đang kết nối', wait: true } : { text: 'Đang LIVE' }),
    l => l.textContent.replace('●', '').trim() + ' — bấm để mở hộp Phát trực tiếp (dừng ở đó)');
  mirror('cmdReplay', 'ledSysReplay', m => m.classList.contains('on') && { text: 'Đang nhớ' }, () => 'Đang giữ lại vài giây gần nhất để chiếu lại — bấm để mở hộp Replay');
  mirror('cmdAuto', 'ledSysAuto', m => m.classList.contains('on') && { text: 'Đang chạy' }, () => 'Tự chạy đang chạy — bấm để mở hộp Tự chạy (dừng ở đó)');
  window.ytpCmdBar = { open: openMore, close: closeMore };
})();

'use strict';
// S9.2 — KARAOKE bố cục mới (Tìm bài · Playlist · Program + ĐÃ HÁT · Master). Không viết lại chức năng (R18).
// Mặc định vẫn «Cổ điển»; bật ở cuối menu chọn chế độ hoặc Cài đặt → Giao diện (S9.2d). Nhớ theo máy.
(function () {
  const menu = document.getElementById('modeMenu'); if (!menu) return;
  const $ = id => document.getElementById(id);
  const b = document.createElement('button'); b.type = 'button'; b.id = 'karNewBtn'; b.className = 'karsw nav'; b.setAttribute('role', 'menuitemcheckbox');
  b.title = 'Đổi giữa bố cục KARAOKE mới và bố cục cổ điển';
  menu.append(b);

  // S9.2b: ĐÃ HÁT dưới Program, dùng chung danh sách với hộp «Đã hát»
  const right = document.querySelector('aside.right'), count = $('sungBtn');
  const sung = document.createElement('div'); sung.id = 'knSung'; sung.className = 'card sgdlg';
  const head = document.createElement('b'); head.textContent = 'ĐÃ HÁT'; sung.append(head);
  if (right) right.append(sung);
  let view = null;
  const sungDraw = () => {
    if (view) view.refresh();
    else if (window.sledSung) view = window.sledSung.build(sung, { call: (m, a) => bridge.call(m, a), toast: m => toast(m) });
  };

  const wide = matchMedia('(min-width:1280px)');
  let on = false, active = false; try { on = localStorage.getItem('ui.kar') === 'new'; } catch (e) { /* mặc định cổ điển */ }
  let told = false, ready = !window.ytp;   // chỉ báo sau khi đã đọc lựa chọn lưu ở main
  const remember = () => { try { localStorage.setItem('ui.kar', on ? 'new' : 'classic'); } catch (e) { /* chỉ nhớ trong phiên */ } };
  function take(v) { if (v !== 'new' && v !== 'classic') return; on = told = v === 'new'; remember(); }
  function tell() {
    if (!ready || on === told) return;
    told = on; window.ytp.call('karNewSet', [on]).catch(() => {});
  }
  function sync() {
    tell();
    const body = document.body, want = on && wide.matches && body.classList.contains('m-karaoke');
    body.classList.toggle('kn', on);
    b.setAttribute('aria-checked', String(on));
    b.textContent = 'Bố cục KARAOKE mới: ' + (on ? 'Bật' : 'Tắt');
    if (typeof dockMaster !== 'function') return;
    const pop = $('masterPop');
    if (want) {   // Master thành cột thứ tư
      dockMaster(true);
      const grid = document.querySelector('.body');
      if (pop.parentNode !== grid) grid.append(pop);
      if (!active) sungDraw();
    } else if (active && !body.classList.contains('console')) dockMaster(false);
    active = want;
  }
  b.onclick = () => { on = !on; remember(); sync(); };
  if (window.ytp) {
    if (window.ytp.on) window.ytp.on('kar-layout', v => { take(v); sync(); });
    window.ytp.call('getKarLayout').then(take, () => {}).then(() => { ready = true; sync(); });
  }
  new MutationObserver(() => setTimeout(sync, 0)).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  if (count) new MutationObserver(() => { if (active) sungDraw(); }).observe(count, { childList: true, characterData: true, subtree: true });
  wide.addEventListener('change', sync);
  addEventListener('load', sync);   // dashboard.js nạp sau file này
  sync();
})();

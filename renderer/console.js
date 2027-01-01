// S3.1 — khung lưới FULL: chỉ bọc các nút chuyển cảnh, không di chuyển video/iframe
(() => {
  const panel = document.getElementById('ledPanel'), prev = document.getElementById('ledPrev');
  const center = document.querySelector('section.center'), toggle = document.getElementById('ledToggle');
  if (!panel || !prev || !center) return;
  // id chỉ gắn ở FULL (KARAOKE giữ nguyên, R15)
  const col = document.createElement('div');
  col.id = 'transCol';
  col.append(...[...panel.children].filter(e => e !== prev));
  panel.append(col);
  let opened = false;
  const sync = () => {
    const smix = document.body.classList.contains('m-kmix');
    // S9.3: SMIX dùng chung khung Console với FULL (hàng trên thấp hơn, xem console.css)
    const full = (document.body.classList.contains('m-full') || smix) && innerWidth >= 1280;
    // cột trái: mỗi chế độ nhớ riêng; SMIX mặc định thu gọn thành rail
    let rail = false;
    try { rail = smix ? localStorage.getItem('ui.railSmix') !== '0' : localStorage.getItem('ui.rail') === '1'; } catch {}
    document.body.classList.toggle('rail', rail);
    col.inert = smix;   // chuyển cảnh chỉ chạy ở FULL: ở SMIX giữ chỗ, không cho bấm
    if (full) center.id = 'cardSearch'; else center.removeAttribute('id');
    if (full && panel.hidden && !opened && toggle) { opened = true; toggle.click(); }
    document.body.classList.toggle('console', full && !panel.hidden);
    if (typeof dockMaster === 'function') dockMaster(full && !panel.hidden);
  };
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(sync).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
  addEventListener('resize', sync);
  sync();
})();

// S3.2 — chip thể loại nhanh: phản chiếu #cats, bấm = bấm dòng gốc
(() => {
  const cats = document.getElementById('cats'), bar = document.getElementById('chipbar');
  if (!cats || !bar) return;
  const box = document.createElement('div');
  box.id = 'quickCats';
  bar.after(box);
  const draw = () => box.replaceChildren(...[...cats.children].map(row => {
    const name = row.querySelector('.nm')?.textContent;
    if (!name) return '';
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = name; b.className = 'nav' + (row.classList.contains('sel') ? ' sel' : '');
    b.onclick = () => row.click();
    return b;
  }));
  new MutationObserver(draw).observe(cats, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  draw();
})();

// S3.4 — thu gọn cột trái thành rail dọc, nhớ trạng thái
(() => {
  const center = document.querySelector('section.center');
  if (!center) return;
  const make = (id, text, label) => {
    const b = document.createElement('button');
    b.type = 'button'; b.id = id; b.className = 'nav'; b.textContent = text;
    b.title = label; b.setAttribute('aria-label', label);
    center.prepend(b);
    return b;
  };
  const rail = make('cardRail', '▶ KARAOKE · YOUTUBE · PLAYLIST', 'Mở cột Tìm bài và Playlist');
  const fold = make('cardFold', '◀ Thu gọn', 'Thu gọn cột Tìm bài và Playlist');
  const set = on => {
    document.body.classList.toggle('rail', on);
    try { localStorage.setItem(document.body.classList.contains('m-kmix') ? 'ui.railSmix' : 'ui.rail', on ? '1' : '0'); } catch {}
  };
  fold.onclick = () => { set(true); rail.focus(); };
  rail.onclick = () => { set(false); fold.focus(); };
})();

// S3.5 — card Playlist: ô dán link ngay trong card (dùng lệnh addLink cũ)
(() => {
  const list = document.getElementById('qlist');
  if (!list) return;
  const row = document.createElement('div'), input = document.createElement('input'), add = document.createElement('button');
  row.id = 'plPaste';
  input.id = 'plLink'; input.className = 'nav'; input.placeholder = 'Dán link YouTube…'; input.setAttribute('aria-label', 'Link YouTube');
  add.id = 'plAdd'; add.type = 'button'; add.className = 'nav'; add.textContent = 'Thêm';
  row.append(input, add);
  list.before(row);
  const send = async () => {
    const v = input.value.trim();
    if (!v || add.disabled) return;
    add.disabled = true;
    try {
      const code = await bridge.call('addLink', [v]);
      toast(code === -1 ? 'Link YouTube không hợp lệ' : code === 0 ? 'Đang phát bài vừa dán' : code === 1 ? 'Đã thêm vào hàng đợi' : code === 2 ? 'Bài này đã có trong hàng đợi' : 'Hàng đợi đã đầy');
      if (code === 0 || code === 1) input.value = '';
    } finally { add.disabled = false; }
  };
  add.onclick = send;
  input.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') send(); };
})();

// S3.5b — «Lặp danh sách» trong card Playlist
(() => {
  const list = document.getElementById('qlist');
  if (!list) return;
  const b = document.createElement('button');
  b.type = 'button'; b.id = 'plLoop'; b.className = 'nav'; b.textContent = '🔁 Lặp danh sách';
  b.title = 'Hát xong bài nào thì đưa bài đó xuống cuối hàng đợi';
  list.before(b);
  const stop = document.getElementById('b-stopend');   // T3.2: chung một hàng với «Lặp danh sách» cho đỡ tốn chiều cao
  if (stop) { const row = document.createElement('div'); row.id = 'plModes'; b.before(row); row.append(stop, b); }
  let on = false;
  const draw = () => { on = !!(typeof snap !== 'undefined' && snap && snap.repeatList); b.setAttribute('aria-pressed', String(on)); };
  b.onclick = e => { e.stopPropagation(); bridge.call('setRepeatList', [!on]); };
  setInterval(() => { if (document.body.classList.contains('console')) draw(); }, 300);
  draw();
})();

// S3.6 — card Preview: thanh tua, «Từ đầu», ▶ cho clip đang soi trước
(() => {
  const prev = document.getElementById('ledPrev');
  if (!prev) return;
  const el = (tag, props) => Object.assign(document.createElement(tag), props);
  const bar = el('div', { id: 'pvBar' });
  const time = el('span', { id: 'pvTime' }), tag = el('span', { id: 'pvTag' });
  const seek = el('input', { id: 'pvSeek', type: 'range', min: 0, max: 1000, value: 0, className: 'nav' });
  const start = el('button', { id: 'pvStart', type: 'button', textContent: 'Từ đầu', className: 'nav' });
  const play = el('button', { id: 'pvPlay', type: 'button', className: 'nav' });
  seek.setAttribute('aria-label', 'Tua clip Preview');
  play.setAttribute('aria-label', 'Phát hoặc dừng clip Preview');
  bar.append(time, tag, seek, start, play);
  prev.append(bar);
  const video = () => [...prev.querySelectorAll('video')].find(v => Number.isFinite(v.duration) && v.duration > 0);
  const mmss = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const draw = () => {
    const v = video();
    seek.disabled = start.disabled = play.disabled = !v;
    time.textContent = v ? mmss(v.currentTime) + ' / ' + mmss(v.duration) : '--:-- / --:--';
    // S3.6b: clip ở Preview cũng đang chiếu trên LED → «SOI PROGRAM»
    const soi = typeof ledOn !== 'undefined' && ledOn === 'CLIP' && !!ledProg && !!ledPrevClip && ledProg.id === ledPrevClip.id;
    tag.textContent = [soi ? 'SOI PROGRAM' : '', v && v.muted ? 'MUTED' : ''].filter(Boolean).join(' · ');
    play.textContent = v && !v.paused ? '❚❚' : '▶';
    seek.value = v ? Math.round(v.currentTime / v.duration * 1000) : 0;
  };
  seek.oninput = () => { const v = video(); if (v) v.currentTime = seek.value / 1000 * v.duration; };
  start.onclick = () => { const v = video(); if (v) v.currentTime = 0; };
  play.onclick = () => { const v = video(); if (v) v.paused ? v.play().catch(() => {}) : v.pause(); draw(); };
  bar.onclick = e => e.stopPropagation();
  setInterval(() => { if (document.body.classList.contains('console')) draw(); }, 250);
})();

// S3.7 — card Program: hiện % âm lượng cạnh thanh trượt
(() => {
  const range = document.getElementById('volRange');
  if (!range) return;
  const pct = document.createElement('span');
  pct.id = 'pgVol';
  range.after(pct);
  const draw = () => { const t = range.value + '%'; if (pct.textContent !== t) pct.textContent = t; };
  range.addEventListener('input', draw);
  setInterval(draw, 300);   // app cũng đổi giá trị bằng mã (phím, remote)
  draw();
})();

// S3.7b — ⏮ (bài trước / về đầu) và ■ (dừng, về đầu) cạnh các nút Program
(() => {
  const play = document.getElementById('b-play'), next = document.getElementById('b-next');
  if (!play || !next) return;
  const make = (id, icon, text, title, cmd) => {
    const b = document.createElement('button');
    b.type = 'button'; b.id = id; b.className = 'cb nav'; b.title = title; b.setAttribute('aria-label', title);
    const i = document.createElement('span'), e = document.createElement('em');
    i.className = 'ic'; i.textContent = icon; e.textContent = text;
    b.append(i, e);
    b.onclick = () => bridge.call(cmd);
    return b;
  };
  play.before(make('b-prev', '⏮', 'Bài trước', 'Về đầu bài; bấm ngay đầu bài thì quay lại bài trước', 'previous'));
  next.after(make('b-halt', '■', 'Dừng', 'Dừng và về đầu bài (không bỏ bài)', 'halt'));
  // S3.7d — ⊗: gỡ clip khỏi Program (LED về màn chờ / bài đang hát); clip vẫn ở trên pad. Chỉ bấm được khi LED đang chiếu clip.
  const clear = make('b-clear', '⊗', 'Gỡ clip', 'Gỡ clip khỏi Program (clip vẫn còn trên pad)', 'mixerToK');
  document.getElementById('b-halt').after(clear);
  const sync = () => { const k = document.getElementById('ledK'); clear.disabled = !k || k.getAttribute('aria-pressed') !== 'true'; };
  setInterval(sync, 300); sync();
})();

// S3.8 — cột chuyển cảnh: Fullscreen, kiểu chuyển, 4 ô T-Bar; nút mới chỉ bấm hộ nút cũ
(() => {
  const col = document.getElementById('transCol'), name = document.getElementById('ledPrevName');
  const fade = document.getElementById('ledFade'), tb = document.getElementById('ledTbar');
  if (!col || !fade || !tb || !name) return;
  const make = (text, cls, fn) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'nav ' + cls; b.textContent = text;
    b.onclick = e => { e.stopPropagation(); fn(); };
    return b;
  };
  const full = make('Fullscreen', 'tcFull', () => document.getElementById('fsBtn').click());
  const types = document.createElement('div'); types.className = 'tcGrid';
  const fxBtns = [['fade', 'Fade'], ['merge', 'Merge'], ['wipe', 'Wipe'], ['cubezoom', 'CubeZoom']].map(([fx, label]) => {
    const b = make(label, 'tcFx', () => {
      document.querySelector('#ledMenu [data-fx="' + fx + '"]')?.click();
      fade.click();
    });
    types.append(b);
    return b;
  });
  const slots = document.createElement('div'); slots.className = 'tcGrid tcSlots';
  document.querySelectorAll('#ledTbMenu [data-tbslot]').forEach((item, i) =>
    slots.append(make(String(i + 1), 'tcSlot', () => item.click())));
  const label = document.createElement('div'); label.id = 'tcName';
  col.prepend(full);
  const anchor = document.getElementById('ledFtb');
  anchor.before(types);
  col.append(slots, label);
  const draw = () => {
    fxBtns.forEach(b => { b.disabled = fade.disabled; });
    label.textContent = 'PREVIEW ' + name.textContent;
    label.title = name.textContent;
  };
  new MutationObserver(draw).observe(fade, { attributes: true, attributeFilter: ['disabled'] });
  new MutationObserver(draw).observe(name, { childList: true, characterData: true, subtree: true });
  draw();
})();

// S3.10 — ở Console ẩn các dải cũ (trạng thái, lệnh diễn, GO, Ghim); mở lại bằng một nút trong «Thêm», không mất lệnh
(() => {
  const b = document.createElement('button');
  b.type = 'button'; b.id = 'stripsBtn'; b.className = 'nav led-only';
  const set = on => {
    document.body.classList.toggle('strips', on);
    b.textContent = on ? 'Ẩn dải Kịch bản GO · Ghim' : 'Hiện dải Kịch bản GO · Ghim';
    b.setAttribute('aria-pressed', String(on));
  };
  b.onclick = () => set(!document.body.classList.contains('strips'));
  set(false);
  // chỉ có trong menu khi đang ở Console (KARAOKE: menu phải rỗng)
  const put = () => {
    const box = document.getElementById('moreBox');
    if (!document.body.classList.contains('console')) b.remove();
    else if (box && !box.contains(b)) box.append(b);
  };
  new MutationObserver(put).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  put();
})();

// S11.1c — Preview và lưới ô còn trống thì có câu hướng dẫn (chỉ hiện ở khung Console nhờ CSS)
(() => {
  const name = document.getElementById('ledPrevName'), prev = document.getElementById('ledPrev'), grid = document.getElementById('clipGrid'), box = document.getElementById('clipBox');
  if (!name || !prev || !grid || !box) return;
  const draw = () => {
    prev.classList.toggle('nothing', name.textContent === 'Chưa có clip');
    box.classList.toggle('allempty', !!grid.querySelector('.ledcell') && !grid.querySelector('.ledcell.full'));
  };
  new MutationObserver(draw).observe(name, { childList: true, characterData: true, subtree: true });
  new MutationObserver(draw).observe(grid, { childList: true });
  draw();
})();

// S11.7l — vị trí cột chuyển cảnh, để menu của cột nổi sát bên trái (console.css)
(() => {
  const col = document.getElementById('transCol'); if (!col || !window.ResizeObserver) return;
  const put = () => { const x = col.getBoundingClientRect().left; if (x > 0) document.documentElement.style.setProperty('--trans-left', x + 'px'); };
  const ro = new ResizeObserver(put); ro.observe(col); ro.observe(document.body);
  col.addEventListener('pointerdown', put, true); col.addEventListener('keydown', put, true);   // cột dịch ngang mà không đổi cỡ (đổi bố cục mẫu, thu gọn cột)
})();

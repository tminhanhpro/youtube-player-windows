'use strict';
/* U10.2b — cửa sổ «Thư viện Video & Nhóm»: ô tìm (không dấu cũng khớp), lọc loại, cây nhóm, ＋ Thêm (file / thư mục), tìm lại file mất.
 * Chỉ là vỏ giao diện: mọi dữ liệu và việc ghi đi qua các lệnh ml* của main (main/medialibctl.js kiểm tra lại); chữ hiển thị đều qua textContent.
 * U10.2c-1: thả file từ Explorer + chuột phải. U10.2c-2: ảnh thu nhỏ (vẽ lần lượt, lưu ở main). U10.2c-3a: kéo mục thả vào ô lưới clip. Ô SMIX + Cài đặt nguồn: U10.2c-3b. */
(function () {
  const bridge = window.ytp, $ = id => document.getElementById(id);
  const call = (m, a) => bridge.call(m, a || []);
  const PAGE = 400;
  const TYPE_NAME = { video: 'Video', image: 'Hình ảnh', fx: 'Nền động', tpl: 'Mẫu', color: 'Màu đơn sắc', cam: 'Camera' };
  const TYPE_ICON = { video: '🎞', image: '🖼', fx: '✨', tpl: '💍', color: '■', cam: '📷' };
  const S = { q: '', type: 'all', group: 'all', sort: false, items: [], total: 0, more: false, groups: [], counts: null, size: 0, max: 2000, sel: new Set(), last: '', busy: false, seq: 0 };
  let armed = '', armTimer = 0, renaming = '', qTimer = 0;
  const THUMB = { url: {}, tried: new Set(), q: [], busy: false };   // ảnh thu nhỏ: id → URL; id đã thử vẽ (không thử lại trong lần mở này); hàng đợi

  function say(t, bad) { const m = $('msg'); m.textContent = t || ''; m.classList.toggle('bad', !!bad); }
  const dur = s => { s = Math.round(Number(s) || 0); if (s <= 0) return '—'; const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60, p = n => String(n).padStart(2, '0'); return h ? h + ':' + p(m) + ':' + p(x) : m + ':' + p(x); };
  const groupName = id => { const g = S.groups.find(x => x.id === id); return g ? g.name : ''; };
  /** groupId gửi cho main: 'all' = bỏ trống (tất cả) · 'none' = null (chưa nhóm) · còn lại = id nhóm. */
  const gArg = () => (S.group === 'all' ? undefined : S.group === 'none' ? null : S.group);
  /** Nhóm để đưa mục mới vào: chỉ khi đang đứng trong một nhóm thật. */
  const addGroup = () => (S.group !== 'all' && S.group !== 'none' ? S.group : undefined);

  async function load(more) {
    const my = ++S.seq, offset = more ? S.items.length : 0;
    let r;
    try { r = await call('mlView', [{ q: S.q, type: S.type, groupId: gArg(), sort: S.sort ? 'name' : undefined, limit: PAGE, offset }]); } catch (e) { say('Chưa đọc được thư viện.', true); return; }
    if (my !== S.seq) return;   // có lần tải mới hơn
    if (!r || r.reason === 'NOMODE') { window.close(); return; }
    if (r.reason) { say('Chưa đọc được thư viện.', true); return; }
    S.items = more ? S.items.concat(r.items) : r.items; S.total = r.total; S.more = !!r.more; S.groups = r.groups || []; S.counts = r.counts; S.size = r.size; S.max = r.max;
    if (S.group !== 'all' && S.group !== 'none' && !S.groups.some(g => g.id === S.group)) { S.group = 'all'; return load(); }   // nhóm đang xem vừa bị xoá
    for (const id of [...S.sel]) if (!S.items.some(i => i.id === id)) S.sel.delete(id);
    await knownThumbs(); if (my !== S.seq) return;
    render(); thumbWant();
  }

  function renderGroups() {
    const box = $('groups'), c = S.counts || { all: 0, ungrouped: 0, byGroup: {} }; box.textContent = '';
    const fixed = (key, label, n) => {
      const d = document.createElement('div'); d.className = 'g'; d.setAttribute('role', 'listitem'); if (S.group === key) d.setAttribute('aria-current', 'true');
      const b = document.createElement('button'); b.type = 'button'; b.className = 'gn'; b.textContent = label; b.dataset.g = key; b.onclick = () => pick(key);
      const k = document.createElement('span'); k.className = 'gc'; k.textContent = String(n); d.append(b, k); box.append(d);
    };
    fixed('all', 'Tất cả', c.all); fixed('none', 'Chưa nhóm', c.ungrouped);
    for (const g of S.groups) {
      const d = document.createElement('div'); d.className = 'g'; d.setAttribute('role', 'listitem'); d.dataset.gid = g.id; if (S.group === g.id) d.setAttribute('aria-current', 'true');
      if (renaming === g.id) {
        const inp = document.createElement('input'); inp.type = 'text'; inp.maxLength = 40; inp.value = g.name; inp.setAttribute('aria-label', 'Đổi tên nhóm'); inp.className = 'gren';
        inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); doRename(g.id, inp.value); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); renaming = ''; renderGroups(); } };
        inp.onblur = () => { if (renaming === g.id) { renaming = ''; renderGroups(); } };
        d.append(inp); box.append(d); setTimeout(() => { inp.focus(); inp.select(); }, 0); continue;
      }
      const b = document.createElement('button'); b.type = 'button'; b.className = 'gn'; b.textContent = g.name; b.dataset.g = g.id; b.title = g.name; b.onclick = () => pick(g.id);
      const k = document.createElement('span'); k.className = 'gc'; k.textContent = String(c.byGroup[g.id] || 0);
      const ed = document.createElement('button'); ed.type = 'button'; ed.className = 'ib ren'; ed.textContent = '✎'; ed.title = 'Đổi tên nhóm'; ed.setAttribute('aria-label', 'Đổi tên nhóm ' + g.name); ed.onclick = () => { renaming = g.id; renderGroups(); };
      const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'ib del'; rm.textContent = armed === g.id ? 'Xoá?' : '✕'; if (armed === g.id) rm.classList.add('armed');
      rm.title = armed === g.id ? 'Bấm lần nữa để xoá nhóm (các mục trong nhóm vẫn còn, chuyển về «Chưa nhóm»)' : 'Xoá nhóm (không xoá mục trong nhóm)'; rm.setAttribute('aria-label', 'Xoá nhóm ' + g.name);
      rm.onclick = () => delGroup(g.id);
      d.append(b, k, ed, rm); box.append(d);
    }
  }

  // ---- kéo mục vào ô lưới clip (U10.2c-3a): chỉ gửi ID mục (text/x-medialib); cửa sổ chính tự đổi id -> nguồn qua lệnh mlToClip ----
  const DRAGGABLE = new Set(['video', 'image', 'fx', 'tpl']);
  function dragStart(e, id) {
    const ok = i => { const it = S.items.find(x => x.id === i); return !!it && DRAGGABLE.has(it.type) && !it.missing; };
    const ids = (S.sel.has(id) ? S.items.map(i => i.id).filter(i => S.sel.has(i) && ok(i)) : [id]).slice(0, 12);
    if (!ids.length) { e.preventDefault(); return; }
    e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('text/x-medialib', JSON.stringify(ids));
    say(ids.length > 1 ? 'Kéo ' + ids.length + ' mục thả vào một ô clip (các mục sau vào ô trống kế tiếp).' : 'Thả vào một ô clip của lưới.');
  }

  function renderItems() {
    const ul = $('items'); ul.textContent = '';
    for (const it of S.items) {
      const li = document.createElement('li'); li.dataset.id = it.id; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', S.sel.has(it.id) ? 'true' : 'false'); li.tabIndex = -1;
      const ic = document.createElement('span'); ic.className = 'ic'; ic.setAttribute('aria-hidden', 'true');
      const ico = document.createElement('span'); ico.textContent = TYPE_ICON[it.type] || '•'; ic.append(ico); thumbImg(ic, it.id);
      const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = it.name; nm.title = it.file || it.name;
      const tp = document.createElement('span'); tp.className = 'tp'; tp.textContent = TYPE_NAME[it.type] || it.type;
      const du = document.createElement('span'); du.className = 'du'; du.textContent = it.type === 'video' ? dur(it.duration) : '';
      const gr = document.createElement('span'); gr.className = 'gr'; gr.textContent = it.groupId ? groupName(it.groupId) : '';
      const ms = document.createElement('span'); ms.className = 'miss'; ms.textContent = it.missing ? 'Mất file' : '';
      li.append(ic, nm, tp, du, gr, ms);
      li.onclick = e => select(it.id, e);
      if (DRAGGABLE.has(it.type) && !it.missing) { li.draggable = true; li.addEventListener('dragstart', e => dragStart(e, it.id)); }
      ul.append(li);
    }
  }

  function render() {
    renderGroups(); renderItems();
    const filtered = S.q || S.type !== 'all' || S.group !== 'all';
    $('count').textContent = S.total + ' mục' + (filtered ? ' khớp' : '') + ' · kho có ' + S.size + '/' + S.max;
    $('selCount').textContent = S.sel.size ? 'Đã chọn ' + S.sel.size : '';
    const e = $('empty'); e.hidden = S.items.length > 0;
    if (!e.hidden) e.textContent = S.size === 0 ? 'Thư viện đang trống. Bấm «＋ Thêm» để thêm video, hình hoặc cả một thư mục.' : 'Không có mục nào khớp. Thử xoá ô tìm hoặc chọn «Tất cả loại» / «Tất cả» nhóm.';
    $('more').hidden = !S.more; $('more').textContent = 'Xem thêm… (còn ' + Math.max(0, S.total - S.items.length) + ')';
    $('relink').hidden = !S.items.some(i => i.missing);
    $('sort').setAttribute('aria-pressed', S.sort ? 'true' : 'false');
  }

  // ---- ảnh thu nhỏ (U10.2c-2): video tua tới 0,5 giây / hình → canvas 160×90 → JPEG → main lưu (userData/libthumbs). Vẽ lần lượt từng mục chưa có ảnh ----
  function thumbImg(ic, id) {
    const u = THUMB.url[id]; if (!u) return;
    const img = document.createElement('img'); img.alt = ''; img.decoding = 'async'; img.dataset.thumb = id;
    img.onerror = () => { img.remove(); };   // ảnh hỏng: quay về biểu tượng loại
    img.src = u; ic.append(img);
  }
  async function knownThumbs() {
    const ids = S.items.filter(i => !THUMB.url[i.id] && (i.type === 'video' || i.type === 'image') && !i.missing).map(i => i.id); if (!ids.length) return;
    try { const r = await call('mlThumbs', [ids]); if (r && r.urls) Object.assign(THUMB.url, r.urls); } catch (e) { /* bỏ qua: chưa có ảnh thì vẽ sau */ }
  }
  function thumbWant() {
    for (const it of S.items) {
      if (it.type !== 'video' && it.type !== 'image') continue;
      if (it.missing) { THUMB.tried.delete(it.id); continue; }   // file vừa được tìm lại thì thử lại
      if (!THUMB.url[it.id] && !THUMB.tried.has(it.id) && !THUMB.q.includes(it.id)) THUMB.q.push(it.id);
    }
    if (THUMB.q.length && !THUMB.busy) thumbRun();
  }
  async function thumbRun() {
    THUMB.busy = true;
    while (THUMB.q.length) {
      const id = THUMB.q.shift(); THUMB.tried.add(id);
      try {
        const m = await call('mlMedia', [id]);
        const data = m && m.url && await makeThumb(m.url, m.kind);
        if (data) await call('mlSaveThumb', [id, data]);
      } catch (e) { /* mục này không vẽ được: bỏ qua */ }
    }
    THUMB.busy = false;
  }
  function makeThumb(url, kind) {
    return new Promise(resolve => {
      let el = null, tm = 0;
      const done = v => { clearTimeout(tm); if (el) { try { if (el.pause) el.pause(); el.onerror = el.onload = el.onloadeddata = el.onseeked = null; el.removeAttribute('src'); if (el.load) el.load(); } catch (x) { /* bỏ qua */ } } resolve(v); };
      const draw = () => {
        try {
          const w = el.videoWidth || el.naturalWidth, h = el.videoHeight || el.naturalHeight; if (!w || !h) return done(null);
          const cv = document.createElement('canvas'); cv.width = 160; cv.height = 90;
          const cx = cv.getContext('2d'); cx.fillStyle = '#000'; cx.fillRect(0, 0, 160, 90);
          const sc = Math.max(160 / w, 90 / h), dw = w * sc, dh = h * sc;   // phủ kín khung (cắt phần thừa)
          cx.drawImage(el, (160 - dw) / 2, (90 - dh) / 2, dw, dh);
          done(cv.toDataURL('image/jpeg', 0.7));
        } catch (x) { done(null); }
      };
      tm = setTimeout(() => done(null), 10000);
      if (kind === 'image') { el = new Image(); el.crossOrigin = 'anonymous'; el.onload = draw; el.onerror = () => done(null); el.src = url; }
      else {
        el = document.createElement('video'); el.muted = true; el.preload = 'auto'; el.crossOrigin = 'anonymous'; el.onerror = () => done(null);
        el.onloadeddata = () => { const d = el.duration, t = isFinite(d) && d > 0 ? Math.min(0.5, d / 2) : 0; if (t > 0.01) { el.onseeked = draw; el.currentTime = t; } else draw(); };
        el.src = url;
      }
    });
  }
  bridge.on('ml-thumb', d => {   // main lưu xong một ảnh → hiện ngay ở hàng tương ứng
    if (!d || typeof d.id !== 'string' || typeof d.url !== 'string') return;
    THUMB.url[d.id] = d.url;
    const li = document.querySelector('#items li[data-id="' + (window.CSS && CSS.escape ? CSS.escape(d.id) : d.id) + '"] .ic');
    if (li && !li.querySelector('img')) thumbImg(li, d.id);
  });

  function select(id, e) {
    if (e && e.shiftKey && S.last) {   // dải từ mục chọn trước tới mục này
      const ids = S.items.map(i => i.id), a = ids.indexOf(S.last), b = ids.indexOf(id);
      if (a >= 0 && b >= 0) { if (!(e.ctrlKey || e.metaKey)) S.sel.clear(); for (let i = Math.min(a, b); i <= Math.max(a, b); i++) S.sel.add(ids[i]); }
    } else if (e && (e.ctrlKey || e.metaKey)) { if (S.sel.has(id)) S.sel.delete(id); else S.sel.add(id); S.last = id; }
    else { S.sel.clear(); S.sel.add(id); S.last = id; }
    renderItems(); $('selCount').textContent = S.sel.size ? 'Đã chọn ' + S.sel.size : '';
  }

  function pick(key) { S.group = key; S.sel.clear(); S.last = ''; load(); }

  async function doRename(id, name) {
    renaming = '';
    const r = await call('mlGroupRename', [id, name]).catch(() => null);
    if (!r || r.reason === 'NOMODE') { window.close(); return; }
    if (r.reason === 'DUP') say('Đã có nhóm tên này.', true); else if (r.reason) say('Tên nhóm chưa hợp lệ.', true); else say('Đã đổi tên nhóm.');
    load();
  }
  async function delGroup(id) {
    if (armed !== id) { armed = id; clearTimeout(armTimer); armTimer = setTimeout(() => { armed = ''; renderGroups(); }, 3000); renderGroups(); say('Bấm «Xoá?» lần nữa để xoá nhóm — các mục trong nhóm vẫn còn, chuyển về «Chưa nhóm».'); return; }
    clearTimeout(armTimer); armed = '';
    const r = await call('mlGroupRemove', [id]).catch(() => null);
    if (!r || r.reason === 'NOMODE') { window.close(); return; }
    if (r.reason) say('Không xoá được nhóm.', true); else say('Đã xoá nhóm' + (r.moved ? ' · ' + r.moved + ' mục về «Chưa nhóm»' : '') + '.');
    if (S.group === id) S.group = 'all';
    load();
  }
  async function newGroup() {
    const inp = $('newGroupName'), name = inp.value.trim(); if (!name) { inp.focus(); return; }
    const r = await call('mlGroupAdd', [name]).catch(() => null);
    if (!r || r.reason === 'NOMODE') { window.close(); return; }
    if (r.reason === 'DUP') { say('Đã có nhóm tên này.', true); return; }
    if (r.reason === 'FULL') { say('Đã đủ 50 nhóm.', true); return; }
    if (r.reason) { say('Tên nhóm chưa hợp lệ.', true); return; }
    inp.value = ''; $('newGroupRow').hidden = true; say('Đã tạo nhóm «' + name + '».');
    if (r.group) S.group = r.group.id;
    load();
  }

  function addMsg(r) {
    const p = [];
    p.push(r.added ? 'Đã thêm ' + r.added + ' mục' : 'Không thêm được mục nào');
    if (r.dup) p.push(r.dup + ' trùng');
    if (r.skipped) p.push(r.skipped + ' bỏ qua (không phải video/hình)');
    if (r.full) p.push(r.full + ' không vừa (kho đầy)');
    say(p.join(' · ') + '.', !r.added && !!(r.skipped || r.full));
  }
  async function add(kind) {
    closeAdd(); if (S.busy) return; S.busy = true; say('Đang thêm…');
    try {
      const r = await call('mlPick', [kind, addGroup()]);
      if (r && r.reason === 'NOMODE') { window.close(); return; }
      if (!r || r.reason === 'CANCEL') { say(''); return; }
      if (r.reason) { say('Chưa thêm được.', true); return; }
      addMsg(r);
    } catch (e) { say('Chưa thêm được.', true); } finally { S.busy = false; }
  }
  async function relink() {
    if (S.busy) return; S.busy = true; say('Đang tìm lại file…');
    try {
      const r = await call('mlRelink', []);
      if (r && r.reason === 'NOMODE') { window.close(); return; }
      if (!r || r.reason === 'CANCEL') { say(''); return; }
      if (r.reason) { say('Chưa tìm lại được.', true); return; }
      say('Tìm lại được ' + r.relinked + ' file' + (r.notFound ? ' · ' + r.notFound + ' chưa thấy' : '') + (r.ambiguous ? ' · ' + r.ambiguous + ' nhập nhằng (nhiều file cùng tên, không đoán)' : '') + '.', !r.relinked && !!(r.notFound || r.ambiguous));
    } catch (e) { say('Chưa tìm lại được.', true); } finally { S.busy = false; }
  }

  function openAdd() { $('addMenu').hidden = false; $('add').setAttribute('aria-expanded', 'true'); $('addFiles').focus(); }
  function closeAdd() { $('addMenu').hidden = true; $('add').setAttribute('aria-expanded', 'false'); }

  $('q').oninput = () => { clearTimeout(qTimer); qTimer = setTimeout(() => { S.q = $('q').value; S.sel.clear(); load(); }, 150); };
  $('type').onchange = () => { S.type = $('type').value; S.sel.clear(); load(); };
  $('sort').onclick = () => { S.sort = !S.sort; load(); };
  $('more').onclick = () => load(true);
  $('add').onclick = () => { if ($('addMenu').hidden) openAdd(); else closeAdd(); };
  $('addFiles').onclick = () => add('files'); $('addFolder').onclick = () => add('folder');
  $('relink').onclick = relink;
  // ---- U10.5c: ＋ Thêm → «Thêm camera…» — liệt kê camera bằng enumerateDevices (xin quyền một lần để có tên), tick rồi thêm vào nhóm đang chọn ----
  const CAM = { list: [], seq: 0 };
  async function camScan() {
    const my = ++CAM.seq; $('camList').textContent = ''; $('camNone').hidden = true; $('camOk').disabled = true; CAM.list = [];
    const md = navigator.mediaDevices;
    if (!md || !md.enumerateDevices) { $('camNone').hidden = false; return; }
    try { const st = await md.getUserMedia({ video: true }); st.getTracks().forEach(t => t.stop()); } catch (e) { /* chưa cấp quyền/không có camera: vẫn liệt kê (có thể không có tên) */ }
    let devs = []; try { devs = (await md.enumerateDevices()).filter(d => d.kind === 'videoinput' && d.deviceId); } catch (e) { /* bỏ qua */ }
    if (my !== CAM.seq) return;
    CAM.list = devs.slice(0, 8).map((d, i) => ({ deviceId: d.deviceId, label: (d.label || '').trim() || 'Camera ' + (i + 1) }));
    $('camNone').hidden = CAM.list.length > 0;
    CAM.list.forEach((d, i) => {
      const li = document.createElement('li'), lb = document.createElement('label'), cb = document.createElement('input'), nm = document.createElement('span');
      cb.type = 'checkbox'; cb.checked = true; cb.dataset.i = String(i); cb.onchange = camSync;
      nm.className = 'cn'; nm.textContent = '📷 ' + d.label; nm.title = d.label; lb.append(cb, nm); li.append(lb); $('camList').append(li);
    });
    camSync();
  }
  function camSync() { $('camOk').disabled = !$('camList').querySelector('input:checked'); }
  function camOpen() { closeAdd(); $('camDlg').hidden = false; camScan(); setTimeout(() => { const f = $('camList').querySelector('input') || $('camClose'); f.focus(); }, 0); }
  function camClose() { CAM.seq++; $('camDlg').hidden = true; $('add').focus(); }
  async function camAdd() {
    if (S.busy) return; const pick = [...$('camList').querySelectorAll('input:checked')].map(c => CAM.list[Number(c.dataset.i)]).filter(Boolean); if (!pick.length) return;
    S.busy = true; $('camDlg').hidden = true; CAM.seq++; say('Đang thêm…');
    try {
      const r = await call('mlAddCam', [pick, addGroup()]);
      if (r && r.reason === 'NOMODE') { window.close(); return; }
      if (!r || r.reason) { say('Chưa thêm được camera.', true); return; }
      const p = [r.added ? 'Đã thêm ' + r.added + ' camera' : 'Không thêm được camera nào']; if (r.dup) p.push(r.dup + ' đã có trong thư viện'); if (r.full) p.push(r.full + ' không vừa (kho đầy)'); if (r.skipped) p.push(r.skipped + ' bỏ qua');
      say(p.join(' · ') + '.', !r.added && !!(r.full || r.skipped));
    } catch (e) { say('Chưa thêm được camera.', true); } finally { S.busy = false; }
  }
  $('addCam').onclick = camOpen; $('camClose').onclick = camClose; $('camRefresh').onclick = camScan; $('camOk').onclick = camAdd;
  if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener('devicechange', () => { if (!$('camDlg').hidden) camScan(); });

  $('groupNew').onclick = () => { const r = $('newGroupRow'); r.hidden = !r.hidden; if (!r.hidden) $('newGroupName').focus(); };
  $('newGroupOk').onclick = newGroup;
  $('newGroupName').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); newGroup(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); $('newGroupRow').hidden = true; $('groupNew').focus(); } };
  $('bDone').onclick = () => window.close();
  document.addEventListener('click', e => { if (!$('addMenu').hidden && !e.target.closest('.addwrap')) closeAdd(); });
  document.addEventListener('keydown', e => {
    const typing = e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName);
    if (e.key === 'Escape') { if (!$('camDlg').hidden) { e.preventDefault(); camClose(); return; } if (!$('addMenu').hidden) { e.preventDefault(); closeAdd(); $('add').focus(); return; } if (typing) return; e.preventDefault(); window.close(); return; }
    if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'F')) { e.preventDefault(); $('q').focus(); $('q').select(); return; }
    if ((e.ctrlKey || e.metaKey) && (e.key === 'a' || e.key === 'A') && !typing) { e.preventDefault(); S.items.forEach(i => S.sel.add(i.id)); renderItems(); $('selCount').textContent = S.sel.size ? 'Đã chọn ' + S.sel.size : ''; }
  });


  // ---- thả file/thư mục từ Explorer vào cửa sổ (vào nhóm đang chọn) ----
  let dragN = 0;
  const hasFiles = e => e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
  $('content').addEventListener('dragenter', e => { if (!hasFiles(e)) return; e.preventDefault(); dragN++; $('content').classList.add('drop'); });
  $('content').addEventListener('dragover', e => { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
  $('content').addEventListener('dragleave', e => { if (!hasFiles(e)) return; dragN = Math.max(0, dragN - 1); if (!dragN) $('content').classList.remove('drop'); });
  $('content').addEventListener('drop', async e => {
    if (!hasFiles(e)) return; e.preventDefault(); dragN = 0; $('content').classList.remove('drop');
    const paths = [...e.dataTransfer.files].map(f => bridge.pathFor(f)).filter(Boolean);
    if (!paths.length) { say('Không đọc được đường dẫn file đã thả.', true); return; }
    if (S.busy) return; S.busy = true; say('Đang thêm…');
    try { const r = await call('mlAddPaths', [paths, addGroup()]); if (r && r.reason === 'NOMODE') { window.close(); return; } if (!r || r.reason) say('Chưa thêm được.', true); else addMsg(r); }
    catch (err) { say('Chưa thêm được.', true); } finally { S.busy = false; }
  });
  window.addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });   // thả ngoài vùng danh sách: không để Chromium mở file
  window.addEventListener('drop', e => { if (hasFiles(e)) e.preventDefault(); });

  // ---- menu chuột phải: đổi tên · đưa vào nhóm · xoá khỏi thư viện (không xoá file) ----
  let ctxArm = false;
  function closeCtx() { $('ctx').hidden = true; $('ctx').textContent = ''; ctxArm = false; }
  const cbtn = (label, fn, cls) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.textContent = label; if (cls) b.className = cls; b.onclick = fn; return b; };
  const ctxHd = t => { const d = document.createElement('div'); d.className = 'hd'; d.textContent = t; return d; };
  const ctxSep = () => { const d = document.createElement('div'); d.className = 'sep'; return d; };
  async function setGroup(ids, gid) {
    closeCtx(); const r = await call('mlSetGroup', [ids, gid]).catch(() => null);
    if (!r || r.reason === 'NOMODE') { window.close(); return; }
    say(r.reason ? 'Chưa chuyển nhóm được.' : 'Đã chuyển ' + r.moved + ' mục sang «' + (gid ? groupName(gid) : 'Chưa nhóm') + '».'); load();
  }
  async function removeIds(ids) {
    closeCtx(); const r = await call('mlRemove', [ids]).catch(() => null);
    if (!r || r.reason === 'NOMODE') { window.close(); return; }
    say(r.reason ? 'Chưa xoá được.' : 'Đã bỏ ' + r.removed + ' mục khỏi thư viện (file thật vẫn còn trên máy).'); S.sel.clear(); load();
  }
  function renameForm(id) {
    const it = S.items.find(x => x.id === id); if (!it) return closeCtx();
    const box = $('ctx'); box.textContent = ''; box.append(ctxHd('Đổi tên mục'));
    const inp = document.createElement('input'); inp.type = 'text'; inp.maxLength = 80; inp.value = it.name; inp.setAttribute('aria-label', 'Tên mới'); box.append(inp);
    const ok = async () => { const nm = inp.value.trim(); if (!nm) { inp.focus(); return; } closeCtx(); const r = await call('mlUpdate', [id, { name: nm }]).catch(() => null); if (!r || r.reason === 'NOMODE') { window.close(); return; } say(r.reason ? 'Chưa đổi tên được.' : 'Đã đổi tên.', !!r.reason); load(); };
    inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ok(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeCtx(); } };
    box.append(cbtn('Lưu tên', ok)); setTimeout(() => { inp.focus(); inp.select(); }, 0);
  }
  const CS_REASON = { NOCLIP: 'Mục này chưa có clip nào trong lưới. Kéo mục vào một ô lưới clip hoặc ô SMIX trước, rồi mở lại «Cài đặt nguồn…».', MISSING: 'Mục này mất file nên chưa mở được Cài đặt nguồn.', UNSUPPORTED: 'Loại mục này chưa dùng được trong lưới clip.', UNKNOWN: 'Mục không còn trong thư viện.', NOWIN: 'Không mở được cửa sổ chính.' };
  async function clipSrcOf(id) {   // chuột phải → «Cài đặt nguồn…»: main tìm clip dùng đúng nguồn của mục rồi nhờ cửa sổ chính mở hộp U8 (thư viện chỉ gửi id mục)
    closeCtx(); const r = await call('mlClipSrc', [id]).catch(() => null);
    if (!r || r.reason === 'NOMODE') { window.close(); return; }
    say(r.reason ? (CS_REASON[r.reason] || 'Chưa mở được Cài đặt nguồn.') : 'Đã mở «Cài đặt nguồn» ở cửa sổ chính.', !!r.reason);
  }
  function openCtx(id, x, y) {
    if (!S.sel.has(id)) { S.sel.clear(); S.sel.add(id); S.last = id; renderItems(); $('selCount').textContent = 'Đã chọn 1'; }
    const ids = [...S.sel], box = $('ctx'); box.textContent = ''; ctxArm = false;
    box.append(ctxHd(ids.length > 1 ? ids.length + ' mục đã chọn' : 'Mục đã chọn'));
    if (ids.length === 1) {
      box.append(cbtn('Đổi tên…', () => renameForm(ids[0])));
      const it = S.items.find(x => x.id === ids[0]), usable = !!it && !it.missing && (it.type === 'video' || it.type === 'image' || it.type === 'fx' || it.type === 'tpl');
      const cs = cbtn('Cài đặt nguồn…', () => clipSrcOf(ids[0]));   // U10.2c-3b: mở hộp «⚙ Cài đặt nguồn» (U8) của clip trong lưới đang dùng mục này
      if (!usable) { cs.disabled = true; cs.title = it && it.missing ? 'Mục mất file nên chưa mở được.' : 'Loại mục này chưa dùng được trong lưới clip.'; } else cs.title = 'Mở hộp Cài đặt nguồn của clip đang dùng mục này (ở cửa sổ chính)';
      box.append(cs);
    }
    box.append(ctxSep(), ctxHd('Đưa vào nhóm'));
    box.append(cbtn('Chưa nhóm', () => setGroup(ids, null)));
    for (const g of S.groups) box.append(cbtn(g.name, () => setGroup(ids, g.id)));
    box.append(ctxSep());
    const rm = cbtn('Xoá khỏi thư viện (không xoá file)', () => { if (!ctxArm) { ctxArm = true; rm.textContent = 'Bấm lần nữa để xoá khỏi thư viện'; rm.classList.add('armed'); return; } removeIds(ids); });
    box.append(rm);
    box.hidden = false; const w = box.offsetWidth, h = box.offsetHeight;
    box.style.left = Math.max(4, Math.min(x, innerWidth - w - 4)) + 'px'; box.style.top = Math.max(4, Math.min(y, innerHeight - h - 4)) + 'px';
    const first = box.querySelector('button'); if (first) first.focus();
  }
  $('items').addEventListener('contextmenu', e => { const li = e.target.closest('li[data-id]'); if (!li) return; e.preventDefault(); openCtx(li.dataset.id, e.clientX, e.clientY); });
  document.addEventListener('click', e => { if (!$('ctx').hidden && !e.composedPath().includes($('ctx'))) closeCtx(); });
  window.addEventListener('blur', closeCtx);
  document.addEventListener('keydown', e => {
    if ($('ctx').hidden) { if (e.key === 'Delete' && !/^(INPUT|SELECT)$/.test((e.target || {}).tagName) && S.sel.size) { const li = document.querySelector('#items li[aria-selected=true]'); if (li) { const r = li.getBoundingClientRect(); openCtx(li.dataset.id, r.left + 40, r.bottom); } } return; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeCtx(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const bs = [...$('ctx').querySelectorAll('button:not(:disabled)')], i = bs.indexOf(document.activeElement); if (!bs.length) return; e.preventDefault(); bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length].focus(); }
  }, true);

  bridge.on('medialib', () => load());               // kho đổi (từ cửa sổ khác hoặc từ chính hộp này) -> tải lại
  bridge.on('mode', m => { if (m === 'KARAOKE') window.close(); });   // KARAOKE không có thư viện (R15)

  (async () => {
    try { const m = await call('getMode'); if (m === 'KARAOKE') { window.close(); return; } } catch (e) { /* bỏ qua */ }
    await load(); $('q').focus();
  })();
})();

'use strict';
// Giao diện TV 3 cột (port từ MainActivity của bản Android):
// [QR + thể loại] [tìm kiếm + lưới kết quả] [đang phát + hàng đợi]
const $ = id => document.getElementById(id);
// UX.1: sổ lệnh dùng chung (bọc các nút hiện có, không đổi hành vi); các bước UX sau đọc từ đây.
window.ytpCmds = ytpCommands.bindDom(ytpCommands.create(), document);
let secCfg = window.ytpSections.defaults();   // UX.2c: đoạn của buổi tiệc + bảng gợi ý (nạp từ main khi mở; cập nhật qua 'sections-conf')
const bridge = window.ytp; // KHÔNG đặt tên trùng "ytp": contextBridge đã khai báo window.ytp, khai báo lại bằng const sẽ gây SyntaxError
const mmss = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const thumb = id => 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg';
document.querySelectorAll('[data-i]').forEach(el => { el.innerHTML = window.ICONS[el.dataset.i] || ''; });
$('remoteDot').innerHTML = window.ICONS.dot;

// ------------------------------------------------------------------ trạng thái
let snap = null, info = null, cfg = { gridCols: 3, fullscreenSec: 5, qrHidden: false, maxHeight: 720, backend: 'AUTO', seedAutoplay: true };
let cats = [], favs = [], search = { version: 0, query: '', source: '', results: [], hasMore: false, page: 0, loading: false, error: null };
let selCat = -1, favMode = false, favSearchQuery = '', startedSearch = false;
let fullscreen = false, fsAt = 0, lastControlAt = Date.now(), dialogs = 0, savedFocus = null;
let arDlg = null;   // 21A.3: hộp Tự chạy đang mở { setView(v), setClips(), setDecks(l) } — khai báo sớm vì clipsNew (kênh clips-list) có thể chạy trước khối hộp thoại
let dlSet = new Set(), dlVerSeen = null;   // mã các bài đã tải sẵn về máy (lấy lại khi snap.dlVer đổi)
let shown = { q: '', n: 0, first: null, cols: 0 }, lastQueueSig = null, lastQr = null, shiftHeld = false;
let voiceWasPlaying = false, tvActive = false, winFsByUs = false, voiceT = null;
let ledOn = 'K', ledFtbOn = false, ledProg = null, ledPrevClip = null, ledTrans = { type: 'fade', ms: 800 }, ledOpen = false;   // Bàn LED (GĐ13.6): bản sao trạng thái ở main, chỉ để vẽ nút

// ------------------------------------------------------------------ trình phát
const player = window.createPlayer($('vbox'), (kind, key, a, b) => bridge.send('player-event', { kind, key, a, b }));
// Bàn LED (GĐ13): hộp clip #mixbox nằm trong khung phát nhỏ (cùng thứ tự lớp như màn TV). Cửa sổ này chỉ có tiếng khi KHÔNG có màn hình lớn.
const led = window.createLedOut({ mixbox: $('mixbox'), ftb: $('ftb'), player, role: 'program', onEnded: clip => { if (clip && typeof clip.id === 'string') bridge.send('mixer-ended', { clipId: clip.id }); }, onCam: (clip, lost) => camSeen(clip, lost) });   // 21A.2: khi không có màn LED thì cửa sổ này là cửa sổ chủ; main bỏ qua nếu không phải chủ
bridge.on('player', c => player.command(led.onPlayer(c)));
// Đồng hồ mức tiếng (GĐ15.3): khi không có TV thì cửa sổ này là cửa sổ chủ (main chỉ nhận 'level' từ cửa sổ chủ)
const levelFeed = window.createLevelFeed(player, d => bridge.send('level', d));
let levelWant = false;
bridge.on('level-watch', on => { levelWant = !!on; levelFeed.set(levelWant && !tvActive); });

// ------------------------------------------------------------------ hiệu ứng cổ vũ + tin nhắn từ điện thoại
// Khi đã xuất ra màn hình lớn thì hiệu ứng chỉ chạy trên màn lớn (tránh chạy trùng ở cả hai nơi)
const fx = window.createFx($('fxl'));
bridge.on('reaction', id => { if (!tvActive) fx.react(id); });
bridge.on('message', m => { if (!tvActive) fx.message(m.sender, m.text); });
bridge.on('limit', msg => setTimeout(() => toast(msg, 4500), 80));   // K10: bản Free chạm giới hạn; trễ chút để đè câu «đầy» chung
// hiệu ứng âm thanh riêng: khi đã xuất ra TV thì chỉ phát trên TV (tránh phát trùng ở hai nơi)
const sfx = window.createSfx({ onChange: n => bridge.send('sfx-playing', { n }) }); // chỉ báo khi chính cửa sổ này phát (không xuất TV); khi có TV thì TV báo
const loudScan = window.createLoudScan({ call: (m, a) => bridge.call(m, a), on: () => !!cfgLoudNorm() });   // T6.2: đo độ to nền
const cfgLoudNorm = () => info && info.cfg && info.cfg.loudNorm;
setInterval(() => { loudScan.tick(); }, 3000);
const previewSfx = window.createSfx(); // nghe thử trong cửa sổ quản lý: luôn phát trên máy tính này, kể cả khi đang xuất ra TV
bridge.on('sfx', m => { if (!tvActive) sfx.play(m); });
bridge.on('sfx-stop', () => { sfx.stopAll(); previewSfx.stopAll(); });

// Loa ra (GĐ15.6): nhạc + hiệu ứng riêng + video Bàn LED đi theo thiết bị đã chọn ('default' = Tự động). previewSfx (nghe thử) giữ loa máy tính.
let audioSinkId = 'default';
let pvOn = false, pvSink = 'default', pvApply = null;   // tai nghe nghe trước (15.7): bản sao trạng thái ở main; pvApply tạo ở chỗ ledPrevMx
const sinkApply = window.ytpSinks.createSinkApplier([player, sfx, led], { allowHdmi: false, holdOnMissing: true, onBack: id => bridge.send('audio-sink-back', { id }), onMissing: id => bridge.send('audio-sink-missing', { id }),
  onApplied: r => { if (pvOn && r.id === pvSink) { bridge.call('setPreviewMonitor', [{ on: false }]).catch(() => {}); toast('Tai nghe nghe trước trùng loa ra: đã tắt nghe trước'); } } });   // loa ra tự chọn trúng tai nghe (vd. rút HDMI): tắt nghe trước
bridge.on('audio-silence', () => led.silence());   // T2.1
bridge.on('audio-hold', on => { if (on === false) sinkApply.release(); });
bridge.on('audio-sink', id => { audioSinkId = typeof id === 'string' ? id : 'default'; sinkApply.apply(audioSinkId); });
bridge.on('audio-sink-lost', () => { audioSinkId = 'default'; toast('Thiết bị âm thanh đã bị rút, về Tự động'); });
// T1: dải «Mất loa ra» (hiện ở mọi chế độ: nhạc đang bị tạm dừng thì người chạy phải biết vì sao)
function showSpeaker(st) {
  $('sinkBar').hidden = st !== 'lost' && st !== 'back';
  $('sinkBar').dataset.st = st || '';
  $('sinkBar').querySelector('b').textContent = st === 'back' ? 'Đã cắm lại loa' : 'Mất loa ra';
  $('sinkBarText').textContent = st === 'back' ? 'Nhạc vẫn đang dừng.' : st === 'lost' ? 'Đã tạm dừng. Cắm lại loa hoặc:' : '';
  $('sinkBarTemp').textContent = st === 'back' ? 'Phát' : 'Phát tạm ra loa máy';
}
bridge.on('speaker-state', showSpeaker);
$('sinkBarTemp').onclick = () => bridge.call($('sinkBar').dataset.st === 'back' ? 'speakerResume' : 'speakerFallback');
bridge.call('getSpeakerState').then(showSpeaker, () => {});
bridge.call('getAudioSink').then(id => { audioSinkId = typeof id === 'string' ? id : 'default'; return sinkApply.apply(audioSinkId); }).catch(() => {});

// ------------------------------------------------------------------ tiện ích
let toastT = null;
function toast(msg, ms) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms > 0 ? ms : 2200);
}

/** T4.2: báo đã xoá kèm nút «Hoàn tác» (10 giây, khớp hạn nhớ ở bộ não). */
function toastUndo(itemId) {
  toast('Đã xoá khỏi hàng đợi', 10000);
  const b = document.createElement('button'); b.type = 'button'; b.id = 'undoRemove'; b.className = 'nav'; b.textContent = 'Hoàn tác';
  b.onclick = e => {
    e.stopPropagation();
    b.disabled = true;
    bridge.call('undoRemove', [itemId]).then(r => toast(r === 'ok' ? 'Đã đưa bài về chỗ cũ' : r === 'dup' ? 'Bài này đã có lại trong hàng đợi' : r === 'full' ? 'Hàng đợi đã đầy' : 'Đã quá hạn hoàn tác'), () => toast('Không hoàn tác được'));
  };
  $('toast').appendChild(b);
}

/** Hộp thoại: { title, lines[], input:{placeholder}, list:[{label,run}], buttons:[{label,primary,run}], focus } */
function modal(o) {
  const root = $('modal');
  const d = document.createElement('div');
  d.className = 'dlg' + (o.cls ? ' ' + o.cls : ''); d.setAttribute('role', 'dialog');
  let html = '<h2>' + esc(o.title || '') + '</h2>';
  (o.lines || []).forEach(l => { html += '<p' + (l.style ? ' style="' + l.style + '"' : '') + '>' + esc(l.text || l) + '</p>'; });
  d.innerHTML = html;
  if (o.pre != null) { const pre = document.createElement('pre'); pre.className = 'logpre'; pre.textContent = o.pre; d.appendChild(pre); setTimeout(() => { pre.scrollTop = pre.scrollHeight; }, 0); }
  if (typeof o.build === 'function') o.build(d);   // U13.1c: thân hộp tuỳ biến (hộp «Cắt đoạn cần phát»)
  let input = null;
  if (o.input) { input = document.createElement('input'); input.placeholder = o.input.placeholder || ''; if (o.input.value != null) input.value = String(o.input.value); if (o.input.id) input.id = o.input.id; d.appendChild(input); }
  const close = () => { root.hidden = true; root.innerHTML = ''; dialogs = Math.max(0, dialogs - 1); document.removeEventListener('keydown', onKey, true); lastControlAt = Date.now(); if (prevFocus && prevFocus.isConnected) prevFocus.focus(); };
  const prevFocus = document.activeElement;
  if (o.list) {
    const l = document.createElement('div'); l.className = 'dlist' + (o.listCls ? ' ' + o.listCls : '');
    o.list.forEach(it => { if (it.head) { const h = document.createElement('div'); h.className = 'tg'; h.textContent = it.head; l.appendChild(h); return; } const b = document.createElement('button'); b.textContent = it.label; b.onclick = () => { close(); it.run && it.run(); }; l.appendChild(b); });
    d.appendChild(l);
  }
  const btns = document.createElement('div'); btns.className = 'dbtns';
  const made = (o.buttons || []).map(bt => {
    const b = document.createElement('button'); b.className = 'dbtn' + (bt.primary ? ' primary' : ''); b.textContent = bt.label;
    b.onclick = () => { const v = input ? input.value : null; close(); bt.run && bt.run(v); };
    btns.appendChild(b); return b;
  });
  if (made.length) d.appendChild(btns);
  const onKey = e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Enter' && e.repeat && document.activeElement && document.activeElement.tagName === 'BUTTON' && d.contains(document.activeElement)) { e.preventDefault(); e.stopPropagation(); } // đang giữ Enter (vừa mở hộp thoại bằng giữ OK): không bấm lặp vào nút
    else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && d.querySelector('.dlist') && document.activeElement && document.activeElement.tagName === 'BUTTON' && d.contains(document.activeElement)) {
      const bs = [...d.querySelectorAll('.dlist button, .dbtn')].filter(b => !b.disabled), i = bs.indexOf(document.activeElement);
      if (i >= 0) { e.preventDefault(); e.stopPropagation(); bs[Math.max(0, Math.min(bs.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))].focus(); }
    }
    else if (e.key === 'Enter' && input && document.activeElement === input) { e.preventDefault(); e.stopPropagation(); const p = made.find((_, i) => o.buttons[i].primary) || made[0]; p && p.click(); }
  };
  document.addEventListener('keydown', onKey, true);
  root.innerHTML = ''; root.appendChild(d); root.hidden = false; dialogs++;
  setTimeout(() => {
    const first = d.querySelector('.dlist button');
    const f = input || (o.focus != null && made[o.focus]) || first || made[made.length - 1];
    f && f.focus();
  }, 0);
  return { close };
}

// ------------------------------------------------------------------ trạng thái từ tiến trình chính
bridge.on('state', s => { snap = s.snap; info = s.info; cfg = s.info.cfg || cfg; applyTheme(cfg.theme); renderState(); outStateDraw(); });
bridge.on('search', s => { search = s; renderSearch(); });
bridge.on('cats', l => { const q = cats[selCat] && cats[selCat].q; cats = l; selCat = q == null ? -1 : cats.findIndex(c => c.q === q); renderCats(); });
bridge.on('favs', l => { favs = l; if (favMode) { renderFavs(favFocus); favFocus = 0; } else refreshHearts(); });
bridge.on('volume', showVolume);
bridge.on('volume-locked', () => toast('Âm lượng đang khoá 🔒'));
// Có màn hình lớn: tiếng ra màn lớn, khung nhỏ ở đây chỉ chạy hình (tắt tiếng) và không tự phóng to
bridge.on('tv-state', t => { tvActive = !!t.active; levelFeed.set(levelWant && !tvActive); player.setMuted(tvActive); led.setMuted(tvActive); renderState(); });

// Nhãn "Đã tải": giữ một tập mã; số phiên bản trong trạng thái đổi thì hỏi lại danh sách, rồi vẽ lại nhãn tại chỗ.
function syncDl() {
  if (!snap || typeof snap.dlVer !== 'number' || snap.dlVer === dlVerSeen) return;
  dlVerSeen = snap.dlVer;
  bridge.call('dlIds').then(ids => {
    dlSet = new Set(Array.isArray(ids) ? ids : []);
    refreshDlBadges(); lastQueueSig = ''; if (snap) renderQueue();
  }).catch(() => { dlVerSeen = null; });
}
function refreshDlBadges() {
  document.querySelectorAll('.cardv[data-vid]').forEach(c => c.classList.toggle('dl', dlSet.has(c.dataset.vid)));
}

function renderState() {
  if (!snap || !info) return;
  syncDl();
  // đầu trang
  const remOff = info.remoteOn === false;   // U16.3b: Remote tắt trong Cài đặt → chip báo «Remote tắt» (mặc định bật nên giao diện cũ không đổi)
  const rc = info.remoteConnected && !remOff;
  $('remoteDot').className = 'ic dotic' + (rc ? ' on' : '');
  $('remote').className = 'remote' + (rc ? ' on' : '') + (remOff ? ' off' : '');
  $('remote').textContent = remOff ? 'Remote tắt' : rc ? 'Remote Đã Kết Nối' + (info.who ? ' (' + info.who + ')' : '') : 'Chờ điện thoại kết nối';
  $('remote').title = $('remote').textContent; // thanh trên cùng chật thì dòng này bị rút gọn: rê chuột để đọc đủ
  $('netText').textContent = info.net.text; $('netIcon').innerHTML = window.ICONS[info.net.icon] || window.ICONS.wifi;
  $('clock').textContent = new Date().toTimeString().slice(0, 5);
  // QR
  $('port').textContent = remOff ? 'REMOTE TẮT' : 'CỔNG ' + info.port;
  if (info.qr) {
    if (lastQr !== info.qr) { $('qr').src = info.qr; lastQr = info.qr; }
    $('qr').hidden = false; $('qrCap').textContent = 'Mở camera quét để điều khiển'; $('qrUrl').textContent = info.host;
  } else { $('qr').hidden = true; lastQr = null; $('qrCap').textContent = remOff ? 'Remote đang tắt (bật lại ở Cài đặt → Điều khiển điện thoại)' : 'Hãy kết nối Wi-Fi/LAN để dùng mã QR'; $('qrUrl').textContent = ''; }
  $('qual').textContent = 'Tối đa ' + cfg.maxHeight + 'p · ' + cfg.backend;
  // lưới
  applyGrid();
  // đang phát
  const st = snap.state, np = snap.nowPlaying;
  const playing = st === 'PLAYING' || st === 'PAUSED';
  $('idle').textContent = playing ? '' : (
    snap.netWait ? 'Mất kết nối mạng, đang thử lại…' :
    st === 'ERROR' ? 'Không phát được bài này, đang chuyển bài…' + (snap.error && snap.error.detail ? '\n(' + snap.error.detail + ')' : '') :
    st === 'IDLE' ? 'Chưa phát bài nào\nChọn bài ở danh sách hoặc dùng điện thoại' :
    'Đang tải bài hát…');
  $('badge').textContent = (st === 'PAUSED' ? 'ĐANG TẠM DỪNG' : 'NOW PLAYING') + (snap.duck ? ' · MC NÓI' : '') + (tvActive ? ' · ĐANG XUẤT RA TV' : '');
  $('b-mc').classList.toggle('on', !!snap.duck);
  $('b-stopend').setAttribute('aria-pressed', String(!!snap.stopAtEnd)); $('b-stopend').textContent = snap.stopAtEnd ? 'Hết bài: Dừng' : 'Hết bài: Phát tiếp';   // T3.2
  $('b-repeat').classList.toggle('on', !!snap.repeat); $('repLbl').textContent = snap.repeat ? 'Đang lặp lại bài này (bấm để tắt)' : 'Lặp lại';
  if (!volDrag && typeof snap.volume === 'number') $('volRange').value = snap.volume;
  renderMaster();
  $('mcLbl').textContent = snap.duck ? 'MC đang nói · bấm: nhạc lại (M)' : 'MC nói · hạ nhạc (M)';
  $('b-fade').classList.toggle('on', !!snap.fading);
  $('fadeLbl').textContent = snap.fading ? 'Đang tắt dần… bấm để huỷ' : 'Fade out (O)';
  $('playIc').innerHTML = window.ICONS[st === 'PAUSED' ? 'play' : 'pause'];
  $('title').textContent = np ? np.title : 'Chưa có bài hát';
  $('sub').textContent = np ? np.channel : '';
  $('npNote').textContent = np && np.note ? 'Ghi chú: ' + np.note : ''; $('npNote').title = (np && np.note) || ''; $('npNote').hidden = !(np && np.note);   // T7.2 (led-only: KARAOKE không hiện)
  $('tl').textContent = mmss(snap.positionMs); $('tr').textContent = mmss(snap.durationMs);
  $('barFill').style.width = (snap.durationMs > 0 ? Math.min(100, snap.positionMs * 100 / snap.durationMs) : 0) + '%';
  if (!$('lvPop').hidden) renderLongView();   // 21L.1: Long View đang mở thì vẽ lại theo snap mỗi lần main gửi
  const h = player.height(); $('res').textContent = h ? h + 'p' : '';
  if (st === 'IDLE') exitFullscreen();
  // karaoke
  $('karaoke').classList.toggle('on', !!snap.karaoke);
  $('karaoke').setAttribute('aria-pressed', snap.karaoke ? 'true' : 'false');
  drawChips();
  renderQueue();
  { const end = window.sledEndTime ? window.sledEndTime.text(snap, Date.now()) : ''; $('qend').textContent = end; $('qend').hidden = !end; }   // T5.1
  if (!startedSearch && cats.length && !search.query) { startedSearch = true; selectCat(0); }
}

// ------------------------------------------------------------------ hàng đợi
function renderQueue() {
  const items = snap.queue;
  $('qcount').textContent = items.length + ' bài';
  $('sungBtn').textContent = snap.sungCount > 0 ? 'Đã hát (' + snap.sungCount + ')' : 'Đã hát';   // U13.2b
  const total = items.reduce((a, b) => a + (b.durationSec || 0), 0), m = Math.floor(total / 60);
  $('qtotal').textContent = !items.length ? 'Hàng đợi trống' : total <= 0 ? 'Tổng thời gian: —' :
    m < 60 ? 'Tổng thời gian: ' + Math.max(1, m) + ' phút' : 'Tổng thời gian: ' + Math.floor(m / 60) + ' giờ ' + (m % 60) + ' phút';
  const sig = uiMode + items.map(i => i.itemId + i.title + (!i.local && dlSet.has(i.videoId) ? '*' : '') + (i.trim ? '~' + i.trim.in + '-' + i.trim.out : '') + (i.vol != null || i.note ? '!' + i.vol + ':' + i.note : '')).join('|');
  if (sig === lastQueueSig) return;
  lastQueueSig = sig;
  const box = $('qlist');
  const fi = [...box.children].findIndex(c => c === document.activeElement);
  box.innerHTML = '';
  if (!items.length) { const e = document.createElement('div'); e.className = 'empty'; e.textContent = uiMode === 'KARAOKE' ? 'Chưa có bài nào chờ.\nChọn bài ở giữa hoặc dùng điện thoại để thêm.' : 'Chưa có bài trong Playlist.\nTìm bài rồi bấm Thêm, dán link YouTube, hoặc dùng điện thoại.'; box.appendChild(e); return; }
  items.forEach((qi, i) => {
    const r = document.createElement('div');
    r.className = 'q'; r.tabIndex = 0; r.dataset.kind = 'queue';
    r.innerHTML = '<span class="n">' + (i + 1) + '</span>' + (qi.local ? '<span class="lth">♪</span>' : '<img src="' + esc(thumb(qi.videoId)) + '" alt="">') + '<div class="i"><div class="t ell">' + esc(qi.title) +
      '</div><div class="a ell">' + (qi.local ? 'Trong máy' + (window.sledQueueTrim && window.sledQueueTrim.badge(qi) ? ' · <span class="qtb">' + esc(window.sledQueueTrim.badge(qi)) + '</span>' : '') : (dlSet.has(qi.videoId) ? '<span class="dlq">⬇ Đã tải sẵn</span> · ' : '') + (qi.addedBy ? 'Yêu cầu từ: ' + esc(qi.addedBy) : 'Tự động đề xuất')) + '</div></div>' +
      '';
    const info = r.querySelector('.i');
    if (qi.durationSec > 0) r.querySelector('.a').insertAdjacentHTML('beforeend', ' · ' + mmss(qi.durationSec * 1000));
    if (qi.local && (qi.vol != null || qi.note)) {   // T7.2: chỉ FULL/SMIX
      const t = document.createElement('div'); t.className = 'qnote ell led-only';
      t.textContent = [qi.vol != null ? 'Âm lượng ' + qi.vol + '%' : '', qi.note ? 'Ghi chú: ' + qi.note : ''].filter(Boolean).join(' · ');
      t.title = t.textContent; r.querySelector('.a').after(t);
    }
    const qa = document.createElement('div'); qa.className = 'qa';
    const qbtn = (cls, icon, title, fn, dis) => {
      const b = document.createElement('button'); b.className = cls + ' nav'; b.title = title; b.setAttribute('aria-label', title); b.disabled = !!dis;
      b.innerHTML = window.ICONS[icon]; b.onclick = e => { e.stopPropagation(); fn(); }; qa.appendChild(b);
    };
    qbtn('qp', 'play', 'Phát ngay', () => bridge.call('playNow', [qi.itemId]).catch(() => toast('Bài này không còn trong hàng đợi')));
    if (qi.local && window.sledQueueTrim) qbtn('qc led-only', 'cut', 'Cắt đoạn cần phát', () => openQueueTrim(qi));   // U13.1c: chỉ bài trong máy; class led-only → CSS ẩn trong KARAOKE (R1, R6)
    qbtn('qu', 'up', 'Dời lên', () => bridge.call('moveItem', [qi.itemId, -1]).catch(() => {}), i === 0);
    qbtn('qd', 'down', 'Dời xuống', () => bridge.call('moveItem', [qi.itemId, 1]).catch(() => {}), i === items.length - 1);
    qbtn('qx', 'trash', 'Xoá khỏi hàng đợi', () => r._remove());
    info.appendChild(qa);
    r.onclick = () => bridge.call('playNow', [qi.itemId]).catch(() => toast('Bài này không còn trong hàng đợi'));
    r._remove = () => bridge.call('remove', [qi.itemId]).then(() => (inKaraoke() ? toast('Đã xoá khỏi hàng đợi') : toastUndo(qi.itemId))).catch(() => {});   // T4.2: «Hoàn tác» chỉ ở FULL/SMIX
    r._long = r._remove;
    r.oncontextmenu = e => { e.preventDefault(); r._remove(); };
    if (uiMode !== 'KARAOKE') {   // S3.5c: kéo thả đổi thứ tự (KARAOKE giữ nguyên, R1)
      r.draggable = true;
      r.ondragstart = e => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/x-queue', qi.itemId); };
      r.ondragover = e => { if (e.dataTransfer.types.includes('text/x-queue')) { e.preventDefault(); r.style.outline = '2px dashed #f59e0b'; } };
      r.ondragleave = () => { r.style.outline = ''; };
      r.ondrop = e => {
        r.style.outline = ''; const id = e.dataTransfer.getData('text/x-queue');
        if (!id) return; e.preventDefault(); e.stopPropagation();
        if (id !== qi.itemId) bridge.call('moveTo', [id, i]).catch(() => {});
      };
    }
    box.appendChild(r);
  });
  if (fi >= 0 && box.children.length) box.children[Math.min(fi, box.children.length - 1)].focus();
}

// U13.1c — hộp «Cắt đoạn cần phát» cho bài trong máy ở hàng đợi
function openQueueTrim(qi) {
  const QT = window.sledQueueTrim; let view = null;
  const volIn = document.createElement('input'), noteIn = document.createElement('input');   // T7.2
  const sendTrack = () => bridge.call('setTrack', [qi.itemId, { vol: volIn.value, note: noteIn.value }]).then(() => { lastQueueSig = ''; }, () => toast('Không lưu được âm lượng / ghi chú'));
  const send = raw => sendTrack().then(() => bridge.call('setTrim', [qi.itemId, raw])).then(r => {
    if (r && r.ok) { lastQueueSig = ''; toast(r.trim ? 'Đã cắt đoạn phát' : 'Phát cả bài'); }
    else toast(r && r.reason === 'NOLOCAL' ? 'Chỉ cắt được bài trong máy' : 'Bài này không còn trong hàng đợi');
  }).catch(() => toast('Không đặt được đoạn phát'));
  modal({
    title: 'Cắt đoạn cần phát', cls: 'qtdlg', lines: [{ text: qi.title || '' }],
    build: d => {
      view = QT.build(d, qi, { toast });
      Object.assign(volIn, { id: 'qtVol', type: 'number', min: 0, max: 100, step: 5, value: qi.vol == null ? 100 : qi.vol, className: 'qt-time' });
      Object.assign(noteIn, { id: 'qtNote', type: 'text', maxLength: 120, value: qi.note || '', className: 'qt-note', placeholder: 'Nhắc người chạy nhạc, ví dụ: chờ cô dâu tới cổng' });
      const box = document.createElement('div'); box.className = 'qtrim qt-extra';
      for (const [label, input, unit] of [['Âm lượng bài (%)', volIn, '100 = như thường'], ['Ghi chú', noteIn, '']]) {
        const row = document.createElement('label'); row.className = 'qt-row';
        const l = document.createElement('span'); l.className = 'qt-l'; l.textContent = label;
        input.onkeydown = e => { if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation(); };
        row.append(l, input);
        if (unit) { const h = document.createElement('span'); h.className = 'qt-hint'; h.textContent = unit; row.append(h); }
        box.append(row);
      }
      d.appendChild(box);
    },
    buttons: [
      { label: 'Phát cả bài', run: () => send(null) },
      { label: 'Xong', primary: true, run: () => send(QT.payload(view.get())) }
    ],
    focus: 1
  });
}

// U13.2b — hộp «Đã hát» (100 bài vừa hát): bấm dòng = thêm cuối hàng đợi · «Lên đầu» · ✕ xoá dòng · «Xoá hết» (bấm 2 lần). Chỉ FULL/SMIX (nút led-only).
function openSung() {
  const SG = window.sledSung; if (!SG) return;
  let view = null, armed = false;
  modal({
    title: 'Đã hát', cls: 'sgdlg',
    build: d => { view = SG.build(d, { call: (m, a) => bridge.call(m, a), toast }); },
    buttons: [{ label: 'Đóng', primary: true, run: () => {} }],
    focus: 0
  });
  const dlg = document.querySelector('#modal .sgdlg .dbtns');
  if (dlg) {
    const clr = document.createElement('button'); clr.className = 'dbtn'; clr.type = 'button'; clr.textContent = 'Xoá hết'; clr.dataset.k = 'sgClear';
    clr.onclick = async () => {
      if (!view || !view.count()) return;
      if (!armed) { armed = true; clr.textContent = 'Xoá hết? Bấm lần nữa'; clr.classList.add('primary'); setTimeout(() => { armed = false; clr.textContent = 'Xoá hết'; clr.classList.remove('primary'); }, 4000); return; }
      armed = false; clr.textContent = 'Xoá hết'; clr.classList.remove('primary');
      try { const n = await bridge.call('sungClear'); toast('Đã xoá ' + n + ' dòng «Đã hát»'); } catch (e) { toast('Không xoá được'); }
      view.refresh();
    };
    dlg.insertBefore(clr, dlg.firstChild);
  }
}
$('sungBtn').onclick = openSung;

// ------------------------------------------------------------------ lưới kết quả
const isFav = id => favs.some(f => f.videoId === id);
function applyGrid() {
  const cols = Math.min(3, Math.max(1, cfg.gridCols || 3));
  const g = $('grid');
  const cls = 'scroll grid' + (cols === 2 ? ' c2' : cols === 1 ? ' c1' : '');
  if (g.className !== cls) { g.className = cls; shown = { q: '', n: 0, first: null, cols }; if (favMode) renderFavs(0); else renderSearch(); }
}

// nút "Tải về" ngay trên thẻ kết quả tìm kiếm: đưa bài vào hàng tải (xem tiến độ ở nút Tải Sẵn Về Máy)
async function downloadNow(h, btn) {
  if (btn.classList.contains('busy')) return;
  btn.classList.add('busy');
  try {
    const r = await bridge.call('dlStart', [{ type: 'ids', ids: [h.videoId], items: [{ videoId: h.videoId, title: h.title }] }]);
    toast(!r || r.error ? (r && r.error) || 'Không bắt đầu được việc tải' : r.blocked ? r.message :
      r.added ? 'Đang tải về máy: ' + h.title :
      r.have ? 'Bài này đã tải sẵn rồi' : r.queued ? 'Bài này đang trong hàng tải' : 'Không tải được bài này');
  } catch (e) { toast('Lỗi: ' + e.message); }
  setTimeout(() => btn.classList.remove('busy'), 1500);
}
function makeCard(h, idx) {
  const c = document.createElement('div');
  c.className = 'cardv' + (isFav(h.videoId) ? ' fav' : '') + (dlSet.has(h.videoId) ? ' dl' : ''); c.tabIndex = 0; c.dataset.kind = 'card'; c.dataset.vid = h.videoId;
  c.innerHTML = '<div class="th"><img loading="lazy" src="' + esc(thumb(h.videoId)) + '" alt="">' +
    (h.durationSec > 0 ? '<span class="dur">' + mmss(h.durationSec * 1000) + '</span>' : '') +
    '<button class="dlnow" title="Tải bài này về máy" aria-label="Tải về máy" tabindex="-1"><span class="ic">' + window.ICONS.download + '</span></button>' +
    '<span class="ic h">' + window.ICONS.heart + '</span><span class="dlb" title="Đã tải sẵn về máy">⬇ Đã tải</span></div><div class="tx"><div class="ct">' + esc(h.title) + '</div><div class="cc">' + esc(h.channel) + '</div></div>';
  c.onclick = e => addHit(h, e.shiftKey || shiftHeld);
  const dlb = c.querySelector('.dlnow');
  dlb.onclick = e => { e.stopPropagation(); e.preventDefault(); downloadNow(h, dlb); };
  dlb.onmousedown = e => e.stopPropagation();
  c._long = () => openCardMenu(h, null, c);
  c.oncontextmenu = e => { e.preventDefault(); openCardMenu(h, e, c); };
  c._remove = () => { if (favMode) removeFav(h); };
  c.onfocus = () => { if (!favMode && idx >= (search.results.length - 4)) bridge.call('tvLoadMore'); };
  if (favMode) { // Yêu thích: cuối mỗi bài có nút phát / dời lên / dời xuống / xoá
    const qa = document.createElement('div'); qa.className = 'qa';
    const fb = (cls, icon, title, fn, dis) => {
      const b = document.createElement('button'); b.className = cls + ' nav'; b.title = title; b.setAttribute('aria-label', title); b.disabled = !!dis;
      b.innerHTML = window.ICONS[icon]; b.onclick = e => { e.stopPropagation(); fn(); }; b.onmousedown = e => e.stopPropagation(); qa.appendChild(b);
    };
    fb('qp', 'play', 'Phát ngay', async () => { await bridge.call('playHitNow', [h]); toast('Đang phát: ' + h.title); });
    fb('qu', 'up', 'Dời lên (đứng trước)', () => { favFocus = idx - 1; bridge.call('favMove', [h.videoId, -1]); }, idx === 0);
    fb('qd', 'down', 'Dời xuống (đứng sau)', () => { favFocus = idx + 1; bridge.call('favMove', [h.videoId, 1]); }, idx === favs.length - 1);
    fb('qx', 'trash', 'Xoá khỏi Yêu thích', () => removeFav(h));
    c.querySelector('.tx').appendChild(qa);
  }
  return c;
}

function chanStatus(sv) {
  const n = '“' + sv.channel + '”';
  return sv.loading && !sv.results.length ? 'Đang lấy tất cả video của kênh ' + n + '…' :
    sv.error && !sv.results.length ? 'Không tải được kênh: ' + sv.error :
    !sv.results.length ? 'Không thấy video nào của kênh ' + n :
    'Kênh ' + n + ' · ' + sv.results.length + ' video' + (sv.loading ? ' · đang tải thêm…' : '');
}
function updateMoreBtn() {
  const b = $('moreBtn');
  const show = !favMode && !!search.hasMore && !!search.query && search.results.length > 0;
  b.hidden = !show;
  if (show) b.innerHTML = search.loading ? 'Đang tải thêm…' : search.error ? '↻ Lỗi mạng — bấm để thử lại'
    : 'Tải thêm video <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v15M5.5 12.5 12 19l6.5-6.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}
$('moreBtn').addEventListener('click', () => { if (!search.loading) bridge.call('tvLoadMore'); });
/** S11.1 — FULL/SMIX: câu hướng dẫn lúc trống, báo lỗi tiếng Việt kèm nút «Thử lại» (KARAOKE giữ nguyên, R15). */
function searchState(sv) {
  const s = $('status');
  if (sv.error && !sv.results.length && !sv.loading) {
    s.textContent = (sv.channel ? 'Không tải được kênh' : 'Không tìm được') + ': kiểm tra mạng Internet rồi thử lại. ';
    const b = document.createElement('button'); b.type = 'button'; b.id = 'searchRetry'; b.className = 'tbtn nav'; b.textContent = '↻ Thử lại'; b.title = String(sv.error);
    b.onclick = () => (sv.channel ? bridge.call('tvSearchChannel', [sv.channel, '']) : tvSearch(sv.query));
    s.appendChild(b);
  } else if (!sv.query && !sv.channel) s.textContent = 'Gõ tên bài hoặc ca sĩ rồi bấm Enter…';
}
function renderSearch() {
  const sv = search;
  updateMoreBtn();
  if (favMode) { if (sv.query === favSearchQuery) return; leaveFavMode(); }
  // GĐ12.11: luôn cho người dùng thấy CÂU TÌM THẬT (đã gồm từ khoá chip và chữ karaoke) để hiểu vì sao ra kết quả đó; trùng câu gõ thì không nhắc lại
  const real = sv.real || sv.query, extra = real !== sv.query ? ' · câu tìm thật: “' + real + '”' : '';
  $('status').textContent = sv.channel ? chanStatus(sv) :
    sv.loading && !sv.results.length ? 'Đang tìm: ' + real + '…' :
    sv.error && !sv.results.length ? 'Không tìm được: ' + sv.error :
    !sv.query ? 'Chọn thể loại bên trái hoặc gõ tên bài hát để tìm' :
    !sv.results.length ? 'Không có kết quả cho “' + sv.query + '”' + extra :
    'Kết quả cho “' + sv.query + '”' + extra + (sv.source === 'remote' ? ' · từ điện thoại' : '') + (sv.loading ? ' · đang tải thêm…' : '');
  if (uiMode !== 'KARAOKE') searchState(sv);
  if (document.activeElement !== $('q') && sv.query !== $('q').value) $('q').value = sv.query;
  if (sv.source === 'remote') syncCatToQuery(sv.query);
  const res = sv.results;
  const cols = Math.min(3, Math.max(1, cfg.gridCols || 3));
  const first = res[0] && res[0].videoId;
  if (sv.query === shown.q && res.length === shown.n && first === shown.first && shown.cols === cols) { setTimeout(maybeMore, 50); return; }   // trang vừa tải không thêm bài mới: vẫn kiểm tra để tải tiếp
  const append = sv.query === shown.q && shown.n > 0 && res.length > shown.n && first === shown.first && shown.cols === cols;
  const g = $('grid');
  let fIdx = [...g.children].indexOf(document.activeElement);
  if (!append) { g.innerHTML = ''; g.scrollTop = 0; }
  for (let i = append ? shown.n : 0; i < res.length; i++) g.appendChild(makeCard(res[i], i));
  shown = { q: sv.query, n: res.length, first, cols };
  if (fIdx >= 0 && g.children[fIdx]) g.children[fIdx].focus();
  // nếu chưa đầy khung thì tải thêm
  setTimeout(maybeMore, 50);
}
function maybeMore(ev) {
  const g = $('grid');
  if (favMode || search.loading || !search.hasMore || !search.query) return;
  if (search.error && !(ev && ev.type === 'scroll')) return;   // lỗi mạng: chỉ thử lại khi người dùng cuộn, không tự dồn dập
  if (g.scrollHeight - g.scrollTop - g.clientHeight < 600) bridge.call('tvLoadMore');
}
$('grid').addEventListener('scroll', maybeMore);

// ------------------------------------------------------------------ menu của bài hát (chuột phải: hiện ngay cạnh con trỏ; hoặc giữ OK/Enter ≥ 0,6 giây: hiện trên thẻ đang chọn)
let ctx = null;   // { el, close }
function closeCtxMenu(restoreFocus) { if (ctx) ctx.close(!!restoreFocus); }
// nuốt cú bấm trái ngay sau khi đóng menu, để bấm ra ngoài chỉ để ẩn menu chứ không vô tình thêm bài vào hàng đợi
function swallowNextClick() {
  const done = () => { document.removeEventListener('click', h, true); clearTimeout(t); };
  const h = e => { e.stopPropagation(); e.preventDefault(); done(); };
  document.addEventListener('click', h, true);
  const t = setTimeout(done, 400);
}
function openCardMenu(h, ev, anchor, spec) {   // spec (UX.9b, tuỳ chọn): { title, sub, groups } = dùng lại khung menu chuột phải cho nơi khác (menu Ghim ra ngoài)
  closeCtxMenu(false);
  const fav = spec ? false : isFav(h.videoId);
  const groups = spec ? spec.groups : [
    [
      { icon: 'play', label: 'Phát ngay', run: async () => { await bridge.call('playHitNow', [h]); toast('Đang phát: ' + h.title); } },
      { icon: 'queueadd', label: 'Thêm vào hàng đợi', run: () => addHit(h, false) }
    ],
    [{ icon: 'heart', cls: 'fav', label: fav ? 'Xoá khỏi Yêu thích' : 'Thêm vào Yêu thích', run: () => (fav ? removeFav(h) : addFav(h)) }],
    uiMode !== 'KARAOKE' ? [{ icon: 'download', label: 'Tải về làm clip LED', run: () => clipFromHit(h) }] : null,
    [
      h.channel ? { icon: 'chanvid', label: 'Xem bài của kênh này', run: () => searchChannel(h.channel, h.videoId) } : null,
      { icon: 'ext', label: 'Mở trang kênh trên YouTube', run: () => openChannelPage(h) }
    ].filter(Boolean)
  ].filter(Boolean);
  const el = document.createElement('div');
  el.className = 'ctxm'; el.setAttribute('role', 'menu'); el.tabIndex = -1; el.style.visibility = 'hidden';
  el.innerHTML = spec ? '<div class="ctxh"><div class="t">' + esc(spec.title) + '</div>' + (spec.sub ? '<div class="c">' + esc(spec.sub) + '</div>' : '') + '</div>'
    : '<div class="ctxh"><div class="t">' + esc(h.title) + '</div>' + (h.channel ? '<div class="c">' + esc(h.channel) + '</div>' : '') + '</div>';
  const prevFocus = document.activeElement;
  groups.forEach((g, gi) => {
    if (gi) { const sp = document.createElement('div'); sp.className = 'ctxsep'; el.appendChild(sp); }
    g.forEach(it => {
      const b = document.createElement('button');
      b.className = 'ctxi' + (it.cls ? ' ' + it.cls : ''); b.setAttribute('role', 'menuitem');
      b.innerHTML = '<span class="ic">' + window.ICONS[it.icon] + '</span><span class="tx">' + esc(it.label) + '</span>';
      if (it.disabled) { b.disabled = true; b.title = it.why || ''; }
      b.onclick = () => { close(false); it.run(); };
      el.appendChild(b);
    });
  });
  document.body.appendChild(el);
  // vị trí: góc trên-trái ở ngay con trỏ; sát mép phải/đáy thì lật sang bên trái/lên trên cho khỏi tràn
  const W = el.offsetWidth, H = el.offsetHeight, vw = window.innerWidth, vh = window.innerHeight, m = 8;
  let x, y;
  if (ev && typeof ev.clientX === 'number') { x = ev.clientX + 2; y = ev.clientY + 2; if (x + W > vw - m) x = ev.clientX - W - 2; if (y + H > vh - m) y = ev.clientY - H - 2; }
  else { const r = (anchor || prevFocus || document.body).getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; if (x + W > vw - m) x = r.left + r.width / 2 - W; if (y + H > vh - m) y = r.top + r.height / 2 - H; }
  el.style.left = Math.max(m, Math.min(x, vw - W - m)) + 'px'; el.style.top = Math.max(m, Math.min(y, vh - H - m)) + 'px';
  el.style.visibility = '';
  const items = () => [...el.querySelectorAll('.ctxi')];
  function close(restore) {
    if (!ctx || ctx.el !== el) return;
    ctx = null; el.remove(); dialogs = Math.max(0, dialogs - 1); lastControlAt = Date.now();
    document.removeEventListener('keydown', onKey, true); document.removeEventListener('mousedown', onDown, true);
    window.removeEventListener('wheel', onWheel, true); window.removeEventListener('blur', onOut); window.removeEventListener('resize', onOut);
    if (restore && prevFocus && prevFocus.isConnected) prevFocus.focus();
  }
  const onOut = () => close(false), onWheel = e => { if (!el.contains(e.target)) close(false); };
  const onDown = e => { if (el.contains(e.target)) return; if (e.button !== 2) swallowNextClick(); close(false); };
  const onKey = e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); return; }
    const cur = document.activeElement, on = items().includes(cur);
    if (e.key === 'Enter' && e.repeat && on) { e.preventDefault(); e.stopPropagation(); return; } // đang giữ Enter (vừa mở menu bằng giữ OK): không bấm lặp vào mục
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); e.stopPropagation();
      const bs = items(), i = bs.indexOf(cur);
      bs[i < 0 ? (e.key === 'ArrowDown' ? 0 : bs.length - 1) : Math.max(0, Math.min(bs.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))].focus();
    } else if (e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); }
  };
  el.oncontextmenu = e => e.preventDefault();
  ctx = { el, close }; dialogs++;
  document.addEventListener('keydown', onKey, true); document.addEventListener('mousedown', onDown, true);
  window.addEventListener('wheel', onWheel, { capture: true, passive: true }); window.addEventListener('blur', onOut); window.addEventListener('resize', onOut);
  if (ev && typeof ev.clientX === 'number') el.focus({ preventScroll: true }); else items()[0].focus();  // mở bằng chuột: không hiện khung chọn sẵn; mở bằng phím: chọn sẵn mục đầu
}
function searchChannel(name, videoId) {
  name = String(name || '').trim(); if (!name) return;
  syncCatToQuery(name); leaveFavMode(); $('q').value = name;
  bridge.call('tvSearchChannel', [name, videoId || '']);
}
async function openChannelPage(h) {
  toast('Đang mở trang kênh…');
  try {
    const r = await bridge.call('openChannel', [h]);
    if (!r || !r.ok) toast('Không mở được trang kênh');
    else if (r.fallback) toast('Không lấy được link kênh, đã mở trang tìm kênh “' + (h.channel || '') + '”');
  } catch (e) { toast('Không mở được trang kênh'); }
}

async function addHit(h, priority) {
  const code = await bridge.call('addHit', [h, !!priority]);
  toast(code === 0 ? 'Đang phát: ' + h.title : code === 1 ? (priority ? 'Đã thêm lên đầu hàng đợi' : 'Đã thêm vào hàng đợi') : code === 2 ? 'Bài này đã có trong hàng đợi' : 'Hàng đợi đã đầy');
}

// ------------------------------------------------------------------ yêu thích
function refreshHearts() { document.querySelectorAll('.cardv').forEach(c => c.classList.toggle('fav', isFav(c.dataset.vid))); }
async function addFav(h) {
  if (isFav(h.videoId)) { toast('Bài này đã có trong Yêu thích'); return; }
  favs.unshift(h); refreshHearts();
  await bridge.call('favAdd', [h]);
  toast('❤ Đã thêm vào Yêu thích: ' + h.title);
}
async function removeFav(h) {
  const pos = favs.findIndex(f => f.videoId === h.videoId);
  if (pos < 0) return;
  favs.splice(pos, 1);
  await bridge.call('favRemove', [h.videoId]);
  toast('Đã xoá khỏi Yêu thích');
  if (favMode) renderFavs(pos);
}
function showFavorites() {
  favMode = true; updateMoreBtn(); favSearchQuery = search.query; selCat = -1;
  renderCats(); $('favBtn').classList.add('on'); $('homeBtn').classList.add('back'); $('homeBtn').title = 'Quay lại kết quả tìm kiếm'; renderFavs(0);
}
function leaveFavMode() {
  if (!favMode) return;
  favMode = false; updateMoreBtn(); $('favBtn').classList.remove('on'); $('homeBtn').classList.remove('back'); $('homeBtn').title = 'Về kết quả tìm kiếm';
  shown = { q: '', n: 0, first: null, cols: 0 }; $('grid').innerHTML = '';
}
let favFocus = 0;
function renderFavs(focusIdx) {
  const g = $('grid'); const keepTop = g.scrollTop; g.innerHTML = '';
  shown = { q: '\u0000fav', n: -1, first: null, cols: 0 };
  $('status').textContent = favs.length ? '❤ Yêu thích · ' + favs.length + ' bài · Enter: thêm vào danh sách phát · Chuột phải / giữ Enter: xoá khỏi Yêu thích'
    : 'Chưa có bài yêu thích. Khi tìm kiếm, bấm chuột phải (hoặc giữ Enter) trên bài hát để thêm vào đây.';
  favs.forEach((h, i) => g.appendChild(makeCard(h, i)));
  g.scrollTop = keepTop;
  const t = g.children[Math.min(focusIdx, g.children.length - 1)];
  if (t && !fullscreen) t.focus({ preventScroll: true }); else if (!g.children.length) $('favBtn').focus();
}
$('favBtn').onclick = showFavorites;

// ------------------------------------------------------------------ thể loại
function renderCats() {
  const box = $('cats');
  const fi = [...box.children].findIndex(c => c === document.activeElement || c.contains(document.activeElement));
  box.innerHTML = '';
  cats.forEach((ct, i) => {
    const r = document.createElement('div');
    r.className = 'cat' + (i === selCat ? ' sel' : ''); r.tabIndex = 0; r.dataset.kind = 'cat';
    r.innerHTML = '<span class="ic">' + window.ICONS.note + '</span><span class="nm ell">' + esc(ct.name) + '</span>';
    const edt = document.createElement('button'); edt.className = 'edt nav led-only'; edt.textContent = 'Sửa'; edt.title = 'Đổi tên thể loại “' + ct.name + '”';   // UX.11d: chỉ FULL/SMIX (R15)
    edt.onclick = e => { e.stopPropagation(); renameCat(i); };
    r.appendChild(edt);
    const del = document.createElement('button'); del.className = 'del nav'; del.textContent = 'Xoá';
    del.onclick = e => { e.stopPropagation(); confirmDeleteCat(i); };
    r.appendChild(del);
    r.onclick = () => selectCat(i);
    r._long = () => confirmDeleteCat(i); r._remove = r._long;
    r.oncontextmenu = e => { e.preventDefault(); confirmDeleteCat(i); };
    box.appendChild(r);
  });
  if (fi >= 0 && box.children.length) box.children[Math.min(fi, box.children.length - 1)].focus();
}
async function selectCat(i) {
  const ct = cats[i]; if (!ct) return;
  closeCatMenu();
  selCat = i; renderCats(); $('q').value = ct.q;
  // thể loại có `kar` (GĐ12.9/12.10): 'on' ép BẬT, 'off' ép TẮT Karaoke rồi mới tìm (tìm đọc trạng thái Karaoke lúc bắt đầu). Không có `kar` = giữ nguyên.
  const want = ct.kar === 'on' ? true : ct.kar === 'off' ? false : null;
  if (want !== null && want !== !!(snap && snap.karaoke)) {
    await bridge.call('setKaraoke', [want]);
    toast(want ? 'Thể loại này tự BẬT Karaoke' : 'Thể loại này tự TẮT Karaoke (không thêm chữ karaoke)');
  }
  tvSearch(ct.q);
}
function syncCatToQuery(q) {
  const idx = cats.findIndex(c => c.q.toLowerCase() === String(q).trim().toLowerCase());
  if (idx !== selCat) { selCat = idx; renderCats(); }
}
function tvSearch(q) { leaveFavMode(); bridge.call('tvSearch', [q]); }
async function doSearch(raw) {
  const q = raw.trim(); if (!q) return;
  const r = await bridge.call('doSearch', [q]);
  if (r && r.link) toast('Đã thêm bài từ link'); else { syncCatToQuery(q); leaveFavMode(); }
}
function confirmDeleteCat(i) {
  const ct = cats[i]; if (!ct) return;
  modal({
    title: 'Xoá thể loại này?',
    lines: [{ text: '“' + ct.name + '”', style: 'color:#ff1744;font-weight:700;font-size:30px' }, 'Thể loại sẽ bị xoá khỏi danh mục.\nCó thể tạo lại hoặc khôi phục trong Cài đặt.'],
    buttons: [{ label: 'XOÁ', primary: true, run: async () => { await bridge.call('catDelete', [i, ct.name]); toast('Đã xoá thể loại “' + ct.name + '”'); } }, { label: 'GIỮ LẠI' }],
    focus: 1 // mặc định "GIỮ LẠI" để bấm nhầm Enter không bị xoá
  });
}
// UX.11d: «Sửa» tên thể loại (FULL/SMIX). Hộp nhập có sẵn tên cũ; trùng tên / để trống thì báo và giữ nguyên.
function renameCat(i) {
  const ct = cats[i]; if (!ct) return;
  const REASON = { empty: 'Tên thể loại đang để trống', dup: 'Đã có thể loại tên này', stale: 'Danh mục vừa thay đổi, hãy thử lại', range: 'Không tìm thấy thể loại này' };
  modal({
    title: 'Đổi tên thể loại', lines: [{ text: '“' + ct.name + '”', style: 'color:#ffb300;font-weight:700;font-size:30px' }],
    input: { placeholder: 'Tên mới', value: ct.name, id: 'catRenameInput' },
    buttons: [{ label: 'Lưu', primary: true, run: async v => {
      let r; try { r = await bridge.call('catRename', [i, ct.name, v || '']); } catch (e) { toast('Không đổi được tên thể loại'); return; }
      if (!r || !r.ok) { toast(REASON[r && r.reason] || 'Không đổi được tên thể loại'); return; }
      toast(r.changed ? 'Đã đổi tên thành “' + String(v).trim().replace(/\s+/g, ' ') + '”' : 'Tên không đổi');
    } }, { label: 'Hủy' }]
  });
}
// nút "Danh Mục" trong ô tìm kiếm: xổ xuống gồm "Tạo Thể Loại Mới" + tất cả danh mục âm nhạc
function closeCatMenu() { $('catMenu').hidden = true; $('catBtn').setAttribute('aria-expanded', 'false'); }
function toggleCatMenu() {
  const open = $('catMenu').hidden;
  $('catMenu').hidden = !open; $('catBtn').setAttribute('aria-expanded', String(open));
  if (open) { const s = $('cats').querySelector('.cat.sel') || $('cats').querySelector('.cat'); if (s) s.scrollIntoView({ block: 'nearest' }); }
}
$('catBtn').onclick = toggleCatMenu;
document.addEventListener('mousedown', e => { if (!$('catMenu').hidden && !e.target.closest('.catwrap')) closeCatMenu(); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('catMenu').hidden) { e.preventDefault(); e.stopPropagation(); closeCatMenu(); $('catBtn').focus(); } }, true);
$('addCat').addEventListener('click', closeCatMenu);
// "Thêm thể loại gợi ý": chỉ nối cái còn thiếu vào cuối danh sách, giữ nguyên menu mở để thấy ngay kết quả
$('suggestCat').onclick = async () => {
  let n = 0;
  try { n = Number(await bridge.call('catsSuggest')) || 0; } catch (e) { toast('Không thêm được thể loại gợi ý'); return; }
  toast(n > 0 ? 'Đã thêm ' + n + ' thể loại gợi ý' : 'Danh mục đã có đủ thể loại gợi ý');
};
// UX.11d: «Khôi phục thể loại mặc định» ngay trong menu (FULL/SMIX; lối cũ trong ⚙ Cài đặt vẫn còn): chỉ thêm lại mục mặc định còn thiếu, không xoá mục nào
$('resetCat').onclick = async () => {
  let n = 0;
  try { n = Number(await bridge.call('catsReset')) || 0; } catch (e) { toast('Không khôi phục được thể loại mặc định'); return; }
  selCat = -1; toast(n > 0 ? 'Đã khôi phục ' + n + ' thể loại mặc định' : 'Danh mục đã có đủ thể loại mặc định');
};
$('addCat').onclick = () => modal({
  title: 'Tạo thể loại mới (tên cũng là từ khoá tìm)', input: { placeholder: 'Ví dụ: Nhạc không lời' },
  buttons: [{ label: 'Tạo', primary: true, run: async v => { const i = await bridge.call('catAdd', [v || '']); if (i >= 0) setTimeout(() => selectCat(i), 100); } }, { label: 'Hủy' }]
});
// nút QR trên đầu trang: bấm hiện popup mã QR (không chiếm chỗ của kết quả/hàng đợi)
function closeQrPop() { $('qrPop').hidden = true; $('qrBtn').setAttribute('aria-expanded', 'false'); }
$('qrBtn').onclick = () => { const open = $('qrPop').hidden; $('qrPop').hidden = !open; $('qrBtn').setAttribute('aria-expanded', String(open)); };
document.addEventListener('mousedown', e => { if (!$('qrPop').hidden && !e.target.closest('#qrPop, #qrBtn')) closeQrPop(); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('qrPop').hidden) { e.preventDefault(); e.stopPropagation(); closeQrPop(); $('qrBtn').focus(); } }, true);

// ------------------------------------------------------------------ chế độ giao diện (GĐ11): nút "Chế độ" + menu KARAOKE / FULL / SMIX
const UI_MODES = ['KARAOKE', 'FULL', 'SMIX'];
let uiMode = 'KARAOKE';
// Chỉ đổi class trên <body> (m-karaoke | m-full | m-kmix); việc ẩn/hiện do CSS lo (.led-only, .full-only, .kmix-only), không xoá node nào.
function applyMode(m) {
  const cl = document.body.classList;
  for (const x of UI_MODES) cl.toggle(x === 'SMIX' ? 'm-kmix' : 'm-' + x.toLowerCase(), x === m);   // SMIX vẫn dùng class nội bộ m-kmix (CSS .kmix-only) để khỏi sửa hàng loạt style
}
function drawMode(m) {
  const prev = uiMode;
  uiMode = UI_MODES.includes(m) ? m : 'KARAOKE';
  applyMode(uiMode);
  ledOnModeChange(prev, uiMode);
  if (prev !== uiMode && snap && snap.queue) { lastQueueSig = null; renderQueue(); renderSearch(); }   // S11.1: câu trống theo chế độ
  if (statusBar) statusBar.setMode(UI_MODES.includes(m) ? m : 'KARAOKE');   // U3.2: thanh trạng thái dưới đáy hiện/ẩn theo chế độ + tuỳ chọn
  if (projBarOn()) { projStateRefresh(); outFetch(); }   // U2.2 + U2.4
  rpOnMode(UI_MODES.includes(m) ? m : 'KARAOKE');   // 21R.3: rời FULL thì bộ đệm Phát lại tự tắt
  recOnMode(UI_MODES.includes(m) ? m : 'KARAOKE');   // 21G.4: rời FULL thì Ghi hình tự dừng (chỉ FULL có menu LED ▾ để dừng)
  lvOnMode(UI_MODES.includes(m) ? m : 'KARAOKE');   // 21P.4: rời FULL thì Phát trực tiếp tự dừng (chỉ FULL có menu LED ▾ để dừng)
  $('modeLbl').textContent = uiMode;
  for (const b of $('modeMenu').querySelectorAll('.mitem')) b.setAttribute('aria-checked', String(b.dataset.mode === uiMode));
}
function closeModeMenu() { $('modeMenu').hidden = true; $('modeBtn').setAttribute('aria-expanded', 'false'); }
function toggleModeMenu() {
  const open = $('modeMenu').hidden;
  $('modeMenu').hidden = !open; $('modeBtn').setAttribute('aria-expanded', String(open));
  if (open) { const s = $('modeMenu').querySelector('.mitem[aria-checked=true]'); if (s) s.focus({ preventScroll: true }); }
}
$('modeBtn').onclick = toggleModeMenu;
for (const b of $('modeMenu').querySelectorAll('.mitem')) {
  b.onclick = async () => { closeModeMenu(); try { drawMode(await bridge.call('setMode', [b.dataset.mode])); } catch (e) { /* giữ nguyên chế độ cũ */ } $('modeBtn').focus(); };
}
document.addEventListener('mousedown', e => { if (!$('modeMenu').hidden && !e.target.closest('.modewrap')) closeModeMenu(); }, true);
// Nút "Mở SMIX" (GĐ18.3): chỉ hiện ở chế độ SMIX (class kmix-only). Mở cửa sổ riêng (R3); không đụng nhạc, hàng đợi, Bàn LED (R11).
$('kmixOpen').onclick = async () => { try { if ((await bridge.call('kmixOpen')) === false) toast('Chỉ mở được SMIX khi đang ở chế độ SMIX'); } catch (e) { toast('Không mở được cửa sổ SMIX: ' + (e && e.message || e)); } };
// bàn phím khi menu đang mở: Escape đóng (trả focus về nút) · ↑/↓ chạy vòng trong 3 mục · Home/End · ←/→ không làm focus lạc ra ngoài · Enter/Space chọn mục đang focus
document.addEventListener('keydown', e => {
  if ($('modeMenu').hidden || dialogs > 0) return;
  const items = [...$('modeMenu').querySelectorAll('.mitem')], i = items.indexOf(document.activeElement);
  const go = k => { e.preventDefault(); e.stopPropagation(); items[(k + items.length) % items.length].focus({ preventScroll: true }); };
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeModeMenu(); $('modeBtn').focus(); }
  else if (e.key === 'ArrowDown') go(i + 1);
  else if (e.key === 'ArrowUp') go(i < 0 ? items.length - 1 : i - 1);
  else if (e.key === 'Home') go(0);
  else if (e.key === 'End') go(items.length - 1);
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); }
}, true);

// ------------------------------------------------------------------ Bàn LED (GĐ13.6–13.7): ngăn kéo đóng sẵn (chỉ chế độ FULL) + Preview nhỏ + CUT / FADE·MERGE·WIPE / T-BAR / FTB / Karaoke ↔ LED
// Trạng thái thật nằm ở main (main/mixer.js); đây chỉ gửi lệnh và vẽ lại theo lệnh `mixer` nhận được. KHÔNG đụng nhạc, hàng đợi, trình phát (R11).
const ledPrevMx = window.createMixer($('ledPrev'), { role: 'preview', onCam: (clip, lost) => camSeen(clip, lost) });
// Vùng LED (GĐ17.4): khung Program nhỏ và Preview đặt clip có `zoneId` đúng vùng như màn LED thật. Chỉ vẽ; không gửi lệnh.
// Tỉ lệ khung (GĐ17.9): ô Program và Preview đúng tỉ lệ canvas LED để vùng không bị méo. Chỉ đổi CSS của hai ô; canvas Tự động -> bỏ lớp .ar, về 16:9 như cũ.
function applyLedAspect(e) {
  const f = window.ytpMonitor.fit(e && e.aspect), slot = $('slot'), pv = $('ledPrev');
  for (const el of [slot, pv]) el.classList.toggle('ar', !!f);
  for (const k of ['--slot-ar', '--vb-w', '--vb-h']) slot.style.removeProperty(k);
  pv.style.removeProperty('--prev-ar');
  if (!f) return;
  slot.style.setProperty('--slot-ar', String(f.slotAr)); slot.style.setProperty('--vb-w', f.vbW + '%'); slot.style.setProperty('--vb-h', f.vbH + '%'); pv.style.setProperty('--prev-ar', String(f.prevAr));
}
function applyLedZones(i) { const e = i && i.effective; led.mixer().setZones(e); ledPrevMx.setZones(e); applyLedAspect(e); }
bridge.on('led-output', applyLedZones);
(async () => { try { applyLedZones(await bridge.call('getLedOutput')); } catch (e) { /* giữ toàn khung */ } })();
// Nghe trước (GĐ15.7): chỉ clip trong Preview, KHÔNG phải tiếng karaoke. Tắt = Preview câm như cũ; bật = clip có tiếng ra thiết bị tai nghe.
pvApply = window.ytpSinks.createSinkApplier([ledPrevMx], { allowHdmi: false, onMissing: id => bridge.send('preview-sink-missing', { id }) });
function applyPreviewMonitor(st) { st = st || {}; pvOn = st.on === true; pvSink = typeof st.sink === 'string' ? st.sink : 'default'; ledPrevMx.setMonitor(pvOn); pvApply.apply(pvSink); }
bridge.on('preview-monitor', applyPreviewMonitor);
bridge.on('preview-sink-lost', () => toast('Tai nghe nghe trước đã bị rút: đã tắt nghe trước'));
bridge.on('preview-sink-blocked', () => toast('Loa ra đổi sang đúng tai nghe: đã tắt nghe trước'));
bridge.call('getPreviewMonitor').then(applyPreviewMonitor).catch(() => {});
const secTxt = ms => String(ms / 1000).replace('.', ',') + ' s';
let ledTbP = 0, ledTbDrag = false, ledTbLast = 0, ledTbTimer = 0, ledTbWant = null;   // T-bar: tiến độ đang kéo dở (0..1, bản sao từ lệnh `tbar` của main), đang kéo chuột, gửi tối đa 30 lần/giây
const LED_FX = { fade: 'FADE', merge: 'MERGE', wipe: 'WIPE', cubezoom: 'CUBEZOOM' }, LED_ARR = { left: '←', right: '→', up: '↑', down: '↓' };
const ledFxLabel = t => { const k = t && LED_FX[t.type] ? t.type : 'fade'; return LED_FX[k] + (k === 'wipe' ? ' ' + (LED_ARR[t.dir] || '←') : ''); };
const ledFxWord = t => ({ fade: 'mờ dần', merge: 'chồng sáng', wipe: 'quét ' + ({ left: 'sang trái', right: 'sang phải', up: 'lên trên', down: 'xuống dưới' }[(t && t.dir) || 'left']), cubezoom: 'khối lập phương xoay + zoom' })[t && LED_FX[t.type] ? t.type : 'fade'];
function drawLed() {
  const has = !!ledPrevClip;
  $('ledStat').textContent = ledFtbOn ? 'ĐEN (FTB)' : ledTbP > 0 && ledTbP < 1 ? 'T-BAR ' + Math.round(ledTbP * 100) + '%' : ledOn === 'CLIP' ? 'LED: ' + (ledProg && ledProg.name ? ledProg.name : 'clip') : 'KARAOKE';
  $('ledDrawer').classList.toggle('onair', ledOn === 'CLIP' || ledFtbOn);
  $('ledPrevName').textContent = has ? (ledPrevClip.name || 'clip') : 'Chưa có clip';
  $('ledCut').disabled = !has; $('ledFade').disabled = !has;
  { const same0 = ledOn === 'CLIP' && !!ledProg && has && ledProg.id === ledPrevClip.id; $('ledQuick').disabled = !has || same0; }   // Quick Play: cần clip soi trước và clip đó chưa đang chiếu
  $('ledK').disabled = ledOn === 'K' && !has; $('ledK').setAttribute('aria-pressed', String(ledOn === 'CLIP'));
  $('ledFtb').setAttribute('aria-pressed', String(ledFtbOn));
  $('ledFade').textContent = ledFxLabel(ledTrans); $('ledFade').title = 'Đưa clip đang soi trước lên LED bằng hiệu ứng ' + ledFxWord(ledTrans);
  $('ledFadeSec').textContent = secTxt(ledTrans.ms);
  for (const b of $('ledMenu').querySelectorAll('.mitem')) {
    const on = b.dataset.fx ? b.dataset.fx === ledTrans.type && (b.dataset.fx !== 'wipe' || b.dataset.dir === (ledTrans.dir || 'left')) : Number(b.dataset.ms) === ledTrans.ms;
    b.setAttribute('aria-checked', String(on));
  }
  // T-bar chỉ dùng được khi có clip soi trước và clip đó chưa đang chiếu (không có gì để chuyển)
  const same = ledOn === 'CLIP' && !!ledProg && has && ledProg.id === ledPrevClip.id;
  $('ledTbar').disabled = !has || same;
  if (ledTbP === 0 && !ledTbDrag && Number($('ledTbar').value) !== 0) $('ledTbar').value = '0';
  try { markClipCells(); } catch (e) { /* lưới chưa khởi tạo */ }   // 14.5: tô ô clip đang chiếu / đang soi trước
}
// Về KARAOKE khi LED đang chiếu clip: cắt về Karaoke để ca sĩ thấy lời bài hát (nhạc KHÔNG bị ngắt; setMode ở main vẫn chỉ ghi chế độ — R11).
// Gọi từ drawMode (một chỗ duy nhất), nên chế độ nào đổi từ đâu (máy tính, điện thoại) cũng đi qua đây.
function ledOnModeChange(from, to) {
  if (to !== 'KARAOKE' || from === 'KARAOKE' || ledOn !== 'CLIP') return;
  bridge.call('mixerToK', [{ type: 'cut', ms: 0 }]).catch(() => {}); toast('Đã về Karaoke');
}
function onMixerCmd(c) {
  if (!c || typeof c !== 'object') return;
  led.onMixer(c); ledPrevMx.apply(c);
  switch (c.type) {
    case 'preview': ledPrevClip = c.clip; break;
    case 'take': case 'cut': ledOn = 'CLIP'; ledProg = c.clip; ledTbP = 0; break;   // KHÔNG lấy c.trans: kiểu của một lần lên sóng riêng lẻ (Quick Play, kịch bản...) không phải kiểu mặc định của nút FADE (chỉ lệnh `sync` và menu Kiểu mới đổi)
    case 'toK': ledOn = 'K'; ledProg = null; ledTbP = 0; break;
    case 'tbar':
      if (c.p >= 1) { ledOn = 'CLIP'; ledProg = c.clip; ledTbP = 0; }   // kéo hết cỡ: đã lên LED, thanh về 0
      else ledTbP = c.p > 0 ? c.p : 0;
      break;
    case 'ftb': ledFtbOn = !!c.on; break;
    case 'hold': if (c.target === 'program') { if (ledProg && ledProg.id === c.id) ledProg = { ...ledProg, held: c.on }; } else if (ledPrevClip && ledPrevClip.id === c.id) ledPrevClip = { ...ledPrevClip, held: c.on }; break;   // S4.4b
    case 'sync': if (c.state) { ledOn = c.state.onAir === 'CLIP' ? 'CLIP' : 'K'; ledFtbOn = !!c.state.ftb; if (c.state.trans) ledTrans = c.state.trans; } ledProg = c.clip || null; ledPrevClip = c.previewClip || null; ledTbP = 0; break;
    default: break;
  }
  drawLed();
  outStateDraw();   // UX.3
}
bridge.on('mixer', onMixerCmd);
function setLedOpen(open, save) {
  ledOpen = !!open; $('ledPanel').hidden = !ledOpen; $('clipBox').hidden = !ledOpen; $('ledToggle').setAttribute('aria-expanded', String(ledOpen));
  if (save) bridge.call('setLedDrawer', [ledOpen]).catch(() => {});
}
function closeLedMenu() { closeClipMenu(); $('ledSysMenu').hidden = true; $('ledSys').setAttribute('aria-expanded', 'false'); $('ledMenu').hidden = true; $('ledFadeMore').setAttribute('aria-expanded', 'false'); $('ledOpts').hidden = true; $('ledGear').setAttribute('aria-expanded', 'false'); $('ledTbMenu').hidden = true; $('ledTbSlot').setAttribute('aria-expanded', 'false'); closeClipTabMenu(); }
// ⚙ tuỳ chọn Bàn LED (13.8): "Tự về Karaoke khi có bài mới". Một mục dạng công tắc (button role=menuitemcheckbox: Space/Enter bấm được mà không kích hoạt "tạm dừng nhạc" của phím Space chung)
let ledAutoK = true, ledQuick = { fx: 'tbar', sec: 1, ftb: 1 };   // ledQuick: bản sao cài đặt Quick Play ở main
const QFX_WORD = { tbar: 'theo T-Bar', cut: 'Cut', fade: 'Fade', merge: 'Merge', wipe: 'Wipe', cubezoom: 'CubeZoom', stinger1: 'Stinger 1', stinger2: 'Stinger 2' };
let ledSt = [];   // bản sao 2 ô Stinger ở main: [{slot, file, name, cutMs, ok, warn}]
let lvWarn = true;   // GĐ21L.3: bản sao tuỳ chọn "Long View đổi màu" ở main (mặc định bật)
const drawLedOpts = () => {
  $('ledAutoK').setAttribute('aria-checked', String(ledAutoK));
  $('ledLvWarn').setAttribute('aria-checked', String(lvWarn));
  for (const b of $('ledOpts').querySelectorAll('[data-qfx]')) b.setAttribute('aria-checked', String(b.dataset.qfx === ledQuick.fx));
  for (const b of $('ledOpts').querySelectorAll('[data-qsec]')) b.setAttribute('aria-checked', String(Number(b.dataset.qsec) === ledQuick.sec));
  for (const b of $('ledOpts').querySelectorAll('[data-ftbsec]')) b.setAttribute('aria-checked', String(Number(b.dataset.ftbsec) === ledQuick.ftb));
  $('ledFtb').title = 'Fade To Black: màn LED tối dần trong ' + String(ledQuick.ftb).replace('.', ',') + ' giây, nhạc nhỏ dần. Bấm lại để sáng lại. Đổi thời gian trong ⚙';
  { const tb = ledQuick.fx === 'tbar' ? ledTbs.slots[ledTbs.active] : null;   // 13.16: "theo T-Bar" = ô T-Bar đang chọn (kiểu + thời gian của ô, không dùng thời gian Quick Play)
    $('ledQuick').title = 'Quick Play: đưa clip đang soi trước lên LED (' + (tb ? 'theo T-Bar ' + (ledTbs.active + 1) + ' · ' + tsWord(tb) + ', ' + String(tb.ms / 1000).replace('.', ',') + ' giây' : (QFX_WORD[ledQuick.fx] || 'theo T-Bar') + (ledQuick.fx === 'cut' || /^stinger/.test(ledQuick.fx) ? '' : ', ' + String(ledQuick.sec).replace('.', ',') + ' giây')) + '). Đổi trong ⚙'; }
};
function drawLedSt() {
  const root = $('prepPop'); let warn = '';
  for (const slot of [1, 2]) {
    const d = ledSt.find(x => x.slot === slot) || { slot, file: '', name: '', cutMs: 500, ok: false, warn: false };
    const pick = root.querySelector('[data-stpick="' + slot + '"]'), inp = root.querySelector('[data-stcut="' + slot + '"]'), clr = root.querySelector('[data-stclr="' + slot + '"]');
    pick.querySelector('span').textContent = !d.file ? 'Chưa chọn file' : d.ok ? d.name : 'File bị mất: ' + d.name;
    pick.classList.toggle('miss', !!d.file && !d.ok); pick.title = d.file ? d.file : 'Chọn video cho Stinger ' + slot + ' (nên là .webm có nền trong suốt)';
    if (document.activeElement !== inp) inp.value = String(d.cutMs);
    clr.disabled = !d.file;
    if (d.file && d.warn && !warn) warn = 'Stinger ' + slot + ': file này có thể không trong suốt (chỉ .webm mới có nền trong suốt, còn lại nền sẽ đen kín).';
  }
  $('stWarn').hidden = !warn; $('stWarn').textContent = warn;
}
const stNew = r => { if (Array.isArray(r)) { ledSt = r; drawLedSt(); return true; } return false; };
for (const b of $('prepPop').querySelectorAll('[data-stpick]')) {
  b.onclick = async () => {
    const slot = Number(b.dataset.stpick), before = (ledSt.find(x => x.slot === slot) || {}).file || '';
    if (!stNew(await ledCall('ledPickStinger', [slot]))) { toast('Không chọn được file Stinger'); return; }
    const d = ledSt.find(x => x.slot === slot);
    if (d && d.file && d.file !== before && d.warn) toast('Stinger này có thể không trong suốt: chỉ file .webm mới có nền trong suốt');
  };
}
for (const b of $('prepPop').querySelectorAll('[data-stclr]')) b.onclick = async () => { stNew(await ledCall('setLedStinger', [Number(b.dataset.stclr), { file: '' }])); };
for (const i of $('prepPop').querySelectorAll('[data-stcut]')) {
  i.addEventListener('change', async () => { stNew(await ledCall('setLedStinger', [Number(i.dataset.stcut), { cutMs: i.value === '' ? undefined : Number(i.value) }])); const d = ledSt.find(x => x.slot === Number(i.dataset.stcut)); if (d) i.value = String(d.cutMs); });   // hiện lại số đã ép khoảng (vd gõ 99999 -> 10000)
}
// 4 ô T-Bar (13.16): bản sao ở main. Nút "T-BAR n · kiểu ▾" trong Bàn LED chọn ô đang dùng; 4 ô cấu hình (kiểu + thời gian) nằm trong ⚙. Mặc định khớp Settings.tbarSlots ở main.
let ledTbs = { active: 0, slots: [{ fx: 'fade', ms: 800, dir: 'left' }, { fx: 'merge', ms: 800, dir: 'left' }, { fx: 'wipe', ms: 800, dir: 'left' }, { fx: 'wipe', ms: 800, dir: 'right' }] };
const TS_CYCLE = ['fade', 'merge', 'wipe:left', 'wipe:right', 'wipe:up', 'wipe:down', 'cubezoom'];
const tsKey = t => t.fx === 'wipe' ? 'wipe:' + (t.dir || 'left') : t.fx === 'merge' || t.fx === 'cubezoom' ? t.fx : 'fade';
const tsWord = t => ({ fade: 'Fade', merge: 'Merge', wipe: 'Wipe ' + (LED_ARR[t.dir] || '←'), cubezoom: 'CubeZoom' })[t.fx === 'wipe' || t.fx === 'merge' || t.fx === 'cubezoom' ? t.fx : 'fade'];
function drawLedTbs() {
  const cur = ledTbs.slots[ledTbs.active] || ledTbs.slots[0];
  $('ledTbSlot').textContent = 'T-BAR ' + (ledTbs.active + 1) + ' · ' + tsWord(cur);
  $('ledTbSlot').title = 'Ô T-Bar đang dùng: ' + (ledTbs.active + 1) + ' · ' + tsWord(cur) + ', ' + secTxt(cur.ms) + '. Bấm để chọn ô khác (cấu hình 4 ô trong ⚙)';
  $('ledTbar').title = 'T-Bar: kéo để chuyển dần từ hình đang chiếu sang clip đang soi trước (ô ' + (ledTbs.active + 1) + ' · ' + tsWord(cur) + '). Kéo hết cỡ = lên LED, kéo về 0 = huỷ';
  for (const b of $('ledTbMenu').querySelectorAll('[data-tbslot]')) {
    const i = Number(b.dataset.tbslot), t = ledTbs.slots[i];
    b.firstElementChild.textContent = (i + 1) + ' · ' + tsWord(t) + ' · ' + secTxt(t.ms); b.setAttribute('aria-checked', String(i === ledTbs.active));
  }
  for (const row of $('prepPop').querySelectorAll('.tsrow')) {
    const i = Number(row.dataset.ts), t = ledTbs.slots[i], btn = row.querySelector('[data-tsfx]'), inp = row.querySelector('[data-tsms]');
    btn.textContent = tsWord(t); row.classList.toggle('on', i === ledTbs.active); row.querySelector('.tsn').title = i === ledTbs.active ? 'Ô đang dùng' : '';
    if (document.activeElement !== inp) inp.value = String(t.ms / 1000);
  }
  drawLedOpts();   // tooltip Quick Play "Theo T-Bar" nói theo ô đang chọn
}
const tbsNew = r => { if (r && typeof r === 'object' && Array.isArray(r.slots) && r.slots.length === 4 && Number.isInteger(r.active)) { ledTbs = { active: r.active, slots: r.slots }; drawLedTbs(); return true; } return false; };
$('ledTbSlot').onclick = () => {
  const open = $('ledTbMenu').hidden; closeLedMenu();
  if (open) { $('ledTbMenu').hidden = false; $('ledTbSlot').setAttribute('aria-expanded', 'true'); const f = $('ledTbMenu').querySelector('[aria-checked=true]') || $('ledTbMenu').querySelector('.mitem'); if (f) f.focus({ preventScroll: true }); }
};
for (const b of $('ledTbMenu').querySelectorAll('[data-tbslot]')) b.onclick = async () => { closeLedMenu(); tbsNew(await ledCall('setTbarActive', [Number(b.dataset.tbslot)])); $('ledTbSlot').focus({ preventScroll: true }); };
for (const b of $('prepPop').querySelectorAll('[data-tsfx]')) {
  b.onclick = async () => {
    const i = Number(b.dataset.tsfx), next = TS_CYCLE[(TS_CYCLE.indexOf(tsKey(ledTbs.slots[i])) + 1) % TS_CYCLE.length].split(':');
    tbsNew(await ledCall('setTbarSlot', [i, next[0] === 'wipe' ? { fx: 'wipe', dir: next[1] } : { fx: next[0] }]));
  };
}
for (const inp of $('prepPop').querySelectorAll('[data-tsms]')) {
  inp.addEventListener('change', async () => {
    const i = Number(inp.dataset.tsms), v = inp.value.trim() === '' ? undefined : Math.round(Number(String(inp.value).replace(',', '.')) * 1000);
    tbsNew(await ledCall('setTbarSlot', [i, v === undefined || !Number.isFinite(v) ? {} : { ms: v }])); inp.value = String((ledTbs.slots[i] || {}).ms / 1000);   // hiện lại số đã ép khoảng (gõ 99 -> 5)
  });
}
$('ledGear').onclick = () => {
  const open = $('ledOpts').hidden; closeLedMenu();
  if (open) { $('ledOpts').hidden = false; $('ledGear').setAttribute('aria-expanded', 'true'); ledOptsFit(); $('ledAutoK').focus({ preventScroll: true }); }
};
$('ledTplEvent').onclick = () => { closeLedMenu(); openTplEventDialog(); };   // GĐ16.6
$('ledTplEdit').onclick = () => { closeLedMenu(); bridge.call('tplEditorOpen').catch(e => toast('Không mở được cửa sổ soạn mẫu: ' + (e && e.message || e))); };   // GĐ16.7: cửa sổ riêng, không đụng dashboard (R3)
// GĐ20.2: Lưu / Mở dự án (hộp chọn file và hộp xác nhận do tiến trình chính mở; ở đây chỉ báo kết quả). Không có lệnh nào đi lên trình phát.
// GĐ20.3: Lưu kèm file (gói media): main gửi 'project-progress' từng đoạn; hộp tiến độ hiện ở đây, có nút Huỷ (và phím Escape).
const fmtBytes = n => { n = Math.max(0, Number(n) || 0); return n >= 1073741824 ? (n / 1073741824).toFixed(1).replace('.', ',') + ' GB' : n >= 1048576 ? Math.round(n / 1048576) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; };
function projectMsg(r, kind) {
  if (!r || typeof r !== 'object') return 'Không thực hiện được, thử lại';
  if (r.ok) {
    if (kind === 'save') {
      const base = 'Đã lưu dự án «' + r.name + '» (' + Math.max(1, Math.round(r.bytes / 1024)) + ' KB)', k = r.packed;
      if (!k) return base;
      return base + ', kèm ' + (k.copied + k.reused) + ' file media' + (k.copied > 0 ? ' (chép ' + fmtBytes(k.bytes) + ')' : ' (đã có sẵn)') + (k.missing > 0 ? '; ' + k.missing + ' file không còn nên giữ đường dẫn cũ' : '') + (r.fxmine > 0 ? '; kèm ' + r.fxmine + ' hiệu ứng «Của tôi»' : '');
    }
    if (kind === 'new') return 'Đã tạo dự án mới (trống)' + (r.undo ? '. Hoàn tác được trong Cài đặt → Dự án' : '');   // U2.2
    if (kind === 'undo') return 'Đã hoàn tác: về như trước khi mở dự án «' + r.name + '»';
    const miss = r.missing && Number.isInteger(r.missing.total) && r.missing.total > 0 ? r.missing.total : 0;   // 20.7: ô thiếu file được giữ lại, hiện "Bị mất"
    return 'Đã mở dự án «' + r.name + '»' + (r.droppedTotal > 0 ? ', bỏ ' + r.droppedTotal + ' mục sai' : '') + (miss ? ', ' + miss + ' ô đang thiếu file (giữ lại, hiện «Bị mất» để gán lại)' : '') + (r.fxmine && r.fxmine.added > 0 ? ', thêm ' + r.fxmine.added + ' hiệu ứng «Của tôi» vào LED FX' + (r.fxmine.duplicates > 0 ? ' (' + r.fxmine.duplicates + ' cái đã có)' : '') : '') + (r.undo ? '. Hoàn tác được trong Cài đặt → Dự án' : '');
  }
  switch (r.reason) {
    case 'CANCEL': return r.stage === 'pack' ? 'Đã huỷ gói file: chưa ghi dự án, phần chép dở đã xoá' : '';
    case 'BUSY': return 'Đang lưu/mở dự án, đợi một chút';
    case 'TOO_BIG': return kind === 'save' ? 'Dự án lớn hơn 5 MB, không lưu được' : 'File lớn hơn 5 MB, không mở';
    case 'NO_SPACE': return 'Ổ đĩa không đủ chỗ để chép file media, chưa ghi dự án';
    case 'MISSING': return 'File dự án không còn ở chỗ cũ, đã bỏ khỏi danh sách gần đây';
    case 'NOT_RECENT': return 'Dự án này không còn trong danh sách gần đây';
    case 'BACKUP': return 'Không tạo được bản sao lưu để hoàn tác nên chưa mở dự án (kiểm tra quyền ghi, ổ đĩa đầy)';
    case 'NO_BACKUP': return 'Không có gì để hoàn tác';
    case 'LICENSE': return 'Lưu / mở dự án là tính năng Pro. Dữ liệu đang có vẫn giữ nguyên.';
    case 'BAD_BACKUP': return 'Bản sao lưu bị hỏng, không hoàn tác được';
    case 'COPY': return 'Không chép được file media (kiểm tra quyền ghi, ổ đĩa), chưa ghi dự án';
    case 'WRITE': return 'Không ghi được file (kiểm tra thư mục, quyền ghi, ổ đĩa đầy)';
    case 'READ': return 'Không đọc được file';
    case 'BAD_JSON': return 'File hỏng, không đọc được';
    case 'NOT_PROJECT': return 'Đây không phải file dự án SLED Control Center';
    case 'VERSION': return 'File dự án của phiên bản khác, bản này chưa đọc được';
    default: return 'Không thực hiện được, thử lại';
  }
}
let projProgOpen = false, projProgPrev = null;
function projProgKey(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); projProgCancel(); } else if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === $('projProgCancel') ? $('projProgDlg') : $('projProgCancel')).focus({ preventScroll: true }); } }   // khoá Tab trong hộp (chỉ 2 chỗ: hộp và nút Huỷ)
function projProgShow(on) {
  if (on === projProgOpen) return; projProgOpen = on;
  const root = $('projProg');
  if (on) { projProgPrev = document.activeElement; root.hidden = false; dialogs++; document.addEventListener('keydown', projProgKey, true); $('projProgCancel').disabled = false; $('projProgDlg').focus({ preventScroll: true }); }   // focus ở hộp, KHÔNG ở nút Huỷ: lỡ bấm Space/Enter không huỷ nhầm việc đang chép; Tab tới nút Huỷ, Escape huỷ
  else { root.hidden = true; dialogs = Math.max(0, dialogs - 1); document.removeEventListener('keydown', projProgKey, true); lastControlAt = Date.now(); if (projProgPrev && projProgPrev.isConnected) projProgPrev.focus({ preventScroll: true }); projProgPrev = null; }
}
function projProgCancel() { $('projProgCancel').disabled = true; $('projProgTxt').textContent = 'Đang huỷ…'; bridge.call('projectCancel').catch(() => {}); }
function projProgDraw(p) {
  if (!p || typeof p !== 'object') return;
  const total = Math.max(0, Number(p.total) || 0), done = Math.min(total, Math.max(0, Number(p.done) || 0)), tb = Math.max(0, Number(p.totalBytes) || 0), by = Math.min(tb, Math.max(0, Number(p.bytes) || 0));
  const pct = tb > 0 ? Math.round(by * 100 / tb) : (total > 0 ? Math.round(done * 100 / total) : 100);
  projProgShow(true);
  if (!$('projProgCancel').disabled) $('projProgTxt').textContent = 'File ' + Math.min(total, done + 1) + '/' + total + (p.file ? ' · ' + p.file : '') + (tb > 0 ? '\n' + fmtBytes(by) + ' / ' + fmtBytes(tb) : '');
  $('projProgBar').style.width = pct + '%'; $('projProgBox').setAttribute('aria-valuenow', String(pct));
}
let projRunning = false;   // chỉ vẽ tiến độ khi lệnh Lưu/Mở đang chạy (sự kiện đến muộn sau khi xong thì bỏ, không để hộp mắc kẹt)
$('projProgCancel').onclick = projProgCancel;
bridge.on('project-progress', p => { if (!projRunning || (p && p.phase === 'done')) return; projProgDraw(p); });   // 'done' chỉ báo xong phần chép; hộp đóng khi lệnh Lưu trả kết quả
async function projectRun(kind, arg) {
  if (projRunning) return;   // 20.5: Ctrl+S/Ctrl+O bấm dồn khi đang lưu/mở thì bỏ qua (main cũng chặn bằng BUSY)
  closeLedMenu();
  let r; projRunning = true;
  try { r = await ledCall(kind === 'save' ? 'projectSave' : kind === 'undo' ? 'projectUndo' : kind === 'new' ? 'projectNew' : 'projectOpen', typeof arg === 'string' && arg ? [arg] : []); } finally { projRunning = false; projProgShow(false); }
  projStateNew(r && r.state);   // U2.2: tên + dấu * đúng ngay sau thao tác (main trả kèm state)
  const m = projectMsg(r, kind); if (m) toast(m);
}
// U2.2: thanh \"Dự án: tên *\" (FULL/SMIX). Trạng thái do main tính (projectdirty.js); ở đây chỉ vẽ + hỏi lại định kỳ vì dữ liệu có thể đổi từ nhiều nơi (lưới clip, SMIX, Map LED, điện thoại).
let projSt = { name: 'Dự án mới', dirty: false };
function projBarOn() { return !document.body.classList.contains('m-karaoke'); }   // thanh dự án chỉ có ở FULL/SMIX (đọc class trên body như CSS, không rải điều kiện theo chế độ — R6 ở mode-test)
function drawProjBar() {
  $('projNameTxt').textContent = projSt.name; $('projStar').hidden = !projSt.dirty; $('projName').classList.toggle('dirty', projSt.dirty);
  $('projName').title = 'Dự án «' + projSt.name + '» — ' + (projSt.dirty ? 'có thay đổi chưa lưu' : 'đã lưu');
}
function projStateNew(st) { if (st && typeof st === 'object' && typeof st.name === 'string' && typeof st.dirty === 'boolean') { projSt = { name: st.name.slice(0, 60), dirty: st.dirty }; drawProjBar(); } }
async function projStateRefresh() { try { projStateNew(await bridge.call('projectState')); } catch (e) { /* giữ như cũ */ } }
$('projNew').onclick = () => projectRun('new');
$('projSave').onclick = () => projectRun('save');
$('projOpen').onclick = () => projectRun('open');
bridge.on('project-state', projStateNew);
setInterval(() => { if (projBarOn() && !document.hidden && !projRunning && dialogs === 0) projStateRefresh(); }, 2500);   // KARAOKE: không hỏi (giữ nhẹ như cũ)
// U2.4: bảng Output trên thanh trên (FULL/SMIX): chip «Chưa xuất / Đang xuất 1920×1080», chọn màn hình, làm mới, Bật/Tắt Output. Dữ liệu do main tính (tv.js + tvpick.js); ở đây chỉ vẽ.
let outInfo = null, outKey = '';
function outOk(i) { return i && typeof i === 'object' && Array.isArray(i.displays) && i.chip && typeof i.chip.text === 'string' && (i.mode === 'OFF' || i.mode === 'AUTO'); }
function outLabel(d) { return String(d.label || '').slice(0, 70) + ' · ' + (Number(d.pw) || 0) + '×' + (Number(d.ph) || 0) + (d.primary ? ' · chính' : '') + (d.host ? ' (màn điều khiển)' : ''); }
function drawOut(i) {
  if (!outOk(i)) return;
  outInfo = i;
  const c = $('outChip'), full = String(i.chip.text).slice(0, 40);
  c.textContent = i.chip.on === true ? full.replace(/^Đang xuất /, '') : full;   // thanh trên chật: chip gọn («1920×1080» / «Chưa xuất»); đủ chữ «Đang xuất 1920×1080» nằm trong khung bật lên
  c.title = String(i.chip.tip || ''); c.classList.toggle('on', i.chip.on === true);
  $('outStat').textContent = full; $('outWhy').textContent = i.chip.on === true ? '' : String(i.chip.tip || '').slice(0, 120);
  const t = $('outToggle'), off = i.mode === 'OFF';
  t.textContent = off ? 'Bật Output' : 'Tắt Output'; t.classList.toggle('on', !off); t.setAttribute('aria-pressed', String(!off));
  const fs = $('outFs'), fsOn = i.fullscreen === true;   // U2.6: công tắc «Toàn màn hình» (nhớ lựa chọn, mặc định tắt)
  fs.textContent = 'Toàn màn hình: ' + (fsOn ? 'BẬT' : 'TẮT'); fs.classList.toggle('on', fsOn); fs.setAttribute('aria-pressed', String(fsOn));
  const sel = $('outSel'), rows = i.displays.filter(d => d && Number.isFinite(d.id));
  const pickOk = i.lost !== true && rows.some(d => d.id === i.pickId && !d.host);
  const key = JSON.stringify([rows.map(d => [d.id, outLabel(d), d.host]), pickOk ? i.pickId : '', i.target ? i.target.n : 0, i.lost === true]);
  if (key !== outKey) {   // chỉ dựng lại khi danh sách đổi: đang mở danh sách thả xuống thì không bị đóng mất
    outKey = key; sel.textContent = '';
    const auto = document.createElement('option'); auto.value = ''; auto.textContent = 'Tự động' + (i.target ? ' (' + i.target.label.split(' · ')[0] + ')' : ' (chưa thấy màn ngoài)'); sel.appendChild(auto);
    for (const d of rows) { const o = document.createElement('option'); o.value = String(d.id); o.textContent = outLabel(d); o.disabled = d.host === true; sel.appendChild(o); }
  }
  const want = pickOk ? String(i.pickId) : '';
  if (sel.value !== want) sel.value = want;   // luôn khớp trạng thái thật của main (chọn lỗi thì quay lại), không đụng khi đã đúng
  sel.title = i.lost ? 'Màn hình đã chọn không còn, đang dùng Tự động. Cắm lại đúng màn đó là nhận lại.' : 'Chọn màn hình TV/LED để xuất. Tự động = màn hình ngoài đầu tiên';
  outStateDraw();   // UX.3
}
async function outFetch() { try { drawOut(await bridge.call('tvInfo')); } catch (e) { /* giữ như cũ */ } }
bridge.on('tv-output', drawOut);
function outPopOpen(open) {
  const pop = $('outPop'), c = $('outChip');
  pop.hidden = !open; c.setAttribute('aria-expanded', String(open));
  if (open) {   // khung rộng 360 px: chip gần mép phải thì lùi sang trái cho khỏi tràn cửa sổ
    pop.style.left = '0px'; const r = pop.getBoundingClientRect(), over = r.right - (window.innerWidth - 8);
    if (over > 0) pop.style.left = -Math.min(over, Math.max(0, r.left - 8)) + 'px';
    outFetch(); $('outSel').focus({ preventScroll: true });
  }
}
$('outChip').onclick = () => outPopOpen($('outPop').hidden);
document.addEventListener('mousedown', e => { if (!$('outPop').hidden && !$('outBar').contains(e.target)) outPopOpen(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('outPop').hidden) { outPopOpen(false); $('outChip').focus({ preventScroll: true }); } });
$('outSel').onchange = async () => {
  const v = $('outSel').value; let r = null;
  try { r = await bridge.call('tvPick', [v === '' ? null : Number(v)]); } catch (e) { /* báo bên dưới */ }
  if (r && r.info) drawOut(r.info);
  if (!r || r.ok !== true) { toast('Không chọn được màn hình này (đã rút cáp hoặc là màn hình điều khiển)'); outFetch(); }
};
$('outRefresh').onclick = async () => {
  let r = null; try { r = await bridge.call('tvDisplays'); } catch (e) { /* giữ như cũ */ }
  if (outOk(r)) { drawOut(r); toast('Đã dò lại màn hình: ' + r.displays.length + ' màn hình'); } else toast('Không dò được màn hình');
};
$('outToggle').onclick = async () => {
  const off = outInfo ? outInfo.mode === 'OFF' : false;
  await ($(off ? 'scrOn' : 'ledSysOff').onclick)();   // dùng lại đúng đường «MỞ TV/LED» và «Tắt LED» (cùng thông báo, cùng ledSysOff)
  outFetch();
};
$('outFs').onclick = async () => {   // U2.6: bật = main hiện hộp OK/Cancel (che giao diện); tắt = không hỏi
  const on = !(outInfo && outInfo.fullscreen === true); let r = null;
  try { r = await bridge.call('tvFullscreen', [on]); } catch (e) { /* báo bên dưới */ }
  if (r && r.info) drawOut(r.info);
  if (r && r.ok === true) toast(on ? 'Đã bật Toàn màn hình: bấm «Bật Output» để Output phủ màn hình này. Nhấn Esc trên Output để tắt.' : 'Đã tắt Toàn màn hình');
  else if (r && r.reason === 'CANCEL') toast('Đã huỷ: Output vẫn như cũ');
  else if (!r || r.reason !== 'BUSY') { toast('Không đổi được chế độ toàn màn hình'); outFetch(); }
};
outFetch();
// UX.5b: nút «Về mặc định» đã chuyển sang Cài đặt → Dự án (renderer/settings.js); ở đây chỉ còn việc đọc lại ⚙ khi main báo đã đặt lại.
bridge.on('settings-reset', () => { ledOptsLoad(); });   // main đã bỏ khoá: đọc lại ⚙ (chuyển cảnh, T-Bar, Stinger, gói file)
$('ledLvWarn').onclick = async () => { const v = await ledCall('setLongViewWarn', [!lvWarn]); if (typeof v === 'boolean') lvWarn = v; drawLedOpts(); if (!$('lvPop').hidden) renderLongView(); };   // 21L.3
bridge.on('project-applied', async () => { projStateRefresh(); try { const r = await bridge.call('tplEventGet'); tplEventCache = r && r.event ? r.event : null; drawTplEventSub(); } catch (e) { /* giữ dòng cũ */ } });   // mở dự án xong: dòng phụ "Thông tin lễ cưới" đọc lại
$('ledAutoK').onclick = async () => { const v = await ledCall('setLedAutoK', [!ledAutoK]); if (typeof v === 'boolean') ledAutoK = v; drawLedOpts(); };
for (const b of $('ledOpts').querySelectorAll('[data-qfx],[data-qsec],[data-ftbsec]')) {
  b.onclick = async () => {
    const v = await ledCall('setLedQuick', [b.dataset.qfx ? { fx: b.dataset.qfx } : b.dataset.ftbsec ? { ftb: Number(b.dataset.ftbsec) } : { sec: Number(b.dataset.qsec) }]);
    if (v && typeof v === 'object') ledQuick = { fx: v.fx, sec: v.sec, ftb: v.ftb }; drawLedOpts();
  };
}
$('ledToggle').onclick = () => { closeLedMenu(); setLedOpen(!ledOpen, true); };
$('ledPick').onclick = async () => { try { await bridge.call('ledPickClip'); } catch (e) { toast('Không mở được clip này'); } };
const ledCall = (m, a) => bridge.call(m, a || []).catch(() => null);
// MENU LED (GĐ17.7): 5 mục — Mở Map LED · Test pattern ▸ · Blackout · Màn chờ · Tắt LED. Chỉ gọi lệnh có sẵn (ledMapOpen, getLedTest, setScreen, setLedTestCab, getSettings, setSetting);
// Blackout và Màn chờ bấm đúng nút TẮT MÀN HÌNH / MÀN HÌNH CHỜ ở cột trái (một chỗ xử lý, R5). Không đụng nhạc, hàng đợi, mixer (R11).
let ledTest = { patterns: [], pattern: '', cab: { w: 128, h: 128 }, cabMin: 16, cabMax: 1024 }, ledSysOff = false, ledSysBuilt = '';
function ledSysBuild() {
  const key = ledTest.patterns.map(p => p.id).join(',') + '|' + ledTest.cabMin + '|' + ledTest.cabMax;
  if (!ledTest.patterns.length || key === ledSysBuilt) return;
  ledSysBuilt = key;
  const box = $('ledSysTestBox'); box.textContent = '';
  for (const p of ledTest.patterns) {
    const b = document.createElement('button'); b.className = 'mitem nav'; b.setAttribute('role', 'menuitemradio'); b.setAttribute('aria-checked', 'false'); b.dataset.tp = p.id; b.title = 'Hiện mẫu "' + p.name + '" trên màn LED';
    const t = document.createElement('b'); t.textContent = p.name; b.appendChild(t);
    b.onclick = async () => {
      const m = await ledCall('setScreen', ['TEST', p.id]);
      if (m == null) { toast('Không bật được mẫu test'); return; }
      ledTest.pattern = p.id; drawScreen(m);
    };
    box.appendChild(b);
  }
  const row = document.createElement('div'); row.className = 'syscab';
  const lab = document.createElement('label'); lab.className = 'stcut'; lab.title = 'Cỡ một tấm LED (cabinet) cho mẫu Lưới cabinet, điểm ảnh (' + ledTest.cabMin + '–' + ledTest.cabMax + ')';
  const mk = (cls, name) => { const i = document.createElement('input'); i.className = 'nav'; i.type = 'number'; i.min = String(ledTest.cabMin); i.max = String(ledTest.cabMax); i.step = '1'; i.dataset[cls] = '1'; i.setAttribute('aria-label', name); return i; };
  const iw = mk('cabw', 'Cabinet rộng (điểm ảnh)'), ih = mk('cabh', 'Cabinet cao (điểm ảnh)');
  const sp = s => { const e = document.createElement('span'); e.textContent = s; return e; };
  lab.append(sp('Cabinet'), iw, sp('×'), ih, sp('px')); row.appendChild(lab); box.appendChild(row);
  const apply = async src => {
    const num = i => (i.value.trim() === '' ? undefined : Number(String(i.value).replace(',', '.')));
    const v = await ledCall('setLedTestCab', [{ w: num(iw), h: num(ih) }]);
    if (v && typeof v === 'object') ledTest.cab = { w: v.w, h: v.h };
    drawLedSys();
    // hiện lại số đã ép khoảng (gõ 5 -> 16): ô vừa sửa luôn được ghi lại; ô còn lại chỉ khi người dùng chưa đặt con trỏ vào (không ghi đè chữ đang gõ)
    for (const [i, k] of [[iw, 'w'], [ih, 'h']]) if (i === src || document.activeElement !== i) i.value = String(ledTest.cab[k]);
  };
  iw.onchange = () => apply(iw); ih.onchange = () => apply(ih);
  const stop = document.createElement('button'); stop.className = 'mitem nav sysstop'; stop.setAttribute('role', 'menuitem'); stop.dataset.tpStop = '1'; stop.title = 'Tắt mẫu test, màn LED hiện lại hình đang phát';
  const sb = document.createElement('b'); sb.textContent = 'Dừng test'; stop.appendChild(sb);
  stop.onclick = async () => {
    if (screenMode !== 'TEST') return;
    const m = await ledCall('setScreen', ['LIVE']); if (m == null) return;
    drawScreen(m); closeLedMenu(); $('ledSys').focus({ preventScroll: true }); toast('Đã dừng test: màn LED hiện lại hình đang phát');
  };
  box.appendChild(stop);
}
function drawLedSys() {
  ledSysBuild();
  const sm = typeof screenMode === 'string' ? screenMode : 'LIVE', on = sm === 'TEST';
  const box = $('ledSysTestBox'), cur = ledTest.patterns.find(p => p.id === ledTest.pattern);
  for (const b of box.querySelectorAll('[data-tp]')) b.setAttribute('aria-checked', String(on && b.dataset.tp === ledTest.pattern));
  const stop = box.querySelector('[data-tp-stop]'); if (stop) stop.disabled = !on;
  const iw = box.querySelector('[data-cabw]'), ih = box.querySelector('[data-cabh]');
  if (iw && document.activeElement !== iw) iw.value = String(ledTest.cab.w);
  if (ih && document.activeElement !== ih) ih.value = String(ledTest.cab.h);
  $('ledSysTest').classList.toggle('on', on);
  $('ledSysTestSub').textContent = on && cur ? 'Đang hiện: ' + cur.name : 'Kiểm tra điểm ảnh, cabinet và màu của màn LED.';
  $('ledSysBlack').classList.toggle('on', sm === 'BLACK');
  $('ledSysStandby').classList.toggle('on', sm === 'STANDBY');
  $('ledSysOff').classList.toggle('on', ledSysOff);
  $('ledSysOffSub').textContent = ledSysOff ? 'Đang tắt. Bấm MỞ TV/LED để bật lại.' : 'Đóng cửa sổ LED. Bấm MỞ TV/LED để bật lại.';
}
async function ledSysRefresh() {
  const t = await ledCall('getLedTest'); if (t && typeof t === 'object' && Array.isArray(t.patterns)) ledTest = { ...ledTest, ...t };
  const s = await ledCall('getSettings'); if (s && typeof s === 'object') ledSysOff = s.tvOutput === 'OFF';
  drawLedSys();
}
// menu bật lên phía trên nút: chiều cao tối đa = chỗ còn trống phía trên (cửa sổ thấp thì menu cuộn bên trong, không bị cắt mất mục)
function ledOptsFit() { const m = $('ledOpts'); if (m.hidden) return; if (m.closest('body.console #transCol')) { m.style.maxHeight = ''; return; }   /* S11.7y: Console để console.css giới hạn */ m.style.maxHeight = Math.max(160, Math.floor($('ledGear').getBoundingClientRect().top - 20)) + 'px'; }   // 21L.4: menu ⚙ dài hơn khoảng trống phía trên thì cuộn bên trong, không tràn khỏi cửa sổ (công tắc Long View ở đầu menu)
window.addEventListener('resize', ledOptsFit);
function ledSysFit() { const m = $('ledSysMenu'); if (m.hidden) return; if (m.closest('body.console #transCol')) { m.style.maxHeight = ''; return; }   /* S11.7y: Console để console.css giới hạn */ m.style.maxHeight = Math.max(160, Math.floor($('ledSys').getBoundingClientRect().top - 20)) + 'px'; }
window.addEventListener('resize', ledSysFit);
function ledSysTestOpen(open) {
  $('ledSysTestBox').hidden = !open; $('ledSysTest').setAttribute('aria-expanded', String(open));
  $('ledSysTest').querySelector('b').textContent = open ? 'Test pattern ▾' : 'Test pattern ▸';
  ledSysFit();
}
$('ledSys').onclick = () => {
  const open = $('ledSysMenu').hidden; closeLedMenu();
  if (open) { $('ledSysMenu').hidden = false; $('ledSys').setAttribute('aria-expanded', 'true'); ledSysFit(); $('ledSysMap').focus({ preventScroll: true }); ledSysRefresh(); }
};
$('ledSysMap').onclick = () => { closeLedMenu(); bridge.call('ledMapOpen').catch(e => toast('Không mở được cửa sổ Map LED: ' + (e && e.message || e))); };   // cửa sổ riêng (R3)
const openSettings = () => { closeLedMenu(); bridge.call('settingsOpen').catch(e => toast('Không mở được cửa sổ Cài đặt: ' + (e && e.message || e))); };   // U1.1: cửa sổ riêng (R3)
$('ledSysLib').onclick = () => { closeLedMenu(); bridge.call('mlOpen').then(r => { if (r === false) toast('Thư viện chỉ mở được ở chế độ FULL hoặc SMIX.'); }).catch(e => toast('Không mở được Thư viện: ' + (e && e.message || e))); };   // U10.2b: cửa sổ riêng (R3)
$('ledSysSettings').onclick = openSettings; $('ledSettings').onclick = openSettings;
$('ledSysTest').onclick = () => {
  const open = $('ledSysTestBox').hidden; ledSysTestOpen(open);
  if (open) { ledSysRefresh(); const f = $('ledSysTestBox').querySelector('[data-tp]'); f && f.focus({ preventScroll: true }); }
};
$('ledSysBlack').onclick = () => { closeLedMenu(); $('scrOff').click(); };
$('ledSysStandby').onclick = () => { closeLedMenu(); $('scrStandby').click(); };
$('ledSysOff').onclick = async () => {
  closeLedMenu();
  if ((await ledCall('setSetting', ['tvOutput', 'OFF'])) == null) { toast('Không tắt được xuất ra màn LED'); return; }
  ledSysOff = true; drawLedSys(); toast('Đã tắt xuất ra màn LED/TV (nhạc vẫn phát). Bấm MỞ TV/LED để bật lại');
};
$('ledCut').onclick = async () => { if ((await ledCall('mixerCut', [null])) == null) toast('Không phát được clip này (file bị mất hoặc sai định dạng)'); };
$('ledFade').onclick = async () => { if ((await ledCall('mixerTake', [null])) == null) toast('Không phát được clip này (file bị mất hoặc sai định dạng)'); };
$('ledQuick').onclick = async () => { if ((await ledCall('mixerQuickPlay', [null])) == null) toast('Không phát được clip này (file bị mất hoặc sai định dạng)'); };
$('ledFtb').onclick = () => ledCall('mixerFtb', [!ledFtbOn]);
$('ledK').onclick = async () => { if (ledOn === 'CLIP') await ledCall('mixerToK'); else if ((await ledCall('mixerTake', [null])) == null) toast('Không phát được clip này (file bị mất hoặc sai định dạng)'); };
const tv2Show = on => $('ledTv2').setAttribute('aria-pressed', String(on === true));   // U15.4a
$('ledTv2').onclick = async () => { try { const r = await bridge.call('tv2Toggle'); tv2Show(r && r.open); }   /* S2.8: thiếu màn hình thì main hiện hộp chung */ catch (e) { toast('Không mở được TV 2'); } };
setInterval(async () => { if ($('ledPanel').hidden) return; try { tv2Show(await bridge.call('tv2State')); } catch (e) { /* bỏ qua */ } }, 2000);
$('ledFadeMore').onclick = () => {
  const open = $('ledMenu').hidden; closeLedMenu(); $('ledMenu').hidden = !open; $('ledFadeMore').setAttribute('aria-expanded', String(open));
  if (open) { const s = $('ledMenu').querySelector('.mitem[aria-checked=true]') || $('ledMenu').querySelector('.mitem'); if (s) s.focus({ preventScroll: true }); }
};
for (const b of $('ledMenu').querySelectorAll('.mitem')) {
  b.onclick = async () => {
    closeLedMenu();
    const next = b.dataset.fx ? { type: b.dataset.fx, ms: ledTrans.ms, ...(b.dataset.fx === 'wipe' ? { dir: b.dataset.dir || 'left' } : {}) } : { ...ledTrans, ms: Number(b.dataset.ms) };
    const t = await ledCall('mixerSetTrans', [next]); if (t) ledTrans = t; drawLed(); $('ledFadeMore').focus();
  };
}
// T-bar kéo tay: gửi tối đa ~30 lần/giây, luôn gửi nốt giá trị cuối (nhả chuột ở đâu thì main biết ở đó). Gần hai đầu (≤3 / ≥97) tự hít về 0 / 100 khi nhả.
function ledTbFlush() {
  ledTbTimer = 0; const v = ledTbWant; ledTbWant = null; if (v == null) return;
  ledTbLast = performance.now();
  ledCall('mixerTbar', [v / 100]).then(r => { if (r == null && v > 0 && ledTbWant == null) { ledTbP = 0; $('ledTbar').value = '0'; drawLed(); } });
}
function ledTbSend(v, now) {
  ledTbWant = v;
  if (now || performance.now() - ledTbLast >= 33) { clearTimeout(ledTbTimer); ledTbFlush(); }
  else if (!ledTbTimer) ledTbTimer = setTimeout(ledTbFlush, 33 - (performance.now() - ledTbLast));
}
{
  const tbEl = $('ledTbar');
  tbEl.addEventListener('pointerdown', () => { ledTbDrag = true; });
  const up = () => { if (ledTbDrag) { ledTbDrag = false; drawLed(); } }; window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  tbEl.addEventListener('input', () => { const v = Number(tbEl.value); ledTbP = v / 100; drawLed(); ledTbSend(v, v <= 0 || v >= 100); });
  tbEl.addEventListener('change', () => {
    let v = Number(tbEl.value);
    if (v >= 97) v = 100; else if (v <= 3) v = 0;
    if (v !== Number(tbEl.value)) { tbEl.value = String(v); ledTbP = v / 100; drawLed(); }
    ledTbSend(v, true);
  });
  // bàn phím: ←/→ nhích 5% · PageUp/PageDown 20% · Home = huỷ (0) · End = lên LED (100) · Escape = huỷ nếu đang kéo dở. ↑/↓ vẫn đi sang nút khác.
  tbEl.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || tbEl.disabled) return;
    let v = Number(tbEl.value);
    if (e.key === 'ArrowRight') v += 5; else if (e.key === 'ArrowLeft') v -= 5;
    else if (e.key === 'PageUp') v += 20; else if (e.key === 'PageDown') v -= 20;
    else if (e.key === 'Home') v = 0; else if (e.key === 'End') v = 100;
    else if (e.key === 'Escape' && v > 0) v = 0;
    else return;
    e.preventDefault(); e.stopPropagation();
    v = Math.max(0, Math.min(100, v)); tbEl.value = String(v); ledTbP = v / 100; drawLed(); ledTbSend(v, true);
  });
}
document.addEventListener('mousedown', e => { if ((!$('ledMenu').hidden || !$('ledOpts').hidden || !$('ledTbMenu').hidden || !$('ledSysMenu').hidden) && !e.target.closest('.ledfw, .ledgw, .ledtbs, .ledsw')) closeLedMenu(); }, true);
// bàn phím khi menu thời gian đang mở: Escape đóng · ↑/↓ chạy vòng · Home/End · ←/→ không làm focus lạc ra ngoài
document.addEventListener('keydown', e => {
  const menu = !$('ledMenu').hidden ? $('ledMenu') : !$('ledOpts').hidden ? $('ledOpts') : !$('ledTbMenu').hidden ? $('ledTbMenu') : !$('ledSysMenu').hidden ? $('ledSysMenu') : null;   // menu Kiểu/Thời gian, menu ⚙ hoặc menu chọn ô T-Bar (không bao giờ mở hai cái cùng lúc)
  if (!menu || dialogs > 0) return;
  const opener = menu === $('ledMenu') ? $('ledFadeMore') : menu === $('ledTbMenu') ? $('ledTbSlot') : menu === $('ledSysMenu') ? $('ledSys') : $('ledGear');
  if (menu === $('ledSysMenu') && e.target && e.target.tagName === 'INPUT' && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;   // ô nhập cỡ cabinet: để con trỏ chữ tự di chuyển
  const items = [...menu.querySelectorAll('.mitem:not(:disabled)')].filter(b => !b.closest('[hidden]')), i = items.indexOf(document.activeElement);   // bỏ nút đang khoá (vd ✕ của Stinger chưa có file) để mũi tên không kẹt
  const go = k => { e.preventDefault(); e.stopPropagation(); items[(k + items.length) % items.length].focus({ preventScroll: true }); };
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeLedMenu(); opener.focus(); }
  else if (e.key === 'ArrowDown') go(i + 1);
  else if (e.key === 'ArrowUp') go(i < 0 ? items.length - 1 : i - 1);
  else if (e.key === 'Home') go(0);
  else if (e.key === 'End') go(items.length - 1);
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); }
}, true);
// 20.6: đọc lại các tuỳ chọn trong ⚙ Bàn LED (lúc mở cửa sổ và sau khi Về mặc định). Không đụng ngăn kéo, cảnh đang chiếu hay nhạc.
async function ledOptsLoad() {
  try { const v = await bridge.call('getLedAutoK'); if (typeof v === 'boolean') { ledAutoK = v; drawLedOpts(); } } catch (e) { /* giữ mặc định: bật */ }
  try { const v = await bridge.call('getLongViewWarn'); if (typeof v === 'boolean') { lvWarn = v; drawLedOpts(); if (!$('lvPop').hidden) renderLongView(); } } catch (e) { /* giữ mặc định: bật */ }
  projStateRefresh();   // U2.2
  try { stNew(await bridge.call('getLedStingers')); } catch (e) { /* giữ mặc định: chưa chọn file */ }
  try { tbsNew(await bridge.call('getTbarSlots')); } catch (e) { /* giữ mặc định: ô 1 Fade */ }
  try { const q = await bridge.call('getLedQuick'); if (q && typeof q === 'object') { ledQuick = { fx: q.fx, sec: q.sec, ftb: q.ftb }; drawLedOpts(); } } catch (e) { /* giữ mặc định: theo T-Bar, 1 giây */ }
}
// mở cửa sổ: lấy cảnh đang chiếu + clip đang soi trước + ngăn kéo mở hay đóng lần trước
(async () => {
  try { onMixerCmd(await bridge.call('mixerSync')); } catch (e) { /* chưa có: giữ mặc định */ }
  try {
    const saved = (await bridge.call('getLedDrawer')) === true;
    // S3.1b: khung Console (console.js) có thể đã mở Bàn LED trước khi câu trả lời về — đừng đóng lại
    const c = document.body.classList, consoleOpen = ledOpen && innerWidth >= 1280 && (c.contains('m-full') || c.contains('m-kmix'));
    setLedOpen(saved || consoleOpen, false);
  } catch (e) { /* giữ đóng */ }
  ledOptsLoad();
})();

// ------------------------------------------------------------------ Lưới clip 12 ô + tab (GĐ14.3): nằm trong ngăn Bàn LED (hiện khi ngăn mở)
// Dữ liệu thật ở main (main/clips.js); đây chỉ vẽ lại theo kênh `clips-list` và gửi lệnh. Chưa đưa clip lên sóng (GO / menu ⋯ ở 14.5). KHÔNG đụng nhạc (R11).
let clipsData = { tabs: [], max: { tabs: 8, slots: 12 } }, clipTabId = '', clipDelArmed = false, clipDelT = 0, clipDragFrom = -1;
let clipThumbUrl = {}, clipThumbQ = [], clipThumbBusy = false, clipMenuId = '';   // clipMenuId: clip đang mở menu ⋯ ('' = đóng)
const clipThumbTried = new Set();   // clip đã thử vẽ ảnh (hỏng thì không thử lại liên tục; clip bị mất file được thử lại khi file quay về)
const CLIP_ICON = { local: '🎞', image: '🖼', fx: '✨', tpl: '💍', cam: '📷' };
// U10.5c-2: «Mất camera» trên ô lưới. Main không biết camera còn cắm hay không (chỉ cửa sổ vẽ biết khi mở thiết bị), nên cờ này nằm ở giao diện:
// (a) cửa sổ vẽ trong app (khung Program/Preview) báo qua onCam khi clip camera chạy/mất; (b) enumerateDevices báo thiết bị không còn trong danh sách (chỉ khi Windows đã cho phép, tức deviceId không rỗng).
// Ô «Mất camera» VẪN bấm GO được (khác «Bị mất»): cửa sổ vẽ tự thử lại mỗi 3 giây nên cắm lại là chạy.
const camLost = new Set();
function camClips() { const out = []; (clipsData.tabs || []).forEach(t => t.slots.forEach(c => { if (c && c.type === 'cam') out.push(c); })); return out; }
function camSeen(clip, lost) {
  const id = clip && typeof clip.id === 'string' ? window.ytpCamGrid.gridIdOf(clip.id, camClips()) : ''; if (!id) return;
  if (lost === true ? camLost.has(id) : !camLost.has(id)) return;
  if (lost === true) camLost.add(id); else camLost.delete(id);
  drawClips();
}
let camScanSeq = 0;
async function camScan() {   // dò thiết bị: chạy lúc mở app, khi lưới đổi và khi cắm/rút camera
  const my = ++camScanSeq, md = navigator.mediaDevices; if (!md || !md.enumerateDevices || !camClips().length) return;
  let devs = null; try { devs = await md.enumerateDevices(); } catch (e) { devs = null; }
  if (my !== camScanSeq) return;
  const lost = window.ytpCamGrid.lostByDevices(camClips(), devs); if (!lost) return;
  let changed = false;
  for (const c of camClips()) { const was = camLost.has(c.id), now = lost.has(c.id); if (was !== now) { changed = true; if (now) camLost.add(c.id); else camLost.delete(c.id); } }
  if (changed) drawClips();
}
if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener('devicechange', () => { camScan(); });
const CLIP_COLORS = ['#e53935', '#1e88e5', '#43a047', '#fb8c00', '#8e24aa', '#00acc1', '#fdd835', '#6d4c41'];
const clipTab = () => clipsData.tabs.find(t => t.id === clipTabId) || clipsData.tabs[0] || null;
const clipCall = (m, a) => bridge.call(m, a || []).catch(() => null);
function closeClipTabMenu() {
  const m = $('clipTabMenu'); if (!m) return;
  m.hidden = true; $('clipTabMore').setAttribute('aria-expanded', 'false'); clipDelArmed = false; clearTimeout(clipDelT); drawClipTabMenu();
}
function clipsNew(d) {
  if (!d || !Array.isArray(d.tabs)) return;
  clipsData = d;
  { const ids = new Set(camClips().map(c => c.id)); [...camLost].forEach(i => { if (!ids.has(i)) camLost.delete(i); }); setTimeout(camScan, 0); }   // U10.5c-2
  if (!clipsData.tabs.some(t => t.id === clipTabId)) clipTabId = clipsData.tabs[0] ? clipsData.tabs[0].id : '';
  drawClips(); outStateDraw();   // UX.3: tên clip «TIẾP» có thể đổi
  if (arDlg) arDlg.setClips();   // 21A.3: hộp Tự chạy đang mở thì vẽ lại ô chọn clip + tên các mục
}
function drawClips() {
  const t = clipTab(), tabsEl = $('clipTabs'), act = document.activeElement;
  const keepCell = act && act.closest ? act.closest('#clipGrid .ledcell') : null;
  const keep = keepCell ? keepCell.dataset.slot + '|' + (act.dataset.role || '') : null;   // nhớ ô và nút con (mặt ô / GO / ⋯) để vẽ lại không làm mất focus
  tabsEl.textContent = '';
  for (const tb of clipsData.tabs) {
    const b = document.createElement('button');
    b.className = 'cliptab nav'; b.setAttribute('role', 'tab'); b.dataset.tab = tb.id; b.setAttribute('aria-selected', String(t && tb.id === t.id));
    b.style.setProperty('--tc', tb.color); b.title = tb.name + ' · ' + tb.count + '/' + clipsData.max.slots + ' clip' + (tb.missingCount ? ' · ' + tb.missingCount + ' bị mất' : '');
    const dot = document.createElement('span'); dot.className = 'dot'; const nm = document.createElement('span'); nm.className = 'tn'; nm.textContent = tb.name;
    const num = document.createElement('span'); num.className = 'tnum'; num.textContent = String(tb.count);   // S4.2: số clip cạnh tên (chỉ hiện ở Console)
    b.append(dot, nm, num);
    b.onclick = () => { clipTabId = tb.id; closeClipTabMenu(); drawClips(); };
    b.oncontextmenu = e => { e.preventDefault(); b.onclick(); $('clipTabMore').click(); };   // S4.2: chuột phải = menu tab
    tabsEl.appendChild(b);
  }
  $('clipTabAdd').hidden = clipsData.tabs.length >= clipsData.max.tabs;
  const g = $('clipGrid'); g.textContent = '';
  if (t) t.slots.forEach((c, i) => {
    const b = document.createElement(c ? 'div' : 'button');   // ô trống là một nút "+"; ô có clip là khung chứa nút (tránh nút lồng nút)
    b.dataset.slot = String(i); b.style.setProperty('--tc', t.color);
    if (!c) {
      b.className = 'ledcell empty nav'; b.textContent = '+'; b.title = 'Ô trống: bấm để chọn video / hình, hoặc kéo file từ Explorer thả vào đây'; b.setAttribute('aria-label', 'Ô ' + (i + 1) + ' trống, thêm clip');
      b.onclick = () => (document.body.classList.contains('console') ? slotMenu(b, t.id, i) : clipPickInto(t.id, i));   // S4.3
    } else {
      b.className = 'ledcell full' + (c.missing ? ' miss' : ''); b.draggable = true;   // ô có clip là một khung chứa 3 nút: mặt ô (soi trước) · GO · ⋯ (tránh nút lồng nút)
      const face = document.createElement('button'); face.className = 'cface nav'; face.dataset.role = 'face';
      const ic = document.createElement('span'); ic.className = 'ci'; ic.textContent = CLIP_ICON[c.type] || '🎞';
      const cn = document.createElement('span'); cn.className = 'cn'; cn.textContent = c.name; face.append(ic, cn);
      if (clipThumbUrl[c.id] && !c.missing) { b.classList.add('th'); b.style.backgroundImage = 'linear-gradient(90deg,#000c,#0003),url("' + clipThumbUrl[c.id] + '")'; }
      if (c.type === 'color' && !c.missing && /^#[0-9a-f]{6}$/i.test(c.hex || '')) { b.classList.add('colorcell', 'th'); b.style.backgroundImage = 'none'; b.style.backgroundColor = c.hex; }   // U10.6b: ô màu đơn sắc tô đúng màu
      if (c.type === 'fx' && !c.missing) { const fc = c.params && /^#[0-9a-fA-F]{6}$/.test(c.params.color) ? c.params.color : '#18a0ff'; b.classList.add('fx', 'th'); b.style.backgroundImage = 'linear-gradient(90deg,#000c,#0003),linear-gradient(135deg,' + fc + ',#10101a)'; }   // 19.4: nền động không có ảnh thu nhỏ, tô theo màu chủ đạo
      if (c.missing) { const m = document.createElement('span'); m.className = 'cm'; m.textContent = 'Bị mất'; b.appendChild(m); }
      else if (c.type === 'cam' && camLost.has(c.id)) { b.classList.add('camlost'); const m = document.createElement('span'); m.className = 'cm'; m.textContent = window.ytpCamGrid.LOST_TEXT; b.appendChild(m); }   // U10.5c-2
      b.title = c.name + (c.file ? '\n' + c.file : '') + (c.type === 'tpl' ? '\nMẫu Template cưới (chữ điền theo Thông tin lễ lúc bấm GO)' : '') + (c.type === 'fx' ? '\nNền động LED FX (vẽ bằng code, không cần file)' : '') + (c.missing ? (c.type === 'tpl' ? '\nMẫu đã bị xoá: bấm ⋯ → Đổi mẫu' : c.type === 'fx' ? '\nHiệu ứng này không còn trong app: bấm ⋯ → Đổi hiệu ứng' : '\nFile bị mất hoặc đã đổi chỗ') : '');
      if (c.type === 'cam') { b.title = c.name + (c.label && c.label !== c.name ? '\n' + c.label : '') + '\nCamera (hình trực tiếp, không tiếng)' + (camLost.has(c.id) ? '\n' + window.ytpCamGrid.LOST_HINT : ''); }   // U10.5c-2
      face.setAttribute('aria-label', 'Ô ' + (i + 1) + ': ' + c.name + (c.type === 'cam' && camLost.has(c.id) ? ', mất camera' : '') + (c.missing ? (c.type === 'tpl' ? ', mẫu đã bị xoá' : c.type === 'fx' ? ', hiệu ứng không còn' : ', file bị mất') : '') + ' — soi trước');
      face.title = 'Soi trước: đưa clip này vào khung Preview (chưa lên LED)'; face.onclick = () => clipGo(c, window.ytpClipSrcCore.clickHow(c));   // U8.2: «Bấm chuột vào ô thì» (mặc định = soi trước, như cũ)
      if (c.onClick === 'live') face.title = 'Bấm: đưa clip này lên LED ngay (Quick Play) — đổi ở ⚙ Cài đặt nguồn'; else if (c.onClick === 'cut') face.title = 'Bấm: Cut clip này lên LED ngay — đổi ở ⚙ Cài đặt nguồn';
      const go = document.createElement('button'); go.className = 'cgo nav'; go.dataset.role = 'go'; go.textContent = 'GO'; go.setAttribute('aria-label', 'Đưa ' + c.name + ' lên LED');
      go.title = 'GO: đưa clip này lên LED bằng hiệu ứng đang chọn ở nút FADE'; go.onclick = () => clipGo(c, 'take');
      const more = document.createElement('button'); more.className = 'cmore nav'; more.dataset.role = 'more'; more.textContent = '⋯'; more.setAttribute('aria-haspopup', 'menu'); more.setAttribute('aria-expanded', String(clipMenuId === c.id));
      more.setAttribute('aria-label', 'Tuỳ chọn clip ' + c.name); more.title = c.type === 'tpl' ? 'Cut, đổi mẫu, đổi tên, xoá' : c.type === 'fx' ? 'Cut, đổi hiệu ứng, đổi tên, xoá' : 'Cut, lặp, tiếng, đổi tên, xoá'; more.onclick = () => openClipMenu(t, i, more);
      const kk = CLIP_KEYS[i]; face.setAttribute('aria-keyshortcuts', 'Alt+' + kk); face.title += ' · phím Alt+' + kk;
      const kb = document.createElement('span'); kb.className = 'ck'; kb.textContent = kk; kb.setAttribute('aria-hidden', 'true'); b.appendChild(kb);
      const src = document.createElement('button'); src.className = 'csrc nav'; src.dataset.role = 'src'; src.textContent = '⚙'; src.setAttribute('aria-label', 'Cài đặt nguồn của clip ' + c.name);   // U8.2
      src.title = 'Cài đặt nguồn: tên, nhóm màu, bấm ô thì làm gì, khung hình, âm lượng riêng…'; src.onclick = () => clipSrcOpen(c.id);
      const tgc = window.ytpClipSrcCore.tagColor(c.tag); if (tgc) { const tg = document.createElement('span'); tg.className = 'ctg'; tg.style.background = tgc; tg.setAttribute('aria-hidden', 'true'); b.appendChild(tg); }
      b.append(face, go, src, more);
      clipCardExtras(b, c, t, i);   // S4.4
      b.addEventListener('dragstart', e => { clipDragFrom = i; b.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/x-clip-slot', String(i)); } catch (x) { /* bỏ qua */ } });
      b.addEventListener('dragend', () => { clipDragFrom = -1; b.classList.remove('dragging'); });
    }
    b.addEventListener('dragover', e => { if (clipDragFrom >= 0 || hasFiles(e) || hasLibItems(e)) { e.preventDefault(); if (hasLibItems(e)) e.dataTransfer.dropEffect = 'copy'; b.classList.add('drop'); } });
    b.addEventListener('dragleave', () => b.classList.remove('drop'));
    b.addEventListener('drop', e => { b.classList.remove('drop'); if (hasLibItems(e)) { e.preventDefault(); e.stopPropagation(); clipDropLib(t.id, i, e.dataTransfer.getData('text/x-medialib')); return; } if (clipDragFrom >= 0 && !hasFiles(e)) { e.preventDefault(); e.stopPropagation(); const from = clipDragFrom; clipDragFrom = -1; if (from !== i) clipCall('clipMove', [t.id, from, t.id, i]); } });
    g.appendChild(b);
  });
  if (keep !== null) { const [ks, kr0] = keep.split('|'), kc = g.querySelector('[data-slot="' + ks + '"]'), kr = kr0 || (kc && kc.classList.contains('full') ? 'face' : ''); const k = kc && (kr ? kc.querySelector('[data-role="' + kr + '"]') : kc); if (k) k.focus({ preventScroll: true }); }   // ô trống vừa có clip: focus chuyển sang mặt ô
  markClipCells();
  drawClipTabMenu();
  clipThumbWant();
}
// Phím tắt lưới clip (14.6): Alt+1…8, Alt+Q…I = ô 1…16 của tab đang mở, làm theo lựa chọn «Bấm chuột / phím tắt» của ô (S4.6). Pha capture + stopPropagation để không lọt vào phím 1–9 (hiệu ứng riêng), W (chữ chào mừng)...
// Chỉ chạy khi đang ở FULL, ngăn Bàn LED mở và không có hộp thoại; ô trống thì bỏ qua. Dùng e.code nên không phụ thuộc bộ gõ.
const CLIP_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', 'Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I'];
const CLIP_KEY_CODES = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI'];
document.addEventListener('keydown', e => {
  if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const idx = CLIP_KEY_CODES.indexOf(e.code); if (idx < 0) return;
  if (!document.body.classList.contains('m-full') || !ledOpen || dialogs > 0) return;
  e.preventDefault(); e.stopPropagation();
  if (e.repeat) return;
  const t = clipTab(), c = t && t.slots[idx];
  if (!c) { toast('Ô ' + CLIP_KEYS[idx] + ' còn trống'); return; }
  closeClipMenu(); clipGo(c, window.ytpClipSrcCore.keyHow(c));   // S4.6: theo lựa chọn của ô (mặc định = đưa lên Preview)
}, true);
// GO / soi trước / menu ⋯ (14.5): giao diện chỉ gửi clipId, main tự tra clip rồi kiểm file (không tin đường dẫn). Không đụng nhạc (R11).
async function clipGo(c, how) {
  if (c.missing && how !== 'preview' && window.__alHooks) window.__alHooks.file({ name: c.name, kind: 'clip', canSkip: false });   // UX.7b: bấm GO một ô mất file lúc đang diễn
  if (c.missing) { toast(c.type === 'tpl' ? 'Mẫu của clip này đã bị xoá: bấm ⋯ → Đổi mẫu để chọn mẫu khác' : c.type === 'fx' ? 'Hiệu ứng này không còn trong app: bấm ⋯ → Đổi hiệu ứng để chọn cái khác' : 'File của clip này bị mất hoặc đã đổi chỗ'); return; }
  if (how !== 'preview' && c.type !== 'tpl' && ledOn === 'CLIP' && ledProg && clipIsClip(c, ledProg) && !ledFtbOn) { toast('Clip này đang chiếu trên LED'); return; }
  const r = await clipCall('clipTake', [c.id, how]);
  if (!r) toast(c.type === 'tpl' ? 'Không đưa được mẫu này lên LED' : c.type === 'fx' ? 'Không đưa được nền động này lên LED' : 'Không phát được clip này (file bị mất hoặc sai định dạng)');
}
// tô ô đang chiếu trên LED (đỏ) và ô đang soi trước (xanh) mà không vẽ lại lưới
/** Clip đang chiếu / soi trước (theo id của mixer) có phải clip này của lưới không? Clip tpl: id mixer = 'tpl:<id mẫu>:<hash chữ>' nên so theo id mẫu (clip fx: 'fx:<id clip>:<hash>') (chữ điền lúc bấm GO nên hash đổi theo Thông tin lễ). */
function clipIsClip(c, mc) { return !!c && !!mc && typeof mc.id === 'string' && (c.type === 'tpl' ? mc.id.startsWith('tpl:' + c.tplId + ':') : c.type === 'fx' ? mc.id.startsWith('fx:' + c.id + ':') : c.type === 'color' ? mc.id.startsWith('col:' + c.id + ':') : mc.id === c.id); }   // fx: id mixer = 'fx:<id clip lưới>:<hash màu/tốc độ>' nên đổi tuỳ chọn vẫn nhận ra đúng ô
function markClipCells() {
  const t = clipTab(); if (!t) return;
  const O = window.ytpOut, none = { live: false, prev: false, next: false };
  const ctx = { liveClip: ledProg, prevClip: ledPrevClip, onAir: ledOn, nextId: outNextId, same: clipIsClip };   // UX.3: live (đỏ + LIVE) > preview (xanh + PREVIEW) > kế tiếp (vàng + TIẾP) — logic ở renderer/outstate.js
  $('clipGrid').querySelectorAll('.ledcell.full').forEach(el => {
    const c = t.slots[Number(el.dataset.slot)], m = c && O ? O.marks(c, ctx) : none;
    el.classList.toggle('live', m.live); el.classList.toggle('prev', m.prev); el.classList.toggle('next', m.next);
    el.dataset.mark = m.live ? 'live' : m.prev ? 'prev' : m.next ? 'next' : '';
    const g = el.querySelector('.cgo'); if (g) g.classList.toggle('on', m.live);
    const ps = el.querySelector('.cx-pause');   // S4.4b: chỉ bấm được khi clip đang ở Program/Preview
    if (ps) { const on = !!(m.live ? ledProg && ledProg.held : m.prev && ledPrevClip && ledPrevClip.held); ps.disabled = !m.live && !m.prev; ps.textContent = on ? 'Tiếp' : 'Dừng'; ps.setAttribute('aria-pressed', String(on)); ps.title = on ? 'Chạy tiếp clip' : 'Tạm dừng clip đang ở Preview / LED'; }
    const want = m.live ? ['t-live', 'LIVE'] : m.prev ? ['t-prev', 'PREVIEW'] : m.next ? ['t-next', 'TIẾP'] : null;
    let tg = el.querySelector('.ctag');
    if (!want) { if (tg) tg.remove(); return; }
    if (!tg) { tg = document.createElement('span'); el.appendChild(tg); }
    tg.className = 'ctag ' + want[0]; if (tg.textContent !== want[1]) tg.textContent = want[1];
  });
}
// UX.3: trạng thái đầu ra + «Đang lên LED / Tiếp theo». Chỉ NHÌN các cờ có sẵn (chip Output U2.4, screenMode, ledOn/ledProg, Tự chạy, lá kế của GO, hàng đợi); mọi tính toán ở renderer/outstate.js (thuần, có test).
let outNextId = '', outStKey = '';
function clipNameById(id) { for (const tb of clipsData.tabs) for (const c of tb.slots) if (c && c.id === id) return String(c.name || ''); return ''; }
function outStateDraw() {
  try {
    const O = window.ytpOut; if (!O) return;
    const on = !!(outInfo && outInfo.chip && outInfo.chip.on === true);
    const st = O.outputState({ active: on, mode: outInfo ? outInfo.mode : 'AUTO', screen: screenMode, onAir: ledOn, ftb: ledFtbOn, liveName: ledProg && typeof ledProg.name === 'string' ? ledProg.name : '', target: outInfo ? outInfo.target : null });
    const dk = typeof window.__goNextInfo === 'function' ? window.__goNextInfo() : null;
    const nx = O.next({ autorun: arView, deck: dk, queue: snap && Array.isArray(snap.queue) ? snap.queue : [], clipName: clipNameById });
    const key = JSON.stringify([st.key, st.text, st.now, st.tip, nx.text, nx.clipId]); if (key === outStKey) return; outStKey = key;
    const tone = { idle: 'st-none', green: 'st-out', red: 'st-red', amber: 'st-amber', blue: 'st-blue' }[st.tone] || 'st-none';
    const b = $('stBadge'); b.textContent = st.text; b.className = 'stbadge ' + tone; b.title = st.tip; b.dataset.state = st.key;
    const o = $('outState'); o.hidden = !st.extra; o.textContent = st.extra ? st.text : ''; o.className = 'ostate ' + tone; o.title = st.tip; o.dataset.state = st.key;   // chip U2.4 vẫn là «Chưa xuất / 1920×1080»; nhãn này chỉ thêm MÀN CHỜ / BLACKOUT / KARAOKE…
    $('stNow').textContent = st.now; $('stNow').title = st.now; $('stNext').textContent = nx.text; $('stNext').title = nx.text;
    if (nx.clipId !== outNextId) { outNextId = nx.clipId; markClipCells(); }
  } catch (e) { /* chưa khởi tạo xong (let ở dưới): lần gọi sau sẽ vẽ */ }
}
// U8.2: hộp «⚙ Cài đặt nguồn». Logic ở renderer/clipsrc-core.js (thuần) + clipsrc.js (hộp); đây chỉ NỐI: tìm clip trong lưới, lưu qua clipUpdate (tự lưu từng thay đổi), đếm hộp đang mở.
const clipFindById = id => { for (const tb of clipsData.tabs) { const i = tb.slots.findIndex(c => c && c.id === id); if (i >= 0) return { tab: tb, i, c: tb.slots[i] }; } return null; };
const clipSrc = window.ytpClipSrc.create({
  doc: document, root: $('modal'),
  find: clipFindById,
  update: (id, patch) => { const x = clipFindById(id); return x ? clipCall('clipUpdate', [x.tab.id, x.i, patch]) : Promise.resolve(null); },
  toast: m => toast(m),
  list: () => clipsData.tabs.flatMap(tb => tb.slots.map((c, i) => (c ? { id: c.id, name: c.name || '', type: c.type, missing: !!c.missing, tab: tb.name || '', slot: i, companions: c.companions } : null)).filter(Boolean)),   // U10.4c: mọi clip trong lưới để chọn clip kèm
  duration: id => clipDurationOf(id),   // U10.3c: đo độ dài video cho tab «Cắt đầu–cuối» (thẻ video ẩn, chỉ đọc metadata; 0 = không đọc được)
  onOpen: () => { dialogs++; },
  onClose: () => { dialogs = Math.max(0, dialogs - 1); lastControlAt = Date.now(); },
  onChange: (id, keys) => {   // đổi thứ ảnh hưởng hình/tiếng mà clip ĐANG ở Preview thì đưa lại lên Preview để thấy ngay (Program đang lên sóng KHÔNG bị đổi giữa chừng; U8.6 lo phần này)
    if (!keys.some(k => k === 'fit' || k === 'vol' || k === 'loop' || k === 'audio' || k === 'color' || k === 'xf' || k === 'key' || k === 'trim')) return;
    const x = clipFindById(id); if (x && x.c && !x.c.missing && ledPrevClip && clipIsClip(x.c, ledPrevClip)) clipCall('clipTake', [id, 'preview']);
  }
});
function clipDurationOf(id) {
  return new Promise(resolve => {
    let el = null, tm = 0;
    const done = v => { clearTimeout(tm); if (el) { try { el.onloadedmetadata = el.onerror = null; el.removeAttribute('src'); el.load(); } catch (x) { /* bỏ qua */ } el = null; } resolve(Number.isFinite(v) && v > 0 ? v : 0); };
    clipCall('clipMedia', [id]).then(m => {
      if (!m || !m.url || m.kind === 'image') { done(0); return; }
      el = document.createElement('video'); el.muted = true; el.preload = 'metadata'; el.onerror = () => done(0); el.onloadedmetadata = () => done(el.duration);
      tm = setTimeout(() => done(0), 8000); el.src = m.url;
    }).catch(() => done(0));
  });
}
function clipSrcOpen(id) {
  closeClipMenu();
  if (!clipSrc.open(id) || !document.body.classList.contains('console')) return;
  const x = clipFindById(id); if (x && x.c && !x.c.missing && !(ledPrevClip && clipIsClip(x.c, ledPrevClip))) clipGo(x.c, 'preview');   // S5.1: mở hộp thì ô đó tự lên Preview (đang ở Preview rồi thì không nạp lại)
}
window.__clipSrc = clipSrc;   // cho test giao diện
function closeClipMenu() {
  const m = $('clipMenu'); if (!m || m.hidden) { clipMenuId = ''; return; }
  if (typeof fxSpeedFlush === 'function') fxSpeedFlush();   // 19.5: tốc độ đang chờ gửi thì gửi nốt trước khi đóng
  m.hidden = true; $('clipMRow').hidden = true; $('clipMFxRow').hidden = true; $('clipMFxOpt').setAttribute('aria-expanded', 'false'); clipMenuId = '';
  $('clipGrid').querySelectorAll('.cmore[aria-expanded=true]').forEach(b => b.setAttribute('aria-expanded', 'false'));
}
function drawClipMenu(c) {
  const tp = c.type === 'tpl', fxc = c.type === 'fx', cm = c.type === 'cam', col = c.type === 'color';
  $('clipMLoop').hidden = tp || fxc || cm || col; $('clipMAudio').hidden = tp || fxc || cm || col;   // U10.6b: màu đơn sắc cũng không có lặp/tiếng
 $('clipMTpl').hidden = !tp; $('clipMFx').hidden = !fxc; $('clipMCam').hidden = !cm;   // U10.5c-2: camera không có lặp/tiếng; có «Đổi camera…»   // mẫu Template / nền động không có lặp/tiếng; thay bằng "Đổi mẫu…" / "Đổi hiệu ứng…"
  $('clipMLoop').setAttribute('aria-checked', String(!!c.loop)); $('clipMAudio').setAttribute('aria-checked', String(!!c.audio));
  $('clipMCut').disabled = !!c.missing;   // 19.4: nền động cũng Cut được (trước đó chưa phát được)
  $('clipMFxOpt').hidden = !fxc || !!c.missing; if (!fxc || c.missing) { $('clipMFxRow').hidden = true; $('clipMFxOpt').setAttribute('aria-expanded', 'false'); }   // 19.5: ⚙ Tuỳ chọn nền (màu · tốc độ · theo nhịp) chỉ có ở nền động còn dùng được
  if (fxc) {
    const p = c.params || {};
    $('clipMFxColor').value = /^#[0-9a-f]{6}$/i.test(p.color || '') ? p.color : '#18a0ff';
    $('clipMFxSpeed').value = String(typeof p.speed === 'number' ? p.speed : 1); $('clipMFxSpeedV').textContent = fxSpeedText(p.speed);
    $('clipMFxBeat').setAttribute('aria-checked', String(p.beat === true));
  }
}
const fxSpeedText = v => (Math.round((typeof v === 'number' && isFinite(v) ? v : 1) * 10) / 10).toString().replace('.', ',') + '×';
function openClipMenu(t, i, btn) {
  const c = t.slots[i]; if (!c) return;
  if (clipMenuId === c.id) { closeClipMenu(); return; }
  closeLedMenu(); closeClipMenu();
  clipMenuId = c.id; btn.setAttribute('aria-expanded', 'true');
  const m = $('clipMenu'); m.dataset.tab = t.id; m.dataset.slot = String(i); m.hidden = false; $('clipMRow').hidden = true; $('clipMFxRow').hidden = true; $('clipMFxOpt').setAttribute('aria-expanded', 'false'); drawClipMenu(c);
  // đặt menu ngay dưới nút ⋯, không tràn khỏi khung lưới
  const box = $('clipBox').getBoundingClientRect(), r = btn.getBoundingClientRect(), mw = m.offsetWidth, mh = m.offsetHeight;
  let left = r.right - box.left - mw; left = Math.max(4, Math.min(left, box.width - mw - 4));
  let vt = r.bottom + 6;   // toạ độ trên màn hình: ưu tiên dưới nút ⋯, không đủ chỗ thì lật lên trên, vẫn không đủ thì dán sát đáy màn hình (lấn lên trên khung lưới)
  if (vt + mh > innerHeight - 4) vt = r.top - 6 - mh >= 4 ? r.top - 6 - mh : Math.max(4, innerHeight - 4 - mh);
  const top = vt - box.top;
  m.style.left = left + 'px'; m.style.top = top + 'px';
  const first = $('clipMCut').disabled ? [...m.querySelectorAll('.mitem:not(:disabled)')].find(el => !el.hidden) : $('clipMCut'); if (first) first.focus({ preventScroll: true });
}
const clipMenuClip = () => { const t = clipsData.tabs.find(x => x.id === $('clipMenu').dataset.tab); return t ? { tab: t, i: Number($('clipMenu').dataset.slot), c: t.slots[Number($('clipMenu').dataset.slot)] } : null; };
$('clipMCut').onclick = () => { const x = clipMenuClip(); closeClipMenu(); if (x && x.c) { clipGo(x.c, 'cut'); } };
$('clipMLoop').onclick = async () => { const x = clipMenuClip(); if (!x || !x.c) return; const r = await clipCall('clipUpdate', [x.tab.id, x.i, { loop: !x.c.loop }]); if (r && r.clip) { const y = clipMenuClip(); if (y && y.c) drawClipMenu(y.c); } };
$('clipMAudio').onclick = async () => { const x = clipMenuClip(); if (!x || !x.c) return; const r = await clipCall('clipUpdate', [x.tab.id, x.i, { audio: !x.c.audio }]); if (r && r.clip) { const y = clipMenuClip(); if (y && y.c) drawClipMenu(y.c); } };
$('clipMTpl').onclick = () => { const x = clipMenuClip(); closeClipMenu(); if (x && x.c) tplPickInto(x.tab.id, x.i, true); };
$('clipMFx').onclick = () => { const x = clipMenuClip(); closeClipMenu(); if (x && x.c) fxPickInto(x.tab.id, x.i, true); };
$('clipMCam').onclick = () => { const x = clipMenuClip(); closeClipMenu(); if (x && x.c && x.c.type === 'cam') camPickInto(x.tab.id, x.i); };
// «Đổi camera…» (U10.5c-2): liệt kê camera bằng enumerateDevices (xin quyền một lần để có tên) -> clipUpdate {deviceId,label} TẠI CHỖ (giữ id, tên, cài đặt nguồn). Camera đang dùng được đánh dấu ✓.
async function camPickInto(tabId, index) {
  const t = clipsData.tabs.find(x => x.id === tabId), cur = t && t.slots[index]; if (!cur || cur.type !== 'cam') return;
  const md = navigator.mediaDevices; let devs = [];
  if (md && md.enumerateDevices) {
    try { const st = await md.getUserMedia({ video: true }); st.getTracks().forEach(k => k.stop()); } catch (e) { /* chưa cấp quyền/không có camera: vẫn liệt kê */ }
    try { devs = (await md.enumerateDevices()).filter(d => d.kind === 'videoinput' && d.deviceId); } catch (e) { devs = []; }
  }
  if (!devs.length) { toast('Không thấy camera nào: cắm camera vào rồi bấm ⋯ → Đổi camera… lại'); return; }
  const list = devs.slice(0, 8).map((d, i) => { const label = window.ytpCamGrid.deviceLabel(d, i), now = d.deviceId === cur.deviceId; return { label: (now ? '✓ ' : '') + '📷 ' + label, run: () => camPlace(tabId, index, { deviceId: d.deviceId, label }, now) }; });
  modal({ title: 'Đổi sang camera nào?', lines: [{ text: 'Clip giữ nguyên tên và cài đặt nguồn; chỉ đổi thiết bị. Có tác dụng ở lần bấm GO kế tiếp.', style: 'font-size:1rem' }], list, buttons: [{ label: 'Đóng' }] });
}
async function camPlace(tabId, index, dev, same) {
  if (same) { toast('Ô ' + (index + 1) + ' đang dùng camera này rồi'); return; }
  const r = await clipCall('clipUpdate', [tabId, index, { deviceId: dev.deviceId, label: dev.label }]);
  if (r && r.clip) { camLost.delete(r.clip.id); drawClips(); setTimeout(camScan, 0); toast('Đã đổi ô ' + (index + 1) + ' sang camera «' + dev.label + '»'); } else toast('Không đổi được camera của ô này');
}
// 19.5: ⚙ Tuỳ chọn nền động — màu chủ đạo · tốc độ · theo nhịp. Lưu TẠI CHỖ (clipUpdate + params, giữ id/tên clip); thiếu/hỏng thì main ép về mặc định.
$('clipMFxOpt').onclick = () => { const row = $('clipMFxRow'); row.hidden = !row.hidden; $('clipMFxOpt').setAttribute('aria-expanded', String(!row.hidden)); if (!row.hidden) $('clipMFxColor').focus({ preventScroll: true }); const m = $('clipMenu'), r = m.getBoundingClientRect(); if (r.bottom > innerHeight - 4) m.style.top = ((parseFloat(m.style.top) || 0) - (r.bottom - (innerHeight - 4))) + 'px'; };   // hàng mở ra làm menu cao thêm: kéo menu lên cho không tràn đáy màn hình
async function clipFxSet(params) {
  const x = clipMenuClip(); if (!x || !x.c || x.c.type !== 'fx') return null;
  const r = await clipCall('clipUpdate', [x.tab.id, x.i, { params }]);
  if (!(r && r.clip)) toast('Không đổi được tuỳ chọn nền động');
  return r;
}
// Tốc độ: mỗi lần nhấn ←/→ trình duyệt bắn cả `input` lẫn `change`, nên KHÔNG gửi theo từng bước; chỉ gửi giá trị cuối sau 250 ms ngừng chỉnh (hoặc ngay khi menu đóng, để không mất).
let fxSpeedT = 0, fxSpeedV = null;
function fxSpeedFlush() { clearTimeout(fxSpeedT); fxSpeedT = 0; if (fxSpeedV == null) return; const v = fxSpeedV; fxSpeedV = null; clipFxSet({ speed: v }); }
$('clipMFxColor').addEventListener('change', () => { clipFxSet({ color: $('clipMFxColor').value }); });
$('clipMFxSpeed').addEventListener('input', () => { fxSpeedV = Number($('clipMFxSpeed').value); $('clipMFxSpeedV').textContent = fxSpeedText(fxSpeedV); clearTimeout(fxSpeedT); fxSpeedT = setTimeout(fxSpeedFlush, 250); });
$('clipMFxBeat').onclick = async () => {
  const x = clipMenuClip(); if (!x || !x.c || x.c.type !== 'fx') return;
  const r = await clipFxSet({ beat: !(x.c.params && x.c.params.beat === true) });
  if (r && r.clip) { const y = clipMenuClip(); if (y && y.c) drawClipMenu(y.c); }
};
$('clipMFxReset').onclick = async () => {
  const x = clipMenuClip(); if (!x || !x.c || x.c.type !== 'fx') return;
  let l = null; try { l = await bridge.call('fxList'); } catch (e) { l = null; }
  const f = Array.isArray(l) ? l.find(q => q.id === x.c.fxId) : null;
  const r = await clipFxSet({ color: f ? f.color : '#18a0ff', speed: 1 });
  if (r && r.clip) { const y = clipMenuClip(); if (y && y.c) drawClipMenu(y.c); }
};
$('clipMRename').onclick = () => { const x = clipMenuClip(); if (!x || !x.c) return; $('clipMRow').hidden = false; $('clipMName').value = x.c.name; $('clipMName').focus({ preventScroll: true }); $('clipMName').select(); };
async function clipMenuRename() {
  const x = clipMenuClip(); if (!x || !x.c) return;
  const name = $('clipMName').value.trim(); if (!name) { toast('Tên clip không được để trống'); return; }
  const r = await clipCall('clipUpdate', [x.tab.id, x.i, { name }]);
  if (r && r.clip) { closeClipMenu(); const b = $('clipGrid').querySelector('[data-slot="' + x.i + '"] .cmore'); if (b) b.focus({ preventScroll: true }); } else toast('Không đổi được tên clip');
}
$('clipMOk').onclick = clipMenuRename;
$('clipMName').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); clipMenuRename(); } });
$('clipMDel').onclick = async () => {
  const x = clipMenuClip(); if (!x || !x.c) return;
  const name = x.c.name, r = await clipCall('clipClear', [x.tab.id, x.i]);
  if (r && r.ok) { closeClipMenu(); toast('Đã bỏ clip ' + name + ' khỏi lưới (file vẫn còn trên máy)'); } else toast('Không xoá được clip');
};
document.addEventListener('mousedown', e => { if (!$('clipMenu').hidden && !e.target.closest('#clipMenu') && !e.target.closest('.cmore')) closeClipMenu(); }, true);
// bàn phím khi menu clip mở: Escape đóng (focus về nút ⋯) · ↑/↓ chạy vòng · ←/→ không làm focus lạc (trừ lúc gõ tên)
document.addEventListener('keydown', e => {
  if ($('clipMenu').hidden || dialogs > 0) return;
  const back = () => { const x = clipMenuClip(); closeClipMenu(); const b = x && $('clipGrid').querySelector('[data-slot="' + x.i + '"] .cmore'); if (b) b.focus({ preventScroll: true }); };
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); back(); return; }
  if (document.activeElement === $('clipMFxSpeed') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End')) { e.stopPropagation(); return; }   // 19.5: ←/→ chỉnh tốc độ, không bị chặn
  if (document.activeElement === $('clipMName') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End')) { e.stopPropagation(); return; }
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); } return; }
  const items = [...$('clipMenu').querySelectorAll('.mitem:not(:disabled), #clipMName:not([hidden]), #clipMFxColor, #clipMFxSpeed')].filter(el => !el.closest('[hidden]')), i = items.indexOf(document.activeElement);
  e.preventDefault(); e.stopPropagation(); items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus({ preventScroll: true });
}, true);
// Ảnh thu nhỏ (14.4): vẽ lần lượt từng clip chưa có ảnh (video tua tới 0,5 giây → canvas 160×90 → JPEG) rồi gửi main lưu; ô hiện ảnh khi main báo `clip-thumb`
function clipThumbWant() {
  for (const t of clipsData.tabs) for (const c of t.slots) {
    if (!c) continue;
    if (c.missing) { clipThumbTried.delete(c.id); continue; }
    if ((c.type === 'local' || c.type === 'image') && !clipThumbUrl[c.id] && !clipThumbTried.has(c.id) && !clipThumbQ.includes(c.id)) clipThumbQ.push(c.id);
  }
  if (clipThumbQ.length && !clipThumbBusy) clipThumbRun();
}
async function clipThumbRun() {
  clipThumbBusy = true;
  while (clipThumbQ.length) {
    const id = clipThumbQ.shift(); clipThumbTried.add(id);
    try {
      const m = await clipCall('clipMedia', [id]);
      const data = m && await clipMakeThumb(m.url, m.kind);
      if (data) await clipCall('saveThumb', [id, data]);
    } catch (e) { /* clip này không vẽ được: bỏ qua */ }
  }
  clipThumbBusy = false;
}
function clipMakeThumb(url, kind) {
  return new Promise(resolve => {
    let el = null, tm = 0;
    const done = v => { clearTimeout(tm); if (el) { try { if (el.pause) el.pause(); el.onerror = el.onload = el.onloadeddata = el.onseeked = null; el.removeAttribute('src'); if (el.load) el.load(); } catch (x) { /* bỏ qua */ } } resolve(v); };   // gỡ src để không giữ bộ nhớ/bộ giải mã
    const draw = () => {
      try {
        const w = el.videoWidth || el.naturalWidth, h = el.videoHeight || el.naturalHeight; if (!w || !h) return done(null);
        const cv = document.createElement('canvas'); cv.width = 160; cv.height = 90;
        const cx = cv.getContext('2d'); cx.fillStyle = '#000'; cx.fillRect(0, 0, 160, 90);
        const sc = Math.max(160 / w, 90 / h), dw = w * sc, dh = h * sc;   // phủ kín khung (cắt phần thừa), như background-size: cover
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
// Đặt mẫu Template cưới vào lưới (GĐ16.10b): hộp chọn mẫu (có sẵn + của tôi) -> clipSetTpl. Chỉ lưu id mẫu; không lên sóng, không đụng nhạc (R11).
async function tplPickInto(tabId, index, replace) {
  let l = null; try { l = await bridge.call('tplList'); } catch (e) { l = null; }
  const all = l ? [...(l.builtin || []), ...(l.user || [])] : [];
  if (!all.length) { toast('Chưa có mẫu Template nào'); return; }
  const list = [], order = [], put = (head, arr) => { if (!arr.length) return; list.push({ head }); arr.forEach(t => order.push(t) && list.push({ label: t.name + (t.builtin ? '' : '  ★'), run: () => tplPlace(tabId, index, t) })); };
  const groups = []; for (const t of (l.builtin || [])) { let g = groups.find(x => x.name === t.group); if (!g) groups.push(g = { name: t.group, arr: [] }); g.arr.push(t); }
  groups.forEach(g => put(g.name, g.arr)); put('MẪU CỦA TÔI', l.user || []);
  modal({ title: replace ? 'Đổi sang mẫu nào?' : 'Chọn mẫu đặt vào lưới clip', lines: [{ text: 'Chữ trong mẫu tự điền theo Thông tin lễ cưới mỗi lần bấm GO.', style: 'font-size:1rem' }], list, listCls: 'tplpick', buttons: [{ label: 'Đóng' }] });
  if (window.ytpTplPickThumbs) window.ytpTplPickThumbs($('modal').querySelector('.dlist.tplpick'), order);   // SA.2d
}
async function tplPlace(tabId, index, t) {
  const r = await clipCall('clipSetTpl', [tabId, index, t.id]);
  if (r && r.clip) toast('Đã đặt mẫu \"' + t.name + '\" vào ô ' + (index + 1));
  else toast(r && r.reason === 'NO_TPL' ? 'Mẫu này không còn nữa' : 'Không đặt được mẫu vào ô này');
}
$('clipTplAdd').onclick = () => { const t = clipTab(); if (!t) return; const i = t.slots.findIndex(c => !c); if (i < 0) { toast('Tab ' + t.name + ' đã đầy: xoá bớt một ô rồi thêm mẫu'); return; } tplPickInto(t.id, i, false); };
// Đặt nền động LED FX vào lưới (GĐ19.4): hộp chọn có hình xem trước CHẠY THẬT (canvas nhỏ của renderer/fx-gen.js) -> clipSetFx. Chỉ lưu id hiệu ứng (+ màu/tốc độ mặc định); không lên sóng, không đụng nhạc (R11).
// Hình xem trước: tối đa FX_THUMB_MAX cái chạy cùng lúc (cái ra khỏi vùng nhìn thì gỡ), đang cuộn thì tạm dừng, đóng hộp thì gỡ hết.
const FX_THUMB_MAX = 6;
async function fxPickInto(tabId, index, replace) {
  let l = null; try { l = await bridge.call('fxList'); } catch (e) { l = null; }
  const all = Array.isArray(l) ? l : [];
  if (!all.length || !window.ytpFx) { toast('Chưa có nền động nào'); return; }
  const list = [], groups = [];
  for (const f of all) { let g = groups.find(x => x.name === f.group); if (!g) groups.push(g = { name: f.group, arr: [] }); g.arr.push(f); }
  const order = [];
  for (const g of groups) { list.push({ head: g.name.toUpperCase() }); for (const f of g.arr) { order.push(f); list.push({ label: f.name, run: () => fxPlace(tabId, index, f) }); } }
  modal({ title: replace ? 'Đổi sang nền động nào?' : 'Chọn nền động đặt vào lưới clip', lines: [{ text: 'Nền động tự vẽ bằng code, không cần file. Màu và tốc độ chỉnh được sau ở menu ⋯.', style: 'font-size:1rem' }], list, listCls: 'fxpick', buttons: [{ label: 'Đóng' }] });
  const dlg = $('modal').querySelector('.dlg'), box = dlg && dlg.querySelector('.dlist.fxpick'); if (!box) return;
  const btns = [...box.querySelectorAll('button')], live = new Map();   // nút -> bộ vẽ đang chạy
  btns.forEach((b, i) => {
    const f = order[i]; if (!f) return;
    const th = document.createElement('span'); th.className = 'fxth'; th.setAttribute('aria-hidden', 'true');
    const nm = document.createElement('span'); nm.className = 'fxn'; nm.textContent = f.name; b.textContent = ''; b.append(th, nm); b.dataset.fx = f.id; b.title = f.group + ' · ' + f.name;
    b.setAttribute('aria-label', f.name + ', nhóm ' + f.group);
  });
  const mountThumb = b => {
    if (live.has(b) || live.size >= FX_THUMB_MAX) return;
    const th = b.querySelector('.fxth'), f = order[btns.indexOf(b)]; if (!th || !f) return;
    const m = window.ytpFx.mount(th, f.id, { color: f.color }); if (m) live.set(b, m);
  };
  const dropThumb = b => { const m = live.get(b); if (m) { try { m.destroy(); } catch (e) { /* bỏ qua */ } live.delete(b); } };
  const visible = new Set();
  const fill = () => { for (const b of btns) { if (live.size >= FX_THUMB_MAX) break; if (visible.has(b)) mountThumb(b); } };
  const io = new IntersectionObserver(es => { for (const e of es) { if (e.isIntersecting) visible.add(e.target); else { visible.delete(e.target); dropThumb(e.target); } } fill(); }, { root: box, threshold: 0.2 });
  btns.forEach(b => io.observe(b));
  let st = 0;   // cuộn thì tạm dừng mọi hình xem trước, dừng cuộn 150 ms sau thì chạy lại
  box.addEventListener('scroll', () => { live.forEach(m => m.pause()); clearTimeout(st); st = setTimeout(() => live.forEach(m => m.resume()), 150); }, { passive: true });
  const cleanup = () => { clearTimeout(st); io.disconnect(); [...live.keys()].forEach(dropThumb); visible.clear(); mo.disconnect(); };
  const mo = new MutationObserver(() => { if (!dlg.isConnected) cleanup(); });   // hộp đóng bằng cách nào (chọn, Đóng, Escape) cũng gỡ hết hình xem trước
  mo.observe($('modal'), { childList: true, subtree: false, attributes: true });
}
async function fxPlace(tabId, index, f) {
  const r = await clipCall('clipSetFx', [tabId, index, f.id]);
  if (r && r.clip) toast('Đã đặt nền động \"' + f.name + '\" vào ô ' + (index + 1));
  else toast(r && r.reason === 'NO_FX' ? 'Hiệu ứng này không còn nữa' : 'Không đặt được nền động vào ô này');
}
$('clipFxAdd').onclick = () => { const t = clipTab(); if (!t) return; const i = t.slots.findIndex(c => !c); if (i < 0) { toast('Tab ' + t.name + ' đã đầy: xoá bớt một ô rồi thêm nền động'); return; } fxPickInto(t.id, i, false); };
// S4.4 — nút nhỏ trên ô có clip (chỉ hiện ở Console, xem console.css); mỗi nút gọi hành vi có sẵn
function clipCardExtras(cell, c, t, i) {
  const btn = (cls, text, label, fn) => {
    const x = document.createElement('button');
    x.type = 'button'; x.className = 'cx nav ' + cls; x.dataset.role = cls; x.textContent = text; x.title = label; x.setAttribute('aria-label', label + ' — ' + c.name);
    x.onclick = e => { e.stopPropagation(); fn(x); };
    cell.appendChild(x);
    return x;
  };
  // 1-4: chọn ô T-Bar (kiểu chuyển) rồi soi trước clip để kéo T-Bar
  [1, 2, 3, 4].forEach(n => btn('cx-t' + n, String(n), 'T-Bar ' + n + ': chọn kiểu chuyển và đưa lên Preview', async () => { tbsNew(await ledCall('setTbarActive', [n - 1])); clipGo(c, 'preview'); }));
  btn('cx-cut', 'Cut', 'Cut lên LED', () => clipGo(c, 'cut'));
  let armed = 0;
  btn('cx-del', '✕', 'Xoá khỏi ô', async x => {
    if (Date.now() - armed > 3000) { armed = Date.now(); x.textContent = 'Xoá?'; setTimeout(() => { x.textContent = '✕'; }, 3000); return; }
    await clipCall('clipClear', [t.id, i]);
  });
  const br = document.createElement('span'); br.className = 'cxbr'; cell.appendChild(br);
  if (c.type !== 'image' && c.type !== 'tpl') {
    const tog = (cls, text, label, key) => btn(cls, text, label, () => clipCall('clipUpdate', [t.id, i, { [key]: !c[key] }])).setAttribute('aria-pressed', String(!!c[key]));
    tog('cx-loop', 'Lặp', 'Bật / tắt lặp lại', 'loop');
    tog('cx-audio', 'Tiếng', 'Bật / tắt tiếng của clip', 'audio');
    if (c.type !== 'cam' && c.type !== 'color') btn('cx-pause', 'Dừng', 'Tạm dừng clip đang ở Preview / LED', x => clipCall('clipHold', [c.id, x.getAttribute('aria-pressed') !== 'true'])).disabled = true;   // S4.4b
  }
  btn('cx-pv', 'Xem', 'Đưa lên Preview', () => clipGo(c, 'preview'));
}
// S4.3 — bấm ô trống ở Console: chọn nguồn (file · camera · Template · LED FX); chỉ gọi lại các đường thêm có sẵn
function slotMenu(anchor, tabId, index) {
  document.getElementById('slotMenu')?.remove();
  const m = document.createElement('div');
  m.id = 'slotMenu'; m.className = 'ledmenu'; m.setAttribute('role', 'menu'); m.setAttribute('aria-label', 'Thêm vào ô ' + (index + 1));
  const close = () => { m.remove(); document.removeEventListener('mousedown', out, true); };
  const out = e => { if (!m.contains(e.target)) close(); };
  const item = (text, fn) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'nav'; b.setAttribute('role', 'menuitem'); b.textContent = text;
    b.onclick = e => { e.stopPropagation(); fn(); };
    m.append(b);
    return b;
  };
  const run = fn => () => { close(); if (anchor.isConnected) anchor.focus({ preventScroll: true }); fn(tabId, index); };   // S11.7v: trả focus về ô
  const cameras = async () => {
    let devs = [];
    try {
      const list = async () => (await navigator.mediaDevices.enumerateDevices()).filter(x => x.kind === 'videoinput' && x.deviceId);
      devs = await list();
      if (devs.some(x => !x.label)) { (await navigator.mediaDevices.getUserMedia({ video: true })).getTracks().forEach(k => k.stop()); devs = await list(); }
    } catch (e) { /* chưa cho quyền: dùng danh sách đang có */ }
    if (!m.isConnected) return;
    if (!devs.length) { close(); toast('Không thấy camera nào'); return; }
    m.textContent = '';
    devs.forEach((c, n) => item('📷 ' + (c.label || 'Camera ' + (n + 1)), async () => {
      close();
      const r = await clipCall('clipSetCam', [tabId, index, c.deviceId, c.label || 'Camera ' + (n + 1)]);
      if (r && r.added && !r.added.length) toast('Không thêm được camera');
    }));
    m.firstChild.focus();
  };
  item('🎞 Video / hình từ máy…', run(clipPickInto));
  item('📷 Camera…', cameras);
  item('💍 Template…', run(tplPickInto));
  item('✨ Nền động LED FX…', run(fxPickInto));
  m.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') { close(); anchor.focus(); } };
  document.body.append(m);
  const r = anchor.getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, r.left)) + 'px';
  m.style.top = Math.max(8, Math.min(innerHeight - m.offsetHeight - 8, r.bottom + 4)) + 'px';
  document.addEventListener('mousedown', out, true);
  m.firstChild.focus();
}
async function clipPickInto(tabId, index) {
  const r = await clipCall('clipPick', [tabId, index]);
  if (!r) return;
  const n = r.added.length;
  if (n) toast('Đã thêm ' + n + ' clip' + (r.skipped ? ' · bỏ ' + r.skipped + ' file sai định dạng' : '') + (r.full ? ' · ' + r.full + ' file không còn chỗ trong tab' : ''));
  else toast('Không thêm được: chọn video hoặc hình ảnh');
}
// U10.2c-3a: mục kéo từ cửa sổ «Thư viện Video & Nhóm» (chỉ mang id) -> main đổi thành nguồn clip (mlToClip)
const hasLibItems = e => !!e.dataTransfer && [...(e.dataTransfer.types || [])].includes('text/x-medialib');
async function clipDropLib(tabId, index, raw) {
  let ids = []; try { const a = JSON.parse(raw); if (Array.isArray(a)) ids = a.filter(x => typeof x === 'string').slice(0, 12); } catch (x) { /* bỏ qua */ }
  if (!ids.length) { toast('Không đọc được mục vừa kéo'); return; }
  const r = await clipCall('mlToClip', [tabId, index, ids]);
  if (!r || r.reason) { toast('Không thêm được clip từ thư viện'); return; }
  const n = r.added.length, bad = [r.missing ? r.missing + ' mục mất file' : '', r.unsupported ? r.unsupported + ' mục chưa dùng được trong lưới' : '', r.unknown ? r.unknown + ' mục không còn trong thư viện' : '', r.full ? r.full + ' mục không còn chỗ trong tab' : '', r.skipped ? r.skipped + ' mục sai nguồn' : ''].filter(Boolean);
  toast((n ? 'Đã thêm ' + n + ' clip từ thư viện' : 'Chưa thêm được clip nào') + (bad.length ? ' · bỏ ' + bad.join(', ') : ''));
}
async function clipDropInto(tabId, index, paths) {
  const r = await clipCall('clipFill', [tabId, index, paths]);
  if (!r) { toast('Không thêm được clip'); return; }
  const n = r.added.length;
  toast(n ? 'Đã thêm ' + n + ' clip' + (r.skipped ? ' · bỏ ' + r.skipped + ' file sai định dạng' : '') + (r.full ? ' · ' + r.full + ' file không còn chỗ trong tab' : '') : 'Chỉ nhận video hoặc hình ảnh');
}
// menu ⋯ của tab đang chọn: đổi tên, màu, dời trái/phải, xoá (bấm 2 lần như bộ bài)
// S11.7v — khung Console: #clipBox cắt phần tràn, nên menu tab đặt nổi theo cửa sổ (nút ⋯ làm mốc, không ra ngoài mép).
function placeClipTabMenu() {
  const m = $('clipTabMenu'); if (!document.body.classList.contains('console')) { m.style.cssText = ''; return; }
  m.style.position = 'fixed'; m.style.right = 'auto'; m.style.bottom = 'auto';
  const b = $('clipTabMore').getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight, up = b.top - h - 6;
  m.style.left = Math.max(8, Math.min(b.left, innerWidth - w - 8)) + 'px';
  m.style.top = Math.max(8, b.bottom + 6 + h <= innerHeight - 8 ? b.bottom + 6 : up) + 'px';
}
function drawClipTabMenu() {
  const t = clipTab(); if (!t) return;
  const nm = $('clipTabName'); if (document.activeElement !== nm) nm.value = t.name;
  const box = $('clipTabColors');
  if (box.childElementCount !== CLIP_COLORS.length) {
    box.textContent = '';
    for (const c of CLIP_COLORS) { const b = document.createElement('button'); b.className = 'tsw nav'; b.dataset.color = c; b.setAttribute('role', 'menuitemradio'); b.style.setProperty('--tc', c); b.title = 'Màu ' + c; b.setAttribute('aria-label', 'Màu ' + c); b.onclick = () => { const cur = clipTab(); if (cur) clipCall('tabUpdate', [cur.id, { color: c }]); }; box.appendChild(b); }
  }
  for (const b of box.children) b.setAttribute('aria-checked', String(b.dataset.color === t.color));
  const i = clipsData.tabs.findIndex(x => x.id === t.id);
  $('clipTabL').disabled = i <= 0; $('clipTabR').disabled = i >= clipsData.tabs.length - 1;
  const del = $('clipTabDel'); del.disabled = clipsData.tabs.length <= 1; del.classList.toggle('warn', clipDelArmed);
  del.querySelector('b').textContent = clipDelArmed ? 'Xoá? Bấm lần nữa' : 'Xoá tab';
  del.title = clipsData.tabs.length <= 1 ? 'Phải còn ít nhất 1 tab' : clipDelArmed ? 'Bấm lần nữa để xoá tab này và ' + t.count + ' clip trong đó (không xoá file trên máy)' : 'Xoá tab đang chọn cùng các clip trong đó (không xoá file trên máy)';
}
$('clipTabAdd').onclick = async () => { const r = await clipCall('tabAdd', ['']); if (r && r.tab) { clipTabId = r.tab.id; drawClips(); } else if (r && r.reason === 'FULL') toast('Tối đa 8 tab'); };
$('clipTabMore').onclick = () => {
  const open = $('clipTabMenu').hidden; closeLedMenu();
  if (open) { $('clipTabMenu').hidden = false; $('clipTabMore').setAttribute('aria-expanded', 'true'); drawClipTabMenu(); placeClipTabMenu(); $('clipTabName').focus({ preventScroll: true }); $('clipTabName').select(); }
};
async function clipTabRename() {
  const t = clipTab(); if (!t) return;
  const r = await clipCall('tabRename', [t.id, $('clipTabName').value]);
  if (r && r.reason === 'DUP_NAME') { toast('Đã có tab tên này'); return; }
  if (r && r.tab) { closeClipTabMenu(); $('clipTabMore').focus({ preventScroll: true }); }
}
$('clipTabOk').onclick = clipTabRename;
$('clipTabName').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); clipTabRename(); } });
$('clipTabL').onclick = () => { const t = clipTab(), i = clipsData.tabs.findIndex(x => x.id === (t && t.id)); if (t && i > 0) clipCall('tabMove', [t.id, i - 1]); };
$('clipTabR').onclick = () => { const t = clipTab(), i = clipsData.tabs.findIndex(x => x.id === (t && t.id)); if (t && i >= 0 && i < clipsData.tabs.length - 1) clipCall('tabMove', [t.id, i + 1]); };
$('clipTabDel').onclick = async () => {
  const t = clipTab(); if (!t) return;
  if (!clipDelArmed) { clipDelArmed = true; clearTimeout(clipDelT); clipDelT = setTimeout(() => { clipDelArmed = false; drawClipTabMenu(); }, 3000); drawClipTabMenu(); return; }
  clipDelArmed = false; clearTimeout(clipDelT);
  const r = await clipCall('tabRemove', [t.id]);
  if (r && r.ok) { closeClipTabMenu(); $('clipTabMore').focus({ preventScroll: true }); toast('Đã xoá tab ' + t.name); } else drawClipTabMenu();
};
document.addEventListener('mousedown', e => { if (!$('clipTabMenu').hidden && !e.target.closest('.cliptw')) closeClipTabMenu(); }, true);
// bàn phím khi menu tab đang mở: Escape đóng · ↑/↓ chạy vòng trong các mục · ←/→ không làm focus lạc ra ngoài (trừ lúc đang gõ tên)
document.addEventListener('keydown', e => {
  if ($('clipTabMenu').hidden || dialogs > 0) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeClipTabMenu(); $('clipTabMore').focus(); return; }
  if (document.activeElement === $('clipTabName') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End')) { e.stopPropagation(); return; }
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); } return; }
  const items = [$('clipTabName'), ...$('clipTabMenu').querySelectorAll('.mitem:not(:disabled), .tsw')], i = items.indexOf(document.activeElement);
  e.preventDefault(); e.stopPropagation(); items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus({ preventScroll: true });
}, true);
bridge.on('clips-list', clipsNew);
// Tải bài YouTube làm clip LED (GĐ14.10): menu chuột phải thẻ kết quả -> hàng tải -> tải xong tự vào ô trống đầu tiên của tab đang mở (toast, không hộp thoại)
async function clipFromHit(h) {
  const t = clipTab();
  const r = await clipCall('clipFromYoutube', [{ videoId: h.videoId, title: h.title }, t ? t.id : '']);
  if (!r) { toast('Không tải được clip LED'); return; }
  if (!r.ok) { toast(r.reason === 'NOMODE' ? 'Chế độ KARAOKE không có Bàn LED: đổi sang FULL' : r.reason === 'FREE' ? r.message : r.reason === 'BUSY' ? 'Đang chờ tải quá nhiều clip, thử lại sau' : 'Không tải được clip LED'); return; }
  if (r.state === 'queued') toast('Đang tải về làm clip LED' + (t ? ' (vào tab ' + t.name + ')' : '') + ': ' + h.title);
  else if (r.state === 'already') toast('Bài này đang chờ tải làm clip LED');
}
function clipDlMsg(r) {
  if (r.ok) return 'Đã thêm clip "' + r.name + '" vào tab ' + r.tabName + ', ô ' + (r.index + 1);
  const nm = r.name ? '"' + r.name + '"' : 'bài này';
  switch (r.reason) {
    case 'FULL': return 'Tab ' + r.tabName + ' đã đầy: xoá bớt một ô rồi bấm lại "Tải về làm clip LED" cho ' + nm + ' (không phải tải lại)';
    case 'NO_TAB': return 'Mọi tab clip đều đã đầy: xoá bớt một ô rồi bấm lại "Tải về làm clip LED" cho ' + nm;
    case 'AUDIO': return nm + ' chỉ có tiếng, không dùng làm clip LED được';
    case 'NOFILE': return 'Tải xong nhưng không thấy file của ' + nm;
    default: return 'Không tải được ' + nm + ' làm clip LED';
  }
}
bridge.on('clip-dl', r => { if (r && typeof r === 'object') toast(clipDlMsg(r)); });
bridge.on('clip-thumb', d => { if (d && typeof d.id === 'string' && typeof d.url === 'string') { clipThumbUrl[d.id] = d.url; drawClips(); } });
(async () => { try { const m = await bridge.call('clipThumbs'); if (m && typeof m === 'object') clipThumbUrl = m; } catch (e) { /* chưa có ảnh nào */ } try { clipsNew(await bridge.call('clipsList')); } catch (e) { /* giữ trống */ } })();
// U3.2: thanh trạng thái dưới đáy (renderer/statusbar.js). Nằm trong dải đệm 24 px của #dash nên không đổi bố cục; chỉ hỏi số liệu khi đang hiện.
const statusBar = window.StatusBar ? window.StatusBar.create({ root: $('statusBar'), call: (m, a) => bridge.call(m, a), on: (c, f) => bridge.on(c, f) }) : null;
bridge.on('mode', drawMode);
bridge.call('getMode').then(drawMode).catch(() => {});

// ------------------------------------------------------------------ chip lọc Karaoke (GĐ12): Tone nam / Tone nữ / Song ca / Beat chuẩn / Nhạc sống / Remix
const CHIP_MAX = 3;   // khớp search.MAX_FILTERS ở main
let chipSig = '';
function chipsOn() { return snap && Array.isArray(snap.searchFilters) ? snap.searchFilters : []; }
function drawChips() {
  const on = chipsOn(), sig = on.join(',');
  if (sig === chipSig) return;   // trạng thái được đẩy xuống mỗi giây: chỉ chạm vào DOM khi chip thật sự đổi
  chipSig = sig;
  for (const b of $('chips').querySelectorAll('.fchip')) b.setAttribute('aria-pressed', String(on.includes(b.dataset.chip)));
  $('chipClear').hidden = !on.length;
}
// Đặt chip rồi tìm lại câu đang xem (như nút Karaoke). Đang xem Yêu thích hoặc bài của một kênh thì không đá người dùng ra khỏi màn hình đó:
// chip áp dụng cho lần tìm sau.
async function setChips(next) {
  let got;
  try { got = await bridge.call('setSearchFilters', [next]); } catch (e) { return; }
  if (snap && Array.isArray(got)) snap.searchFilters = got;
  drawChips();
  const q = (search.query || '').trim();
  if (!q) return;
  if (favMode || search.channel) { toast('Bộ lọc sẽ áp dụng cho lần tìm tiếp theo'); return; }
  tvSearch(q);
}
for (const b of $('chips').querySelectorAll('.fchip')) {
  b.onclick = () => {
    const cur = chipsOn(), id = b.dataset.chip;
    if (cur.includes(id)) return setChips(cur.filter(x => x !== id));
    if (cur.length >= CHIP_MAX) { toast('Tối đa ' + CHIP_MAX + ' bộ lọc cùng lúc — tắt bớt một chip trước'); return; }
    return setChips(cur.concat(id));
  };
}
$('chipClear').onclick = () => { setChips([]); $('chips').querySelector('.fchip').focus(); };
// cửa sổ chật, dải chip phải cuộn ngang: lăn chuột (dọc) trên dải thì cuộn ngang cho người dùng chuột
$('chips').addEventListener('wheel', e => {
  const el = $('chips');
  if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
  e.preventDefault(); el.scrollLeft += e.deltaY;
}, { passive: false });

// ------------------------------------------------------------------ karaoke, tìm kiếm, giọng nói
$('karaoke').onclick = async () => {
  const on = !(snap && snap.karaoke);
  await bridge.call('setKaraoke', [on]);
  toast(on ? 'Karaoke: BẬT — mọi tìm kiếm tự thêm chữ karaoke' : 'Karaoke: TẮT');
  const q = search.query.trim(); if (q) tvSearch(q);
};
$('q').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); doSearch($('q').value); $('q').blur(); resumeAfterVoice(); } });
// icon góc trái trên cùng: đang ở Yêu thích thì quay về kết quả tìm kiếm trước đó
$('homeBtn').onclick = () => {
  closeCatMenu(); closeQrPop(); closeFxPop();
  if (favMode) { leaveFavMode(); $('q').value = search.query || ''; renderSearch(); syncCatToQuery(search.query); }
  const g = $('grid'); g.scrollTop = 0;
};
$('clearSearch').onclick = () => { const q = $('q'); q.value = ''; q.focus(); };
$('goSearch').onclick = () => { doSearch($('q').value); $('q').blur(); resumeAfterVoice(); };
// Dán Link: thêm bài YouTube bằng link / mã video vào hàng đợi (giống nút Dán link trên remote)
$('addSong').onclick = () => modal({
  title: 'Dán link YouTube', lines: ['Dán link YouTube hoặc mã video để thêm vào hàng đợi.'], input: { placeholder: 'https://www.youtube.com/watch?v=...' },
  buttons: [{ label: 'Thêm', primary: true, run: async v => {
    v = (v || '').trim(); if (!v) return;
    const code = await bridge.call('addLink', [v]);
    toast(code === -1 ? 'Link YouTube không hợp lệ' : code === 0 ? 'Đang phát bài vừa dán' : code === 1 ? 'Đã thêm vào hàng đợi' : code === 2 ? 'Bài này đã có trong hàng đợi' : 'Hàng đợi đã đầy');
  } }, { label: 'Hủy' }]
});

function resumeAfterVoice() {
  clearTimeout(voiceT);
  if (!voiceWasPlaying) return;
  voiceWasPlaying = false;
  [0, 400, 1200, 2500].forEach(d => setTimeout(() => bridge.call('resume'), d));
}
// Electron không có dịch vụ nhận giọng nói của Google (SpeechRecognition luôn báo lỗi mạng),
// nên nút micro mở "Nhập bằng giọng nói" có sẵn của Windows (Win+H) vào ô tìm kiếm.
$('mic').onclick = async () => {
  voiceWasPlaying = !!(snap && snap.state === 'PLAYING');
  if (voiceWasPlaying) bridge.call('pause');
  $('q').focus(); $('q').select();
  let ok = false;
  try { await new Promise(r => setTimeout(r, 200)); ok = await bridge.call('voiceTyping'); } catch (e) { ok = false; }
  if (ok) {
    toast('Nói tên bài hát/ca sĩ, xong bấm Enter để tìm');
    clearTimeout(voiceT); voiceT = setTimeout(resumeAfterVoice, 45000);
  } else {
    toast('Không mở được nhập giọng nói của Windows (cần Windows 10/11 và bật Nhận dạng giọng nói trực tuyến) — hãy gõ hoặc dùng điện thoại');
    resumeAfterVoice();
  }
};

// ------------------------------------------------------------------ nút điều khiển
$('b-back').onclick = () => bridge.call('seekTo', [null, -10000]);
$('b-fwd').onclick = () => bridge.call('seekTo', [null, 10000]);
$('b-next').onclick = () => bridge.call('skip');
$('b-play').onclick = () => bridge.call(snap && snap.state === 'PAUSED' ? 'resume' : 'pause');
$('b-mc').onclick = () => bridge.call('setDuck', [!(snap && snap.duck), false]);
async function doFadeOut() {
  const r = await bridge.call('fadeOut');
  toast(r === 'start' ? 'Đang tắt dần nhạc (' + (cfg.fadeOutSec || 4) + ' giây) — bấm lại để huỷ' : r === 'cancel' ? 'Đã huỷ tắt dần' : 'Chưa có nhạc đang phát');
}
$('b-fade').onclick = doFadeOut;
// T2.2: «Dừng mọi âm thanh» — phải giữ 0,5 giây (chuột/chạm hoặc Enter), bấm nhanh không làm gì
const doStopAll = () => bridge.call('audioStopAll').then(() => toast('Đã dừng mọi âm thanh'), () => {});
(() => {
  const b = $('b-stopall'); let t = null;
  const cancel = () => { clearTimeout(t); t = null; b.classList.remove('holding'); };
  const start = () => { if (t) return; b.classList.add('holding'); t = setTimeout(() => { cancel(); doStopAll(); }, 500); };
  b.addEventListener('pointerdown', e => { if (e.button === 0) start(); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) b.addEventListener(ev, cancel);
  b.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) start(); } });
  b.addEventListener('keyup', e => { if (e.key === 'Enter') cancel(); });
})();
$('b-replay').onclick = async () => { if (!snap || !snap.nowPlaying) { toast('Chưa có bài đang phát'); return; } await bridge.call('seekTo', [0, 0]); if (snap.state === 'PAUSED') bridge.call('resume'); };
$('b-stopend').onclick = () => bridge.call('setStopAtEnd', [!(snap && snap.stopAtEnd)]);
$('b-repeat').onclick = () => bridge.call('setRepeat', [!(snap && snap.repeat)]);
// thanh gạt âm lượng (chỉ đồng bộ từ máy khi không đang kéo)
let volDrag = false;
$('volRange').addEventListener('pointerdown', () => { volDrag = true; });
window.addEventListener('pointerup', () => { volDrag = false; });
$('volRange').addEventListener('input', () => {
  if (snap && snap.masterLock) { $('volRange').value = snap.volume; toast('Âm lượng đang khoá 🔒'); return; }
  bridge.call('setVolume', [Number($('volRange').value)]);
});
$('volRange').title = 'Âm lượng · chuột phải (hoặc phím V): mở Master âm thanh';
$('b-voldn').onclick = () => bridge.call('changeVolume', [-5]);
$('b-volup').onclick = () => bridge.call('changeVolume', [5]);
$('bar').onclick = e => {
  if (!snap || !(snap.durationMs > 0)) return;
  const r = $('bar').getBoundingClientRect();
  bridge.call('seekTo', [Math.round((e.clientX - r.left) / r.width * snap.durationMs), 0]);
};
$('fsBtn').onclick = () => { lastControlAt = Date.now(); enterFullscreen(); };

let volT = null;
function showVolume(v) {
  $('voltext').textContent = 'Âm lượng: ' + v + '%'; $('volfill').style.width = v + '%'; $('volbox').hidden = false;
  clearTimeout(volT); volT = setTimeout(() => { $('volbox').hidden = true; }, 1800);
}

// ------------------------------------------------------------------ cài đặt
// Loa ra (GĐ15.6): chọn thiết bị âm thanh cho nhạc + clip LED + hiệu ứng riêng. Chỉ hiện ở FULL/SMIX (R9); KARAOKE giữ nguyên menu cũ.
async function sinkDevices() { try { return window.ytpSinks.outputs(await navigator.mediaDevices.enumerateDevices()); } catch (e) { return []; } }
const inKaraoke = () => document.body.classList.contains('m-karaoke');   // R6: ẩn/hiện theo class của <body>
const SINK_AUTO_LABEL = 'Tự động (HDMI nếu có, không thì mặc định Windows)';
function sinkName(id, devs) { if (!id || id === 'default') return 'Tự động'; const d = devs.find(x => x.id === id); return d ? d.label : 'Thiết bị đã chọn'; }
async function showPreviewSink() {
  const pv = (await bridge.call('getPreviewMonitor')) || { on: false, sink: 'default' }, devs = await sinkDevices();
  const list = devs.map(d => ({ label: (pv.sink === d.id ? '✓ ' : '') + d.label, run: async () => { const r = await bridge.call('setPreviewMonitor', [{ sink: d.id, programId: (sinkApply.applied() || {}).id }]); applyPreviewMonitor(r); toast(r.block ? 'Thiết bị này trùng loa ra, không bật nghe trước' : 'Tai nghe: ' + d.label); showAudioOut(); } }));
  list.push({ label: 'Quay lại', run: showAudioOut });
  modal({ title: 'Thiết bị tai nghe nghe trước', lines: [{ text: 'Chỉ nghe clip trong Preview. Không chọn thiết bị đang là loa ra.', style: 'font-size:1rem' }], list });
}
// 15.8: xin quyền micro đúng một lần chỉ để thấy tên thiết bị (dừng track ngay, không ghi âm), rồi áp lại loa ra + tai nghe và vẽ lại hộp thoại.
const REVEAL_MSG = { UNSUPPORTED: 'Máy này không hỗ trợ đọc tên thiết bị.', DENIED: 'Quyền bị từ chối nên chưa thấy được tên thiết bị.', NO_MIC: 'Máy không có micro nên Windows không cho biết tên thiết bị. Vẫn chọn được theo tên tạm.', TIMEOUT: 'Hết thời gian chờ, thử lại sau.', FAIL: 'Không đọc được tên thiết bị.' };
async function revealSinkNames() {
  toast('Đang đọc tên thiết bị…');
  const r = await window.ytpSinks.revealNames(navigator.mediaDevices);
  if (r.ok) { try { await sinkApply.apply(); await pvApply.apply(); } catch (e) { /* ignore */ } toast('Đã hiện tên thiết bị âm thanh'); }
  else toast(REVEAL_MSG[r.reason] || REVEAL_MSG.FAIL);
  showAudioOut();
}
async function showAudioOut() {
  const cur = await bridge.call('getAudioSink'), devs = await sinkDevices();
  const pick = (id, label) => async () => { const r = await bridge.call('setAudioSink', [id]); audioSinkId = r; toast('Loa ra: ' + label); showAudioOut(); };
  const mark = on => (on ? '✓ ' : '') ;
  const list = [{ label: mark(cur === 'default') + SINK_AUTO_LABEL, run: pick('default', 'Tự động') }];
  for (const d of devs) list.push({ label: mark(cur === d.id) + d.label, run: pick(d.id, d.label) });
  // 15.8: nút xin quyền một lần để Windows/Chromium cho thấy tên thiết bị; chỉ hiện khi còn thiếu tên (đủ tên thì không bày nút thừa)
  const needNames = window.ytpSinks.needNames(await navigator.mediaDevices.enumerateDevices().catch(() => []));
  if (needNames) list.push({ label: 'Hiện tên thiết bị âm thanh', run: revealSinkNames });
  const lines = [{ text: 'Áp cho nhạc, clip Bàn LED và hiệu ứng âm thanh riêng. Chọn tay thì thắng chọn tự động.', style: 'font-size:1rem' }];
  if (snap && snap.backend === 'iframe') lines.push({ text: 'Đang dùng khung YouTube nhúng: tiếng YouTube không đổi được loa (chỉ clip LED và hiệu ứng riêng đổi được).', style: 'font-size:1rem' });
  if (devs.length === 0) lines.push({ text: 'Chưa liệt kê được thiết bị nào. Bấm "Hiện tên thiết bị âm thanh" để cho phép app đọc danh sách.', style: 'font-size:1rem' });
  else if (devs.some(d => !d.named)) lines.push({ text: 'Windows chưa cho biết tên thiết bị nên đang hiện tên tạm. Bấm "Hiện tên thiết bị âm thanh" để thấy tên thật.', style: 'font-size:1rem' });
  // Tai nghe nghe trước (15.7): chỉ nghe clip trong Preview; chặn nếu trùng loa ra
  const pv = (await bridge.call('getPreviewMonitor')) || { on: false, sink: 'default' };
  const BLOCK = { NO_DEVICE: 'Chưa chọn tai nghe: hãy chọn thiết bị tai nghe trước.', SAME_AS_PROGRAM: 'Tai nghe trùng loa ra: nghe trước sẽ lọt ra loa sân khấu. Hãy chọn thiết bị khác.' };
  const setPv = async o => { const r = await bridge.call('setPreviewMonitor', [{ ...o, programId: (sinkApply.applied() || {}).id }]); applyPreviewMonitor(r); if (r.block) { modal({ title: 'Chưa bật được nghe trước', lines: [BLOCK[r.block] || 'Không bật được.'], list: [{ label: 'Chọn tai nghe', run: showPreviewSink }, { label: 'Đóng' }] }); return; } showAudioOut(); };
  list.splice(list.length, 0, { label: 'Tai nghe nghe trước (Preview): ' + (pv.on ? 'BẬT' : 'TẮT'), run: () => setPv({ on: !pv.on }) });
  list.push({ label: 'Thiết bị tai nghe: ' + (pv.sink === 'default' ? 'chưa chọn' : sinkName(pv.sink, devs)), run: showPreviewSink });
  list.push({ label: 'Xong' });
  modal({ title: 'Loa ra', lines, list });
}
// Kích thước xuất ra LED (GĐ17.8): Tự động (lấp đầy cửa sổ LED) hoặc nhập Rộng × Cao (điểm ảnh, sát góc trên-trái). Chỉ hiện ở FULL/SMIX (R9); KARAOKE giữ nguyên Cài đặt cũ.
// Logic ở main (setLedSize / outputs.parseSizeText); đây chỉ là vỏ giao diện. Map LED đang dùng thì cỡ theo Map đó, cỡ chọn ở đây áp dụng khi bỏ Map.
async function ledSizeInfo() { try { return (await bridge.call('getLedOutput')) || null; } catch (e) { return null; } }
async function applyLedSize(text) {
  const r = await bridge.call('setLedSize', [text]);
  if (!r || r.error) return { ok: false };
  return { ok: true, label: r.size ? r.size.label : '', clamped: !!r.clamped, auto: !!(r.canvas && r.canvas.mode === 'auto'), crop: !!(r.crop && r.crop.over) };
}
function showLedSizeCustom(prefill, bad) {
  modal({
    title: 'Nhập kích thước xuất ra LED',
    lines: [{ text: bad ? 'Chưa đúng dạng. Nhập Rộng × Cao, ví dụ 1280 × 384 (từ 16 đến 16384 × 8192 điểm ảnh).' : 'Nhập đúng số điểm ảnh của màn LED, ví dụ 10 × 3 tấm P3 = 1280 × 384.', style: 'font-size:1rem' + (bad ? ';color:#ff8a80' : '') }],
    input: { placeholder: 'Rộng × Cao, ví dụ 1280 × 384', value: prefill || '', id: 'ledSizeIn' },
    buttons: [
      { label: 'Áp dụng', primary: true, run: async v => {
        const r = await applyLedSize(v);
        if (!r.ok) { showLedSizeCustom(v, true); return; }
        toast('Xuất ra LED: ' + r.label + (r.clamped ? ' (đã chỉnh về cỡ cho phép)' : '') + (r.crop ? ' — lớn hơn màn LED, hình bị cắt' : '')); showLedSize();
      } },
      { label: 'Hủy', run: showLedSize }
    ]
  });
}
async function showLedSize() {
  const info = await ledSizeInfo();
  const cv = info && info.canvas && info.canvas.mode === 'custom' ? info.canvas : null;
  const presetId = info ? info.presetId : null;
  const mark = on => (on ? '✓ ' : '');
  const pick = (text, label) => async () => { const r = await applyLedSize(text); toast(r.ok ? 'Xuất ra LED: ' + (label || r.label) : 'Không đặt được kích thước này'); showLedSize(); };
  const lines = [{ text: 'Nhập đúng số điểm ảnh của màn LED. Hình xuất ở góc trên bên trái cửa sổ LED, đúng vùng bộ xử lý LED lấy hình; phần còn lại của cửa sổ để đen.', style: 'font-size:1rem' }];
  if (info && info.size && info.size.source === 'MAP') lines.push({ text: 'Đang dùng cấu hình Map LED "' + info.size.name + '" (' + info.size.label + ') nên kích thước theo cấu hình đó. Cỡ chọn ở đây áp dụng khi bỏ cấu hình trong Map LED.', style: 'font-size:1rem;color:#e6c675' });
  if (info && info.scale && info.scale.warn) lines.push({ text: info.scale.warn, style: 'font-size:1rem;color:#ffcc80' });
  if (info && info.crop && info.crop.text) lines.push({ text: '⚠ ' + info.crop.text, style: 'font-size:1rem;color:#ffcc80' });   // 17.10: canvas lớn hơn màn LED
  const list = [{ label: mark(!cv) + 'Tự động (lấp đầy cửa sổ LED)', run: pick('auto', 'Tự động') }];
  for (const p of (info && info.presets) || []) list.push({ label: mark(presetId === p.id) + p.name, run: pick(p.w + 'x' + p.h, p.w + ' × ' + p.h) });
  const custom = !!cv && !presetId;
  list.push({ label: mark(custom) + 'Nhập Rộng × Cao…' + (custom ? ' (đang là ' + cv.w + ' × ' + cv.h + ')' : ''), run: () => showLedSizeCustom(cv ? cv.w + ' x ' + cv.h : '', false) });
  list.push({ label: 'Xong' });
  modal({ title: 'Kích thước xuất ra LED', lines, list });
}
async function showSettings() {
  const s = await bridge.call('getSettings');
  const sinkLbl = !inKaraoke() ? sinkName(s.audioSink, await sinkDevices()) : '';
  const ledInfo = !inKaraoke() ? await ledSizeInfo() : null;   // 17.8: chỉ hỏi main khi FULL/SMIX
  const ledSizeLbl = ledInfo && ledInfo.size ? ledInfo.size.label + (ledInfo.size.source === 'MAP' ? ' (theo Map LED)' : '') : 'Tự động';
  const again = fn => async () => { await fn(); showSettings(); };
  const nextOf = (arr, v) => arr[(arr.indexOf(v) + 1) % arr.length];
  modal({
    title: 'Cài đặt SLED Control Center',
    list: [
      { label: 'Trình phát: ' + s.backend, run: again(() => bridge.call('setSetting', ['backend', nextOf(['AUTO', 'STREAM', 'IFRAME'], s.backend)])) },
      { label: 'Độ phân giải tối đa: ' + s.maxHeight + 'p', run: again(() => bridge.call('setMaxHeight', [nextOf([360, 480, 720, 1080], s.maxHeight)])) },
      { label: 'Tự phát bài gợi ý khi hàng đợi trống: ' + (s.seedAutoplay ? 'BẬT' : 'TẮT'), run: again(() => bridge.call('setSetting', ['seedAutoplay', !s.seedAutoplay])) },
      { label: 'Nhạc hạ còn khi MC nói: ' + s.duckLevel + '%', run: again(() => bridge.call('setSetting', ['duckLevel', nextOf([10, 20, 30, 40, 50], s.duckLevel)])) },
      { label: 'Tự hạ nhạc khi hiệu ứng riêng phát: ' + (s.sfxDuck ? 'BẬT' : 'TẮT'), run: again(() => bridge.call('setSetting', ['sfxDuck', !s.sfxDuck])) },
      { label: 'Nhạc vào dần đầu mỗi bài: ' + (s.fadeInSec === 0 ? 'TẮT' : s.fadeInSec + ' giây'), run: again(() => bridge.call('setSetting', ['fadeInSec', nextOf([0, 1, 2, 3, 5], s.fadeInSec)])) },
      { label: 'Thời gian fade out khi bấm nút: ' + s.fadeOutSec + ' giây', run: again(() => bridge.call('setSetting', ['fadeOutSec', nextOf([2, 3, 5, 8, 10], s.fadeOutSec)])) },
      { label: 'Số bài mỗi hàng kết quả: ' + s.gridCols, run: again(() => bridge.call('setSetting', ['gridCols', s.gridCols === 3 ? 2 : s.gridCols === 2 ? 1 : 3])) },
      { label: 'Tự phóng lớn video sau: ' + (s.fullscreenSec === 0 ? 'TẮT' : s.fullscreenSec + ' giây'), run: again(() => { lastControlAt = Date.now(); return bridge.call('setSetting', ['fullscreenSec', nextOf([3, 5, 10, 15, 30, 60, 0], s.fullscreenSec)]); }) },
      { label: 'Xuất ra màn hình ngoài (HDMI): ' + (s.tvOutput === 'OFF' ? 'TẮT' : 'TỰ ĐỘNG') + (tvActive ? ' · đang xuất' : ''), run: again(() => bridge.call('setSetting', ['tvOutput', s.tvOutput === 'OFF' ? 'AUTO' : 'OFF'])) },
      ...(!inKaraoke() ? [{ label: 'Loa ra: ' + sinkLbl, run: showAudioOut }] : []),
      ...(!inKaraoke() ? [{ label: 'Khi mất loa: ' + (s.sinkLostMode === 'auto' ? 'Về Tự động' : 'Tạm dừng'), run: again(() => bridge.call('setSetting', ['sinkLostMode', s.sinkLostMode === 'auto' ? 'pause' : 'auto'])) }] : []),
      ...(!inKaraoke() ? [{ label: 'Cân độ to (file trong máy): ' + (s.loudNorm ? 'Bật' : 'Tắt'), run: again(() => bridge.call('setSetting', ['loudNorm', !s.loudNorm])) }] : []),   // T6.3
      ...(!inKaraoke() ? [{ label: 'Kích thước xuất ra LED: ' + ledSizeLbl, run: showLedSize }] : []),
      { label: 'Báo cáo lỗi / nhật ký phát video', run: showReport },
      { label: 'Khôi phục thể loại mặc định', run: async () => { await bridge.call('catsReset'); selCat = -1; toast('Đã khôi phục các thể loại mặc định'); } },
      { label: 'Đặt lại ghép nối (ngắt mọi điện thoại)', run: () => modal({
        title: 'Đặt lại ghép nối?', lines: ['Tất cả điện thoại đã kết nối sẽ bị ngắt. Quét lại mã QR để kết nối.'],
        buttons: [{ label: 'Đặt lại', primary: true, run: () => bridge.call('resetPairing') }, { label: 'Hủy' }] }) },
      { label: 'Xong' }
    ]
  });
}
async function showReport() {
  let r;
  try { r = await bridge.call('getReport'); } catch (e) { r = { text: 'Không đọc được nhật ký: ' + e.message, path: '' }; }
  modal({
    title: 'Báo cáo lỗi', pre: r.text, lines: [{ text: 'File nhật ký: ' + (r.path || '?'), style: 'font-size:1rem' }],
    buttons: [
      { label: 'Sao chép', primary: true, run: () => { navigator.clipboard.writeText(r.text + '\n\nFile: ' + r.path).then(() => toast('Đã sao chép báo cáo'), () => toast('Không sao chép được')); } },
      { label: 'Mở thư mục', run: () => bridge.call('openLogFolder') },
      { label: 'Kiểm tra IP mạng', run: async () => { toast('Đang kiểm tra (khoảng 10 giây)…'); let t; try { t = await bridge.call('netTest'); } catch (e) { t = 'Lỗi: ' + e.message; } modal({ title: 'Kiểm tra IP mạng', pre: t, buttons: [{ label: 'Sao chép', primary: true, run: () => navigator.clipboard.writeText(t).then(() => toast('Đã sao chép')) }, { label: 'Đóng' }] }); } },
      { label: 'Xóa nhật ký', run: async () => { await bridge.call('clearLog'); toast('Đã xóa nhật ký'); } },
      { label: 'Đóng' }
    ], focus: 0
  });
}
window.addEventListener('error', e => { try { bridge.call('logRenderer', ['JS ' + e.message + ' @' + String(e.filename || '').split('/').pop() + ':' + e.lineno]); } catch (x) { /* ignore */ } });
window.addEventListener('unhandledrejection', e => { try { bridge.call('logRenderer', ['JS promise: ' + (e.reason && e.reason.message || e.reason)]); } catch (x) { /* ignore */ } });
$('gear').onclick = showSettings;

// ------------------------------------------------------------------ chế độ sáng / tối
let theme = 'dark';
function applyTheme(t) {
  t = t === 'light' ? 'light' : 'dark';
  if (t === theme && $('themeIc').innerHTML) return;
  theme = t;
  if (t === 'light') document.documentElement.setAttribute('data-theme', 'light'); else document.documentElement.removeAttribute('data-theme');
  // biểu tượng và nhãn cho biết bấm vào sẽ chuyển sang chế độ nào
  $('themeIc').innerHTML = window.ICONS[t === 'light' ? 'moon' : 'sun'] || '';
  $('themeLbl').textContent = t === 'light' ? 'Chế độ tối' : 'Chế độ sáng';
  $('themeBtn').setAttribute('aria-label', $('themeLbl').textContent);
}
$('themeBtn').onclick = () => {
  lastControlAt = Date.now();
  const next = theme === 'light' ? 'dark' : 'light';
  applyTheme(next); cfg.theme = next;
  bridge.call('setSetting', ['theme', next]).catch(() => {});
};
applyTheme('dark');
bridge.call('getSettings').then(s => applyTheme(s && s.theme)).catch(() => {});

// ------------------------------------------------------------------ phóng to / thu nhỏ video
// U19.1: nút kính lúp phóng to khung Program (#vbox) và Preview (#ledPrev). Mở phóng to toàn màn (F / tự phóng) thì thu kính lúp lại trước.
const zoomPanel = window.ytpZoom.create({ shade: $('zoomShade'), items: [{ el: $('vbox'), btn: $('zoomProg'), name: 'Program' }, { el: $('ledPrev'), btn: $('zoomPrev'), name: 'Preview' }] });
// U19.2c: hộp Chat với điện thoại remote (renderer/chatui.js). Không gọi IPC lúc khởi động; mở bằng nút «Chat với điện thoại…» ở ngăn CHUẨN BỊ / lệnh `chat`.
window.ytpChat = window.ytpChatUi.create({ doc: document, call: (m, a) => bridge.call(m, a), on: (c, f) => bridge.on(c, f), toast });
function enterFullscreen() {
  if (fullscreen || !snap) return;
  if (snap.state !== 'PLAYING' && snap.state !== 'PAUSED') return;
  zoomPanel.close(false);
  fullscreen = true; fsAt = Date.now(); savedFocus = document.activeElement;
  $('count').hidden = true; $('vbox').classList.add('full'); document.body.style.cursor = 'none';
  bridge.call('setWindowFullscreen', [true]).then(r => { winFsByUs = !!r; }).catch(() => {});
}
function exitFullscreen() {
  if (!fullscreen) return;
  fullscreen = false; lastControlAt = Date.now();
  $('vbox').classList.remove('full'); document.body.style.cursor = '';
  if (winFsByUs) { winFsByUs = false; bridge.call('setWindowFullscreen', [false]).catch(() => {}); }
  const t = savedFocus && savedFocus.isConnected ? savedFocus : $('grid').firstElementChild || $('fsBtn');
  setTimeout(() => t && t.focus && t.focus(), 0);
}
/** Tự phóng to sau N giây không thao tác; 5 giây cuối đếm ngược 5→0 giữa video nhỏ. */
setInterval(() => {
  const sec = cfg.fullscreenSec;
  const eligible = sec > 0 && !tvActive && !fullscreen && snap && snap.state === 'PLAYING' && dialogs === 0 && document.activeElement !== $('q') && !document.hidden;
  const c = $('count');
  if (!eligible) { c.hidden = true; return; }
  const remain = sec * 1000 - (Date.now() - lastControlAt);
  if (remain < -300) { c.hidden = true; enterFullscreen(); }
  else if (remain <= 5000) { const n = Math.max(0, Math.floor((remain + 999) / 1000)); if (c.textContent !== String(n)) c.textContent = n; c.hidden = false; }
  else c.hidden = true;
}, 200);

// ------------------------------------------------------------------ bàn phím / chuột
let lastMouse = { x: 0, y: 0 }, enterT0 = null;
function activity() { lastControlAt = Date.now(); if (!$('count').hidden) $('count').hidden = true; }
document.addEventListener('mousemove', e => {
  const moved = Math.abs(e.clientX - lastMouse.x) + Math.abs(e.clientY - lastMouse.y) > 8;
  lastMouse = { x: e.clientX, y: e.clientY };
  if (!moved) return;
  activity();
  if (fullscreen && Date.now() - fsAt > 800) exitFullscreen();
});
document.addEventListener('mousedown', () => { activity(); if (fullscreen && Date.now() - fsAt > 300) exitFullscreen(); });
document.addEventListener('wheel', activity, { passive: true });

const visible = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
function navigate(dir) {
  const cur = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
  const els = [...document.querySelectorAll('.nav, .cardv, .q, .cat, #q')].filter(visible);
  if (!els.length) return;
  if (!cur || !els.includes(cur)) { (document.querySelector('.cardv') || els[0]).focus(); return; }
  const cr = cur.getBoundingClientRect(), cx = cr.left + cr.width / 2, cy = cr.top + cr.height / 2;
  let best = null, bs = 1e12;
  for (const el of els) {
    if (el === cur || cur.contains(el) || el.contains(cur)) continue;
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const dx = x - cx, dy = y - cy;
    let ok = false, score = 0;
    if (dir === 'right') { ok = dx > 4; score = dx + 3 * Math.abs(dy); }
    else if (dir === 'left') { ok = dx < -4; score = -dx + 3 * Math.abs(dy); }
    else if (dir === 'down') { ok = dy > 4; score = dy + 3 * Math.abs(dx); }
    else { ok = dy < -4; score = -dy + 3 * Math.abs(dx); }
    if (ok && score < bs) { bs = score; best = el; }
  }
  if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); }
}

document.addEventListener('keydown', e => {
  shiftHeld = e.shiftKey;
  if (dialogs > 0) return;
  activity();
  const inInput = e.target === $('q');
  if (e.key === 'MediaPlayPause') { bridge.call(snap && snap.state === 'PAUSED' ? 'resume' : 'pause'); if (fullscreen) exitFullscreen(); return; }
  if (e.key === 'MediaTrackNext') { bridge.call('skip'); return; }
  { const t = e.target; if (t !== $('q') && ((t instanceof HTMLInputElement && ['text', 'number', 'search', 'email', 'url', 'tel', 'password'].includes(t.type)) || t instanceof HTMLTextAreaElement)) return; }   // đang gõ vào ô nhập khác (vd. "Cắt … ms" của Stinger, 13.14): số/chữ không được thành phím tắt (1–9 hiệu ứng, M, O, W, F, +/-…)
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === 's' || e.key === 'S' || e.key === 'o' || e.key === 'O') && (document.body.classList.contains('m-full') || document.body.classList.contains('m-kmix'))) { e.preventDefault(); if (!e.repeat) projectRun(e.key === 's' || e.key === 'S' ? 'save' : 'open'); return; }   // GĐ20.5: Ctrl+S Lưu dự án, Ctrl+O Mở dự án — chỉ ở FULL/SMIX (KARAOKE giữ nguyên như cũ); không hoạt động khi đang có hộp thoại (dòng dialogs ở đầu)
  if (!inInput && !e.ctrlKey && !e.altKey && !e.metaKey && (e.key === 'm' || e.key === 'M')) { e.preventDefault(); mcKeyDown(e); return; }
  if (!inInput && !e.ctrlKey && !e.altKey && !e.metaKey && (e.key === 'o' || e.key === 'O')) { e.preventDefault(); if (!e.repeat) doFadeOut(); return; }
  if (!inInput && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey && (e.key === 'l' || e.key === 'L')) { e.preventDefault(); if (!e.repeat) toggleLongView(); return; }   // GĐ21L.2: phím L mở/đóng Long View (cả 3 chế độ)
  if (!inInput && !e.ctrlKey && !e.altKey && !e.metaKey && (e.key === 'w' || e.key === 'W')) { e.preventDefault(); if (!e.repeat) toggleBannerKey(); return; }
  if (!inInput && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey && e.key.length === 1 && e.key >= '1' && e.key <= '9') { e.preventDefault(); if (!e.repeat) sfxKey(Number(e.key)); return; } // chạy cả khi đang phóng lớn, không thoát phóng lớn
  if (fullscreen) { e.preventDefault(); if (Date.now() - fsAt > 150) exitFullscreen(); return; }
  if (inInput) {
    if (e.key === 'Escape') { $('q').blur(); e.preventDefault(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); navigate('down'); }
    return;
  }
  if ((e.key === 'f' || e.key === 'F' || e.key === 'i' || e.key === 'I') && !e.ctrlKey && !e.altKey) {
    e.preventDefault();
    if (snap && (snap.state === 'PLAYING' || snap.state === 'PAUSED')) enterFullscreen(); else toast('Chưa có video đang phát');
    return;
  }
  if (e.key === '/' || (e.ctrlKey && (e.key === 'f' || e.key === 'k'))) { e.preventDefault(); $('q').focus(); $('q').select(); return; }
  if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); bridge.call(snap && snap.state === 'PAUSED' ? 'resume' : 'pause'); return; }
  if (e.key === '+' || e.key === '=') { bridge.call('changeVolume', [5]); return; }
  if (e.key === '-') { bridge.call('changeVolume', [-5]); return; }
  if (e.key === 'ArrowRight' && e.ctrlKey) { bridge.call('seekTo', [null, 10000]); return; }
  if (e.key === 'ArrowLeft' && e.ctrlKey) { bridge.call('seekTo', [null, -10000]); return; }
  if (e.key.startsWith('Arrow') && !e.ctrlKey) { e.preventDefault(); navigate(e.key.slice(5).toLowerCase()); return; }
  if (e.key === 'Delete' && e.target._remove) { e.preventDefault(); e.target._remove(); return; }
  if (e.key === 'Enter' && e.target._long) {
    // Enter: chọn; giữ Enter ≥ 0,6 giây: hành động "giữ OK" (thêm/xoá Yêu thích, xoá bài/thể loại)
    e.preventDefault();
    if (!e.repeat) enterT0 = { t: Date.now(), el: e.target, done: false };
    else if (enterT0 && !enterT0.done && Date.now() - enterT0.t > 600) { enterT0.done = true; e.target._long(); }
    return;
  }
  if (e.key === 'Enter' && e.target.click && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); e.target.click(); }
});
document.addEventListener('keyup', e => {
  shiftHeld = e.shiftKey;
  if (e.key === 'Enter' && enterT0) {
    const o = enterT0; enterT0 = null;
    if (!o.done && dialogs === 0 && o.el.isConnected) o.el.click();
  }
});
window.addEventListener('blur', () => { shiftHeld = false; mcKeyRelease(true); });

// ------------------------------------------------------------------ phím M cho MC: giữ = nhạc nhỏ khi giữ, bấm nhanh (<0,35 giây) = bật/tắt
let mcKey = null;
function mcKeyDown(e) {
  if (e.repeat) { // gửi lại tín hiệu "còn giữ" định kỳ để hẹn giờ an toàn không tự nhả khi MC nói lâu
    if (mcKey && mcKey.momentary && Date.now() - mcKey.beat > 10000) { mcKey.beat = Date.now(); bridge.call('setDuck', [true, true]); }
    return;
  }
  const wasOn = !!(snap && snap.duck);
  mcKey = { t: Date.now(), momentary: !wasOn, beat: Date.now() };
  bridge.call('setDuck', [!wasOn, !wasOn]);
}
function mcKeyRelease(forced) {
  if (!mcKey) return;
  const k = mcKey; mcKey = null;
  if (!k.momentary) return;                                   // lần bấm này là để TẮT -> đã tắt từ lúc bấm
  if (forced || Date.now() - k.t > 350) bridge.call('setDuck', [false, false]); // giữ rồi thả (hoặc mất focus) -> trả nhạc
  else bridge.call('setDuck', [true, false]);                 // bấm nhanh -> giữ trạng thái bật cho tới lần bấm sau
}
document.addEventListener('keyup', e => { if (e.key === 'm' || e.key === 'M') mcKeyRelease(false); });

// ------------------------------------------------------------------ chữ chào mừng (gõ trên máy tính, hiện trên màn hình lớn)
// Hiện ở cả khung phát này (xem trước) lẫn cửa sổ TV; tự ẩn do tiến trình chính hẹn giờ (event 'banner' với null).
const banner = window.createBanner($('vbox'));
const bnr = { list: [], colors: ['#ffffff'], live: null, last: null, refresh: null };
const B_SIZES = ['Nhỏ', 'Vừa', 'Lớn', 'Rất lớn', 'Cực lớn'];
const B_POS = [['center', 'Giữa'], ['top', 'Trên'], ['bottom', 'Dưới']];
const B_HIDE = [[0, 'Giữ đến khi ẩn'], [10, '10 giây'], [30, '30 giây'], [60, '1 phút'], [120, '2 phút']];
const B_BLANK = () => ({ text: '', color: bnr.colors[0], size: 4, pos: 'center', hideSec: 0 });

function applyBanner(b) {
  bnr.live = b || null;
  if (b) { banner.show(b); bnr.last = { text: b.text, color: b.color, size: b.size, pos: b.pos, hideSec: b.hideSec }; } else banner.hide();
  $('bnrBtn').classList.toggle('on', !!b);
  $('bnrLbl').textContent = b ? 'Đang hiện · bấm để sửa/ẩn' : 'Chữ Chào Mừng';
  if (bnr.refresh) bnr.refresh();
}
bridge.on('banner', applyBanner);

async function showBanner(b) {
  const r = await bridge.call('bannerShow', [b]);
  if (!r) toast('Hãy gõ chữ trước khi hiện');
  return !!r;
}
const hideBanner = () => bridge.call('bannerHide');
/** Phím W: đang hiện thì ẩn; chưa hiện thì hiện lại chữ gần nhất (chưa có thì mở hộp soạn chữ). */
function toggleBannerKey() {
  if (bnr.live) { hideBanner(); toast('Đã ẩn chữ chào mừng'); }
  else if (bnr.last && bnr.last.text) { showBanner(bnr.last); toast('Đã hiện: ' + bnr.last.text.split('\n')[0]); }
  else openBannerDialog();
}
$('bnrBtn').onclick = () => openBannerDialog();

function openBannerDialog() {
  const root = $('modal');
  if (!root.hidden) return;
  const prevFocus = document.activeElement;
  let list = bnr.list.map(t => ({ ...t }));
  let sel = list.length ? 0 : -1;
  let d = sel >= 0 ? { ...list[0] } : B_BLANK();
  let armDel = false;

  const dlg = document.createElement('div');
  dlg.className = 'dlg bdlg'; dlg.setAttribute('role', 'dialog');
  dlg.innerHTML =
    '<h2>Chữ chào mừng trên màn hình lớn</h2>' +
    '<div class="bcols"><div class="bleft"><div class="blbl">MẪU ĐÃ LƯU</div><div class="blist"></div><button class="dbtn" data-r="new">+ Mẫu mới</button></div>' +
    '<div class="bright"><div class="bprev"><div class="bph">Xem trước</div></div>' +
    '<textarea rows="3" maxlength="130" placeholder="Gõ chữ chào mừng, ví dụ: Chúc mừng đám cưới Lan &amp; Minh (tối đa 3 dòng)"></textarea>' +
    '<div class="brow"><span class="blbl">MÀU</span><span data-r="colors" class="brow" style="margin:0"></span></div>' +
    '<div class="brow"><span class="blbl">CỠ CHỮ</span><span data-r="sizes" class="brow" style="margin:0"></span></div>' +
    '<div class="brow"><span class="blbl">VỊ TRÍ</span><span data-r="pos" class="brow" style="margin:0"></span></div>' +
    '<div class="brow"><span class="blbl">TỰ ẨN SAU</span><span data-r="hide" class="brow" style="margin:0"></span></div></div></div>' +
    '<div class="bstat"></div><div class="dbtns"></div>';
  const q = s => dlg.querySelector(s);
  const ta = q('textarea'), listEl = q('.blist'), stat = q('.bstat'), prev = q('.bprev');
  const pv = window.createBanner(prev);
  ta.value = d.text;

  const btn = (cls, label, on, extra) => { const b = document.createElement('button'); b.className = cls; b.textContent = label; b.onclick = on; if (extra) extra(b); return b; };
  const clone = () => ({ text: ta.value, color: d.color, size: d.size, pos: d.pos, hideSec: d.hideSec });

  function drawPreview() {
    d.text = ta.value;
    q('.bph').hidden = !!d.text.trim();
    if (d.text.trim()) pv.show(d, true); else pv.hide();
  }
  function drawList() {
    listEl.textContent = '';
    if (!list.length) { const e = document.createElement('div'); e.className = 'empty'; e.textContent = 'Chưa có mẫu nào. Gõ chữ rồi bấm "Lưu mẫu".'; listEl.appendChild(e); }
    list.forEach((t, i) => {
      const b = document.createElement('button'); b.className = 'bitem' + (i === sel ? ' sel' : '');
      const dot = document.createElement('i'); dot.style.background = t.color;
      const sp = document.createElement('span'); sp.textContent = t.text.split('\n').join(' · ');
      b.append(dot, sp);
      b.onclick = () => { sel = i; d = { ...list[i] }; ta.value = d.text; armDel = false; drawAll(); };
      listEl.appendChild(b);
    });
  }
  function drawOpts() {
    const fill = (key, items, cur, set) => {
      const box = q('[data-r="' + key + '"]'); box.textContent = '';
      items.forEach(([v, label]) => box.appendChild(btn('opt' + (v === cur ? ' sel' : ''), label, () => { set(v); drawOpts(); drawPreview(); })));
    };
    const cb = q('[data-r="colors"]'); cb.textContent = '';
    bnr.colors.forEach(c => cb.appendChild(btn('sw' + (c === d.color ? ' sel' : ''), '', () => { d.color = c; drawOpts(); drawPreview(); }, b => { b.style.background = c; b.title = c; b.setAttribute('aria-label', 'Màu ' + c); })));
    const ci = document.createElement('input'); ci.type = 'color'; ci.className = 'bcol'; ci.value = d.color; ci.title = 'Chọn màu khác';
    ci.oninput = () => { d.color = ci.value; cb.querySelectorAll('.sw').forEach(s => s.classList.remove('sel')); drawPreview(); };
    cb.appendChild(ci);
    fill('sizes', B_SIZES.map((l, i) => [i + 1, l]), d.size, v => { d.size = v; });
    fill('pos', B_POS, d.pos, v => { d.pos = v; });
    fill('hide', B_HIDE, d.hideSec, v => { d.hideSec = v; });
  }
  function drawStat() {
    const live = bnr.live;
    stat.className = 'bstat' + (live ? ' live' : '');
    stat.textContent = live ? '● ĐANG HIỆN trên màn hình: “' + live.text.split('\n').join(' · ') + '”' : 'Chưa hiện chữ nào trên màn hình.';
    hideBtn.disabled = !live;
  }
  function drawBtns() { delBtn.disabled = sel < 0; delBtn.textContent = armDel ? 'BẤM LẠI ĐỂ XOÁ' : 'XOÁ MẪU'; }
  function drawAll() { drawList(); drawOpts(); drawPreview(); drawBtns(); drawStat(); }

  async function persist(next, msg) {
    try { list = await bridge.call('bannerSave', [next]); bnr.list = list.map(t => ({ ...t })); } catch (e) { stat.textContent = 'Không lưu được: ' + e.message; return; }
    drawList(); drawBtns(); stat.className = 'bstat'; stat.textContent = msg;
  }

  const showBtn = btn('dbtn primary', 'HIỆN LÊN MÀN HÌNH', async () => { d.text = ta.value; if (await showBanner(clone())) drawStat(); });
  const hideBtn = btn('dbtn', 'ẨN CHỮ', () => hideBanner());
  const saveBtn = btn('dbtn', 'LƯU MẪU', async () => {
    d.text = ta.value; if (!d.text.trim()) { stat.className = 'bstat'; stat.textContent = 'Hãy gõ chữ trước khi lưu.'; return; }
    const next = list.map(t => ({ ...t }));
    if (sel >= 0) next[sel] = clone(); else { if (next.length >= 30) { stat.textContent = 'Tối đa 30 mẫu, hãy xoá bớt.'; return; } next.push(clone()); sel = next.length - 1; }
    await persist(next, sel >= 0 ? 'Đã lưu mẫu.' : '');
    drawList();
  });
  const delBtn = btn('dbtn', 'XOÁ MẪU', async () => {
    if (sel < 0) return;
    if (!armDel) { armDel = true; drawBtns(); return; }
    armDel = false;
    const next = list.filter((_, i) => i !== sel);
    sel = next.length ? Math.min(sel, next.length - 1) : -1;
    await persist(next, 'Đã xoá mẫu.');
    d = sel >= 0 ? { ...list[sel] } : B_BLANK(); ta.value = d.text; drawAll(); stat.className = 'bstat'; stat.textContent = 'Đã xoá mẫu.';
  });
  const closeBtn = btn('dbtn', 'ĐÓNG', () => close());
  q('.dbtns').append(showBtn, hideBtn, saveBtn, delBtn, closeBtn);
  q('[data-r="new"]').onclick = () => { sel = -1; d = B_BLANK(); ta.value = ''; armDel = false; drawAll(); ta.focus(); };

  ta.addEventListener('input', () => {
    // tối đa 3 dòng
    const lines = ta.value.split('\n'); if (lines.length > 3) ta.value = lines.slice(0, 3).join('\n');
    drawPreview();
  });
  const onKey = e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); e.stopPropagation(); showBtn.click(); }
  };
  function close() {
    bnr.refresh = null; document.removeEventListener('keydown', onKey, true);
    root.hidden = true; root.innerHTML = ''; dialogs = Math.max(0, dialogs - 1); lastControlAt = Date.now();
    if (prevFocus && prevFocus.isConnected) prevFocus.focus();
  }
  document.addEventListener('keydown', onKey, true);
  bnr.refresh = drawStat;
  root.innerHTML = ''; root.appendChild(dlg); root.hidden = false; dialogs++;
  drawAll();
  setTimeout(() => ta.focus(), 0);
}

// ------------------------------------------------------------------ Thông tin lễ cưới (GĐ16.6): nhập một lần, mọi mẫu Template tự điền
// Số ô và giới hạn chữ khớp main/templates.js (EVENT_TEXT / EVENT_MULTI); scripts/tpl-event-test.js kiểm hai bên luôn bằng nhau.
const TPL_EVENT_FIELDS = [
  ['loaiLe', 'Loại lễ', 40, 'Lễ Vu Quy, Lễ Tân Hôn, Sinh nhật…', 'wide'],
  ['chuRe', 'Chú rể (hoặc tên người chính)', 40, 'Nguyễn Minh Tuấn'],
  ['coDau', 'Cô dâu', 40, 'Trần Thị Thu Hà'],
  ['ngay', 'Ngày dương lịch', 0, '', 'date'],
  ['gio', 'Giờ', 20, '10:30 hoặc 17h30'],
  ['diaDiem', 'Địa điểm', 120, 'Nhà hàng tiệc cưới Hoa Sen, 25 Nguyễn Huệ', 'wide'],
  ['nhaTrai', 'Nhà trai', 60, ''],
  ['nhaGai', 'Nhà gái', 60, ''],
  ['boNhaTrai', 'Ông (bố) nhà trai', 40, ''],
  ['meNhaTrai', 'Bà (mẹ) nhà trai', 40, ''],
  ['boNhaGai', 'Ông (bố) nhà gái', 40, ''],
  ['meNhaGai', 'Bà (mẹ) nhà gái', 40, ''],
  ['loiChuc', 'Lời chúc (tối đa 3 dòng)', 80, 'Trăm năm hạnh phúc', 'multi']
];
const TPL_LOAI_LE = ['Lễ Vu Quy', 'Lễ Tân Hôn', 'Lễ Thành Hôn', 'Lễ Ăn Hỏi', 'Lễ Đạm Ngõ', 'Lễ Đính Hôn', 'Lễ Gia Tiên', 'Sinh nhật', 'Thôi nôi', 'Tiệc cảm ơn'];
const tplEventFilled = ev => !!ev && TPL_EVENT_FIELDS.some(f => String(ev[f[0]] || '').trim());
let tplEventCache = null;   // bản sao thông tin lễ đã lưu (cho dòng phụ ở menu ⚙)
function drawTplEventSub() {
  const el = $('ledTplEventSub'); if (!el) return;
  const e = tplEventCache;
  el.textContent = tplEventFilled(e)
    ? [e.chuRe && e.coDau ? e.chuRe + ' & ' + e.coDau : (e.chuRe || e.coDau || e.loaiLe), e.ngay ? e.ngay.split('-').reverse().join('/') : ''].filter(Boolean).join(' · ')
    : 'Nhập một lần, mọi mẫu Template tự điền chữ và âm lịch.';
}
(async () => { try { const r = await bridge.call('tplEventGet'); if (r && r.event) { tplEventCache = r.event; drawTplEventSub(); } } catch (e) { /* chưa có: giữ dòng mặc định */ } })();

async function openTplEventDialog() {
  const root = $('modal');
  if (!root.hidden) return;
  const prevFocus = document.activeElement;
  let saved = {}, armDel = false, armEsc = false, busy = false;
  try { const r = await bridge.call('tplEventGet'); saved = (r && r.event) || {}; } catch (e) { saved = {}; }
  if (!root.hidden) return;   // trong lúc chờ có hộp khác mở

  const dlg = document.createElement('div');
  dlg.className = 'dlg edlg'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-label', 'Thông tin lễ cưới');
  const h = document.createElement('h2'); h.textContent = 'Thông tin lễ cưới';
  const note = document.createElement('p'); note.className = 'enote'; note.textContent = 'Nhập một lần: mọi mẫu Template tự điền chữ. Ô nào để trống thì dòng đó tự ẩn. Thứ và âm lịch tự tính từ ngày dương.';
  const grid = document.createElement('div'); grid.className = 'egrid';
  const inputs = {};
  for (const [key, label, max, ph, kind] of TPL_EVENT_FIELDS) {
    const lab = document.createElement('label'); lab.className = 'efield' + (kind === 'wide' || kind === 'multi' ? ' wide' : '');
    const sp = document.createElement('span'); sp.className = 'blbl'; sp.textContent = label.toUpperCase();
    let el;
    if (kind === 'multi') { el = document.createElement('textarea'); el.rows = 3; }
    else { el = document.createElement('input'); el.type = kind === 'date' ? 'date' : 'text'; }
    if (kind === 'date') { el.min = '1900-01-01'; el.max = '2199-12-31'; }
    else { el.maxLength = kind === 'multi' ? max * 3 + 2 : max; el.autocomplete = 'off'; el.spellcheck = false; }
    el.placeholder = ph; el.dataset.k = key; el.value = saved[key] || '';
    if (key === 'loiChuc') el.title = 'Mỗi dòng tối đa ' + max + ' chữ, tối đa 3 dòng';
    if (key === 'loaiLe') el.setAttribute('list', 'tplLoaiLeList');
    lab.append(sp, el); grid.appendChild(lab); inputs[key] = el;
  }
  const dl = document.createElement('datalist'); dl.id = 'tplLoaiLeList'; for (const v of TPL_LOAI_LE) { const o = document.createElement('option'); o.value = v; dl.appendChild(o); }
  const derived = document.createElement('div'); derived.className = 'ederived'; derived.setAttribute('aria-live', 'polite');
  const stat = document.createElement('div'); stat.className = 'bstat';
  const btns = document.createElement('div'); btns.className = 'dbtns';
  const mk = (cls, label, on) => { const b = document.createElement('button'); b.className = cls; b.textContent = label; b.onclick = on; return b; };

  const values = () => { const o = {}; for (const f of TPL_EVENT_FIELDS) o[f[0]] = inputs[f[0]].value; return o; };
  const norm = v => String(v == null ? '' : v).replace(/\r\n?/g, '\n').trim();
  const dirty = () => TPL_EVENT_FIELDS.some(f => norm(inputs[f[0]].value) !== norm(saved[f[0]]));
  const setStat = (t, cls) => { stat.className = 'bstat' + (cls ? ' ' + cls : ''); stat.textContent = t; };
  const drawBtns = () => { saveBtn.disabled = busy; clearBtn.disabled = busy || !(tplEventFilled(saved) || tplEventFilled(values())); clearBtn.textContent = armDel ? 'BẤM LẠI ĐỂ XOÁ HẾT' : 'XOÁ HẾT'; };

  let descSeq = 0;
  async function drawDerived() {
    const iso = inputs.ngay.value, my = ++descSeq;
    if (!iso) { derived.className = 'ederived'; derived.textContent = 'Chưa chọn ngày: mẫu sẽ không hiện thứ, ngày và âm lịch.'; return; }
    let d = null; try { d = await bridge.call('tplDescribe', [iso]); } catch (e) { d = null; }
    if (my !== descSeq) return;   // đã đổi ngày tiếp
    if (!d) { derived.className = 'ederived bad'; derived.textContent = 'Ngày này chưa dùng được (chỉ nhận ngày dương từ 1900 đến 2199).'; return; }
    derived.className = 'ederived ok';
    derived.textContent = d.thu + ', ' + d.ngayDL + '  ·  Âm lịch: ' + d.amLich;
  }

  const saveBtn = mk('dbtn primary', 'LƯU', save);
  const clearBtn = mk('dbtn', 'XOÁ HẾT', async () => {
    if (!armDel) { armDel = true; drawBtns(); return; }
    armDel = false; busy = true; drawBtns();
    try { const r = await bridge.call('tplEventClear'); saved = (r && r.event) || {}; tplEventCache = saved; drawTplEventSub(); } catch (e) { busy = false; setStat('Không xoá được: ' + e.message); drawBtns(); return; }
    for (const f of TPL_EVENT_FIELDS) inputs[f[0]].value = saved[f[0]] || '';
    busy = false; armEsc = false; drawDerived(); drawBtns(); setStat('Đã xoá thông tin lễ.');
  });
  const closeBtn = mk('dbtn', 'ĐÓNG', () => close());
  btns.append(saveBtn, clearBtn, closeBtn);

  async function save() {
    if (busy) return;
    busy = true; drawBtns();
    try {
      const r = await bridge.call('tplEventSet', [values()]);
      if (!r || !r.event) throw new Error('không có phản hồi');
      saved = r.event; tplEventCache = saved; drawTplEventSub();
      // ô nào bị main làm sạch (cắt chữ dài, bỏ ngày sai, ép 3 dòng) thì hiện lại đúng giá trị đã lưu
      for (const f of TPL_EVENT_FIELDS) if (norm(inputs[f[0]].value) !== norm(saved[f[0]])) inputs[f[0]].value = saved[f[0]] || '';
      armEsc = false; armDel = false; drawDerived(); setStat('Đã lưu. Các mẫu Template sẽ dùng thông tin này.', 'live');
    } catch (e) { setStat('Không lưu được: ' + e.message); }
    busy = false; drawBtns();
  }

  dlg.append(h, note, grid, dl, derived, stat, btns);
  const onKey = e => {
    if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      if (dirty() && !armEsc) { armEsc = true; setStat('Có thay đổi chưa lưu. Bấm Esc lần nữa để bỏ, hoặc bấm LƯU.'); return; }
      close();
    }
    else if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); e.stopPropagation(); save(); }
    else if (e.key === 'Enter' && e.target === inputs.loiChuc && inputs.loiChuc.value.split('\n').length >= 3) { e.preventDefault(); e.stopPropagation(); setStat('Lời chúc tối đa 3 dòng.'); }   // không cho xuống dòng thứ 4 (kẻo chữ gõ tiếp bị dính vào dòng 3)
    else if (e.key === 'Enter' && !e.repeat && e.target && e.target.tagName === 'INPUT' && dlg.contains(e.target)) {
      e.preventDefault(); e.stopPropagation();   // Enter ở ô một dòng: xuống ô kế (nhập nhanh); ô cuối thì lưu
      const els = TPL_EVENT_FIELDS.map(f => inputs[f[0]]), i = els.indexOf(e.target);
      if (i >= 0 && i < els.length - 1) els[i + 1].focus(); else save();
    }
  };
  function close() {
    document.removeEventListener('keydown', onKey, true);
    root.hidden = true; root.innerHTML = ''; dialogs = Math.max(0, dialogs - 1); lastControlAt = Date.now();
    if (prevFocus && prevFocus.isConnected) prevFocus.focus();
  }
  dlg.addEventListener('input', e => {
    armEsc = false; armDel = false;
    if (e.target === inputs.loiChuc) { const ls = inputs.loiChuc.value.split('\n'); if (ls.length > 3) inputs.loiChuc.value = ls.slice(0, 3).join('\n'); }
    if (e.target === inputs.ngay) drawDerived();
    if (stat.textContent) setStat('');
    drawBtns();
  });
  document.addEventListener('keydown', onKey, true);
  root.innerHTML = ''; root.appendChild(dlg); root.hidden = false; dialogs++;
  drawDerived(); drawBtns();
  setTimeout(() => inputs.loaiLe.focus(), 0);
}

// ------------------------------------------------------------------ nhạc / video có sẵn trong máy
const L_EXTS = 'mp3, m4a, wav, flac, ogg, opus, aac · mp4, mkv, webm, mov, m4v';
const lnorm = s => String(s || '').toLowerCase().normalize('NFD').replace(/\p{M}+/gu, '').replace(/đ/g, 'd');
const fmtSize = b => b >= 1073741824 ? (b / 1073741824).toFixed(1) + ' GB' : b >= 1048576 ? Math.round(b / 1048576) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
/** Câu thông báo sau khi thêm file trong máy vào hàng đợi (r = kết quả từ tiến trình chính). */
function localResultText(r) {
  const n = (r.played || 0) + (r.added || 0);
  const parts = [];
  if (n) parts.push('Đã thêm ' + n + ' bài từ máy' + (r.played ? ' (đang phát bài đầu)' : ''));
  if (r.dup) parts.push(r.dup + ' bài đã có trong hàng đợi');
  if (r.full) parts.push('hàng đợi đầy');
  if (r.bad) parts.push(r.bad + ' file không dùng được');
  return parts.join(' · ') || 'Không có file nhạc/video nào';
}

function openLibraryDialog() {
  const root = $('modal');
  if (!root.hidden) return;
  const prevFocus = document.activeElement;
  let items = [], folders = [], filter = '', loading = true, msg = '';
  const dlg = document.createElement('div');
  dlg.className = 'dlg ldlg'; dlg.setAttribute('role', 'dialog');
  dlg.innerHTML =
    '<h2>Nhạc &amp; video trong máy</h2>' +
    '<div class="ltool"><button class="dbtn primary" data-r="playPick" title="Chọn một video hoặc bài nhạc bất kỳ trong máy và phát ngay, không cần thêm vào thư viện">▶ Chọn &amp; phát ngay…</button><button class="dbtn" data-r="addFiles">+ Thêm file…</button><button class="dbtn" data-r="addFolder">+ Thêm thư mục…</button>' +
    '<span class="lhint">Hoặc kéo thả file / thư mục vào cửa sổ. Phát được: ' + L_EXTS + '</span></div>' +
    '<div class="lbg"><span class="lbgt">Nền khi phát nhạc (mp3...):</span><span class="lbgname ell"></span>' +
    '<button class="lbtn" data-r="bgImg">🖼 Chọn hình…</button><button class="lbtn" data-r="bgVid">🎞 Chọn video…</button><button class="lbtn" data-r="bgOff">Bỏ nền</button></div>' +
    '<div class="lfold"></div>' +
    '<input class="lfilter" type="text" placeholder="Lọc theo tên bài hoặc tên thư mục" autocomplete="off" spellcheck="false">' +
    '<div class="llist"></div><div class="bstat"></div><div class="dbtns"></div>';
  const q = s => dlg.querySelector(s);
  const listEl = q('.llist'), foldEl = q('.lfold'), stat = q('.bstat'), fi = q('.lfilter');
  const bgName = q('.lbgname'), bgOffBtn = q('[data-r="bgOff"]');
  let bg = null;
  function drawBg() {
    bgName.textContent = bg ? (bg.type === 'tpl' ? '💍 Template: ' : bg.type === 'video' ? '🎞 ' : '🖼 ') + bg.name : 'Chưa chọn (dùng nền tím có nốt nhạc)';
    bgName.title = bg ? (bg.type === 'tpl' ? 'Màn chờ là mẫu Template' : bg.file) : '';
    bgOffBtn.disabled = !bg;
  }
  const setBgState = (b, note) => { bg = b || null; drawBg(); if (note) setMsg(note); };

  const matches = () => { const f = lnorm(filter).trim(); return !f ? items : items.filter(it => lnorm(it.name + ' ' + it.dir).includes(f)); };
  const setMsg = t => { msg = t; drawStat(); };

  function drawFolders() {
    foldEl.textContent = '';
    if (!folders.length) { const e = document.createElement('span'); e.className = 'lhint'; e.textContent = 'Chưa có thư mục nào. Bấm "Thêm thư mục" để chọn nơi chứa nhạc của bạn.'; foldEl.appendChild(e); return; }
    folders.forEach(p => {
      const c = document.createElement('span'); c.className = 'lchip';
      const t = document.createElement('span'); t.className = 'ell'; t.textContent = '📁 ' + (p.split(/[\\/]/).filter(Boolean).pop() || p); t.title = p;
      const x = document.createElement('button'); x.textContent = '✕'; x.title = 'Bỏ thư mục này khỏi thư viện (không xoá file)'; x.setAttribute('aria-label', 'Bỏ thư mục ' + p);
      x.onclick = async () => { await bridge.call('localRemove', [p]); await reload('Đã bỏ thư mục khỏi thư viện'); };
      c.append(t, x); foldEl.appendChild(c);
    });
  }
  function drawList() {
    listEl.textContent = '';
    if (loading) { const e = document.createElement('div'); e.className = 'empty'; e.textContent = 'Đang quét thư viện…'; listEl.appendChild(e); return; }
    const m = matches();
    if (!m.length) { const e = document.createElement('div'); e.className = 'empty'; e.textContent = items.length ? 'Không có bài nào khớp bộ lọc.' : 'Thư viện trống. Thêm file hoặc thư mục nhạc, video để bắt đầu.'; listEl.appendChild(e); return; }
    m.slice(0, 300).forEach(it => {
      const r = document.createElement('div'); r.className = 'lrow';
      const ic = document.createElement('span'); ic.className = 'lic'; ic.textContent = it.kind === 'video' ? '🎬' : '♪';
      const tx = document.createElement('div'); tx.className = 'ltx';
      const nm = document.createElement('div'); nm.className = 'lnm ell'; nm.textContent = it.name; nm.title = it.path;
      const sb = document.createElement('div'); sb.className = 'lsb ell'; sb.textContent = it.dir + ' · ' + fmtSize(it.size);
      tx.append(nm, sb);
      const play = document.createElement('button'); play.className = 'lbtn red'; play.textContent = '▶ Phát ngay';
      play.onclick = async () => { await bridge.call('localPlayNow', [it.path]); setMsg('Đang phát: ' + it.name); };
      const add = document.createElement('button'); add.className = 'lbtn'; add.textContent = '+ Hàng đợi';
      add.onclick = async () => { const res = await bridge.call('localAdd', [[it.path], false]); setMsg(localResultText(res)); };
      r.append(ic, tx, play, add);
      if (it.kind === 'video') {
        const mb = document.createElement('button'); mb.className = 'lbtn'; mb.textContent = 'Làm nền'; mb.title = 'Dùng video này làm nền khi phát nhạc (tắt tiếng, lặp lại)';
        mb.onclick = async () => { const b = await bridge.call('bgUse', [it.path]); setBgState(b, b ? 'Đã đặt video nền: ' + b.name : ''); };
        r.appendChild(mb);
      }
      if (it.single) {
        const x = document.createElement('button'); x.className = 'lbtn'; x.textContent = '✕'; x.title = 'Bỏ file này khỏi thư viện (không xoá file)'; x.setAttribute('aria-label', 'Bỏ file ' + it.name);
        x.onclick = async () => { await bridge.call('localRemove', [it.path]); await reload('Đã bỏ file khỏi thư viện'); };
        r.appendChild(x);
      }
      listEl.appendChild(r);
    });
  }
  function drawStat() {
    const m = matches();
    stat.className = 'bstat';
    stat.textContent = msg || (loading ? '' : items.length + ' bài trong thư viện' + (filter.trim() ? ' · ' + m.length + ' khớp bộ lọc' : '') + (m.length > 300 ? ' · hiện 300 bài đầu, gõ để lọc thêm' : ''));
    addAll.disabled = loading || !m.length;
    addAll.textContent = filter.trim() ? 'THÊM ' + Math.min(m.length, 200) + ' BÀI ĐANG LỌC VÀO HÀNG ĐỢI' : 'THÊM TẤT CẢ VÀO HÀNG ĐỢI' + (m.length ? ' (' + Math.min(m.length, 200) + ')' : '');
  }
  async function reload(note) {
    loading = true; drawList(); drawStat();
    try { const r = await bridge.call('localList'); items = r.items; folders = r.folders; } catch (e) { items = []; setMsg('Không đọc được thư viện: ' + e.message); }
    loading = false; msg = note || ''; drawFolders(); drawList(); drawStat();
  }

  const btn = (label, cls, on) => { const b = document.createElement('button'); b.className = cls; b.textContent = label; b.onclick = on; return b; };
  const addAll = btn('', 'dbtn primary', async () => {
    const res = await bridge.call('localAdd', [matches().slice(0, 200).map(i => i.path), false]); setMsg(localResultText(res));
  });
  q('.dbtns').append(addAll, btn('ĐÓNG', 'dbtn', () => close()));
  q('[data-r="addFiles"]').onclick = async () => { const n = await bridge.call('localPickFiles'); await reload(n ? 'Đã thêm ' + n + ' file vào thư viện' : ''); };
  q('[data-r="addFolder"]').onclick = async () => { const ok = await bridge.call('localPickFolder'); await reload(ok ? 'Đã thêm thư mục vào thư viện' : ''); };
  q('[data-r="playPick"]').onclick = async () => {
    const c = await bridge.call('localPlayPick');
    if (c === 0) { setMsg('Đang phát file vừa chọn'); close(); } else if (c === 3) setMsg('Hàng đợi đầy, không phát được'); else if (c > 0) setMsg('Không phát được file này');
  };
  q('[data-r="bgImg"]').onclick = async () => { const b = await bridge.call('bgPick', ['image']); setBgState(b, b ? 'Đã đặt hình nền: ' + b.name : ''); };
  q('[data-r="bgVid"]').onclick = async () => { const b = await bridge.call('bgPick', ['video']); setBgState(b, b ? 'Đã đặt video nền: ' + b.name : ''); };
  bgOffBtn.onclick = async () => { await bridge.call('bgClear'); setBgState(null, 'Đã bỏ nền, trở về nền mặc định'); };
  fi.addEventListener('input', () => { filter = fi.value; msg = ''; drawList(); drawStat(); });

  const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
  function close() {
    document.removeEventListener('keydown', onKey, true);
    root.hidden = true; root.innerHTML = ''; dialogs = Math.max(0, dialogs - 1); lastControlAt = Date.now();
    if (prevFocus && prevFocus.isConnected) prevFocus.focus();
  }
  document.addEventListener('keydown', onKey, true);
  root.innerHTML = ''; root.appendChild(dlg); root.hidden = false; dialogs++;
  drawFolders(); drawList(); drawStat(); drawBg();
  setTimeout(() => fi.focus(), 0);
  reload();
  bridge.call('bgGet').then(b => { bg = b || null; drawBg(); }).catch(() => {});
}
$('libBtn').onclick = openLibraryDialog;

// ------------------------------------------------------------------ GĐ21A.3 — TỰ CHẠY: hộp thoại riêng mở từ menu LED ▾ của Bàn LED (R3, không thêm nút lên thanh trên)
// Danh sách ô clip (hoặc các lá clip/mẫu của một bộ bài, 21A.4) lần lượt lên LED. Dữ liệu thật + bộ hẹn giờ ở main (main/autorunctl.js); đây chỉ vẽ lại và gửi lệnh: getAutoRun / setAutoRun / autoRunStart / autoRunStop / autoRunNext.
// Đóng hộp thoại KHÔNG dừng Tự chạy (chạy ở main). Sửa danh sách khi đang chạy chỉ áp dụng từ lần Bắt đầu sau (bộ chạy giữ bản chụp lúc bắt đầu).
let arView = { running: false, total: 0, index: -1, clipId: '', nextClipId: '', waitingEnded: false, holding: false, mcLocked: false, cycle: 0, reason: '', source: 'list', deckId: '', deckName: '', cardId: '', ignored: 0 };
let arSrcDeck = '';   // 21A.4: nguồn đã chọn ở hộp Tự chạy: '' = danh sách ô clip, còn lại = id bộ bài (nhớ giữa các lần mở hộp)
function arMenuSub() { const st = window.AutoRunUI.statusText(arView); $('ledSysAutoSub').textContent = arView.running ? st.text : 'Cho các ô clip lần lượt lên LED, tự sang mục kế.'; $('ledSysAuto').classList.toggle('on', !!arView.running); }
bridge.on('autorun', v => { if (!v || typeof v !== 'object') return; arView = v; arMenuSub(); if (arDlg) arDlg.setView(v); outStateDraw(); });
bridge.on('autorun-skip', d => { toast(window.AutoRunUI.skipText(d && d.name, d && d.why, d && d.cardId ? 'deck' : 'list')); if (window.__alHooks && d && d.why !== 'take') window.__alHooks.file({ name: d.name, kind: d.cardId ? 'card' : 'clip', canSkip: false }); });   // UX.7b: Tự chạy gặp clip mất file
function openAutoRunDialog() {
  const root = $('modal');
  if (!root.hidden) return;
  const U = window.AutoRunUI, prevFocus = document.activeElement;
  let cfg = { items: [], fx: 'tbar', loop: false, shuffle: false }, view = arView, msg = '', msgKind = '', msgT = 0, saveQ = Promise.resolve(), refocus = null, deckList = [], srcDeck = arSrcDeck;
  if (view.running && view.source === 'deck' && view.deckId) srcDeck = view.deckId;   // đang chạy bộ bài thì hộp mở đúng bộ đó
  const dlg = document.createElement('div');
  dlg.className = 'dlg ardlg'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-label', 'Tự chạy');
  dlg.innerHTML =
    '<div class="arhead"><h2>Tự chạy</h2><span class="arstate" data-r="state" aria-live="polite"></span></div>' +
    '<div class="lhint arhint">Các ô clip lần lượt lên LED. Thời lượng <b>0</b>: video chạy hết rồi sang mục kế; ảnh, màu, nền động, web hiện 10 giây. Đóng hộp này không dừng Tự chạy. Chỉ chạy ở chế độ FULL / SMIX.</div>' +
    '<div class="artool arsrc"><label class="arlbl">Chạy theo <select class="arsel" data-r="src" aria-label="Chạy theo danh sách hay bộ bài"></select></label></div>' +
    '<div class="arlist" role="list" aria-label="Danh sách mục Tự chạy"></div>' +
    '<div class="artool arpick"><select class="arsel" data-r="clip" aria-label="Chọn clip để thêm"></select>' +
    '<button class="dbtn" data-r="add">+ Thêm ô</button><button class="dbtn" data-r="addAll" title="Thêm mọi clip trong lưới Clip theo thứ tự các tab">Thêm tất cả</button><button class="dbtn" data-r="clear">Xoá danh sách</button></div>' +
    '<div class="artool aropts"><label class="arlbl">Chuyển cảnh <select class="arsel" data-r="fx" aria-label="Chuyển cảnh"></select></label>' +
    '<label class="arck"><input type="checkbox" data-r="loop"><span>Lặp lại</span></label><label class="arck"><input type="checkbox" data-r="shuffle"><span>Trộn ngẫu nhiên</span></label></div>' +
    '<div class="bstat arstat"></div><div class="dbtns"></div>';
  const q = s => dlg.querySelector(s), mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const listEl = q('.arlist'), stat = q('.arstat'), stateEl = q('[data-r="state"]'), clipSel = q('[data-r="clip"]'), fxSel = q('[data-r="fx"]'), loopCk = q('[data-r="loop"]'), shufCk = q('[data-r="shuffle"]');
  const addBtn = q('[data-r="add"]'), addAllBtn = q('[data-r="addAll"]'), clearBtn = q('[data-r="clear"]'), srcSel = q('[data-r="src"]'), pickBar = q('.arpick');
  const curDeck = () => (srcDeck ? deckList.find(d => d.id === srcDeck) || null : null);
  const goBtn = mk('button', 'dbtn primary', 'BẮT ĐẦU TỰ CHẠY'), nextBtn = mk('button', 'dbtn', 'SANG MỤC KẾ'), closeBtn = mk('button', 'dbtn', 'ĐÓNG');
  goBtn.dataset.r = 'go'; nextBtn.dataset.r = 'next'; closeBtn.dataset.r = 'close'; nextBtn.title = 'Chuyển ngay sang mục kế tiếp (chỉ khi đang chạy)';
  q('.dbtns').append(goBtn, nextBtn, closeBtn);
  for (const [v, l] of U.FX_OPTIONS) fxSel.appendChild(Object.assign(mk('option', '', l), { value: v }));

  const setMsg = (t, kind) => { clearTimeout(msgT); msg = t || ''; msgKind = kind || ''; drawStat(); if (msg) msgT = setTimeout(() => { msg = ''; msgKind = ''; drawStat(); }, 5000); };
  function save() { const c = JSON.parse(JSON.stringify(cfg)); saveQ = saveQ.then(() => bridge.call('setAutoRun', [c])).catch(() => setMsg('Không lưu được danh sách Tự chạy', 'bad')); return saveQ; }
  const flat = () => U.clipsFlat(clipsData);

  function drawStat() {
    const n = cfg.items.length, dk = srcDeck ? curDeck() : null;
    if (srcDeck) { const sm = dk ? U.deckSummary(dk) : { runnable: 0, ignored: 0 }; stat.textContent = msg || (dk ? sm.runnable + ' lá sẽ chạy' + (sm.ignored ? ' · ' + sm.ignored + ' lá không tự chạy (nhạc, chữ, hiệu ứng, ô trống)' : '') + ' · số giây từng lá sửa ở cửa sổ Kịch Bản' : 'Bộ bài này không còn: chọn lại bộ bài'); }
    else stat.textContent = msg || (n + ' / ' + U.MAX_ITEMS + ' mục' + (view.running ? ' · sửa danh sách sẽ áp dụng từ lần chạy sau' : ''));
    stat.className = 'bstat arstat' + (msgKind === 'bad' ? ' lv-bad' : msgKind === 'ok' ? ' lv-ok' : '');
    addBtn.disabled = n >= U.MAX_ITEMS || !clipSel.value; addAllBtn.disabled = n >= U.MAX_ITEMS || !flat().length; clearBtn.disabled = !n;
  }
  function drawPick() {
    const keep = clipSel.value, tabs = [], groups = new Map(); clipSel.textContent = '';
    for (const c of flat()) { if (!groups.has(c.tab)) { groups.set(c.tab, mk('optgroup')); groups.get(c.tab).label = c.tab || 'Clip'; tabs.push(groups.get(c.tab)); } groups.get(c.tab).appendChild(Object.assign(mk('option', '', c.name + (c.missing ? ' (bị mất)' : '')), { value: c.id })); }
    if (!tabs.length) { clipSel.appendChild(Object.assign(mk('option', '', 'Chưa có clip nào trong lưới Clip'), { value: '' })); clipSel.disabled = true; }
    else { for (const g of tabs) clipSel.appendChild(g); clipSel.disabled = false; if (keep && [...clipSel.options].some(o => o.value === keep)) clipSel.value = keep; }
  }
  function drawRun() {
    const st = U.statusText(view); let text = st.text;
    if (view.running && view.source === 'deck' && view.cardId && !view.holding && !view.waitingEnded) { const dk = deckList.find(d => d.id === view.deckId), cd = dk && dk.cards.find(x => x.id === view.cardId); if (cd) text += ' · ' + cd.label; }
    else if (view.running && view.clipId && !view.holding && !view.waitingEnded) { const c = flat().find(x => x.id === view.clipId); if (c) text += ' · ' + c.name; }
    stateEl.textContent = text; stateEl.dataset.kind = st.kind;
    goBtn.textContent = view.running ? 'DỪNG' : 'BẮT ĐẦU TỰ CHẠY'; goBtn.classList.toggle('primary', !view.running); goBtn.setAttribute('aria-pressed', String(!!view.running));
    goBtn.title = view.running ? 'Dừng Tự chạy (hình đang chiếu giữ nguyên)' : 'Bắt đầu chạy danh sách trên LED';
    nextBtn.disabled = !view.running; drawStat();
  }
  function drawList() {
    const act = document.activeElement, row = act && listEl.contains(act) && act.closest ? act.closest('.arrow') : null;
    const keep = refocus || (row ? { k: act.dataset.k, i: Number(row.dataset.i) } : null); refocus = null;
    listEl.textContent = '';
    if (srcDeck) { drawDeckList(); return; }
    if (!cfg.items.length) { listEl.appendChild(mk('div', 'arempty', 'Chưa có mục nào')); drawStat(); return; }
    const by = {}; for (const c of flat()) by[c.id] = c;
    cfg.items.forEach((it, i) => {
      const info = U.rowInfo(it, by), r = mk('div', 'arrow' + (info.missing || info.gone ? ' miss' : '') + (view.running && view.clipId === it.clipId ? ' now' : ''));
      r.dataset.i = String(i); r.setAttribute('role', 'listitem');
      const nameBox = mk('div', 'arname'), nm = mk('b', 'ell', info.name), sub = mk('small', 'arsub', info.gone ? 'Clip đã bị xoá khỏi lưới: sẽ bị bỏ qua' : info.missing ? 'File bị mất: sẽ bị bỏ qua' : info.hold); nameBox.append(nm, sub);
      const sec = mk('input', 'arsec'); sec.type = 'number'; sec.min = '0'; sec.max = String(U.SEC_MAX); sec.step = '1'; sec.value = String(it.sec); sec.dataset.k = 'sec';
      sec.setAttribute('aria-label', 'Số giây của mục ' + (i + 1) + ' (0 = chạy hết video, ảnh hiện 10 giây)'); sec.title = 'Số giây giữ mục này. 0 = video chạy hết rồi sang mục kế; ảnh, màu, nền động, web hiện 10 giây. Tối đa ' + U.SEC_MAX;
      sec.onchange = () => { const v = U.normSec(sec.value); sec.value = String(v); cfg.items = U.setSec(cfg.items, i, v); sub.textContent = (info.gone || info.missing) ? sub.textContent : U.rowInfo(cfg.items[i], by).hold; save(); };
      const sb = (k, label, title, on, dis) => { const b = mk('button', 'sbtn', label); b.dataset.k = k; b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); b.disabled = !!dis; b.onclick = on; return b; };
      r.append(mk('span', 'arn', String(i + 1)), mk('span', 'ari', CLIP_ICON[info.type] || '🎞'), nameBox, mk('span', 'arunit', 'giây'), sec,
        sb('up', '▲', 'Đưa mục ' + (i + 1) + ' lên trên', () => { cfg.items = U.moveItem(cfg.items, i, -1); refocus = { k: 'up', i: Math.max(0, i - 1) }; save(); drawList(); }, i === 0),
        sb('down', '▼', 'Đưa mục ' + (i + 1) + ' xuống dưới', () => { cfg.items = U.moveItem(cfg.items, i, 1); refocus = { k: 'down', i: Math.min(cfg.items.length - 1, i + 1) }; save(); drawList(); }, i === cfg.items.length - 1),
        sb('del', '✕', 'Xoá mục ' + (i + 1), () => { cfg.items = U.removeAt(cfg.items, i); refocus = { k: 'del', i: Math.min(i, cfg.items.length - 1) }; save(); drawList(); }));
      listEl.appendChild(r);
    });
    if (keep) { const r = listEl.querySelector('.arrow[data-i="' + keep.i + '"]'), t = r && r.querySelector('[data-k="' + keep.k + '"]'); if (t && !t.disabled) t.focus({ preventScroll: true }); else if (r) { const o = r.querySelector('[data-k="sec"]'); o && o.focus({ preventScroll: true }); } }
    drawStat();
  }
  /** 21A.4: xem trước các lá của bộ bài đã chọn (chỉ đọc; số giây sửa ở cửa sổ Kịch Bản). Lá không tự chạy hiện mờ. */
  function drawDeckList() {
    const dk = curDeck();
    if (!dk) { listEl.appendChild(mk('div', 'arempty', 'Bộ bài này không còn')); drawStat(); return; }
    if (!dk.cards.length) { listEl.appendChild(mk('div', 'arempty', 'Bộ bài chưa có lá nào')); drawStat(); return; }
    const by = {}; for (const c of flat()) by[c.id] = c;
    const rows = U.deckRows(dk, by);
    rows.forEach((rw, i) => {
      const r = mk('div', 'arrow ardeck' + (rw.eligible ? '' : ' skip') + (rw.eligible && rw.missing ? ' miss' : '') + (view.running && view.source === 'deck' && view.cardId === rw.id ? ' now' : ''));
      r.dataset.i = String(i); r.dataset.card = rw.id; r.setAttribute('role', 'listitem');
      const nameBox = mk('div', 'arname'), sub = mk('small', 'arsub', rw.eligible && rw.missing ? 'Clip hoặc mẫu bị mất: sẽ bị bỏ qua' : rw.hold);
      nameBox.append(mk('b', 'ell', rw.name), sub);
      r.append(mk('span', 'arn', String(i + 1)), mk('span', 'ari', rw.icon || '🎞'), nameBox);
      listEl.appendChild(r);
    });
    drawStat();
  }
  /** Ô chọn nguồn: danh sách ô clip hoặc một bộ bài. Chọn bộ bài thì ẩn phần thêm clip và tắt Trộn (kịch bản giữ đúng thứ tự). */
  function drawSrc() {
    const keep = srcDeck; srcSel.textContent = '';
    srcSel.appendChild(Object.assign(mk('option', '', 'Danh sách ô clip (bên dưới)'), { value: '' }));
    for (const d of deckList) srcSel.appendChild(Object.assign(mk('option', '', U.deckOptionText(d)), { value: d.id }));
    if (keep && !deckList.some(d => d.id === keep)) srcSel.appendChild(Object.assign(mk('option', '', 'Bộ bài đã bị xoá'), { value: keep }));
    srcSel.value = keep; if (srcSel.value !== keep) srcSel.value = '';
    pickBar.hidden = !!srcDeck; shufCk.disabled = !!srcDeck; shufCk.title = srcDeck ? 'Chạy bộ bài luôn theo đúng thứ tự lá bài' : '';
    drawStat();
  }
  function drawOpts() { fxSel.value = cfg.fx; loopCk.checked = !!cfg.loop; shufCk.checked = !!cfg.shuffle; }

  addBtn.onclick = () => { const r = U.addOne(cfg.items, clipSel.value); if (!r.added) { setMsg('Đã đủ ' + U.MAX_ITEMS + ' mục', 'bad'); return; } cfg.items = r.items; save(); drawList(); setMsg('Đã thêm 1 ô', 'ok'); };
  addAllBtn.onclick = () => { const r = U.addAll(cfg.items, flat()); cfg.items = r.items; save(); drawList(); setMsg(r.added ? 'Đã thêm ' + r.added + ' ô' + (r.left ? ' (' + r.left + ' ô không vừa vì tối đa ' + U.MAX_ITEMS + ' mục)' : '') : (r.left ? 'Đã đủ ' + U.MAX_ITEMS + ' mục' : 'Chưa có clip nào trong lưới Clip'), r.added ? 'ok' : 'bad'); };
  clearBtn.onclick = () => { cfg.items = U.clearAll(); save(); drawList(); setMsg('Đã xoá danh sách', 'ok'); addBtn.focus(); };
  fxSel.onchange = () => { cfg.fx = fxSel.value; save(); };
  loopCk.onchange = () => { cfg.loop = loopCk.checked; save(); };
  shufCk.onchange = () => { cfg.shuffle = shufCk.checked; save(); };
  clipSel.onchange = drawStat;
  srcSel.onchange = () => { srcDeck = srcSel.value; arSrcDeck = srcDeck; setMsg(''); drawSrc(); drawList(); };
  goBtn.onclick = async () => {
    setMsg('');   // thông báo cũ (vd. "Đã thêm 1 ô") không che nhãn trạng thái
    try {
      if (view.running) { const r = await bridge.call('autoRunStop'); if (r && r.ok === false) setMsg(U.startFailText(r.reason), 'bad'); return; }
      await saveQ;   // danh sách vừa sửa phải tới main trước khi bắt đầu
      const r = await bridge.call('autoRunStart', srcDeck ? [srcDeck] : []); if (r && r.ok === false) setMsg(U.startFailText(r.reason), 'bad');
      else if (r && r.ok && r.ignored > 0) setMsg(r.ignored + ' lá không tự chạy (nhạc, chữ, hiệu ứng, ô trống) nên được bỏ qua', 'ok');
    } catch (e) { setMsg('Không bắt đầu được', 'bad'); }
  };
  nextBtn.onclick = async () => { setMsg(''); try { const r = await bridge.call('autoRunNext'); if (r && r.ok === false) setMsg(U.startFailText(r.reason), 'bad'); } catch (e) { setMsg('Không sang mục kế được', 'bad'); } };

  const onKey = e => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); const a = document.activeElement; if (a && dlg.contains(a) && a.blur) a.blur(); close(); };   // blur trước: chốt số giây đang gõ dở
  function close() {
    clearTimeout(msgT); arDlg = null; document.removeEventListener('keydown', onKey, true);
    root.hidden = true; root.innerHTML = ''; dialogs = Math.max(0, dialogs - 1); lastControlAt = Date.now();
    if (prevFocus && prevFocus.isConnected) prevFocus.focus();
  }
  closeBtn.onclick = close;
  arDlg = {
    setView(v) { view = v; const a = document.activeElement; if (a && listEl.contains(a) && a.tagName === 'INPUT') { drawRun(); return; } drawRun(); drawList(); },   // đang gõ số giây thì không vẽ lại danh sách (mất con trỏ)
    setClips() { drawPick(); const a = document.activeElement; if (!(a && listEl.contains(a) && a.tagName === 'INPUT')) drawList(); drawStat(); },
    setDecks(l) { deckList = Array.isArray(l) ? l : []; drawSrc(); drawList(); drawRun(); }   // 21A.4: bộ bài đổi lúc hộp mở thì ô chọn nguồn + danh sách lá vẽ lại
  };
  document.addEventListener('keydown', onKey, true);
  root.innerHTML = ''; root.appendChild(dlg); root.hidden = false; dialogs++;
  drawPick(); drawOpts(); drawSrc(); drawList(); drawRun();
  setTimeout(() => (clipSel.disabled ? addBtn : clipSel).focus(), 0);
  bridge.call('decksList').then(l => { if (arDlg) arDlg.setDecks(l); }).catch(() => {});
  bridge.call('getAutoRun').then(r => {
    if (!arDlg || !r || typeof r !== 'object') return;
    if (r.config && Array.isArray(r.config.items)) { cfg = { items: r.config.items, fx: typeof r.config.fx === 'string' ? r.config.fx : 'tbar', loop: r.config.loop === true, shuffle: r.config.shuffle === true }; }
    if (r.state && typeof r.state === 'object') { view = r.state; arView = r.state; arMenuSub(); if (view.running && view.source === 'deck' && view.deckId) { srcDeck = view.deckId; arSrcDeck = srcDeck; } }
    drawOpts(); drawSrc(); drawList(); drawRun();
  }).catch(() => {});
}
$('ledSysAuto').onclick = () => { closeLedMenu(); openAutoRunDialog(); };
bridge.call('getAutoRun').then(r => { if (r && r.state && typeof r.state === 'object') { arView = r.state; arMenuSub(); } }).catch(() => { /* giữ nhãn mặc định */ });   // nhãn phụ của mục menu đúng ngay từ lúc mở app

// UX.4a: đèn GHI / LIVE ngoài mặt (thanh «Đang lên LED»). Chỉ hiện khi đang chạy; bấm = hộp xác nhận rồi dừng bằng ĐÚNG hàm dừng của hộp Ghi hình / Phát trực tiếp.
// Chữ + kiểu ở renderer/lamps.js (thuần). Vẽ lại mỗi lần recMenuSub / lvMenuSub chạy (1 giây một lần khi đang chạy, và ngay khi bắt đầu / kết thúc).
let lampKey = '';
function lampDraw() {
  try {
    const L = window.ytpLamps; if (!L) return;
    const v = L.view({ rec: recState(), live: lvState(), liveStatus: lvSt });
    if (v.key === lampKey) return; lampKey = v.key;
    for (const [id, lamp] of [['lampRec', v.rec], ['lampLive', v.live]]) {
      const b = $(id); if (!b) continue;
      b.hidden = !lamp.show; b.title = lamp.tip; b.className = 'lamp lamp-' + (id === 'lampRec' ? 'rec' : 'live') + ' nav' + (lamp.kind === 'wait' ? ' k-wait' : lamp.kind === 'hold' ? ' k-hold' : '');
      b.textContent = ''; if (!lamp.show) continue;
      const dot = document.createElement('span'); dot.className = 'ldot'; dot.textContent = '●'; b.append(dot, document.createTextNode(lamp.text.replace(/^● /, '')));
      b.setAttribute('aria-label', lamp.text.replace(/^● /, '') + ' — bấm để dừng');
    }
  } catch (e) { /* chưa khởi tạo xong (let ở dưới): lần gọi sau sẽ vẽ */ }
}
function lampAskStop(kind) {
  const ask = window.ytpLamps && window.ytpLamps.stopAsk(kind); if (!ask || !$('modal').hidden) return;   // đã có hộp khác đang mở thì không chồng lên
  if (!(kind === 'rec' ? recState() : lvState()).running) return;   // đèn đang ẩn (lệnh gọi từ sổ lệnh / tìm lệnh): không có gì để dừng
  const stop = kind === 'rec' ? () => (recState().running ? recGet().stop() : null) : () => (lvState().running ? lvGet().stop() : null);
  modal({ title: ask.title, lines: ask.lines.map(text => ({ text })), focus: 1, buttons: [
    { label: ask.yes, run: () => { Promise.resolve().then(stop).catch(() => toast('Không dừng được, thử lại trong hộp ' + (kind === 'rec' ? 'Ghi hình' : 'Phát trực tiếp'))); } },
    { label: ask.no, primary: true }
  ] });
}
$('lampRec').onclick = () => lampAskStop('rec');
$('lampLive').onclick = () => lampAskStop('live');

// ------------------------------------------------------------------ Ghi hình (GĐ21G.4)
// Mục "Ghi hình…" trong menu LED ▾ (chỉ FULL, không thêm nút lên thanh trên) mở hộp thoại riêng. Việc ghi nằm ở renderer/recorder.js (MediaRecorder trên luồng chung của cửa sổ LED),
// file do main nối từng mảnh vào đĩa; cài đặt (chất lượng, tự cắt, thư mục) ở main: getRec / setRec / recPickDir / recResetDir / recOpenFolder. Đóng hộp KHÔNG dừng ghi.
// S9.7b: SMIX mở cùng hộp này bằng nút GHI HÌNH ở hàng nhịp; chỉ sang KARAOKE (không có nút để dừng) thì tự dừng, giữ phần đã ghi. Chữ báo và định dạng số ở renderer/recui.js.
let recInst = null, recBusy = false, recNoAudio = false, recTimer = 0, recDir = '', recModeStop = false, recDlg = null, recLastMsg = null;
function recGet() { return recInst || (recInst = window.getRecorder(recOnStop, recOnCut)); }
const recState = () => (recInst ? recInst.state() : { running: false });
function recMenuSub() { $('ledSysRecSub').textContent = window.RecUI.menuSub(recState()); $('ledSysRec').classList.toggle('on', !!recState().running); lampDraw(); }
function recTick() { recMenuSub(); if (recDlg) recDlg.draw(); }
function recStartTick() { clearInterval(recTimer); recTimer = setInterval(recTick, 1000); }
function recOnCut(info) { toast(window.RecUI.cutText(info), 3500); recTick(); }
function recOnStop(info) {
  clearInterval(recTimer); recTimer = 0;
  if (recModeStop && info && info.why === 'user') info = Object.assign({}, info, { why: 'mode' });
  recModeStop = false; recNoAudio = false;
  const t = window.RecUI.stopText(info, recDir); recLastMsg = t; toast(t.text, 6000);
  recMenuSub(); if (recDlg) recDlg.draw();
  if (window.__alHooks) window.__alHooks.rec(info);   // UX.7b
}
function recRunning() { return !!recState().running; }   // S9.7b: ma trận SMIX nhúng hỏi để tô nút GHI HÌNH
function recOnMode(m) { if (m === 'KARAOKE' && recState().running) { recModeStop = true; recGet().stop().catch(() => {}); } }
function openRecDialog() {
  const root = $('modal');
  if (!root.hidden) return;
  const U = window.RecUI, prevFocus = document.activeElement;
  let cfg = { rec: { mbps: 8, cutMin: 30, dir: '' }, dir: '', defaultDir: '', custom: false }, msg = '', msgKind = '', msgT = 0, saveQ = Promise.resolve();
  const dlg = document.createElement('div');
  dlg.className = 'dlg ardlg rcdlg'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-label', 'Ghi hình');
  dlg.innerHTML =
    '<div class="arhead"><h2>Ghi hình</h2><span class="arstate" data-r="state" aria-live="polite"></span></div>' +
    '<div class="lhint arhint">Ghi màn LED kèm tiếng đang ra loa thành file video (MP4 nếu máy hỗ trợ, không thì WebM). Cần đang mở màn LED. Đóng hộp này <b>không</b> dừng ghi. Chuyển sang KARAOKE thì tự dừng, phần đã ghi được giữ lại.</div>' +
    '<ul class="rcwarn" data-r="warn" aria-label="Lưu ý khi ghi hình"></ul>' +
    '<div class="artool rcrow"><label class="arlbl">Chất lượng <input type="number" class="rcnum" data-r="mbps" min="1" max="50" step="1" aria-label="Chất lượng video, megabit mỗi giây (1 đến 50)"> Mbps</label><span class="rchint" data-r="hint"></span></div>' +
    '<div class="artool rcrow"><label class="arlbl">Tự cắt file mỗi <input type="number" class="rcnum" data-r="cut" min="0" max="240" step="1" aria-label="Tự cắt file mỗi bao nhiêu phút (0 là không cắt, tối đa 240)"> phút</label><span class="rchint">0 = không cắt. Chỗ nối có thể hụt vài khung hình. Áp dụng từ lần ghi sau.</span></div>' +
    '<div class="artool rcrow"><span class="arlbl">Thư mục lưu</span><span class="rcdir" data-r="dir"></span><button class="dbtn" data-r="pick">Đổi…</button><button class="dbtn" data-r="reset" title="Về thư mục mặc định (Videos\\SLED Control Center)">Mặc định</button><button class="dbtn" data-r="open">Mở thư mục</button></div>' +
    '<div class="bstat arstat"></div><div class="dbtns"></div>';
  const q = s2 => dlg.querySelector(s2), mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const stateEl = q('[data-r="state"]'), warnEl = q('[data-r="warn"]'), mbpsIn = q('[data-r="mbps"]'), cutIn = q('[data-r="cut"]'), hintEl = q('[data-r="hint"]'), dirEl = q('[data-r="dir"]');
  const pickBtn = q('[data-r="pick"]'), resetBtn = q('[data-r="reset"]'), openBtn = q('[data-r="open"]'), stat = q('.arstat');
  const mp4Box = mk('label', ''), mp4In = mk('input', ''), mp4Msg = mk('div', ''); mp4In.type = 'checkbox'; mp4In.dataset.r = 'mp4';
  mp4Box.append(mp4In, document.createTextNode(' Đổi sang MP4 khi ghi xong (giữ cả WebM)')); hintEl.after(mp4Box, mp4Msg);
  mp4In.onchange = () => { const on = mp4In.checked; cfg.rec = Object.assign({}, cfg.rec, { mp4: on }); saveQ = saveQ.then(() => bridge.call('setRec', [{ mp4: on }])).then(r => { applyCfg(r); draw(); }).catch(() => setMsg('Không lưu được cài đặt Ghi hình', 'bad')); };
  const goBtn = mk('button', 'dbtn primary', 'BẮT ĐẦU GHI'), closeBtn = mk('button', 'dbtn', 'ĐÓNG');
  goBtn.dataset.r = 'go'; closeBtn.dataset.r = 'close'; q('.dbtns').append(goBtn, closeBtn);

  const setMsg = (t, kind) => { clearTimeout(msgT); msg = t || ''; msgKind = kind || ''; draw(); if (msg) msgT = setTimeout(() => { msg = ''; msgKind = ''; draw(); }, 6000); };
  const focused = el => document.activeElement === el;
  function draw() {
    const st = recState(), run = !!st.running, sx = U.stateText(st, recBusy);
    stateEl.textContent = sx.text; stateEl.dataset.kind = sx.kind;
    goBtn.textContent = run ? 'DỪNG GHI' : 'BẮT ĐẦU GHI'; goBtn.classList.toggle('primary', !run); goBtn.setAttribute('aria-pressed', String(run)); goBtn.disabled = recBusy;
    goBtn.title = run ? 'Dừng ghi và đóng file' : 'Bắt đầu ghi màn LED (cần đang mở màn LED)';
    warnEl.textContent = ''; for (const w of U.warnings({ noAudio: run && recNoAudio })) warnEl.appendChild(mk('li', '', w));
    mp4In.checked = !!cfg.rec.mp4; mp4Msg.textContent = cfg.mp4Note || ''; if (!focused(mbpsIn)) mbpsIn.value = String(cfg.rec.mbps); if (!focused(cutIn)) cutIn.value = String(cfg.rec.cutMin);
    hintEl.textContent = U.sizeHint(cfg.rec.mbps, cfg.rec.cutMin);
    dirEl.textContent = cfg.dir || '…'; dirEl.title = cfg.dir || ''; resetBtn.hidden = !cfg.custom;
    const lock = run || recBusy; pickBtn.disabled = lock; resetBtn.disabled = lock; pickBtn.title = lock ? 'Đang ghi: dừng ghi rồi mới đổi thư mục' : '';
    let line = msg, kind = msgKind;
    if (!line && run) line = 'Đang ghi vào: ' + st.file;
    if (!line && recLastMsg) { line = recLastMsg.text; kind = recLastMsg.kind === 'bad' ? 'bad' : 'ok'; }
    stat.textContent = line; stat.title = line; stat.className = 'bstat arstat' + (kind === 'bad' ? ' lv-bad' : kind === 'ok' ? ' lv-ok' : '');
  }
  recDlg = { draw };
  function applyCfg(r) { if (r && typeof r === 'object' && r.rec) cfg = { rec: r.rec, dir: r.dir || '', defaultDir: r.defaultDir || '', custom: !!r.custom, mp4Note: r.mp4Note || '' }; }
  function saveNums() {
    const mb = U.normNum(mbpsIn.value, U.MBPS_MIN, U.MBPS_MAX, cfg.rec.mbps), cm = U.normNum(cutIn.value, 0, U.CUT_MAX, cfg.rec.cutMin);
    mbpsIn.value = String(mb); cutIn.value = String(cm); cfg.rec = Object.assign({}, cfg.rec, { mbps: mb, cutMin: cm }); draw();
    saveQ = saveQ.then(() => bridge.call('setRec', [{ mbps: mb, cutMin: cm }])).then(r => { applyCfg(r); draw(); }).catch(() => setMsg('Không lưu được cài đặt Ghi hình', 'bad'));
    return saveQ;
  }
  mbpsIn.onchange = () => { saveNums(); if (recState().running) setMsg('Chất lượng mới áp dụng từ lần ghi sau', 'ok'); };
  cutIn.onchange = () => { saveNums(); if (recState().running) setMsg('Số phút mới áp dụng từ lần ghi sau', 'ok'); };
  mbpsIn.oninput = () => { hintEl.textContent = U.sizeHint(mbpsIn.value, cutIn.value); }; cutIn.oninput = mbpsIn.oninput;
  const dirWhy = { busy: 'Đang ghi: dừng ghi rồi mới đổi thư mục', bad: 'Đường dẫn không hợp lệ', nowrite: 'Không ghi được vào thư mục này, chọn thư mục khác' };
  pickBtn.onclick = async () => {
    try { const r = await bridge.call('recPickDir'); if (r && r.ok) { applyCfg(r); setMsg('Đã đổi thư mục lưu', 'ok'); } else if (r && r.why && r.why !== 'cancel') setMsg(dirWhy[r.why] || 'Không đổi được thư mục', 'bad'); else draw(); }
    catch (e) { setMsg('Không đổi được thư mục', 'bad'); }
  };
  resetBtn.onclick = async () => { try { const r = await bridge.call('recResetDir'); if (r && r.ok) { applyCfg(r); setMsg('Đã về thư mục mặc định', 'ok'); } else setMsg(dirWhy[r && r.why] || 'Không đổi được thư mục', 'bad'); } catch (e) { setMsg('Không đổi được thư mục', 'bad'); } };
  openBtn.onclick = async () => { try { const ok = await bridge.call('recOpenFolder'); if (ok === false) setMsg('Không mở được thư mục', 'bad'); } catch (e) { setMsg('Không mở được thư mục', 'bad'); } };
  goBtn.onclick = async () => {
    if (recBusy) return;
    setMsg(''); recLastMsg = null;
    try {
      if (recState().running) { await recGet().stop(); return; }
      await saveNums();                                    // số vừa gõ phải tới main trước khi bắt đầu (startConfigured đọc lại từ main)
      recBusy = true; draw();
      const r = await recGet().startConfigured();
      recBusy = false;
      if (!r || r.ok === false) { setMsg((r && r.text) || 'Không bắt đầu được ghi hình', 'bad'); return; }
      recNoAudio = r.audio === false; recDir = String(r.file || '').replace(/[\\/][^\\/]*$/, ''); recStartTick(); recTick();   // dòng trạng thái tự hiện "Đang ghi vào: file"; không tiếng thì có thêm cảnh báo riêng
    } catch (e) { recBusy = false; setMsg('Không bắt đầu được ghi hình', 'bad'); }
  };

  const onKey = e => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); const a = document.activeElement; if (a && dlg.contains(a) && a.blur) a.blur(); close(); };   // blur trước: chốt số đang gõ dở
  function close() {
    clearTimeout(msgT); recDlg = null; document.removeEventListener('keydown', onKey, true);
    root.hidden = true; root.innerHTML = ''; dialogs = Math.max(0, dialogs - 1); lastControlAt = Date.now();
    if (prevFocus && prevFocus.isConnected) prevFocus.focus();
  }
  closeBtn.onclick = close;
  document.addEventListener('keydown', onKey, true);
  root.innerHTML = ''; root.appendChild(dlg); root.hidden = false; dialogs++;
  draw(); setTimeout(() => goBtn.focus(), 0);
  bridge.call('getRec').then(r => { if (recDlg) { applyCfg(r); draw(); } }).catch(() => {});
}
$('ledSysRec').onclick = () => { closeLedMenu(); openRecDialog(); };

// ------------------------------------------------------------------ Phát lại (GĐ21R.3)
// Mục "Phát lại…" trong menu LED ▾ (chỉ FULL, không thêm nút lên thanh trên) mở hộp thoại riêng. Bộ đệm (renderer/replaybuf.js) nằm ở bảng điều khiển: giữ N giây gần nhất của màn LED
// thành các đoạn 2 giây trong RAM; main chỉ giữ cài đặt (getReplay / setReplay: số giây bộ đệm 10–60, tốc độ 0,25/0,5/0,75/1). Tick "Bật bộ đệm" KHÔNG lưu (mỗi lần mở app đều TẮT).
// Đóng hộp KHÔNG tắt bộ đệm. Rời FULL (sang KARAOKE / SMIX, nơi không có menu LED ▾ để tắt) thì tự tắt và giải phóng bộ nhớ. Chữ báo và định dạng ở renderer/replayui.js.
// Đưa đoạn lên màn LED (21R.4): `rpDeliver` gửi các đoạn qua main (`replayPlay`) tới lớp phát lại ở tv.html; nút DỪNG PHÁT LẠI gọi `replayStop`.
let rpInst = null, rpBusy = false, rpStopping = false, rpTimer = 0, rpMark = null, rpModeStop = false, rpDlg = null, rpLastMsg = null;
function rpGet() { return rpInst || (rpInst = window.getReplayBuffer(rpOnStop)); }
const rpState = () => (rpInst ? rpInst.state() : { running: false });
function rpMenuSub() { $('ledSysReplaySub').textContent = window.ReplayUI.menuSub(rpState()); $('ledSysReplay').classList.toggle('on', !!rpState().running); }
function rpTick() { rpMenuSub(); if (rpDlg) rpDlg.draw(); }
function rpStartTick() { clearInterval(rpTimer); rpTimer = setInterval(rpTick, 1000); }
function rpOnStop(info) {
  clearInterval(rpTimer); rpTimer = 0; rpMark = null;                  // bộ đệm đã sạch thì mốc cũ không còn nghĩa
  if (rpModeStop && info && info.why === 'user') info = Object.assign({}, info, { why: 'mode' });
  rpModeStop = false;
  const t = window.ReplayUI.stopText(info); rpLastMsg = t; toast(t.text, t.kind === 'bad' ? 6000 : 3500);
  rpMenuSub(); if (rpDlg) rpDlg.draw();
}
function rpOnMode(m) { if (m !== 'FULL') { bridge.call('replayStop').catch(() => {}); if (rpState().running) { rpModeStop = true; rpGet().stop().catch(() => {}); } } }   // 21R.4: lớp phát lại đang chiếu (nếu có) cũng dừng
/** Đưa các đoạn đã chọn lên lớp phát lại của màn LED (21R.4): Blob -> ArrayBuffer -> main (`replayPlay`) -> cửa sổ TV. Lỗi trả { ok:false, why } cho hộp báo. */
async function rpDeliver(sel, rate) {
  const bufs = [];
  for (const b of (sel && sel.blobs) || []) bufs.push(await b.arrayBuffer());
  const mime = String(rpGet().state().mime || '').split(';')[0];
  const r = await bridge.call('replayPlay', [{ src: bufs, mime, rate }]);
  return r && typeof r === 'object' ? r : { ok: false, why: 'nostream' };
}
function openReplayDialog() {
  const root = $('modal');
  if (!root.hidden) return;
  const U = window.ReplayUI, prevFocus = document.activeElement;
  let cfg = { bufSec: U.BUF_DEF, rate: U.RATE_DEF }, msg = '', msgKind = '', msgT = 0, saveQ = Promise.resolve();
  const dlg = document.createElement('div');
  dlg.className = 'dlg ardlg rpdlg'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-label', 'Phát lại');
  dlg.innerHTML =
    '<div class="arhead"><h2>Phát lại</h2><span class="arstate" data-r="state" aria-live="polite"></span></div>' +
    '<div class="lhint arhint">Ghi liên tục vài chục giây gần nhất của màn LED (cùng nguồn với Ghi hình, cần đang mở màn LED), bấm nút để <b>chiếu lại chậm</b> lên LED. Đóng hộp này <b>không</b> tắt bộ đệm. Rời chế độ FULL thì bộ đệm tự tắt.</div>' +
    '<div class="artool rcrow"><label class="arck"><input type="checkbox" data-r="on"><span>Bật bộ đệm phát lại</span></label></div>' +
    '<div class="artool rcrow"><label class="arlbl">Giữ tối đa <input type="number" class="rcnum" data-r="buf" min="10" max="60" step="1" aria-label="Số giây giữ trong bộ đệm (10 đến 60)"> giây</label><span class="rchint" data-r="ram"></span></div>' +
    '<div class="artool rcrow"><label class="arlbl">Tốc độ phát lại <select class="arsel" data-r="rate" aria-label="Tốc độ phát lại"></select></label></div>' +
    '<div class="rpmeter" data-r="meter" aria-live="polite"></div><div class="rpmark" data-r="mark"></div>' +
    '<div class="rpbtns"><button class="dbtn" data-r="btnMark">ĐÁNH DẤU ĐIỂM</button><button class="dbtn" data-r="btnFrom">PHÁT LẠI TỪ ĐIỂM ĐÁNH DẤU</button><button class="dbtn" data-r="btn5">5 GIÂY VỪA QUA</button><button class="dbtn" data-r="btn10">10 GIÂY VỪA QUA</button><button class="dbtn rpstop" data-r="btnStop">DỪNG PHÁT LẠI</button></div>' +
    '<div class="rpnote" data-r="note"></div><div class="bstat arstat"></div><div class="dbtns"></div>';
  const q = s2 => dlg.querySelector(s2), mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const stateEl = q('[data-r="state"]'), onIn = q('[data-r="on"]'), bufIn = q('[data-r="buf"]'), ramEl = q('[data-r="ram"]'), rateSel = q('[data-r="rate"]'), meterEl = q('[data-r="meter"]'), markEl = q('[data-r="mark"]'), noteEl = q('[data-r="note"]'), stat = q('.arstat');
  const btnStop = q('[data-r="btnStop"]'), btnMark = q('[data-r="btnMark"]'), btnFrom = q('[data-r="btnFrom"]'), btn5 = q('[data-r="btn5"]'), btn10 = q('[data-r="btn10"]');
  const closeBtn = mk('button', 'dbtn', 'ĐÓNG'); closeBtn.dataset.r = 'close'; q('.dbtns').append(closeBtn);
  for (const r of U.RATES) { const o = mk('option', '', U.fmtRate(r)); o.value = String(r); rateSel.appendChild(o); }

  const setMsg = (t, kind) => { clearTimeout(msgT); msg = t || ''; msgKind = kind || ''; draw(); if (msg) msgT = setTimeout(() => { msg = ''; msgKind = ''; draw(); }, 6000); };
  const focused = el => document.activeElement === el;
  function draw() {
    const st = rpState(), run = !!st.running, sx = U.stateText(st, rpBusy), bs = U.btnState(st);
    stateEl.textContent = sx.text; stateEl.dataset.kind = sx.kind;
    onIn.checked = (run && !rpStopping) || rpBusy; onIn.disabled = rpBusy || rpStopping;
    onIn.title = run ? 'Tắt bộ đệm và giải phóng bộ nhớ ngay' : 'Bật bộ đệm phát lại (cần đang mở màn LED)';
    if (!focused(bufIn)) bufIn.value = String(cfg.bufSec);
    ramEl.textContent = U.ramHint(cfg.bufSec) + (run && st.bufSec && st.bufSec !== cfg.bufSec ? ' Số giây mới áp dụng từ lần bật sau.' : '');
    if (!focused(rateSel)) rateSel.value = String(cfg.rate);
    meterEl.textContent = U.bufferLabel(st); meterEl.dataset.on = String(run);
    markEl.textContent = U.markText(rpMark, st, Date.now());
    for (const [b, k] of [[btnMark, 'mark'], [btnFrom, 'from'], [btn5, 'last5'], [btn10, 'last10']]) { b.disabled = bs[k].disabled || rpBusy; b.title = bs[k].title; }
    btnStop.title = 'Dừng chiếu lại ngay, hình LED trở về như cũ';
    noteEl.textContent = run ? '' : U.offNote();
    let line = msg, kind = msgKind;
    if (!line && rpLastMsg) { line = rpLastMsg.text; kind = rpLastMsg.kind === 'bad' ? 'bad' : 'ok'; }
    stat.textContent = line; stat.title = line; stat.className = 'bstat arstat' + (kind === 'bad' ? ' lv-bad' : kind === 'ok' ? ' lv-ok' : '');
  }
  rpDlg = { draw };
  function applyCfg(r) { if (r && typeof r === 'object' && r.bufSec != null) cfg = { bufSec: U.normBufSec(r.bufSec, cfg.bufSec), rate: U.normRate(r.rate, cfg.rate) }; }
  function save() {
    const b = U.normBufSec(bufIn.value, cfg.bufSec), r = U.normRate(rateSel.value, cfg.rate);
    bufIn.value = String(b); cfg = { bufSec: b, rate: r }; draw();
    saveQ = saveQ.then(() => bridge.call('setReplay', [{ bufSec: b, rate: r }])).then(x => { applyCfg(x); draw(); }).catch(() => setMsg('Không lưu được cài đặt Phát lại', 'bad'));
    return saveQ;
  }
  bufIn.onchange = () => { save(); if (rpState().running) setMsg('Số giây mới áp dụng từ lần bật bộ đệm sau', 'ok'); };
  bufIn.oninput = () => { ramEl.textContent = U.ramHint(bufIn.value); };
  rateSel.onchange = () => { save(); setMsg('Tốc độ ' + U.fmtRate(U.normRate(rateSel.value)) + ' dùng cho lần Phát lại kế tiếp', 'ok'); };

  onIn.onchange = async () => {
    if (rpBusy || rpStopping) return;
    setMsg(''); rpLastMsg = null;
    try {
      if (rpState().running) { rpStopping = true; draw(); try { await rpGet().stop(); } finally { rpStopping = false; draw(); } return; }   // onStop tự báo + giải phóng; cờ rpStopping giữ ô tick đứng yên lúc đang tắt
      rpBusy = true; draw();                                          // "Đang bật bộ đệm…" ngay từ lúc bấm (ô tick không nháy lại về tắt trong lúc lưu số giây)
      await save();                                                   // số giây vừa gõ phải tới main trước (và dùng đúng số đó để bật)
      const r = await rpGet().start({ bufSec: cfg.bufSec });
      rpBusy = false;
      if (!r || r.ok === false) { draw(); setMsg((r && r.text) || U.failText(r && r.why), 'bad'); return; }
      rpMark = null; rpStartTick(); rpTick();
    } catch (e) { rpBusy = false; draw(); setMsg('Không bật được bộ đệm phát lại', 'bad'); }
  };
  btnMark.onclick = () => {
    if (!rpState().running) return;
    rpMark = Date.now(); draw(); setMsg('Đã đánh dấu điểm này', 'ok');
  };
  async function play(kind) {
    const rb = rpGet(); if (!rb.state().running) { setMsg(U.failText('off'), 'bad'); return; }
    const sel = kind === 'mark' ? rb.select({ fromTs: rpMark }) : rb.select({ lastSec: kind === 'last5' ? 5 : 10 });
    if (!sel || sel.ok === false) { setMsg(U.failText(sel && sel.why), 'bad'); draw(); return; }
    const rate = U.normRate(rateSel.value, cfg.rate);
    const d = await rpDeliver(sel, rate);
    if (!d || d.ok === false) { setMsg(U.failText(d && d.why || 'nostream'), 'bad'); return; }
    setMsg(U.pickText(kind, sel, rate), 'ok');
  }
  btnStop.onclick = async () => {
    try { const r = await bridge.call('replayStop'); if (r && r.ok) setMsg('Đã dừng phát lại, hình LED trở về như cũ', 'ok'); else setMsg(U.failText(r && r.why === 'notv' ? 'lost' : 'nostream'), 'bad'); }
    catch (e) { setMsg(U.failText('nostream'), 'bad'); }
  };
  btnFrom.onclick = () => { play('mark').catch(() => setMsg(U.failText('nostream'), 'bad')); };
  btn5.onclick = () => { play('last5').catch(() => setMsg(U.failText('nostream'), 'bad')); };
  btn10.onclick = () => { play('last10').catch(() => setMsg(U.failText('nostream'), 'bad')); };

  const onKey = e => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); const a = document.activeElement; if (a && dlg.contains(a) && a.blur) a.blur(); close(); };   // blur trước: chốt số đang gõ dở
  function close() {
    clearTimeout(msgT); rpDlg = null; document.removeEventListener('keydown', onKey, true);
    root.hidden = true; root.innerHTML = ''; dialogs = Math.max(0, dialogs - 1); lastControlAt = Date.now();
    if (prevFocus && prevFocus.isConnected) prevFocus.focus();
  }
  closeBtn.onclick = close;
  document.addEventListener('keydown', onKey, true);
  root.innerHTML = ''; root.appendChild(dlg); root.hidden = false; dialogs++;
  draw(); setTimeout(() => onIn.focus(), 0);
  bridge.call('getReplay').then(r => { if (rpDlg) { applyCfg(r); draw(); } }).catch(() => {});
}
$('ledSysReplay').onclick = () => { closeLedMenu(); openReplayDialog(); };

// ------------------------------------------------------------------ Phát trực tiếp (GĐ21P.4)
// Mục "Phát trực tiếp…" trong menu LED ▾ (chỉ FULL, không thêm nút lên thanh trên) mở hộp thoại riêng. Hình lấy từ cửa sổ LED (renderer/livestream.js: MediaRecorder WebM → main → ffmpeg → YouTube).
// Cài đặt ở main: getLive / setLive (Mbps, khung hình) · liveSetKey / liveClearKey (khoá luồng BÍ MẬT: ô nhập kiểu mật khẩu, xoá sạch ngay sau khi gửi, không bao giờ hiện lại, không vào toast/log)
// · U14.1d: liveSetTarget (YouTube / Facebook / RTMP khác) · liveSetCustomUrl / liveClearCustomUrl (địa chỉ máy chủ của «RTMP khác», KHÔNG phải bí mật; khoá luồng lưu riêng từng đích) · livePickFfmpeg / liveResetFfmpeg / liveCheck. Đóng hộp KHÔNG dừng phát. Rời FULL (sang KARAOKE / SMIX, nơi không có menu LED ▾ để dừng) thì tự dừng. Chữ báo và định dạng ở renderer/liveui.js.
let lvInst = null, lvBusy = false, lvTimer = 0, lvSt = null, lvNoAudio = false, lvModeStop = false, lvDlg = null, lvLastMsg = null, lvCfgCache = null;
function lvGet() { return lvInst || (lvInst = window.getLiveStreamer(lvOnEnd)); }
const lvState = () => (lvInst ? lvInst.state() : { running: false });
function lvMenuSub() { $('ledSysLiveSub').textContent = window.LiveUI.menuSub(lvState(), lvSt, window.LiveUI.placeName(lvCfgCache)); $('ledSysLive').classList.toggle('on', !!lvState().running); lampDraw(); }
async function lvPoll() { try { const s = await bridge.call('liveState'); lvSt = s && typeof s === 'object' ? s : null; } catch (e) { lvSt = null; } lvMenuSub(); if (lvDlg) lvDlg.draw(); }
function lvStartTick() { clearInterval(lvTimer); lvTimer = setInterval(lvPoll, 1000); lvPoll(); }
function lvOnEnd(info) {
  clearInterval(lvTimer); lvTimer = 0; lvSt = null;
  if (lvModeStop && info && info.why === 'user') info = Object.assign({}, info, { why: 'mode' });
  lvModeStop = false; lvNoAudio = false;
  const t = window.LiveUI.endText(info); lvLastMsg = t; toast(t.text, 7000);
  lvMenuSub(); if (lvDlg) lvDlg.draw();
  if (window.__alHooks) window.__alHooks.live(info);   // UX.7b
}
function lvOnMode(m) { if (m !== 'FULL' && lvState().running) { lvModeStop = true; lvGet().stop().catch(() => {}); } }
function openLiveDialog() {
  const root = $('modal');
  if (!root.hidden) return;
  const U = window.LiveUI, prevFocus = document.activeElement;
  let cfg = lvCfgCache || { kbps: 4500, mbps: 4.5, fps: 30, ffmpeg: '', hasKey: false, canEncrypt: true, target: 'youtube', customUrl: '', server: '' }, msg = '', msgKind = '', msgT = 0, saveQ = Promise.resolve(), chk = null;
  const dlg = document.createElement('div');
  dlg.className = 'dlg ardlg rcdlg pldlg'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-label', 'Phát trực tiếp');
  dlg.innerHTML =
    '<div class="arhead"><h2>Phát trực tiếp</h2><span class="arstate" data-r="state" aria-live="polite"></span></div>' +
    '<div class="lhint arhint">Phát <b>màn LED</b> kèm tiếng đang ra loa lên <b>YouTube</b>, <b>Facebook</b> hoặc một <b>máy chủ RTMP khác</b> (cần đang mở màn LED, có file <b>ffmpeg.exe</b> và <b>khoá luồng</b> của nơi phát). Đóng hộp này <b>không</b> dừng phát. Rời chế độ FULL thì tự dừng.</div>' +
    '<ul class="rcwarn" data-r="warn" aria-label="Lưu ý khi phát trực tiếp"></ul>' +
    '<div class="artool rcrow"><label class="arlbl">Phát lên <select class="arsel pltarget" data-r="target" aria-label="Nơi phát trực tiếp"></select></label></div>' +
    '<div class="artool rcrow" data-r="urlrow" hidden><span class="arlbl">Máy chủ</span><input type="text" class="plkey plurl" data-r="url" autocomplete="off" spellcheck="false" maxlength="200" placeholder="rtmps://máy-chủ:443/đường-dẫn (không gồm khoá)" aria-label="Địa chỉ máy chủ RTMP (không gồm khoá luồng)"><button class="dbtn" data-r="saveurl">LƯU ĐỊA CHỈ</button><button class="dbtn" data-r="clearurl" title="Xoá địa chỉ máy chủ đã lưu">Xoá địa chỉ</button></div>' +
    '<div class="artool rcrow" data-r="urlstaterow" hidden><span class="rchint plkeystate" data-r="urlstate"></span></div>' +
    '<div class="artool rcrow"><span class="arlbl" data-r="keylbl">Khoá luồng</span><input type="password" class="plkey" data-r="key" autocomplete="off" spellcheck="false" maxlength="300" placeholder="Dán khoá luồng YouTube vào đây" aria-label="Khoá luồng YouTube (bí mật)"><button class="dbtn" data-r="savekey">LƯU KHOÁ</button><button class="dbtn" data-r="clearkey" title="Xoá khoá luồng đã lưu">Xoá khoá</button></div>' +
    '<div class="artool rcrow"><span class="rchint plkeystate" data-r="keystate"></span></div>' +
    '<div class="artool rcrow"><span class="rchint" data-r="keyhelp"></span></div>' +
    '<div class="artool rcrow"><label class="arlbl">Chất lượng <input type="number" class="rcnum" data-r="mbps" min="0.5" max="20" step="0.5" aria-label="Chất lượng video, megabit mỗi giây (0,5 đến 20)"> Mbps</label><label class="arlbl">Khung hình <select class="arsel plfps" data-r="fps" aria-label="Số khung hình mỗi giây"></select> /giây</label></div>' +
    '<div class="artool rcrow"><span class="rchint" data-r="hint"></span></div>' +
    '<div class="artool rcrow"><span class="arlbl">ffmpeg</span><span class="rcdir" data-r="ff"></span><button class="dbtn" data-r="ffpick">Chọn…</button><button class="dbtn" data-r="ffreset" title="Về cách tự tìm (thư mục bin, rồi PATH)">Tự tìm</button><button class="dbtn" data-r="ffcheck" title="Dò ffmpeg: có H.264 và AAC không">Kiểm tra</button></div>' +
    '<div class="artool rcrow"><span class="rchint" data-r="ffstate"></span></div>' +
    '<div class="rchint plstats" data-r="stats" aria-live="off"></div>' +
    '<div class="rchint plload" data-r="load" aria-live="polite"></div>' +
    '<div class="bstat arstat"></div><div class="dbtns"></div>';
  const q = s2 => dlg.querySelector(s2), mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const stateEl = q('[data-r="state"]'), warnEl = q('[data-r="warn"]'), keyIn = q('[data-r="key"]'), targetSel = q('[data-r="target"]'), urlRow = q('[data-r="urlrow"]'), urlIn = q('[data-r="url"]'), saveUrlBtn = q('[data-r="saveurl"]'), clearUrlBtn = q('[data-r="clearurl"]'), urlStateRow = q('[data-r="urlstaterow"]'), urlStateEl = q('[data-r="urlstate"]'), keyLblEl = q('[data-r="keylbl"]'), keyHelpEl = q('[data-r="keyhelp"]'), saveKeyBtn = q('[data-r="savekey"]'), clearKeyBtn = q('[data-r="clearkey"]'), keyStateEl = q('[data-r="keystate"]');
  const mbpsIn = q('[data-r="mbps"]'), fpsSel = q('[data-r="fps"]'), hintEl = q('[data-r="hint"]'), ffEl = q('[data-r="ff"]'), ffPick = q('[data-r="ffpick"]'), ffReset = q('[data-r="ffreset"]'), ffCheck = q('[data-r="ffcheck"]');
  const ffStateEl = q('[data-r="ffstate"]'), statsEl = q('[data-r="stats"]'), loadEl = q('[data-r="load"]'), stat = q('.arstat');
  const goBtn = mk('button', 'dbtn primary', 'BẮT ĐẦU PHÁT'), closeBtn = mk('button', 'dbtn', 'ĐÓNG');
  goBtn.dataset.r = 'go'; closeBtn.dataset.r = 'close'; q('.dbtns').append(goBtn, closeBtn);
  for (const t of U.TARGETS) { const o = document.createElement('option'); o.value = t.id; o.textContent = t.name; targetSel.appendChild(o); }
  for (const f of U.FPS_LIST) { const o = document.createElement('option'); o.value = String(f); o.textContent = String(f); fpsSel.appendChild(o); }

  const setMsg = (t, kind) => { clearTimeout(msgT); msg = t || ''; msgKind = kind || ''; draw(); if (msg) msgT = setTimeout(() => { msg = ''; msgKind = ''; draw(); }, 7000); };
  const focused = el => document.activeElement === el;
  function draw() {
    const ls = lvState(), run = !!ls.running, sx = U.stateText(ls, lvSt, lvBusy, U.placeName(cfg));
    stateEl.textContent = sx.text; stateEl.dataset.kind = sx.kind;
    goBtn.textContent = run ? 'DỪNG PHÁT' : 'BẮT ĐẦU PHÁT'; goBtn.classList.toggle('primary', !run); goBtn.setAttribute('aria-pressed', String(run)); goBtn.disabled = lvBusy;
    goBtn.title = run ? 'Dừng phát trực tiếp (YouTube nhận đóng luồng sạch)' : 'Bắt đầu phát màn LED lên YouTube (cần đang mở màn LED)';
    warnEl.textContent = ''; for (const w of U.warnings({ noAudio: run && lvNoAudio, target: U.targetOf(cfg) })) warnEl.appendChild(mk('li', '', w));
    const ks = U.keyState(cfg); keyStateEl.textContent = ks.text; keyStateEl.dataset.kind = ks.kind;
    const lock = run || lvBusy, cu = U.needsUrl(cfg);
    targetSel.value = U.targetOf(cfg); targetSel.disabled = lock; targetSel.title = lock ? 'Đang phát: dừng phát rồi mới đổi nơi phát' : '';
    urlRow.hidden = !cu; urlStateRow.hidden = !cu; urlIn.disabled = lock; saveUrlBtn.disabled = lock; clearUrlBtn.disabled = lock || !cfg.customUrl; clearUrlBtn.hidden = !cfg.customUrl;
    if (!focused(urlIn)) urlIn.value = cfg.customUrl || '';
    const us = U.urlState(cfg); urlStateEl.textContent = us.text; urlStateEl.dataset.kind = us.kind;
    keyLblEl.textContent = U.keyLabel(cfg); keyIn.placeholder = U.keyPlaceholder(cfg); keyIn.setAttribute('aria-label', U.keyAria(cfg)); keyHelpEl.textContent = U.keyHelp(cfg);
    keyIn.disabled = lock; saveKeyBtn.disabled = lock; clearKeyBtn.disabled = lock || !cfg.hasKey; clearKeyBtn.hidden = !cfg.hasKey;
    saveKeyBtn.title = lock ? 'Đang phát: dừng phát rồi mới đổi khoá luồng' : 'Mã hoá và lưu khoá luồng (không hiện lại)';
    if (!focused(mbpsIn)) mbpsIn.value = U.fmtMbps(cfg.mbps != null ? cfg.mbps : cfg.kbps / 1000).replace(',', '.');
    fpsSel.value = String(cfg.fps);
    hintEl.textContent = U.uploadHint(focused(mbpsIn) ? mbpsIn.value : cfg.mbps);
    ffEl.textContent = U.ffLine(cfg); ffEl.title = cfg.ffmpeg || ''; ffReset.hidden = !cfg.ffmpeg;
    ffPick.disabled = lock; ffReset.disabled = lock; ffPick.title = lock ? 'Đang phát: dừng phát rồi mới đổi ffmpeg' : '';
    if (chk) { const ct = U.ffCheckText(chk); ffStateEl.textContent = ct.text; ffStateEl.dataset.kind = ct.kind; } else { ffStateEl.textContent = ''; ffStateEl.dataset.kind = ''; }
    statsEl.textContent = run ? U.statLine(lvSt) : '';
    const ln = run ? U.loadNote(lvSt) : null; loadEl.textContent = ln ? ln.text : ''; loadEl.dataset.kind = ln ? ln.kind : '';
    let line = msg, kind = msgKind;
    if (!line && !run && lvLastMsg) { line = lvLastMsg.text; kind = lvLastMsg.kind === 'bad' ? 'bad' : 'ok'; }
    stat.textContent = line; stat.title = line; stat.className = 'bstat arstat' + (kind === 'bad' ? ' lv-bad' : kind === 'ok' ? ' lv-ok' : '');
  }
  lvDlg = { draw };
  function applyCfg(r) { if (r && typeof r === 'object' && r.limits) { cfg = { kbps: r.kbps, mbps: r.mbps, fps: r.fps, ffmpeg: r.ffmpeg || '', hasKey: !!r.hasKey, canEncrypt: r.canEncrypt !== false, target: U.targetOf(r), customUrl: typeof r.customUrl === 'string' ? r.customUrl : '', server: typeof r.server === 'string' ? r.server : '' }; lvCfgCache = cfg; lvMenuSub(); } }
  function saveNums() {
    const mb = U.normMbps(mbpsIn.value, cfg.mbps), fp = U.normFps(fpsSel.value, cfg.fps);
    mbpsIn.value = String(mb); cfg = Object.assign({}, cfg, { mbps: mb, kbps: Math.round(mb * 1000), fps: fp }); lvCfgCache = cfg; draw();
    saveQ = saveQ.then(() => bridge.call('setLive', [{ mbps: mb, fps: fp }])).then(r => { applyCfg(r); draw(); }).catch(() => setMsg('Không lưu được cài đặt Phát trực tiếp', 'bad'));
    return saveQ;
  }
  mbpsIn.onchange = () => { saveNums(); if (lvState().running) setMsg('Chất lượng mới áp dụng từ lần phát sau', 'ok'); };
  fpsSel.onchange = () => { saveNums(); if (lvState().running) setMsg('Số khung hình mới áp dụng từ lần phát sau', 'ok'); };
  mbpsIn.oninput = () => { hintEl.textContent = U.uploadHint(mbpsIn.value); };

  targetSel.onchange = async () => {
    const want = targetSel.value;
    try { const r = await bridge.call('liveSetTarget', [want]); if (r && r.ok) { applyCfg(r); setMsg('Sẽ phát lên ' + U.targetName(cfg), 'ok'); } else { setMsg(U.targetFailText(r && r.why), 'bad'); draw(); } }
    catch (e) { setMsg(U.targetFailText('x'), 'bad'); draw(); }
  };
  async function saveUrl() {
    const text = U.normUrlInput(urlIn.value);
    if (!text) { setMsg(U.urlFailText(urlIn.value.trim() ? 'bad' : 'empty'), 'bad'); return; }
    try { const r = await bridge.call('liveSetCustomUrl', [text]); if (r && r.ok) { urlIn.value = ''; applyCfg(r); setMsg('Đã lưu địa chỉ máy chủ RTMP', 'ok'); } else setMsg(U.urlFailText(r && r.why), 'bad'); }
    catch (e) { setMsg(U.urlFailText('x'), 'bad'); }
  }
  saveUrlBtn.onclick = saveUrl;
  urlIn.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); saveUrl(); } };
  clearUrlBtn.onclick = async () => {
    try { const r = await bridge.call('liveClearCustomUrl'); if (r && r.ok) { urlIn.value = ''; applyCfg(r); setMsg('Đã xoá địa chỉ máy chủ', 'ok'); } else setMsg(U.urlFailText(r && r.why), 'bad'); } catch (e) { setMsg(U.urlFailText('x'), 'bad'); }
  };

  async function saveKey() {
    const text = keyIn.value; keyIn.value = '';                                   // xoá khỏi ô NGAY: khoá chỉ còn trong biến cục bộ tới khi gửi xong
    if (!text.trim()) { setMsg(U.keyFailText('empty'), 'bad'); return; }
    try { const r = await bridge.call('liveSetKey', [text]); if (r && r.ok) { applyCfg(r); setMsg('Đã lưu khoá luồng (mã hoá). Khoá không hiển thị lại.', 'ok'); } else setMsg(U.keyFailText(r && r.why), 'bad'); }
    catch (e) { setMsg(U.keyFailText('fail'), 'bad'); }
  }
  saveKeyBtn.onclick = saveKey;
  keyIn.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); saveKey(); } };
  clearKeyBtn.onclick = async () => {
    try { const r = await bridge.call('liveClearKey'); if (r && r.ok) { applyCfg(r); setMsg('Đã xoá khoá luồng', 'ok'); } else setMsg(U.keyFailText(r && r.why), 'bad'); } catch (e) { setMsg(U.keyFailText('fail'), 'bad'); }
  };
  ffPick.onclick = async () => {
    try { const r = await bridge.call('livePickFfmpeg'); if (r && r.ok) { applyCfg(r); chk = null; setMsg('Đã chọn ffmpeg', 'ok'); runCheck(); } else if (r && r.why && r.why !== 'cancel') setMsg(U.ffFailText(r.why), 'bad'); else draw(); }
    catch (e) { setMsg(U.ffFailText('x'), 'bad'); }
  };
  ffReset.onclick = async () => { try { const r = await bridge.call('liveResetFfmpeg'); if (r && r.ok) { applyCfg(r); chk = null; setMsg('Về cách tự tìm ffmpeg', 'ok'); } else setMsg(U.ffFailText(r && r.why), 'bad'); } catch (e) { setMsg(U.ffFailText('x'), 'bad'); } };
  async function runCheck() { try { chk = await bridge.call('liveCheck'); } catch (e) { chk = null; } draw(); }
  ffCheck.onclick = () => { ffStateEl.textContent = 'Đang dò ffmpeg…'; runCheck(); };

  goBtn.onclick = async () => {
    if (lvBusy) return;
    setMsg(''); lvLastMsg = null;
    try {
      if (lvState().running) { await lvGet().stop(); return; }
      await saveNums();                                                           // Mbps / khung hình vừa chọn phải tới main trước khi bắt đầu (liveStart đọc lại từ main)
      const g = U.startGuard(cfg); if (g) { setMsg(U.startFailText({ why: g }, cfg), 'bad'); return; }
      lvBusy = true; draw();
      const r = await lvGet().start();
      lvBusy = false;
      if (!r || r.ok === false) { setMsg(U.startFailText(r, cfg), 'bad'); return; }
      lvNoAudio = r.audio === false; lvStartTick(); draw();
    } catch (e) { lvBusy = false; setMsg('Không bắt đầu được phát trực tiếp', 'bad'); }
  };

  const onKey = e => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); const a = document.activeElement; if (a && dlg.contains(a) && a.blur) a.blur(); close(); };
  function close() {
    clearTimeout(msgT); keyIn.value = ''; urlIn.value = ''; lvDlg = null; document.removeEventListener('keydown', onKey, true);
    root.hidden = true; root.innerHTML = ''; dialogs = Math.max(0, dialogs - 1); lastControlAt = Date.now();
    if (prevFocus && prevFocus.isConnected) prevFocus.focus();
  }
  closeBtn.onclick = close;
  document.addEventListener('keydown', onKey, true);
  root.innerHTML = ''; root.appendChild(dlg); root.hidden = false; dialogs++;
  draw(); setTimeout(() => (cfg.hasKey ? goBtn : keyIn).focus(), 0);
  bridge.call('getLive').then(r => { if (lvDlg) { applyCfg(r); draw(); } }).catch(() => {});
  if (lvState().running) lvPoll();
}
$('ledSysLive').onclick = () => { closeLedMenu(); openLiveDialog(); };

// ------------------------------------------------------------------ bảng hiệu ứng âm thanh riêng: cửa sổ quản lý
// Thêm file (nút hoặc kéo thả), đổi tên, biểu tượng, âm lượng riêng, nghe thử, xoá, sắp xếp (kéo ≡ hoặc nút ▲▼).
const SFX_MAX = 40; // phải khớp MAX_ITEMS trong main/sfx.js
const SFX_EMOJI = ['👏', '🎉', '🎊', '🥳', '🎂', '🍰', '🎈', '🎁', '🍾', '🥂', '💐', '💍', '👰', '🤵', '❤️', '💕', '😍', '😂', '🔥', '⭐', '🎵', '🎤', '🥁', '🎺', '📣', '🔔', '🚨', '👍', '🙌', '💃', '🕺', '🔊'];
let sfxDlg = null; // đang mở cửa sổ quản lý: { addPaths(paths), setList(list) }
let sfxItems = [];  // bản sao danh sách hiệu ứng (theo đúng thứ tự trong bảng) để phím 1–9 phát nhanh
bridge.on('sfx-list', l => { sfxItems = Array.isArray(l) ? l : []; if (sfxDlg) sfxDlg.setList(l); });

/** Phím 1–9: phát hiệu ứng thứ n trong bảng. Hiện tên ở giữa dưới màn hình cho MC biết đã bấm trúng. */
async function sfxKey(n) {
  const it = sfxItems[n - 1];
  if (!it) { toast('Chưa có hiệu ứng số ' + n + ' (thêm ở nút Hiệu Ứng Riêng)'); return; }
  const ok = await bridge.call('sfxPlay', [it.id]);
  if (ok) { toast(n + ' · ' + it.icon + ' ' + it.name); return; }
  try { sfxItems = await bridge.call('sfxList'); } catch (e) { /* giữ bản cũ */ }
  const now = sfxItems.find(x => x.id === it.id);
  if (!now) toast('Hiệu ứng số ' + n + ' đã bị xoá');
  else if (now.missing) toast('Không phát được "' + now.name + '": file đã bị xoá hoặc di chuyển');
  // còn lại: bấm dội trong 150ms, bỏ qua lặng lẽ
}

function openSfxDialog() {
  const root = $('modal');
  if (!root.hidden) return;
  const prevFocus = document.activeElement;
  let items = [], msg = '', pickIcon = null, delId = null, delT = null, dragId = null;
  const dlg = document.createElement('div');
  dlg.className = 'dlg sdlg'; dlg.setAttribute('role', 'dialog');
  dlg.innerHTML =
    '<h2>Hiệu ứng âm thanh của bạn</h2>' +
    '<div class="ltool"><button class="dbtn" data-r="add">+ Thêm file…</button><button class="dbtn" data-r="stop" title="Dừng mọi hiệu ứng đang phát (trên TV và trên máy tính)">■ Dừng hết</button>' +
    '<button class="dbtn" data-r="duck" title="Khi một hiệu ứng đang phát, nhạc nền tự nhỏ lại rồi trở lại. Mức hạ giống nút MC (chỉnh trong Cài đặt)"></button></div>' +
    '<div class="lhint shint">Phím <b>1–9</b> trên máy tính phát 9 hiệu ứng đầu · kéo thả file nhạc vào đây để thêm · kéo ≡ để sắp xếp · tối đa ' + SFX_MAX + ' nút · ▶ nghe thử chỉ phát trên máy tính</div>' +
    '<div class="slist"></div><div class="bstat"></div><div class="dbtns"></div>';
  const q = s => dlg.querySelector(s);
  const listEl = q('.slist'), stat = q('.bstat'), addBtn = q('[data-r="add"]');

  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const sbtn = (k, label, title, on, cls) => { const b = mk('button', 'sbtn' + (cls ? ' ' + cls : ''), label); b.dataset.k = k; b.title = title; b.setAttribute('aria-label', title); b.onclick = on; return b; };
  const setMsg = t => { msg = t; drawStat(); };
  const apply = r => { if (!r) return; const i = items.findIndex(x => x.id === r.id); if (i >= 0) items[i] = { ...items[i], ...r }; drawStat(); };

  function drawStat() {
    const miss = items.filter(x => x.missing).length;
    stat.textContent = msg || (items.length + ' / ' + SFX_MAX + ' hiệu ứng' + (miss ? ' · ' + miss + ' file không còn trên máy (màu đỏ)' : ''));
    addBtn.disabled = items.length >= SFX_MAX;
  }

  async function preview(id) {
    let m = null;
    try { m = await bridge.call('sfxPreview', [id]); } catch (e) { /* bỏ qua */ }
    if (!m) { setMsg('Không phát được: file đã bị xoá hoặc di chuyển'); return; }
    previewSfx.stopAll(); previewSfx.play(m);
  }

  async function move(id, to) {
    const i = items.findIndex(x => x.id === id);
    if (i < 0 || to < 0 || to >= items.length || to === i) return;
    const [it] = items.splice(i, 1); items.splice(to, 0, it);   // đổi ngay trên màn hình, rồi mới báo tiến trình chính
    draw();
    await bridge.call('sfxMove', [id, to]);
  }

  function draw() {
    const ae = document.activeElement;
    const keep = ae && listEl.contains(ae) && ae.closest('.srow') ? [ae.closest('.srow').dataset.id, ae.dataset.k] : null;
    listEl.textContent = '';
    if (!items.length) { listEl.appendChild(mk('div', 'empty', 'Chưa có hiệu ứng nào.\nBấm "Thêm file" hoặc kéo thả file vỗ tay, reo hò, lời mời cô dâu chú rể... vào đây.')); return; }
    items.forEach((it, i) => {
      const row = mk('div', 'srow' + (it.missing ? ' miss' : '')); row.dataset.id = it.id;
      const num = mk('span', 'snum', i < 9 ? String(i + 1) : ''); if (i < 9) num.title = 'Bấm phím ' + (i + 1) + ' trên máy tính để phát';
      const grip = mk('span', 'sgrip', '≡'); grip.title = 'Kéo để đổi thứ tự';
      grip.onmousedown = () => { row.draggable = true; }; grip.onmouseup = () => { row.draggable = false; };
      row.addEventListener('dragstart', e => { dragId = it.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/x-sfx', it.id); row.classList.add('drag'); });
      row.addEventListener('dragend', () => { row.draggable = false; dragId = null; listEl.querySelectorAll('.above,.below,.drag').forEach(r => r.classList.remove('above', 'below', 'drag')); });
      row.addEventListener('dragover', e => {
        if (!dragId) return;
        e.preventDefault();
        const rc = row.getBoundingClientRect(), up = e.clientY < rc.top + rc.height / 2;
        listEl.querySelectorAll('.above,.below').forEach(r => r.classList.remove('above', 'below'));
        row.classList.add(up ? 'above' : 'below');
      });
      row.addEventListener('drop', e => {
        if (!dragId) return;
        e.preventDefault();
        const rc = row.getBoundingClientRect(), up = e.clientY < rc.top + rc.height / 2;
        const from = items.findIndex(x => x.id === dragId), pos = up ? i : i + 1;
        const id = dragId; dragId = null;
        move(id, pos > from ? pos - 1 : pos);
      });

      const ib = mk('button', 'sicon' + (pickIcon === it.id ? ' sel' : ''), it.icon); ib.dataset.k = 'icon'; ib.title = 'Đổi biểu tượng'; ib.setAttribute('aria-label', 'Đổi biểu tượng của ' + it.name);
      ib.onclick = () => { pickIcon = pickIcon === it.id ? null : it.id; draw(); };

      const nm = mk('input', 'sname'); nm.type = 'text'; nm.value = it.name; nm.maxLength = 24; nm.dataset.k = 'name'; nm.spellcheck = false; nm.autocomplete = 'off';
      nm.title = it.missing ? 'Không tìm thấy file: ' + it.file : it.file; nm.setAttribute('aria-label', 'Tên hiệu ứng');
      nm.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); nm.blur(); } };
      nm.onchange = async () => { const r = await bridge.call('sfxUpdate', [it.id, { name: nm.value }]); apply(r); if (r) nm.value = r.name; };

      const vol = mk('input', 'svol'); vol.type = 'range'; vol.min = 0; vol.max = 100; vol.step = 1; vol.value = it.vol; vol.dataset.k = 'vol'; vol.setAttribute('aria-label', 'Âm lượng của ' + it.name);
      const vl = mk('span', 'svl', it.vol + '%');
      vol.oninput = () => { vl.textContent = vol.value + '%'; };
      vol.onchange = async () => { const r = await bridge.call('sfxUpdate', [it.id, { vol: Number(vol.value) }]); apply(r); if (r && !it.missing) preview(it.id); };

      const pl = sbtn('play', '▶', 'Nghe thử (chỉ phát trên máy tính)', () => preview(it.id), 'red'); pl.disabled = !!it.missing;
      const up = sbtn('up', '▲', 'Đưa lên', () => move(it.id, i - 1)); up.disabled = i === 0;
      const dn = sbtn('down', '▼', 'Đưa xuống', () => move(it.id, i + 1)); dn.disabled = i === items.length - 1;
      const armed = delId === it.id;
      const del = sbtn('del', armed ? 'Xoá?' : '✕', armed ? 'Bấm lần nữa để xoá' : 'Xoá hiệu ứng này (không xoá file trên máy)', async () => {
        if (!armed) { delId = it.id; clearTimeout(delT); delT = setTimeout(() => { delId = null; draw(); }, 3000); draw(); return; }
        clearTimeout(delT); delId = null;
        const ok = await bridge.call('sfxRemove', [it.id]);
        if (ok) { items = items.filter(x => x.id !== it.id); if (pickIcon === it.id) pickIcon = null; draw(); setMsg('Đã xoá "' + it.name + '" (file trên máy vẫn còn)'); }
      }, armed ? 'warn' : '');

      row.append(num, grip, ib, nm, vol, vl, pl, up, dn, del);
      listEl.appendChild(row);

      if (pickIcon === it.id) {
        const pk = mk('div', 'spick');
        const choose = async ic => { pickIcon = null; const r = await bridge.call('sfxUpdate', [it.id, { icon: ic }]); apply(r); draw(); };
        SFX_EMOJI.forEach(ic => { const b = mk('button', '', ic); b.onclick = () => choose(ic); pk.appendChild(b); });
        const ci = mk('input'); ci.type = 'text'; ci.placeholder = 'Hoặc gõ emoji khác (Win + .) rồi Enter'; ci.setAttribute('aria-label', 'Emoji tuỳ chọn');
        ci.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); if (ci.value.trim()) choose(ci.value); } };
        pk.appendChild(ci);
        listEl.appendChild(pk);
      }
    });
    if (keep) { const t = listEl.querySelector('.srow[data-id="' + keep[0] + '"] [data-k="' + keep[1] + '"]'); if (t && !t.disabled) t.focus(); }
  }

  function reportAdd(r) {
    if (!r) return '';
    const parts = [];
    if (r.added && r.added.length) parts.push('Đã thêm ' + r.added.length + ' hiệu ứng');
    if (r.skipped) parts.push(r.skipped + ' file bị bỏ qua (không phải file âm thanh, đã có sẵn, hoặc không đọc được)');
    if (r.full) parts.push('bảng đã đủ ' + SFX_MAX + ' nút');
    if (r.limited) parts.push(r.limited + ' file chưa thêm vì bản Free đã đủ hiệu ứng');
    return parts.join(' · ');
  }
  async function reload(note) {
    try { items = await bridge.call('sfxList'); } catch (e) { items = []; note = 'Không đọc được danh sách: ' + e.message; }
    msg = note || ''; draw(); drawStat();
  }
  async function addPaths(paths) { const r = await bridge.call('sfxAdd', [paths]); await reload(reportAdd(r)); }

  addBtn.onclick = async () => { const r = await bridge.call('sfxPickFiles'); await reload(reportAdd(r)); };
  q('[data-r="stop"]').onclick = () => { bridge.call('sfxStopAll'); };
  const duckBtn = q('[data-r="duck"]');
  let duckOn = false;
  const drawDuck = () => { duckBtn.textContent = 'Tự hạ nhạc khi hiệu ứng phát: ' + (duckOn ? 'BẬT' : 'TẮT'); duckBtn.classList.toggle('on', duckOn); };
  drawDuck();
  bridge.call('getSettings').then(s => { duckOn = !!s.sfxDuck; drawDuck(); }).catch(() => {});
  duckBtn.onclick = async () => { duckOn = !duckOn; drawDuck(); await bridge.call('setSetting', ['sfxDuck', duckOn]); };
  const close = () => {
    clearTimeout(delT); previewSfx.stopAll(); sfxDlg = null;
    document.removeEventListener('keydown', onKey, true);
    root.hidden = true; root.innerHTML = ''; dialogs = Math.max(0, dialogs - 1); lastControlAt = Date.now();
    if (prevFocus && prevFocus.isConnected) prevFocus.focus();
  };
  const onKey = e => {
    if (e.key !== 'Escape') return;
    e.preventDefault(); e.stopPropagation();
    const a = document.activeElement; if (a && dlg.contains(a) && a.blur) a.blur(); // chốt tên đang gõ dở trước khi đóng
    close();
  };
  q('.dbtns').appendChild(Object.assign(mk('button', 'dbtn', 'ĐÓNG'), { onclick: close }));
  sfxDlg = {
    addPaths,
    setList(l) {
      items = Array.isArray(l) ? l : [];
      const a = document.activeElement;
      if (a && listEl.contains(a) && a.tagName === 'INPUT') { drawStat(); return; } // đang gõ tên / kéo âm lượng: không vẽ lại kẻo mất con trỏ
      draw(); drawStat();
    }
  };
  document.addEventListener('keydown', onKey, true);
  root.innerHTML = ''; root.appendChild(dlg); root.hidden = false; dialogs++;
  draw(); drawStat();
  setTimeout(() => addBtn.focus(), 0);
  reload();
}
$('sfxBtn').onclick = openSfxDialog;

// ------------------------------------------------------------------ kịch bản (bộ bài): cửa sổ quản lý
// Trái: các bộ bài (mỗi buổi tiệc một bộ). Phải: các lá bài của bộ đang chọn.
// Tạo bộ trống / từ mẫu, nhân bản, đổi tên, biểu tượng, xoá 2 bước, sắp xếp bằng nút hoặc kéo ≡ (cả bộ lẫn lá).
const DECK_MAX = 30, CARD_MAX = 60; // phải khớp MAX_DECKS, MAX_CARDS trong main/decks.js
const DECK_EMOJI = ['🎬', '💒', '🎂', '👶', '🎉', '🥂', '🎤', '🎄', '🎓', '💐', '🏆', '🎁', '👰', '🤵', '🍰', '🎵', '📣', '⭐'];
const CARD_KIND = { empty: 'Ô trống', sfx: 'Hiệu ứng', local: 'Nhạc trong máy', yt: 'YouTube', banner: 'Chữ chào mừng', clip: 'Clip LED', tpl: 'Template' };
let deckDlg = null; // đang mở cửa sổ Kịch Bản: { setList(list) }

function openDeckDialog() {
  const root = $('modal');
  if (!root.hidden) return;
  const prevFocus = document.activeElement;
  let decks = [], selId = null, msg = '', pick = null, picker = null, armed = null, armT = null, drag = null, showTpl = false, templates = [];
  let mode = 'edit', live = { deckId: null, played: [], last: null, next: null }, liveMsg = { text: '', kind: '' }, liveBusy = false, liveScrolledTo = null, gridTop = 0; // chế độ dùng khi diễn ra buổi tiệc
  const dlg = document.createElement('div');
  dlg.className = 'dlg kdlg'; dlg.setAttribute('role', 'dialog'); dlg.tabIndex = -1;
  dlg.innerHTML =
    '<div class="kmanage"><h2>Kịch bản các buổi tiệc</h2>' +
    '<div class="lhint shint">Mỗi <b>bộ bài</b> là một buổi tiệc, mỗi <b>lá bài</b> là một việc cần làm trong buổi đó (đón khách, cắt bánh...) · kéo ≡ để sắp xếp · bấm ✕ hai lần để xoá</div>' +
    '<div class="kbody"><div class="kleft"><div class="ltool"><button class="dbtn" data-r="new">+ Bộ mới</button><button class="dbtn" data-r="tpl">Từ mẫu…</button></div>' +
    '<div class="ltool"><button class="dbtn" data-r="fromq" title="Biến các bài đang xếp trong hàng đợi (kể cả bài đang phát) thành một bộ bài mới, giữ đúng thứ tự">Lưu hàng đợi thành bộ</button></div>' +
    '<div class="ktpl" hidden></div><div class="klist kdecks"></div></div>' +
    '<div class="kright"></div></div></div><div class="klive" hidden></div><div class="bstat"></div><div class="dbtns"></div>';
  const q = s => dlg.querySelector(s);
  const manageEl = q('.kmanage'), liveEl = q('.klive'), decksEl = q('.kdecks'), rightEl = q('.kright'), tplEl = q('.ktpl'), stat = q('.bstat'), newBtn = q('[data-r="new"]'), tplBtn = q('[data-r="tpl"]'), fromqBtn = q('[data-r="fromq"]');

  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const sbtn = (k, label, title, on, cls) => { const b = mk('button', 'sbtn' + (cls ? ' ' + cls : ''), label); b.dataset.k = k; b.title = title; b.setAttribute('aria-label', title); b.onclick = on; return b; };
  const cur = () => decks.find(d => d.id === selId) || null;
  const setMsg = t => { msg = t; drawStat(); };
  const arm = key => { armed = key; clearTimeout(armT); armT = setTimeout(() => { armed = null; drawAll(); }, 3000); drawAll(); };
  const disarm = () => { clearTimeout(armT); armed = null; };

  function drawStat() {
    if (mode === 'live') { // chế độ dùng: dòng kết quả của lần bấm gần nhất
      stat.className = 'bstat' + (liveMsg.text ? ' lv-' + liveMsg.kind : '');
      stat.textContent = liveMsg.text || 'Space hoặc Enter: chạy lá kế tiếp · bấm vào một lá để chạy lá đó (bấm lại sẽ chạy lại) · phím 1–9, M, O vẫn dùng như ngoài màn hình chính';
      return;
    }
    stat.className = 'bstat';
    const d = cur(), miss = d ? d.cards.filter(c => c.missing).length : 0;
    stat.textContent = msg || (decks.length + ' / ' + DECK_MAX + ' bộ bài' + (d ? ' · bộ này ' + d.cards.length + ' / ' + CARD_MAX + ' lá' + (miss ? ' · ' + miss + ' lá bị mất file hoặc hiệu ứng (màu đỏ)' : '') : ''));
    newBtn.disabled = tplBtn.disabled = fromqBtn.disabled = decks.length >= DECK_MAX;
  }

  // ---- kéo thả sắp xếp: dùng chung cho bộ bài (kind 'deck') và lá bài (kind 'card')
  function sortable(row, kind, id, list, onDrop) {
    const grip = mk('span', 'sgrip', '≡'); grip.title = 'Kéo để đổi thứ tự';
    grip.onmousedown = () => { row.draggable = true; }; grip.onmouseup = () => { row.draggable = false; };
    row.addEventListener('dragstart', e => { drag = { kind, id }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/x-deck', id); row.classList.add('drag'); });
    row.addEventListener('dragend', () => { row.draggable = false; drag = null; dlg.querySelectorAll('.above,.below,.drag').forEach(r => r.classList.remove('above', 'below', 'drag')); });
    row.addEventListener('dragover', e => {
      if (!drag || drag.kind !== kind) return;
      e.preventDefault();
      const rc = row.getBoundingClientRect(), up = e.clientY < rc.top + rc.height / 2;
      list.querySelectorAll('.above,.below').forEach(r => r.classList.remove('above', 'below'));
      row.classList.add(up ? 'above' : 'below');
    });
    row.addEventListener('drop', e => {
      if (!drag || drag.kind !== kind) return;
      e.preventDefault();
      const rc = row.getBoundingClientRect(), up = e.clientY < rc.top + rc.height / 2;
      const dragged = drag.id; drag = null;
      onDrop(dragged, up);
    });
    return grip;
  }

  function iconPicker(emojis, onChoose) {
    const pk = mk('div', 'spick');
    emojis.forEach(ic => { const b = mk('button', '', ic); b.onclick = () => onChoose(ic); pk.appendChild(b); });
    const df = mk('button', 'kdef', 'Mặc định'); df.onclick = () => onChoose(''); pk.appendChild(df);
    const ci = mk('input'); ci.type = 'text'; ci.placeholder = 'Hoặc gõ emoji khác (Win + .) rồi Enter'; ci.setAttribute('aria-label', 'Emoji tuỳ chọn');
    ci.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); if (ci.value.trim()) onChoose(ci.value); } };
    pk.appendChild(ci);
    return pk;
  }

  // ---- danh sách bộ bài (cột trái)
  async function moveDeck(id, to) {
    const i = decks.findIndex(x => x.id === id);
    if (i < 0 || to < 0 || to >= decks.length || to === i) return;
    const [it] = decks.splice(i, 1); decks.splice(to, 0, it);
    drawAll();
    await bridge.call('deckMove', [id, to]);
  }
  function drawDecks() {
    const ae = document.activeElement;
    const keep = ae && decksEl.contains(ae) && ae.closest('.krow') ? [ae.closest('.krow').dataset.id, ae.dataset.k] : null;
    decksEl.textContent = '';
    if (!decks.length) { decksEl.appendChild(mk('div', 'empty', 'Chưa có bộ bài nào.\nBấm \"Bộ mới\" hoặc \"Từ mẫu\" (Đám cưới, Sinh nhật, Thôi nôi).')); return; }
    decks.forEach((d, i) => {
      const row = mk('div', 'krow' + (d.id === selId ? ' sel' : '')); row.dataset.id = d.id;
      const grip = sortable(row, 'deck', d.id, decksEl, (id, up) => { const from = decks.findIndex(x => x.id === id), pos = up ? i : i + 1; moveDeck(id, pos > from ? pos - 1 : pos); });
      const pickBtn = mk('span', 'kic', d.icon);
      const body = mk('button', 'kname', d.name); body.dataset.k = 'open'; body.title = 'Mở bộ bài này';
      body.onclick = () => { selId = d.id; pick = null; picker = null; disarm(); msg = ''; drawAll(); };
      const act = d.id === live.deckId ? mk('span', 'kact', '▶') : null; if (act) act.title = 'Bộ đang dùng';
      const cnt = mk('span', 'kcnt' + (d.missingCount ? ' bad' : ''), String(d.cards.length)); cnt.title = d.cards.length + ' lá bài' + (d.missingCount ? ', ' + d.missingCount + ' lá bị mất' : '');
      const up = sbtn('up', '▲', 'Đưa bộ bài lên', () => moveDeck(d.id, i - 1)); up.disabled = i === 0;
      const dn = sbtn('down', '▼', 'Đưa bộ bài xuống', () => moveDeck(d.id, i + 1)); dn.disabled = i === decks.length - 1;
      row.append(grip, pickBtn, body); if (act) row.appendChild(act); row.append(cnt, up, dn);
      decksEl.appendChild(row);
    });
    if (keep) { const t = decksEl.querySelector('.krow[data-id="' + keep[0] + '"] [data-k="' + keep[1] + '"]'); if (t && !t.disabled) t.focus(); }
  }

  // ---- các lá bài của bộ đang chọn (cột phải)
  async function moveCard(deckId, id, to) {
    const d = decks.find(x => x.id === deckId); if (!d) return;
    const i = d.cards.findIndex(x => x.id === id);
    if (i < 0 || to < 0 || to >= d.cards.length || to === i) return;
    const [it] = d.cards.splice(i, 1); d.cards.splice(to, 0, it);
    drawAll();
    await bridge.call('cardMove', [deckId, id, to]);
  }
  function drawRight() {
    const ae = document.activeElement;
    const keep = ae && rightEl.contains(ae) && ae.closest('.kcrow') ? [ae.closest('.kcrow').dataset.id, ae.dataset.k] : null;
    rightEl.textContent = '';
    const d = cur();
    if (!d) { rightEl.appendChild(mk('div', 'empty', decks.length ? 'Chọn một bộ bài ở bên trái.' : '')); return; }
    if (picker) { drawPicker(d); return; }

    // đầu bộ bài: biểu tượng, tên, nhân bản, xoá
    const head = mk('div', 'khead');
    const ib = mk('button', 'sicon' + (pick && pick.k === 'deck' ? ' sel' : ''), d.icon); ib.dataset.k = 'dicon'; ib.title = 'Đổi biểu tượng bộ bài'; ib.setAttribute('aria-label', 'Đổi biểu tượng của bộ ' + d.name);
    ib.onclick = () => { pick = pick && pick.k === 'deck' ? null : { k: 'deck', id: d.id }; drawRight(); };
    const nm = mk('input', 'sname'); nm.type = 'text'; nm.value = d.name; nm.maxLength = 40; nm.dataset.k = 'dname'; nm.spellcheck = false; nm.autocomplete = 'off'; nm.setAttribute('aria-label', 'Tên bộ bài');
    nm.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); nm.blur(); } };
    nm.onchange = async () => { const r = await bridge.call('deckUpdate', [d.id, { name: nm.value }]); if (r) nm.value = r.name; };
    const dup = mk('button', 'dbtn', 'Nhân bản'); dup.dataset.k = 'ddup'; dup.title = 'Tạo bản sao của cả bộ bài này'; dup.disabled = decks.length >= DECK_MAX;
    dup.onclick = async () => { const r = await bridge.call('deckDuplicate', [d.id]); if (r && r.deck) { selId = r.deck.id; pick = null; await reload('Đã nhân bản thành \"' + r.deck.name + '\"'); } else setMsg(r && r.reason === 'FREE' ? r.message : 'Không nhân bản được: đã đủ ' + DECK_MAX + ' bộ bài'); };
    const dArmed = armed === 'd:' + d.id;
    const del = mk('button', 'dbtn' + (dArmed ? ' primary' : ''), dArmed ? 'Xoá bộ?' : 'Xoá bộ'); del.dataset.k = 'ddel'; del.title = dArmed ? 'Bấm lần nữa để xoá cả bộ bài' : 'Xoá cả bộ bài này (không xoá file nhạc trên máy)';
    del.onclick = async () => {
      if (!dArmed) { arm('d:' + d.id); return; }
      disarm();
      const name = d.name, i0 = decks.findIndex(x => x.id === d.id); // tính vị trí trước: danh sách mới có thể được đẩy về trước khi lệnh trả kết quả
      const ok = await bridge.call('deckRemove', [d.id]);
      if (ok) { decks = decks.filter(x => x.id !== d.id); selId = decks.length ? decks[Math.max(0, Math.min(i0, decks.length - 1))].id : null; pick = null; drawAll(); setMsg('Đã xoá bộ \"' + name + '\"'); }
    };
    const isAct = d.id === live.deckId;
    const use = mk('button', 'dbtn primary', isAct ? '▶ Mở chế độ dùng' : '▶ Dùng bộ này'); use.dataset.k = 'duse'; use.disabled = !d.cards.length;
    use.title = d.cards.length ? 'Mở các lá bài thành lưới nút lớn để dùng khi buổi tiệc diễn ra (Space / Enter chạy lá kế tiếp)' : 'Bộ bài chưa có lá nào';
    use.onclick = () => enterLive(d.id);
    head.append(ib, nm, use, dup, del);
    rightEl.appendChild(head);
    if (pick && pick.k === 'deck') rightEl.appendChild(iconPicker(DECK_EMOJI.concat(SFX_EMOJI.filter(e => !DECK_EMOJI.includes(e))), async ic => { pick = null; await bridge.call('deckUpdate', [d.id, { icon: ic }]); }));

    // lá bài
    const tool = mk('div', 'ltool');
    const add = mk('button', 'dbtn', '+ Thêm ô trống'); add.dataset.k = 'cadd'; add.disabled = d.cards.length >= CARD_MAX; add.title = 'Thêm một lá bài có tên nhưng chưa gán nhạc';
    add.onclick = async () => {
      const r = await bridge.call('cardAdd', [d.id, { type: 'empty', label: 'Ô mới' }]);
      if (r && r.card) { pick = null; await reload(''); const inp = rightEl.querySelector('.kcrow[data-id="' + r.card.id + '"] input.sname'); if (inp) { inp.focus(); inp.select(); } }
      else setMsg(r && r.reason === 'FULL' ? 'Bộ bài đã đủ ' + CARD_MAX + ' lá' : 'Không thêm được lá bài');
    };
    const more = mk('button', 'dbtn primary', '+ Thêm lá bài…'); more.dataset.k = 'cpick'; more.disabled = d.cards.length >= CARD_MAX; more.title = 'Chọn hiệu ứng, nhạc trong máy, bài Yêu thích hoặc chữ chào mừng để thêm vào bộ bài';
    more.onclick = () => openPicker(null);
    const qall = mk('button', 'dbtn', 'Nạp cả bộ vào hàng đợi'); qall.dataset.k = 'cqueue';
    const hasMusic = d.cards.some(c => c.type === 'local' || c.type === 'yt');
    qall.disabled = !hasMusic;
    qall.title = hasMusic ? 'Đưa các lá nhạc trong máy và YouTube vào hàng đợi theo đúng thứ tự lá bài (hiệu ứng, chữ và ô trống được bỏ qua)' : 'Bộ bài chưa có lá nhạc nào';
    qall.onclick = async () => { const r = await bridge.call('deckQueueAll', [d.id]); setMsg(r && r.msg ? r.msg : 'Không nạp được'); };
    tool.append(more, add, qall);
    rightEl.appendChild(tool);

    const list = mk('div', 'klist kcards');
    rightEl.appendChild(list);
    if (!d.cards.length) list.appendChild(mk('div', 'empty', 'Bộ bài này chưa có lá bài nào.\nBấm \"Thêm ô trống\" để tạo từng việc cần làm, ví dụ Đón khách, Cắt bánh, Mời rượu.'));
    d.cards.forEach((c, i) => {
      const row = mk('div', 'kcrow' + (c.missing ? ' miss' : '')); row.dataset.id = c.id;
      const num = mk('span', 'snum', String(i + 1));
      const grip = sortable(row, 'card', c.id, list, (id, up) => { const from = d.cards.findIndex(x => x.id === id), pos = up ? i : i + 1; moveCard(d.id, id, pos > from ? pos - 1 : pos); });
      const cb = mk('button', 'sicon' + (pick && pick.k === 'card' && pick.id === c.id ? ' sel' : ''), c.icon); cb.dataset.k = 'icon'; cb.title = 'Đổi biểu tượng'; cb.setAttribute('aria-label', 'Đổi biểu tượng của ' + c.label);
      cb.onclick = () => { pick = pick && pick.k === 'card' && pick.id === c.id ? null : { k: 'card', id: c.id }; drawRight(); };
      const ln = mk('input', 'sname'); ln.type = 'text'; ln.value = c.label; ln.maxLength = 30; ln.dataset.k = 'name'; ln.spellcheck = false; ln.autocomplete = 'off'; ln.setAttribute('aria-label', 'Tên lá bài');
      ln.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ln.blur(); } };
      ln.onchange = async () => { const r = await bridge.call('cardUpdate', [d.id, c.id, { label: ln.value }]); if (r) ln.value = r.label; };
      const kind = mk('button', 'kkind' + (c.type === 'empty' ? ' none' : ''), c.type === 'empty' ? 'Gán nội dung…' : (c.missing ? 'Bị mất' : CARD_KIND[c.type] || c.type)); kind.dataset.k = 'assign';
      kind.title = (c.type === 'empty' ? 'Bấm để gán nhạc, hiệu ứng hoặc chữ cho ô này' : 'Bấm để đổi nội dung · ' + (c.missing ? 'mất file hoặc hiệu ứng của lá bài này' : c.type === 'local' ? c.file : c.type === 'yt' ? c.title : c.type === 'banner' ? c.banner.text.replace(/\n/g, ' / ') : c.type === 'clip' ? 'Clip trong lưới Bàn LED (chạy ở chế độ FULL/SMIX)' : c.type === 'tpl' ? 'Mẫu Template cưới (chữ điền theo Thông tin lễ lúc chạy; chạy ở chế độ FULL/SMIX)' : ''));
      kind.setAttribute('aria-label', (c.type === 'empty' ? 'Gán nội dung cho ' : 'Đổi nội dung của ') + c.label);
      kind.onclick = () => openPicker(c.id);
      row.append(num, grip, cb, ln, kind);
      if (c.type === 'local' || c.type === 'yt') {
        const md = mk('button', 'kmode' + (c.mode === 'queue' ? ' q' : ''), c.mode === 'queue' ? 'Vào hàng đợi' : 'Phát ngay'); md.dataset.k = 'mode'; md.title = 'Bấm để đổi: phát ngay hay chỉ thêm vào hàng đợi';
        md.onclick = async () => { await bridge.call('cardUpdate', [d.id, c.id, { mode: c.mode === 'queue' ? 'now' : 'queue' }]); };
        row.appendChild(md);
      } else if (c.type === 'clip' || c.type === 'tpl') {   // 21A.4: số giây giữ trên LED khi Tự chạy cả bộ bài (0 / trống = tự: video chạy hết, ảnh và mẫu 10 giây)
        const hd = mk('input', 'khold'); hd.type = 'number'; hd.min = '0'; hd.max = String(window.AutoRunUI.SEC_MAX); hd.step = '1'; hd.placeholder = 'Tự'; hd.dataset.k = 'hold';
        hd.value = c.holdSec > 0 ? String(c.holdSec) : ''; hd.setAttribute('aria-label', 'Số giây giữ trên LED của ' + c.label + ' khi Tự chạy cả bộ bài (trống hoặc 0 = tự động)');
        hd.title = 'Số giây giữ lá này trên LED khi Tự chạy cả bộ bài. Trống / 0 = tự động: video chạy hết rồi sang lá kế, ảnh và mẫu hiện 10 giây. Tối đa ' + window.AutoRunUI.SEC_MAX;
        hd.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); hd.blur(); } };
        hd.onchange = async () => { const r = await bridge.call('cardUpdate', [d.id, c.id, { holdSec: window.AutoRunUI.normSec(hd.value) }]); if (r) hd.value = r.holdSec > 0 ? String(r.holdSec) : ''; };
        row.appendChild(hd);
      } else row.appendChild(mk('span', 'kmode none')); // giữ các cột thẳng hàng
      {   // UX.2c: đánh dấu lá này là ĐẦU của một đoạn buổi tiệc (các lá sau thừa hưởng tới khi gặp dấu khác)
        const se = mk('select', 'ksec' + (c.section ? ' has' : '')); se.dataset.k = 'section';
        se.setAttribute('aria-label', 'Đoạn của buổi tiệc bắt đầu từ lá ' + c.label); se.title = 'Đánh dấu lá này là đầu một đoạn của buổi tiệc (các lá sau tự thuộc đoạn đó tới khi có dấu khác). Dùng để gợi ý nút phù hợp; không tự bấm gì.';
        se.appendChild(Object.assign(document.createElement('option'), { value: '', textContent: '— theo lá trước' }));
        for (const s of secCfg.sections) se.appendChild(Object.assign(document.createElement('option'), { value: s.id, textContent: s.name }));
        if (c.section && !secCfg.sections.some(s => s.id === c.section)) se.appendChild(Object.assign(document.createElement('option'), { value: c.section, textContent: '(đoạn đã xoá)' }));
        se.value = c.section || '';
        se.onchange = async () => { const r = await bridge.call('cardUpdate', [d.id, c.id, { section: se.value }]); if (r) { c.section = r.section || ''; se.className = 'ksec' + (c.section ? ' has' : ''); } };
        row.appendChild(se);
      }
      const pl = sbtn('play', '▶', 'Phát / chạy lá bài này ngay', async () => {
        try { const r = await bridge.call('deckRunCard', [d.id, c.id]); setMsg(r && r.msg ? r.msg : 'Đã chạy lá bài'); } catch (e) { setMsg('Không chạy được: ' + (e && e.message || 'lỗi không rõ')); }
      }, 'red'); pl.disabled = c.type === 'empty' || !!c.missing;
      const up = sbtn('up', '▲', 'Đưa lá bài lên', () => moveCard(d.id, c.id, i - 1)); up.disabled = i === 0;
      const dn = sbtn('down', '▼', 'Đưa lá bài xuống', () => moveCard(d.id, c.id, i + 1)); dn.disabled = i === d.cards.length - 1;
      const cArmed = armed === 'c:' + c.id;
      const rm = sbtn('del', cArmed ? 'Xoá?' : '✕', cArmed ? 'Bấm lần nữa để xoá lá bài' : 'Xoá lá bài này', async () => {
        if (!cArmed) { arm('c:' + c.id); return; }
        disarm();
        const ok = await bridge.call('cardRemove', [d.id, c.id]);
        if (ok) { d.cards = d.cards.filter(x => x.id !== c.id); if (pick && pick.id === c.id) pick = null; drawAll(); setMsg('Đã xoá lá \"' + c.label + '\"'); }
      }, cArmed ? 'warn' : '');
      row.append(pl, up, dn, rm);
      list.appendChild(row);
      if (pick && pick.k === 'card' && pick.id === c.id) list.appendChild(iconPicker(SFX_EMOJI, async ic => { pick = null; await bridge.call('cardUpdate', [d.id, c.id, { icon: ic }]); }));
    });
    if (keep) { const t = rightEl.querySelector('.kcrow[data-id="' + keep[0] + '"] [data-k="' + keep[1] + '"]'); if (t && !t.disabled) t.focus(); }
  }


  // ---- bảng chọn nguồn: thêm nhiều lá một lúc, hoặc gán nội dung cho một ô (target)
  const TABS = [['sfx', 'Hiệu ứng'], ['local', 'Nhạc trong máy'], ['fav', 'Yêu thích'], ['banner', 'Chữ chào mừng'], ['clip', 'Clip LED'], ['tpl', 'Mẫu Template']];
  const PICK_CAP = 200; // số dòng vẽ tối đa (thư viện nhạc có thể có hàng nghìn bài, gõ để lọc)
  const firstLine = t => String(t || '').split('\n')[0];
  function openPicker(target) {
    picker = { target, tab: 'sfx', sel: new Map(), filter: '', data: {}, loading: {} };
    pick = null; drawAll(); loadTab('sfx');
  }
  async function loadTab(tab) {
    if (!picker || picker.data[tab] || picker.loading[tab]) return;
    const mine = picker;
    if (tab === 'fav') { mine.data.fav = favs.map(f => ({ key: 'y:' + f.videoId, name: f.title, sub: f.channel || 'YouTube', src: { type: 'yt', videoId: f.videoId, title: f.title, channel: f.channel, durationSec: f.durationSec, label: f.title, mode: 'now' } })); if (picker === mine) drawAll(); return; }
    mine.loading[tab] = true; drawAll();
    let items = [];
    try {
      if (tab === 'sfx') items = (await bridge.call('sfxList')).map(x => ({ key: 's:' + x.id, name: x.name, sub: x.missing ? 'Không tìm thấy file' : 'Hiệu ứng', icon: x.icon, missing: !!x.missing, src: { type: 'sfx', sfxId: x.id, label: x.name, icon: x.icon } }));
      else if (tab === 'local') items = (await bridge.call('localList')).items.map(x => ({ key: 'l:' + x.path, name: x.name, sub: (x.kind === 'video' ? 'Video' : 'Nhạc') + (x.dir ? ' · ' + x.dir : ''), src: { type: 'local', file: x.path, label: x.name, mode: 'now' } }));
      else if (tab === 'clip') {
        const g = await bridge.call('clipsList');
        for (const t of g.tabs) for (const c of t.slots) {
          if (!c) continue;
          const ok = (c.type === 'local' || c.type === 'image' || c.type === 'tpl' || c.type === 'fx' || c.type === 'color') && !c.missing;   // 19.4: nền động (và mẫu) bấm được như clip khác
          items.push({ key: 'k:' + c.id, name: c.name, sub: t.name + ' · ' + (c.type === 'image' ? 'Hình' : c.type === 'local' ? 'Video' : c.type === 'fx' ? 'Nền động' : c.type === 'tpl' ? 'Template' : c.type === 'color' ? 'Màu' : c.type === 'cam' ? 'Camera' : 'Chưa phát được') + (c.missing ? ' · Bị mất' : ''), icon: '🎞', missing: !ok, src: { type: 'clip', clipId: c.id, label: c.name } });
        }
      }
      else if (tab === 'tpl') {   // GĐ16.10e: lá bài Template — chỉ lưu id mẫu; chữ điền theo Thông tin lễ lúc chạy
        const l = await bridge.call('tplList');
        for (const t of [...((l && l.builtin) || []), ...((l && l.user) || [])]) items.push({ key: 'p:' + t.id, name: t.name, sub: t.builtin ? (t.group || 'Mẫu có sẵn') : 'Mẫu của tôi', icon: '💍', src: { type: 'tpl', tplId: t.id, label: t.name, icon: '💍' } });
      }
      else items = (await bridge.call('bannerInit')).list.map((b, i) => ({ key: 'b:' + i + ':' + b.text, name: firstLine(b.text), sub: b.text.includes('\n') ? b.text.replace(/\n/g, ' / ') : 'Chữ chào mừng', src: { type: 'banner', banner: b, label: firstLine(b.text) } }));
    } catch (e) { items = []; if (picker === mine) msg = 'Không đọc được danh sách: ' + e.message; }
    mine.loading[tab] = false; mine.data[tab] = items;
    if (picker === mine) drawAll();
  }
  function drawPicker(d) {
    const P = picker, tgt = P.target ? d.cards.find(c => c.id === P.target) : null;
    if (P.target && !tgt) { picker = null; drawRight(); return; } // ô đã bị xoá
    const head = mk('div', 'khead');
    const back = mk('button', 'dbtn', '← Quay lại'); back.dataset.k = 'pback'; back.onclick = () => { picker = null; drawAll(); };
    head.append(back, mk('div', 'kptitle', tgt ? 'Gán nội dung cho ô \"' + tgt.label + '\"' : 'Thêm lá bài vào bộ \"' + d.name + '\"'));
    rightEl.appendChild(head);
    const tabs = mk('div', 'ktabs');
    TABS.forEach(([k, label]) => { const b = mk('button', 'ktab' + (P.tab === k ? ' on' : ''), label); b.dataset.k = 'tab-' + k; b.onclick = () => { P.tab = k; P.filter = ''; drawAll(); loadTab(k); }; tabs.appendChild(b); });
    rightEl.appendChild(tabs);
    const fi = mk('input', 'lfilter'); fi.type = 'text'; fi.dataset.k = 'pfilter'; fi.placeholder = 'Gõ để lọc theo tên…'; fi.value = P.filter; fi.spellcheck = false; fi.autocomplete = 'off'; fi.setAttribute('aria-label', 'Lọc danh sách');
    fi.oninput = () => { P.filter = fi.value; drawList(); };
    rightEl.appendChild(fi);
    const list = mk('div', 'klist kpickl'); rightEl.appendChild(list);
    const foot = mk('div', 'kpfoot'); rightEl.appendChild(foot);
    const go = mk('button', 'dbtn primary'); go.dataset.k = 'pgo'; foot.appendChild(go);
    const note = mk('span', 'kpnote'); foot.appendChild(note);

    function drawList() {
      list.textContent = '';
      const items = P.data[P.tab];
      if (P.loading[P.tab] || !items) { list.appendChild(mk('div', 'empty', 'Đang đọc danh sách…')); }
      else {
        const f = P.filter.trim().toLowerCase();
        const hit = f ? items.filter(x => (x.name + ' ' + x.sub).toLowerCase().includes(f)) : items;
        if (!hit.length) list.appendChild(mk('div', 'empty', items.length ? 'Không có mục nào khớp.' : ({ sfx: 'Chưa có hiệu ứng nào (thêm ở nút Hiệu Ứng Riêng).', local: 'Thư viện nhạc trong máy đang trống (thêm ở nút Nhạc Trong Máy).', fav: 'Chưa có bài Yêu thích nào.', banner: 'Chưa có mẫu chữ chào mừng nào (tạo ở nút Chữ Chào Mừng).', clip: 'Lưới clip LED còn trống (thêm clip ở ngăn Bàn LED, chế độ FULL).', tpl: 'Chưa có mẫu Template nào.' })[P.tab]));
        hit.slice(0, PICK_CAP).forEach(it => {
          const row = mk('div', 'kprow' + (P.sel.has(it.key) ? ' on' : '') + (it.missing ? ' miss' : '')); row.dataset.key = it.key;
          const ck = mk('input'); ck.type = 'checkbox'; ck.checked = P.sel.has(it.key); ck.disabled = !!it.missing; ck.dataset.k = 'chk'; ck.setAttribute('aria-label', 'Chọn ' + it.name);
          const toggle = () => {
            if (it.missing) return;
            if (P.sel.has(it.key)) P.sel.delete(it.key);
            else { if (P.target) P.sel.clear(); P.sel.set(it.key, it.src); }
            drawList();
          };
          ck.onclick = e => { e.stopPropagation(); toggle(); };
          row.onclick = toggle;
          const tx = mk('div', 'ltx'); tx.append(mk('div', 'lnm', (it.icon ? it.icon + ' ' : '') + it.name), mk('div', 'lsb', it.sub));
          row.append(ck, tx);
          list.appendChild(row);
        });
        if (hit.length > PICK_CAP) list.appendChild(mk('div', 'lhint', 'Đang hiện ' + PICK_CAP + ' / ' + hit.length + ' mục đầu — gõ vào ô lọc để tìm.'));
      }
      const n = P.sel.size, room = CARD_MAX - d.cards.length;
      go.textContent = tgt ? 'Gán' : (n ? 'Thêm ' + n + ' lá' : 'Thêm');
      go.disabled = !n || (!tgt && room <= 0);
      note.textContent = tgt ? (n ? '' : 'Chọn một mục để gán') : (n > room ? 'Bộ chỉ còn chỗ cho ' + room + ' lá, phần dư sẽ bị bỏ' : (n ? '' : 'Tích chọn một hoặc nhiều mục (có thể đổi thẻ để chọn thêm)'));
    }
    go.onclick = async () => {
      if (!P.sel.size) return;
      const srcs = [...P.sel.values()];
      if (tgt) {
        const r = await bridge.call('cardAssign', [d.id, tgt.id, srcs[0]]);
        picker = null;
        await reload(r ? 'Đã gán \"' + (r.label || tgt.label) + '\" ← ' + (CARD_KIND[r.type] || r.type).toLowerCase() : 'Không gán được: nội dung không hợp lệ');
        return;
      }
      const r = await bridge.call('deckAddCards', [d.id, srcs]);
      const parts = [];
      if (r.added.length) parts.push('Đã thêm ' + r.added.length + ' lá bài');
      if (r.full) parts.push('bộ đã đủ ' + CARD_MAX + ' lá, bỏ ' + r.full + ' mục');
      if (r.skipped) parts.push(r.skipped + ' mục không hợp lệ');
      picker = null;
      await reload(parts.join(' · ') || 'Không thêm được lá bài nào');
    };
    drawList();
  }

  function drawTpl() {
    tplEl.hidden = !showTpl; tplEl.textContent = '';
    if (!showTpl) return;
    templates.forEach(t => {
      const b = mk('button', 'ktplb', t.icon + ' ' + t.name + ' (' + t.count + ' ô)'); b.dataset.k = 'tpl-' + t.key;
      b.onclick = async () => {
        showTpl = false;
        const r = await bridge.call('deckFromTemplate', [t.key]);
        if (r && r.deck) { selId = r.deck.id; pick = null; await reload('Đã tạo bộ \"' + r.deck.name + '\" từ mẫu: bạn chỉ việc gán nhạc vào các ô'); } else { drawTpl(); setMsg(r && r.reason === 'FREE' ? r.message : 'Không tạo được: đã đủ ' + DECK_MAX + ' bộ bài'); }
      };
      tplEl.appendChild(b);
    });
  }

  function drawAll() {
    if (mode === 'live' && !liveDeck()) { mode = 'edit'; if (!decks.some(d => d.id === selId)) selId = decks.length ? decks[0].id : null; } // bộ đang dùng không còn nữa
    manageEl.hidden = mode === 'live'; liveEl.hidden = mode !== 'live';
    if (mode === 'live') drawLive(); else { drawDecks(); drawRight(); drawTpl(); }
    drawStat();
  }
  async function reload(note) {
    try { decks = await bridge.call('decksList'); } catch (e) { decks = []; note = 'Không đọc được danh sách: ' + e.message; }
    await fetchLive();
    if (!decks.some(d => d.id === selId)) selId = decks.length ? decks[0].id : null;
    msg = note || ''; drawAll();
  }

  // ---- chế độ dùng khi diễn ra buổi tiệc: lá bài thành lưới nút lớn, Space / Enter chạy lá kế tiếp
  async function fetchLive() { try { const l = await bridge.call('deckLive'); if (l && typeof l === 'object') live = l; } catch (e) { /* giữ trạng thái cũ */ } }
  const liveDeck = () => (live.deckId ? decks.find(d => d.id === live.deckId) || null : null);
  const noMouseFocus = b => { b.addEventListener('mousedown', e => e.preventDefault()); return b; }; // bấm chuột không giữ focus, để Space / Enter luôn là "lá kế tiếp"
  const cardSub = c => (c.missing ? 'Bị mất' : c.type === 'empty' ? 'Chưa gán nội dung' : (CARD_KIND[c.type] || c.type) + (c.type === 'local' || c.type === 'yt' ? ' · ' + (c.mode === 'queue' ? 'vào hàng đợi' : 'phát ngay') : ''));
  function showRun(r, err) {
    if (!r) liveMsg = { text: 'Không chạy được: ' + ((err && err.message) || 'lỗi không rõ'), kind: 'bad' };
    else liveMsg = { text: (r.msg || '') + (r.ok && r.done ? ' · Đã chạy hết bộ bài' : ''), kind: r.ok ? 'ok' : r.marked ? 'info' : 'bad' };
    drawAll();
  }
  async function liveNext() {
    const d = liveDeck(); if (!d || liveBusy) return;
    liveBusy = true;
    try { showRun(await bridge.call('deckRunNext', [d.id])); } catch (e) { showRun(null, e); } finally { liveBusy = false; }
  }
  async function liveRun(c) {
    const d = liveDeck(); if (!d || liveBusy) return;
    liveBusy = true;
    try { showRun(await bridge.call('deckRunCard', [d.id, c.id])); } catch (e) { showRun(null, e); } finally { liveBusy = false; }
  }
  async function enterLive(id) {
    const ok = await bridge.call('deckSetActive', [id]);
    if (!ok) { setMsg('Bộ bài không còn'); return; }
    await fetchLive(); if (live.deckId !== id) live = { ...live, deckId: id };
    mode = 'live'; liveMsg = { text: '', kind: '' }; liveScrolledTo = null; gridTop = 0; pick = null; picker = null; disarm(); drawAll(); dlg.focus();
  }
  async function leaveLive(stop) {
    const d = liveDeck(); if (d) selId = d.id;
    disarm(); mode = 'edit'; msg = ''; pick = null; picker = null;
    if (stop) { try { await bridge.call('sfxStopAll'); if (snap && snap.state === 'PLAYING') await bridge.call('pause'); } catch (e) { /* bỏ qua */ } try { await bridge.call('deckSetActive', [null]); } catch (e) { /* bỏ qua */ } live = { deckId: null, played: [], last: null, next: null }; }
    drawAll();
  }
  function drawLive() {
    const d = liveDeck(); if (!d) return;
    const played = new Set(live.played), ae = document.activeElement;
    const keep = ae && liveEl.contains(ae) && ae.dataset.k ? ae.dataset.k : null;
    liveEl.textContent = '';
    const head = mk('div', 'lvhead');
    head.append(mk('span', 'lvic', d.icon), mk('div', 'lvtitle ell', d.name));
    if (decks.length > 1) {
      const sel = mk('select', 'lvsel'); sel.dataset.k = 'lvsel'; sel.setAttribute('aria-label', 'Chọn bộ bài đang dùng'); sel.title = 'Đổi sang bộ bài khác (dấu đã chạy của mỗi bộ được giữ riêng)';
      decks.forEach(x => { const o = mk('option', '', x.icon + ' ' + x.name); o.value = x.id; if (x.id === d.id) o.selected = true; sel.appendChild(o); });
      sel.onchange = async () => { const ok = await bridge.call('deckSetActive', [sel.value]); await fetchLive(); if (!ok) liveMsg = { text: 'Bộ bài không còn', kind: 'bad' }; else liveMsg = { text: '', kind: '' }; liveScrolledTo = null; gridTop = 0; drawAll(); dlg.focus(); };
      head.appendChild(sel);
    }
    const unusable = d.cards.filter(c => !played.has(c.id) && (c.type === 'empty' || c.missing)).length;
    head.appendChild(mk('div', 'lvprog', played.size + ' / ' + d.cards.length + ' lá đã chạy'));
    liveEl.appendChild(head);

    // nút lớn "Kế tiếp"
    const nx = d.cards.find(c => c.id === live.next) || null;
    const nb = noMouseFocus(mk('button', 'lvnext' + (nx ? '' : ' off'))); nb.dataset.k = 'next';
    if (nx) {
      nb.append(mk('span', 'lvnk', '▶ KẾ TIẾP'), mk('span', 'lvni', nx.icon), mk('span', 'lvnn ell', nx.label), mk('span', 'lvnh', 'Space / Enter'));
      nb.setAttribute('aria-label', 'Chạy lá kế tiếp: ' + nx.label); nb.onclick = liveNext;
    } else {
      nb.disabled = true;
      nb.appendChild(mk('span', 'lvnn ell', !d.cards.length ? 'Bộ bài chưa có lá nào: bấm Chỉnh sửa để thêm' : unusable ? 'Còn ' + unusable + ' lá chưa dùng được (ô trống hoặc mất file): bấm Chỉnh sửa để gán lại' : '✓ Đã chạy hết bộ bài · bấm Đặt lại để chạy lại từ đầu'));
    }
    liveEl.appendChild(nb);

    // lưới lá bài
    const grid = mk('div', 'lvgrid');
    grid.addEventListener('scroll', () => { gridTop = grid.scrollTop; });
    let nextTile = null;
    d.cards.forEach((c, i) => {
      const isDone = played.has(c.id), isNext = c.id === live.next;
      const b = noMouseFocus(mk('button', 'lvcard' + (isDone ? ' done' : '') + (isNext ? ' next' : '') + (c.id === live.last ? ' last' : '') + (c.missing ? ' miss' : '') + (c.type === 'empty' ? ' none' : '')));
      b.dataset.id = c.id;
      b.setAttribute('aria-label', 'Chạy ' + c.label + (isDone ? ' (đã chạy)' : '') + (isNext ? ' (kế tiếp)' : '') + ' · ' + cardSub(c));
      b.append(mk('span', 'lvcnum', String(i + 1)), mk('span', 'lvci', c.icon), mk('span', 'lvcn', c.label), mk('span', 'lvck', cardSub(c)));
      if (isNext) b.appendChild(mk('span', 'lvtag', 'KẾ TIẾP')); else if (isDone) b.appendChild(mk('span', 'lvtag', '✓ ĐÃ CHẠY'));
      b.onclick = () => { liveRun(c); };
      if (isNext) nextTile = b;
      grid.appendChild(b);
    });
    if (!d.cards.length) grid.appendChild(mk('div', 'empty', 'Bộ bài này chưa có lá bài nào.'));
    liveEl.appendChild(grid);
    grid.scrollTop = gridTop;
    if (nextTile && live.next !== liveScrolledTo) { liveScrolledTo = live.next; nextTile.scrollIntoView({ block: 'nearest' }); gridTop = grid.scrollTop; } // lá kế tiếp đổi thì cuộn tới

    // thanh dưới: chỉnh sửa / đặt lại / ngừng dùng
    const bar = mk('div', 'lvbar');
    const edit = noMouseFocus(mk('button', 'dbtn', '✎ Chỉnh sửa bộ bài')); edit.dataset.k = 'lvedit'; edit.title = 'Quay lại màn hình sắp xếp, thêm, gán nhạc cho các lá bài';
    edit.onclick = () => leaveLive(false);
    const rArmed = armed === 'reset';
    const reset = noMouseFocus(mk('button', 'dbtn' + (rArmed ? ' primary' : ''), rArmed ? 'Đặt lại?' : '↺ Đặt lại')); reset.dataset.k = 'lvreset'; reset.disabled = !live.played.length && !rArmed;
    reset.title = rArmed ? 'Bấm lần nữa để xoá hết dấu "đã chạy"' : 'Xoá dấu "đã chạy" để chạy lại từ lá đầu tiên (không dừng nhạc đang phát)';
    reset.onclick = async () => {
      if (!rArmed) { arm('reset'); return; }
      disarm(); await bridge.call('deckResetPlayed', [d.id]);
      await fetchLive();
      liveMsg = { text: 'Đã đặt lại: chạy lại từ lá đầu tiên', kind: 'info' }; liveScrolledTo = null; gridTop = 0; drawAll();
    };
    const stop = noMouseFocus(mk('button', 'dbtn', 'Ngừng dùng')); stop.dataset.k = 'lvstop'; stop.title = 'Thôi chế độ dùng và dừng nhạc/hiệu ứng đang phát (bấm Phát để nghe tiếp). Lần sau mở Kịch Bản sẽ vào danh sách bộ bài, dấu đã chạy vẫn được giữ';
    stop.onclick = () => leaveLive(true);
    bar.append(edit, reset, mk('div', 'grow'), stop);
    liveEl.appendChild(bar);

    if (keep) { const t = liveEl.querySelector('[data-k="' + keep + '"]'); if (t && !t.disabled) t.focus(); }
    if (!dlg.contains(document.activeElement) || document.activeElement === document.body) dlg.focus(); // mất focus thì về cửa sổ để Space / Enter vẫn chạy
  }

  newBtn.onclick = async () => {
    const r = await bridge.call('deckCreate', ['Bộ bài mới']);
    if (r && r.deck) {
      selId = r.deck.id; pick = null; showTpl = false; await reload('');
      const inp = rightEl.querySelector('input[data-k="dname"]'); if (inp) { inp.focus(); inp.select(); }
    } else setMsg(r && r.reason === 'FREE' ? r.message : 'Đã đủ ' + DECK_MAX + ' bộ bài');
  };
  tplBtn.onclick = () => { showTpl = !showTpl; drawTpl(); };
  fromqBtn.onclick = async () => {
    const t = new Date();
    const r = await bridge.call('deckFromQueue', ['Hàng đợi ' + t.getDate() + '/' + (t.getMonth() + 1)]);
    if (r && r.deck) {
      selId = r.deck.id; pick = null; picker = null; showTpl = false;
      const parts = ['Đã lưu ' + r.added + ' bài thành bộ \"' + r.deck.name + '\"'];
      if (r.dup) parts.push(r.dup + ' bài trùng chỉ lấy một lần');
      if (r.skipped) parts.push(r.skipped + ' bài không lưu được');
      if (r.truncated) parts.push('quá ' + CARD_MAX + ' lá, bỏ ' + r.truncated + ' bài cuối');
      await reload(parts.join(' · '));
    } else setMsg(r && r.reason === 'FREE' ? r.message : r && r.reason === 'FULL' ? 'Đã đủ ' + DECK_MAX + ' bộ bài' : 'Hàng đợi đang trống, chưa có gì để lưu');
  };

  const close = () => {
    clearTimeout(armT); deckDlg = null;
    document.removeEventListener('keydown', onKey, true);
    root.hidden = true; root.innerHTML = ''; dialogs = Math.max(0, dialogs - 1); lastControlAt = Date.now();
    if (prevFocus && prevFocus.isConnected) prevFocus.focus();
  };
  // Phím trong chế độ dùng: Space / Enter = lá kế tiếp; 1–9, M, O, W vẫn như ngoài màn hình chính (cửa sổ này che mất các phím đó)
  function liveKey(e) {
    if (e.ctrlKey || e.altKey || e.metaKey) return false;
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return false;
    const k = e.key, eat = () => { e.preventDefault(); e.stopPropagation(); };
    if (k === ' ' || k === 'Enter') {
      if (tag === 'BUTTON' || e.shiftKey) return false; // nút đang được chọn bằng bàn phím (Tab) tự xử lý phím này
      eat(); if (!e.repeat) liveNext(); return true;
    }
    if (e.shiftKey) return false;
    if (k.length === 1 && k >= '1' && k <= '9') { eat(); if (!e.repeat) sfxKey(Number(k)); return true; }
    if (k === 'm' || k === 'M') { eat(); mcKeyDown(e); return true; }
    if (k === 'o' || k === 'O') { eat(); if (!e.repeat) doFadeOut(); return true; }
    if (k === 'w' || k === 'W') {
      eat();
      if (!e.repeat) { if (bnr.live || (bnr.last && bnr.last.text)) toggleBannerKey(); else toast('Chưa có chữ chào mừng nào để hiện/ẩn'); }
      return true;
    }
    return false;
  }
  const onKey = e => {
    if (mode === 'live' && liveKey(e)) return;
    if (e.key !== 'Escape') return;
    e.preventDefault(); e.stopPropagation();
    const a = document.activeElement; if (a && dlg.contains(a) && a.blur) a.blur(); // chốt tên đang gõ dở trước khi đóng
    if (picker) { picker = null; drawAll(); return; } // đang ở bảng chọn nguồn: Esc quay lại danh sách lá bài
    close();
  };
  q('.dbtns').appendChild(Object.assign(mk('button', 'dbtn', 'ĐÓNG'), { onclick: close }));
  deckDlg = {
    setLive(l) {
      live = l && typeof l === 'object' && Array.isArray(l.played) ? l : { deckId: null, played: [], last: null, next: null };
      const a = document.activeElement;
      if (mode === 'edit' && a && dlg.contains(a) && a.tagName === 'INPUT') { drawStat(); return; } // đang gõ tên: không vẽ lại kẻo mất con trỏ
      drawAll();
    },
    setList(l) {
      decks = Array.isArray(l) ? l : [];
      if (!decks.some(d => d.id === selId)) selId = decks.length ? decks[0].id : null;
      const a = document.activeElement;
      if (a && dlg.contains(a) && a.tagName === 'INPUT') { drawStat(); return; } // đang gõ tên: không vẽ lại kẻo mất con trỏ
      drawAll();
    }
  };
  document.addEventListener('keydown', onKey, true);
  root.innerHTML = ''; root.appendChild(dlg); root.hidden = false; dialogs++;
  drawAll();
  setTimeout(() => { if (mode === 'edit') newBtn.focus(); }, 0);
  bridge.call('decksTemplates').then(t => { templates = Array.isArray(t) ? t : []; drawTpl(); }).catch(() => {});
  // "mở ra là dùng": đang có bộ được chọn dùng thì vào thẳng lưới nút lớn
  reload().then(() => { if (liveDeck()) { mode = 'live'; drawAll(); dlg.focus(); } });
}
bridge.on('decks-list', l => { if (deckDlg) deckDlg.setList(l); if (arDlg) arDlg.setDecks(l); });
bridge.on('decks-live', l => { if (deckDlg) deckDlg.setLive(l); });
$('deckBtn').onclick = openDeckDialog;

// ------------------------------------------------------------------ tải sẵn bài YouTube về máy
// Hộp thoại: thư mục + kiểu tải, phạm vi (Yêu thích / hàng đợi / từng bộ bài, "đã tải x/y"), tiến độ từng bài, huỷ.
// Tiến độ do tiến trình chính đẩy qua 'dl-update' / 'dl-removed' / 'dl-library'.
let dlDlg = null; // đang mở hộp "Tải Sẵn Về Máy"
const fmtSpeed = b => b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB/s' : Math.max(1, Math.round(b / 1024)) + ' KB/s';
const fmtEta = s => s == null || !isFinite(s) ? '' : s >= 60 ? Math.floor(s / 60) + ' phút ' + (Math.round(s) % 60) + ' giây' : Math.round(s) + ' giây';
function dlJobText(j) {
  if (j.status === 'queued') return 'Đang chờ';
  if (j.status === 'downloading') {
    const parts = [j.attempt > 0 ? 'Thử lại lần ' + (j.attempt + 1) : 'Đang tải'];
    if (j.total) parts.push(fmtSize(j.bytes) + ' / ' + fmtSize(j.total)); else if (j.bytes) parts.push(fmtSize(j.bytes));
    if (j.speed) parts.push(fmtSpeed(j.speed));
    const e = fmtEta(j.eta); if (e) parts.push('còn ' + e);
    return parts.join(' · ');
  }
  if (j.status === 'done') return 'Đã tải xong' + (j.lite ? ' (bản gộp sẵn, chất lượng thấp)' : j.mode === 'audio' ? ' (chỉ tiếng)' : '');
  if (j.status === 'canceled') return 'Đã huỷ';
  return 'Lỗi: ' + (j.error || 'không rõ');
}

function openDownloadDialog() {
  const root = $('modal');
  if (!root.hidden) return;
  const prevFocus = document.activeElement;
  let st = null, msg = '';
  const jobs = new Map(), rows = new Map();
  const dlg = document.createElement('div');
  dlg.className = 'dlg ddlg'; dlg.setAttribute('role', 'dialog');
  dlg.innerHTML =
    '<h2>Tải sẵn về máy</h2>' +
    '<div class="lhint">Bài đã tải sẽ phát từ file trong máy, không cần mạng. Bài nào mất file thì app tự phát trực tuyến.</div>' +
    '<div class="dldir"><span class="dlpath ell"></span><button class="dbtn" data-r="pick">Đổi thư mục…</button><button class="dbtn" data-r="reset">Mặc định</button><button class="dbtn" data-r="open">Mở thư mục</button><button class="dbtn" data-r="scan">Quét lại</button></div>' +
    '<div class="dlmode"><span class="lhint">Kiểu tải:</span><button class="dbtn" data-m="video">Hình + tiếng</button><button class="dbtn" data-m="audio">Chỉ tiếng (m4a)</button></div>' +
    '<div class="dlwarn" hidden></div>' +
    '<div class="dlsec">PHẠM VI TẢI</div><div class="dlscopes"></div>' +
    '<div class="dlsec"><span class="dlhave">BÀI ĐÃ TẢI SẴN</span><span class="grow"></span><button class="dbtn" data-r="addAll">+ Thêm tất cả vào hàng đợi</button></div>' +
    '<input class="lfilter dlfilter" type="text" placeholder="Lọc theo tên bài đã tải…" spellcheck="false" autocomplete="off"><div class="dlhaveList"></div>' +
    '<div class="dlsec"><span class="dlhead">TIẾN ĐỘ</span><span class="grow"></span><button class="dbtn" data-r="cancelAll">Huỷ tất cả</button><button class="dbtn" data-r="clearDone">Xoá dòng đã xong</button></div>' +
    '<div class="dljobs"></div><div class="bstat"></div><div class="dbtns"></div>';
  const q = s => dlg.querySelector(s);
  const pathEl = q('.dlpath'), warnEl = q('.dlwarn'), scopesEl = q('.dlscopes'), jobsEl = q('.dljobs'), stat = q('.bstat'), head = q('.dlhead');
  const btn = (label, cls, on) => { const b = document.createElement('button'); b.className = cls; b.textContent = label; b.onclick = on; return b; };
  const setMsg = t => { msg = t; stat.textContent = msg; };

  function startText(r) {
    if (!r || r.error) return (r && r.error) || 'Không bắt đầu được';
    const parts = [];
    if (r.added) parts.push('đã thêm ' + r.added + ' bài vào hàng tải');
    if (r.have) parts.push(r.have + ' bài đã có sẵn');
    if (r.queued) parts.push(r.queued + ' bài đang trong hàng tải');
    if (r.bad) parts.push(r.bad + ' mã không hợp lệ');
    if (r.blocked) parts.push(r.blocked + ' bài chưa tải vì bản Free đã đủ chỗ');
    return parts.join(' · ') || 'Phạm vi này chưa có bài YouTube nào';
  }
  async function start(scope) { try { setMsg(startText(await bridge.call('dlStart', [scope]))); } catch (e) { setMsg('Lỗi: ' + e.message); } }

  function drawTop() {
    if (!st) return;
    pathEl.textContent = '📁 ' + st.dir; pathEl.title = st.dir;
    q('[data-r="reset"]').hidden = !st.custom;
    dlg.querySelectorAll('[data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === st.mode));
    const warn = st.mode === 'video' && st.ffmpeg === false;
    warnEl.hidden = !warn;
    if (warn) warnEl.textContent = 'Chưa có ffmpeg nên không ghép được hình và tiếng chất lượng cao: app chỉ tải bản gộp sẵn, thường chỉ 360p. Muốn hình đẹp hơn, đặt ffmpeg.exe vào thư mục bin cạnh yt-dlp.exe; hoặc chọn "Chỉ tiếng" nếu chỉ cần nhạc.';
  }
  function scopeRow(name, p, scope) {
    const r = document.createElement('div'); r.className = 'dlrow';
    const nm = document.createElement('div'); nm.className = 'dlnm ell'; nm.textContent = name; nm.title = name;
    const full = p.total > 0 && p.done >= p.total;
    const cnt = document.createElement('span'); cnt.className = 'dlcnt' + (full ? ' full' : ''); cnt.textContent = 'đã tải ' + p.done + '/' + p.total;
    const go = document.createElement('button'); go.className = 'lbtn red'; go.dataset.scope = scope.type + (scope.id || '');
    go.textContent = !p.total ? 'Trống' : full ? 'Đã đủ' : p.done ? 'Tải phần còn thiếu' : 'Tải về';
    go.disabled = !p.total || full; go.onclick = () => start(scope);
    r.append(nm, cnt, go); return r;
  }
  function drawScopes() {
    scopesEl.textContent = '';
    if (!st) return;
    const sc = st.scopes || {};
    scopesEl.appendChild(scopeRow('♥ Yêu thích', sc.favs || { done: 0, total: 0 }, { type: 'favs' }));
    scopesEl.appendChild(scopeRow('Hàng đợi hiện tại', sc.queue || { done: 0, total: 0 }, { type: 'queue' }));
    (sc.decks || []).forEach(d => scopesEl.appendChild(scopeRow('Bộ bài: ' + d.name, d, { type: 'deck', id: d.id })));
    if (!(sc.decks || []).length) { const e = document.createElement('div'); e.className = 'lhint'; e.style.padding = '6px 10px'; e.textContent = 'Chưa có bộ bài nào có bài YouTube (tạo ở mục Kịch Bản).'; scopesEl.appendChild(e); }
  }
  function drawHead() {
    const c = { queued: 0, downloading: 0, done: 0, error: 0, canceled: 0 };
    jobs.forEach(j => { c[j.status] = (c[j.status] || 0) + 1; });
    const active = c.queued + c.downloading, finished = c.done + c.error + c.canceled;
    head.textContent = 'TIẾN ĐỘ' + (jobs.size ? ' · ' + (active ? active + ' đang chờ/tải · ' : '') + c.done + ' xong' + (c.error ? ' · ' + c.error + ' lỗi' : '') : '');
    q('[data-r="cancelAll"]').disabled = !active;
    q('[data-r="clearDone"]').disabled = !finished;
    if (!jobs.size && !rows.size) { jobsEl.textContent = ''; const e = document.createElement('div'); e.className = 'empty'; e.dataset.empty = '1'; e.textContent = 'Chưa có bài nào đang tải. Bấm "Tải về" ở một phạm vi phía trên.'; jobsEl.appendChild(e); }
  }
  function drawJob(j) {
    jobs.set(j.id, j);
    const empty = jobsEl.querySelector('[data-empty]'); if (empty) empty.remove();
    let r = rows.get(j.id);
    if (!r) {
      r = document.createElement('div'); r.dataset.id = j.id;
      r.innerHTML = '<div class="djtx"><div class="djnm ell"></div><div class="djst ell"></div></div><div class="djbar"><i></i></div><span class="djpct"></span><button class="lbtn"></button>';
      r.querySelector('button').onclick = () => {
        const cur = jobs.get(j.id); if (!cur) return;
        bridge.call(cur.status === 'queued' || cur.status === 'downloading' ? 'dlCancel' : 'dlClear', [j.id]);
      };
      rows.set(j.id, r); jobsEl.appendChild(r);
    }
    r.className = 'djrow ' + j.status;
    const nm = r.querySelector('.djnm'); nm.textContent = j.title || j.id; nm.title = (j.title || '') + ' [' + j.id + ']';
    const sb = r.querySelector('.djst'); sb.textContent = dlJobText(j); sb.title = sb.textContent;
    r.querySelector('.djbar i').style.width = Math.max(0, Math.min(100, j.percent || 0)) + '%';
    r.querySelector('.djpct').textContent = j.status === 'queued' || j.status === 'canceled' ? '' : Math.round(j.percent || 0) + '%';
    const b = r.querySelector('button'), live = j.status === 'queued' || j.status === 'downloading';
    b.textContent = live ? 'Huỷ' : '✕'; b.title = live ? 'Huỷ bài này' : 'Xoá dòng này khỏi danh sách (không xoá file đã tải)';
    b.setAttribute('aria-label', (live ? 'Huỷ ' : 'Xoá dòng ') + (j.title || j.id));
    drawHead();
  }
  function removeJob(id) { jobs.delete(id); const r = rows.get(id); if (r) { r.remove(); rows.delete(id); } drawHead(); }
  // ---- danh sách bài đã tải sẵn: phát ngay / thêm vào hàng đợi
  let have = [];
  const haveEl = q('.dlhaveList'), haveHead = q('.dlhave'), filterEl = q('.dlfilter');
  const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
  const haveMatches = () => { const f = norm(filterEl.value).trim(); return f ? have.filter(h => norm(h.title).includes(f)) : have; };
  const addText = c => c === 0 ? 'Đang phát bài đầu tiên' : c === 1 ? 'Đã thêm vào hàng đợi' : c === 2 ? 'Bài này đã có trong hàng đợi' : 'Hàng đợi đầy';
  function drawHave() {
    const m = haveMatches();
    haveHead.textContent = 'BÀI ĐÃ TẢI SẴN · ' + have.length + ' bài' + (m.length !== have.length ? ' (khớp ' + m.length + ')' : '');
    q('[data-r="addAll"]').disabled = !m.length;
    haveEl.textContent = '';
    if (!m.length) { const e = document.createElement('div'); e.className = 'lhint'; e.style.padding = '6px 10px'; e.textContent = have.length ? 'Không có bài nào khớp bộ lọc.' : 'Chưa có bài nào tải sẵn trong thư mục này.'; haveEl.appendChild(e); return; }
    m.slice(0, 300).forEach(h => {
      const r = document.createElement('div'); r.className = 'lrow';
      const ic = document.createElement('span'); ic.className = 'lic'; ic.textContent = h.kind === 'video' ? '🎬' : '♪';
      const tx = document.createElement('div'); tx.className = 'ltx';
      const nm = document.createElement('div'); nm.className = 'lnm ell'; nm.textContent = h.title; nm.title = h.title + ' [' + h.videoId + ']';
      const sb = document.createElement('div'); sb.className = 'lsb ell'; sb.textContent = (h.kind === 'video' ? 'Hình + tiếng' : 'Chỉ tiếng') + ' · ' + fmtSize(h.size);
      tx.append(nm, sb);
      const play = document.createElement('button'); play.className = 'lbtn red'; play.textContent = '▶ Phát ngay';
      play.onclick = async () => { const c = await bridge.call('dlPlayNow', [h.videoId]); setMsg(c === 3 ? 'Hàng đợi đầy' : 'Đang phát: ' + h.title); };
      const add = document.createElement('button'); add.className = 'lbtn'; add.textContent = '+ Hàng đợi';
      add.onclick = async () => { setMsg(addText(await bridge.call('dlAddQueue', [h.videoId, false]))); };
      r.append(ic, tx, play, add); haveEl.appendChild(r);
    });
  }
  async function loadHave() { try { have = await bridge.call('dlList') || []; } catch (e) { have = []; } drawHave(); }
  filterEl.oninput = drawHave;
  q('[data-r="addAll"]').onclick = async () => {
    const m = haveMatches().slice(0, 200); let added = 0, dup = 0, full = 0, played = 0;
    for (const h of m) { const c = await bridge.call('dlAddQueue', [h.videoId, false]); if (c === 0) played++; else if (c === 1) added++; else if (c === 2) dup++; else full++; }
    const n = added + played;
    setMsg((n ? 'Đã thêm ' + n + ' bài vào hàng đợi' + (played ? ' (đang phát bài đầu)' : '') : 'Không thêm được bài nào') + (dup ? ' · ' + dup + ' bài đã có trong hàng đợi' : '') + (full ? ' · hàng đợi đầy' : ''));
  };
  function setLibrary(info) { if (!st) return; st = { ...st, dir: info.dir, defaultDir: info.defaultDir, custom: info.custom, count: info.count, scopes: info.scopes }; drawTop(); drawScopes(); loadHave(); }
  async function load() {
    try { st = await bridge.call('dlState'); } catch (e) { setMsg('Không đọc được trạng thái tải: ' + e.message); return; }
    (st.jobs || []).forEach(drawJob); drawTop(); drawScopes(); drawHead(); loadHave();
    if (!msg) stat.textContent = st.count + ' bài đã tải sẵn trong thư mục này';
  }

  q('[data-r="pick"]').onclick = async () => { const ok = await bridge.call('dlPickDir'); setMsg(ok ? 'Đã đổi thư mục tải' : ''); };
  q('[data-r="reset"]').onclick = async () => { await bridge.call('dlResetDir'); setMsg('Đã về thư mục mặc định'); };
  q('[data-r="open"]').onclick = async () => { const ok = await bridge.call('dlOpenFolder'); if (!ok) setMsg('Không mở được thư mục'); };
  q('[data-r="scan"]').onclick = async () => { const n = await bridge.call('dlRescan'); setMsg('Đã quét lại: ' + n + ' bài đã tải sẵn'); };
  q('[data-r="cancelAll"]').onclick = () => bridge.call('dlCancelAll');
  q('[data-r="clearDone"]').onclick = () => bridge.call('dlClearFinished');
  dlg.querySelectorAll('[data-m]').forEach(b => { b.onclick = async () => { await bridge.call('dlSetMode', [b.dataset.m]); if (st) { st.mode = b.dataset.m; drawTop(); } setMsg(b.dataset.m === 'audio' ? 'Từ bài tải kế tiếp: chỉ tải tiếng (m4a)' : 'Từ bài tải kế tiếp: tải hình + tiếng'); }; });
  q('.dbtns').append(btn('ĐÓNG', 'dbtn primary', () => close()));

  const offs = [bridge.on('dl-update', drawJob), bridge.on('dl-removed', removeJob), bridge.on('dl-library', setLibrary)];
  const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
  function close() {
    offs.forEach(f => { try { f && f(); } catch (e) { /* ignore */ } });
    document.removeEventListener('keydown', onKey, true); dlDlg = null;
    root.hidden = true; root.innerHTML = ''; dialogs = Math.max(0, dialogs - 1); lastControlAt = Date.now();
    if (prevFocus && prevFocus.isConnected) prevFocus.focus();
  }
  document.addEventListener('keydown', onKey, true);
  root.innerHTML = ''; root.appendChild(dlg); root.hidden = false; dialogs++;
  dlDlg = { close };
  drawHead();
  setTimeout(() => { const f = dlg.querySelector('.dlrow .lbtn:not(:disabled)') || dlg.querySelector('.dbtns .dbtn'); f && f.focus(); }, 0);
  load();
}
$('dlBtn').onclick = openDownloadDialog;

// kéo thả file / thư mục vào cửa sổ: nhớ vào thư viện + cho vào hàng đợi (file đầu phát ngay nếu đang rảnh)
// Luôn chặn hành vi mặc định, nếu không Electron sẽ mở thẳng file đó thay cho app.
let dragN = 0;
const hasFiles = e => e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
document.addEventListener('dragenter', e => {
  e.preventDefault();
  if (hasFiles(e) && !deckDlg && !dlDlg) { dragN++; $('dropHint').textContent = sfxDlg ? 'Thả file âm thanh vào đây để thêm làm hiệu ứng' : 'Thả file nhạc / video hoặc thư mục vào đây'; $('dropHint').hidden = false; }
});
document.addEventListener('dragleave', e => { e.preventDefault(); if (hasFiles(e)) { dragN = Math.max(0, dragN - 1); if (!dragN) $('dropHint').hidden = true; } });
document.addEventListener('dragover', e => {
  e.preventDefault();
  if (hasFiles(e) && !deckDlg && !dlDlg && !sfxDlg) $('dropHint').textContent = e.ledfxMine ? 'Thả ảnh / GIF / video vào «Của tôi»' : e.target && e.target.closest && e.target.closest('.ledcell') ? 'Thả video / hình vào ô clip này' : 'Thả file nhạc / video hoặc thư mục vào đây';   // U11.11b: lưới «Của tôi» của bảng LED FX đánh dấu e.ledfxMine
});
document.addEventListener('drop', async e => {
  e.preventDefault(); dragN = 0; $('dropHint').hidden = true;
  if (!hasFiles(e)) return;
  if (e.ledfxMine) return;   // U11.11b: thả vào lưới «Của tôi» của bảng LED FX -> bảng tự nhận file (không vào hàng đợi nhạc)
  for (const c of document.querySelectorAll('.ledcell.drop')) c.classList.remove('drop');
  const paths = [...e.dataTransfer.files].map(f => bridge.pathFor(f)).filter(Boolean);
  if (!paths.length) { toast('Không đọc được đường dẫn file vừa thả'); return; }
  { const cell = e.target && e.target.closest ? e.target.closest('.ledcell') : null, ct = clipTab();   // thả lên một ô của lưới clip: video/hình vào ô đó, không vào hàng đợi
    if (cell && ct && !deckDlg && !dlDlg && !sfxDlg && dialogs === 0) { await clipDropInto(ct.id, Number(cell.dataset.slot), paths); return; } }
  if (deckDlg) { toast('Đang mở Kịch Bản: đóng cửa sổ này rồi hãy thả file nhạc'); return; }
  if (dlDlg) { toast('Đang mở Tải Sẵn Về Máy: đóng cửa sổ này rồi hãy thả file nhạc'); return; }
  if (sfxDlg) { await sfxDlg.addPaths(paths); return; } // đang mở bảng hiệu ứng: file thả vào là thêm hiệu ứng, không vào hàng đợi
  const r = await bridge.call('localDrop', [paths]);
  toast(localResultText(r) + (r.folders ? ' · đã nhớ ' + r.folders + ' thư mục' : ''));
  lastControlAt = Date.now();
});

// ------------------------------------------------------------------ khởi động
(async () => {
  const init = await bridge.call('initial');
  cats = init.cats; favs = init.favs; search = init.search;
  renderCats(); renderSearch();
  try { sfxItems = await bridge.call('sfxList'); } catch (e) { /* bỏ qua */ }
  try { const bi = await bridge.call('bannerInit'); bnr.list = bi.list; bnr.colors = bi.colors; bnr.last = bi.list[0] || null; if (bi.cur) applyBanner(bi.cur); } catch (e) { /* bỏ qua */ }
  bridge.send('player-ready');
})();


// ------------------------------------------------------------------ video/hình chờ + điều khiển TV/LED
function drawBgName(b) {
  $('bgName').textContent = b ? (b.type === 'tpl' ? '💍 Template: ' : b.type === 'video' ? '🎞 ' : '🖼 ') + b.name : 'Chưa chọn (nền mặc định)';
  $('bgName').title = b ? (b.type === 'tpl' ? 'Màn chờ là mẫu Template (đặt từ cửa sổ soạn mẫu)' : b.file) : '';
  $('bgOff').disabled = !b;
}
bridge.on('bg', drawBgName);
bridge.call('bgGet').then(drawBgName).catch(() => {});
$('bgVid').onclick = async () => { const b = await bridge.call('bgPick', ['video']); drawBgName(b); if (b && b.type === 'video') toast('Đã đặt video chờ: ' + b.name); };
$('bgImg').onclick = async () => { const b = await bridge.call('bgPick', ['image']); drawBgName(b); if (b && b.type === 'image') toast('Đã đặt hình chờ: ' + b.name); };
$('bgOff').onclick = async () => { await bridge.call('bgClear'); drawBgName(null); toast('Đã bỏ video/hình chờ, về nền mặc định'); };

// HIỆU ỨNG: bảng thả hiệu ứng cổ vũ (tim, pháo hoa, vỗ tay...) lên màn hình TV/LED
(function () {
  const grid = $('fxGrid');
  (window.REACTIONS || []).forEach(([id, e, name]) => {
    const b = document.createElement('button'); b.className = 'fxb nav'; b.type = 'button'; b.title = name; b.setAttribute('aria-label', name);
    b.innerHTML = '<span class="e">' + e + '</span><span class="l">' + esc(name) + '</span>';
    b.onclick = () => bridge.call('react', [id]).then(drawLeft); grid.appendChild(b);
  });
  // K11: bản Free hiện số lượt cổ vũ còn lại hôm nay (điện thoại gửi cũng tính chung).
  async function drawLeft() {
    const n = await bridge.call('cheerLeft').catch(() => null);
    $('fxLeft').textContent = typeof n === 'number' ? 'Còn ' + n + ' lượt hôm nay' : ''; $('fxLeft').hidden = typeof n !== 'number';
  }
  bridge.on('reaction', drawLeft);
  $('scrFx').addEventListener('click', drawLeft);
})();
// GĐ21L.1 — Long View: lớp phủ đếm ngược bài đang phát (không cần dữ liệu mới, chỉ đọc `snap`; không gửi lệnh nào lên main)
  function renderLongView() {
    const v = window.LongView.calc(snap, { warn: lvWarn });
    $('lvPop').dataset.level = v.level;   // 21L.3: ok | warn | crit (màu theo CSS)
    $('lvTitle').textContent = v.active ? v.title : 'Chưa phát bài nào';
    $('lvTotal').textContent = v.active && v.hasDuration ? v.totalText : '--:--';
    $('lvElapsed').textContent = v.active ? v.elapsedText : '00:00';
    $('lvRemain').textContent = v.active && v.hasDuration ? v.remainingText : '--:--';
    $('lvFill').style.width = (v.active ? v.pct : 0) + '%';
    $('lvPop').classList.toggle('live', v.active && !v.hasDuration);
  }
  function openLongView() { $('lvPop').hidden = false; renderLongView(); const c = $('lvClose'); c && c.focus({ preventScroll: true }); }
  function closeLongView() { $('lvPop').hidden = true; }
  function toggleLongView() { if ($('lvPop').hidden) openLongView(); else closeLongView(); }
  for (const id of ['tl', 'tr']) $(id).onclick = () => openLongView();   // 21L.2: bấm vào thời gian của khung phát
  $('ledSysLong').onclick = () => { closeLedMenu(); openLongView(); };   // 21L.2: mục trong menu LED ▾ của Bàn LED (FULL)
  $('lvClose').onclick = () => closeLongView();
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('lvPop').hidden) { e.preventDefault(); e.stopPropagation(); closeLongView(); } }, true);
  function closeFxPop() { $('fxPop').hidden = true; $('scrFx').setAttribute('aria-expanded', 'false'); }
$('scrFx').onclick = () => { const open = $('fxPop').hidden; $('fxPop').hidden = !open; $('scrFx').setAttribute('aria-expanded', String(open)); if (open) { const f = $('fxGrid').querySelector('.fxb'); f && f.focus({ preventScroll: true }); } };
$('fxClose').onclick = () => { closeFxPop(); $('scrFx').focus(); };
document.addEventListener('mousedown', e => { if (!$('fxPop').hidden && !e.target.closest('#fxPop, #scrFx')) closeFxPop(); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('fxPop').hidden) { e.preventDefault(); e.stopPropagation(); closeFxPop(); $('scrFx').focus(); } }, true);

let screenMode = 'LIVE';
function drawScreen(m) {
  screenMode = m || 'LIVE';
  $('scrOn').classList.toggle('on', screenMode === 'LIVE');
  $('scrStandby').classList.toggle('on', screenMode === 'STANDBY');
  $('scrOff').classList.toggle('on', screenMode === 'BLACK');
  drawLedSys();   // GĐ17.7: menu LED sáng đúng mục (Blackout / Màn chờ / Test pattern)
  outStateDraw();   // UX.3
}
bridge.on('screen', drawScreen);
bridge.call('getScreen').then(drawScreen).catch(() => {});
// U11.1: khung Program của bảng điều khiển thấy cùng lớp phủ LED FX với màn LED (≤ 15 khung/giây cho nhẹ — R5; cửa sổ bị ẩn/thu nhỏ thì không vẽ). Chỉ vẽ, không gửi lệnh.
const fxovMon = window.createFxOverlay($('fxovl'), { fx: window.ytpFx, fpsCap: 15 });
bridge.on('fxov', st => fxovMon.apply(st));
bridge.on('screen', m => fxovMon.setScreenHidden(!!m && m !== 'LIVE'));
bridge.call('fxovGet').then(st => fxovMon.apply(st)).catch(() => {});
const fxbdMon = window.createFxOverlay($('fxbdl'), { fx: window.ytpFx, fpsCap: 15 });   // U11.9: lớp phủ viền ở khung Program
bridge.on('fxbd', st => fxbdMon.apply(st));
const fxscMon = window.createFxOverlay($('fxscl'), { fx: window.ytpFx, fpsCap: 15 });   // U11.10
bridge.on('fxsc', st => fxscMon.apply(st));
bridge.on('screen', m => fxscMon.setScreenHidden(!!m && m !== 'LIVE'));
bridge.call('fxscGet').then(st => fxscMon.apply(st)).catch(() => {});
bridge.on('screen', m => fxbdMon.setScreenHidden(!!m && m !== 'LIVE'));
bridge.call('fxbdGet').then(st => fxbdMon.apply(st)).catch(() => {});
$('scrOn').onclick = async () => {
  const s = await bridge.call('getSettings');
  if (s.tvOutput === 'OFF') await bridge.call('setSetting', ['tvOutput', 'AUTO']);
  ledSysOff = false;
  drawScreen(await bridge.call('setScreen', ['LIVE']));
  let o = null; try { o = await bridge.call('tvOpen'); } catch (e) { /* main cũ/giả: dùng thông báo mặc định */ }   // U2.4: dò lại màn hình; chỉ có một màn thì main hiện hộp hướng dẫn Win+P
  if (o && o.noScreen === true) toast('Chưa thấy màn hình TV/LED thứ hai. Cắm HDMI, nhấn Windows + P và chọn Mở rộng, rồi nhấn PHÁT lại.');
  else if (!tvActive && o && o.info && o.info.target) toast('Đang mở TV/LED trên «' + String(o.info.target.label).slice(0, 70) + '»…');
  else toast(tvActive ? 'Đã mở TV/LED: đang hiện hình đang phát' : 'Đã bật xuất ra TV/LED. Cắm HDMI ở chế độ Mở rộng (Windows + P) để hiện hình.');
  if (o && o.info) drawOut(o.info);
  setTimeout(() => pfAutoRun(!!(o && o.noScreen)), 700);   // UX.7: kiểm trước giờ diễn (mỗi ngày một lần; FULL/SMIX)
};
$('scrStandby').onclick = async () => { drawScreen(await bridge.call('setScreen', ['STANDBY'])); toast('TV/LED đang hiện màn hình chờ (nhạc vẫn phát)'); };
$('scrOff').onclick = async () => { drawScreen(await bridge.call('setScreen', ['BLACK'])); toast('Đã tắt hình trên TV/LED (nhạc vẫn phát). Bấm MỞ TV/LED để hiện lại'); };

// UX.2: hàng ĐANG DIỄN. Mỗi nút = một lệnh trong sổ lệnh (UX.1), bấm đúng một cú. Blackout/Màn chờ: bấm lại = về hình trước (không hỏi xác nhận, R13).
(function () {
  const bar = $('showBar'); if (!bar) return;
  let back = 'LIVE';                                                    // hình trước khi Blackout / Màn chờ
  const target = { blackout: 'BLACK', standby: 'STANDBY' }, menu = $('sbTplMenu'), tplBtn = $('sbTpl');
  const closeTpl = () => { menu.hidden = true; tplBtn.setAttribute('aria-expanded', 'false'); };
  async function runCmd(cmd) {
    if (target[cmd]) {
      if (screenMode === target[cmd]) { drawScreen(await bridge.call('setScreen', [back === target[cmd] ? 'LIVE' : back])); toast('Đã trở về hình trước'); return; }
      if (screenMode === 'LIVE' || (screenMode === 'STANDBY' && target[cmd] === 'BLACK')) back = screenMode;
    }
    const r = window.ytpCmds.run(cmd, {}); if (!r.ok) toast('Không chạy được lệnh này (' + r.reason + ')');
  }
  for (const b of bar.querySelectorAll('[data-cmd]')) {
    b.onclick = () => { closeTpl(); runCmd(b.dataset.cmd); };
    const c = window.ytpCmds.get(b.dataset.cmd), src = c && c.el && !b.classList.contains('mitem') ? $(c.el) : null;
    if (src) { const sync = () => { b.classList.toggle('on', src.classList.contains('on')); b.disabled = !!src.disabled; }; new MutationObserver(sync).observe(src, { attributes: true, attributeFilter: ['class', 'disabled'] }); sync(); }   // nút gốc đang khoá (chưa có clip…) thì nút ngoài mặt cũng mờ, không bấm hụt
  }
  tplBtn.onclick = () => { const open = menu.hidden; closeLedMenu(); closeTpl(); if (open) { menu.style.left = tplBtn.offsetLeft + 'px'; menu.hidden = false; tplBtn.setAttribute('aria-expanded', 'true'); } };
  document.addEventListener('mousedown', e => { if (!menu.hidden && !menu.contains(e.target) && e.target !== tplBtn && !tplBtn.contains(e.target)) closeTpl(); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) { closeTpl(); tplBtn.focus(); } });
})();

// UX.4b: công tắc TỰ CHẠY ▶/⏸ trên hàng ĐANG DIỄN. Logic quyết định ở renderer/autoswitch.js (thuần); việc chạy/dừng là đúng các lệnh main có sẵn (autoRunStart / autoRunStop), không viết lại bộ chạy.
// Đang dừng: bấm = bắt đầu bằng bộ bài đã chọn ở hộp Tự chạy (nếu có) hoặc danh sách ô clip; rỗng → mở hộp Tự chạy. Đang chạy: bấm = dừng. Chuột phải (hoặc LED ▾ → Tự chạy…) = mở hộp.
(function () {
  const AS = window.ytpAutoSwitch, btn = $('sbAuto'); if (!AS || !btn) return;
  const ic = btn.querySelector('.sbai'), sub = btn.querySelector('small'); let busy = false, lastKey = '';
  function draw() {
    const v = AS.view(arView); if (v.key === lastKey) return; lastKey = v.key;
    btn.classList.toggle('on', v.on); btn.setAttribute('aria-pressed', v.on ? 'true' : 'false'); btn.setAttribute('aria-label', v.aria); btn.title = v.title; ic.textContent = v.icon; sub.textContent = v.sub;
  }
  async function toggle() {
    if (busy) return; busy = true;                                              // chống bấm đúp: một lệnh đang bay thì bỏ qua
    try {
      const g = await bridge.call('getAutoRun').catch(() => null);               // lấy trạng thái + danh sách MỚI từ main (không tin bản nhớ ở giao diện)
      if (g && g.state && typeof g.state === 'object') { arView = g.state; arMenuSub(); draw(); }
      const items = g && g.config && Array.isArray(g.config.items) ? g.config.items.length : 0;
      const p = AS.plan({ running: arView.running === true, items, deckId: arSrcDeck });
      if (p.act === 'stop') { const r = await bridge.call('autoRunStop'); toast(r && r.ok === false ? AS.failText(r.reason) : 'Đã dừng Tự chạy'); return; }
      if (p.act === 'config') { toast(AS.failText(p.why)); openAutoRunDialog(); return; }
      const r = await bridge.call('autoRunStart', p.deckId ? [p.deckId] : []);
      if (r && r.ok === false) { toast(AS.failText(r.reason)); if (AS.opensDialog(r.reason)) openAutoRunDialog(); }
      else toast(AS.startedText(r, p.deckId));
    } catch (e) { toast('Không bật / tắt được Tự chạy'); }
    finally { busy = false; draw(); }
  }
  window.ytpCmds.register({ id: 'autorun-toggle', label: 'Tự chạy ▶/⏸ (bật / tắt)', tier: 1, group: 'Màn LED', modes: ['FULL'], run: toggle });
  btn.addEventListener('contextmenu', e => { e.preventDefault(); openAutoRunDialog(); });
  bridge.on('autorun', () => draw());
  draw();
})();

// UX.5a: ngăn CHUẨN BỊ (Tầng 2) — một nút trên thanh Dự án/Output mở bảng gom việc làm TRƯỚC giờ diễn: Soạn mẫu, lưới clip, Tải sẵn về máy, Test pattern, 4 ô T-Bar, Stinger.
// Chỉ FULL/SMIX (KARAOKE không thấy, R15); các nút chạy đúng lệnh có sẵn trong sổ lệnh, khối T-Bar/Stinger là chính các phần tử cũ (cùng id) dời ra khỏi ⚙ Bàn LED.
(function () {
  const btn = $('prepBtn'), pop = $('prepPop'); if (!btn || !pop) return;
  const close = () => { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  const open = () => { closeLedMenu(); pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); const f = pop.querySelector('.mitem:not(:disabled)'); f && f.focus({ preventScroll: true }); };
  btn.onclick = () => (pop.hidden ? open() : close());
  document.addEventListener('mousedown', e => { if (!pop.hidden && !pop.contains(e.target) && !btn.contains(e.target)) close(); }, true);
  document.addEventListener('keydown', e => {
    if (pop.hidden || dialogs > 0) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); btn.focus(); return; }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key) || !pop.contains(e.target) || e.target.tagName === 'INPUT') return;   // mũi tên chạy vòng giữa các nút (bỏ nút khoá); ô nhập số để yên
    const items = [...pop.querySelectorAll('.mitem:not(:disabled)')].filter(b => b.getClientRects().length > 0), i = items.indexOf(document.activeElement);
    if (!items.length) return; e.preventDefault(); e.stopPropagation();
    const k = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : e.key === 'ArrowDown' ? i + 1 : (i < 0 ? items.length - 1 : i - 1);
    items[(k + items.length) % items.length].focus({ preventScroll: true });
  }, true);
  for (const b of pop.querySelectorAll('[data-cmd]')) b.onclick = () => { close(); const r = window.ytpCmds.run(b.dataset.cmd, {}); if (!r.ok) toast('Không chạy được lệnh này (' + r.reason + ')'); };
  $('prepClips').onclick = () => { close(); setLedOpen(true, true); };
  $('prepCheck').onclick = () => { close(); openPreflightDialog(); };   // UX.7
  $('prepSupport').onclick = () => { close(); window.ytp.call('supportOpen', []); };   // U19.3
  const showSupport = c => { $('prepSupport').hidden = !(c && c.url); };
  window.ytp.on('support-conf', showSupport);
  Promise.resolve(window.ytp.call('supportGet', [])).then(showSupport, () => {});
  $('prepChat').onclick = () => { close(); if (window.ytpChat) window.ytpChat.toggle(); };   // U19.2c (hộp Chat với điện thoại)
  $('prepSizeLock').onclick = () => { close(); if (window.ytpLayoutCtl) window.ytpLayoutCtl.toggleLock(); };    // UX.10b (khoá kích thước bố cục)
  $('prepSizeReset').onclick = () => { close(); if (window.ytpLayoutCtl) window.ytpLayoutCtl.resetSize(); };    // UX.10b (về kích thước mặc định)
  for (const b of pop.querySelectorAll('[data-preset]')) b.onclick = () => { close(); if (window.ytpLayoutCtl) window.ytpLayoutCtl.applyPreset(b.dataset.preset); };    // UX.10c (bố cục mẫu)
  $('prepTest').onclick = () => { close(); setLedOpen(true, true); closeLedMenu(); $('ledSys').click(); if ($('ledSysTestBox').hidden) $('ledSysTest').click(); };   // mở menu LED ▾ với mục Test pattern đã bung
})();

// UX.7: «Kiểm tra trước khi diễn» (Tầng 2, chỉ FULL/SMIX). Logic phán xanh/vàng/đỏ ở renderer/preflight.js (thuần); dữ kiện màn Output/file thiếu/ffmpeg/ổ đĩa/lễ cưới do main gom (`preflightFacts`, chỉ đọc),
// mạng/pin/âm lượng lấy ngay ở đây. KHÔNG CHẶN việc gì, chỉ nhắc. Tự chạy một lần mỗi ngày khi bấm Mở LED (tắt được ngay trong hộp; nhớ bằng localStorage của máy).
const PF_LEVEL = { ok: 'ỔN', warn: 'CHÚ Ý', bad: 'LỖI', skip: 'BỎ QUA' };
const PF_STAY = new Set(['out-refresh', 'volume-up']);   // sửa xong vẫn ở lại hộp và kiểm lại; các nút còn lại mở hộp khác nên đóng hộp này trước
const PF_FIX = {
  'out-refresh': () => window.ytpCmds.run('out-refresh', {}),
  'settings-size': () => bridge.call('settingsOpen', ['size']),
  'settings-rec': () => bridge.call('settingsOpen', ['rec']),
  'open-clips': () => setLedOpen(true, true),
  'download': () => window.ytpCmds.run('download', {}),
  'live': () => window.ytpCmds.run('live', {}),
  'event-info': () => openTplEventDialog(),
  'volume-up': () => bridge.call('setVolume', [window.ytpPreflight.VOL_FIX])
};
const pfPrefs = () => { try { return { enabled: localStorage.getItem('pfAuto') !== '0', lastDay: localStorage.getItem('pfDay') || '' }; } catch (e) { return { enabled: true, lastDay: '' }; } };
const pfMarkToday = () => { try { localStorage.setItem('pfDay', window.ytpPreflight.dayKey(new Date())); } catch (e) { /* bỏ qua */ } };
/** Gom dữ kiện (main + cửa sổ chính) rồi phán. Phần nào không đọc được thì bỏ trống → «không biết», không ném lỗi. */
async function gatherPreflight() {
  const P = window.ytpPreflight; let f = {};
  let got = false;
  try { const r = await bridge.call('preflightFacts'); if (r && typeof r === 'object') { f = r; got = true; } } catch (e) { f = {}; }
  f.net = Object.assign({}, f.net, { online: navigator.onLine === true ? true : navigator.onLine === false ? false : null });
  try {
    if (typeof navigator.getBattery === 'function') {
      const b = await Promise.race([navigator.getBattery(), new Promise(r => setTimeout(() => r(null), 800))]);
      if (b) f.battery = { present: true, charging: b.charging === true, level: b.level };
    }
  } catch (e) { /* không đọc được pin: bỏ qua */ }
  f.volume = { level: snap && typeof snap.volume === 'number' ? snap.volume : null, locked: !!(snap && snap.masterLock) };
  const res = P.evaluate(f); res.noFacts = !got;   // main không trả dữ kiện (lỗi/chưa sẵn sàng): tự kiểm sẽ im lặng, chỉ bấm tay mới hiện
  return res;
}
async function openPreflightDialog(o) {
  const root = $('modal'), P = window.ytpPreflight;
  if (!P || !root.hidden) return;
  const prevFocus = document.activeElement; let res = o && o.result || null, busy = !res, gen = 0;
  pfMarkToday();
  const dlg = document.createElement('div');
  dlg.className = 'dlg pfdlg'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-label', 'Kiểm tra trước khi diễn');
  const h = document.createElement('h2'); h.textContent = 'Kiểm tra trước khi diễn';
  const head = document.createElement('p'); head.className = 'pfhead'; head.setAttribute('aria-live', 'polite');
  const list = document.createElement('div'); list.className = 'pflist'; list.setAttribute('role', 'list');
  const auto = document.createElement('label'); auto.className = 'pfauto';
  const cb = document.createElement('input'); cb.type = 'checkbox'; cb.id = 'pfAuto'; cb.checked = pfPrefs().enabled;
  cb.onchange = () => { try { localStorage.setItem('pfAuto', cb.checked ? '1' : '0'); } catch (e) { /* bỏ qua */ } };
  auto.append(cb, document.createTextNode('Tự kiểm khi bấm Mở LED lần đầu trong ngày'));
  const btns = document.createElement('div'); btns.className = 'dbtns';
  const again = document.createElement('button'); again.className = 'dbtn'; again.id = 'pfAgain'; again.textContent = 'KIỂM LẠI'; again.onclick = () => run();
  const done = document.createElement('button'); done.className = 'dbtn primary'; done.id = 'pfClose'; done.textContent = 'ĐÓNG'; done.onclick = () => close();
  btns.append(again, done);
  function draw() {
    head.textContent = busy || !res ? 'Đang kiểm…' : res.headline;
    head.className = 'pfhead' + (busy || !res ? '' : ' pf-' + res.worst);
    again.disabled = busy; list.textContent = '';
    if (!res) return;
    for (const it of res.items) {
      const row = document.createElement('div'); row.className = 'pfrow pf-' + it.level; row.setAttribute('role', 'listitem'); row.dataset.pf = it.id; row.dataset.level = it.level;
      const badge = document.createElement('span'); badge.className = 'pfbadge'; badge.textContent = PF_LEVEL[it.level] || it.level;   // chữ + màu, không chỉ dựa vào màu
      const txt = document.createElement('span'); txt.className = 'pftxt';
      const b = document.createElement('b'); b.textContent = it.title; txt.append(b);
      if (it.detail) { const s = document.createElement('small'); s.textContent = it.detail; txt.append(s); }
      row.append(badge, txt);
      if (it.fix && PF_FIX[it.fix.id]) {
        const fx = document.createElement('button'); fx.className = 'dbtn pffix'; fx.dataset.fix = it.fix.id; fx.textContent = it.fix.label;
        fx.onclick = () => fixIt(it.fix.id);
        row.append(fx);
      }
      list.append(row);
    }
  }
  async function run() {
    const my = ++gen; busy = true; draw();
    let r = null; try { r = await gatherPreflight(); } catch (e) { r = P.evaluate({}); }
    if (my !== gen || root.hidden) return;
    res = r; busy = false; draw();
    const f = list.querySelector('.pffix'); (f || done).focus({ preventScroll: true });
  }
  async function fixIt(id) {
    const stay = PF_STAY.has(id);
    if (!stay) close();
    try { const r = await PF_FIX[id](); if (r && r.ok === false) toast('Không chạy được (' + (r.reason || 'lỗi') + ')'); } catch (e) { toast('Không chạy được: ' + (e && e.message || e)); }
    if (stay && !root.hidden) setTimeout(run, 400);   // chờ danh sách màn hình / âm lượng cập nhật rồi kiểm lại
  }
  const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
  function close() {
    gen++; document.removeEventListener('keydown', onKey, true);
    root.hidden = true; root.innerHTML = ''; dialogs = Math.max(0, dialogs - 1); lastControlAt = Date.now();
    if (prevFocus && prevFocus.isConnected) prevFocus.focus();
  }
  dlg.append(h, head, list, auto, btns);
  document.addEventListener('keydown', onKey, true);
  root.innerHTML = ''; root.appendChild(dlg); root.hidden = false; dialogs++;
  draw(); if (busy) run(); else done.focus({ preventScroll: true });
}
/** Gọi sau khi bấm Mở LED: mỗi ngày kiểm một lần (nếu còn bật). Ổn → chỉ báo nhỏ; có vàng/đỏ → mở hộp (trừ khi ĐANG DIỄN / đang có hộp khác / main đã hiện hộp «chưa thấy màn hình» → chỉ báo nhỏ). KARAOKE không bao giờ (R15). */
function pfAutoRun(quiet) {
  const P = window.ytpPreflight; if (!P || inKaraoke()) return;
  const today = P.dayKey(new Date()); if (!P.autoDue(pfPrefs(), today)) return;
  gatherPreflight().then(res => {
    if (res.noFacts) return;   // không đọc được dữ kiện: không làm phiền, không tính là đã kiểm hôm nay
    pfMarkToday();
    if (res.worst === 'ok') { toast('Kiểm trước giờ diễn: mọi thứ ổn'); return; }
    if (quiet || document.body.classList.contains('m-live') || !$('modal').hidden) { toast('Kiểm trước giờ diễn: ' + res.headline); return; }
    openPreflightDialog({ result: res });
  }).catch(() => { /* kiểm lỗi thì thôi, không ảnh hưởng việc mở LED */ });
}

// UX.2b: nút GO — chạy lá bài kế tiếp của Kịch Bản đang chọn bằng đúng `deckRunNext` (main/deckrun.js), không viết lại logic chạy lá.
// Logic hiển thị/chống bấm đúp ở renderer/go.js (thuần). Enter = GO ở FULL/SMIX khi không gõ chữ / không ở nút / không mở hộp thoại; Space vẫn là Phát/Dừng như cũ.
(function () {
  const bar = $('goBar'), G = window.ytpGo; if (!bar || !G) return;
  const KEY = 'goCooldown', rd = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
  const gate = G.createGate(rd() === null ? G.DEFAULT_COOLDOWN : rd());
  let decks = [], live = { deckId: null, played: [], last: null, next: null }, busy = false, coolT = 0;
  const btn = $('goBtn'), selDeck = $('goDeck'), selCool = $('goCool');
  const deck = () => (live.deckId ? decks.find(d => d.id === live.deckId) || null : null);
  const nm = c => (c ? (c.icon ? c.icon + ' ' : '') + c.label : '—');
  function draw() {
    const v = G.view(deck(), live);
    $('goLabel').textContent = v.label; $('goLabel').classList.toggle('long', v.label.length > 4); $('goHint').textContent = v.hint;   // UX.12: nhãn dài («CHỌN KỊCH BẢN») co chữ, không tràn ra ngoài nút
    btn.disabled = !v.canGo; btn.classList.toggle('end', v.status === 'end');
    $('goCur').textContent = nm(v.current); $('goNext').textContent = v.status === 'end' ? 'HẾT KỊCH BẢN' : nm(v.next);
    $('goBack').disabled = !v.canBack; $('goSkip').disabled = !v.canSkip;
    selDeck.textContent = '';
    selDeck.appendChild(Object.assign(document.createElement('option'), { value: '', textContent: decks.length ? '— chọn Kịch Bản —' : 'Chưa có Kịch Bản' }));
    for (const d of decks) selDeck.appendChild(Object.assign(document.createElement('option'), { value: d.id, textContent: d.icon + ' ' + d.name }));
    selDeck.value = live.deckId && decks.some(d => d.id === live.deckId) ? live.deckId : '';
    btn.title = v.canGo ? 'Chạy: ' + (v.next ? v.next.label : '') + ' (phím Enter)' : v.hint;
    drawHints();
    outStateDraw();   // UX.3: «Tiếp theo» đổi theo lá kế
  }
  window.__goNextInfo = () => {   // UX.3: chỉ ĐỌC — lá kế của Kịch Bản đang chọn (và clip trong lưới nếu lá đó là clip)
    const v = G.view(deck(), live), d = deck(), card = d && v.next ? d.cards.find(c => c.id === v.next.id) : null;
    return { status: v.status, nextLabel: v.next ? v.next.label : '', nextClipId: card && card.type === 'clip' && typeof card.clipId === 'string' ? card.clipId : '' };
  };
  async function go() {
    if (busy || btn.disabled) return;
    if (!gate.tryGo()) return;                                               // đang trong khoảng nghỉ: bỏ qua im lặng (chống bấm đúp lỡ tay)
    busy = true; btn.classList.add('cool'); clearTimeout(coolT); coolT = setTimeout(() => btn.classList.remove('cool'), gate.cooldown());
    try { const r = await bridge.call('deckRunNext', [live.deckId]); toast((r && r.msg ? r.msg : 'Đã chạy lá bài') + (r && r.ok && r.done ? ' · Hết kịch bản' : '')); if (r && r.ok === false && r.reason === 'NOTHING' && window.__alHooks) window.__alHooks.file({ name: 'các lá còn lại', kind: 'card', canSkip: false }); }   // UX.7b
    catch (e) { toast('Không chạy được: ' + ((e && e.message) || 'lỗi không rõ')); }
    finally { busy = false; }
  }
  async function act(method, okMsg) {
    const id = live.deckId; if (!id || busy) return; busy = true;
    try { const r = await bridge.call(method, [id]); toast(r ? okMsg(r) : 'Không còn lá nào để làm việc này'); } catch (e) { toast('Không làm được: ' + ((e && e.message) || 'lỗi không rõ')); } finally { busy = false; }
  }
  btn.onclick = go;
  $('goBack').onclick = () => act('deckBack', () => 'Đã lùi một lá — GO sẽ chạy lại lá đó');
  $('goSkip').onclick = () => act('deckSkip', r => 'Đã bỏ qua: ' + r.label);
  $('goStop').onclick = async () => {
    try { await bridge.call('sfxStopAll'); if (snap && snap.state === 'PLAYING') await bridge.call('pause'); toast('Đã dừng hiệu ứng và tạm dừng nhạc'); } catch (e) { toast('Không dừng được: ' + ((e && e.message) || 'lỗi không rõ')); }
  };
  selDeck.onchange = async () => { const ok = await bridge.call('deckSetActive', [selDeck.value || null]); if (!ok) toast('Kịch Bản không còn'); live = await bridge.call('deckLive').catch(() => live) || live; draw(); };
  selCool.value = String(gate.cooldown()); if (selCool.value !== String(gate.cooldown())) selCool.value = '400';
  selCool.onchange = () => { gate.setCooldown(selCool.value); try { localStorage.setItem(KEY, String(gate.cooldown())); } catch (e) { /* bỏ qua */ } };
  // pha capture: chạy trước trình xử lý phím chung (nó gọi preventDefault cho Enter ở nền trang); video đang toàn màn hình thì mọi phím là "thoát toàn màn hình", không phải GO
  document.addEventListener('keydown', e => {
    if (!G.isGoKey(e, { mode: window.ytpCommands.curMode(document), dialogs: dialogs + ($('modal').hidden ? 0 : 1) + (deckDlg || arDlg ? 1 : 0) + (fullscreen ? 1 : 0) })) return;
    e.preventDefault(); go();
  }, true);
  // UX.2c: thanh "Gợi ý cho đoạn này" — CHỈ hiện nút liên quan tới đoạn đang chạy (hoặc đoạn chọn tay); không tự bấm, không đổi bố cục khác.
  const SEC = window.ytpSections, hintBar = $('goHintBar'), hintList = $('goHints'), hintName = $('goHintName'), selSec = $('goSec');
  let secOv = '';
  function drawHints() {
    selSec.textContent = '';
    selSec.appendChild(Object.assign(document.createElement('option'), { value: '', textContent: 'Đoạn: tự theo kịch bản' }));
    for (const s of secCfg.sections) selSec.appendChild(Object.assign(document.createElement('option'), { value: s.id, textContent: s.name }));
    if (secOv && !secCfg.sections.some(s => s.id === secOv)) secOv = '';
    selSec.value = secOv;
    const p = secCfg.on ? SEC.pick(deck(), live, secCfg, secOv) : null;
    hintList.textContent = '';
    if (!p) { hintBar.hidden = true; return; }
    hintBar.hidden = false; hintName.textContent = 'Gợi ý cho đoạn «' + p.name + '»';
    const mode = window.ytpCommands.curMode(document), reg = window.ytpCmds;
    const okIds = reg.list({ mode }).filter(c => !c.danger && !c.confirm && (!document.body.classList.contains('m-live') || c.tier === 1)).map(c => c.id);   // UX.6b: ĐANG DIỄN chỉ gợi ý nút Tầng 1
    const ids = SEC.hintsFor(secCfg, p.id, okIds);
    for (const id of ids) {
      const b = document.createElement('button'); b.className = 'gohint nav'; b.dataset.cmd = id; b.textContent = SEC.labelOf(id, reg.get(id).label);
      b.title = reg.get(id).label + ' — chỉ gợi ý, bấm mới chạy';
      b.onclick = () => { const r = reg.run(id, { mode }); if (!r.ok) toast('Không chạy được lệnh này (' + r.reason + ')'); };
      hintList.appendChild(b);
    }
    if (!ids.length) hintList.appendChild(Object.assign(document.createElement('span'), { className: 'gohnone', textContent: 'Đoạn này chưa có nút gợi ý (sửa ở Cài đặt → Giao diện)' }));
  }
  selSec.onchange = () => { secOv = selSec.value; drawHints(); };
  $('goHintOff').onclick = async () => { try { const r = await bridge.call('setSections', [SEC.setOn(secCfg, false)]); if (r) { secCfg = SEC.normalize(r); drawHints(); } toast('Đã tắt gợi ý — bật lại ở Cài đặt → Giao diện'); } catch (e) { toast('Không tắt được gợi ý'); } };
  new MutationObserver(drawHints).observe(document.body, { attributes: true, attributeFilter: ['class'] });   // đổi chế độ: lọc lại nút gợi ý theo chế độ mới
  bridge.on('sections-conf', c => { secCfg = SEC.normalize(c); drawHints(); });
  // UX.4c: Cài đặt → «Ghi hình & Phát trực tiếp» nhờ cửa sổ này mở đúng hộp có sẵn (main đã kiểm tên + chế độ; ở đây kiểm lại). Chỉ mở hộp, không bắt đầu ghi/phát.
  bridge.on('open-clipsrc', id => { if (inKaraoke() || typeof id !== 'string' || !clipFindById(id)) return; clipSrcOpen(id); });   // U10.2c-3b: thư viện → chuột phải mục → «Cài đặt nguồn…» (main chỉ gửi id clip; KARAOKE không làm gì)
  bridge.on('open-dialog', n => { if (inKaraoke()) return; closeLedMenu(); if (n === 'rec') openRecDialog(); else if (n === 'replay') openReplayDialog(); else if (n === 'live') openLiveDialog(); });
// UX.5c: Cài đặt → Dự án nhờ chạy Hoàn tác / mở lại dự án gần đây: dùng đúng projectRun (hộp xác nhận, tiến độ, thông báo, trạng thái dự án như bấm ở nơi khác). Chỉ FULL/SMIX.
bridge.on('onboard-replay', () => { if (inKaraoke()) return; closeLedMenu(); if (window.ytpOnboardUI) window.ytpOnboardUI.start('replay'); });   // UX.12b-3: Cài đặt → Thông tin → «Xem lại hướng dẫn»
bridge.on('project-run', r => { if (inKaraoke() || !r || typeof r !== 'object') return; closeLedMenu(); if (r.kind === 'undo') projectRun('undo'); else if (r.kind === 'open' && typeof r.path === 'string' && r.path) projectRun('open', r.path); });
  bridge.call('getSections').then(c => { secCfg = SEC.normalize(c); drawHints(); }).catch(() => { /* giữ mẫu mặc định */ });
  bridge.on('decks-list', l => { decks = Array.isArray(l) ? l : []; draw(); });
  bridge.on('decks-live', l => { if (l && typeof l === 'object' && Array.isArray(l.played)) live = l; draw(); });
  bridge.call('decksList').then(l => { decks = Array.isArray(l) ? l : []; return bridge.call('deckLive'); }).then(l => { if (l && typeof l === 'object' && Array.isArray(l.played)) live = l; draw(); }).catch(() => draw());
  draw();
})();

// Icon tròn ở đầu trang: bấm = bấm nút tương ứng ở cột trái (kể cả khi cột trái đang ẩn); đồng bộ trạng thái sáng
document.querySelectorAll('.tbtn').forEach(t => {
  if (!t.dataset.for) return;   // UX.11b: «… Thêm» (#tMore) không có nút gốc — do topbarui.js lo
  const src = $(t.dataset.for);
  t.onclick = () => src.click();
  const sync = () => t.classList.toggle('on', src.classList.contains('on'));
  new MutationObserver(sync).observe(src, { attributes: true, attributeFilter: ['class'] }); sync();
});

// MASTER ÂM THANH (GĐ15.2): popup fader + nút nhanh. Chỉ nối vào lệnh có sẵn (setVolume, setDuck, fadeOut), không có logic âm lượng mới.
let mpPrevVol = 0;
function renderMaster() {
  if (!snap) return;
  const v = typeof snap.volume === 'number' ? snap.volume : 100, lk = !!snap.masterLock;
  if (v > 0) mpPrevVol = v;
  if ($('masterPop').hidden) return;
  if (document.activeElement !== $('mpRange')) $('mpRange').value = v;
  $('mpVal').textContent = v + '%';
  document.querySelectorAll('#mpQuick .mpq').forEach(b => b.classList.toggle('on', Number(b.dataset.v) === v));
  $('mpMute').classList.toggle('on', v === 0);
  $('mpDim').classList.toggle('on', !!snap.duck);
  $('mpFade').classList.toggle('on', !!snap.fading);
  $('mpLock').setAttribute('aria-pressed', String(lk)); $('mpLock').textContent = lk ? '🔒 Đã khoá' : '🔓 Khoá';
  for (const el of [$('mpRange'), $('mpMute'), ...document.querySelectorAll('#mpQuick .mpq')]) el.disabled = lk;
}
// S3.9: ở khung Console, Master là cột thường trực (không còn popup)
const mpDocked = () => $('masterPop').classList.contains('docked');
function dockMaster(on) {
  const p = $('masterPop');
  if (on === mpDocked()) return;
  p.classList.toggle('docked', on); p.hidden = !on; p.removeAttribute('style');
  (on ? $('dash') : document.body).append(p);
  meter.reset(); bridge.call('levelWatch', [on]);
  if (on) { renderMaster(); if (!meterRaf) meterRaf = requestAnimationFrame(meterLoop); }
}
function openMasterPop() {
  if (mpDocked()) { ($('mpRange').disabled ? $('mpLock') : $('mpRange')).focus({ preventScroll: true }); return; }
  const p = $('masterPop'), r = $('volRange').getBoundingClientRect();
  p.hidden = false;
  const w = p.offsetWidth, h = p.offsetHeight;
  p.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
  p.style.top = Math.max(8, Math.min(innerHeight - h - 8, r.top - h - 12)) + 'px';
  renderMaster(); meter.reset(); bridge.call('levelWatch', [true]); if (!meterRaf) meterRaf = requestAnimationFrame(meterLoop);
  const f = $('mpLock').disabled ? $('mpLock') : $('mpRange'); f.focus({ preventScroll: true });
}
// Đồng hồ mức (GĐ15.4): chỉ đo khi popup mở (main bật 'level-watch'); mô hình + hàm vẽ nằm ở meter.js (test bằng node)
const meter = window.ytpMeter.createMeterModel();
let meterRaf = 0;
function drawMeterNow() {
  const cv = $('mpMeter'), v = meter.view(performance.now()), cs = getComputedStyle(document.body);
  const dpr = window.devicePixelRatio || 1, r = cv.getBoundingClientRect();
  const w = Math.max(8, Math.round(r.width * dpr)), h = Math.max(8, Math.round(r.height * dpr));
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  window.ytpMeter.drawMeter(cv, v, { bg: cs.getPropertyValue('--well').trim() || '#0b0b12', peak: cs.getPropertyValue('--fg').trim() || '#fff', tick: cs.getPropertyValue('--hb').trim() || '#ffffff66' });
  $('mpLive').textContent = window.ytpMeter.fmtDb(v.live); $('mpPeak').textContent = window.ytpMeter.fmtDb(v.hold);
  $('mpPeak').classList.toggle('clip', v.clip);
  $('mpHint').hidden = v.ok || !snap || snap.state !== 'PLAYING';
}
function meterLoop() { if ($('masterPop').hidden) { meterRaf = 0; return; } drawMeterNow(); meterRaf = requestAnimationFrame(meterLoop); }
bridge.on('level', d => { if (!$('masterPop').hidden) meter.push(d, performance.now()); });
function closeMasterPop(refocus) {
  if ($('masterPop').hidden || mpDocked()) return;
  $('masterPop').hidden = true; bridge.call('levelWatch', [false]); meter.reset();
  if (refocus) $('volRange').focus({ preventScroll: true });
}
$('volRange').addEventListener('contextmenu', e => { e.preventDefault(); $('masterPop').hidden || mpDocked() ? openMasterPop() : closeMasterPop(); });
$('mpClose').onclick = () => closeMasterPop(true);
$('mpRange').addEventListener('input', () => bridge.call('setVolume', [Number($('mpRange').value)]));
document.querySelectorAll('#mpQuick .mpq').forEach(b => { b.onclick = () => bridge.call('setVolume', [Number(b.dataset.v)]); });
$('mpMute').onclick = () => bridge.call('setVolume', [snap && snap.volume === 0 ? (mpPrevVol || 50) : 0]);
$('mpDim').onclick = () => bridge.call('setDuck', [!(snap && snap.duck), false]);
$('mpFade').onclick = doFadeOut;
$('mpLock').onclick = () => bridge.call('setMasterLock', [!(snap && snap.masterLock)]);
document.addEventListener('mousedown', e => { if (!$('masterPop').hidden && !e.target.closest('#masterPop, #volRange')) closeMasterPop(false); }, true);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('masterPop').hidden && !mpDocked() && dialogs === 0) { e.preventDefault(); e.stopPropagation(); closeMasterPop(true); return; }
  const inInput = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '') && e.target.type !== 'range';
  if (!inInput && dialogs === 0 && !fullscreen && !e.ctrlKey && !e.altKey && !e.metaKey && (e.key === 'v' || e.key === 'V')) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) ($('masterPop').hidden || mpDocked() ? openMasterPop() : closeMasterPop(true)); }
}, true);

// ------------------------------------------------------------------ UX.6b: công tắc CHUẨN BỊ ⇄ ĐANG DIỄN
// Luật xếp lệnh (tự do / ẩn / giữ) nằm ở showmode.js (thuần, có test); chống ngủ máy ở main/showguard.js. Ở đây chỉ NỐI vào giao diện:
// body.m-live (chỉ ngoài KARAOKE, R15) · data-live="hide|hold" gắn lên nút của lệnh · giữ nút 1,5 giây (vòng tiến độ) · chặn phím tắt Tầng 2 / nguy hiểm.
(() => {
  const SM = window.ytpShowMode, reg = window.ytpCmds, sm = SM.create(), hold = SM.createHold();
  const rawRun = reg.run.bind(reg), rawReg = { get: reg.get, list: reg.list, run: rawRun };
  let live = false, passing = false, holdEl = null, raf = 0, suppressUntil = 0;
  const mode = () => window.ytpCommands.curMode(document), active = () => live && mode() !== 'KARAOKE';
  const holdTxt = () => (hold.ms / 1000).toLocaleString('vi-VN') + ' giây';
  const cmdOfEl = el => { const id = el && el.id; return id ? reg.list().find(c => c.el === id) || null : null; };

  // Mọi đường chạy lệnh qua sổ (nút gợi ý, hàng GO, sau này tìm lệnh Ctrl+Shift+P) đều đi qua luật ĐANG DIỄN.
  reg.run = (id, ctx) => {
    if (!active()) return rawRun(id, ctx);
    passing = true;
    try { return sm.run(rawReg, id, Object.assign({ mode: mode() }, ctx)); } finally { passing = false; }
  };

  function mark() {
    const on = active();
    for (const c of reg.list()) {
      if (!c.el) continue; const el = $(c.el); if (!el) continue;
      const v = on ? sm.classify(c, mode()) : 'free';
      if (v === 'free') delete el.dataset.live; else el.dataset.live = v;
    }
  }
  function apply(s) {
    live = !!(s && s.live === true);
    const on = active(); sm.setLive(on);
    document.body.classList.toggle('m-live', on);
    const sw = $('liveSw');
    sw.setAttribute('aria-pressed', String(on)); $('liveSwLbl').textContent = on ? 'ĐANG DIỄN' : 'CHUẨN BỊ'; $('liveSwIc').textContent = on ? '🔒' : '🔓';
    sw.title = on ? 'ĐANG DIỄN: nút Tầng 1 to hơn, việc chuẩn bị đã ẩn, việc nguy hiểm khoá. GIỮ nút này ' + holdTxt() + ' để về CHUẨN BỊ.'
      : 'Bấm một lần để vào ĐANG DIỄN: nút Tầng 1 to hơn, ẩn việc chuẩn bị, khoá việc nguy hiểm (giữ nút ' + holdTxt() + ' mới chạy), máy không tự tắt màn hình. Muốn thoát phải giữ nút.';
    mark(); if (!on) stopHold();
  }
  window.ytpLiveSetPinned = ids => { sm.setPinned(ids); mark(); };   // UX.9b: nút đã ghim ra ngoài dùng được cả khi ĐANG DIỄN

  function stopHold() {
    if (raf) cancelAnimationFrame(raf); raf = 0; hold.cancel();
    if (holdEl) { holdEl.classList.remove('holding'); holdEl.style.removeProperty('--hold'); holdEl = null; }
  }
  function startHold(el) {
    const c = cmdOfEl(el); if (!c) return;
    stopHold(); holdEl = el; el.classList.add('holding'); hold.begin(c.id, performance.now());
    const step = now => {
      if (!holdEl) return;
      holdEl.style.setProperty('--hold', String(hold.progress(now)));
      if (hold.tick(now)) {
        const id = hold.key(); stopHold(); suppressUntil = performance.now() + 700;   // cú click sinh ra khi nhả chuột sau khi giữ đủ không được chạy lần hai
        const r = reg.run(id, { mode: mode(), held: true }); if (!r.ok) toast('Không chạy được lệnh này (' + r.reason + ')');
        return;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }

  // UX.11b (sửa lỗi): giữ đủ 1,5 giây trên #liveSw để THOÁT ĐANG DIỄN → nút đổi nhãn/vị trí và mất data-live="hold", nên cú click sinh ra lúc nhả chuột lọt qua bộ chặn bên dưới
  // (nó chỉ chặn nút còn data-live="hold") và bật lại ĐANG DIỄN ngay nếu con trỏ vẫn nằm trên nút. Chặn riêng cú click ngay sau một lần giữ đủ.
  document.addEventListener('click', e => {
    if (passing || performance.now() >= suppressUntil) return;   // passing: chính cú click do lệnh «giữ đủ» phát ra phải chạy
    const sw = e.target && e.target.closest ? e.target.closest('#liveSw') : null; if (!sw) return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  // click thường lên nút «giữ» = không chạy, chỉ nhắc cách làm (chạy thật chỉ qua reg.run với held = true -> passing)
  document.addEventListener('click', e => {
    if (!active() || passing) return;
    const el = e.target && e.target.closest ? e.target.closest('[data-live="hold"]') : null; if (!el) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (performance.now() < suppressUntil) return;
    const c = cmdOfEl(el); toast('Đang diễn: GIỮ nút ' + holdTxt() + (c ? ' để chạy «' + c.label + '»' : ''), 2600);
  }, true);
  document.addEventListener('pointerdown', e => {
    if (!active() || e.button !== 0) return;
    const el = e.target && e.target.closest ? e.target.closest('[data-live="hold"]') : null; if (el) startHold(el);
  }, true);
  for (const n of ['pointerup', 'pointercancel']) document.addEventListener(n, () => { if (holdEl) stopHold(); }, true);
  document.addEventListener('pointermove', e => { if (holdEl && !holdEl.contains(e.target)) stopHold(); }, true);
  document.addEventListener('keyup', e => { if ((e.key === 'Enter' || e.key === ' ') && holdEl) stopHold(); }, true);
  document.addEventListener('keydown', e => {
    if (!active()) return;
    const mod = e.ctrlKey || e.metaKey, tg = e.target || {}, typing = /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName || '') || tg.isContentEditable === true;
    if ((e.key === 'Enter' || e.key === ' ') && !mod && !e.altKey) {   // bàn phím: giữ Enter / Space trên nút «giữ» cũng đủ
      const f = document.activeElement;
      if (f && f.matches && f.matches('[data-live="hold"]')) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) startHold(f); return; }
    }
    if (e.repeat || (typing && !mod)) return;
    const k = (mod ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey && e.key.length > 1 ? 'Shift+' : '') + (e.key.length === 1 ? e.key.toUpperCase() : e.key);
    const v = sm.hotkeyVerdict(reg, k, mode()); if (v === 'free') return;
    e.preventDefault(); e.stopImmediatePropagation();
    const c = reg.list().find(x => x.hotkey === k);
    toast(v === 'hold' ? 'Đang diễn: «' + (c ? c.label : k) + '» phải GIỮ nút ' + holdTxt() + ' (không chạy bằng phím)' : 'Đang diễn: «' + (c ? c.label : k) + '» tạm ẩn — về CHUẨN BỊ để dùng', 2800);
  }, true);

  $('liveSw').addEventListener('click', async () => {
    try {
      const s = await bridge.call('showModeSet', [!live]); apply(s);
      toast(s && s.live ? 'ĐANG DIỄN: nút Tầng 1 to hơn, việc nguy hiểm phải giữ nút ' + holdTxt() + (s.blocking ? ' · máy không tự tắt màn hình' : '') : 'Đã về CHUẨN BỊ');
    } catch (e) { toast('Không đổi được chế độ diễn: ' + ((e && e.message) || 'lỗi không rõ')); }
  });
  bridge.on('show-mode', s => apply(s));
  new MutationObserver(() => apply({ live })).observe(document.body, { attributes: true, attributeFilter: ['class'] });   // đổi KARAOKE/FULL/SMIX: dựng lại theo chế độ mới (KARAOKE: m-live luôn tắt)
  bridge.call('showModeGet').then(s => apply(s)).catch(() => apply({ live: false }));
})();

// UX.9b: GHIM ra ngoài + đếm mức dùng. Chuột phải lên một lệnh Tầng 2/3 → «Ghim ra ngoài» / «Bỏ ghim» (tối đa 5 nút, không ghim được Tầng 1 / việc nguy hiểm / lệnh phụ thuộc ngữ cảnh — luật ở renderer/usage.js).
// Nút ghim hiện ở hàng #pinBar (ẩn khi chưa ghim gì), chạy qua sổ lệnh nên luật ĐANG DIỄN vẫn áp (lệnh đã ghim được coi như Tầng 1). Mỗi lần dùng lệnh được đếm NGAY TRÊN MÁY NÀY
// (Settings.uiUsage — không gửi đi đâu, không theo file Dự án). Chỉ FULL/SMIX: KARAOKE không có menu ghim, không hàng ghim, không đếm (R15).
(function () {
  const U = window.ytpUsage, PAL = window.ytpPalette, reg = window.ytpCmds, bar = $('pinBar'), list = $('pinList'); if (!U || !PAL || !bar || !list) return;
  const mode = () => window.ytpCommands.curMode(document), inKar = () => mode() === 'KARAOKE', opts = { hidden: id => PAL.hidden(id) };
  let st = U.defaults(), dirty = false, timer = 0, syncs = [], drawKey = null, byEl = null; const bumpFns = [];
  const flush = () => { clearTimeout(timer); timer = 0; if (!dirty) return; dirty = false; bridge.call('setUiUsage', [st]).catch(() => { /* lưu không được: giữ bản trong bộ nhớ */ }); };
  const later = () => { dirty = true; if (!timer) timer = setTimeout(flush, 1500); };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const WHY = { full: 'Đã ghim đủ ' + U.PIN_MAX + ' nút — bỏ ghim một nút trước', tier1: 'Lệnh này đã nằm ngoài mặt rồi', danger: 'Việc nguy hiểm không ghim ra ngoài được', context: 'Lệnh này chỉ dùng trong ngữ cảnh riêng, không ghim được', mode: 'Lệnh này không ghim được ở chế độ này', already: 'Đã ghim rồi', unknown: 'Không tìm thấy lệnh này' };

  function drawPins() {
    const m = mode(), cmds = m === 'KARAOKE' ? [] : U.pinned(st, reg, m), key = m + '|' + cmds.map(c => c.id).join(',');
    if (key === drawKey) return; drawKey = key;
    for (const s of syncs) s.disconnect(); syncs = []; list.textContent = '';
    if (window.ytpLiveSetPinned) window.ytpLiveSetPinned(cmds.map(c => c.id));
    bar.hidden = !cmds.length;
    for (const c of cmds) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'pinbtn nav'; b.dataset.pin = c.id; b.textContent = U.shortLabel(c.label);
      b.title = c.label + ' — chuột phải: Bỏ ghim';
      b.onclick = () => { const r = reg.run(c.id, { mode: mode() }); if (!r.ok) toast('Không chạy được lệnh này (' + r.reason + ')'); };
      const src = c.el ? $(c.el) : null;
      if (src) { const sync = () => { b.disabled = !!src.disabled; }; const mo = new MutationObserver(sync); mo.observe(src, { attributes: true, attributeFilter: ['disabled'] }); syncs.push(mo); sync(); }   // nút gốc đang khoá (chưa có clip…) thì nút ghim cũng mờ
      list.appendChild(b);
    }
  }
  const adopt = v => { const n = U.normalize(v); if (same(n, st)) return; st = n; drawPins(); for (const f of bumpFns) f(); };

  // ---- đếm: mọi lệnh chạy qua sổ (nút ngoài mặt, nút ghim, gợi ý, Ctrl+Shift+P) + cú bấm thẳng vào nút gốc (không đi qua sổ)
  const count = id => { if (inKar()) return; st = U.bump(st, id); later(); for (const f of bumpFns) f(); };
  reg.onRun(ev => count(ev.id));
  document.addEventListener('click', e => {
    if (reg.running() || inKar() || !e.target || !e.target.closest) return;       // cú click do chính lệnh gây ra (bindDom bấm nút gốc) không đếm lần hai
    if (e.target.closest('[data-cmd],[data-pin]')) return;                       // nút đã đi qua sổ lệnh → onRun đã đếm
    byEl = byEl || new Map(reg.list().filter(c => c.el).map(c => [c.el, c.id]));
    for (let n = e.target; n && n.nodeType === 1; n = n.parentElement) { if (n.id && byEl.has(n.id)) { if (!n.disabled && !n.dataset.live) count(byEl.get(n.id)); return; } }
  });

  // ---- chuột phải: Ghim ra ngoài / Bỏ ghim (bubble: nơi nào đã có menu chuột phải riêng — ô clip, Tự chạy, âm lượng — thì giữ nguyên, không đè)
  function cmdAt(t) {
    byEl = byEl || new Map(reg.list().filter(c => c.el).map(c => [c.el, c.id]));
    for (let n = t; n && n.nodeType === 1; n = n.parentElement) {
      const d = n.dataset || {};
      if (d.pin && reg.get(d.pin)) return reg.get(d.pin);
      if (d.cmd && reg.get(d.cmd)) return reg.get(d.cmd);
      if (n.id && byEl.has(n.id)) return reg.get(byEl.get(n.id));
    }
    return null;
  }
  function toggle(c) {
    const r = U.togglePin(st, c.id, reg, opts);
    if (!r.ok) { toast(WHY[r.reason] || 'Không ghim được lệnh này'); return; }
    st = r.state; flush(); drawPins(); for (const f of bumpFns) f();
    toast(r.unpinned ? 'Đã bỏ ghim «' + U.shortLabel(c.label) + '»' : 'Đã ghim «' + U.shortLabel(c.label) + '» ra ngoài — chuột phải vào nút để bỏ ghim');
  }
  document.addEventListener('contextmenu', e => {
    if (e.defaultPrevented || inKar() || dialogs > 0 || !e.target || !e.target.closest) return;
    if (e.target.closest('input,textarea,select,[contenteditable="true"]')) return;
    const c = cmdAt(e.target); if (!c) return;
    const m = U.menuFor(st, c, reg, mode(), opts); if (!m) return;
    e.preventDefault();
    openCardMenu(null, e, e.target, { title: c.label, sub: (c.tier === 2 ? 'Chuẩn bị' : 'Cài đặt') + ' · ' + c.group, groups: [[{ icon: 'pin', label: m.label, disabled: m.disabled, why: m.why, run: () => toggle(c) }]] });
  });

  // ---- UX.9c: gợi ý ghim MỘT lần. Lệnh Tầng 2/3 dùng ≥ ngưỡng lần → hiện thanh «Bạn dùng «…» N lần — ghim ra ngoài?» (không tự ghim, không tự đổi bố cục).
  // «Đã gợi ý» ghi ngay lúc HIỆN (usage.dismiss) nên mỗi lệnh chỉ gợi ý đúng một lần, kể cả khi tắt app mà chưa trả lời. Không hiện ở KARAOKE (R15) và khi ĐANG DIỄN.
  const hbar = $('pinHintBar'), htext = $('pinHintText'); let hintId = null;
  const hideHint = () => { hintId = null; if (hbar) hbar.hidden = true; };
  function drawHint() {
    if (!hbar || !htext) return;
    const live = document.body.classList.contains('m-live');
    if (inKar() || live) { if (hintId) hideHint(); return; }
    if (hintId) { const c = reg.get(hintId), m = mode(); if (!c || !c.modes.includes(m) || U.isPinned(st, hintId) || !st.on) hideHint(); return; }   // đang hiện: chỉ rút lại khi hết hợp lệ
    const sug = U.suggest(st, reg, { mode: mode(), hidden: opts.hidden }); if (!sug) return;
    hintId = sug.cmd.id; htext.textContent = U.hintText(sug.cmd, sug.count); hbar.hidden = false;
    st = U.dismiss(st, hintId); flush2();
  }
  const flush2 = () => { dirty = true; flush(); };
  const hint = { ok: () => { const c = hintId && reg.get(hintId); hideHint(); if (c) toggle(c); }, later: () => hideHint(), off: () => { hideHint(); st = U.setOn(st, false); flush2(); toast('Đã tắt gợi ý ghim — bật lại ở Cài đặt → Giao diện'); } };
  if (hbar) { $('pinHintOk').onclick = hint.ok; $('pinHintLater').onclick = hint.later; $('pinHintOff').onclick = hint.off; }
  bumpFns.push(drawHint);
  new MutationObserver(drawHint).observe(document.body, { attributes: true, attributeFilter: ['class'] });

  new MutationObserver(drawPins).observe(document.body, { attributes: true, attributeFilter: ['class'] });   // đổi KARAOKE/FULL/SMIX: dựng lại hàng ghim theo chế độ mới
  bridge.on('ui-usage', v => { if (!dirty) adopt(v); });                                                      // máy chỉ có một cửa sổ chủ, nhưng Cài đặt (9c) cũng đổi được → đồng bộ
  window.addEventListener('beforeunload', flush); document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  window.ytpUsageCtl = { get: () => st, set: s => { st = U.normalize(s); later(); drawPins(); for (const f of bumpFns) f(); }, flush, onChange: f => { if (typeof f === 'function') bumpFns.push(f); } };   // cho 9c (gợi ý) và test
  bridge.call('getUiUsage').then(v => { if (!dirty) adopt(v); else drawPins(); }).catch(() => drawPins());
  drawPins();
})();

// ------------------------------------------------------------------ UX.10b: bố cục kéo được + thu gọn Hàng đợi
// Logic (mặc định, ép khoảng, khoá, hình học kéo thanh chia) ở renderer/layout.js (thuần, có test); ở đây chỉ NỐI vào giao diện:
// biến CSS --lay-rw / --lay-qw lên <html>, class lay-qc / lay-qw lên .cbody, 2 thanh chia role="separator", nút ◀/▶ #qCollapse, lưu qua getUiLayout/setUiLayout.
// KARAOKE không bao giờ có bố cục riêng (R15): slotOf(…,'KARAOKE') = mặc định nên mọi biến/class bị gỡ. ĐANG DIỄN (body.m-live) tự khoá.
(() => {
  const L = window.ytpLayout, root = document.documentElement, cbody = document.querySelector('.cbody'), sepQ = $('laySepQ'), sepR = $('laySepR'), qBtn = $('qCollapse');
  if (!L || !cbody || !sepQ || !sepR || !qBtn) return;
  const mode = () => window.ytpCommands.curMode(document), isLive = () => document.body.classList.contains('m-live');
  let st = L.defaults(), drag = null, dirty = false;
  const slot = () => L.slotOf(st, mode()), can = () => L.canEdit(st, mode(), { live: isLive() });
  const remPx = () => parseFloat(getComputedStyle(root).fontSize) || 16;
  const toDesign = px => Math.round((px * 16) / remPx());
  const WHY = { locked: 'Bố cục đang khoá — mở khoá ở CHUẨN BỊ ▾ → «Khoá kích thước» (hoặc Ctrl+Shift+P).', live: 'Đang ĐANG DIỄN nên bố cục tự khoá — chuyển về CHUẨN BỊ để chỉnh.', mode: 'KARAOKE giữ nguyên bố cục cũ.' };
  const explain = r => { if (WHY[r]) toast(WHY[r]); };
  const queueDesignW = () => { const q = document.querySelector('.queue'); return q ? toDesign(q.getBoundingClientRect().width) : 0; };

  function apply() {
    const m = mode(), s = slot(), css = L.cssOf(s), on = m !== 'KARAOKE';
    for (const k of ['--lay-rw', '--lay-qw', '--lay-cr', '--lay-pw']) { const v = on ? css.vars[k] : null; if (v) root.style.setProperty(k, v); else root.style.removeProperty(k); }
    document.body.dataset.preset = on && s.preset ? s.preset : '';   // S11.7k: khung Console áp bố cục mẫu theo thuộc tính này (console.css)
    cbody.classList.toggle('lay-qc', on && css.qc);
    cbody.classList.toggle('lay-qw', on && !!css.vars['--lay-qw']);
    const ok = can().ok, collapsed = on && s.qc;
    qBtn.setAttribute('aria-expanded', String(!collapsed)); qBtn.setAttribute('aria-disabled', String(!ok));
    $('qCollapseIc').textContent = collapsed ? '▶' : '◀';
    qBtn.title = collapsed ? 'Mở lại cột Hàng đợi' : 'Thu gọn cột Hàng đợi để dành chỗ cho phần tìm bài (bấm lại để mở)';
    for (const [el, kind] of [[sepQ, 'qw'], [sepR, 'rw']]) {
      el.setAttribute('aria-disabled', String(!ok));
      el.setAttribute('aria-valuemin', String(kind === 'rw' ? L.LIM.rw[0] : L.LIM.qw[0])); el.setAttribute('aria-valuemax', String(kind === 'rw' ? L.LIM.rw[1] : L.LIM.qw[1]));
      el.setAttribute('aria-valuenow', String(kind === 'rw' ? (s.rw === null ? L.DEF_RW : s.rw) : (s.qw === null ? queueDesignW() : s.qw)));
    }
    for (const b of document.querySelectorAll('#prepPop [data-preset]')) b.setAttribute('aria-pressed', String(on && s.preset === b.dataset.preset));   // UX.10c: dấu bố cục mẫu đang dùng (chỉnh tay thì mất dấu)
    const lk = $('prepSizeLock'); if (lk) { lk.setAttribute('aria-pressed', String(s.lock)); $('prepSizeLockT').textContent = s.lock ? 'Mở khoá kích thước' : 'Khoá kích thước'; }
  }
  const save = () => { dirty = true; window.ytp.call('setUiLayout', [st]).then(v => { dirty = false; if (v) { st = L.normalize(v); apply(); } }).catch(() => { dirty = false; }); };
  function change(patch, persist) {
    const r = L.edit(st, mode(), patch, { live: isLive() });
    if (!r.ok) { explain(r.reason); return false; }
    st = r.state; apply(); if (persist) save(); return true;
  }

  // ---- nút ◀ / ▶ thu gọn Hàng đợi
  qBtn.onclick = () => { if (mode() === 'KARAOKE') return; change({ qc: !slot().qc }, true); };

  // ---- hai thanh chia (kéo chuột · ← → · nhấp đúp = mặc định)
  const geo = () => ({ remPx: remPx(), bodyRight: document.querySelector('.body').getBoundingClientRect().right, centerRight: document.querySelector('.center').getBoundingClientRect().right });
  function moveTo(kind, x) {
    const g = Object.assign(geo(), { x });
    if (kind === 'rw') { const v = L.rwFromX(g); if (v !== null) change({ rw: v }, false); }
    else { const v = L.qwFromX(g, slot().rw); if (v !== null) change({ qw: v }, false); }
  }
  function wire(el, kind) {
    el.addEventListener('pointerdown', e => {
      if (e.button !== 0 || mode() === 'KARAOKE') return;
      const c = can(); if (!c.ok) { explain(c.reason); return; }
      e.preventDefault(); drag = { el, kind, id: e.pointerId, moved: false };
      try { el.setPointerCapture(e.pointerId); } catch (x) { /* thử nghiệm không có */ }
      el.classList.add('drag'); document.body.classList.add('lay-drag'); el.focus({ preventScroll: true });
    });
    el.addEventListener('pointermove', e => { if (!drag || drag.el !== el) return; drag.moved = true; moveTo(kind, e.clientX); });
    const end = () => { if (!drag || drag.el !== el) return; const moved = drag.moved; drag = null; el.classList.remove('drag'); document.body.classList.remove('lay-drag'); if (moved) save(); };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('lostpointercapture', end);
    el.addEventListener('dblclick', () => { if (mode() === 'KARAOKE') return; const patch = {}; patch[kind] = null; change(patch, true); });
    el.addEventListener('keydown', e => {
      if (mode() === 'KARAOKE' || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      e.preventDefault(); e.stopPropagation();
      const s = slot(), cur = kind === 'rw' ? (s.rw === null ? L.DEF_RW : s.rw) : (s.qw === null ? queueDesignW() : s.qw);
      const patch = {}; patch[kind] = L.nudge(cur, e.key === 'ArrowLeft' ? 1 : -1, e.shiftKey);   // ← = đưa thanh chia sang trái = cột bên phải rộng thêm
      change(patch, true);
    });
  }
  wire(sepQ, 'qw'); wire(sepR, 'rw');

  // ---- lệnh «Khoá kích thước» / «Về kích thước mặc định» (nút ở ngăn CHUẨN BỊ; chạy qua sổ lệnh, tìm được bằng Ctrl+Shift+P)
  function toggleLock() { if (mode() === 'KARAOKE') return; const on = !slot().lock; st = L.setLock(st, mode(), on); apply(); save(); toast(on ? 'Đã khoá kích thước bố cục.' : 'Đã mở khoá kích thước bố cục.'); }
  function resetSize() {
    if (mode() === 'KARAOKE') return;
    const r = L.reset(st, mode(), { live: isLive() }); if (!r.ok) { explain(r.reason); return; }
    st = r.state; apply(); save(); toast('Đã về kích thước mặc định.');
  }
  // ---- UX.10c: bố cục mẫu (Karaoke lớn · Cưới · Sân khấu). Chạy qua sổ lệnh `layout-preset-*` (nút ở ngăn CHUẨN BỊ) hoặc Cài đặt → Giao diện (main áp rồi đẩy 'ui-layout' + 'led-drawer').
  // Không chạy khi KARAOKE (R15), đang khoá kích thước hoặc ĐANG DIỄN; Cưới / Sân khấu tự mở Bàn LED ở FULL (SMIX không có Bàn LED).
  function applyPreset(id) {
    if (mode() === 'KARAOKE') return false;
    const r = L.applyPreset(st, mode(), id, { live: isLive() });
    if (!r.ok) { explain(r.reason); return false; }
    st = r.state; apply(); save();
    if (r.preset && r.preset.led && mode() === 'FULL') setLedOpen(true, true);
    toast('Bố cục «' + r.preset.label + '».');
    return true;
  }
  window.ytpLayoutCtl = { get: () => st, set: s => { st = L.normalize(s); apply(); }, toggleLock, resetSize, applyPreset, apply, flush: () => save() };

  window.ytp.on('ui-layout', v => { if (!dirty && !drag) { st = L.normalize(v); apply(); } });
  window.ytp.on('led-drawer', v => { if (typeof setLedOpen === 'function' && mode() === 'FULL') setLedOpen(v === true, false); });   // UX.10c: Cài đặt áp bố cục Cưới / Sân khấu -> main bảo mở Bàn LED
  new MutationObserver(apply).observe(document.body, { attributes: true, attributeFilter: ['class'] });   // đổi KARAOKE/FULL/SMIX hoặc CHUẨN BỊ ⇄ ĐANG DIỄN
  window.addEventListener('resize', apply);
  window.ytp.call('getUiLayout').then(v => { if (!dirty) { st = L.normalize(v); } apply(); }).catch(() => apply());
  apply();
})();

// UX.7b: dải cảnh báo lỗi lúc đang diễn + nút sửa nhanh một cú bấm. Logic (mỗi lỗi báo MỘT lần, nặng trước, nội dung từng lỗi) ở renderer/showalerts.js (thuần);
// ở đây chỉ gom tín hiệu CÓ SẴN (clip mất file, Tự chạy bỏ qua, mất mạng giữa bài, rút cáp HDMI, Ghi/Live dừng vì lỗi) và chạy các lệnh đã có (Màn chờ, Bỏ qua lá, Bài kế, Mở lại LED, Ghi/Live).
// Dải nằm TRONG luồng ngay trên hàng nút Tầng 1 nên không che nút nào. FULL/SMIX; KARAOKE không thấy, không bíp (R15). Tiếng «bíp» tuỳ chọn, mặc định TẮT (localStorage alBeep = '1').
(function () {
  const A = window.ytpAlerts, bar = $('alertBar'); if (!A || !bar) return;
  const eng = A.create(), LS = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } } };
  const prefs = () => A.normPrefs({ beep: LS.get('alBeep') === '1', standbyOnReplug: LS.get('alStandby') !== '0' });
  const curMode = () => (document.body.classList.contains('m-full') ? 'FULL' : document.body.classList.contains('m-kmix') ? 'SMIX' : 'KARAOKE');
  let drawKey = '', raisedNow = 0, outPrev = null, outLostOn = false, offlineCount = 0, offlineAt = 0, beepCtx = null;

  function beep() {
    try {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      beepCtx = beepCtx || new C(); const o = beepCtx.createOscillator(), g = beepCtx.createGain();
      o.frequency.value = 880; g.gain.value = 0.04; o.connect(g); g.connect(beepCtx.destination); o.start(); o.stop(beepCtx.currentTime + 0.18);
    } catch (e) { /* không có âm thanh: bỏ qua */ }
  }

  function draw() {
    const mode = curMode(), v = A.shouldShow(mode) ? eng.list() : { items: [], more: 0 };
    const key = JSON.stringify([mode, v]); if (key === drawKey) return; drawKey = key;
    bar.textContent = ''; bar.hidden = v.items.length === 0; if (bar.hidden) return;
    for (const it of v.items) {
      const row = document.createElement('div'); row.className = 'arow' + (it.level === 'warn' ? ' warn' : ''); row.dataset.key = it.key;
      const ic = document.createElement('span'); ic.className = 'aico'; ic.textContent = '⚠'; ic.setAttribute('aria-hidden', 'true');
      const tx = document.createElement('span'); tx.className = 'atxt'; const b = document.createElement('b'), sm = document.createElement('small'); b.textContent = it.title; sm.textContent = it.detail; tx.append(b, sm);
      row.append(ic, tx);
      for (const a of it.actions) { const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'abtn nav' + (a.primary ? ' primary' : ''); bt.textContent = a.label; bt.dataset.act = a.id; bt.onclick = () => runAction(a.id, it.key, bt); row.appendChild(bt); }
      const x = document.createElement('button'); x.type = 'button'; x.className = 'aclose nav'; x.textContent = '✕'; x.title = 'Ẩn cảnh báo này (lỗi còn thì không báo lại cho tới khi hết lỗi)'; x.setAttribute('aria-label', 'Ẩn cảnh báo'); x.onclick = () => { eng.dismiss(it.key); draw(); };
      row.appendChild(x); bar.appendChild(row);
    }
    if (v.more > 0) { const m = document.createElement('div'); m.className = 'amore'; m.textContent = '… và ' + v.more + ' cảnh báo nữa (xử lý các cảnh báo trên để thấy tiếp)'; bar.appendChild(m); }
  }

  function put(key, spec) {
    const r = eng.set(key, spec);
    if (r === 'raised') raisedNow++;
    return r;
  }
  function flush() {   // một lượt cập nhật xong: bíp tối đa MỘT tiếng cho các lỗi mới, rồi vẽ
    if (A.shouldBeep(prefs(), raisedNow, curMode())) beep();
    raisedNow = 0; draw();
  }

  // ---- hành động sửa nhanh: chỉ dùng lệnh sẵn có
  async function runAction(id, key, btn) {
    if (btn) btn.disabled = true;
    try {
      if (id === 'sub-bg') {                                    // nền thay thế: nền động (không cần file) đầu tiên trong lưới; không có thì Màn chờ
        let fx = null; for (const t of clipsData.tabs) { fx = (t.slots || []).find(c => c && c.type === 'fx' && !c.missing); if (fx) break; }
        if (fx) { await clipGo(fx, 'cut'); toast('Đã phát nền động «' + fx.name + '» thay thế'); }
        else { drawScreen(await bridge.call('setScreen', ['STANDBY'])); toast('Không có nền động trong lưới: đã chuyển Màn chờ'); }
        eng.set(key, null);
      } else if (id === 'skip-card') { const sk = $('goSkip'); if (sk && !sk.disabled) sk.click(); eng.set(key, null); }
      else if (id === 'next-track') { await bridge.call('skip'); toast('Đã chuyển bài kế'); }
      else if (id === 'offline-switch') { const r = await bridge.call('alertOffline', [true]); toast(r && r.ok ? 'Đang phát bài đã tải sẵn: ' + (r.title || '') : 'Không còn bài nào tải sẵn trong hàng đợi'); }
      else if (id === 'reopen-led') { const r = await bridge.call('tvInfo').catch(() => null); if (r) drawOut(r); await ($('scrOn').onclick)(); }
      else if (id === 'rec-retry') {
        const r = await recGet().startConfigured();
        if (!r || r.ok === false) toast((r && r.text) || 'Không ghi lại được', 5000);
        else { recNoAudio = r.audio === false; recStartTick(); recTick(); eng.set(key, null); toast('Đã ghi lại vào file mới'); }
      } else if (id === 'live-retry') {
        const r = await lvGet().start();
        if (!r || r.ok === false) toast(window.LiveUI.startFailText(r, lvCfgCache), 6000);
        else { lvNoAudio = r.audio === false; lvStartTick(); eng.set(key, null); toast('Đã phát lại'); }
      }
    } catch (e) { toast('Không sửa được: ' + ((e && e.message) || 'lỗi không rõ')); }
    finally { flush(); }
  }

  // ---- tín hiệu: sự kiện một lần (file mất, Ghi/Live dừng vì lỗi)
  window.__alHooks = {
    file(d) {
      if (!A.shouldShow(curMode())) return;
      const sk = $('goSkip'), name = A.clean(d && d.name, 60);
      put('file:' + (d && d.kind === 'card' ? 'card' : 'clip') + ':' + (name || 'x'), A.fileMissing({ name, kind: d && d.kind, canSkip: !!(d && d.kind === 'card' && sk && !sk.disabled), canSub: true })); flush();
    },
    rec(info) { const why = info && info.why; if (A.recWhyBad(why)) { put('rec', A.recFailed({ why })); flush(); } else { eng.set('rec', null); flush(); } },
    live(info) { const why = info && info.why; if (A.liveWhyBad(why)) { put('live', A.liveFailed({ msg: info && info.msg })); flush(); } else { eng.set('live', null); flush(); } }
  };
  // Ghi/Live đang chạy lại bình thường → lỗi cũ hết (đèn đã sáng trở lại)
  function clearRunning() { if (recState().running && eng.active('rec')) eng.set('rec', null); if (lvState().running && eng.active('live')) eng.set('live', null); }
  function clearFixed() {   // clip đã được sửa (đổi chỗ / xoá khỏi lưới) → cảnh báo mất file của clip đó hết
    const miss = new Set(); for (const t of clipsData.tabs) for (const c of (t.slots || [])) if (c && c.missing) miss.add(A.clean(c.name, 60) || 'x');
    for (const k of eng.keys()) if (k.startsWith('file:clip:') && !miss.has(k.slice(10))) eng.set(k, null);
  }

  // ---- tín hiệu theo trạng thái: mất mạng, mất màn Output
  async function evalState() {
    const mode = curMode(); if (!A.shouldShow(mode)) { if (eng.size()) { eng.reset(); outLostOn = false; } draw(); return; }
    const np = snap && snap.nowPlaying, yt = !!np && !np.local;
    const netBad = yt && (snap.netWait === true || (navigator.onLine === false && snap.state === 'RESOLVING'));
    if (netBad) {
      if (Date.now() - offlineAt > 4000) { offlineAt = Date.now(); try { const r = await bridge.call('alertOffline', [false]); offlineCount = r && Number.isFinite(r.count) ? r.count : 0; } catch (e) { offlineCount = 0; } }
      put('net', A.netLost({ offlineCount, hasNext: !!(snap && snap.nextUp) }));
    } else eng.set('net', null);
    clearRunning(); clearFixed(); flush();
  }
  function onOutput(i) {
    if (!i || !i.chip) return;
    const cur = { active: i.chip.on === true, mode: i.mode, hasTarget: !!i.target };
    const f = A.outputFacts(outPrev, cur); outPrev = cur;
    if (f.lost) outLostOn = true;
    if (outLostOn && (cur.active || cur.hasTarget || cur.mode === 'OFF')) {   // cắm lại cáp (hoặc người dùng chủ động tắt): hết lỗi
      const back = cur.hasTarget && cur.mode !== 'OFF';
      outLostOn = false;
      if (back && A.shouldShow(curMode())) { const to = A.outputBackTarget(prefs(), screenMode); if (to) { bridge.call('setScreen', [to]).then(drawScreen).then(() => toast('Màn Output đã nối lại: đang hiện Màn chờ, bấm hình muốn chiếu')).catch(() => {}); } }
    }
    if (A.shouldShow(curMode())) put('output', outLostOn ? A.outputLost({ canReopen: true }) : null); else eng.set('output', null);
    if (!outLostOn) eng.set('output', null);
    flush();
  }
  bridge.on('tv-output', onOutput);
  bridge.on('state', () => { evalState(); });
  window.addEventListener('offline', () => evalState());
  window.addEventListener('online', () => evalState());
  new MutationObserver(() => { evalState(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });   // đổi chế độ: KARAOKE xoá hết, FULL/SMIX dựng lại
  setInterval(() => { clearRunning(); clearFixed(); draw(); }, 2000);
  window.__alerts = { eng, evalState, onOutput };   // cho test giao diện
})();

// UX.8: Tìm lệnh nhanh (Ctrl+Shift+P; không dùng Ctrl+K vì Ctrl+K nhảy vào ô tìm bài). Logic xếp hạng ở renderer/palette.js (thuần, có test); ở đây chỉ NỐI:
// chạy qua sổ lệnh `ytpCmds.run` (nên luật ĐANG DIỄN áp dụng), lệnh có `confirm` luôn hỏi lại, KARAOKE không có (R15). Hộp dựng lúc mở, không có sẵn trong HTML.
(() => {
  const pal = window.ytpPalette.create({
    doc: document, reg: window.ytpCmds,
    getMode: () => window.ytpCommands.curMode(document),
    run: (id, ctx) => window.ytpCmds.run(id, ctx),
    toast: m => toast(m, 2600),
    confirm: (c, go) => modal({ title: 'Chạy «' + c.label + '»?', lines: ['Đây là lệnh nguy hiểm (có thể mất việc đang làm). Chạy thật chứ?'], buttons: [{ label: 'Không chạy' }, { label: 'Chạy', primary: true, run: () => go() }], focus: 0 }),   // nút «Không chạy» có focus sẵn: lỡ bấm Enter không chạy nhầm
    blocked: c => { const el = c.el ? $(c.el) : null; return (el && el.dataset.live) || null; },   // đang diễn: nhãn «giữ nút» / «đang diễn» (do khối UX.6b gắn lên nút gốc)
    onOpen: () => { dialogs++; },
    onClose: () => { dialogs = Math.max(0, dialogs - 1); lastControlAt = Date.now(); }
  });
  document.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || !e.shiftKey || e.altKey || String(e.key).toLowerCase() !== 'p') return;
    if (window.ytpCommands.curMode(document) === 'KARAOKE') return;   // R15: KARAOKE không có phím này
    e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) pal.toggle();
  }, true);
  window.__palette = pal;   // cho test giao diện
})();

// U17.2 — Phím tắt tuỳ chỉnh: danh sách CÓ HIỆU LỰC do main tính sẵn (hotkeysGet / kênh 'hotkeys-conf'; mặc định rỗng = không đổi gì, kể cả KARAOKE — R15).
// Bắt phím ở giai đoạn capture, bỏ qua khi đang gõ chữ / đang có hộp thoại; mỗi hành động gọi lại đúng lệnh có sẵn (sổ lệnh · clipGo như Alt+1… · kênh kmix*/autoRun* của main). Logic ở renderer/hotkeys-run.js.
(() => {
  const HR = window.ytpHotkeysRun; if (!HR) return;
  let active = [];
  const apply = v => { active = v && Array.isArray(v.active) ? v.active : []; };
  bridge.on('hotkeys-conf', apply);
  Promise.resolve().then(() => bridge.call('hotkeysGet')).then(apply).catch(() => {});
  const mode = () => window.ytpCommands.curMode(document);
  const clipPlay = n => {   // như Alt+số ở lưới clip: chỉ FULL + Bàn LED đang mở; ô trống báo rõ
    if (mode() !== 'FULL') return { ok: false, reason: 'mode' };
    if (!ledOpen) { toast('Mở Bàn LED để phát clip lưới bằng phím'); return { ok: false, reason: 'drawer' }; }
    const t = clipTab(), c = t && t.slots[n - 1];
    if (!c) { toast('Ô ' + n + ' còn trống'); return { ok: false, reason: 'empty' }; }
    closeClipMenu(); clipGo(c, window.ytpClipSrcCore.keyHow(c)); return { ok: true };
  };
  const runner = HR.createRunner({
    mode, call: (m, a) => bridge.call(m, a), toast: (m, ms) => toast(m, ms),
    cmdRun: (id, ctx) => window.ytpCmds.run(id, ctx),
    blocked: id => { const c = window.ytpCmds.get(id), el = c && c.el ? $(c.el) : null; return !!(el && el.dataset.live); },   // đang diễn: nút nguy hiểm đã gắn nhãn «giữ nút» (UX.6b)
    longView: () => toggleLongView(), clipPlay, rail: () => { const c = document.body.classList; if (!c.contains('console')) return false; $(c.contains('rail') ? 'cardRail' : 'cardFold').click(); return true; }, autoFail: r => window.AutoRunUI.startFailText(r)
  });
  document.addEventListener('keydown', HR.createHandler({ active: () => active, mode, blocked: () => dialogs > 0, run: en => runner.run(en) }), true);
  // U17.3b — phím TOÀN CỤC: main chỉ gửi tổ hợp phím vừa bấm khi app không được chọn; ở đây tra đúng như phím thường (theo chế độ hiện tại) và chạy qua cùng bộ chạy lệnh.
  bridge.on('hotkeys-fire', d => {
    const accel = d && typeof d.accel === 'string' ? d.accel : ''; if (!accel || dialogs > 0) return;
    const en = HR.find(active, accel, mode()); if (en) Promise.resolve().then(() => runner.run(en)).catch(() => {});
  });
  window.__hotkeys = { get active() { return active; }, apply };   // cho test giao diện
})();

// T8.1 — lỡ gõ chữ lúc ĐANG DIỄN: tạm khoá M/O/W/L/Space. Nghe ở window (capture) để chạy trước mọi bộ bắt phím khác; logic ở renderer/typeguard.js.
(() => {
  const TG = window.ytpTypeGuard, HR = window.ytpHotkeysRun; if (!TG || !HR) return;
  const guard = TG.create();
  window.addEventListener('keydown', e => {
    const t = e.target;
    if (e.key === ' ' && t && t.closest && t.closest('[data-live="hold"]')) return;   // giữ Space trên nút «giữ» là cố ý
    const accel = HR.eventToAccel(e), hk = window.__hotkeys;
    const assigned = !!(accel && hk && HR.find(hk.active, accel, window.ytpCommands.curMode(document)));
    const r = guard.keydown(e, { live: document.body.classList.contains('m-live'), typing: HR.isTyping(t), assigned }, performance.now());
    if (r.block) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (r.started) toast('Đang gõ chữ? Tạm khoá phím M, O, W, L, Space 1,5 giây', 1500);
  }, true);
  window.addEventListener('keyup', e => guard.keyup(e), true);
})();

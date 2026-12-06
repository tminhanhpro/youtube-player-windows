'use strict';
/**
 * UX.7 — Kiểm trước giờ G (preflight). LOGIC THUẦN: không DOM, không Electron, không đọc máy. Nhận «dữ kiện» đã gom sẵn
 * (main gom phần của nó: màn Output, file thiếu, ffmpeg, ổ đĩa, thông tin lễ; cửa sổ chính thêm mạng/pin/âm lượng) rồi trả danh sách dòng
 * xanh / vàng / đỏ kèm nút «Sửa». KHÔNG BAO GIỜ chặn việc gì — chỉ nhắc (plan UX.7).
 *
 *   normFacts(x)            -> dữ kiện đã ép về dạng an toàn (R4: giá trị lạ/thiếu = «không biết», không ném lỗi)
 *   evaluate(facts)         -> { items:[{id, level, title, detail, fix:{id,label}|null}], counts:{ok,warn,bad,skip}, worst:'ok'|'warn'|'bad', headline }
 *       level: 'ok' xanh · 'warn' vàng · 'bad' đỏ · 'skip' xám (mục không áp dụng, vd không dùng Phát trực tiếp)
 *   headline(counts)        -> câu tóm tắt ngắn
 *   dayKey(date)            -> 'YYYY-MM-DD' theo giờ máy
 *   autoDue({enabled,lastDay}, today) -> true nếu nên tự kiểm khi bấm Mở LED (bật, và hôm nay chưa kiểm lần nào)
 *   fmtBytes(n)             -> '850 KB' · '12,3 MB' · '1,25 GB'
 *
 * Dữ kiện (mọi trường tuỳ chọn):
 *   output  { external:n, active:bool, canvasMode:'auto'|'custom', canvasW, canvasH, displayW, displayH, crop:bool }
 *   missing { clips:n, cards:n }
 *   net     { online:bool|null, remoteYt:n }          remoteYt = số bài YouTube trong hàng đợi/bộ bài CHƯA tải sẵn
 *   ffmpeg  { needed:bool, found:bool|null, why:string } needed = đã lưu khoá Phát trực tiếp; why = lý do của livecmd.check() khi không dùng được ('none'|'usermissing'|'run'|'noh264'|'noaac')
 *   disk    { freeBytes:n|null }                       thư mục Ghi hình
 *   battery { present:bool, charging:bool, level:0..1 } | null
 *   volume  { level:0..100|null, locked:bool }
 *   wedding { used:bool, chuRe:string, coDau:string }
 */
(function (root) {
  const GB = 1073741824, MB = 1048576;
  const DISK_WARN = 10 * GB, DISK_BAD = 2 * GB;      // Ghi 1080p ≈ 3,6 GB/giờ → dưới 10 GB là chưa đủ cho một buổi dài
  const BATT_BAD = 0.2;                              // pin dưới 20% mà chưa cắm sạc = đỏ
  const MIN_W = 640, MIN_H = 360;                    // canvas nhỏ hơn mức này gần như chắc là gõ nhầm
  const VOL_FIX = 60;                                // nút Sửa âm lượng đặt về mức này

  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const cnt = v => { const n = num(v); return n !== null && n > 0 ? Math.min(Math.floor(n), 1e6) : 0; };
  const str = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : '');
  const bool3 = v => (v === true ? true : v === false ? false : null);
  const dec = (n, d) => n.toFixed(d).replace('.', ',');
  const pct = x => Math.round(x * 100);

  function fmtBytes(n) {
    n = Math.max(0, Number(n) || 0);
    if (n < MB) return Math.round(n / 1024) + ' KB';
    if (n < GB) return dec(n / MB, 1) + ' MB';
    return dec(n / GB, 2) + ' GB';
  }

  function normFacts(x) {
    const f = isObj(x) ? x : {};
    const o = isObj(f.output) ? f.output : null, m = isObj(f.missing) ? f.missing : {}, n = isObj(f.net) ? f.net : {};
    const ff = isObj(f.ffmpeg) ? f.ffmpeg : {}, d = isObj(f.disk) ? f.disk : {}, v = isObj(f.volume) ? f.volume : {}, w = isObj(f.wedding) ? f.wedding : {};
    const b = isObj(f.battery) ? f.battery : null;
    const lv = num(v.level);
    return {
      output: o ? {
        external: num(o.external) === null ? null : cnt(o.external), active: o.active === true,
        canvasMode: o.canvasMode === 'custom' ? 'custom' : 'auto', canvasW: cnt(o.canvasW), canvasH: cnt(o.canvasH),
        displayW: cnt(o.displayW), displayH: cnt(o.displayH), crop: o.crop === true
      } : null,
      missing: { clips: cnt(m.clips), cards: cnt(m.cards) },
      net: { online: bool3(n.online), remoteYt: cnt(n.remoteYt) },
      ffmpeg: { needed: ff.needed === true, found: bool3(ff.found), why: str(ff.why, 20) },
      disk: { freeBytes: num(d.freeBytes) !== null && d.freeBytes >= 0 ? d.freeBytes : null },
      battery: b && b.present === true ? { present: true, charging: b.charging === true, level: num(b.level) !== null ? Math.min(1, Math.max(0, b.level)) : null } : null,
      volume: { level: lv === null ? null : Math.min(100, Math.max(0, Math.round(lv))), locked: v.locked === true },
      wedding: { used: w.used === true, chuRe: str(w.chuRe, 40), coDau: str(w.coDau, 40) }
    };
  }

  const item = (id, level, title, detail, fix) => ({ id, level, title, detail: detail || '', fix: fix || null });

  function checkOutput(o) {
    if (!o) return item('output', 'warn', 'Không đọc được danh sách màn hình', 'Bấm Làm mới; nếu vẫn không được thì khởi động lại app.', { id: 'out-refresh', label: 'Làm mới' });
    if (o.active) return item('output', 'ok', 'Đang xuất ra màn hình LED/TV', o.displayW && o.displayH ? 'Màn ' + o.displayW + '×' + o.displayH + '.' : '');
    if (o.external === null) return item('output', 'warn', 'Không đọc được danh sách màn hình', 'Bấm Làm mới.', { id: 'out-refresh', label: 'Làm mới' });
    if (o.external < 1) return item('output', 'bad', 'Chưa thấy màn hình LED/TV thứ hai', 'Cắm HDMI, nhấn Win+P và chọn Mở rộng, rồi bấm Làm mới.', { id: 'out-refresh', label: 'Làm mới' });
    return item('output', 'ok', 'Có màn hình LED/TV thứ hai', o.displayW && o.displayH ? 'Màn ' + o.displayW + '×' + o.displayH + '. Chưa bật Output.' : 'Chưa bật Output.');
  }

  function checkSize(o) {
    if (!o) return item('size', 'skip', 'Kích thước ra', 'Không kiểm được.');
    if (o.canvasMode !== 'custom' || !o.canvasW || !o.canvasH) return item('size', 'ok', 'Kích thước ra: tự động theo màn LED', '');
    const t = o.canvasW + '×' + o.canvasH;
    if (o.crop) return item('size', 'warn', 'Kích thước ra ' + t + ' lớn hơn màn LED', (o.displayW && o.displayH ? 'Màn ' + o.displayW + '×' + o.displayH + ': ' : '') + 'phần thừa sẽ bị cắt mất.', { id: 'settings-size', label: 'Mở Kích thước ra' });
    if (o.canvasW < MIN_W || o.canvasH < MIN_H) return item('size', 'warn', 'Kích thước ra rất nhỏ (' + t + ')', 'Có thể bạn gõ nhầm số.', { id: 'settings-size', label: 'Mở Kích thước ra' });
    return item('size', 'ok', 'Kích thước ra ' + t, '');
  }

  function checkFiles(m) {
    const t = m.clips + m.cards;
    if (!t) return item('files', 'ok', 'Không thiếu file clip / bài trong máy', '');
    const p = [];
    if (m.clips) p.push('lưới clip: ' + m.clips + ' ô');
    if (m.cards) p.push('Kịch Bản: ' + m.cards + ' lá');
    return item('files', 'bad', t + ' mục đang thiếu file', p.join(' · ') + '. Bấm vào mục «Bị mất» sẽ không phát được.', m.clips ? { id: 'open-clips', label: 'Mở lưới clip' } : null);
  }

  function checkNet(n) {
    if (!n.remoteYt) return item('net', 'ok', 'Không có bài YouTube nào cần mạng', 'Mọi bài trong hàng đợi / Kịch Bản đã có trong máy (hoặc chưa có bài YouTube).');
    const t = n.remoteYt + ' bài YouTube chưa tải sẵn';
    if (n.online === false) return item('net', 'bad', 'Đang mất mạng, còn ' + t, 'Những bài này sẽ không phát được.', { id: 'download', label: 'Tải sẵn…' });
    return item('net', 'warn', t, 'Lúc phát cần mạng ổn định; tải sẵn về máy cho chắc.', { id: 'download', label: 'Tải sẵn…' });
  }

  function checkFfmpeg(f) {
    if (!f.needed) return item('ffmpeg', 'skip', 'ffmpeg', 'Không dùng Phát trực tiếp (chưa lưu khoá luồng).');
    if (f.found === true) return item('ffmpeg', 'ok', 'ffmpeg sẵn sàng cho Phát trực tiếp', '');
    if (f.found === false) {
      const fix = { id: 'live', label: 'Mở Phát trực tiếp…' };
      if (f.why === 'run') return item('ffmpeg', 'bad', 'ffmpeg có nhưng không chạy được', 'Chọn lại file ffmpeg.exe trong hộp Phát trực tiếp.', fix);
      if (f.why === 'noh264' || f.why === 'noaac') return item('ffmpeg', 'bad', 'ffmpeg thiếu bộ mã hoá ' + (f.why === 'noh264' ? 'H.264' : 'AAC'), 'Dùng bản ffmpeg đầy đủ (có libx264 và AAC).', fix);
      return item('ffmpeg', 'bad', 'Có khoá Phát trực tiếp nhưng không tìm thấy ffmpeg', 'Chọn file ffmpeg.exe trong hộp Phát trực tiếp.', fix);
    }
    return item('ffmpeg', 'warn', 'Không kiểm được ffmpeg', 'Mở hộp Phát trực tiếp để kiểm tra.', { id: 'live', label: 'Mở Phát trực tiếp…' });
  }

  function checkDisk(d) {
    if (d.freeBytes === null) return item('disk', 'skip', 'Ổ đĩa Ghi hình', 'Không đọc được dung lượng trống.');
    const t = fmtBytes(d.freeBytes);
    if (d.freeBytes < DISK_BAD) return item('disk', 'bad', 'Ổ đĩa Ghi hình gần đầy (còn ' + t + ')', 'Ghi 1080p tốn khoảng 3,6 GB mỗi giờ.', { id: 'settings-rec', label: 'Đổi thư mục Ghi' });
    if (d.freeBytes < DISK_WARN) return item('disk', 'warn', 'Ổ đĩa Ghi hình còn ít (' + t + ')', 'Ghi 1080p tốn khoảng 3,6 GB mỗi giờ.', { id: 'settings-rec', label: 'Đổi thư mục Ghi' });
    return item('disk', 'ok', 'Ổ đĩa Ghi hình còn ' + t, '');
  }

  function checkPower(b) {
    if (!b) return item('power', 'skip', 'Pin / nguồn điện', 'Máy không có pin (hoặc không đọc được).');
    const p = b.level === null ? '' : ' (pin ' + pct(b.level) + '%)';
    if (b.charging) return item('power', 'ok', 'Đang cắm sạc' + p, '');
    if (b.level !== null && b.level < BATT_BAD) return item('power', 'bad', 'Pin yếu' + p + ' và chưa cắm sạc', 'Cắm sạc ngay kẻo tắt máy giữa buổi.');
    return item('power', 'warn', 'Laptop đang chạy bằng pin' + p, 'Nên cắm sạc trước khi diễn.');
  }

  function checkVolume(v) {
    if (v.level === null) return item('volume', 'skip', 'Âm lượng Master', 'Không đọc được.');
    if (v.level === 0) return item('volume', 'warn', 'Âm lượng Master đang bằng 0', v.locked ? 'Âm lượng đang khoá nên không đổi được từ đây.' : 'Sẽ không nghe thấy tiếng.', v.locked ? null : { id: 'volume-up', label: 'Đặt ' + VOL_FIX + '%' });
    return item('volume', 'ok', 'Âm lượng Master ' + v.level + '%', '');
  }

  function checkWedding(w) {
    if (!w.used) return item('wedding', 'skip', 'Thông tin lễ cưới', 'Chưa dùng Template cưới.');
    const miss = [];
    if (!w.chuRe) miss.push('tên chú rể');
    if (!w.coDau) miss.push('tên cô dâu');
    if (miss.length) return item('wedding', 'warn', 'Chưa điền ' + miss.join(' và '), 'Mẫu cưới sẽ hiện chỗ trống thay vì tên.', { id: 'event-info', label: 'Điền Thông tin lễ' });
    return item('wedding', 'ok', 'Thông tin lễ: ' + w.chuRe + ' & ' + w.coDau, '');
  }

  function headline(c) {
    c = isObj(c) ? c : {};
    const b = cnt(c.bad), w = cnt(c.warn);
    if (!b && !w) return 'Mọi thứ ổn — sẵn sàng diễn.';
    const p = [];
    if (b) p.push(b + ' mục đỏ');
    if (w) p.push(w + ' mục vàng');
    return 'Có ' + p.join(', ') + ' — xem và sửa trước khi diễn.';
  }

  function evaluate(x) {
    const f = normFacts(x);
    const items = [checkOutput(f.output), checkSize(f.output), checkFiles(f.missing), checkNet(f.net), checkFfmpeg(f.ffmpeg), checkDisk(f.disk),
      checkPower(f.battery), checkVolume(f.volume), checkWedding(f.wedding)];
    const counts = { ok: 0, warn: 0, bad: 0, skip: 0 };
    for (const i of items) counts[i.level]++;
    return { items, counts, worst: counts.bad ? 'bad' : counts.warn ? 'warn' : 'ok', headline: headline(counts) };
  }

  const pad = n => String(n).padStart(2, '0');
  function dayKey(d) {
    const t = d instanceof Date && !Number.isNaN(d.getTime()) ? d : new Date();
    return t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate());
  }
  function autoDue(prefs, today) {
    const p = isObj(prefs) ? prefs : {};
    if (p.enabled === false) return false;
    const day = typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today) ? today : dayKey(new Date());
    return p.lastDay !== day;
  }

  const api = { DISK_WARN, DISK_BAD, BATT_BAD, VOL_FIX, normFacts, evaluate, headline, dayKey, autoDue, fmtBytes };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpPreflight = api;
})(typeof window !== 'undefined' ? window : globalThis);

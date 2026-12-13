'use strict';
// GĐ21P.4 — PHÁT TRỰC TIẾP (YouTube Live): logic thuần của hộp thoại (không DOM, không gọi main) để test bằng node.
//   KBPS_MIN/KBPS_MAX/FPS_LIST/KEY_MIN/KEY_MAX/RETRY_MAX phải khớp main/liveconf.js và main/livesink.js (test đối chiếu).
//   normMbps(v, def)        -> số Mbps 0,5..20 (làm tròn 0,1)       normFps(v, def) -> một trong FPS_LIST gần nhất
//   fmtMbps(m)              -> "4,5"
//   uploadHint(mbps)        -> chữ ước tính dữ liệu tải lên mỗi giờ + đường truyền cần có
//   keyState(cfg)           -> { text, kind }   trạng thái khoá luồng (không bao giờ có khoá)
//   keyFailText(why)        -> chữ báo lỗi lưu / xoá khoá            ffFailText(why) -> chữ báo lỗi chọn / dò ffmpeg
//   ffLine(cfg)             -> dòng đường dẫn ffmpeg (đã chọn / tự tìm)      ffCheckText(chk) -> { text, kind }
//   stateText(ls, st, busy) -> { text, kind }  nhãn đầu hộp; kind: idle | run | wait | hold | bad
//   menuSub(ls, st)         -> chữ phụ của mục "Phát trực tiếp…" trong menu LED ▾
//   statLine(st)            -> dòng số liệu khi đang phát          loadNote(st) -> { text, kind } | null  (máy mã hoá chậm / không kịp)
//   warnings(opt)           -> các dòng lưu ý cố định
//   startGuard(cfg)         -> '' | 'nokey' | 'nosafe' | 'nourl'  chặn sớm (trước khi xin luồng) khi chưa đủ điều kiện
//   startFailText(r, cfg?)  -> chữ báo khi không bắt đầu được (cfg = đích đang chọn, để nói đúng tên)       endText(info) -> { text, kind } khi buổi phát kết thúc
// U14.1d — ĐÍCH PHÁT (khớp main/liveconf.TARGETS, test đối chiếu): TARGETS · targetOf(cfg) · targetName(cfg) (tên trong ô chọn) · placeName(cfg) (tên dùng trong câu: «máy chủ RTMP» cho đích tự nhập)
//   needsUrl(cfg) · hasServer(cfg) · urlState(cfg) -> { text, kind } · urlFailText(why) · targetFailText(why) · normUrlInput(text) -> chữ gọn hoặc ''  (chỉ gọt khoảng trắng + giới hạn dài; kiểm đúng/sai là việc của main)
//   keyLabel(cfg) · keyPlaceholder(cfg) · keyAria(cfg) · keyHelp(cfg) -> chữ hướng dẫn lấy khoá theo đích
// KHÔNG chứa, không nhận, không in ra khoá luồng ở bất cứ hàm nào.
(function (root) {
  const TARGETS = Object.freeze([Object.freeze({ id: 'youtube', name: 'YouTube', place: 'YouTube' }), Object.freeze({ id: 'facebook', name: 'Facebook', place: 'Facebook' }), Object.freeze({ id: 'custom', name: 'RTMP khác', place: 'máy chủ RTMP' })]), TARGET_DEF = 'youtube', URL_MAX = 200;
  const KBPS_MIN = 500, KBPS_MAX = 20000, KBPS_DEF = 4500, FPS_LIST = [24, 25, 30, 50, 60], FPS_DEF = 30, KEY_MIN = 4, KEY_MAX = 100, RETRY_MAX = 5, ABPS = 128000;
  let RU = null;
  try { RU = (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require('./recui') : root.RecUI; } catch (e) { RU = root.RecUI || null; }
  const fmtDur = ms => (RU && RU.fmtDuration ? RU.fmtDuration(ms) : Math.floor((Number(ms) || 0) / 1000) + ' giây');
  const fmtBytes = n => (RU && RU.fmtBytes ? RU.fmtBytes(n) : Math.round((Number(n) || 0) / 1048576) + ' MB');
  const dec = (n, d) => n.toFixed(d).replace('.', ',');

  function targetOf(cfg) { const t = cfg && typeof cfg.target === 'string' ? cfg.target : ''; return TARGETS.some(x => x.id === t) ? t : TARGET_DEF; }
  const targetRow = cfg => TARGETS.find(x => x.id === targetOf(cfg));
  const targetName = cfg => targetRow(cfg).name;
  const placeName = cfg => targetRow(cfg).place;
  const needsUrl = cfg => targetOf(cfg) === 'custom';
  const hasServer = cfg => !needsUrl(cfg) || !!(cfg && typeof cfg.server === 'string' && cfg.server);
  function normUrlInput(text) { if (typeof text !== 'string') return ''; const s = text.trim(); return s.length > URL_MAX ? '' : s; }
  function urlState(cfg) {
    if (!needsUrl(cfg)) return { text: '', kind: '' };
    if (cfg && typeof cfg.customUrl === 'string' && cfg.customUrl) return { text: 'Máy chủ đã lưu: ' + cfg.customUrl + ' (khoá luồng KHÔNG nằm trong địa chỉ này)', kind: 'ok' };
    return { text: 'Chưa có địa chỉ máy chủ RTMP', kind: 'idle' };
  }
  function urlFailText(why) {
    switch (why) {
      case 'busy': return 'Đang phát: dừng phát rồi mới đổi địa chỉ.';
      case 'empty': return 'Chưa nhập địa chỉ máy chủ RTMP.';
      case 'bad': return 'Địa chỉ không hợp lệ. Chỉ nhận dạng rtmp://máy-chủ/đường-dẫn hoặc rtmps://máy-chủ:cổng/đường-dẫn (không có tên đăng nhập, dấu ? hay dấu cách; KHÔNG gồm khoá luồng).';
      default: return 'Không lưu được địa chỉ máy chủ.';
    }
  }
  function targetFailText(why) {
    switch (why) {
      case 'busy': return 'Đang phát: dừng phát rồi mới đổi nơi phát.';
      case 'bad': return 'Nơi phát không hợp lệ.';
      default: return 'Không đổi được nơi phát.';
    }
  }
  function keyLabel(cfg) { return 'Khoá luồng ' + targetName(cfg); }
  function keyPlaceholder(cfg) { return 'Dán khoá luồng ' + (needsUrl(cfg) ? 'của máy chủ RTMP' : placeName(cfg)) + ' vào đây'; }
  function keyAria(cfg) { return 'Khoá luồng ' + (needsUrl(cfg) ? 'của máy chủ RTMP' : placeName(cfg)) + ' (bí mật)'; }
  function keyHelp(cfg) {
    switch (targetOf(cfg)) {
      case 'facebook': return 'Facebook: vào Trình tạo video trực tiếp (Live Producer) → chọn «Phần mềm phát trực tiếp» → sao chép «Khoá luồng». Khoá Facebook thường chỉ dùng được cho MỘT buổi phát và có hạn; tạo khoá mới cho mỗi buổi. Máy chủ ghim sẵn: rtmps://live-api-s.facebook.com:443/rtmp.';
      case 'custom': return 'RTMP khác: nhập địa chỉ máy chủ (rtmp:// hoặc rtmps://, KHÔNG gồm khoá) rồi dán khoá luồng do nhà cung cấp đưa. Khoá được lưu riêng cho đích này.';
      default: return 'YouTube: vào YouTube Studio → Phát trực tiếp → chọn «Phát trực tiếp bằng phần mềm» → sao chép «Khoá luồng». Máy chủ ghim sẵn: rtmp://a.rtmp.youtube.com/live2.';
    }
  }

  function numOf(v) {
    if (typeof v === 'string' && v.trim() === '') return NaN;
    if (typeof v !== 'number' && typeof v !== 'string') return NaN;
    return Number(typeof v === 'string' ? v.replace(',', '.') : v);
  }
  function normMbps(v, def) {
    const n = numOf(v);
    return Number.isFinite(n) ? Math.round(Math.min(KBPS_MAX / 1000, Math.max(KBPS_MIN / 1000, n)) * 10) / 10 : (def != null ? def : KBPS_DEF / 1000);
  }
  function normFps(v, def) {
    const n = numOf(v); if (!Number.isFinite(n)) return def != null ? def : FPS_DEF;
    let best = FPS_LIST[0]; for (const f of FPS_LIST) if (Math.abs(f - n) < Math.abs(best - n)) best = f; return best;
  }
  const fmtMbps = m => dec(Number(m), 1).replace(/,0$/, '');
  function uploadHint(mbps) {
    const m = normMbps(mbps), perHour = (m * 1000000 + ABPS) / 8 * 3600, need = Math.ceil(m * 1.3 * 10) / 10;
    return '≈ ' + fmtBytes(perHour) + ' dữ liệu tải lên mỗi giờ. Đường truyền LÊN (upload) nên ổn định từ ' + fmtMbps(need) + ' Mbps trở lên. Chất lượng mới áp dụng từ lần phát sau.';
  }

  function keyState(cfg) {
    if (cfg && cfg.hasKey) return { text: 'Đã lưu khoá luồng (đã mã hoá, không hiển thị lại)', kind: 'ok' };
    if (cfg && cfg.canEncrypt === false) return { text: 'Máy này không mã hoá được nên không lưu được khoá luồng', kind: 'bad' };
    return { text: 'Chưa có khoá luồng', kind: 'idle' };
  }
  function keyFailText(why) {
    switch (why) {
      case 'busy': return 'Đang phát: dừng phát rồi mới đổi khoá luồng.';
      case 'empty': return 'Chưa dán khoá luồng.';
      case 'bad': return 'Khoá luồng không hợp lệ (chỉ gồm chữ, số, gạch ngang, gạch dưới; dài ' + KEY_MIN + '–' + KEY_MAX + ' ký tự).';
      case 'nosafe': return 'Máy này không mã hoá được nên ứng dụng KHÔNG lưu khoá luồng (không bao giờ lưu chữ rõ).';
      default: return 'Không lưu được khoá luồng.';
    }
  }
  function ffFailText(why) {
    switch (why) {
      case 'busy': return 'Đang phát: dừng phát rồi mới đổi ffmpeg.';
      case 'bad': return 'Hãy chọn đúng file ffmpeg.exe.';
      case 'missing': return 'File đã chọn không tồn tại.';
      case 'none': return 'Không tìm thấy ffmpeg.exe. Hãy bấm Chọn… hoặc để file vào thư mục bin của ứng dụng.';
      case 'usermissing': return 'File ffmpeg.exe đã chọn không còn nữa. Hãy chọn lại.';
      case 'run': return 'Không chạy được ffmpeg này.';
      case 'noh264': return 'ffmpeg này không có bộ mã hoá H.264 (libx264). Hãy dùng bản ffmpeg "full" hoặc "essentials".';
      case 'noaac': return 'ffmpeg này không có bộ mã hoá âm thanh AAC.';
      default: return 'Không đổi được ffmpeg.';
    }
  }
  function ffLine(cfg) { return cfg && cfg.ffmpeg ? cfg.ffmpeg : 'Tự tìm trong thư mục bin của ứng dụng, rồi trong PATH'; }
  function ffCheckText(chk) {
    if (!chk || typeof chk !== 'object') return { text: 'Không dò được ffmpeg.', kind: 'bad' };
    if (chk.ok) {
      const where = chk.source === 'user' ? 'file đã chọn' : chk.source === 'bin' ? 'thư mục bin' : 'PATH';
      return { text: 'ffmpeg dùng được' + (chk.version ? ' (phiên bản ' + chk.version + ')' : '') + ' · H.264 có · AAC có · lấy từ ' + where, kind: 'ok' };
    }
    return { text: ffFailText(chk.why), kind: 'bad' };
  }

  const stOf = st => (st && typeof st === 'object' ? st : {});
  function stateText(ls, st, busy, name) {
    if (busy) return { text: 'Đang bắt đầu phát…', kind: 'wait' };
    if (!ls || !ls.running) return { text: 'Đang dừng', kind: 'idle' };
    const s = stOf(st), ms = ls.ms;
    if (s.status === 'retrying') {
      const k = Math.min(RETRY_MAX, Math.max(1, (Number(s.retries) || 0))), inS = Math.max(0, Math.ceil((Number(s.retryInMs) || 0) / 1000));
      return { text: '● Mất kết nối, đang nối lại (lần ' + k + '/' + (s.maxRetry || RETRY_MAX) + (inS ? ', sau ' + inS + ' giây' : '') + ')', kind: 'hold' };
    }
    if (s.status === 'live') return { text: '● ĐANG PHÁT ' + fmtDur(s.liveMs != null && s.liveMs > 0 ? s.liveMs : ms), kind: 'run' };
    return { text: '● Đang kết nối tới ' + (typeof name === 'string' && name ? name : 'YouTube') + '…', kind: 'wait' };
  }
  function menuSub(ls, st, name) {
    if (ls && ls.running) return stateText(ls, st, false, name).text;
    if (typeof name === 'string' && name && name !== 'YouTube') return 'Phát màn LED lên ' + name + ' (cần ffmpeg và khoá luồng).';
    return 'Phát màn LED lên YouTube Live (cần ffmpeg và khoá luồng).';
  }
  function statLine(st) {
    const s = stOf(st), x = stOf(s.stats);
    if (s.status !== 'live') return '';
    const parts = [];
    if (Number(x.fps) > 0) parts.push(dec(Number(x.fps), 0) + ' khung/giây');
    if (Number(x.kbps) > 0) parts.push('gửi ' + dec(Number(x.kbps), 0) + ' kbps');
    if (Number(x.speed) > 0) parts.push('mã hoá ' + dec(Number(x.speed), 2) + '×');
    if (Number(s.bytesIn) > 0) parts.push(fmtBytes(s.bytesIn) + ' đã nhận');
    return parts.join(' · ');
  }
  function loadNote(st) {
    const s = stOf(st);
    if (s.status !== 'live') return null;
    if (s.load === 'bad') return { text: 'Máy không mã hoá kịp (tốc độ ' + dec(Number(stOf(s.stats).speed) || 0, 2) + '×): hình sẽ giật trên YouTube. Hạ chất lượng, hạ khung hình hoặc tắt bớt hiệu ứng.', kind: 'bad' };
    if (s.load === 'slow') return { text: 'Máy mã hoá hơi chậm (tốc độ ' + dec(Number(stOf(s.stats).speed) || 0, 2) + '×). Nếu tăng thêm thì nên hạ chất lượng.', kind: 'hold' };
    return null;
  }
  function warnings(opt) {
    const t = opt && typeof opt.target === 'string' ? opt.target : TARGET_DEF;
    const first = t === 'facebook' ? 'Hình và tiếng đang ra màn LED được gửi lên trang / trang cá nhân / nhóm Facebook gắn với khoá luồng. Ai xem được buổi phát do bạn đặt ngay trong Trình tạo video trực tiếp của Facebook; kiểm tra trước khi bấm BẮT ĐẦU PHÁT.'
      : t === 'custom' ? 'Hình và tiếng đang ra màn LED được gửi tới MÁY CHỦ RTMP bạn đã nhập (qua kết nối mã hoá nếu địa chỉ là rtmps://, còn rtmp:// thì KHÔNG mã hoá). Ai xem được do nhà cung cấp quyết định; kiểm tra trước khi bấm BẮT ĐẦU PHÁT.'
      : 'Hình và tiếng đang ra màn LED được gửi lên kênh YouTube gắn với khoá luồng. Ai xem được buổi phát (công khai / không công khai / riêng tư) do bạn đặt trong YouTube Studio; kiểm tra trước khi bấm BẮT ĐẦU PHÁT.';
    const w = [
      first,
      'Khoá luồng là BÍ MẬT: ai có khoá là phát được lên kênh của bạn. Ứng dụng chỉ lưu khoá đã mã hoá, không bao giờ hiện lại, không đưa vào file Dự án hay nhật ký. Đừng chụp màn hình hoặc gửi khoá cho người khác.',
      'Tiếng gửi đi là tiếng đang ra loa của máy, KỂ CẢ tiếng hệ thống Windows. Cửa sổ LED lớn hơn canvas thì hình có phần đen. Mã hoá video tốn CPU, máy yếu có thể giật.'
    ];
    if (opt && opt.noAudio) w.push('Buổi phát này KHÔNG có tiếng từ máy: máy không cho bắt tiếng hệ thống (loopback). Nơi nhận chỉ nhận tiếng im lặng.');
    return w;
  }
  function startGuard(cfg) {
    if (!cfg || !cfg.hasKey) return 'nokey';
    if (cfg.canEncrypt === false) return 'nosafe';
    if (!hasServer(cfg)) return 'nourl';
    return '';
  }
  function startFailText(r, cfg) {
    const why = r && r.why;
    if (why === 'nokey') return 'Chưa có khoá luồng ' + (needsUrl(cfg) ? 'cho máy chủ RTMP đã chọn' : placeName(cfg)) + '. Dán khoá vào ô khoá luồng rồi bấm LƯU KHOÁ.';
    if (why === 'noserver' || why === 'nourl') return 'Chưa có địa chỉ máy chủ RTMP. Nhập địa chỉ (rtmp:// hoặc rtmps://) rồi bấm LƯU ĐỊA CHỈ.';
    if (why === 'nosafe') return keyFailText('nosafe');
    if (why === 'none' || why === 'usermissing' || why === 'run' || why === 'noh264' || why === 'noaac') return ffFailText(why);
    if (r && typeof r.text === 'string' && r.text) return r.text;
    return 'Không bắt đầu được phát trực tiếp.';
  }
  function endText(info) {
    const i = info && typeof info === 'object' ? info : {}, dur = Number(i.ms) > 0 ? ' Đã phát ' + fmtDur(i.ms) + '.' : '';
    switch (i.why) {
      case 'user': return { text: 'Đã dừng phát trực tiếp.' + dur, kind: 'ok' };
      case 'mode': return { text: 'Đã dừng phát trực tiếp vì rời chế độ FULL.' + dur, kind: 'ok' };
      default: {
        const m = typeof i.msg === 'string' && i.msg ? i.msg : 'Buổi phát đã dừng.';
        return { text: m + dur, kind: 'bad' };
      }
    }
  }

  const api = { TARGETS, TARGET_DEF, URL_MAX, targetOf, targetName, placeName, needsUrl, hasServer, normUrlInput, urlState, urlFailText, targetFailText, keyLabel, keyPlaceholder, keyAria, keyHelp, KBPS_MIN, KBPS_MAX, KBPS_DEF, FPS_LIST, FPS_DEF, KEY_MIN, KEY_MAX, RETRY_MAX, normMbps, normFps, fmtMbps, uploadHint, keyState, keyFailText, ffFailText, ffLine, ffCheckText,
    stateText, menuSub, statLine, loadNote, warnings, startGuard, startFailText, endText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.LiveUI = api;
})(typeof window !== 'undefined' ? window : globalThis);

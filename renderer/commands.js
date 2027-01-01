'use strict';
/**
 * UX.1 — Sổ lệnh (logic thuần + bộ nối DOM mỏng). Mọi nơi muốn liệt kê/chạy lệnh (thanh trên, menu "Thêm", tìm lệnh UX.8,
 * phím tắt U17, ghim UX.9) đều đọc từ đây; các giai đoạn sau chỉ việc đăng ký thêm lệnh.
 * Đăng ký BỌC các nút hiện có (run = bấm đúng nút đó) nên KHÔNG đổi hành vi; nút cũ vẫn chạy y như trước.
 *
 *   create()                       -> sổ rỗng
 *   reg.register(cmd)              -> true | false (từ chối: trùng id, thiếu trường, tầng/chế độ lạ, lệnh `danger` ở Tầng 1,
 *                                     lệnh khẩn cấp (blackout, standby) có `confirm`) — R13
 *   reg.get(id) · reg.has(id) · reg.size()
 *   reg.list({ tier, mode, group, danger, q }) -> bản sao, giữ thứ tự đăng ký
 *   reg.run(id, ctx)               -> { ok, reason? } ; ctx.mode = chế độ hiện tại; ctx.confirmed = đã xác nhận (lệnh `confirm`)
 *   reg.onRun(fn)                  -> huỷ đăng ký; fn({ id, cmd, ctx }) gọi SAU mỗi lần chạy thành công (UX.9: đếm mức dùng). reg.running() = đang trong run() (để bộ đếm bấm-nút bỏ qua cú click do chính lệnh gây ra)
 *   DEFAULTS                       -> danh sách lệnh sinh từ docs/ux-inventory.json (el = id nút để bấm)
 *   bindDom(reg, doc)              -> đăng ký DEFAULTS, run = bấm nút `el`; trả sổ
 * cmd: { id, label, tier 1|2|3, group, modes:[KARAOKE|FULL|SMIX], run(ctx), hotkey?, danger?, confirm?, icon?, el? }
 */
(function (root) {
  const MODES = ['KARAOKE', 'FULL', 'SMIX'], EMERGENCY = ['blackout', 'standby'];
  const ID_OK = /^[a-z0-9][a-z0-9+\-]{0,39}$/;

  function create() {
    const cmds = new Map(), watchers = new Set(); let depth = 0;
    const reg = {
      register(c) {
        if (!c || typeof c !== 'object' || !ID_OK.test(String(c.id || '')) || cmds.has(c.id)) return false;
        if (typeof c.label !== 'string' || !c.label.trim() || typeof c.run !== 'function') return false;
        if (![1, 2, 3].includes(c.tier)) return false;
        if (!Array.isArray(c.modes) || !c.modes.length || !c.modes.every(m => MODES.includes(m))) return false;
        if (c.danger && c.tier === 1) return false;                       // R13: việc nguy hiểm không bao giờ ở Tầng 1
        if (c.confirm && EMERGENCY.includes(c.id)) return false;           // R13: việc khẩn cấp không bao giờ bị hỏi xác nhận
        cmds.set(c.id, Object.freeze(Object.assign({ group: 'Khác' }, c, { modes: c.modes.slice() })));
        return true;
      },
      get: id => cmds.get(id) || null,
      has: id => cmds.has(id),
      size: () => cmds.size,
      list(f) {
        f = f || {}; const q = typeof f.q === 'string' ? f.q.trim().toLowerCase() : '';
        return [...cmds.values()].filter(c => (!f.tier || c.tier === f.tier) && (!f.mode || c.modes.includes(f.mode)) && (!f.group || c.group === f.group) &&
          (f.danger === undefined || !!c.danger === !!f.danger) && (!q || c.label.toLowerCase().includes(q) || c.id.includes(q)));
      },
      run(id, ctx) {
        ctx = ctx || {}; const c = cmds.get(id);
        if (!c) return { ok: false, reason: 'unknown' };
        if (ctx.mode && !c.modes.includes(ctx.mode)) return { ok: false, reason: 'mode' };
        if (c.confirm && !ctx.confirmed) return { ok: false, reason: 'confirm' };
        depth++;
        try { c.run(ctx); } catch (e) { return { ok: false, reason: 'error', error: String(e && e.message || e) }; } finally { depth--; }
        for (const w of [...watchers]) { try { w({ id: c.id, cmd: c, ctx }); } catch (e) { /* người nghe lỗi không được làm hỏng lệnh */ } }
        return { ok: true };
      },
      onRun(fn) { if (typeof fn !== 'function') return () => {}; watchers.add(fn); return () => { watchers.delete(fn); }; },
      running: () => depth > 0
    };
    return reg;
  }

  // Sinh từ docs/ux-inventory.json (scripts/ux-commands-test.js kiểm hai bên luôn khớp).
  const DEFAULTS = [
    {id: 'fav', label: 'Yêu Thích', tier: 1, group: 'Ứng dụng', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 't-fav'},
    {id: 'banner', label: 'Chữ Chào Mừng', tier: 1, group: 'Ứng dụng', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 't-bnr', hotkey: 'W'},
    {id: 'library', label: 'Nhạc Trong Máy', tier: 1, group: 'Ứng dụng', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 't-lib'},
    {id: 'sfx', label: 'Hiệu Ứng Riêng', tier: 1, group: 'Ứng dụng', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 't-sfx'},
    {id: 'deck', label: 'Kịch Bản', tier: 1, group: 'Ứng dụng', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 't-deck'},
    {id: 'download', label: 'Tải Sẵn Về Máy', tier: 2, group: 'Ứng dụng', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 't-dl'},
    {id: 'proj-new', label: 'Mới (dự án)', tier: 2, group: 'Dự án', modes: ['FULL', 'SMIX'], el: 'projNew', danger: true, confirm: true},
    {id: 'proj-save', label: 'Lưu (dự án)', tier: 2, group: 'Dự án', modes: ['FULL', 'SMIX'], el: 'projSave', hotkey: 'Ctrl+S'},
    {id: 'proj-open', label: 'Mở (dự án)', tier: 2, group: 'Dự án', modes: ['FULL', 'SMIX'], el: 'projOpen', hotkey: 'Ctrl+O', danger: true, confirm: true},
    {id: 'out-status', label: 'Chip trạng thái Output (bấm mở bảng chọn)', tier: 1, group: 'Màn LED', modes: ['FULL', 'SMIX'], el: 'outChip'},
    {id: 'out-refresh', label: 'Làm mới danh sách màn hình', tier: 2, group: 'Màn LED', modes: ['FULL', 'SMIX'], el: 'outRefresh'},
    {id: 'out-toggle', label: 'Bật / Tắt Output', tier: 2, group: 'Màn LED', modes: ['FULL', 'SMIX'], el: 'outToggle'},
    {id: 'out-fs', label: 'Toàn màn hình thử trên màn chính', tier: 3, group: 'Màn LED', modes: ['FULL', 'SMIX'], el: 'outFs', danger: true, confirm: true},
    {id: 'smix-open', label: 'Mở SMIX', tier: 1, group: 'Ứng dụng', modes: ['SMIX'], el: 'kmixOpen'},
    {id: 'mode', label: 'Chọn chế độ KARAOKE / FULL / SMIX', tier: 1, group: 'Ứng dụng', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'modeBtn'},
    {id: 'show-mode', label: 'CHUẨN BỊ ⇄ ĐANG DIỄN (công tắc)', tier: 1, group: 'Ứng dụng', modes: ['FULL', 'SMIX'], el: 'liveSw'},
    {id: 'mc', label: 'MC nói · hạ nhạc (M)', tier: 1, group: 'Âm nhạc', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'b-mc', hotkey: 'M'},
    {id: 'fade-music', label: 'Fade out (O)', tier: 1, group: 'Âm nhạc', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'b-fade', hotkey: 'O'},
    {id: 'qr', label: 'Mã QR kết nối remote', tier: 2, group: 'Ứng dụng', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'qrBtn'},
    {id: 'settings-app', label: 'Cài đặt (⚙ chung của app)', tier: 3, group: 'Ứng dụng', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'gear'},
    {id: 'theme', label: 'Chế độ sáng / tối', tier: 3, group: 'Ứng dụng', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'themeBtn'},
    {id: 'search-mic', label: 'Tìm bằng giọng nói', tier: 1, group: 'Tìm bài', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'mic'},
    {id: 'search-clear', label: 'XOÁ chữ tìm kiếm', tier: 1, group: 'Tìm bài', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'clearSearch'},
    {id: 'search-go', label: 'TÌM', tier: 1, group: 'Tìm bài', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'goSearch'},
    {id: 'cats', label: 'Danh Mục (thể loại nhạc)', tier: 1, group: 'Tìm bài', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'catBtn'},
    {id: 'cat-add', label: 'Tạo Thể Loại Mới', tier: 2, group: 'Tìm bài', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'addCat'},
    {id: 'cat-suggest', label: 'Thêm thể loại gợi ý', tier: 2, group: 'Tìm bài', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'suggestCat'},
    {id: 'karaoke', label: 'Bật/tắt lọc Karaoke', tier: 1, group: 'Tìm bài', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'karaoke'},
    {id: 'chip-clear', label: 'Bỏ lọc karaoke', tier: 1, group: 'Tìm bài', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'chipClear'},
    {id: 'search-more', label: 'Xem thêm kết quả', tier: 1, group: 'Tìm bài', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'moreBtn'},
    {id: 'add-link', label: 'Dán Link', tier: 1, group: 'Tìm bài', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'addSong'},
    {id: 'fullscreen-player', label: 'Phóng to khung phát (F)', tier: 1, group: 'Âm nhạc', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'fsBtn', hotkey: 'F'},
    {id: 'back10', label: 'Lùi 10 giây', tier: 1, group: 'Âm nhạc', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'b-back'},
    {id: 'play', label: 'Phát / Dừng', tier: 1, group: 'Âm nhạc', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'b-play'},
    {id: 'next', label: 'Bài tiếp', tier: 1, group: 'Âm nhạc', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'b-next'},
    {id: 'fwd10', label: 'Tua 10 giây', tier: 1, group: 'Âm nhạc', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'b-fwd'},
    {id: 'song-replay', label: 'Phát lại bài đang phát (từ đầu)', tier: 1, group: 'Âm nhạc', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'b-replay'},
    {id: 'repeat', label: 'Lặp lại bài', tier: 1, group: 'Âm nhạc', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'b-repeat'},
    {id: 'vol-', label: 'Giảm âm lượng (-)', tier: 1, group: 'Âm nhạc', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'b-voldn', hotkey: '-'},
    {id: 'vol+', label: 'Tăng âm lượng (+)', tier: 1, group: 'Âm nhạc', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'b-volup', hotkey: '+'},
    {id: 'bg-video', label: 'Chọn video chờ', tier: 2, group: 'Màn LED', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'bgVid'},
    {id: 'bg-image', label: 'Chọn hình chờ', tier: 2, group: 'Màn LED', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'bgImg'},
    {id: 'bg-reset', label: 'Đặt lại nền chờ về mặc định', tier: 2, group: 'Màn LED', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'bgOff'},
    {id: 'led-open', label: 'MỞ TV/LED', tier: 1, group: 'Màn LED', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'scrOn'},
    {id: 'standby', label: 'MÀN HÌNH CHỜ', tier: 1, group: 'Màn LED', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'scrStandby'},
    {id: 'blackout', label: 'TẮT MÀN HÌNH (thực chất = Blackout)', tier: 1, group: 'Màn LED', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'scrOff'},
    {id: 'cheer', label: 'HIỆU ỨNG (cổ vũ)', tier: 1, group: 'Màn LED', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'scrFx'},
    {id: 'led-drawer', label: 'Mở / đóng Bàn LED', tier: 1, group: 'Màn LED', modes: ['FULL'], el: 'ledToggle'},
    {id: 'led-pick', label: 'CHỌN CLIP…', tier: 1, group: 'Màn LED', modes: ['FULL'], el: 'ledPick'},
    {id: 'cut', label: 'CUT', tier: 1, group: 'Màn LED', modes: ['FULL'], el: 'ledCut'},
    {id: 'fade', label: 'FADE', tier: 1, group: 'Màn LED', modes: ['FULL'], el: 'ledFade'},
    {id: 'fade-opts', label: 'Kiểu & thời gian chuyển cảnh', tier: 1, group: 'Màn LED', modes: ['FULL'], el: 'ledFadeMore'},
    {id: 'quick-play', label: 'QUICK PLAY', tier: 1, group: 'Màn LED', modes: ['FULL'], el: 'ledQuick'},
    {id: 'tbar-slot', label: 'Chọn ô T-BAR', tier: 1, group: 'Màn LED', modes: ['FULL'], el: 'ledTbSlot'},
    {id: 'ftb', label: 'FTB (Fade To Black)', tier: 1, group: 'Màn LED', modes: ['FULL'], el: 'ledFtb'},
    {id: 'karaoke-led', label: 'KARAOKE ↔ LED', tier: 1, group: 'Màn LED', modes: ['FULL'], el: 'ledK'},
    {id: 'menu-led', label: 'Menu LED ▾', tier: 2, group: 'Màn LED', modes: ['FULL'], el: 'ledSys'},
    {id: 'map-led', label: 'Mở Map LED…', tier: 1, group: 'Màn LED', modes: ['FULL'], el: 'ledSysMap'},
    {id: 'media-lib', label: 'Thư viện Video & Nhóm… (mục trong menu LED ▾)', tier: 2, group: 'Màn LED', modes: ['FULL'], el: 'ledSysLib'},
    {id: 'settings-win', label: 'Cài đặt… (mục trong menu LED ▾)', tier: 3, group: 'Màn LED', modes: ['FULL'], el: 'ledSysSettings'},
    {id: 'testpattern', label: 'Test pattern ▸', tier: 2, group: 'Màn LED', modes: ['FULL'], el: 'ledSysTest'},
    {id: 'prep', label: 'CHUẨN BỊ ▾ (mở ngăn việc làm trước giờ diễn)', tier: 2, group: 'Chuẩn bị', modes: ['FULL', 'SMIX'], el: 'prepBtn'},
    {id: 'prep-clips', label: 'Lưới clip & thư viện (mở Bàn LED)', tier: 2, group: 'Chuẩn bị', modes: ['FULL'], el: 'prepClips'},
    {id: 'prep-test', label: 'Test pattern…', tier: 2, group: 'Chuẩn bị', modes: ['FULL'], el: 'prepTest'},
    {id: 'prep-check', label: 'Kiểm tra trước khi diễn', tier: 2, group: 'Chuẩn bị', modes: ['FULL', 'SMIX'], el: 'prepCheck'},
    {id: 'support', label: 'Hỗ trợ…', tier: 2, group: 'Chuẩn bị', modes: ['FULL', 'SMIX'], el: 'prepSupport'},
    {id: 'chat', label: 'Chat với điện thoại…', tier: 2, group: 'Chuẩn bị', modes: ['FULL', 'SMIX'], el: 'prepChat'},
    {id: 'layout-lock', label: 'Khoá / mở khoá kích thước bố cục', tier: 2, group: 'Giao diện', modes: ['FULL', 'SMIX'], el: 'prepSizeLock'},
    {id: 'layout-reset', label: 'Về kích thước mặc định', tier: 2, group: 'Giao diện', modes: ['FULL', 'SMIX'], el: 'prepSizeReset'},
    {id: 'layout-preset-karaoke-lon', label: 'Bố cục mẫu: Karaoke lớn', tier: 2, group: 'Giao diện', modes: ['FULL', 'SMIX'], el: 'prepPresetKaraokeLon'},
    {id: 'layout-preset-cuoi', label: 'Bố cục mẫu: Cưới', tier: 2, group: 'Giao diện', modes: ['FULL', 'SMIX'], el: 'prepPresetCuoi'},
    {id: 'layout-preset-san-khau', label: 'Bố cục mẫu: Sân khấu', tier: 2, group: 'Giao diện', modes: ['FULL', 'SMIX'], el: 'prepPresetSanKhau'},
    {id: 'autorun', label: 'Tự chạy…', tier: 1, group: 'Màn LED', modes: ['FULL'], el: 'ledSysAuto'},
    {id: 'record', label: 'Ghi hình…', tier: 2, group: 'Màn LED', modes: ['FULL'], el: 'ledSysRec'},
    {id: 'led-replay', label: 'Phát lại (REPLAY màn LED)…', tier: 1, group: 'Màn LED', modes: ['FULL'], el: 'ledSysReplay'},
    {id: 'live', label: 'Phát trực tiếp…', tier: 2, group: 'Màn LED', modes: ['FULL'], el: 'ledSysLive'},
    {id: 'longview', label: 'Long View (L)', tier: 2, group: 'Màn LED', modes: ['FULL'], el: 'ledSysLong', hotkey: 'L'},
    {id: 'led-close', label: 'Tắt LED', tier: 3, group: 'Màn LED', modes: ['FULL'], el: 'ledSysOff', danger: true, confirm: true},
    {id: 'led-opts', label: '⚙ Tuỳ chọn Bàn LED', tier: 2, group: 'Màn LED', modes: ['FULL'], el: 'ledGear'},
    {id: 'autok', label: 'Tự về Karaoke khi có bài mới', tier: 2, group: 'Màn LED', modes: ['FULL'], el: 'ledAutoK'},
    {id: 'lvwarn', label: 'Long View đổi màu khi sắp hết bài', tier: 2, group: 'Màn LED', modes: ['FULL'], el: 'ledLvWarn'},
    {id: 'proj-undo', label: 'Hoàn tác mở dự án (Cài đặt → Dự án)', tier: 3, group: 'Dự án', modes: ['FULL'], sec: 'project', danger: true, confirm: true},
    {id: 'proj-pack', label: 'Lưu kèm file nhạc/clip (Cài đặt → Dự án)', tier: 3, group: 'Dự án', modes: ['FULL'], sec: 'project'},
    {id: 'reset-defaults', label: 'Về mặc định (Cài đặt → Dự án)', tier: 3, group: 'Màn LED', modes: ['FULL'], sec: 'project', danger: true, confirm: true},
    {id: 'tpl-event', label: 'Thông tin lễ cưới…', tier: 1, group: 'Màn LED', modes: ['FULL'], el: 'ledTplEvent'},
    {id: 'tpl-edit', label: 'Soạn mẫu Template…', tier: 2, group: 'Màn LED', modes: ['FULL'], el: 'ledTplEdit'},
    {id: 'tab-add', label: '+ Thêm tab clip', tier: 2, group: 'Clip', modes: ['FULL'], el: 'clipTabAdd'},
    {id: 'tpl-add', label: '💍 Mẫu (đặt mẫu cưới vào ô trống)', tier: 2, group: 'Clip', modes: ['FULL'], el: 'clipTplAdd'},
    {id: 'fx-add', label: '✨ Nền động (đặt vào ô trống)', tier: 2, group: 'Clip', modes: ['FULL'], el: 'clipFxAdd'},
    {id: 'tab-more', label: '⋯ Tuỳ chọn tab', tier: 2, group: 'Clip', modes: ['FULL'], el: 'clipTabMore'},
    {id: 'tab-left', label: 'Dời tab sang trái', tier: 2, group: 'Clip', modes: ['FULL'], el: 'clipTabL'},
    {id: 'tab-right', label: 'Dời tab sang phải', tier: 2, group: 'Clip', modes: ['FULL'], el: 'clipTabR'},
    {id: 'tab-del', label: 'Xoá tab', tier: 2, group: 'Clip', modes: ['FULL'], el: 'clipTabDel', danger: true, confirm: true},
    {id: 'clip-loop', label: 'Lặp (clip)', tier: 2, group: 'Clip', modes: ['FULL'], el: 'clipMLoop'},
    {id: 'clip-audio', label: 'Tiếng (clip)', tier: 2, group: 'Clip', modes: ['FULL'], el: 'clipMAudio'},
    {id: 'clip-tpl', label: 'Đổi mẫu…', tier: 2, group: 'Clip', modes: ['FULL'], el: 'clipMTpl'},
    {id: 'clip-fx', label: 'Đổi hiệu ứng…', tier: 2, group: 'Clip', modes: ['FULL'], el: 'clipMFx'},
    {id: 'clip-cam', label: 'Đổi camera…', tier: 2, group: 'Clip', modes: ['FULL'], el: 'clipMCam'},
    {id: 'clip-fxopt', label: '⚙ Tuỳ chọn nền động…', tier: 2, group: 'Clip', modes: ['FULL'], el: 'clipMFxOpt'},
    {id: 'clip-rename', label: 'Đổi tên clip', tier: 2, group: 'Clip', modes: ['FULL'], el: 'clipMRename'},
    {id: 'clip-del', label: 'Xoá khỏi lưới', tier: 2, group: 'Clip', modes: ['FULL'], el: 'clipMDel', danger: true, confirm: true},
    {id: 'go', label: 'GO — chạy lá kế trong Kịch Bản', tier: 1, group: 'Kịch Bản', modes: ['FULL', 'SMIX'], el: 'goBtn', hotkey: 'Enter'},
    {id: 'go-back', label: 'GO: lùi một lá', tier: 1, group: 'Kịch Bản', modes: ['FULL', 'SMIX'], el: 'goBack'},
    {id: 'go-skip', label: 'GO: bỏ qua lá kế', tier: 1, group: 'Kịch Bản', modes: ['FULL', 'SMIX'], el: 'goSkip'},
    {id: 'go-stop', label: 'GO: dừng hiệu ứng & nhạc', tier: 1, group: 'Kịch Bản', modes: ['FULL', 'SMIX'], el: 'goStop'},
    {id: 'go-hints-off', label: 'Tắt thanh gợi ý theo đoạn', tier: 1, group: 'Kịch Bản', modes: ['FULL', 'SMIX'], el: 'goHintOff'},
    {id: 'lamp-rec', label: 'Đèn ● GHI — bấm để dừng (có hỏi xác nhận)', tier: 1, group: 'Màn LED', modes: ['FULL', 'SMIX'], el: 'lampRec'},
    {id: 'lamp-live', label: 'Đèn ● LIVE — bấm để dừng (có hỏi xác nhận)', tier: 1, group: 'Màn LED', modes: ['FULL', 'SMIX'], el: 'lampLive'},
    {id: 'stop-all', label: 'Dừng mọi âm thanh', tier: 1, group: 'Âm nhạc', modes: ['FULL', 'SMIX'], el: 'b-stopall', call: 'audioStopAll'},
    {id: 'master-mute', label: 'Mute', tier: 1, group: 'Master', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'mpMute'},
    {id: 'master-lock', label: 'Khoá âm lượng', tier: 2, group: 'Master', modes: ['KARAOKE', 'FULL', 'SMIX'], el: 'mpLock'}
  ];

  const curMode = doc => { const c = doc && doc.body ? doc.body.classList : null; return !c ? 'KARAOKE' : c.contains('m-full') ? 'FULL' : c.contains('m-kmix') ? 'SMIX' : 'KARAOKE'; };
  function bindDom(reg, doc) {
    for (const d of DEFAULTS) reg.register(Object.assign({}, d, { run: () => {
      if (d.sec) { const w = doc.defaultView, br = w && w.ytp; if (br && typeof br.call === 'function') { br.call('settingsOpen', [d.sec]).catch(() => {}); return; } }   // UX.5b: lệnh mở thẳng một mục Cài đặt (nếu có cầu nối), không có thì rơi về bấm nút `el`
      if (d.call) { const w = doc.defaultView, br = w && w.ytp; if (br && typeof br.call === 'function') br.call(d.call, []).catch(() => {}); return; }   // T2.3: nút phải giữ nên không «bấm» được
      const b = doc.getElementById(d.el); if (b && !b.disabled) b.click();
    } }));
    return reg;
  }

  const api = { MODES, EMERGENCY, DEFAULTS, create, bindDom, curMode };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpCommands = api;
})(typeof window !== 'undefined' ? window : globalThis);

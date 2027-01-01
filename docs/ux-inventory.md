# Kiểm kê nút & phân tầng giao diện (UX.0)

> Sinh tự động từ `docs/ux-inventory.json` (`node scripts/_ux-inventory-md.js`). **Tầng 1** ngoài mặt, dùng lúc đang diễn · **Tầng 2** ngăn "Chuẩn bị" · **Tầng 3** trong Cài đặt · **phụ** = nút đóng/huỷ đi theo hộp cha.
> Bảng là của Claude đề xuất theo thông lệ chạy show; đã chốt 05/12: Template cưới + Map LED ra Tầng 1, Test pattern ở Tầng 2 (giả định). Muốn đổi: nhắn "nút X sang tầng Y".

## Cửa sổ chính (renderer/dashboard.html)

Tổng: 157 dòng — Tầng 1: 79 · Tầng 2: 64 · Tầng 3: 6 · phụ: 8

| id | Tên hiện tại | Nơi đang đặt | Chế độ | Tầng | Mã lệnh | Ghi chú |
|---|---|---|---|---|---|---|
| `homeBtn` | Logo → về kết quả tìm kiếm | Thanh trên | cả 3 | 1 |  |  |
| `t-fav` | Yêu Thích | Thanh trên | cả 3 | 1 | `fav` |  |
| `t-bnr` | Chữ Chào Mừng | Thanh trên | cả 3 | 1 | `banner` |  |
| `t-lib` | Nhạc Trong Máy | Thanh trên | cả 3 | 1 | `library` |  |
| `t-sfx` | Hiệu Ứng Riêng | Thanh trên | cả 3 | 1 | `sfx` |  |
| `t-deck` | Kịch Bản | Thanh trên | cả 3 | 1 | `deck` |  |
| `t-dl` | Tải Sẵn Về Máy | Thanh trên (chỉ KARAOKE) / ngăn CHUẨN BỊ (FULL, SMIX) | cả 3 | 2 | `download` | UX.5a: ở FULL/SMIX nút trên thanh trên bị ẩn, dùng prepDl; KARAOKE giữ nguyên (R15) |
| `tMore` | … Thêm (các nút công cụ đã gom) | Thanh trên, cuối nhóm nút công cụ | FULL+SMIX | phụ |  | UX.11b; chỉ hiện khi thanh trên hẹp và có nút bị gom; mỗi hàng bấm hộ đúng nút gốc |
| `favBtn` | Yêu Thích (nút ẩn) | Nút ẩn (đại diện của nút t-… trên thanh trên) | cả 3 | 1 | `fav` | Nút ẩn trong <div hidden>: thanh trên bấm hộ qua data-for. Không phải nút thứ hai thấy được. |
| `bnrBtn` | Chữ Chào Mừng (nút ẩn) | Nút ẩn (đại diện của nút t-… trên thanh trên) | cả 3 | 1 | `banner` | Nút ẩn trong <div hidden>: thanh trên bấm hộ qua data-for. Không phải nút thứ hai thấy được. |
| `libBtn` | Nhạc Trong Máy (nút ẩn) | Nút ẩn (đại diện của nút t-… trên thanh trên) | cả 3 | 1 | `library` | Nút ẩn trong <div hidden>: thanh trên bấm hộ qua data-for. Không phải nút thứ hai thấy được. |
| `sfxBtn` | Hiệu Ứng Riêng (nút ẩn) | Nút ẩn (đại diện của nút t-… trên thanh trên) | cả 3 | 1 | `sfx` | Nút ẩn trong <div hidden>: thanh trên bấm hộ qua data-for. Không phải nút thứ hai thấy được. |
| `deckBtn` | Kịch Bản (nút ẩn) | Nút ẩn (đại diện của nút t-… trên thanh trên) | cả 3 | 1 | `deck` | Nút ẩn trong <div hidden>: thanh trên bấm hộ qua data-for. Không phải nút thứ hai thấy được. |
| `dlBtn` | Tải Sẵn Về Máy (nút ẩn) | Nút ẩn (đại diện của t-dl) | cả 3 | 2 | `download` | Nút ẩn, như trên. |
| `projNew` | Mới (dự án) | Thanh "Dự án" | FULL+SMIX | 2 | `proj-new` | Ẩn khi ĐANG DIỄN (UX.6) |
| `projSave` | Lưu (dự án) | Thanh "Dự án" | FULL+SMIX | 2 | `proj-save` | Ctrl+S |
| `projOpen` | Mở (dự án) | Thanh "Dự án" | FULL+SMIX | 2 | `proj-open` | Ctrl+O; lệnh nguy hiểm khi ĐANG DIỄN (mở đè) |
| `outChip` | Chip trạng thái Output (bấm mở bảng chọn) | Thanh Output | FULL+SMIX | 1 | `out-status` | UX.3 gộp thêm MÀN CHỜ / BLACKOUT / KARAOKE |
| `outSel` | Chọn màn hình Output | Thanh Output | FULL+SMIX | 2 | `out-select` |  |
| `outRefresh` | Làm mới danh sách màn hình | Thanh Output | FULL+SMIX | 2 | `out-refresh` |  |
| `outToggle` | Bật / Tắt Output | Thanh Output | FULL+SMIX | 2 | `out-toggle` | Mở LED lúc diễn dùng MỞ TV/LED (scrOn) |
| `outFs` | Toàn màn hình thử trên màn chính | Thanh Output | FULL+SMIX | 3 | `out-fs` | Chỉ để thử khi có một màn; nguy hiểm lúc diễn |
| `prepBtn` | CHUẨN BỊ ▾ (mở ngăn việc làm trước giờ diễn) | Thanh trên (cạnh thanh Dự án) | FULL+SMIX | 2 | `prep` | UX.5a; ẩn khi ĐANG DIỄN (UX.6) |
| `prepTpl` | Soạn mẫu Template… | Ngăn CHUẨN BỊ | FULL | 2 | `tpl-edit` | UX.5a; cùng lệnh với ledTplEdit |
| `prepClips` | Lưới clip & thư viện (mở Bàn LED) | Ngăn CHUẨN BỊ | FULL | 2 | `prep-clips` | UX.5a |
| `prepDl` | Tải Sẵn Về Máy… | Ngăn CHUẨN BỊ | FULL+SMIX | 2 | `download` | UX.5a; cùng lệnh với t-dl (ở FULL/SMIX nút t-dl trên thanh trên bị ẩn) |
| `prepTest` | Test pattern… | Ngăn CHUẨN BỊ | FULL | 2 | `prep-test` | UX.5a; mở menu LED ▾ với Test pattern đã bung |
| `prepCheck` | Kiểm tra trước khi diễn | Ngăn CHUẨN BỊ | FULL+SMIX | 2 | `prep-check` | UX.5a chỉ đặt chỗ (nút khoá, chữ "Sắp có"); chạy thật ở UX.7 |
| `prepSupport` | Hỗ trợ… | Ngăn CHUẨN BỊ | FULL+SMIX | 2 | `support` | U19.3; mở trang hỗ trợ, chỉ hiện khi đã đặt địa chỉ |
| `prepChat` | Chat với điện thoại… | Ngăn CHUẨN BỊ | FULL+SMIX | 2 | `chat` | U19.2c; hộp chat với điện thoại đang kết nối remote (chỉ RAM, chữ gắn bằng textContent); số tin chưa đọc hiện cạnh nút CHUẨN BỊ và trong mục; ghim ra ngoài được (UX.9); KARAOKE không có (R15) |
| `prepSizeLock` | Khoá / mở khoá kích thước bố cục | Ngăn CHUẨN BỊ | FULL+SMIX | 2 | `layout-lock` | UX.10b; khoá thanh chia + nút thu gọn Hàng đợi; ĐANG DIỄN tự khoá; KARAOKE không có (R15) |
| `prepSizeReset` | Về kích thước mặc định | Ngăn CHUẨN BỊ | FULL+SMIX | 2 | `layout-reset` | UX.10b; chỉ chế độ đang dùng; không chạy khi đang khoá / ĐANG DIỄN |
| `prepPresetKaraokeLon` | Bố cục mẫu: Karaoke lớn | Ngăn CHUẨN BỊ | FULL+SMIX | 2 | `layout-preset-karaoke-lon` | UX.10c; cột tìm bài rộng, khối phải gọn, Hàng đợi vừa phải; nhớ theo chế độ; không chạy khi khoá / ĐANG DIỄN; KARAOKE không có (R15) |
| `prepPresetCuoi` | Bố cục mẫu: Cưới | Ngăn CHUẨN BỊ | FULL+SMIX | 2 | `layout-preset-cuoi` | UX.10c; lưới clip lớn, Hàng đợi thu gọn, tự mở Bàn LED ở FULL; không chạy khi khoá / ĐANG DIỄN; KARAOKE không có (R15) |
| `prepPresetSanKhau` | Bố cục mẫu: Sân khấu | Ngăn CHUẨN BỊ | FULL+SMIX | 2 | `layout-preset-san-khau` | UX.10c; Bàn LED lớn (Preview + ô clip to), Hàng đợi thu gọn, tự mở Bàn LED ở FULL; không chạy khi khoá / ĐANG DIỄN; KARAOKE không có (R15) |
| `qCollapse` | ◀ / ▶ Thu gọn / mở Hàng đợi | Thẻ Hàng đợi (đầu thẻ) | FULL+SMIX | 2 |  | UX.10b; nút phụ của cột Hàng đợi, nhớ theo chế độ; bị khoá khi khoá kích thước / ĐANG DIỄN |
| `kmixOpen` | Mở SMIX | Thanh trên | SMIX | 1 | `smix-open` |  |
| `modeBtn` | Chọn chế độ KARAOKE / FULL / SMIX | Thanh trên | cả 3 | 1 | `mode` |  |
| `liveSw` | CHUẨN BỊ ⇄ ĐANG DIỄN (công tắc) | Thanh trên (cạnh chọn chế độ) | FULL+SMIX | 1 | `show-mode` | UX.6b; vào ĐANG DIỄN = 1 cú bấm, rời = giữ 1,5 giây; KARAOKE không có |
| `b-mc` | MC nói · hạ nhạc (M) | Khung phát | cả 3 | 1 | `mc` |  |
| `b-fade` | Fade out (O) | Khung phát | cả 3 | 1 | `fade-music` |  |
| `qrBtn` | Mã QR kết nối remote | Thanh trên | cả 3 | 2 | `qr` | Dùng đầu buổi để điện thoại kết nối |
| `gear` | Cài đặt (⚙ chung của app) | Thanh trên | cả 3 | 3 | `settings-app` |  |
| `themeBtn` | Chế độ sáng / tối | Thanh trên | cả 3 | 3 | `theme` |  |
| `fxClose` | Đóng bảng Hiệu ứng cổ vũ | Bảng Hiệu ứng cổ vũ | cả 3 | phụ |  | Nút đóng của hộp cha |
| `lvClose` | Đóng Long View | Long View | cả 3 | phụ |  | Nút đóng của hộp cha |
| `mic` | Tìm bằng giọng nói | Khối Karaoke (tìm bài) | cả 3 | 1 | `search-mic` |  |
| `q` | Ô nhập tên bài / link YouTube | Khối Karaoke (tìm bài) | cả 3 | 1 | `search-box` |  |
| `clearSearch` | XOÁ chữ tìm kiếm | Khối Karaoke (tìm bài) | cả 3 | 1 | `search-clear` |  |
| `goSearch` | TÌM | Khối Karaoke (tìm bài) | cả 3 | 1 | `search-go` |  |
| `catBtn` | Danh Mục (thể loại nhạc) | Khối Karaoke (tìm bài) | cả 3 | 1 | `cats` |  |
| `addCat` | Tạo Thể Loại Mới | Khối Karaoke (tìm bài) → Danh Mục | cả 3 | 2 | `cat-add` |  |
| `suggestCat` | Thêm thể loại gợi ý | Khối Karaoke (tìm bài) → Danh Mục | cả 3 | 2 | `cat-suggest` |  |
| `resetCat` | Khôi phục thể loại mặc định | Khối Karaoke (tìm bài) → Danh Mục | FULL+SMIX | 2 | `cat-reset` | UX.11d; chỉ đưa lại mục mặc định còn thiếu, không xoá mục nào; nút «Sửa» tên từng dòng (sinh động, led-only) cũng ở đây; KARAOKE giữ nguyên (R15) |
| `karaoke` | Bật/tắt lọc Karaoke | Khối Karaoke (tìm bài) | cả 3 | 1 | `karaoke` |  |
| `chipClear` | Bỏ lọc karaoke | Khối Karaoke (tìm bài) (dải chip) | cả 3 | 1 | `chip-clear` |  |
| `moreBtn` | Xem thêm kết quả | Khối Karaoke (tìm bài) | cả 3 | 1 | `search-more` |  |
| `addSong` | Dán Link | Khối Karaoke (tìm bài) (hàng đợi) | cả 3 | 1 | `add-link` |  |
| `sungBtn` | Đã hát | Khối Karaoke (tìm bài) (hàng đợi) | FULL+SMIX | 1 |  |  |
| `fsBtn` | Phóng to khung phát (F) | Khung phát | cả 3 | 1 | `fullscreen-player` |  |
| `zoomProg` | Phóng to khung Program (kính lúp) | Khung phát | FULL+SMIX | 1 |  | U19.1; Esc thu nhỏ |
| `b-back` | Lùi 10 giây | Khung phát | cả 3 | 1 | `back10` |  |
| `b-play` | Phát / Dừng | Khung phát | cả 3 | 1 | `play` |  |
| `b-next` | Bài tiếp | Khung phát | cả 3 | 1 | `next` |  |
| `b-fwd` | Tua 10 giây | Khung phát | cả 3 | 1 | `fwd10` |  |
| `b-replay` | Phát lại bài đang phát (từ đầu) | Khung phát | cả 3 | 1 | `song-replay` | KHÁC với REPLAY màn LED (ledSysReplay): đặt tên lúc UX.2 để không nhầm |
| `b-repeat` | Lặp lại bài | Khung phát | cả 3 | 1 | `repeat` |  |
| `b-voldn` | Giảm âm lượng (-) | Khung phát | cả 3 | 1 | `vol-` |  |
| `volRange` | Thanh âm lượng | Khung phát | cả 3 | 1 | `vol` |  |
| `b-volup` | Tăng âm lượng (+) | Khung phát | cả 3 | 1 | `vol+` |  |
| `bgVid` | Chọn video chờ | Khung phải (màn hình TV/LED) | cả 3 | 2 | `bg-video` |  |
| `bgImg` | Chọn hình chờ | Khung phải (màn hình TV/LED) | cả 3 | 2 | `bg-image` |  |
| `bgOff` | Đặt lại nền chờ về mặc định | Khung phải (màn hình TV/LED) | cả 3 | 2 | `bg-reset` |  |
| `scrOn` | MỞ TV/LED | Khung phải (màn hình TV/LED) | cả 3 | 1 | `led-open` |  |
| `scrStandby` | MÀN HÌNH CHỜ | Khung phải (màn hình TV/LED) | cả 3 | 1 | `standby` | Trùng lệnh với ledSysStandby (menu LED ▾): UX.2 chỉ giữ một nút |
| `scrOff` | TẮT MÀN HÌNH (thực chất = Blackout) | Khung phải (màn hình TV/LED) | cả 3 | 1 | `blackout` | Trùng lệnh với ledSysBlack; UX.2 đổi tên duy nhất thành BLACKOUT (FULL/SMIX), KARAOKE giữ nguyên R1 |
| `scrFx` | HIỆU ỨNG (cổ vũ) | Khung phải (màn hình TV/LED) | cả 3 | 1 | `cheer` |  |
| `ledToggle` | Mở / đóng Bàn LED | Bàn LED | FULL | 1 | `led-drawer` |  |
| `ledPick` | CHỌN CLIP… | Bàn LED | FULL | 1 | `led-pick` |  |
| `zoomPrev` | Phóng to khung Preview (kính lúp) | Bàn LED | FULL | 2 |  | U19.1; Esc thu nhỏ |
| `ledCut` | CUT | Bàn LED | FULL | 1 | `cut` |  |
| `ledFade` | FADE | Bàn LED | FULL | 1 | `fade` |  |
| `ledFadeMore` | Kiểu & thời gian chuyển cảnh | Bàn LED | FULL | 1 | `fade-opts` |  |
| `ledQuick` | QUICK PLAY | Bàn LED | FULL | 1 | `quick-play` |  |
| `ledTbSlot` | Chọn ô T-BAR | Bàn LED | FULL | 1 | `tbar-slot` | Chọn ô dùng cho cần T-Bar; cấu hình 4 ô + Stinger đã chuyển sang ngăn CHUẨN BỊ (UX.5a) |
| `ledTbar` | T-Bar chuyển cảnh | Bàn LED | FULL | 1 | `tbar` |  |
| `ledFtb` | FTB (Fade To Black) | Bàn LED | FULL | 1 | `ftb` |  |
| `ledK` | KARAOKE ↔ LED | Bàn LED | FULL | 1 | `karaoke-led` |  |
| `ledTv2` | TV 2 (mở / đóng) | Bàn LED | FULL | 1 |  |  |
| `ledSys` | Menu LED ▾ | Bàn LED | FULL | 2 | `menu-led` | Vỏ menu; các mục bên trong được rải ra tầng theo từng dòng dưới đây |
| `ledSysMap` | Mở Map LED… | Menu LED ▾ | FULL | 1 | `map-led` | Bạn chọn đưa ra Tầng 1; được Khóa show bảo vệ (U7.8/UX.6) |
| `ledSysSettings` | Cài đặt… (mục trong menu LED ▾) | Menu LED ▾ | FULL | 3 | `settings-win` | Trùng với ledSettings (⚙ Bàn LED) |
| `ledSysLib` | Thư viện Video & Nhóm… (mục trong menu LED ▾) | Menu LED ▾ | FULL | 2 | `media-lib` | U10.2b: kho video/hình/nhóm; cũng mở từ nút «Thư viện» của cửa sổ SMIX |
| `ledSysTest` | Test pattern ▸ | Menu LED ▾ | FULL | 2 | `testpattern` | Giả định: Tầng 2 |
| `ledSysAuto` | Tự chạy… | Menu LED ▾ | FULL | 1 | `autorun` | Hộp cấu hình Tự chạy (chuột phải vào công tắc TỰ CHẠY ngoài mặt cũng mở); công tắc ▶/⏸ là sbAuto (UX.4b) |
| `ledSysRec` | Ghi hình… | Menu LED ▾ | FULL | 2 | `record` | Nút Bắt đầu ở Chuẩn bị; đèn ● GHI hiện ngoài khi đang chạy (UX.4) |
| `ledSysReplay` | Phát lại (REPLAY màn LED)… | Menu LED ▾ | FULL | 1 | `led-replay` | Việc "ngay lúc đó" → ra ngoài (UX.2) |
| `ledSysLive` | Phát trực tiếp… | Menu LED ▾ | FULL | 2 | `live` | Bắt đầu ở Chuẩn bị; đèn ● LIVE hiện ngoài khi đang chạy (UX.4) |
| `ledSysLong` | Long View (L) | Menu LED ▾ | FULL | 2 | `longview` | Giả định Tầng 2; phím L vẫn dùng được lúc diễn |
| `ledSysBlack` | Blackout (mục trong menu LED ▾) | Menu LED ▾ | FULL | 1 | `blackout` | Trùng lệnh với scrOff |
| `ledSysStandby` | Màn chờ (mục trong menu LED ▾) | Menu LED ▾ | FULL | 1 | `standby` | Trùng lệnh với scrStandby |
| `ledSysOff` | Tắt LED | Menu LED ▾ | FULL | 3 | `led-close` | Nguy hiểm: không bao giờ ở Tầng 1; có xác nhận |
| `ledGear` | ⚙ Tuỳ chọn Bàn LED | Bàn LED | FULL | 2 | `led-opts` |  |
| `ledAutoK` | Tự về Karaoke khi có bài mới | ⚙ Bàn LED | FULL | 2 | `autok` | Tuỳ chọn lúc diễn: giữ trong ⚙ Bàn LED (UX.5) |
| `ledLvWarn` | Long View đổi màu khi sắp hết bài | ⚙ Bàn LED | FULL | 2 | `lvwarn` | Tuỳ chọn lúc diễn: giữ trong ⚙ Bàn LED (UX.5) |
| `ledSettings` | Cài đặt… (mục trong ⚙ Bàn LED) | ⚙ Bàn LED | FULL | 3 | `settings-win` | Trùng ledSysSettings |
| `ledTplEvent` | Thông tin lễ cưới… | ⚙ Bàn LED | FULL | 1 | `tpl-event` | Đi cùng MẪU CƯỚI ở Tầng 1 (bạn chọn 05/12) |
| `ledTplEdit` | Soạn mẫu Template… | ⚙ Bàn LED | FULL | 2 | `tpl-edit` |  |
| `clipTabAdd` | + Thêm tab clip | Lưới clip | FULL | 2 | `tab-add` |  |
| `clipTplAdd` | 💍 Mẫu (đặt mẫu cưới vào ô trống) | Lưới clip | FULL | 2 | `tpl-add` |  |
| `clipFxAdd` | ✨ Nền động (đặt vào ô trống) | Lưới clip | FULL | 2 | `fx-add` |  |
| `clipTabMore` | ⋯ Tuỳ chọn tab | Lưới clip | FULL | 2 | `tab-more` |  |
| `clipTabName` | Ô tên tab | Lưới clip → ⋯ | FULL | 2 | `tab-name` |  |
| `clipTabOk` | Lưu tên tab | Lưới clip → ⋯ | FULL | 2 | `tab-name` |  |
| `clipTabL` | Dời tab sang trái | Lưới clip → ⋯ | FULL | 2 | `tab-left` |  |
| `clipTabR` | Dời tab sang phải | Lưới clip → ⋯ | FULL | 2 | `tab-right` |  |
| `clipTabDel` | Xoá tab | Lưới clip → ⋯ | FULL | 2 | `tab-del` | Nguy hiểm: khoá khi ĐANG DIỄN (UX.6) |
| `clipMCut` | Cut (menu chuột phải ô clip) | Lưới clip → menu ô | FULL | 1 | `cut` |  |
| `clipMLoop` | Lặp (clip) | Lưới clip → menu ô | FULL | 2 | `clip-loop` |  |
| `clipMAudio` | Tiếng (clip) | Lưới clip → menu ô | FULL | 2 | `clip-audio` |  |
| `clipMTpl` | Đổi mẫu… | Lưới clip → menu ô | FULL | 2 | `clip-tpl` |  |
| `clipMFx` | Đổi hiệu ứng… | Lưới clip → menu ô | FULL | 2 | `clip-fx` |  |
| `clipMCam` | Đổi camera… | Lưới clip → menu ô | FULL | 2 | `clip-cam` |  |
| `clipMFxOpt` | ⚙ Tuỳ chọn nền động… | Lưới clip → menu ô | FULL | 2 | `clip-fxopt` |  |
| `clipMFxColor` | Màu chủ đạo nền động | Lưới clip → menu ô → Tuỳ chọn | FULL | 2 | `clip-fxopt` |  |
| `clipMFxReset` | ↺ Mặc định nền động | Lưới clip → menu ô → Tuỳ chọn | FULL | 2 | `clip-fxopt` |  |
| `clipMFxSpeed` | Tốc độ nền động | Lưới clip → menu ô → Tuỳ chọn | FULL | 2 | `clip-fxopt` |  |
| `clipMFxBeat` | Theo nhịp BPM | Lưới clip → menu ô → Tuỳ chọn | FULL | 2 | `clip-fxopt` |  |
| `clipMRename` | Đổi tên clip | Lưới clip → menu ô | FULL | 2 | `clip-rename` |  |
| `clipMName` | Ô tên clip | Lưới clip → menu ô | FULL | 2 | `clip-rename` |  |
| `clipMOk` | Lưu tên clip | Lưới clip → menu ô | FULL | 2 | `clip-rename` |  |
| `clipMDel` | Xoá khỏi lưới | Lưới clip → menu ô | FULL | 2 | `clip-del` | Nguy hiểm: khoá khi ĐANG DIỄN (UX.6) |
| `mpClose` | Đóng hộp Master | Hộp Master | cả 3 | phụ |  | Nút đóng của hộp cha |
| `mpRange` | Master âm lượng | Hộp Master | cả 3 | 1 | `master-vol` |  |
| `mpMute` | Mute | Hộp Master | cả 3 | 1 | `master-mute` |  |
| `mpDim` | Dim (như MC nói) | Hộp Master | cả 3 | 1 | `mc` |  |
| `mpFade` | Fade | Hộp Master | cả 3 | 1 | `fade-music` |  |
| `mpLock` | Khoá âm lượng | Hộp Master | cả 3 | 2 | `master-lock` |  |
| `projProgCancel` | Huỷ gói dự án | Hộp tiến độ gói dự án | cả 3 | phụ |  | Nút huỷ của hộp cha |
| `sbTpl` | MẪU CƯỚI (mở bộ chọn mẫu + Thông tin lễ cưới) | Hàng ĐANG DIỄN | FULL | 1 |  | UX.2; mở menu 3 mục: đặt mẫu vào ô trống / Thông tin lễ cưới / Soạn mẫu |
| `sbAuto` | TỰ CHẠY ▶/⏸ (công tắc) | Hàng ĐANG DIỄN | FULL | 1 | `autorun-toggle` | UX.4b; bấm = bắt đầu / dừng, chuột phải = mở hộp Tự chạy |
| `goBtn` | GO — chạy lá bài kế tiếp của Kịch Bản | Hàng GO (dưới hàng ĐANG DIỄN) | FULL+SMIX | 1 | `go` | UX.2b; phím Enter (Space giữ nguyên là Phát/Dừng) |
| `goBack` | Lùi một lá | Hàng GO (dưới hàng ĐANG DIỄN) | FULL+SMIX | 1 | `go-back` | UX.2b; chỉ bỏ dấu đã chạy, không phát gì |
| `goSkip` | Bỏ qua lá kế | Hàng GO (dưới hàng ĐANG DIỄN) | FULL+SMIX | 1 | `go-skip` | UX.2b; đánh dấu đã qua, không chạy |
| `goStop` | Dừng hiệu ứng & tạm dừng nhạc | Hàng GO (dưới hàng ĐANG DIỄN) | FULL+SMIX | 1 | `go-stop` | UX.2b |
| `goDeck` | Chọn Kịch Bản cho nút GO | Hàng GO (dưới hàng ĐANG DIỄN) | FULL+SMIX | 1 |  | UX.2b |
| `goSec` | Chọn đoạn của buổi tiệc để xem gợi ý nút | Hàng GO (dưới hàng ĐANG DIỄN) | FULL+SMIX | 1 |  | UX.2c; «Tự theo kịch bản» = đoạn của lá đang chạy |
| `goHintOff` | Tắt thanh gợi ý theo đoạn | Thanh «Gợi ý cho đoạn này» (dưới hàng GO) | FULL+SMIX | 1 | `go-hints-off` | UX.2c; bật lại ở Cài đặt → Giao diện |
| `pinHintOk` | Ghim ra ngoài (theo gợi ý) | Thanh gợi ý ghim «Bạn dùng … lần» (dưới hàng ĐÃ GHIM, chỉ hiện khi có gợi ý) | FULL+SMIX | phụ |  | UX.9c; nút phụ của thanh gợi ý, ghim đúng lệnh được gợi ý |
| `pinHintLater` | Để sau (không ghim) | Thanh gợi ý ghim «Bạn dùng … lần» (dưới hàng ĐÃ GHIM, chỉ hiện khi có gợi ý) | FULL+SMIX | phụ |  | UX.9c; nút phụ của thanh gợi ý; lệnh này không được gợi ý lại |
| `pinHintOff` | Tắt gợi ý ghim | Thanh gợi ý ghim «Bạn dùng … lần» (dưới hàng ĐÃ GHIM, chỉ hiện khi có gợi ý) | FULL+SMIX | phụ |  | UX.9c; nút phụ của thanh gợi ý; bật lại ở Cài đặt → Giao diện (9c-2) |
| `lampRec` | Đèn ● GHI mm:ss (bấm = dừng ghi) | Dải «Đang lên LED» (chỉ hiện khi đang ghi) | FULL+SMIX | 1 | `lamp-rec` | UX.4a; dừng luôn có hộp xác nhận, nút an toàn lấy tiêu điểm |
| `lampLive` | Đèn ● LIVE mm:ss (bấm = dừng phát) | Dải «Đang lên LED» (chỉ hiện khi đang phát trực tiếp) | FULL+SMIX | 1 | `lamp-live` | UX.4a; dừng luôn có hộp xác nhận, nút an toàn lấy tiêu điểm |
| `goCool` | Khoảng nghỉ sau mỗi lần GO | Hàng GO (dưới hàng ĐANG DIỄN) | FULL+SMIX | 1 |  | UX.2b; mặc định 0,4 s, nhớ trên máy |
| `sinkBarTemp` | Phát tạm ra loa máy (khi mất loa ra) | Dải cảnh báo mất loa | cả 3 | 1 |  |  |
| `b-stopall` | Dừng mọi âm thanh (giữ 0,5 giây) | Thanh trên | FULL+SMIX | 1 | `stop-all` |  |
| `b-stopend` | Hết bài: Phát tiếp / Dừng | Hàng đợi | FULL+SMIX | 1 |  |  |

### Lệnh đang đặt ở nhiều chỗ (cần gộp ở UX.2 / UX.5)

- `download`: `t-dl` (Thanh trên (chỉ KARAOKE) / ngăn CHUẨN BỊ (FULL, SMIX)) · `prepDl` (Ngăn CHUẨN BỊ)
- `tpl-edit`: `prepTpl` (Ngăn CHUẨN BỊ) · `ledTplEdit` (⚙ Bàn LED)
- `standby`: `scrStandby` (Khung phải (màn hình TV/LED)) · `ledSysStandby` (Menu LED ▾)
- `blackout`: `scrOff` (Khung phải (màn hình TV/LED)) · `ledSysBlack` (Menu LED ▾)
- `cut`: `ledCut` (Bàn LED) · `clipMCut` (Lưới clip → menu ô)
- `settings-win`: `ledSysSettings` (Menu LED ▾) · `ledSettings` (⚙ Bàn LED)

## Điện thoại (web/index.html)

Tổng: 60 dòng — Tầng 1: 33 · Tầng 2: 10 · Tầng 3: 8 · phụ: 9

| id | Tên hiện tại | Nơi đang đặt | Chế độ | Tầng | Mã lệnh | Ghi chú |
|---|---|---|---|---|---|---|
| `btn-menu` | Menu | Remote điện thoại | cả 3 | 3 | `r-menu` |  |
| `q` | Ô tìm bài | Remote điện thoại | cả 3 | 1 | `r-search` |  |
| `q-clear` | Xoá chữ tìm | Remote điện thoại | cả 3 | 1 | `r-search` |  |
| `q-mic` | Tìm bằng giọng nói | Remote điện thoại | cả 3 | 1 | `r-search` |  |
| `btn-yt` | Nguồn tìm (YT) | Remote điện thoại | cả 3 | 2 | `r-source` |  |
| `tab-search` | Tab Tìm | Remote điện thoại | cả 3 | 1 | `r-tab` |  |
| `tab-queue` | Tab Hàng đợi | Remote điện thoại | cả 3 | 1 | `r-tab` |  |
| `sung-open` | Đã hát | Remote điện thoại (tab Danh sách) | FULL+SMIX | 1 |  |  |
| `tab-favs` | Tab Yêu thích | Remote điện thoại | cả 3 | 1 | `r-tab` |  |
| `recent-toggle` | Lịch sử tìm | Remote điện thoại | cả 3 | 2 | `r-recent` |  |
| `filter-line` | Dòng bộ lọc karaoke | Remote điện thoại | cả 3 | 1 | `r-filter` |  |
| `more-btn` | Xem thêm | Remote điện thoại | cả 3 | 1 | `r-more` |  |
| `mini-back` | -10 giây | Remote điện thoại | cả 3 | 1 | `back10` |  |
| `mini-range` | Thanh tua | Remote điện thoại | cả 3 | 1 | `r-seek` |  |
| `mini-fwd` | +10 giây | Remote điện thoại | cả 3 | 1 | `fwd10` |  |
| `b-play` | Phát / Dừng | Remote điện thoại | cả 3 | 1 | `play` |  |
| `b-next` | Bài tiếp | Remote điện thoại | cả 3 | 1 | `next` |  |
| `b-vdown` | Giảm âm lượng | Remote điện thoại | cả 3 | 1 | `vol-` |  |
| `b-vup` | Tăng âm lượng | Remote điện thoại | cả 3 | 1 | `vol+` |  |
| `b-replay` | Phát lại bài | Remote điện thoại | cả 3 | 1 | `song-replay` |  |
| `b-mic` | Mic | Remote điện thoại | cả 3 | 1 | `mic` |  |
| `b-react` | Cổ vũ | Remote điện thoại | cả 3 | 1 | `cheer` |  |
| `b-add` | Dán link | Remote điện thoại | cả 3 | 1 | `add-link` |  |
| `b-mc` | MC | Remote điện thoại | cả 3 | 1 | `mc` |  |
| `b-fade` | Fade out | Remote điện thoại | cả 3 | 1 | `fade-music` |  |
| `b-deck` | Kịch Bản | Remote điện thoại | cả 3 | 1 | `deck` | UX.2b: remote cũng cần nút GO |
| `b-led` | LED | Remote điện thoại | cả 3 | 1 | `karaoke-led` | Chỉ hiện ở FULL/SMIX |
| `d-lang` | Ngôn ngữ | Remote điện thoại (hộp thoại) | cả 3 | 3 |  |  |
| `d-dev` | Thiết bị (Dev) | Remote điện thoại (hộp thoại) | cả 3 | 3 |  |  |
| `d-karaoke` | Tuỳ chọn karaoke | Remote điện thoại (hộp thoại) | cả 3 | 3 |  |  |
| `d-vol` | Âm lượng mặc định | Remote điện thoại (hộp thoại) | cả 3 | 3 |  |  |
| `d-res` | Chất lượng video | Remote điện thoại (hộp thoại) | cả 3 | 3 |  |  |
| `d-hc` | Tương phản cao | Remote điện thoại (hộp thoại) | cả 3 | 3 |  |  |
| `d-cats` | Danh mục thể loại | Remote điện thoại (hộp thoại) | cả 3 | 2 |  |  |
| `d-admin` | Admin (PIN Admin) | Remote điện thoại (hộp thoại) | FULL+SMIX | 2 |  |  |
| `d-reset` | Về mặc định (điện thoại) | Remote điện thoại (hộp thoại) | cả 3 | 3 |  |  |
| `d-close` | Đóng Cài đặt | Remote điện thoại (hộp thoại) | cả 3 | phụ |  |  |
| `y-karaoke` | Lọc karaoke (hộp YT) | Remote điện thoại (hộp thoại) | cả 3 | 2 |  |  |
| `y-close` | Đóng hộp YT | Remote điện thoại (hộp thoại) | cả 3 | phụ |  |  |
| `c-name` | Tên thể loại | Remote điện thoại (hộp thoại) | cả 3 | 2 |  |  |
| `c-q` | Từ khoá thể loại | Remote điện thoại (hộp thoại) | cả 3 | 2 |  |  |
| `c-ok` | Lưu thể loại | Remote điện thoại (hộp thoại) | cả 3 | 2 |  |  |
| `c-cancel` | Huỷ thể loại | Remote điện thoại (hộp thoại) | cả 3 | phụ |  |  |
| `c-reset` | Khôi phục thể loại | Remote điện thoại (hộp thoại) | cả 3 | 2 |  |  |
| `c-close` | Đóng thể loại | Remote điện thoại (hộp thoại) | cả 3 | phụ |  |  |
| `a-url` | Link YouTube | Remote điện thoại (hộp thoại) | cả 3 | 1 |  |  |
| `a-name` | Tên bài thêm | Remote điện thoại (hộp thoại) | cả 3 | 1 |  |  |
| `a-ok` | Thêm bài | Remote điện thoại (hộp thoại) | cả 3 | 1 |  |  |
| `a-cancel` | Huỷ thêm bài | Remote điện thoại (hộp thoại) | cả 3 | phụ |  |  |
| `r-msg` | Ô chữ lên màn hình | Remote điện thoại (hộp thoại) | cả 3 | 1 |  |  |
| `r-send` | Gửi chữ | Remote điện thoại (hộp thoại) | cả 3 | 1 |  |  |
| `r-sfx-stop` | Dừng hiệu ứng âm thanh | Remote điện thoại (hộp thoại) | cả 3 | 1 |  |  |
| `r-close` | Đóng hộp Cổ vũ | Remote điện thoại (hộp thoại) | cả 3 | phụ |  |  |
| `k-back` | Lá bài lùi | Remote điện thoại (hộp thoại) | cả 3 | 1 |  |  |
| `k-next` | Lá bài kế (GO trên điện thoại) | Remote điện thoại (hộp thoại) | cả 3 | 1 |  |  |
| `k-reset` | Về lá đầu | Remote điện thoại (hộp thoại) | cả 3 | 2 |  |  |
| `k-close` | Đóng Kịch Bản | Remote điện thoại (hộp thoại) | cả 3 | phụ |  |  |
| `l-k` | LED ↔ Karaoke | Remote điện thoại (hộp thoại) | cả 3 | 1 |  |  |
| `l-close` | Đóng hộp LED | Remote điện thoại (hộp thoại) | cả 3 | phụ |  |  |
| `m-close` | Đóng menu | Remote điện thoại (hộp thoại) | cả 3 | phụ |  |  |

## Nút sinh bằng mã JS (không có `id` tĩnh, không nằm trong bảng test)

- Ô clip trong lưới clip (bấm = đưa lên Preview/LED; chuột phải = menu ô) · tab clip · thẻ lá bài trong Kịch Bản · thẻ bài/hàng đợi/thẻ video kết quả tìm kiếm · nút Hiệu ứng cổ vũ (lưới `fxGrid`) · chip lọc karaoke · mục Danh Mục (`cats`).
- Quy ước phân tầng: ô clip + lá bài + nút cổ vũ = Tầng 1 (ngoài mặt); tab clip/thêm tab = Tầng 2.

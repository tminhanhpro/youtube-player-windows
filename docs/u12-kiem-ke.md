# U12.1 — Kiểm kê trình soạn Template (11/12/2026)

Đối chiếu mã thật (`renderer/tpl-editor.*`, `renderer/tpl-edit.js`, `renderer/tpl.js`, `main/templates.js`, `main/tplstage.js`, `main/main.js`, `renderer/templates/*.json`, `renderer/fonts/*`) với danh sách mong muốn của plan. Ký hiệu: ✅ đã có · ◐ có một phần · ❌ chưa có.

## 1. Nhóm mẫu có sẵn (builtin)

`renderer/templates/index.json` liệt kê **11 mẫu, mỗi nhóm 1 mẫu** (11 file đủ, không thiếu/thừa):

| Nhóm trong app | Mẫu | Trạng thái |
|---|---|---|
| Thành Hôn | `thanh-hon-xanh-navy` | ✅ |
| Vu Quy | `vuquy-do-hy` | ✅ |
| Ăn Hỏi | `an-hoi-hong` | ✅ |
| Đính Hôn | `dinh-hon-xanh-ngoc` | ✅ |
| Gia Tiên | `gia-tien-nau-do` | ✅ |
| Đạm Ngõ | `dam-ngo-ruou-vang` | ◐ tên nhóm viết «Đạm Ngõ» (plan ghi «Dạm ngõ») — chỉnh khi làm lô mẫu U12.8 |
| Tân Hôn | `tan-hon-vang` | ✅ |
| Chào mừng | `chao-mung-quy-khach` | ✅ |
| Sinh nhật | `sinh-nhat-hong-kem` | ✅ |
| Thôi nôi | `thoi-noi-xanh-nang` | ✅ |
| Cảm ơn | `cam-on-do-vang` | ✅ |
| Báo hỷ · Save the date · Thiệp mời · Đầy tháng · Tân gia · Khai trương · Tất niên · Họp mặt | — | ❌ (làm ở các lô U12.6 → U12.12) |

Mục tiêu ~150 mẫu: hiện **11/150**. Mẫu của tôi: tối đa **30** (`MAX_USER`); mỗi mẫu ≤ **6 cảnh**, ≤ **40 lớp** (cộng mọi cảnh).

## 2. Trình soạn (`tpl-editor.html/js`, `tpl-edit.js`)

| Tính năng | Trạng thái | Ghi chú (nơi trong mã) |
|---|---|---|
| Danh sách mẫu chia theo nhóm + «Mẫu của tôi» | ✅ | thanh trái, tiêu đề nhóm viết hoa |
| Lọc theo nhóm / «Tất cả (n)» / ô tìm mẫu | ❌ | → U12.13 |
| Chọn lớp, kéo dời, phím mũi tên, kéo tay nắm đổi cỡ | ✅ | `tpl-edit.js` (`moveTo`, `nudge`, `resizeRect`) |
| Sửa chữ tại chỗ (nhấp đúp, Ctrl+Enter) + chỗ trống `{chuRe}`… | ✅ | `tedit`, `cleanText` |
| Lên / Xuống / Nhân bản / Xoá lớp | ✅ | `lUp lDown lDup lDel` |
| **+ Chữ** (thêm lớp chữ mới) | ❌ | chỉ có Nhân bản lớp; mỗi cảnh mới có sẵn 1 dòng chữ (`starterLayer`) |
| **+ Chữ lồng** (chữ chồng/lồng nhau) | ❌ | chưa có loại lớp này; nhân bản chữ rồi dời cũng chồng được nhưng không có nút riêng |
| **+ Hình… / Ảnh…** | ❌ | lớp chỉ có 2 loại: `text` (115 lớp) và `shape` (164 lớp: frame, rect, ellipse, line, diamond) — **không có lớp ảnh** |
| Đổi **font / cỡ chữ / màu / căn lề** của lớp chữ | ❌ | không có bảng thuộc tính; font/cỡ/màu chỉ sửa được trong file JSON |
| Đổi nền (màu, gradient, hoạ tiết, lớp phủ) | ❌ | nền chỉ xem; dữ liệu có `bg.type/colors/angle/pattern/overlay` |
| Hoàn tác / Làm lại (50 bước) | ✅ | `hUndo hRedo`, `createHistory` |
| Lưu mẫu · Lưu bản mới · Xoá mẫu | ✅ | `tplUserSave` · `tplUserRemove` |
| Chuỗi cảnh: thêm / nhân bản / xoá / dời / thời gian từng cảnh / Phát thử | ✅ | `sAdd sDup sDel sLeft sRight sSec sPlay` |
| Xem chữ đã điền theo Thông tin lễ | ✅ | `viewFilled` |
| Xuất PNG 1920×1080 (chữ đã điền) | ✅ | `tplExportPng` (main/tplexport.js) |
| Lên Preview / Lên LED | ✅ | `tplToPreview`, `tplToLed` (main/tplstage.js) |
| Đặt làm màn chờ | ◐ | `tplToStandby` — **chỉ giữ 1 mẫu màn chờ** (`standbyTpl`) |
| **Kho màn chờ** (nhiều mẫu có tên, chọn lại nhanh) | ❌ | → U12.13 |

## 3. Thông tin lễ + âm lịch (main/templates.js, main/lunar.js)

✅ Hộp «Thông tin lễ cưới…» (menu LED), 15 chỗ trống tự điền, **thứ · ngày âm lịch · Can Chi tự tính** từ ngày dương (1900–2199), chữ tự dọn dấu nối thừa. Mẫu Template cũng đặt được vào ô lưới clip («💍 Mẫu») và lá bài.

## 4. Font

| Mục | Trạng thái | Ghi chú |
|---|---|---|
| Font nhúng đủ dấu tiếng Việt, kèm giấy phép OFL | ✅ | **8 họ**: Cormorant, GreatVibes, PlayfairDisplay, DancingScript, Pacifico, Lobster, Montserrat, BeVietnamPro (`renderer/fonts/*.woff`, `OFL-*.txt`, `fonts.css`; danh sách `FONTS` trong main/templates.js trùng `FONT_STACK` trong tpl.js) |
| Mẫu có sẵn dùng | ◐ | mới dùng 7/8 họ (Montserrat chưa mẫu nào dùng) |
| Ô **Tìm font…** | ❌ | → U12.2 |
| **Nhóm font** (Viết tay · Có chân · Không chân · Trang trí) | ❌ | → U12.2 |
| **Nạp font từ máy** (TTF/OTF/WOFF) + đưa vào gói dự án | ❌ | → U12.2 |
| Tăng lên 40–60 họ OFL | ❌ | → U12.3 (`npm run fonts` do bạn chạy) |
| Kiểu tô chữ (ánh kim vàng/bạc, gradient…) | ❌ | → U12.4 |

## 5. Chuyển động của mẫu (để làm U12.4b)

- ✅ **Có sẵn:** chuỗi cảnh tự lặp, chuyển cảnh **mờ dần 600 ms**; nền có 4 lớp phủ canvas **động** (`sparkle-gold`, `sparkle-white`, `bokeh`, `petals`; 30 khung/giây, ngừng khi cửa sổ ẩn; trình soạn tắt animate để đứng yên).
- ❌ **Chưa có:** hiệu ứng xuất hiện theo từng lớp (`layer.anim`: 0 lớp nào), nền động dùng engine U11 (`tpl.ambient`: 0 mẫu), ô mẫu tự chạy khi rê chuột.

## 6. Phát hiện cần xử lý khi làm tiếp

1. Plan **không có bước nào** cho «+ Chữ», «+ Chữ lồng», «+ Hình…» và bảng thuộc tính (font/cỡ/màu) — kiểm kê cho thấy chưa có. U12.2 (Tìm font) cần chỗ để *chọn font cho một lớp chữ*, nên **U12.2 phải kèm một ô chọn font tối thiểu** cho lớp chữ đang chọn. Ba mục còn lại ghi thành bước đề xuất **U12.2b** trong plan (chờ bạn duyệt, không tự làm).
2. Tên nhóm «Đạm Ngõ» lệch chính tả so với plan.
3. Chưa có ảnh nghiệm thu mới cho bước này (không đổi giao diện).

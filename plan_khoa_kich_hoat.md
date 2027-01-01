# Plan khoá kích hoạt offline (Ed25519) và Free/Pro

SLED Control Center. Lập 30/12/2026. Chỉ là plan, chưa sửa code.
Nguồn: «Spec khóa kích hoạt offline (Ed25519)» (QLVS, 21/12/2026). Thay phần lõi của U21 đã có.

## 0. Quy tắc làm
- Làm lần lượt từng bước, **không gộp bước**. Xong bước nào: chạy test, tick `[x]`, đóng zip cả dự án, gửi ngay.
- Tên zip: `youtube-player-windows-upd2-<Bước>_dd.mm.yyyy-hh.mm.ss.zip` (giờ Việt Nam, lúc đóng zip).
  Ví dụ: `youtube-player-windows-upd2-K1_30.12.2026-22.15.09.zip`
- Mỗi bước: thêm test vào `npm run check` (hoặc `check:ui`). Không để khoá riêng trong mã nguồn hay zip.
- Mọi giới hạn kiểm ở **tiến trình chính** (R3), không chỉ ẩn nút. Không xoá dữ liệu của khách.

## 1. Bảng Free / Pro
Dùng thử 7 ngày (giữ như hiện tại) = mở hết như Pro.

**Free không giới hạn:** tìm bài, phát, thể loại, lọc karaoke, yêu thích, remote điện thoại, mã QR,
MC hạ nhạc, fade, mở TV/LED, màn hình chờ, tắt màn hình, chế độ FULL với CUT/FADE cơ bản.

**Free có giới hạn:**
| Tính năng | Free | Cách đếm (giả định, sửa được) |
|---|---|---|
| Hàng chờ | 7 bài | Tối đa 7 bài đang chờ cùng lúc; hát bớt thì thêm tiếp được |
| Hiệu ứng cổ vũ | 50 lần gửi | Mỗi ngày, gộp máy tính và mọi điện thoại, tắt mở app không đếm lại |
| Mẫu Template | 10 mẫu | 10 mẫu có sẵn cố định |
| Tải sẵn về máy | 10 bài | Số bài đang có trong kho tải |
| Hiệu ứng âm thanh riêng | 5 | Số hiệu ứng đang có |
| Kịch bản | 1 | Số kịch bản dùng được |
| Chữ chào mừng | Cơ bản | Kiểu chữ mặc định, 3 màu đầu |

**Chỉ Pro:** SMIX, LED FX (nền, viền, hiệu ứng màn), Ghi hình, Phát trực tiếp, Map LED,
xuất nhiều màn hình, Tự chạy, Phát lại, soạn mẫu Template, lưu/mở dự án.

**Khi hết hạn hoặc lùi giờ** (khác spec, đã chốt): về bản Free, không chuyển «chỉ xem».
Không cắt thứ đang chiếu, đang ghi hay đang live. Dữ liệu vượt giới hạn vẫn giữ, chỉ không thêm mới.

## 2. Định dạng khoá (theo spec)
- `installId`: 16 byte ngẫu nhiên, sinh lần chạy đầu, lưu trong `license.json`.
- Mã máy: 10 byte đầu SHA-256(`SLED-MID1|installId|platform|arch|hostname chữ thường`),
  base32, hiển thị `XXXX-XXXX-XXXX-XXXX`.
- Payload 27 byte big-endian: phiên bản(1)=1, gói(1)=1 (Pro), ngày cấp(2), hạn(2, 0xFFFF=vĩnh viễn),
  số máy(1), mã khách(6), serial(4), mã máy(10). Ngày tính từ 2020-01-01.
- Chữ ký Ed25519 (64 byte) trên `SLED-LIC1` + byte 0 + payload.
- CRC-16/CCITT-FALSE (2 byte) trên payload + chữ ký.
- Khoá: `SLED-` + base32 Crockford của 93 byte, nhóm 5 ký tự. Khi đọc: chữ hoa, bỏ trắng/gạch, O→0, I/L→1.
- Mã khách (spec không nêu cách tạo, plan này chọn): 6 byte đầu SHA-256 của số điện thoại khách (chỉ lấy chữ số).

Thứ tự kiểm: `not_found` → `bad_signature` → `machine_mismatch` → `customer_mismatch` → `disabled`
→ `clock_back` (lùi quá 2 ngày) → `expired`. Cảnh báo khi còn 7 ngày.

## 3. Các bước

### Phần A — Lõi khoá
- [x] **K1 — Mã hoá base32 và CRC.** File mới `main/licensecodec.js` (thuần). Test `license-codec-test.js`:
  vòng mã hoá/giải mã, CRC của `123456789` = 0x29B1, đổi O/I/L.
- [x] **K2 — Mã máy mới.** Sửa `main/license.js`, sinh và lưu `installId`. Sửa `license-machine-test.js`:
  cùng dữ liệu ra cùng mã, đổi hostname ra mã khác, tắt mở lại không đổi `installId`.
- [x] **K3 — Tạo và đọc payload, ký, kiểm chữ ký.** Sửa `main/licensekey.js`. Test: khoá đúng,
  sửa 1 ký tự (`not_found`), ký bằng khoá khác (`bad_signature`), sai máy (`machine_mismatch`).
- [x] **K4 — Mã khách, danh sách đen.** Lưu `license_customer`; file mới `main/license-blacklist.js`.
  Test `customer_mismatch`, `disabled`.
- [x] **K5 — Hạn, lùi giờ, cảnh báo.** Lưu `license_max_seen`. Test `expired`, `clock_back`
  (lùi 1 ngày được, 3 ngày bị), còn 7 ngày có cảnh báo, khoá vĩnh viễn.
- [x] **K6 — Chuyển máy và dữ liệu không mang đi.** Chỉnh mã chuyển `SLEDX-` theo serial.
  Bảo đảm dự án gói media, sao lưu, «Về mặc định» không mang hoặc xoá `license.json`.
  Sửa `license-transfer-test.js`.

### Phần B — Công cụ cấp khoá (của người bán)
- [x] **K7 — Lệnh Node.** Viết lại `scripts/make-key.js`: `init`, `sign` (mã máy, SĐT khách, hạn, số máy),
  `doc` mã chuyển; ghi sổ cấp khoá (serial tăng dần) nằm ngoài dự án. Khoá riêng dạng seed theo spec.
- [x] **K8 — Trang HTML offline.** Viết lại `tools/SLED-Key-Maker.html` (WebCrypto): nạp khoá riêng,
  nhập thông tin, xuất khoá, xuất/nhập sổ CSV. Test: khoá từ HTML được app chấp nhận (`key-maker-ui-test.js`).

### Phần C — Cổng Free/Pro
- [x] **K9 — Trạng thái và bảng giới hạn.** Sửa `main/licensegate.js`: một chỗ duy nhất chứa mọi con số
  và danh sách Pro. Hết hạn/lùi giờ = Free. Cờ tắt kiểm tra không được có trong bản đóng gói.
- [x] **K10 — Hàng chờ 7 bài.** Chặn ở `main/controller.js`, mọi đường thêm: remote, máy tính, nhạc trong máy,
  kho tải, Kịch bản. Lặp danh sách không bị chặn. Báo rõ trên máy tính và điện thoại.
- [x] **K11 — Cổ vũ 50 lần/ngày.** Đếm ở `main/controller.js` (`react`), lưu theo ngày. Cả nút trên máy
  và `main/server.js`. Hiện số lượt còn lại, hết lượt thì báo trên điện thoại.
- [x] **K12 — Tải về 10 bài.** `main/dlservice.js`, gồm cả «tải hàng loạt» (chỉ nhận đủ số còn lại).
- [x] **K13 — Âm thanh riêng 5.** Chặn `sfxPickFiles`, `sfxAdd`.
- [x] **K14 — Kịch bản 1.** Chặn tạo, nhân bản, tạo từ mẫu.
- [x] **K15 — Mẫu Template 10.** Danh sách 10 mẫu Free; chặn đưa mẫu khác lên LED/màn chờ, kể cả mẫu tải về.
- [x] **K16 — Chữ chào mừng cơ bản.** Chặn ở `bannerShow`, `bannerSave`.
- [x] **K17 — Cổng Pro đã có.** SMIX, LED FX, Ghi hình, Live: rà lại mọi đường gọi
  (giao diện, phím tắt, tìm lệnh, remote admin, dự án nạp lại).
- [x] **K18 — Cổng Pro mới, phần LED.** Map LED, xuất nhiều màn hình, hộp Mapping.
- [x] **K19 — Cổng Pro mới, phần còn lại.** Tự chạy, Phát lại, soạn mẫu, lưu/mở dự án.
  Hết hạn: không lưu được nhưng phải báo rõ trước khi thoát, không làm mất dự án đang mở.

### Phần D — Giao diện
- [x] **K20 — Cửa sổ Bản quyền.** `renderer/license.html|js`: mã máy, ô khoá mới, thông báo cho 7 mã lỗi,
  hạn dùng, cảnh báo còn 7 ngày.
- [x] **K21 — Nhãn PRO và bộ đếm.** `renderer/licbadge.js`, `web/`: nhãn PRO, «hàng chờ 5/7», «cổ vũ còn 12».
  Chế độ KARAOKE chỉ hiện khi gần chạm giới hạn.

### Phần E — Chốt
- [x] **K22 — Test tổng và hướng dẫn.** Chạy `check`, `check:ui`; thử nâng Free → Pro → hết hạn.
  Cập nhật `HUONG_DAN_WINDOWS.md` (cách tạo khoá, sao lưu khoá riêng và sổ).

K22 (31/12/2026): `check` 328/333, còn 5 bài tài liệu đỏ sẵn. `check:ui` còn bài đỏ trên máy dựng không có Electron
và một số bài Chromium bị đóng trang giữa chừng; cần chạy lại `check:ui` trên máy thật.

- [x] **K23 — Khoá riêng và khoá công khai.** Đã chạy `init` (31/12/2026), khoá công khai ở `main/license-pub.js`.
  Từ bản này app áp giới hạn Free. File khoá riêng giao riêng, không nằm trong dự án hay zip.

- [x] **K24 — Email liên hệ.** `LIC_CONTACT` = tanvodlk@gmail.com, hiện ở cửa sổ Bản quyền.

## 4. Việc bạn cần làm
- Sao lưu `sled-private-key.seed` (đã tạo ở K23). **Không chạy `init` lại.** Đặt file vào thư mục người dùng trước khi dùng lệnh `sign`.
- Trước K15: chọn 10 mẫu Free nếu muốn (không chọn thì lấy 10 mẫu đầu trong danh sách).

## 5. Giới hạn cần biết
Người rành kỹ thuật vẫn sửa được app để bỏ kiểm tra. Không thu hồi khoá từ xa. Đổi tên máy phải cấp khoá mới.
Xoá dữ liệu app sẽ đặt lại bộ đếm, ngày dùng thử và đổi mã máy.

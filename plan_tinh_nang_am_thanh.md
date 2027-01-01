# PLAN — Bổ sung tính năng chạy nhạc (đối chiếu tài liệu GSound Player)

Trạng thái: ĐANG LÀM (xem các ô đã tick). Đối chiếu bằng đọc/tìm trong mã của zip
`upd2-S3_6b`, chưa chạy app.

## 0. Quy ước làm
1. Làm tuần tự từng bước nhỏ. Xong bước nào: chạy test, tick `[x]`, ghi CHANGELOG, **đóng zip ngay bước đó**, không gộp bước.
2. Tên zip: `youtube-player-windows-upd2-<bước>-<ngày>.<tháng>.<năm>-<giờ>.<phút>.<giây>.zip`
   (giờ Việt Nam). Ví dụ: `youtube-player-windows-upd2-T1.1-31.12.2026-23.45.07.zip`.
3. Đóng zip xong thì làm tiếp bước sau, **không dừng** để hỏi. Chỗ chưa rõ thì dùng giả định ở mục 4 và ghi lại.
4. KARAOKE giữ nguyên giao diện. Nút mới chỉ đặt ở FULL/SMIX.
5. Mỗi bước phải qua `npm run check`; bước có giao diện thêm một test UI riêng.

## 1. Đối chiếu

### Đã có, không làm lại
| Tính năng trong tài liệu | Trong app của bạn |
|---|---|
| Khoá sửa khi diễn | Chế độ ĐANG DIỄN, khoá show |
| MC nói, tắt dần | Phím M, O |
| Bảng hiệu ứng, phát chồng, hạ nhạc khi có hiệu ứng | Hiệu Ứng Riêng (tối đa 40) |
| Chọn đoạn VÀO/RA | Cắt đoạn (bài trong máy) |
| Bài xen | Shift+Enter đưa lên đầu hàng đợi, «Phát tiếp theo» trên điện thoại |
| Nhóm bài theo chương trình | Bộ bài Kịch Bản, tab clip, Tự chạy (gần tương đương) |
| Tìm không dấu, kéo thả file/thư mục | Thư viện |
| Mang sang máy khác | Dự án lưu kèm media |
| Chọn loa ra, tổng thời lượng hàng đợi, đếm ngược sắp hết | Loa ra, hàng đợi, Long View |
| Phím tắt tuỳ chỉnh, bản quyền/dùng thử, cập nhật | U17, U21, U20 |

### Nên thêm
| Ưu tiên | Tính năng | Vì sao |
|---|---|---|
| P1 | Rút dây loa thì tạm dừng | Hiện app tự về «Tự động», nhạc có thể ra loa laptop |
| P1 | Dừng mọi âm thanh bằng một nút | Hiện phải dừng nhạc và hiệu ứng riêng |
| P1 | Hết bài thì Dừng | Cần cho phần nghi lễ |
| P1 | Hoàn tác xoá khỏi hàng đợi | Hiện chuột phải là mất ngay |
| P2 | Giờ hết nhạc | MC/đạo diễn canh giờ |
| P2 | Cân độ to | Bài to nhỏ đều nhau |
| P2 | Âm lượng riêng và ghi chú từng bài | Nhắc người chạy nhạc |
| P3 | Khoá phím khi lỡ gõ chữ | Tránh M/O/W/L thành lệnh ngoài ý muốn |

### Chưa nên làm
- Dạng sóng, thư mục tự cập nhật, tự nhận USB/Zalo, nhập .m3u, đọc WMA: tốn công, ít ích cho app LED/karaoke. Làm sau nếu bạn cần.
- Đổi Space thành «bài sau»: Space đang là tạm dừng/phát, đổi sẽ gây bấm nhầm.
- Phím Esc = tắt dần: Esc đang dùng để đóng hộp/menu.
- Giá key, mở khẩn cấp 24 giờ: thuộc chính sách bán, không tự thêm.

## 2. Các bước

### T1. Rút dây loa
- [x] **T1.1** Lõi: khi loa chọn tay biến mất thì tạm dừng nhạc và hiệu ứng, nhớ vị trí; cài đặt «Khi mất loa: Tạm dừng (mặc định) / Về Tự động». Tệp: `main/main.js` (`audio-sink-missing`), `main/controller.js`, `main/store.js`. **Xong khi:** test giả lập mất loa thì trạng thái PAUSED.
- [x] **T1.2** Giao diện: dải cảnh báo «Mất loa ra» với «Phát tạm ra loa máy»; cài đặt ở mục Âm thanh. **Xong khi:** test UI thấy dải và bấm được.
- [x] **T1.3** Cắm lại đúng loa: chọn lại loa đó, không tự phát; bấm Phát thì vào dần 2 giây. **Xong khi:** test rút rồi cắm lại đúng thứ tự.
- [x] **T1.4** Tiếng của clip trên TV/LED và Preview khi mất loa: tạm dừng cùng quy tắc. **Xong khi:** không lớp nào còn phát ra loa mặc định.

### T2. Dừng mọi âm thanh
- [x] **T2.1** Lệnh `audio-stop-all`: nhạc, hiệu ứng riêng, tiếng clip; hình trên LED giữ nguyên. **Xong khi:** test lõi, mọi nguồn im.
- [x] **T2.2** Nút ở FULL/SMIX, phải giữ 0,5 giây. **Xong khi:** bấm nhanh không tác dụng, giữ thì dừng.
- [x] **T2.3** Thêm vào danh sách phím tắt tuỳ chỉnh (không gán sẵn). **Xong khi:** gán phím được, không xung đột.

### T3. Hết bài thì Dừng
- [x] **T3.1** Lõi trong `controller.js`: bật thì hết bài không tự phát bài sau, kể cả bài gợi ý tự thêm; «Bài tiếp» vẫn chạy. Quy tắc ưu tiên: Lặp bài > Dừng > Lặp danh sách. **Xong khi:** test đủ ba tổ hợp.
- [x] **T3.2** Công tắc «Hết bài: Phát tiếp / Dừng» trên đầu hàng đợi FULL/SMIX; về KARAOKE thì tắt. **Xong khi:** test UI, baseline KARAOKE không đổi.

### T4. Hoàn tác xoá
- [x] **T4.1** Lõi: nhớ bài vừa xoá và vị trí trong 10 giây. **Xong khi:** khôi phục đúng chỗ; không tạo bài trùng.
- [x] **T4.2** Thông báo có nút «Hoàn tác». **Xong khi:** test UI xoá rồi hoàn tác.

### T5. Giờ hết nhạc
- [x] **T5.1** Cạnh tổng thời lượng ghi «hết lúc 22:08» (bài đang phát còn lại + hàng đợi); có bài chưa rõ thời lượng thì ghi «sau 22:08»; lặp thì ẩn. **Xong khi:** test hàm tính giờ, qua nửa đêm đúng.

### T6. Cân độ to (chỉ file trong máy)
Giới hạn: bộ phát chỉnh âm lượng tối đa 100%, nên bản đầu chỉ **hạ bài to**, không nâng bài nhỏ. Bài phát trực tuyến từ YouTube không đo được.
- [x] **T6.1** Hàm thuần `main/loudness.js`: từ mẫu âm thanh ra hệ số 0–1. **Xong khi:** test với tín hiệu giả.
- [x] **T6.2** Đo nền ở renderer, lưu đệm theo đường dẫn + dung lượng + ngày sửa; bỏ qua file quá lớn. **Xong khi:** lần hai không đo lại.
- [x] **T6.3** Nhân hệ số vào `player.js` (không đổi đường ra loa), công tắc «Cân độ to» mặc định tắt. **Xong khi:** MC nói và tắt dần vẫn đúng.
- [x] **T6.4** Áp cho hiệu ứng riêng. **Xong khi:** test bảng hiệu ứng.

### T7. Âm lượng riêng và ghi chú (bài trong máy)
- [x] **T7.1** Dữ liệu `vol`, `note`, đi theo hàng đợi, bộ bài và file Dự án. **Xong khi:** lưu/mở lại còn nguyên.
- [x] **T7.2** Thêm hai ô vào hộp Cắt đoạn; ghi chú hiện ở dòng hàng đợi và khi đang phát. **Xong khi:** test UI.

### T8. Khoá phím khi lỡ gõ
- [x] **T8.1** Khi ĐANG DIỄN, gõ chữ không phải phím lệnh ngoài ô nhập thì khoá M/O/W/L/Space 1,5 giây và báo nhẹ. **Xong khi:** test chuỗi phím; ngoài ĐANG DIỄN không đổi.

### T9. Chốt
- [x] **T9.1** `HUONG_DAN_WINDOWS.md`, CHANGELOG, chạy `check` và `check:ui`. **Xong khi:** ghi rõ bài đỏ còn lại (nếu có).
- [ ] **T9.2** Bạn thử trên Windows thật: rút/cắm loa, dừng mọi âm thanh, cân độ to.

## 3. Thứ tự
T1 → T2 → T3 → T4 → T5 → T6 → T7 → T8 → T9. Kế hoạch này độc lập với các bước còn mở của `plan_ui_chuan_hoa.md`.

## 4. Giả định (sửa bằng một câu nhắn)
- Làm đủ P1, P2, P3.
- Mất loa: mặc định Tạm dừng.
- Cân độ to: mặc định tắt.
- Tên bước dùng chữ T để không trùng U/S/K.

## 5. Ghi chú thực hiện
- T1.1: Mất loa chọn tay: giữ im lặng, tạm dừng nhạc và dừng hiệu ứng, nhớ vị trí; cài đặt sinkLostMode (pause mặc định / auto). Tiếng clip làm ở T1.4. Test: scripts/sinklost-test.js.
- T1.2: Dải «Mất loa ra» với nút «Phát tạm ra loa máy»; cài đặt «Khi mất loa» trong Cài đặt (FULL/SMIX). Dải cảnh báo hiện cả ở KARAOKE (chỉ khi mất loa) để người chạy biết vì sao nhạc dừng. Test: scripts/sinklost-ui-test.js.
- T1.3: Cắm lại đúng loa: chọn lại loa đó, không tự phát; bấm Phát (hoặc nút «Phát» trên dải) thì vào dần 2 giây. Đang phát tạm mà cắm lại thì chuyển về loa đã chọn. Logic gom vào main/speaker.js.
- T1.4: Khi mất loa, video clip/SMIX có tiếng bị tạm dừng và câm (cả clip dựng sau); video không tiếng vẫn chạy hình. Xem trước qua tai nghe không bị ảnh hưởng. Test: scripts/sinklost-clip-ui-test.js (Chromium, video giả).
- T2.1: Lệnh audioStopAll: nhạc tạm dừng (giữ vị trí), hiệu ứng riêng tắt, video clip/SMIX câm, Tự chạy dừng; hình LED giữ nguyên. Clip câm cho tới khi đưa lên clip khác (hoặc đưa lại đúng clip đó).
- T2.2: Nút «Dừng tiếng (giữ)» cạnh Fade ở FULL/SMIX, phải giữ 0,5 giây (chuột, chạm hoặc Enter). KARAOKE không đổi.
- T2.3: Thêm hành động «Dừng mọi âm thanh» vào phím tắt tuỳ chỉnh (không gán sẵn) và bảng lệnh; bổ sung biểu tượng ■ cho nút (T2.2 còn thiếu biểu tượng). hotkeys-test cập nhật số hành động 17 → 18.
- T3.1: Bộ não: «Hết bài: Dừng» (setStopAtEnd). Lặp bài > Dừng > Lặp danh sách; dừng thì không tự phát bài chờ, bài gợi ý hay bài mới thêm; «Bài tiếp», «Phát» và «phát ngay» vẫn chạy.
- T3.2: Công tắc «Hết bài: Phát tiếp / Dừng» trên đầu Playlist (FULL/SMIX), cùng hàng với «Lặp danh sách»; sang KARAOKE thì tự tắt. Không lưu qua lần mở app. Test: scripts/stopend-ui-test.js; đường chuẩn KARAOKE không đổi.
- T4.1: Bộ não nhớ bài vừa xoá khỏi hàng đợi 10 giây (undoRemove): trả đúng vị trí, không tạo bài trùng, không tự phát, vẫn theo giới hạn bản Free. Test: scripts/undoremove-test.js.
- T4.2: Xoá khỏi hàng đợi ở FULL/SMIX hiện thông báo có nút «Hoàn tác» trong 10 giây; KARAOKE giữ thông báo cũ. Bài do điện thoại xoá không có nút trên máy. Test: scripts/undoremove-ui-test.js.
- T5.1: Giờ hết nhạc dưới tổng thời lượng (FULL/SMIX): còn lại của bài đang phát + hàng đợi; «sau» khi có bài chưa rõ thời lượng; lặp thì ẩn; «Hết bài: Dừng» thì chỉ tính bài đang phát. Hàm thuần renderer/endtime.js. Test: endtime-test.js, endtime-ui-test.js.
- T6.1: Hàm thuần main/loudness.js: mẫu âm thanh → hệ số 0,25–1 (chuẩn -16 dBFS RMS, khối 400 ms, bỏ đoạn lặng); chỉ hạ bài to. Test: scripts/loudness-test.js.
- T6.2: Đo độ to nền ở cửa sổ (bài trong máy đang phát và trong hàng đợi), nhớ theo đường dẫn + dung lượng + ngày sửa; bỏ qua file trên 120 MB; chỉ chạy khi bật «Cân độ to» (loudNorm, mặc định tắt) và không ở KARAOKE. Lõi đo chuyển sang renderer/loudness.js, main/loudness.js trỏ tới. Test: loudcache-test.js, loudscan-ui-test.js.
- T6.3: Áp hệ số cân độ to vào bộ phát (nhân vào âm lượng, không đổi đường ra loa); công tắc «Cân độ to (file trong máy)» trong Cài đặt FULL/SMIX, mặc định tắt. MC nói, fade giữ nguyên tỉ lệ; đo xong giữa bài thì đổi êm 1,5 giây; KARAOKE không cân. Test: scripts/loudnorm-player-ui-test.js.
- T6.4: Cân độ to áp cho hiệu ứng riêng: file hiệu ứng được đo nền, lúc phát nút bị hạ theo hệ số (âm lượng đã lưu không đổi). Test: scripts/loudsfx-test.js.
- T7.1: Bài trong máy có âm lượng riêng (vol, 0–99; 100 = mặc định) và ghi chú (note, ≤120 ký tự), đi theo hàng đợi, khôi phục khi mở lại, «Đã hát», bộ bài và file Dự án; âm lượng riêng nhân cùng hệ số cân độ to (áp cả ở KARAOKE, như đoạn cắt). Ghi chú không gửi sang điện thoại. Test: scripts/trackmeta-test.js.
- T7.2: Hộp «Cắt đoạn cần phát» thêm hai ô «Âm lượng bài (%)» và «Ghi chú»; ghi chú hiện ở dòng hàng đợi và dải dưới khung Program khi đang phát (FULL/SMIX); KARAOKE không đổi. Test: scripts/tracknote-ui-test.js.
- T8.1: ĐANG DIỄN mà gõ ký tự không phải phím lệnh (ngoài ô nhập) thì khoá M/O/W/L/Space 1,5 giây, báo một dòng; gõ tiếp thì tính lại. Phím 1–9, F, I, /, +, −, phím đã gán tuỳ chỉnh không bị coi là gõ chữ. Giới hạn: chữ đầu của từ nếu là M/O/W/L vẫn chạy. Logic renderer/typeguard.js. Test: typeguard-test.js, typeguard-ui-test.js.
- T9.1 (làm dở, chưa tick): đã viết HUONG_DAN và CHANGELOG; check đạt. check:ui mới chạy 104/296 lượt: 98 đạt, 6 đỏ (content-visible, content-live, content-sweep: môi trường này thiếu Electron; ui-parity, pgclear, mode-ui: đỏ cả trên bản zip nhận vào, trước T8.1, chưa tìm nguyên nhân). Còn 192 lượt chưa chạy.
- T9.1 (tiếp, chưa tick): check:ui đã chạy 204/296 lượt: 197 đạt, 7 đỏ (content-visible, content-live, content-sweep: thiếu Electron ở môi trường chạy; ui-parity, pgclear, mode-ui, led-size-ui: đỏ cả trên bản zip nhận vào, trước T8.1, chưa sửa). Còn 92 lượt chưa chạy.
- T9.1 (tiếp, chưa tick): check:ui đã chạy 247/296 lượt: 246 đạt, 1 quá giờ (content-sweep, cần chạy riêng `fx` và `tpl`), 49 lượt chưa chạy. Đã cài Electron nên content-visible, content-live, pgclear, ui-parity đạt. Sửa 2 test cũ theo kế hoạch T: mode-ui (thêm nút Dừng tiếng), led-size-ui (thêm 2 mục âm thanh trong Cài đặt). Không đổi mã app.
- T9.1 (tiếp, chưa tick): check:ui đã đạt 288 lượt, đỏ 0 (content-sweep fx và tpl chạy riêng, đều đạt); còn 9 phần của templates-builtin chưa chạy (TPL_SLICE=11/20…19/20). Không đổi mã app.
- T9.1: xong. npm run check đạt; check:ui đạt đủ 297 lượt (chạy theo đợt, trên Linux với Electron 33.2.1 và Chromium; templates-builtin 20 phần, fx-big-all 4 phần, content-sweep tách fx/tpl). Không còn bài đỏ. Chưa thử trên Windows (T9.2).

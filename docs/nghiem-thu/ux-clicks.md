# Nghiệm thu giao diện — số cú bấm (UX.13)

> Sinh tự động bởi `node scripts/ux-clicks-ui-test.js` (Chromium thật, FULL 1920×1080, cú bấm thật bằng Playwright). Cột «Trước» lấy từ vị trí cũ đã ghi ở UX.0 / bảng kiểm kê (`docs/ux-inventory.md`), **không phải số đo lại bản cũ**.

| Tác vụ | Cú bấm (sau) | Đường đi | Trước | Ghi chú |
|---|---|---|---|---|
| Blackout | 1 | BLACKOUT (hàng ĐANG DIỄN) | 1 (nút «TẮT MÀN HÌNH» ở khung phải) hoặc 2 (LED ▾ → Blackout) |  |
| Màn chờ | 1 | MÀN CHỜ (hàng ĐANG DIỄN) | 1 (khung phải) hoặc 2 (LED ▾ → Màn chờ) |  |
| Cut clip | 2 | mở Bàn LED → CUT CLIP (Bàn LED) | 2 (như cũ: Bàn LED cũng phải mở trước) | cần đã soi trước một clip (Preview); khi Bàn LED đã mở sẵn = 1 cú bấm |
| Fade | 2 | mở Bàn LED → FADE (Bàn LED) | 2 (như cũ: Bàn LED cũng phải mở trước) | cần đã soi trước một clip (Preview); khi Bàn LED đã mở sẵn = 1 cú bấm |
| Replay | 1 | REPLAY (hàng ĐANG DIỄN) | 2 (LED ▾ → Phát lại…) + bấm trong hộp |  |
| Cổ vũ | 1 | CỔ VŨ (hàng ĐANG DIỄN) | — |  |
| Mở Template cưới | 1 | MẪU CƯỚI (hàng ĐANG DIỄN) | 2 (⚙ Bàn LED → Thông tin lễ cưới / Soạn mẫu) |  |
| Chữ chào mừng | 1 | Chữ Chào Mừng (thanh trên) | 1 | mở hộp soạn chữ |
| Bài tiếp | 1 | Bài tiếp (thanh phát nhạc) | 1 |  |
| Bắt đầu Ghi | 3 | LED ▾ → Ghi hình… → Bắt đầu | 3 (như cũ) | chỉ thỉnh thoảng dùng (bạn chốt 05/12) nên ở Tầng 2; ghim ra ngoài được bằng UX.9; Ctrl+Shift+P gõ «ghi» cũng tới được |
| GO chạy hết Kịch Bản mẫu (4 lá, 1 ô trống) | 3 | #goBtn × 3 (không mở menu) | — | chọn Kịch Bản 1 lần rồi chỉ bấm GO |

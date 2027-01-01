# Kiểm kê hiệu ứng (SA.4)

Sinh bằng `node scripts/fx-inventory.js` (Chromium, bridge giả, chưa phải Electron thật).

| Loại | Trong mã | Thấy trên giao diện | Mở từ đâu |
|---|---|---|---|
| Visual LED | 5 | 5 | Nút LED FX → tab «Visual LED» |
| LED Effect | 204 | 204 | Nút LED FX → tab «LED Effect» |
| LED viền | 30 | 30 | Nút LED FX → tab «LED viền» |
| Hiệu ứng màn | 30 | 30 | Nút LED FX → tab «Hiệu ứng màn» |
| Template cưới | 163 | 163 | Nút Template |


## SA.4b

| Loại | Trong mã | Thấy trên giao diện | Mở từ đâu |
|---|---|---|---|
| Video FX (SMIX) | 23 | 23 | SMIX → Thư viện → Hiệu ứng (đếm theo danh mục, chưa đếm ô DOM) |
| Hiệu ứng cổ vũ | 76 | 76 | Nút HIỆU ỨNG (cổ vũ) |


## SA.4c

| Loại | Trong mã | Thấy trên giao diện | Mở từ đâu |
|---|---|---|---|
| Chuyển cảnh (T-bar) | 4 | 4 | Menu nút FADE |
| Chuyển cảnh Quick Play | 8 | 8 | Menu Quick Play |
| Video FX (SMIX, đếm ô thật) | 23 | 23 | SMIX → Browser → Effects |
| Generators SMIX | 209 | 209 | SMIX → Browser → Generators |
| Colors SMIX | 6 | 6 | SMIX → Browser → Colors |

Camera và Files phụ thuộc máy người dùng nên không đếm. Đếm bằng bridge giả, chưa phải Electron thật.

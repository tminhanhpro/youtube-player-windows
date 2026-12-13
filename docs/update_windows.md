# UPDATE.md — Nâng SLED Control Center lên 3 chế độ (KARAOKE · FULL · SMIX)

Tham khảo ý tưởng chức năng từ KLED LED Studio (các ảnh chụp, mới nhất gồm giao diện Đầy đủ, hộp Phát lại, Long View, Tự chạy). **Không sao chép giao diện hay hình/mẫu của họ**, chỉ lấy ý tưởng và tự làm theo phong cách app của bạn.

Đánh số tiếp từ GĐ10 trong `HUONG_DAN_WINDOWS.md`: **GĐ11 → GĐ19**. Làm theo cách GĐ9: mỗi bước nhỏ có test, một zip riêng (`youtube-player-windows-ledN-bước M.zip`), cuối giai đoạn cập nhật `HUONG_DAN_WINDOWS.md`.

> Giả định: "đa cánh LED" = một máy xuất ra nhiều vùng LED (giữa + cánh trái + cánh phải...). Nếu hiểu sai, chỉ GĐ17–18 bị ảnh hưởng.

---

## 0. NGUYÊN TẮC CHỐNG RỐI GIAO DIỆN (đọc trước khi code bất cứ gì)

| # | Quy tắc | Cách kiểm |
|---|---|---|
| R1 | **Chế độ mặc định = KARAOKE = giao diện hiện tại, không đổi một nút nào.** Người dùng cũ cập nhật xong thấy y như cũ. | Chụp ảnh dashboard trước/sau khi update (cùng cỡ cửa sổ), so bằng mắt |
| R2 | Dashboard chỉ được thêm **đúng 1 nút vĩnh viễn**: pill "Chế độ: KARAOKE ▾". Mọi thứ khác nằm trong popup, hộp thoại, ngăn kéo hoặc cửa sổ riêng. | Đếm `<button>` trong `#topbar` trước/sau: chỉ hơn 1 |
| R3 | Thứ nặng thì **mở cửa sổ riêng**, không nhét vào dashboard: KMIX, Map LED, trình soạn Template. | Dashboard không có thêm cột/hàng nào |
| R4 | Ở FULL, phần điều khiển LED là **một ngăn kéo "Bàn LED" mặc định ĐÓNG**. Thu gọn thì tối đa 1 hàng nút. | Mở app ở FULL: nhìn gần như KARAOKE |
| R5 | Mỗi nhóm chức năng chỉ có **một chỗ**: chuyển cảnh chỉ ở Bàn LED; âm lượng vẫn ở thanh hiện có (Master chỉ là popup mở rộng của nó). | Không có hai nút cùng làm một việc |
| R6 | Ẩn/hiện bằng **class trên `<body>`** (`m-karaoke`, `m-full`, `m-kmix`) + CSS, không xoá node, không viết `if (mode)` rải rác. | `grep "uiMode" renderer/dashboard.js` chỉ ra vài chỗ |
| R7 | Mọi nút/popup mới theo mẫu sẵn có: class `nav` (để mũi tên di chuyển được), `Escape` đóng, có `title` tiếng Việt, đóng khi bấm ra ngoài (mẫu `catMenu`/`fxPop`). | Dùng thử chỉ bằng bàn phím |
| R8 | Tuỳ chọn nâng cao (blend mode, alpha, bus A/B, độ phân giải...) giấu sau nút ⚙ của từng khối, không bày sẵn. | Mặc định chỉ thấy nút dùng hằng ngày |
| R9 | Cài đặt chỉ thêm **một nhóm "Chế độ & LED"**, bên trong là các mục con **gập sẵn** (`<details>`): Màn LED · Chuyển cảnh · Âm thanh LED · Stinger · Ghi hình · Sao lưu. Cả nhóm bị **ẩn ở KARAOKE**. (Trang Cài đặt của KLED là một trang cuộn dài 12 nhóm: đó là điều cần tránh.) | Mở Cài đặt ở KARAOKE: không thấy gì mới |
| R10 | Cuối mỗi GĐ có mục **"Nghiệm thu giao diện"**: chụp lại KARAOKE, so với bản gốc. | Làm trước khi đóng zip |
| R11 | **Đổi chế độ không đụng vào nhạc đang phát.** Chuyển KARAOKE ↔ FULL ↔ KMIX chỉ đổi giao diện: bài đang hát vẫn chạy, hàng đợi, "Đã hát", vị trí phát, âm lượng, chế độ màn hình (LIVE/STANDBY/BLACK) giữ nguyên. Khung phát, `<video>` và danh sách không bị xoá rồi dựng lại (đã có R6). | Test GĐ11.7: hát bài, đổi chế độ qua lại 3 vòng, so sánh `snapshot` và đúng một nút `<video>` cũ |

> **Ghi chú từ ảnh "Chỉ Karaoke" của KLED:** họ đổi hẳn bố cục (tìm kiếm | playlist ở giữa | khung Program + "Đã phát" | Master dọc luôn hiện). Mình **không** bắt chước: theo R1, chế độ KARAOKE của bạn giữ nguyên bố cục hiện tại. Master dọc luôn hiện cũng chỉ làm dạng popup (GĐ15) để khỏi chiếm chỗ. Ảnh menu "Thêm" ở Chỉ Karaoke còn cho thấy KLED **ẩn bớt mục theo chế độ** (không có Dự án, Thêm nguồn; thanh trên cũng bớt Tự chạy, Replay, Ghi, Phát trực tiếp), đúng cách R6 mô tả: ẩn bằng class theo chế độ.

### Bảng "chế độ nào thấy gì" (cố định, không thêm bớt tuỳ hứng)

| Thành phần | KARAOKE | FULL | KMIX |
|---|---|---|---|
| Dashboard hiện tại (tìm, hàng đợi, khung phát, cột trái) | ✅ nguyên bản | ✅ nguyên bản | ✅ (để hát/điều khiển nhạc) |
| Nút "Chế độ" | ✅ | ✅ | ✅ |
| Ngăn "Bàn LED" (Preview · chuyển cảnh · lưới clip) | ❌ | ✅ (đóng sẵn) | ❌ |
| Nút "Mở KMIX" (cửa sổ riêng) | ❌ | ❌ | ✅ |
| Nút Template, Map LED, LED FX | ❌ | trong Bàn LED, dạng menu | trong cửa sổ KMIX |
| Chip lọc Karaoke (Tone nam/nữ...) | ✅ | ✅ | ✅ |
| Danh sách **ĐÃ HÁT** (dưới hàng đợi, ẩn khi trống) | ✅ | ✅ | ✅ |
| **Long View** (đếm ngược bài đang phát; phím `L`, bấm vào thời gian) | ✅ | ✅ | ✅ |
| Hộp **Phát lại** (Replay), hộp **Tự chạy** (trong menu Bàn LED) | ❌ | ✅ | ✅ |
| Đổi chế độ khi đang hát | nhạc, hàng đợi, vị trí phát **giữ nguyên** (R11) | ← | ← |

---

## 1. BẢN ĐỒ CODE HIỆN TẠI (nơi sẽ gắn tính năng mới)

| Việc | File hiện có | Ghi chú kỹ thuật |
|---|---|---|
| Lưu dữ liệu | `main/store.js` (`Store`, `Settings`) | `settings.json`, ghi nguyên file (tmp + rename). **Không nhét ảnh base64 vào đây**. Key mới đặt tiền tố riêng (`mixer*`, `clips`, `tpl*`, `led*`). |
| Logic thuần (test được bằng node) | `main/decks.js`, `deckrun.js`, `banner.js` | Mẫu để viết module mới: không phụ thuộc Electron, có hàm kiểm tra dữ liệu. |
| Lệnh từ giao diện lên main | `main/main.js` → object `methods` + `ipcMain.handle('ctl')`; giao diện gọi `bridge.call('tên', [args])` | Thêm hàm vào `methods`, không cần sửa `preload.js`. |
| Sự kiện từ main xuống cửa sổ | `broadcast(channel, data)` và `bridge.on(channel, cb)` | `preload.js` đã chung cho mọi kênh, **không cần sửa**. |
| Cửa sổ vừa mở phải biết trạng thái | khối `ipcMain.on('player-ready')` | Đã gửi lại `screen` và `banner`. Mixer/template cũng gửi theo cách này. |
| Cửa sổ TV | `main/tv.js` (`TvManager`: 1 cửa sổ), `renderer/tv.html`, `tv.js` | Chỉ cửa sổ "chủ" (`masterId()`) được báo `player-event`. Tận dụng để chỉ một cửa sổ có tiếng. |
| Trình phát | `renderer/player.js` (`createPlayer`, lệnh `load/pause/resume/seek/volume/gain/sync/bg/screen/stop`) | Giữ nguyên. Mixer là thành phần **song song**, không sửa player. |
| Chế độ màn hình | `main.js`: `screenMode` (`LIVE/STANDBY/BLACK`), `setScreen`, `screenCmd()` | Mở rộng thêm `TEST` ở GĐ17. |
| API cho điện thoại | `main/server.js` (`api()`, tách `parts[0..2]`), `decksApi` truyền vào constructor, `web/app.js` | Thêm `mixerApi` cùng kiểu. Giữ chống bấm dồn như bộ bài. |
| CSS dashboard | **`renderer/dashboard.src.css` (px, khung 1920) → chạy `python3 scripts/px2rem.py` → `dashboard.css`** | ⚠️ Chỉ sửa `.src.css` rồi chạy script, đừng sửa `dashboard.css` tay. |
| Phím tắt dashboard | `dashboard.js` dòng ~702–768 | Đã dùng: `M O W F I / Space + - = Enter Delete Ctrl+←/→`, `1–9` (hiệu ứng riêng), `F11`. |
| Test | `npm run check` (node), `npm run check:ui` (Playwright, giả `window.ytp` như `tv-test.js`) | Mỗi module mới thêm 1 test vào chuỗi `check`. |

### Quyết định kiến trúc (cố định)

1. **Một nguồn sự thật ở `main`**: `main/mixer.js` giữ trạng thái; cửa sổ chỉ vẽ lại theo lệnh `mixer` được `broadcast`. Giống cách `controller` phát lệnh `player`.
2. **Lớp hình = DOM/CSS**: mỗi lớp là một `<div>` chứa `<video>`/canvas, trộn bằng `opacity` và `mix-blend-mode` (GPU làm). Không dùng canvas tổng hợp. WebGL chỉ để dành cho CubeZoom, nếu có.
3. **Karaoke là "Lớp K"**: `createPlayer` hiện tại giữ nguyên trong `#vbox`. Lớp clip/template/FX nằm trong `#mixbox` đặt phía trên. "Chuyển cảnh" = hiện/ẩn `#mixbox` bằng hiệu ứng. Controller/hàng đợi không bị đụng nên test cũ vẫn xanh.
4. **Một cửa sổ có tiếng** (chủ). Clip mặc định tắt tiếng; bật tiếng từng clip bằng nút Audio, và âm lượng clip đi theo `volume`/`gain` hiện có (MC hạ nhạc vẫn hạ clip).
5. **Phím tắt lưới clip = `Alt+1…9, Alt+0, Alt+Q, Alt+W`** (12 ô). *Đính chính so với bản trước:* `QWER/ASDF…` đụng `W` (chữ chào mừng), `F` (phóng to), nên bỏ. Bộ lắng nghe đặt ở pha capture và `stopPropagation()` để không lọt vào xử lý `+/-/=`.
6. **Canvas + vùng** thay cho "nhiều cửa sổ" ở bước đầu: một cửa sổ output đúng kích thước LED, các "cánh" là **vùng hình chữ nhật trong canvas** (GĐ17A). Nhiều cửa sổ/nhiều màn là bước sau (17B), vì phần lớn bộ xử lý LED nhận một cổng HDMI.

---

## GĐ11 — KHUNG 3 CHẾ ĐỘ

**Mục tiêu:** chọn được chế độ, lưu lại, giao diện đổi đúng bảng ở mục 0. Chưa có tính năng LED nào.

**Kỹ thuật bên trong**
- `Settings.uiMode` (`'KARAOKE'|'FULL'|'KMIX'`, mặc định `'KARAOKE'`, ép giá trị lạ về `KARAOKE`) trong `store.js`.
- `methods.getMode / setMode` trong `main.js`; `setMode` gọi `broadcast('mode', m)` và ghi `store`.
- `dashboard.html`: thêm 1 nút `#modeBtn` + `#modeMenu` theo mẫu `#catBtn/#catMenu` (có `aria-expanded`, `hidden`).
- `dashboard.js`: `applyMode(m)` chỉ làm 1 việc: `document.body.classList` đổi `m-karaoke|m-full|m-kmix`.
- CSS (trong `dashboard.src.css`): `.led-only{display:none}` và `body.m-full .led-only{display:revert}`, tương tự cho kmix.
- `server.js`: `GET /api/mode`, `POST /api/mode` (kiểm tra `origin` như các route ghi khác).
- `web/app.js`: đọc mode, ẩn/hiện nút LED theo `data-mode` (ở GĐ này chưa có nút nên chỉ cần khung).

**Các bước nhỏ**
- [ ] 11.1 `uiMode` trong `Settings` + test (giá trị lạ → KARAOKE).
- [ ] 11.2 `methods.getMode/setMode` + `broadcast('mode')`.
- [ ] 11.3 Nút "Chế độ" + menu 3 mục, mỗi mục một dòng mô tả (KARAOKE: "Chỉ tìm và chọn bài để hát"; FULL: "Karaoke + hình LED"; KMIX: "Nhiều lớp, nhiều vùng LED").
- [ ] 11.4 `applyMode` + class body + CSS `.led-only`.
- [ ] 11.5 Phím `Escape`, mũi tên, nhớ chế độ khi mở lại app.
- [ ] 11.6 `/api/mode` + remote điện thoại.
- [ ] 11.7 Test `scripts/mode-test.js` (thêm vào `check`), test UI nhỏ (menu mở/đóng, class body đổi).
- [ ] 11.7a **Giữ nhạc và hàng đợi khi đổi chế độ (R11)** — hay gặp nhất là KARAOKE → FULL (xem ảnh Đầy đủ: bài đang phát ở Program, "Playlist 3" bên dưới vẫn còn nguyên):
  - `setMode` chỉ ghi `uiMode` + `broadcast('mode')`. **Cấm** gọi `controller`, `setScreen`, `player` hay `mixer` trong hàm này.
  - `applyMode` chỉ đổi class trên `<body>`; không `innerHTML=''`, không gỡ/gắn lại `#vbox`, `#qlist`, `#plist`. Test UI giữ tham chiếu tới `<video>` và `#qlist` trước khi đổi, sau khi đổi phải **cùng node**, `currentTime` vẫn tăng, không phát sinh lệnh `load`/`seek`.
  - Ngăn "Bàn LED" nhớ trạng thái mở/đóng (`Settings.ledDrawerOpen`) qua các lần đổi chế độ.
  - Về KARAOKE khi LED đang chiếu clip (`onAir:'CLIP'`, từ GĐ13): tự `toK` kiểu Cut để ca sĩ thấy lời bài hát, hiện `toast` "Đã về Karaoke". Nhạc **không** bị ngắt. (Nếu bạn muốn giữ nguyên clip thì đổi thành tuỳ chọn trong ⚙ — báo mình.)
  - Rời KMIX: chỉ đóng cửa sổ KMIX, trạng thái lớp/cột nằm ở `main` nên mở lại vẫn còn.
  - Ca test: (a) đang `PLAYING` + 3 bài chờ, đổi qua lại 3 vòng → `current.itemId`, `queue[].itemId`, `playedVer` không đổi, vị trí phát tăng liên tục; (b) tạm dừng ở 1:10 → đổi chế độ → vẫn tạm dừng ở 1:10; (c) tắt/mở lại app → mở đúng chế độ đã lưu, hàng đợi khôi phục theo `restoreQueue` như cũ.
- [ ] 11.8 Cập nhật `HUONG_DAN_WINDOWS.md` (mục "Chế độ").

**Nghiệm thu giao diện:** ở KARAOKE, ảnh dashboard giống bản cũ trừ pill "Chế độ".

---

## GĐ11A — DANH SÁCH "ĐÃ HÁT" (bài đã phát không bị mất)

**Hiện trạng trong code:** `Controller.startNext()` và `playNow()` chỉ gán `current.status = 'DONE'` rồi bỏ bài đó; `persist()` chỉ lưu `current` + `queue`. Nghĩa là **bài hát xong là biến mất**, không còn ở đâu để phát lại.

**Yêu cầu của bạn, mình hiểu thế này:** (1) bài đã phát **không bị xoá**; (2) chuyển xuống **danh sách bên dưới** ("ĐÃ HÁT", giống ảnh KLED có nút ▶ và ✕ trên mỗi bài). Mình làm cả hai kiểu hiển thị, chọn được trong Cài đặt, vì chúng dùng chung một dữ liệu:
- `playedView = 'below'` (**mặc định**): danh sách riêng nằm dưới hàng đợi.
- `playedView = 'inline'`: bài đã hát nằm **mờ, có dấu ✓ ở đầu** danh sách chờ (không bị xoá khỏi đó).
Nếu bạn chỉ cần một kiểu, bỏ kiểu còn lại ở bước 11A.9.

**Quy tắc ghi nhận (kiểm bằng test)**
- Chỉ ghi bài **thật sự đã phát**: lúc bị chuyển đi mà `status === 'PLAYING'` (bài lỗi `UNAVAILABLE`, bài chưa kịp bắt đầu thì **không ghi**). Bài do "tự gợi ý" (`source === 'SEED'`) cũng không ghi.
- Bài tạm dừng rồi bỏ qua vẫn tính là đã phát (cần test, vì `status` chỉ đổi ở sự kiện `started`).
- Chế độ lặp 1 bài (`repeat`) **không ghi nhiều lần**; chỉ ghi khi rời bài.
- Trùng `videoId` thì **đưa lên đầu** và tăng `plays`, không nhân bản dòng.
- Tối đa **100** bài, bài cũ nhất rớt ra. Lưu qua lần mở app sau (`store 'played'`), tôn trọng cài đặt `restoreQueue` hiện có.

**Kỹ thuật bên trong**
- `controller.js`: thêm `this.played = []` (mới nhất đứng đầu) và `this.playedVer = 0`. Viết một hàm `finish(item)` thay cho dòng `this.current.status = 'DONE'` ở `startNext()` **và** `playNow()`:
  ```js
  finish(item) {
    const was = item.status === 'PLAYING';
    item.status = 'DONE';
    if (was && item.source === 'USER') this.markPlayed(item);   // chỉ ghi khi đã thật sự phát
  }
  ```
- Dòng dữ liệu: `{ videoId, title, channel, durationSec, addedBy, localPath, playedAt, plays }`. **Khoá là `videoId`** (không dùng `itemId`, vì phát lại sẽ cấp `itemId` mới). File trong máy dùng `localfiles.idFor(path)` như hiện nay.
- Phương thức mới: `playedList()`, `playedRemove(videoId)`, `playedClear()`, `playedPlay(videoId)` (dùng lại `playYoutubeNow` / `playLocalNow` đã có; file không còn thì báo, không đánh lừa), `playedRequeue(videoId)` (thêm cuối hàng đợi bằng `add(..., force=false)`, bắt `DUPLICATE_PENDING` và `QUEUE_FULL` để báo bằng `toast`).
- `snapshot()` thêm `playedVer` và `playedCount` **theo mẫu `favVer`/`dlVer`**: giao diện thấy số đổi mới gọi lấy danh sách. Không nhét cả danh sách vào `snapshot` (nó được gửi mỗi giây).
- `main.js`: thêm vào `methods` (`playedList/playedRemove/playedClear/playedPlay/playedRequeue`) và `ctl.on('played', …) → broadcast('played', list)`. `preload.js` không phải sửa.
- `server.js` (cho điện thoại, cùng kiểm tra `origin` như các route ghi khác): `GET /api/played`, `POST /api/played/:videoId/play`, `POST /api/played/:videoId/queue`, `DELETE /api/played/:videoId`, `DELETE /api/played`.
- `dashboard.html`: trong `.card.queue`, giữa `#qlist` và `.qf` thêm
  `<div id="playedHead">ĐÃ HÁT <span id="pcount" class="pill">0</span><button id="pClear" class="link nav">Xoá hết</button></div><div id="plist" class="scroll"></div>`.
  **Ẩn hẳn khi trống** (`hidden`), nên dashboard KARAOKE vẫn y như cũ cho đến khi có bài đầu tiên được hát xong (R1).
- `dashboard.js`: hàm `renderPlayed()` làm theo mẫu `renderQueue()` (chỉ vẽ lại khi chữ ký `sig` đổi, giữ focus). Mỗi hàng: thumbnail hoặc ♪, tên, thời lượng, nhãn "⬇ Đã tải sẵn" (dùng `dlSet`), nút **▶ phát ngay**, nút **＋ đưa vào hàng đợi**, nút **✕ xoá**. Dùng `class="nav"`, phím `Delete` = xoá (mẫu `r._remove`), **"Xoá hết" phải bấm 2 lần**. Bấm vào hàng = phát ngay.
- Kiểu `inline`: `renderQueue()` vẽ thêm tối đa 20 bài đã hát gần nhất **phía trên**, class `q done` (mờ, có ✓); các nút Dời lên/xuống tắt, chỉ còn ▶ và ✕.
- CSS thêm vào `dashboard.src.css` (`.ph`, `.q.done{opacity:.55}`) **rồi chạy `python3 scripts/px2rem.py`**.
- `web/app.js`: mục "Đã hát" (gập sẵn) trong tab hàng đợi trên điện thoại, có ▶ phát lại và ＋ thêm vào hàng đợi.
- Cài đặt: `Settings.playedView` (`'below'|'inline'`, giá trị lạ ép về `'below'`), thêm vào nhóm Hàng đợi đã có trong hộp Cài đặt (không thêm nhóm mới, R9).

**Các bước nhỏ**
- [ ] 11A.1 `finish(item)` + `markPlayed` + `played`/`playedVer` trong `controller.js`; thay hai chỗ gán `DONE`.
- [ ] 11A.2 Lưu/khôi phục `played` (có `restoreQueue`), giới hạn 100, trùng thì lên đầu.
- [ ] 11A.3 `playedList/Remove/Clear/Play/Requeue` + `snapshot.playedVer/playedCount`.
- [ ] 11A.4 `scripts/played-test.js` (xem bên dưới) thêm vào `npm run check`.
- [ ] 11A.5 `methods` + `broadcast('played')` trong `main.js`.
- [ ] 11A.6 Khung "ĐÃ HÁT" trong dashboard (ẩn khi trống) + `renderPlayed()` + CSS (`.src.css` rồi `px2rem.py`).
- [ ] 11A.7 Nút ▶ / ＋ / ✕, `Delete`, "Xoá hết" bấm 2 lần, nhãn "Đã tải sẵn".
- [ ] 11A.8 Routes `/api/played*` + mục "Đã hát" trên điện thoại.
- [ ] 11A.9 `Settings.playedView` + kiểu `inline` (hoặc bỏ nếu bạn chỉ cần một kiểu).
- [ ] 11A.10 Test UI `scripts/played-ui-test.js` (thêm vào `check:ui`) + `HUONG_DAN_WINDOWS.md` (mục "Danh sách Đã hát").

**Ca test bắt buộc (`played-test.js`, dùng trình phát giả như `check.js`)**
1. Bài phát xong (`started` → `ended`) → vào `played`, đứng đầu.
2. Bài lỗi (`failCurrent`) và bài bị bỏ qua khi chưa `started` → **không** vào `played`.
3. Bài `source:'SEED'` → không vào.
4. Bật `repeat`, lặp 3 vòng → **không** có 3 dòng.
5. Phát cùng bài 2 lần → 1 dòng, `plays = 2`, lên đầu.
6. Vượt 100 bài → bài cũ nhất rớt, thứ tự đúng.
7. Tắt/mở lại (tạo `Controller` mới cùng `store`) → danh sách còn; tắt `restoreQueue` thì không khôi phục.
8. `playedPlay` với file trong máy đã bị xoá → báo lỗi, `current` không đổi.
9. `playedRequeue` khi bài đã có trong hàng đợi → báo trùng, không thêm.
10. Tạm dừng rồi `skip()` → vẫn được ghi.

**Nghiệm thu giao diện:** mở app, chưa hát bài nào: dashboard KARAOKE **giống hệt bản cũ**. Hát xong 1 bài: xuất hiện khung "ĐÃ HÁT 1" dưới hàng đợi, hàng đợi vẫn cuộn bình thường.

---

## GĐ12 — KARAOKE THÔNG MINH (làm sớm, có ích cho cả 3 chế độ)

**Mục tiêu:** chip lọc kiểu "Tone nam / Tone nữ / Song ca / Beat chuẩn / Nhạc sống / Remix" + thể loại nhanh. **Không thêm khu vực mới**: chip nằm ngay dưới ô tìm kiếm, gộp vào dòng sẵn có của nút Karaoke; mặc định thu gọn thành 1 hàng cuộn ngang.

**Kỹ thuật bên trong**
- `Controller.searchFilters` (mảng id chip, tối đa 3 chip cùng lúc). `searchSvc.search(query, page, karaoke, filters)`.
- Bảng chip cố định trong `search.js`:
  `tone_nam → "tone nam"`, `tone_nu → "tone nữ"`, `song_ca → "song ca"`, `beat → "beat chuẩn"`, `live → "nhạc sống"`, `remix → "remix"`.
  Truy vấn gửi đi = `query + ' ' + từ khoá các chip` (+ `' karaoke'` nếu đang bật Karaoke, giữ nguyên quy tắc hiện tại ở `search.js` dòng ~140).
- **Khoá cache/phân trang phải gồm cả filters** (nếu không, "tìm thêm khi cuộn" sẽ lẫn kết quả). Kiểm lại `infinite-search-test.js`.
- Sắp xếp: khi Karaoke bật, đẩy kết quả có "karaoke/lyrics/beat" trong tiêu đề lên trước (chỉ đổi thứ tự, không bỏ kết quả).
- Thể loại nhanh (Bolero, Nhạc Trịnh, Nhạc trẻ, Cưới hỏi, Thiếu nhi, Nhạc xuân, Quê hương, Cách mạng): **thêm vào `DEFAULT_CATS` trong `data.js`**, tức là nằm trong menu "Danh Mục" đã có, không tạo khu mới. Người dùng cũ đã có `cats2` trong settings thì **không ghi đè**; thêm nút "Thêm thể loại gợi ý" trong menu Danh Mục.

**Các bước nhỏ**
- [ ] 12.1 Hàm ghép truy vấn `buildQuery(q, karaoke, filters)` + test (đủ tổ hợp).
- [ ] 12.2 `ctl.setSearchFilters(ids)` + đưa vào `snapshot()`/`searchJson()`.
- [ ] 12.3 Khoá cache gồm filters; chạy lại `search-test`, `infinite-search-test`.
- [ ] 12.4 Dải chip trong dashboard (`nav`, bật/tắt, đổi màu khi bật, nút "Bỏ lọc").
- [ ] 12.5 Sắp xếp ưu tiên bản có lời.
- [ ] 12.6 Thể loại gợi ý trong menu Danh Mục.
- [ ] 12.7 Chip trên remote điện thoại (cùng danh sách).
- [ ] 12.8 Test + `HUONG_DAN`.

### Bổ sung từ ảnh mới: 8 nút gợi ý nhanh (Hot · TikTok · AI · DJ · Bolero · Chill · Instrumental · LED FX)

KLED để 8 nút này thẳng trên thanh trên; mỗi nút là một lần tìm sẵn. Ảnh cho thấy: **Hot** → câu tìm "karaoke nhạc trẻ hot nhất" (tooltip "top chart"); **AI** → "karaoke nhạc AI cover"; **LED FX** → "visual led background màn hình led" (không có chữ "karaoke"). Dòng trạng thái luôn ghi **câu tìm thật**: "Found 19 karaoke results for: …".

**Của mình làm khác để không rối (R2):** không thêm 8 nút lên thanh trên. App đã có menu **Danh Mục** (`DEFAULT_CATS` trong `data.js`), chính là "nút tìm sẵn", nên 8 gợi ý này chỉ là 8 mục mới trong đó.
- Thêm trường tuỳ chọn `kar` cho thể loại: `'on'` (ép bật Karaoke), `'off'` (tắt, dùng cho "Nền LED"), bỏ trống = giữ nguyên trạng thái hiện tại. ⚠️ `Cats.load` hiện chỉ giữ `name`, `q`, `custom`, nên phải sửa để **không làm rơi trường `kar`**, và `Cats.toJson` cũng phải trả ra.
- Câu tìm tự đặt (không chép của KLED), ví dụ: Hot = "nhạc trẻ hot nhất", TikTok = "nhạc tiktok hot", AI = "nhạc AI cover", DJ = "nhạc DJ remix", Bolero, Chill = "nhạc chill", Instrumental = "nhạc không lời", **Nền LED** = "visual led background màn hình led" (`kar:'off'`).
- Dòng trạng thái `#status` ghi **câu tìm thật** (đã gồm từ khoá chip và chữ karaoke), để người dùng hiểu vì sao ra kết quả đó.
- Kết quả của "Nền LED" có thêm mục "Tải về làm clip LED" (xem 14.10).

- [ ] 12.9 Thêm trường `kar` vào `Cats` (load/save/toJson) + test không làm mất dữ liệu cũ (`cats2` đã lưu vẫn đọc được).
- [ ] 12.10 Thêm 8 thể loại gợi ý vào nút "Thêm thể loại gợi ý" (không ghi đè danh mục của người dùng).
- [ ] 12.11 Dòng "Đang tìm: <câu tìm thật>" trong `#status`.

**Nghiệm thu giao diện:** dải chip chỉ cao 1 hàng, không đẩy lưới kết quả xuống quá một hàng.

---

## GĐ13 — BÀN LED: PREVIEW + CHUYỂN CẢNH (chế độ FULL)

**Mục tiêu:** soi trước một clip rồi đưa lên LED bằng Cut / Fade / FTB. Karaoke đang hát vẫn chạy bình thường bên dưới.

**Giao diện (chống rối)**
- Ngăn kéo "Bàn LED" ở đáy dashboard, **đóng sẵn**. Thu gọn: 1 hàng gồm `[Preview nhỏ] [CUT] [FADE ▾] [FTB] [Karaoke ↔ LED]`. Mở rộng mới hiện lưới clip (GĐ14).
- Khung **Program** chính là khung phát nhỏ hiện có (đã mirror cái TV đang hiện). **Không dựng thêm khung Program thứ hai.**
- Menu "Fade ▾": thời lượng (0,3/0,5/1/2/3 giây), kiểu (Fade, Merge, Wipe). Giấu sau ▾ theo R8.

**Kỹ thuật bên trong**
- `main/mixer.js` (không Electron). Trạng thái:
  ```js
  { v:1,
    onAir: 'K' | 'CLIP',          // đang hiện Lớp K hay lớp clip
    program: { clipId:null, startedAt:0 },
    preview: { clipId:null },
    trans: { type:'fade', ms:800 } }
  ```
  Lệnh phát đi (kênh `mixer`): `{type:'preview', clip}`, `{type:'take', clip, trans}`, `{type:'cut', clip}`, `{type:'toK', trans}`, `{type:'ftb', on, ms}`, `{type:'sync', state}`.
- Cửa sổ sau `player-ready` nhận `{type:'sync', state}` (cùng mẫu với `banner`).
- `renderer/mixer.js` mới: `createMixer(box, {muted})` trả `{apply(cmd)}`. Mỗi clip một `<video>` (hoặc `<img>`), `preload="auto"`, `loop` theo cờ clip. Đường dẫn file đi qua cơ chế phát file trong máy của GĐ7 (`proxy.local`/`localfiles`), **không dùng `file://`**.
- `tv.html`: thêm `<div id="mixbox">` (z-index 3, dưới `#fx` z 5) và `<div id="ftb">` (đen, z 4). `tv.js` tạo `createMixer($('mixbox'))`.
- Chuyển cảnh dùng Web Animations API (`el.animate`):
  - **Cut:** đổi `opacity` ngay.
  - **Fade:** `opacity 0→1` trong `ms`.
  - **Wipe:** animate `clip-path: inset(0 100% 0 0)` → `inset(0)`.
  - **FTB:** animate `#ftb` opacity, tiếng giảm cùng lúc bằng `applyGain` có sẵn.
- **Thanh T-bar kéo tay:** `input[type=range]` đặt `opacity` trực tiếp theo giá trị, gửi lệnh `{type:'tbar', p}` tối đa 30 lần/giây.
- Preview ở dashboard: một `createMixer(previewBox, {muted:true})` riêng. Preview chạy độc lập, **không đồng bộ khung hình** với Program (chỉ để xem hình trước).
- Khi bài karaoke mới bắt đầu: tuỳ chọn "Tự về Karaoke khi có bài mới" (mặc định BẬT, nằm trong ⚙) gọi `toK`. Hợp lý vì ca sĩ cần thấy lời bài hát.

**Các bước nhỏ**
- [ ] 13.1 `main/mixer.js` + `scripts/mixer-test.js` (trạng thái, `take/cut/toK`, chuỗi lệnh).
- [ ] 13.2 `methods.mixerPreview/mixerTake/mixerCut/mixerToK/mixerFtb` + `broadcast('mixer')`.
- [ ] 13.3 `renderer/mixer.js` (tạo/huỷ `<video>`, preload, dọn `src` để không rò bộ nhớ như `clearMedia`).
- [ ] 13.4 `tv.html/tv.js`: `#mixbox`, `#ftb`, nhận `mixer` + `sync` khi sẵn sàng.
- [ ] 13.5 Cut + Fade + FTB. Tiếng clip theo `gain` hiện có.
- [ ] 13.6 Ngăn kéo "Bàn LED" (đóng sẵn) + Preview nhỏ.
- [ ] 13.7 Merge, Wipe, T-bar.
- [ ] 13.8 Tuỳ chọn "Tự về Karaoke".
- [ ] 13.9 Test UI: dùng `window.ytp` giả như `tv-test.js` (cut → `#mixbox` hiện; ftb → `#ftb` tối).
- [ ] 13.10 `HUONG_DAN`.

### Bổ sung từ ảnh Cài đặt: Quick Play, thời gian FTB và Stinger

KLED có các tuỳ chọn: "Quick Play dùng hiệu ứng: theo ô đang gán cho T-Bar", "Thời gian Quick Play: 1 giây", "Thời gian FTB: 1 giây", và 2 ô **Stinger** (video WebM có nền trong suốt chạy che màn LED, đến điểm cắt thì đổi hình bên dưới; mỗi ô có ô nhập "Cắt ... ms").

- Mục **Cài đặt → Chế độ & LED → Chuyển cảnh** (gập sẵn): `quickPlayFx` (`'tbar'|'cut'|'fade'|'merge'|'wipe'|'stinger1'|'stinger2'`), `quickPlaySec` (0,2–5, mặc định 1), `ftbSec` (0,2–10, mặc định 1). Kiểm tra giá trị trong `Settings` như `duckLevel` (ép về khoảng cho phép).
- **Stinger:** `Settings.stingers = [{file, cutMs}, {file, cutMs}]`. `tv.html` thêm `<video id="stinger">` đặt **trên `#mixbox` và `#ftb`, dưới `#fx`** (z-index giữa 4 và 5), `preload="auto"` để không trễ khung hình đầu.
- Chuỗi chạy nằm **trong cửa sổ hiển thị**, không điều phối từ main, để cắt chính xác: lệnh `{type:'take', clip, trans:{type:'stinger', slot, cutMs}}` → renderer phát stinger → dùng `video.requestVideoFrameCallback` kiểm `currentTime ≥ cutMs/1000` thì đổi `#mixbox` sang clip mới → hết video thì ẩn stinger. Nhiều cửa sổ (17B) chạy cùng lệnh nên cũng đồng thời.
- Chromium phát WebM VP8/VP9 **có kênh alpha**; MP4/H.264 thì không có alpha (nền sẽ đen kín). Khi chọn file không phải `.webm`, hiện cảnh báo "file này có thể không trong suốt".
- Stinger không chạy ở khung Preview (chỉ Program).

- [ ] 13.11 `quickPlayFx/quickPlaySec/ftbSec` trong `Settings` + `scripts/settings-led-test.js` (ép khoảng giá trị).
- [ ] 13.12 Nút **Quick Play** ở Bàn LED: đưa Preview lên Program bằng hiệu ứng/thời gian đã chọn.
- [ ] 13.13 FTB dùng `ftbSec`.
- [ ] 13.14 `#stinger` + chuỗi "phát → cắt ở `cutMs` → ẩn" + cảnh báo file không phải WebM.
- [ ] 13.15 Test UI: `take` kiểu stinger đổi nội dung đúng lúc `cutMs` (dùng video giả ngắn).

### Bổ sung từ ảnh Đầy đủ: cột chuyển cảnh và 4 ô T-Bar

Ảnh cho thấy cột giữa Preview và Program gồm: Fullscreen · Quick Play · Cut · Fade▾ · Merge▾ · Wipe←▾ · CubeZoom▾ · FTB, rồi một hàng **4 nút nhỏ 1–2–3–4** và cần T-Bar dọc bên dưới. Dòng "Theo ô T-Bar" (trong hộp Tự chạy và trong Quick Play) cho thấy 4 nút này là **4 ô T-Bar**: mỗi ô nhớ một kiểu chuyển cảnh (kiểu + thời gian + hướng), nút số đang sáng quyết định cần T-Bar kéo ra hiệu ứng nào. *(Suy từ ảnh, chưa thấy hộp thoại giải thích; nếu sai chỉ ảnh hưởng 13.16.)*
- Của mình: giữ đúng ý "4 ô T-Bar", nhưng gọn hơn (R2/R8): trong ngăn Bàn LED chỉ hiện **một ô chọn** "T-Bar: Fade ▾"; 4 ô cấu hình nằm sau ⚙. `Settings.tbarSlots = [{fx, ms, dir}×4]`, `tbarActive` (0–3); `quickPlayFx:'tbar'` ở trên chính là "theo ô đang gán cho T-Bar". Giá trị lạ ép về `fade`.
- Hướng Wipe (←, →, ↑, ↓) là một thuộc tính của ô (`dir`), chuyển bằng `clip-path` như đã mô tả.
- **CubeZoom** (khối lập phương xoay + zoom): cần WebGL/CSS 3D, làm **sau cùng** của GĐ13, không bắt buộc. Nếu bỏ thì ô T-Bar chỉ có Cut/Fade/Merge/Wipe/Stinger.
- [ ] 13.16 `tbarSlots/tbarActive` trong `Settings` + test ép giá trị; ô chọn T-Bar trong Bàn LED; `quickPlayFx:'tbar'` đọc ô đang chọn.
- [ ] 13.17 *(tuỳ chọn)* CubeZoom.

**Nghiệm thu giao diện:** ngăn Bàn LED đóng thì dashboard ở FULL chỉ hơn KARAOKE một thanh mỏng.

---

## GĐ14 — LƯỚI CLIP 12 Ô + TAB

**Mục tiêu:** bảng 12 clip (3 tab mặc định) để bấm là lên LED, dùng được cả trên điện thoại và trong Kịch bản.

**Dữ liệu** (`main/clips.js`, kiểm tra dữ liệu như `decks.js`)
```js
store 'clips' = { tabs: [ { id:'t_xxx', name:'Tab 1', color:'#e53935',
  slots: [ clip|null ×12 ] } ] }          // tối đa 8 tab
clip = { id:'k_xxx', type:'local'|'image'|'fx'|'tpl',
         file:'C:\\...\\a.mp4',            // local/image: đường dẫn tuyệt đối, dùng lại isMediaPath
         name, loop:true, audio:false, rate:1 }
```
- Lá thiếu file → hiện "Bị mất" y như bộ bài (không báo lỗi lúc khởi động, chỉ báo khi bấm).
- **Thumbnail:** dashboard tạo bằng `<video>` tua tới 0,5 giây → vẽ lên canvas 160×90 → gửi `methods.saveThumb(clipId, dataURL)`; main ghi `userData/thumbs/<id>.jpg`; lưới đọc qua `/ui/…` hoặc route riêng. **Không lưu base64 trong `settings.json`.**

**Giao diện:** lưới 4×3 nằm trong ngăn Bàn LED (khi mở rộng). Ô trống = dấu `+` (mở hộp "Nhạc Trong Máy" đã có để chọn file, hoặc kéo thả). Mỗi ô chỉ có 2 nút nổi: **GO** và **⋯** (menu: Cut, Loop, Audio, Đổi tên, Xoá). Không bày 6 nút nhỏ trên mỗi ô.

**Các bước nhỏ**
- [ ] 14.1 `main/clips.js` + `scripts/clips-test.js` (giới hạn 8 tab × 12 ô, kiểm tra đường dẫn, tab trùng tên).
- [ ] 14.2 `methods`: `clipsList/clipSet/clipClear/clipMove/tabAdd/tabRename/tabRemove` (xoá tab bấm 2 lần như bộ bài).
- [ ] 14.3 Lưới 12 ô + tab; kéo thả file từ Explorer vào ô (dùng `bridge.pathFor`, đã có).
- [ ] 14.4 Thumbnail + cache.
- [ ] 14.5 GO/Cut/menu ⋯; `mixer.take(clipId)`.
- [ ] 14.6 Phím `Alt+1…9,0,Q,W` (pha capture, chỉ khi ngăn Bàn LED mở và ở FULL).
- [ ] 14.7 Preload ô kế tiếp; **giới hạn tối đa 4 video đang giải mã cùng lúc** (clip không dùng thì `pause()` + gỡ `src`).
- [ ] 14.8 `mixerApi` + `GET /api/mixer`, `POST /api/mixer/take`; nút "LED" trên remote điện thoại (chống bấm dồn 5 lần/giây như bộ bài).
- [ ] 14.9 **Nối với Kịch bản:** thêm loại lá bài `clip` vào `decks.js` (`parseRef` case `'clip'` + `DEFAULT_ICONS.clip='🎞'`), `deckrun.js` gọi `mixer.take`. Cập nhật câu mô tả "5 loại" thành 6 và `decks-test.js`.
- [ ] 14.10 **Làm clip LED từ kết quả YouTube** (ảnh mới: nút LED FX tìm nền LED rồi bấm Add). Thêm mục "Tải về làm clip LED" vào menu thẻ kết quả (`openCardMenu`, đã có chuột phải): đưa bài vào hàng tải của GĐ10 (`dl`), tải xong tự đặt vào **ô trống đầu tiên của tab đang mở** (báo ở `toast`, không mở hộp thoại). Chỉ dùng file đã tải về (đúng nguyên tắc ở mục Rủi ro). Bạn tự lo quyền sử dụng với video của người khác.
- [ ] 14.11 Test (node + UI) + `HUONG_DAN`.

---

## GĐ15 — MASTER ÂM THANH

**Mục tiêu:** fader + nút nhanh + đồng hồ mức, **không thêm thanh mới**: mở bằng cách bấm vào chỗ hiển thị âm lượng hiện có (popup).

**Kỹ thuật bên trong**
- Popup `#masterPop` theo mẫu `#fxPop`: fader dọc (`input[type=range]` xoay bằng CSS), các nút `100/75/50/25/0%`, `Mute`, `Dim` (= duck hiện có, mức theo `duckLevel`), `Fade` (= `fadeOut` hiện có), khoá 🔒.
- Tất cả nối vào hàm sẵn có: `setVolumeAbs`, `setDuck`, `fadeOut`. **Không có logic âm lượng mới.**
- **Đồng hồ mức (LIVE/PEAK):** ở cửa sổ chủ, lấy tiếng bằng `video.captureStream()` → `MediaStreamAudioSourceNode` → `AnalyserNode` (không nối ra loa). Cách này **không đổi đường ra âm thanh**, nên chọn thiết bị HDMI bằng `player.setSink` hiện có vẫn đúng. (Đừng dùng `createMediaElementSource`: nó chiếm đường ra của phần tử và làm hỏng `setSinkId`.)
- Cửa sổ chủ gửi mức dB ~10 lần/giây qua `player-event` kiểu mới `level`; main `broadcast('level')`; popup chỉ vẽ khi đang mở.
- Khoá 🔒: chặn `changeVolume`/`setVolumeAbs` từ phím và điện thoại (trả lỗi `LOCKED`).

**Các bước nhỏ**
- [ ] 15.1 `Settings.masterLock` + chặn ở `controller`.
- [ ] 15.2 Popup + nút nhanh (nối hàm có sẵn).
- [ ] 15.3 `captureStream` + `AnalyserNode` ở `player.js`/`tv.js`, gửi `level`.
- [ ] 15.4 Vẽ đồng hồ (canvas nhỏ), PEAK giữ 1,5 giây.
- [ ] 15.5 Test: mức = 0 khi im lặng; không làm đổi `sink`.
- [ ] 15.6 Chọn **Loa ra** (xem bổ sung bên dưới).
- [ ] 15.7 **Tai nghe nghe trước** (Preview).
- [ ] 15.8 Nút "Hiện tên thiết bị âm thanh".
- [ ] 15.9 `HUONG_DAN`.

### Bổ sung từ ảnh Cài đặt: Loa ra và Tai nghe nghe trước

KLED có "Loa ra (video/ảnh trên máy)", "Tai nghe nghe trước (Preview)" kèm ô Bật, và nút "Hiện tên thiết bị âm thanh". Họ ghi rõ giới hạn: chỉ áp dụng cho video/ảnh chạy từ máy, còn tiếng YouTube là khung trang khác nên không đổi loa được.

- App của bạn **phát YouTube bằng thẻ `<video>` qua proxy** (chế độ STREAM), nên `setSinkId` đổi loa được. Chỉ khi rơi về **khung YouTube nhúng (IFRAME)** thì không đổi được, vì vậy hiện đúng câu giới hạn đó khi backend đang là IFRAME.
- `Settings.audioSink` (deviceId, mặc định `'default'`) → gọi `player.setSink` đã có (hiện chỉ tự chọn HDMI) và `setSinkId` cho mọi `<video>` của mixer. Chọn tay thì thắng tự động.
- `Settings.previewSink` + `previewMonitor` (bật/tắt): chỉ khi bật mới **bỏ tắt tiếng** cho `createMixer(previewBox)` và đưa ra thiết bị `previewSink`. **Chặn nếu `previewSink` trùng `audioSink`** (nghe trước sẽ lọt ra loa sân khấu) và báo rõ.
- Danh sách thiết bị: `navigator.mediaDevices.enumerateDevices()`. Nhãn thiết bị **rỗng nếu chưa có quyền media**, nên nút "Hiện tên thiết bị âm thanh" mới là bước xin quyền: main cho phép `media` bằng `session.setPermissionRequestHandler` (chỉ origin `127.0.0.1`), renderer gọi `getUserMedia({audio:true})` một lần rồi `stop()` track ngay. Thiết bị được lưu theo `deviceId` (không theo tên); khi thiết bị biến mất (rút tai nghe) thì tự về `default` và báo.
- Tai nghe nghe trước chỉ nghe **clip trong Preview**, không phải tiếng karaoke (Lớp K đi theo Program).

---

## GĐ16 — TEMPLATE CƯỚI (nâng cấp "Chữ Chào Mừng" GĐ6)

**Mục tiêu:** chọn mẫu → điền thông tin lễ một lần → mọi mẫu tự đổi chữ → đưa lên Preview/LED hoặc lưu thành màn chờ. Chữ chào mừng cũ và phím **W** vẫn hoạt động nguyên.

**Giao diện:** nút "Template" nằm trong menu của Bàn LED (FULL) / cửa sổ KMIX. Trình soạn là **cửa sổ riêng** (`renderer/tpl-editor.html`), không phải một cột của dashboard.

**Dữ liệu mẫu** — mỗi mẫu một file `renderer/templates/*.json` + `index.json` liệt kê (app nạp qua `/ui/templates/…`; thêm mẫu mới chỉ là thêm file):
```jsonc
{ "id":"vuquy-do-hy", "name":"Lễ Vu Quy · Đỏ hỷ", "group":"Vu Quy",
  "bg": { "type":"gradient", "colors":["#8e0b13","#c01822"], "pattern":"dots", "overlay":"sparkle-gold" },
  "scenes":[ { "ms":8000, "layers":[
    { "id":"l1","type":"text","text":"LỄ VU QUY","font":"Cormorant","size":5.2,"color":"#e6c675",
      "x":50,"y":20,"w":80,"align":"center","spacing":0.12 },
    { "id":"l2","type":"text","text":"{chuRe} & {coDau}","font":"GreatVibes","size":11,"x":50,"y":46,"w":90,"hideIfEmpty":true },
    { "id":"l3","type":"text","text":"{gio} · {ngayDL}","size":3.2,"x":50,"y":72 },
    { "id":"l4","type":"shape","shape":"frame","stroke":"#e6c675","x":50,"y":50,"w":94,"h":90 }
  ] } ] }
```
- Toạ độ/cỡ chữ theo **% khung** → vẽ ở khung ảo 1920×1080 rồi `transform: scale(k)` cho vừa mọi cửa sổ (editor, preview, LED).
- Placeholder: `{chuRe} {coDau} {loaiLe} {ngayDL} {thu} {gio} {amLich} {diaDiem} {nhaTrai} {nhaGai} {boNhaTrai} {meNhaTrai} {boNhaGai} {meNhaGai} {loiChuc}`. Lớp có `hideIfEmpty` tự ẩn khi trường rỗng (ảnh tham khảo có ô "Nhà trai/Nhà gái" để trống).
- `main/templates.js`: kiểm tra dữ liệu (số lớp ≤ 40, font nằm trong danh sách cho phép, màu hợp lệ), lưu `tplUser` (Mẫu của tôi, ≤ 30), lưu `tplEvent` (thông tin lễ), hàm `resolve(template, event)` thay placeholder **ở main**; cửa sổ TV chỉ nhận mẫu đã điền sẵn (`mixer` lệnh `{type:'tpl', data}`), không cần biết form.

**Âm lịch tự động** (`main/lunar.js`, thuật toán lịch âm Việt Nam, múi giờ +7)
- Đầu vào dương lịch → `{ld, lm, ly, leap}`; năm can chi: `can=(y+6)%10`, `chi=(y+8)%12` với `Giáp Ất Bính Đinh Mậu Kỷ Canh Tân Nhâm Quý` / `Tý Sửu Dần Mão Thìn Tỵ Ngọ Mùi Thân Dậu Tuất Hợi`.
- Thứ trong tuần tính từ ngày dương ("Chủ Nhật, ngày 20 tháng 12 năm 2026").
- **Ca test** (kiểm bằng lịch chính thống trước khi chốt): mùng 1 Tết 10/02/2024 (Giáp Thìn), 29/01/2025 (Ất Tỵ), 17/02/2026 (Bính Ngọ); và ảnh tham khảo cho thấy 20/12/2026 → ngày 12 tháng 11 năm Bính Ngọ. Thêm vài ngày có tháng nhuận.

**Font (rủi ro lớn nhất):** nhiều font chữ thư pháp **mất dấu tiếng Việt**. Chỉ dùng font giấy phép tự do (OFL) có bộ ký tự Việt, nhúng file `.woff2` vào `renderer/fonts/` (app chạy offline; `package.json` đã đóng gói `renderer/**/*`). Bắt buộc có test render chuỗi `"Thành Đạt & Ngọc Quyên — Trần Thị Thu Hà"` cho **từng** font trước khi đưa vào danh sách.

**Hiệu ứng nền:** `renderer/tpl.js` vẽ lớp phủ bằng canvas 2D: lấp lánh vàng, bokeh, hạt rơi. Số hạt cố định (40–80), `devicePixelRatio=1`, 30 fps, dừng khi cửa sổ ẩn.

**Xuất PNG:** main mở `BrowserWindow` ẩn 1920×1080 tải `renderer/tpl-render.html?id=…`, đợi sự kiện `ready`, `webContents.capturePage()` → `dialog.showSaveDialog` → ghi file. Cách này ra đúng độ phân giải thật, không phụ thuộc cỡ khung editor.

**Các bước nhỏ**
- [ ] 16.1 `main/lunar.js` + `scripts/lunar-test.js` (các ca ở trên).
- [ ] 16.2 `main/templates.js` + `scripts/templates-test.js` (kiểm tra dữ liệu, `resolve`, `hideIfEmpty`).
- [ ] 16.3 `renderer/tpl.js` vẽ mẫu từ JSON (chưa có editor); test render bằng Playwright, chụp ảnh.
- [ ] 16.4 Chọn font + nhúng + test dấu tiếng Việt.
- [ ] 16.5 Làm **3 mẫu đầu** (Vu Quy đỏ, Tân Hôn vàng, Chào mừng quý khách) rồi dừng để bạn xem; sau đó mới làm tới ~10–12 mẫu (Ăn Hỏi, Đạm Ngõ, Đính Hôn, Gia Tiên, sinh nhật, thôi nôi...).
- [ ] 16.6 Hộp "Thông tin lễ cưới" (form 1 lần, tự tính âm lịch + thứ, lưu `tplEvent`).
- [ ] 16.7 Cửa sổ editor: danh sách mẫu; chọn lớp, kéo dời, kéo góc đổi cỡ, nhấp đúp sửa chữ, mũi tên dời 1 px (Shift = 10 px), Delete; lên/xuống/nhân bản/xoá lớp; undo/redo (ngăn xếp lệnh, 50 bước).
- [ ] 16.8 Chuỗi cảnh (mỗi cảnh có thời gian, tự lặp).
- [ ] 16.9 Nút: Lưu mẫu (Mẫu của tôi), Xuất PNG, Lên Preview, Lên LED, Đặt làm màn chờ (dùng `bg`/`STANDBY` có sẵn).
- [ ] 16.10 Loại clip `tpl` trong lưới (GĐ14) và loại lá bài `tpl` trong Kịch bản (để một lá bài hiện đúng mẫu).
- [ ] 16.11 Test + `HUONG_DAN`.

---

## GĐ17 — OUTPUT LED + MAP LED

### 17A. Một cửa sổ, nhiều "vùng"

**Kỹ thuật bên trong**
- `Settings`: `ledCanvas {w,h}` (preset 1920×1080, 2560×1384...), `ledMaps [{id,name,canvas,zones:[{id,name,x,y,w,h}]}]`, `ledMapActive`.
- `main/outputs.js` (logic thuần): kiểm tra vùng nằm trong canvas, không âm, kích thước ≥ 16 px; hàm `fit(zone, content)`.
- Cửa sổ TV: `#stage` kích thước cố định = canvas (px), đặt `transform: scale(k)` cho vừa cửa sổ. Mỗi lớp mixer có `zoneId` → `position:absolute` đúng hình chữ nhật của vùng, `object-fit: cover`. Mặc định có **1 vùng = toàn canvas**, hành vi y như hiện nay.
- ⚠️ **Pixel 1:1:** Windows đang để "Scale 125%" thì Chromium vẽ lệch. Dùng `screen.getDisplayMatching(...).scaleFactor`: nếu ≠ 1 thì đặt kích thước CSS = canvas/`scaleFactor` để 1 pixel ảnh = 1 pixel LED, và hiện cảnh báo trong Map LED.
- Mở rộng `setScreen` (`main.js` dòng ~77, hiện chỉ nhận `STANDBY/BLACK/LIVE`) thêm `TEST` kèm `pattern`.

**Test pattern** (`renderer/testpat.js`, vẽ ở kích thước canvas thật):
`checker1px` (ImageData xen kẽ từng pixel), `cabin` (lưới đánh số ô theo kích thước cabinet nhập vào, số ở giữa mỗi ô), `bars`, `gradient`, `trắng/đỏ/lục/lam`, `viền biên + đường chéo`.

**Cửa sổ Map LED:** cửa sổ riêng (R3), kéo/nhập số cho từng vùng, snap 1 px, mũi tên dời 1 px. Menu nhỏ ở Bàn LED chỉ có 5 mục: **Mở Map LED · Test pattern ▸ · Blackout · Màn chờ · Tắt LED** (đúng ý ảnh 1 nhưng gọn hơn).

**Các bước nhỏ**
- [x] 17.1 `main/outputs.js` + `scripts/outputs-test.js`.
- [x] 17.2 `ledCanvas`/`ledMaps` trong settings + `methods`.
- [x] 17.3 `#stage` + scale trong `tv.html`; cảnh báo scale Windows.
- [x] 17.4 Lớp mixer đặt theo `zoneId`.
- [x] 17.5 Test pattern + `screen TEST` (mở rộng whitelist, cập nhật `screen-test.js`).
- [ ] 17.6 Cửa sổ Map LED + lưu nhiều cấu hình theo tên ("Sân khấu A").
- [ ] 17.7 Menu 5 mục trong Bàn LED.
- [ ] 17.8 Chế độ kích thước **"Tự động" hoặc nhập W×H** (xem bổ sung bên dưới).
- [ ] 17.9 Preview/Program theo **tỉ lệ canvas** thay vì 16:9 cố định.
- [ ] 17.10 Cảnh báo khi canvas lớn hơn màn LED (hình bị cắt).
- [ ] 17.11 Test + `HUONG_DAN`.

**Bổ sung từ ảnh Cài đặt → Màn LED:** KLED có "Kích thước xuất ra LED: Tự động (lấp đầy cửa sổ LED) / nhập Rộng × cao (điểm ảnh)". Chú thích của họ: nhập đúng số điểm ảnh của màn LED (ví dụ màn 10 × 3 tấm P3 = 1280 × 384); hình xuất ở **góc trên bên trái** cửa sổ LED, đúng vùng bộ xử lý LED lấy hình; Preview/Program giữ đúng tỉ lệ đó.
- `ledCanvas = {mode:'auto'}` hoặc `{mode:'custom', w, h}`. **Tự động:** `#stage` lấp đầy cửa sổ như hiện nay. **Tuỳ chỉnh:** `#stage` đúng W×H px, **đặt sát góc trên-trái** (không canh giữa, không kéo giãn), phần cửa sổ còn lại đen. Lý do: bộ xử lý LED (Novastar...) thường chỉ lấy một vùng góc trên-trái của màn hình mở rộng.
- Ví dụ 1280×384 có tỉ lệ ~10:3 (rất dẹt). Preview dùng CSS `aspect-ratio: W / H` và co vừa khung (có viền đen), không méo.
- Giữ cảnh báo Windows scale ≠ 100% đã nêu ở trên: đây là chỗ pixel LED 1:1 quan trọng nhất.

### 17B. Nhiều cửa sổ / nhiều màn hình (làm sau, chỉ khi thật sự cần)

- `TvManager` đổi từ `this.tv` (một cửa sổ) sang `Map<zoneId, window>`; `external()` trả danh sách màn ngoài; mỗi vùng gán một màn (`auto` hoặc theo `display.id`).
- URL cửa sổ: `/ui/tv.html?zone=ID&silent=1`. Chỉ cửa sổ `audio:true` có tiếng và báo `player-event` (logic `masterId()` hiện có đã loại các cửa sổ khác). Cửa sổ `silent` bỏ qua `volume/gain`.
- Đồng bộ hình giữa các cửa sổ: tận dụng lệnh `sync` có sẵn, siết ngưỡng lệch còn 0,1 giây.
- ⚠️ **Không đảm bảo khớp từng khung hình** khi nhiều cửa sổ/nhiều cổng đồ hoạ. Nếu bộ xử lý LED nhận một cổng HDMI thì dùng 17A (một canvas) sẽ ổn định hơn.
- Rút một màn: chỉ đóng cửa sổ đó, các vùng khác chạy tiếp.
- [ ] 17B.1 → 17B.6: refactor `TvManager`, mở rộng `tv-test.js` bằng nhiều display giả, test rút/cắm từng màn.

---

## GĐ18 — KMIX (chế độ 3, cửa sổ riêng)

**Giao diện (chống rối):** cửa sổ `kmix.html` mở bằng nút "Mở KMIX". Mặc định hiện **4 lớp × 6 cột**. Mỗi lớp chỉ có: tên, nút Ẩn, nút Riêng, một slider alpha. Blend mode, bus A/B, vùng nằm trong popup ⚙ của lớp.

**Dữ liệu** (`main/kmix.js`, `store 'kmix'`)
```js
{ layers: [ { id, name, zoneId, alpha:1, blend:'normal'|'add'|'multiply'|'screen',
              hidden:false, solo:false, bus:'T'|'A'|'B' } ],        // tối đa 8
  decks: [ { id, name, cols:[{name}], cells:{ "L:C": clipId } } ],
  ab: 0.5, bpm: 120, autoEvery: 0 /* 0 = tắt, hoặc 4/8/16 nhịp */, quant: 'none'|'beat'|'bar' }
```
- Blend: CSS `mix-blend-mode` (`normal`, `plus-lighter` cho "cộng", `multiply`, `screen`); mỗi nhóm lớp bọc `isolation:isolate`.
- Độ mờ thực = `alpha × (bus==='A' ? 1-ab : bus==='B' ? ab : 1)`.
- Hiệu năng: lớp ẩn hoặc alpha 0 thì `pause()` video. Giới hạn **6 video giải mã cùng lúc** (cấu hình được), vượt thì cảnh báo và không chạy thêm.

**Nhịp (BPM)** — `main/beat.js` (logic thuần, test bằng node):
- Đồng hồ ở **main**, dùng `setTimeout` **bù trôi** (`next = start + n*period` thay vì cộng dồn) để không lệch dần.
- `tap()` tính BPM từ trung vị 4 lần gõ gần nhất; `/2`, `×2`, `Về nhịp 1`, `Dừng hình`.
- Phát `beat {n, bar}`. `autoEvery`: cứ `n % N === 0` thì chạy cột kế tiếp. Quantize: lệnh người dùng được xếp hàng, chạy ở nhịp/ô nhịp kế tiếp.

**Các bước nhỏ**
- [ ] 18.1 `main/kmix.js` + test (ô ↔ clip, solo/ẩn, cột).
- [ ] 18.2 `main/beat.js` + `scripts/beat-test.js` (bù trôi, tap tempo, quantize).
- [ ] 18.3 Cửa sổ KMIX: ma trận 4×6, bấm ô = chạy trên lớp, bấm tiêu đề cột = chạy cả cột.
- [ ] 18.4 Renderer: nhiều lớp + blend + alpha (tái dùng `createMixer`).
- [ ] 18.5 A/B crossfader, bus theo lớp.
- [ ] 18.6 Gán lớp → vùng (nối với 17A). Đây là bước tạo ra "đa cánh".
- [ ] 18.7 Hàng BPM: ô số, Gõ nhịp, `/2`, `×2`, Về nhịp 1, Dừng hình, "Tự chuyển cột mỗi N nhịp", Bám nhịp.
- [ ] 18.8 Đồng hồ FPS (`requestVideoFrameCallback`) + cảnh báo quá tải.
- [ ] 18.9 Test + `HUONG_DAN`.
- *(để cuối)* Ghi hình, Map Live.

---

## GĐ19 — LED FX (nền động tạo bằng code, không cần file)

**Kỹ thuật bên trong**
- `renderer/fx-gen.js`: mỗi hiệu ứng là `{id, name, group, make(canvas, opts) → { frame(t, dt), resize(w,h) }}`; là loại clip `fx` trong lưới (`file:'fx:plasma'`, `params:{color}`).
- Vẽ ở độ phân giải thấp rồi CSS phóng to: plasma ở 160×90 bằng `ImageData`, các nền khác 960×540. Giới hạn 30 fps, `visibilityState` ẩn thì dừng.
- Danh sách khởi đầu: **Sóng màu, Lưới neon, Plasma, Aurora, Sao lấp lánh**; nhóm Cưới: **cánh hoa hồng rơi, hoa anh đào, trái tim bay** (sprite vẽ sẵn ra canvas phụ, ~60 hạt, xoay/đung đưa).
- Tuỳ chọn: màu chủ đạo, tốc độ; "theo nhịp" (nhận `beat` từ GĐ18) nằm trong ⚙.
- Thumbnail trong thư viện là canvas nhỏ chạy thật (tối đa 6 cái cùng lúc, cuộn thì tạm dừng).

**Các bước nhỏ**
- [ ] 19.1 Khung `fx-gen.js` + 1 hiệu ứng mẫu (Sóng màu) + đo FPS.
- [ ] 19.2 Thêm 4 nền còn lại.
- [ ] 19.3 Bộ hạt cho nhóm Cưới.
- [ ] 19.4 Loại clip `fx` trong lưới + KMIX.
- [ ] 19.5 Tuỳ chọn màu/tốc độ/theo nhịp.
- [ ] 19.6 Test (mỗi hiệu ứng chạy 2 giây không lỗi, FPS ≥ 25 trên Chromium test) + `HUONG_DAN`.

---

## GĐ20 — DỰ ÁN (LƯU / MỞ) — giải quyết "chép app sang máy khác thì mất file"

**Nguồn ý tưởng:** menu "Thêm" của KLED có Mở dự án (Ctrl+O), Lưu dự án (Ctrl+S), Lưu dự án thành…, Dự án mới, Dự án gần đây. Bản hiện tại của bạn ghi rõ "chưa có xuất/nhập bộ bài", nên đây là chỗ lấp đúng lỗ hổng đó.

**Chống rối:** **không thêm nút**. Mục "Dự án" nằm trong nhóm **Cài đặt → "Chế độ & LED" → Sao lưu** (R9, gập sẵn). Phím `Ctrl+S/Ctrl+O` chỉ bật ở FULL và KMIX. Ảnh Cài đặt của KLED có mục **Sao lưu cài đặt** gồm *Xuất ra file / Nhập từ file / Về mặc định*, kèm ghi chú: mang sang máy khác thì ô nào không còn file sẽ bị bỏ qua; Về mặc định **không xoá** danh sách ô. Mình giữ ý đó, chỉ khác một điểm: ô mất file **được giữ lại và đánh dấu "Bị mất"** (như bộ bài) thay vì bị bỏ, để bạn gán lại file mà không phải dựng lại.

**Kỹ thuật bên trong**
- `main/project.js` (logic thuần, test bằng node). File `*.ytp.json`:
  ```js
  { v:1, name, savedAt,
    decks, clips, tplUser, tplEvent, kmix, ledMaps,   // đúng các key đã có trong store
    media: 'absolute' | 'relative' }                   // cách ghi đường dẫn file
  ```
- **Tuỳ chọn "Gói cả file vào thư mục dự án":** copy các file nhạc/clip được dùng vào `<thư mục dự án>/media/` và ghi đường dẫn **tương đối**. Mở dự án ở máy khác (cùng thư mục) thì file không bị mất.
- **Mở dự án chỉ là nạp dữ liệu:** đi qua đúng các hàm kiểm tra của `decks.js`/`clips.js`/`templates.js`, không chạy bất cứ thứ gì trong file; giới hạn 5 MB; id trùng thì cấp id mới; mục sai bị bỏ và báo số mục đã bỏ.
- Trước khi mở dự án khác: tự sao lưu `settings.json` thành `settings.backup.json` để hoàn tác được.
- "Dự án gần đây": lưu tối đa 5 đường dẫn (`projectRecent`).

**Các bước nhỏ**
- [x] 20.1 `main/project.js` + `scripts/project-test.js` (lưu → mở lại → dữ liệu giống hệt; file hỏng/quá lớn bị từ chối).
- [x] 20.2 Lưu dự án (hộp chọn file qua `dialog.showSaveDialog`), mở dự án (`showOpenDialog`).
- [x] 20.3 Gói media (copy file + đường dẫn tương đối), có thanh tiến độ, huỷ giữa chừng không để lại thư mục dở.
- [x] 20.4 Sao lưu trước khi mở + nút "Hoàn tác mở dự án".
- [x] 20.5 Dự án gần đây (5 mục) + `Ctrl+S/Ctrl+O` ở FULL/KMIX.
- [x] 20.6 **Về mặc định:** `resetSettings()` chỉ xoá một **danh sách khoá cố định** (âm lượng, chuyển cảnh, canvas LED, loa ra, stinger...), **không đụng** `decks`, `clips`, `tplUser`, `kmix`, `ledMaps`. Hộp xác nhận, bấm 2 lần như xoá bộ bài, và tự sao lưu trước.
- [x] 20.7 Nhập file có ô mất file: giữ lại, báo "N ô đang thiếu file".
- [x] 20.8 Test + `HUONG_DAN` (xoá câu "chưa có xuất/nhập bộ bài").

---

## (TUỲ CHỌN) GĐ21 — Làm sau cùng

- **Tự chạy (Auto-run)** — đã có ảnh hộp thoại, nên làm theo đúng ý: danh sách **các ô clip lần lượt lên LED**. Chú thích của họ: thời lượng `0` với video = chạy hết video rồi sang mục kế; ảnh/màu/web để `0` thì hiện 10 giây. Hộp gồm: danh sách mục (trống thì ghi "Chưa có mục nào"), ô chọn clip + **Thêm ô** / **Thêm tất cả** / **Xoá danh sách**, ô **Chuyển cảnh** (mặc định "Theo ô T-Bar", xem GĐ13), tick **Lặp lại**, **Trộn ngẫu nhiên**, nút **Bắt đầu tự chạy** (đổi thành Dừng khi đang chạy) và **Sang mục kế**; có nhãn trạng thái "Đang dừng/Đang chạy".
  - Của mình: hộp thoại riêng mở từ menu Bàn LED (R3), không thêm nút lên thanh trên. Dữ liệu `Settings.autoRun = { items:[{clipId, sec}], fx, loop, shuffle }` (≤ 50 mục, `sec` 0–600, giá trị lạ ép về mặc định); `fx` dùng chung danh sách của `quickPlayFx`.
  - Bộ định thời ở **main** (`setTimeout` bù trôi, như `beat.js`); video có `sec=0` thì chờ sự kiện `ended` do cửa sổ TV báo về; clip bị mất file thì bỏ qua và báo, không kẹt. Nút **Sang mục kế** và Dừng luôn dùng được; bài karaoke mới bắt đầu thì tự dừng (cùng quy tắc "Tự về Karaoke" ở 13.8); khoá khi MC đang bấm `M`.
  - Cũng chạy được trên **lá bài Kịch bản** (thêm `holdSec` cho lá bài) bằng cùng bộ định thời.
  - Test node: thứ tự, lặp, trộn (cố định seed), `sec=0` chờ `ended`, bỏ qua clip mất file, dừng giữa chừng không để hẹn giờ mồ côi.
  - [x] 21A.1 `main/autorun.js` (logic thuần) + `Settings.autoRun` + `scripts/autorun-test.js`: chuẩn hoá (≤ 50 mục, `sec` 0–600, `fx` dùng chung `quickPlayFx`), `holdMs`, thứ tự/trộn cố định seed, bộ chạy bù trôi, `ended`, Sang mục kế, bỏ qua clip mất file, tự dừng khi cả vòng hỏng. Quyết định: video đặt lặp vòng mà `sec=0` thì giữ 10 giây (không bao giờ `ended`).
  - [x] 21A.2 Nối vào `main` (`main/autorunctl.js` + `methods.getAutoRun/setAutoRun/autoRunStart/autoRunStop/autoRunNext` + kênh `autorun`, `autorun-skip`, `mixer-ended`): chạy bằng Quick Play với `fx` của danh sách; `ended` chỉ nhận từ cửa sổ chủ (`tv.masterId()`), cửa sổ TV và cửa sổ máy tính (khi không có màn LED) báo qua `onEnded` của `renderer/mixer.js` (chỉ role program, chỉ lớp đang lên sóng); bài karaoke mới thì dừng TRƯỚC khi Bàn LED về Karaoke (cùng khoá bài + cùng tuỳ chọn "Tự về Karaoke" như 13.8); điện thoại không có đường vào. Quyết định: (a) KARAOKE không có Bàn LED nên Bắt đầu bị từ chối `nomode` và đang chạy mà đổi sang KARAOKE thì tự dừng; (b) khoá MC = MC đang bấm `M` (`ctl.duck`): Bắt đầu / Sang mục kế bị từ chối `mc`, còn đang chạy thì hết giờ/`ended` ĐỨNG CHỜ tới khi MC thả (hỏi lại mỗi 0,2 giây, không bỏ mục), Dừng luôn dùng được; (c) clip đã đang lên sóng (danh sách lặp một mục) thì ảnh/nền giữ nguyên, video không lặp thì về Karaoke (cắt) rồi lên lại để chạy từ đầu; (d) thêm móc `locked()` cho bộ chạy ở `autorun.js`. Test: `autorun-main-test.js` (node) + `autorun-ended-ui-test.js` (Chromium thật).
  - [x] 21A.3 Hộp thoại riêng mở từ menu LED ▾ của Bàn LED, mục **"Tự chạy…"** (`renderer/autorunui.js` logic thuần + `openAutoRunDialog` ở `dashboard.js`; không thêm nút lên thanh trên, R3). Có: danh sách mục (trống ghi "Chưa có mục nào"; mỗi hàng có số thứ tự, biểu tượng + tên clip, chữ giải thích thời gian giữ, ô số giây, ▲ ▼ đổi chỗ, ✕ xoá), ô chọn clip (nhóm theo tab) + **Thêm ô / Thêm tất cả / Xoá danh sách**, **Chuyển cảnh** (8 kiểu = `quickPlayFx`, mặc định "Theo ô T-Bar"), tick **Lặp lại** và **Trộn ngẫu nhiên**, nút **BẮT ĐẦU TỰ CHẠY** (đổi thành DỪNG khi đang chạy) + **SANG MỤC KẾ**, nhãn trạng thái ở đầu hộp. Quyết định: (a) mọi thay đổi lưu về main ngay (`setAutoRun`); bấm Bắt đầu thì đợi lưu xong rồi mới gửi `autoRunStart`, nên không bao giờ chạy bằng danh sách cũ; (b) sửa danh sách khi đang chạy chỉ áp dụng từ lần Bắt đầu sau (bộ chạy giữ bản chụp), hộp có ghi chú; (c) đóng hộp (Escape / ĐÓNG) KHÔNG dừng Tự chạy; Escape chốt số giây đang gõ dở; (d) nhãn trạng thái: "Đang dừng", "Đang chạy (n/m) · tên clip" (+ "vòng k" khi lặp), "đang chờ MC thả phím M", "chờ video chạy hết", và lý do dừng (hết danh sách / không mục nào chạy được / bài karaoke mới / chế độ KARAOKE); Bắt đầu hoặc Sang mục kế bị từ chối thì hiện lý do ở dòng dưới; mục menu cũng hiện nhãn phụ theo trạng thái; (e) clip mất file hoặc đã bị xoá khỏi lưới hiện màu đỏ + "sẽ bị bỏ qua"; lưới clip đổi lúc hộp mở thì tên mục và ô chọn vẽ lại; mục bị bỏ qua lúc chạy báo bằng thông báo nổi (kênh `autorun-skip`); (f) Thêm tất cả dừng ở 50 mục và báo số ô không vừa; cho thêm trùng một clip (xen kẽ); (g) hộp chỉ gọi 5 lệnh Tự chạy, không đụng nhạc/hàng đợi (R11), phím tắt toàn cục (L, M, O, W…) tạm khoá khi hộp mở như các hộp khác. Test: `autorun-dlg-test.js` (node: logic thuần, hằng số khớp main, 8 kiểu chuyển cảnh = QUICK_FX, nối giao diện) + `autorun-dlg-ui-test.js` (Chromium thật, bộ điều khiển `autorunctl` + `Settings` thật làm bộ não giả; chỉ FULL thấy mục menu). Cập nhật `led-sys-test.js` / `led-sys-ui-test.js` (menu LED ▾ nay 7 mục).
  - [x] 21A.4 Chạy trên lá bài Kịch bản bằng cùng bộ định thời: lá clip/tpl có `holdSec` (0–600, 0 = không ghi; chỉ hai loại này có, đổi nội dung vẫn giữ, đổi sang loại khác thì bỏ); `itemsFromDeck` + `autorunctl.startDeck(deckId)` (bộ chạy thứ hai dùng chung mã định thời), hộp Tự chạy có ô **Chạy theo** (danh sách ô clip / bộ bài), ô **Giữ … giây** trên lá ở cửa sổ Kịch Bản. Danh sách clip và bộ bài không chạy cùng lúc. Test: `autorun-deck-test.js` + `autorun-deck-ui-test.js`.
  - [x] 21A.5 Test tổng + `HUONG_DAN`: `scripts/autorun-doc-test.js` (đối chiếu hằng số main/giao diện/hướng dẫn: 50 mục, 0–600 giây, 10 giây, 8 kiểu chuyển cảnh = `QUICK_FX`; chỉ lá clip/tpl; Về mặc định và file Dự án không đụng Tự chạy; không nút mới ở thanh trên (R2); điện thoại không có đường vào; đủ 5 test node trong `check` và 3 test giao diện trong `check:ui`); mục **Tự chạy** trong `HUONG_DAN_WINDOWS.md` + dòng tiến độ GĐ21A đánh dấu xong. **GĐ21A (Tự chạy) xong.**
- **Ghi hình** (ảnh Cài đặt: chất lượng 8 Mbps Full HD, tự cắt file mỗi N phút, thư mục lưu; KLED ghi cửa sổ LED kèm tiếng đang ra loa, kể cả tiếng hệ thống Windows). Cách làm: Electron 33 có `session.setDisplayMediaRequestHandler` trả về nguồn là **cửa sổ TV** (`desktopCapturer.getSources({types:['window']})`) cùng `audio:'loopback'`; renderer gọi `getDisplayMedia` rồi `MediaRecorder` (`videoBitsPerSecond` theo chất lượng; MP4 `avc1` nếu `isTypeSupported`, không thì WebM). Ghi **từng mảnh 1 giây** gửi về main và nối thẳng vào file bằng `createWriteStream` (không giữ cả video trong RAM). Tự cắt file: dừng recorder cũ và mở recorder mới, có thể hụt vài khung hình. Cảnh báo đúng như KLED: nếu cửa sổ lớn hơn canvas thì file có cả phần đen, và tiếng hệ thống (thông báo Windows) cũng bị ghi. Thư mục mặc định `Videos\Youtube Player`. Nặng, dễ giật laptop yếu, chỉ làm khi có nhu cầu thật.
  - [x] 21G.1 (= 21R.1) **Nguồn capture dùng chung** — `main/capture.js` (logic thuần + `install`) + `renderer/capture.js` (`createCaptureSource`, `getCaptureSource()`) + `captureOpen`/`captureState` trong `methods` + `scripts/capture-test.js`, `capture-src-test.js`, `capture-ui-test.js`. Quyết định: (a) `session.setDisplayMediaRequestHandler` chỉ trả về **đúng cửa sổ TV** chọn theo `BrowserWindow.getMediaSourceId()` (so id chính xác, KHÔNG đoán theo tên, KHÔNG lùi sang cửa sổ/màn hình khác) kèm `audio:'loopback'`; không truyền `useSystemPicker` (nó bỏ qua handler); (b) phải gọi `captureOpen` trước: mở "cổng" 10 giây, dùng đúng một lần, chỉ khi LED đang mở (`tv.active()`); chỉ trang `/ui/dashboard.html` (127.0.0.1, khung trên cùng) xin được, khung YouTube nhúng / cửa sổ TV / trang ngoài bị từ chối; điện thoại không có đường vào; (c) `getCaptureSource()` đếm người dùng (`record` / `replay` / `live`): một luồng `getDisplayMedia` cho tất cả, người cuối nhả mới tắt track; luồng mất giữa chừng (đóng LED) thì báo mọi owner qua `onLost`; chưa có nút/menu mới (R2/R3).
  - [x] 21G.2 Bộ ghi — `main/recorder.js` (`createRecorderSink`: nối từng mảnh thẳng vào file, logic thuần có `env`) + `renderer/recorder.js` (`createRecorder`, `getRecorder()`: `MediaRecorder` trên luồng chung owner `'record'`, cắt mảnh 1 giây) + `recStart`/`recChunk`/`recStop`/`recState` trong `methods` + `scripts/recorder-test.js`, `recorder-src-test.js`, `recorder-ui-test.js`. Quyết định: (a) MP4 `avc1` nếu `isTypeSupported`, không thì WebM (thứ tự thử: MP4 avc1+aac → avc1 → WebM vp9 → vp8 → webm); (b) **thư mục và tên file do main đặt** (`Ghi-hinh_YYYY-MM-DD_HH-MM-SS.ext`, trùng thì `-2`, `-3`), renderer chỉ chọn đuôi `mp4|webm`, mở file bằng cờ `wx` nên không bao giờ ghi đè; thư mục tạm cố định `Videos\Youtube Player` (21G.3 mới cho đổi); (c) chỉ MỘT bản ghi một lúc, mảnh ghi đúng thứ tự gọi, mỗi mảnh ghi xong là bỏ (RAM không phình theo độ dài video); (d) thứ tự mở: xin luồng → tạo `MediaRecorder` → mở file → mới `start(1000)`, hỏng bước nào cũng nhả luồng và không để file rỗng; dừng mà 0 byte thì xoá file; (e) lỗi ghi (đầy ổ đĩa, mất ổ) hoặc mất luồng (đóng màn LED) hoặc `MediaRecorder` lỗi thì bản ghi tự chốt, **giữ phần đã ghi**, `onStop({why:'write'|'lost'|'recorder'|'user', file, bytes, ms})` báo đúng một lần; (f) bảng điều khiển biến mất giữa chừng (tải lại trang) thì sau 15 giây không có mảnh nào main tự đóng file, thoát app cũng đóng file; (g) điện thoại không có đường vào (`server.js` không biết các lệnh này); (h) chưa có nút/menu (21G.4). Đã thử trong Chromium thật: ghi MP4 `avc1` 3,5 giây thành 3 mảnh, file lớn dần trên đĩa lúc đang ghi, mở lại bằng `<video>` ra đúng 320×180, mất luồng giữa chừng vẫn mở lại được.
    - ⚠️ WebM do `MediaRecorder` sinh ra **không có thời lượng/mục lục tua** (file phát được nhưng tua kém trên một số trình phát); MP4 thì không bị. Ghi vào `HUONG_DAN` ở 21G.5.
  - [x] 21G.3 Cài đặt Ghi hình + tự cắt file — `main/recconf.js` (`normRec`, `createRecConfig`) + `Settings.rec = { mbps, cutMin, dir }` + `methods.getRec/setRec/recPickDir/recResetDir/recOpenFolder` + tự cắt trong `renderer/recorder.js` (`start({bps, cutMin})`, `startConfigured()` đọc `getRec`, `onCut`) + `scripts/recconf-test.js`, `reccut-test.js`, `reccut-ui-test.js`. Quyết định: (a) chất lượng **1–50 Mbps** (mặc định 8), tự cắt **0–240 phút** (0 = không cắt; mặc định **30** để một file không phình quá lớn), số ngoài khoảng bị ép, không phải số thì giữ nguyên; (b) thư mục **chỉ đổi qua hộp chọn thư mục của main** (`recPickDir`, thử ghi được mới nhận; chọn đúng thư mục mặc định thì về `''`), `setRec` không nhận đường dẫn; **đang ghi thì khoá đổi thư mục** (`busy`), còn chất lượng / số phút lưu được nhưng chỉ có hiệu lực từ lần Bắt đầu kế tiếp; thư mục tuỳ chọn mất/không tạo được thì bắt đầu báo `dir` (không âm thầm ghi chỗ khác); (c) tự cắt: **MediaRecorder mới chạy ngay trên cùng luồng** (mảnh của nó đợi file mở xong, đúng thứ tự), rồi mới dừng + đóng file cũ và mở file mới, nên chỗ nối chỉ hụt vài khung hình; luồng không nhả giữa các file, `onCut({file, bytes, next, index})` báo mỗi lần cắt, `onStop` vẫn đúng một lần cho cả phiên và có thêm `total` + `parts:[{file,bytes}]` (`file/bytes` = file cuối); (d) cắt hỏng (không mở được file mới → why `cut`, đoạn cũ ghi hỏng → `write`, MediaRecorder lỗi → `recorder`) thì chốt cả phiên, các file đã đóng còn nguyên; dừng đúng lúc đang cắt thì đợi cắt xong; đoạn cuối rỗng thì xoá file; (e) `Settings.rec` nằm trong KEPT của Về mặc định (không bị xoá); điện thoại không có đường vào. Đã thử Chromium thật: ghi ~8 giây với 2,5 giây/file ra 4 file MP4, mỗi file tự mở lại được 320×180.
  - [x] 21G.4 Giao diện Ghi hình — mục **"Ghi hình…"** trong menu LED ▾ của Bàn LED (`#ledSysRec`, cạnh "Tự chạy…"; **không thêm nút lên thanh trên**, R2/R3) mở hộp thoại riêng `openRecDialog` (`renderer/dashboard.js`) + logic thuần `renderer/recui.js` (`RecUI`: định dạng thời gian/dung lượng, ước tính, nhãn trạng thái, cảnh báo, thông báo kết thúc) + `scripts/recui-test.js`, `recui-dlg-ui-test.js`. Hộp gồm: nhãn trạng thái ("Đang dừng" / "● Đang ghi 1:15 · 5,0 MB · file 2" cập nhật mỗi giây, nhãn phụ của mục menu cũng đổi theo), ô **Chất lượng (Mbps)** có ước tính dung lượng mỗi giờ / mỗi file, ô **Tự cắt file mỗi N phút**, **Thư mục lưu** (Đổi… / Mặc định / Mở thư mục), nút **BẮT ĐẦU GHI ↔ DỪNG GHI**, dòng "Đang ghi vào: file", 2 cảnh báo cố định (cửa sổ LED lớn hơn canvas thì file có phần đen; tiếng hệ thống Windows cũng bị ghi) + cảnh báo thứ ba khi máy không có tiếng loopback. Quyết định: (a) **menu LED ▾ chỉ có ở FULL** (ngăn Bàn LED là `full-only`; KMIX không có menu này) nên mục chỉ hiện ở FULL, giống "Tự chạy…"; (b) đóng hộp KHÔNG dừng ghi, mở lại thấy đang ghi; (c) **rời FULL (sang KARAOKE / KMIX) thì tự dừng** vì ở đó không còn chỗ để dừng, phần đã ghi giữ nguyên và báo "Đã dừng ghi hình vì rời chế độ FULL"; (d) đang ghi: khoá đổi thư mục, đổi chất lượng / số phút vẫn lưu nhưng báo "áp dụng từ lần ghi sau"; số gõ vào được ép khoảng (1–50 Mbps, 0–240 phút) và lưu về main ngay, Bắt đầu đợi lưu xong; (e) kết thúc báo bằng thông báo nổi 6 giây ("Đã lưu 3 file (…, 1:30) trong …") và giữ ở dòng trạng thái của hộp; lỗi (mất LED, đầy ổ đĩa, không mở được file khi cắt) báo đúng lý do kèm phần đã giữ; (f) không đụng nhạc / hàng đợi (R11), điện thoại không có đường vào. Đã thử Chromium thật: ghi thật ra file MP4 qua hộp, cả ba chế độ (KARAOKE/KMIX không thấy mục).
  - [x] 21G.5 Test tổng + `HUONG_DAN` + dòng tiến độ: `scripts/rec-doc-test.js` (đối chiếu hằng số main/giao diện/hướng dẫn: 1–50 Mbps mặc định 8, tự cắt 0–240 phút mặc định 30, mảnh 1 giây, cổng capture 10 giây, tự đóng file sau 15 giây, đuôi `mp4|webm`, tên `Ghi-hinh_…` + cờ `wx`; 3 cảnh báo trong hộp khớp ý hướng dẫn; ví dụ ước tính dung lượng đúng công thức; `Settings.rec` nằm trong KEPT của Về mặc định và KHÔNG có trong file Dự án; không nút mới ở thanh trên (R2); điện thoại (`server.js`, `web/app.js`) không có đường vào; đủ 8 test node trong `check` và 4 test giao diện trong `check:ui`, test tài liệu chạy sau các test logic); mục **Ghi hình** trong `HUONG_DAN_WINDOWS.md` (11 điểm, gồm cảnh báo WebM không có mục lục tua) + dòng tiến độ **GĐ21G (xong)**; dòng GĐ21 đổi thành "Ghi hình đã xong", mục chưa làm còn Replay / Phát trực tiếp / phím tắt MIDI. **GĐ21G (Ghi hình) xong.** Còn lại của GĐ21: Replay 21R.2–21R.5 (21R.1 đã xong ở 21G.1), Phát trực tiếp, phím tắt MIDI, mật khẩu điều khiển, cập nhật phần mềm.
- **Replay (Phát lại)** — đã rõ từ ảnh. Nút Replay trên thanh trên của KLED mở hộp **"Thiết bị chuyên nghiệp"**; hộp có 6 tab (Camera PTZ · Tally · Mic MC · **Phát lại** · DVD/SRT ra · NDI/OMT). Mình **chỉ làm tab Phát lại**, 5 tab còn lại **không làm** (phần cứng chuyên dụng, chưa có nhu cầu). Chú thích của họ: phần mềm **ghi liên tục vài chục giây gần nhất** của hình đang ra LED (như Ghi hình, cần bật LED), bấm Phát lại để **chiếu lại chậm** lên LED; tốn thêm CPU khi bật.
  - Nội dung tab: ô tick **Bật bộ đệm phát lại** (mặc định TẮT); ô chọn **Tốc độ phát lại** (ảnh đang để 0.5x); chỉ số **Đã có trong bộ đệm: N giây**; 4 nút: **Đánh dấu điểm**, **Phát lại từ điểm đánh dấu**, **5 giây vừa qua**, **10 giây vừa qua**.
  - Của mình (chống rối): không thêm nút Replay lên thanh trên. Mở từ menu Bàn LED mục "Phát lại…" (chỉ FULL/KMIX, R3: hộp thoại riêng), ẩn ở KARAOKE. Tab đơn, không có các tab thiết bị khác.
  - Kỹ thuật: dùng **cùng nguồn Ghi hình** (`getDisplayMedia` lấy cửa sổ TV, xem mục Ghi hình). Bộ đệm vòng giữ tối đa `replayBufSec` (10–60, mặc định 30) giây. ⚠️ Các mảnh `MediaRecorder` sau mảnh đầu **không tự phát được riêng**, nên không cắt tuỳ ý từ giữa dòng: ghi theo **đoạn 2 giây, mỗi đoạn một recorder riêng** (tự đầy đủ, phát được), giữ N đoạn gần nhất bằng Blob trong RAM (≈ 30 giây × 8 Mbps ≈ 30 MB). Đánh đổi: có thể hụt vài khung hình ở chỗ nối đoạn, và "5 giây vừa qua" làm tròn theo đoạn 2 giây.
  - Phát lại: lệnh `mixer` `{type:'replay', src, rate}`; cửa sổ TV tạo một `<video>` ở lớp riêng (trên `#mixbox`, dưới `#fx`), tắt tiếng, `playbackRate = replayRate`, hết thì tự ẩn và hiện lại hình cũ (Lớp K/clip). Tốc độ cho chọn 0.25x / 0.5x / 0.75x / 1x (`Settings.replayRate`, ép khoảng).
  - **Đánh dấu điểm** chỉ lưu mốc thời gian (`replayMark`); nếu mốc đã rớt khỏi bộ đệm thì báo "Điểm đánh dấu đã quá cũ", không phát bậy.
  - Chỉ chạy khi LED đang mở (có cửa sổ TV); chưa mở thì nút bị mờ kèm lời giải thích. Tắt tick là **giải phóng bộ đệm ngay** và dừng ghi.
  - Phụ thuộc: cần làm **Ghi hình** (hoặc ít nhất nguồn `getDisplayMedia` của nó) trước. Test: bộ đệm không vượt `replayBufSec`, mốc quá cũ bị từ chối, bật/tắt không rò Blob.
  - [x] 21R.1 Nguồn capture dùng chung (Ghi hình + Replay) — xong, xem 21G.1 ở trên.
  - [x] 21R.2 Bộ đệm đoạn 2 giây — `renderer/replaybuf.js` (`createReplayBuffer`, `getReplayBuffer()`; logic thuần, không DOM/Electron/đĩa/main) + `scripts/replaybuf-test.js`, `replaybuf-src-test.js`, `replaybuf-ui-test.js`. Quyết định: (a) lấy luồng từ nguồn chung owner `'replay'` (Ghi hình + Replay cùng một `getDisplayMedia`; tắt bên này, bên kia vẫn sống); (b) **mỗi đoạn 2 giây một `MediaRecorder` riêng, không cắt mảnh** (dừng đoạn thì ra MỘT Blob tự đầy đủ) — Chromium thật xác nhận cả đoạn phát được một mình bằng `<video>`; đoạn mới chạy TRƯỚC khi đoạn cũ dừng (chỗ nối trùng nhẹ, không hụt dài); đóng đoạn xếp hàng nối đuôi nên vào vòng đúng thứ tự dù đoạn nào đóng chậm; (c) vòng giữ tối đa `ceil(bufSec/2)` đoạn (`bufSec` 10–60 mặc định 30, ép khoảng) + trần RAM 256 MB (luôn giữ ít nhất 1 đoạn), bps 1–20 Mbps mặc định 8; (d) hẹn giờ xoay bù trôi, bị trễ nhiều (cửa sổ ẩn) thì xoay một lần rồi hẹn lại, không bắn dồn; đoạn ngắn < 0,5 giây hoặc rỗng bỏ đi; (e) `select({lastSec})` làm tròn LÊN theo đoạn (5 giây = 3 đoạn = 6 giây; thiếu thì `short:true`), `select({fromTs})` lấy từ ĐOẠN chứa mốc; lý do từ chối: `off` · `empty` · `old` (mốc đã rớt khỏi bộ đệm → "Điểm đánh dấu đã quá cũ.") · `wait` (mốc nằm trong đoạn đang ghi dở, đợi ≤ 2 giây) · `nomark`; (f) **tắt là giải phóng bộ đệm ngay (đồng bộ)** rồi mới dừng đoạn đang chạy và nhả luồng, `onStop({why:'user'|'lost'|'recorder', ms, segs, bytes})` đúng một lần; mất luồng (đóng LED) hoặc MediaRecorder lỗi thì bộ đệm sạch và dừng; (g) dùng lại `pickMime` của bộ ghi (`recorder.js` xuất `recorderPickMime`, MP4 `avc1` trước, WebM sau); (h) `dashboard.html` nạp `replaybuf.js`; chưa có nút/hộp/lệnh main (21R.3, 21R.4), điện thoại không có đường vào. Đã thử Chromium thật: chạy ~9,3 giây ra 4 đoạn ~8 giây, cả 4 đoạn tự phát được (320×180), vòng giữ ≤ 5 đoạn / ≤ 10 giây, mốc cũ bị từ chối, tắt thì tắt luồng, mất luồng thì sạch.
    - ⚠️ Chưa có `Settings.replayBufSec` / `replayRate` (làm ở 21R.3 cùng hộp thoại); hiện `bufSec` truyền vào `start()`.
  - [x] 21R.3 Hộp "Phát lại…" (menu LED ▾, chỉ FULL/KMIX) + `Settings.replayBufSec` (10–60, mặc định 30) + `replayRate` (0,25/0,5/0,75/1) + tick bật bộ đệm + chỉ số "Đã có trong bộ đệm: N giây" + 4 nút (Đánh dấu điểm · Phát lại từ điểm đánh dấu · 5 giây vừa qua · 10 giây vừa qua).
  - [x] 21R.4 Lớp phát lại ở `tv.html`: lệnh `mixer` `{type:'replay', src, rate}`, `<video>` riêng trên `#mixbox` dưới `#fx`, tắt tiếng, hết thì tự ẩn và hiện lại hình cũ.
  - [x] 21R.5 Test tổng + `HUONG_DAN` (mục Phát lại) + dòng tiến độ. **GĐ21R (Phát lại) xong** (chi tiết ở `HUONG_DAN_WINDOWS.md`).
- **Long View (đồng hồ đếm ngược cho bài đang phát)** — đã rõ từ ảnh: một lớp phủ gần toàn cửa sổ, tiêu đề "● PROGRAM" + tên bài, hàng **TOTAL** (tổng thời lượng) và **ELAPSED** (đã phát), chữ **REMAINING** và số rất lớn đếm ngược (ảnh: `-13:33`), thanh tiến trình dưới đáy đổi màu xanh → cam, nút ✕ đóng. Mục đích: người điều khiển/MC đứng xa vẫn nhìn được còn bao lâu hết bài (ảnh: bài liên khúc 17:38, đã phát 4:06).
  - Của mình (không thêm nút, R2): mở bằng **bấm vào chỗ hiển thị thời gian của khung phát** (đặt `title` "Xem Long View") và phím `L` (kiểm trước không đụng phím nào trong `dashboard.js` ~702–768), thêm mục trong menu Bàn LED ở FULL. Dùng được ở **cả 3 chế độ** (không phải chức năng LED). `Escape` hoặc bấm ✕ để đóng; popup theo mẫu `#fxPop`.
  - Kỹ thuật: **không cần dữ liệu mới**. `snapshot` đã gửi vị trí và thời lượng mỗi giây; chỉ cần `renderLongView()` tính `remaining = duration - position` và vẽ lại khi popup mở. Bài chưa biết thời lượng (live) thì ẩn TOTAL/REMAINING, chỉ hiện ELAPSED. Số cỡ chữ theo `vw` để tự co theo cửa sổ. Bài tạm dừng thì số đứng yên; đổi bài thì tự cập nhật tên.
  - Màu cảnh báo (mình đề xuất, ảnh KLED chỉ có gradient): 30 giây cuối đổi cam, 10 giây cuối đỏ. Cho tắt trong ⚙.
  - Tuỳ chọn: nút "Mở sang cửa sổ riêng" để đặt lên màn hình phụ cho ca sĩ/MC (cửa sổ `longview.html`, **không có tiếng**). Chỉ làm khi bạn cần.
  - Test UI (giả `window.ytp`): mở/đóng bằng phím, số giảm theo `position`, tạm dừng thì đứng, không phát sinh lệnh nào gửi lên `main`.
  - [x] 21L.1 `renderLongView` + popup (`renderer/longview.js` logic thuần, `lvPop` ẩn sẵn)
  - [x] 21L.2 phím `L` + bấm vào thời gian ở khung phát + mục "Long View (L)" trong menu LED ▾ (FULL)
  - [x] 21L.3 màu cảnh báo (30 giây cuối cam, 10 giây cuối đỏ) + công tắc trong ⚙ Bàn LED (`longViewWarn`, mặc định bật)
  - [x] 21L.4 test giao diện (`longview-ui-test.js`, cả 3 chế độ) + test tài liệu (`longview-doc-test.js`) + `HUONG_DAN`; sửa menu ⚙ cuộn bên trong khi cửa sổ thấp.
  - [ ] (tuỳ chọn, chỉ khi cần) nút "Mở sang cửa sổ riêng" `longview.html` cho màn hình phụ.
- **Phát trực tiếp** (ảnh Cài đặt: phát lên YouTube, 4,5 Mbps Full HD 30, khoá luồng, chọn `ffmpeg.exe`). Đây là phần dễ làm hỏng nhất nên để cuối. Cách làm: lấy hình từ **cùng nguồn Ghi hình** ở trên, đẩy từng mảnh qua `stdin` của một tiến trình `ffmpeg` (`-c:v libx264 -preset veryfast -b:v 4500k -maxrate 4500k -bufsize 9000k -g 60 -c:a aac -f flv rtmp://a.rtmp.youtube.com/live2/<khoá>`). Không đóng gói `ffmpeg` kèm app (KLED ghi nặng thêm 80–100 MB và x264 có ràng buộc giấy phép GPL), mà để người dùng chọn file `ffmpeg.exe` hoặc tìm trong `bin/`. **Khoá luồng là bí mật:** mã hoá bằng `safeStorage.encryptString` của Electron, không ghi chữ rõ vào `settings.json`, không ghi vào log, không đưa vào file Dự án (GĐ20) hay file xuất. Có nút Dừng, tự thử nối lại có giới hạn, và báo CPU.
  - [x] 21P.1 Cài đặt + khoá luồng mã hoá (`main/liveconf.js`, `Settings.live`) — xong.
  - [x] 21P.2 Tìm ffmpeg + dựng dòng lệnh — `main/livecmd.js` (logic thuần) + `methods.liveCheck` + `scripts/livecmd-test.js`. Quyết định: (a) thứ tự tìm: file người dùng chọn → `bin\ffmpeg.exe` → PATH; file đã chọn mà mất thì **báo `usermissing`**, không âm thầm dùng ffmpeg khác; (b) `check()` chạy `ffmpeg -version` và `-encoders` (giới hạn 8 giây, không qua shell, `windowsHide`) và đòi có **libx264 + aac**; (c) luồng vào là **WebM (vp8/vp9 + opus) qua stdin** (`-f webm -i pipe:0`, `-thread_queue_size 512`); ⚠️ **không dùng `-fflags nobuffer`**: thử với ffmpeg thật thì nó làm rơi khung chính đầu của WebM qua pipe; (d) ra: `fps=N` (ép khung đều) + thu nhỏ về **≤ 1920×1080** (nguồn nhỏ hơn thì **giữ nguyên, không phóng to**; sửa ở 21P.3 sau khi test Chromium thật phát hiện `scale=1920:1080` đã phóng to 640×360 lên 1080p), kích thước chẵn, `yuv420p`, x264 `veryfast` + `zerolatency`, `-b:v = -maxrate = kbps`, `-bufsize = 2×`, **khung chính mỗi 2 giây** (`-g = fps×2`, `-sc_threshold 0`), AAC 128k 44,1 kHz; (e) `audio:'silent'` thêm đường tiếng im lặng (`anullsrc`) cho nguồn không có tiếng, vì YouTube cần có tiếng; (f) khoá là **phần tử cuối** của mảng đối số, lọc lại `[A-Za-z0-9_-]{4,100}`, chỉ xuất hiện đúng một lần; `describe()` luôn che khoá cho log/lỗi; (g) `parseProgress` (frame/fps/kbps/speed) + `load(speed)` (≥ 0,95 ổn · 0,8–0,95 chậm · < 0,8 không theo kịp) + `classify(dòng stderr)` ra mã lỗi tiếng Việt (`noh264` `badin` `net` `drop` `refused` `timing`); (h) `prepare()` (có khoá) chỉ dành cho bộ phát ở main, không có trong `methods`. Test có đoạn chạy **ffmpeg thật** (WebM 2560×1440 → H.264 1920×1080 30 fps + AAC, khung chính cách nhau 2 giây, nguồn không tiếng vẫn có AAC, lỗi nối RTMP nhận ra được); máy không có ffmpeg thì đoạn đó tự bỏ qua.
  - [x] 21P.3 Bộ phát — `main/livesink.js` (tiến trình ffmpeg + stdin, logic thuần) + `renderer/livestream.js` (MediaRecorder WebM trên nguồn capture chung, owner `live`) + `methods.liveStart/liveChunk/liveStop/liveState/liveLog` + `scripts/livesink-test.js`, `livestream-test.js`, `livestream-ui-test.js`. Quyết định: (a) mảnh **WebM vp8 + opus** 1 giây (vp8 nhẹ CPU nhất; **không dùng MP4** vì mảnh sau không tự phát được, không đẩy vào pipe được), luồng trung gian = **2 × kbps** trong 6–16 Mbps (đẹp hơn luồng phát đi vì ffmpeg còn mã hoá lại); (b) main đẩy mảnh thẳng vào `stdin` của ffmpeg, đếm **backlog** (byte chưa ghi xong); dồn quá **16 MB** thì dừng với lý do `overflow` ("máy không mã hoá kịp") thay vì phình RAM; (c) trạng thái `connecting` → `live` khi ffmpeg báo khung hình đầu tiên (`frame > 0`); `speed` ffmpeg → `load` ok/chậm/không theo kịp (báo CPU cho hộp 21P.4); (d) **chưa từng lên sóng mà hỏng (khoá sai, không mạng, thiếu H.264, dữ liệu hỏng, thoát lạ) thì DỪNG NGAY** và báo đúng lý do, không thử lại mù quáng; **đã lên sóng rồi mới rớt** thì nối lại tối đa **5 lần** (chờ 2 · 4 · 8 · 15 · 30 giây), nối ổn ≥ 30 giây thì đếm lại, hết lượt báo `drop`; `noh264`/`badin` không bao giờ thử lại; (e) ffmpeg mới cần **đầu WebM mới**: mỗi lần chạy lại ffmpeg main tăng `gen`; mảnh đời cũ bị bỏ (`stale`), mảnh gửi lúc chờ nối lại bị bỏ (`wait`), bảng điều khiển thấy `gen` tăng thì tạo MediaRecorder mới; (f) Dừng = đóng stdin cho ffmpeg tự kết thúc (YouTube nhận đóng luồng sạch), quá **4 giây** thì dừng cứng (taskkill /T /F); Dừng huỷ hẹn giờ nối lại (không có hẹn giờ mồ côi); dừng rồi bắt đầu lại thì đợi ffmpeg cũ đóng xong (không để hai ffmpeg cùng phát một khoá); (g) bảng điều khiển biến mất (không còn mảnh nào **15 giây**) thì tự dừng `idle`; thoát app thì đóng ffmpeg; mất luồng (đóng màn LED) / lỗi MediaRecorder thì báo `lost` / `recorder`; `onEnd` đúng một lần, main phát sự kiện `live-end`; (h) **khoá luồng**: chỉ nằm trong dòng lệnh dựng ở main; mọi dòng ffmpeg / lỗi / log / `state()` đều qua `liveConf.redact` (redact hỏng thì che hết); `state()` không có dòng lệnh; `methods` không có khoá; điện thoại và file Dự án không có đường vào; ⚠️ như mọi chương trình, dòng lệnh của ffmpeg có thể thấy được trong Task Manager của chính tài khoản Windows đang chạy app. Test có **Chromium thật + ffmpeg thật** (đích RTMP thay bằng file MP4): lên sóng, Dừng thì ffmpeg thoát mã 0, giết ffmpeg giữa chừng thì nối lại gen 2 và file vẫn hợp lệ, mất luồng thì dừng sạch.
  - [x] 21P.4 Hộp "Phát trực tiếp…" (menu LED ▾, chỉ FULL; `#ledSysLive` + `openLiveDialog` ở `dashboard.js` + logic thuần `renderer/liveui.js` + `scripts/liveui-test.js`, `liveui-dlg-ui-test.js`). Quyết định: (a) menu LED ▾ giờ có **10 mục** (thêm giữa Phát lại và Long View), các test đếm mục (`led-sys-test`, `led-sys-ui-test`, `longview-doc-test`) đã sửa theo; (b) **khoá luồng**: ô kiểu mật khẩu, xoá NGAY khi gửi (kể cả khi lỗi), chỉ đi qua `liveSetKey`, không vào DOM/toast/log, giao diện không bao giờ nhận lại khoá, chỉ hiện "Đã lưu khoá luồng (đã mã hoá, không hiển thị lại)"; máy không mã hoá được thì từ chối lưu; (c) Chất lượng 0,5–20 Mbps (làm tròn 0,1) + ước tính dữ liệu tải lên mỗi giờ; Khung hình 24/25/30/50/60; (d) chưa có khoá thì KHÔNG xin luồng, không chạy ffmpeg; (e) đang phát: khoá ô khoá luồng + ffmpeg, đổi Mbps/khung hình thì báo "áp dụng từ lần phát sau"; (f) đóng hộp KHÔNG dừng phát, mở lại thấy đang phát; rời FULL thì tự dừng và báo; (g) số liệu hỏi `liveState` mỗi giây khi đang phát (khung/giây, kbps, tốc độ mã hoá) + cảnh báo máy chậm/không kịp; (h) điện thoại không có đường vào, không đụng nhạc/hàng đợi (R11). Đã thử Chromium thật với bộ phát thật + ffmpeg giả (xem `liveui-dlg-ui-test.js`).
  - [x] 21P.5 Test tổng + `HUONG_DAN` (mục Phát trực tiếp) + dòng tiến độ: `scripts/live-doc-test.js` (đối chiếu hằng số: 0,5–20 Mbps mặc định 4,5; 24/25/30/50/60 mặc định 30; khoá 4–100 ký tự; tối đa 5 lần nối lại 2·4·8·15·30 giây, ổn định 30 giây; dừng cứng sau 4 giây; dồn tối đa 16 MB; tự dừng sau 15 giây không có mảnh; thu nhỏ ≤ 1920×1080; AAC 128k; khung chính 2 giây; ngưỡng chậm 0,95× / 0,8×; máy chủ cố định `rtmp://a.rtmp.youtube.com/live2`; khoá luồng thử bằng bộ mã hoá giả không lọt ra `get()` / nhật ký / lỗi; `Settings.live` nằm trong KEPT của Về mặc định và KHÔNG có trong file Dự án; không nút mới ở thanh trên (R2); điện thoại không có đường vào; đủ 6 test node trong `check` và 2 test giao diện trong `check:ui`) + mục **Phát trực tiếp** trong `HUONG_DAN_WINDOWS.md` (13 điểm) + dòng tiến độ **GĐ21P (xong)**. **GĐ21P (Phát trực tiếp) xong.** Còn lại của GĐ21: phím tắt MIDI, mật khẩu điều khiển + đổi cổng, cập nhật phần mềm, Hướng dẫn (F11).
- **Phím tắt & bàn MIDI** (ảnh Cài đặt có mục này). Bảng `bindings = [{action, key, midi:{type:'note'|'cc', ch, num}}]`; `action` là tên hàm đã có trong `methods`. MIDI dùng Web MIDI của Chromium (`navigator.requestMIDIAccess()`; main phải cho phép quyền `midi` cho origin `127.0.0.1`). Có nút **"Học MIDI"**: bấm hành động rồi gạt/ấn trên bàn. Cần kiểm trùng với phím đã dùng (M, O, W, F, I, `/`, Space, `+ - =`, 1–9, `Alt+…`) và với nhau. Fader MIDI (CC) nối vào âm lượng/alpha có làm mượt để không giật. Chỉ khi có người dùng bàn MIDI thật mới làm.
- **Mật khẩu điều khiển từ điện thoại + đổi cổng** (ảnh Cài đặt: yêu cầu mật khẩu, ít nhất 4 ký tự, cổng 3000; máy chính luôn vào được không cần mật khẩu; nên bật khi dùng cầu nối 4G). Hiện app dùng token trong cookie (`kt`). Mật khẩu chỉ là lớp thêm: lưu **băm `scrypt` + muối** (không lưu chữ rõ), so sánh bằng `crypto.timingSafeEqual`, giới hạn 5 lần sai/phút theo IP, yêu cầu cho mọi kết nối **không phải loopback**. Đổi mật khẩu thì xoay `settings.token` để đăng xuất các máy đang điều khiển (đúng như KLED mô tả). Đổi cổng: nghe lại, nếu bận (`EADDRINUSE`) thì giữ cổng cũ và báo, QR cập nhật theo cổng mới. Nhớ nhắc lại Tường lửa Windows khi đổi cổng.
- **Cập nhật phần mềm** (KLED có Kiểm tra / Tải bộ cài / Quay về bản cũ / Tự kiểm tra khi mở). App của bạn là `.exe` portable build trên GitHub, **không tự thay chính nó khi đang chạy** được, nên chỉ làm bản nhẹ: "Kiểm tra bản mới" gọi API Releases của kho GitHub, so số phiên bản, mở trang tải. Không tự cài.
- **Overlay 1–8:** **chưa làm, chưa xác định được nút nằm ở đâu.** Trong ảnh giao diện Đầy đủ, thanh trên chỉ có: Hot · TikTok · AI · (Tự chạy · Phát trực tiếp · Ghi · Replay · Open LED · Standby · Long View · Off · Chat · Thêm); không có nút nào ghi "Overlay". Hàng nút nhỏ **1–2–3–4** dưới FTB là ô T-Bar (xem GĐ13), **không phải** Overlay (chỉ có 4 nút, không phải 8). Khả năng cao Overlay nằm trong menu **Thêm** hoặc trong cài đặt, hoặc chỉ hiện ở chế độ KMIX. Cần bạn mở menu **Thêm** (và thử chế độ KMIX/Chỉ LED) chụp lại thì mình mới ghi được nội dung; đến lúc đó mới đặt vào một GĐ.
- **Hướng dẫn có ảnh / Guide (F11):** hiện đã có `HUONG_DAN_WINDOWS.md`; có thể thêm mục "Hướng dẫn" trong Cài đặt mở file này. Làm sau cùng.
- **Hot:** đã rõ từ ảnh mới, chỉ là nút tìm nhanh "top chart", đã gộp vào GĐ12. **Long View** đã rõ, xem mục Long View ở trên.
- **Thêm nguồn → Camera điện thoại (quét QR):** dùng điện thoại làm nguồn hình. ⚠️ Trình duyệt điện thoại chỉ cho mở camera ở trang **HTTPS** (hoặc localhost), mà remote của bạn đang chạy HTTP trong mạng LAN, nên phải thêm chứng chỉ tự ký (điện thoại sẽ hiện cảnh báo). Việc này nặng hơn vẻ ngoài, chỉ làm khi thật cần.
- **Text chữ chạy LED (F9), Connect điện thoại (F10):** app của bạn đã có chữ chạy từ điện thoại (GĐ5) và QR kết nối, không cần làm lại.
- **Không làm:** màn hình bản quyền, bộ đếm dùng thử 7 ngày, Chat.

---

## THỨ TỰ LÀM VÀ PHỤ THUỘC

```
GĐ11 (khung) ─┬─ GĐ12 (karaoke chip)          độc lập, làm bất cứ lúc nào
              ├─ GĐ16 (template)               cần 13 chỉ ở bước "Lên Preview/LED"
              └─ GĐ13 (Preview/chuyển cảnh) → GĐ14 (lưới clip) → GĐ15 (master)
                                              └→ GĐ17A (vùng + test pattern) → GĐ18 (KMIX) → GĐ19 (FX)
                                                                                GĐ17B chỉ khi có nhiều cổng HDMI
```
GĐ20 (Dự án) độc lập với phần còn lại, làm được ngay sau GĐ14 khi đã có dữ liệu clip để lưu.

Gợi ý: **11A (Đã hát)** độc lập và nhỏ, làm ngay trước hoặc song song với GĐ11. Rồi **11 → 12** trước (nhỏ, thấy hiệu quả ngay), rồi **16** (tiệc cưới dùng được ngay), rồi 13 → 14 → 15 → 17A → 18 → 19.

---

## CHECKLIST CHUNG MỖI BƯỚC (copy dùng lại)

- [ ] Module mới có test node và đã thêm vào chuỗi `npm run check`.
- [ ] UI mới có test Playwright (giả `window.ytp`) nếu đụng `dashboard`/`tv`.
- [ ] Sửa CSS ở `dashboard.src.css` rồi chạy `python3 scripts/px2rem.py`.
- [ ] Nút mới có `class="nav"`, `title` tiếng Việt, `Escape` đóng.
- [ ] Dữ liệu mới: có giới hạn số lượng, kiểm tra đầu vào, không phá `settings.json` cũ (chỉ thêm key).
- [ ] **Nghiệm thu giao diện KARAOKE** (R1, R10): ảnh trước/sau.
- [ ] Cập nhật `HUONG_DAN_WINDOWS.md` (mục "Tiến độ các giai đoạn" + mục hướng dẫn).
- [ ] Đóng zip: `youtube-player-windows-ledN-buocM.zip`.

## RỦI RO CẦN BIẾT

| Rủi ro | Cách giảm |
|---|---|
| Laptop không có card rời giải mã nhiều video 1080p sẽ giật | Giới hạn 4–6 video, khuyến nghị clip H.264 ≤ 1080p, có đồng hồ FPS |
| Video YouTube làm lớp LED dễ giật hoặc 403 | Chỉ cho dùng bài **đã tải sẵn** (GĐ10) làm clip |
| Âm thanh HDMI + đồng hồ mức | Dùng `captureStream`, không đổi đường ra (GĐ15) |
| Windows scale 125% làm pixel LED lệch | Phát hiện `scaleFactor` và cảnh báo (GĐ17A) |
| Font mất dấu tiếng Việt | Test chuỗi tên có dấu cho từng font (GĐ16) |
| Nhiều cửa sổ không khớp từng khung hình | Ưu tiên 1 canvas + vùng (17A); 17B chỉ khi bắt buộc |
| Giao diện phình to | Tuân thủ mục 0 (R1–R10), nghiệm thu từng bước |

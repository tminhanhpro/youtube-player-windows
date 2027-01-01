# SLED CONTROL CENTER cho Windows

## U11.3 — Bảng LED FX
Chế độ FULL/SMIX: nút **✨ LED FX** trên thanh trên. Bấm một ô hoặc kéo thả vào khung Program để phủ; chỉnh Mật độ · Tốc độ · Màu; **Tắt hiệu ứng** để gỡ.

Bản Windows của **SLED Control Center** (trước đây là Youtube Player, Electron). Giữ nguyên remote điện thoại (quét QR) của bản Android TV.

## Build file .exe trên GitHub
1. Đưa toàn bộ thư mục này lên một kho GitHub (kho riêng). Workflow **không tự build khi push** và **không có build Android** — chỉ build khi bạn bấm chạy.
2. Vào **Actions → Build EXE (Windows) → Run workflow**.
3. Xong, tải `SLED-Control-Center.exe` ở mục **Releases** (hoặc Artifacts). Bấm đúp là chạy, không cần cài. Bản cũ (`youtube-player.exe`) dùng chung dữ liệu: mở bản mới là cài đặt, bộ bài, lưới clip... vẫn còn.
Workflow không ghi `version.txt`, nên không gây xung đột. Số phiên bản = số lần chạy workflow.

## Lần đầu chạy
Windows sẽ hỏi cho phép **Tường lửa** → chọn **Cho phép trên mạng riêng tư**, nếu không điện thoại sẽ không kết nối được.
Điện thoại và máy tính phải cùng Wi-Fi/LAN.

## Tiến độ các giai đoạn
- [x] GĐ1: nền tảng (server, hàng đợi, tìm kiếm, remote điện thoại, build exe)
- [x] GĐ2: phát video trong cửa sổ (yt-dlp + proxy, dự phòng khung YouTube nhúng)
- [x] GĐ3: giao diện 3 cột đầy đủ (thể loại, yêu thích, karaoke, cài đặt)
- [x] GĐ4: xuất HDMI chỉ khung phát
- [x] GĐ5: hiệu ứng cổ vũ (76 loại) + tin nhắn chạy từ điện thoại
- [x] GĐ6: chữ chào mừng gõ trên máy tính (mẫu lưu sẵn, màu, cỡ, vị trí, tự ẩn)
- [x] GĐ7: phát nhạc / video có sẵn trong máy (thư viện thư mục, kéo thả, không cần mạng và không cần yt-dlp)
- [x] GĐ8: bảng hiệu ứng âm thanh riêng — đã xong: lưu trữ (bước 1), phát trên TV/máy tính (bước 2), cửa sổ quản lý trên máy tính (bước 3), bảng nút trên điện thoại (bước 4), phím tắt 1–9 + tự hạ nhạc (bước 5)
- [x] GĐ9: Kịch bản (bộ bài) cho từng buổi tiệc — lưu trữ, chạy lá bài, cửa sổ quản lý, thêm từ nguồn có sẵn, chế độ dùng khi diễn ra buổi tiệc, điện thoại remote, hoàn thiện
- [x] GĐ10: Tải Sẵn Về Máy — quét thư mục, hàng đợi tải yt-dlp, phát từ file có dự phòng trực tuyến, hộp thoại tiến độ, nhãn "Đã tải", tài liệu
- [x] GĐ11: Khung 3 chế độ (KARAOKE · FULL · SMIX) — lưu chế độ, nút "Chế độ" + menu, ẩn/hiện theo class trên `<body>`, nhớ khi mở lại app, `/api/mode` + điện thoại, giữ nguyên nhạc và hàng đợi khi đổi chế độ, tài liệu. (Chưa có tính năng LED nào: các chế độ FULL/SMIX chỉ là khung để GĐ13 trở đi gắn vào.)
- [x] GĐ12: Karaoke thông minh — chip lọc (Tone nam / Tone nữ / Song ca / Beat chuẩn / Nhạc sống / Remix) trên máy tính và điện thoại, cuộn tải thêm đúng chip, ưu tiên bản có lời, thể loại gợi ý + 8 nút gợi ý nhanh (Hot · TikTok · AI · DJ · Bolero · Chill · Instrumental · Nền LED), thể loại tự bật/tắt Karaoke, dòng trạng thái ghi câu tìm thật, tài liệu.
- [x] GĐ13 (xong): Bàn LED (chế độ FULL) — đã xong: logic chuyển cảnh ở main, hộp clip + FTB trên cửa sổ TV, ngăn "Bàn LED" với Preview, Cut/Fade/FTB, Merge/Wipe/T-Bar, "Tự về Karaoke khi có bài mới", test nối cả chuỗi, tài liệu, cài đặt chuyển cảnh, nút Quick Play, thời gian FTB, Stinger, test nối cả chuỗi Stinger, 4 ô T-Bar, CubeZoom (bước 1–17, hết GĐ13).
- [x] GĐ14 (xong): Lưới clip 12 ô + tab — dữ liệu 8 tab × 12 ô, ô trống "+" chọn file và kéo thả từ Explorer, ảnh thu nhỏ, GO / soi trước / menu ⋯, phím Alt+1…9,0,Q,W, tải sẵn ô kế tiếp (tối đa 4 video giải mã cùng lúc), nút LED trên điện thoại, lá bài "Clip LED" trong Kịch bản, "Tải về làm clip LED" từ kết quả YouTube, test nối cả chuỗi, tài liệu (bước 1–11, hết GĐ14).
- [x] GĐ15 (xong): Master âm thanh — popup fader (chuột phải thanh âm lượng hoặc phím V) với nút nhanh 100/75/50/25/0%, Mute, Dim, Fade và khoá 🔒, đồng hồ mức LIVE/PEAK, test nối cả chuỗi, **Loa ra** (chọn thiết bị cho nhạc, clip LED và hiệu ứng riêng), **tai nghe nghe trước** cho Preview, nút **Hiện tên thiết bị âm thanh**, tài liệu (bước 1–9, hết GĐ15).
- [x] GĐ16 (xong): Template cưới — lịch âm tự tính, 11 mẫu có sẵn với 8 font nhúng offline, hộp "Thông tin lễ cưới" nhập một lần, cửa sổ soạn mẫu riêng (kéo dời, đổi cỡ, sửa chữ, mũi tên 1 px, quản lý lớp, Hoàn tác/Làm lại 50 bước, chuỗi tối đa 6 cảnh, Phát thử), Lưu mẫu (Mẫu của tôi, tối đa 30), Xuất PNG 1920×1080, Lên Preview, Lên LED, Đặt làm màn chờ, clip Template trong lưới clip, lá bài Template trong Kịch Bản và điện thoại bấm được clip/lá Template. Chi tiết ở mục "Soạn mẫu Template".
- [x] GĐ17 (xong): Output LED + Map LED (một cửa sổ, nhiều vùng; 17B nhiều cửa sổ để sau, chỉ làm khi có nhiều cổng HDMI) — đã xong 17.1–17.11 (17.11: test tổng + mục hướng dẫn "Màn LED: cỡ xuất ra, Map LED, Test pattern, cảnh báo"; 17.10: **cảnh báo khi canvas lớn hơn màn LED** — màn LED nhỏ hơn canvas thì phần thừa (bên phải/phía dưới) nằm ngoài màn nên bị cắt và bộ xử lý LED không nhận được; app so cỡ canvas (Map đang dùng hoặc cỡ nhập tay) với số điểm ảnh thật của màn LED (cỡ màn × Windows Scale) và báo rõ cắt bao nhiêu điểm ảnh ở mỗi cạnh, ví dụ "Canvas 3840 × 2160 lớn hơn màn LED 1920 × 1080: bên phải 1920 điểm ảnh và phía dưới 1080 điểm ảnh nằm ngoài màn nên bị cắt…"; hiện ở **Cài đặt → Kích thước xuất ra LED** (dòng ⚠ + thông báo "bị cắt" khi vừa chọn) và ở **cửa sổ Map LED** (cùng chỗ với cảnh báo Scale, tính theo canvas đang soạn nên gõ số là đổi ngay); canvas bằng hoặc nhỏ hơn màn, canvas Tự động, hoặc chưa cắm màn LED thì không báo; chỉ cảnh báo, không tự đổi cỡ và không đụng nhạc/hàng đợi (R11); hàm `cropWarning` trong `main/outputs.js`, `cropText` trong `renderer/mapled-core.js`; 17.9: **ô "ĐANG PHÁT" (Program) và ô Preview trong Bàn LED theo tỉ lệ canvas LED** thay vì 16:9 cố định, để các vùng LED không bị méo — canvas dẹt như 1280 × 384 (10:3) thì cả hai ô dẹt đúng 10:3 (ô Program thấp hơn, chiều rộng cột phải không đổi, Preview cao tối đa 90 px); canvas vuông/dọc thì ô Program giữ 16:9 và khung hình canh giữa hai bên; tỉ lệ cực đoan được kẹp (ô Program dẹt nhất 8:1, Preview từ 1:8 đến 16:1; dẹt hơn thì chừa viền trên/dưới nhưng khung hình vẫn đúng tỉ lệ); video karaoke trong khung phủ kín như cửa sổ LED thật; canvas Tự động, KARAOKE và phóng to toàn màn (F) giữ nguyên như cũ; đổi cỡ canvas/Map đang dùng thì khung đổi ngay; module `renderer/monitor.js`; 17.8: **Cài đặt → "Kích thước xuất ra LED"** (chỉ ở FULL/SMIX, nằm ngay sau mục *Loa ra*; KARAOKE giữ nguyên Cài đặt cũ) — chọn **Tự động** (lấp đầy cửa sổ LED như trước), một trong 5 cỡ có sẵn (1920 × 1080, 1280 × 720, 2560 × 1384, 3840 × 2160, 1280 × 384) hoặc **Nhập Rộng × Cao…** (gõ "1280 x 384", "1280 × 384", "1280,384"…; từ 16 đến 16384 × 8192 điểm ảnh, tối đa 8K — số lớn hơn tự ép về cỡ cho phép và báo "đã chỉnh về cỡ cho phép"; gõ sai thì ở lại hộp, báo lỗi và giữ chữ đã gõ); cỡ đang dùng có dấu ✓ và nhãn trong Cài đặt đổi theo; hình xuất sát **góc trên-trái** cửa sổ LED, phần còn lại đen; Windows Scale ≠ 100% thì hộp hiện câu cảnh báo; đang dùng một cấu hình Map LED thì cỡ theo cấu hình đó (hộp ghi rõ), cỡ chọn ở đây áp dụng khi bỏ cấu hình; đổi cỡ không đụng nhạc/hàng đợi (R11); lệnh mới `setLedSize`, logic `parseSizeText`/`sizeLabel` trong `main/outputs.js`; 17.7: **menu "LED ▾"** trong ngăn Bàn LED (chỉ ở FULL, nằm cạnh nút ⚙; thanh trên và KARAOKE không đổi) gồm đúng 5 mục: *Mở Map LED…* (cửa sổ riêng), *Test pattern ▸* (mở ngay trong menu: 9 mẫu, ô nhập cỡ cabinet, nút Dừng test), *Blackout* (màn LED tối đen, giống nút TẮT MÀN HÌNH), *Màn chờ* (giống nút MÀN HÌNH CHỜ), *Tắt LED* (đóng hẳn xuất ra màn LED, bấm MỞ TV/LED để bật lại); mục đang dùng sáng viền; bàn phím: ↑/↓ chọn, Esc đóng, bấm ra ngoài đóng; cửa sổ thấp thì menu tự cuộn bên trong; không đụng nhạc/hàng đợi (R11); 17.6: cửa sổ **Map LED** riêng — kéo/nhập số cho từng vùng, hít mép 1 điểm ảnh, mũi tên dời 1 điểm ảnh, lưu nhiều cấu hình có tên (ví dụ "Sân khấu A"), chọn cấu hình dùng cho màn LED, mọi sửa nằm trong bản nháp tới khi bấm Lưu và hỏi lại khi đóng lúc chưa lưu; 17.5: **Test pattern** cho màn LED — chế độ màn hình thứ tư `TEST` (cùng nhóm LIVE / STANDBY / BLACK, nhạc vẫn phát) vẽ đúng cỡ điểm ảnh thật của canvas, sát góc trên-trái: *Ô cờ 1 điểm ảnh* (nở/nhoè thì thấy xám đều), *Lưới cabinet đánh số* (nhập cỡ cabinet, 16–1024 px, mặc định 128 × 128, số ô từ trái sang phải, từ trên xuống), *Thanh màu*, *Dải chuyển sắc*, *Viền biên + đường chéo* (4 góc tô màu để thấy hình bị cắt/lệch), và 4 màu đơn Trắng/Đỏ/Lục/Lam; hộp clip và hiệu ứng cổ vũ tạm ẩn trong lúc kiểm tra, về LIVE thì hiện lại; nút bấm nằm trong menu LED (17.7), hàm `setScreen('TEST', mẫu)`, `getLedTest`, `setLedTestCab`; 17.4: clip có thể gắn `zoneId` để chiếu đúng một vùng của Map LED — vùng nào không còn/không có thì chiếu toàn màn như cũ; đổi vùng thì lớp đang chiếu đặt lại ngay, không giật nhạc; 17.3: 17.3: cửa sổ TV có khung `#stage` — Tự động lấp đầy cửa sổ như cũ; nhập Rộng × Cao thì đúng cỡ đó, sát góc trên-trái, phần còn lại đen; Windows Scale ≠ 100% thì tự chia để 1 điểm ảnh = 1 điểm LED, kèm câu cảnh báo cho Map LED ở bước sau): module logic `main/outputs.js` + lưu cài đặt (`ledCanvas`, `ledMaps`, `ledMapActive`, các hàm `getLedOutput/setLedCanvas/ledMapSave/ledMapRemove/setLedMapActive`; chưa có giao diện). Canvas xuất ra LED là **Tự động** (lấp đầy cửa sổ như hiện nay) hoặc **nhập Rộng × Cao** (điểm ảnh; từ 16 đến 16384 × 8192, tối đa 8K; số lẻ tự làm tròn, giá trị lạ về Tự động). Một "vùng" là hình chữ nhật trong canvas: không âm, nằm hẳn trong canvas, mỗi cạnh từ **16 px**. Một bản **Map LED** là một cấu hình có tên (ví dụ "Sân khấu A", tối đa **10** bản, mỗi bản tối đa **12** vùng); vùng hỏng hoặc trùng mã bị bỏ, không còn vùng nào thì có 1 vùng bằng cả canvas, tên trùng tự thêm "(2)". Hàm `fit` tính cách đặt hình vào vùng (phủ kín cắt phần thừa / nằm gọn / kéo giãn). Các bước sau (17.2 trở đi) mới nối vào cài đặt và màn LED.
- [x] GĐ18 (xong): SMIX (chế độ 3, cửa sổ riêng; ghi hình và Map Live để cuối, chưa làm) — đã xong 18.1 dữ liệu lớp/bộ/ô, 18.2 đồng hồ nhịp BPM, 18.3 cửa sổ SMIX (ma trận 4×6, bấm ô chạy trên lớp, bấm tên cột chạy cả cột, nút Mở SMIX), 18.4 vẽ nhiều lớp lên màn LED (độ mờ, blend, tạm dừng video lớp ẩn, trần 6 video), 18.5 thanh A/B + ⚙ của lớp (chế độ trộn, bus T/A/B), 18.6 gán lớp → vùng LED (nhiều cánh), 18.7 hàng BPM, 18.8 đồng hồ FPS + cảnh báo quá tải, 18.9 test tổng + hướng dẫn (mục "SMIX" bên dưới đủ từ ma trận, lớp, A/B, vùng, hàng BPM đến FPS; test tổng `scripts/kmix-all-test.js` chạy cả chuỗi: dựng ma trận → chạy cột → chỉnh lớp → A/B → vùng → trần 6 video → nhịp, tự chuyển cột, bám nhịp, Dừng hết → FPS → lưu/mở lại app → dữ liệu hỏng)
- [x] GĐ19 (xong): LED FX — nền động tạo bằng code, không cần file video. Đã xong 19.1–19.6: khung `renderer/fx-gen.js` (mỗi hiệu ứng vẽ ở độ phân giải thấp rồi phóng to; tối đa **30 khung/giây**; cửa sổ ẩn thì không vẽ; lỗi 3 khung liên tiếp thì tự dừng; đo FPS thật) và **5 nền**: **Sóng màu**, **Lưới neon**, **Plasma** (vẽ ở 160 × 90 bằng ImageData rồi phóng to), **Aurora**, **Sao lấp lánh** (các nền khác 960 × 540; tuỳ chọn màu chủ đạo và tốc độ 0,2–3). Nhóm **Cưới** (19.3) có 3 hiệu ứng hạt: **Cánh hoa hồng rơi** (đỏ, lật nghiêng khi rơi), **Hoa anh đào** (hồng phấn, 5 cánh, trôi nhẹ sang một bên), **Trái tim bay** (hồng đậm, bay lên, nhịp đập nhẹ, mờ dần ở mép trên); mỗi hiệu ứng đúng **60 hạt**, hình vẽ sẵn một lần (không tạo hình mới mỗi khung), hạt ra khỏi màn thì tái sinh nên chạy cả ngày không trôi mất; mỗi hiệu ứng Cưới có màu mặc định riêng. **Đã xong 19.4:** nền động là loại clip `fx` trong lưới clip (và dùng được trong SMIX, điện thoại). Nút **✨ Nền động** (cạnh 💍 Mẫu) mở hộp chọn 8 hiệu ứng, mỗi hiệu ứng có hình xem trước **chạy thật** (tối đa 6 hình cùng lúc, cuộn thì tạm dừng, đóng hộp là gỡ hết) và đặt vào ô trống đầu tiên của tab. Menu ⋯ của clip nền động: **Cut · Đổi hiệu ứng… · Đổi tên · Xoá khỏi lưới** (không có Lặp/Tiếng). GO / Cut / soi trước đưa nền động lên LED như clip khác; ô đang chiếu tô đỏ, đang soi trước tô xanh. Lưới chỉ lưu id hiệu ứng + màu + tốc độ (không lưu file, không lưu mã vẽ); hiệu ứng không còn trong app thì ô ghi **Bị mất** và báo "Hiệu ứng này không còn trong app". Nền động không dùng bộ giải mã video nên **không tính vào trần video** của SMIX. Đã sửa kèm: ô clip nền động bị cao quá khổ và đè lên ô bên dưới (lớp `.th` của thẻ bài áp nhầm `aspect-ratio`). **Đã xong 19.5:** tuỳ chọn cho từng nền động, giấu sau mục **⚙ Tuỳ chọn…** trong menu ⋯ của ô (gập sẵn, chỉ nền động còn dùng được mới có): **Màu** (hộp chọn màu; nút **↺ Mặc định** về màu riêng của hiệu ứng và tốc độ 1×) · **Tốc độ** 0,2×–3× (thanh trượt, chỉnh được bằng ←/→, Home/End) · **Theo nhịp** (bật thì nền chớp sáng một lần mỗi nhịp theo đồng hồ BPM của SMIX; nhịp đầu ô nhịp chớp mạnh hơn, chớp tắt dần trong 0,4 giây, độ sáng thêm tối đa 24% nên không loá màn LED; đồng hồ nhịp dừng thì nền đứng yên). Lưu **tại chỗ**: giữ nguyên id và tên clip, đổi riêng một mục không làm mất mục khác, giá trị hỏng bị bỏ qua (giữ giá trị đang có), tốc độ ngoài khoảng bị ép về 0,2–3. Tắt Theo nhịp thì khoá `beat` bị gỡ khỏi dữ liệu nên clip cũ và id cũ giữ nguyên. Đổi xong **có tác dụng ở lần bấm GO kế tiếp** (nền đang chiếu giữ như cũ). Nhịp tới mọi cửa sổ qua kênh `kmix-beat`; cổng nhịp lọc thông báo lặp (đổi BPM giữa hai nhịp) nên mỗi nhịp chớp đúng một lần. **Đã xong 19.6:** test tổng cho cả 8 hiệu ứng (mỗi hiệu ứng chạy 2 giây × 4 bộ tuỳ chọn không lỗi, FPS ≥ 25; chuỗi lưới → Bàn LED → SMIX; Chromium thật 8 hiệu ứng × 3 bộ tuỳ chọn) + mục hướng dẫn "Nền động LED FX". Kiểm thử: `node scripts/fx-gen-test.js` · `node scripts/fx-clip-test.js` · `node scripts/fx-opts-test.js` · `node scripts/fx-all-test.js` · `node scripts/gd19-doc-test.js` · `node scripts/fx-gen-ui-test.js` · `node scripts/fx-clip-ui-test.js` · `node scripts/fx-opts-ui-test.js` · `node scripts/fx-all-ui-test.js` (cần Playwright)
- [x] GĐ20 (xong): Dự án (lưu / mở) — giải quyết "chép app sang máy khác thì mất file". **Đã xong 20.1:** `main/project.js` (logic thuần): file `*.ytp.json` = `{ v:1, name, savedAt, decks, clips, tplUser, tplEvent, kmix, ledMaps, media }`; **chỉ 6 khoá dữ liệu đó**, không kèm âm lượng, chuyển cảnh hay cài đặt khác. Lưu và mở đều đi qua đúng các hàm kiểm tra của bộ bài / lưới clip / mẫu / SMIX / Map LED. Mở chỉ nạp dữ liệu (không chạy gì trong file); quá **5 MB**, JSON hỏng, không phải dự án hoặc sai phiên bản thì từ chối; mục sai bị bỏ và đếm lại; id trùng trong file thì cấp id mới. Kiểm thử: `node scripts/project-test.js`. **Đã xong 20.2:** ⚙ của Bàn LED có nhóm **Dự án** (chỉ FULL/SMIX, không thêm nút ra ngoài): **Lưu dự án…** (hộp chọn nơi lưu, tự thêm đuôi `.ytp.json`, tên dự án = tên file, ghi nguyên tử nên file cũ không bao giờ bị ghi dở) và **Mở dự án…** (hộp xác nhận nói rõ số bộ bài/lá bài/clip/mẫu/Map LED và số mục sai sẽ bị bỏ; xác nhận xong mới thay dữ liệu). Chỉ từ cửa sổ chủ, **không có đường nào từ điện thoại**. Kiểm thử: `node scripts/project-io-test.js`, `node scripts/project-ui-test.js`. **Đã xong 20.3 (Gói media):** công tắc **Lưu kèm file nhạc/clip vào thư mục dự án** trong nhóm Dự án (mặc định TẮT, nhớ qua các lần mở app). Bật thì khi **Lưu dự án**, app chép các file nhạc/clip đang dùng vào thư mục **`media`** nằm cạnh file dự án (ví dụ `D:\Tiec\Cuoi.ytp.json` + `D:\Tiec\media\…`) rồi ghi đường dẫn **tương đối** (`media/ten-file.mp4`, `media: "relative"`). **Mang file `.ytp.json` cùng thư mục `media` sang máy khác (giữ chung một thư mục) rồi Mở dự án là không mất file**; chép tới thư mục khác cũng được, miễn hai thứ đi cùng nhau. Có **hộp tiến độ** (file thứ mấy, tên file, MB đã chép, thanh %) với nút **Huỷ** hoặc phím **Escape**; huỷ giữa chừng thì **xoá hết phần chép dở** (file `.part`, file mới chép, thư mục `media` nếu chính lần này tạo ra), **không ghi file dự án** (file dự án cũ còn nguyên). Mỗi file được chép ra `.part` rồi mới đổi tên nên không bao giờ có file media dở; file dự án chỉ được ghi SAU KHI chép xong. **Không ghi đè** file có sẵn trong `media`: trùng tên mà khác nội dung thì thành `ten (2).mp3`; lưu lần hai thì file nào đã có bản y hệt (cùng dung lượng và giờ sửa) được dùng lại, không chép lại. Kiểm tra chỗ trống ổ đĩa trước khi chép (không đủ thì báo, chưa chép gì). File nhạc/clip **không còn ở máy gốc** thì giữ đường dẫn cũ (ô hiện "Bị mất" như trước). Mở dự án có gói file chỉ nhận đúng dạng `media/<tên file>`: file dự án lạ có `..`, đường dẫn ổ đĩa hay `\` không thể trỏ ra ngoài thư mục media (bị bỏ và đếm vào "mục sai"). Kiểm thử: `node scripts/project-pack-test.js` (ghi thật vào thư mục tạm), `node scripts/project-pack-ui-test.js`. **Đã xong 20.4 (Hoàn tác mở dự án):** trước khi **Mở dự án** thay dữ liệu (sau khi bạn bấm xác nhận), app tự ghi **bản sao lưu** ra file **`project.backup.json`** nằm cạnh `settings.json`. File này chỉ chứa đúng **6 khoá dữ liệu** mà Mở dự án sẽ thay (bộ bài, lưới clip, mẫu của tôi, thông tin lễ cưới, SMIX, Map LED), **không có âm lượng, chuyển cảnh, mã điều khiển hay cài đặt khác**, nên hoàn tác không kéo lùi những thứ đó. Ghi bản sao lưu **không được** (ổ đĩa đầy, không có quyền ghi) thì app **không mở dự án** và báo rõ lý do, vì không có đường lùi thì không thay dữ liệu. Huỷ ở hộp xác nhận hoặc file dự án hỏng thì không sao lưu gì. Sau khi mở, trong ⚙ → **Dự án** hiện thêm mục **Hoàn tác mở dự án** (kèm tên dự án đã mở và giờ mở; **ẩn khi chưa có bản sao lưu**, còn nguyên cả khi tắt/mở lại app). Bấm vào sẽ hỏi xác nhận (mặc định là Huỷ), nói rõ số bộ bài/lá bài/clip/mẫu/Map LED sẽ khôi phục và **mọi thay đổi làm sau lúc mở sẽ mất**; xác nhận xong thì dữ liệu về **đúng như trước khi mở**, bản sao lưu bị xoá (không hoàn tác hai lần). Mở hai dự án liên tiếp thì hoàn tác chỉ lùi **một bước** (về trước lần mở gần nhất). Chỉ từ cửa sổ chủ, **không có đường nào từ điện thoại**. Kiểm thử: `node scripts/project-undo-test.js` (ghi thật xuống thư mục tạm), `node scripts/project-undo-ui-test.js`. **Đã xong 20.5 (Dự án gần đây + phím tắt):** ngay dưới Lưu/Mở trong ⚙ → **Dự án** có nhóm **DỰ ÁN GẦN ĐÂY** (tối đa **5** mục, mới nhất ở trên, mỗi mục hiện tên dự án và đường dẫn; **ẩn cả nhóm khi trống**). Bấm một mục là mở lại dự án đó (vẫn hỏi xác nhận và vẫn tự sao lưu để Hoàn tác như Mở dự án…, nhưng không phải chọn file). Lưu hoặc Mở thành công thì đường dẫn lên đầu danh sách; huỷ hoặc lỗi thì danh sách giữ nguyên. File không còn ở chỗ cũ thì báo và tự bỏ khỏi danh sách. Danh sách lưu trong cài đặt (`projectRecent`); app chỉ mở được đường dẫn **đang nằm trong danh sách** (không mở file tuỳ ý qua đường này). **Phím tắt:** `Ctrl+S` = Lưu dự án, `Ctrl+O` = Mở dự án, **chỉ ở FULL và SMIX** (KARAOKE giữ nguyên như cũ, không bắt phím). Không kích hoạt khi đang gõ vào ô nhập, khi đang có hộp thoại, hay khi bấm kèm Shift/Alt; phím `O` trơn vẫn là Fade Out như trước. Không có đường nào từ điện thoại. Kiểm thử: `node scripts/project-recent-test.js`, `node scripts/project-recent-ui-test.js`. **Đã xong 20.6 (Về mặc định):** ⚙ → nhóm **CÀI ĐẶT** → **Về mặc định** đưa **19 cài đặt** về như mới cài, chia 4 nhóm: âm thanh (mức hạ nhạc khi MC nói, fade vào/ra, khoá Master, loa ra, nghe trước), chuyển cảnh (Quick Play, thời gian FTB, ô T-Bar, tự K, Stinger), màn LED (cỡ canvas, Map LED đang dùng, cabinet test) và tuỳ chọn gói file khi lưu dự án. **Không bao giờ đụng** bộ bài, lưới clip, mẫu của tôi, thông tin lễ cưới, SMIX, danh sách Map LED, hàng đợi, yêu thích, thể loại, file nhạc trong máy, chế độ giao diện, mã ghép nối điện thoại; nhạc đang phát và âm lượng hiện tại cũng không đổi. Bấm **hai lần** (lần đầu nút đổi thành «Về mặc định? Bấm lần nữa», tự nhả sau 3 giây), rồi hộp xác nhận nêu rõ cái gì đổi và cái gì giữ; xác nhận xong app **ghi bản sao lưu `settings.backup.json` cạnh `settings.json` TRƯỚC**, ghi không được thì **không đặt lại**. Huỷ thì không đổi gì; đang toàn mặc định thì báo "không có gì để đặt lại" và không hỏi. Chỉ từ cửa sổ chủ, không có đường nào từ điện thoại. Kiểm thử: `node scripts/settings-reset-test.js`, `node scripts/settings-reset-ui-test.js`. **Đã xong 20.7 (Mở dự án có ô thiếu file):** ô clip hoặc lá bài mà file không còn trên máy **được giữ lại nguyên đường dẫn** (không bị tính là «mục sai», không bị bỏ), hiện **Bị mất** để gán lại file mà không phải dựng lại. Sau khi mở, thông báo nói rõ: «N ô đang thiếu file (giữ lại, hiện «Bị mất» để gán lại)», đứng sau số mục sai bị bỏ và trước gợi ý Hoàn tác; không có ô thiếu thì im lặng như cũ. Đếm lỗi không cản việc mở; Lưu và Hoàn tác không nhắc. Kiểm thử: `node scripts/project-missing-test.js`, `node scripts/project-missing-ui-test.js`. **Đã xong 20.8 (Tài liệu + kiểm thử tổng):** mục **Dự án (lưu / mở)** bên dưới, thay câu cũ về việc mang bộ bài sang máy khác ở mục Kịch bản bằng trỏ tới mục Dự án, và `node scripts/gd20-doc-test.js` (tài liệu không lệch code: số liệu, tên nút, danh sách test; không có nút mới ở thanh trên). **GĐ20 đã xong.**
- [ ] GĐ21 (tuỳ chọn, làm từng mục): **Long View đã xong 21L.1–21L.4** (xem mục **Long View** bên dưới): lớp phủ đếm ngược bài đang phát, mở bằng phím `L` / bấm vào thời gian ở khung phát / mục trong menu LED ▾, 30 giây cuối đổi cam và 10 giây cuối đỏ (tắt được trong ⚙), dùng được ở cả 3 chế độ, không gửi lệnh nào lên main. Kiểm thử: `node scripts/longview-test.js`, `node scripts/longview-open-test.js`, `node scripts/longview-warn-test.js`, `node scripts/longview-doc-test.js`, giao diện `node scripts/longview-ui-test.js`. Lần này cũng sửa menu ⚙ của Bàn LED: cửa sổ thấp thì menu **cuộn bên trong**, không còn tràn khỏi đầu cửa sổ (công tắc Long View nằm ở đầu menu). **Tự chạy đã xong** (dòng GĐ21A ngay bên dưới). **Ghi hình đã xong** (dòng GĐ21G ngay bên dưới). **Phát lại (Replay) đã xong** (dòng GĐ21R ngay bên dưới). **Phát trực tiếp đã xong** (dòng GĐ21P ngay bên dưới). Các mục khác của GĐ21 (phím tắt MIDI, mật khẩu điều khiển, cập nhật phần mềm...) chưa làm.
- [x] GĐ21A (xong): **Tự chạy** — cho các ô clip (hoặc cả một bộ bài Kịch Bản) lần lượt lên LED, tự sang mục kế (xem mục **Tự chạy** bên dưới). **21A.1** `main/autorun.js` (logic thuần): danh sách `autoRun = { items:[{clipId, sec}], fx, loop, shuffle }`, tối đa **50** mục, `sec` 0–600 giây, giá trị lạ ép về mặc định, `fx` dùng chung danh sách Quick Play (mặc định **Theo ô T-Bar**); `sec` > 0 giữ đúng số giây, `sec` = 0 thì video **chạy hết rồi sang mục kế**, ảnh/nền/mẫu **10 giây** (video đặt lặp vòng cũng 10 giây); hẹn giờ **bù trôi**; Sang mục kế và Dừng luôn dùng được, Dừng không để lại hẹn giờ mồ côi; clip mất file thì **bỏ qua và báo**, cả vòng không chạy được mục nào thì tự dừng. **21A.2** nối vào main (`main/autorunctl.js`): Bắt đầu / Dừng / Sang mục kế chỉ gọi được từ cửa sổ trên máy tính (điện thoại không có đường vào); video `0` giây chờ cửa sổ LED báo **chạy hết**; bài karaoke mới thì tự dừng (cùng quy tắc "Tự về Karaoke" của Bàn LED); ở KARAOKE không bắt đầu được; **MC đang bấm `M`** thì không Bắt đầu / Sang mục kế được, còn đang chạy thì đứng chờ tới khi MC thả (không bỏ mục). **21A.3** hộp thoại **Tự chạy…** trong menu LED ▾ (chỉ FULL), không thêm nút lên thanh trên. **21A.4** chạy cả **bộ bài Kịch Bản** bằng cùng bộ định thời (lá clip/tpl có ô **Giữ … giây** = `holdSec`). **21A.5** test tổng + hướng dẫn. Danh sách Tự chạy **không bị Về mặc định đụng tới**. Kiểm thử: `node scripts/autorun-test.js`, `node scripts/autorun-main-test.js`, `node scripts/autorun-dlg-test.js`, `node scripts/autorun-deck-test.js`, `node scripts/autorun-doc-test.js`; giao diện `node scripts/autorun-ended-ui-test.js`, `node scripts/autorun-dlg-ui-test.js`, `node scripts/autorun-deck-ui-test.js`.
- [x] GĐ21G (xong): **Ghi hình** — ghi **cửa sổ LED** kèm tiếng đang ra loa thành file video (xem mục **Ghi hình** bên dưới). **21G.1** nguồn capture dùng chung (`main/capture.js` + `renderer/capture.js`; chỉ chụp đúng cửa sổ TV theo `getMediaSourceId`, "cổng" 10 giây dùng một lần, cũng là nguồn cho Replay sau này = 21R.1). **21G.2** bộ ghi (`main/recorder.js` + `renderer/recorder.js`: MP4 `avc1` nếu có, không thì **WebM**; mảnh **1 giây** nối thẳng vào file, RAM không phình; tên file do main đặt, không ghi đè; mất luồng / đầy ổ / lỗi bộ ghi thì **giữ phần đã ghi**; hộp bị tải lại thì sau **15 giây** tự đóng file). **21G.3** cài đặt `Settings.rec = { mbps, cutMin, dir }` (chất lượng **1–50** Mbps mặc định **8**, tự cắt **0–240** phút mặc định **30**, thư mục mặc định `Videos\Youtube Player` chỉ đổi qua hộp chọn thư mục của main) + **tự cắt file** (recorder mới chạy ngay trên cùng luồng, chỗ nối hụt vài khung hình). **21G.4** hộp thoại **LED ▾ → Ghi hình…** (chỉ FULL, không thêm nút lên thanh trên), nhãn thời gian/dung lượng, 3 cảnh báo; rời FULL thì tự dừng. **21G.5** test tổng + hướng dẫn. Cài đặt Ghi hình **không bị Về mặc định đụng tới** và **không đi theo file Dự án**; điện thoại không có đường vào. ⚠️ WebM không có mục lục tua. Kiểm thử: `node scripts/capture-test.js`, `node scripts/capture-src-test.js`, `node scripts/recorder-test.js`, `node scripts/recorder-src-test.js`, `node scripts/recconf-test.js`, `node scripts/reccut-test.js`, `node scripts/recui-test.js`, `node scripts/rec-doc-test.js`; giao diện `node scripts/capture-ui-test.js`, `node scripts/recorder-ui-test.js`, `node scripts/reccut-ui-test.js`, `node scripts/recui-dlg-ui-test.js`.
- [x] GĐ21R (xong): **Phát lại (Replay)** — ghi liên tục vài chục giây gần nhất của **màn LED** vào RAM và **chiếu lại chậm** lên LED (xem mục **Phát lại** bên dưới). **21R.1** nguồn capture dùng chung (= 21G.1, owner `replay`). **21R.2** `renderer/replaybuf.js`: **mỗi đoạn 2 giây một `MediaRecorder` riêng** (đoạn tự đầy đủ, phát được một mình), giữ `ceil(bufSec/2)` đoạn gần nhất, trần RAM **256 MB**, tắt là **giải phóng ngay**; `select` làm tròn lên theo đoạn, mốc quá cũ bị từ chối. **21R.3** hộp **LED ▾ → Phát lại…** (chỉ FULL, không thêm nút lên thanh trên) + `Settings.replayBufSec` (**10–60**, mặc định **30**) và `replayRate` (**0,25 / 0,5 / 0,75 / 1**, mặc định **0,5**) + tick bật bộ đệm (mặc định TẮT, không nhớ) + chỉ số "Đã có trong bộ đệm" + 4 nút; rời FULL thì tự tắt. **21R.4** lệnh `replayPlay` / `replayStop` (kênh `mixer` {type:'replay'} chỉ tới cửa sổ TV, tối đa **31** đoạn) + `renderer/replaylayer.js` (lớp `#replaybox` trên hộp clip / SMIX, dưới FTB / Stinger / FX, video **tắt tiếng**, hết thì tự ẩn và hiện lại hình cũ, thu hồi hết URL của Blob). **21R.5** test tổng + hướng dẫn. Quyết định: bộ đệm **chỉ trong RAM**, tick bật **không lưu**, điện thoại **không có đường vào**, cài đặt Phát lại **không đi theo file Dự án** và **không bị Về mặc định xoá**, **không đụng nhạc và hàng đợi** (R11). Kiểm thử: `node scripts/replaybuf-test.js`, `node scripts/replaybuf-src-test.js`, `node scripts/replayconf-test.js`, `node scripts/replayui-test.js`, `node scripts/replaycmd-test.js`, `node scripts/replaylayer-src-test.js`, `node scripts/replay-doc-test.js`; giao diện `node scripts/replaybuf-ui-test.js`, `node scripts/replay-dlg-ui-test.js`, `node scripts/replaylayer-ui-test.js`.
- [x] GĐ21P (xong): **Phát trực tiếp** (YouTube Live), chia 5 bước. **21P.1 xong:** `main/liveconf.js` + `Settings.live = { kbps, fps, ffmpeg, keyEnc }` (tốc độ **500–20000** kbps mặc định **4500**, fps 24/25/30/50/60 mặc định **30**, `ffmpeg.exe` chỉ chọn qua hộp thoại của main) + **khoá luồng bí mật**: mã hoá bằng `safeStorage` (Electron), **không bao giờ lưu chữ rõ** (máy không mã hoá được thì từ chối lưu), không trả về giao diện, không đi qua `methods`/IPC, không vào log, không vào file Dự án, điện thoại không có đường vào; khoá chỉ nhận chữ/số/`-`/`_`; máy chủ cố định `rtmp://a.rtmp.youtube.com/live2`; đang phát thì khoá đổi khoá/ffmpeg. 6 lệnh `getLive/setLive/liveSetKey/liveClearKey/livePickFfmpeg/liveResetFfmpeg`; chưa có nút/hộp. Kiểm thử: `node scripts/liveconf-test.js`. **21P.2 xong:** `main/livecmd.js` — tìm ffmpeg (file đã chọn > `bin\` > PATH; file đã chọn mà mất thì báo, không âm thầm dùng cái khác), kiểm tra có **libx264 + aac** (`liveCheck`), dựng dòng lệnh: WebM qua stdin → H.264 `veryfast` CBR theo kbps, thu nhỏ ≤ **1920×1080** (nguồn nhỏ hơn thì giữ nguyên), khung chính **mỗi 2 giây**, AAC 128k (nguồn không có tiếng thì thêm tiếng im lặng), khoá luồng chỉ là phần tử cuối của dòng lệnh và luôn bị che khi ghi log; đọc tiến độ (`speed`) và phân loại lỗi ffmpeg ra tiếng Việt. ⚠️ Không dùng `-fflags nobuffer` (làm rơi khung chính đầu qua pipe). Kiểm thử: `node scripts/livecmd-test.js` (có đoạn chạy ffmpeg thật nếu máy có). **21P.3 xong:** `main/livesink.js` + `renderer/livestream.js` — bộ phát: MediaRecorder **WebM vp8+opus** (1 giây/mảnh) → `stdin` của ffmpeg; trạng thái connecting → live, đọc `speed` để báo máy chậm; **chưa từng lên sóng mà hỏng thì dừng ngay và báo lý do**, đã lên sóng rồi mới rớt thì **nối lại tối đa 5 lần** (2·4·8·15·30 giây, ffmpeg mới nhận đầu WebM mới); dồn quá 16 MB thì dừng (`overflow`); Dừng = đóng stdin cho ffmpeg tự kết thúc (quá 4 giây thì dừng cứng); bảng điều khiển ngừng gửi 15 giây thì tự dừng; khoá luồng bị che ở mọi chuỗi. Sửa luôn ở 21P.2: nguồn nhỏ hơn 1080p **không bị phóng to**. 5 lệnh `liveStart/liveChunk/liveStop/liveState/liveLog` (điện thoại không có đường vào), chưa có nút/hộp. Kiểm thử: `node scripts/livesink-test.js`, `node scripts/livestream-test.js`; giao diện (Chromium + ffmpeg thật) `node scripts/livestream-ui-test.js`. **21P.4 xong:** hộp **"Phát trực tiếp…"** ở menu LED ▾ (`#ledSysLive`, chỉ FULL, không thêm nút lên thanh trên; `openLiveDialog` ở `dashboard.js` + logic thuần `renderer/liveui.js`): nhãn trạng thái (Đang dừng · Đang kết nối tới YouTube… · ● ĐANG PHÁT 1:15 · Mất kết nối, đang nối lại (lần k/5)), ô **Khoá luồng** kiểu mật khẩu + **LƯU KHOÁ** / **Xoá khoá** (ô xoá NGAY khi gửi, khoá không vào DOM / thông báo / log, chỉ đi qua `liveSetKey`), **Chất lượng** 0,5–20 Mbps (ước tính dữ liệu tải lên mỗi giờ), **Khung hình** 24/25/30/50/60, **ffmpeg** (Chọn… / Tự tìm / Kiểm tra: có H.264 + AAC không), dòng số liệu (khung/giây, kbps, tốc độ mã hoá) + cảnh báo máy mã hoá chậm, nút **BẮT ĐẦU PHÁT ↔ DỪNG PHÁT**, 3 cảnh báo cố định (+1 khi máy không có tiếng loopback). Đang phát thì khoá ô khoá luồng / ffmpeg; Mbps / khung hình đổi được nhưng áp dụng từ lần phát sau; đóng hộp không dừng phát; rời FULL thì tự dừng; chưa có khoá thì không xin luồng. Kiểm thử: `node scripts/liveui-test.js`, giao diện `node scripts/liveui-dlg-ui-test.js` (Chromium thật, ffmpeg giả). **21P.5 xong:** test tổng `scripts/live-doc-test.js` (đối chiếu hằng số main / giao diện / hướng dẫn, khoá luồng không lọt ra ngoài, không nút mới ở thanh trên, điện thoại không có đường vào, đủ test trong `check` và `check:ui`) + mục **Phát trực tiếp** trong hướng dẫn. **GĐ21P (Phát trực tiếp) xong.**
- Giai đoạn nâng cấp U (`plan_updater_v2.md`):
  - [x] U1 Cài đặt
  - [x] U2 Dự án & xuất màn hình
  - [x] U3 Thanh trạng thái & Thông tin
  - [x] UX Giao diện theo tầng
  - [x] U4 Lớp SMIX
  - [x] U5 Cánh gà
  - [x] U6 Mapping lớp
  - [x] U7 Map LED (bỏ U7.10 tuỳ chọn)
  - [x] U8 Cài đặt nguồn clip
  - [x] U9 Video FX
  - [x] U10 Thư viện/Camera/Trim/Browser
  - [x] U11 LED FX
  - [x] U12 Mẫu & font
  - [x] U13 Cắt đoạn & Đã hát
  - [x] U14 Phát trực tiếp/MP4
  - [x] U15 TV 2
  - [x] U16 Remote
  - [x] U17 Phím tắt
  - [x] U18 GPU
  - [x] U19 Zoom, Chat, Hỗ trợ
  - [x] U20 Cập nhật
  - [x] U21 Bản quyền
  - [ ] U22 Nghiệm thu (U22.2 tài liệu đã xong; U22.1 còn đỏ 2 bài FPS nhóm «Tia tâm»)
  - Còn mở: U21.1c dùng thử có đăng ký (cần chốt số ngày, nơi nhận) · U23.4 đã xong (chưa chạy trên runner); U22.1 chờ đo FPS nhóm «Tia tâm» trên Windows thật.

## Chạy thử khi phát triển
`npm install`, `npm run check` (kiểm tra nền, gồm cả test bộ bài, tải sẵn và chế độ giao diện), `npm start`. Test giao diện (cần Playwright): `npm run check:ui`. Cần đặt `yt-dlp.exe` và `deno.exe` vào thư mục `bin/` để lấy link video.

## Phím tắt và chuột (thay cho remote TV)
| Thao tác | Tác dụng |
|---|---|
| Click / **Enter** trên bài | Thêm vào hàng đợi (nếu chưa phát gì thì phát ngay) |
| **Shift**+click / Shift+Enter | Ưu tiên: đưa lên đầu hàng đợi |
| **Chuột phải** / giữ Enter / phím Menu | Thêm bài vào Yêu thích (trong mục Yêu thích: xoá) |
| Click bài ở hàng đợi | Phát ngay · chuột phải hoặc Delete: xoá khỏi hàng đợi |
| Chuột phải / Delete trên thể loại | Xoá thể loại (có hộp xác nhận, mặc định "GIỮ LẠI") |
| Mũi tên | Di chuyển giữa các ô |
| **F** hoặc **I** hoặc nút ⛶ | Phóng to video · bất kỳ phím/chuột nào: thu nhỏ |
| Space / phím Play-Pause | Tạm dừng / phát · Media Next: bài tiếp |
| **M** (giữ) / nút "MC nói" | Nhạc nhỏ lại khi MC nói, thả ra nhạc trở lại · bấm nhanh phím M (dưới 0,35 giây) = bật/tắt |
| **O** / nút "Fade out" | Nhạc nhỏ dần rồi dừng · bấm lại giữa chừng để huỷ · bấm Phát thì nhạc vào lại từ từ |
| **W** / nút "Chữ Chào Mừng" | Đang hiện chữ thì ẩn · chưa hiện thì hiện lại chữ gần nhất (chưa có thì mở hộp soạn chữ) |
| Ctrl+←/→ | Lùi/tua 10 giây · `+`/`-`: âm lượng · `/`: ô tìm kiếm · F11: toàn màn hình cửa sổ |
| **V** hoặc **chuột phải** vào thanh âm lượng | Mở/đóng popup **Master âm thanh** (xem mục "Master âm thanh, Loa ra và nghe trước") |
| **L** hoặc bấm vào số thời gian ở khung phát | Mở/đóng **Long View**: số đếm ngược lớn cho bài đang phát (xem mục "Long View"). Cả 3 chế độ; **Esc** hoặc ✕ để đóng |

Tự phóng to sau 5 giây không thao tác (đổi trong Cài đặt), 5 giây cuối đếm ngược 5→0.
Tìm bằng giọng nói: nút micro thử dùng nhận dạng giọng nói của Chromium; nếu máy không hỗ trợ sẽ báo và bạn gõ hoặc dùng điện thoại.

## Chữ chào mừng (đám cưới, sinh nhật, thôi nôi...)
Bấm nút **Chữ Chào Mừng** ở cột trái (hoặc phím **W**) để mở hộp soạn chữ:
1. Gõ chữ vào ô (tối đa 3 dòng, Enter xuống dòng). Khung xem trước phía trên cho thấy chữ sẽ trông thế nào.
2. Chọn **màu**, **cỡ chữ** (5 mức, tự thu nhỏ nếu chữ dài), **vị trí** (giữa/trên/dưới) và **tự ẩn sau** (giữ đến khi ẩn, hoặc 10 giây đến 2 phút).
3. Bấm **HIỆN LÊN MÀN HÌNH** (hoặc Ctrl+Enter): chữ hiện trên cửa sổ TV/HDMI và cả khung phát trên laptop. Bấm **ẨN CHỮ** hoặc phím **W** để tắt.
4. **LƯU MẪU** để dùng lại (tối đa 30 mẫu, có sẵn vài mẫu). Bấm một mẫu ở cột trái để nạp vào ô soạn; **XOÁ MẪU** bấm hai lần để xác nhận.
Chữ vẫn hiện nếu cắm HDMI giữa chừng, và không làm mất tiếng hay video đang phát.

## Nhạc & video có sẵn trong máy (không cần mạng)
Bấm nút **Nhạc Trong Máy** ở cột trái:
1. **+ Thêm thư mục…** chọn nơi chứa nhạc (app quét cả thư mục con, tối đa 5000 bài, quét lại mỗi lần mở hộp) hoặc **+ Thêm file…** chọn từng file. Thư viện được nhớ cho lần sau.
2. Gõ vào ô lọc để tìm theo tên bài hoặc tên thư mục (gõ không dấu vẫn tìm được).
3. Mỗi bài có **▶ Phát ngay** và **+ Hàng đợi**; nút **THÊM TẤT CẢ VÀO HÀNG ĐỢI** thêm tối đa 200 bài (đúng thứ tự tên file, nên đặt tên 01, 02, 03... để chạy theo kịch bản).
4. **Kéo thả** file hoặc thư mục vào cửa sổ app ở bất kỳ lúc nào: app nhớ vào thư viện và cho vào hàng đợi (nếu đang rảnh thì bài đầu phát ngay).
Bài trong máy nằm chung hàng đợi với bài YouTube, dùng chung nút MC hạ nhạc, fade vào/ra, tua, âm lượng và xuất HDMI. Nhạc không có hình (mp3...) hiện nền nốt nhạc kèm tên bài. Điện thoại vẫn thấy hàng đợi nhưng không duyệt được thư viện này.

**Phát ngay một video / bài nhạc:** trong cửa sổ **Nhạc Trong Máy**, bấm **▶ Chọn & phát ngay…**, chọn file là phát liền (không cần thêm vào thư viện). Với file đã có trong thư viện thì bấm **▶ Phát ngay** ở dòng đó. Kéo thả file vào cửa sổ cũng phát ngay nếu đang rảnh. Video (mp4, mkv...) phát bằng chính hình của nó.

**Hình nền / video nền khi phát nhạc không có hình (mp3...):** ở thanh **Nền khi phát nhạc** trong cùng cửa sổ, bấm **🖼 Chọn hình…** (jpg, png, webp, gif, bmp) hoặc **🎞 Chọn video…** (mp4, webm, mkv, mov, m4v). Video nền tắt tiếng và lặp lại. Dòng video trong thư viện có nút **Làm nền** để dùng luôn. Nền hiện trên cả cửa sổ máy tính và màn hình lớn, đổi được ngay khi đang phát; **Bỏ nền** để về nền tím có nốt nhạc. Nền chỉ dùng cho nhạc không có hình, không ảnh hưởng video và bài YouTube. Nên dùng file nền dưới vài chục MB cho nhẹ máy.
Định dạng phát được: mp3, m4a, aac, wav, flac, ogg, opus · mp4, m4v, mov, webm, mkv. **Không phát được** wma, avi, wmv, flv (hãy đổi sang mp3 hoặc mp4). Video mkv/mov dùng codec lạ (HEVC, AC3, DTS) có thể báo lỗi và app tự chuyển bài kế. Nếu file bị xoá hoặc rút ổ đĩa, app báo lỗi rồi chuyển bài.

## Tải sẵn về máy (phát không cần mạng)
Bấm nút **Tải Sẵn Về Máy** ở cột trái. Dùng khi hội trường không có Wi-Fi hoặc mạng yếu: tải trước ở nhà, đến nơi phát từ file.
1. Chọn phạm vi: **Yêu thích**, **Hàng đợi** hoặc từng **Bộ bài** (mỗi dòng ghi "đã tải x/y"). Bấm **Tải phần còn thiếu** / **Tải về**: app chỉ tải bài chưa có, tải lần lượt từng bài, hiện phần trăm, tốc độ, thời gian còn lại. Bài lỗi tự thử lại một lần bằng cách khác; còn lỗi thì hiện lý do và có nút xoá dòng.
2. **Kiểu tải**: *Hình + tiếng* (video) hoặc *Chỉ tiếng* (m4a, nhẹ, hợp khi chỉ cần nhạc). Bấm nút trên từng dòng để huỷ bài đó hoặc xoá dòng lỗi, hay dùng **Huỷ tất cả**, **Xoá dòng đã xong** để dọn danh sách.
3. **Thư mục lưu**: mặc định `Nhạc\SLED Control Center` (máy đã có `Nhạc\Youtube Player` thì dùng tiếp) (thư mục Music của Windows). Bấm **Đổi thư mục…** để đổi, **Mặc định** để quay lại, **Quét lại** nếu bạn tự chép/xoá file, **Mở thư mục** để xem file.
4. Bài đã tải có nhãn **⬇ Đã tải** trên thẻ bài, Yêu thích, hàng đợi và trên điện thoại. Khi phát, app tự dùng file trong máy; nếu file mất, hỏng hoặc đứng hình thì chuyển sang phát trực tuyến tiếp từ chỗ đang nghe (cần có mạng).
5. Tên file dạng `Tên bài [mã video].mp4`. **Đừng xoá hay sửa phần `[mã video]`**, vì app dựa vào mã này để biết bài nào đã tải. Đổi phần tên trước dấu `[` thì không sao.
6. Trong lúc hộp tải đang mở, phím tắt tạm tắt và kéo thả file nhạc bị chặn (app có báo); đóng hộp rồi hãy thả file.

**Về ffmpeg (chất lượng hình):** yt-dlp cần ffmpeg để ghép hình và tiếng của video chất lượng cao. Nếu không có ffmpeg, app chỉ tải bản gộp sẵn của YouTube, thường chỉ **360p**, và hộp thoại hiện lời nhắc màu vàng. Chế độ *Chỉ tiếng* không bị ảnh hưởng. Có hai cách có ffmpeg:
- **Đóng gói sẵn trong .exe**: khi bấm *Run workflow* trên GitHub, tích ô **bundle_ffmpeg**. File .exe nặng thêm khoảng 100 MB. Mặc định không tích.
- **Tự thêm**: đặt `ffmpeg.exe` vào thư mục `bin` cạnh `yt-dlp.exe` (hoặc cài ffmpeg vào PATH của Windows).

## Hiệu ứng âm thanh riêng (vỗ tay, reo hò, lời mời cô dâu chú rể...)
Bấm nút **Hiệu Ứng Riêng** ở cột trái để mở bảng quản lý (tối đa 40 nút):
1. **+ Thêm file…** chọn một hoặc nhiều file âm thanh, hoặc **kéo thả** file vào cửa sổ khi bảng đang mở (lúc này file thả vào thành hiệu ứng, không vào hàng đợi nhạc). Chỉ nhận file âm thanh (mp3, m4a, wav, flac, ogg, opus, aac); video, thư mục và file đã có sẵn trong bảng sẽ bị bỏ qua và app báo số file bị bỏ.
2. Mỗi hiệu ứng có: tên (gõ rồi Enter, tối đa 24 ký tự), biểu tượng (bấm vào ô emoji để chọn hoặc gõ emoji riêng), **thanh âm lượng riêng** (thả ra là tự nghe thử ở mức đó), **▶ nghe thử**, đổi chỗ bằng **▲ ▼** hoặc kéo **≡**, và **✕ xoá** (bấm hai lần liên tiếp mới xoá; chỉ xoá nút, không xoá file trên máy).
3. **■ Dừng hết** dừng mọi hiệu ứng đang phát, trên cả TV và máy tính.
4. Nghe thử luôn phát trên máy tính này, kể cả khi đang xuất ra TV. File bị xoá hoặc di chuyển sẽ hiện tên màu đỏ và không nghe thử được.
5. **Trên điện thoại remote:** bấm nút **Bộ sưu tập** (mặt cười), khung **Âm thanh của bạn** hiện phía trên các hiệu ứng cổ vũ. Bấm nút nào là phát trên TV (hoặc trên máy tính nếu không xuất TV), nút đỏ **■ Dừng hết** dừng mọi hiệu ứng. Chưa thêm hiệu ứng nào thì khung này ẩn. Mỗi lần mở Bộ sưu tập, điện thoại tự lấy lại danh sách mới nhất từ máy tính; file bị xoá thì nút mờ đi, bấm vào sẽ báo. Điện thoại chỉ thấy tên, biểu tượng và bấm phát, không xem được đường dẫn file. Tối đa 10 hiệu ứng mỗi giây từ tất cả điện thoại cộng lại, bấm dồn quá mức thì bị bỏ bớt.
6. **Phím tắt 1–9 trên máy tính:** bấm số **1** phát hiệu ứng đầu tiên trong bảng, **2** là hiệu ứng thứ hai... đến **9** (số thứ tự hiện cạnh mỗi hàng trong bảng quản lý, đổi chỗ hàng là đổi phím). Phím này chạy cả khi đang phóng lớn video và không làm thoát phóng lớn; tên hiệu ứng hiện ở giữa dưới màn hình cho MC biết đã bấm trúng. Giữ phím không phát lặp. Không chạy khi đang gõ ô tìm kiếm, khi đang mở một hộp thoại, hoặc khi giữ Shift/Ctrl/Alt. Phím tắt này là của cửa sổ máy tính; điện thoại dùng nút bấm.
7. **Tự hạ nhạc khi hiệu ứng phát:** bấm nút **Tự hạ nhạc khi hiệu ứng phát** ở đầu bảng (hoặc trong **Cài đặt**). Khi bật, nhạc nền nhỏ lại ngay lúc hiệu ứng bắt đầu và trở lại từ từ khi hiệu ứng cuối cùng hết (hoặc bấm Dừng hết). Mức hạ dùng chung với nút MC (**Nhạc hạ còn khi MC nói**, chỉnh trong Cài đặt). Mặc định **TẮT**. Áp dụng cho cả hiệu ứng bấm từ điện thoại. Nút MC vẫn riêng: MC đang giữ thì hiệu ứng hết nhạc vẫn nhỏ. Nếu cửa sổ TV bị đóng đột ngột lúc hiệu ứng đang chạy, nhạc tự trở lại sau tối đa 3 phút. Nghe thử (▶) không hạ nhạc.

## Kịch bản (bộ bài cho từng buổi tiệc)
**Bộ bài** là một buổi tiệc (ví dụ "Đám cưới 20/12", tối đa 30 bộ). **Lá bài** là một việc cần làm trong buổi đó (ví dụ "Cắt bánh", tối đa 60 lá mỗi bộ). Mỗi lá thuộc một trong 5 loại: **hiệu ứng riêng**, **nhạc/video trong máy**, **bài YouTube**, **chữ chào mừng**, **Clip LED** (đưa clip trong lưới Bàn LED lên màn LED, xem mục "Lưới clip 12 ô"); hoặc là **ô trống** (có tên nhưng chưa gán nội dung).
1. **Soạn bộ bài:** bấm nút **Kịch Bản** ở cột trái (dưới Hiệu Ứng Riêng). Bên trái là danh sách bộ bài, bên phải là các lá bài. Tạo bộ mới, hoặc tạo từ **mẫu dựng sẵn** (Đám cưới, Sinh nhật, Thôi nôi: các ô Đón khách → Cắt bánh → Mời rượu... chỉ việc gán nhạc). Đổi tên, đổi biểu tượng, **nhân bản** cả bộ, đổi chỗ bằng kéo **≡**, và **✕ xoá** (bấm hai lần liên tiếp mới xoá).
2. **Thêm lá bài:** chọn từ bảng hiệu ứng, thư viện nhạc trong máy, bài Yêu thích hoặc mẫu chữ chào mừng. Nút **Lưu hàng đợi hiện tại thành bộ bài** rất tiện khi bạn đã xếp nhạc xong. Ô trống thì bấm **Gán nội dung…** để gán sau. Nhạc có hai kiểu: **phát ngay** hoặc **vào hàng đợi**.
3. **Nạp cả bộ vào hàng đợi:** bấm **Nạp cả bộ vào hàng đợi** (cạnh **+ Thêm lá bài…**) để lấy các lá nhạc trong máy và YouTube theo đúng thứ tự lá bài; hiệu ứng, chữ và ô trống được bỏ qua; bài trùng hoặc đã có trong hàng đợi chỉ thêm một lần. App báo kết quả ở dòng trạng thái (đã nạp mấy bài, mấy bài thiếu file, hàng đợi đầy...).
4. **Chế độ dùng khi buổi tiệc diễn ra:** bấm **▶ Dùng bộ này**, các lá hiện thành lưới nút lớn. Bấm một lá để chạy lá đó (bấm lại sẽ chạy lại). Phím **Space** hoặc **Enter** chạy lá kế tiếp, giống clicker của MC: lá chưa chạy và dùng được, bỏ qua ô trống và lá bị mất file. Lá đã chạy được đánh dấu, nút **Đặt lại** xoá dấu để chạy lại từ đầu. Dấu "đã chạy" của mỗi bộ được giữ riêng và nhớ cả khi tắt mở app giữa buổi. Phím 1–9 vẫn dành cho hiệu ứng riêng, nên lá bài chỉ dùng Space/Enter và chuột.
5. **Trên điện thoại remote:** hàng nút phụ có nút **Kịch bản**. Bấm vào sẽ mở bộ đang dùng trên máy tính (chỉ có một bộ thì mở luôn; không thì chọn trong danh sách). Có nút lớn **▶ Kế tiếp: tên lá** và lưới các lá bài: lá kế tiếp có viền vàng, lá đã chạy mờ kèm dấu ✓, ô trống và lá mất file bị mờ. Dấu "đã chạy" đồng bộ hai chiều với máy tính (điện thoại tự cập nhật mỗi 3 giây). **Đặt lại** phải bấm hai lần trong 3 giây. Điện thoại chỉ thấy tên, biểu tượng, loại và trạng thái của lá, không xem được đường dẫn file hay nội dung chữ. Tối đa 5 lần chạy mỗi giây từ tất cả điện thoại cộng lại; riêng **Kế tiếp** cách nhau ít nhất 0,5 giây để bấm đúp không nhảy cóc một lá.
6. **Khi có sự cố:** lá bị mất file (xoá file, rút ổ đĩa) hoặc trỏ tới hiệu ứng đã bị xoá sẽ ghi **Bị mất** (đỏ trong chế độ dùng) và báo khi bấm, không đánh dấu đã chạy; cắm lại ổ đĩa thì lá dùng được trở lại. Hàng đợi đầy thì lá nhạc không chạy và không bị đánh dấu, hết đầy bấm lại được. Xoá một hiệu ứng ở bảng Hiệu Ứng Riêng không xoá lá bài đang dùng nó, lá chỉ báo mất.
7. **Lưu ý:** bộ bài lưu đường dẫn tuyệt đối tới file nhạc (giống thư viện nhạc trong máy). Chép app sang máy khác thì các lá nhạc sẽ báo mất file; muốn mang bộ bài sang máy khác (kèm cả file nhạc) thì dùng **Dự án** (mục **Dự án (lưu / mở)** bên dưới).

## Xuất ra màn hình lớn (HDMI / máy chiếu)
1. Mở app, rồi cắm HDMI. Nhấn **Win + P** và chọn **Mở rộng (Extend)**. Không chọn "Nhân đôi" (Duplicate) vì khi đó Windows chiếu nguyên màn hình laptop và app không điều khiển được.
2. App tự mở một cửa sổ toàn màn hình trên màn hình lớn, **chỉ chứa video** (không có 3 cột). Giao diện đầy đủ ở lại trên laptop.
3. Khung phát nhỏ trên laptop vẫn chạy song song (tắt tiếng, tự đồng bộ với màn lớn) và ghi "ĐANG XUẤT RA TV". Tiếng phát ra màn lớn.
4. Rút HDMI: cửa sổ TV tự đóng, bài đang phát tiếp tục trên laptop (có tiếng), không mất vị trí.
5. Cài đặt → "Xuất ra màn hình ngoài (HDMI)": TỰ ĐỘNG / TẮT.

Nếu tiếng không ra TV: vào Cài đặt âm thanh của Windows, đặt thiết bị HDMI (tên TV/Display Audio) làm thiết bị phát mặc định.
Cửa sổ TV không cướp phím của laptop; khi đang xuất ra TV, video trên laptop không tự phóng to.

## MC nói (tự hạ nhạc) và Fade vào/ra
- **MC nói**: nhạc hạ nhanh (0,3 giây) xuống mức đã chọn (mặc định 20%), thả ra thì nhạc lên lại từ từ (0,8 giây). Dùng được trên máy tính (phím **M** hoặc nút) và trên điện thoại (nút "MC nói" ở dưới cùng, **giữ** để nói, **bấm nhanh** để bật/tắt, nút sáng màu vàng khi đang hạ nhạc).
- Nếu quên nhả nút giữ (điện thoại hết pin, mất Wi-Fi...), sau 45 giây app tự trả nhạc lại. Khi MC nói lâu hơn thì điện thoại/máy tính tự gửi tín hiệu "vẫn đang giữ" nên không bị ngắt giữa chừng.
- Đang hạ nhạc mà chuyển bài thì bài mới cũng vào ở mức đã hạ.
- **Nhạc vào dần**: đầu mỗi bài âm lượng nhích từ 0 lên (mặc định 2 giây; chỉnh 0–5 giây hoặc tắt).
- **Fade out** ("Tắt dần" trên điện thoại): nhạc nhỏ dần trong 4 giây (chỉnh 2–10 giây) rồi tạm dừng. Bấm lại trong lúc đang tắt dần để huỷ. Bấm Phát thì bài vào lại từ im lặng.
- Chỉnh ở **Cài đặt** trên máy tính: "Nhạc hạ còn khi MC nói", "Nhạc vào dần đầu mỗi bài", "Thời gian fade out khi bấm nút".
- Âm lượng chính (nút +/-) và mức hạ nhạc nhân với nhau: âm lượng 50% khi MC nói ở mức 20% thì ra 10%.
- Kiểm thử: `node scripts/check.js` (logic) · `node scripts/mc-player-test.js` và `node scripts/mc-ui-test.js` (cần Playwright, kiểm tra âm lượng thật trong Chromium và giao diện).

## Hiệu ứng từ điện thoại
Nút "Cổ vũ" trên remote điện thoại (76 hiệu ứng: thả tim, pháo giấy, pháo hoa, rồng, cá voi...) và tin nhắn chữ chạy sẽ hiện phủ lên video.
Khi đang xuất ra màn hình lớn thì hiệu ứng chạy trên màn lớn (không chạy trùng ở laptop).
Ghi chú: bản Android không có dòng chữ "Tiếp theo" chạy trên màn hình nên bản Windows cũng không có.

## Chế độ làm việc (KARAOKE · FULL · SMIX)
Thanh trên cùng có một nút **Chế độ** (ghi chế độ đang dùng). Bấm vào để chọn:
| Chế độ | Dùng để | Hiện nay |
|---|---|---|
| **KARAOKE** (mặc định) | Chỉ tìm và chọn bài để hát | Giao diện y như các bản trước |
| **FULL** | Karaoke + hình LED | Có ngăn **Bàn LED** ở đáy màn hình (xem mục "Bàn LED" bên dưới) |
| **SMIX** | Nhiều lớp, nhiều vùng LED | Có nút **Mở SMIX** ở thanh trên, mở cửa sổ SMIX riêng (xem mục "SMIX" bên dưới) |

- **Nguyên tắc:** người dùng cũ cập nhật xong vẫn thấy KARAOKE giống hệt trước (chỉ hơn đúng nút "Chế độ"). Mọi thứ thuộc về LED sau này chỉ hiện ở FULL hoặc SMIX, ẩn hoàn toàn ở KARAOKE.
- **Bàn phím:** Enter mở menu (con trỏ nằm ở chế độ đang dùng) · ↑/↓ chuyển mục (chạy vòng), Home/End về mục đầu/cuối · Enter hoặc Space chọn · Escape đóng và trả con trỏ về nút "Chế độ" · bấm ra ngoài cũng đóng.
- **Đổi chế độ không đụng vào nhạc:** bài đang hát vẫn chạy, bài đang tạm dừng vẫn dừng đúng chỗ, hàng đợi, âm lượng và màn hình TV (LIVE / chờ / đen) giữ nguyên. Đổi chế độ chỉ đổi giao diện.
- **Nhớ chế độ:** tắt mở lại app thì vào đúng chế độ đã chọn (lưu trong `settings.json`, khoá `uiMode`). File lưu bị hỏng hoặc có giá trị lạ thì về KARAOKE. Hàng đợi vẫn khôi phục theo tuỳ chọn khôi phục hàng đợi như cũ, không liên quan đến chế độ.
- **Điện thoại:** trang remote theo chế độ của máy tính (đổi ở máy tính thì điện thoại đổi theo trong khoảng 1 giây). Ở KARAOKE trang điện thoại **không có nút mới nào**; nút **LED** (lưới clip) chỉ hiện ở FULL/SMIX (xem mục "Lưới clip 12 ô"). Cho người làm tích hợp: `GET /api/mode` trả `{"mode":"KARAOKE"}`; `POST /api/mode` với `{"mode":"FULL"}` để đổi (giá trị lạ trả lỗi 400 `INVALID_MODE`); `/api/state` cũng kèm trường `mode`.
- **Ngăn "Bàn LED"** chỉ hiện ở FULL: mặc định đóng, và app nhớ nó đang mở hay đóng qua các lần đổi chế độ và mở lại app (khoá `ledDrawerOpen`).
- **Về KARAOKE khi LED đang chiếu clip:** app tự cắt về Karaoke (để ca sĩ thấy lời) và báo "Đã về Karaoke"; nhạc không bị ngắt. Rời SMIX thì chỉ đóng cửa sổ SMIX, trạng thái giữ lại (làm ở GĐ18).

## Bàn LED (chế độ FULL): soi trước clip rồi đưa lên LED
Chỉ có ở chế độ **FULL**; ở KARAOKE và SMIX ngăn này ẩn hoàn toàn. Đóng sẵn thì chỉ là **một thanh mỏng** ở đáy màn hình ghi "BÀN LED" và cảnh đang chiếu (`KARAOKE`, `LED: tên clip`, `T-BAR 40%` hoặc `ĐEN (FTB)`). Bấm thanh để mở/đóng (app nhớ lần sau, khoá `ledDrawerOpen`).
- **Cách dùng:** bấm **CHỌN CLIP…** chọn một video hoặc hình ảnh trong máy → clip hiện ở khung **Preview** nhỏ (chạy lặp, tắt tiếng; **chưa lên LED**). Rồi:
  - **CUT**: lên LED ngay lập tức.
  - **FADE**: lên LED bằng chuyển cảnh đang chọn (mặc định Fade 0,8 giây). Nút nhỏ ngay bên phải ghi thời gian hiện tại; bấm vào mở menu **KIỂU** (Fade · Merge · Wipe ← → ↑ ↓ · CubeZoom) và **THỜI GIAN** (0,3 · 0,5 · 1 · 2 · 3 giây).
  - **QUICK PLAY**: như FADE nhưng dùng hiệu ứng và thời gian đặt riêng trong ⚙ (không đổi nút FADE). Khoá khi chưa có clip soi trước hoặc clip đó đang chiếu rồi. Rê chuột vào nút để xem đang đặt gì.
  - **T-BAR**: thanh kéo tay. Kéo dần từ hình đang chiếu sang clip đang soi trước (theo **ô T-Bar đang chọn**, xem mục 4 ô T-Bar bên dưới); kéo hết cỡ = lên LED hẳn, kéo về 0 = huỷ, hình đang chiếu giữ nguyên. Bấm CUT, FADE hoặc KARAOKE ↔ LED giữa chừng thì T-Bar bị huỷ.
  - **FTB** (Fade To Black): màn LED tối dần và nhạc nhỏ dần trong thời gian đặt ở ⚙ (mặc định 1 giây); bấm lại để sáng lại (cùng thời gian). Clip và karaoke bên dưới không bị gỡ.
  - **KARAOKE ↔ LED**: đang chiếu clip thì về Karaoke (dùng kiểu chuyển cảnh đã chọn), đang ở Karaoke thì đưa clip đang soi trước lên lại.
- **Karaoke vẫn chạy bên dưới:** Bàn LED chỉ quyết định hình nào hiện lên trên. Bài đang hát, hàng đợi, âm lượng và vị trí phát không bị đụng. Khung phát nhỏ trên máy tính chính là khung Program (chiếu giống hệt màn TV/LED).
- **⚙ Quick Play** (khoá `quickPlayFx`, `quickPlaySec` trong `settings.json`): chọn **Quick Play dùng** một trong **Theo T-Bar** (mặc định: theo ô T-Bar đang chọn, gồm cả hướng Wipe và thời gian của ô) · **Cut** · **Fade** · **Merge** · **Wipe** (hướng theo kiểu đang chọn, mặc định sang trái) · **CubeZoom** (kèm Stinger 1/2); và **thời gian** 0,5 · 1 (mặc định) · 2 · 3 · 5 giây (cài đặt hợp lệ là 0,2–5 giây, giá trị lạ về 1 giây). Cut luôn tức thì nên không dùng thời gian.
- **⚙ Thời gian FTB** (khoá `ftbSec`): 0,5 · 1 (mặc định) · 2 · 3 · 5 · 10 giây (cài đặt hợp lệ là 0,2–10 giây, giá trị lạ về 1 giây). Rê chuột vào nút FTB để xem đang đặt bao lâu.
- **⚙ "Tự về Karaoke khi có bài mới"** (mặc định **BẬT**): bài karaoke mới bắt đầu thì Bàn LED tự về Karaoke để ca sĩ thấy lời. Tắt đi nếu muốn giữ hình LED qua các bài. Nạp lại cùng một bài (thử lại, đổi nguồn phát) không tính là bài mới. Lưu trong `settings.json`, khoá `ledAutoK`.
- **Clip:** video hoặc hình ảnh trong máy, đường dẫn tuyệt đối. Clip mặc định **tắt tiếng**; tiếng clip (nếu bật) đi theo âm lượng đang dùng. File bị mất hoặc sai định dạng thì app báo "Không mở được clip này" và không đổi gì.
- **Cửa sổ TV/HDMI mở sau** (vừa cắm màn hình) tự hiện đúng cảnh đang chiếu.
- **Bàn phím:** mọi nút có `nav` nên đi được bằng mũi tên; menu Kiểu/Thời gian và menu ⚙: ↑/↓ chuyển mục (chạy vòng), Home/End, Enter hoặc Space chọn, Escape chỉ đóng menu (không đóng ngăn) và trả con trỏ về nút mở nó; bấm ra ngoài cũng đóng. **T-Bar** bằng phím: ←/→ nhích 5% · PageUp/PageDown 20% · Home = huỷ · End = lên LED · Escape = huỷ khi đang kéo dở; ↑/↓ vẫn đi sang nút khác. Kéo chuột gần sát hai đầu (dưới 3% hoặc trên 97%) thì thanh tự hít về 0 hoặc 100. Bấm Space trên nút/menu của Bàn LED **không** làm nhạc tạm dừng.
- **Stinger** (từ UX.5a nằm trong ngăn **CHUẨN BỊ ▾**, không còn trong ⚙) (khoá `stingers` trong `settings.json`): video chạy **che màn LED** lúc chuyển cảnh, tới điểm cắt thì hình bên dưới được đổi, hết video thì tự ẩn. Có 2 ô. Trong ⚙, mục **STINGER** có mỗi ô một hàng: bấm tên ô để **chọn file video**, ô **Cắt … ms** (lúc đổi hình, tính từ đầu video stinger; 0–10000, mặc định 500; gõ số lạ thì ép về khoảng cho phép), nút **✕** để bỏ file (thời điểm cắt vẫn giữ). Muốn dùng, chọn **Stinger 1** hoặc **Stinger 2** ở mục **Quick Play dùng**, rồi bấm **QUICK PLAY** như thường; số giây của Quick Play không áp dụng cho stinger (video dài bao lâu thì chạy bấy lâu).
  - **Nên dùng file `.webm`** (VP8/VP9 có kênh trong suốt). File `.mp4`/`.mov` không có nền trong suốt nên nền sẽ đen kín che hết màn; chọn file loại đó app sẽ báo "có thể không trong suốt" nhưng vẫn cho dùng.
  - Chưa chọn file, file bị mất hoặc không phải video thì Quick Play tự chạy **Fade** (không bao giờ kẹt); trong ⚙ ô đó ghi "File bị mất".
  - Stinger chạy **không tiếng**, chỉ ở khung Program (TV/HDMI và khung phát nhỏ), **không** chạy ở Preview. Clip mới được tải sẵn trong lúc stinger chạy nên đổi hình đúng điểm cắt. Bấm CUT, FADE, T-BAR, KARAOKE ↔ LED hoặc có bài karaoke mới (khi bật "Tự về Karaoke") giữa chừng thì stinger dừng ngay; FTB và Preview không làm stinger dừng. Chế độ màn hình đen/chờ che cả stinger.
  - Khi gõ vào ô **Cắt … ms**, các phím tắt (1–9 hiệu ứng, M, O, W, F, +/−, Space) không hoạt động, nên gõ số thoải mái. Trong menu ⚙, mũi tên ↑/↓ bỏ qua nút đang khoá (✕ của ô chưa có file).
- **4 ô T-Bar** (khoá `tbarSlots`, `tbarActive` trong `settings.json`): mỗi ô nhớ một kiểu chuyển cảnh gồm **kiểu** (Fade · Merge · Wipe ← → ↑ ↓ · CubeZoom) và **thời gian** (0,2–5 giây). Mặc định: ô 1 Fade · ô 2 Merge · ô 3 Wipe ← · ô 4 Wipe →, đều 0,8 giây, đang dùng ô 1. Trong ngăn Bàn LED chỉ có **một nút chọn ô** ngay trên thanh T-Bar, ghi như `T-BAR 1 · Fade ▾`: bấm để chọn ô 1–4 (mũi tên ↑/↓, Escape đóng). **Cần T-Bar kéo tay** và **Quick Play "Theo T-Bar"** đều chạy đúng kiểu + thời gian của ô đang chọn (Quick Play "Theo T-Bar" dùng thời gian của ô, không dùng thời gian Quick Play). Muốn sửa 4 ô: mở **CHUẨN BỊ ▾** (thanh trên, UX.5a), mục **4 Ô T-BAR**: mỗi ô một hàng, bấm nút kiểu để đổi vòng (Fade → Merge → Wipe ← → Wipe → → Wipe ↑ → Wipe ↓ → CubeZoom), gõ thời gian bằng giây (gõ ngoài khoảng tự ép về 0,2–5). Hàng của ô đang dùng sáng số. Đang kéo dở mà đổi ô thì lần kéo đó giữ kiểu đã chốt, lần kéo sau mới dùng ô mới. Nút FADE và menu Kiểu/Thời gian của nó vẫn là kiểu của nút FADE, không bị ô T-Bar đổi. Giá trị lạ trong `settings.json` được ép về mặc định (kiểu lạ về Fade); không có khoá thì dùng mặc định.
- **CubeZoom** (13.17): clip cũ và clip mới là **hai mặt của một khối lập phương** xoay sang trái, vừa xoay vừa thu nhỏ (còn 80% giữa chừng) rồi phóng lại; phía dưới là nền đen nên không lộ karaoke. Chọn được ở nút FADE (menu KIỂU), ở Quick Play, và ở 4 ô T-Bar; **T-Bar kéo tay** thấy khối xoay theo tay kéo, kéo về 0 thì khối trả về nguyên như cũ. Làm bằng CSS 3D, không cần WebGL, không có hướng. Từ Karaoke lên LED và từ LED về Karaoke **không có "mặt cũ" để xoay** nên CubeZoom chạy như Fade (giống Merge).
- **GĐ13 đã xong.** Lưới 12 clip nằm ngay dưới ngăn này, xem mục "Lưới clip 12 ô" kế tiếp.

## Menu LED (nút "LED ▾" trong Bàn LED)

Nút **LED ▾** nằm ở hàng dưới của ngăn Bàn LED, cạnh nút ⚙ (chỉ thấy ở chế độ FULL). Bấm vào là hiện 11 mục:

| Mục | Làm gì |
|---|---|
| **Mở Map LED…** | Mở cửa sổ riêng để chia màn LED thành các vùng (giữa, cánh trái, cánh phải...). |
| **Cài đặt…** | Mở cửa sổ **Cài đặt** (menu trái 9 mục). Xem mục **Cài đặt (cửa sổ riêng)** bên dưới. |
| **Test pattern ▸** | Hiện hình kiểm tra lên màn LED, nhạc vẫn phát. Bấm vào để mở danh sách ngay trong menu: *Ô cờ 1 điểm ảnh*, *Lưới cabinet đánh số*, *Thanh màu*, *Dải chuyển sắc*, *Viền biên + đường chéo*, Trắng, Đỏ, Lục, Lam. Chọn mẫu khác để đổi ngay, menu vẫn mở. Ô **Cabinet** là cỡ một tấm LED (16–1024 điểm ảnh, mặc định 128 × 128) dùng cho lưới cabinet; gõ số ngoài khoảng thì tự ép về khoảng cho phép. **Dừng test** để màn LED hiện lại hình đang phát. |
| **Tự chạy…** | Mở hộp thoại Tự chạy: danh sách các ô clip lần lượt lên LED (số giây mỗi mục, 0 = video chạy hết rồi sang mục kế; ảnh hiện 10 giây), chọn Chuyển cảnh, Lặp lại, Trộn ngẫu nhiên, Bắt đầu/Dừng, Sang mục kế. Đóng hộp không dừng Tự chạy. Chỉ có ở FULL. | (21A.4) Ô **Chạy theo** chọn danh sách ô clip hoặc một bộ bài; bộ bài chỉ chạy lá clip và mẫu theo đúng thứ tự, mỗi lá giữ số giây ghi ở ô **Giữ … giây** trong Kịch Bản (trống/0 = video chạy hết, ảnh và mẫu 10 giây). Nhạc, chữ, hiệu ứng, ô trống không tự chạy.
| **Ghi hình…** | Mở hộp thoại Ghi hình: ghi màn LED kèm tiếng đang ra loa thành file video (MP4, hoặc WebM nếu máy không có H.264). Chọn **Chất lượng** (Mbps), **Tự cắt file mỗi N phút** (0 = không cắt) và **Thư mục lưu** (mặc định `Videos\Youtube Player`), bấm **BẮT ĐẦU GHI / DỪNG GHI**. Đóng hộp không dừng ghi; ở SMIX bấm **● GHI HÌNH** ở hàng nhịp để mở cùng hộp này; chuyển sang KARAOKE thì tự dừng. Cần đang mở màn LED. |
| **Phát lại…** | Mở hộp thoại Phát lại: bật **bộ đệm** giữ vài chục giây gần nhất của màn LED để chiếu lại chậm (chọn số giây giữ 10–60 và tốc độ 0,25× / 0,5× / 0,75× / 1×). Đóng hộp không tắt bộ đệm; rời chế độ FULL thì bộ đệm tự tắt. Cần đang mở màn LED. |
| **Phát trực tiếp…** | Mở hộp thoại Phát trực tiếp: phát màn LED kèm tiếng đang ra loa lên **YouTube Live**. Dán **khoá luồng** (lấy trong YouTube Studio) rồi bấm **LƯU KHOÁ**: khoá được mã hoá, ô nhập xoá ngay và khoá không bao giờ hiện lại. Chọn **Chất lượng** (Mbps), **Khung hình**, file **ffmpeg.exe** (hoặc để vào thư mục `bin`), bấm **BẮT ĐẦU PHÁT / DỪNG PHÁT**. Đóng hộp không dừng phát; rời chế độ FULL thì tự dừng. Cần đang mở màn LED. |
| **Long View (L)** | Mở lớp phủ đếm ngược bài đang phát (chữ lớn cho người đứng xa). Menu này chỉ có ở FULL; ở KARAOKE/SMIX dùng phím `L` hoặc bấm vào thời gian ở khung phát. |
| **Blackout** | Màn LED tối đen ngay, nhạc vẫn phát (cùng việc với nút TẮT MÀN HÌNH ở cột trái). |
| **Màn chờ** | Màn LED hiện video/hình chờ, nhạc vẫn phát (cùng việc với nút MÀN HÌNH CHỜ ở cột trái). |
| **Tắt LED** | Tắt hẳn xuất ra màn LED/TV (đóng cửa sổ LED). Muốn bật lại bấm **MỞ TV/LED** ở cột trái. |

Mục đang dùng có viền sáng. Bàn phím: **↑/↓** chọn mục, **Enter** bấm, **Esc** đóng menu (focus về nút LED ▾); bấm ra ngoài cũng đóng. Cửa sổ thấp thì menu tự cuộn bên trong, không bị cắt mất mục. Chế độ KARAOKE không có nút này nên giao diện y như cũ.


## Cài đặt (cửa sổ riêng) — giai đoạn U1

Một cửa sổ **Cài đặt** duy nhất, có menu bên trái; các giai đoạn sau chỉ việc cắm thêm nội dung vào từng mục. Cửa sổ này **không thay thế** các nút ⚙ hiện có (⚙ Bàn LED, menu LED ▾, Map LED vẫn dùng như cũ).

**Mở bằng cách nào:**
- Chế độ **FULL**: trong ngăn **Bàn LED**, menu **LED ▾ → Cài đặt…** hoặc menu **⚙ → CÀI ĐẶT → Cài đặt…**.
- Chế độ **SMIX**: nút **⚙ Cài đặt** trên thanh trên của cửa sổ SMIX.
- Chế độ **KARAOKE**: không có gì mới (giao diện giữ y như cũ).
- Mở lần nữa khi cửa sổ đang mở thì đưa cửa sổ cũ lên trước, không mở cửa sổ thứ hai. Cửa sổ Cài đặt chặn cửa sổ chính trong lúc mở; đóng cửa sổ chính thì cửa sổ Cài đặt đóng theo.
- Chỉ mở được từ cửa sổ máy tính; **điện thoại không có đường mở** (an toàn).

**Menu trái (9 mục):** Kích thước đầu ra · Chế độ cánh gà · Mapping · Card đồ hoạ · Điều khiển điện thoại · Phím tắt · Giao diện · Cập nhật · Thông tin. Mục chưa làm ghi **Sắp có** (hiện mới có nội dung ở **Kích thước đầu ra**, xem bên dưới; 8 mục còn lại sẽ có ở các bước sau). Bàn phím: **↑/↓** đổi mục, **Esc** hoặc nút **Đóng** đóng cửa sổ.

**Cho người phát triển:** logic ở `main/settingswin.js` (danh sách mục `SECTIONS`, `normSection` ép giá trị lạ về mục đầu, quản lý một cửa sổ); trang ở `renderer/settings.html` + `settings.js` (đăng ký nội dung mục bằng `SettingsUI.CONTENT[id] = pane => {...}` rồi đổi `ready: true` ở cả hai danh sách; test `settingswin-test.js` kiểm hai danh sách khớp nhau). Lệnh IPC duy nhất thêm: `settingsOpen(sectionId?)`. Dữ liệu dự án/`*.ytp.json`: **không đổi**; "Về mặc định" không đụng gì (cửa sổ Cài đặt không có cài đặt riêng, chỉ đọc/ghi `ledCanvas` qua lệnh có sẵn).

### Kích thước đầu ra (U1.2)

Mục đầu tiên của cửa sổ **Cài đặt**, chỉnh **số điểm ảnh của màn LED** (cùng cài đặt với hộp *Kích thước xuất ra LED* ở Bàn LED — đổi ở đâu thì chỗ kia đổi theo).
- **Đang xuất:** dòng đầu mục cho biết cỡ đang dùng (*Tự động* hoặc *1280 × 384*).
- **Chọn nhanh:** *Tự động (lấp đầy cửa sổ LED)* và 5 cỡ có sẵn (1920 × 1080, 1280 × 720, 2560 × 1384, 3840 × 2160, 1280 × 384). Cỡ đang dùng có dấu ✓. Bấm là áp dụng ngay, không có nút Lưu.
- **Nhập kích thước riêng:** gõ **Rộng** và **Cao** rồi bấm **Áp dụng** hoặc **Enter**. Cho phép 16 đến 16384 × 8192 điểm ảnh (tối đa 8K); số ngoài khoảng được ép về cỡ cho phép, ô nhập hiện cỡ thật đã đặt và có dòng \"đã chỉnh về cỡ cho phép\". Gõ sai (chữ, số âm, thiếu một cạnh) thì báo lỗi màu đỏ, **giữ nguyên chữ đã gõ**, cỡ đang dùng không đổi.
- **Ghi chú tự hiện:** đang dùng cấu hình **Map LED** thì cỡ theo Map đó (cỡ chọn ở đây áp dụng khi bỏ Map); Windows **Scale** khác 100%; canvas lớn hơn màn LED thì hình bị cắt (⚠).
- Hình xuất ở **góc trên bên trái** cửa sổ LED; **Lệch X/Y** sẽ có ở bước U2.5.
- KARAOKE không đổi. Điện thoại không có đường vào mục này.

**Cho người phát triển:** `renderer/settings.js` → `CONTENT.size` chỉ là vỏ giao diện, dùng đúng hai lệnh có sẵn `getLedOutput` và `setLedSize` (logic ở `main/outputs.js`, **không thêm lệnh IPC mới**). Hàm trả về của `CONTENT[id]` (nếu có) được gọi khi rời mục để huỷ đăng ký sự kiện `led-output`. Test: `settingswin-test.js` (mục 7), `settingswin-size-ui-test.js`.

### Trạng thái "chưa lưu" của dự án (U2.1)

Nền cho dấu `*` cạnh tên dự án (đã nối giao diện ở **U2.2**, xem mục ngay dưới) và hộp hỏi lưu khi thoát (U2.3).
- Module `main/projectdirty.js` (logic thuần): so **6 khoá dự án** (bộ bài, lưới clip, mẫu của tôi, thông tin lễ, SMIX, Map LED — đúng `project.collect`) với lần **Lưu / Mở / Mới** gần nhất bằng mã băm SHA-256 của JSON chuẩn hoá. Âm lượng, token, kích thước đầu ra… (ngoài 6 khoá) **không** làm dự án thành "chưa lưu".
- Mở app = **sạch**. Tên mặc định **"Dự án mới"**. Sửa dữ liệu → chưa lưu; Lưu → sạch; sửa rồi hoàn về đúng như cũ → lại sạch (so nội dung, không đếm số lần sửa). **Đổi tên một mình không làm dự án thành chưa lưu.**
- **Hoàn tác mở dự án** trả ảnh gốc và tên về trước lần Mở: trước đó đang chưa lưu thì vẫn chưa lưu. Chỉ lùi một bước.
- Không đọc được dữ liệu → coi là **chưa lưu** (hỏi lưu còn hơn mất dữ liệu).
- **Cho người phát triển:** `createTracker({ collect, prime })` — `collect = () => project.collect(store)`; `prime = () => { clips.list(); kmix.get(); }` bắt buộc ở main vì store trống thì Clips/Kmix sinh id ngẫu nhiên và chỉ ghi lần đọc đầu (không mồi thì luôn báo chưa lưu). Đã nối vào `main.js`/IPC ở U2.2 (`projectTracker()` trong `main/main.js`); không có đường nào từ điện thoại.

### Thanh "Dự án: tên *" và nút Mới / Lưu / Mở (U2.2)

Chỉ có ở chế độ **FULL** và **SMIX** (thanh trên, bên trái nút chế độ). **KARAOKE không thấy gì mới** và không hỏi trạng thái dự án.
- **Tên dự án + dấu `*`**: `*` màu vàng hiện khi dữ liệu 6 khoá khác lần Lưu/Mở/Mới gần nhất; Lưu xong thì mất. Mở app = không có `*`. Tên mặc định **«Dự án mới»**; Lưu/Mở thì tên = tên file.
- **Mới**: nạp dự án **trống** (bộ bài, lưới clip, mẫu của tôi, thông tin lễ, SMIX, Map LED về mặc định; âm lượng, chuyển cảnh, token… giữ nguyên). App ghi `project.backup.json` trước (ghi không được thì **không** thay), nên vẫn **Hoàn tác** được ở ⚙ → Dự án (chỉ lùi một bước). Hộp Hoàn tác gọi tên «Dự án mới».
- **Lưu** = `Ctrl+S`, **Mở** = `Ctrl+O` (như trước); hộp chọn file mặc định đặt theo tên dự án hiện tại.
- **Hộp hỏi khi chưa lưu** (chỉ hiện khi đang có `*`) trước **Mới** và **Mở** (kể cả mở từ «Dự án gần đây»): **Lưu (Yes)** = lưu rồi tiếp tục — nếu bạn huỷ hộp chọn file hoặc ghi file lỗi thì **không** tiếp tục và dữ liệu còn nguyên; **Không lưu (No)** = bỏ thay đổi rồi tiếp tục; **Huỷ (Cancel)** / `Esc` = ở lại. Đang sạch thì Mới/Mở không hỏi gì.
- Bấm dồn Mới/Mở/Lưu khi một thao tác đang chạy thì chỉ chạy một thao tác (không hiện hai hộp hỏi).
- Dấu `*` cập nhật ngay sau mỗi thao tác và được hỏi lại khoảng **2,5 giây/lần** khi cửa sổ đang hiện (dữ liệu có thể đổi từ lưới clip, SMIX, Map LED…).
- **Cho người phát triển:** logic thuần ở `main/projectflow.js` (`createFlow({ tracker, io, askUnsaved, pack, onState })`; `confirmLeave('quit')` để U2.3 dùng lại khi thoát app) và `projectio.newProject()`. IPC mới (chỉ cửa sổ chủ): `projectNew`, `projectState`; `projectSave/Open/Undo` đi qua flow. Sự kiện `project-state` đẩy `{ name, dirty }`. Test: `project-new-test.js` (logic, trong `npm run check`), `project-dirty-ui-test.js` (giao diện, trong `check:ui`).

### Hỏi lưu khi thoát app (U2.3)

Áp dụng cho chế độ **FULL** và **SMIX** (dấu `*` chỉ có ở hai chế độ này). Ở **KARAOKE** không có dự án nên không bao giờ hỏi.
- Khi bạn **đóng cửa sổ chính** (nút X, Alt+F4) mà dự án đang có dấu `*`, app **chặn việc đóng** và hiện đúng hộp của U2.2, lời hỏi «Lưu trước khi **thoát**?»: **Lưu (Yes)** = lưu rồi thoát — huỷ hộp chọn file hoặc ghi file lỗi thì **không thoát**, dữ liệu còn nguyên · **Không lưu (No)** = thoát, bỏ thay đổi · **Huỷ (Cancel)** / `Esc` = ở lại, lần đóng sau hỏi lại.
- Đang **sạch** (không có `*`) thì thoát luôn, không hỏi gì. Bấm X dồn khi hộp đang mở vẫn chỉ ra **một** hộp. Đang có hộp Mới/Mở mở sẵn thì bấm X không thoát (xong hộp đó hãy đóng lại).
- **Tắt máy / đăng xuất Windows không bị chặn** (app nhận tín hiệu `session-end` và bỏ qua việc hỏi, để Windows tắt được). Lúc đó thay đổi chưa lưu sẽ mất: hãy Lưu trước khi tắt máy.
- Đang hỏi thì cửa sổ TV/LED vẫn giữ nguyên (chưa bị đóng); chỉ khi bạn chọn Yes/No thì app mới thoát hẳn.
- **Cho người phát triển:** `main/quitguard.js` (`createQuitGuard({ state, confirm, quit })`, logic thuần) dùng lại `projectFlow().confirmLeave('quit')` của U2.2; nối ở `main/main.js`: `win.on('close')`, `win.on('session-end')`, `app.on('before-quit')` (đăng ký trước các before-quit khác; khâu dọn dẹp bỏ qua khi đang hỏi). Được đồng ý rồi mà app không thoát trong 5 giây thì sự đồng ý hết hạn. Không có đường nào từ điện thoại. Test: `project-quit-test.js` (trong `npm run check`).

### Chọn màn hình Output + chip trạng thái (U2.4)

Áp dụng cho **FULL** và **SMIX** (KARAOKE giữ nguyên như cũ, không có chip). Trên thanh trên, cạnh thanh «Dự án», có một **chip nhỏ**: **«Chưa xuất»** (xám) hoặc **«1920×1080»** (xanh = đang xuất; số là *điểm ảnh thật* của màn đó = cỡ màn × Scale Windows). Bấm chip để mở khung nhỏ:
- Dòng trạng thái đủ chữ («Đang xuất 1920×1080» / lý do chưa xuất: Output đang TẮT, chưa thấy màn hình thứ hai, đang mở cửa sổ…).
- **Danh sách màn hình**: **Tự động (Màn 2)** = màn hình ngoài đầu tiên, y như trước đây · hoặc chọn tay một màn cụ thể (hiện tên, cỡ điểm ảnh, «· chính»). **Màn đang chứa cửa sổ điều khiển bị khoá** (không chọn được — muốn xuất ngay trên màn điều khiển để thử thì dùng chế độ «Toàn màn hình» ở bước U2.6 sắp tới).
- Nút **⟳** dò lại màn hình (sau khi cắm/rút HDMI hoặc đổi Win + P mà chưa thấy cập nhật).
- Nút **Bật Output / Tắt Output**: cùng đường với «MỞ TV/LED» và «Tắt LED» trong menu LED ▾ (cùng thông báo, nhạc vẫn phát khi tắt).
- Đóng khung: `Esc`, bấm ra ngoài hoặc bấm chip lần nữa.

**Nhớ màn đã chọn:** app lưu số hiệu màn + vị trí + cỡ. Đổi cổng cắm (Windows cấp số hiệu mới nhưng đúng vị trí/cỡ cũ) thì app **tự nhận lại**. Rút màn đã chọn thì Output **tự quay về «Tự động»** (khung ghi «Màn hình đã chọn không còn…») nhưng **lựa chọn vẫn được giữ**: cắm lại là xuất lại đúng màn đó. Đổi độ phân giải của đúng màn đang xuất thì cửa sổ TV tự đặt lại khung. Lựa chọn này là cài đặt của **máy này**: **không** nằm trong dự án `.ytp.json` (mở dự án ở máy khác không đổi màn Output) và **«Về mặc định» không đụng tới**.

**Khi bấm MỞ TV/LED mà chỉ có một màn hình**, app hiện hộp: «Chưa thấy màn hình TV/LED thứ hai. Cắm HDMI, nhấn Win+P và chọn Mở rộng, rồi bấm lại.» (trước đây chỉ có dòng thông báo nhỏ). Có màn ngoài thì app dò lại ngay và mở cửa sổ Output, không cần đợi Windows báo.

**Lưu ý thanh trên:** để chip không đẩy các nút bên phải ra khỏi màn, ở FULL/SMIX nhãn trang trí «MUSIC TV» được ẩn (KARAOKE vẫn hiện). Thanh trên ở FULL/SMIX đã chật sẵn từ bước U2.2 (đo trên bản U2.3: ở 1920 px chế độ SMIX, đồng hồ cuối thanh đã bị cắt); phần gom nút vào menu «… Thêm» nằm ở **U19.3**.
- **Cho người phát triển:** logic thuần `main/tvpick.js` (`normPick`, `list`, `resolve`, `chip`; đã có test với `screen` giả) + `main/tv.js` (`TvManager.info()` / `setPick(id)` / `open()`; `external()` giờ theo lựa chọn nên Scale/cảnh báo cắt của LED tự theo màn đã chọn). Khoá cài đặt mới `outputDisplay` (`{id,x,y,w,h}` hoặc `null`) trong `main/store.js`. IPC mới (chỉ cửa sổ chủ, **không có đường từ điện thoại**): `tvInfo`, `tvDisplays`, `tvPick`, `tvOpen`; sự kiện `tv-output` (chỉ đẩy khi nội dung đổi). Test: `tv-pick-test.js` (trong `npm run check`), `tv-pick-ui-test.js` (trong `npm run check:ui`).

### Lệch X/Y của canvas + «Lấy theo màn hình Output» (U2.5)

Trong **Cài đặt → Kích thước đầu ra** (mục U1.2) có thêm khung **«Vị trí trên màn LED (lệch)»**:
- **Lệch X / Lệch Y** (điểm ảnh, tính từ góc trên bên trái của màn LED): hình xuất ra đúng W×H nhưng đặt lệch chỗ đó, **phần còn lại của màn để đen**. Dùng khi bộ xử lý LED lấy hình từ một vùng không nằm ở góc. Bấm **Áp dụng lệch** hoặc `Enter`. Số âm → 0; số quá lớn bị ép về mức tối đa và có báo.
- Chỉ dùng được khi đã chọn **một cỡ cụ thể**; đang **Tự động** (lấp đầy cả cửa sổ) thì hai ô bị khoá vì không có canvas để lệch.
- **Cảnh báo cắt hình** tính theo *lệch + cỡ*: ví dụ canvas 1280 × 384 lệch X = 900 trên màn 1920 × 1080 thì 260 điểm ảnh bên phải nằm ngoài màn, hộp cảnh báo ghi rõ «lệch 900, 0».
- Nút **Lấy theo màn hình Output**: đặt cỡ = độ phân giải **thật** của màn đang xuất (cỡ màn × Scale Windows), lệch về 0, 0. Chưa thấy màn hình thứ hai thì báo «Cắm HDMI, nhấn Win+P…» và không đổi gì.
- Đổi cỡ ở nơi khác (Bàn LED, Map LED) **giữ nguyên lệch** đang đặt. Có cấu hình Map LED đang dùng thì cỡ + vùng theo Map, còn lệch vẫn theo cài đặt này; toạ độ vùng vẫn tính trong canvas (không đổi).
- Dữ liệu cũ không có x, y vẫn mở bình thường (hiểu là 0, 0). Lệch nằm cùng cài đặt cỡ canvas nên **«Về mặc định» (nhóm Màn LED) đặt lại cả lệch**; lệch **không** nằm trong file dự án.
- **Cho người phát triển:** `outputs.js` (`normOffset`, `withOffset`; `x`,`y` chỉ có mặt khi khác 0; `stageCss`/`cropWarning` tính lệch), `renderer/stage.js` (đặt `left/top` = lệch ÷ devicePixelRatio), `main.js` (`setLedOffset(x, y)`, `ledFitDisplay()`, `keepOffset`; info có `offset`, `display`). Không có đường từ điện thoại. Test: `outputs-offset-test.js` (check), `led-offset-ui-test.js` (check:ui).

### Xuất toàn màn hình trên màn chính + phím Esc (U2.6)

Chế độ **thử** cho người chỉ có **một màn hình** (chưa cắm TV/LED) mà vẫn muốn xem Output thật. Chỉ có ở FULL/SMIX, trong khung bật lên của chip Output (thanh trên).
- Nút **«Toàn màn hình: TẮT/BẬT»** nằm dưới nút Bật/Tắt Output. **Mặc định TẮT**, và lựa chọn **được nhớ** khi mở app lại.
- Bấm để **BẬT** thì hiện hộp thoại **OK / Cancel** (mặc định là Cancel): «Output sẽ mở toàn màn hình trên chính màn hình điều khiển và che giao diện. Nhấn Esc trên Output để tắt Output và quay lại giao diện điều khiển.» Bấm **OK** mới bật; **Cancel** thì không đổi gì. Bấm lại để **TẮT** thì không hỏi.
- Khi công tắc BẬT, Output **phủ cả màn hình điều khiển** (kể cả khi có màn ngoài — màn ngoài tạm không dùng). Chip hiện «Đang xuất 1920×1080», chú thích ghi rõ «TOÀN MÀN HÌNH». Lựa chọn màn ở danh sách (U2.4) **không bị xoá**, tắt công tắc là quay về đúng màn đã chọn.
- **Esc** trên cửa sổ Output = **Tắt Output** (như bấm Tắt Output), giao diện điều khiển được trả lại ngay. Esc cũng dùng được khi Output ở màn ngoài, miễn cửa sổ Output đang giữ phím (bấm chuột vào hình trên TV một lần). Công tắc «Toàn màn hình» **vẫn giữ nguyên** sau Esc. Muốn xuất lại: bấm **Bật Output**.
- **An toàn:** công tắc đã BẬT từ lần trước nhưng **mở app lại thì app KHÔNG tự che giao diện**; chỉ phủ khi bạn bấm **Bật Output** (hoặc bật công tắc) trong lần chạy đó. Mọi phím khác trên cửa sổ Output vẫn bị chặn như cũ (không gõ nhầm vào trình phát).
- «Về mặc định» **không đụng** công tắc này (cài đặt của máy, giống màn Output đã chọn). Không có đường điều khiển từ điện thoại.
- **Cho người phát triển:** `tvpick.js` (`resolve({fullscreen})` -> `via:'host'`, câu `FULLSCREEN_MSG/DETAIL`), `tv.js` (`setFullscreen`, `coverHost`, `armed`/`disarm`, hook `afterPlace`), `store.js` (`tvFullscreen`), `main.js` (`tvFullscreenSet` hộp OK/Cancel, `tvEscape`, `tvAfterPlace`, IPC `tvFullscreen`, `before-input-event` bắt Esc), `dashboard.js` (`#outFs`). Test: `tv-esc-test.js`, `tv-fullscreen-ui-test.js`.
- **Chưa kiểm chứng trên Windows thật:** việc cửa sổ Output (always-on-top) nhận phím Esc sau `focus()`, và Esc khi Output ở màn ngoài. Test tự động chỉ kiểm logic + nối dây + giao diện; cần bạn thử bằng tay (cách thử: bật công tắc → OK → Bật Output → nhấn Esc).

### Bộ đo hệ thống (U3.1)

Phần đo ở phía sau; thanh trạng thái dưới đáy (U3.2) vẽ số đo này lên màn hình.
- `main/sysmon.js` đo **CPU %** (so `os.cpus()` hai lần cách nhau 2 giây), **RAM %** (`os.totalmem/freemem`) và **GPU % từng card** (Windows: bộ đếm `\GPU Engine(*)\Utilization Percentage` đọc bằng PowerShell `Get-Counter`; mỗi card lấy engine bận nhất như Task Manager; tên card lấy một lần từ `Win32_VideoController`).
- **Chỉ đo khi cửa sổ chính đang hiện** (ẩn/thu nhỏ thì dừng, không chạy PowerShell). Chạy PowerShell bằng lệnh cố định, hết 6 giây là bỏ.
- **Không đọc được thì trả `null`** (giao diện sẽ hiện «—»), không báo lỗi. Máy không phải Windows: chỉ có CPU/RAM, GPU = `null`.
- Giao diện lấy số qua IPC `sysmon` hoặc sự kiện `sysmon` (chỉ gửi khi số đổi). Không có đường từ điện thoại.
- **Chưa kiểm chứng trên Windows thật:** ghép tên card với số đo theo thứ tự (card xếp theo luid tăng dần, tên theo thứ tự `Win32_VideoController`) là **gần đúng**; máy hai card (Intel HD 630 + NVIDIA Quadro M1200) có thể bị đảo tên. Hàm phân tích được test bằng dữ liệu mẫu, không phải máy thật.
- Test: `sysmon-test.js`.

### Thanh trạng thái dưới đáy (U3.2)

Một dòng mỏng sát đáy cửa sổ chính: `SLED Control Center <phiên bản> · CPU 1% · GPU 1 5% · GPU 2 0% · RAM 36% · FPS 22`. Rê chuột vào **GPU 1 / GPU 2** thấy tên card.
- **Mặc định:** **bật ở FULL và SMIX, tắt ở KARAOKE** (KARAOKE giữ giao diện y như cũ). Đổi ở **Cài đặt → Giao diện**: ba công tắc «Hiện ở chế độ KARAOKE / FULL / SMIX». Mở Cài đặt từ menu ⚙ Bàn LED → «Cài đặt…».
- **Màu theo mức tải:** CPU và GPU **vàng từ 70%, đỏ từ 90%** · RAM **vàng từ 80%, đỏ từ 92%** · FPS **vàng dưới 24, đỏ dưới 15**. Không đọc được số nào thì hiện **«—»** (xám).
- **FPS là nhịp vẽ của cửa sổ Output (TV/LED)**, lấy từ bộ đo FPS có sẵn (`renderer/fpsmeter.js`). Chưa mở Output hoặc cửa sổ Output đang ẩn thì hiện «—». Bộ đo này giờ cũng tự bật khi thanh trạng thái đang hiện (trước đây chỉ bật khi mở cửa sổ SMIX); tắt thanh thì bộ đo tắt theo, không tốn máy.
- **Không đổi bố cục:** thanh nằm trong dải đệm 24 px dưới đáy cửa sổ, **không che nút nào** và **không chặn chuột**. Chỉ hỏi số liệu mỗi 2 giây khi thanh đang hiện và cửa sổ không bị ẩn/thu nhỏ.
- **Nhớ theo máy:** tuỳ chọn không đi theo file Dự án và **không bị «Về mặc định» đụng tới** (khoá `statusBar` nằm trong danh sách GIỮ của `settingsreset.js`).
- Chỉ cửa sổ chủ dùng được (IPC `appVersion`, `getStatusBar`, `setStatusBar`), **không có đường từ điện thoại**.
- **Chưa kiểm chứng trên Windows thật:** số GPU % và tên card (xem ghi chú U3.1); FPS thật khi có màn LED. Test chạy bằng dữ liệu giả và Chromium.
- Test: `node scripts/statusbarconf-test.js` · `node scripts/statusbar-test.js` · giao diện (cần Playwright): `node scripts/statusbar-ui-test.js`.

### Thông tin ứng dụng (U3.3)

**Cài đặt → Thông tin** (menu ⚙ Bàn LED → «Cài đặt…») hiện các dòng:
- **Ứng dụng** (tên + phiên bản), **Phát triển bởi** (lấy từ `author` trong `package.json`, hiện là Savify — muốn đổi thì sửa `author`, không cần sửa mã), **Hệ thống** (Windows + Electron).
- **yt-dlp / deno / ffmpeg:** phiên bản và nơi tìm thấy (`bin`, `path`, hoặc file bạn đã chọn); không thấy thì ghi **THIẾU**. Phiên bản chỉ đọc một lần khi mở mục này rồi nhớ.
- **Dự án** (tên, kèm «có thay đổi chưa lưu» nếu có), **Output** (Chưa xuất / Đang xuất…), **Màn hình Output** (tên + độ phân giải), **Kích thước đầu ra**, **Card đồ hoạ** (lấy từ bộ đo U3.1), **Thư mục nhật ký**.
- Nút **Mở thư mục nhật ký** mở thư mục chứa file log. Nút **Sao chép thông tin chẩn đoán** chép toàn bộ các dòng trên vào clipboard để dán gửi người hỗ trợ; nội dung do chính ứng dụng dựng (giao diện không gửi chuỗi nào lên), **che tên tài khoản Windows** trong đường dẫn (thành `%USERPROFILE%`) và **không chứa khoá luồng, mã ghép nối điện thoại hay mã bản quyền**: chỉ lấy một danh sách trường cố định.
- Không đọc được mục nào thì ghi «không rõ» / «không đọc được», không báo lỗi. Chỉ cửa sổ chủ dùng được (IPC `aboutInfo`, `aboutCopy`, `aboutOpenLogDir`), **không có đường từ điện thoại**.
- **Chưa kiểm chứng trên Windows thật:** chạy `yt-dlp/deno --version` và dò ffmpeg thật (test dùng dữ liệu giả); tên card đồ hoạ xem ghi chú U3.1. Tên file log hiện vẫn là `youtube-player.log` (sẽ đổi ở U23).
- Test: `node scripts/about-info-test.js` · giao diện (cần Playwright): `node scripts/about-ui-test.js`.


### Bảng kiểm kê nút & phân tầng giao diện (UX.0)
Trước khi dọn giao diện (giai đoạn UX), app có sẵn bảng liệt kê **mọi nút** của cửa sổ chính (121 nút) và trang điện thoại (58 nút): tên hiện tại, nơi đang đặt, chế độ nào thấy, và **tầng** đề xuất (1 = ngoài mặt, dùng lúc đang diễn · 2 = ngăn "Chuẩn bị" · 3 = trong Cài đặt).
- Bảng đọc được ở `docs/ux-inventory.md` (nguồn máy đọc: `docs/ux-inventory.json`). Cuối phần cửa sổ chính có danh sách **lệnh đang đặt ở nhiều chỗ** (Blackout/TẮT MÀN HÌNH, Màn chờ, Lưu/Mở dự án, Cài đặt…) để gộp ở UX.2 và UX.5.
- Ảnh giao diện "trước" ở `docs/nghiem-thu/ux-truoc/` (KARAOKE, FULL, SMIX × 1920×1080 và 1366×768) để UX.13 so sánh trước/sau.
- Bước này **không đổi giao diện hay hành vi** của app. Muốn đổi tầng của một nút: nhắn "nút X sang tầng Y", sửa trong `docs/ux-inventory.json` rồi chạy `node scripts/_ux-inventory-md.js`.
- Có test `scripts/ui-inventory-test.js` (trong `npm run check`): thêm nút mới có `id` vào `dashboard.html` hay `web/index.html` mà chưa có dòng trong bảng thì test đỏ.


### Sổ lệnh (UX.1)
App có một **sổ lệnh** dùng chung (`renderer/commands.js`, truy cập `window.ytpCmds` trong cửa sổ chính): 89 lệnh, mỗi lệnh có tên, tầng (1/2/3), nhóm, chế độ nào dùng được, phím tắt (nếu có) và cờ nguy hiểm/xác nhận.
- Bước này **không đổi giao diện hay hành vi**: lệnh chỉ *bấm hộ* nút có sẵn, nút cũ chạy y như trước. Sổ là nền cho hàng ĐANG DIỄN (UX.2), tìm lệnh Ctrl+Shift+P (UX.8), phím tắt tuỳ chỉnh (U17) và ghim nút (UX.9).
- Luật cứng: việc nguy hiểm (Về mặc định, Tắt LED, Mở dự án đè, xoá tab/clip…) **không bao giờ ở Tầng 1** và luôn đòi xác nhận; Blackout và Màn chờ **không bao giờ bị hỏi xác nhận**.
- Danh sách lệnh mặc định sinh từ `docs/ux-inventory.json`; đổi tầng một nút thì sửa bảng đó và `DEFAULTS` trong `commands.js`, test `commands-test.js` báo đỏ nếu hai bên lệch nhau.


### Hàng ĐANG DIỄN (UX.2)
Ở FULL và SMIX có một hàng nút lớn dưới đáy cửa sổ (trên thanh trạng thái), dùng lúc đang diễn — mỗi lệnh **một cú bấm**:
**BLACKOUT · MÀN CHỜ · KARAOKE ↔ LED · FTB · REPLAY · CỔ VŨ · MẪU CƯỚI · MAP LED · TỰ CHẠY**.
- **BLACKOUT** và **MÀN CHỜ**: bấm lại lần nữa = trở về hình trước đó (không hỏi xác nhận). Hai nút này sáng khi đang ở trạng thái đó.
- **MẪU CƯỚI** mở menu nhỏ: *Đặt mẫu vào ô trống…*, *Thông tin lễ cưới…*, *Soạn mẫu Template…* (Esc hoặc bấm ra ngoài để đóng). **MAP LED** mở cửa sổ Map LED. **TỰ CHẠY** là công tắc ▶/⏸ (xem «Công tắc TỰ CHẠY ngoài mặt», UX.4b).
- Nút gốc đang bị khoá (ví dụ FTB khi chưa có clip) thì nút trên hàng cũng mờ.
- Ở khung bên phải, ba nút trùng (**TẮT MÀN HÌNH**, **MÀN HÌNH CHỜ**, **HIỆU ỨNG**) được ẩn ở FULL/SMIX vì đã có trên hàng này; **MỞ TV/LED** giữ nguyên. Chế độ **KARAOKE** giữ y như cũ (không thấy hàng này, vẫn đủ các nút cũ).
- Ở **SMIX** hàng chỉ có 3 nút dùng được: BLACKOUT, MÀN CHỜ, CỔ VŨ (các lệnh còn lại thuộc Bàn LED, vốn chỉ có ở FULL).
- Menu **LED ▾** vẫn còn các mục cũ (Blackout, Màn chờ, Replay…) cho tới UX.13 mới bỏ bản thừa.

### Nút GO — chạy theo Kịch Bản (UX.2b)
Ở FULL và SMIX, ngay dưới hàng ĐANG DIỄN có hàng **GO**: nút **GO** lớn (phím **Enter** khi không gõ chữ, không ở trên nút khác, không mở hộp thoại), ô **ĐANG CHẠY** (lá vừa chạy), ô **TIẾP THEO** (lá kế), nút **◀ Lùi**, **Bỏ qua ▶**, **■ Dừng**, ô chọn **Kịch Bản** và ô **Nghỉ** (0 / 0,2 / 0,4 / 0,8 / 1,5 giây; mặc định 0,4 giây, nhớ trên máy).
- GO chạy lá kế bằng đúng hàm chạy lá bài của cửa sổ Kịch Bản (ô trống và lá mất file tự bị lướt qua). Bấm đúp trong khoảng nghỉ thì lần thứ hai bị bỏ qua.
- **Lùi** chỉ bỏ dấu "đã chạy" của lá vừa chạy (không phát gì); GO sẽ chạy lại lá đó. **Bỏ qua** đánh dấu lá kế là đã qua mà không chạy. **Dừng** tắt hiệu ứng đang phát và tạm dừng nhạc.
- Hết bộ bài: nút đổi thành **HẾT KỊCH BẢN**, không tự chạy lại; bấm Lùi hoặc Đặt lại (cửa sổ Kịch Bản) để chạy lại.
- **Space vẫn là Phát/Dừng như cũ** (không dùng cho GO). KARAOKE không thấy hàng GO và Enter không làm gì thêm.
- Test: `scripts/go-core-test.js`, `scripts/go-ui-test.js` (cần Playwright).

### Đoạn của buổi tiệc và gợi ý nút (UX.2c)
Kịch Bản có thể chia thành **đoạn** (Đón khách · Khai tiệc · Phát biểu · Nghi lễ · Cắt bánh · Tiệc / Karaoke · Kết thúc — đổi tên, thêm, xoá được). Chỉ có ở FULL/SMIX; KARAOKE không đổi.
- **Đánh dấu:** trong hộp **Kịch Bản**, mỗi lá bài có ô chọn đoạn. Chỉ cần đánh dấu **lá đầu** của mỗi đoạn: các lá sau tự thuộc đoạn đó cho tới khi gặp dấu khác ("— theo lá trước" = không đánh dấu). Lá nằm trước mọi dấu = chưa có đoạn. Bộ bài cũ không có dấu vẫn mở bình thường.
- **Gợi ý:** khi GO chạy tới một đoạn (hoặc lá kế thuộc một đoạn), dưới hàng GO hiện thanh **«Gợi ý cho đoạn …»** với vài nút liên quan (ví dụ *Phát biểu* → MC nói, Chữ chào mừng, Màn chờ; *Cắt bánh* → Replay, Cổ vũ, FTB). **Chỉ gợi ý: không tự bấm, không tự đổi bố cục.** Bấm nút gợi ý = chạy đúng lệnh gốc. Nút không có ở chế độ hiện tại (ví dụ FTB ở SMIX) không hiện. Không bao giờ gợi ý lệnh nguy hiểm hoặc cần xác nhận.
- **Chọn tay:** ô **Đoạn** trong hàng GO — «tự theo kịch bản» (mặc định) hoặc xem gợi ý của một đoạn bất kỳ. **✕ Tắt gợi ý** ẩn thanh; bật lại ở **Cài đặt → Giao diện**.
- **Sửa bảng «đoạn → nút gợi ý»:** Cài đặt → Giao diện → *Gợi ý nút theo đoạn của buổi tiệc*: đổi tên đoạn, bật/tắt từng nút gợi ý (tối đa 6 nút/đoạn, chỉ lệnh thường), thêm đoạn (tối đa 12), xoá đoạn (bấm hai lần), **Khôi phục 7 đoạn mẫu**. Luôn còn ít nhất 1 đoạn.
- **Lưu ở đâu:** dấu đoạn nằm trong từng lá bài (`section`, trường tuỳ chọn) nên **đi theo bộ bài / file Dự án**; bảng đoạn và nút gợi ý (`sectionsConf` trong `settings.json`) là tuỳ chọn của **máy này** — không đi theo file Dự án, không bị «Về mặc định» đụng tới, không có trên điện thoại. Đoạn đã xoá thì lá đã đánh dấu coi như chưa có đoạn (dấu vẫn nhớ, khôi phục lại đoạn thì hiện lại nếu trùng mã).
- Test: `scripts/sections-test.js`, `scripts/sections-hint-test.js` (logic, chạy được bằng node), `scripts/sections-ui-test.js` (cần Playwright).

## Lưới clip 16 ô (trong ngăn Bàn LED)
Chỉ có ở chế độ **FULL**, và chỉ hiện khi ngăn **Bàn LED đang mở**: ngăn đóng sẵn thì dashboard vẫn chỉ hơn KARAOKE một thanh mỏng. Lưới là bảng **16 ô (8 × 2)** chia theo **tab**; bấm một ô là đưa clip lên LED, không cần chọn từng lần như nút **CHỌN CLIP…**.
- **Tab:** mặc định có 3 tab (Tab 1, 2, 3), tối đa **8 tab**, mỗi tab đúng 16 ô. Nút **+** cạnh tab để thêm tab. Nút **⋯** của tab mở menu: gõ tên mới (tối đa 20 ký tự) rồi **Lưu**, chọn màu, **← Dời sang trái**, **Dời sang phải →**, **Xoá tab**. Xoá tab phải **bấm hai lần** (lần đầu nút đổi thành \"Xoá? Bấm lần nữa\"); phải còn ít nhất 1 tab. Xoá tab chỉ bỏ clip khỏi lưới, **không xoá file trên máy**. Tên tab trùng nhau thì app tự thêm số phía sau.
- **Thêm clip vào ô:** bấm ô trống (dấu **+**) rồi chọn **một hoặc nhiều** video/hình trong máy: clip đầu vào ô đã bấm, các clip sau vào các ô trống kế tiếp (quá 16 ô thì dừng ở ô cuối). Hoặc **kéo file từ Explorer thả vào ô** (dòng gợi ý \"Thả video / hình vào ô clip này\"). Kéo một ô sang ô khác để **đổi chỗ**. Clip lưu **đường dẫn tuyệt đối** tới file (như thư viện nhạc trong máy), tên lấy từ tên file (tối đa 40 ký tự).
- **Mỗi ô có clip có đúng 3 chỗ bấm:**
  - **Mặt ô** (hình thu nhỏ + tên): **soi trước**, clip vào khung Preview, **chưa lên LED**.
  - **GO**: đưa clip lên LED bằng hiệu ứng đang chọn ở nút **FADE** (mặc định Fade 0,8 giây).
  - **⋯**: menu **Cut** (lên LED ngay, không hiệu ứng) · **Lặp** (clip chạy lại từ đầu khi hết; mặc định BẬT) · **Tiếng** (bật tiếng của clip; mặc định tắt tiếng, tiếng đi theo âm lượng đang dùng) · **Đổi tên** · **Xoá khỏi lưới** (không xoá file trên máy). Bật/tắt Lặp, Tiếng không đóng menu. Escape đóng menu; bấm ra ngoài cũng đóng.
  - Ô **đang chiếu trên LED** tô **đỏ** (nút GO sáng), ô **đang soi trước** tô **xanh**; về Karaoke thì hết tô đỏ.
- **Phím tắt:** **Alt+1 … Alt+8, Alt+Q, W, E, R, T, Y, U, I** = GO ô 1 … 16 của tab đang mở. Chỉ chạy khi đang ở FULL, ngăn Bàn LED mở và không có hộp thoại nào đang mở; ô trống thì app báo \"Ô … còn trống\". Các phím này **không** kích hoạt phím cũ (1–8 hiệu ứng riêng, W chữ chào mừng).
- **Ảnh thu nhỏ:** app tự chụp một khung ở khoảng giây thứ 0,5 của clip (ảnh nhỏ 160×90) và lưu thành file `.jpg` trong thư mục dữ liệu của app (`thumbs`), **không** nhét vào `settings.json`. Chưa có ảnh thì ô hiện biểu tượng loại clip. Ảnh của clip đã xoá khỏi lưới tự được dọn.
- **Tải sẵn cho mượt:** app tải sẵn clip **soi trước** và **ô kế tiếp** trong tab, nên bấm GO lên LED không bị khựng. Mỗi cửa sổ chỉ giải mã **tối đa 4 video cùng lúc**; clip không dùng thì được dừng và giải phóng.
- **Khi có sự cố:** clip mà file bị mất (xoá file, rút ổ đĩa) ghi **Bị mất**; chỉ báo khi bấm (\"File của clip này bị mất…\"), cảnh đang chiếu giữ nguyên, cắm lại ổ đĩa thì dùng được trở lại. Nhạc, hàng đợi, âm lượng và vị trí phát **không bao giờ bị đụng** khi bấm lưới.
- **Điện thoại:** ở FULL/SMIX, trang remote có thêm nút **LED** (ở KARAOKE thì không có). Bấm vào mở bảng clip theo tab giống trên máy tính: bấm một clip để lên LED, có nút **Về Karaoke**; ô đang chiếu có **viền đỏ** (tự cập nhật mỗi 3 giây, ngừng hỏi máy chủ khi đóng bảng). Điện thoại chỉ thấy **tên, loại và trạng thái** của clip, **không** thấy đường dẫn file hay ảnh thu nhỏ, và chỉ lên LED được clip video/hình còn file. Tối đa 5 lần bấm mỗi giây từ tất cả điện thoại cộng lại (bấm dồn thì báo \"Bấm quá nhanh, thử lại\"). Cho người làm tích hợp: `GET /api/mixer` (tab, ô, `onAir`, `programClipId`, `ftb`); `POST /api/mixer/take` với `{\"clipId\":\"…\",\"how\":\"take\"|\"cut\"}`; `POST /api/mixer/tok` về Karaoke. Ở KARAOKE các lệnh POST trả lỗi 409 `NOT_LED_MODE`; clip không có thì 404 `CLIP_MISSING`.
- **Kịch bản:** lá bài có thêm loại **Clip LED**. Trong bảng chọn nguồn của Kịch bản, thẻ **Clip LED** liệt kê các clip theo lưới (tên · tab · Video/Hình, clip hỏng bị khoá). Chạy lá bài này (bấm trong chế độ dùng hoặc Space/Enter) là đưa clip lên LED, y như bấm GO. Ở chế độ KARAOKE không có Bàn LED nên app báo cần đổi sang FULL, lá không bị đánh dấu \"đã chạy\". Clip bị xoá khỏi lưới hoặc mất file thì lá ghi **Bị mất**. Hàng đợi \"Nạp cả bộ vào hàng đợi\" bỏ qua lá clip.
- **Tải về làm clip LED:** ở chế độ **FULL/SMIX**, bấm **chuột phải** vào một thẻ kết quả tìm kiếm YouTube sẽ có thêm mục **Tải về làm clip LED** (ở KARAOKE menu giữ nguyên như cũ). Bài được đưa vào hàng tải của mục \"Tải sẵn về máy\"; tải xong tự vào **ô trống đầu tiên của tab đang mở** trên lưới, app báo ở dòng thông báo ngắn (không mở hộp thoại). Gợi ý: dùng mục **Nền LED** trong menu Danh Mục (chưa có thì bấm **Thêm thể loại gợi ý**) để tìm nền LED. Nếu tab đã đầy 16 ô thì xoá bớt một ô rồi bấm lại mục này (không phải tải lại); bài chỉ có tiếng thì không dùng làm clip được. Chỉ dùng file **đã tải về máy**, không phát luồng YouTube trực tiếp làm lớp LED (dễ giật, dễ lỗi 403). Bạn tự lo quyền sử dụng với video của người khác.
- **Lưu ở đâu:** lưới lưu trong `settings.json` khoá `clips` (tên, đường dẫn, Lặp, Tiếng… của từng ô); nếu dữ liệu lưới bị hỏng hết thì app tạo lại 3 tab trống (ô nào hỏng riêng lẻ chỉ bị bỏ ô đó), không làm hỏng việc mở app. Cập nhật app không làm mất lưới.
- **Bàn phím:** mọi nút của lưới có `nav` nên đi được bằng mũi tên; menu ⋯ của ô và của tab: ↑/↓ chuyển mục, Enter hoặc Space chọn, Escape đóng và trả con trỏ về nút mở nó.
- **GĐ14 đã xong.** Master âm thanh, Loa ra và tai nghe nghe trước nằm ở mục riêng ngay bên dưới (GĐ15).

## Master âm thanh, Loa ra và nghe trước
Không có thanh mới trên màn hình: Master chỉ là **popup mở rộng của thanh âm lượng** đã có, dùng được ở cả 3 chế độ (KARAOKE vẫn không thêm nút nào).
- **Mở/đóng:** **chuột phải** vào thanh âm lượng hoặc bấm phím **V** (đang gõ chữ vào ô nhập thì phím V không mở). Escape, nút ✕ hoặc bấm ra ngoài thì đóng.
- **Trong popup:** thanh gạt dọc (kéo là đổi âm lượng thật), nút nhanh **100% · 75% · 50% · 25% · 0%**, **Mute** (tắt tiếng, bấm lại về đúng mức cũ), **Dim** (hạ nhạc như khi MC nói, phím M, mức theo "Nhạc hạ còn khi MC nói" trong Cài đặt), **Fade** (nhạc nhỏ dần rồi dừng, phím O) và **Khoá**. Các nút chỉ nối vào lệnh có sẵn, không có cách chỉnh âm lượng riêng.
- **Đồng hồ mức:** thanh màu = **LIVE** (mức tiếng đang ra, **sau thanh gạt**), vạch trắng = **PEAK** giữ **1,5 giây** rồi rơi. Thang **−60 … 0 dB**, thanh rơi 24 dB mỗi giây; im lặng, tạm dừng hoặc âm lượng 0 thì hiện **−∞**. Chỉ đo khi popup đang mở (đóng là dừng đo, không tốn máy). Khi đang dùng khung YouTube nhúng thì không đo được và popup báo "Không đo được tiếng". Việc đo không đổi đường ra âm thanh nên Loa ra vẫn đúng.
- **Khoá 🔒** (khoá `masterLock` trong `settings.json`, mặc định **mở**, nhớ khi mở lại app): khoá rồi thì phím `+`/`-`, thanh âm lượng, thanh gạt và nút nhanh trong popup, Mute và **điện thoại** đều không đổi được âm lượng; app báo "Âm lượng đang khoá 🔒". Điện thoại nhận lỗi **423 `LOCKED`**. Dim, Fade và nút Khoá vẫn bấm được; khoá/mở khoá không làm nhạc đang phát bị gián đoạn.
- **Loa ra** (chỉ ở **FULL/SMIX**: Cài đặt → **Loa ra: …**; ở KARAOKE menu Cài đặt giữ nguyên như cũ): chọn thiết bị âm thanh cho **nhạc, clip Bàn LED và hiệu ứng âm thanh riêng**. **Tự động** = ưu tiên HDMI/Display nếu Windows cho biết tên, không thì thiết bị mặc định của Windows; chọn tay thì **thắng** tự động. Nút ▶ nghe thử hiệu ứng riêng vẫn ra loa máy tính. Lưu theo `deviceId` (không theo tên) ở khoá `audioSink`. Rút thiết bị đang chọn thì app tự về Tự động và báo "Thiết bị âm thanh đã bị rút, về Tự động".
  - **Giới hạn:** khi đang dùng **khung YouTube nhúng** (trình phát IFRAME), tiếng YouTube **không đổi loa được**, chỉ clip LED và hiệu ứng riêng đổi được; hộp Loa ra có dòng nhắc "Đang dùng khung YouTube nhúng". Ở chế độ phát thường (STREAM) thì đổi được.
- **Tai nghe nghe trước (Preview)** (trong hộp **Loa ra**: dòng **Tai nghe nghe trước (Preview): TẮT/BẬT** và dòng **Thiết bị tai nghe: …**; khoá `previewMonitor` mặc định **TẮT** và `previewSink`): bật lên thì **clip trong khung Preview** có tiếng, ra đúng thiết bị tai nghe để bạn nghe trước khi đưa lên LED. Chỉ nghe **clip trong Preview**, **không** phải tiếng karaoke (karaoke đi theo Program). App **không cho bật** khi chưa chọn tai nghe ("Chưa chọn tai nghe") hoặc khi tai nghe **trùng loa ra** (nghe trước sẽ lọt ra loa sân khấu: "Tai nghe trùng loa ra"). Đang bật mà rút tai nghe, hoặc loa ra đổi sang đúng tai nghe thì tự **tắt** nghe trước và báo.
- **Hiện tên thiết bị âm thanh** (nút trong hộp Loa ra): Windows/Chromium chỉ cho thấy **tên** thiết bị sau khi app được phép dùng micro, nên chưa có quyền thì danh sách hiện tên tạm "Thiết bị âm thanh 1, 2…". Bấm nút này, app xin quyền **đúng một lần** rồi **dừng micro ngay** (không ghi âm, không giữ micro), sau đó tên thật hiện ra và nút biến mất. Chỉ **trang của chính app** được xin quyền micro; khung YouTube nhúng bị từ chối. Bị từ chối thì app báo "Quyền bị từ chối", máy không có micro thì báo "Máy không có micro" và vẫn chọn được theo tên tạm.
- **Kiểm thử:** `node scripts/master-lock-test.js` · `meter-test.js` · `sinks-test.js` · `perm-test.js` · `gd15-doc-test.js` (trong `npm run check`); giao diện (cần Playwright): `master-pop-ui-test.js` · `master-meter-ui-test.js` · `level-test.js` · `master-level-e2e-test.js` · `audio-sink-ui-test.js` · `preview-monitor-ui-test.js` (trong `npm run check:ui`).
- **GĐ15 đã xong.**

## Karaoke thông minh: chip lọc, thể loại gợi ý, câu tìm thật
- **Chip lọc** nằm ngay dưới ô tìm kiếm, một hàng duy nhất (cửa sổ chật thì cuộn ngang, lăn chuột cũng cuộn): **Tone nam · Tone nữ · Song ca · Beat chuẩn · Nhạc sống · Remix**. Bấm để bật/tắt, chip đang bật đổi màu. Bật tối đa **3 chip** cùng lúc (bấm chip thứ 4 thì app báo, không đổi). Nút **Bỏ lọc** chỉ hiện khi có chip đang bật.
- Bật/tắt chip thì app **tự tìm lại câu đang xem** (giống nút Karaoke). Đang xem Yêu thích hoặc bài của một kênh thì không bị đá ra: chip áp dụng cho lần tìm sau. Tìm theo tên kênh không ghép chip. Chip không lưu qua lần mở lại app (giống nút Karaoke).
- **Trên điện thoại** có cùng 6 chip, cùng thứ tự, dùng chung với máy tính (bật ở máy nào thì máy kia đổi theo). Dải chip ẩn khi đang tìm theo Kênh. Cho người làm tích hợp: `POST /api/search-filters` với `{"ids":["tone_nam","remix"]}` ghi đè cả danh sách (id lạ/trùng bị bỏ, tối đa 3; thiếu `ids` trả lỗi 400 `INVALID_FILTERS`); `/api/state` có trường `searchFilters`.
- **Câu tìm thật** = câu bạn gõ + từ khoá các chip + chữ "karaoke" (nếu Karaoke đang bật và câu chưa có "karaoke" hay "beat"). Dòng trạng thái dưới ô tìm kiếm ghi rõ, ví dụ: `Kết quả cho “bolero” · câu tìm thật: “bolero tone nam karaoke”`. Không có chip và không bật Karaoke thì dòng giữ y như cũ.
- **Cuộn tải thêm không bị lẫn:** các trang cuộn của một lần tìm luôn dùng đúng chip và Karaoke của lần tìm đó, đổi chip giữa chừng không làm lẫn kết quả.
- **Ưu tiên bản có lời:** khi Karaoke bật, kết quả có "karaoke / lyrics / beat" trong tiêu đề được đưa lên trước. Chỉ đổi thứ tự, không bỏ kết quả nào.
- **Thể loại gợi ý** nằm chung trong menu **Danh Mục** (không có khu riêng): Bolero, Nhạc Trịnh, Nhạc Trẻ, Cưới Hỏi, Thiếu Nhi, Nhạc Xuân, Quê Hương, Cách Mạng, và 7 nút nhanh **Hot · TikTok · AI · DJ · Chill · Instrumental · Nền LED**. Người dùng mới có sẵn. Người dùng cũ **không bị ghi đè**: bấm **Thêm thể loại gợi ý** trong menu Danh Mục để nối phần còn thiếu vào cuối (bấm lại thì báo đã đủ; tối đa 60 thể loại).
- **Thể loại tự bật/tắt Karaoke:** thể loại có trường `kar` (`on` = bật, `off` = tắt) sẽ đặt Karaoke trước khi tìm. "Nền LED" là `off` (nền động không cần chữ karaoke) nên chọn nó thì Karaoke tự tắt và app báo; thể loại không có `kar` giữ nguyên trạng thái hiện tại. Trường `kar` được lưu cùng thể loại trong `settings.json` (khoá `cats2`) và không mất khi sửa tên, di chuyển hay xoá mục khác.

## Font cho Template (chạy offline, đủ dấu tiếng Việt)

Template cưới dùng **58 họ font nhúng sẵn** trong `renderer/fonts/` (U12.3; giấy phép OFL, mỗi font có file `OFL-<tên>.txt`), nên máy không có mạng vẫn hiện đúng chữ có dấu tiếng Việt. Font chia 4 nhóm: Chữ viết tay (12) · Có chân sang trọng (16) · Không chân (19) · Trang trí (11); trong trình soạn có ô **Tìm font…** và nhóm font. Tám font gốc ban đầu: Cormorant Garamond, Great Vibes, Playfair Display, Dancing Script, Pacifico, Lobster, Montserrat, Be Vietnam Pro. Mỗi file được cắt chỉ giữ chữ Latin, Latin mở rộng và tiếng Việt (kể cả dấu ghép); bộ 58 họ nặng thêm khoảng 2,9 MB so với bản 8 font. Muốn dùng font riêng thì **Nạp font từ máy** (TTF/OTF/WOFF), xem mục «U12.2a» cuối tài liệu.

- Thêm font mới: bỏ file `.woff`/`.woff2` vào `renderer/fonts/`, thêm một khối `/* BEGIN ... */ ... /* END ... */` vào `fonts.css`, thêm tên vào danh sách font (`main/templates.js` và `renderer/tpl.js`), rồi chạy `npm run check` và `npm run check:ui` để kiểm dấu tiếng Việt.
- Có sẵn `node scripts/fonts-fetch.js` (hoặc `npm run fonts`) để tải lại font từ Google Fonts khi máy có mạng; không cần dùng nếu đã có đủ file.
- Muốn bắt buộc đủ cả bộ font gốc khi kiểm tra: đặt `FONTS_STRICT=1` rồi chạy `npm run check` / `npm run check:ui`.

## Mẫu Template có sẵn

Có 163 mẫu trong `renderer/templates/` (mỗi mẫu một file `.json`, liệt kê trong `index.json`): 11 mẫu viết tay ở bảng dưới, 12 mẫu thử, 20 mẫu **lô 1 (Thành Hôn + Tân Hôn, U12.6)**, 20 mẫu **lô 2 (Vu Quy, U12.7)** 20 mẫu **lô 3 (Ăn Hỏi 7 · Đính Hôn 5 · Đạm Ngõ 4 · Gia Tiên 4, U12.8)** 20 mẫu **lô 4 (Báo Hỷ 10 · Chào mừng 10, U12.9)** 20 mẫu **lô 5 (Save the date 7 · Thiệp mời 7 · Cảm ơn 6, U12.10)** 20 mẫu **lô 6 (Sinh nhật 7 · Thôi nôi 7 · Đầy tháng 6, U12.11)** và 20 mẫu **lô 7 (Tân gia 5 · Khai trương 5 · Tất niên 5 · Họp mặt 5, U12.12)** do **bộ sinh mẫu** tạo (xem mục «Bộ sinh mẫu» cuối phần này):

| Nhóm | Mẫu | Cảnh |
|---|---|---|
| Vu Quy | Lễ Vu Quy · Đỏ hỷ | 2 |
| Tân Hôn | Lễ Tân Hôn · Vàng | 2 |
| Ăn Hỏi | Lễ Ăn Hỏi · Hồng đỏ | 2 |
| Đạm Ngõ | Lễ Đạm Ngõ · Rượu vang | 2 |
| Đính Hôn | Lễ Đính Hôn · Xanh ngọc | 2 |
| Gia Tiên | Lễ Gia Tiên · Nâu đỏ | 2 |
| Thành Hôn | Lễ Thành Hôn · Xanh navy | 2 |
| Chào mừng | Chào mừng quý khách | 1 |
| Cảm ơn | Cảm ơn quý khách · Đỏ vàng | 1 |
| Sinh nhật | Sinh nhật · Hồng kem | 2 |
| Thôi nôi | Thôi nôi · Xanh nắng | 2 |

Các mẫu lễ cưới có cảnh 1 (tên cô dâu chú rể, giờ, ngày dương, âm lịch, địa điểm) và cảnh 2 "Gia đình hai họ" (Nhà Trai, Nhà Gái, lời chúc). Chữ tự đổi theo thông tin lễ: ô nào để trống thì dòng đó tự biến mất, không để lại dấu "&" hay dấu nối thừa. Mẫu **Sinh nhật** và **Thôi nôi** lấy ô **Loại lễ** làm tên bé hoặc người được mừng (ví dụ "Bé Bảo An 1 tuổi"), không dùng ô chú rể/cô dâu.

Đưa mẫu lên **Preview** của Bàn LED làm bằng nút **Lên Preview** trong cửa sổ soạn mẫu (16.9c). Nút **Lên LED** (16.9d) đưa thẳng lên màn LED; **Đặt làm màn chờ** (16.9e) dùng mẫu cho màn chờ; ảnh các mẫu xem ở `docs/nghiem-thu/16.5-*.jpg`.

### Thông tin lễ cưới (nhập một lần)
Mở: chế độ **FULL** → mở ngăn **BÀN LED** → nút ⚙ ở mép phải → mục **TEMPLATE CƯỚI · Thông tin lễ cưới…** (KARAOKE không thấy mục này).
- Có 13 ô: Loại lễ, Chú rể, Cô dâu, Ngày dương lịch, Giờ, Địa điểm, Nhà trai, Nhà gái, Ông/Bà nhà trai, Ông/Bà nhà gái, Lời chúc (tối đa 3 dòng). Ô nào để trống thì dòng chữ tương ứng trên mẫu tự ẩn.
- Chọn **Ngày dương lịch** thì ngay dưới hiện thứ trong tuần và ngày âm lịch (ví dụ 20/12/2026 là Chủ Nhật, ngày 12 tháng 11 năm Bính Ngọ). Chỉ nhận ngày từ 1900 đến 2199.
- **Enter** ở ô một dòng: xuống ô kế (ô cuối thì lưu). **Ctrl+Enter**: lưu. **Esc**: đóng; nếu có thay đổi chưa lưu thì báo và phải bấm Esc lần nữa mới bỏ.
- **XOÁ HẾT** phải bấm hai lần. Thông tin được lưu trong máy, mở lần sau vẫn còn; mọi mẫu Template dùng chung thông tin này.
- Hộp này chỉ ghi thông tin, không đụng nhạc, hàng đợi hay hình đang chiếu trên LED.

### Bộ sinh mẫu (U12.5) — làm thêm hàng trăm mẫu mà không phải vẽ tay
`scripts/tpl-gen.js` ghép **bố cục** (Cổ điển · Dải · Oval) × **bảng màu** (Đỏ Vàng · Navy Bạc · Hồng Phấn · Ngọc · Kem Nâu · Mận · Rêu · Đen Vàng) × **hoạ tiết động** (Hoa Rơi · Bụi Vàng · Tim Bay · Lung Linh · Bướm Bay) × **dịp** (Thành Hôn · Tân Hôn · Vu Quy · Ăn Hỏi · Đính Hôn) thành file mẫu `<dịp>-<bố cục>-<màu>-<hoạ tiết>.json`. Mỗi mẫu sinh ra có sẵn **nền động** (LED FX «Cưới» chạy dưới chữ), **hiệu ứng chữ** (tên cô dâu chú rể tô ánh kim và hiện/lấp lánh theo hoạ tiết) và 2 cảnh (chào + hai họ).
- **Lô mẫu (U12.6):** `node scripts/tpl-gen.js --lot=1` kiểm tra lô 1 (20 mẫu: 10 Thành Hôn + 10 Tân Hôn), thêm `--write` để ghi; `--lot=2` là lô 2 (20 mẫu Vu Quy, U12.7); `--lot=3` là lô 3 (20 mẫu: Ăn Hỏi 7, Đính Hôn 5, Đạm Ngõ 4, Gia Tiên 4, U12.8 — nhóm «Đạm Ngõ» giữ đúng chính tả của mẫu viết tay có sẵn để cùng một nhóm; hai dịp mới «Đạm Ngõ» và «Gia Tiên» thêm vào `OCCASIONS`, dịp có thể đặt dòng dẫn riêng ở cảnh 2 bằng trường `intro`); `--lot=4` là lô 4 (20 mẫu: Báo Hỷ 10, Chào mừng 10, U12.9 — hai dịp mới `bao-hy`, `chao-mung`; nhóm «Chào mừng» chung với mẫu viết tay); `--lot=5` là lô 5 (20 mẫu: Save the date 7, Thiệp mời 7, Cảm ơn 6, U12.10 — ba dịp mới `save-the-date` (tên mẫu ghi «Hẹn Ngày» cho vừa 40 ký tự, nhóm vẫn là «Save the date»), `thiep-moi`, `cam-on`); `--lot=6` là lô 6 (20 mẫu: Sinh nhật 7, Thôi nôi 7, Đầy tháng 6, U12.11 — ba dịp mới `sinh-nhat`, `thoi-noi`, `day-thang` là dịp **MỘT người chính** (cờ `single` trong `OCCASIONS`): cảnh 1 chỉ có `{chuRe}` (ô «Chú rể (hoặc tên người chính)» — tên bé/người được mừng), cảnh 2 chỉ có một khối «Gia đình: {nhaTrai}» + địa điểm + lời chúc, không có `{coDau}`/`{nhaGai}`; nhóm «Sinh nhật» và «Thôi nôi» chung với mẫu viết tay); `--lot=7` là lô 7 (20 mẫu: Tân gia, Khai trương, Tất niên, Họp mặt, mỗi dịp 5 mẫu, U12.12 — bốn dịp mới `tan-gia`, `khai-truong`, `tat-nien`, `hop-mat` cũng là dịp một người/đơn vị chính (cờ `single`); nhãn «Gia chủ»/«Đơn vị»/«Gia đình» đặt bằng trường `fam`; cả 7 lô xong, tổng 163 mẫu, vượt mục tiêu ~150) (công thức nằm ở `LOTS` trong `scripts/tpl-gen.js`). Test: `templates-lot-1-test`, `templates-lot-2-test`, `templates-lot-3-test`, `templates-lot-4-test`, `templates-lot-5-test`, `templates-lot-6-test`, `templates-lot-7-test`. Vẽ thật các mẫu sinh ra mất rất lâu nên chạy từng phần: `TPL_SLICE=1/4 node scripts/templates-builtin-test.js` … `TPL_SLICE=4/4`, hoặc chỉ các mẫu mới bằng `TPL_ONLY='^(tan-gia|khai-truong|tat-nien|hop-mat)-' node scripts/templates-builtin-test.js` (`TPL_ONLY` = biểu thức chính quy lọc theo id).
- `node scripts/tpl-gen.js` — chỉ kiểm tra và in danh sách 12 mẫu thử; `node scripts/tpl-gen.js --write` — ghi file và thêm vào `index.json` (không đụng mẫu cũ); `node scripts/tpl-gen.js --all` — đếm toàn bộ tổ hợp hợp lệ (hiện 1440 tổ hợp).
- Mẫu chỉ được ghi khi qua kiểm tra: dữ liệu sạch, chữ không tràn khung/không chồng nhau (tên cô dâu chú rể vừa 1 dòng), chữ đủ tương phản với nền, không trùng id/tên/nội dung, có nền động + hiệu ứng chữ. Hỏng một điều là bộ sinh không ghi gì.
- Thêm bảng màu/hoạ tiết/bố cục: sửa `PALETTES`, `MOTIFS`, `LAYOUTS` trong `scripts/tpl-gen.js`, rồi `npm run check` (`tpl-gen-test`) và `npm run check:ui` (`templates-builtin-test`: vẽ thật, 3 khung chuyển động khác nhau, ảnh `docs/nghiem-thu/u12.5-<id>-3khung.jpg`).

Thêm mẫu mới: tạo file `<id>.json` (id chỉ gồm chữ thường, số, gạch ngang, trùng tên file), thêm tên file vào `index.json`, rồi chạy `npm run check:ui` để kiểm chữ không tràn khung và không chồng nhau.

## Soạn mẫu Template (cửa sổ riêng) và dùng mẫu trên LED

Mở: chế độ **FULL** → ngăn **BÀN LED** → nút ⚙ → **Soạn mẫu Template…** (KARAOKE không thấy mục này). Cửa sổ soạn mẫu là cửa sổ riêng, không làm dashboard thêm cột nào.

**Sửa mẫu**
- Danh sách mẫu theo nhóm (mẫu có sẵn, rồi MẪU CỦA TÔI). **Lọc theo nhóm (U12.13a):** ô chọn ở đầu danh sách, mặc định «Tất cả (n)» (hiện đủ như cũ); chọn một nhóm (ví dụ «Sinh nhật (8)») thì chỉ hiện mẫu nhóm đó, số trong ngoặc là số mẫu; «Mẫu của tôi (m)» chỉ hiện mẫu của bạn. Đổi nhóm không đổi mẫu đang mở. Khung xem 16:9 và tab cảnh. Chọn lớp bằng chuột hoặc bằng danh sách lớp.
- **Kéo** để dời (dính đường giữa khung, giữ **Alt** để tắt dính, **Esc** giữa lúc kéo để huỷ). **Kéo chấm** để đổi cỡ. **Nhấp đúp** (hoặc Enter/F2) để sửa chữ; **Ctrl+Enter** hoặc bấm ra ngoài là xong, Esc huỷ. Chỗ trống như {chuRe} giữ nguyên để điền theo Thông tin lễ.
- **Mũi tên** dời đúng 1 px (giữ **Shift** = 10 px, tính theo khung 1920×1080). Nút ▲ Lên / ▼ Xuống / Nhân bản / Xoá; phím `]` `[` đổi thứ tự, **Ctrl+D** nhân bản, **Delete** xoá.
- **Hoàn tác / Làm lại** (Ctrl+Z, Ctrl+Y) tối đa **50 bước**. Mẫu tối đa **40 lớp** cộng mọi cảnh.
- **Chuỗi cảnh**: + Thêm cảnh, Nhân bản cảnh, Xoá cảnh, ◀ ▶ dời cảnh. Tối đa **6 cảnh**, mỗi cảnh **1,5 đến 60 giây** (ngoài khoảng thì tự kẹp và báo). Hết cảnh cuối tự quay về cảnh đầu. **▶ Phát thử** chạy cả chuỗi; Esc hoặc ■ Dừng để dừng.

**Lưu và xuất**
- **Lưu mẫu** (Ctrl+S): mẫu của tôi thì ghi đè; mẫu có sẵn không bao giờ bị đổi mà lưu thành bản mới trong MẪU CỦA TÔI. **Lưu bản mới** luôn tạo thêm. **Xoá mẫu** (chỉ mẫu của tôi) bấm hai lần trong 5 giây. Tối đa **30** mẫu của tôi, tên tối đa 40 ký tự.
- **Xuất PNG**: cảnh đang xem thành ảnh **1920×1080**, chữ đã điền theo Thông tin lễ, lấy đúng bản đang sửa dù chưa lưu.

**Đưa mẫu lên màn hình** (đều dùng bản đang sửa, chữ điền theo Thông tin lễ ở lúc bấm; không đụng nhạc, hàng đợi)
- **Lên Preview**: lên ô Preview của Bàn LED để soi trước, rồi dùng CUT / FADE / Quick Play / T-bar như clip thường.
- **Lên LED**: lên thẳng màn LED bằng kiểu chuyển cảnh đang chọn ở nút FADE. Phải **bấm hai lần trong 4 giây** để khỏi lên nhầm giữa buổi lễ. Muốn về lời karaoke bấm nút **K** ở Bàn LED.
- **Đặt làm màn chờ**: dùng cho chế độ MÀN CHỜ, không tự bật màn chờ; ưu tiên hơn video/hình chờ; còn đó sau khi tắt mở app. Dùng được cả ở KARAOKE.
- **Kho màn chờ (U12.13b–c)**: nút **Kho màn chờ ▾** cạnh «Đặt làm màn chờ». Kho là danh sách **tối đa 12** mẫu đã điền chữ, có tên (tối đa 40 ký tự) để chọn lại nhanh. Gõ tên (ô điền sẵn tên mẫu) rồi bấm **Lưu vào kho** hoặc Enter: trùng tên (không phân biệt hoa/thường) thì ghi đè mục cũ, kho đầy thì báo và phải xoá bớt. Mỗi mục có **Đặt làm màn chờ** (đi đúng đường của nút «Đặt làm màn chờ»: màn đang ở chế độ màn chờ thì đổi ngay) và **Xoá** (bấm hai lần trong 5 giây). **Chỉ lưu vào kho thì màn chờ đang đặt không đổi; xoá khỏi kho cũng không đụng màn chờ đang đặt.** Chữ đã điền theo Thông tin lễ cưới **ở lúc bấm Lưu vào kho**; đổi thông tin lễ sau đó thì lưu lại. Esc hoặc bấm ra ngoài để đóng hộp; đang Phát thử thì nút bị khoá. Kho nằm trong cài đặt của máy, **«Về mặc định» không xoá kho**; kho **chưa đi cùng file dự án**. Không đụng nhạc, hàng đợi (R11). Tầng giao diện: Tầng 2 (chuẩn bị trước giờ diễn); không đụng KARAOKE.

**Mẫu trong lưới clip và Kịch Bản**
- **Lưới clip** (Bàn LED mở rộng): nút **💍 Mẫu** đặt một mẫu vào ô trống đầu tiên; ô có menu ⋯ → **Đổi mẫu**. Ô chỉ lưu id mẫu, nên bấm **GO / Cut / soi trước** lúc nào cũng ra chữ theo Thông tin lễ hiện có. Mẫu bị xoá thì ô thành **Bị mất**.
- **Kịch Bản**: bảng chọn nguồn có thẻ **Mẫu Template** (thêm nhiều lá một lúc hoặc gán vào ô trống). Lá hiện nhãn "Template"; ▶ đưa mẫu lên LED (chữ điền lúc chạy). Ở KARAOKE báo cần đổi sang FULL. Nạp bộ vào hàng đợi và "kế tiếp" bỏ qua lá Template.
- **Điện thoại**: nút LED hiện clip Template như clip thường và bấm được; lá Template trong Kịch Bản bấm được như các lá khác. Mẫu đã xoá thì mờ và báo "mẫu đã bị xoá".

- **GĐ16 đã xong.**

## SMIX (chế độ SMIX): cửa sổ ma trận lớp × cột
Chỉ có ở chế độ **SMIX**. Ở KARAOKE và FULL không có nút nào mới. Ở SMIX thanh trên cùng có thêm **một nút "Mở SMIX"** (bên trái nút Chế độ): bấm để mở **cửa sổ SMIX riêng**; bấm lần nữa thì đưa cửa sổ đang mở lên trước (chỉ có một cửa sổ). Chuyển sang KARAOKE hoặc FULL thì cửa sổ SMIX **tự đóng**, còn các lớp, ô và clip đang chọn vẫn giữ nguyên (nằm ở bộ não của app) nên quay lại SMIX là thấy như cũ. Đóng cửa sổ dashboard thì cửa sổ SMIX đóng theo.
- **Ma trận mặc định 4 lớp × 6 cột** (từ U4.3 bấm **＋ Cột** để thêm tới **16 cột**). Hàng đầu là **lớp cao nhất** (nằm trên cùng khi trộn hình), hàng cuối là Lớp 1. Mỗi ô là một clip lấy từ **lưới clip 12 ô** của Bàn LED; SMIX chỉ nhớ "ô này là clip nào", không chép file. Xoá clip khỏi lưới thì ô đó tự trống, lớp đang chạy clip đó dừng.
- **Gán clip cho ô:** bấm ô trống (dấu **＋**) → hộp chọn clip (chọn tab của lưới clip, bấm clip). Muốn **đổi** hoặc **xoá** ô đã có clip: bấm **chuột phải** (hoặc Shift + bấm, hoặc phím **F2**) rồi chọn clip khác hoặc **Xoá ô**; hoặc chọn ô rồi nhấn **Delete**. Clip bị mất file hiện chữ đỏ.
- **Chạy:** bấm ô có clip = clip đó **chạy trên lớp của ô** (ô sáng xanh, có dấu ▶; ô khác cùng lớp sẽ thay clip cũ). Bấm **tên cột** (▶ Cột 1…) = chạy **cả cột**: mọi ô có clip chạy trên lớp của nó; lớp nào ô trống thì **giữ nguyên** clip đang chạy. Cột chưa có clip nào thì báo rõ, không đổi gì.
- **Mỗi lớp chỉ có:** tên · nút **Ẩn** · nút **Riêng** (chỉ hiện lớp này, các lớp khác tạm ẩn; lớp mờ đi khi không hiện) · nút **■** (dừng lớp này) · nút **⚙** · một thanh **độ mờ** 0–100%. Mọi thứ còn lại nằm trong **⚙** (hộp nhỏ, Escape hoặc bấm ra ngoài để đóng): **Chế độ trộn** (Bình thường · Cộng · Nhân · Làm sáng) và **Bus** (T · A · B). **Vùng LED** (18.6) cũng nằm trong ⚙.
- **Gán lớp → vùng LED (18.6, "đa cánh"):** trong ⚙ của lớp có ô **Vùng LED**: *Toàn khung* hoặc một vùng đã vẽ trong **Map LED** (GĐ17). Lớp gán vùng chỉ chiếu **đúng hình chữ nhật của vùng** (phần ngoài vùng vẫn đen), nên **mỗi lớp một vùng = nhiều cánh**: ví dụ lớp 1 chạy clip cho cánh trái, lớp 2 chạy clip khác cho cánh phải, lớp 3 để Toàn khung làm nền. Lớp có vùng hiện **chip ▭ tên vùng** ở hàng dưới tên lớp. Danh sách vùng cập nhật ngay khi bạn đổi Map LED (kể cả khi ⚙ đang mở); sửa kích thước vùng trong Map thì lớp theo ngay, **không tải lại video**. Điều kiện: phải đặt **cỡ xuất ra LED** (hoặc dùng một Map LED); khi canvas để **Tự động** thì chưa có vùng nào (ô chọn tắt và có hướng dẫn) và mọi lớp chiếu toàn khung. Nếu vùng đã gán bị **xoá khỏi Map đang dùng**, app vẫn nhớ lựa chọn, chip chuyển **vàng**, ô chọn ghi *"Vùng không còn"* và lớp **tạm chiếu toàn khung** (không mất hình) cho tới khi bạn chọn vùng khác. Chỉ chọn được vùng có trong Map đang dùng (vùng lạ bị từ chối). Dùng chung hệ vùng với Bàn LED ở FULL; SMIX không chạy 17B (nhiều cửa sổ).
- **Thanh A/B (18.5)** nằm ở thanh trên của cửa sổ SMIX, dạng crossfader giữa hai nhóm lớp. Lớp ở **bus A** càng kéo sang B càng mờ (hết hẳn khi kéo hết sang B); lớp ở **bus B** hiện dần (chưa thấy khi ở A); lớp ở **bus T** (mặc định) **không bị ảnh hưởng**. **Độ mờ thực = độ mờ của lớp × phần A (hoặc B)**, ví dụ lớp bus A độ mờ 80% khi thanh ở 25% (nghiêng về A): 0,8 × 0,75 = 60%. Lớp nào đang ở bus A/B có **chip A/B** nhỏ ở hàng dưới tên lớp; chưa lớp nào ở A/B thì thanh A/B mờ đi. Lớp bị tắt hẳn bởi thanh A/B được xử lý như độ mờ 0: video **tạm dừng** và nhả chỗ giải mã cho lớp khác. Cách dùng: đặt hai lớp (ví dụ cảnh nền cũ và cảnh mới) lần lượt vào A và B, chạy clip cho cả hai rồi kéo thanh để chuyển cảnh êm.
- **Hàng Nhịp (BPM) (18.7)** nằm ngay dưới thanh trên của cửa sổ SMIX: ô số **BPM** (từ **30 đến 300**, gõ số rồi Enter; mặc định 120) · **Gõ nhịp** (hoặc phím **T**: gõ theo bài hát từ 2 lần trở lên, máy lấy **trung vị của 4 lần gõ gần nhất**; nghỉ quá **2 giây** thì tính lại từ đầu) · **/2** (chậm một nửa) · **×2** (nhanh gấp đôi) · **▶ Chạy nhịp** (bấm lần nữa thành **⏸ Dừng hình**: đồng hồ dừng, hình các lớp giữ nguyên) · **Về nhịp 1** (đặt nhịp này làm nhịp 1 của ô nhịp mới; chưa chạy thì bắt đầu chạy) · bốn chấm nhịp và dòng chữ trạng thái. Đồng hồ nằm ở bộ não của app và **bù trôi** nên không lệch dần theo thời gian.
  - **Tự chuyển cột:** *Tắt* · *Mỗi 4 / 8 / 16 nhịp*. Cứ đủ N nhịp thì chạy **cột kế tiếp có clip** (bỏ qua cột trống, hết thì quay vòng về cột đầu). Chỉ chạy khi đồng hồ đang chạy **và đang có lớp chạy**: sau **■ Dừng hết** thì yên lặng, không tự bật lại hình vừa tắt.
  - **Bám nhịp:** *Tắt (chạy ngay)* · *Theo nhịp* · *Theo ô nhịp*. Bật thì bấm ô hoặc cột sẽ **xếp hàng chờ** và chạy ở nhịp (hoặc nhịp 1 của ô nhịp) kế tiếp; lỗi như ô trống vẫn báo **ngay**. **■ Dừng hết** huỷ lệnh đang chờ. Đồng hồ chưa chạy thì bấm là chạy ngay.
  - **Lưu / không lưu:** BPM, Tự chuyển cột và Bám nhịp được lưu cùng cấu hình SMIX; **đồng hồ chạy hay dừng thì không lưu** (mở lại app là đang dừng). Rời chế độ SMIX thì đồng hồ tự dừng ở nhịp kế tiếp và lệnh đang chờ bị huỷ.
- **Bộ clip:** ô chọn **Bộ** ở thanh trên (tối đa 6 bộ), nút **＋ Bộ** thêm bộ trống; mỗi bộ có bảng ô riêng. **■ Dừng hết** dừng mọi lớp.
- **Bàn phím:** mũi tên đi giữa tên cột và các ô · Home/End về đầu/cuối hàng · Enter hoặc Space bấm như chuột · F2 đổi clip · Delete xoá ô · trong hộp chọn clip Tab chỉ quay vòng trong hộp, Escape đóng và trả con trỏ về đúng ô.
- **Vẽ lên màn LED (18.4):** cửa sổ TV vẽ **các lớp đang chạy chồng lên nhau**, lớp cao nằm trên. Mỗi lớp có **độ mờ** riêng (thanh kéo) và **chế độ trộn**: *normal* (che), *cộng* (sáng dần lên, dùng `plus-lighter`), *multiply* (tối đi), *screen* (sáng nhẹ); từ U4.3 thêm *lighten*, *overlay*, *difference*, *color dodge* (xem mục «Thêm cột và chế độ trộn mới»). Các lớp trộn với **nền đen** của SMIX chứ không trộn với karaoke bên dưới. Chuyển cột/đổi ô chỉ đổi đúng lớp liên quan, các lớp khác **không bị tải lại hay phát lại từ đầu**.
- **Đồng hồ FPS + cảnh báo quá tải (18.8):** ở thanh trên của cửa sổ SMIX có ô **FPS** = số hình mỗi giây mà **màn LED đang vẽ thật** (xanh khi ổn, đỏ khi máy quá tải). Thanh dưới có dòng **\"Hình/giây từng lớp: Lớp 1 30 · Lớp 2 29\"** cho các lớp video đang chạy. Ô hiện **—** khi chưa có video nào chạy, khi cửa sổ LED đang ẩn/thu nhỏ (lúc đó trình duyệt không vẽ nên không đo được) hoặc khi chưa có số liệu; **…** là đang đo (cần khoảng 1 giây sau khi clip bắt đầu chạy). Chỉ đo **khi cửa sổ SMIX đang mở** (đóng cửa sổ hoặc rời SMIX thì ngừng đo, không tốn máy).
  - **Khi nào báo \"quá tải\":** một lớp bị coi là chạy chậm khi số hình/giây thấp hơn 75% tốc độ gốc của clip (clip 15 fps chạy đủ 15 fps thì **không** bị báo oan), hoặc video chạy chậm hơn đồng hồ thật (dưới 85%), hoặc trình duyệt phải bỏ hơn 15% số khung. Phải chậm **liên tục từ 3 giây** mới báo (chậm thoáng qua không báo) và chỉ hết báo sau khi ổn định **2 giây** (không nhấp nháy). Lớp đang tải, đang tua, tạm dừng/ẩn **không** bị đổ lỗi. Nếu chỉ cả màn LED vẽ dưới 20 hình/giây trong lúc có video chạy thì báo chung cho cả màn.
  - **Báo ở đâu:** lớp chậm có **viền đỏ** ở khung tên lớp; thanh dưới hiện câu *\"Máy đang quá tải: Lớp 2 (11 hình/giây) chạy chậm. Giảm số lớp video, dùng clip H.264 từ 1080p trở xuống hoặc Ẩn bớt lớp.\"* Câu này nằm chung chỗ với cảnh báo *\"Vượt 6 video cùng lúc\"* (cả hai có thể cùng hiện). Quá 3,5 giây không có số liệu mới thì số cũ và cảnh báo cũ **tự bỏ** (không treo cảnh báo).
  - **Cách xử lý khi báo:** ẩn bớt lớp video (lớp ẩn/độ mờ 0 được tạm dừng nên nhẹ máy ngay), thay bằng hình tĩnh, dùng clip đã nén H.264 ≤ 1080p, hoặc hạ cỡ xuất ra LED. Đây chỉ là **cảnh báo**, app không tự dừng hay đổi lớp nào của bạn.
- **Tiết kiệm máy:** lớp **bị Ẩn**, lớp **không phải Riêng** khi đang có lớp Riêng, hoặc lớp **độ mờ 0%** thì video **tạm dừng** (clip vẫn giữ, hiện lại là chạy tiếp ngay) và không chiếm chỗ giải mã. Giới hạn **6 video giải mã cùng lúc** (cấu hình `maxVideos`, 1–12): vượt thì lớp **thấp hơn được giữ chỗ trước**, lớp video vượt trần **không chạy** và cửa sổ SMIX báo *"Vượt 6 video cùng lúc: … chưa chạy"* (viền vàng ở tên lớp). Hình tĩnh và Template cưới không tính vào trần.
- **FTB, Đen, Chờ, Test pattern:** FTB làm tối cả các lớp SMIX (như hộp clip). Màn **Đen/Chờ/TEST** che các lớp, clip vẫn chạy bên dưới; về LIVE là hiện lại. Rời chế độ SMIX thì các lớp **được dọn khỏi màn LED** (không giải mã gì), quay lại SMIX thì vẽ lại đúng như cũ. Âm lượng và loa ra của clip SMIX đi theo âm lượng nhạc + mục Loa ra giống clip Bàn LED (clip mặc định tắt tiếng).
- **Lưu ý:** clip **nền động** (`fx`, GĐ19) gán vào ô và chạy trên lớp như clip khác (xem mục "Nền động LED FX"); clip mất file hoặc hiệu ứng không còn thì lớp để trống. SMIX không đụng nhạc, hàng đợi, Bàn LED hay màn hình (R11).
- **Lưu trữ:** khoá `kmix` trong `settings.json` (lớp, bộ, ô, độ mờ...). Phần **đang chạy** chỉ nằm trong bộ nhớ: mở lại app thì SMIX bắt đầu sạch, cấu hình còn nguyên.
- Kiểm thử: `node scripts/kmix-main-test.js` (nối main) · `node scripts/kmix-plan-test.js` (kế hoạch vẽ) · `node scripts/kmix-render-main-test.js` (nối main → TV) · `node scripts/kmix-ui-test.js` (cửa sổ SMIX, gồm ⚙ và thanh A/B) · `node scripts/kmix-layers-ui-test.js` (vẽ lớp trên cửa sổ TV) · `node scripts/kmix-fps-test.js` + `node scripts/kmix-fps-main-test.js` (đồng hồ FPS: bộ đo và phần lọc ở main) · `node scripts/kmix-fps-ui-test.js` (ô FPS/cảnh báo trong cửa sổ SMIX và bộ đo trên cửa sổ TV); các test `*-ui-test` cần Playwright. **Test tổng GĐ18 (18.9):** `node scripts/kmix-all-test.js` (chạy cả chuỗi SMIX với đồng hồ giả, không cần Electron/mạng) · `node scripts/gd18-doc-test.js` (tài liệu này khớp với code: hằng số, nút, danh sách test). Có đủ trong `npm run check` / `npm run check:ui`.
- **GĐ18 đã xong.** Chưa làm (để cuối, theo kế hoạch): ghi hình đầu ra SMIX và Map Live. Nền động tạo bằng code (`fx`) đã làm ở GĐ19 (mục ngay bên dưới).

## Nền động LED FX (nền tạo bằng code, không cần file video)
Dùng được ở chế độ **FULL** (lưới clip) và **SMIX**. Ở KARAOKE không có gì mới. Nền động là loại clip **không có file**: cửa sổ LED tự vẽ bằng code, nên chép app sang máy khác vẫn chạy, không bao giờ "mất file".
- **8 hiệu ứng có sẵn:** nhóm **Nền** (5): *Sóng màu · Lưới neon · Plasma · Aurora · Sao lấp lánh*. Nhóm **Cưới** (3, hạt bay): *Cánh hoa hồng rơi · Hoa anh đào · Trái tim bay*, mỗi hiệu ứng đúng **60 hạt**, hạt ra khỏi màn thì tái sinh nên chạy cả ngày không trôi mất. Nhóm Cưới có màu mặc định riêng (đỏ, hồng phấn, hồng đậm).
- **Thêm vào lưới:** trong ngăn Bàn LED, nút **✨ Nền động** (cạnh 💍 Mẫu) mở hộp chọn 8 hiệu ứng; mỗi hiệu ứng có **hình xem trước chạy thật** (tối đa **6** hình cùng lúc, cuộn thì tạm dừng, đóng hộp là gỡ hết). Chọn một hiệu ứng = đặt vào **ô trống đầu tiên của tab đang mở**.
- **Dùng như clip khác:** **GO**, **Cut** và soi trước đưa nền động lên LED; ô đang chiếu tô **đỏ**, đang soi trước tô **xanh**. Menu **⋯** của ô nền động: **Cut · Đổi hiệu ứng… · ⚙ Tuỳ chọn… · Đổi tên · Xoá khỏi lưới** (không có Lặp/Tiếng vì nền động luôn lặp và không có tiếng). Từ điện thoại bấm clip nền động cũng lên LED như clip thường.
- **⚙ Tuỳ chọn… (gập sẵn trong menu ⋯):** **Màu** (hộp chọn màu) · **Tốc độ** từ **0,2× đến 3×** (thanh trượt, chỉnh được bằng ←/→, Home/End) · **Theo nhịp** · nút **↺ Mặc định** (màu riêng của hiệu ứng, tốc độ 1×). Đổi xong **có tác dụng ở lần bấm GO kế tiếp**, nền đang chiếu giữ như cũ.
  - **Theo nhịp:** bật thì nền **chớp sáng một lần mỗi nhịp** theo đồng hồ BPM của SMIX (nhịp đầu ô nhịp chớp mạnh hơn). Chớp tắt dần trong **0,4 giây**, độ sáng thêm **tối đa 24%** nên không loá màn LED. Đồng hồ nhịp dừng thì nền đứng yên, không chớp.
- **Trong SMIX:** gán clip nền động vào ô ma trận và chạy trên lớp như clip khác, có độ mờ, chế độ trộn và Vùng LED riêng. Nền động **không dùng bộ giải mã video** nên **không tính vào trần 6 video**. Lớp bị Ẩn hoặc độ mờ 0% thì nền động **tạm dừng vẽ**, hiện lại là chạy tiếp.
- **Nhẹ máy:** vẽ ở độ phân giải thấp rồi phóng to (Plasma **160 × 90**, các nền khác **960 × 540**), tối đa **30 khung/giây**, cửa sổ ẩn thì không vẽ, vẽ lỗi 3 khung liên tiếp thì tự dừng hiệu ứng đó (không treo máy). Test tự động đo từng hiệu ứng chạy riêng đạt **FPS ≥ 25**.
  - **Nhiều lớp chồng nhau thì tốn máy hơn:** mỗi lớp là một lớp hình 1080p, lại còn trộn màu. Trong môi trường test **không có card đồ hoạ**, 4 lớp nền động chồng và trộn `screen` chỉ đạt khoảng **13 FPS** (1 lớp đạt 30). Con số này **chưa đo trên máy thật có card đồ hoạ**, nên nếu LED bị giật khi chạy nhiều lớp, hãy **Ẩn bớt lớp** hoặc dùng ít lớp nền động hơn, và cho mình biết cấu hình máy.
- **Lưu ở đâu:** ô lưới chỉ lưu **id hiệu ứng + màu + tốc độ (+ Theo nhịp nếu bật)** trong khoá `clips` của `settings.json`; không lưu file, không lưu mã vẽ. Hiệu ứng không còn trong app (đổi bản) thì ô ghi **Bị mất** và báo "Hiệu ứng này không còn trong app", các ô khác không ảnh hưởng. Tuỳ chọn hỏng thì bỏ qua (giữ giá trị đang có), tốc độ ngoài khoảng được ép về 0,2–3.
- Kiểm thử: `node scripts/fx-gen-test.js` (khung chạy, 8 hiệu ứng) · `node scripts/fx-clip-test.js` (clip nền động, SMIX) · `node scripts/fx-opts-test.js` (màu/tốc độ/Theo nhịp) · `node scripts/fx-all-test.js` (tổng: mỗi hiệu ứng 2 giây, lưới → Bàn LED → SMIX) · `node scripts/gd19-doc-test.js` (tài liệu) · giao diện (cần Playwright): `node scripts/fx-gen-ui-test.js` · `node scripts/fx-clip-ui-test.js` · `node scripts/fx-opts-ui-test.js` · `node scripts/fx-all-ui-test.js`.
- **GĐ19 đã xong.** Chưa làm (để cuối, theo kế hoạch): ghi hình đầu ra, Map Live. GĐ20 (Dự án: lưu/mở) xem mục **Dự án (lưu / mở)** bên dưới.


## Màn LED: cỡ xuất ra, Map LED, Test pattern, cảnh báo (chế độ FULL / SMIX)
Dùng khi xuất ra màn LED qua bộ xử lý LED (Novastar...). KARAOKE không có các mục này.

**1. Kích thước xuất ra LED** — ⚙ Cài đặt → *Kích thước xuất ra LED*
- **Tự động**: hình lấp đầy cửa sổ LED như trước. Hoặc chọn một trong 5 cỡ có sẵn (1920 × 1080, 1280 × 720, 2560 × 1384, 3840 × 2160, 1280 × 384), hoặc **Nhập Rộng × Cao…** (gõ \"1280 x 384\"; từ **16** đến **16384 × 8192** điểm ảnh, tối đa 8K).
- Nhập đúng số điểm ảnh của màn LED (ví dụ 10 × 3 tấm P3 = 1280 × 384). Hình xuất ở **góc trên bên trái** cửa sổ LED, phần còn lại để đen. Ô Program và Preview trong Bàn LED theo đúng tỉ lệ đó.
- Windows đang để Scale khác 100% thì app tự chia để 1 điểm ảnh = 1 điểm LED và hiện câu cảnh báo; nên đặt Scale = 100% cho màn LED.

**2. Map LED (chia màn thành vùng: giữa, cánh trái, cánh phải...)** — menu **LED ▾ → Mở Map LED…**
- Cửa sổ riêng: kéo hoặc nhập số cho từng vùng, hít mép 1 điểm ảnh, mũi tên dời 1 điểm ảnh. Mỗi vùng nằm trọn trong canvas, mỗi cạnh từ **16** điểm ảnh; tối đa **12** vùng mỗi cấu hình và **10** cấu hình có tên (ví dụ \"Sân khấu A\").
- Mọi sửa nằm trong bản nháp tới khi bấm **Lưu**; đóng lúc chưa lưu thì app hỏi. **Dùng cấu hình này** để áp cho màn LED (bấm lần nữa để bỏ); đang dùng Map thì cỡ theo Map, bỏ Map thì về cỡ trong Cài đặt.
- Clip có thể gắn một vùng để chiếu đúng vùng đó; vùng không còn thì chiếu toàn màn như cũ.
- **Chia nhanh (từ U7.2):** khối **CHIA NHANH** ở cột phải cửa sổ Map LED — xem mục «Map LED nâng cao (U7)» ở cuối tài liệu.

**3. Test pattern** — **LED ▾ → Test pattern ▸** (nhạc vẫn phát): Ô cờ 1 điểm ảnh, Lưới cabinet đánh số (nhập cỡ cabinet 16–1024), Thanh màu, Dải chuyển sắc, Viền biên + đường chéo, Trắng, Đỏ, Lục, Lam. Bấm **Dừng test** để về hình đang phát.

**4. Cảnh báo canvas lớn hơn màn LED** — màn LED nhỏ hơn canvas thì phần thừa bên phải/phía dưới bị cắt; app báo số điểm ảnh bị cắt ở Cài đặt và Map LED. Chỉ cảnh báo, không tự đổi cỡ.

**5. Khác trong menu LED ▾**: *Blackout*, *Màn chờ*, *Tắt LED* (bấm MỞ TV/LED để bật lại). Không mục nào đụng nhạc hay hàng đợi.

- **GĐ17 đã xong.**

## Dự án (lưu / mở): mang dữ liệu sang máy khác (chế độ FULL / SMIX)
Dự án là **một file `.ytp.json`** chứa đúng **6 thứ**: bộ bài, lưới clip, mẫu của tôi, thông tin lễ cưới, SMIX và danh sách Map LED. **Không kèm** âm lượng, chuyển cảnh, hàng đợi, mã điều khiển hay cài đặt khác. Từ **UX.5d** ⚙ của Bàn LED **không còn nhóm Dự án**: **Mới / Lưu / Mở** nằm ở thanh **Dự án** (FULL/SMIX), còn **Hoàn tác mở dự án, Lưu kèm file, Dự án gần đây, Về mặc định** nằm ở **Cài đặt → Dự án** (KARAOKE không thấy gì mới).

1. **Lưu** (thanh Dự án, `Ctrl+S`): chọn nơi lưu, app tự thêm đuôi `.ytp.json`, tên dự án = tên file. Ghi nguyên tử nên file cũ không bao giờ bị ghi dở.
2. **Mở** (thanh Dự án, `Ctrl+O`): hộp xác nhận nêu số bộ bài, lá bài, clip, mẫu, Map LED sẽ nạp và số mục sai sẽ bị bỏ; xác nhận xong mới thay dữ liệu. Mở chỉ **nạp dữ liệu**, không chạy gì trong file; file quá **5 MB**, JSON hỏng, không phải dự án hoặc sai phiên bản thì từ chối; id trùng thì cấp id mới.
3. **Lưu kèm file nhạc/clip vào thư mục dự án** (Cài đặt → Dự án; mặc định TẮT): chép file đang dùng vào thư mục `media` cạnh file dự án, ghi đường dẫn tương đối. Mang `.ytp.json` **cùng thư mục `media`** sang máy khác rồi Mở là không mất file. Có hộp tiến độ, **Huỷ** hoặc `Escape` thì dọn sạch phần chép dở và không ghi file dự án; không ghi đè file có sẵn (trùng tên khác nội dung thành `ten (2).mp3`); không đủ chỗ ổ đĩa thì báo trước khi chép.
4. **Hoàn tác mở dự án** (Cài đặt → Dự án): trước khi thay dữ liệu app ghi **`project.backup.json`** cạnh `settings.json` (chỉ 6 khoá trên); ghi không được thì **không mở**. Hoàn tác hỏi xác nhận, đưa dữ liệu về đúng như trước khi mở rồi xoá bản sao lưu; chỉ lùi **một bước**.
5. **Dự án gần đây** (Cài đặt → Dự án): tối đa **5** mục, mới nhất ở trên, ẩn khi trống; bấm để mở lại (vẫn xác nhận và vẫn sao lưu). File không còn thì báo và tự bỏ khỏi danh sách.
6. **Về mặc định** (từ UX.5b: **Cài đặt → Dự án**, không còn trong ⚙ Bàn LED; lệnh «Về mặc định» trong Ctrl+Shift+P sau này cũng mở mục này): đặt lại **19 cài đặt** (âm thanh, chuyển cảnh, màn LED, gói file) sau khi bấm hai lần và xác nhận, tự sao lưu `settings.backup.json` trước; **không đụng** 6 thứ của dự án, hàng đợi, yêu thích, nhạc đang phát.
7. **Ô thiếu file** sau khi Mở: được **giữ lại** và hiện **Bị mất**, thông báo «N ô đang thiếu file» để bạn gán lại file.

Chỉ cửa sổ chủ làm được các việc trên, **không có đường nào từ điện thoại**. Kiểm thử: `node scripts/project-test.js` · `node scripts/project-io-test.js` · `node scripts/project-pack-test.js` · `node scripts/project-undo-test.js` · `node scripts/project-recent-test.js` · `node scripts/settings-reset-test.js` · `node scripts/project-missing-test.js` · `node scripts/gd20-doc-test.js` (tài liệu) · giao diện (cần Playwright): `node scripts/project-ui-test.js` · `node scripts/project-pack-ui-test.js` · `node scripts/project-undo-ui-test.js` · `node scripts/project-recent-ui-test.js` · `node scripts/settings-reset-ui-test.js` · `node scripts/project-missing-ui-test.js`.
- **GĐ20 đã xong.**

## Tự chạy (các ô clip lần lượt lên LED)
Dùng khi muốn LED **tự chạy cả chuỗi hình** (ví dụ ảnh cưới → video giới thiệu → mẫu chữ) mà không phải bấm từng ô. Chỉ có ở chế độ **FULL** (KARAOKE không có Bàn LED nên không bắt đầu được).

1. **Mở:** ở Bàn LED bấm **LED ▾ → Tự chạy…**. Hộp thoại riêng, không có nút mới ở thanh trên. Đóng bằng **Esc** hoặc **ĐÓNG**; **đóng hộp không dừng Tự chạy**.
2. **Chạy theo:** ô **Chạy theo** chọn nguồn: **Danh sách ô clip (bên dưới)** hoặc **một bộ bài Kịch Bản**. Hai nguồn **không chạy cùng lúc**: đang chạy cái này thì phải Dừng mới chạy cái kia.
3. **Danh sách ô clip:** chọn clip ở ô chọn (xếp theo tab) rồi bấm **Thêm ô**, hoặc **Thêm tất cả**, hoặc **Xoá danh sách**. Mỗi hàng có số thứ tự, tên clip, ô số giây, **▲ ▼** đổi chỗ và **✕** xoá. Tối đa **50 mục**; cho thêm trùng một clip (để xen kẽ). Danh sách trống thì ghi "Chưa có mục nào".
4. **Số giây mỗi mục:** gõ **1–600** giây thì giữ đúng chừng đó. **0** thì video **chạy hết rồi sang mục kế**; ảnh, màu, nền động, web và mẫu chữ hiện **10 giây**. Video đặt **lặp vòng** mà để 0 cũng chỉ giữ 10 giây (vì không bao giờ "chạy hết").
5. **Chuyển cảnh:** 8 kiểu như Quick Play: **Theo ô T-Bar** (mặc định), Cut, Fade, Merge, Wipe, CubeZoom, Stinger 1, Stinger 2. Tick **Lặp lại** thì hết danh sách quay về đầu; tick **Trộn ngẫu nhiên** thì xáo thứ tự lại mỗi vòng.
6. **Bộ bài Kịch Bản:** chọn một bộ ở ô **Chạy theo**; chỉ **lá Clip LED và lá mẫu chữ** tự chạy, theo đúng thứ tự lá. Nhạc, chữ chào mừng, hiệu ứng và ô trống **không** tự chạy (hộp ghi số lá bị bỏ qua). Số giây từng lá đặt ở cửa sổ **Kịch Bản**, ô **Giữ … giây** trên lá clip/mẫu (**trống hoặc 0 = tự động**: video chạy hết, ảnh và mẫu 10 giây).
7. **Bắt đầu / Dừng / Sang mục kế:** nút **BẮT ĐẦU TỰ CHẠY** đổi thành **DỪNG** khi đang chạy; **SANG MỤC KẾ** chuyển ngay (chỉ khi đang chạy). Bấm Bắt đầu thì app **lưu danh sách trước rồi mới chạy**, không bao giờ chạy bằng danh sách cũ. Sửa danh sách khi đang chạy thì **chỉ áp dụng từ lần Bắt đầu sau**.
8. **Dòng trạng thái đầu hộp:** "Đang dừng", "Đang chạy (n/m) · tên clip" (thêm "vòng k" khi lặp), "chờ video chạy hết", "đang chờ MC thả phím M", và lý do dừng (hết danh sách · không mục nào chạy được · bài karaoke mới · chế độ KARAOKE). Mục menu **Tự chạy…** cũng hiện nhãn phụ theo trạng thái.
9. **Khi có sự cố:** clip mất file hoặc đã bị xoá khỏi lưới hiện **màu đỏ + "sẽ bị bỏ qua"**; lúc chạy thì **bỏ qua và báo bằng thông báo nổi**, không bao giờ kẹt. Cả một vòng không chạy được mục nào thì **tự dừng**.
10. **Tự dừng khi cần:** có **bài karaoke mới bắt đầu** thì Tự chạy dừng trước khi Bàn LED về Karaoke (theo tuỳ chọn "Tự về Karaoke" của Bàn LED); đổi sang chế độ **KARAOKE** thì tự dừng. **MC đang bấm `M`**: không Bắt đầu / Sang mục kế được; đang chạy thì đứng chờ tới khi MC thả rồi mới sang mục kế (không bỏ mục); Dừng thì luôn dùng được.

Chỉ cửa sổ trên máy tính dùng được, **không có đường nào từ điện thoại**. Tự chạy **không đụng nhạc và hàng đợi**. Danh sách Tự chạy lưu trong cài đặt máy này, **không đi theo file Dự án** (bộ bài Kịch Bản, kèm số giây **Giữ**, thì đi theo Dự án như cũ) và **không bị Về mặc định xoá**. Kiểm thử: `node scripts/autorun-test.js` · `node scripts/autorun-main-test.js` · `node scripts/autorun-dlg-test.js` · `node scripts/autorun-deck-test.js` · `node scripts/autorun-doc-test.js` · giao diện `node scripts/autorun-ended-ui-test.js` · `node scripts/autorun-dlg-ui-test.js` · `node scripts/autorun-deck-ui-test.js`.
- **Tự chạy (21A) đã xong.**

## Ghi hình (ghi màn LED thành file video)
Dùng khi muốn **lưu lại buổi tiệc**: app ghi đúng **cửa sổ LED** kèm **tiếng đang ra loa** thành file video. Chỉ có ở chế độ **FULL** (KARAOKE không có Bàn LED, SMIX không có menu LED ▾) và **cần đang mở màn LED** (chưa mở thì bấm **MỞ TV/LED** trước).

1. **Mở:** ở Bàn LED bấm **LED ▾ → Ghi hình…**. Hộp thoại riêng, không có nút mới ở thanh trên. Đóng bằng **Esc** hoặc **ĐÓNG**; **đóng hộp không dừng ghi**, mở lại vẫn thấy đang ghi.
2. **Bắt đầu / Dừng:** nút **BẮT ĐẦU GHI** đổi thành **DỪNG GHI** khi đang ghi. Đầu hộp có dòng trạng thái: "Đang dừng" hoặc "● Đang ghi 1:15 · 5,0 MB · file 2" (cập nhật mỗi giây); dòng "Đang ghi vào: …" cho biết file hiện tại. Mục menu **Ghi hình…** cũng hiện nhãn phụ theo trạng thái. Chỉ ghi được **một bản ghi một lúc**.
3. **Chất lượng:** ô **Chất lượng … Mbps** (gõ số) từ **1 đến 50**, mặc định **8** (Full HD). Dưới ô có ước tính, ví dụ "≈ 3,41 GB mỗi giờ". Số ngoài khoảng tự ép về khoảng cho phép.
4. **Tự cắt file:** ô **Tự cắt file mỗi … phút** (gõ số) từ **0 đến 240**, mặc định **30**; **0 = không cắt** (cả buổi là MỘT file, có thể rất lớn). Đến giờ cắt, app mở file mới ngay trên cùng luồng rồi mới đóng file cũ nên **chỗ nối chỉ hụt vài khung hình**; các file đã đóng luôn mở lại xem được.
5. **Thư mục lưu:** mặc định **`Videos\SLED Control Center`** (máy đã có thư mục cũ thì dùng tiếp). **Đổi…** mở hộp chọn thư mục (app thử ghi vào thư mục đó, không ghi được thì từ chối), **Mặc định** về lại thư mục gốc, **Mở thư mục** mở ra trong Explorer. Thư mục tự chọn mà sau này mất hoặc không tạo được thì app **báo lỗi, không âm thầm ghi sang chỗ khác**.
6. **Tên file:** `Ghi-hinh_NĂM-THÁNG-NGÀY_GIỜ-PHÚT-GIÂY.mp4` (hoặc `.webm`); trùng tên thì thêm `-2`, `-3`. App **không bao giờ ghi đè** file có sẵn.
7. **Đang ghi thì khoá đổi thư mục.** Đổi chất lượng hoặc số phút vẫn lưu được nhưng **chỉ áp dụng từ lần ghi sau** (hộp có ghi chú).
8. **MP4 hay WebM:** máy có H.264 thì ghi **MP4**; không có thì ghi **WebM**. ⚠️ File **WebM** phát được nhưng **không có thời lượng và mục lục tua**, nên tua kém trên một số trình phát (VLC thường tua được, một số phần mềm khác thì không); muốn tua tốt hãy dùng máy có MP4 hoặc đổi định dạng bằng phần mềm chuyển file video.
9. **Ba lưu ý luôn hiện trong hộp:** (a) app ghi đúng **cửa sổ LED**, cửa sổ lớn hơn canvas thì file có cả **phần đen** xung quanh, nên đặt cửa sổ LED đúng cỡ canvas; (b) tiếng ghi vào file là tiếng đang ra loa của máy, **kể cả tiếng hệ thống Windows** (thông báo, ứng dụng khác), nên tắt thông báo trước buổi tiệc; (c) máy không cho bắt tiếng hệ thống (loopback) thì bản ghi **không có tiếng**, hộp báo thêm dòng này, hình vẫn được ghi.
10. **Tự dừng khi cần:** đổi sang **KARAOKE** thì ghi tự dừng (vì ở đó không còn chỗ để dừng), báo "Đã dừng ghi hình vì chuyển sang KARAOKE"; sang **SMIX** thì vẫn ghi tiếp, dừng bằng nút **● ĐANG GHI**. **Đóng màn LED**, đầy ổ đĩa, mất ổ lưu hoặc bộ ghi hình lỗi cũng làm ghi dừng. Mọi trường hợp đều **giữ phần đã ghi** và báo đúng lý do kèm số file đã lưu. Bản ghi dừng quá sớm (0 byte) thì **xoá file rỗng**. Tắt app thì file được đóng gọn; hộp điều khiển bị tải lại giữa chừng thì sau **15 giây** không có dữ liệu, app tự đóng file.
11. **Kết thúc:** hiện thông báo nổi 6 giây, ví dụ "Đã lưu 3 file (… , 1:30) trong …", và giữ chữ đó ở dòng trạng thái của hộp.

Ghi hình **nặng máy** (mã hoá video khi đang chiếu LED): laptop yếu có thể giật, hãy thử trước buổi thật và hạ **Chất lượng** nếu cần. Chỉ cửa sổ trên máy tính dùng được, **không có đường nào từ điện thoại**. Ghi hình **không đụng nhạc và hàng đợi**. Cài đặt Ghi hình lưu trong máy này, **không đi theo file Dự án** và **không bị Về mặc định xoá**. Kiểm thử: `node scripts/capture-test.js` · `node scripts/capture-src-test.js` · `node scripts/recorder-test.js` · `node scripts/recorder-src-test.js` · `node scripts/recconf-test.js` · `node scripts/reccut-test.js` · `node scripts/recui-test.js` · `node scripts/rec-doc-test.js` · giao diện `node scripts/capture-ui-test.js` · `node scripts/recorder-ui-test.js` · `node scripts/reccut-ui-test.js` · `node scripts/recui-dlg-ui-test.js` (cần Playwright).
- **Ghi hình (21G) đã xong.**

## Phát lại (chiếu lại chậm vài giây vừa qua của màn LED)
Dùng khi muốn **xem lại khoảnh khắc vừa xảy ra** (cô dâu chú rể cắt bánh, màn bắn pháo hoa...): app **ghi liên tục vài chục giây gần nhất** của màn LED vào bộ nhớ, bấm một nút là **chiếu lại chậm** lên chính màn LED rồi tự trở về hình cũ. Chỉ có ở chế độ **FULL** và **cần đang mở màn LED** (chưa mở thì bấm **MỞ TV/LED** trước). Chỉ làm tab **Phát lại**; các phần cứng chuyên dụng (camera PTZ, Tally, mic MC, DVD/SRT ra, NDI) **không làm**.

⚠️ Đừng nhầm với nút **Phát lại** ở khung phát (biểu tượng ↻): nút đó chỉ **hát lại bài đang phát từ đầu**, không liên quan tới bộ đệm này.

1. **Mở:** ở Bàn LED bấm **LED ▾ → Phát lại…**. Hộp thoại riêng, không có nút mới ở thanh trên. Đóng bằng **Esc** hoặc **ĐÓNG**; **đóng hộp không tắt bộ đệm**, mở lại vẫn thấy đang đệm.
2. **Bật bộ đệm:** tick **Bật bộ đệm phát lại** (mặc định **TẮT**, và **không được nhớ**: mỗi lần mở app bộ đệm luôn tắt). Đầu hộp có dòng trạng thái: "Đang tắt", "Đang bật bộ đệm…" hoặc "● Đang đệm · 12 giây" (cập nhật mỗi giây); mục menu **Phát lại…** cũng hiện nhãn phụ theo trạng thái. **Bỏ tick là giải phóng bộ nhớ ngay** và dừng ghi.
3. **Giữ tối đa … giây:** gõ số từ **10 đến 60**, mặc định **30**; số ngoài khoảng tự ép về khoảng cho phép. Dưới ô có ước tính, ví dụ "≈ 29,1 MB RAM cho 30 giây ở 8 Mbps". Đang đệm mà đổi số giây thì **chỉ áp dụng từ lần bật sau** (hộp có ghi chú).
4. **Tốc độ phát lại:** chọn **0,25×**, **0,5×**, **0,75×** hoặc **1×**, mặc định **0,5×**. Đổi tốc độ **áp dụng từ lần Phát lại kế tiếp**, không đổi cái đang chiếu.
5. **Chỉ số:** dòng "Đã có trong bộ đệm: 12 giây (tối đa 30)" cho biết bộ đệm đang giữ bao nhiêu giây. Bộ đệm tắt thì ghi "Bộ đệm đang tắt" và 4 nút bên dưới **mờ** kèm lời giải thích.
6. **Bốn nút:** **ĐÁNH DẤU ĐIỂM** (lưu mốc thời gian ngay lúc này), **PHÁT LẠI TỪ ĐIỂM ĐÁNH DẤU** (chiếu lại từ mốc đó tới giờ), **5 GIÂY VỪA QUA** và **10 GIÂY VỪA QUA**. Thêm nút **DỪNG PHÁT LẠI** để dừng chiếu ngay, hình LED trở về như cũ. Chọn xong có thông báo, ví dụ "Phát lại 5 giây vừa qua · 3 đoạn (6 giây) · 0,5×".
7. **Làm tròn theo đoạn 2 giây:** bộ đệm ghi từng **đoạn 2 giây**, mỗi đoạn tự đầy đủ để phát được riêng, nên "5 giây vừa qua" **làm tròn lên** thành 3 đoạn (6 giây). Chỗ nối giữa hai đoạn có thể **hụt hoặc trùng vài khung hình**. Bộ đệm chưa đủ số giây thì phát phần đang có và báo "bộ đệm chưa đủ nên phát phần đang có".
8. **Điểm đánh dấu:** chỉ lưu **mốc thời gian**. Mốc đã rớt khỏi bộ đệm (đệm quá nhiều giây kể từ lúc đánh dấu) thì báo **"Điểm đánh dấu đã quá cũ."** và **không phát bậy**; mốc còn quá mới (nằm trong đoạn đang ghi dở) thì báo đợi tối đa **2 giây** rồi bấm lại; chưa đánh dấu mà bấm thì báo "Chưa đánh dấu điểm.". Tắt bộ đệm thì mốc cũng bị xoá.
9. **Chiếu lên LED:** hình chiếu lại nằm ở **lớp riêng** trên hộp clip và SMIX, **dưới** FTB / Stinger / hiệu ứng nên FTB vẫn che được. Video chiếu lại **tắt tiếng** (nhạc đang hát không bị đụng tới), phủ cả cửa sổ LED, hết đoạn cuối thì **tự ẩn và hiện lại hình cũ**. Bấm chiếu lại khi đang chiếu thì **thay thế** cái đang chiếu. Màn đen, màn chờ hoặc Test pattern vẫn che lớp này như che hộp clip.
10. **Tự dừng khi cần:** đổi sang **KARAOKE** hoặc **SMIX** thì bộ đệm tự tắt và việc đang chiếu lại cũng dừng (vì ở đó không còn chỗ để tắt), báo "Đã tắt bộ đệm phát lại vì rời chế độ FULL.". **Đóng màn LED** hoặc bộ ghi hình lỗi thì bộ đệm cũng tự dừng và **giải phóng bộ nhớ**, báo đúng lý do. Chưa mở màn LED thì không bật được bộ đệm, hộp báo "Chưa mở màn LED nên không chiếu lại được." (hoặc lý do tương ứng).
11. **Dùng chung với Ghi hình:** Phát lại và Ghi hình lấy hình từ **cùng một luồng** (cửa sổ LED + tiếng loa), bật cả hai cùng lúc không tốn thêm một luồng; tắt bên này thì bên kia vẫn chạy. Phát lại **chỉ giữ hình trong RAM**, không ghi gì ra đĩa.

Phát lại **nặng máy** hơn bình thường (mã hoá video liên tục khi đang chiếu LED): laptop yếu có thể giật, chỉ nên bật khi cần và hạ **số giây** nếu cần. Bộ nhớ có **trần 256 MB** (20 Mbps × 60 giây vẫn dưới trần), mỗi lần chiếu lại chỉ gửi tối đa **31 đoạn** lên màn LED; quá lớn thì hộp báo "hãy giảm số giây bộ đệm". Chỉ cửa sổ trên máy tính dùng được, **không có đường nào từ điện thoại**. Phát lại **không đụng nhạc và hàng đợi**. Cài đặt Phát lại (số giây, tốc độ) lưu trong máy này, **không đi theo file Dự án** và **không bị Về mặc định xoá**. Kiểm thử: `node scripts/capture-test.js` · `node scripts/replaybuf-test.js` · `node scripts/replaybuf-src-test.js` · `node scripts/replayconf-test.js` · `node scripts/replayui-test.js` · `node scripts/replaycmd-test.js` · `node scripts/replaylayer-src-test.js` · `node scripts/replay-doc-test.js` · giao diện `node scripts/replaybuf-ui-test.js` · `node scripts/replay-dlg-ui-test.js` · `node scripts/replaylayer-ui-test.js` (cần Playwright).
- **Phát lại (21R) đã xong.**

## Phát trực tiếp (phát màn LED lên YouTube Live)
Dùng khi muốn **phát buổi tiệc lên YouTube Live**: app gửi đúng **cửa sổ LED** kèm **tiếng đang ra loa** tới kênh YouTube gắn với **khoá luồng** của bạn. Chỉ có ở chế độ **FULL** (KARAOKE không có Bàn LED, SMIX không có menu LED ▾) và **cần đang mở màn LED** (chưa mở thì bấm **MỞ TV/LED** trước). Cần chuẩn bị **một lần**: file **`ffmpeg.exe`** và **khoá luồng**. Bản build trên GitHub **mặc định đóng gói sẵn ffmpeg** (bản GPL, xem mục U23.4). Nếu build với `bundle_ffmpeg` tắt hoặc chạy từ mã nguồn, bạn tự tải bản **\"full\" hoặc \"essentials\"** (có H.264 và AAC) về máy.

1. **Lấy khoá luồng:** vào YouTube Studio → **Phát trực tiếp** → copy **Khoá luồng** (stream key). Cũng ở đó đặt buổi phát là công khai / không công khai / riêng tư; app **không** quyết định ai xem được.
2. **Mở:** ở Bàn LED bấm **LED ▾ → Phát trực tiếp…**. Hộp thoại riêng, không có nút mới ở thanh trên. Đóng bằng **Esc** hoặc **ĐÓNG**; **đóng hộp không dừng phát**, mở lại vẫn thấy đang phát.
3. **Khoá luồng (BÍ MẬT):** dán vào ô khoá luồng rồi bấm **LƯU KHOÁ** (hoặc nhấn Enter). Ô nhập **xoá ngay** sau khi gửi (kể cả khi lỗi). Khoá chỉ gồm **chữ, số, gạch ngang, gạch dưới, dài 4–100 ký tự**; dán cả đường dẫn `rtmp://…/live2/KHOÁ` thì app lấy đoạn cuối. Khoá được **mã hoá bằng `safeStorage` của Windows** và **không bao giờ hiện lại**; dòng trạng thái chỉ ghi \"Đã lưu khoá luồng (đã mã hoá, không hiển thị lại)\". Máy không mã hoá được thì app **không lưu** (không bao giờ lưu chữ rõ). Nút **Xoá khoá** xoá khoá đã lưu. Máy chủ phát **cố định** là `rtmp://a.rtmp.youtube.com/live2` (khoá chỉ được gửi tới YouTube).
4. **Chất lượng:** ô **Chất lượng … Mbps** từ **0,5 đến 20**, mặc định **4,5** (Full HD 30 khung/giây). Dưới ô có ước tính, ví dụ \"≈ 1,94 GB dữ liệu tải lên mỗi giờ\" và đường truyền **LÊN (upload)** nên có. Ô **Khung hình** chọn **24 / 25 / 30 / 50 / 60**, mặc định **30**. Đang phát mà đổi thì **chỉ áp dụng từ lần phát sau**. Màn LED lớn hơn **1920×1080** thì được **thu nhỏ** về 1920×1080 (nhỏ hơn thì giữ nguyên, không phóng to); khung chính **mỗi 2 giây**; tiếng AAC **128 kbps**.
5. **ffmpeg:** dòng **ffmpeg** cho biết đang dùng file nào. **Chọn…** mở hộp chọn file `ffmpeg.exe`; **Tự tìm** về cách tự dò; **Kiểm tra** chạy thử xem có **H.264 + AAC** không. Thứ tự tìm: **file đã chọn → thư mục `bin` của app → PATH**. File đã chọn mà **mất** thì app **báo lỗi, không âm thầm dùng ffmpeg khác**.
6. **Bắt đầu / Dừng:** nút **BẮT ĐẦU PHÁT** đổi thành **DỪNG PHÁT** khi đang phát. Chưa có khoá luồng thì app **chặn sớm** và nói rõ (chưa xin luồng hình). Dòng trạng thái đầu hộp: \"Đang dừng\" · \"● Đang kết nối tới YouTube…\" · \"● ĐANG PHÁT 1:15\" · \"● Mất kết nối, đang nối lại (lần 2/5)\". Khi đang phát có dòng số liệu (khung/giây, kbps gửi đi, tốc độ mã hoá). **Dừng** = đóng luồng cho ffmpeg tự kết thúc để YouTube nhận đóng luồng **sạch** (quá **4 giây** thì dừng cứng).
7. **Lỗi lúc bắt đầu:** buổi phát **chưa từng lên sóng** mà hỏng (khoá sai, không có mạng, thiếu H.264…) thì app **dừng ngay và báo lý do**, không thử lại mù quáng.
8. **Rớt mạng giữa chừng:** buổi phát **đã lên sóng** rồi mới rớt thì app **nối lại tối đa 5 lần** (chờ **2 · 4 · 8 · 15 · 30 giây**); nối được từ **30 giây** trở lên thì đếm lại từ đầu. Hết 5 lần vẫn không được thì dừng và báo.
9. **Máy mã hoá chậm:** tốc độ mã hoá dưới **0,95×** hiện nhắc \"hơi chậm\", dưới **0,8×** hiện \"không mã hoá kịp, hình sẽ giật\" (hạ chất lượng, hạ khung hình hoặc tắt bớt hiệu ứng). Dữ liệu dồn quá **16 MB** thì app tự dừng với lý do \"Máy không mã hoá kịp\".
10. **Ba lưu ý luôn hiện trong hộp:** (a) hình và tiếng được gửi lên **kênh gắn với khoá luồng**, ai xem được do bạn đặt trong YouTube Studio, nên kiểm tra trước khi bấm; (b) khoá luồng là **bí mật**, đừng chụp màn hình hay gửi cho người khác; (c) tiếng gửi đi là tiếng đang ra loa của máy, **kể cả tiếng hệ thống Windows**, cửa sổ LED lớn hơn canvas thì hình có **phần đen**, và mã hoá video **tốn CPU**. Máy không cho bắt tiếng hệ thống (**loopback**) thì buổi phát **không có tiếng từ máy** (YouTube nhận tiếng im lặng), hộp báo thêm dòng này.
11. **Tự dừng khi cần:** đổi sang **KARAOKE** hoặc **SMIX** thì phát tự dừng (vì ở đó không còn chỗ để dừng), báo \"Đã dừng phát trực tiếp vì rời chế độ FULL\". **Đóng màn LED**, bộ lấy hình lỗi, bảng điều khiển ngừng gửi hình **15 giây** hoặc tắt app cũng làm phát dừng, kèm lý do.
12. **Bí mật của khoá luồng:** khoá **không nằm dạng chữ rõ** trong `settings.json`, **không đi về giao diện**, **không vào nhật ký** (mọi dòng của ffmpeg đều bị che thành `***`), **không vào file Dự án**, và điện thoại **không có đường vào**.
13. **Dùng chung với Ghi hình và Phát lại:** lấy hình từ **cùng một luồng** (cửa sổ LED + tiếng loa), nên vừa phát vừa ghi vẫn không tốn thêm một luồng; tắt bên này thì bên kia vẫn chạy.

Phát trực tiếp **nặng máy** (mã hoá video khi đang chiếu LED): laptop yếu có thể giật, hãy **thử trước buổi thật** và hạ **Chất lượng** nếu cần. Chỉ cửa sổ trên máy tính dùng được, **không có đường nào từ điện thoại**. Phát trực tiếp **không đụng nhạc và hàng đợi**. Cài đặt (Mbps, khung hình, file ffmpeg, khoá đã mã hoá) lưu trong máy này, **không đi theo file Dự án** và **không bị Về mặc định xoá**. Kiểm thử: `node scripts/liveconf-test.js` · `node scripts/livecmd-test.js` · `node scripts/livesink-test.js` · `node scripts/livestream-test.js` · `node scripts/liveui-test.js` · `node scripts/live-doc-test.js` · giao diện `node scripts/livestream-ui-test.js` · `node scripts/liveui-dlg-ui-test.js` (cần Playwright; `livestream-ui-test` dùng ffmpeg thật nếu máy có).
- **Phát trực tiếp (21P) đã xong.**

### Nơi phát: YouTube · Facebook · RTMP khác (U14.1)
- Trong hộp **Phát trực tiếp…** có ô **Phát lên** với 3 lựa chọn: **YouTube** (mặc định, như trước), **Facebook** và **RTMP khác**. Chọn xong app nhớ cho lần sau. **Đang phát thì không đổi được** (ô chọn, địa chỉ và khoá đều bị khoá).
- **Máy chủ ghim sẵn:** YouTube = `rtmp://a.rtmp.youtube.com/live2`; Facebook = `rtmps://live-api-s.facebook.com:443/rtmp`. Khoá luồng chỉ được gửi tới đúng máy chủ của đích đã chọn.
- **RTMP khác:** hiện thêm hàng **Máy chủ** để nhập địa chỉ, rồi bấm **LƯU ĐỊA CHỈ** (hoặc Enter); **Xoá địa chỉ** để xoá. Chỉ nhận dạng `rtmp://` hoặc `rtmps://` (nên dùng `rtmps://` vì có mã hoá), có thể kèm cổng và đường dẫn. **Không** nhận tên đăng nhập@, dấu `?`, `#`, dấu cách, ký tự lạ. Địa chỉ **không gồm khoá luồng**: khoá dán ở ô khoá. Chưa nhập địa chỉ thì không bắt đầu phát được.
- **Khoá luồng lưu riêng từng đích**, mã hoá bằng `safeStorage` như trước, không bao giờ hiện lại, không vào file Dự án hay nhật ký. Đổi đích không làm mất khoá của đích kia, và khoá của đích này không bao giờ bị gửi tới máy chủ của đích khác. Bản cũ chỉ có một khoá thì tự thành khoá YouTube.
- **Facebook:** vào Trình tạo video trực tiếp (Live Producer) → chọn phần mềm phát trực tiếp → sao chép **Khoá luồng**. Khoá Facebook thường chỉ dùng cho một buổi phát và có hạn, nên tạo khoá mới cho mỗi buổi rồi bấm **LƯU KHOÁ**. Ai xem được do bạn đặt trong Facebook.
- Chữ hướng dẫn, cảnh báo, nhãn trạng thái («● Đang kết nối tới Facebook…») và dòng phụ ở menu LED ▾ đều đổi theo đích đang chọn.
- **CHỜ BẠN THỬ:** Facebook và RTMP khác chưa thử với máy chủ thật (cần tài khoản và ffmpeg); phần dựng lệnh, kiểm địa chỉ, che khoá đã có test tự động. Việc Facebook đổi địa chỉ máy chủ hay cách cấp khoá nằm ngoài tầm kiểm soát của app.
- Mã: `main/liveconf.js` (`TARGETS` — nguồn duy nhất), `main/livecmd.js`, `main/livesink.js`, `renderer/liveui.js`, hộp thoại ở `renderer/dashboard.js`. Test: `live-target-test.js`, `liveui-test.js`, `liveui-dlg-ui-test.js`, `live-doc-test.js`. Lưu ý bản quyền nhạc khi phát trực tiếp: nền tảng có thể tắt tiếng hoặc chặn buổi phát có nhạc không có phép.

## Long View (đồng hồ đếm ngược cho bài đang phát)
Lớp phủ gần toàn cửa sổ để MC hoặc người điều khiển đứng xa vẫn nhìn được **còn bao lâu hết bài**: dòng **● PROGRAM** + tên bài, hàng **TOTAL** (tổng thời lượng) và **ELAPSED** (đã phát), chữ **REMAINING** với số đếm ngược rất lớn (ví dụ bài liên khúc 17:38, đã phát 4:06 thì hiện `-13:32`) và thanh tiến trình dưới đáy. Số cỡ chữ theo chiều rộng cửa sổ nên tự co theo cửa sổ. **Dùng được ở cả 3 chế độ** (KARAOKE · FULL · SMIX), không phải chức năng LED.

1. **Mở:** bấm phím **`L`** (bấm lại để đóng), hoặc **bấm vào số thời gian** hai đầu thanh tua ở khung phát (đưa chuột vào có chữ "Xem Long View (L)"), hoặc ở chế độ FULL: **LED ▾ → Long View (L)**. Không có nút mới ở thanh trên. Thanh tua vẫn là chỗ tua như cũ. Phím `L` không bắt khi bạn đang gõ vào ô nhập, đang có hộp thoại, hay khi bấm kèm Ctrl/Alt/Shift.
2. **Đóng:** **Esc** hoặc nút **✕**. Esc chỉ đóng Long View, không làm việc nào khác.
3. **Số liệu lấy từ đâu:** chỉ đọc vị trí và thời lượng mà app đã cập nhật mỗi giây; Long View **không gửi lệnh nào** về phần điều khiển nhạc, nên mở/đóng không làm giật hay đổi bài đang phát. Bài **tạm dừng** thì số đứng yên; **đổi bài** thì tên và số tự cập nhật; chưa phát bài nào thì ghi "Chưa phát bài nào".
4. **Bài chưa biết thời lượng (live):** chỉ hiện **ELAPSED**; TOTAL và REMAINING để `--:--`, không đổi màu.
5. **Đổi màu cảnh báo:** còn **30 giây** cuối số đếm ngược và thanh tiến trình chuyển **cam**, còn **10 giây** cuối chuyển **đỏ**. Chỉ đổi màu, **không nhấp nháy**, số vẫn đọc được ở mọi mức. Tắt/bật ở ⚙ của Bàn LED → **Long View đổi màu khi sắp hết bài** (mặc định BẬT, nhớ qua các lần mở app, áp dụng cả 3 chế độ). **Về mặc định** không đụng tuỳ chọn này.
6. Cửa sổ thấp thì menu ⚙ của Bàn LED **cuộn bên trong** nên mục này luôn với tới được.

Chỉ cửa sổ chủ dùng được, **không có đường nào từ điện thoại**. Chưa làm (chỉ khi bạn cần): nút mở Long View sang **cửa sổ riêng** cho màn hình phụ. Kiểm thử: `node scripts/longview-test.js` · `node scripts/longview-open-test.js` · `node scripts/longview-warn-test.js` · `node scripts/longview-doc-test.js` (tài liệu) · giao diện (cần Playwright): `node scripts/longview-ui-test.js`.
- **Long View (21L) đã xong.**

## Chẩn đoán lỗi phát video
Mỗi lần lấy link video, app ghi nhật ký vào `%APPDATA%\SLED Control Center\sled-control-center.log` (máy cũ: trong `%APPDATA%\Youtube Player`) (OK/FAIL, thời gian, lý do). Khi báo "Không phát được bài này", lý do ngắn cũng hiện ngay dưới dòng báo lỗi trong khung phát.

## Micro (tìm bằng giọng nói) trên máy tính
Electron không có dịch vụ nhận giọng nói của Google, nên nút micro mở **Nhập bằng giọng nói của Windows (Win+H)** vào ô tìm kiếm: nói xong bấm Enter. Cần Windows 10/11, bật "Nhận dạng giọng nói trực tuyến" và có micro. Trên điện thoại: dùng phím micro của bàn phím. Quyền micro của app chỉ dành cho trang của chính app (không phải khung YouTube nhúng) và cũng là thứ nút "Hiện tên thiết bị âm thanh" dùng.

## Báo cáo lỗi trong app
**Cài đặt → "Báo cáo lỗi / nhật ký phát video"**: phần TỔNG HỢP ở đầu (phiên bản, yt-dlp/deno có hay thiếu, số lần lấy link OK/lỗi, thời gian trung bình, lỗi hay gặp) rồi tới 60 dòng nhật ký gần nhất. Nút **Sao chép** để gửi lại cho người hỗ trợ, **Mở thư mục** mở file `youtube-player.log`, **Xóa nhật ký** để bắt đầu đo lại.

## Lỗi 403 khi tải luồng video
googlevideo có thể từ chối (HTTP 403) tùy cách yêu cầu hoặc tùy "client" YouTube mà yt-dlp dùng. Proxy thử lần lượt: tải theo kiểu yt-dlp (`&range=`) rồi tới Range header; nếu vẫn 403 thì app đổi client YouTube (android_vr, tv) và nhớ client nào phát được. Dòng nhật ký `PROXY dùng cách ...`, `ĐỔI client ...`, `Nhớ biến thể ...` cho biết app đã chọn gì.

## Nếu vẫn bị 403: kiểm tra IP mạng
Link YouTube gắn với IP công cộng lúc lấy link. Nếu mạng có nhiều đường ra (cân bằng tải, CGNAT, VPN...), mỗi kết nối mới có thể ra bằng IP khác và bị từ chối. App giữ một kết nối bền cho mỗi luồng và tự mở kết nối mới khi bị 403. **Cài đặt → Báo cáo lỗi → Kiểm tra IP mạng** mở 8 kết nối mới và cho biết IP có đổi không.

## Chọn máy chủ googlevideo
Tên miền googlevideo có thể trả về nhiều máy chủ; có máy chủ (ví dụ cache của nhà mạng) từ chối link (403). Proxy tự chọn một máy chủ cho mỗi lần thử, đánh dấu máy chủ bị từ chối để tránh trong 10 phút, và ghi `máy chủ x.x.x.x` vào nhật ký. Báo cáo lỗi tự che IP của bạn (`ip=14.183.x.x`); file log trên máy vẫn giữ nguyên.

## Link mới cấp bị 403 trong khoảng 1 giây đầu
Nhật ký cho thấy 403 hay xảy ra khi video bắt đầu tải ngay sau khi lấy link (dưới ~1 giây). Proxy giờ thử lại mỗi 0,25 giây (tối đa 7 giây), cứ 3 vòng thì đổi kết nối/máy chủ. Dòng `PROXY dùng cách ... sau N lần thử lại (link cấp X ms trước)` cho biết mất bao lâu.

Các test giao diện (cần Playwright, không nằm trong `npm run check`): `node scripts/deck-ui-test.js`, `deck-live-ui-test.js`, `decks-remote-test.js` (điện thoại).


## Tìm kiếm YouTube: kết quả và cuộn tải thêm
- Kết quả giống YouTube: có cả MV, tuyển tập và video "playlist" dài cả giờ. Chỉ bỏ Shorts (video dọc, từ 60 giây trở xuống).
- Muốn bớt tuyển tập (tuỳ chọn, mặc định TẮT): mở file `settings.json` trong thư mục dữ liệu app (`%APPDATA%\SLED Control Center` (máy cũ: `%APPDATA%\Youtube Player`)), thêm `"searchMaxMin": 10` để chỉ giữ video tối đa 10 phút (số phút tuỳ ý, `0` = không giới hạn) và/hoặc `"searchStrict": true` để bỏ video có tiêu đề kiểu tuyển tập (playlist, tuyển tập, nonstop, top 10, 1 giờ, mix...), rồi mở lại app.
- Mỗi lần cuộn gần cuối, app gom thêm ít nhất khoảng 12 bài (tối đa 4 lô của YouTube). Tối đa 300 bài cho mỗi từ khoá.
- Nếu cuộn mà không ra thêm, xem **Cài đặt → Báo cáo lỗi / nhật ký phát video**, các dòng bắt đầu bằng "TÌM KIẾM" cho biết app lấy kết quả từ nguồn nào và còn trang tiếp hay không.

## Vị trí các nút trên màn hình máy tính
- Hai nút **MC nói** (hạ nhạc) và **Fade out** nằm ở thanh trên cùng, ngay bên trái biểu tượng wifi / Online. Phím tắt **M** và **O** vẫn dùng như cũ.
- Dưới khung đang phát, hai nút cuối hàng điều khiển giờ là **giảm âm lượng** và **tăng âm lượng** (mỗi lần bấm 5%, giống phím **-** và **+**).

## Tìm kiếm cuộn không giới hạn
Kết quả tìm kiếm tự tải thêm khi cuộn gần cuối (cả điện thoại và máy tính), giống YouTube; trên điện thoại còn có nút **Tải thêm ⌄** (và **thử lại** khi rớt mạng giữa chừng). Chỉ dừng khi YouTube hết kết quả (trần an toàn 5000 bài).

### Trạng thái đầu ra và «Đang lên LED / Tiếp theo» (UX.3)
- Chỉ ở FULL/SMIX (KARAOKE không đổi). Chip Output của U2.4 («Chưa xuất» / «1920×1080») vẫn là nguồn duy nhất cho chuyện Output có mở hay không; UX.3 chỉ nối thêm nhãn **MÀN CHỜ · BLACKOUT · KARAOKE** (và TEST PATTERN, FTB) bên cạnh chip.
- Dải mới trên hàng ĐANG DIỄN: nhãn trạng thái (CHƯA XUẤT / ĐANG XUẤT · MÀN A / …), ô **Đang lên LED** (tên clip) và dòng **Tiếp theo** (mục kế của Tự chạy nếu đang chạy, lá kế của Kịch Bản/GO, bài đầu hàng đợi).
- Lưới clip: **LIVE** viền đỏ · **PREVIEW** viền xanh · **TIẾP** viền vàng (clip kế của Tự chạy hoặc của Kịch Bản). Chỉ nhìn, không tự bấm gì.
- Tự chạy trộn ngẫu nhiên + lặp vòng thì chưa biết trước mục kế nên không tô «TIẾP».
- Mã: `renderer/outstate.js` (thuần). Test: `outstate-test.js`, `outstate-ui-test.js`.

### Đèn ● GHI / ● LIVE ngoài mặt (UX.4a)
- Chỉ ở FULL/SMIX (nằm trong dải «Đang lên LED»; KARAOKE không đổi). Hai đèn **chỉ hiện khi đang chạy**, lúc không ghi / không phát thì không chiếm chỗ.
- **● GHI mm:ss**: đang ghi hình. **● LIVE mm:ss**: đang phát trực tiếp; khi chưa nối xong hiện **KẾT NỐI** (xanh), khi rớt mạng và đang tự nối lại hiện **NỐI LẠI** (cam). Chấm tròn nhấp nháy (tắt nhấp nháy nếu Windows bật «giảm chuyển động»).
- **Bấm vào đèn = dừng, nhưng luôn có hộp hỏi lại** (dừng nhầm giữa buổi phát trực tiếp là mất luồng). Hộp mở ra thì nút an toàn («Tiếp tục ghi» / «Tiếp tục phát») đang giữ tiêu điểm: lỡ bấm Enter hoặc Esc cũng không dừng. Dừng thật dùng đúng hàm dừng của hộp «Ghi hình…» / «Phát trực tiếp…».
- Cách **bắt đầu** Ghi / Phát trực tiếp và các cài đặt (thư mục, bitrate, khoá luồng) vẫn ở menu **LED ▾** như cũ; sẽ chuyển sang ngăn Chuẩn bị (UX.5) và Cài đặt (UX.4c).
- Mã: `renderer/lamps.js` (thuần). Test: `lamps-test.js`, `lamps-ui-test.js`.

### Công tắc TỰ CHẠY ▶/⏸ ngoài mặt (UX.4b)
- Chỉ ở **FULL** (nằm trên hàng ĐANG DIỄN; KARAOKE và SMIX không thấy, vì Bàn LED chỉ có ở FULL).
- **Đang dừng** — nút ghi **▶ TỰ CHẠY · bấm = bắt đầu**. Bấm một cú là bắt đầu: nếu trong hộp Tự chạy bạn đã chọn *Chạy theo bộ bài* thì chạy bộ bài đó, nếu không thì chạy **danh sách ô clip** đã lưu. **Danh sách rỗng** thì không bắt đầu mà mở luôn hộp Tự chạy để bạn thêm clip.
- **Đang chạy** — nút chuyển **xanh lá**, ghi **⏸ TỰ CHẠY · 2/12 · bấm = dừng** (vị trí / tổng số mục; khi MC đang giữ phím M thì ghi «chờ MC»). Bấm một cú là dừng (Tự chạy không hỏi xác nhận vì dừng nhầm không mất gì, khác với đèn ● GHI / ● LIVE).
- **Chuột phải** vào nút (hoặc **LED ▾ → Tự chạy…**) mở hộp Tự chạy: danh sách, kiểu chuyển cảnh, lặp, trộn, chọn bộ bài. Đóng hộp không dừng Tự chạy.
- Báo lỗi bằng thông báo ngắn: MC đang bấm M (thả phím rồi thử lại); bộ bài đã chọn không còn / không có lá clip hay mẫu nào thì báo và **mở hộp** để bạn chọn lại.
- Bấm đúp lỡ tay chỉ tính một lần. Mỗi lần bấm, nút hỏi lại trạng thái thật từ chương trình chính nên không bao giờ «ngược» với thực tế.
- Cũng gọi được bằng tên lệnh `autorun-toggle` (Tầng 1) — dùng cho tìm lệnh (UX.8) và ghim (UX.9) sau này.
- Mã: `renderer/autoswitch.js` (thuần). Test: `autoswitch-test.js`, `autoswitch-ui-test.js`. KARAOKE không đổi (kiểm bằng `karaoke-baseline-ui-test.js`).

### Cài đặt → «Ghi hình & Phát trực tiếp» (UX.4c, Tầng 3)
- Mục mới trong cửa sổ **Cài đặt** (menu trái, nằm giữa *Phím tắt* và *Giao diện*). Cài đặt chỉ mở được ở FULL/SMIX như trước; KARAOKE không đổi.
- Có 3 nút: **Ghi hình…**, **Phát lại…**, **Phát trực tiếp…**. Bấm nút thì cửa sổ Cài đặt **tự đóng** (vì nó là cửa sổ phụ che cửa sổ chính) và đúng hộp đó hiện ra ở cửa sổ chính. Thư mục lưu, bitrate, tự cắt file, thời lượng đệm, khoá luồng… vẫn nằm trong các hộp đó, **không có bản sao thứ hai** nên không thể lệch nhau.
- Bấm nút chỉ **mở hộp**, không tự bắt đầu ghi hay phát; việc bắt đầu/dừng vẫn do bạn bấm trong hộp. Đang ghi / phát trực tiếp thì đèn ● GHI / ● LIVE hiện ngoài mặt (UX.4a).
- Nếu đang ở KARAOKE (không có các hộp này) mục báo «Chưa mở được hộp này… chuyển sang FULL hoặc SMIX».
- Lối vào cũ ở **LED ▾** (Ghi hình… / Phát lại… / Phát trực tiếp…) **vẫn giữ** tới bước nghiệm thu UX.13.
- Kỹ thuật: lệnh `uiOpenDialog` (chỉ nhận 3 tên `rec`/`replay`/`live`, tên lạ bị bỏ qua; chỉ cửa sổ chủ gọi được, không có đường từ điện thoại — R3). Mã: `main/settingswin.js`, `renderer/settings.js` (mục `rec`), `renderer/dashboard.js` (nhận `open-dialog`). Test: `settings-rec-test.js`, `settings-rec-ui-test.js`.

### Ngăn «CHUẨN BỊ» (UX.5a, Tầng 2)
- Nút **CHUẨN BỊ ▾** nằm trên thanh trên, cạnh thanh Dự án (**chỉ FULL/SMIX**; KARAOKE không thấy gì mới). Bấm mở một bảng gom việc làm **trước giờ diễn**; bấm lần nữa, **Esc** hoặc bấm ra ngoài thì đóng. ↑/↓/Home/End đi giữa các mục (bỏ qua mục đang khoá).
- Trong bảng: **Soạn mẫu Template…** · **Lưới clip & thư viện** (mở Bàn LED) · **Tải Sẵn Về Máy…** (dời khỏi thanh trên) · **Test pattern…** (mở menu LED ▾ với mục Test pattern đã bung) · **Kiểm tra trước khi diễn** (UX.7, xem mục «Kiểm trước giờ G» bên dưới) · khối **4 Ô T-BAR** và **STINGER** (dời từ ⚙ Bàn LED; cùng cách dùng, cùng cài đặt đã lưu). SMIX chỉ có mục Tải Sẵn Về Máy (các mục còn lại cần Bàn LED của FULL).
- **Nút «Tải Sẵn Về Máy» trên thanh trên chỉ còn ở KARAOKE** (giữ như cũ, R15); ở FULL/SMIX dùng bảng CHUẨN BỊ.
- Lệnh mới trong sổ lệnh: `prep`, `prep-clips`, `prep-test`, `prep-check` (Tầng 2). UX.5b đã dời **Về mặc định** (xem dưới); việc dọn tiếp ⚙ Bàn LED (bỏ nút Lưu/Mở trùng, dời Hoàn tác mở dự án / Gói file / Dự án gần đây sang Cài đặt → Dự án) làm ở UX.5c.

### Kiểm trước giờ G (UX.7, chỉ FULL/SMIX)

Mở bằng **CHUẨN BỊ → Kiểm tra trước khi diễn** (hoặc lệnh `prep-check`). Hộp liệt kê 9 dòng, mỗi dòng có chữ **ỔN / CHÚ Ý / LỖI / BỎ QUA** (không chỉ dựa vào màu) và nút **Sửa** khi sửa được:

| Dòng | Nhắc khi |
|---|---|
| Màn hình Output | chưa thấy màn thứ hai (Sửa: làm mới danh sách màn) |
| Kích thước ra | canvas quá nhỏ / lớn hơn màn LED bị cắt (Sửa: mở Cài đặt → Kích thước đầu ra) |
| File clip / bài Kịch Bản | có file thiếu (Sửa: mở lưới clip để relink) |
| Mạng | có bài YouTube chưa tải sẵn mà máy đang offline (Sửa: Tải Sẵn Về Máy) |
| ffmpeg | đã lưu khoá Phát trực tiếp mà không dùng được ffmpeg |
| Ổ đĩa | ổ chứa thư mục Ghi hình còn < 10 GB (đỏ < 2 GB) |
| Pin / cắm sạc | pin < 20% mà chưa cắm sạc |
| Âm lượng | bằng 0 (Sửa: đặt về 60) |
| Tên cô dâu chú rể | đang dùng Template cưới mà chưa điền (Sửa: mở Thông tin lễ cưới) |

- **Không chặn, chỉ nhắc.** Phần nào máy không đọc được thì hiện «không biết», không báo lỗi.
- **Tự kiểm một lần mỗi ngày** khi bấm **Mở LED**: ổn → chỉ báo nhỏ; có vàng/đỏ → mở hộp (trừ khi đang ĐANG DIỄN hoặc đang có hộp khác thì chỉ báo nhỏ). Tắt bằng ô «Tự kiểm khi bấm Mở LED lần đầu trong ngày» ngay trong hộp (nhớ theo máy). Nếu main không trả được dữ kiện thì tự kiểm im lặng và không tính là đã kiểm hôm nay.
- KARAOKE không có nút và không bao giờ hiện hộp này (R15). Chưa kiểm chứng trên Windows thật: đọc pin (`navigator.getBattery`) và dung lượng ổ.

### Cảnh báo lỗi lúc đang diễn (UX.7b, chỉ FULL/SMIX)

Khi có sự cố, một **dải cảnh báo to, nền đỏ** hiện ngay **phía trên hàng nút ĐANG DIỄN** (nằm trong luồng, **không che nút nào**). Mỗi lỗi là một dòng kèm **nút sửa nhanh một cú bấm** và nút ✕ để ẩn. Tối đa 3 dòng, thừa thì ghi «… và n cảnh báo nữa».

| Sự cố | Dòng báo | Nút sửa |
|---|---|---|
| Bấm GO một ô clip mất file · Tự chạy bỏ qua clip mất file · hết lá dùng được | «Clip «tên» bị mất file» | **Phát nền thay thế** (nền động đầu tiên trong lưới; không có thì Màn chờ) · **Bỏ qua lá này** (khi là lá của Kịch Bản và nút Bỏ qua dùng được) |
| Mất mạng giữa bài YouTube | «Mất mạng giữa bài YouTube» | **Chuyển sang bài đã tải sẵn** (chỉ hiện khi trong hàng đợi có bài đã tải) · **Bài kế** |
| Rút cáp HDMI (đang xuất mà hết màn ngoài) | «Mất màn hình Output (cáp HDMI?)» | **Mở lại LED**; cắm lại cáp thì app **tự về Màn chờ** (không lộ hình cũ). Bấm Tắt Output / Tắt LED chủ động thì không báo |
| Ghi hình dừng vì lỗi (ổ đầy, mất nguồn hình…) | «Ghi hình đã dừng vì lỗi» | **Ghi lại** (file mới; file cũ giữ nguyên) |
| Phát trực tiếp ngắt vì lỗi | «Phát trực tiếp bị lỗi» | **Phát lại** (dùng khoá đã lưu; khoá không bao giờ hiện trên dải) |

- **Mỗi lỗi chỉ báo MỘT lần cho tới khi hết lỗi** — không nhấp nháy. Bấm ✕ rồi lỗi còn thì không tự hiện lại; hết lỗi rồi lỗi lại mới báo lại. Lỗi tự hết khi sự cố qua (mạng nối lại, cắm lại cáp, clip đã sửa).
- Bấm dừng Ghi/Live **chủ động** (hoặc đổi chế độ) **không** bị tính là lỗi.
- **Tiếng «bíp» nhẹ — tuỳ chọn, mặc định TẮT** (bật: `localStorage.alBeep = '1'`; ô bật trong Cài đặt sẽ gắn ở UX.9). Chỉ bíp một tiếng cho lỗi MỚI. Tự về Màn chờ khi cắm lại cáp tắt được bằng `localStorage.alStandby = '0'`.
- KARAOKE **không bao giờ** hiện dải này (R15). Chưa kiểm chứng trên Windows thật: rút/cắm cáp HDMI thật, cờ `netWait` khi rớt mạng thật.

### Tìm lệnh nhanh — Ctrl+Shift+P (UX.8, chỉ FULL/SMIX)

Lệnh nằm sâu (ngăn Chuẩn bị, Cài đặt, menu LED ▾…) không cần mò menu: bấm **Ctrl+Shift+P** (không dùng Ctrl+K vì Ctrl+K vẫn nhảy vào ô tìm bài) → hộp gõ nhanh hiện giữa màn hình.

- **Gõ không dấu cũng khớp**: `black` → Blackout · `replay` → Phát lại (REPLAY màn LED) · `mau cuoi` → Soạn mẫu / Thông tin lễ cưới / Đặt mẫu · `tai san` → Tải Sẵn Về Máy · `ghi hinh`, `truc tiep`, `mac dinh`, `tat led`… Nhiều từ thì từ nào đứng trước cũng được; gõ **chữ đầu mỗi từ** (`kttk` → Kiểm tra trước khi diễn) hoặc gõ thiếu chữ (≥ 3 ký tự) vẫn tìm ra.
- **↑ ↓** chọn (chạy vòng) · **Enter** chạy · **Esc**, bấm ra ngoài hoặc bấm lại Ctrl+Shift+P để đóng. Chưa gõ gì thì hiện lệnh dùng gần đây (trong phiên này), rồi các lệnh Tầng 2/3.
- Mỗi dòng ghi **nhóm · tầng**, phím tắt (nếu có) và nhãn **«hỏi lại»** với lệnh nguy hiểm.
- **Lệnh nguy hiểm vẫn hỏi lại**: Tắt LED, Về mặc định, Mới/Mở dự án đè, Hoàn tác mở dự án, Toàn màn hình thử… hiện hộp «Chạy «…»?» và nút **Không chạy** có sẵn focus (lỡ bấm Enter cũng không chạy). **Blackout / Màn chờ không bao giờ hỏi.**
- **Đang ở ĐANG DIỄN**: tìm lệnh **không né được** luật khoá — lệnh nguy hiểm vẫn phải *giữ nút 1,5 giây* (dòng có nhãn 🔒, chọn thì báo lý do); lệnh khẩn cấp chạy ngay.
- Chạy bằng đúng nút/hàm có sẵn (qua sổ lệnh UX.1), không có đường tắt mới. Một số lệnh phụ thuộc ngữ cảnh (menu chuột phải của clip, nút phụ của ô tìm bài) **không** hiện ở đây.
- Gõ trong hộp không kích các phím tắt khác (M, O, W, Space/Enter của GO…). Lệnh chỉ của FULL không hiện ở SMIX và ngược lại.
- **KARAOKE không có hộp này và phím này không làm gì** (R15). Hộp được dựng lúc mở, không có sẵn trong trang.
- Ghim ra ngoài và đếm mức dùng: xem mục «Ghim & mức dùng (UX.9)» ngay dưới (làm từng phần: 9a lõi ✔ → 9b nút ghim ✔ → 9c-1 gợi ý ✔ → 9c-2 Cài đặt ✔ — UX.9 xong).

### Ghim & mức dùng (UX.9, chỉ FULL/SMIX) — phần lõi (UX.9a)
Bước này làm **phần logic và nơi lưu** (nút ghim trên màn hình ở mục «Ghim nút ra ngoài (UX.9b)» bên dưới; gợi ý ở 9c).
- **`renderer/usage.js`** (logic thuần, có test): đếm số lần dùng mỗi lệnh, luật ghim, ngưỡng gợi ý, xoá thống kê. Lưu ở `Settings.uiUsage` = `{ on, pins, counts, hinted, since }` — **chỉ id lệnh và số lần bấm**, không lưu nội dung nào của bạn.
- **Ở lại trên máy này:** không đi theo file Dự án, không bị «Về mặc định» đụng tới, không gửi đi đâu, điện thoại/remote không đọc được.
- **Luật ghim:** chỉ lệnh **Tầng 2/3**, **không nguy hiểm / không phải hỏi lại** (Tắt LED, Về mặc định, Mở/Mới dự án, xoá… không bao giờ ra ngoài mặt — R13), **không phụ thuộc ngữ cảnh** (menu chuột phải của clip, nút phụ ô tìm bài), và phải có mặt ở FULL hoặc SMIX. **Tối đa 5 nút ghim** để cùng 9 nút khẩn cấp không vượt ~14 nút cố định. Ghim không có ở KARAOKE (R15).
- **Gợi ý (làm ở 9c):** lệnh Tầng 2/3 dùng **từ 8 lần** thì gợi ý **một lần duy nhất** cho mỗi lệnh; không tự đổi bố cục. Bỏ qua cũng tính là đã gợi ý.
- **Xoá thống kê** bỏ số đếm và «đã gợi ý» nhưng **giữ các nút đã ghim**.
- Sổ lệnh có thêm `reg.onRun(fn)` (gọi sau mỗi lệnh chạy thành công) và `reg.running()` để bộ đếm biết lúc nào là cú bấm do chính lệnh gây ra — hành vi lệnh cũ không đổi.
- Kênh nội bộ mới (chỉ cửa sổ chủ): `getUiUsage`, `setUiUsage`, `clearUiUsage`, `setUiUsageOn`.
- Kiểm thử: `node scripts/usage-test.js` (+ phần `onRun` trong `commands-test.js`).

### Ghim nút ra ngoài (UX.9b, chỉ FULL/SMIX)
Bước này làm **nút ghim trên màn hình**; gợi ý «bạn dùng nhiều — ghim ra ngoài?» và công tắc/«Xoá thống kê» ở Cài đặt (9c-2, xong).
- **Cách ghim:** **chuột phải** lên một lệnh Tầng 2/3 (nút trên thanh Dự án, trong ngăn «Chuẩn bị», trong menu LED ▾, nút gợi ý…) → hiện menu nhỏ **«Ghim ra ngoài «tên lệnh»»**. Lệnh đã ghim thì menu là **«Bỏ ghim»**.
- **Hàng «ĐÃ GHIM»** nằm ngay dưới hàng nút khẩn cấp/GO, **tự ẩn khi chưa ghim gì**; mỗi nút bấm một cú chạy đúng lệnh gốc (chữ ≥ 14 px, nút cao ≥ 40 px; khi ĐANG DIỄN to hơn). Chuột phải vào nút ghim = **Bỏ ghim**.
- **Tối đa 5 nút.** Đủ 5 thì mục «Ghim ra ngoài» **mờ** kèm lý do «Đã ghim đủ 5 nút — bỏ ghim một nút trước».
- **Không hiện mục ghim** ở: lệnh Tầng 1 (đã ở ngoài mặt; Tự chạy, ô clip, âm lượng giữ menu chuột phải riêng của chúng), việc nguy hiểm/phải hỏi lại, lệnh chỉ dùng trong ngữ cảnh (menu clip…), ô nhập chữ.
- **ĐANG DIỄN:** nút đã ghim **vẫn dùng được** (coi như Tầng 1); lệnh Tầng 2 chưa ghim vẫn ẩn. Lệnh nguy hiểm không ghim được nên vẫn phải giữ nút 1,5 giây. Bỏ ghim thì lệnh lại theo luật ĐANG DIỄN.
- **Đếm mức dùng:** mỗi lần dùng lệnh (nút ngoài mặt, nút ghim, Ctrl+Shift+P, hoặc bấm thẳng nút gốc) cộng 1 — **chỉ trên máy này**, lưu 1,5 giây sau cú bấm cuối (và khi thoát). Ghim/Bỏ ghim lưu ngay.
- **KARAOKE không có gì** (R15): không menu ghim, không hàng ghim, không đếm. Ghim ở FULL/SMIX giữ nguyên khi đổi chế độ qua lại; lệnh chỉ có ở FULL tự ẩn ở SMIX.
- Kỹ thuật: dùng lại khung menu chuột phải của danh sách bài (`openCardMenu(…, spec)`), `usage.menuFor` quyết định mục menu; `showmode.setPinned` cho luật ĐANG DIỄN; không thêm id nút nào vào HTML (bảng kiểm kê UX.0 không đổi).
- Kiểm thử: `node scripts/usage-test.js`, `node scripts/showmode-test.js` · giao diện (cần Playwright): `node scripts/pin-ui-test.js`.

### Gợi ý ghim «Bạn dùng … lần» (UX.9c-1, chỉ FULL/SMIX)
Khi một lệnh **Tầng 2/3** (không nguy hiểm, ghim được) được dùng **từ 8 lần**, app hiện **một thanh nhỏ viền vàng** ngay dưới hàng «ĐÃ GHIM»: *«Bạn dùng «Soạn mẫu Template» 9 lần — ghim ra ngoài?»* với 3 nút:
- **📌 Ghim ra ngoài** — ghim đúng lệnh đó (cùng cách với chuột phải; đủ 5 nút thì báo «Đã ghim đủ 5 nút…»).
- **Để sau** — không ghim, thanh ẩn đi. Chuột phải vào lệnh vẫn ghim được bất cứ lúc nào.
- **✕ Tắt gợi ý** — tắt mọi gợi ý ghim (bật lại ở Cài đặt → Giao diện: làm ở bước 9c-2).
- **Chỉ gợi ý một lần cho mỗi lệnh:** dấu «đã gợi ý» ghi ngay lúc thanh hiện, nên dù bạn tắt app mà chưa bấm gì thì lệnh đó cũng không bị hỏi lại. Lệnh khác đủ ngưỡng vẫn được gợi ý riêng.
- **Không tự ghim, không tự đổi bố cục.** Thanh **không hiện ở KARAOKE** (R15) và **ẩn khi ĐANG DIỄN** (không làm rối lúc diễn); thoát ĐANG DIỄN thì hiện lại nếu còn gợi ý chưa trả lời. Đủ 5 nút ghim thì không gợi ý.
- Kiểm thử: `node scripts/usage-test.js` (mục 10 kiểm nối dây) · giao diện (cần Playwright): `node scripts/pin-hint-ui-test.js`.

### Cài đặt → Giao diện → «Ghim nút ra ngoài & mức dùng» (UX.9c-2, Tầng 3)
Khối mới ở cuối mục **Giao diện** của cửa sổ Cài đặt (xong UX.9):
- **Công tắc «Gợi ý ghim nút khi dùng nhiều»** — bật/tắt thanh gợi ý ở 9c-1 (cùng công tắc với nút «✕ Tắt gợi ý» trên thanh đó). Mặc định bật.
- **Đang ghim:** liệt kê các nút đã ghim (đúng thứ tự) kèm nút **Bỏ ghim** từng nút.
- **Dùng nhiều nhất:** 5 lệnh dùng nhiều nhất trên máy này (tên lệnh + số lần, đánh dấu «đã ghim»).
- **Xoá thống kê** (bấm 2 lần trong 3 giây, nút đỏ «Bấm lần nữa»): bỏ số đếm và dấu «đã gợi ý»; **các nút đã ghim được giữ nguyên**. Nút mờ khi chưa có thống kê.
- Thay đổi ở đây hiện ngay ở cửa sổ chính (hàng ĐÃ GHIM đổi theo), và ngược lại. Mọi thứ chỉ nằm trên máy này, không đi theo file Dự án, không gửi đi đâu, «Về mặc định» không đụng tới.
- Kiểm thử (cần Playwright): `node scripts/settings-pin-ui-test.js`; `settingswin-test` thêm 4 lệnh `getUiUsage / setUiUsage / clearUiUsage / setUiUsageOn` vào danh sách settings.js được gọi.

### Bố cục giao diện — phần lõi (UX.10a, chỉ FULL/SMIX)
Bước này làm **phần logic và nơi lưu** của bố cục; nút thu gọn, thanh chia kéo, khoá và bố cục mẫu hiện trên màn hình ở UX.10b–10c.
- **Là của MÁY, theo từng chế độ** (FULL và SMIX nhớ riêng): lưu ở `Settings.uiLayout`, **không** đi theo file Dự án, **không** bị «Về mặc định» đụng (KEPT trong `main/settingsreset.js`), **không** có đường từ điện thoại/remote.
- **KARAOKE không bao giờ có bố cục riêng** (R15): mọi hàm trả mặc định / không làm gì, dữ liệu KARAOKE nếu có sẽ bị bỏ khi đọc.
- Mỗi chế độ nhớ: Hàng đợi (Playlist) **thu gọn**, **bề rộng Hàng đợi**, **bề rộng khối bên phải**, **cỡ ô lưới clip**, **bề rộng khung Preview** của Bàn LED, **khoá kích thước**, **bố cục mẫu** đang dùng. Trống (`null`) = đúng bố cục cũ.
- Kích thước tính theo «điểm thiết kế» (khung 1920 px, 1 rem = 16 điểm) nên co giãn theo cửa sổ như phần còn lại. Có khoảng cho phép (khối phải 400–760, Hàng đợi 240–640, ô clip 44–96, Preview 160–320) và **cột tìm bài luôn còn ≥ 520 điểm**.
- **Khoá hoặc ĐANG DIỄN thì không sửa được** (kéo, thu gọn, bố cục mẫu, về mặc định đều bị chặn; mở khoá thì luôn được).
- Giá trị lạ trong `settings.json` chỉ làm bố cục về mặc định, không gây lỗi.
- Kênh IPC (chỉ cửa sổ chủ): `getUiLayout`, `setUiLayout(state)`, `resetUiLayout(mode)`; sự kiện `ui-layout`. Logic thuần: `renderer/layout.js`. Test: `layout-test.js`.

### Bố cục giao diện — nút, thanh chia, bố cục mẫu (UX.10b–10c, chỉ FULL/SMIX)
> **Lưu ý (khung Console):** cửa sổ rộng từ 1280 px trở lên **không có** hai thanh chia kéo và nút ◀ của Playlist; thu gọn cột trái bằng nút «◀ Thu gọn» (rail dọc). Hai mục «Thu gọn Hàng đợi» và «Kéo thanh chia» dưới đây chỉ áp dụng khi cửa sổ hẹp hơn 1280 px.
- **Thu gọn Hàng đợi:** nút ◀ ở đầu thẻ «Hàng đợi tiếp theo» (bấm ▶ để mở lại); thu gọn còn dải mỏng có số bài, cột tìm bài rộng ra.
- **Kéo thanh chia:** hai thanh dọc (giữa cột tìm bài và Hàng đợi; giữa phần giữa và khối bên phải). Kéo chuột, hoặc ←/→ (±16, giữ Shift ±64), nhấp đúp = về mặc định. Cột tìm bài luôn còn ≥ 520 điểm.
- **Khoá kích thước / Về kích thước mặc định:** ở ngăn **CHUẨN BỊ** và ở **Cài đặt → Giao diện → «Bố cục & kích thước»**; cũng tìm được bằng Ctrl+Shift+P. Khi **ĐANG DIỄN** bố cục tự khoá.
- **3 bố cục mẫu** (nhớ riêng cho FULL và SMIX): **Karaoke lớn** (cột tìm bài rộng, khối phải gọn) · **Cưới** (lưới clip lớn, Hàng đợi thu gọn, Bàn LED mở sẵn) · **Sân khấu** (Bàn LED lớn: Preview và ô clip to, Hàng đợi thu gọn). Chọn ở ngăn CHUẨN BỊ hoặc Cài đặt; nút đang dùng có dấu ✓. Kéo thanh chia/thu gọn bằng tay hoặc «Về kích thước mặc định» thì dấu ✓ mất (bố cục không còn là «mẫu»). Chọn Cưới/Sân khấu ở FULL sẽ tự mở Bàn LED.
- **KARAOKE không đổi** (không nút, không thanh chia, lệnh không chạy). Bố cục là của MÁY: không đi theo file Dự án, không bị «Về mặc định» đụng.
- Kiểm thử: `node scripts/layout-preset-test.js`, `node scripts/layout-preset-ui-test.js`, `node scripts/settings-layout-ui-test.js` (cần Playwright), cùng `layout-split-ui-test`, `sidebar-collapse-ui-test`.

### Cài đặt → «Dự án» (UX.5b, Tầng 3)
- Mục mới trong cửa sổ Cài đặt (menu trái, trước «Ghi hình & Phát trực tiếp»; **11 mục** tất cả). Hiện có **một việc nguy hiểm: «Về mặc định»** — đưa âm thanh, chuyển cảnh, ô T-Bar, Stinger, cỡ màn LED về mặc định. **Không đụng** bộ bài, lưới clip, mẫu của tôi, SMIX, Map LED và nhạc; tự sao lưu `settings.backup.json` trước.
- **Xác nhận 2 bước như cũ:** bấm lần 1 → nút đỏ «Về mặc định? Bấm lần nữa» (3 giây tự bỏ, đổi mục cũng bỏ); bấm lần 2 → app hiện hộp xác nhận (nút mặc định là Huỷ) rồi mới đặt lại. Huỷ thì im lặng.
- Nút **đã rời** ⚙ Bàn LED (KARAOKE không bị ảnh hưởng — vốn không có lối vào Cài đặt). Mới / Lưu / Mở dự án vẫn ở thanh «Dự án» trên cùng; Lưu/Mở trùng, Hoàn tác mở dự án, Gói file, Dự án gần đây còn trong ⚙ cho tới UX.5c.
- Lệnh `reset-defaults` trong sổ lệnh (Tầng 3, nguy hiểm) giờ mở thẳng Cài đặt → Dự án, **không tự đặt lại**. Chỉ cửa sổ trên máy tính dùng được; không có đường từ điện thoại.
- Kiểm thử: `node scripts/prep-drawer-ui-test.js` (sửa có chủ đích `stinger-ui-test`, `tbar-slots-ui-test`, `led-quick-ui-test`, `led-stinger-chain-ui-test`, `mode-ui-test` cho nơi ở mới của T-Bar/Stinger).



### Cài đặt → «Dự án»: Lưu & mở lại (UX.5c, Tầng 3)
- Mục **Dự án** trong Cài đặt có thêm khối **«Lưu & mở lại»** (đặt trên «Về mặc định», phần «Việc nguy hiểm» ở dưới cùng):
  1. **Hoàn tác mở dự án** — chỉ hiện khi có bản sao lưu của lần Mở dự án gần nhất; kèm «tên dự án · mở lúc giờ:phút».
  2. Công tắc **Lưu kèm file nhạc/clip vào thư mục dự án** (chép vào thư mục «media» cạnh file `.ytp.json`). Bật/tắt ngay, nhớ theo máy như trước.
  3. **Dự án gần đây** — tối đa 5 mục, mới nhất ở trên, ẩn khi trống; tên và đường dẫn hiện nguyên chữ.
- **Cách chạy:** bấm Hoàn tác hoặc một dự án gần đây thì cửa sổ Cài đặt tự đóng, cửa sổ chính hiện lên và chạy **đúng như bấm ở nơi khác** (hỏi xác nhận, hộp tiến độ, thông báo, dấu `*`). Cài đặt **không gửi đường dẫn**: chỉ gửi số thứ tự, app tự tra trong danh sách gần đây. Chỉ ở FULL/SMIX (KARAOKE không có lối vào Cài đặt, R15).
- **Giai đoạn chuyển tiếp:** các nút cũ trong ⚙ Bàn LED vẫn còn ở bước này; UX.5d bỏ chúng (và bỏ luôn Lưu/Mở trùng) để mỗi việc chỉ còn **một** chỗ.
- Kiểm thử: `node scripts/settings-proj-test.js` · giao diện (cần Playwright): `node scripts/settings-proj-ui-test.js`.

### Chế độ ĐANG DIỄN / CHUẨN BỊ — phần lõi (UX.6a)
Bước này chỉ làm **phần logic và chống ngủ máy**; công tắc và giao diện làm ở UX.6b (chưa có nút nào mới ở màn hình).
- **Chống ngủ màn hình:** `main/showguard.js` (logic thuần, test bằng `powerSaveBlocker` giả). Chỉ chặn (`prevent-display-sleep`) khi **ĐANG DIỄN bật VÀ Output (màn LED) đang mở**. Tắt LED → tự thả; mở LED lại (vẫn ĐANG DIỄN) → chặn lại; tắt ĐANG DIỄN hoặc thoát app → thả hết. *(Lựa chọn mặc định an toàn, R9: không chặn ngủ khi chưa có LED để khỏi giữ máy sáng vô ích.)*
- **Luật ĐANG DIỄN:** `renderer/showmode.js` (logic thuần). Mỗi lệnh trong sổ lệnh được xếp **tự do / ẩn / giữ**:
  - **Tự do:** mọi lệnh Tầng 1 và **lệnh khẩn cấp (Blackout, Màn chờ) — không bao giờ bị khoá hay hỏi** (R13).
  - **Giữ 1,5 giây** mới chạy: lệnh nguy hiểm (Tắt LED, Mới/Mở dự án, Về mặc định, Hoàn tác mở dự án, Xoá clip, Xoá tab, Toàn màn hình thử) và **mở Cài đặt** (nơi đổi độ phân giải). Thời gian giữ chỉnh được trong khoảng 0,5–5 giây.
  - **Ẩn / không chạy:** các lệnh Tầng 2/3 còn lại.
  - **KARAOKE không bị ảnh hưởng** (R15): ĐANG DIỄN không áp dụng ở KARAOKE; chuyển sang KARAOKE thì ĐANG DIỄN tự tắt.
- **Khóa show dùng chung:** cờ `live` này chính là «Khóa show» của U7.8 (không làm cơ chế thứ hai).
- **Lệnh cho cửa sổ chính:** `showModeGet` / `showModeSet(true|false)`; sự kiện `show-mode` `{ live, blocking }`. Không lưu qua lần mở app (mở lại luôn ở CHUẨN BỊ). **Không có đường từ điện thoại** (R3).
- Test: `scripts/showmode-test.js` (luật, bộ đếm giữ nút, chống ngủ máy, đọc mã kiểm nối dây).

### Công tắc CHUẨN BỊ ⇄ ĐANG DIỄN (UX.6b)
- **Ở đâu:** thanh trên, ngay cạnh nút «Chế độ» (chỉ FULL/SMIX; **KARAOKE không thấy gì mới**, R15). Ghi `🔓 CHUẨN BỊ` hoặc `🔒 ĐANG DIỄN` (nền đỏ). Chế độ này **không lưu**: mở lại app luôn ở CHUẨN BỊ; chuyển sang KARAOKE thì tự về CHUẨN BỊ.
- **Vào ĐANG DIỄN = một cú bấm.** Rời ĐANG DIỄN = **giữ nút 1,5 giây** (vòng vàng chạy dần trên nút) — để không ai lỡ tay thoát giữa tiệc.
- **Khi ĐANG DIỄN:**
  - Nút **Tầng 1** to hơn (hàng BLACKOUT… cao 72 px, nút GO cao 76 px); **Blackout / Màn chờ vẫn một cú bấm, không hỏi** (R13).
  - Việc **Tầng 2/3 ẩn hẳn** (ngăn CHUẨN BỊ ▾, Lưu dự án, Tải sẵn, các tuỳ chọn…); phím Ctrl+S cũng không chạy (có thông báo nhắc).
  - Việc **nguy hiểm và mở Cài đặt** (Tắt LED, Mới/Mở dự án, Về mặc định, Xoá clip/tab, Toàn màn hình thử, nút ⚙ Cài đặt) hiện **viền vàng**: bấm thường chỉ hiện nhắc «GIỮ nút 1,5 giây», **giữ đủ mới chạy** (vẫn còn hộp xác nhận riêng của lệnh đó nếu có — giữ đủ được tính là đã xác nhận). Dùng bàn phím: giữ Enter/Space khi nút đang được chọn.
  - **Ctrl+O** (mở dự án đè) bị chặn bằng phím — phải giữ nút «Mở».
  - Các nút «Gợi ý cho đoạn này» (UX.2c) chỉ gợi ý nút Tầng 1.
  - **Máy không tự tắt màn hình** khi LED đang mở (UX.6a).
- **Lệnh:** `show-mode` (Tầng 1) trong sổ lệnh; mọi lệnh chạy qua sổ lệnh (gợi ý, nút GO, sau này Ctrl+Shift+P) đều đi qua cùng luật ĐANG DIỄN.
- Test: `scripts/showmode-test.js` (luật + nối dây, chạy được không cần Electron), `scripts/showmode-ui-test.js` (Chromium: công tắc, nút to hơn, giữ đủ/không đủ, Ctrl+O bị chặn, KARAOKE không đổi). `karaoke-baseline-ui-test.js` vẫn phải xanh.
- **Chưa kiểm chứng trên Windows thật:** cảm giác giữ nút bằng chuột/touchpad; `powerSaveBlocker` với màn LED thật.

### Thanh trên — phần lõi (UX.11a, chỉ FULL/SMIX)
Bước này làm **phần logic và nơi lưu**; nhãn chữ, nút «… Thêm», nhãn phím tắt, menu thể loại và cách mở menu hiện trên màn hình ở UX.11b–11e.
- **Là của MÁY** (không đi theo file Dự án, không bị «Về mặc định» đụng, không có đường từ điện thoại): `Settings.uiTopbar = { labels, openBy }`. `labels` = hiện chữ cạnh biểu tượng khi đủ chỗ; `openBy` = `click` · `hover` · `context` (thêm cách mở menu; **bấm trái luôn mở được**).
- **Thang co dần khi cửa sổ hẹp:** giữ chữ → ẩn chữ phụ (tên app, chữ trạng thái) → bỏ chữ cạnh biểu tượng → gom nút công cụ vào «… Thêm». Nút gom **sau cùng** là nút xếp đầu: Tầng nhỏ trước, rồi nút bạn dùng nhiều (đếm của UX.9), rồi thứ tự gốc.
- KARAOKE giữ thanh trên như cũ (R15). Kênh IPC (chỉ cửa sổ chủ): `getUiTopbar`, `setUiTopbar(state)`; sự kiện `ui-topbar`. Logic thuần: `renderer/topbar.js`. Test: `topbar-test.js`.

### Thanh trên — «… Thêm», chữ cạnh biểu tượng (UX.11b, chỉ FULL/SMIX)

- **Vì sao:** ở FULL/SMIX thanh trên đã tràn sẵn (thanh Dự án, CHUẨN BỊ, Output, ĐANG DIỄN thêm vào ở U2–UX.6) nên đồng hồ bị đẩy ra ngoài. Giờ thanh tự đo và co dần, **không bao giờ tràn**.
- **Thứ tự co dần** (mỗi nấc chỉ làm khi nấc trước chưa vừa): giữ chữ cạnh biểu tượng → thu gọn khoảng cách giữa các nhóm → ẩn chữ phụ (tên app, chữ mạng) → bỏ chữ cạnh biểu tượng → gom nút công cụ vào **«… Thêm»**.
- **«… Thêm»:** chỉ hiện khi có nút bị gom. Mở ra là danh sách tên lệnh; bấm một dòng = bấm hộ đúng nút gốc. Phím ↑ ↓ đổi dòng, Esc đóng (trả focus về nút), bấm ra ngoài cũng đóng.
- **Nút nào được giữ ngoài mặt:** Tầng nhỏ trước, rồi nút bạn dùng nhiều (số đếm của UX.9, chỉ nằm trên máy), rồi thứ tự gốc.
- **Máy 1920×1080 ở FULL:** đủ 5 nút công cụ vẫn ở ngoài (nhờ thu gọn khoảng cách + ẩn tên app/chữ mạng). Ở SMIX có thêm nút «Mở SMIX» nên một số nút nằm trong «… Thêm».
- **KARAOKE giữ nguyên** (R15): không có «… Thêm», không đổi chữ.
- **Sửa lỗi đi kèm (UX.6):** giữ đủ 1,5 giây trên công tắc ĐANG DIỄN để thoát, rồi nhả chuột đúng lúc nút còn dưới con trỏ → trước đây cú click lúc nhả có thể bật lại ĐANG DIỄN. Nay cú click đó bị chặn (cú click do chính lệnh «giữ đủ» phát ra vẫn chạy).
- **Nhãn phím tắt (UX.11c):** lấy từ sổ lệnh. Nút có phím (ví dụ Chữ Chào Mừng = W) hiện nhãn nhỏ ngay trong chú thích khi rê chuột (và cạnh chữ khi đang hiện chữ); dòng trong «… Thêm» hiện phím ở bên phải. Nút chưa có phím thì không hiện gì. KARAOKE không có nhãn nào.
- **Menu «Danh Mục» (UX.11d):** ở FULL/SMIX mỗi thể loại có thêm nút **Sửa** (đổi tên; tên trống hoặc trùng tên thể loại khác thì báo và giữ nguyên) cạnh nút Xoá, và trong menu có nút **Khôi phục thể loại mặc định** (chỉ đưa lại mục mặc định còn thiếu, không xoá thể loại bạn đã tạo). Thể loại tự tạo có từ khoá tìm trùng tên thì đổi tên sẽ đổi luôn từ khoá; thể loại có từ khoá riêng giữ từ khoá cũ. KARAOKE giữ menu như cũ (không có Sửa/Khôi phục).
- **Mở menu bằng di chuột / chuột phải (UX.11e):** ở **Cài đặt → Giao diện → «Thanh trên»** chọn «Mở menu bằng»: *Bấm chuột trái* (mặc định), *Di chuột vào nút* hoặc *Bấm chuột phải*. Áp cho 5 menu ở thanh trên: **CHUẨN BỊ ▾, LED ▾, Chế độ, Danh Mục, «… Thêm»**. Bấm chuột trái **luôn** dùng được; hai kiểu kia chỉ là THÊM một cách mở.
  - *Di chuột:* rê vào nút khoảng 0,25 giây thì menu mở; rời cả nút lẫn menu khoảng 0,4 giây thì đóng (lướt qua nhanh không mở). Mở menu này thì menu kia tự đóng. Không tự mở khi bạn đang gõ chữ, và không tự đóng khi bạn đang nhập trong menu. Bấm trái ngay sau khi menu vừa tự mở sẽ **không** đóng nó lại.
  - *Chuột phải:* bấm phải vào nút để mở, bấm lần nữa để đóng. Muốn «Ghim ra ngoài» trên 5 nút này thì giữ **Shift** khi bấm chuột phải (ở hai kiểu kia, chuột phải thường vẫn ra menu «Ghim»).
  - Cùng chỗ đó có công tắc **«Hiện chữ cạnh biểu tượng (khi đủ chỗ)»**. Cả hai tuỳ chọn nhớ theo máy, không theo file Dự án, và «Về mặc định» không đụng tới. KARAOKE không bị ảnh hưởng (không mở bằng di chuột/chuột phải, không chặn chuột phải).
- Kỹ thuật: `renderer/topbarui.js` chỉ đo và áp, phần tính nằm ở `renderer/topbar.js` (UX.11a). Class `tb-*` đặt trên thanh trên / `.tools` / nút, **không** đặt trên `<body>`. Test: `scripts/topbar-ui-test.js`.

### Vừa khung & màn hình nhỏ (UX.12, chỉ FULL/SMIX)
Giao diện tự co theo **chiều ngang** cửa sổ (1 rem = 16 px ở 1920), nên cùng một bố cục chạy ở 1920×1080, 1366×768 và Windows **125% DPI** (màn 1920×1080 khi đó cho 1536×864 điểm CSS). Bước này đo cả ba cỡ và sửa hai chỗ bị lỗi:
- **Cột phải (khung phát) vừa khung.** Trước đây ở FULL 1920×1080, sau khi có hàng ĐANG DIỄN + hàng GO + thanh trạng thái, cột phải bị dư ~84 px nên nút **MỞ TV/LED** nằm dưới mép cột và bị thanh Bàn LED che (phải cuộn mới thấy). Nay khung video ở FULL/SMIX thu còn 78% bề ngang cột (giữ tỉ lệ 16:9, căn giữa) và các khoảng cách nhỏ được siết lại, nên **cả cột hiện đủ không cần cuộn** khi Bàn LED đóng, kể cả khi tên bài dài và có dòng phụ.
- **Bàn LED mở** thì cột phải vẫn không thể vừa 1080p (Bàn LED chiếm khoảng 300 px); cột phải cuộn được và **có thanh cuộn mảnh** để biết còn nút bên dưới (phím Space, M, O… vẫn dùng bình thường). Muốn thấy hết cột: thu Bàn LED lại hoặc dùng bố cục «Karaoke lớn».
- **Nút GO:** nhãn dài («CHỌN KỊCH BẢN», «KỊCH BẢN TRỐNG», «HẾT KỊCH BẢN») tự co chữ để nằm trong nút, không tràn ra ngoài như trước khi chưa chọn Kịch Bản.
- **KARAOKE không đổi** (R15): mọi chỉnh sửa chỉ áp khi `body` không có `m-karaoke`.
- Ngưỡng đã kiểm (test `scripts/ux-viewport-ui-test.js`): không tràn ngang; mọi nút Tầng 1 đang hiện nằm trọn trong cửa sổ và **bấm được** (không bị khối khác đè); ĐANG DIỄN: nút Tầng 1 cao ≥ 40 px; ở 1920: chữ nút Tầng 1 ≥ 14 px (ở cỡ nhỏ hơn chữ co theo cửa sổ, đúng thiết kế). 
- **Remote điện thoại** (giả lập cảm ứng 390×780 và 360×640, cả 3 chế độ): không tràn ngang, tab và nút điều khiển ≥ 44 px.

### Hướng dẫn lần đầu (UX.12b-1 lõi · UX.12b-2 lớp giao diện, chỉ FULL/SMIX)
Lõi logic (12b-1) và **lớp hiển thị 5 bước (12b-2)** đã xong; nút «Xem lại hướng dẫn» ở Cài đặt → Thông tin (UX.12b-3) cũng đã xong — **UX.12b hoàn tất**.
- **Ai được hướng dẫn:** máy **mới** (chưa có `settings.json` lúc mở app) → hướng dẫn chạy khi vào FULL/SMIX lần đầu. Máy **đã dùng bản trước** → chỉ hỏi «Xem hướng dẫn mới không?», không ép; chọn «Để sau» thì không hỏi lại.
- **Chỉ hiện một lần:** trạng thái «đã hiện» được ghi **ngay lúc hiện**, nên tắt app giữa chừng cũng không bị hiện lại. Xem lại bằng tay (Cài đặt → Thông tin) không làm mất trạng thái «đã xem xong».
- **KARAOKE không bao giờ** (R15): ở KARAOKE app không hỏi, không hiện, không gọi thêm gì. Mở app ở KARAOKE thì hướng dẫn chờ tới lần đầu bạn chuyển sang FULL/SMIX.
- **5 bước** theo bản phác đã duyệt: chọn chế độ · hàng lệnh khẩn cấp · nút GO + Kịch Bản · ngăn CHUẨN BỊ + «Kiểm tra trước khi diễn» · Ctrl+Shift+P tìm lệnh. Bước chỉ vào một nút đang không hiện thì bị bỏ qua và đánh số lại.
- **Là của MÁY:** lưu ở `Settings.onboarding`, không đi theo file Dự án, «Về mặc định» không đụng tới (KEPT trong `main/settingsreset.js`), không có đường từ điện thoại. Kênh IPC (chỉ cửa sổ chủ): `onboardingGet`, `onboardingBegin(kind)`, `onboardingFinish(how, step)`. Logic thuần: `renderer/onboard.js`. Test: `onboarding-test.js`.


**Lớp hiển thị (UX.12b-2)** — `renderer/onboardui.js`, dựng hoàn toàn bằng JS lúc cần (không có nút nào thêm vào `dashboard.html`; KARAOKE không có node nào, không gọi IPC — R15):
- **Máy mới:** vào FULL/SMIX lần đầu thì tự chạy 5 bước (Chế độ · Hàng lệnh khẩn cấp · GO + Kịch Bản · Ngăn CHUẨN BỊ · Ctrl+Shift+P). Nền được làm mờ, **khung sáng** bao đúng nút đang chỉ, thẻ chữ nằm dưới/trên nút (không che nút). Bước có nút đang bị ẩn thì bỏ qua và đánh số lại (vd. «Bước 1/4»).
- **Máy cũ** (đã có `settings.json` từ trước): hiện câu hỏi «Xem hướng dẫn giao diện mới?» với 2 nút **Xem hướng dẫn** / **Để sau — không hỏi lại**.
- **Điều khiển:** **Tiếp** hoặc **Enter / →** · **Lùi** hoặc **←** · **Bỏ qua** hoặc **Esc** · **Tab** xoay vòng trong thẻ. Khi đang mở, mọi phím khác bị chặn (Enter không chạy nút GO bên dưới, Ctrl+Shift+P không mở hộp tìm lệnh); chuột không bấm xuống được app.
- **Chỉ hiện một lần:** «đã hiện» được ghi ngay lúc hiện (tắt app giữa chừng cũng không hiện lại). Kết cục ghi: hết 5 bước = *đã xem xong* · Bỏ qua/Esc = *bỏ qua* · «Để sau» = *từ chối*.
- **Tự đóng** (ghi «bỏ qua») nếu đang mở mà chuyển sang KARAOKE hoặc vào **ĐANG DIỄN**; ở ĐANG DIỄN không tự hiện.
- Cửa sổ nhỏ (1366×768): thẻ luôn nằm trong màn hình. Test: `onboarding-test` (phần `hole`/`place` thuần + nối dây), `onboarding-ui-test` (Chromium thật).

**Xem lại hướng dẫn (UX.12b-3)** — Cài đặt → **Thông tin** có nút **«Xem lại hướng dẫn»**. Bấm: Cài đặt tự đóng (là cửa sổ modal), cửa sổ chính chạy lại đúng 5 bước (`ytpOnboardUI.start('replay')`). Xem lại **không** đổi trạng thái «đã hiện một lần» của máy. Ở KARAOKE nút không làm gì và báo «Hãy ở chế độ FULL hoặc SMIX rồi thử lại» (Cài đặt vốn chỉ mở từ FULL/SMIX). Đang ĐANG DIỄN thì lớp hướng dẫn không mở. Không có đường xem lại từ điện thoại (R3). Lệnh IPC: `uiOnboardReplay`.

### Giao diện theo tầng (UX.13 — nghiệm thu)
App chia lệnh thành 3 tầng; mọi lệnh đăng ký ở sổ lệnh `renderer/commands.js` (R13).
- **Tầng 1 — ngoài mặt, dùng lúc đang diễn (1 cú bấm):** hàng khẩn cấp BLACKOUT · MÀN CHỜ · KARAOKE ↔ LED · FTB · REPLAY · CỔ VŨ · MẪU CƯỚI · MAP LED · TỰ CHẠY; nút **GO** (Enter) chạy lá kế của Kịch Bản; dải «Đang lên LED / Tiếp theo»; CUT / FADE trên Bàn LED; đèn ● GHI / ● LIVE chỉ hiện khi đang chạy.
- **Tầng 2 — ngăn «CHUẨN BỊ», dùng trước giờ diễn:** Soạn mẫu, Thư viện clip, Tải Sẵn Về Máy, Test pattern, Kiểm tra trước khi diễn; Ghi hình / Phát lại / Phát trực tiếp mở từ menu **LED ▾** (hoặc Ctrl+Shift+P gõ tên lệnh).
- **Tầng 3 — Cài đặt, hiếm khi đụng:** Dự án (Về mặc định), Ghi hình & Phát trực tiếp, Giao diện, Kích thước, Thông tin (kèm «Xem lại hướng dẫn»).
- **KARAOKE** luôn giữ giao diện cũ (R15): không có hàng ĐANG DIỄN, GO, hướng dẫn lần đầu hay tìm lệnh.

**Số cú bấm đã đo** (Chromium thật, FULL 1920×1080; bảng đầy đủ ở `docs/nghiem-thu/ux-clicks.md`, sinh bởi `scripts/ux-clicks-ui-test.js`): Blackout, Màn chờ, Replay, Cổ vũ, Mẫu cưới, Chữ chào mừng, Bài tiếp = **1 cú bấm**; Cut clip và Fade = 1 khi Bàn LED đang mở (2 nếu đang đóng, như bản cũ); Bắt đầu Ghi = 3 (LED ▾ → Ghi hình… → BẮT ĐẦU GHI, Tầng 2 theo quyết định 05/12); **GO chạy hết Kịch Bản mẫu = đúng số lá có nội dung, chỉ bấm GO, không mở menu nào.** Ảnh «sau»: `docs/nghiem-thu/ux-sau/sau13-*.png`; ảnh «trước»: `docs/nghiem-thu/ux-truoc/`.

**Đối chiếu bản phác UX.0b:** khớp hàng khẩn cấp 9 nút, nút GO + «Tiếp theo», dải «Đang lên LED», chip trạng thái, ngăn Chuẩn bị + Kiểm trước giờ G, dải cảnh báo. **Khác bản phác (có lý do):** (1) nút Bắt đầu Ghi/Live vẫn mở từ menu LED ▾ chứ chưa có nút riêng trong ngăn Chuẩn bị — dùng thưa (bạn chốt 05/12) và đã có đèn ● GHI/● LIVE + Ctrl+Shift+P; (2) menu **LED ▾ còn giữ** các mục Blackout, Màn chờ, Mở Map LED… dù đã có ở hàng khẩn cấp — **chưa xoá** vì hơn 6 bộ test cũ (led-sys, showbar, longview-open, mapled-main, ui-inventory…) còn bấm vào đúng các mục đó và chưa chạy lại được toàn bộ `check:ui` ở đây; nếu bạn muốn dọn, nhắn «xoá mục trùng ở LED ▾» để làm riêng một bước có sửa test.

### Thao tác lớp SMIX — phần lõi (U4.1, chỉ FULL/SMIX, nút làm ở U4.5)
- Logic thuần trong `main/kmix.js` (test: `scripts/kmix-layerops-test.js`); **giao diện (menu chuột phải lớp, nút «＋ Thêm Layer») làm ở U4.2**, nên bước này bạn chưa thấy gì khác khi chạy app.
- **Nhân bản lớp** (`layerDuplicate`): bản sao nằm ngay trên lớp gốc, sao đủ thuộc tính (độ mờ, blend, bus, vùng, ẩn/solo) **và sao cả clip ở các ô của lớp trong MỌI bộ**; tên «Tên 2», «Tên 3»… (≤ 16 ký tự, không trùng). Bản sao **không bị khoá** và không chạy sẵn.
- **Đưa ra trước / sau** (`layerMove`): `'front'` = trên cùng (vẽ đè lên các lớp khác), `'back'` = dưới cùng, `'up'`/`'down'` = một bước, hoặc số thứ tự. Ô đi theo lớp.
- **Đổi tên** (`layerRename`), **Khoá lớp** (`layerLock`, trường mới `locked`, thiếu = không khoá — bản lưu cũ mở bình thường, R2). Lớp khoá **không sửa (tên, độ mờ, blend, vùng…), không xoá, không đổi chỗ, không gán/dọn ô** — mọi thao tác đó trả `LOCKED` và không đổi gì; chỉ **mở khoá** và **phát/dừng** ô là được. Lớp khác vẫn đổi chỗ quanh lớp khoá (ô lớp khoá đi theo).
- Giữ trần **8 lớp** (`MAX`), tối thiểu **1** (`MIN`). Xoá lớp giữa thì ô của các lớp phía trên dồn xuống đúng một số thứ tự.
- Dự án: `locked` nằm trong khoá `kmix` như các trường lớp khác; «Về mặc định» xử lý `kmix` như trước (không đổi).

### Quản lý lớp trong cửa sổ SMIX (U4.2, chỉ chế độ SMIX)
- **Thêm lớp:** nút **＋ Thêm Layer** trên thanh trên cửa sổ SMIX (lớp mới nằm **trên cùng**; tối đa **8 lớp**, đủ thì nút mờ).
- **Menu lớp:** **bấm chuột phải vào tên lớp** (hoặc phím Menu / Shift+F10 khi đang ở một nút trong tiêu đề lớp):
  - **Mapping layer này…** — mở thẳng hộp Mapping của lớp (U6.7; xem mục «Mapping từng Layer — ba cửa mở hộp và lưu trong dự án»).
  - **Ẩn trên Output / Hiện lại trên Output** — như nút Ẩn (clip vẫn giữ).
  - **Là cánh gà** / **Bỏ cánh gà (về lớp thường)** — đánh dấu lớp là «cánh gà» (U5.3, xem mục «Chế độ cánh gà của SMIX — giao diện»). Lớp đang khoá thì mục này mờ.
  - **Đổi tên…** — hộp nhập (Enter = đồng ý, Escape = huỷ; tối đa 16 ký tự, không để trống).
  - **Nhân bản thành lớp mới** — bản sao nằm ngay trên lớp gốc, **sao cả clip ở các ô (mọi bộ)**.
  - **Đưa ra trước (vẽ đè lên lớp khác)** / **Đưa ra sau** — đổi thứ tự vẽ; clip ở ô đi theo lớp.
  - **Khoá lớp / Mở khoá lớp** — lớp khoá hiện 🔒, **không sửa** (Ẩn, Riêng, ⚙, độ mờ), **không đổi tên/chỗ, không xoá, không đổi ô**; vẫn **phát và dừng** được và vẫn nhân bản được.
  - **Xoá lớp** — **bấm hai lần** (lần 1 đổi chữ thành «Bấm lần nữa để xoá lớp»; Escape = bỏ). Nếu lớp **đang chạy clip** thì hiện thêm hộp «Xoá lớp đang chạy?» (Huỷ / Dừng và xoá). Còn **1 lớp** thì không xoá được; xoá lớp giữa thì ô các lớp phía trên dồn xuống đúng.
- **Lệnh đang chờ nhịp** (Bám nhịp bật): xoá / đổi chỗ / nhân bản lớp sẽ **huỷ các lệnh đang chờ** (chúng nhớ lớp theo số thứ tự, để khỏi chạy nhầm lớp); lớp đang chạy không bị dừng vì việc đó.
- Nối vào main: 4 lệnh `kmixLayerAdd`, `kmixLayerRemove`, `kmixLayerMove`, `kmixLayerDuplicate` (chỉ cửa sổ SMIX của máy chủ gọi; **không có đường từ điện thoại**). Đổi tên / ẩn / khoá dùng lệnh `kmixLayerSet` có sẵn. Giới hạn: cửa sổ SMIX chưa biết chế độ ĐANG DIỄN (UX.6) nên chưa khoá thao tác xoá lớp theo chế độ đó — việc xoá đã có bước bấm hai lần.

### Thêm cột và chế độ trộn mới trong SMIX (U4.3, chỉ chế độ SMIX)
- **Thêm cột:** nút **＋ Cột** trên thanh trên cửa sổ SMIX thêm một cột trống vào **bộ đang chọn** (ở bên phải, tên «Cột N»). Mặc định vẫn **6 cột** như cũ; tối đa **16 cột** mỗi bộ, đủ thì nút mờ. Cột mới bấm/gán clip/chạy cả cột như cột cũ; **ô và cột cũ không đổi chỗ**. Bảng rộng hơn cửa sổ thì **cuộn ngang trong khung** (cả cửa sổ không bị tràn). Chưa có nút xoá cột (nằm ngoài phạm vi bước này).
- **Chế độ trộn (⚙ của lớp → «Chế độ trộn với các lớp bên dưới»)** nay có 8 kiểu; 4 kiểu đầu **giữ nguyên**, 4 kiểu mới:
  - **Sáng hơn (lighten)** — mỗi điểm lấy màu sáng hơn giữa lớp này và hình bên dưới.
  - **Chồng (overlay)** — tăng tương phản: vùng tối đậm hơn, vùng sáng sáng hơn.
  - **Hiệu (difference)** — lấy hiệu hai màu (đảo màu theo hình bên dưới; hình giống nhau thì ra đen).
  - **Cháy sáng (color dodge)** — làm sáng và đậm màu mạnh; **dễ cháy trắng**, nên hạ độ mờ lớp.
  Mỗi lớp trộn thêm chế độ sẽ tốn máy như các chế độ cũ (xem lưu ý hiệu năng ở trên); đo FPS bằng đồng hồ FPS SMIX.
- **Dữ liệu cũ vẫn mở được:** dự án/cài đặt cũ không có cột hay blend mới thì giữ nguyên; giá trị blend lạ tự về *normal*; dữ liệu có quá 16 cột bị cắt về 16.
- **Cho người phát triển:** `main/kmix.js` (`MAX_COLS = 16`, `BLENDS` 8 giá trị, `Kmix.colAdd(deckId)` → `{reason:'MAX'}` khi đủ), lệnh IPC mới `kmixColAdd` (chỉ cửa sổ SMIX của máy chủ; **không có đường từ điện thoại**), `renderer/kmixlayers.js` (`BLEND_CSS` thêm 4 ánh xạ `mix-blend-mode`). Test: `scripts/kmix-cols-blend-test.js` (logic + đối chiếu giao diện), `scripts/kmix-cols-ui-test.js`, `kmix-layers-ui-test.js` (mở rộng). KARAOKE không đổi (R1/R15).
### Điều khiển phát riêng từng lớp SMIX — phần lõi (U4.4, chỉ FULL/SMIX, chưa có nút trên giao diện)
- **Bước này làm phần ngầm**, nên khi chạy app bạn chưa thấy nút mới; **các nút ⏮ ⏸ ↻ ⏭, thanh tua và giờ `00:12 / 03:14` đã làm ở U4.5 (mục ngay dưới)**. KARAOKE không đổi gì.
- Mỗi lớp đang chạy clip có thể: **tạm dừng / chạy tiếp** (clip vẫn giữ trên lớp, không tải lại, các lớp khác vẫn chạy), **chạy lại từ đầu**, **tua tới giây N** (kể cả khi đang tạm dừng — tua để xem khung hình mà không chạy tiếp; số quá lớn được kẹp ngay trước cuối), **lặp / một lần** (ghi đè cờ lặp của clip; chọn «theo clip» để bỏ ghi đè), và **clip trước / clip kế trong hàng** (các cột có clip ở bộ đang dùng, quay vòng, chạy ngay — không chờ nhịp).
- **Một lần mà hết clip**: video dừng ở khung cuối và được báo «đã hết». Bật lặp lúc đó thì clip **chạy lại từ đầu**.
- Chạy clip mới lên lớp (bấm ô, chạy cột, clip trước/kế), **Dừng lớp**, **Dừng hết**, xoá lớp, hoặc clip bị xoá khỏi lưới → trạng thái tạm dừng/lặp của lớp **tự về mặc định**. Trạng thái này **chỉ nằm trong bộ nhớ**: không lưu vào dự án, mở lại app thì sạch.
- **Lớp khoá** vẫn điều khiển phát được (giống bấm chạy ô); chỉ đổi cấu trúc (xoá, đổi chỗ, gán ô) mới bị chặn.
- **Báo ngược giờ phát**: khi cửa sổ SMIX đang mở, cửa sổ Output báo giờ hiện tại / thời lượng / trạng thái (`play`, `pause`, `ended`, `loading`, `static` cho hình tĩnh/Template/nền động) khoảng **mỗi 0,5 giây**; đóng cửa sổ SMIX hoặc rời chế độ SMIX thì ngừng hẳn, không tốn máy. Số liệu đi qua main và được lọc (chỉ lớp có thật, số hợp lệ) trước khi tới cửa sổ SMIX.
- **An toàn:** các lệnh này chỉ cửa sổ điều khiển chính gọi được (`kmixTransportSet`, `kmixTransportCmd`, `kmixStepClip`); **điện thoại (remote) không có đường tới**. Lệnh sai (lớp lạ, lớp chưa chạy clip, số lạ) bị từ chối ở main, không tới cửa sổ Output.
- Kỹ thuật: logic thuần trong `main/kmix.js` (`transportSet`, `transportCmd`, `stepClip`, `filterTransportReport`); kế hoạch vẽ chỉ thêm `paused`/`loop` cho lớp **khi bạn đã đặt** (không đặt thì kế hoạch y như cũ); bộ vẽ `renderer/kmixlayers.js` có `command()` và `transportInfo()`. Test: `scripts/kmix-transport-test.js` (logic + đường nối), `scripts/kmix-transport-ui-test.js` (video thật trong Chromium; cần `ffmpeg` để thử tua/chạy hết, không có thì bỏ qua các mục đó và in ghi chú).

### Giao diện điều khiển từng lớp SMIX (U4.5, chỉ FULL/SMIX)
- Mỗi lớp trong cửa sổ SMIX có thêm **hai hàng nút** dưới thanh độ mờ:
  - Hàng 1: **⏮ clip trước · ⏸/▶ tạm dừng–chạy tiếp · ↻ chạy lại · ⏭ clip kế**, ô chọn **Theo clip / Lặp / Một lần**, và chữ trạng thái (**Dừng · Đang chạy · Tạm dừng · Đã hết · Đang tải · Đang chiếu (không có giờ)**). Nút **■ dừng lớp** vẫn ở hàng tên lớp như cũ (không thêm nút trùng).
  - Hàng 2: **thanh tua** và giờ **`00:12 / 03:14`** (từ 1 giờ trở lên hiện `1:02:05 / 2:01:40`).
- **⏮ / ⏭** chạy ngay clip trước/kế **trong hàng của lớp** (bỏ qua ô trống, quay vòng), **không chờ nhịp** dù đang bật «Bám nhịp». Lớp chưa chạy gì: ⏭ = ô đầu hàng, ⏮ = ô cuối hàng. Hàng không có clip thì hai nút mờ.
- **▶ khi clip đã hết** = chạy lại từ đầu (không phải «chạy tiếp»). **↻ khi đang tạm dừng** = chạy tiếp rồi chạy lại.
- **Thanh tua:** kéo chỉ **xem trước giờ**; **thả tay** mới tua thật (kể cả khi đang tạm dừng — tua để xem khung hình). Đang kéo thì số liệu mới không làm thanh giật.
- **Hình tĩnh / Template / nền động** không có giờ: ⏸ ↻ ô lặp và thanh tua mờ đi (⏮ ⏭ vẫn dùng được). Chưa có thời lượng thì thanh tua mờ. Số liệu giờ cũ quá 3,5 giây bị bỏ, không giữ giờ cũ.
- **Lớp khoá vẫn phát được** (khoá chỉ chặn sửa lớp), như bấm chạy ô.
- **Ô «Hết clip: Giữ lớp / Xoá lớp»** (hàng Nhịp):
  - **Giữ lớp** (mặc định, đúng như trước): clip một-lần chạy hết thì lớp giữ khung cuối.
  - **Xoá lớp**: clip một-lần (hoặc đặt «Một lần») chạy hết thì **lớp tự dừng** (ô trống, nhả file). Lớp đang **tạm dừng** thì không bị xoá. Cấu hình này **lưu cùng SMIX**.
  - **Lưu ý:** chế độ Xoá lớp **chỉ hoạt động khi cửa sổ SMIX đang mở** (chỉ lúc đó cửa sổ Output mới báo giờ phát về). Đóng cửa sổ SMIX thì lớp giữ khung cuối như «Giữ lớp».
  - Chống nhầm: máy chỉ xoá khi báo «đã hết» đúng **clip đang chạy** của lớp, nên báo cáo cũ không xoá nhầm clip vừa bấm.
- **Dữ liệu cũ vẫn mở được (R2):** dữ liệu không có trường mới = Giữ lớp; giá trị lạ về Giữ lớp. KARAOKE không đổi gì.
- **Cho người phát triển:** `main/kmix.js` (`setEmptyMode`, `endedLayers`; `filterTransportReport` nhận thêm `clip` tuỳ chọn; `emptyMode` chỉ được ghi khi là `'clear'`), `main/main.js` (lệnh IPC `kmixEmptyModeSet` — chỉ cửa sổ SMIX của máy chủ, **không có đường từ điện thoại**; báo ngược `kmix-tp` đã lọc → `endedLayers`), `renderer/kmixlayers.js` (`transportInfo()` kèm id clip), `renderer/kmix.js` / `kmix.html` (hàng nút, `drawTp`, ô `#emptySel`). Header cột tên lớp rộng hơn (236–280 px) vì thêm hàng nút; 8 lớp sẽ phải cuộn dọc ở màn nhỏ. Test: `scripts/kmix-transport-test.js` (logic + đường nối), `scripts/kmix-transport-ui-test.js` (cửa sổ TV với video thật + **cửa sổ SMIX thật**).

### Composition của SMIX: tiếng từng lớp, Pause tất cả, Resync, Master (U4.6, chỉ chế độ SMIX)
- **Nút A (tiếng của lớp)** nằm ở hàng tên lớp, cạnh Ẩn / Riêng / ■ / ⚙. Sáng = lớp đang **có tiếng**; tắt = lớp **câm**. Mặc định (chưa bấm lần nào) lớp **theo cờ «Tiếng» của clip** như trước nên **clip nào đang tắt tiếng thì vẫn tắt** (clip mới thêm mặc định tắt tiếng). Bấm A là **đặt riêng cho lớp** và thắng cờ của clip (bấm A để tắt tiếng một clip đang có tiếng cũng được). Đổi tại chỗ, **video không bị tải lại hay chạy lại từ đầu**. Âm lượng vẫn theo Master âm thanh và mục **Loa ra** như clip Bàn LED; cửa sổ Output đang tắt tiếng thì lớp cũng không ra tiếng. Lớp **khoá** không đổi được nút A (mở khoá trước). Nhân bản lớp mang theo cả nút A.
- **Bypass = nút Ẩn** có sẵn (ẩn tạm lớp, clip vẫn giữ, bấm lại là hiện): không thêm nút trùng, chỉ đổi gợi ý khi rê chuột.
- **Xoá hết = nút ■ Dừng hết** có sẵn ở thanh trên (dừng mọi lớp và huỷ lệnh đang chờ nhịp): không thêm nút trùng, chỉ đổi gợi ý.
- Ở **hàng Nhịp** có thêm:
  - **⏸ Pause tất cả**: tạm dừng **mọi lớp đang chạy clip** (video đứng hình, clip vẫn giữ). Khi tất cả đang tạm dừng, nút thành **▶ Chạy tiếp tất cả**. Không làm mất «Lặp / Một lần» đã đặt riêng cho từng lớp; chưa lớp nào chạy thì báo «Chưa lớp nào chạy clip».
  - **⟲ Resync**: đưa **mọi clip đang chạy về giây 0 cùng một lượt** (lệnh gửi liền nhau cho từng lớp nên lệch nhau chỉ vài phần nghìn giây). Lớp đang tạm dừng vẫn giữ tạm dừng (chỉ về khung đầu). Không đổi clip nào.
  - **Master**: thanh trượt 0–100% **nhân vào độ mờ của mọi lớp** (như núm tổng): 100% = như cũ, 0% = tối hẳn. Hoạt động chung với thanh A/B và độ mờ từng lớp (độ mờ thực = độ mờ lớp × A/B × Master). Master 0% thì các lớp video **tạm dừng và nhả chỗ giải mã** (giống lớp độ mờ 0). Giá trị Master **được lưu cùng SMIX trong dự án**; 100% thì không ghi gì vào dự án (dự án cũ mở y như cũ).
- **An toàn:** `kmixPauseAll`, `kmixResync`, `kmixMasterSet` chỉ cửa sổ điều khiển chính gọi được, **điện thoại (remote) không có đường tới**. Giá trị lạ bị từ chối ở main, không đổi gì.
- Kỹ thuật: `main/kmix.js` (`layer.audio` tuỳ chọn true/false; `master` tuỳ chọn < 1; `setMaster`, `transportAll`, `resyncCmds`, `masterOf`; kế hoạch vẽ chỉ thêm `audio` cho lớp **khi bạn đã bấm A**); `renderer/mixer.js` có `setAudioForce(true|false|null)`; `renderer/kmixlayers.js` áp theo kế hoạch; Resync dùng lại kênh `kmix-transport` của U4.4. Test: `scripts/kmix-composition-test.js` (logic + đường nối + kiểm không có đường từ điện thoại). Chưa có test cửa sổ thật cho các nút mới (cần Playwright, chưa chạy được ở môi trường soạn): thử tay theo mục dưới.
- **Thử bằng tay:** mở SMIX, gán clip có tiếng vào 2 lớp rồi chạy cột → bấm A ở lớp 1 (chỉ lớp 1 ra tiếng, hình không chớp/chạy lại) → bấm **Pause tất cả** (cả hai đứng hình, nút đổi chữ) → bấm **Resync** (cả hai về đầu, vẫn đứng hình) → **Chạy tiếp tất cả** → kéo **Master** về 50% rồi 0% (hình mờ dần rồi tối hẳn, về 100% là như cũ).

### Autopilot từng lớp của SMIX (U4.7, chỉ chế độ SMIX)
- Mỗi lớp có thêm **hàng «Tự chạy»** (dưới thanh tua): ô thứ nhất chọn **Tắt · ◀◀ Trước · ▶▶ Kế · 🎲 Ngẫu nhiên**, ô thứ hai chọn **khi nào chuyển: Khi clip hết · Mỗi 1 / 2 / 4 / 8 / 16 nhịp**. Mặc định **Tắt** (dự án cũ mở y như cũ).
- **Chuyển clip nào:** trong **hàng của lớp** (các ô có clip ở bộ đang dùng). ◀◀/▶▶ đi lùi/tiến và quay vòng, bỏ qua ô trống; 🎲 chọn ngẫu nhiên nhưng **không bao giờ trùng clip đang chạy**. Hàng chỉ có **1 clip** thì không có gì để chuyển (Autopilot đứng yên; «Khi clip hết» + chế độ «Xoá lớp» của U4.5 vẫn dừng lớp như trước).
- **Mỗi N nhịp** dùng đúng **đồng hồ BPM** ở hàng Nhịp: phải **bật đồng hồ (▶ / Gõ nhịp)** thì mới chạy; dừng hình hay rời SMIX thì Autopilot theo nhịp dừng. Mỗi lớp có bộ đếm riêng nên nhiều lớp chạy **độc lập** (lớp 1 mỗi 2 nhịp, lớp 2 mỗi 8 nhịp…). Chuyển ngay đúng nhịp, **không chờ «bám nhịp»** (nhịp chính là lúc nó chạy).
- **Khi clip hết:** chỉ có tác dụng với clip video **chạy một lần** (đặt ô «Lặp» của lớp là «Một lần», hoặc clip không lặp) và chỉ khi **cửa sổ SMIX đang mở** (Output báo hết clip qua cửa sổ này). Báo hết của clip cũ/clip khác bị bỏ nên không chuyển nhầm.
- **Quy tắc an toàn:** Autopilot chỉ chuyển lớp **đang chạy clip và không tạm dừng** — lớp đã ■ Dừng hoặc ⏸ thì giữ nguyên, **không tự bật lại hình**. **Không đụng «Tự chuyển cột»** (ô chọn ở hàng Nhịp vẫn chạy như cũ); nếu cùng một nhịp «Tự chuyển cột» vừa đổi clip của lớp thì lớp đó **bỏ qua Autopilot nhịp ấy** (không chuyển hai lần liền). Lớp **khoá** không đổi được cài đặt Autopilot nhưng vẫn tự chạy clip nếu đã bật. Nhân bản lớp mang theo Autopilot.
- **An toàn kỹ thuật:** đặt Autopilot đi chung kênh `kmixLayerSet` (chỉ cửa sổ chủ gọi được, **điện thoại không có đường tới**); giá trị lạ bị từ chối (`INVALID`), không đổi gì. Lưu trong dự án cùng SMIX (`layers[].auto = { dir, every }`, chỉ ghi khi bật).
- Kỹ thuật: `main/kmix.js` (`normLayerAuto`, `layerSet({ auto })`, `Kmix.autoStep`, `autoEnded`, `autoBeatLayers`), `main/kmixclock.js` (gọi mỗi nhịp), `main/main.js` (báo hết clip), `renderer/kmix.js` + `kmix.html` (hàng «Tự chạy»). Test: `scripts/kmix-autopilot-test.js` (đồng hồ giả: dữ liệu, kế/trước/ngẫu nhiên, nhịp, hết clip, đụng «Tự chuyển cột», rời SMIX). **Chưa có test cửa sổ thật** cho hàng mới (cần Playwright, chưa chạy được ở môi trường soạn): thử tay theo mục dưới.
- **Thử bằng tay:** gán 3–4 clip vào hàng lớp 1 (các cột khác nhau) → chạy một ô → ở hàng «Tự chạy» chọn **▶▶ Kế + Mỗi 2 nhịp** → bật đồng hồ ở hàng Nhịp (clip đổi sau mỗi 2 nhịp) → ⏸ lớp (đứng yên) → chọn **🎲 + Mỗi 1 nhịp** (đổi liên tục, không lặp lại clip vừa rồi) → chọn **Khi clip hết** với clip video «Một lần» (hết thì sang clip kế) → bấm **Tắt**.

### Chế độ cánh gà của SMIX — phần dữ liệu (U5.1, chưa có nút bấm)
- Bước này mới làm **dữ liệu và quy tắc**; giao diện (U5.3) và bộ vẽ (U5.2) làm ở các bước sau, nên **bạn chưa thấy gì thay đổi trên màn hình** và app chạy y như U4.7.
- **Vai trò lớp** (`layer.role`): *thường* (mặc định, không ghi vào dự án) · **main** (lớp chính ở giữa) · **wing** (lớp «cánh gà»: hiện hình lên nhiều vùng LED, ví dụ cánh trái, cánh phải). **Chế độ cánh gà** (`wingMode`): **Độc lập** (mặc định = hành vi cũ, mỗi cánh một clip riêng) · **Nhân đôi** (một clip chạy ở mọi cánh) · **Chia** (một clip chia đều theo chiều ngang cho N cánh, cánh 1 nhận 1/N đầu; trải dài qua cả nhóm cánh).
- **Quy tắc:** các cánh tính theo **thứ tự lớp** (dưới → trên). Với Nhân đôi/Chia, clip nguồn là clip đang chạy trên **cánh đầu tiên có clip**; cả nhóm dùng **một bộ giải mã** (U5.2 tính là 1 video vào trần). Cánh bị ẩn/khoá vẫn giữ lát cắt của mình (lát khác không xê dịch). Clip chạy ở lớp thường không làm nguồn cho cánh.
- **An toàn:** đổi chế độ chỉ đổi con số này — **không** mất vùng/Mapping/ô, **không** tự phát, **không** đổi phần đang chạy. Giá trị lạ bị từ chối (`INVALID`) và không đổi gì; lớp khoá không đổi vai trò được (`LOCKED`); nhân bản lớp mang theo vai trò. Dự án cũ (không có hai trường này) mở như trước; hai trường đi theo dự án và **không bị «Về mặc định» đụng** (nằm trong SMIX).
- Kỹ thuật: `main/kmix.js` (`ROLES`, `WING_MODES`, `layerSet({ role })`, `Kmix.setWingMode`, `Kmix.wingPlan`, hàm thuần `wingPlan(state, running)`); kênh IPC dùng lại `kmixLayerSet` (chỉ cửa sổ chủ gọi được). Test: `scripts/kmix-wing-plan-test.js`.

### Chế độ cánh gà của SMIX — vẽ một video lên nhiều cánh (U5.2, chưa có nút bấm)
- Cửa sổ **Output** giờ **vẽ được** nhóm cánh gà từ **MỘT video**: lớp cánh gà đầu tiên có clip giữ bộ giải mã thật (một `<video>`), các cánh còn lại **không tự tải clip** mà vẽ lại hình đó vào một khung nhỏ nằm đúng **vùng LED** của lớp mình (tối đa ~30 khung/giây, dừng khi video dừng, cạnh dài khung vẽ ≤ 2048 px).
- **Nhân đôi:** mỗi cánh hiện cả clip (lớp dẫn đầu hiện thẳng video, các cánh khác vẽ lại). **Chia:** mỗi cánh hiện một lát ngang 1/N của clip; lớp dẫn đầu cũng hiện lát của mình bằng khung vẽ (video gốc của nó chỉ làm bộ giải mã nên bị ẩn). Lát được **lấp đầy vùng** của cánh theo kiểu «cover» như clip thường (vùng khác tỉ lệ thì cắt thừa ở giữa).
- **Trần video:** cả nhóm chỉ tính **1 video** vào trần `maxVideos`; vượt trần thì **cả nhóm** bị bỏ (báo như lớp bị bỏ). Lớp dẫn đầu bị ẩn mà cánh khác còn hiện thì video **vẫn chạy**; ẩn cả nhóm thì tạm dừng video và giữ clip.
- **Nút bấm (chọn chế độ, đánh dấu «Là cánh gà», thẻ gộp) đã nối ở U5.3** — xem mục «giao diện» ngay dưới; mặc định **không đổi gì**: chế độ **Độc lập** vẫn vẽ y như U5.1/U4.7 (mỗi cánh một clip, không có khung vẽ lại).
- **Giới hạn đã biết:** nguồn là **Template hoặc nền động** thì **không gộp** — mỗi cánh tự dựng bản của mình (kết quả như Nhân đôi, kể cả khi chọn Chia). Thanh phát/tua/tạm dừng riêng từng cánh (U4.5) vẫn chạy trên lớp dẫn đầu; cánh khác chỉ theo hình (U5.3 đã gộp thành một thẻ, xem mục «giao diện» dưới đây). Điện thoại không đổi.
- Kỹ thuật: `main/kmix.js` `renderPlan` thêm trường `wing: { src, lead, from }` cho hàng của cánh (chỉ khi Nhân đôi/Chia, có ≥ 2 cánh, clip nguồn là video/hình); `renderer/kmixlayers.js` (`coverSource`, `normWing`, khung `canvas.kx-wing`, vòng vẽ `requestAnimationFrame`). Test: `scripts/kmix-wing-render-test.js` (logic), `scripts/kmix-wing-ui-test.js` (3 cánh, kiểm điểm ảnh, 1 video).

### Chế độ cánh gà của SMIX — giao diện (U5.3)
- **Đánh dấu cánh gà:** trong cửa sổ **SMIX**, chuột phải vào **tên lớp** → **Là cánh gà** (bấm lại: **Bỏ cánh gà**). Chỉ ghi vai trò của lớp; clip, vùng LED và Mapping của lớp **không đổi**. Lớp đang khoá thì mục mờ.
- **Chọn cách dùng hình:** **⚙ Cài đặt → Chế độ cánh gà** có 3 nút: **Độc lập** (mặc định, mỗi cánh một clip riêng như trước) · **Nhân đôi** (một clip hiện đủ ở mọi cánh) · **Chia video (trải dài)** (một clip chia đều theo chiều ngang cho các cánh). Dòng bên dưới cho biết đang có bao nhiêu lớp cánh gà. Đổi chế độ **không mất Mapping** và **không tự phát** gì.
- **Một thẻ cho cả nhóm:** khi chọn Nhân đôi/Chia và có **từ 2 cánh gà trở lên**, các cánh dùng chung **một video** nên chỉ **một thẻ** (lớp dẫn đầu = cánh đầu tiên đang có clip) giữ thanh phát, tua và giờ, kèm dòng **«Cánh gà · Nhân đôi (dùng chung video) · N cánh»**. Các cánh còn lại ẩn hàng phát và ghi **«theo thanh phát của …»**; hàng tên/Ẩn/Riêng/⚙ và độ mờ của từng cánh **vẫn dùng được**. Chế độ Độc lập: mỗi cánh một thẻ đầy đủ, chỉ thêm dòng «Cánh gà · Độc lập».
- **KARAOKE/FULL** không đổi. **Điện thoại không có đường** đổi vai trò hay chế độ cánh gà (lệnh `kmixWingModeSet` chỉ cửa sổ chủ gọi được). Dự án cũ mở bình thường (không có lớp cánh gà thì cửa sổ y như U5.2).
- Kỹ thuật: `Kmix.view()` thêm `wing { mode, count, ids, sourceLayerId, grouped }` **chỉ khi có lớp cánh gà**; `renderer/kmix.js` hàm `drawWing`; mục Cài đặt `CONTENT.wings` trong `renderer/settings.js`. Test: `kmix-wing-view-test`, `kmix-wing-settings-ui-test`. **Chưa thử trên Windows thật** (chuột phải, thẻ gộp, màn LED có nhiều cánh).

### Mapping từng Layer — phần dữ liệu và toán (U6.1, chưa có nút bấm)
- Bước này mới làm **mô hình dữ liệu và công thức** (`main/layermap.js`); bộ vẽ ở cửa sổ Output (U6.2) và hộp thoại Mapping (U6.3 trở đi) làm ở các bước sau, nên **bạn chưa thấy gì thay đổi trên màn hình**.
- **`layer.map`** (tuỳ chọn; thiếu = lớp chạy như cũ): vị trí/kích thước hộp `x, y, w, h` (điểm ảnh trong canvas LED) · `rot` xoay (độ) · `corners` 4 góc kéo tự do (corner pin) · `crop` cắt 4 mép · `radius` bo góc · `border` viền (0–50 px + màu) · `input` vùng của video nguồn được hiện. Chỉ ghi trường khác mặc định; giá trị lạ được ép về khoảng an toàn hoặc bỏ, không báo lỗi.
- **Hàm có sẵn:** chuẩn hoá (`normMap`), căn vào mép/giữa canvas (`alignTo`: trái · giữa ngang · phải · trên · giữa dọc · dưới · giữa), đổi cỡ theo % **giữ tỉ lệ và giữ tâm** (`scalePercent`), và **phép chiếu 4 góc → `matrix3d` CSS** (`homography`, `matrix3d`; tứ giác lõm/chéo/thẳng hàng bị từ chối).
- Từ U6.7, `layer.map` được lưu cùng SMIX trong dự án (xem mục U6.7 ở cuối phần này). Test: `layermap-test`.

### Mapping từng Layer — bộ vẽ ở cửa sổ Output (U6.2, chưa có nút bấm)
- Cửa sổ **Output (TV/LED)** đã biết vẽ `layer.map`: lớp có Mapping được đặt vào **một hộp** `x, y, w, h` (điểm ảnh của canvas LED), **xoay quanh tâm hộp**, **kéo 4 góc** (corner pin, `matrix3d`), **cắt 4 mép + bo góc** (`clip-path`), **viền màu** (lớp phủ trong hộp) và **vùng nguồn** (`input`: chỉ hiện một phần của video/ảnh). Clip **lấp đầy hộp kiểu «cover»**.
- **Lớp có Mapping bỏ qua vùng LED** (`zoneId`): hộp thay cho vùng. Lớp không có Mapping chạy **y như cũ**. Mapping hỏng/giá trị lạ → coi như không có (không báo lỗi). Canvas LED **Tự động**: 1 px Mapping = 1 px khung hình; canvas tuỳ chỉnh W×H: cửa sổ Output vẽ đúng W×H nên 1 px = 1 px canvas.
- **Cánh gà dùng chung video** (U5): vùng nguồn `input` cũng áp cho các lát cắt. Một video vẫn chỉ giải mã **một lần**.
- Dữ liệu: `layer.map` đã được **giữ khi làm sạch dữ liệu kmix**, **nhân bản theo lớp** và gửi trong kế hoạch vẽ (`renderPlan` → `map`); `layerSet(id, { map })` ghi/gỡ (`null`). **Chưa có nút/hộp thoại để chỉnh** (U6.3 trở đi) và **chưa lưu vào dự án** (U6.7), nên bạn **chưa thấy gì thay đổi** trên màn hình.
- Kỹ thuật: phần toán đã chuyển sang `renderer/layermap-core.js` (cửa sổ Output chỉ đọc được thư mục `renderer/`); `main/layermap.js` chỉ là cầu nối. Hiệu năng: 4 lớp video, mỗi lớp xoay + 4 góc + bo + viền, đo ≥ 25 khung/giây trong Chromium (ở máy thử: ~32). Test: `layermap-render-test`, `layermap-ui-test`. **Chưa thử trên Windows thật** (card đồ hoạ Intel/AMD, màn LED nhiều lớp).

### Mapping từng Layer — hộp Mapping, tab «Vị trí · Kích thước» (U6.3)
- **Cách mở:** ở chế độ **SMIX**, bấm **⚙** của lớp → **▭ Mapping chi tiết…** (từ U6.7 còn có menu chuột phải tên lớp, nút **▭ Mapping** trên thanh SMIX và Cài đặt → Mapping). Cửa sổ riêng, chỉ một cửa sổ; mở lại thì đưa lên trước và chọn đúng lớp. Rời SMIX thì hộp tự đóng.
- **Chọn Layer** ở trên cùng (lớp có Mapping riêng có dấu ▭). Lớp **chưa có** Mapping riêng hiện nút **Bật Mapping riêng cho lớp này**: tạo hộp **phủ kín khung LED** để bạn chỉnh tiếp. Lớp **đang khoá** thì chỉ xem, không sửa được (mở khoá ở SMIX: chuột phải tên lớp).
- **Ô số X · Y · Rộng · Cao** (điểm ảnh khung LED): gõ rồi bấm **Enter** (hoặc rời ô) để áp. **Áp bằng ô số là đặt lại hộp thẳng: bỏ xoay và các góc đã kéo.** Số sai (chữ, Rộng/Cao nhỏ hơn 1) → ô đỏ và không đổi gì; dấu phẩy được hiểu là dấu thập phân.
- **7 nút căn:** Trái · Giữa ngang · Phải · Trên · Giữa dọc · Dưới · Giữa (theo cỡ hộp, không tính xoay).
- **Thanh trượt:** Ngang % · Dọc % · Rộng % · Cao % (theo % khung LED) và **Xoay** (−180°…180°). **Giữ tỷ lệ** (mặc định bật): kéo Rộng % thì Cao % đi theo (giữ tâm hộp) và ngược lại; tắt thì chỉ đổi cạnh đang kéo. Thanh trượt **giữ** xoay và các góc đã kéo (4 góc co theo khi đổi cỡ).
- **↺** cạnh từng mục đưa riêng mục đó về mặc định (X, Y = 0 · Rộng, Cao = cỡ khung · Xoay = 0°). **Reset tất cả** (bấm **hai lần**) bỏ hẳn Mapping riêng: lớp chiếu lại theo vùng LED như trước. **Xong** hoặc **Esc** đóng hộp. Mọi thay đổi **áp ngay** lên màn Output (không có nút «Áp dụng»).
- **Lưới căn chỉnh trên Output:** vẽ lưới 10 % + đường giữa màu vàng lên màn Output để căn bằng mắt. **Chỉ để căn: nhớ tắt trước khi diễn** — lưới tự tắt khi đóng hộp Mapping.
- Khung LED **Tự động**: % tính theo cỡ màn Output (ghi ở góc phải trên cửa sổ); khung tuỳ chỉnh: theo W×H. Tab Cắt mép · Bo góc xem mục kế (U6.4). Chưa có: Viền màu · Input Mapping (U6.5), kéo trực tiếp (U6.6) — các phần này đã làm ở các bước sau; lưu vào dự án làm ở U6.7. Test: `layermap-test`, `layermap-win-ui-test`. **Chưa thử trên Windows thật** (lưới trên màn LED thật).

### Mapping từng Layer — tab «Cắt mép · Bo góc» (U6.4)
- Trong hộp Mapping (mở như U6.3), bấm tab **Cắt mép · Bo góc** (chỉ hiện nội dung khi lớp đã có Mapping riêng). Phần **Xem trước** vẽ khung LED thu nhỏ: nét đứt = hộp đầy đủ, mảng màu = phần còn hiện sau khi cắt và bo góc (hộp xoay thì xem trước xoay theo; hộp có 4 góc kéo thì xem trước vẽ hộp thẳng).
- **Cắt mép:** bốn thanh **Trái % · Trên % · Phải % · Dưới %** (tính theo cạnh của chính hộp, 0–90 %). Cắt không đổi vị trí/cỡ hộp. Mỗi cặp Trái+Phải, Trên+Dưới tối đa 90 %: kéo vượt thì cạnh vừa kéo tự hạ xuống cho vừa.
- **Bo góc:** thanh **Bo góc (px)**, tối đa bằng nửa cạnh ngắn của hộp (ghi cạnh thanh). **↺** cạnh mỗi thanh đưa riêng mục đó về 0.
- **Căn mép Output** (nút **Dính mép trái / trên / phải / dưới / Cả 4 mép**): khi hộp nằm **tràn ra ngoài khung LED**, nút cắt **đúng phần tràn** để mép hình dính sát mép khung (vị trí hộp giữ nguyên). Cạnh không tràn thì nút mờ; **hộp đang xoay hoặc có 4 góc kéo thì mọi nút mờ** (không có cạnh thẳng để dính). Đây là cách làm Claude chọn cho mục «căn mép Output» của plan — muốn kiểu khác (ví dụ kéo hộp sát mép thay vì cắt) thì nhắn lại.
- **Bỏ cắt mép và bo góc:** xoá cả hai, giữ nguyên vị trí và cỡ. Lớp khoá: cả tab mờ. **Reset tất cả** (cuối cửa sổ) vẫn bỏ toàn bộ Mapping riêng của lớp.
- Hàm thuần mới ở `renderer/layermap-core.js`: `setCrop`, `setRadius`, `maxRadius`, `resetCropField`, `overflow`, `cropToCanvas`. Bộ vẽ Output (U6.2) đã vẽ `crop`/`radius` từ trước, nên không sửa. Test: `layermap-test` (mở rộng), `layermap-win-ui-test` (mục 5b). Viền màu và Input Mapping: xem mục U6.5 ngay dưới. **Chưa thử trên Windows thật.**

### Mapping từng Layer — tab «Viền màu» và «Input Mapping» (U6.5)
- **Viền màu:** thanh **Độ dày (px)** 0–50 (0 = không viền), 7 ô màu nhanh (trắng, đen, đỏ, vàng, xanh lá, xanh dương, tím hồng) và ô chọn màu tuỳ ý. Chưa có viền mà chọn màu thì app bật viền **4 px** để thấy ngay màu. **↺** cạnh độ dày = bỏ viền; **↺** cạnh màu = về trắng (giữ độ dày); nút **Bỏ viền** chỉ xoá viền, không đụng vị trí, cắt mép, bo góc. Viền nằm sát mép phần hình còn lại sau khi cắt mép và theo bo góc; phần **Xem trước** vẽ viền thu nhỏ.
- **Input Mapping** (chọn phần video nguồn được hiển thị): hộp **Vùng của video nguồn được hiển thị** là một **khung hình tĩnh** lấy từ clip **đang chạy trên lớp** (hình → dùng luôn; video → chụp ở khoảng 10 % đầu clip). Lớp chưa chạy clip, hoặc clip là Template/nền động, thì hiện khung mẫu 16:9 kèm lời giải thích (vùng vẫn đặt được, vì tính theo tỉ lệ khung hình). Chạy clip rồi bấm **↻ Lấy lại khung hình**.
- Cách đặt vùng: **kéo trong khung** để dời · kéo **4 chấm ở góc** để đổi cỡ (kéo lật qua góc đối thì tự đổi chiều) · kéo **ở ngoài khung** để vẽ khung mới. Hoặc gõ **X / Y / Rộng / Cao (% khung hình nguồn)** rồi Enter (Rộng và Cao từ 1 %; vùng không được tràn khỏi khung hình nên X, Y tự kẹp vào). **Mẫu nhanh:** Nửa trái / Nửa phải / Nửa trên / Nửa dưới / Giữa 50 % / Cả khung hình (= bỏ vùng riêng). Phần ngoài khung chọn sẽ không hiện trên Output.
- Lớp khoá: cả hai tab mờ (riêng nút Lấy lại khung hình vẫn bấm được). Lưu trong dự án và tự theo bản nhân bản lớp từ U6.2/U6.7; trường `border`, `input` đã có sẵn trong dữ liệu từ U6.1 nên **dự án cũ mở bình thường** (không có = như cũ).
- Hàm thuần mới ở `renderer/layermap-core.js`: `setBorder`, `resetBorderField`, `setInput`, `inputOf`, `inputView`, `resetInput`, `inputPreset`, `dragInput` (hằng `DEFAULT_BORDER_W`). Bộ vẽ Output (U6.2) đã vẽ `border`/`input` từ trước, nên không sửa. Hộp Mapping chỉ **đọc** kế hoạch vẽ (`kmixRender`) để lấy khung hình, không ghi gì ngoài `kmixLayerSet({ map })`. Test: `layermap-test` (mở rộng), `layermap-win-ui-test` (mục 5c, 5d; thử video thật khi máy có ffmpeg). **Chưa thử trên Windows thật.** Kéo trực tiếp hộp trên Preview (4 chấm xanh) và Hoàn tác: xem mục U6.6 ngay dưới.

### Mapping từng Layer — kéo trực tiếp trên Preview, Hoàn tác / Làm lại (U6.6)
- Tab **Vị trí · Kích thước** có thêm khung **Xem trước & kéo trực tiếp**: khung LED thu nhỏ (chừa lề để thấy cả phần hộp tràn ra ngoài khung) với **hộp màu xanh** và **4 chấm xanh** ở 4 góc.
- **Kéo trong hộp** = dời cả hộp (không đổi cỡ/xoay). **Kéo một chấm xanh** = kéo góc (corner pin): hình méo theo phối cảnh, vị trí và cỡ hộp giữ nguyên, các góc khác đứng yên; kéo nhiều góc thì cộng dồn. Hộp đang xoay thì chấm vẫn bám đúng chuột. Kéo làm hình **lõm hoặc chéo** thì góc đó **giữ vị trí cũ**, viền hộp đỏ lên và có dòng báo. Nút **Thẳng lại 4 góc** bỏ các góc đã kéo (giữ vị trí, cỡ, xoay).
- **Phím mũi tên** (khi khung xem trước đang được chọn): dời 1 px, giữ **Shift** dời 10 px. **Gõ số + Enter** ở phần số bên dưới vẫn đặt lại hộp thẳng như U6.3.
- **↶ Hoàn tác / ↷ Làm lại** (cuối cửa sổ, hoặc **Ctrl+Z**, **Ctrl+Y** / **Ctrl+Shift+Z**): nhớ **tối đa 50 bước trong phiên mở hộp** (đóng hộp là quên). **Cả một lần kéo** (chuột, thanh trượt, hộp chọn màu) là **một bước**; mỗi lần Enter, bấm nút, ↺, phím mũi tên là một bước. Gồm cả «Bật Mapping riêng» và «Reset tất cả». Hoàn tác bước của lớp khác thì hộp tự chuyển sang lớp đó; lớp đang khoá thì không hoàn tác được (báo khoá, bước vẫn giữ). Khi con trỏ đang ở ô gõ số, Ctrl+Z là của ô gõ. Thay đổi do cửa sổ khác làm (ví dụ ẩn lớp ở SMIX) không nằm trong lịch sử.
- Lớp khoá: khung xem trước mờ, không kéo được.
- Hàm thuần mới ở `renderer/layermap-core.js`: `cornerCanvasPoints`, `canvasToLocal`, `pinCorner`/`setCornerAt`, `moveBy`, `clearCorners`, `pointInQuad`, `defaultCorners` và bộ lịch sử `histNew/histPush/histUndo/histRedo` (`HIST_MAX` = 50). Bộ vẽ Output không sửa. Test: `layermap-test` (mở rộng), **`layermap-drag-ui-test`** (mới, chuột mô phỏng; đã thêm vào `check:ui`). **Chưa thử trên Windows thật.** Nối thêm các lối mở hộp (menu lớp, nút trên Preview, Cài đặt) làm ở U6.7.

### Mapping từng Layer — ba cửa mở hộp và lưu trong dự án (U6.7)
- **Ba cách mở hộp Mapping** (đều chỉ ở chế độ **SMIX**; ở KARAOKE/FULL không có gì mới):
  - **Chuột phải vào tên lớp → ▭ Mapping layer này…** — mở thẳng hộp Mapping của lớp đó (trước đây chỉ mở ⚙ của lớp).
  - **▭ Mapping** trên thanh trên của cửa sổ SMIX (cạnh **＋ Thêm Layer**) — mở sẵn lớp **đang có Mapping** (từ trên xuống); nếu chưa lớp nào có thì lớp trên cùng chưa ẩn/khoá. Chọn lớp khác ngay trong hộp.
  - **⚙ Cài đặt → Mapping** — chọn **Layer** rồi bấm **Mở hộp thoại Mapping**. Dưới đó có tóm tắt Mapping của lớp (hộp, xoay, 4 góc, cắt, bo, viền, vùng nguồn) và nút **Bỏ Mapping** (bấm **hai lần**; lớp khoá thì mờ). Bỏ Mapping chỉ đưa lớp về vùng LED như trước, clip và cài đặt khác giữ nguyên.
  - Ở chế độ khác SMIX, bấm các nút này chỉ hiện dòng nhắc «chỉ mở được ở chế độ SMIX», không mở gì.
  - Lối ⚙ của lớp → **▭ Mapping chi tiết…** vẫn dùng được như U6.3.
- **Lưu trong dự án:** `layer.map` nằm trong dữ liệu SMIX nên **Lưu dự án / Mở dự án / Dự án gần đây / Hoàn tác mở dự án** đều mang Mapping theo, mở lại **giống hệt**. Dự án cũ (không có Mapping) mở như trước; Mapping hỏng trong file bị bỏ (lớp vẫn còn, không báo lỗi).
- **«Về mặc định» (Cài đặt → Dự án) KHÔNG đụng Mapping** vì SMIX nằm trong danh sách dữ liệu được giữ. **Đóng gói kèm file** (`media/`) không đụng Mapping vì Mapping không chứa đường dẫn file. Nhân bản lớp mang Mapping theo (bản riêng).
- **An toàn:** chỉ cửa sổ chủ mở được hộp Mapping — điện thoại (remote) không có đường tới (R3).
- Test: `layermap-project-test` (lưu/mở/ổn định, dự án cũ, Mapping hỏng, Về mặc định, đóng gói, nhân bản, nối dây), `u6-doc-test` (tài liệu), `settingswin-test`. **Chưa thử trên Windows thật**: ba cửa mở hộp và Cài đặt → Mapping (cần Electron).

## Map LED nâng cao (U7)

Các bước U7.x làm thêm cho cửa sổ **Map LED** (FULL/SMIX). KARAOKE không có cửa sổ này, không đổi gì (R15).

### Chia nhanh (U7.2)
Khối **CHIA NHANH** nằm ở cột phải của cửa sổ Map LED, ngay trên «VÙNG ĐANG CHỌN». Một cú bấm chia **cả canvas** thành các vùng khít kín (không hở, không chồng nhau):
- **Cánh–Giữa–Cánh**: 3 vùng — *Cánh trái* | *Giữa* | *Cánh phải*; mỗi cánh **20%** bề ngang, hai cánh bằng nhau, cao bằng canvas.
- **Trái–Phải**: 2 vùng — *Trái* | *Phải*, chia đôi bề ngang (canvas rộng lẻ thì vùng Trái hơn 1 điểm ảnh).
- **Dải chữ dưới**: 2 vùng — *Hình chính* ở trên + *Dải chữ* ở dưới (**15%** bề cao, ví dụ 1080 → dải cao 162 điểm ảnh).
- **Lưới cột × hàng**: gõ số cột và số hàng (số nguyên từ 1) rồi bấm **Chia lưới**; vùng đánh tên **Ô hàng.cột** (ví dụ *Ô 2.3* = hàng 2, cột 3) theo từng hàng. **Cột × hàng không quá 12** (giới hạn vùng của một cấu hình); phần điểm ảnh dư được rải đều nên các ô lệch nhau tối đa 1 điểm ảnh và vẫn khít canvas.
- Mỗi vùng luôn từ **16** điểm ảnh mỗi cạnh: cánh/dải tính ra nhỏ hơn 16 thì được nâng lên 16; canvas quá nhỏ để chia (hoặc cột/hàng sai, quá 12 vùng) thì báo lỗi đỏ ở thanh trạng thái và **không đổi gì**.
- **Chia nhanh thay TOÀN BỘ vùng của bản nháp** và đánh lại mã vùng `z1, z2…`. Bản nháp còn vùng bạn tự vẽ thì **bấm lần 1 chỉ báo** «sẽ thay N vùng… bấm lần nữa», **bấm lần 2 trong 3 giây** mới thay; bản mới chỉ có một vùng phủ kín thì chia ngay. Chia xong vẫn là **bản nháp** — chưa bấm **Lưu** thì cấu hình đã lưu không đổi (mở lại cấu hình hoặc «Bỏ thay đổi» để về như cũ). Sau khi chia vẫn kéo, nhập số, thêm/xoá vùng, đổi cỡ canvas như thường.
- Lưu ý: clip hoặc lớp SMIX đã gắn vùng cũ theo **mã vùng**; chia nhanh đặt lại mã nên vùng nào không còn đúng mã thì clip/lớp tạm chiếu toàn màn (chip vàng «Vùng không còn») cho tới khi bạn chọn lại vùng. Nên chia nhanh **trước** khi gắn clip vào vùng.
- **Lưu / Đổi tên / Xoá / Mới cấu hình** (phần «preset» của kế hoạch) đã có từ GĐ17.6 ở thanh trên cùng của cửa sổ — mỗi cấu hình có tên là một preset.
- Kiểm thử: `node scripts/mapled-presets-test.js` (logic: khít kín, không chồng, đúng luật 16 px/12 vùng, lỗi, qua `main/outputs`), `scripts/mapled-ui-test.js` (mục 17b: bấm hai lần, lỗi, lưu).

### Công cụ xem trong Map LED: zoom, thước, lưới (U7.3.a)
Thanh công cụ nhỏ nằm ở **góc phải thanh trạng thái** dưới cùng của cửa sổ Map LED (FULL/SMIX; KARAOKE không có cửa sổ này):
- **Zoom:** nút **−** / **+** đi qua các mức **10 · 25 · 50 · 75 · 100 · 150 · 200 · 300 · 400 · 800 %**; **Vừa khung** (mặc định, canvas tự co vừa cửa sổ như trước); **1:1** = đúng 1 điểm ảnh canvas = 1 điểm ảnh màn hình (100%). Phím: **Ctrl + 0** vừa khung · **Ctrl + 1** 1:1 · **Ctrl + =** phóng to · **Ctrl + −** thu nhỏ · hoặc giữ **Ctrl** và cuộn chuột. Phóng to quá khung thì khung xem **cuộn được**; đổi mức zoom giữ nguyên điểm đang ở giữa khung. Canvas rất lớn (ví dụ 8K) có trần zoom thấp hơn 800% (khung xem không quá 32 000 điểm ảnh). Góc trái trên canvas ghi cỡ và «thu nhỏ / đúng cỡ / phóng to N%».
- **Thước:** nút **Thước** bật/tắt thước điểm ảnh phía trên và bên trái canvas; vạch thưa/dày theo zoom (1:1 → mỗi 100 điểm ảnh).
- **Lưới:** ô chọn **Lưới: tắt / 8 / 16 / 32 px**. Bật lưới thì kéo và đổi cỡ vùng **hít vào lưới** (góc trái-trên khi dời; chỉ các mép đang kéo khi đổi cỡ), rồi mới hít mép canvas/mép vùng khác như cũ; giữ **Alt** để tắt mọi kiểu hít. Lưới quá dày so với zoom (ô nhỏ hơn 4 điểm ảnh màn hình) thì không vẽ, nhưng vẫn hít — phóng to để thấy.
- Zoom, thước, lưới là **chỉ để xem/soạn**: không đổi dữ liệu vùng, **không lưu** vào cấu hình hay dự án, mở lại cửa sổ về mặc định (Vừa khung, không thước, không lưới).
- Kiểm thử: `node scripts/mapled-edit-test.js` (logic zoom/thước/lưới), `scripts/mapled-ui-test.js` (mục 17c).

### Chọn nhiều, căn chỉnh, khoá vùng, Hoàn tác (U7.3.b)
Cũng trong cửa sổ Map LED (FULL/SMIX; KARAOKE không đổi):
- **Chọn nhiều:** **Shift + bấm** một vùng (trên canvas hoặc trong danh sách) để thêm/bớt khỏi vùng đang chọn · **Shift + kéo** trên chỗ trống của canvas vẽ một khung, thả ra thì chọn mọi vùng chạm khung (chỉ chạm mép thì không tính) · **Ctrl + A** chọn hết · **Esc** về chọn một vùng. Khi chọn nhiều, tiêu đề cột phải thành «ĐANG CHỌN N VÙNG» và các ô số X/Y/Rộng/Cao mờ đi (chỉ gõ số cho một vùng).
- **Dời cả nhóm:** kéo một vùng trong nhóm hoặc bấm **mũi tên** (Shift = 10) thì cả nhóm đi cùng một độ dời, giữ nguyên vị trí tương đối; khung bao của nhóm hít lưới/mép như một vùng và không ra ngoài canvas (giữ **Alt** để tắt hít). Alt + mũi tên (đổi cỡ) chỉ dùng cho một vùng.
- **CĂN CHỈNH** (cột phải, cần chọn từ 2 vùng): **Căn trái · Giữa ngang · Căn phải · Căn trên · Giữa dọc · Căn dưới** — căn theo **khung bao** của các vùng đang chọn (vùng nằm trái nhất/cao nhất… đứng yên). **Chia đều ngang / Chia đều dọc** (từ 3 vùng): vùng đầu và vùng cuối đứng yên, khoảng hở giữa các vùng bằng nhau (lệch tối đa 1 điểm ảnh do làm tròn; các vùng chồng nhau thì khoảng hở âm). Căn/chia đều không đổi cỡ vùng; việc đã đúng vị trí sẵn thì báo «không có gì đổi».
- **Khoá vùng:** chọn vùng rồi bấm **🔒 Khoá vùng** hoặc phím **L** (bấm lại để mở). Vùng khoá có viền đứt và dấu 🔒: **không dời, đổi cỡ, xoá, phủ kín, căn/chia đều** được, đổi cỡ canvas làm đổi vùng khoá hoặc **Chia nhanh** khi còn vùng khoá đều bị chặn kèm lời nhắc; **tên vẫn sửa được**. Khoá chỉ là **chốt chống lỡ tay lúc soạn**: **không lưu** vào cấu hình/dự án, đóng mở lại cửa sổ hoặc đổi cấu hình là mở khoá hết (khoá cả cửa sổ lúc đang diễn là việc của «Khóa show», U7.8).
- **Hoàn tác / Làm lại:** nút **↶ Hoàn tác / ↷ Làm lại** trên thanh đầu hoặc **Ctrl + Z** / **Ctrl + Y** (Ctrl + Shift + Z). Nhớ tối đa **100** bước của **vùng và cỡ canvas**: kéo/đổi cỡ (một lần kéo = một bước, Esc huỷ thì không ghi), gõ số, thêm/xoá vùng, Phủ kín, Chia nhanh, căn/chia đều, đổi cỡ canvas; giữ phím mũi tên là một bước. **Không** nằm trong lịch sử: tên cấu hình, zoom/thước/lưới, khoá, Lưu/Xoá/Dùng. Đổi sang cấu hình khác hoặc Mới thì lịch sử bắt đầu lại; hoàn tác về đúng như lúc mở thì nút Lưu mờ lại (không còn «thay đổi chưa lưu»). Trong ô nhập chữ, Ctrl + Z vẫn là hoàn tác chữ của chính ô đó.
- Kiểm thử: `node scripts/mapled-edit-test.js` (logic: khung bao, 6 kiểu căn, chia đều, dời nhóm, chọn khung, lịch sử, ảnh chụp hỏng, mọi kết quả hợp lệ theo `main/outputs`), `scripts/mapled-ui-test.js` (mục 17d). **Chưa thử trên Windows thật** (cần Electron): Shift + kéo khung, Ctrl + Z trong cửa sổ Electron thật.



## Vùng có hình (U7.4)

Mỗi vùng trong Map LED có thêm **Hình vùng**: Chữ nhật (mặc định) · Bo góc · Elip · Lục giác · Bát giác · Tam giác · Thoi · Sao 5 cánh · Trái tim · Hoa sen.
- Hình luôn nằm gọn trong khung chữ nhật của vùng (X/Y/Rộng/Cao không đổi); nội dung chiếu vào vùng chỉ hiện bên trong hình, phần ngoài hình để đen. Preview, Program và lớp SMIX gán vùng đều theo hình.
- Chọn nhiều vùng (Shift + bấm) rồi chọn hình = đặt cùng lúc; vùng đang khoá không bị đổi. Có Hoàn tác/Làm lại; đổi hình tính là «chưa lưu».
- Dữ liệu: `zone.shape` chỉ được ghi khi khác chữ nhật, nên cấu hình và file dự án cũ mở y như trước; hình lạ tự về chữ nhật.
- Khi chuyển cảnh Wipe, hình tạm bị thay bằng khung Wipe, xong thì trả lại.
- Mã: `renderer/zoneshape.js` (dùng chung). Test: `outputs-shape-test`, `mapled-shape-ui-test`, `zone-shape-render-ui-test`.


## Cabin LED & raster (U7.5)

Khối **CABIN LED** nằm ở cột phải cửa sổ Map LED, ngay trên «VÙNG ĐANG CHỌN» (FULL/SMIX; KARAOKE không có cửa sổ này nên không đổi, R15). Dùng để tính cỡ canvas từ số cabin thật và để vùng hít đúng ranh giới cabin.
- **Loại cabin:** *P3 · 128×128 điểm · 384×384 mm* (mặc định) · *P3.91 · 128×128 · 500×500 mm* · *P2.6 · 192×192 · 500×500 mm* · **Tuỳ chỉnh**. Sửa tay bất kỳ ô nào (cabin ngang/dọc 16–1024 điểm, rộng/cao 10–2000 mm) thì ô chọn tự về «Tuỳ chỉnh»; số lạ tự ép về khoảng cho phép.
- **Số cột × số hàng** (1–4096): app tính ngay **raster** = cột × điểm ngang, hàng × điểm dọc, số cabin, diện tích và kích thước thật. Ví dụ P3.91, 12 cột × 10 hàng → «Raster 1536 × 1280 điểm ảnh · 120 cabin · 30 m² · 6 × 5 m».
- **Nhập theo mét:** gõ **Màn rộng (m) / Màn cao (m)** rồi bấm **Tính cột × hàng từ mét** (hoặc Enter): app làm tròn **gần nhất** theo cabin, tối thiểu 1 cabin (ví dụ P3, 4 m × 3 m → 10 × 8 cabin = 3,84 × 3,072 m). Số không dương thì báo đỏ, không đổi gì.
- **Đặt làm cỡ canvas:** đặt canvas = raster (đi qua đúng đường đổi cỡ canvas cũ nên có **Hoàn tác** và chặn khi làm đổi vùng đang khoá). Raster vượt giới hạn canvas (rộng 16384, cao 8192, diện tích tối đa 8K) thì dòng thông tin **đỏ** và nút này bị khoá.
- **Áp dụng cabin:** vẽ **lưới cabin** (màu vàng, gốc ở góc trên-trái canvas) và khi kéo hoặc đổi cỡ vùng thì **hít vào ranh giới cabin** (dời: góc trái-trên; đổi cỡ: chỉ mép đang kéo; mép phải/dưới của canvas luôn hợp lệ dù canvas không chia hết cho cabin). Giữ **Alt** để tắt hít. Đang áp dụng cabin thì **lưới thường 8/16/32 px không hít** (cabin thay lưới). Lưới quá dày so với zoom thì không vẽ nhưng vẫn hít. Phím mũi tên và ô số X/Y/Rộng/Cao vẫn chính xác 1 điểm ảnh.
- **Lưu ở đâu:** loại cabin + số cột × hàng **nhớ theo máy** (không vào cấu hình Map LED, không vào file dự án, **«Về mặc định» không đụng**); «Áp dụng cabin» chỉ là công cụ soạn nên mở lại cửa sổ là tắt. Đổi cabin không làm cấu hình thành «chưa lưu».
- Mã: `renderer/cabin.js` (tính thuần, dùng chung). Test: `node scripts/cabin-calc-test.js` (số học, giới hạn 8K, ép giá trị lạ, hít vùng, quét ngẫu nhiên 4000 ca), `node scripts/mapled-cabin-ui-test.js` (Chromium thật).
- Chưa kiểm chứng trên Windows thật (cần Electron). Số mm của ba cabin có sẵn là giá trị phổ biến để tính nhanh — cabin thật của bạn khác thì chọn «Tuỳ chỉnh» và nhập đúng thông số nhà sản xuất.

## Hiệu chuẩn nhiều lớp + Soi vùng (U7.6)

Khối **HIỆU CHUẨN** nằm ở cột phải cửa sổ Map LED, ngay dưới «CABIN LED» (FULL/SMIX; KARAOKE không có cửa sổ này nên không đổi, R15). Dùng để chồng nhiều lớp kiểm tra lên màn LED cùng lúc, thay vì chỉ chọn từng mẫu một như menu «Test pattern».
- **9 lớp, bật/tắt riêng, chồng lên nhau** (thứ tự vẽ cố định, lớp sau nằm trên lớp trước): **Lưới cabin** (đường 1 điểm ảnh theo cỡ cabinet đang nhập ở menu LED ▾ → Test pattern, mặc định 128×128) · **Đường chéo** · **Trục giữa** · **Vòng tròn 1:1** (đường kính = cạnh ngắn của canvas; hiện thành elip là màn đang bị kéo giãn) · **Ô RGBW** (4 ô đỏ–lục–lam–trắng liền nhau, gần mép trên) · **Số cabin** · **Viền ngoài** (đỏ, 2 điểm ảnh) · **Góc L** (4 góc, xanh lá) · **Cạnh 1 px** (điểm ảnh ngoài cùng, trắng).
- Có ít nhất một lớp thì nền **đen** và mẫu đang chọn ở menu Test pattern bị **bỏ qua**; tắt hết lớp thì mọi thứ về như cũ (9 mẫu cũ không đổi).
- **Kiểu đánh số cabin** (chỉ dùng được khi bật «Số cabin»): *1, 2, 3…* (trái sang phải, trên xuống dưới) · *Hàng-Cột* (vd «2-5») · *Cột chữ + hàng* (vd «E2», sau Z là AA, AB…). Cabin nhỏ hơn 24 điểm ảnh thì không ghi số (như mẫu «Lưới cabinet» cũ).
- **Soi vùng:** chỉ **vùng đang chọn** sáng, phần còn lại của màn LED **đen** (đúng hình vùng: elip, sao…; chọn nhiều vùng thì sáng cả khung bao). Vùng soi chạy theo khi bạn sửa số, kéo hoặc đổi cỡ vùng. Soi vùng dùng được **không cần lớp nào**: lúc đó mẫu đang chọn ở menu Test pattern chỉ hiện trong vùng. Toạ độ lấy theo canvas **đang soạn** — nếu canvas đang chiếu khác (hoặc là «Tự động»), dòng thông tin báo **đỏ**; Lưu rồi «Dùng cấu hình này» để vùng soi khớp.
- **Chiếu lên màn LED:** bấm để đưa các lớp lên màn LED, bấm lần nữa để dừng (màn LED về hình đang phát). **Đang ở chế độ ĐANG DIỄN thì không chiếu được** (báo đỏ) để không chen mẫu test giữa show; dừng thì chỉ về LIVE khi màn đang là mẫu test (không đổi Blackout/Màn chờ). Đóng cửa sổ Map LED cũng dừng chiếu. Đổi lớp lúc đang chiếu thì màn LED đổi theo ngay.
- **Tắt hết lớp:** tắt cả lớp lẫn Soi vùng.
- **Lưu ở đâu:** lớp/Soi vùng **chỉ nhớ trong phiên** (như mẫu test gần nhất), **không** vào cấu hình Map LED, file dự án hay «Về mặc định» (R2). Mở lại cửa sổ Map LED khi lớp vẫn đang bật thì các nút được khôi phục.
- Mã: lõi thuần ở `renderer/testpat.js` (`normCalib`, `drawCalib`, `numLabel`, `colName`), chuẩn hoá ở `main/outputs.js` (`testPayload` thêm khoá `calib` chỉ khi có), lệnh `getLedCalib` / `setLedCalib` / `ledCalibShow` ở `main/main.js`. Test: `node scripts/testpat-layers-test.js` (chuẩn hoá, nhãn, từng lớp bằng canvas giả, Soi vùng, payload, R2/R11), `node scripts/testpat-layers-ui-test.js` (Chromium thật: điểm ảnh từng lớp, elip/sao, calib hỏng, gỡ sạch), `node scripts/mapled-calib-ui-test.js` (khối trong Map LED).
- Chưa kiểm chứng trên Windows thật (cần Electron + màn LED): xem lớp trên màn thật, Soi vùng với hình lạ, đóng cửa sổ Map LED lúc đang chiếu.

## Xuất / nhập sơ đồ Map LED (U7.7)

Khối **XUẤT / NHẬP SƠ ĐỒ** nằm ở cột phải cửa sổ Map LED, dưới «HIỆU CHUẨN» (FULL/SMIX; KARAOKE không có cửa sổ này nên không đổi, R15). Dùng để sao lưu, gửi sơ đồ cho người lắp màn, hoặc mang cấu hình sang máy khác.
- **Xuất PNG:** ảnh **đúng bằng W × H canvas** (từng điểm ảnh; ví dụ canvas 1920 × 1080 thì ảnh 1920 × 1080). Mỗi vùng vẽ **đúng hình** (elip, sao…), có số thứ tự + tên + cỡ; góc trên trái có **bảng vùng** gồm cột **# · Tên · X · Y · Rộng · Cao** và tiêu đề «tên cấu hình — W × H điểm ảnh». Chữ tự co theo cạnh ngắn của canvas (tối thiểu 9 điểm ảnh); canvas quá nhỏ không đủ chỗ thì **bỏ bảng** nhưng vẫn vẽ vùng. Tên vùng dài hơn 18 ký tự bị cắt trong bảng.
- **Xuất JSON:** file `*.ledmap.json` gồm `format:"sled-ledmap"`, `v:1`, tên, thời điểm xuất, `canvas {w,h}` và danh sách vùng (`id, name, x, y, w, h`, thêm `shape` nếu không phải chữ nhật).
- Cả hai nút xuất **đúng bản đang soạn**, kể cả chưa lưu; không đổi cấu hình, không đổi gì trên màn LED. Hộp «Lưu» mở ở thư mục Ảnh (PNG) hoặc Tài liệu (JSON); tên file chỉ gồm chữ, số, dấu cách và `. _ -` (bỏ dấu tiếng Việt). PNG chỉ được ghi khi đúng chữ ký PNG **và đúng cỡ canvas**; file ghi nguyên tử (lỗi giữa chừng không để lại file dở).
- **Nhập JSON…:** chọn file `*.ledmap.json` → thành **bản nháp mới** trong cửa sổ Map LED (**chưa lưu**, bấm **Lưu** để giữ). Luôn cấp **id mới** (không bao giờ đè cấu hình đang có); tên trùng tự thêm « (2)», « (3)». Nếu bản đang soạn còn thay đổi chưa lưu thì hỏi «Bỏ thay đổi / Ở lại» trước khi mở hộp chọn file.
- **Kiểm tra khi nhập** dùng **đúng hàm kiểm tra của Mở dự án** (`outputs.normMap`): vùng nhỏ hơn **16** điểm ảnh, vùng nằm ngoài canvas, vùng trùng id, id có ký tự lạ hoặc dữ liệu rác **bị bỏ** và thanh trạng thái báo «bỏ n vùng»; quá **12** vùng thì cắt phần thừa; cỡ canvas ngoài giới hạn (**16384 × 8192**, diện tích ≤ 8K) bị ép về giới hạn và có báo; hình lạ thành chữ nhật; không còn vùng nào dùng được thì tự có 1 vùng phủ kín canvas. Đã đủ **10** cấu hình thì vẫn nhập được nhưng phải xoá bớt một cấu hình mới Lưu được (có báo).
- **Bị từ chối (có báo rõ):** file lớn hơn **1 MB**; không phải JSON; không phải sơ đồ Map LED; **file dự án** `.ytp.json` (dùng nút «Mở» dự án); file sơ đồ của phiên bản lạ. Nhập chỉ nạp dữ liệu, không chạy hay tải gì trong file.
- **Không** nằm trong file dự án hay «Về mặc định»: xuất/nhập không đụng `project.js`, `projectpack.js`, `settingsreset.js`. Muốn giữ sơ đồ trong dự án thì cứ Lưu cấu hình như bình thường (đã nằm trong `ledMaps` của dự án).
- Mã: `main/mapexport.js` (logic thuần: `build`, `parse`, `fileName`, `pngPlan`, `pngSize`, `checkPng`), `renderer/mapexport.js` (`draw` — vẽ PNG), 3 lệnh `ledMapExportJson` / `ledMapExportPng` / `ledMapImportJson` ở `main/main.js` (chỉ cửa sổ máy tính gọi được; điện thoại không có đường vào, R3). Test: `scripts/mapled-export-test.js`.

## Nội dung chiếu «Trải dài / Theo vùng», Khóa show, Blackout (U7.8)

Ba thứ mới ở cửa sổ **Map LED** (FULL/SMIX; KARAOKE không có cửa sổ này nên không đổi, R15).

### Nội dung chiếu: Theo vùng ⇄ Trải dài
Khối **NỘI DUNG CHIẾU** ở cột phải, ngay trên «XUẤT / NHẬP SƠ ĐỒ». Mỗi cấu hình có **một** chế độ:
- **Theo vùng** (mặc định, đúng như trước U7.8): mỗi clip có thể chọn một vùng riêng; clip không chọn vùng thì chiếu toàn khung.
- **Trải dài:** **một** hình (Program) chạy qua **cả canvas**, chỉ phần nằm trong các vùng hiện ra (đúng hình từng vùng — elip, sao… như U7.4); **khe hở giữa các vùng để đen**. Vùng chọn riêng (`zoneId`) của clip bị **bỏ qua** trong lúc cấu hình này đang dùng — đổi lại «Theo vùng» là clip chiếu vào vùng của nó như cũ, không mất gì.
- Đổi chế độ chỉ là **bản nháp** (hiện dấu `*`, bấm **Lưu** hoặc **Lưu và dùng bộ này**). Không nằm trong Hoàn tác (giống tên cấu hình). Màn LED chỉ đổi khi cấu hình đang **dùng**.
- Lưu trong cấu hình: khoá `content:"span"` chỉ được ghi khi là Trải dài (R2) — cấu hình, dự án `*.ytp.json` và file `*.ledmap.json` cũ mở như cũ; giá trị lạ → Theo vùng (R4). **Xuất/Nhập JSON** mang theo `content`. «Về mặc định» và Đóng gói dự án không cần đổi (nằm trong `ledMaps`).
- Cách làm (R9, ghi rõ): Trải dài là **mặt nạ** (`mask-image` SVG theo canvas) đặt lên lớp clip của bộ vẽ chung `renderer/mixer.js` — Preview, Program và các lớp SMIX đều dùng chung mã. **Không** dùng đường cắt lát «Chia video» của cánh gà (U5): hai cách ghép khác nhau (cắt lát đặt mỗi lát vào một lớp; mặt nạ giữ nguyên một hình). Hạn chế đã biết: lớp SMIX có **Mapping riêng** (U6) thì mặt nạ đi theo khung của lớp đó.

### Khóa show (cùng công tắc ĐANG DIỄN)
Nút **🔒 Khóa show** trên thanh trên chính là công tắc **ĐANG DIỄN** của cửa sổ chính (UX.6) — **không có cơ chế thứ hai**: bật ở đâu cũng đồng bộ ở kia (và bật chống ngủ màn hình như UX.6).
- **Khoá:** bấm 1 lần. Hiện thanh đỏ «KHÓA SHOW». KARAOKE không có ĐANG DIỄN nên không khoá được (có báo).
- **Khi đang khoá:** Map LED **không** Lưu / Lưu bản mới / Xoá / Dùng-hoặc-bỏ cấu hình / Mới / Hoàn tác / đổi cỡ canvas, cabin, chia nhanh, căn chỉnh, thêm-xoá-dời vùng, đổi chế độ nội dung; phím sửa (Hoàn tác, Chọn hết, Xoá, L, mũi tên, Ctrl+S) bị bỏ. **Hộp Mapping** của lớp cũng không ghi được (báo «Đang KHÓA SHOW»). Việc này kiểm **ở main** (`main/maplock.js` + kênh `ctl`), không chỉ khoá nút — nên cũng chặn lệnh gửi trực tiếp từ cửa sổ Map LED/Mapping.
- **Vẫn dùng được:** xem, phóng to/thu nhỏ/vừa khung/1:1, thước, lưới, chọn cấu hình để **xem**, **Xuất PNG/JSON**, **Nhập JSON** (chỉ ra bản nháp, không đè gì), **Blackout**, và mẫu hiệu chuẩn theo luật cũ của U7.6 (ĐANG DIỄN thì không chiếu mẫu).
- **Mở khoá:** **giữ** nút 2 giây (chuột hoặc phím Enter/Space; thanh tiến độ chạy trên nút, thả sớm = huỷ). **Không hỏi mật khẩu** — chỉ khoá giao diện (đúng plan).
- Cửa sổ chính vẫn theo luật UX.6 (rời ĐANG DIỄN phải giữ nút 1,5 giây); lệnh từ cửa sổ chính **không** bị `maplock` chặn (đã có «giữ nút»).

### Blackout và «Lưu và dùng bộ này» trên thanh trên
- **⬛ Blackout:** tắt hình trên màn LED ngay (nhạc vẫn phát), dùng đúng lệnh `setScreen('BLACK')` của nút BLACKOUT chính; bấm lần nữa («▶ Hết Blackout») về hình đang phát (`LIVE`). **Không hỏi lại, không bị Khóa show chặn** (R13). Nếu trước đó Màn chờ đang bật, bấm lại sẽ về hình đang phát chứ không quay về Màn chờ (R9, chọn đơn giản).
- **Lưu và dùng bộ này:** nút «Dùng cấu hình này» đã đổi nhãn thành «Lưu và dùng bộ này» khi cấu hình còn thay đổi chưa lưu; một cú bấm = Lưu rồi dùng cho màn LED (logic cũ, nay hiện rõ trên thanh trên).

### Mã và kiểm thử
`main/maplock.js` (thuần: `verdict`, `MAP_EDITS`, `HOLD_MS`), `main/outputs.js` (`CONTENT_MODES`, `normContent`, `normMap`, `effective`), `main/mapexport.js`, `renderer/zoneshape.js` (`spanMaskSvg`, `spanMaskCss`), `renderer/mixer.js` (`place`, `setZones`), `renderer/mapled-core.js` (`withContent`), `renderer/mapled.html/.js`, `renderer/layermap.js`, `main/main.js` (kênh `ctl`). Test: `scripts/mapled-content-mode-test.js`, `scripts/show-lock-test.js` (đã thử phá cố ý 7 chỗ, đều đỏ). **Chưa chạy / chưa kiểm chứng:** test giao diện Chromium (`show-lock-ui-test.js` theo plan) **chưa viết** vì môi trường làm việc không có Playwright/Electron — không thêm file test chưa chạy được; cần thử trên Windows thật: mặt nạ Trải dài trên màn LED thật, giữ nút 2 giây, Blackout khi đang khoá.

## Output của Map LED: cách chiếu 1:1 / Lấp đầy và «Kiểm tra trước khi chiếu» (U7.9)

Trong cửa sổ **Map LED** (FULL/SMIX; KARAOKE không đổi) có hai khối mới nằm trên «NỘI DUNG CHIẾU»:

- **OUTPUT** — một dòng tóm tắt: cỡ canvas (và tên cấu hình đang dùng), cỡ **màn LED** theo điểm ảnh vật lý, **Windows Scale**, lệch X/Y. Hai nút chọn cách chiếu canvas lên màn LED:
  - **Đúng điểm ảnh 1:1** (mặc định, như mọi bản trước): 1 điểm ảnh canvas = 1 điểm LED, sát góc trên-trái (hoặc theo Lệch X/Y).
  - **Lấp đầy (co giãn X/Y)**: canvas được co giãn độc lập chiều ngang/dọc cho đầy cả màn LED. **Không giữ tỉ lệ**: canvas khác tỉ lệ màn thì hình méo; Lệch X/Y không còn tác dụng. Đổi cỡ cửa sổ Output thì tự tính lại.
  - Hai nút chỉ dùng được khi canvas có **cỡ cụ thể** (không phải «Tự động»). Cài đặt lưu chung với cỡ canvas (`ledCanvas.fit`, chỉ có khi là «Lấp đầy»), nên **«Về mặc định» (nhóm Màn LED) đưa về 1:1**; file/cài đặt cũ không có `fit` = 1:1. Đổi cỡ canvas hay bấm «Lấy theo màn hình Output» **không làm mất** cách chiếu đã chọn.
- **KIỂM TRA TRƯỚC KHI CHIẾU** — danh sách tự cập nhật khi bạn sửa bản nháp (không cần bấm Lưu). Mức **LỖI** (hình sai chắc chắn) xếp trước mức **Lưu ý**:
  - LỖI: canvas (kể cả lệch) **lớn hơn màn LED** nên bị cắt (chỉ khi chiếu 1:1) · vùng **nằm ngoài canvas** · vùng có số liệu hỏng.
  - Lưu ý: vùng **chồng nhau** · vùng có cạnh **< 16 điểm ảnh** · **Windows Scale ≠ 100%** (chỉ khi chiếu 1:1) · **Lấp đầy làm méo** (tỉ lệ canvas khác tỉ lệ màn) · **chưa thấy màn LED thứ hai**.
  - Chỉ **báo, không chặn** việc chiếu. Canvas «Tự động» thì chưa có gì để so.
- **Khóa show / ĐANG DIỄN:** đổi cách chiếu bị khoá như mọi sửa Map LED (chặn cả ở main); xem danh sách kiểm tra thì vẫn được.
- Không có đường điều khiển từ điện thoại cho hai lệnh này (R3).
- Logic ở `main/outputs.js` (`preflight`, `withFit`, `stageCss`) và `renderer/stage.js`; test `scripts/outputs-preflight-test.js`.

## Cài đặt nguồn của clip — nền dữ liệu và khung kết xuất (U8.1)

Bước này làm **phần nền** cho hộp ⚙ «Cài đặt nguồn» (giao diện hộp làm ở U8.2–U8.5). **Chưa có nút/hộp nào mới**, KARAOKE không đổi. Mỗi clip trong lưới 12 ô × 8 tab có thể mang thêm các khoá **tuỳ chọn** (thiếu = như cũ, dự án/cấu hình cũ mở bình thường; chỉ ghi vào dữ liệu khi **khác mặc định**):

| Khoá | Giá trị (mặc định) | Ý nghĩa |
|---|---|---|
| `fit` | `cover` (mặc định) · `contain` · `stretch` | Lấp đầy cắt mép thừa · vừa khung có viền đen · kéo giãn |
| `vol` | 0–100 (100) | Âm lượng riêng của ô, nhân với âm lượng chung (SMIX/Master) |
| `tag` | 0–7 (0) | Nhóm màu (7 màu), 0 = không nhóm |
| `onClick` | `preview` (mặc định) · `live` · `cut` | Bấm vào ô thì: đưa lên Preview / Quick Play lên LED / Cut |
| `color` | `{br, ct, sat}` 0–200 (100) · `hue` −180…180 (0) | Độ sáng, tương phản, bão hoà, sắc độ |
| `xf` | `zoom` 25–400 % (100) · `dx`, `dy` −100…100 % (0) · `rot` −180…180° (0) · `cl`, `cr`, `ct`, `cb` 0–95 % (0) | Phóng to, dời, xoay, cắt mép trái/phải/trên/dưới (trái + phải ≤ 95, trên + dưới ≤ 95) |
| `key` | `{on, type:'color', color:'#rrggbb', thresh 0,18, soft 0,12, spill 0,5}` | Tách phông (vẽ ở U8.5; U8.1 chỉ lưu) |

- **Giá trị lạ không gây lỗi (R4):** ngoài khoảng thì ép vào khoảng, không phải số/sai kiểu thì về mặc định. Sửa clip (`clipUpdate`) **gộp từng khoá** vào nhóm đang có (đổi riêng độ sáng không làm mất sắc độ); gửi `null` cho `color`/`xf`/`key` = đặt lại nhóm đó về mặc định.
- **Khung kết xuất chung** `renderer/clipfx-render.js` (`window.sledClipFx.apply`): bộ vẽ `createMixer` gọi hàm này cho **mọi** clip (video, hình, Template, nền LED FX), nên **Preview, Program (cửa sổ Output) và từng lớp SMIX dùng cùng một đường**. Hiệu ứng đặt lên chính phần tử media (`object-fit`, `filter`, `transform`, `clip-path`), không đụng khung vùng LED/hình vùng/Wipe/Trải dài. Âm lượng riêng nhân vào âm lượng của bộ vẽ. Lớp tải sẵn có cài đặt cũ thì bị dựng lại.
- **An toàn:** main sinh chuỗi CSS từ **số** (`main/clipfx.js`), cửa sổ vẽ chỉ nhận dãy hàm trong danh sách trắng (`brightness · contrast · saturate · hue-rotate · translate · rotate · scale · inset`), nên dữ liệu lạ không thể chèn `url(...)` hay CSS khác.
- Hiện **chưa có giao diện chỉnh** — dữ liệu chỉ đi vào qua `clipSet`/`clipUpdate` (cửa sổ chủ); không có đường từ điện thoại (R3). Từ U8.2 có hộp ⚙ (tab Chung, xem mục dưới); U8.3–U8.5 thêm Màu sắc / Vị trí & cắt / Tách phông; U8.6 nối thêm với dự án và nghiệm thu.
- **«Về mặc định» (settingsreset):** các khoá này nằm trong lưới clip (store `clips`), không phải cấu hình, nên **không bị «Về mặc định» đụng tới** (giống tên/lặp/tiếng của clip).
- Logic ở `main/clipfx.js`; kiểm thử `scripts/clipfx-test.js` (logic, trong `npm run check`) và `scripts/clipfx-ui-test.js` (Chromium thật, trong `check:ui`).

## Hộp «⚙ Cài đặt nguồn» — tab Chung (U8.2)

**Tầng 2** (dùng trước giờ diễn, R13). Chỉ có ở **FULL / SMIX** (lưới clip nằm trong ngăn Bàn LED); **KARAOKE không đổi**.

**Cách mở:** trên mỗi ô có clip của lưới clip có thêm nút **⚙** (giữa nút GO và nút ⋯). Ô trống không có nút. Hộp ghi nhãn loại clip: **Video · Ảnh · Nền động · Template**. **Sửa tới đâu tự lưu tới đó** (không có nút «Lưu»); đóng bằng **Xong** hoặc **Esc**, sau khi đóng con trỏ quay về nút ⚙. Trong lúc hộp mở, phím tắt Alt+số bị chặn (không GO nhầm).

| Mục | Làm gì | Có ở loại |
|---|---|---|
| **Tên** | Gõ rồi Enter hoặc bấm ra ngoài là lưu. Để trống thì giữ tên cũ | mọi loại |
| **Nhóm màu** | 7 màu (đỏ, cam, vàng, xanh lá, xanh dương, tím, hồng) hoặc «không nhóm». Ô có nhóm hiện **chấm màu** ở góc phải trên | mọi loại |
| **Bấm chuột / phím tắt vào ô thì** | **Đưa lên Preview** (mặc định) · **Lên LED (Quick Play)** · **Cut** | mọi loại |
| **Khung hình** | Lấp đầy, cắt mép thừa (mặc định) · Vừa khung, chừa viền đen · Kéo giãn cho vừa | Video, Ảnh |
| **Âm lượng riêng của ô** | 0–100 %, nhân với âm lượng chung; chỉ có tác dụng khi bật «Phát tiếng ra LED» | Video |
| **Lặp lại** · **Phát tiếng ra LED** | Hai công tắc đã có ở menu ⋯, nay cũng chỉnh được ở đây | Video |

- **Bấm vào ô (mặt ô):** mặc định vẫn là **soi trước** như cũ. Chọn «Lên LED» thì bấm mặt ô là **Quick Play** (kiểu chuyển cảnh và thời gian lấy từ Cài đặt Quick Play của Bàn LED, giống Tự chạy); chọn «Cut» thì Cut ngay. Tooltip của ô nói rõ khi ô không còn là «soi trước».
- **Phím tắt Alt+số (1–9, 0, Q, W):** mặc định vẫn là **GO** như trước U8.2 (R2 — dự án cũ chạy y hệt). Chỉ khi ô chọn **«Lên LED»** (Quick Play) hoặc **«Cut»** thì phím tắt đổi theo. «Đưa lên Preview» (mặc định) **không** làm phím tắt thành soi trước.
- **Thấy ở Preview:** đổi khung hình / âm lượng / lặp / tiếng của clip **đang ở Preview** thì Preview được nạp lại ngay để thấy kết quả. Từ U8.6: clip **đang lên sóng** (Program / lớp SMIX) đổi **ngay tại chỗ** những gì không cần tải lại (khung hình, âm lượng riêng); lặp / tiếng áp ở lần đưa lên sóng kế (xem mục U8.6).
- **Thanh trượt âm lượng:** kéo nhiều bước chỉ gửi **giá trị cuối** sau 250 ms ngừng kéo; đóng hộp khi đang kéo vẫn lưu nốt.
- **Mẫu Template / Nền động** không có Khung hình, Âm lượng, Lặp, Tiếng (không có nghĩa với loại này) — chỉ còn Tên, Nhóm màu, Bấm vào ô thì. Nền động vẫn chỉnh màu/tốc độ/theo nhịp ở menu ⋯ → ⚙ Tuỳ chọn như cũ.
- **Dữ liệu (R2):** mọi mục lưu qua `clipUpdate` vào các khoá U8.1 (`fit`, `vol`, `tag`, `onClick`, `loop`, `audio`, `name`); chọn lại giá trị mặc định thì khoá **bị gỡ** khỏi dữ liệu nên clip y như cũ. Không có đường điều khiển từ điện thoại (R3). Không bị «Về mặc định» đụng tới (nằm trong lưới clip).
- **Mã:** logic thuần `renderer/clipsrc-core.js` (nhãn loại, ô nào hiện theo loại, kiểu gửi khi bấm/phím) · hộp `renderer/clipsrc.js` (có sẵn chỗ cắm tab ở `PANELS` cho U8.3–U8.5) · nối ở `renderer/dashboard.js` · `main/main.js` `clipTake(..., 'live')` = Quick Play. Test: `scripts/clipsrc-core-test.js` (`npm run check`), `scripts/clipsrc-ui-test.js` (Chromium thật, `check:ui`).

## Hộp «⚙ Cài đặt nguồn» — tab Màu sắc (U8.3)

**Tầng 2.** Cùng hộp ⚙ của U8.2, thêm tab thứ hai **«Màu sắc»** (mở hộp luôn ở tab Chung). Chỉ ở **FULL / SMIX**; **KARAOKE không đổi**.

| Thanh | Khoảng | Mặc định | Ghi chú |
|---|---|---|---|
| **Độ sáng** | 0–200 % | 100 % | 0 = đen hẳn |
| **Tương phản** | 0–200 % | 100 % | |
| **Bão hoà màu** | 0–200 % | 100 % | 0 = trắng đen |
| **Sắc độ** | −180°…+180° | 0° | xoay vòng màu |

- Mỗi thanh có nút **↺** (đặt lại riêng mục đó; tắt khi đang mặc định) và có nút **Đặt lại màu** (gỡ cả nhóm).
- **Có ở mọi loại clip** (Video, Ảnh, Nền động, Template): hiệu ứng là CSS `filter`, áp lên chính phần tử hình.
- **Thấy ở Preview:** kéo xong 250 ms thì lưu và clip **đang ở Preview** được nạp lại để thấy ngay (video chạy lại từ đầu). Clip **đang lên LED** (Program / lớp SMIX) cũng đổi **ngay tại chỗ**, không chạy lại từ đầu (U8.6). Clip khác Preview không bị đụng.
- Kéo nhiều bước chỉ gửi **giá trị cuối**; đổi tab hoặc đóng hộp (Esc/Xong) khi đang kéo vẫn lưu nốt. Đổi riêng một mục **không làm mất** mục khác.
- **Dữ liệu (R2):** khoá `color:{br,ct,sat,hue}` của U8.1; về hết mặc định thì khoá bị **gỡ khỏi dữ liệu**, clip cũ lưu lại y như trước. Không đụng `settingsreset`/`projectpack` (đã xử lý ở U8.1).
- **Mã:** `renderer/clipsrc-core.js` (`COLOR_FIELDS`, `colorVal/colorText/colorIsDefault/colorPatch`, thuần) · `renderer/clipsrc.js` (`panelMau`) · CSS `.cs-rs` ở `dashboard.src.css` rồi `scripts/px2rem.py` (R7). Test: `clipfx-color-ui-test.js`.

## Hộp «⚙ Cài đặt nguồn» — tab Vị trí & cắt (U8.4)

**Tầng 2.** Tab thứ ba của hộp ⚙ (Chung · Màu sắc · **Vị trí & cắt**). Chỉ ở **FULL / SMIX**; **KARAOKE không đổi**.

| Nhóm | Thanh | Khoảng | Mặc định |
|---|---|---|---|
| **Vị trí** | **Phóng to** | 25–400 % | 100 % |
| | **Dời ngang** · **Dời dọc** | −100…+100 % (của chính hình) | 0 % |
| | **Xoay** | −180°…+180° | 0° |
| **Cắt mép** | **Trái · Phải · Trên · Dưới** | 0–95 % mỗi mép | 0 % |

- **Hai mép đối nhau cộng lại tối đa 95 %** (trái + phải, trên + dưới), để luôn còn hình để hiện. Kéo mép **trái/trên** quá giới hạn thì mép **phải/dưới co lại ngay** trên giao diện (cả hai cùng được lưu); kéo mép **phải/dưới** quá giới hạn thì **bị chặn** ở mức tối đa.
- **Thứ tự áp dụng:** cắt mép cắt bớt hình nguồn trước, rồi dời → xoay → phóng to (CSS `clip-path` + `transform` đặt lên chính phần tử hình). Phóng to nhỏ hơn 100 % thì hình nhỏ lại, chừa viền đen.
- Mỗi thanh có **↺** (đặt lại riêng mục đó) và có nút **Đặt lại vị trí & cắt** (gỡ cả nhóm). Có ở mọi loại clip (Video, Ảnh, Nền động, Template).
- **Thấy ở Preview, lưu, Program:** như tab Màu sắc (U8.3) — kéo chỉ gửi giá trị cuối sau 250 ms; đổi tab/đóng hộp khi đang kéo vẫn lưu; clip đang ở Preview được nạp lại; clip đang lên sóng (Program / lớp SMIX) đổi ngay tại chỗ (U8.6).
- **Dữ liệu (R2):** khoá `xf:{zoom,dx,dy,rot,cl,cr,ct,cb}` của U8.1; về hết mặc định thì khoá bị **gỡ khỏi dữ liệu**. Tab Màu sắc và tab này **lưu độc lập** (đổi nhóm này không đụng nhóm kia).
- **Mã:** `renderer/clipsrc-core.js` (`XF_FIELDS`, `xfVal/xfSet/xfText/xfIsDefault/xfDiff/xfPatch` — luật ép mép trùng `normXf` của `main/clipfx.js`, test so khớp 2000 mẫu ngẫu nhiên) · `renderer/clipsrc.js` (`panelVt`) · CSS `.cs-sub` ở `dashboard.src.css` rồi `scripts/px2rem.py` (R7). Test: `clipfx-xf-ui-test.js`.

## Hộp «⚙ Cài đặt nguồn» — tab Tách phông (U8.5)

**Tầng 2.** Tab thứ tư của hộp ⚙ (Chung · Màu sắc · Vị trí & cắt · **Tách phông**). Chỉ có ở clip **Video** và **Ảnh** (Nền động / Template không có tab này). Chỉ ở **FULL / SMIX**; **KARAOKE không đổi**.

| Ô | Khoảng | Mặc định |
|---|---|---|
| **Bật tách phông** | tắt / bật | tắt |
| **Kiểu** | Tách theo màu (phông xanh) | — |
| **Màu phông** | ô chọn màu + nút **Xanh lá** / **Xanh dương** | xanh lá `#00ff00` |
| **Ngưỡng tách** | 0 – 1 | 0,18 |
| **Độ mềm viền** | 0 – 1 | 0,12 |
| **Khử ám màu** | 0 – 1 | 0,5 |

- Cách dùng: clip quay trước phông xanh lá / xanh dương → bật, phần giống màu phông thành **trong suốt** (thấy ngay ở khung Preview). Còn sót phông → tăng *Ngưỡng tách*; viền răng cưa → tăng *Độ mềm viền*; mép người ám xanh → tăng *Khử ám màu*.
- Mỗi thanh có **↺**; «Đặt lại tách phông» đưa tất cả về mặc định. Tắt + mọi giá trị mặc định thì khoá `key` biến mất khỏi dữ liệu (clip y như cũ). Tắt nhưng đã chỉnh thì giữ giá trị để bật lại không mất.
- Kéo thanh chỉ gửi giá trị cuối sau 250 ms; đổi tab / đóng hộp khi đang kéo vẫn lưu nốt. Clip đang ở Preview tự nạp lại.
- Kỹ thuật: `renderer/chromakey.js` — WebGL2 fragment shader (khung video → texture → alpha), tối đa ~30 khung/giây, tối đa 6 bộ tách cùng lúc, canvas tối đa 1920 rộng. Công thức: khoảng cách sắc độ (Cb,Cr) tới màu phông qua `smoothstep(ngưỡng, ngưỡng + mềm)`, khử ám = bỏ thành phần sắc độ cùng hướng màu phông. Video vẫn chạy bình thường (chỉ bị giấu), canvas mang cùng khung hình / màu / vị trí / cắt.
- **Máy không có WebGL** (hoặc lỗi giữa chừng, mất ngữ cảnh WebGL): hình hiện bình thường và hộp ⚙ báo «Máy không có WebGL, chưa tách phông được. Hình vẫn hiện bình thường.» — không bao giờ để màn đen.
- Máy chủ file cục bộ (`/internal/f/`, `/internal/s/`) thêm header `access-control-allow-origin: *` để WebGL đọc được khung hình (chỉ địa chỉ 127.0.0.1, không mở thêm quyền truy cập).
- Lớp **SMIX** vẽ ở cửa sổ Output (`tv.html` đã nạp `chromakey.js`), nên tách phông có ở cả Program lẫn từng lớp SMIX; cửa sổ SMIX (`kmix.html`) chỉ là bảng điều khiển, không vẽ hình. Bật/tắt khi clip đang chạy: xem mục U8.6.
- Test: `chroma-math-test.js`, `chroma-ui-test.js` (WebGL thật, video thật, CORS proxy thật), `chroma-tab-ui-test.js`.

## Cài đặt nguồn của clip — áp trên Program / SMIX và lưu dự án (U8.6)

**Tầng 2.** Bước cuối của U8: những gì chỉnh trong hộp **⚙ Cài đặt nguồn** (Chung · Màu sắc · Vị trí & cắt · Tách phông) giờ đi tới **mọi nơi clip đang hiện**, và được lưu trong dự án. Chỉ ở **FULL / SMIX**; **KARAOKE không đổi**.

### Clip đang chạy đổi ngay tại chỗ

- **Program (Bàn LED đang lên sóng):** sửa ô đang chiếu thì cửa sổ Output đổi **ngay**, **không chuyển cảnh, không chạy lại từ đầu, không nháy hình**: khung hình, màu sắc, vị trí & cắt, âm lượng riêng, bật/tắt và chỉnh tách phông. Giờ bắt đầu lên sóng giữ nguyên (đồng hồ, Tự chạy không bị ảnh hưởng).
- **Lớp SMIX:** ô SMIX trỏ tới clip trong lưới nên lớp đang chạy clip đó cũng đổi **ngay tại chỗ** theo cùng cách (cùng một bộ vẽ `clipfx-render`).
- **Preview:** như trước, Preview nạp lại để thấy kết quả.
- Đổi **Lặp lại** / **Phát tiếng ra LED** của clip đang lên sóng: áp ở lần đưa lên sóng kế (đổi giữa chừng phải dựng lại video).
- Mỗi lần kéo thanh chỉ gửi **giá trị cuối sau 250 ms**, nên khi đang diễn kéo thử cũng không làm LED giật liên tục. Muốn chỉnh mà khán giả **chưa thấy**: đưa clip lên Preview, chỉnh xong rồi mới GO.
- Cửa sổ Output **mở sau** (hoặc vừa mở lại) dựng clip đang lên sóng với cài đặt **mới nhất**.

### Lưu trong dự án

- Cài đặt nguồn nằm ngay trong từng ô của lưới clip, nên **Lưu dự án / Mở dự án / Đóng gói (Gói file)** mang theo đầy đủ: khung hình, âm lượng riêng, nhóm màu, «Bấm vào ô thì», màu sắc, vị trí & cắt, tách phông. Mở lại ra **giống hệt**.
- Dự án / cấu hình **cũ** (chưa có các khoá này) mở bình thường, clip y như cũ (R2). File dự án bị sửa tay sai giá trị: giá trị lạ bị ép về an toàn, clip không mất.

### Mã và kiểm thử

- `main/mixer.js` `restyle(clip)` + lệnh `{type:'restyle', clip}`; `main/main.js` `clipRestyle` (sau `clipUpdate`, tra lại clip qua `gridLedClip` — cùng một cửa như GO); `renderer/mixer.js` `restyle(layer, clip)` (đổi CSS / âm lượng / bộ tách phông trên chính phần tử đang chạy); `renderer/kmixlayers.js` so cfx của lớp đang chạy.
- Test: `clipfx-project-test.js` (dự án tuyệt đối + Gói file, dữ liệu hỏng, `restyle` ở main, kế hoạch vẽ SMIX), `clipfx-live-ui-test.js` (Chromium thật, `tv.html`: Program + lớp SMIX đổi tại chỗ, không về giây 0, tách phông bật/tắt tại chỗ), `u8-doc-test.js`.
- Chưa thử trên Windows thật.


## Video FX — khung shader theo lớp SMIX (U9.1)

U9.1 chỉ dựng **khung** để các bước U9.2–U9.4 cắm hiệu ứng thật (Màu · Biến dạng); **chưa có hiệu ứng nào hiện ra trong giao diện** và chưa có nút (nút «V» + bảng Effects ở U9.5). Dữ liệu và bộ vẽ đã sẵn:

- **Dữ liệu:** mỗi lớp SMIX có thể có `fx` = chuỗi **tối đa 4** hiệu ứng `{ id, on?:false, p?:{…} }` (lưu cùng `kmix` trong dự án; thiếu = không hiệu ứng, dự án cũ mở y như cũ). Ghi qua `kmixLayerSet({ fx })` (lớp khoá thì không đổi được; nhân bản lớp mang theo `fx`). Id chưa đăng ký được **giữ** trong dữ liệu nhưng bộ vẽ bỏ qua.
- **Bộ vẽ** (`renderer/vfx.js`, nạp ở `tv.html`): lớp có hiệu ứng dùng được thì video/hình của lớp được vẽ qua các lượt shader **WebGL2** vào một `<canvas class="mx-vfx">` đặt ngay sau phần tử gốc **trong ô clip** — nên giữ nguyên thứ tự đè, blend, độ mờ, vùng LED, Mapping, chuyển cảnh của lớp. Phần tử gốc bị giấu nhưng **vẫn chạy** (không phát lại, không mất tiếng). Lớp không hiệu ứng vẫn là `<video>` như cũ.
- **Hiệu năng:** ≤ ~30 khung/giây, cửa sổ ẩn thì không vẽ, hình tĩnh + hiệu ứng tĩnh chỉ vẽ khi có thay đổi, tối đa **6 bộ vẽ** cùng lúc (mỗi bộ một ngữ cảnh WebGL). Đồng hồ FPS của SMIX đo **số khung hiệu ứng thật** đưa lên màn nên lớp có hiệu ứng nặng sẽ bị báo «chậm» đúng như lớp video nặng.
- **An toàn:** một hiệu ứng dịch shader hỏng → bỏ riêng hiệu ứng đó. **Vẽ lỗi 3 khung liên tiếp**, mất ngữ cảnh WebGL hoặc nguồn không đọc được → bộ vẽ tự gỡ, hình gốc hiện lại (không để màn đen) và **không thử lại cùng danh sách** cho tới khi bạn đổi nó. Máy không có WebGL2 → hình hiện bình thường.
- **Giới hạn đã chọn (R9), ghi để biết:** (1) clip đang bật **Tách phông** thì ưu tiên tách phông, **không** áp Video FX; (2) **lớp cánh gà** (U5) chưa áp Video FX; (3) Preview/Bàn LED chưa dùng (chỉ lớp SMIX ở cửa sổ Output).
- **Cho người viết hiệu ứng:** `sledVfx.register({ id, name, group:'color'|'distort', params:[{key,label,min,max,def}], glsl, animated? })`; `glsl` là thân hàm `vec4 fx(vec2 uv)` (đọc `texture(uTex, uv)`, `uP[i]` theo thứ tự `params`, `uTime` giây, `uRes` px; `uv.y = 0` là mép trên).
- Test: `vfx-core-test` (dữ liệu, sổ đăng ký, kế hoạch, nối dây) · `vfx-ui-test` (Chromium + WebGL2 thật: chuỗi 1–4 lượt đúng thứ tự/hướng, lỗi → tự gỡ, lớp trong `tv.html`).

### Video FX — nhóm «Màu» (U9.2)

11 hiệu ứng màu đã đăng ký sẵn vào khung U9.1 (`renderer/vfx-color.js`, nạp ở `tv.html`). Chưa có nút chọn (nút V + bảng Effects ở U9.5) nên hiện chỉ dùng được qua dữ liệu `kmixLayerSet(id, { fx: [...] })`. Mỗi hiệu ứng giữ nguyên alpha, tham số thiếu = mặc định, ngoài khoảng bị kẹp:

| id | Hiệu ứng | Tham số (mặc định) |
|---|---|---|
| `brightcontrast` | Sáng / Tương phản | `brightness` −1…1 (0) · `contrast` −1…1 (0) |
| `huerotate` | Xoay sắc độ (chiều dương như CSS `hue-rotate`) | `hue` −180…180° (0) |
| `saturation` | Bão hoà màu | `amount` 0…2 (1) |
| `blackwhite` | Đen trắng | `amount` 0…1 (1) |
| `sepia` | Nâu cổ điển | `amount` 0…1 (1) |
| `invert` | Đảo màu | `amount` 0…1 (1) |
| `colorize` | Nhuộm màu | `hue` 0…360 (200) · `sat` 0…1 (0,6) · `amount` 0…1 (1) |
| `duotone` | Hai tông màu | `shadow` 0…360 (250) · `light` 0…360 (40) · `sat` 0…1 (0,8) |
| `rainbowmap` | Bản đồ cầu vồng | `shift` 0…1 (0) · `cycles` 0,25…4 (1) · `amount` 0…1 (1) |
| `posterize` | Giảm mức màu | `levels` 2…16 (4) |
| `threshold` | Ngưỡng đen / trắng | `level` 0…1 (0,5) · `soft` 0…0,5 (0) |

Ví dụ: `{ fx: [{ id: 'sepia', p: { amount: 0.7 } }, { id: 'posterize', p: { levels: 6 } }] }` (tối đa 4 hiệu ứng/lớp, chạy theo thứ tự). Mỗi hiệu ứng có hai bản cùng công thức (GLSL và JS) để kiểm: test so GPU với CPU từng điểm ảnh, lệch tối đa 1/255. Người viết hiệu ứng có thể thêm hàm phụ GLSL qua trường `lib` của `sledVfx.register`.

### Video FX — nhóm «Biến dạng (A)» (U9.3)

6 hiệu ứng dời điểm lấy mẫu đã đăng ký sẵn vào khung U9.1 (`renderer/vfx-distort-a.js`, nạp ở `tv.html` sau `vfx-color.js`, nhóm `distort`). Cũng chưa có nút chọn (nút V + bảng Effects ở U9.5), hiện dùng qua dữ liệu `kmixLayerSet(id, { fx: [...] })`. Tham số thiếu = mặc định, ngoài khoảng bị kẹp:

| id | Hiệu ứng | Tham số (mặc định) |
|---|---|---|
| `mirror` | Lật gương | `mode` 0…4 (0): 0 Trái→Phải · 1 Phải→Trái · 2 Trên→Dưới · 3 Dưới→Trên · 4 Bốn góc · `pos` 0,1…0,9 (0,5) vị trí trục lật |
| `tile` | Lát gạch | `cols` 1…8 (2) · `rows` 1…8 (2) · `flip` 0/1 (0): 1 = ô lẻ lật gương cho liền mép |
| `pixelate` | Vỡ hạt | `cells` 2…200 (40): số ô theo chiều ngang, ô luôn vuông |
| `zoomrotate` | Phóng & xoay | `zoom` 0,25…4 (1) · `angle` −180…180° (0, dương = chiều kim đồng hồ) · `cx`, `cy` 0…1 (0,5) tâm · `edge` 0…2 (0) |
| `crop` | Cắt khung | `left` `right` `top` `bottom` 0…0,9 (0) · `stretch` 0/1 (1): 1 = phóng phần còn lại đầy khung, 0 = giữ nguyên vị trí, phần cắt trong suốt |
| `shake` | Rung (động) | `amount` 0…0,2 (0,03) · `speed` 0,5…30 Hz (10) · `rotate` 0…15° (0) · `edge` 0…2 (1) |

- **`edge`** (zoomrotate, shake) = phần lấy mẫu ra ngoài ảnh: **0 trong suốt** (thấy lớp bên dưới) · **1 kéo dãn mép** · **2 lặp gương**.
- Xoay/rung đã **bù tỉ lệ khung** nên không bị méo ở màn 16:9 hay màn LED dài. `crop` kẹp tổng hai mép đối nhau ≤ 0,95 (luôn còn một dải ảnh).
- **Rung** là hiệu ứng duy nhất cần vẽ liên tục (≤ 30 khung/giây, như các nền động); sáu hiệu ứng còn lại với hình tĩnh chỉ vẽ khi đổi. Rung dùng tổng hai sóng sin, **không ngẫu nhiên**: cùng thời điểm cho cùng hình.
- Mỗi hiệu ứng có hai bản cùng công thức (GLSL và JS `ref`). `sledVfx.attach(...).drawNow(t)` nhận thêm thời gian cố định (chỉ để test hiệu ứng động).
- Test: `vfx-distort-a-test` (đáp án biết trước, kẹp tham số, điểm lấy mẫu luôn hợp lệ, nối dây) · `vfx-distort-a-ui-test` (Chromium + WebGL2: 30 cấu hình, hơn 35 000 điểm so GPU với CPU, gồm điểm trong suốt và Rung ở 4 thời điểm; lệch tối đa 0,5 mức; chuỗi hai hiệu ứng). Chưa thử trên Windows thật.

### Video FX — nhóm «Biến dạng (B)» (U9.4)

6 hiệu ứng dời điểm lấy mẫu nữa (`renderer/vfx-distort-b.js`, nạp ở `tv.html` sau `vfx-distort-a.js`, dùng lại `edge` của nhóm A). Cũng chưa có nút (U9.5), dùng qua `kmixLayerSet(id, { fx: [...] })`. **Đo khoảng cách bù tỉ lệ khung** (vòng tròn vẫn tròn trên màn 16:9 hay LED dài); bán kính tính theo **chiều cao khung** (0,5 = nửa chiều cao).

| id | Hiệu ứng | Tham số (mặc định) |
|---|---|---|
| `kaleido` | Kính vạn hoa | `segments` 2…16 (6) số múi · `angle` −180…180° (0) xoay nội dung · `zoom` 0,25…4 (1) · `edge` (2) |
| `twirl` | Xoáy | `angle` −720…720° (180) góc xoáy ở tâm (dương = chiều kim đồng hồ) · `radius` 0,05…1,5 (0,5) · `cx` `cy` (0,5) · `edge` (1) |
| `wavewarp` | Sóng uốn (động) | `ampx` 0…0,15 (0,02) · `ampy` 0…0,15 (0) · `freq` 1…30 (8) số sóng/khung · `speed` −4…4 (0,5) chu kỳ/giây · `edge` (1) |
| `ripple` | Gợn nước (động) | `amp` 0…0,08 (0,02) · `wavelength` 0,02…0,5 (0,1) · `speed` −2…2 (0,6) · `decay` 0…8 (2) tắt dần · `cx` `cy` (0,5) · `edge` (1) |
| `fisheye` | Mắt cá | `strength` −1…1 (0,6) dương = phồng, âm = thắt · `radius` 0,1…1,5 (0,7) · `cx` `cy` (0,5) · `edge` (1) |
| `tunnel` | Đường hầm (động) | `arms` 1…8 (2) số lần lặp quanh tâm · `depth` 0,02…1 (0,15) · `speed` −3…3 (0,4) bay vào/ra · `spin` −1…1 (0,1) vòng/giây |

- `edge`: 0 trong suốt · 1 kéo dãn mép · 2 lặp gương (như nhóm A). **Đường hầm luôn lấp đầy khung** (không có `edge`); gập gương nên không có đường nối.
- Ba hiệu ứng **động** (Sóng uốn, Gợn nước, Đường hầm) được vẽ liên tục ≤ 30 khung/giây; ba cái còn lại với hình tĩnh chỉ vẽ khi đổi. Không ngẫu nhiên: cùng thời điểm cho cùng hình.
- Tâm hiệu ứng (đúng chính giữa khung) không bị lỗi chia cho 0.
- Test: `vfx-distort-b-test` (đáp án biết trước + tính chất: đối xứng và bất biến của Kính vạn hoa, đơn điệu và liền mạch của Mắt cá, tuần hoàn của sóng, không NaN) · `vfx-distort-b-ui-test` (Chromium + WebGL2: 28 cấu hình, hơn 53 000 điểm so GPU với CPU, lệch tối đa 0,5 mức; hiệu ứng động ở 4 thời điểm; chuỗi Xoáy → Mắt cá). Chưa thử trên Windows thật.

### Video FX — bảng Effects: phần dữ liệu (U9.5a)

Lõi thuần `renderer/vfxpanel-core.js` (chưa có nút trên giao diện — nút **V** và bảng **Browser → Effects** ở U9.5b–U9.5c). Mọi thao tác trả **danh sách mới** để gửi `kmixLayerSet(id, { fx })`, không sửa dữ liệu cũ tại chỗ:

- **Danh mục 2 nhóm** Màu (Color, 11) · Biến dạng (Distortion, 12), giữ thứ tự đăng ký. **Ô tìm không phân biệt dấu** (gõ «xoay» ra Xoay sắc độ, Xoáy, Phóng & xoay; «duong ham» ra Đường hầm); nhiều từ = phải khớp đủ.
- **Thêm** vào cuối chuỗi (vẽ sau cùng), tối đa **4/lớp**; **bật/tắt** (tắt ghi `on:false`), **đổi thứ tự** lên/xuống, **xoá**.
- **Tham số**: kẹp trong khoảng; thanh trượt có bước tròn (số đếm/kiểu chọn và góc ° = bước 1, còn lại bước 1·2·5×10^k gần 1/100 khoảng); kéo về **giá trị mặc định** thì khoá bị gỡ (dữ liệu gọn); ↺ từng tham số hoặc cả hiệu ứng.
- **Nút V**: chưa có hiệu ứng → chữ «V», tooltip *«Video FX: chưa có hiệu ứng – bấm để thêm»*; có hiệu ứng → «V2»… và tooltip liệt kê tên (hiệu ứng tắt ghi «– tắt»).
- **Lưu**: `layer.fx` nằm trong `kmix` nên **đi theo dự án** (`*.ytp.json`), nhân bản lớp mang theo (bản riêng); **«Về mặc định» không đụng** (kmix thuộc KEPT); dự án cũ không có `fx` mở y hệt (R2); `fx` hỏng bị bỏ, id lạ được giữ nhưng bộ vẽ bỏ qua (R4). Lớp **khoá** thì không đổi Video FX được. Điện thoại/remote không có đường gửi `fx` (R3).

Test: `vfx-panel-core-test.js`, `vfx-project-test.js` (trong `npm run check`).

### Video FX — nút V và hộp Video FX của lớp (U9.5b)

Trong **cửa sổ SMIX**, mỗi lớp có nút **V** ngay trước ⚙ (tầng 2 — chuẩn bị trước giờ diễn; KARAOKE không có).

- **V** = chưa có hiệu ứng (rê chuột: *«Video FX: chưa có hiệu ứng – bấm để thêm»*); **V2**, **V3**… = số hiệu ứng, viền xanh; viền đứt = có hiệu ứng nhưng đang tắt hết. Rê chuột thấy tên từng hiệu ứng.
- Bấm **V** mở hộp **«Video FX · <tên lớp>»**: mỗi hiệu ứng một ô (chạy **từ trên xuống**): ☑ bật/tắt tạm (tham số giữ nguyên) · **▲ / ▼** đổi thứ tự · **↺** đặt lại mọi tham số · **✕** xoá; dưới là các **thanh tham số** (số hiện bên phải, ↺ từng thanh). Hiệu ứng động (Rung, Sóng uốn, Gợn nước, Đường hầm) có chữ «· động».
- **Thêm hiệu ứng**: chọn trong ô (2 nhóm Màu / Biến dạng) rồi **＋ Thêm**; tối đa 4/lớp. **Xoá hết**: bấm hai lần trong 3 giây.
- Kéo thanh: màn LED đổi theo trong lúc kéo (gửi tối đa ~8 lần/giây), thả tay lưu giá trị cuối; đóng hộp giữa chừng vẫn lưu nốt. Mọi thay đổi tự lưu vào SMIX và dự án.
- **Lớp khoá**: vẫn mở hộp để xem, mọi điều khiển tắt. **Lớp cánh gà**: hiệu ứng được lưu nhưng chưa áp lên màn LED (giới hạn U9.1). Clip bật **Tách phông** thì ưu tiên tách phông.
- Phím: **Escape** đóng (con trỏ về nút V), **Tab** quay vòng trong hộp.

Kỹ thuật: `renderer/kmixfx.js` (nạp sau `kmix.js`, cùng `vfx.js` + 3 file nhóm + `vfxpanel-core.js`); chỉ gửi lệnh có sẵn `kmixLayerSet(id, { fx })`, không thêm IPC. Test: `vfx-panel-ui-test.js` (trong `npm run check:ui`). Bảng **Browser → Effects** (ô tìm, kéo thả vào đầu lớp) ở U9.5c.

### Video FX — bảng Browser → Effects, kéo thả vào lớp (U9.5c)

Nút **▦ Browser** trên thanh SMIX mở/đóng bảng bên phải (mặc định đóng, ma trận rộng như cũ; chỉ nhớ trong phiên). Tab **Effects** (U10.6 sẽ thêm Generators · Sources · Colors · Files):

- **Ô tìm** không phân biệt dấu («duong ham» → Đường hầm, «mau» → Nhuộm màu, Giảm mức màu…); **Escape** trong ô tìm = xoá chữ (không đóng bảng).
- Hai nhóm **Màu (Color)** và **Biến dạng (Distortion)**, có số lượng; hiệu ứng động ghi «động».
- **Kéo hiệu ứng thả vào tên lớp** (bất kỳ chỗ nào của khối tiêu đề lớp bên trái) = thêm vào **cuối chuỗi** của lớp đó. Viền **xanh** = thả được; viền **đỏ** = lớp khoá hoặc đã đủ 4 (thả vẫn được nhưng không thêm, thanh trạng thái báo lý do). Thả vào ô clip thì không làm gì.
- **Bàn phím**: ↓ từ ô tìm vào danh sách, ↑/↓ đi giữa các hiệu ứng, **Enter** (hoặc nhấp đúp) = thêm vào lớp chọn ở ô **«Enter / nhấp đúp thêm vào»** (mặc định lớp trên cùng không khoá).
- Thêm xong bấm **V** của lớp để chỉnh tham số / đổi thứ tự / tắt.

Kỹ thuật: `renderer/kmixbrowser.js` (nạp sau `kmixfx.js`), kéo thả HTML5 với kiểu dữ liệu riêng `application/x-sled-vfx`; chỉ gửi `kmixLayerSet(id, { fx })`. Test: `vfx-browser-ui-test.js` (trong `npm run check:ui`).

### Hiệu ứng toàn composition (Màu) — phần dữ liệu và bộ lọc (U9.6a)

**Composition** = hình **đã trộn của mọi lớp SMIX** (sau độ mờ, chế độ trộn, Master). Hiệu ứng toàn composition áp lên cả khối đó một lần, ngoài Video FX riêng từng lớp. Bước 9.6a mới làm **lõi + chỗ lưu** (chưa có nút trên màn hình — cửa sổ Output ở 9.6b, giao diện «Composition effects n/8» ở 9.6c, ngân sách hiệu năng ở 9.6d).

- **Chỉ nhóm Màu (11 hiệu ứng)**, tối đa **8** hiệu ứng, chạy từ trên xuống; nhóm Biến dạng không áp được lên cả composition (cần lấy mẫu lại điểm ảnh bằng WebGL). Mục Biến dạng hoặc id lạ trong dữ liệu bị bỏ khi chuẩn hoá.
- **Cách chạy (R9 — chọn mặc định an toàn):** không dùng 8 lượt shader trên cả khung 1080p mà dịch chuỗi thành **một bộ lọc SVG** (`feColorMatrix`, `feComponentTransfer`, `feComposite`) đặt lên cả nhóm lớp ở cửa sổ Output — nhẹ hơn và không cần WebGL. Plan ghi «CSS filter»; bộ lọc SVG là cách làm được cả 11 hiệu ứng (CSS `filter` không có Nhuộm màu / Hai tông / Cầu vồng / Giảm mức / Ngưỡng).
- **Công thức giống hệt Video FX của lớp** (cùng tham số, cùng khoảng, cùng mặc định). Hai hiệu ứng dùng bảng tra nên **xấp xỉ**: *Bản đồ cầu vồng* (257 điểm) và *Ngưỡng đen/trắng* (1025 điểm) chỉ lệch ở sát chỗ đứt của đường cong. Hiệu ứng ở mức «không đổi» (Sáng/Tương phản 0·0, Bão hoà 1, Đen trắng/Nâu/Đảo màu mức 0, Nhuộm/Cầu vồng mức 0) được bỏ qua để không tốn máy.
- **Lưu:** khoá `kmix.compFx` (`[{ id, on?:false, p?:{…} }]`) nằm trong `kmix` nên **đi theo dự án**; không có hiệu ứng thì **không có khoá** (dự án cũ mở y hệt, R2); dữ liệu hỏng bị bỏ (R4); «Về mặc định» không đụng (kmix thuộc KEPT). Lệnh `kmixCompFxSet(list)` — mảng hợp lệ, `[]`/`null` = gỡ hết, kiểu khác = INVALID và không đổi gì — **chỉ cửa sổ chủ gọi được; điện thoại/remote không có đường gửi** (R3).
- Cửa sổ Output nhận `compFx` trong kế hoạch vẽ (chỉ khi có hiệu ứng).

Kỹ thuật: `renderer/vfx-comp.js` (thuần, kiểm bằng node: chuẩn hoá, `compile`, `simulate`, `toSvg`), `main/kmix.js` (`setCompFx`, `renderPlan`), `main/main.js`. Test: `vfx-comp-test.js` (trong `npm run check`): 11 hiệu ứng × nhiều bộ tham số và chuỗi 3/8 hiệu ứng, mô phỏng bộ lọc SVG so với công thức gốc của `vfx-color.js`; đã thử phá cố ý 4 chỗ, test đều đỏ. **Chưa thử trên Chromium thật** (môi trường làm việc không có trình duyệt): bộ lọc SVG chạy thật ở 9.6b.

### Hiệu ứng toàn composition — áp lên màn LED (U9.6b)

Cửa sổ Output (`tv.html`) giờ **thật sự áp** `kmix.compFx` lên màn LED khi đang ở chế độ SMIX. Chưa có nút để đặt hiệu ứng (giao diện «Composition effects n/8» ở 9.6c); bước này chỉ làm phần vẽ.

- **Áp ở đâu:** lên **cả nhóm lớp** (`#kmixbox`) — tức hình đã trộn của mọi lớp, không phải từng lớp. Lớp có Video FX riêng vẫn chạy trước, hiệu ứng toàn composition chạy **sau cùng**. Màn chờ / Blackout / Test pattern vẫn che lên trên như cũ (chúng không nằm trong nhóm lớp).
- **Đổi hiệu ứng:** mỗi lần nội dung đổi, app dựng bộ lọc mới với **tên mới** (`kx-comp-1`, `kx-comp-2`…) rồi mới gỡ bộ lọc cũ — vì trình duyệt không vẽ lại nếu đổi nội dung bộ lọc giữ nguyên tên; làm vậy cũng không có khung nào bị lọt không lọc. Kéo thanh tham số đổi liên tục vẫn chỉ giữ **một** bộ lọc trong trang. Nội dung không đổi thì không dựng lại.
- **Tự gỡ:** không có hiệu ứng, tất cả đang tắt, tất cả ở mức «không đổi», chỉ có hiệu ứng Biến dạng (không áp được), rời SMIX, hoặc có lỗi khi dựng → bỏ bộ lọc, màn LED trở về hình chưa lọc (không bao giờ đen vì lỗi hiệu ứng).
- **R2/R3:** dự án không có `compFx` thì Output y như cũ; điện thoại không có đường gửi/đặt `compFx`.
- **Chưa kiểm chứng (cần bạn thử):** hình thật trên Chromium/Windows và mức tốn máy khi bật nhiều hiệu ứng cùng 3–4 video chạy — cảnh báo hiệu năng ở 9.6d. Môi trường làm việc không có trình duyệt nên test chạy bằng trang giả (không có file `*-ui-test` cho bước này vì chưa chạy được).

Kỹ thuật: `renderer/vfx-comp.js` → `createHost(box)`; `renderer/kmixlayers.js` (`plan.compFx`, gỡ trong `clearAll`, `info().comp` = số bước đang chạy); `renderer/tv.html` nạp `vfx-comp.js` sau `vfx-color.js`. Test: `vfx-comp-host-test.js` (trong `npm run check`; đã thử phá cố ý 5 chỗ — dùng lại id, không gỡ bộ lọc cũ, không nhớ chữ ký, không gỡ khi lỗi, `clearAll` quên gỡ — test đều đỏ).

### Hiệu ứng toàn composition — hộp «Composition effects» trên thanh SMIX (U9.6c)

Từ bước này **đặt được** hiệu ứng toàn composition bằng chuột (9.6a lo dữ liệu, 9.6b lo phần vẽ lên màn LED). Ở **cửa sổ SMIX**, thanh trên có nút **«✦ FX tổng n/8»** (nằm ngay trước **▦ Browser**).

- **Nút:** chưa có hiệu ứng thì hiện `✦ FX tổng 0/8` (tooltip «Composition effects: chưa có hiệu ứng – bấm để thêm»); có hiệu ứng thì sáng viền xanh và liệt kê tên trong tooltip; **tất cả đang tắt** thì viền đứt, không sáng (màn LED hiện hình chưa lọc).
- **Hộp «Composition effects · n/8»:** mỗi hiệu ứng một ô với ☑ bật/tắt tạm (tham số giữ nguyên), ▲ ▼ đổi thứ tự (chạy từ trên xuống), ↺ đặt lại tham số, ✕ xoá, và các thanh tham số có ↺ riêng — **cùng cách dùng như hộp Video FX của từng lớp (nút V)**. Ô **Thêm hiệu ứng** chỉ liệt kê **11 hiệu ứng nhóm Màu**; đủ **8** thì nút Thêm tắt. **Xoá hết** phải bấm hai lần trong 3 giây. Esc / **Xong** / bấm nền tối ngoài hộp = đóng.
- **Áp lên đâu:** hình đã trộn của **mọi lớp** (sau độ mờ, chế độ trộn, Master), ngoài Video FX riêng từng lớp — đúng như 9.6b. Hiệu ứng **Biến dạng** không có ở đây (cần lấy mẫu lại điểm ảnh bằng WebGL); muốn dùng thì thêm vào từng lớp bằng nút V.
- **Lưu:** tự lưu vào `kmix.compFx` nên **đi theo dự án**; không có hiệu ứng thì không có khoá (R2). Kéo thanh chỉ gửi tối đa ~8 lần/giây, thả tay gửi giá trị cuối; **đóng hộp giữa lúc kéo vẫn lưu nốt ngay**. Hộp tự vẽ lại khi dữ liệu đổi từ nơi khác.
- **Không liên quan khoá lớp** (đây là cài đặt chung của composition, không thuộc lớp nào). **KARAOKE không đổi gì** (cửa sổ SMIX là cửa sổ riêng, không đụng `dashboard.html`). **Điện thoại không có đường tới** (R3).
- **Thanh trên SMIX:** thêm một nút nên ở cửa sổ hẹp (≈ 1400 điểm trở xuống) thanh có thể **xuống thêm một hàng** (tự xuống dòng, không tràn ngang); ở 1920 điểm không đổi.
- **Chưa kiểm chứng (cần bạn thử):** hình thật và độ tốn máy khi bật nhiều hiệu ứng cùng 3–4 video trên máy 2 card của bạn — cảnh báo hiệu năng và tài liệu cấu hình đã thử làm ở 9.6d.

Kỹ thuật: `renderer/kmixcomp.js` (nạp sau `kmixfx.js`; dựng DOM bằng `textContent`), `renderer/vfxpanel-core.js` thêm `compAdapter` (dùng lại toàn bộ luật thêm/xoá/đổi chỗ/kẹp tham số của lõi, chỉ nhóm Màu, trần 8) và `cState`; chỉ gửi lệnh có sẵn `kmixCompFxSet(list)`, **không thêm IPC**. Test: `vfx-comp-panel-test.js` (trong `npm run check`) · `vfx-comp-ui-test.js` (trong `npm run check:ui`; đã thử phá cố ý 3 chỗ — không lưu nốt khi đóng, ô Thêm lẫn nhóm Biến dạng, không khoá nút Thêm khi đủ 8 — test đều đỏ).

### Video FX — ngân sách hiệu năng và cấu hình đã test (U9.6d)

Hiệu ứng video chạy bằng card đồ hoạ nên **bật nhiều là máy đuối**. Từ bước này cửa sổ **SMIX** tự cộng «điểm nặng» của mọi hiệu ứng đang **bật** (Video FX từng lớp + Composition effects) và cảnh báo **trước** khi màn LED giật.

- **Cách tính điểm (số ước lượng, không phải số đo thật):** mỗi hiệu ứng có điểm riêng — nhóm Màu **1**; Biến dạng nhẹ (Mirror, Pixelate, Crop, Shake) **1**; vừa (Tile, Zoom & Rotate, Wave Warp, Fish Eye) **2**; nặng (Kaleidoscope, Twirl, Ripple, Tunnel) **3**. Mỗi **lớp có hiệu ứng bật** cộng thêm **2** (một bộ vẽ + ảnh đệm); **Composition effects** có bước bật thì cộng **2 + 2 mỗi bước**. Hiệu ứng đang tắt, lớp **ẩn** hoặc bị **solo** loại thì **không tính** (không vẽ).
- **Ngân sách tham chiếu: 24 điểm.** Từ 75% trở lên là «gần trần», trên 100% là «vượt trần». Ví dụ: một lớp có Kaleidoscope + Tunnel + Twirl + Ripple (14 điểm) + một lớp Sepia (3) + Composition effects 1 bước (4) = 21/24.
- **Chỗ hiện:** (1) **hộp «Composition effects»** có thêm dòng «Ngân sách hiệu ứng: 21/24 (88%) — gần trần.» (đổi màu theo mức; tooltip giải thích); (2) **thanh cảnh báo dưới cùng** của SMIX hiện câu khi **vượt trần**, khi **hơn 6 lớp bật hiệu ứng** (trần 6 bộ vẽ cùng lúc — lớp thừa hiện hình gốc), và khi **đồng hồ FPS (18.8) báo quá tải mà đang có hiệu ứng bật** — câu này chỉ tên **hiệu ứng nặng nhất** (ưu tiên trên lớp đang chạy chậm) để bạn tắt thử trước. Cửa sổ LED đang ẩn thì không đánh giá quá tải (như 18.8).
- **Không tự tắt hiệu ứng của bạn:** đây chỉ là **cảnh báo**; việc tự gỡ khi lỗi vẽ 3 khung liên tiếp vẫn như U9.1. Không thêm IPC, không lưu gì vào dự án (R2), điện thoại không có đường tới (R3). **KARAOKE không đổi gì.**

#### Cấu hình đã test (U9)

| Cấu hình | Trạng thái | Ghi chú |
|---|---|---|
| Môi trường test tự động (Node + Chromium không GPU thật) | **Đã chạy** | Kiểm đúng logic, bố cục, lưu/mở dự án; **không đo được tốc độ GPU thật** |
| Windows 10/11 + **Intel HD 630** (card chính, dự kiến chạy Video FX) | **Chờ xác nhận** | Cần bạn đo: bật 1 lớp / 3 lớp / 4 lớp + hiệu ứng nặng, xem số FPS ở SMIX có ≥ 25 không |
| Windows 10/11 + **Quadro M1200** (card rời) | **Chờ xác nhận** | Cần bạn đo như trên; nếu Windows gán app vào Intel thì chỉnh ở Cài đặt → GPU |

**Cách bạn đo (5 phút):** mở SMIX, nạp 3–4 video 1080p, bật **FPS**; thêm dần Kaleidoscope / Tunnel / Twirl vào các lớp và 1–2 hiệu ứng ở **✦ FX tổng**; ghi lại **điểm ngân sách** (dòng ở hộp Composition effects) tại lúc FPS bắt đầu tụt dưới 25. Gửi con số đó cho Claude — Claude sẽ chỉnh **ngân sách 24 điểm** (hằng `BUDGET` trong `renderer/vfx-budget.js`) và các điểm từng hiệu ứng cho khớp máy thật. **Cho tới khi bạn xác nhận, mọi con số ở bảng trên và «24 điểm» chỉ là ước lượng.**

Kỹ thuật: `renderer/vfx-budget.js` (thuần, `assess/costOf/layerCost/compCost`, đầu vào lạ → ép về an toàn), nạp ở `kmix.html`; `kmix.js` thêm `budgetInfo()` (đưa câu cảnh báo vào `warnText()` cùng thanh dưới với 18.4/18.8), `kmixcomp.js` vẽ dòng `#cpBudget`. Test: `vfx-budget-test.js` · `u9-doc-test.js` (cả hai trong `npm run check`).

### Thư viện Video & Nhóm — kho dữ liệu (U10.1)

Bước nền cho hộp «Thư viện Video & Nhóm» (hộp giao diện làm ở U10.2). **Chưa có nút hay cửa sổ nào mới** — bước này chỉ thêm phần dữ liệu và luật, nên bạn chưa thấy khác biệt trên màn hình; lưới clip 12 ô × 8 tab vẫn y như cũ. Thư viện sau này là **kho nguồn** để kéo vào ô lưới / ô SMIX.

- **Một mục trong kho** là một nguồn dùng lại được, thuộc 1 trong 6 loại: **video** và **ảnh** (file trong máy, đường dẫn tuyệt đối đúng đuôi), **nền động** (`fxId`), **template** (`tplId`), **màu đơn sắc** (`#rrggbb`, nhận cả `#rgb`) và **camera** (`deviceId`). Mỗi mục có tên (mặc định lấy tên file bỏ đuôi; sạch khoảng trắng; tối đa 80 ký tự), có thể thuộc **một nhóm**, và với video có thể có **thời lượng**, **điểm cắt** `trim {in, out}` (giây) và danh sách **phát kèm** `companions [{layer, clipId}]` (lớp 0…7, tối đa 4). Điểm cắt và phát kèm chỉ là **dữ liệu** ở bước này; việc phát theo điểm cắt làm ở U10.3, phát kèm ở U10.4.
- **Giới hạn:** tối đa **2000 mục** và **50 nhóm**; tên nhóm tối đa 40 ký tự, không trùng nhau (không phân biệt hoa/thường/dấu: «Đám cưới» và «dam cuoi» là một). Thêm trùng nguồn thì **bỏ qua** và trả lại mục đang có: file được so **không phân biệt hoa/thường** (như Windows), nền động/mẫu/màu/camera so theo id/màu/thiết bị.
- **Tìm không dấu tiếng Việt:** gõ «dam cuoi» tìm ra «Đám Cưới Hoa Hồng» (và ngược lại); nhiều từ thì phải khớp đủ, không cần đúng thứ tự; tìm theo cả tên file; ký tự đặc biệt như `.*` chỉ là chữ thường, không phải mẫu tìm. Lọc theo **loại** (một hoặc nhiều loại) và theo **nhóm** (mọi nhóm / chưa nhóm / một nhóm); có thể sắp theo tên (số tự nhiên: «Intro 2» đứng trước «Intro 10»). Bộ đếm cho cây nhóm «Tất cả (n)» tính theo từng loại, từng nhóm, và số mục chưa nhóm (đếm theo kết quả tìm kiếm hiện tại nếu đang gõ).
- **Nhóm:** thêm, đổi tên, xoá. **Xoá nhóm không xoá mục** — các mục trong nhóm quay về «chưa nhóm». **Bỏ mục khỏi thư viện không xoá file** trong máy (chỉ bỏ dòng trong kho). Đưa nhiều mục vào một nhóm cùng lúc được.
- **File mất:** kho **không lưu** cờ «mất» — mỗi lần mở mới kiểm lại: video/ảnh không còn file; nền động/mẫu không còn trong danh sách của app (khi giao diện cung cấp). Màu và camera không bao giờ bị báo mất ở đây (camera kiểm lúc chạy, làm ở U10.5). **Tìm lại theo tên:** chỉ cần chỉ một thư mục (dò cả thư mục con, tối đa 6 cấp, 5000 file; bỏ thư mục ẩn, `node_modules`, thùng rác): mục mất nào có **đúng một** file cùng tên (không phân biệt hoa/thường) thì được nối lại; có **nhiều** file cùng tên thì **không đoán** (báo «nhập nhằng»); file đó đã thuộc mục khác thì báo «trùng». Cũng có cách nối lại từng mục bằng tay (chỉ nhận đúng loại: video với file video, ảnh với file ảnh).
- **Quyết định (R9): kho thuộc về MÁY, không đi theo file Dự án** — giống danh sách nhạc/video trong máy (`localFiles`). Lý do: kho là danh mục file của máy này, còn dự án chỉ giữ clip đã đặt vào lưới/SMIX (đã có «Lưu kèm file» lo việc chép file). Vì vậy bước này **không đụng** `project.js`, `projectpack.js`; khi nối vào nơi lưu ở U10.2, khoá kho sẽ được đưa vào danh sách **GIỮ NGUYÊN** của «Về mặc định» (`settingsreset.js`) để không bao giờ bị xoá nhầm.
- **An toàn dữ liệu (R4):** dữ liệu lạ/hỏng không làm app lỗi — mục hỏng, trùng, nhóm lạ bị bỏ; số lạ (điểm cắt, thời lượng) được kẹp trong khoảng cho phép; lớp phát kèm nằm ngoài 0…7 thì **bỏ** (không kẹp, kẻo chạy nhầm sang lớp khác). Mọi hàm trả về **bản mới**, không sửa bản đưa vào.

Kỹ thuật: `main/medialib.js` (thuần, không cần Electron: `normalize/serialize`, `add/addMany/remove/update/relinkOne`, `groupAdd/groupRename/groupRemove/setGroup`, `search/counts`, `annotate/findMissing/scanDir/relink`; `addMany` chuẩn hoá một lần nên thêm cả nghìn file vẫn nhanh). Test: `scripts/medialib-test.js` (vào `npm run check`).

### Thư viện Video & Nhóm — kho trong máy và các lệnh (U10.2a)

Bước nối kho dữ liệu U10.1 vào nơi lưu và vào cửa sổ chủ, để hộp «Thư viện Video & Nhóm» (làm ở U10.2b) có chỗ dựa. **Vẫn chưa có nút hay cửa sổ mới trên màn hình** — bạn chưa thấy khác biệt; KARAOKE và lưới clip 12 ô × 8 tab không đổi gì.

- **Lưu ở đâu:** khoá `mediaLib` trong `settings.json` (thuộc về MÁY, không đi theo file Dự án). Khoá này nằm trong danh sách **GIỮ NGUYÊN** của «Về mặc định» (`settingsreset.js` → `KEPT`), nên bấm «Về mặc định» **không** làm mất thư viện.
- **Thêm theo đường dẫn:** nhận file video/ảnh lẻ **hoặc cả thư mục** (dò cả thư mục con, tối đa 6 cấp, 5000 file); file đuôi lạ (`.txt`…) và đường dẫn không có thật bị bỏ qua và đếm riêng; thêm lại file đã có thì tính là «trùng», không nhân đôi. Một lần thả/chọn tối đa 200 đường dẫn. Có thể đưa thẳng vào một nhóm khi thêm.
- **Xem:** một lệnh trả về danh sách đã **tìm không dấu** + lọc loại/nhóm + sắp theo tên + **phân trang** (mặc định 400 mục/trang, báo còn nữa hay không), kèm số đếm cho cây nhóm. Cờ **«mất»** chỉ được kiểm cho các mục **sắp hiện** (không dò cả 2000 file mỗi lần mở) và **không lưu**. Nhóm lạ trong ô lọc thì coi như «tất cả» (không hiện danh sách rỗng khó hiểu).
- **Các lệnh ghi:** bỏ khỏi thư viện (**không xoá file thật**), đổi tên / nhóm / điểm cắt / phát kèm, thêm · đổi tên · xoá nhóm (xoá nhóm không xoá mục), đưa nhiều mục vào nhóm, **tìm lại file mất theo tên** trong một thư mục bạn chọn. Hộp chọn file/thư mục do cửa sổ chủ mở; giao diện không gửi đường dẫn tự do ngoài hộp chọn và kéo thả Explorer.
- **Chỉ ở FULL / SMIX (R1):** ở KARAOKE mọi lệnh của kho bị từ chối (`NOMODE`), không ghi gì. Mọi lần kho đổi, main phát sự kiện `medialib` để các cửa sổ tự tải lại.
- **Điện thoại không chạm được (R3):** các lệnh này chỉ có trên đường nội bộ của cửa sổ chủ (`ytp.call`), không có trong API điện thoại; không thêm kênh preload mới.

Kỹ thuật: `main/medialibctl.js` (`MediaLibCtl`: `view`, `addPaths`, `addSpec`, `remove`, `update`, `groupAdd/Rename/Remove`, `setGroup`, `relink`, `find`; thuần, kiểm thử bằng node), nối ở `main/main.js` (`mlView`, `mlPick`, `mlAddPaths`, `mlRemove`, `mlUpdate`, `mlGroupAdd`, `mlGroupRename`, `mlGroupRemove`, `mlSetGroup`, `mlRelink`; `mlDo` chốt KARAOKE + phát sự kiện). Mục «nền động» chưa được đánh dấu mất (chưa có danh sách nền động dùng chung) — nối ở U11.12. Test: `scripts/medialib-ctl-test.js`, `scripts/medialib-main-test.js` (vào `npm run check`).

### Thư viện Video & Nhóm — cửa sổ thư viện (U10.2b)

Lần đầu **thấy** kho thư viện trên màn hình: một cửa sổ riêng, mở từ **LED ▾ → «Thư viện Video…»** (FULL) hoặc nút **«▤ Thư viện»** trên thanh trên của cửa sổ SMIX. Chỉ mở **một** cửa sổ: bấm lần nữa thì đưa cửa sổ cũ lên trước. **KARAOKE không có** (không nút, không cửa sổ; nếu đang mở mà chuyển sang KARAOKE thì cửa sổ tự đóng).

- **Ô tìm:** gõ tên, **không dấu cũng khớp** («co dau» ra «Cô dâu vào»); tìm cả theo tên file. Gõ xong khoảng 0,15 giây là lọc, không cần Enter. Ctrl+F nhảy vào ô tìm.
- **Lọc loại:** Tất cả loại · Video · Hình ảnh · Nền động · Mẫu · Màu đơn sắc · Camera (các loại sau cùng chưa có mục nào cho tới các bước U10.5, U10.6, U11.12). Nút **«Sắp theo tên»** bật = A–Z, tắt = theo thứ tự đã thêm.
- **Cây nhóm (cột trái):** «Tất cả (n)», «Chưa nhóm (n)» và các nhóm của bạn (tối đa 50), mỗi nhóm có số mục. **＋ Nhóm mới** tạo nhóm (trùng tên, không phân biệt hoa/thường, bị báo); **✎** đổi tên tại chỗ (Enter lưu, Esc huỷ); **✕** xoá nhóm phải **bấm hai lần** (lần đầu chuyển thành «Xoá?», tự rút lại sau 3 giây) — **các mục trong nhóm không bị xoá**, chỉ chuyển về «Chưa nhóm».
- **＋ Thêm ▾:** «Thêm video / hình…» (chọn nhiều file) hoặc «Thêm cả thư mục…» (dò luôn thư mục con). Đang đứng trong nhóm nào thì mục mới **vào luôn nhóm đó**; đang ở «Tất cả»/«Chưa nhóm» thì vào «Chưa nhóm». Thêm xong có dòng báo: đã thêm bao nhiêu · trùng · bỏ qua (không phải video/hình) · không vừa (kho đầy 2000).
- **Danh sách:** mỗi dòng có biểu tượng loại, tên, loại, thời lượng (video), nhóm và nhãn đỏ **«Mất file»** nếu file không còn ở chỗ cũ. Có file mất thì hiện nút **«Tìm lại file mất…»**: chọn một thư mục, app tìm lại theo **tên file** (nhiều file cùng tên thì **không đoán**, báo «nhập nhằng»). Danh sách tải 400 mục một lần, còn nữa thì có nút **«Xem thêm…»**.
- **Chọn mục:** bấm = chọn một · Ctrl + bấm = thêm/bớt · Shift + bấm = chọn một dải · Ctrl+A = chọn hết. (Kéo mục vào ô lưới/ô SMIX: làm ở U10.2c-3; ảnh thu nhỏ: đã có ở U10.2c-2.)
- **Phím:** Esc đóng menu «＋ Thêm» trước, bấm Esc lần nữa mới đóng cửa sổ; **Xong** cũng đóng. Đóng cửa sổ không mất gì — dữ liệu nằm ở kho của máy. Cửa sổ tự cập nhật khi kho đổi (kể cả từ cửa sổ khác).
- **An toàn (R3):** cửa sổ chỉ gọi các lệnh `ml*` của kho + `getMode`; **không đụng nhạc, mixer, Output**; tên mục hiển thị bằng chữ thuần (tên có ký tự `<` `>` cũng không chạy thành HTML). **Chưa có** kéo mục vào ô lưới/ô SMIX (U10.2c-3); ảnh thu nhỏ đã có ở U10.2c-2.

Kỹ thuật: `renderer/medialib.html` + `renderer/medialib.js`; `openMediaLib()` + lệnh `mlOpen` ở `main/main.js` (KARAOKE trả `false`); nút `ledSysLib` (LED ▾, lệnh `media-lib` Tầng 2 trong sổ lệnh, có dòng trong bảng kiểm kê) và `bLibOpen` (SMIX). Test: `scripts/medialib-ui-test.js` (Chromium thật đứng trên bộ điều khiển kho thật; vào `npm run check:ui`), `scripts/medialib-main-test.js` (mở rộng: nối dây, chỉ gọi lệnh cho phép, không chèn HTML).

### Thư viện Video & Nhóm — thả file và chuột phải (U10.2c-1)

- **Thả từ Explorer:** kéo file video/hình hoặc cả thư mục từ Windows thả vào khung danh sách (có viền nét đứt xanh khi kéo vào). Mục mới vào **nhóm đang chọn** như nút «＋ Thêm»; thả ngoài khung thì không mở file, không làm gì.
- **Chuột phải một mục** (hoặc chọn mục rồi nhấn **Delete**): **Đổi tên…** (chỉ khi chọn một mục; Enter lưu, Esc huỷ) · **Đưa vào nhóm** (Chưa nhóm hoặc một nhóm — áp cho tất cả mục đang chọn) · **Xoá khỏi thư viện (không xoá file)** — phải **bấm hai lần**; file thật vẫn còn trên máy. ↑/↓ chọn dòng trong menu, Esc đóng menu (chưa đóng cửa sổ).
- **Chưa có:** «Cài đặt nguồn» từ chuột phải và kéo mục vào ô lưới/ô SMIX (U10.2c-3). (Ảnh thu nhỏ: đã có ở U10.2c-2, xem mục dưới.)

Kỹ thuật: thêm vào `renderer/medialib.js/.html` (không thêm lệnh mới ở main: dùng `mlAddPaths`, `mlUpdate`, `mlSetGroup`, `mlRemove` có từ U10.2a). Test: `scripts/medialib-ui-test.js` (mở rộng mục 10b), `scripts/medialib-main-test.js` (danh sách lệnh cho phép).

### Thư viện Video & Nhóm — ảnh thu nhỏ (U10.2c-2)

- **Cột đầu của danh sách** nay là ô ảnh nhỏ **64×36 (16:9)**: video lấy khung hình ở **giây thứ 0,5** (clip ngắn hơn 1 giây thì lấy giữa clip), hình lấy chính hình đó, cắt phủ kín khung. Chưa có ảnh (hoặc loại không có ảnh: nền động, mẫu, màu, camera) thì hiện **biểu tượng loại** như trước.
- **Tự vẽ nền, lần lượt từng mục** (mỗi lần một mục, không làm đứng cửa sổ): mở cửa sổ là app vẽ ảnh cho các mục đang hiện mà chưa có ảnh; vẽ xong ảnh hiện ngay ở hàng đó. Ảnh được **lưu trên máy** (thư mục `userData\libthumbs`, mỗi mục một file JPEG vài KB, **không** nằm trong `settings.json`), nên **mở lại cửa sổ không phải vẽ lại**.
- **Mục không vẽ được** (file hỏng, định dạng Chromium không đọc được, quá 10 giây): giữ biểu tượng loại và **chỉ thử một lần** trong lần mở cửa sổ đó; mở lại cửa sổ thì thử lại. **Mục «Mất file»** không bị thử; tìm lại file xong là được vẽ.
- **Dọn tự động:** bỏ một mục khỏi thư viện thì ảnh của mục đó bị xoá theo (lúc bỏ và lúc mở app); ảnh clip trong lưới LED (thư mục `thumbs`) là kho riêng, **không bị đụng**. Không xoá file video/hình thật.
- **KARAOKE:** không có gì thay đổi (cửa sổ thư viện không có ở KARAOKE; ba lệnh ảnh bị từ chối bằng `NOMODE`).

Kỹ thuật: `main/thumbs.js` nhận thêm biểu thức id (`new Thumbs(dir, LIB_ID_OK)`, id mục `m…`; mặc định vẫn là id clip `k…` nên ảnh clip không đổi); `main/main.js`: kho ảnh `libThumbs`, `pruneLibThumbs()` (gọi sau mỗi lần kho đổi và lúc khởi động), lệnh **`mlThumbs(ids)`** (ảnh đã có → URL do proxy cục bộ cấp), **`mlMedia(id)`** (nguồn để vẽ: chỉ video/hình **có file thật**, đi qua `ledClip` như clip lưới — giao diện không gửi đường dẫn), **`mlSaveThumb(id, dataUrl)`** (chỉ nhận JPEG thật ≤ 120 KB, chỉ cho mục video/hình có trong kho; rồi báo sự kiện `ml-thumb`). Ba lệnh không ghi vào kho, không đụng nhạc/mixer/Output, điện thoại không có đường tới. `renderer/medialib.js/.html`: hàng đợi vẽ (`thumbWant/thumbRun/makeThumb`, cùng cách vẽ với ảnh clip GĐ14.4). Test: `scripts/thumbs-test.js` (mở rộng: kho ảnh id `m…`, từ chối id lạ/id clip, dọn theo kho), `scripts/medialib-main-test.js` (nối dây, chốt KARAOKE, chỉ video/hình, không ghi kho), `scripts/medialib-ui-test.js` (mục 10c: vẽ lần lượt, lưu JPEG, mục lỗi chỉ thử một lần, mục mất file không bị hỏi, mở lại không vẽ lại, ảnh báo lạ không làm hỏng).

### Thư viện Video & Nhóm — kéo mục vào ô lưới clip (U10.2c-3a)

- **Kéo từ cửa sổ thư viện, thả vào một ô của lưới clip** (ngăn Bàn LED, FULL): ô sáng **viền gợi ý** khi mục bay qua. Ô thả nhận **mục đầu**; nếu kéo nhiều mục thì các mục sau vào **các ô trống kế tiếp** (hết cuối tab thì vòng lại đầu tab). Thả lên ô **đã có clip** thì clip cũ bị **thay** (giống thả file từ Explorer).
- **Kéo được:** video, hình, nền động, mẫu **còn dùng được**. **Không kéo được:** mục «Mất file» (tìm lại file trước) và màu đơn sắc / camera (chưa vào lưới được — làm ở U10.5/U10.6). Chọn nhiều mục (Ctrl/Shift) rồi kéo một trong số đó thì mang **cả nhóm đang chọn** theo đúng thứ tự trong danh sách (tối đa **12** mục một lần — bằng số ô của một tab); kéo một mục **không nằm trong vùng chọn** thì chỉ mang riêng mục đó.
- **Thông báo sau khi thả:** «Đã thêm n clip từ thư viện» kèm lý do những mục bị bỏ (mất file · chưa dùng được trong lưới · không còn trong thư viện · không còn chỗ trong tab). Mục trong thư viện **vẫn nguyên** (kéo là **sao chép** thành clip, không dời mục, không xoá file).
- **Không lên sóng, không đụng nhạc:** chỉ đặt clip vào ô lưới; muốn chiếu vẫn bấm ô/GO như mọi clip. **KARAOKE:** không có thư viện nên không có gì thay đổi.

Kỹ thuật: cửa sổ thư viện chỉ đặt **ID mục** vào dữ liệu kéo (`text/x-medialib`, không có đường dẫn, không có chữ thường); `renderer/dashboard.js` (`hasLibItems`, `clipDropLib`) đọc ID rồi gọi lệnh mới **`mlToClip(tabId, index, ids)`** ở `main/main.js` (chốt KARAOKE; main tự đổi id → nguồn qua `MediaLibCtl.clipSrcs`, rồi `Clips.clipFillSrcs` — phần lõi tách ra từ `clipFill`, `clipFill` cũ chạy như trước). Không ghi vào kho thư viện, điện thoại không có đường tới. Test: `scripts/medialib-clip-test.js` (đổi mục → nguồn, ô đầu/ô trống kế tiếp/vòng lại/hết chỗ/rác), `scripts/medialib-main-test.js` (nối dây, chốt KARAOKE, không ghi kho), `scripts/medialib-ui-test.js` (mục 10d: mục nào kéo được, chỉ mang ID, kéo cả vùng chọn), `scripts/medialib-grid-ui-test.js` (Chromium thật: ô nhận mục kéo, thay clip, báo lý do, dữ liệu rác, thả file Explorer và kéo đổi chỗ vẫn như cũ).

### Thư viện Video & Nhóm — kéo mục vào ô SMIX và «Cài đặt nguồn…» (U10.2c-3b)
- **Kéo mục vào ô SMIX (chỉ ở chế độ SMIX):** trong cửa sổ «Thư viện Video & Nhóm» kéo một hoặc nhiều mục (video · hình · nền động · mẫu còn dùng được) thả lên một ô của ma trận SMIX; ô sáng viền xanh khi mục bay qua. Mục đầu vào **đúng ô thả** (thay clip cũ nếu có), các mục sau vào các **ô trống kế tiếp của cùng lớp** (vòng lại cột đầu). Thanh trạng thái báo «Đã gán N clip từ thư viện vào ô…» kèm lý do những mục bị bỏ (mất file · màu/camera chưa dùng được · không còn trong thư viện · hết ô trống).
- **Clip trong lưới:** mục thư viện chưa có clip thì app **thêm clip mới vào lưới clip** (ô trống đầu tiên của tab đầu tiên còn chỗ) rồi gán vào ô; mục **đã có clip cùng nguồn** (cùng file, cùng nền động, cùng mẫu) thì **dùng lại clip đó**, không tạo bản trùng. Lưới đầy thì chỉ gán được những mục đã có clip. Lớp **bị khoá** không nhận (không viền gợi ý); kiểm ô xong mới tạo clip nên không để lại clip thừa. Chỉ nhận đúng số mục vừa với ô trống của lớp — không tạo clip mà không có chỗ gán.
- **Chuột phải mục → «Cài đặt nguồn…»:** (chọn đúng một mục) mở hộp «⚙ Cài đặt nguồn» (U8) của **clip trong lưới đang dùng mục đó** ở cửa sổ chính. Mục chưa có clip nào trong lưới thì báo «kéo mục vào một ô trước»; mục mất file hoặc màu đơn sắc thì nút mờ. Không tạo clip, không ghi vào kho.
- **An toàn (R3):** cửa sổ thư viện chỉ gửi **ID mục** (không đường dẫn); main tự đổi sang nguồn. Hai lệnh mới `mlToCell`, `mlClipSrc` chốt chế độ (`mlToCell` chỉ SMIX, `mlClipSrc` không ở KARAOKE), điện thoại không có đường tới, không xoá file, không đụng nhạc/Output.
- **Test:** `scripts/medialib-smix-test.js` (lõi: dùng lại/tạo clip, ô đầu + ô trống kế tiếp, lớp khoá/đầy/rác, nối dây main), `scripts/medialib-smix-ui-test.js` (Chromium thật: ô SMIX nhận mục kéo), `scripts/medialib-ui-test.js` (mục 10e: menu chuột phải), `scripts/medialib-main-test.js`.


### Cắt đầu–cuối clip (TRIM) — dữ liệu (U10.3a)

- **Là gì:** mỗi **clip video** (loại «local») có thể có **điểm vào** và **điểm ra** (tính bằng giây): clip chỉ phát từ điểm vào tới điểm ra. Để trống = phát cả clip như cũ. Hình, nền động và mẫu **không có** TRIM.
- **Quy tắc (R4: giá trị lạ không báo lỗi, tự ép về an toàn):** điểm vào ≥ 0 (mặc định 0 = từ đầu) · điểm ra 0 hoặc để trống = tới hết clip · điểm ra không được sát điểm vào hơn **0,1 giây** (nhập nhỏ hơn thì app tự đẩy ra xa 0,1 giây) · số âm/chữ/rỗng = mặc định · tối đa 10 giờ. Biết thời lượng thật thì điểm vào ≤ thời lượng − 0,1 giây và điểm ra ≥ thời lượng coi như «tới hết».
- **Lưu:** nằm trong clip của lưới (`trim: { in?, out? }`), **chỉ ghi khoá khác 0** nên clip cũ và dự án `*.ytp.json` cũ mở y hệt (R2); đi theo **dự án** và **Gói file**. «Về mặc định» không đụng (lưới clip thuộc dự án).
- **Đổi bằng lệnh `clipUpdate`:** `trim: { in: 5 }` chỉ đổi điểm vào (giữ điểm ra); `trim: { out: 0 }` bỏ điểm ra; `trim: null` bỏ cắt; kiểu lạ bị bỏ qua. Clip đang lên Program mà sửa trim thì gửi lệnh «đổi tại chỗ» như cài đặt nguồn (U8.6).
- **Giao diện:** hai thanh trượt + ô giờ là U10.3c (chưa có); từ U10.3b clip đã **phát đúng** theo điểm vào/ra khi sửa trim bằng lệnh `clipUpdate` (mục dưới).

Kỹ thuật: `main/cliptrim.js` (thuần: `normTrim`, `compact`, `render`, `normRender`, `same`, `range`, `length`, `step`, `parseTime`, `fmtTime`); `main/clips.js` (`sanitizeClip` + `clipUpdate`); `main/mixer.js` (`normClip` chỉ cho video; `restyle` so cả trim); `main/main.js` (`gridLedClip` mang trim). Test: `scripts/clip-trim-test.js` (vào `npm run check`; đã thử phá cố ý 5 chỗ → đều đỏ).


### Cắt đầu–cuối clip (TRIM) — phát theo điểm vào/ra + Tự chạy (U10.3b)

- **Phát ở đâu:** cùng một bộ phát (`renderer/cliptrim-play.js`, gắn qua `renderer/mixer.js`) cho **Preview, Program (cửa sổ Output) và các lớp SMIX** — không nơi nào tự viết lại. Clip **không có trim** chạy y hệt trước (không gắn gì, `loop` của video vẫn do trình duyệt lo).
- **Bắt đầu:** clip video có trim bắt đầu tại **điểm vào** (lớp tải sẵn cũng đã đứng ở điểm vào nên lên sóng không giật).
- **Tới điểm ra:** clip **lặp** (mặc định) → quay về điểm vào, chạy tiếp, **không** báo «đã hết». Clip **không lặp** → **tạm dừng ở điểm ra** rồi báo «đã hết» đúng **một lần**; bấm chạy lại thì chạy từ điểm vào. Chỉ có điểm vào (điểm ra = 0): hết clip thật thì lặp về điểm vào / báo hết như trên.
- **Tự chạy:** luật giữ mục **không đổi** — video **không lặp** với «Giữ 0 giây» chờ «đã hết», nay tính theo **điểm ra**; video **lặp** có trim và «Giữ 0 giây» vẫn **10 giây** (clip lặp không bao giờ «hết»); ô «Giữ» > 0 vẫn đúng số giây.
- **Sửa trim khi clip đang chạy:** đổi **tại chỗ** (cùng phần tử video, không dựng lại, không nháy). Đang nằm ngoài khoảng mới (trước điểm vào / sau điểm ra) thì nhảy về điểm vào mới; bỏ trim thì chạy cả clip như cũ.
- **SMIX:** giờ/độ dài hiển thị **tính từ điểm vào** (clip cắt 2–5 giây hiện 0:00–0:03); tua và «chạy lại» cũng tính từ điểm vào, tua tối đa tới điểm ra; đổi cờ lặp của lớp áp lên bộ phát cắt; lớp không lặp chạy tới điểm ra hiện «Đã hết».
- **Giới hạn đã biết:** bộ phát kiểm điểm ra mỗi **40 ms** nên dừng/lặp trong khoảng ±1–2 khung hình quanh điểm ra (không chính xác từng khung); cửa sổ bị hệ điều hành làm chậm hẹn giờ (thu nhỏ/ẩn) có thể trễ hơn. Chưa kiểm chứng trên Windows thật.
- Giao diện cắt (hai thanh trượt + ô giờ) đã có ở bước U10.3c — xem mục ngay bên dưới.

Kỹ thuật: `renderer/cliptrim-play.js` (`attach`/`sync`/`of`/`same`; `ctl.update/setLoop/restart/isEnded/swallowEnded/tick/detach`; `normTrim` và `step` là bản sao y hệt `main/cliptrim.js`, test so khớp); `renderer/mixer.js` (`build` gắn bộ phát, dòng nghe `ended` bỏ qua khi bộ phát tự lặp, `sameProps` so trim, `restyle` đổi trim tại chỗ); `renderer/kmixlayers.js` (`applyLoop`, lệnh `restart`/`seek`, `transportInfo`, khoá đổi-tại-chỗ gồm cả trim); `tv.html` + `dashboard.html` nạp `cliptrim-play.js` trước `mixer.js`.
### Cắt đầu–cuối clip (TRIM) — giao diện (U10.3c)

- **Mở ở đâu:** nút **⚙** trên ô clip của lưới (FULL / SMIX) → hộp «Cài đặt nguồn» → tab **Cắt đầu–cuối**. Tab **chỉ có ở clip Video**; Ảnh, Nền động, Template không có. KARAOKE không có lưới clip nên không có.
- **Điểm vào / Điểm ra:** mỗi mục có **thanh trượt** (0 → độ dài clip), **ô giờ** dạng `m:ss.s` và nút **↺**. Gõ giờ kiểu `1:23.5`, `83,5`, `0:07` hay `1:02:03` rồi Enter. Gõ sai dạng thì báo «Gõ giờ dạng 1:23.5» và giữ giá trị cũ. **Điểm ra để trống** = tới hết clip.
- **Luật:** điểm ra luôn cách điểm vào **≥ 0,1 giây**. Kéo điểm vào quá điểm ra thì **bị chặn ngay trước điểm ra** (điểm ra đứng yên); gõ điểm ra nhỏ hơn điểm vào thì bị đẩy lên «vào + 0,1». Điểm ra ≥ độ dài clip coi như «tới hết».
- **Độ dài clip:** app đọc bằng một thẻ video ẩn (chỉ đọc thông tin, không phát). Dòng «Độ dài clip: 0:08.0» hiện khi đọc xong. Không đọc được thì thanh trượt tắt, vẫn **gõ giờ** được.
- **«Độ dài một vòng»** cho biết clip chạy bao lâu từ điểm vào tới điểm ra. **«Bỏ cắt (phát cả clip)»** gỡ cả hai điểm khỏi dữ liệu.
- **Tự lưu:** kéo liên tục chỉ gửi **một lần** giá trị cuối sau khi ngừng kéo 0,25 giây; đổi tab hoặc đóng hộp khi đang kéo vẫn lưu. Chỉ khoá **thực sự đổi** được ghi. Mọi mục về mặc định thì khoá `trim` biến mất khỏi clip (clip y như cũ, R2).
- **Xem ngay:** clip đang ở khung **Preview** được nạp lại một lần để thấy đoạn cắt (bộ phát U10.3b); Program đang lên sóng không bị đổi giữa chừng.
- **Chưa kiểm chứng trên Windows thật:** đọc độ dài file video thật của bạn (mp4/mkv…); test dùng file .webm dựng bằng ffmpeg.

Kỹ thuật: `renderer/clipsrc-core.js` (`trimNorm/trimVal/trimSet/parseTime/trimText/trimOutText/trimIsDefault/trimPatch/trimLen`, bản sao khớp `main/cliptrim.js`, test so khớp 4000 tổ hợp); `renderer/clipsrc.js` (`panelTrim`, `trFlush`, `deps.duration`); `renderer/dashboard.js` (`clipDurationOf`, khoá `trim` trong `onChange`); `renderer/dashboard.src.css` → `dashboard.css`. Test: `scripts/clip-trim-ui-test.js` (mới, vào `check:ui`).


### Video phát kèm — dữ liệu và chống vòng lặp (U10.4a)

Bước nền cho tính năng «bấm clip A thì tự chạy thêm clip B trên lớp khác» của SMIX. **Chưa có nút hay cửa sổ mới** — bạn chưa thấy khác biệt trên màn hình; bước này chỉ thêm phần dữ liệu và luật. Việc chạy kèm thật khi bấm ô SMIX làm ở U10.4b, giao diện chọn clip kèm làm ở U10.4c.

- **Clip kèm là gì:** mỗi clip trong lưới có thể có danh sách `companions` — tối đa **4** mục, mỗi mục gồm **lớp SMIX** (0…7; 0 = lớp đầu, nằm dưới cùng) và **clip kèm** (một clip khác trong lưới Bàn LED). Clip kèm có thể là video, hình, nền động hay template. Clip không có clip kèm thì **không có khoá này** (clip cũ và dự án cũ y như trước, R2).
- **Mỗi lớp một clip:** hai clip kèm cùng lớp thì giữ cái đứng trước. Lớp ngoài 0…7 hoặc không phải số nguyên thì **bị bỏ** (không đổi sang lớp khác, vì đổi sẽ chạy nhầm lớp). Cùng một clip được phép kèm trên hai lớp khác nhau.
- **Chống vòng lặp:** **không bao giờ lưu** vòng «A kèm B, B kèm A», vòng dài «A→B→C→A», hay clip tự kèm chính mình. Khi sửa, mục nào khép vòng bị bỏ khỏi bản lưu và lệnh sửa trả lại `companionsDropped` (lý do `LOOP` · `SELF` · `MISSING`) để giao diện báo cho bạn; các mục hợp lệ còn lại vẫn được giữ. Đường tắt kiểu «A kèm B, B kèm C, A cũng kèm C» **không phải vòng**.
- **Tự dọn khi đọc:** xoá clip B khỏi lưới thì mục «kèm B» ở các clip khác tự biến mất ở lần đọc kế. Dự án hay dữ liệu bị sửa tay có vòng thì mục khép vòng bị cắt, **không báo lỗi, không treo**.
- **Kế hoạch chạy kèm (`expand`):** hàm thuần cho U10.4b. Bấm clip A ở lớp N → chạy các clip kèm của A, rồi kèm của clip kèm (theo chiều rộng). Mỗi clip chỉ chạy một lần, mỗi lớp một clip, **không ghi đè lớp của clip vừa bấm** (lý do bỏ: `SAMELAYER` · `LAYERTAKEN` · `LOOP` · `MAX`). Tối đa **7** clip kèm một lần bấm. Dữ liệu còn vòng thì vẫn dừng đúng chỗ.
- **Lưu dự án:** clip kèm đi theo file Dự án và gói file; lưu → mở lại giống hệt.

Kỹ thuật: `main/clipcomp.js` (mới: `normList/compact/same/reaches/wouldLoop/heal/expand`); `main/clips.js` (khoá `companions` trong `sanitizeClip`, `clipUpdate` nhận `companions` — thay cả danh sách, `null` hoặc `[]` = bỏ hết, kiểu lạ bị bỏ qua — và trả `companionsDropped`, `healCompanions` khi đọc). Test: `scripts/clip-companion-test.js` (mới, vào `check`).

### Video phát kèm — chạy kèm khi bấm ô SMIX (U10.4b)

Từ bước này, clip đã được gán «clip kèm» (U10.4a) **thật sự chạy kèm** trong SMIX. **Chưa có nút/hộp để chọn clip kèm** — việc đó làm ở U10.4c, nên hiện chưa có clip nào có clip kèm trừ khi dự án được tạo/sửa bằng lệnh `clipUpdate`; vì vậy bạn **chưa thấy khác biệt** với clip hiện có (R1, R2). KARAOKE và FULL không đổi.

- **Bấm một ô SMIX** (ô clip A ở lớp N): A chạy ở lớp N như trước, rồi mỗi clip kèm của A chạy **từ đầu** trên lớp đã chọn cho nó; clip kèm của clip kèm cũng chạy (theo kế hoạch `expand` của U10.4a: mỗi clip một lần, mỗi lớp một clip, tối đa 7 clip kèm một lần bấm).
- **Không ghi đè lớp vừa bấm:** clip kèm trỏ đúng lớp N thì bị bỏ (báo «bỏ … clip kèm»).
- **Chạy cả cột:** mọi ô của cột chạy trước; clip kèm chỉ vào những lớp **chưa có clip chính của cột**. Hai ô trong cột cùng kèm một lớp thì giữ clip của ô đến trước.
- **Lớp không có** (ví dụ clip kèm trỏ lớp 6 khi SMIX mới có 4 lớp) hoặc **clip kèm đã bị xoá khỏi lưới**: bỏ qua, không lỗi; clip chính vẫn chạy bình thường. Thanh trạng thái SMIX ghi «· chạy kèm n clip» và, nếu có bỏ, «bỏ n clip kèm (lớp trùng/mất/vòng)».
- **Lớp độc lập sau khi chạy:** clip kèm là một clip bình thường trên lớp của nó (ô lớp đó không sáng vì không thuộc cột nào). **Dừng** clip chính **không** dừng clip kèm; dùng Dừng lớp / Dừng hết như thường. Bấm lại A thì A và các clip kèm đều chạy lại từ đầu.
- **Kế tiếp / Trước / Autopilot của lớp:** mỗi lần clip mới lên lớp, clip kèm **của clip mới** chạy theo (cùng đường chạy ô). Clip kèm cũ ở lớp khác không bị dừng.
- **Bám nhịp:** bấm khi đồng hồ đang chạy và bám nhịp thì cả clip chính lẫn clip kèm chờ nhịp rồi chạy cùng lúc.
- **Trần video (U4/18):** clip kèm tính vào trần số video như clip khác — vượt trần thì lớp thấp hơn tạm không vẽ theo luật cũ, không hỏng gì.

Kỹ thuật: `main/kmix.js` (`Kmix.companionsOf` tuỳ chọn, `_runCompanions`, `runCell`/`runCol` trả thêm `companions:{ran,skipped}` **chỉ khi có**), `main/main.js` (nối `companionsOf` đọc `clip.companions` từ lưới), `renderer/kmix.js` (`compText`). Test: `scripts/clip-companion-run-test.js` (mới, vào `check`); `scripts/kmix-main-test.js` cập nhật theo dòng khởi tạo mới.

### Video phát kèm — chọn clip kèm (U10.4c)

Bước này thêm **giao diện** cho tính năng phát kèm (U10.4a dữ liệu, U10.4b chạy thật): từ giờ bạn tự chọn được clip kèm mà không cần lệnh. KARAOKE không có lưới clip nên không đổi; FULL và SMIX có thêm một tab trong hộp «Cài đặt nguồn».

- **Mở ở đâu:** nút **⚙** trên ô clip của lưới → hộp «Cài đặt nguồn» → tab **Phát kèm** (tab cuối cùng; có ở **mọi loại clip**: Video, Ảnh, Nền động, Template).
- **Thêm:** bấm **＋ Thêm clip kèm** — app tự lấy **lớp trống đầu tiên** và clip đầu tiên dùng được trong lưới; sau đó bạn đổi lớp bằng ô «Lớp 1…Lớp 8» và đổi clip bằng ô danh sách (hiện «Tên tab · Ô số · Tên clip»). Tối đa **4** clip kèm; đủ 4 thì nút thêm tắt.
- **Mỗi lớp một clip:** lớp đã dùng ở mục khác bị **khoá** trong ô lớp. Lớp 1 là lớp đầu của SMIX (dưới cùng). Lớp không có trong SMIX (ví dụ chọn Lớp 6 khi SMIX mới có 4 lớp) thì lúc chạy bị bỏ qua, không lỗi.
- **Chống vòng lặp ngay trong danh sách:** danh sách chọn **không có chính clip này**; clip mà chọn vào sẽ tạo vòng («A kèm B, B kèm A», hoặc vòng dài) thì **không chọn được** — thay vào đó «＋ Thêm» bỏ qua chúng. Nếu vẫn có mục bị bỏ (ví dụ dữ liệu sửa tay), app báo «Bỏ n clip kèm (tạo vòng lặp / clip không còn trong lưới)».
- **✕** bỏ một mục; **Bỏ hết clip kèm** gỡ cả khoá `companions` khỏi clip (clip y như cũ, R2). Clip kèm đã bị xoá khỏi lưới thì mục hiện «(clip không còn)» để bạn thay hoặc bỏ.
- **Tự lưu ngay** mỗi thao tác (không cần bấm «Lưu»); đóng hộp bằng «Xong» hoặc Esc. Chạy kèm khi bấm ô SMIX xem mục U10.4b ngay trên.
- **Chưa kiểm chứng trên Windows thật:** cảm giác thao tác với danh sách chọn bằng chuột/cảm ứng trên màn hình của bạn; test chạy bằng Chromium với lưới giả.

Kỹ thuật: `renderer/clipsrc-core.js` (`compNorm/compWouldLoop/compFreeLayer/compAdd/compSetLayer/compSetClip/compRemove/compPatch/compWhyText`, bản sao khớp `main/clipcomp.js`, test so khớp 4000 + 1500 tổ hợp; `fieldsFor` thêm khoá `comp`); `renderer/clipsrc.js` (`panelComp`, `deps.list`); `renderer/dashboard.js` (nối `list` = mọi clip trong lưới); `renderer/dashboard.src.css` → `dashboard.css`. Test: `scripts/clip-companion-ui-test.js` (mới, vào `check:ui`); cập nhật số tab ở `chroma-tab-ui-test`, `clip-trim-ui-test`, `clipfx-xf-ui-test`, `clipsrc-ui-test`, `clipsrc-core-test`.

### Nguồn camera — dữ liệu clip camera (U10.5a)

Bước nền cho «clip camera» (loại `cam`): làm phần **dữ liệu ở phía main** để U10.5b (cửa sổ Output/Preview thật sự mở camera) và U10.5c (hộp chọn thiết bị) cắm vào. **Chưa có nút hay hộp mới** và chưa có cách tạo clip camera bằng giao diện, nên bạn **chưa thấy khác biệt** trên màn hình (R1, R2). KARAOKE và FULL không đổi.

- **Clip camera trong lưới (`main/clips.js`):** loại mới `cam` = `{ type:'cam', deviceId, label? }`. `deviceId` là mã thiết bị của `enumerateDevices` (chuỗi chữ/số/`_-:.{}@`, tối đa 200 ký tự — sai dạng thì clip bị loại, không ném lỗi). `label` là tên thiết bị để hiển thị (tuỳ chọn, tối đa 60 ký tự); tên clip mặc định lấy từ nhãn, không có thì «Camera». Clip camera **không có file và không có điểm cắt (trim)**; cài đặt nguồn (U8) và clip phát kèm (U10.4) vẫn đi cùng như mọi clip.
- **Không bao giờ «Bị mất» ở main:** main không biết camera còn cắm hay không; chỉ cửa sổ vẽ biết lúc mở thiết bị. Việc báo «Mất camera» làm ở U10.5b/c.
- **Đổi camera tại chỗ:** `clipUpdate` nhận `deviceId` (+ `label`) cho clip camera — giữ id, tên và cài đặt nguồn. `deviceId` hỏng thì giữ thiết bị cũ; đổi máy mà không nói nhãn mới thì nhãn cũ bị bỏ (không hiện sai tên). Với clip loại khác, bản vá thiết bị bị bỏ qua.
- **Cùng thiết bị = cùng nguồn:** kéo cùng một camera vào lưới nhiều lần chỉ dùng lại clip đã có (`ensureSrcs`, `findBySrc`).
- **Lên Bàn LED / SMIX (`main/mixer.js`):** clip camera thành clip kind `cam` = `{ id:'cam:<clip>:<hash thiết bị>', cam:{deviceId}, url:'', audio:false, loop:true }`. Id **đổi khi đổi thiết bị** (cửa sổ mở lại camera) và **giữ nguyên khi cùng thiết bị** (không mở lại). Camera **chỉ lấy hình, không tiếng**. Vùng LED (`zoneId`) và cài đặt nguồn đi cùng; điểm cắt không áp dụng. Giao diện **không tự tạo được** clip camera gửi lên main — chỉ main dựng từ clip trong lưới.
- **Trần số video của SMIX (`main/kmix.js`):** camera **tính như một video** (mở thiết bị + giải mã luồng): lớp thấp giữ chỗ trước, vượt trần thì lớp trên bị «bỏ» và báo; lớp camera ẩn (độ mờ 0) thì tạm dừng và nhả chỗ. Hình tĩnh vẫn không tính.
- **Thư viện → lưới (`main/medialibctl.js`):** mục camera trong «Thư viện Video & Nhóm» nay đổi được thành nguồn clip `cam` (trước đây báo «chưa dùng được»). Màu đơn sắc vẫn chờ U10.6.
- **Điện thoại (`main/server.js`):** clip camera hiện và bấm được như nền động; **dự án**: lưu → mở lại giữ nguyên clip camera (`deviceId` không phải đường dẫn nên «Đóng gói file» bỏ qua nó).
- **Chưa làm / chưa kiểm chứng trên Windows thật:** mở camera thật, quyền camera của Windows, đổi `deviceId` khi cắm sang cổng USB khác (Chromium có thể cấp mã khác — U10.5c sẽ cho «Đổi camera»).

Kỹ thuật: test `scripts/cam-clip-test.js` (đã vào `npm run check`) — kiểm clip hợp lệ/hỏng, lưu trữ + đổi camera, `mixer.camClip`, trần video SMIX, thư viện → lưới, lưu/mở dự án, và các chỗ nối ở `main.js`/`server.js` (kiểm mã nguồn vì test node không chạy Electron).

### Nguồn camera — cửa sổ Output/Preview mở camera thật (U10.5b)

Bước này làm cho **cửa sổ vẽ** (cửa sổ TV/Output, khung Preview, các lớp SMIX) thật sự mở camera khi gặp clip camera của U10.5a. **Vẫn chưa có hộp chọn thiết bị** (U10.5c), nên trên máy bạn chưa thấy nút mới; KARAOKE và FULL không đổi (R1).

- **Mở camera:** clip loại `cam` được vẽ bằng `getUserMedia` với `deviceId` đã lưu (`exact`), **chỉ hình, không xin micro**, không tiếng. Quyền camera đã có sẵn ở `main/perm.js` (chỉ trang cục bộ của app được xin).
- **Trần số video:** lớp camera là một `<video>` sống nên **tính vào trần 4 video** của cửa sổ như video thường (lớp tải sẵn bị đuổi trước khi lớp đang dùng cần chỗ). Camera **không bao giờ được «tải sẵn»** (không mở thiết bị trước giờ lên sóng) — chỉ mở khi lên sóng/soi trước.
- **«Mất camera»:** thiết bị không có/đang bị app khác giữ/bị rút → lớp **vẫn lên sóng** (nền đen) kèm chữ **«Mất camera»** phủ kín lớp (`data-cam="lost"`), **không** bị đuổi và **không** báo lỗi clip. App **thử mở lại mỗi 3 giây** và **ngay khi Windows báo đổi thiết bị** (cắm lại là lên hình, chữ tự biến mất). Cũng xảy ra khi camera đang chạy mà bị rút giữa chừng.
- **Nhả thiết bị:** đổi clip khác, về KARAOKE, hoặc đóng lớp thì luồng camera được **dừng hẳn** (đèn camera tắt) và hẹn giờ thử lại được gỡ — không rò thiết bị.
- **Chưa làm:** chữ «Mất camera» trên **ô lưới/ô Thư viện** (U10.5c). Cửa sổ vẽ đã có móc `onCam(clip, lost)` (và `mx.camState()`) để U10.5c nối vào.
- **Chưa kiểm chứng trên Windows thật:** camera thật, hộp xin quyền của Windows, rút/cắm USB thật (đã thử bằng camera giả của Chromium + giả lập track kết thúc).

Kỹ thuật: `renderer/mixer.js` (`isCam/camOk/camOpen`, nhả ở `dispose`, `camState`, tuỳ chọn `onCam`), `renderer/kmixlayers.js` (chuyền `onCam(layerId, clip, lost)`). Test: `scripts/cam-render-ui-test.js` (mới, vào `check:ui`, chạy Chromium thật với `--use-fake-device-for-media-stream`).

### Nguồn camera — thêm camera vào Thư viện (U10.5c-1)

Bước này cho bạn **thêm camera vào «Thư viện Video & Nhóm»** bằng giao diện. Chỉ có ở FULL/SMIX (KARAOKE không đổi, R1/R15). Việc **kéo mục camera vào ô lưới** đã làm được từ U10.5a (mục camera trong thư viện kéo vào ô như video); chữ «Mất camera» và «Đổi camera» ngay trên ô lưới làm ở U10.5c-2.

- **Cách dùng:** mở «Thư viện Video & Nhóm» → **＋ Thêm ▾ → Thêm camera…**. Hộp liệt kê các camera đang cắm vào máy (có **tên thiết bị**), mặc định tick hết; bỏ tick cái không cần rồi bấm **Thêm đã chọn**. Camera vào **nhóm đang chọn** (đang đứng ở «Tất cả»/«Chưa nhóm» thì vào «Chưa nhóm»). Cắm thêm camera thì bấm **Làm mới** (hộp cũng tự làm mới khi Windows báo đổi thiết bị).
- **Quyền camera:** lần đầu Windows có thể hỏi quyền. Hộp chỉ mở camera **một thoáng** để Windows cho biết tên thiết bị rồi tắt ngay (đèn camera nháy một lần); **không ghi hình, không thu tiếng**. Không có quyền/không có camera thì hộp báo «Không thấy camera nào…» — không báo lỗi.
- **Trùng:** thêm lại cùng một camera thì báo «đã có trong thư viện», không thêm hai lần. Một lần thêm tối đa **8** camera; kho vẫn tối đa 2000 mục.
- **Esc:** đóng hộp camera trước; bấm Esc lần nữa mới đóng cửa sổ thư viện.
- **An toàn (R3):** cửa sổ chỉ gửi lên main **mã thiết bị + tên**; main kiểm lại (mã sai dạng bị bỏ, nhóm lạ bị bỏ, KARAOKE từ chối). **Điện thoại không có đường** tới lệnh này.
- **Chưa kiểm chứng trên Windows thật:** hộp xin quyền camera của Windows và tên camera thật (đã thử bằng camera giả của Chromium).

Kỹ thuật: `main/medialibctl.js` (`addCams`), `main/main.js` (lệnh `mlAddCam` qua `mlDo`), `renderer/medialib.html/.js` (hộp `#camDlg`). Test: `scripts/cam-ui-test.js` (mới, vào `check:ui`), `scripts/cam-clip-test.js` (mục 5b), cập nhật danh sách lệnh ở `medialib-main-test.js` và `medialib-ui-test.js`.

### Nguồn camera — «Mất camera» và «Đổi camera…» trên ô lưới (U10.5c-2)

Bước cuối của nguồn camera (U10.5 xong): ô lưới clip có clip camera giờ **báo khi mất camera** và cho **đổi sang camera khác tại chỗ**. Chỉ có ở FULL/SMIX (KARAOKE không đổi, R1/R15).

- **Ô camera:** hiện biểu tượng 📷 và tên clip. Rê chuột vào ô thấy thêm tên thiết bị.
- **«Mất camera»:** khi thiết bị của ô **không còn** (rút ra, đang bận, Windows chưa cho phép) ô có **viền đỏ + nhãn «Mất camera»** ở góc. Khác «Bị mất» của file: **tên không bị gạch và nút GO vẫn bấm được** — cửa sổ vẽ tự thử mở lại mỗi 3 giây, nên cắm lại là camera chạy lại, nhãn tự biến mất. Nhãn lên theo hai nguồn: (1) cửa sổ vẽ trong app (khung Program/Preview) báo khi clip camera mở không được; (2) app dò danh sách camera của Windows lúc mở app, khi lưới đổi và khi cắm/rút camera. Nếu Windows **chưa cho phép** dùng camera thì danh sách không có mã thiết bị — app **không đoán** (không báo mất oan), chỉ báo khi mở thật không được.
- **Đổi camera…:** bấm **⋯ trên ô camera → Đổi camera…** → chọn trong danh sách (camera đang dùng có dấu ✓; tối đa 8 camera). Clip **giữ nguyên tên, vị trí và Cài đặt nguồn**, chỉ đổi thiết bị; có tác dụng ở lần bấm GO kế tiếp. Chọn lại đúng camera đang dùng thì chỉ báo «đang dùng camera này rồi». Không có camera nào thì báo «Không thấy camera nào» và không mở hộp. Menu ⋯ của clip camera **không có Lặp / Tiếng** (camera luôn chạy liền, không tiếng). Lệnh này **không** có trong ô tìm lệnh Ctrl+K (cần chuột đã trỏ vào clip, giống Đổi mẫu / Đổi hiệu ứng).
- **Cài đặt nguồn (⚙):** loại hiện «Camera»; không có Âm lượng/Lặp/Tiếng/Cắt đoạn (không có nghĩa với camera); vẫn có khung hình, phím tắt, phát kèm.
- **Quyền camera:** hộp «Đổi camera…» mở camera **một thoáng** để Windows cho biết tên thiết bị rồi tắt ngay (đèn camera nháy một lần); không ghi hình, không thu tiếng.
- **Chưa kiểm chứng trên Windows thật:** camera thật (cắm/rút USB, đổi cổng USB làm đổi mã thiết bị, quyền camera của Windows). Đã thử bằng camera giả của Chromium.

Kỹ thuật: `renderer/camgrid-core.js` (mới, logic thuần: ghép id clip Bàn LED về clip lưới, suy «mất» từ enumerateDevices, tên thiết bị), `renderer/dashboard.js` (`camLost`, `camSeen`, `camScan`, `camPickInto`; nhãn trên ô; mục `#clipMCam`), `renderer/ledout.js` (chuyền `onCam`), `renderer/clipsrc-core.js` (nhãn «Camera» + ô nào có nghĩa), `renderer/dashboard.html/.src.css/.css` (nút + `.ledcell.camlost`), `renderer/commands.js` + `palette.js` + `docs/ux-inventory.*` (lệnh `clip-cam`). Main không đổi (đã có «Đổi camera» ở `clipUpdate` từ U10.5a). Test: `scripts/camgrid-core-test.js` (mới, vào `check`), `scripts/cam-grid-ui-test.js` (mới, vào `check:ui`, Chromium thật + camera giả), cập nhật `scripts/clipsrc-core-test.js`.

## U10.6a — Clip màu đơn sắc (dữ liệu)
Lưới clip nhận loại `color` (mã `#rrggbb`). Chưa có nút tạo (U10.6c).

## U10.6b — Vẽ clip màu đơn sắc lên Preview / LED / SMIX
Clip `color` trong lưới giờ **bấm GO được** và hiện thật trên khung Preview, Program, màn LED và lớp SMIX. Chỉ có ở FULL/SMIX (KARAOKE không đổi, R1/R15). Nút **tạo** clip màu và bảng **Browser › Colors** làm ở U10.6c; trước đó clip màu chỉ có khi dự án/dữ liệu đã có sẵn.

- **Ô lưới:** ô **tô đúng màu** của clip, tên «Màu #rrggbb» (đổi tên được như clip khác), chữ trắng có bóng nên đọc được cả trên màu sáng. Không bị coi là «Bị mất».
- **GO / Cut / phím tắt / Tự chạy:** như clip khác. Đang lên sóng thì ô hiện **LIVE**, soi trước thì **PREVIEW**, kể cả khi bạn đổi màu của chính ô đó.
- **Menu ⋯:** chỉ có Cut, đổi tên, xoá (không Lặp, Tiếng, Đổi mẫu/hiệu ứng/camera — màu không có nghĩa với các mục này). **Cài đặt nguồn (⚙)** của màu không có Khung hình, Âm lượng, Lặp, Tiếng, Cắt đoạn, Tách phông; vẫn có Phím tắt và Phát kèm.
- **Cửa sổ vẽ:** một lớp tô kín một màu, hiện ngay (không tải, không giải mã). **Không tính vào trần số video** (không giữ chỗ của video/camera) và không tiêu tốn CPU đáng kể. Mã màu sai dạng bị bỏ (clip không lên sóng, không lỗi).
- **Điện thoại:** thấy và bấm được ô màu (cùng danh sách ô như các loại khác).
- **Thư viện Video & Nhóm:** mục màu trong cửa sổ Thư viện vẫn **chưa kéo vào lưới được** (như đã ghi ở U10.2; mặc định an toàn R9). Muốn tạo clip màu: dùng **Browser › Colors** (U10.6c-1) ở cửa sổ SMIX.
- **Chưa kiểm chứng trên Windows thật:** độ đúng màu trên màn LED/máy chiếu thật (đã thử bằng Chromium).

Kỹ thuật: `main/mixer.js` (`colorClip`, `normColorClip`; id `col:<id ô>:<6 số hex>`), `main/main.js` (`colorLedClip`, `clipPlayable`, `gridLedClip`), `main/server.js` (điện thoại), `renderer/mixer.js` (`isColor`, lớp `.mx-color`, không tính trần video), `renderer/dashboard.js` (tô ô, nhận ô đang chạy, menu ⋯), `renderer/clipsrc-core.js` (trường Cài đặt nguồn), `renderer/kmix.js` (nhãn «Màu»). Test: `scripts/color-render-test.js` (mới, vào `check`), `scripts/color-render-ui-test.js` và `scripts/color-grid-ui-test.js` (mới, vào `check:ui`, Chromium thật).

## U10.6c-1 — Bảng Browser: tab Generators và Colors
Bảng **▦ Browser** của cửa sổ SMIX có thêm 2 tab cạnh **Effects** (Effects dùng y như cũ). Tab **Sources** (camera) và **Files** có từ U10.6c-2 (mục kế tiếp). Chỉ có ở SMIX (KARAOKE/FULL không đổi, R1/R15).

- **Generators:** danh sách các **nền động** có sẵn của app (Sóng màu, Lưới neon, Plasma…), có ô tìm không phân biệt dấu (Escape = xoá chữ). **Colors:** 6 màu đơn sắc (Đen, Trắng, Cam, Đỏ, Xanh lá, Xanh dương) + **ô chọn màu** và nút **Thêm màu này**.
- **Đưa vào ô — 3 cách:** (1) **kéo thả vào một ô** của ma trận (thay clip cũ của ô đó; lớp **khoá** không nhận, không viền gợi ý); (2) **nhấp đúp** hoặc **Enter** trên mục; (3) nút **Thêm màu này**. Cách 2 và 3 đưa vào **ô TRỐNG đầu tiên** của lớp chọn ở ô «Nhấp đúp / Enter đưa vào lớp» (mặc định lớp trên cùng không khoá); lớp hết ô trống thì báo «không còn ô trống», **không ghi đè**.
- **Clip trong lưới:** mục chưa có clip thì app **thêm clip mới vào lưới clip** (ô trống đầu tiên); đã có clip cùng nền động / cùng màu (mã màu không phân biệt hoa/thường) thì **dùng lại**, không tạo bản trùng. Lưới đầy thì báo, không tạo clip thừa; ô không nhận (lớp khoá/ngoài ma trận) thì từ chối **trước** khi tạo clip.
- **An toàn (R3):** cửa sổ chỉ gửi mô tả ngắn `{kind:'fx',id}` hoặc `{kind:'color',hex}`; main kiểm id nền động có thật và mã `#rrggbb` rồi tự đổi thành nguồn clip (tối đa 12 mục, không quá số ô nhận được). Lệnh mới `brwToCell` chỉ chạy ở SMIX, **không** đi qua điện thoại, preload hay kho thư viện, không phát, không đụng nhạc/Output.
- **Chưa kiểm chứng trên Windows thật** (đã thử bằng Chromium + lõi thật của Kmix/Clips).

Kỹ thuật: `renderer/kmixbrowser.js` (tab, danh sách, kéo thả kiểu riêng `application/x-sled-src`), `renderer/kmix.js` (ô nhận kiểu kéo mới), `renderer/kmix.html` (tab + panel `#brwSrc`), `main/main.js` (`brwToCell`; dùng `kmix.cellCheck/cellsFill` + `clips.ensureSrcs` có sẵn). Test: `scripts/browser-main-test.js` (vào `check`), `scripts/browser-panel-ui-test.js` (vào `check:ui`, Chromium thật).

## U10.6c-2 — Bảng Browser: tab Sources và Files (U10.6 hoàn tất)
Bảng ▦ Browser của SMIX nay có đủ 5 tab theo thứ tự: **Effects · Generators · Sources · Colors · Files** (tab hàng thứ hai tự xuống dòng khi bảng hẹp). Chỉ có ở SMIX (KARAOKE/FULL không đổi, R1/R15).

- **Sources (camera):** bấm **Quét camera** để liệt kê camera đang cắm (tối đa 8; lần đầu Windows có thể hỏi quyền camera — app chỉ xin hình, không xin micro). Kéo camera thả vào **một ô**, hoặc nhấp đúp / Enter để đưa vào ô trống đầu tiên của lớp chọn → thành clip camera trong lưới (cùng thiết bị thì dùng lại clip). Không quét tự động để tránh bật đèn camera khi bạn chưa cần.
- **Files:** liệt kê **video và hình trong «Thư viện Video & Nhóm»** (A–Z, có ô tìm không phân biệt dấu). Nút **＋ Nạp video/ảnh…** và **＋ Thư mục…** mở hộp chọn của app và thêm vào Thư viện (không xoá/chép file); **thả file từ Explorer** vào panel Files cũng nạp được (có viền gợi ý; các tab khác không nhận file). Mục **mất file** hiện mờ, không kéo được, nhấp đúp thì báo «File này đã mất — tìm lại trong Thư viện Video & Nhóm».
- **Đưa mục Files vào ô:** kéo thả vào ô (dùng đúng đường kéo từ cửa sổ Thư viện: `mlToCell`, lớp khoá không nhận) hoặc nhấp đúp / Enter → ô trống đầu tiên của lớp chọn. Danh sách tự làm mới khi mở tab, sau khi nạp, và khi bạn quay lại cửa sổ SMIX.
- **An toàn (R3):** `brwToCell` nhận thêm mô tả camera `{kind:'cam',deviceId,label}` — main chỉ nhận `deviceId` đúng dạng (≤ 200 ký tự `A-Z a-z 0-9 _ - : . { } @`), nhãn cắt 60 ký tự. Files chỉ gửi **id mục thư viện** (không đường dẫn) khi đưa vào ô; đường dẫn chỉ đi từ hộp chọn file hoặc thả Explorer (qua `pathFor`) tới `mlAddPaths`/`mlPick` có sẵn. Không đường từ điện thoại.
- **Chưa làm / chưa kiểm chứng trên Windows thật:** quyền camera của Windows và camera thật (test dùng camera giả của Chromium); mục màu trong cửa sổ Thư viện vẫn chưa kéo vào lưới (dùng Colors).

Kỹ thuật: `renderer/kmixbrowser.js`, `renderer/kmix.html` (hàng nút Quét camera / Nạp file), `main/main.js` (`brwToCell` nhận `cam`). Test: `scripts/browser-panel-ui-test.js` (mở rộng: 5 tab, camera giả, Files, thả Explorer), `scripts/browser-main-test.js`, `scripts/u10-doc-test.js` (mới, vào `check`).

## U11 — LED FX lớn (lớp phủ lên Program)

### Lớp phủ trên Program — phần nền (U11.1)
- **Là gì:** một tầng hiệu ứng chuyển động (cánh hoa, hoa anh đào, trái tim…) chạy **đè lên** hình đang chiếu ra LED, độc lập với clip: đổi clip, đổi mẫu cưới, chạy SMIX thì hiệu ứng vẫn chạy tiếp. Nền **trong suốt** nên hình bên dưới vẫn thấy.
- **Tầng:** trên clip / Template / SMIX / Phát lại; **dưới** FTB, Stinger, hiệu ứng cổ vũ và chữ chạy. **Blackout, Màn chờ, Test pattern** che lớp phủ và tạm dừng vẽ (không tốn máy); bỏ che thì chạy tiếp.
- **Lệnh (ở main, chỉ cửa sổ máy tính gọi được — điện thoại không có đường vào):** `fxovOn(id, {density, speed, color})` bật **một** hiệu ứng (bật cái khác = thay) · `fxovSet({...})` đổi mật độ/tốc độ/màu tại chỗ · `fxovOff()` tắt · `fxovGet()` · `fxovList()`. Mật độ 0,25…2 (60 hạt × mật độ, trần 120), tốc độ 0,2…3, màu `#rrggbb`; giá trị lạ tự ép về khoảng an toàn.
- **Hiệu ứng phủ được ở bước này:** 3 hiệu ứng hạt có sẵn (Cánh hoa hồng rơi, Hoa anh đào, Trái tim bay) vẽ ở chế độ nền trong suốt. Các nền đục (Sóng màu, Lưới neon, Plasma, Aurora, Sao) **không** phủ được. Kho mẫu lớn và bảng chọn **LED FX** làm ở U11.2–U11.3; ở U11.1 chưa có nút trên giao diện.
- **Xem trước:** khung Program ở cửa sổ điều khiển hiện **cùng** hiệu ứng (vẽ 15 khung/giây cho nhẹ); màn LED vẽ tối đa 30 khung/giây. Cửa sổ bị ẩn/thu nhỏ thì không vẽ.
- **KARAOKE:** không bật được; chuyển sang KARAOKE thì lớp phủ **tự tắt** (giao diện KARAOKE giữ y như cũ).
- **Không lưu:** lớp phủ không nằm trong dự án và không bị «Về mặc định» đụng tới; tắt app là tắt, mở lại không tự phủ lên LED (an toàn khi mở máy giữa buổi).
- **Không đụng nhạc**, hàng đợi, Bàn LED, SMIX.
- Test: `fxov-core-test.js`, `fxov-main-test.js` (trong `check`), `fxov-ui-test.js` (trong `check:ui`, chứng minh có chuyển động bằng 3 khung cách 400 ms).

### Động cơ hạt theo dữ liệu (U11.2)
- Mỗi hiệu ứng hạt là **một bảng thông số** (không cần viết mã vẽ): `sprite` (cánh hoa · tim · sao · bông tuyết · bokeh · kim tuyến · bóng bay · đèn lồng · nhẫn · nốt nhạc · bong bóng · lấp lánh; từ U11.4 thêm chuông · bướm · hoa sen · hoa năm cánh · mảnh giấy pháo; từ U11.5 thêm hoa mai/đào · bao lì xì · hộp quà · trăng · đồng xu · vòng sáng · pháo; từ U11.6 thêm tia sáng · laser · quả cầu disco · đèn rọi · thanh equalizer · gợn sóng · tia tâm; từ U11.7a thêm quầng sáng · vệt sáng · loé sáng ống kính; từ U11.8a thêm mặt cười · dải ruy băng; từ U11.8b thêm cột chữ số · radar · ô lưới · điểm ảnh · lục giác · mặt trời synthwave), `count` (≤ 300), `size`, `speed`, `dir` (rơi xuống / bay lên / trôi trái / trôi phải / lơ lửng), `gravity`, `wobble` (lắc), `spin` (xoay), `tumble` (lật mặt), `twinkle` (nhấp nháy), `fade` (mờ ở mép), `opacity`, `glow` (quầng sáng), `blend` (thường / cộng sáng / screen), `palette` (tối đa 6 màu).
- **Bảy trường tuỳ chọn từ U11.6** (thiếu = như cũ, mẫu cũ không đổi): `stretch` (kéo dài sprite theo chiều dọc, 0,2–12), `zoom` (nhân kích thước đều hai chiều, 1–6), `pulse` (co giãn theo nhịp riêng của mẫu, 0–1), `rate` (tần số nhịp riêng/quét, 0,2–6), `axis` (`both` co cả hai chiều · `y` chỉ co chiều cao), `swing` (biên độ quét qua lại quanh gốc sprite, 0–1,5 rad), `row` (xếp hạt thành hàng: `top` mép trên · `bottom` mép dưới, sprite neo ở đáy · `middle` giữa · `center` dồn về tâm). Giá trị lạ cũng tự ép về an toàn.
- **Một trường tuỳ chọn từ U11.7a** (thiếu/hỏng = như cũ): `angle` (-3,2…3,2 rad) — góc cố định của sprite thay cho góc ngẫu nhiên; vệt sáng lướt ngang dùng 1,57 để xoay sprite dọc thành nằm ngang, 0 = đứng thẳng.
- **Một trường tuỳ chọn từ U11.7b** (thiếu/hỏng = như cũ): `drift` (-1,5…1,5) — độ xiên khi hạt rơi/bay lên (dir `down`/`up`): mỗi đơn vị đi dọc thì đi ngang thêm chừng ấy; hạt ra mép bên thì sinh lại ở mép đối diện. Sprite dọc (giọt mưa, sao băng) muốn nằm theo hướng rơi thì đặt `angle` = -atan(drift). 6 sprite mới: giọt mưa · lá · sao băng · mảng sương · tia chớp · thiên hà.
- Giá trị lạ tự ép về an toàn. Toàn bộ hạt trên màn **không quá 300** (mật độ × số hạt), vẽ ≤ 30 khung/giây, cửa sổ ẩn thì không vẽ, lỗi liên tiếp thì tự dừng.
- Sprite vẽ **một lần** cho mỗi màu rồi chỉ chép lên khung (quầng sáng vẽ sẵn, không dùng đổ bóng mỗi khung) để chạy nhẹ trên card đồ hoạ tích hợp.
- Bảng màu: mẫu có bảng màu riêng thì dùng màu của mẫu; chọn «tô theo màu» (U11.3) thì tô lại theo màu bạn chọn.
- Ở bước U11.2 chưa có mẫu mới — các lô mẫu (Cưới, Lễ Tết, Sân khấu…) thêm từ U11.4.
- Test: `fx-particles-test.js` (trong `check`), `fx-particles-ui-test.js` (trong `check:ui`: 12 sprite × 300 hạt, đo FPS ≥ 25 và có chuyển động).

### Lô LED Effect «Cưới» — 30 mẫu (U11.4)
- Mở **✨ LED FX → tab «LED Effect» → chip «Cưới»**: có **33 ô** (3 mẫu cũ: Cánh hoa hồng rơi, Hoa anh đào, Trái tim bay + **30 mẫu mới**). Ô xem trước chạy thật; bấm hoặc kéo thả vào khung Program để phủ lên LED.
- 30 mẫu mới (tự thiết kế): **cánh hoa** (hồng phấn, trắng, anh đào bay ngang, đỏ nhung, champagne) · **tim** (hồng bay lên, mưa tim đỏ, lơ lửng lấp lánh, vàng ánh kim, hồng–đỏ–trắng) · **nhẫn** (vàng rơi, lơ lửng) · **chuông** (cưới rơi, bạc bay lên) · **bướm** (hồng, vàng, xanh) · **đèn lồng** (giấy bay lên, đỏ cưới) · **bụi sáng** (bụi vàng lấp lánh, bụi sao bạc, sao vàng rơi, bokeh vàng ấm, bokeh hồng) · **bong bóng** (xà phòng, gợn bong bóng) · **pháo giấy** (tim, kim tuyến) · **hoa** (sen nổi, hoa năm cánh rơi).
- Mỗi mẫu có màu riêng của nó; muốn đổi thì chọn ô màu rồi bấm «Màu của mẫu» để quay lại. **Mật độ** kéo 0,25–2 (tối đa 300 hạt toàn màn) và **Tốc độ** chỉnh được khi đang phủ.
- Có 5 sprite mới trong động cơ hạt (chuông, bướm, hoa sen, hoa năm cánh, mảnh giấy pháo). Mẫu của lô nằm trong `renderer/fx-lot-cuoi.js` (dữ liệu thuần); main đăng ký cùng file này để kiểm id khi phủ.
- **Hộp chọn «nền động» của clip:** lúc làm bước này vẫn 8 mục như cũ; **từ U11.12a mọi mẫu LED Effect làm clip nền được (209 mục)** — xem «LED FX lớn — tổng kết (U11.12b)».
- Không lưu vào dự án, điện thoại không có đường vào, KARAOKE không dùng được (như U11.1).
- Test: `fx-lot-cuoi-test.js` (trong `check`: đủ 30 mẫu hợp lệ/không trùng, chạy 1 giây ở 3 mật độ, các khung phải **khác nhau**, nhẹ ≤ 8 ms/khung, qua được lớp phủ main), `fx-lot-cuoi-ui-test.js` (trong `check:ui`, Chromium thật: mỗi mẫu FPS ≥ 25, có chuyển động qua 3 khung cách 400 ms, nền trong suốt).

### Lô LED Effect «Lễ Tết» — 30 mẫu (U11.5)
- Mở **✨ LED FX → tab «LED Effect» → chip «Lễ Tết»**: có **30 ô**, mỗi ô xem trước chạy thật; bấm hoặc kéo thả vào khung Program để phủ lên LED.
- 30 mẫu (tự thiết kế): **mai/đào** (mai vàng rơi, mai bay trong gió, mai lung linh, đào hồng rơi, đào bay ngang, mưa cánh đào) · **pháo giấy** (đỏ vàng, vàng kim, sao đỏ vàng) · **đèn lồng** (đỏ bay lên, vàng lơ lửng, mưa đèn lồng đỏ vàng) · **lì xì & xu** (bao lì xì rơi, lì xì bay lên, mưa xu vàng, xu vàng lấp lánh) · **vòng nhịp** (vòng sáng đỏ, vòng nhịp vàng, vòng nhịp đỏ vàng bay lên) · **trăng rằm / Trung thu** (trăng rằm lơ lửng, trăng vàng bay lên, sao đêm trăng rằm, đèn lồng Trung thu) · **Giáng sinh** (tuyết, bão tuyết bay ngang, chuông rơi, hộp quà rơi, sao lấp lánh) · **giao thừa** (pháo rơi, kim tuyến bay lên).
- «Vòng nhịp» ở đây là vòng sáng nhấp nháy/trôi chậm, **chưa** chạy theo nhịp nhạc; chạy theo nhịp BPM của SMIX **chưa làm** (lô «Sân khấu» U11.6 cũng dùng nhịp riêng của mẫu).
- Có 7 sprite mới trong động cơ hạt (hoa mai/đào, bao lì xì, hộp quà, trăng, đồng xu, vòng sáng, pháo). Mẫu của lô nằm trong `renderer/fx-lot-letet.js` (dữ liệu thuần); main đăng ký cùng file này để kiểm id khi phủ.
- **Hộp chọn «nền động» của clip:** lúc làm bước này vẫn 8 mục; **từ U11.12a mẫu này đã có trong hộp (209 mục)** — xem «LED FX lớn — tổng kết (U11.12b)». Không lưu vào dự án, điện thoại không có đường vào, KARAOKE không dùng được.
- Test: `fx-lot-letet-test.js` (trong `check`: 30 mẫu hợp lệ/không trùng, sống chung với lô Cưới, chạy 1 giây ở 3 mật độ, khung phải **khác nhau**, ≤ 8 ms/khung, qua lớp phủ main), `fx-lot-letet-ui-test.js` (trong `check:ui`, Chromium thật: FPS ≥ 25, có chuyển động, nền trong suốt).

### Lô LED Effect «Sân khấu» — 30 mẫu (U11.6)
- Mở **✨ LED FX → tab «LED Effect» → chip «Sân khấu»**: có **30 ô**, mỗi ô xem trước chạy thật; bấm hoặc kéo thả vào khung Program để phủ lên LED.
- 30 mẫu (tự thiết kế): **tia sáng quét** (trắng, xanh dương, đỏ hồng, vàng ấm, bảy sắc — treo từ mép trên, quét qua lại) · **laser** (xanh lá quét, đỏ quét nhanh, tím xoay tâm, nhiều màu xoay, lưới nhấp nháy) · **đèn disco** (quả cầu lơ lửng, mưa quả cầu, sao nhấp nháy, bokeh sàn nhảy) · **moving head** (trắng, đa sắc, quét nhanh, cặp đèn rọi chéo ấm) · **tia tâm** (vàng xoay, đỏ hồng, cầu vồng, nhịp thở) · **equalizer** (xanh lá, cầu vồng, hồng tím, đỏ vàng cao — thanh đứng ở mép dưới, chỉ co chiều cao) · **vòng nhịp** (trắng, đa sắc) · **gợn sóng** (xanh ngọc, hồng tím).
- **Về «nhịp» — đọc kỹ:** equalizer, vòng nhịp, gợn sóng và tia tâm «thở» chạy theo **nhịp riêng của từng mẫu** (chỉnh nhanh/chậm bằng thanh **Tốc độ**). Chúng **không bám nhịp BPM của SMIX** và **không nghe được âm thanh** đang phát (app không đọc được âm thanh của YouTube hay của máy), nên thanh equalizer chỉ là hình minh hoạ chuyển động, không phải đo âm thật. Nối nhịp BPM thật vào lớp phủ là một bước riêng (chưa làm).
- Có 7 sprite mới trong động cơ hạt (tia sáng, laser, quả cầu disco, đèn rọi, thanh equalizer, gợn sóng, tia tâm) và 7 trường tuỳ chọn mới (xem mục động cơ hạt ở trên). Mẫu của lô nằm trong `renderer/fx-lot-sankhau.js` (dữ liệu thuần); main đăng ký cùng file này để kiểm id khi phủ.
- Mẫu có tia/đèn rọi/laser chiếm nhiều diện tích màn: dùng thanh **Mật độ** kéo xuống nếu thấy quá rối; cộng sáng nhiều tầng có thể làm vùng giữa màn sáng hơn bình thường trên LED.
- **Hộp chọn «nền động» của clip:** lúc làm bước này vẫn 8 mục; **từ U11.12a mẫu này đã có trong hộp (209 mục)** — xem «LED FX lớn — tổng kết (U11.12b)». Không lưu vào dự án, điện thoại không có đường vào, KARAOKE không dùng được.
- Test: `fx-lot-sankhau-test.js` (trong `check`: 30 mẫu hợp lệ/không trùng, 7 trường mới ép khoảng và có tác dụng thật, sống chung với hai lô trước, chạy 1 giây ở 3 mật độ, khung phải **khác nhau**, ≤ 8 ms/khung, qua lớp phủ main), `fx-lot-sankhau-ui-test.js` (trong `check:ui`, Chromium thật: FPS ≥ 25, có chuyển động, nền trong suốt).

### Lô LED Effect «Ánh sáng» — 30 mẫu (U11.7a)
- Mở **✨ LED FX → tab «LED Effect» → chip «Ánh sáng»**: có **30 ô**, mỗi ô xem trước chạy thật; bấm hoặc kéo thả vào khung Program để phủ lên LED.
- 30 mẫu (tự thiết kế): **quầng sáng** ×6 (vàng nổi lên, trắng thở, xanh biển trôi ngang, hồng đào rơi nhẹ, tím mơ thở, nhiều màu trôi) · **vệt sáng** ×6 (trắng lướt ngang, vàng kim lướt, xanh băng lướt ngược, hồng chéo, vàng rơi nhanh, cam bay lên) · **bokeh** ×5 (vàng ấm, trắng, xanh lam, hồng pastel to, nhiều màu lấp lánh) · **lấp lánh** ×5 (vàng kim, bạc, xanh băng, hồng ngọt, sao nhiều màu) · **bụi sáng** ×4 (vàng bay lên, trắng trôi ngang, xanh lơ lửng, hồng rơi chậm) · **loé sáng ống kính** ×2 (vàng, xanh trắng lướt qua) · **tia nắng ấm buổi sớm** · **vòng sáng lan toả**.
- Có 3 sprite mới trong động cơ hạt (quầng sáng mềm, vệt sáng, loé sáng ống kính) và 1 trường tuỳ chọn mới `angle` (xem mục động cơ hạt ở trên). Mẫu của lô nằm trong `renderer/fx-lot-anhsang.js` (dữ liệu thuần); main đăng ký cùng file này để kiểm id khi phủ.
- Mẫu nào cũng chỉ là **lớp phủ trong suốt chuyển động**, không có mẫu tĩnh. Quầng sáng, bokeh và tia nắng cộng sáng nhiều tầng: nếu LED bị chói thì kéo thanh **Mật độ** xuống; «Tia nắng ấm buổi sớm» đã để rất mờ vì nhiều tia chồng lên nhau ở giữa màn.
- **Hộp chọn «nền động» của clip:** lúc làm bước này vẫn 8 mục; **từ U11.12a mẫu này đã có trong hộp (209 mục)** — xem «LED FX lớn — tổng kết (U11.12b)». Không lưu vào dự án, điện thoại không có đường vào, KARAOKE không dùng được.
- Test: `fx-lot-anhsang-test.js` (trong `check`: 30 mẫu hợp lệ/không trùng, `angle` ép khoảng và có tác dụng thật, sống chung với ba lô trước, chạy 1 giây ở 3 mật độ, khung phải **khác nhau**, ≤ 8 ms/khung, qua lớp phủ main), `fx-lot-anhsang-ui-test.js` (trong `check:ui`, Chromium thật: FPS ≥ 25, có chuyển động, nền trong suốt).

### Lô LED Effect «Thiên nhiên» — 30 mẫu (U11.7b)
- Mở **✨ LED FX → tab «LED Effect» → chip «Thiên nhiên»**: có **30 ô**, mỗi ô xem trước chạy thật; bấm hoặc kéo thả vào khung Program để phủ lên LED.
- 30 mẫu (tự thiết kế): **mưa** ×5 (xanh rơi thẳng, nặng hạt xéo, bạc lấp lánh nhẹ, phùn li ti, đêm xanh tím xéo) · **tuyết** ×4 (rơi nhẹ, bão tuyết thổi ngang, lấp lánh xanh băng, bông to rơi chậm) · **lá rơi** ×4 (vàng, đỏ phong, xanh non bay ngang, thu nhiều màu cuốn) · **sao băng** ×4 (trắng, vàng kim, xanh lam ngược chiều, mưa sao băng nhiều màu) · **sương mù** ×3 (trắng trôi, xanh đêm trôi ngược, hồng tím lơ lửng) · **tia chớp** ×3 (trắng xanh, tím điện, vàng cam) · **sao bay** ×3 (nhiều màu, vàng lên trời, xanh băng trôi ngang) · **thiên hà** ×4 (xoáy tím, xoáy xanh lam, xoáy vàng hồng, bụi sao lấp lánh).
- Có 6 sprite mới trong động cơ hạt (giọt mưa, lá, sao băng, mảng sương, tia chớp, thiên hà xoáy) và 1 trường tuỳ chọn mới `drift` (độ xiên khi hạt rơi/bay lên: mưa xéo, sao băng chéo; thiếu = 0 = như cũ). Mẫu của lô nằm trong `renderer/fx-lot-thiennhien.js` (dữ liệu thuần); main đăng ký cùng file này để kiểm id khi phủ.
- Mẫu nào cũng chỉ là **lớp phủ trong suốt chuyển động**, không có mẫu tĩnh. **Tia chớp chỉ nhấp nháy mượt** (mỗi tia dưới 1 lần/giây, không chớp gắt); hiệu ứng chớp mạnh nằm ở nhóm «Hiệu ứng màn» (U11.10, có giới hạn ≤ 3 lần/giây). Sương mù, thiên hà cộng sáng nhiều tầng: nếu LED bị chói thì kéo thanh **Mật độ** xuống.
- **Hộp chọn «nền động» của clip:** lúc làm bước này vẫn 8 mục; **từ U11.12a mẫu này đã có trong hộp (209 mục)** — xem «LED FX lớn — tổng kết (U11.12b)». Không lưu vào dự án, điện thoại không có đường vào, KARAOKE không dùng được.
- Test: `fx-lot-thiennhien-test.js` (trong `check`: 30 mẫu hợp lệ/không trùng, `drift` ép khoảng và có tác dụng thật, sống chung với bốn lô trước, chạy 1 giây ở 3 mật độ, khung phải **khác nhau**, ≤ 8 ms/khung, tia chớp mượt, qua lớp phủ main), `fx-lot-thiennhien-ui-test.js` (trong `check:ui`, Chromium thật: FPS ≥ 25, có chuyển động, nền trong suốt).

### Lô LED Effect «Vui nhộn» — 28 mẫu (U11.8a)
- Mở **✨ LED FX → tab «LED Effect» → chip «Vui nhộn»**: có **28 ô**, mỗi ô xem trước chạy thật; bấm hoặc kéo thả vào khung Program để phủ lên LED.
- 28 mẫu (tự thiết kế): **kim tuyến** ×5 (vàng bạc, cầu vồng, hồng tím, xanh băng lấp lánh, mưa kim tuyến đồng rơi nhanh) · **bóng bay** ×5 (nhiều màu, đỏ hồng, xanh trời, vàng cam, bóng to lơ lửng chậm) · **nốt nhạc** ×4 (nhiều màu bay lên, vàng kim, xanh trôi ngang, hồng tím nhảy múa) · **sao rơi sắc màu** ×4 (nhiều sắc màu, mưa sao vàng nhỏ dày, xanh hồng lấp lánh, sao to xoay rơi chậm) · **bong bóng xà phòng** ×3 · **pháo giấy** ×3 (nhiều màu rơi, mưa vàng kim, neon thổi ngang) · **mặt cười** ×2 (bay lên, mưa nhiều màu) · **ruy băng** ×2 (xoắn nhiều màu rơi, vàng đỏ lễ hội).
- Có 2 sprite mới trong động cơ hạt (mặt cười, dải ruy băng xoắn → 42 sprite). Không thêm trường thông số mới. Bóng bay và nốt nhạc bay lên và đung đưa (`swing`), không xoay tròn.
- Lô **không dùng lại `reactions.js`**: đó là hiệu ứng «bắn một lần» điều khiển từ điện thoại; lô này là lớp phủ chạy liên tục theo bảng thông số nên dùng chung động cơ hạt cho nhẹ và đồng bộ với các lô khác. Mẫu của lô nằm trong `renderer/fx-lot-vuinhon.js` (dữ liệu thuần).
- Mẫu nào cũng chỉ là **lớp phủ trong suốt chuyển động**, không có mẫu tĩnh. Kim tuyến và sao cộng sáng nhiều tầng: nếu LED bị chói thì kéo thanh **Mật độ** xuống.
- **Hộp chọn «nền động» của clip:** lúc làm bước này vẫn 8 mục; **từ U11.12a mẫu này đã có trong hộp (209 mục)** — xem «LED FX lớn — tổng kết (U11.12b)». Không lưu vào dự án, điện thoại không có đường vào, KARAOKE không dùng được.
- Test: `fx-lot-vuinhon-test.js` (trong `check`: 28 mẫu hợp lệ/không trùng, 2 sprite mới vẽ được ở mọi màu, bóng bay đi lên và đung đưa thật, sống chung với năm lô trước, chạy 1 giây ở 3 mật độ, khung phải **khác nhau**, ≤ 8 ms/khung, qua lớp phủ main), `fx-lot-vuinhon-ui-test.js` (trong `check:ui`, Chromium thật: FPS ≥ 25, có chuyển động, nền trong suốt).

### Lô LED Effect «Công nghệ» — 23 mẫu (U11.8b)
- Mở **✨ LED FX → tab «LED Effect» → chip «Công nghệ»**: có **23 ô**, mỗi ô xem trước chạy thật; bấm hoặc kéo thả vào khung Program để phủ lên LED.
- 23 mẫu (tự thiết kế): **synthwave** ×4 (mặt trời hồng cam lơ lửng, lưới tím rơi, sao neon trôi ngang, vệt neon chạy ngang) · **radar** ×3 (quét xanh lục, quét cam hổ phách, sonar gợn sóng xanh lam) · **mưa số** ×4 (ma trận xanh lục, xanh lam lạnh, đỏ cảnh báo, tím neon chậm) · **laser lưới** ×4 (xanh lục quét dọc, đỏ quét ngang, hồng cyan quét chéo, lưới xanh lam nhấp nháy) · **hạt dữ liệu** ×4 (xanh bay lên, cam trôi ngang, ô nhị phân nhấp nháy tím, mưa điểm ảnh trắng xanh) · **lục giác** ×4 (xanh lơ lửng, tím xoay chậm, vàng bay lên, mưa đỏ cam).
- Có 6 sprite mới trong động cơ hạt (cột chữ số, radar, ô lưới, điểm ảnh, lục giác, mặt trời synthwave → 48 sprite). Không thêm trường thông số mới. Radar «quét» nhờ `spin` (xoay đều); mưa số là cột 4 ký tự, đầu sáng ở dưới.
- Số hạt tối thiểu của động cơ là 10 nên radar, mặt trời, sonar chạy 10 cái nhỏ hơn bản vẽ ban đầu; muốn thưa hơn thì kéo thanh **Mật độ** xuống. **Không nghe âm thanh, không bám nhịp BPM.**
- Mẫu nào cũng chỉ là **lớp phủ trong suốt chuyển động**, không có mẫu tĩnh. Mẫu cộng sáng nhiều tầng (laser, lưới, radar): nếu LED bị chói thì kéo thanh **Mật độ** xuống. Mẫu của lô nằm trong `renderer/fx-lot-congnghe.js` (dữ liệu thuần).
- **Hộp chọn «nền động» của clip:** lúc làm bước này vẫn 8 mục; **từ U11.12a mẫu này đã có trong hộp (209 mục)** — xem «LED FX lớn — tổng kết (U11.12b)». Không lưu vào dự án, điện thoại không có đường vào, KARAOKE không dùng được.
- Test: `fx-lot-congnghe-test.js` (trong `check`: 23 mẫu hợp lệ/không trùng, 6 sprite mới vẽ được ở mọi màu, radar quay và mưa số rơi thật, sống chung với sáu lô trước, chạy 1 giây ở 3 mật độ, khung phải **khác nhau**, ≤ 8 ms/khung, qua lớp phủ main), `fx-lot-congnghe-ui-test.js` (trong `check:ui`, Chromium thật: FPS ≥ 25, có chuyển động, nền trong suốt).

### LED viền — 30 mẫu (U11.9)
- Mở **✨ LED FX → tab «LED viền»**: có **30 ô**, mỗi ô xem trước chạy thật (khung ánh sáng quanh mép); bấm hoặc kéo thả vào khung Program để phủ lên LED. Chip nhóm (Cưới, Lễ Tết, Sân khấu, Ánh sáng, Thiên nhiên, Vui nhộn, Công nghệ) lọc trong tab này.
- **Lớp viền là một lớp riêng, chạy CÙNG LÚC với một mẫu ở tab «LED Effect»** (ví dụ cánh hoa rơi + viền vàng ấm). Bật/tắt viền không đụng LED Effect và ngược lại. Nút phía dưới bảng đổi nhãn theo tab: «Tắt hiệu ứng» (LED Effect) / «Tắt viền». Dòng trạng thái hiện «Đang chạy: … · Viền: …». Viền nằm **trên** LED Effect, **dưới** FTB/Stinger/hiệu ứng cổ vũ; Blackout, Màn chờ, Test che cả hai lớp. Sang KARAOKE cả hai lớp tự tắt, nút LED FX ẩn.
- 30 mẫu (tự thiết kế): **đuổi đèn** ×5 (vàng ấm, trắng lấp lánh, hồng ngược chiều, đỏ vàng xen kẽ, xanh neon) · **sao chổi** ×3 (lam, hồng ngược chiều, vàng kim) · **hai tia gặp nhau** ×3 (tím hồng, cam đỏ, xanh lá) · **thở** ×4 (vàng ấm, hồng phấn, xanh lơ, trắng ấm) · **góc loé** ×3 (vàng, tím hồng, xanh điện) · **viền sáng** ×3 (viền vàng ấm, viền hồng, viền trắng lạnh) · **dải chuyển màu** ×3 (cầu vồng, hoàng hôn, đại dương) · **đèn chạy** ×2 (vàng, hồng xanh) · **đèn dây nhấp nháy** ×3 (vàng ấm, nhiều màu, trắng) · **sóng sáng** ×1 (tím hồng).
- **Thanh trong bảng khi ở tab «LED viền»:** **Tốc độ** (viền chạy nhanh/chậm) và **Màu** (chọn màu khác màu của mẫu thì viền đổi sang 3 sắc quanh màu đó; «Màu của mẫu» trả lại). **Mật độ không dùng** (thanh mờ đi). Tốc độ chỉ làm viền **chạy** nhanh hơn; nhịp thở/loé/nhấp nháy luôn giữ ≤ 2 lần/giây.
- **An toàn chớp:** nhịp thở, loé, nhấp nháy của mọi mẫu ≤ 2 lần/giây (động cơ ép trần, kể cả khi kéo Tốc độ ×3); test đo độ sáng **toàn viền** ở Tốc độ ×0,2 / ×1 / ×3 và đòi ≤ 3 lần/giây (đo được tối đa ~2 lần/giây). Mẫu «đèn chạy», «đuổi đèn» là các đoạn sáng **dịch chuyển** quanh viền chứ không chớp cả viền. Vẫn nên tránh để mẫu nhấp nháy lâu trước khán giả nhạy sáng.
- **Viền bám khung Output** (đúng W×H đang đặt ở Output; Map LED cắt/xoay cả khung nên viền đi theo vùng đó). Viền chỉ vẽ ở mép: phần giữa khung hoàn toàn trong suốt nên hình bên dưới vẫn thấy. Độ dày 2,4–4 % cạnh ngắn của khung (+ quầng sáng mờ toả vào trong).
- Mỗi mẫu là **một bảng thông số** (JSON) cho động cơ `renderer/fx-border.js`; mẫu nằm ở `renderer/fx-lot-vien.js`. Thông số: `mode` (`chase` · `comet` · `split` · `breathe` · `corner` · `solid` · `flow` · `dash` · `twinkle` · `wave`), `thick` (0,012…0,08), `count` (1…48), `len` (0,05…1), `speed` (0…1,2 vòng/giây), `dir` (`cw`/`ccw`), `glow` (0…1), `rate` (0,1…2 lần/giây), `depth` (0…1), `opacity` (0,2…1), `blend` (`add`/`normal`), `palette` (1…6 màu). Giá trị lạ tự ép về khoảng an toàn.
- Vẽ ở độ phân giải thấp (480×270, ≤ 30 khung/giây, ~480 ô quanh chu vi, không dùng shadowBlur), cửa sổ ẩn thì không vẽ, lỗi 3 khung liền thì tự dừng. **Không nghe âm thanh, không bám BPM.**
- **Không làm clip nền** (mẫu viền chỉ có nghĩa khi phủ lên hình khác; hộp «nền động» của clip vẫn từ chối chúng). Không lưu vào dự án (tắt app là mất, mở lại không tự phủ), điện thoại không có đường vào (R3).
- Lệnh mới (chỉ cửa sổ máy tính): `fxbdGet` · `fxbdOn(id, {speed?, color?})` · `fxbdSet(opts)` · `fxbdOff`; gói `fxbd` gửi tới cửa sổ TV và khung Program. `fxovOn` từ chối mẫu viền (`why:'fx'`), `fxbdOn` từ chối mẫu thường.
- Test: `fx-border-test.js` (trong `check`: spec ép an toàn, 30 mẫu hợp lệ/không trùng, đủ 10 kiểu, đăng ký đúng tab, chạy 60 khung — khung liền nhau **khác nhau**, mọi nét sát mép, ≤ 8 ms/khung, đo chớp toàn viền ≤ 3 lần/giây ở 3 mức Tốc độ, hai lớp tách riêng, nối dây main/TV/Program/bảng), `fx-border-ui-test.js` (trong `check:ui`, Chromium thật: 30 mẫu FPS ≥ 25, có chuyển động, nền trong suốt, **giữa khung trống**, chạy cùng LED Effect, Blackout/Màn chờ/Test che cả hai lớp).

### Hiệu ứng màn — 30 mẫu (U11.10) và CẢNH BÁO NGƯỜI NHẠY SÁNG
- **✨ LED FX → tab «Hiệu ứng màn»:** 30 ô xem trước chạy thật. Đây là **lớp thứ ba** (`fxsc`), chạy **cùng lúc** với một mẫu LED Effect và một mẫu LED viền (nút dưới bảng đổi nhãn theo tab: «Tắt hiệu ứng màn»; dòng trạng thái «Đang chạy: … · Viền: … · Màn: …»). Thứ tự chồng: LED Effect → viền → hiệu ứng màn → FTB/Stinger/cổ vũ. Blackout, Màn chờ, Test che cả ba lớp; sang KARAOKE cả ba tự tắt.
- 30 mẫu = 10 kiểu × 3: **loé sáng** (trắng, vàng kim, đổi màu mỗi nhịp) · **tối viền thở** (đỏ, tím, quầng vàng ấm) · **glitch** (lam hồng, xanh lá, đỏ trắng) · **quét dòng** (xanh, radar xanh lá, vàng chậm) · **chuyển sắc** (hoàng hôn, đại dương, cầu vồng) · **sóng xung** (trắng, hồng tim, lam điện) · **tia sáng xoay** (vàng, nhiều màu, trắng lấp lánh) · **đèn quét** (trắng, vàng ngược chiều, đổi màu) · **lệch màu** (đỏ xanh, hồng lục, vàng tím) · **tia tụ** (trắng, vàng kim, lam điện).
- **Đây là LỚP PHỦ ánh sáng:** không phóng to, không rung, không dịch chuyển chính hình Program bên dưới (cảm giác «rung / zoom nhịp» được diễn bằng glitch, sóng xung, tia tụ). Thanh **Tốc độ** làm hình chạy nhanh hơn, **Màu** thay bảng màu của mẫu bằng một màu bạn chọn, **Mật độ không dùng**.
- **⚠ CẢNH BÁO NGƯỜI NHẠY SÁNG (động kinh nhạy sáng):** hiệu ứng loé/nhấp nháy có thể gây co giật ở một số người. App đã chặn cứng, mẫu nào cũng không vượt được: (1) **độ sáng THÊM tối đa 0,35** (mọi nét vẽ có alpha ≤ 0,35, kể cả chỗ nét chồng nhau — đo ở từng điểm ảnh trong Chromium thật, tối đa ≤ 0,35·255); (2) **xung loé ≤ 2,5 lần/giây** (< 3), kéo Tốc độ ×3 cũng **không** làm xung nhanh hơn; sóng xung có số vòng × nhịp ≤ 3/giây; (3) **không có nhiễu ngẫu nhiên đổi từng khung** (glitch giữ nguyên hình trong một xung, chỉ tắt dần); (4) không có kiểu đỏ–xanh đảo qua lại toàn khung. Tuy vậy: **hỏi trước khi diễn** nếu có khán giả/nghệ sĩ nhạy sáng, tránh bật loé/glitch liên tục nhiều phút, tránh dùng cùng ánh sáng sân khấu strobe, và luôn có thể bấm «Tắt hiệu ứng màn» hoặc Blackout. Test `fx-screen-test.js` đo số lần lên-xuống của độ sáng trung bình cả khung ở Tốc độ ×0,2/×1/×3 cho cả 30 mẫu (tối đa 2,5 lần/giây, độ sáng thêm tối đa 0,28).
- Mỗi mẫu là bảng thông số cho động cơ `renderer/fx-screen.js` (mẫu ở `renderer/fx-lot-man.js`): `mode` (`flash · vignette · glitch · scan · wash · rings · rays · sweep · chroma · zoomlines`), `peak` (0,05…0,35), `rate` (0,1…2,5), `decay`, `count`, `speed`, `dir`, `depth`, `thick`, `palette`. Giá trị lạ tự ép về khoảng an toàn.
- Lệnh (chỉ cửa sổ máy tính): `fxscGet` · `fxscOn(id, {speed?, color?})` · `fxscSet` · `fxscOff`; gói `fxsc`. Mỗi lớp chỉ nhận mẫu đúng tab của nó. Không lưu dự án, điện thoại không có đường vào, không nghe âm thanh/BPM. Vẽ 480×270, ≤ 30 khung/giây.
- Test: `fx-screen-test.js` (trong `check`) · `fx-screen-ui-test.js` (trong `check:ui`, Chromium: 30/30 mẫu FPS 30, chuyển động, **alpha điểm ảnh ≤ 0,35**, ba lớp cùng lúc, che khi Blackout/Màn chờ/Test).

## U11.11a — LED FX «Của tôi»: kho file (chưa có giao diện)
- Nhận PNG, GIF, WebP, MP4, WebM; tối đa 100 mục, mỗi file ≤ 500 MB (mặc định tạm).
- File được chép vào `userData/fxmine/`; xoá khỏi kho không đụng file gốc.
- Mất file thì mục được đánh dấu «bị mất». Video chọn được cách bỏ nền đen: `screen` / `lighten`.

## U11.11b — LED FX «Của tôi»: nạp và phủ lên Program
- **✨ LED FX → tab LED Effect → chip «Của tôi»:** bấm «＋ Nạp từ máy» hoặc kéo file từ Explorer vào lưới (PNG, GIF, WebP, MP4, WebM; tối đa 100 mẫu, 20 file mỗi lần).
- Bấm hoặc kéo ô vào khung Program để phủ (thay mẫu LED Effect đang chạy). Ảnh/video phủ kín khung, cắt phần thừa. Thanh **Tốc độ** đổi tốc độ phát video; **Mật độ** và **Màu** không dùng cho ảnh/video.
- Video không có nền trong suốt: tích **Bỏ nền đen** (nền đen biến mất, thấy clip bên dưới). ✎ đổi tên, ✕ xoá (bấm 2 lần; không xoá file gốc; đang phủ thì tự tắt).
- File bị mất khỏi `userData/fxmine/` thì ô báo «Bị mất» và không phủ được.
- Không dùng ở KARAOKE, điện thoại không có đường vào. Kèm vào gói dự án: xem U11.11c bên dưới.
- Test: `fx-mine-test.js` (check) · `fx-mine-ui-test.js` (check:ui).

## U11.11c — LED FX «Của tôi»: đi cùng gói dự án
- **Lưu dự án có «Gói file»** (Cài đặt → Dự án, tuỳ chọn gói file): mọi hiệu ứng «Của tôi» **còn file** được chép vào thư mục `media/` cạnh file dự án và ghi vào khoá tuỳ chọn `fxMine` (`tên`, `blend`, `media/<tên file>`). Mục «Bị mất» không được kèm. **Lưu KHÔNG gói file thì không kèm «Của tôi»** (file nằm trong thư mục dữ liệu của app, không có đường dẫn dùng chung được).
- **Mở dự án** (mang cả file dự án + thư mục `media/` sang máy khác): hộp xác nhận báo «Gói có N hiệu ứng «Của tôi»». Các hiệu ứng này chỉ được **THÊM vào kho** (chép vào `userData/fxmine/` với id mới), **không xoá/ghi đè** mục đang có. Mục trùng (cùng loại, cùng dung lượng, cùng tên) bị bỏ qua nên mở lại cùng dự án không nhân đôi kho. Kho đầy (100) thì mục dư bị bỏ. Thông báo sau khi mở: «thêm N hiệu ứng «Của tôi» vào LED FX (M cái đã có)». Mở lại bảng **✨ LED FX** để thấy mục mới.
- **Hoàn tác mở dự án không xoá** các hiệu ứng vừa thêm (hoàn tác chỉ đưa lại 6 khoá dữ liệu của dự án); muốn bỏ thì xoá ✕ trong chip «Của tôi».
- **An toàn (R2/R4):** file dự án cũ không có `fxMine` vẫn mở y như trước. `fxMine` chỉ được đọc ở file gói (`media:'relative'`) và chỉ nhận đúng dạng `media/<tên file>`: `..`, đường dẫn tuyệt đối, ổ đĩa, đuôi file lạ (chỉ PNG/GIF/WebP/MP4/WebM), quá 100 mục đều bị bỏ và tính vào «mục sai». `blend` chỉ giữ ở video (`screen`/`lighten`). Kho lỗi thì dự án vẫn lưu/mở bình thường.
- **Về mặc định** (Cài đặt) **không đụng** kho «Của tôi» (kho không nằm trong settings.json).
- Mã: `main/fxmine.js` (`importItems`) · `main/project.js` (`normFxMine`, đọc `fxMine`) · `main/projectpack.js` (gói `fxMine`) · `main/projectio.js` (Lưu/Mở) · nối ở `main/main.js` (`fxmineList`, `fxmineImport`).
- Test: `fx-mine-project-test.js` (check). **Chưa thử trên Windows thật**; chưa chạy toàn bộ `check:ui`.

## U11.12a — LED FX lớn làm clip nền + tab «Visual LED»

- **Tab Visual LED** (bảng ✨ LED FX): 5 nền động có sẵn (Sóng màu, Lưới neon, Plasma, Aurora, Sao lấp lánh). Bấm/kéo vào Program để phủ: nền vẽ kín khung nhưng hoà kiểu **«screen»** — chỗ đen thành trong suốt, chỗ sáng cộng lên hình đang chiếu. Dùng chung lớp với tab LED Effect (bật Visual LED thì thay mẫu LED Effect đang chạy và ngược lại). Không có thanh Mật độ; Tốc độ/Màu vẫn chỉnh được. KARAOKE không bật được (R15).
- **Clip nền (lưới clip ⋯ «Nền động» và tab Generators của Browser SMIX)**: từ 8 nền nay có **209 mẫu** = 8 nền cũ + 201 mẫu LED Effect của các lô (Cưới, Lễ Tết, Sân khấu, Ánh sáng, Thiên nhiên, Vui nhộn, Công nghệ). Khi làm clip, mẫu hạt vẽ trên nền tối riêng (không trong suốt). Mẫu **LED viền** và **Hiệu ứng màn** KHÔNG làm clip (chỉ có nghĩa khi phủ lên hình khác) — lệnh đặt clip từ chối id của chúng. Mẫu «Của tôi» là file, đưa vào lưới qua Thư viện như video/ảnh thường.
- Dữ liệu cũ: clip fx cũ (8 nền) mở như trước; không có khoá mới trong dự án/cài đặt.
- Test: `fx-big-clip-test.js` (check). Sửa có chủ đích: `fxov-core-test` (wave giờ phủ được dạng Visual LED), `fxov-main-test` và `fx-mine-test` (chuỗi `fxDef`/`fxovList` mới).

## U11.12b — LED FX lớn: tổng kết

### LED FX lớn — tổng kết (U11.12b)
Đây là mục **tóm tắt cả giai đoạn U11** (U11.1 → U11.12a); chi tiết từng lô nằm ở các mục U11.x ngay phía trên.

**Có gì: 269 hiệu ứng, tất cả đều CHUYỂN ĐỘNG** (không có mẫu tĩnh; hình xem trước trong bảng cũng chạy thật).

| Tab trong ✨ LED FX | Số mẫu | Chạy thế nào | Làm clip nền? |
|---|---|---|---|
| **Visual LED** | 5 (Sóng màu, Lưới neon, Plasma, Aurora, Sao lấp lánh) | nền đục, phủ bằng «screen» (chỗ đen thành trong suốt) | có (đã là 5 nền cũ) |
| **LED Effect** | 204 = 3 mẫu cũ + 201 mẫu của 7 lô: Cưới 33 · Lễ Tết 30 · Sân khấu 30 · Ánh sáng 30 · Thiên nhiên 30 · Vui nhộn 28 · Công nghệ 23 | hạt chuyển động, nền **trong suốt** | **có** |
| **LED viền** | 30 | khung ánh sáng chạy quanh mép màn, giữa khung trống | không (chỉ có nghĩa khi phủ lên hình khác) |
| **Hiệu ứng màn** | 30 | loé / quét / glitch / sóng xung… ở độ sáng thêm thấp, đã chặn chớp | không |

Ngoài ra chip **«Của tôi»** (tối đa 100 file PNG/GIF/WebP/MP4/WebM tự nạp) — là file của bạn nên không tính vào 269 mẫu có sẵn và không làm clip nền (đưa vào lưới qua Thư viện như video/ảnh thường).

**Dùng ở đâu**
- **Phủ lên Program (lúc đang diễn):** ✨ LED FX → chọn mẫu → bấm hoặc kéo vào khung Program. Có **ba lớp chạy cùng lúc**: (1) LED Effect hoặc Visual LED (dùng chung một lớp: bật cái này thì thay cái kia) · (2) LED viền · (3) Hiệu ứng màn. Thứ tự chồng: LED Effect → viền → hiệu ứng màn → FTB / Stinger / cổ vũ. **Blackout, Màn chờ, Test pattern che cả ba lớp**; bỏ che thì chạy tiếp.
- **Làm clip nền (lưới clip và SMIX):** nút **✨ Nền động** (lưới clip) và tab **Generators** của Browser SMIX liệt kê **209 mẫu** = 8 nền cũ + 201 mẫu lô. Mẫu hạt khi làm clip được vẽ trên nền tối riêng. Clip nền có ⚙ **Tuỳ chọn…** (Màu · Tốc độ · Theo nhịp) như 8 nền cũ, **không tính vào trần số video** của SMIX, và 4 lớp SMIX chạy 4 mẫu cùng lúc kể cả khi trần video đặt là 1.
- **Không dùng được ở KARAOKE** (lớp phủ tự tắt khi sang KARAOKE, nút LED FX ẩn). Lớp phủ **không lưu trong dự án** và không bị «Về mặc định» đụng tới; mở lại app thì không tự phủ (an toàn khi mở máy giữa buổi). Điện thoại không có đường vào.

**Giới hạn đã chặn cứng (R5)**
- Mọi mẫu vẽ **tối đa 30 khung/giây**; cửa sổ bị ẩn thì **không vẽ**; lỗi vẽ 3 khung liên tiếp thì mẫu đó **tự dừng** (không treo máy).
- Mẫu hạt: **tối đa 300 hạt** toàn màn (mật độ 0,25–2 × số hạt); sprite vẽ sẵn một lần, không đổ bóng mỗi khung.
- **An toàn chớp (người nhạy sáng):** «Hiệu ứng màn» có độ sáng thêm ≤ 0,35 và xung loé < 3 lần/giây; LED viền nhấp nháy ≤ 2 lần/giây; tia chớp ở nhóm Thiên nhiên mỗi tia dưới 1 lần/giây. Tăng Tốc độ ×3 không làm xung nhanh hơn. Vẫn nên tránh để mẫu nhấp nháy lâu trước khán giả nhạy sáng.
- **Không mẫu nào nghe âm thanh hay bám BPM của SMIX** (app không đọc được âm thanh YouTube/máy). Equalizer, vòng nhịp… chạy theo nhịp riêng của mẫu. Riêng **clip nền** có ⚙ «Theo nhịp» (chớp sáng theo đồng hồ BPM của SMIX, độ sáng thêm ≤ 24%).

**Hiệu năng — đọc kỹ.** Trong môi trường kiểm thử (Chromium **vẽ bằng CPU, không có card đồ hoạ**) cả 269 mẫu đạt **29,5–30 khung/giây khi chạy riêng từng mẫu**. Đo thêm: nếu chạy **chồng** (một mẫu nặng vừa phủ lên Program vừa làm clip nền, tức hai canvas cùng vẽ), mẫu nặng nhất («Tia tâm cầu vồng») tụt còn ~20 khung/giây trên CPU — nên với phủ + clip nền cùng lúc hãy chọn mẫu nhẹ, hoặc để card đồ hoạ lo. **CHỜ BẠN ĐO** trên máy thật (Intel HD 630 + Quadro M1200): mở nhiều lớp SMIX có mẫu LED FX + một lớp phủ + viền + màn cùng lúc, xem FPS ở thanh trạng thái; không nghe nhìn thấy giật thì giữ nguyên, nếu giật thì giảm Mật độ hoặc tắt bớt lớp.

**Thử bằng tay (5 phút):** (1) FULL → ✨ LED FX → tab LED Effect → chip «Cưới» → bấm một ô: cánh hoa rơi đè lên hình, hình bên dưới vẫn thấy · (2) tab «LED viền» → bấm một ô: khung sáng chạy quanh mép, cánh hoa vẫn rơi · (3) tab «Hiệu ứng màn» → ba lớp cùng chạy · (4) bấm **Blackout** → cả ba lớp tắt hình, bấm lại → chạy tiếp · (5) lưới clip → ✨ Nền động → chọn một mẫu «Lễ Tết» → bấm GO: mẫu chạy làm nền, mở ⋯ → ⚙ Tuỳ chọn… đổi Màu · (6) SMIX → Browser → Generators: có 209 mục, kéo thả vào ô.

**Test của giai đoạn U11:** `fx-big-all-test.js` (trong `check`, ~2 giây): danh mục khớp số liệu trên; **mỗi hiệu ứng chạy 1 giây** bằng đồng hồ giả 60 Hz ở vai trò lớp phủ (269 mẫu) và clip nền (209 mẫu) — không lỗi, FPS 25–30,5, mỗi khung có vẽ; chạy cực trị (tốc độ 0,2×/3×, mật độ 0,25/2 đổi giữa chừng, tuỳ chọn hỏng, theo nhịp); ẩn cửa sổ thì đứng khung; lưới → Bàn LED → SMIX cho cả 209 clip (id duy nhất, không file/URL, không tính vào trần video, lưu/đọc lại). `fx-big-all-ui-test.js` (trong `check:ui`, Chromium thật, **chạy hết ~8 phút**; chạy một phần bằng `FXALL_SLICE=k/n`, ví dụ `FXALL_SLICE=0/4`): mỗi hiệu ứng chạy ở cửa sổ TV thật — FPS ≥ 25, có hình, **chuyển động** (các khung khác nhau), nền trong suốt (trừ 5 nền Visual LED), rồi lần nữa làm clip nền (đục, phủ kín). `u11-doc-test.js` (trong `check`): tài liệu đủ các mục. Kèm các test của từng lô (`fx-lot-*-test.js` / `-ui-test.js`), `fx-border-*`, `fx-screen-*`, `fx-mine-*`, `fxov-*`, `fx-big-clip-test.js`.

**Chưa kiểm chứng trên Windows thật:** tốc độ trên card đồ hoạ thật, nhiều lớp cùng lúc trên màn LED, kéo thả bằng chuột thật vào khung Program.


## U12.2a — Font nạp từ máy (phần lõi)
Font TTF/OTF/WOFF (≤ 10 MB, tối đa 100) được chép vào `%APPDATA%\...\fonts`. Cách dùng: trong trình soạn Template, chọn một lớp chữ → cột phải có ô **Tìm font…**, nhóm font, danh sách và nút **Nạp font từ máy**. Đổi font có Hoàn tác. Gói dự án chưa kèm font (U12.2d).

## U12.4 — Kiểu tô chữ (ánh kim vàng, bạc, vàng hồng, gradient)
Trong trình soạn Template, chọn một lớp chữ → cột phải, dưới ô font, có mục **Kiểu tô chữ**: **Một màu · Ánh kim vàng · Ánh kim bạc · Vàng hồng · Gradient 2 màu**, kèm hai ô **Bóng nhẹ** và **Viền nhẹ**. Một màu và Gradient có ô chọn màu (Gradient thêm màu thứ hai, đổ từ trái sang phải). Chọn ánh kim lần đầu sẽ tự bật Bóng nhẹ + Viền nhẹ; tắt được. Mọi thay đổi có **Hoàn tác**.
Kiểu tô được vẽ bằng cùng một đoạn mã (`renderer/tpl.js`) nên **giống nhau ở khung soạn, Preview, màn LED, màn chờ và Xuất PNG**. Dải màu ánh kim là bảng màu cố định trong app (dữ liệu mẫu chỉ chọn tên kiểu, không chứa CSS). Dấu tiếng Việt ở trên và dưới chữ không bị cắt mất màu.
Dữ liệu (tuỳ chọn, thiếu = Một màu như cũ): lớp chữ thêm `paint` (`gold`/`silver`/`rose`/`grad`), `color2` + `gradAngle` (chỉ khi `grad`), `edge:true`. Mẫu cũ và file dự án cũ mở ra y như trước. Không liên quan "Về mặc định".
Test: `tpl-fill-test` (trong `check`), `tpl-png-ui-test` (mở rộng: đọc điểm ảnh PNG từng kiểu tô + ô Kiểu tô có Hoàn tác). Ảnh: `docs/nghiem-thu/u12.4-kieu-to-chu-1920x1080.png`.

## U12.4b.a — Hiệu ứng chữ theo lớp (mờ dần, trượt, phóng to, gõ chữ, sáng rực, vệt sáng)
Mỗi lớp của mẫu có thể kèm `anim` (tuỳ chọn; thiếu = hiện ngay như cũ, file dự án và mẫu cũ không đổi):
`anim: { in, delay, dur, loop }` — `in` là một trong `fade` (mờ dần) · `slide-left/right/up/down` (trượt vào từ 160 px) · `zoom` (phóng từ 60 %) · `type` (gõ chữ từng ký tự, **chỉ lớp chữ**) · `glow` (sáng rực rồi dịu) · `shimmer` (vệt sáng quét qua chữ, **chỉ lớp chữ**; chữ một màu tự thành chữ tô nền cùng màu để có vệt). `delay` 0–20000 ms (trễ so với lúc cảnh hiện), `dur` 100–10000 ms (mặc định 1000), `loop:true` lặp lại (nghỉ 2 giây, mờ đi 0,5 giây rồi chạy lại; vệt sáng thì không mờ).
- Mỗi lần **một cảnh hiện lên, hiệu ứng của cảnh đó chạy lại từ đầu**. Giá trị lạ bị ép về an toàn (không ném lỗi); `type`/`shimmer` trên lớp hình bị bỏ.
- Vẽ trong `renderer/tpl.js` nên LED, Preview, màn chờ, Mixer giống nhau. Tối đa 30 khung/giây, cửa sổ ẩn thì dừng, **hiệu ứng xong và không có nền động thì vòng vẽ tự nghỉ**.
- **Trình soạn và Xuất PNG (`animate:false`) luôn hiện trạng thái cuối** (không chữ ẩn, không vệt) nên ảnh xuất ra đủ chữ.
- Đặt hiệu ứng bằng giao diện trong trình soạn: xem **U12.4b.c**.
Test: `tpl-anim-test` (trong `check`: lịch thuần + làm sạch), `tpl-motion-ui-test` (chụp ≥ 3 khung theo thời gian thật phải khác nhau, mốc cố định, gõ chữ không đổi bố cục, nghỉ khi xong). Ảnh: `docs/nghiem-thu/u12.4b-*.jpg`.

## U12.4b.b — Nền động của mẫu (`ambient`)
Mẫu có thể kèm **nền động** = một LED FX phủ (động cơ hạt U11.2: cánh hoa, tim, nhẫn, bụi vàng, bokeh…) vẽ **dưới chữ**, trên nền + hoạ tiết:
`ambient: { fxId, params: { color?, speed?, density? } }` — `fxId` là id một hiệu ứng ở bảng LED FX (ví dụ `cw_canhhoa_hong`, `cw_tim_vang`, `petals`); `color` #rrggbb, `speed` 0,2–3, `density` 0,25–2 (thiếu = mặc định của hiệu ứng). Thiếu `ambient` = không có nền động như cũ; mẫu và file dự án cũ không đổi.
- Chạy ≤ 30 khung/giây, tự dừng khi cửa sổ ẩn, **Tạm dừng/Chạy tiếp** của mẫu dừng cả nền động. Trần số hạt của động cơ hạt vẫn giữ (300).
- **Chỉ chạy ở nơi mẫu chạy thật** (màn LED/TV, Preview, màn chờ, Mixer). **Trình soạn và Xuất PNG (`animate:false`) không vẽ nền động**, nên ảnh PNG giữ y như trước. Id đã mất khỏi app, hoặc trang không nạp hiệu ứng → bỏ qua, mẫu vẫn hiện bình thường.
- Cùng chạy được với 4 lớp phủ canvas cũ (`bg.overlay`) và hiệu ứng chữ (`anim`).
- Đặt nền động bằng giao diện trong trình soạn: xem **U12.4b.c**.
Test: `tpl-ambient-test` (trong `check`: làm sạch, `problems()`, id có thật trong sổ hiệu ứng), `tpl-ambient-ui-test` (Chromium: nằm dưới chữ, ≥ 3 khung khác nhau, ≤ 30 FPS, tạm dừng, dọn sạch khi huỷ). Ảnh: `docs/nghiem-thu/u12.4b-ambient.jpg`.

## U12.4b.c — Đặt hiệu ứng chữ + nền động ngay trong trình soạn mẫu
Cửa sổ **Template cưới** (trình soạn) có thêm, ở cột lớp bên phải:
- **Hiệu ứng xuất hiện** (hiện khi chọn một lớp): Không · Mờ dần · Trượt vào từ trái/phải · Trượt lên/xuống · Phóng to · Gõ chữ · Sáng rực · Vệt sáng quét qua (lớp hình không có Gõ chữ và Vệt sáng). Ô **Trễ** (0–20 giây) và **Dài** (0,1–10 giây) gõ số có dấu phẩy hoặc chấm rồi Enter; ô **Lặp lại**. Gõ ngoài khoảng → báo dưới thanh trạng thái, giữ giá trị cũ.
- **Nền động của mẫu** (luôn hiện, cuối cột): chọn một LED FX phủ theo nhóm (Cưới, Lễ Tết, Sân khấu, Ánh sáng, Thiên nhiên, Vui nhộn, Công nghệ… ~200 mẫu), **Mật độ** Thưa/Vừa/Dày, **Tốc độ** Chậm/Vừa/Nhanh. Mẫu trỏ tới hiệu ứng đã mất khỏi app thì ô hiện «Không còn trong app: …».
- Mọi thay đổi đều **Hoàn tác / Làm lại** được (Ctrl+Z / Ctrl+Y) và tính vào nhãn «đã sửa»; **Lưu mẫu**, Lên Preview, Lên LED, Đặt làm màn chờ, Xuất PNG đều gửi kèm hiệu ứng + nền động.
- Khung soạn vẫn **đứng yên** (dễ kéo, dễ chọn). Bấm **✦ Xem hiệu ứng** (cạnh Phát thử) để chạy lại cảnh đang xem có chuyển động và nền động, đúng thời gian của cảnh rồi tự tắt; **Esc** hoặc bấm vào khung để dừng (Esc lúc này không bỏ chọn lớp). Sửa gì, Phát thử, hay mở mẫu khác thì tự tắt xem. Lúc Phát thử các ô và nút này bị khoá.
- Tầng giao diện (R13): **Tầng 2** (chuẩn bị trước giờ diễn, trong cửa sổ trình soạn). Không đụng KARAOKE.
- Sửa kèm: ô «Kiểu tô chữ» và ô font trước đây vẫn hiện khi chọn lớp hình / chưa chọn lớp (thuộc tính `hidden` bị `display:flex` đè) — nay ẩn đúng.
Test: `tpl-animset-test` (trong `check`: phần thuần, kết quả đi qua làm sạch của main không đổi), `tpl-anim-ui-test` (Chromium: chọn/sửa/hoàn tác, lớp hình 8 kiểu, nền động, Xem hiệu ứng có nền động và chữ hiện dần, tự tắt, Lưu giữ đủ). Ảnh: `docs/nghiem-thu/u12.4b-c-trinh-soan.jpg`.

## U12.4b.d — Xem trước mẫu khi rê chuột

Mở **Soạn mẫu Template…**, rê chuột vào tên một mẫu ở danh sách bên trái: ô xem trước nhỏ hiện bên cạnh và chạy chuyển động của mẫu. Rời chuột hoặc bấm **Esc** để tắt. Xem trước không đổi mẫu đang soạn.

## U12.13 — Bộ lọc mẫu + Kho màn chờ (tổng kết)
- **Bộ lọc nhóm (U12.13a):** ô chọn đầu danh sách mẫu trong trình soạn. Mặc định «Tất cả (n)»; chọn nhóm thì chỉ hiện mẫu nhóm đó (số trong ngoặc là số mẫu); «Mẫu của tôi (m)» chỉ hiện mẫu của bạn. Hiện có **163 mẫu có sẵn, 19 nhóm**. Đổi nhóm không đổi mẫu đang mở.
- **Kho màn chờ (U12.13b–c):** xem mục «Soạn mẫu Template» (phần *Đưa mẫu lên màn hình*). Lõi: `main/standbykho.js` (khoá `standbyKho`, tối đa 12, `createService` nối IPC `tplKhoList` / `tplKhoSave` / `tplKhoUse` / `tplKhoRemove` trong `main/main.js`); giao diện: `renderer/tpl-kho.js`.
- **Test:** `tpl-filter-test` + `standby-store-test` + `u12-doc-test` (trong `check`); `tpl-filter-ui-test` + `standby-kho-ui-test` (trong `check:ui`). Ảnh: `docs/nghiem-thu/u12.13a-loc-nhom.jpg`, `docs/nghiem-thu/u12.13c-kho-man-cho.jpg`.
- **Chưa kiểm chứng trên Windows thật:** hộp Kho màn chờ trong cửa sổ Electron thật; màn chờ đổi đúng trên màn LED/TV thật khi chọn từ kho (đường đi dùng chung với «Đặt làm màn chờ» đã có test).
- **Đã xong:** U12.2b — «+ Chữ», «+ Chữ lồng», «+ Hình…», lớp ảnh, kho ảnh + gói dự án, bảng thuộc tính chữ và hình ảnh. Chưa thử Windows.

## U13.1 — Cắt đoạn phát bài trong máy (đã xong lõi + bộ phát + hộp giao diện)
- **Lõi hàng đợi (U13.1a):** mục hàng đợi là **nhạc/video trong máy** có thể có `trim:{in?,out?}` (giây). Bài YouTube không cắt được. Phát bắt đầu ở điểm vào, tới điểm ra thì sang bài kế (đang **Lặp** thì về điểm vào); «Phát lại từ đầu» và tua đều nằm trong đoạn đã cắt. Đoạn cắt được lưu cùng hàng đợi.
- **Bộ phát (U13.1b):** bộ phát (`renderer/player.js`) nhận `trimOutMs` trong lệnh `load` và dùng `renderer/trimout.js` canh vị trí mỗi 50 ms; tới điểm ra (sớm 20 ms để khỏi lọt tiếng) thì **tạm dừng ngay và báo «hết»** đúng một lần, không chờ nhịp 1 giây của báo vị trí (báo vị trí của main vẫn còn làm lưới an toàn). Tua hoặc chạy tiếp (kể cả Lặp về điểm vào) thì điểm ra có hiệu lực lại. Bài không cắt: không canh gì, chạy y như cũ.
- **Hộp «Cắt đoạn cần phát» (U13.1c):** ở **FULL/SMIX**, dòng bài **trong máy** trong hàng đợi có nút **✂** (bài YouTube không có; **KARAOKE không hiện nút**, giữ nguyên như cũ). Bấm ✂ mở hộp: **Bắt đầu** và **Kết thúc** (thanh trượt + ô giờ «m:ss.s» + ↺ đặt lại), dòng «Độ dài đoạn phát». Ô Kết thúc trống = tới hết bài; Kết thúc luôn cách Bắt đầu ≥ 0,1 giây. Bấm **Xong** để áp dụng, **Phát cả bài** để bỏ cắt, **Esc** để huỷ. Bài đã cắt hiện nhãn «✂ 0:30.0 → 1:30.0» ở dòng phụ. Bài chưa biết độ dài: thanh trượt tắt nhưng vẫn gõ giờ được. Lệnh `setTrim` chỉ cửa sổ chủ gọi được (không có đường từ điện thoại). Code: `renderer/queuetrim.js`, `openQueueTrim` trong `renderer/dashboard.js`.
- **Test:** `queue-trim-test` (lõi) + `queue-trim-play-test` (bộ canh với đồng hồ giả + kiểm nối dây) + `queue-trim-ui-test` (hộp với DOM giả + nối dây IPC/CSS), cả ba trong `check`.
- **Chưa kiểm chứng trên Windows thật:** hộp vẽ trong cửa sổ Electron thật (test chỉ dùng DOM giả; chưa có bản Playwright); độ chính xác điểm ra khi nghe bằng tai (dự kiến lệch dưới ~0,1 giây).

## U13.2 — Danh sách «Đã hát» (đã xong: lõi + cửa sổ chủ + điện thoại — hết U13.2)
- **Hiện trạng trước khi làm:** app chưa có danh sách bài đã phát (chỉ có «lá đã chạy» của kịch bản, là việc khác).
- **Lõi (U13.2a):** `main/sung.js` giữ **100 bài vừa hát**, mới nhất ở đầu. Mỗi dòng gồm tên, kênh, độ dài, nguồn (YouTube hoặc file trong máy), đoạn cắt (nếu có) và giờ hát. Một bài được ghi **khi nó thật sự bắt đầu phát** (lúc người dùng bấm hát, không phải lúc mới nạp), **chỉ một lần cho mỗi lượt phát** (Lặp lại, tua, đổi sang trình phát dự phòng không ghi thêm). Bài **gợi ý tự động** không tính. Hát lại cùng một bài thì dòng cũ được **đưa lên đầu** (không nhân đôi). Quá 100 thì bài cũ nhất bị bỏ.
- **Lưu:** khoá `sung` trong `settings.json`, **lưu riêng** nên vẫn còn sau khi mở lại app dù tắt «khôi phục hàng đợi». Dữ liệu hỏng/lạ được bỏ qua, không làm app lỗi. **«Về mặc định» không đụng tới** (khoá `sung` nằm trong danh sách GIỮ ở `main/settingsreset.js`).
- **Riêng tư:** đường dẫn file trong máy **không bao giờ** đưa ra giao diện hay điện thoại; chỉ có cờ `local`. Điện thoại sau này chỉ **xem + thêm lại**; **xoá** một dòng / xoá hết chỉ cửa sổ chủ.
- **Thêm lại vào hàng đợi:** `sungAdd(id, next)` → «cuối hàng» hoặc «lên đầu». Bài trong máy giữ **đoạn cắt** đã đặt. Kết quả lỗi rõ ràng: `NOTFOUND` (dòng không còn) · `MISSING` (file đã bị xoá/đổi chỗ) · `DUPLICATE` (đã có trong hàng đợi) · `FULL` (hàng đợi đầy).
- Lệnh cho cửa sổ chủ: `sungList`, `sungAdd`, `sungRemove`, `sungClear`. Trạng thái chung có thêm `sungVer` (đổi thì lấy lại danh sách) và `sungCount`. Test: `scripts/played-list-test.js`.
- **Giao diện cửa sổ chủ (U13.2b):** ở **FULL/SMIX**, cột Hàng đợi có nút **Đã hát (n)** cạnh «Dán Link» (**KARAOKE không hiện nút**, giữ nguyên như cũ). Bấm mở hộp «Đã hát»: mỗi dòng có **giờ hát** (hôm nay «14:05», ngày khác «10/12 21:30»), tên bài, nguồn (kênh / «Trong máy», có «✂ đã cắt» nếu bài trong máy đã cắt đoạn). **Bấm dòng** = thêm vào **cuối** hàng đợi; **Lên đầu** = hát kế tiếp; **✕** = xoá dòng; **Xoá hết** phải bấm **2 lần** (lần đầu đổi chữ «Xoá hết? Bấm lần nữa», tự về như cũ sau 4 giây). Thêm lỗi thì báo rõ (đã có trong hàng đợi / file không còn / hàng đợi đầy). Hộp không tự cập nhật khi đang mở; mở lại là thấy bài mới. Code: `renderer/sunglist.js`, `openSung` trong `renderer/dashboard.js`, CSS `.sgdlg` ở `dashboard.src.css` rồi `scripts/px2rem.py`. Test: `played-list-ui-test.js` (DOM giả; chưa thử trong cửa sổ Electron thật).
- **Điện thoại (U13.2c):** ở **FULL/SMIX**, tab **DANH SÁCH** có nút **Đã hát (n)** dưới hàng đợi (**KARAOKE không hiện**, class `led-only` như các nút LED). Bấm để mở/đóng danh sách; chạm một dòng → chọn **Thêm vào cuối** hoặc **Hát kế tiếp**. Điện thoại **chỉ xem + thêm lại**: **không có xoá** (không có đường nào để xoá từ điện thoại; xoá một dòng / xoá hết chỉ ở cửa sổ chủ) và **không thấy đường dẫn file**. Danh sách tự cập nhật khi đang mở (theo `sungVer`). Đường nội bộ: `GET /api/sung` → `{items, ver}`; `POST /api/sung/:id/add {position:'end'|'next'}` → `{state,item}` hoặc lỗi `SUNG_NOT_FOUND` (404) · `SUNG_FILE_MISSING` · `DUPLICATE_PENDING` · `QUEUE_FULL` (409); mọi đường khác dưới `/api/sung` trả 404. Tên điện thoại thêm bài hiện ở hàng đợi như các bài khác. Code: `main/server.js`, `web/app.js` (`syncSung/loadSung/renderSung/sungAdd`), `web/index.html`, `web/styles.css`. Test: `played-list-api-test.js` (server thật qua HTTP; chưa thử trên điện thoại thật).

## U14.1 — Chọn đích phát trực tiếp
- **Đích cho phép (14.1a):** `main/liveconf.js` có một danh sách cố định `TARGETS`: **YouTube** (`rtmp://a.rtmp.youtube.com/live2`), **Facebook** (`rtmps://live-api-s.facebook.com:443/rtmp`) và **RTMP khác** (người dùng tự nhập địa chỉ). Không có đường nào để gửi khoá tới một máy chủ ngoài danh sách này.
- **RTMP khác:** địa chỉ chỉ nhận `rtmp://` hoặc `rtmps://` + tên máy (+ cổng 1–65535) + đường dẫn gồm chữ, số, `.` `_` `-`. **Không** nhận tên đăng nhập `user@`, dấu `?` `#`, dấu cách, `\`, dấu nháy, `..`, tiếng Việt hay ký tự lạ. **Không dán khoá vào địa chỉ**: khoá nhập ở ô khoá luồng.
- **Khoá luồng riêng từng đích:** mỗi đích một khoá mã hoá bằng safeStorage (không bao giờ lưu chữ rõ; máy không mã hoá được thì từ chối lưu). Đổi đích không làm mất khoá đích kia; xoá khoá chỉ xoá khoá của đích đang chọn. Bản cài đặt cũ (một khoá YouTube) tự chuyển thành khoá YouTube. Khoá của **mọi** đích đều bị che (`***`) trong thông báo lỗi/log.
- Đang phát thì không đổi đích, địa chỉ hay khoá. Mặc định vẫn là YouTube nên app chạy y như trước.
- **Dựng lệnh theo đích (14.1b):** ffmpeg gửi tới máy chủ của đích đang chọn + khoá của đích đó (không bao giờ lẫn khoá đích khác). «RTMP khác» chưa nhập địa chỉ thì không phát (`noserver`). Dòng lệnh hiện/ghi log che khoá ở mọi máy chủ; câu báo lỗi nói đúng tên đích (YouTube / Facebook / RTMP khác).
- **Lệnh cho cửa sổ chủ (14.1c):** `liveSetTarget`, `liveSetCustomUrl`, `liveClearCustomUrl` (chỉ cửa sổ máy tính gọi được; điện thoại và file Dự án không có đường vào). Lưu/xoá khoá luồng là khoá của đích đang chọn.
- **Ô chọn (14.1d):** hộp «Phát trực tiếp…» có ô **Phát lên** (YouTube · Facebook · RTMP khác). Test: `live-target-test.js`, `liveui-dlg-ui-test.js`. Chưa thử Facebook/RTMP thật (cần tài khoản).

## U14.2 — Đổi file ghi sang MP4

- Hộp **Ghi hình** → tick **Đổi sang MP4 khi ghi xong**. Mặc định tắt. Cần ffmpeg.
- File `.mp4` nằm cạnh file `.webm`. **WebM luôn được giữ**, MP4 đã có không bị ghi đè.
- Video H.264 được chép thẳng (nhanh); loại khác được mã hoá lại, có thể lâu và nặng CPU. Đang diễn mà bật tự cắt file thì nên tắt ô này nếu thấy giật.
- **Tua:** mở file MP4 để tua. File WebM ghi trực tiếp thường tua không được hoặc không hiện đúng thời lượng.
- Thoát app khi đang đổi thì MP4 có thể dở dang: xoá file đó, WebM vẫn nguyên.
- Dòng tình trạng cập nhật khi hộp vẽ lại hoặc mở lại.

## U14.3 — Trước khi phát trực tiếp

**Bản quyền nhạc:** bài hát, video karaoke, hình ảnh bạn phát có thể thuộc người khác. YouTube/Facebook có thể tắt tiếng, chặn buổi phát hoặc phạt kênh. Chỉ phát nội dung bạn có quyền dùng.

| Yêu cầu máy | Gợi ý (ước lượng, chưa đo trên máy thật) |
|---|---|
| Hệ điều hành | Windows 10/11 64-bit |
| CPU / RAM | 4 nhân trở lên, 8 GB trở lên |
| ffmpeg | Bản có libx264 và aac |
| Mạng tải lên | Ít nhất gấp đôi tốc độ bit đã chọn, nên dùng dây |
| Ổ đĩa (khi ghi) | Xem ước tính dung lượng trong hộp Ghi hình; MP4 cần thêm chỗ |

**CHỜ BẠN THỬ** (cần tài khoản thật): phát Facebook và RTMP khác. Nên phát thử ở chế độ riêng tư trước buổi diễn.

## U15 — TV 2 (màn hình thứ hai)

- 15.1a: mô hình dữ liệu tối đa 2 Output (`main/multiout.js`). Chưa có gì thay đổi trên giao diện.
- 15.2a: quy tắc mở/đóng cửa sổ TV 2 (`main/multiwin-plan.js`): không trùng màn LED chính, rút cáp chỉ đóng TV 2.
- 15.2b: quản lý cửa sổ TV 2 (`main/multiwin.js`), theo cắm/rút màn, Esc để đóng. Chưa có nút mở (15.4), cửa sổ còn đen (15.3).
- 15.3a: TV 2 nhân bản màn LED chính (`renderer/mirror.html`), không tiếng, ≤ 30 khung/giây. LED chính phải đang mở. Nguồn «Map riêng» chưa làm (15.3b).
- 15.3b-a: lõi «TV 2 theo Map» (chưa nối giao diện): `main/mirrorview.js` chọn cách nhìn theo nguồn `map:<id>` (Map bị xoá thì quay về Program), `renderer/mirrorlayout.js` tính cách đặt hình: «Trải trên canvas» kéo kín cả canvas rồi chỉ hiện trong vùng; «Theo vùng» mỗi vùng chứa trọn một Program. Chưa vẽ ra TV 2 (15.3b-b).
- 15.3b-b: `renderer/mirror.html` vẽ Program lên canvas của Map (đúng hình vùng, chỗ hở đen, ≤ 30 khung/giây); `main.js` gửi cách nhìn cho TV 2 mỗi 2 giây nên đổi nguồn/xoá Map là TV 2 đổi theo. **Chưa có nút chọn nguồn** (15.4b) — hiện nguồn nằm trong dữ liệu `outputs`. **CHỜ BẠN THỬ** trên máy 2 cổng HDMI.
- 15.4b-a: lõi chọn nguồn + màn cho TV 2 (`main/tv2conf.js`) và hai lệnh `tv2Get`/`tv2Set` (chỉ cửa sổ máy tính; điện thoại không gọi được). Nguồn chỉ nhận `program` hoặc Map đang có; màn chỉ nhận màn trống (không phải màn chủ/màn LED); rút màn thì tự quên. Ô chọn trên giao diện làm ở 15.4b-b.
- 15.4b-b: trong **Map LED → OUTPUT** có khối **TV 2 (màn hình thứ hai)** (bấm mở): ô **Nguồn TV 2** (Program hoặc một Map của bạn) và ô **Màn hình TV 2** (hoặc «Hỏi khi mở TV 2»). Đổi có hiệu lực ngay; Khóa show thì không đổi được. Mở/đóng TV 2 vẫn bằng nút «TV 2» ở Bàn LED. **CHỜ BẠN THỬ** trên máy 2 cổng HDMI.
- 15.4a: nút **TV 2** trong Bàn LED (không hiện ở KARAOKE). Bấm lần đầu chọn màn; bấm lại hoặc nhấn Esc trên TV 2 để đóng.

### U15 — tổng kết (TV 2)

**Cách dùng nhanh:** cắm thêm một màn hình → mở Bàn LED → bấm **TV 2** (lần đầu chọn màn) → muốn chiếu theo vùng của một Map thì vào **Map LED → OUTPUT → TV 2** chọn **Nguồn TV 2**. Đóng bằng nút **TV 2** hoặc phím **Esc** trên màn TV 2.

| Việc | Nơi làm |
| --- | --- |
| Tối đa 2 Output (A = LED chính, B = TV 2), lưu theo dự án | `main/multiout.js`, khoá `outputs` |
| Mở/đóng/chuyển cửa sổ theo màn, rút cáp chỉ đóng TV 2 | `main/multiwin-plan.js`, `main/multiwin.js` |
| Nhân bản Program (không giải mã lại, không tiếng, ≤ 30 khung/giây) | `renderer/mirror.html` |
| Chiếu Program theo vùng của một Map (đúng hình vùng, chỗ hở đen) | `main/mirrorview.js`, `renderer/mirrorlayout.js` |
| Chọn nguồn + màn đã nhớ | `main/tv2conf.js`, lệnh `tv2Get`/`tv2Set` (chỉ cửa sổ máy tính), khối TV 2 trong Map LED |
| Nút mở/đóng | nút **TV 2** trong Bàn LED, lệnh `tv2Toggle`/`tv2State` |

**Yêu cầu máy:** có ít nhất 2 cổng ra hình (một cho LED chính, một cho TV 2) ngoài màn điều khiển; TV 2 chỉ chiếu khi cửa sổ LED chính đang mở. Nên dùng card đồ hoạ rời nếu chiếu độ phân giải cao.

**Giới hạn hiện tại:** mọi bước U15 chỉ thử bằng `screen` giả và Chromium giả lập. Chiếu «Theo vùng» dùng chung một Program cho mọi vùng (chưa có nội dung riêng từng vùng ở TV 2). Chưa đo CPU khi chạy TV 2 cùng LED chính.

**CHỜ BẠN THỬ** trên máy có ≥ 2 cổng HDMI: (1) bấm TV 2 thấy hình nhân bản; (2) rút cáp TV 2 thì LED chính không bị ảnh hưởng; (3) chuyển nguồn sang một Map thấy đúng vùng/hình vùng; (4) đổi màn trong Map LED; (5) ghi lại mức CPU khi chạy cả hai. Báo kết quả để chốt hoặc sửa.

Test: `multiout-test`, `multiwin-plan-test`, `multiwin-test`, `mirrorview-test`, `tv2conf-test` (trong `check`); `mirror-map-ui-test`, `tv-multi-ui-test` (trong `check:ui`); `u15-doc-test`.

## U16 — Điều khiển điện thoại nâng cấp

- 16.1: lõi PIN 2 vai trò (`main/remoteauth.js`, chưa nối vào server nên điện thoại vẫn dùng QR như cũ). **Operator** (điều khiển phát) và **Admin** (thêm Mapping, nhóm/cấu hình) mỗi vai trò một PIN 6 số sinh ngẫu nhiên an toàn, hai PIN luôn khác nhau. Token trong mã QR cũ = Operator. Nhập sai PIN 5 lần liên tiếp từ cùng một máy thì khoá 30 giây (token QR vẫn vào được trong lúc khoá). Trang nhập PIN làm ở 16.2, hiện PIN/đổi PIN ở 16.3.
- 16.2: **trang nhập PIN trên điện thoại** (đã nối vào server). Mở địa chỉ máy tính **không kèm `?token=`** (ví dụ `http://192.168.1.10:8080/`) thì điện thoại thấy trang «Nhập mã PIN 6 số» (`web/login.html`, `login.js`, `login.css`, tiếng Việt/English theo máy). Nhập **PIN Operator** → vào app như quét QR (cùng cookie `kt`, 30 ngày); nhập **PIN Admin** → vào app **và** có quyền Admin (cookie `ks`, chỉ 8 giờ, giữ trong RAM của máy tính: tắt app, đổi mã ghép nối hay «Ngắt tất cả» là mất). **Quét mã QR cũ vẫn như trước** (= Operator, không hỏng người dùng cũ). Mọi đường API hiện có cần ≥ Operator; các đường `/api/admin/...` (Mapping/nhóm, làm ở 16.5) cần Admin: Operator gọi sẽ bị 403. Thêm `GET /api/whoami` (cho biết vai trò) và `POST /api/logout`.
  - **An toàn:** PIN chỉ gửi bằng `POST /api/login` (JSON), không nằm trên địa chỉ, không lưu vào trình duyệt, không ghi log, không xuất hiện trong bất kỳ phản hồi nào. Gõ thiếu số (không đủ 6) không tính là nhập sai. **Sai 5 lần liên tiếp từ cùng một địa chỉ → khoá 30 giây** (trang đếm ngược; token QR vẫn vào được). Thêm **trần chung: quá 60 lần sai trong 10 phút trên cả máy** thì khoá nhập PIN cho tới hết cửa sổ 10 phút (chống đổi địa chỉ để né khoá; QR không bị ảnh hưởng). Trang «/» không kèm token **không tính** là token sai, nên mở trang đăng nhập nhiều lần không bị 429.
  - **PIN lưu ở đâu:** khoá `pins` trong cài đặt máy (tự sinh một lần ở lần chạy đầu, lưu lại); **«Về mặc định» không đổi PIN** và PIN **không đi theo file Dự án**. Chỗ xem/đổi PIN làm ở 16.3 (chưa có giao diện); trong lúc này PIN chỉ nằm trong file cài đặt của máy.
  - Khi mã ghép nối bị đổi (từ máy tính hoặc từ điện thoại) mà điện thoại đang mở app: sau ~1,5 giây điện thoại tự về trang nhập PIN; người đang là Admin đổi mã từ điện thoại thì giữ quyền Admin.
  - Mã: `main/server.js` (`login`, `roleOf`, phiên Admin, cổng quyền), `main/store.js` (`Settings.pins`), `main/settingsreset.js` (`pins` trong KEPT), `web/login.*`. Test: `remote-pin-test` (trong `check`), `remote-pin-ui-test` (trong `check:ui`, ảnh `docs/nghiem-thu/u16.2-nhap-pin.png`). **CHƯA thử trên điện thoại thật** (chỉ thử bằng Chromium cỡ điện thoại).
- 16.3a: **lõi Bật/Tắt Remote** (chưa có giao diện, làm ở 16.3b). App giờ có **hai máy chủ**: máy chủ chính chỉ nghe `127.0.0.1` (cho cửa sổ của chính app, luôn chạy) và **máy chủ LAN** riêng cho điện thoại. **Tắt Remote = đóng cổng LAN và cắt mọi kết nối đang mở** (điện thoại mất kết nối ngay; app vẫn chạy bình thường). Cổng LAN **không bao giờ** coi ai là «localhost»: mọi yêu cầu qua đó đều phải có token hoặc PIN.
  - **Cấu hình** `Settings.remote` = `{ enabled, host, port }`: `enabled` mặc định **bật**; `host` rỗng = tự chọn địa chỉ LAN tốt nhất (Wi-Fi/LAN 192.168.x rồi 10.x, bỏ mạng ảo, Bluetooth, 169.254.x), hoặc một IPv4 bạn chọn; nếu địa chỉ đã chọn biến mất (rút dây, đổi Wi-Fi) thì quay về tự chọn để QR không chết; `port` 0 = tự chọn (ưu tiên đúng cổng cũ trong 8080–8099, nên QR giữ số cổng như trước), hoặc 1024–65535. Cổng cố định đang bị chương trình khác dùng → báo `PORT_BUSY` và Remote ở trạng thái tắt (không bật nửa vời). Giá trị lạ luôn ép về mặc định. **«Về mặc định» không đổi cấu hình Remote**; không đi theo file Dự án.
  - **Việc mở/đóng:** `remoteApply()` ở `main/main.js` (chạy lúc khởi động, khi đổi cấu hình, khi «Quét lại mạng»). IPC (chỉ cửa sổ của app gọi được): `remoteGet`, `remoteSet({enabled?, host?, port?})`, `remoteRescan`, `remoteNewPin('operator'|'admin')` (hai PIN luôn khác nhau; đổi PIN thu hồi phiên Admin cũ), `remoteDisconnectAll` (đổi mã QR + thu hồi phiên Admin + cắt kết nối — điện thoại phải quét lại hoặc nhập PIN). «Đang kết nối: N thiết bị» = số địa chỉ điện thoại khác nhau có hoạt động trong 8 giây gần nhất.
  - Mã: `main/remotecfg.js` (thuần), `main/server.js` (`startRemote`/`stopRemote`/`remoteState`/`disconnectAll`), `main/store.js`, `main/settingsreset.js`, `main/main.js`. Test: `remote-settings-test` (trong `check`; chạy server thật trên 127.0.0.2). **CHƯA thử trên điện thoại thật/Windows thật** (Windows Firewall có thể hỏi quyền khi lần đầu nghe ở địa chỉ LAN).
- 16.3b: **mục Cài đặt «Điều khiển điện thoại»** (Cài đặt → Điều khiển điện thoại). Có: công tắc **Remote Bật/Tắt**; dòng trạng thái (đang nghe ở địa chỉ nào, hoặc báo lỗi: không thấy mạng / cổng bận); ô chọn **Mạng** (Tự chọn hoặc từng bộ điều hợp) + **Quét lại mạng**; ô **Cổng** (1024–65535, để trống = tự chọn) + «Áp dụng cổng»; **PIN Operator / Admin** (che sẵn, «Hiện PIN» mới thấy), **Đổi PIN Operator / Admin**; **Đang kết nối: N thiết bị** (cập nhật tự động); **mã QR** + địa chỉ; **Ngắt tất cả**.
  - **Chống bấm nhầm:** «Ngắt tất cả» phải bấm 2 lần trong 3 giây; tắt Remote khi đang có điện thoại nối cũng phải bấm 2 lần. Đổi PIN Admin thu hồi phiên Admin đang mở trên điện thoại.
  - **Thanh trên:** dùng lại chip Remote có sẵn: khi Remote tắt chip ghi «Remote tắt» (ô QR ở trang chính ghi «Remote đang tắt…»). Mặc định Remote bật nên **giao diện KARAOKE không đổi** (R15). Không thêm nút mới lên thanh trên (R13).
  - Mã: `renderer/settings.js` (`CONTENT.remote`), `main/settingswin.js`, `renderer/dashboard.js`. Test: `remote-settings-ui-test` (trong `check:ui`, Chromium thật). **CHƯA thử trên máy Windows/điện thoại thật; chưa chụp ảnh nghiệm thu.**
- 16.4: **Bluetooth khi Wi-Fi kém** (cuối trang Cài đặt → Điều khiển điện thoại). App **không viết driver**: khi điện thoại chia sẻ kết nối Bluetooth và máy tính tham gia «mạng cá nhân», Windows tự tạo một bộ điều hợp mạng có tên chứa «Bluetooth»; app nhận ra nó, **nghe thêm cùng cổng ở địa chỉ đó** và hiện địa chỉ riêng + mã QR. Chưa thấy bộ điều hợp thì mục ghi rõ và vẫn hiện **4 bước**: (1) bật Bluetooth + ghép đôi, (2) điện thoại bật chia sẻ Bluetooth (iPhone thường không nối được theo cách này), (3) máy tính: Thiết bị và máy in → chuột phải điện thoại → Kết nối bằng → Điểm truy cập, (4) «Quét lại mạng» rồi quét QR. Máy không có Wi-Fi/LAN mà chỉ có Bluetooth thì Bluetooth thành địa chỉ chính. Vẫn đòi token/PIN như mọi đường LAN. Mã: `main/netbt.js`, `main/server.js` (`startRemote` địa chỉ phụ), `main/main.js`, `renderer/settings.js`. Test: `net-bluetooth-test` (trong `check`). **CHƯA thử ghép đôi Bluetooth thật.**
- 16.5: **Admin trên điện thoại** (trang `/admin`, cần **PIN Admin**). Mở từ menu ☰ của app điện thoại → «Admin (cần PIN Admin)…» (nút chỉ hiện ở FULL/SMIX, **KARAOKE không đổi**), hoặc gõ thẳng `http://<địa chỉ máy>:<cổng>/admin`. Đang là Operator (PIN Operator hoặc quét QR) thì trang hỏi **PIN Admin** ngay tại chỗ; chưa đăng nhập thì hiện trang nhập PIN rồi quay lại `/admin`. Trang có 3 khối:
  - **Nhóm (bộ Map LED):** chọn bộ Map LED đang dùng, hoặc «Canvas trong Cài đặt (không dùng Map)». *(Plan chỉ ghi «chọn nhóm»; làm theo nghĩa «nhóm vùng» = bộ Map LED — đổi lại được nếu bạn muốn nghĩa khác.)*
  - **Layer:** nút **Ẩn/Hiện** từng layer và 4 ô số **X · Y · Rộng · Cao** (điểm ảnh canvas LED) của Mapping từng layer, bấm **Áp dụng**. Layer chưa có Mapping bắt đầu từ toàn khung. Sửa số **giữ nguyên** xoay, bo góc, viền, cắt (hộp co giãn theo, không méo). Layer đã khoá trên máy tính thì không sửa được.
  - **Vùng trong Map LED:** 4 ô số X · Y · Rộng · Cao của từng vùng của bộ Map đang dùng (chưa chọn nhóm thì chưa sửa được). Vùng phải nằm **trọn trong canvas** và không nhỏ hơn mức tối thiểu — số sai bị từ chối và báo rõ, **không tự kéo vùng vào canvas** (như cửa sổ Map LED).
  - **Khóa show (U7.8):** khi máy đang **ĐANG DIỄN**, điện thoại **không sửa được** Mapping, vùng, nhóm (báo «Đang diễn: không sửa được Map/Mapping», mã 409) nhưng **vẫn ẩn/hiện layer được**. Cờ khoá là cờ ĐANG DIỄN dùng chung với cửa sổ máy tính, không có cơ chế thứ hai.
  - **An toàn:** mọi đường `/api/admin/...` cần PIN Admin (Operator và token QR bị 403); số chỉ nhận dạng **số thật** (chuỗi, NaN, ≤ 0 bị từ chối, không đổi gì); trang không chèn HTML, không lưu PIN, không chứa PIN/token; điện thoại **không** có đường xoá/tạo Map, xuất file hay sửa nhạc/hàng đợi. Phiên Admin 8 giờ (trong RAM) mất khi đổi mã ghép nối/«Ngắt tất cả»/đổi PIN. Mỗi thao tác đi qua đúng lệnh của cửa sổ máy tính (`kmixLayerSet`, `ledMapSave`, `setLedMapActive`) nên mọi cửa sổ cập nhật ngay.
  - Mã: `main/remoteadmin.js` (lõi thuần), `main/server.js` (`adminRoute`, trang `/admin`), `main/main.js` (`adminApi`), `web/admin.html|js|css`, `web/index.html` + `web/app.js` (nút trong menu), `web/login.js` (đăng nhập xong quay lại `/admin`). Test: `remote-admin-test` (trong `check`; Kmix + Map thật, server thật với điện thoại giả, có thử Khóa show và số xấu), `u16-doc-test`.

### U16 — tổng kết (Remote)

- **Cách vào:** quét **mã QR** (như cũ — vai trò Operator) hoặc mở địa chỉ máy tính **không kèm token** rồi nhập **PIN Operator** (điều khiển phát) / **PIN Admin** (thêm cả trang Admin ở mục 16.5). PIN xem ở Cài đặt → Điều khiển điện thoại; sai 5 lần thì khoá 30 giây.
- **Bật/Tắt Remote, chọn mạng, cổng, đổi PIN, Ngắt tất cả, Bluetooth khi Wi-Fi kém:** Cài đặt → Điều khiển điện thoại (16.3, 16.4).
- **Phân quyền:** Operator dùng mọi đường cũ (nhạc, hàng đợi, Bàn LED…); chỉ Admin vào `/api/admin/...`. Máy chủ cửa sổ app chỉ nghe `127.0.0.1`; cổng LAN **không bao giờ** coi ai là máy chính.
- **Tệp:** `main/remoteauth.js`, `main/remotecfg.js`, `main/netbt.js`, `main/remoteadmin.js`, `main/server.js`, `web/login.*`, `web/admin.*`.
- **Test:** `remoteauth-test`, `remote-pin-test`, `remote-settings-test`, `net-bluetooth-test`, `remote-admin-test`, `u16-doc-test` (trong `check`); `remote-pin-ui-test`, `remote-settings-ui-test` (trong `check:ui`).
- **CHỜ BẠN THỬ trên máy thật:** (1) trang `/admin` trên điện thoại thật (bàn phím số, cỡ chữ, cuộn); (2) sửa số Mapping/vùng rồi xem hình ra màn LED đổi theo; (3) ĐANG DIỄN bật thì điện thoại bị chặn đúng; (4) Bluetooth ghép đôi thật (16.4). **Giới hạn:** trang Admin chưa có kéo-thả trên điện thoại, chưa có Hoàn tác (sửa nhầm thì gõ lại số hoặc Hoàn tác ở cửa sổ máy tính), chưa đổi xoay/góc/cắt từ điện thoại.

## U17 — Phím tắt tuỳ chỉnh

### U17.1 — Dữ liệu và kiểm tra xung đột (chưa có giao diện)

Phần này chỉ là **lõi dữ liệu** (`main/hotkeys.js`, thuần: không Electron, không DOM). Ô gán phím trong Cài đặt là U17.3, bộ bắt phím là U17.2 — bước này **chưa đổi gì bạn nhìn thấy** và không đụng KARAOKE.

- **Dạng dữ liệu:** `hotkeys: [{ id, action, arg, accel }]`, tối đa **60** phím. `accel` viết kiểu Electron, tự chuẩn hoá thành `Ctrl+Alt+Shift+Phím` (ví dụ `ctrl+shift+f5` → `Ctrl+Shift+F5`). Chỉ nhận Ctrl/Alt/Shift làm phím bổ trợ; phím **Windows** bị từ chối vì hệ điều hành giữ.
- **16 hành động:** Phát clip lưới số N (1–12) · Phát ô SMIX (lớp 1–8, cột 1–16) · Chạy cột SMIX (1–16) · Cut · Fade · Quick Play · FTB · Blackout · Màn chờ · Tự chạy: sang mục kế · Tự chạy: dừng · Ẩn/hiện lớp (1–8) · Phát/Dừng lớp (1–8) · Long View · Tăng Master · Giảm Master. Mỗi hành động ghi sẵn **chế độ dùng được** (Cut/Fade/Quick Play/FTB/Tự chạy/clip lưới: FULL; ô/cột/lớp/Master: SMIX; Blackout, Màn chờ, Long View: cả ba).
- **Số sai thì bỏ cả phím** (ví dụ «clip 13», «lớp 9»): không bao giờ ép về số gần nhất để khỏi phát nhầm clip. Riêng Tăng/Giảm Master, thiếu bước thì mặc định **5%** (cho phép 1–25%). *Mặc định R9:* «Master» ở đây là **độ mờ tổng** của cửa sổ SMIX (Master opacity, U4.6), không phải âm lượng.
- **Phím cố định được ƯU TIÊN** (đúng yêu cầu của plan): M, O, W, L, F, I, `/`, Space, `+` `−`, **1–9** (hiệu ứng âm thanh, cả bàn phím số), Alt+1…9/0/Q/W (ô lưới clip), Ctrl+F/K (tìm), Ctrl+S/O (lưu/mở dự án), Ctrl+Shift+P (tìm lệnh), Ctrl+←/→ (tua 10 giây), mũi tên, Enter (GO), Delete, Esc, Tab, và phím hệ thống Alt+F4 / Ctrl+C·V·X·A·Z·Y. Phím tuỳ chỉnh trùng một trong số này được báo **FIXED** và **không có hiệu lực**. Bảng này được đối chiếu với `dashboard.js` trong test nên nếu sau này thêm phím cố định mà quên cập nhật thì test báo.
- **Hai phím tuỳ chỉnh trùng nhau** báo **DUP** chỉ khi **chế độ dùng được giao nhau** (cùng một phím vẫn có thể là «Phát clip 1» ở FULL và «Chạy cột 1» ở SMIX). Cái đứng trước thắng; cái sau không có hiệu lực. Mục trùng **vẫn được giữ** trong danh sách (không mất dữ liệu của bạn) để U17.3 hiện cảnh báo cho bạn sửa.
- **Phím toàn cục** (dùng được khi app không đứng đầu — U17.3, mặc định **tắt**): cần Ctrl hoặc Alt, hoặc một phím F1–F24 đứng một mình; chữ trơn hay Shift+chữ không bao giờ làm toàn cục (sẽ cướp chữ của app khác).
- **Dữ liệu cũ vẫn mở:** chưa có khoá nào được ghi vào dự án hay cấu hình ở bước này (R2); U17.2/U17.3 sẽ quyết định chỗ lưu và ghi rõ có bị «Về mặc định» đụng không.
- **Test:** `hotkeys-test` (trong `check`; 244 phép kiểm, đã thử đột biến: bỏ kiểm phím cố định / bỏ kiểm trùng / bỏ trần 60 / bỏ giữ chỗ phím M đều bị bắt).


## U17.2 — Phím tắt tuỳ chỉnh: bộ phân phối phím

Phím gán sẵn được lưu ở máy này (không theo file dự án, «Về mặc định» không xoá). Mặc định rỗng = app y như cũ. Bắt phím ở cửa sổ chính; bỏ qua khi đang gõ chữ hoặc đang mở hộp thoại; giữ phím không chạy lặp (trừ Tăng/Giảm Master). «Phát/Dừng lớp» = tạm dừng/chạy tiếp lớp. «Master» = độ mờ tổng SMIX. «Phát clip lưới số N» chỉ ở FULL khi Bàn LED đang mở (như Alt+số). Giao diện gán phím có ở U17.3.

## U17.3 — Phím tắt tuỳ chỉnh: phím toàn cục + mục Cài đặt «Phím tắt»

- **17.3a (lõi phím toàn cục, `main/hotkeysglobal.js`)**: phím toàn cục dùng `globalShortcut` của Electron để phím chạy cả khi bạn đang ở chương trình khác. **Mặc định TẮT.** Chỉ phím có **Ctrl hoặc Alt**, hoặc **F1–F24 đứng một mình**, và không trùng phím cố định mới được đăng ký; chữ trơn hay Shift+chữ không bao giờ làm toàn cục. Cùng một tổ hợp ở hai chế độ khác nhau chỉ đăng ký một lần. Công tắc lưu ở máy này (`hotkeysGlobal`), **không theo file Dự án và «Về mặc định» không đụng**.
- **17.3b (nối vào app, `main/main.js`)**: phím toàn cục **chỉ được giữ khi không có cửa sổ chính hoặc cửa sổ Cài đặt nào đang được chọn**. Đang đứng trong app thì phím đi đường thường (có chống gõ chữ) nên không cướp chữ của bạn và không chạy hai lần; đứng ở cửa sổ Output/SMIX/… hoặc chương trình khác thì phím toàn cục chạy. Bấm phím toàn cục → cửa sổ chính chạy đúng lệnh có sẵn của chế độ hiện tại (bỏ qua khi đang có hộp thoại). Thoát app thật thì gỡ hết. Phím bị chương trình khác giữ trước thì ghi nhận «bị chiếm», không báo lỗi. **Điện thoại không có đường tới phím tắt** (`server.js` không có kênh này).
- **17.3c (giao diện, Cài đặt → Phím tắt, `renderer/settings.js` `CONTENT.hotkeys`)**:
  - **Thêm phím:** chọn **Chức năng** (16 hành động, ghi chế độ dùng được), nhập **số** nếu có (clip 1–12 · lớp 1–8 · cột 1–16 · bước Master 1–25, mặc định 5), bấm **Thêm phím** rồi bấm tổ hợp phím muốn dùng. Chỉ bấm Ctrl/Alt/Shift thì app chờ tiếp; phím Windows và AltGr bị từ chối; **Esc huỷ** (không đóng cửa sổ Cài đặt); mất focus hoặc rời mục cũng huỷ. Số sai báo ngay, chưa vào chế độ bắt phím.
  - **Báo trùng:** phím trùng phím cố định (FIXED) hoặc trùng phím đã gán ở chế độ giao nhau (DUP) **không được thêm** và hiện đúng lý do. Mục cũ đã bị trùng hiện «Không có hiệu lực: …».
  - **Danh sách:** «N / 60 phím», tên hành động, phím, chế độ; nút **Xoá** từng phím; **Xoá hết** phải bấm lần nữa trong 3 giây.
  - **Phím toàn cục:** công tắc + dòng trạng thái (đang tắt · bật nhưng đang chờ vì bạn đang ở Cài đặt · đang giữ N phím · phím bị chương trình khác giữ · phím không dùng làm toàn cục được). Mỗi dòng phím ghi tình trạng toàn cục của nó.
  - Danh sách tự cập nhật khi cửa sổ khác thay đổi. Không thêm lệnh IPC mới (`hotkeysGet/Add/Remove/Clear/GlobalSet`).

### U17 — tổng kết (Phím tắt tuỳ chỉnh)

- **Cách dùng:** Cài đặt → Phím tắt → chọn chức năng → («số») → Thêm phím → bấm phím. **Không có phím gán sẵn**: app y như cũ cho đến khi bạn tự gán; KARAOKE không đổi.
- **Phím cố định luôn được ưu tiên** (M, O, W, L, F, I, `/`, Space, `+` `−`, 1–9, Alt+1…, Ctrl+F/K/S/O, Ctrl+Shift+P, Ctrl+←/→, mũi tên, Enter, Delete, Esc, Tab và phím hệ thống).
- **Lưu ở đâu:** máy này (`hotkeys`, `hotkeysGlobal`); không theo file Dự án; «Về mặc định» không xoá.
- **Tệp:** `main/hotkeys.js`, `main/hotkeysglobal.js`, `renderer/hotkeys-run.js`, `renderer/settings.js`, `renderer/dashboard.js`, `main/main.js`.
- **Test:** `hotkeys-test`, `hotkeys-dispatch-test`, `hotkeys-global-test`, `hotkeys-global-main-test`, `u17-doc-test` (trong `check`); `hotkeys-ui-test`, `hotkeys-settings-ui-test` (trong `check:ui`).
- **CHỜ BẠN THỬ trên máy thật:** (1) phím toàn cục khi đứng ở chương trình khác (Windows có thể báo phím bị chiếm); (2) gán Alt+F5… rồi xem đúng clip/lớp chạy ở FULL và SMIX; (3) Esc lúc bắt phím không đóng Cài đặt. **Giới hạn:** chưa có nhập tổ hợp phím bằng tay, chưa có xuất/nhập danh sách phím, phím Windows không dùng được.


## U18 — Card đồ hoạ (GPU)

### U18.1 — Cài đặt → «Card đồ hoạ»: liệt kê card (chỉ xem)

- **Mở ở đâu:** Cài đặt (FULL/SMIX) → **Card đồ hoạ**. Phần danh sách ở trên cùng **chỉ đọc**: không đổi gì ở máy. (Từ U18.2 phía dưới có thêm phần «Ưu tiên card của Windows» — xem mục U18.2.)
- **Hiện gì:** mỗi card một khung — `GPU 1: Intel(R) HD Graphics 630`, **Bộ nhớ** (vd. `1.024 MB`) và **Mức tải** (`5%`, hoặc `—` khi chưa đọc được). Nút **Làm mới**; mục tự cập nhật số % mỗi ~4 giây khi đang mở và dừng khi bạn sang mục khác.
- **Dung lượng «≥ 4.095 MB»:** Windows chỉ báo dung lượng card bằng số 32 bit nên **card từ 4 GB trở lên (vd. Quadro M1200) luôn hiện «≥ 4.095 MB»**; đây là giới hạn của Windows, không phải app đọc sai. Muốn số chính xác hãy xem Trình quản lý tác vụ → Hiệu suất → GPU.
- **Mức tải ghép với từng card như thế nào:** dùng đúng số đo của thanh trạng thái dưới đáy (U3.1/U3.2). Ghép theo **tên card** nếu tên duy nhất; không thì theo **thứ tự** khi số card bằng nhau; không chắc thì hiện `—` (không đoán). **Đây là cách ghép gần đúng — chưa kiểm chứng trên máy có hai card thật**; máy có Intel + NVIDIA nên đối chiếu với Trình quản lý tác vụ rồi báo lại nếu hai số bị đổi chỗ.
- **Không đọc được:** ngoài Windows hoặc PowerShell không trả lời → mục hiện lời giải thích và nút **Làm mới** để thử lại (danh sách card được nhớ 10 phút; sau lỗi chờ ~5 giây mới thử lại để bấm liên tục không chạy PowerShell liên tục).
- **An toàn:** câu lệnh PowerShell chỉ **đọc** (`Get-CimInstance Win32_VideoController`); tên card hiện bằng chữ thường (không chèn HTML); phần danh sách chỉ gọi lệnh đọc `gpuList`. Không lưu gì vào cài đặt, dự án hay «Về mặc định» (R2).
- **KARAOKE không đổi** (R15): chỉ là một mục trong cửa sổ Cài đặt.
- **Tệp:** `main/gpulist.js` (lõi thuần), `main/main.js` (IPC `gpuList`; dùng chung một bộ chạy PowerShell với bộ đo hệ thống), `main/settingswin.js` + `renderer/settings.js` + `renderer/settings.html` (mục + CSS).
- **Test:** `gpu-list-test` (trong `check`); `gpu-list-ui-test` (trong `check:ui`).

### U18.2 — Ưu tiên card của Windows (Dựng hình · Giải mã video)

- **Mở ở đâu:** Cài đặt (FULL/SMIX) → **Card đồ hoạ**, phần **Ưu tiên card của Windows** (dưới danh sách card). Hai ô chọn + nút **Áp dụng**.
- **Nói thẳng về cái làm được:** Electron/Chromium dùng **một tiến trình đồ hoạ chung cho cả app**, nên **không chọn riêng card cho cửa sổ Output** và **không có chuyện «Output mở lại, chớp màn hình»** (câu ghi chú đó trong kế hoạch đã bỏ vì không làm được). Cái làm được: nhờ Windows đặt ưu tiên card cho file .exe của app (giống Cài đặt Windows → Hệ thống → Màn hình → Đồ hoạ), và tắt giải mã video bằng phần cứng. **Cả hai chỉ có tác dụng sau khi KHỞI ĐỘNG LẠI app.**
- **Dựng hình** — *Tự động (để Windows quyết định)* · *Hiệu năng cao* · *Tiết kiệm điện*. Chọn «Hiệu năng cao/Tiết kiệm» ghi `GpuPreference=2;` / `GpuPreference=1;` vào `HKCU\Software\Microsoft\DirectX\UserGpuPreferences` cho đúng file .exe đang chạy (bằng `reg.exe`, không qua shell). «Tự động» **xoá** giá trị đó. Máy 2 card (Intel + Quadro): «Hiệu năng cao» thường là card rời, «Tiết kiệm điện» là card Intel — **do Windows quyết định, chưa kiểm chứng trên máy bạn (xem U18.3)**.
- **Giải mã video** — *Tự động* · *Tắt giải mã bằng phần cứng* (cờ Chromium `--disable-accelerated-video-decode`). Dùng khi video đen/giật trên một số card. Cờ được đọc từ `settings.json` **trước khi app mở** (nên phải khởi động lại).
- **Áp dụng → Khởi động lại:** bấm **Áp dụng** thì cài đặt được lưu ngay và (với Dựng hình) ghi registry; nếu khác với lúc app mở thì hiện nút **Khởi động lại app**. Nút này **bị chặn** khi dự án chưa lưu (lưu Ctrl+S rồi bấm lại), đang **ghi hình** hoặc đang **phát trực tiếp** — để không mất dữ liệu. Đổi lại đúng như lúc mở app thì nút biến mất. Bản portable tự mở lại đúng file .exe gốc.
- **Khi chạy từ mã nguồn (`npm start`):** ô «Dựng hình» bị khoá (không ghi registry để khỏi đổi ưu tiên của mọi ứng dụng Electron khác); ô «Giải mã video» vẫn dùng được. Registry báo lỗi → app báo rõ «chưa ghi được ưu tiên của Windows» nhưng các cài đặt vẫn được lưu.
- **Windows đang ghi gì:** dòng trạng thái hiện giá trị đọc lại từ registry (`reg query`) — «Hiệu năng cao / Tiết kiệm điện / chưa đặt (Tự động)».
- **Bản portable:** mỗi bản build có thư mục giải nén cố định trong thư mục tạm, nên ưu tiên đã ghi vẫn đúng cho các lần mở sau của **cùng một bản build**; bản build mới thì đặt lại một lần.
- **Dữ liệu:** khoá `gpuPref` trong `settings.json`. **Không** đi theo file dự án và **không** bị «Về mặc định» đụng tới (là thiết lập của máy, R2).
- **An toàn (R3/R6):** chỉ cửa sổ chủ gọi được (`gpuPrefGet/Set/Restart`), không có đường từ điện thoại; đường dẫn .exe được kiểm (tuyệt đối, đuôi `.exe`, không ký tự lạ) trước khi đưa cho `reg.exe`.
- **KARAOKE không đổi** (R15): chỉ là phần thêm trong cửa sổ Cài đặt.
- **Tệp:** `main/gpupref.js` (lõi thuần), `main/main.js` (cờ trước `app.whenReady`, IPC, khởi động lại), `main/settingsreset.js` (KEPT), `renderer/settings.js` + `renderer/settings.html`.
- **Test:** `gpu-pref-test` (trong `check`, không chạm registry thật); `gpu-settings-ui-test` (trong `check:ui`); chỉnh có chủ đích `gpu-list-test`, `gpu-list-ui-test`, `settingswin-test`.

### U18.3 — Thử trên máy 2 card + cách đọc % từng card

**Trạng thái: CHỜ BẠN XÁC NHẬN.** Phần lõi (đọc danh sách, dựng lệnh registry, giao diện) đã có test tự động, nhưng tác dụng thật trên Windows có 2 card (Intel HD 630 + Quadro M1200) chưa kiểm chứng được ở môi trường làm việc.

**Cách đọc % từng card**
- Mục Cài đặt → **Card đồ hoạ** và thanh trạng thái dưới đáy cửa sổ chính dùng **cùng một số đo** (bộ đếm GPU của Windows).
- Ghép số % với từng card: theo **tên** nếu tên duy nhất; không thì theo **thứ tự** khi số card bằng nhau; không chắc thì hiện `—`. Cách ghép theo thứ tự là **gần đúng** → hãy đối chiếu với Trình quản lý tác vụ → Hiệu suất → GPU 0 / GPU 1.
- Card ≥ 4 GB (Quadro) hiện «≥ 4.095 MB» vì giới hạn 32 bit của Windows.

**Các bước thử (khoảng 10 phút)**
1. Mở Cài đặt → Card đồ hoạ: có đủ 2 card, tên đúng? Ghi lại % lúc rảnh.
2. Mở Trình quản lý tác vụ → Hiệu suất; phát một video lớn trong app (Output mở). Xem % card nào tăng ở app và ở Trình quản lý tác vụ — có khớp thứ tự GPU 1/GPU 2 không? Nếu lệch, báo lại để sửa cách ghép.
3. Chọn **Dựng hình → Hiệu năng cao** → **Áp dụng** → **Khởi động lại app**. Mở lại, phát video: card Quadro có tải tăng không? Kiểm thêm ở Cài đặt Windows → Hệ thống → Màn hình → Đồ hoạ: file app phải ghi «Hiệu năng cao».
4. Lặp với **Tiết kiệm điện** (mong đợi: card Intel chịu tải).
5. Nếu video đen/giật: thử **Giải mã video → Tắt giải mã bằng phần cứng** → Áp dụng → Khởi động lại.
6. Trả về **Tự động** → Áp dụng → Khởi động lại: dòng trạng thái phải ghi «chưa đặt (Tự động)».
7. Thử Khởi động lại khi dự án chưa lưu / đang ghi hình: nút phải báo lý do, không đóng app.

**Báo lại cho tôi:** (a) tên + dung lượng 2 card hiện đúng không; (b) % ghép đúng card không; (c) bước 3–4 có đổi card thật không; (d) nút Khởi động lại có mở lại app đúng không (bản portable).
Nếu bước 3–4 không đổi gì: Windows/Chromium có thể bỏ qua ưu tiên cho tiến trình con của bản portable — khi đó cách chắc chắn là chạy bản cài đặt, hoặc đặt ưu tiên tay trong Cài đặt Windows.

**U18 — tổng kết:** U18.1 liệt kê card · U18.2 ưu tiên card + giải mã · U18.3 tài liệu thử máy thật. **Tệp:** `main/gpulist.js`, `main/gpupref.js`, `renderer/settings.js`. **Test:** `gpu-list-test`, `gpu-pref-test`, `u18-doc-test` (check); `gpu-list-ui-test`, `gpu-settings-ui-test` (check:ui).


## U19 — Giao diện phần còn lại

### U19.1 — Phóng to khung Program / Preview (kính lúp)
- **Là gì:** mỗi khung hình nhỏ có một nút **kính lúp** ở góc trên bên phải: khung **Program** («ĐANG PHÁT», cột phải; FULL và SMIX) và khung **Preview** (trong ngăn **Bàn LED**; chỉ FULL). Bấm → khung nổi lên **giữa màn hình, to hết cỡ có thể, giữ đúng tỉ lệ** (kể cả canvas LED dẹt 10:3, vuông, dọc), nền phía sau tối đi.
- **Thu nhỏ:** phím **Esc**, hoặc bấm vào nền tối, hoặc bấm lại nút kính lúp. Chỉ một khung được phóng một lúc (bấm nút khung kia thì khung này tự thu về). Đổi cỡ cửa sổ khi đang phóng thì khung tự co giãn cho vừa màn.
- **An toàn lúc đang diễn:** kính lúp **chỉ đổi cách nhìn** — không gửi lệnh nào về máy chủ, không cắt/đổi gì lên LED; không dời khung sang chỗ khác trong trang (video/camera không bị dừng); các phím khác (L, 1–9, M…) vẫn chạy khi đang phóng. Phóng toàn màn (phím F / tự phóng sau N giây) sẽ tự thu kính lúp trước.
- **KARAOKE:** không có nút, không có nền — giao diện y như cũ (R15).
- **Tầng (R13):** nút Program = Tầng 1 (xem nhanh lúc diễn); nút Preview = Tầng 2 (nằm trong Bàn LED). Đã vào `docs/ux-inventory.json`.
- **Tệp:** `renderer/zoompanel.js` (mới: `fit()` thuần + lớp `create()`), `renderer/dashboard.html` (2 nút + nền), `renderer/dashboard.src.css` → `dashboard.css`, `renderer/dashboard.js` (nối + thu khi phóng toàn màn), `renderer/icons.js` (biểu tượng `zoom`).
- **Test:** `zoom-fit-test` (trong `check`); `zoom-panel-ui-test` (trong `check:ui`, Chromium thật: Program/Preview, Esc, bấm nền, bấm lại nút, một khung một lúc, giữ chỗ Preview, đổi cỡ cửa sổ, canvas 10:3, phím L vẫn chạy, SMIX, KARAOKE không nút).

### U19.2a — Lõi hộp Chat (máy chủ ⇄ điện thoại remote)
- **Chưa có nút/giao diện** (đến U19.2b–c). Bước này chỉ có `main/chatcore.js` (lõi thuần, không mạng, không ghi đĩa) + test.
- **Quy tắc đã chốt trong lõi:** tối đa **500 ký tự/tin** (cắt theo ký tự Unicode, không chẻ đôi emoji); bỏ ký tự điều khiển + ký tự ẩn/đảo chiều văn bản; xuống dòng → dấu cách; tin rỗng bị từ chối; **giới hạn tốc độ** 5 tin/10 giây cho mỗi điện thoại, 10 tin/10 giây cho máy chủ; giữ **200 tin gần nhất trong RAM** — tắt app là mất, không ghi đĩa, không ghi nội dung vào log. Tin của máy chủ luôn mang tên «Máy chủ»; tin điện thoại mang tên thiết bị (≤ 24 ký tự).
- **Hiển thị:** nơi hiển thị (U19.2b–c) bắt buộc dùng `textContent`, không `innerHTML` — lõi giữ nguyên chữ, không «escape».
- **Test:** `chat-core-test` (trong `check`; phá cố ý 5 chỗ — độ dài, tốc độ, ký tự ẩn, ký tự đảo chiều, đếm chưa đọc — đều đỏ).

### U19.2b — Đường Chat cho điện thoại + lệnh của cửa sổ chủ (chưa có nút)
- **Điện thoại (server):** `GET /api/chat?since=N` → `{ msgs, seq }` · `POST /api/chat { text }` → `{ ok, msg }`. **Cần đăng nhập remote** (token QR hoặc PIN, như mọi đường khác); chưa đăng nhập → 403. Tin rỗng → 400 `CHAT_EMPTY`; gửi quá nhanh → 429 `CHAT_RATE` (5 tin/10 giây mỗi địa chỉ máy, 15 tin/10 giây cho mọi điện thoại cộng lại — **tính theo địa chỉ máy, đổi tên thiết bị không né được**); tin > 500 ký tự bị cắt. POST sai `Origin` bị chặn như mọi POST. `/api/state` kèm `chatSeq` (số thứ tự tin mới nhất) để điện thoại biết có tin mới mà không phải hỏi riêng.
- **Cửa sổ chủ:** lệnh `chatList` / `chatSend(text)` / `chatRead` / `chatClear` (qua kênh `ctl` có sẵn, **không đường nào từ điện thoại**) và kênh báo `chat-msg { unread, seq, msg }` mỗi khi có tin mới.
- **Riêng tư:** chỉ giữ trong RAM (200 tin gần nhất); **tắt Remote hoặc «Ngắt tất cả» thì xoá sạch**; không ghi đĩa, không ghi nội dung tin vào log.
- **Test:** `chat-remote-test` (trong `check`, server thật: 403 khi chưa đăng nhập, gửi/nhận, `since`, 400/429, đổi tên không né giới hạn, sai Origin, không có `chatApi` thì 404 và không thêm `chatSeq`; kèm kiểm nối ở `main.js`; phá cố ý 5 chỗ đều đỏ). Chạy cả `check` (283 test): chỉ còn 15 test đỏ **sẵn từ trước** (thiếu ảnh nghiệm thu `docs/nghiem-thu`, `showmode-test`).


### U19.2c — Hộp Chat bên máy chủ (nút ở ngăn CHUẨN BỊ)
- **Là gì:** mục **«Chat với điện thoại…»** trong ngăn **CHUẨN BỊ ▾** (Tầng 2, FULL và SMIX) mở một hộp nhỏ nổi ở góc phải dưới: nhắn qua lại với điện thoại đang kết nối remote. Hộp **không che/khoá** phần còn lại của app (không phải hộp thoại chặn), mở xong vẫn bấm GO, đổi bài… như thường.
- **Dùng:** gõ chữ → **Enter** hoặc nút **Gửi** (Enter lúc đang gõ dấu tiếng Việt/IME không gửi nhầm). **Esc**, nút **✕** hoặc bấm lại mục Chat để đóng. Tin của bạn nằm bên phải (màu xanh, ghi «Bạn»), tin điện thoại bên trái kèm tên thiết bị và giờ.
- **Tin chưa đọc:** khi hộp đang đóng mà điện thoại nhắn tới: hiện một dòng báo ngắn «💬 tên: nội dung (rút gọn)» và **số tin chưa đọc** (tối đa «9+») ngay cạnh chữ **CHUẨN BỊ** cùng trong mục Chat. Mở hộp là xoá số (báo «đã đọc» cho máy chủ). Khi hộp đang mở thì không hiện dòng báo.
- **Gửi quá nhanh** (quá 10 tin/10 giây): báo «Gửi nhanh quá…» và **giữ nguyên chữ** trong ô để gửi lại; lỗi khác cũng giữ chữ.
- **An toàn / riêng tư:** mọi chữ (tin, tên thiết bị) chỉ gắn bằng `textContent` — điện thoại gửi `<img onerror=…>` cũng chỉ hiện như chữ thường. Hộp **không ghi đĩa, không dùng localStorage, không ghi nội dung tin vào log**; tin chỉ nằm trong RAM của tiến trình chính (200 tin gần nhất), tắt app / tắt Remote / «Ngắt tất cả» là mất (U19.2b). Phím gõ trong ô nhập **không lọt ra phím tắt** của app (Space, M, L, số, mũi tên…).
- **KARAOKE:** không có mục, không có hộp, không có dòng báo (R15; đã so với bản gốc: 73 phần tử, ảnh chụp 1920×1080 và 1366×768 giống hệt). Hộp được dựng bằng JS lúc mở lần đầu, không thêm id nào vào `dashboard.html` ngoài nút `prepChat`.
- **Ghim ra ngoài / tìm lệnh:** lệnh `chat` («Chat với điện thoại…», nhóm *Chuẩn bị*, Tầng 2, FULL+SMIX) nằm trong sổ lệnh nên ghim ra ngoài được (UX.9) và gọi được bằng Ctrl+Shift+P — hữu ích lúc **ĐANG DIỄN** khi nút CHUẨN BỊ đã ẩn.
- **Chưa làm (U19.2d):** phía **điện thoại** (nút Chat + khung nhắn trên trang remote). Đến lúc đó điện thoại mới gửi/đọc được qua giao diện; hiện chỉ có đường `/api/chat` (U19.2b).
- **Tệp:** `renderer/chatui.js` (mới: hàm thuần `fmtTime/badgeText/snippet/normMsg/addMsg` + `create()` dựng hộp), `renderer/dashboard.html` (nút `prepChat`, nạp script), `renderer/dashboard.js` (tạo `window.ytpChat`, nối nút), `renderer/commands.js` (lệnh `chat`), `renderer/dashboard.src.css` → `dashboard.css`, `docs/ux-inventory.json/.md` (dòng `prepChat`).
- **Test:** `chat-view-test` (trong `check`: giờ, huy hiệu, rút gọn không chẻ emoji, ép tin hỏng, chống trùng/cũ, trần 200 tin, mã không dùng innerHTML/localStorage/console); `chat-ui-test` (trong `check:ui`, Chromium thật: mở/đóng 4 cách, chèn HTML không chạy, huy hiệu, báo đã đọc, gửi Enter/nút, quá nhanh giữ chữ, không trùng, xoá sạch, phím không lọt, lệnh `chat`, SMIX có, KARAOKE không có gì; phá cố ý 5 chỗ đều đỏ). Đồng thời đưa `chat-remote-test` (đã có từ U19.2b nhưng chưa nằm trong `check`) vào `check`.

## U19.3 — Nút «Hỗ trợ»

Cài đặt → Thông tin → **Địa chỉ trang hỗ trợ** (ví dụ `zalo.me/…`, `m.me/…`, trang web https) → **Lưu**. Ở FULL/SMIX, mở ngăn **CHUẨN BỊ → Hỗ trợ…** để mở trang bằng trình duyệt. Để trống rồi Lưu thì nút ẩn. Chỉ nhận địa chỉ https.

## U19.4 — Rà phân tầng nút

**Chat với điện thoại…** và **Hỗ trợ…** nằm ở ngăn **CHUẨN BỊ** (Tầng 2), chỉ hiện ở FULL/SMIX. Kính lúp phóng to nằm ngay trên khung Preview/Program. Không có nút mới nào bị đẩy lên thanh trên.

## U20.1 — `latest.json`

Mỗi lần Run workflow, Release có thêm `latest.json` (phiên bản `1.N.0`, địa chỉ tải, SHA-256, kích thước). Thử ở máy: `node scripts/make-latest-json.js <file.exe> 1.1.0 https://… "ghi chú"`.

## U20.2 — Ký bản cập nhật (làm một lần)

1. Trong thư mục dự án chạy `node scripts/make-update-keys.js D:\khoa-sled` (thư mục phải nằm ngoài dự án).
2. GitHub → Settings → Secrets and variables → Actions → **New repository secret**, tên `UPDATE_PRIVATE_KEY`, dán toàn bộ `update-private.pem`.
3. Dán toàn bộ `update-public.pem` vào giữa hai dấu ` trong `main/updatekey.js`, rồi commit.
4. Cất `update-private.pem` ở nơi an toàn (có bản sao). Mất khoá thì app đã phát hành không nhận bản cập nhật ký bằng khoá mới. Không gửi khoá riêng cho ai, kể cả Claude.

Ký file trên máy của bạn (Windows PowerShell), ví dụ `templates.json` của Thư viện Mẫu:

```
$env:UPDATE_PRIVATE_KEY = Get-Content D:\khoa-sled\update-private.pem -Raw
node scripts/sign-manifest.js D:\mau\templates.json
```

Phải làm bước 3 **rồi build lại** thì app mới kiểm được chữ ký; chưa làm thì cả cập nhật lẫn Thư viện Mẫu đều báo chưa cài khoá công khai.

## U20.3 — Kiểm tra cập nhật

Cài đặt → Thông tin → **Địa chỉ latest.json** (dạng `https://github.com/<tài khoản>/<kho>/releases/latest/download/latest.json`) → **Kiểm tra cập nhật**. App chỉ tin file có chữ ký đúng (xem U20.2). Kho GitHub riêng tư thì app không tải được. Bản build bằng GitHub Actions đã điền sẵn địa chỉ của chính kho đó.

## U20.4 — Tải và cài bản mới

Khi **Kiểm tra cập nhật** báo có bản mới, bấm **Tải và cài bản mới** → xác nhận. App tải, kiểm SHA-256, đóng, thay file exe rồi mở lại. Đang ghi hình/phát trực tiếp thì bị chặn. Thử lần đầu trên bản sao của exe. Nếu lỗi, tìm file `.old` cạnh exe và đổi lại tên.

## U20.5 — Thư viện Mẫu tải về

Mở **Thư viện Video** → **Thư viện Mẫu** → nhập địa chỉ `templates.json` → **Cập nhật danh sách** → **Tải về**. File lưu ở `Videos\SLED Control Center\Thư viện Mẫu` và tự vào Thư viện.

**Ảnh xem trước:** mỗi thẻ mẫu hiện ảnh nếu mục có thêm `thumb` (địa chỉ https), `thumbSha256`, `thumbSize`; ảnh JPG/PNG/WebP không quá 300 KB (nên 320×180). Không có hoặc tải lỗi thì thẻ hiện biểu tượng, mẫu vẫn tải được.

**Tạo `templates.json` tự động** (khỏi gõ mã SHA-256):

1. Xếp video/hình vào một thư mục; mỗi thư mục con là một danh mục.
2. Chạy `node scripts/make-templates-json.js <thư mục> <địa chỉ https nơi bạn sẽ đăng thư mục đó>`. Máy có **ffmpeg** thì ảnh xem trước tự tạo; chưa có thì tự đặt ảnh `<tên file>.thumb.jpg` cạnh file.
3. Ký bằng `sign-manifest.js`, rồi đăng cả thư mục **giữ nguyên cấu trúc**. Chỗ đăng không có thư mục con (như GitHub Release) thì đừng dùng thư mục con: để hết ở một cấp và sửa `category` trong `templates.json`.

Đổi ảnh xem trước thì chạy lại và ký lại. Thay video mà giữ tên file thì xoá ảnh `.thumb.jpg` cũ trước khi chạy lại. Sửa tay `name`, `category` được giữ khi chạy lại. Tên file nên không dấu cách nếu chỗ đăng tự đổi tên file.

Bạn tự đăng 2 file `templates.json` và `templates.json.sig` (ký bằng `node scripts/sign-manifest.js templates.json`, khoá ở biến `UPDATE_PRIVATE_KEY`). Mỗi mục: `{"id":"cuoi-01","name":"…","category":"Cưới","ext":"mp4","url":"https://…","sha256":"…","size":123,"seconds":10,"width":1920,"height":1080}`, đặt trong `{"items":[…]}`.

## Bản quyền Free / Pro (khoá kích hoạt offline)

Cài đặt → Thông tin → **Bản quyền…**: xem và sao chép **Mã máy**, dán Key, bấm **Kích hoạt**. Dùng thử **7 ngày** mở hết như Pro.

**Bản Free** vẫn tìm bài, phát, lọc karaoke, yêu thích, remote điện thoại, mở TV/LED. Giới hạn: hàng chờ **7 bài**, cổ vũ **50 lần/ngày**, **10** mẫu Template, **10** bài tải sẵn, **5** hiệu ứng âm thanh riêng, **1** kịch bản, chữ chào mừng cơ bản.
**Chỉ Pro:** SMIX, LED FX, Ghi hình, Phát trực tiếp, Map LED, xuất nhiều màn hình, Tự chạy, Phát lại, soạn mẫu Template, lưu/mở dự án.

**Hết hạn hoặc lùi giờ quá 2 ngày:** về bản Free. Không cắt thứ đang chiếu, ghi hay phát; không xoá dữ liệu.
Khi bản build chưa có khoá công khai (`main/license-pub.js` để trống) thì app không khoá gì.

### Người bán: khoá riêng (đã tạo)
1. Khoá công khai đã có trong `main/license-pub.js`; không chạy `init` nữa.
2. Chỉ máy bạn dùng để cấp Key mới cần `sled-private-key.seed`: chép vào thư mục người dùng (`C:\\Users\\<tên bạn>\\`). Build app không cần file này.
3. **Không** tạo lại khoá sau khi đã bán: mọi Key cũ sẽ hỏng.

### Cấp Key cho khách
`node scripts/make-key.js sign <Mã máy> <SĐT khách> [YYYY-MM-DD | vinhvien] [số máy]`

Hoặc mở `tools/SLED-Key-Maker.html` bằng Chrome/Edge (chạy offline): nạp file `.seed`, **nạp sổ CSV** (lần đầu thì tích «chưa từng cấp»), nhập Mã máy + SĐT + hạn + số máy → **Tạo key** → **Tải sổ CSV**. Thư mục `tools/` không nằm trong bản build gửi khách.

### Sao lưu khoá riêng và sổ
- Sao lưu `sled-private-key.seed` và `sled-so-cap-khoa.csv` ra ít nhất 2 nơi (ví dụ USB cất riêng). Mất khoá riêng là không cấp thêm Key được.
- Ai có file `.seed` là cấp được Key: không gửi cho ai, không để trong thư mục dự án hay zip.
- Sổ giữ số serial tăng dần. Chỉ dùng **một** sổ: nếu cấp bằng trang HTML thì thay sổ cũ bằng file vừa tải.

### Chuyển máy
Máy cũ bấm **Chuyển sang máy khác…**, khách gửi mã `SLEDX-…` và Mã máy mới. Chạy `node scripts/make-key.js doc <mã>` đối chiếu sổ rồi `sign` cho máy mới. Mã chuyển do máy khách tự khai, không có chữ ký.

### Giới hạn cần biết
Người rành kỹ thuật vẫn sửa được app để bỏ kiểm tra. Không thu hồi khoá từ xa. Đổi tên máy phải cấp Key mới. Xoá dữ liệu app đặt lại bộ đếm, ngày dùng thử và đổi mã máy.

Kiểm thử: `node scripts/license-flow-test.js` (Free → dùng thử → Pro → hết hạn → lùi giờ).

## U22 — Nghiệm thu

- Test tổng: `node scripts/upd2-all-test.js` (chạy bộ `check`), giao diện: `npm run check:ui`. Kết quả 31/12/2026 ở CHANGELOG K63.
- Ảnh 3 chế độ × 2 cỡ (dữ liệu trống, main giả, Chromium) ở `docs/nghiem-thu/u22/`, chụp lại bằng `node scripts/u22-shots.js`.
- SMIX (đã sửa, K72): thẻ Program xếp video bên trái, tên bài + thanh tua + âm lượng bên phải; nút «MỞ TV/LED» nằm dưới, cuộn cột phải để tới.
- KARAOKE: `karaoke-baseline-ui-test` đạt (73 phần tử, 2 cỡ) so với đường chuẩn chụp từ bản UX.4a; **chưa so trực tiếp với bản cũ trước U** vì gói không còn bản đó.
- Cần thử trên máy thật: U9 hiệu năng, U14 Facebook/RTMP, U15 TV 2, U18 máy 2 card.

## U23.2 — Tên mới cho thư mục và nhật ký

Máy mới dùng `Nhạc\SLED Control Center`, `Videos\SLED Control Center`, `sled-control-center.log`. Máy đã có thư mục `Youtube Player` thì dùng tiếp; thư mục đã tự chọn không đổi; log cũ được đổi tên, không mất.

## U23.4 — Build trên GitHub

ffmpeg được đóng gói mặc định (bản GPL của gyan.dev, giấy phép ở `bin/FFMPEG_LICENSE.txt`); bỏ chọn `bundle_ffmpeg` để build thử nhanh. `check_blocking` mặc định **bật**: check lỗi thì dừng build; bỏ chọn thì chỉ cảnh báo.

## U19.2d — Chat trên điện thoại

Ở FULL/SMIX, bấm nút 💬 trên trang remote để nhắn với máy chủ. Số bên cạnh là tin chưa đọc. KARAOKE không hiện nút.

## U12.2b.a — «+ Chữ» và «+ Chữ lồng»

Trong trình soạn mẫu, cột lớp bên phải: **+ Chữ** thêm một dòng chữ giữa khung; **+ Chữ lồng** thêm 2 lớp chồng lệch. Nhấp đúp để sửa chữ (chữ lồng sửa cả 2 lớp). Ctrl+Z hoàn tác. Cỡ/căn lề/đậm/nghiêng: xem mục U12.2b.b ngay dưới. Chưa có: + Hình (U12.2b.c–d).

## U12.2b.b — Bảng «Thuộc tính chữ»

Trong trình soạn mẫu, chọn một lớp chữ thì cột phải hiện bảng **Thuộc tính chữ** (nằm dưới ô font và ô «Kiểu tô chữ»; chọn hình hoặc bỏ chọn thì bảng ẩn):

- **Cỡ**: kéo thanh (0,5–20) hoặc gõ số vào ô bên cạnh rồi Enter (0,5–40; đơn vị = % chiều cao khung; nhận cả dấu phẩy «9,5»). Gõ số ngoài khoảng thì tự kẹp lại; gõ chữ/bậy thì ô trả về cỡ cũ và **không** tính là đã sửa. Kéo thanh liên tục chỉ ghi **một** bước Hoàn tác.
- **Căn lề**: Trái / Giữa / Phải (căn trong khung chữ của lớp).
- **Đậm**, **Nghiêng**: hộp tick.
- Màu chữ, ánh kim, gradient, bóng, viền: ở ô **Kiểu tô chữ** (U12.4), không làm lại.

Mọi thay đổi đều Hoàn tác / Làm lại được (Ctrl+Z, Ctrl+Y — dùng được ngay cả khi con trỏ đang ở hộp tick/nút trong bảng; riêng khi đang gõ ô cỡ thì Ctrl+Z là hoàn tác chữ đang gõ). Đang «Phát thử» thì bảng bị khoá. Cách làm lõi: `renderer/tpl-props.js` (phần thuần `setSize/setAlign/setFlag` test bằng node). Dữ liệu mẫu không đổi (R2): mẫu cũ mở y hệt, `main/templates.js` không cần sửa.

Test: `tpl-layer-add-test` (thuần, trong `check`), `tpl-props-ui-test` (Chromium, trong `check:ui`). Chưa kiểm chứng trên Windows thật.

## U12.2b.c — Lớp «Hình ảnh» trong mẫu Template (dữ liệu + vẽ)

- Mẫu Template có thêm loại lớp **`image`**: `{ id, type:'image', src:'I_<10 chữ số hex>', x, y, w, h, fit:'contain'|'cover'|'fill', radius, opacity, rotate, anim? }`. `x, y` là tâm (% khung), `w` theo % chiều rộng, `h` theo % chiều cao. `src` là **id ảnh trong kho** (băm nội dung, như font `U_…`); đường dẫn hoặc địa chỉ web **không bao giờ** được nhận — `src` sai thì lớp bị bỏ khi làm sạch.
- Vẽ ở `renderer/tpl.js` (`imageLayer`): một `<img>` đúng chỗ, lấy từ `/ui/tplimg/<id>`. Ảnh chưa có trong kho, lỗi tải, hoặc trang vẽ không chạy qua http thì để **ô trống**, không báo lỗi. Lớp ảnh tính vào **trần 40 lớp** của cả mẫu; nhận hiệu ứng xuất hiện Mờ dần/Trượt/Phóng to/Sáng rực (Gõ chữ và Vệt sáng chỉ cho lớp chữ).
- Trong trình soạn, lớp ảnh hiện tên «Hình ảnh» (biểu tượng ▣), bấm chọn, kéo dời, kéo chấm để đổi cỡ, đặt hiệu ứng như lớp hình. Mẫu có sẵn và «Mẫu của tôi» cũ không đổi (không có lớp ảnh nào).
- **Kho ảnh (U12.2b.d.a):** ảnh PNG/JPG nằm ở `userData/tplimg` (tối đa 60 ảnh, mỗi ảnh ≤ 8 MB sau khi thu nhỏ, cả kho ≤ 160 MB). Ảnh có cạnh dài hơn 1920 px được thu nhỏ khi nạp; ảnh nhỏ hơn giữ nguyên. Mã ảnh `I_…` lấy theo nội dung nên nạp cùng một ảnh hai lần không nhân đôi. Cửa sổ của app lấy ảnh qua `/ui/tplimg/<id>`; điện thoại (cổng LAN) không có đường này. **Lưu dự án kèm file** sẽ chép các ảnh mà mẫu đang dùng vào thư mục `media/` và ghi `images` vào file dự án; **mở** dự án chỉ THÊM ảnh vào kho, không xoá ảnh đang có. «Về mặc định» không đụng kho ảnh.
- **Nút «+ Hình…» (U12.2b.d.b):** xem mục «U12.2b.d.b — «+ Hình…»» ngay dưới. Bảng «Thuộc tính hình ảnh» (cách đặt ảnh, bo góc, độ mờ, xoay): mục «U12.2b.d.b.2» cuối tài liệu.
- Test: `tpl-image-layer-test` (trong `check`) · `tpl-image-layer-ui-test` (trong `check:ui`, Chromium).

## U12.2b.d.b — «+ Hình…» (thêm hình ảnh vào mẫu)

Trong trình soạn mẫu, cột lớp bên phải có nút **+ Hình…** (cạnh «+ Chữ lồng»):

- Bấm → hộp chọn file của hệ thống (PNG/JPG, chọn được **nhiều ảnh một lúc**, tối đa 20). Ảnh đi vào kho ảnh (`userData/tplimg`, thu nhỏ khi cạnh dài hơn 1920 px — xem U12.2b.c) rồi mỗi ảnh thành **một lớp «Hình ảnh»** ở giữa khung.
- Lớp mới **giữ đúng tỉ lệ ảnh**, vừa trong hộp 50 % × 50 % khung (ảnh ngang thì rộng 50 %, ảnh dọc thì cao 50 %); cách đặt mặc định «vừa khung» (`contain`), không bo góc, rõ 100 %. Không đo được cỡ ảnh thì coi như ảnh vuông. Ảnh thứ hai, thứ ba trở đi dời nhẹ 3 % để không chồng khít. Lớp vừa thêm được **chọn sẵn**: kéo để dời, kéo chấm để đổi cỡ, đặt hiệu ứng xuất hiện như mọi lớp.
- **Một lần bấm = một bước Hoàn tác** (Ctrl+Z gỡ cả loạt ảnh vừa thêm, Ctrl+Y thêm lại), bản nháp thành «đã sửa».
- Tính vào **trần 40 lớp** của cả mẫu: còn chỗ cho ít hơn số ảnh đã chọn thì chỉ thêm phần còn chỗ và báo; đã đủ 40 lớp thì không thêm gì và báo. Bấm **Huỷ** trong hộp chọn file = không đổi gì; file không phải PNG/JPG hoặc quá giới hạn kho thì báo lỗi, không thêm lớp.
- Nút khoá khi đang **Phát thử** hoặc chưa mở mẫu nào. Đường dẫn file do hộp chọn của hệ thống cấp, **giao diện không tự gửi đường dẫn**; điện thoại không có đường này (R3).
- Không đổi dữ liệu mẫu (R2): lớp `image` đã có từ U12.2b.c; mẫu cũ mở y hệt. Ảnh đi cùng gói dự án như đã mô tả ở U12.2b.c.

Cách làm lõi: `renderer/tpl-image.js` (nút + hộp chọn), hàm thuần `TplEdit.imageLayers` trong `renderer/tpl-edit.js` (tính cỡ giữ tỉ lệ, id không trùng, bỏ `src` sai). Test: `tpl-layer-add-test` (thuần, trong `check`) · `tpl-image-add-ui-test` (Chromium, ảnh PNG thật qua máy chủ http, trong `check:ui`).

## U12.2b.d.b.2 — Bảng «Thuộc tính hình ảnh»

Trong trình soạn mẫu, chọn một **lớp «Hình ảnh»** thì cột phải hiện bảng **Thuộc tính hình ảnh** (nằm dưới ô «Thuộc tính chữ»; chọn chữ/hình hoặc bỏ chọn thì bảng ẩn):

- **Cách đặt**: **Vừa khung** (ảnh nằm trọn trong khung của lớp, giữ tỉ lệ) · **Phủ kín** (ảnh phủ đầy khung, phần thừa bị cắt) · **Kéo giãn** (ảnh căng đúng khung, có thể méo).
- **Bo góc** (0–50): kéo thanh hoặc gõ số rồi Enter; 0 = vuông, 50 = tròn/bầu dục. **Độ mờ** (0–100, đơn vị %): 100 = rõ hoàn toàn. **Xoay** (−180 đến 180 độ): xoay quanh tâm lớp. Ô gõ nhận cả dấu phẩy «12,5»; gõ số ngoài khoảng thì tự kẹp lại; gõ chữ/bậy thì ô trả về giá trị cũ và **không** tính là đã sửa.
- Mọi thay đổi Hoàn tác / Làm lại được (Ctrl+Z, Ctrl+Y — dùng được cả khi con trỏ đang ở nút/thanh trong bảng; riêng khi đang gõ ô số thì Ctrl+Z là hoàn tác chữ đang gõ). Kéo thanh liên tục chỉ ghi **một** bước Hoàn tác. Đang «Phát thử» thì bảng bị khoá.
- Kích thước và vị trí vẫn chỉnh bằng kéo/chấm trên khung như mọi lớp; hiệu ứng xuất hiện ở ô «Hiệu ứng» (Mờ dần/Trượt/Phóng to/Sáng rực).
- Dữ liệu mẫu không đổi (R2): các trường `fit`, `radius`, `opacity`, `rotate` đã có từ U12.2b.c; mẫu cũ mở y hệt.

Cách làm lõi: `renderer/tpl-imgprops.js` (phần thuần `setFit/setRadius/setOpacity/setRotate` test bằng node; giao diện cắm vào trình soạn như `tpl-props.js`). Test: `tpl-layer-add-test` (thuần, trong `check`), `tpl-image-props-ui-test` (Chromium, trong `check:ui`). Chưa kiểm chứng trên Windows thật. **Với bước này, đề xuất U12.2b («+ Chữ / + Chữ lồng / + Hình… + bảng thuộc tính») đã làm xong.**

## U7.10 — Minh hoạ 3D sân khấu
Map LED → khối **MINH HOẠ 3D (chỉ xem)**: chọn Phẳng/Cong, góc khớp giữa hai cột (0–30°), kéo thanh góc nhìn. Hình dựng từ cấu hình **CABIN LED** đang soạn và hiện tổng góc, bán kính, dây cung, độ sâu, số cabin, diện tích. Chỉ là hình minh hoạ lắp đặt: không đổi cỡ canvas, vùng, hay hình xuất ra LED; lựa chọn chỉ nhớ theo máy, không đi cùng dự án.

## Giai đoạn S — quy tắc riêng

- **R16 Giống về bố cục / luồng thao tác / tỉ lệ / phong cách, KHÔNG chép thương hiệu.** Giữ tên **SLED Control Center**, logo SLED, icon tự vẽ (`icons.js`), không dùng chữ «KLED», «LED STUDIO», «ketx-led-karaoke», không chép ảnh/thumbnail hiệu ứng/mẫu của app mẫu. Nhãn tiếng Việt có thể trùng từ thông dụng (Tự chạy, Replay, Màn chờ, Long View…) vì app đã có sẵn.
- **R17 KARAOKE: đổi theo Ảnh 24 nhưng giữ đường lui.** Đợt ảnh 2 cho thấy KARAOKE của app mẫu cũng có bố cục mới (3 cột + Master), nên R15 («KARAOKE bất di bất dịch») được thay bằng: bố cục cũ vẫn còn dưới tên **«Cổ điển»** (bật ở Cài đặt → Giao diện), bố cục mới là mặc định sau bước S9.2. Trước S9.2, KARAOKE vẫn y nguyên và `karaoke-baseline-ui-test.js` phải xanh; từ S9.2 test đó chạy với «Cổ điển».
- **R18 Giữ nguyên id và hành vi cũ.** Khung mới **di chuyển / bọc** phần tử cũ (cùng `id`, cùng sự kiện) thay vì viết lại, để ~518 test hiện có không vỡ. Test nào buộc phải sửa vì vị trí đổi → ghi rõ trong nhật ký bước (ngoại lệ R14, vì bạn yêu cầu đổi giao diện).
- **R19 Hai bộ ảnh mẫu hơi khác nhau** (Ảnh 1–5, 8–11: thanh trên có 8 nút thể loại + hàng transport rộng; Ảnh 6–7, 12–19: nút «Hot» gom thể loại + transport nằm trong khung Program). **Theo bộ mới (Ảnh 6–7, 12–19)** làm chuẩn; chi tiết ô clip và Cài đặt nguồn lấy từ Ảnh 1–5 (bộ mới không có ví dụ ô có clip).
- **R19b Nhãn tiếng Việt.** Ảnh 25–32 (SMIX) dùng nhãn tiếng Anh (Composition, Layer, Column…), còn Ảnh 37 (SMIX, đợt 3) dùng tiếng Việt (Lớp, Cột, Hiệu ứng, Kho, Màu, Từ máy, Nhịp/phút, GÕ NHỊP, GHI HÌNH…). **Cấu trúc theo Ảnh 25–32, nhãn theo tiếng Việt như Ảnh 37** (app của bạn là tiếng Việt).
- **R20 CSS:** sửa `dashboard.src.css` rồi sinh `dashboard.css` (R7). Token mới đặt ở file riêng `ui-tokens.css`, chỉ áp cho FULL/SMIX.
- **R21 Không đổi dữ liệu người dùng ngoài ý muốn:** việc nâng lưới clip 12 → 16 ô (bước S4.1) phải đọc được dự án cũ (R2) và không làm mất clip.
- **R22 Hiệu ứng sân khấu và Template phải NẰM TRONG APP và THẤY ĐƯỢC.** Mọi mẫu đóng sẵn trong file `.exe`, chạy được khi không có mạng (Thư viện Mẫu tải về chỉ là phần thêm). Một tính năng chỉ được tick khi **mở app thật (Electron) thấy nó trên màn hình và bấm dùng được**; có file trong mã nguồn hoặc test với bridge giả xanh chưa đủ. **Template và hiệu ứng phải CHUYỂN ĐỘNG, không phải ảnh tĩnh** — cả ở ô xem trước, Preview, Program và LED/TV; không dùng ảnh chụp làm thumbnail (chỉ Xuất PNG là ảnh tĩnh). Áp dụng cho cả các bước đã tick ở giai đoạn trước (ngoại lệ của «không kiểm tra lại code đã làm»).
- **R23 Tên file zip có thời gian xuất.** Ngay sau tên bước thêm `.ngày.tháng.năm-giờ.phút`, lấy đúng **lúc xuất file zip** (giờ Việt Nam, 24 giờ, ngày/tháng/giờ/phút đủ 2 chữ số, năm 4 chữ số). Ví dụ bước SA.1 xuất lúc 14:05 ngày 29/12/2026: `youtube-player-windows-upd2-SA.1.29.12.2026-14.05.zip`. Lệnh lấy chuỗi thời gian: `TZ=Asia/Ho_Chi_Minh date +%d.%m.%Y-%H.%M`.

### Cửa sổ Map LED (giai đoạn S)
- **Map LED:** ☐ «Hiện khung vùng lên LED» để căn vùng ngoài sân khấu; «Khoanh» chọn nhiều vùng không cần Shift.
- **Hiệu chuẩn:** «Ô cờ 1 px», «Thanh RGB», «Thang xám»; «Tắt chẩn đoán» để về hình đang phát. «PNG Program» xuất cấu hình đang dùng.
- **3D sân khấu:** kéo chuột để xoay; chỉ là hình minh hoạ, không đổi hình xuất.
- **Output:** đặt cỡ canvas, «Theo màn hình LED», lệch X/Y (chỉ khi chiếu đúng điểm ảnh 1:1). Đang Khóa show thì không đổi được.

## Giai đoạn S: việc cần thử trên Windows trước khi chốt

Đến 31/12/2026 các bước S mới được kiểm trên Linux. Build .exe bằng GitHub Actions (docs/BUILD_GITHUB.md), thử với màn LED/TV thật:

1. SA.2 và S11.3: mở danh sách LED FX, Template khi đang phát; Program/LED không giật (xem FPS).
2. SA.6: ngắt mạng, hiệu ứng và Template vẫn thấy và bật được.
3. FULL ở 1920×1080 và 1366×768 (cả DPI 125%): không tràn, không mất nút.
4. KARAOKE bố cục «Mới» và «Cổ điển»: tìm bài, thêm, phát.
5. SMIX: chạy ô, tắt lớp, đổi hoà trộn, khung video Program.
6. Cửa sổ Map LED: 4 tab, Blackout, Output.
7. Trình soạn Template: đổi thông tin lễ, đổi nền, Hoàn tác, Lên LED.
8. Biểu tượng trên thanh tác vụ, Alt-Tab, file .exe.
9. Đo FPS 4 mẫu «Tia tâm» (U22.1).
10. Chấm tay theo docs/ui-chuan/cham-tay.md.

## Âm thanh khi diễn (kế hoạch T)
- **Mất loa ra:** loa chọn tay bị rút thì nhạc tạm dừng (đổi ở Cài đặt → «Khi mất loa»). Cắm lại rồi bấm Phát, nhạc vào dần 2 giây.
- **Dừng tiếng (giữ):** giữ 0,5 giây để tắt mọi âm thanh, hình LED giữ nguyên. Có thể gán phím tắt.
- **Hết bài: Phát tiếp / Dừng:** công tắc trên đầu Playlist (FULL/SMIX).
- **Hoàn tác xoá:** 10 giây sau khi xoá bài khỏi hàng đợi.
- **Giờ hết nhạc:** hiện dưới tổng thời lượng hàng đợi.
- **Cân độ to:** bật trong Cài đặt; chỉ hạ bài to, chỉ với file trong máy.
- **Âm lượng riêng, ghi chú:** đặt trong hộp «Cắt đoạn cần phát».
- **Lỡ gõ chữ khi ĐANG DIỄN:** M, O, W, L, Space bị khoá 1,5 giây. Chữ đầu của từ nếu là M/O/W/L vẫn chạy.

## Nhận đăng ký dùng thử (U21.1c)
Dùng thử 7 ngày. Khi `main/trial-endpoint.js` còn để trống, app không thu và không gửi gì.
1. Tạo một Google Sheet mới, mở **Tiện ích mở rộng → Apps Script**, dán nội dung `tools/trial-receiver/Code.gs` rồi lưu.
2. **Triển khai → Tạo bản triển khai mới → Ứng dụng web**: «Thực thi với tư cách: Tôi», «Ai có quyền truy cập: Bất kỳ ai».
3. Chép địa chỉ kết thúc bằng `/exec` vào `main/trial-endpoint.js`: `url` là địa chỉ đó, `to` là tên người hoặc đơn vị nhận (hiện cho người dùng trước khi họ bấm).
4. Build lại `.exe`, bấm «Dùng thử» trên một máy chưa dùng thử và xem Sheet có dòng mới.

Địa chỉ này công khai trong app nên người khác có thể gửi dữ liệu rác vào Sheet. Sheet chứa họ tên, số điện thoại khách: đừng chia sẻ công khai.

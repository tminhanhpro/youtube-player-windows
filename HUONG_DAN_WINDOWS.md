# YOUTUBE PLAYER cho Windows

Bản Windows của Youtube Player (Electron). Giữ nguyên remote điện thoại (quét QR) của bản Android TV.

## Build file .exe trên GitHub
1. Đưa toàn bộ thư mục này lên một kho GitHub (có thể là kho riêng, hoặc để cạnh bản Android – hai workflow không đụng nhau).
2. Vào **Actions → Build EXE (Windows) → Run workflow**.
3. Xong, tải `youtube-player.exe` ở mục **Releases** (hoặc Artifacts). Bấm đúp là chạy, không cần cài.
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
- [x] GĐ11: Khung 3 chế độ (KARAOKE · FULL · KMIX) — lưu chế độ, nút "Chế độ" + menu, ẩn/hiện theo class trên `<body>`, nhớ khi mở lại app, `/api/mode` + điện thoại, giữ nguyên nhạc và hàng đợi khi đổi chế độ, tài liệu. (Chưa có tính năng LED nào: các chế độ FULL/KMIX chỉ là khung để GĐ13 trở đi gắn vào.)
- [x] GĐ12: Karaoke thông minh — chip lọc (Tone nam / Tone nữ / Song ca / Beat chuẩn / Nhạc sống / Remix) trên máy tính và điện thoại, cuộn tải thêm đúng chip, ưu tiên bản có lời, thể loại gợi ý + 8 nút gợi ý nhanh (Hot · TikTok · AI · DJ · Bolero · Chill · Instrumental · Nền LED), thể loại tự bật/tắt Karaoke, dòng trạng thái ghi câu tìm thật, tài liệu.
- [ ] GĐ13 (đang làm): Bàn LED (chế độ FULL) — đã xong: logic chuyển cảnh ở main, hộp clip + FTB trên cửa sổ TV, ngăn "Bàn LED" với Preview, Cut/Fade/FTB, Merge/Wipe/T-Bar, "Tự về Karaoke khi có bài mới", test nối cả chuỗi, tài liệu, cài đặt chuyển cảnh, nút Quick Play, thời gian FTB, Stinger, test nối cả chuỗi Stinger (bước 1–15). Còn: 4 ô T-Bar (16), CubeZoom tuỳ chọn (17).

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
3. **Thư mục lưu**: mặc định `Nhạc\Youtube Player` (thư mục Music của Windows). Bấm **Đổi thư mục…** để đổi, **Mặc định** để quay lại, **Quét lại** nếu bạn tự chép/xoá file, **Mở thư mục** để xem file.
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
**Bộ bài** là một buổi tiệc (ví dụ "Đám cưới 20/12", tối đa 30 bộ). **Lá bài** là một việc cần làm trong buổi đó (ví dụ "Cắt bánh", tối đa 60 lá mỗi bộ). Mỗi lá thuộc một trong 4 loại: **hiệu ứng riêng**, **nhạc/video trong máy**, **bài YouTube**, **chữ chào mừng**; hoặc là **ô trống** (có tên nhưng chưa gán nội dung).
1. **Soạn bộ bài:** bấm nút **Kịch Bản** ở cột trái (dưới Hiệu Ứng Riêng). Bên trái là danh sách bộ bài, bên phải là các lá bài. Tạo bộ mới, hoặc tạo từ **mẫu dựng sẵn** (Đám cưới, Sinh nhật, Thôi nôi: các ô Đón khách → Cắt bánh → Mời rượu... chỉ việc gán nhạc). Đổi tên, đổi biểu tượng, **nhân bản** cả bộ, đổi chỗ bằng kéo **≡**, và **✕ xoá** (bấm hai lần liên tiếp mới xoá).
2. **Thêm lá bài:** chọn từ bảng hiệu ứng, thư viện nhạc trong máy, bài Yêu thích hoặc mẫu chữ chào mừng. Nút **Lưu hàng đợi hiện tại thành bộ bài** rất tiện khi bạn đã xếp nhạc xong. Ô trống thì bấm **Gán nội dung…** để gán sau. Nhạc có hai kiểu: **phát ngay** hoặc **vào hàng đợi**.
3. **Nạp cả bộ vào hàng đợi:** bấm **Nạp cả bộ vào hàng đợi** (cạnh **+ Thêm lá bài…**) để lấy các lá nhạc trong máy và YouTube theo đúng thứ tự lá bài; hiệu ứng, chữ và ô trống được bỏ qua; bài trùng hoặc đã có trong hàng đợi chỉ thêm một lần. App báo kết quả ở dòng trạng thái (đã nạp mấy bài, mấy bài thiếu file, hàng đợi đầy...).
4. **Chế độ dùng khi buổi tiệc diễn ra:** bấm **▶ Dùng bộ này**, các lá hiện thành lưới nút lớn. Bấm một lá để chạy lá đó (bấm lại sẽ chạy lại). Phím **Space** hoặc **Enter** chạy lá kế tiếp, giống clicker của MC: lá chưa chạy và dùng được, bỏ qua ô trống và lá bị mất file. Lá đã chạy được đánh dấu, nút **Đặt lại** xoá dấu để chạy lại từ đầu. Dấu "đã chạy" của mỗi bộ được giữ riêng và nhớ cả khi tắt mở app giữa buổi. Phím 1–9 vẫn dành cho hiệu ứng riêng, nên lá bài chỉ dùng Space/Enter và chuột.
5. **Trên điện thoại remote:** hàng nút phụ có nút **Kịch bản**. Bấm vào sẽ mở bộ đang dùng trên máy tính (chỉ có một bộ thì mở luôn; không thì chọn trong danh sách). Có nút lớn **▶ Kế tiếp: tên lá** và lưới các lá bài: lá kế tiếp có viền vàng, lá đã chạy mờ kèm dấu ✓, ô trống và lá mất file bị mờ. Dấu "đã chạy" đồng bộ hai chiều với máy tính (điện thoại tự cập nhật mỗi 3 giây). **Đặt lại** phải bấm hai lần trong 3 giây. Điện thoại chỉ thấy tên, biểu tượng, loại và trạng thái của lá, không xem được đường dẫn file hay nội dung chữ. Tối đa 5 lần chạy mỗi giây từ tất cả điện thoại cộng lại; riêng **Kế tiếp** cách nhau ít nhất 0,5 giây để bấm đúp không nhảy cóc một lá.
6. **Khi có sự cố:** lá bị mất file (xoá file, rút ổ đĩa) hoặc trỏ tới hiệu ứng đã bị xoá sẽ ghi **Bị mất** (đỏ trong chế độ dùng) và báo khi bấm, không đánh dấu đã chạy; cắm lại ổ đĩa thì lá dùng được trở lại. Hàng đợi đầy thì lá nhạc không chạy và không bị đánh dấu, hết đầy bấm lại được. Xoá một hiệu ứng ở bảng Hiệu Ứng Riêng không xoá lá bài đang dùng nó, lá chỉ báo mất.
7. **Lưu ý:** bộ bài lưu đường dẫn tuyệt đối tới file nhạc (giống thư viện nhạc trong máy). Chép app sang máy khác thì các lá nhạc sẽ báo mất file; chưa có tính năng xuất/nhập bộ bài.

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

## Chế độ làm việc (KARAOKE · FULL · KMIX)
Thanh trên cùng có một nút **Chế độ** (ghi chế độ đang dùng). Bấm vào để chọn:
| Chế độ | Dùng để | Hiện nay |
|---|---|---|
| **KARAOKE** (mặc định) | Chỉ tìm và chọn bài để hát | Giao diện y như các bản trước |
| **FULL** | Karaoke + hình LED | Có ngăn **Bàn LED** ở đáy màn hình (xem mục "Bàn LED" bên dưới) |
| **KMIX** | Nhiều lớp, nhiều vùng LED | Mới chỉ đổi nhãn; cửa sổ KMIX sẽ có ở các giai đoạn sau |

- **Nguyên tắc:** người dùng cũ cập nhật xong vẫn thấy KARAOKE giống hệt trước (chỉ hơn đúng nút "Chế độ"). Mọi thứ thuộc về LED sau này chỉ hiện ở FULL hoặc KMIX, ẩn hoàn toàn ở KARAOKE.
- **Bàn phím:** Enter mở menu (con trỏ nằm ở chế độ đang dùng) · ↑/↓ chuyển mục (chạy vòng), Home/End về mục đầu/cuối · Enter hoặc Space chọn · Escape đóng và trả con trỏ về nút "Chế độ" · bấm ra ngoài cũng đóng.
- **Đổi chế độ không đụng vào nhạc:** bài đang hát vẫn chạy, bài đang tạm dừng vẫn dừng đúng chỗ, hàng đợi, âm lượng và màn hình TV (LIVE / chờ / đen) giữ nguyên. Đổi chế độ chỉ đổi giao diện.
- **Nhớ chế độ:** tắt mở lại app thì vào đúng chế độ đã chọn (lưu trong `settings.json`, khoá `uiMode`). File lưu bị hỏng hoặc có giá trị lạ thì về KARAOKE. Hàng đợi vẫn khôi phục theo tuỳ chọn khôi phục hàng đợi như cũ, không liên quan đến chế độ.
- **Điện thoại:** trang remote theo chế độ của máy tính (đổi ở máy tính thì điện thoại đổi theo trong khoảng 1 giây). Hiện chưa có nút mới nào trên điện thoại; các nút LED sau này sẽ chỉ hiện ở FULL/KMIX. Cho người làm tích hợp: `GET /api/mode` trả `{"mode":"KARAOKE"}`; `POST /api/mode` với `{"mode":"FULL"}` để đổi (giá trị lạ trả lỗi 400 `INVALID_MODE`); `/api/state` cũng kèm trường `mode`.
- **Ngăn "Bàn LED"** chỉ hiện ở FULL: mặc định đóng, và app nhớ nó đang mở hay đóng qua các lần đổi chế độ và mở lại app (khoá `ledDrawerOpen`).
- **Về KARAOKE khi LED đang chiếu clip:** app tự cắt về Karaoke (để ca sĩ thấy lời) và báo "Đã về Karaoke"; nhạc không bị ngắt. Rời KMIX thì chỉ đóng cửa sổ KMIX, trạng thái giữ lại (làm ở GĐ18).

## Bàn LED (chế độ FULL): soi trước clip rồi đưa lên LED
Chỉ có ở chế độ **FULL**; ở KARAOKE và KMIX ngăn này ẩn hoàn toàn. Đóng sẵn thì chỉ là **một thanh mỏng** ở đáy màn hình ghi "BÀN LED" và cảnh đang chiếu (`KARAOKE`, `LED: tên clip`, `T-BAR 40%` hoặc `ĐEN (FTB)`). Bấm thanh để mở/đóng (app nhớ lần sau, khoá `ledDrawerOpen`).
- **Cách dùng:** bấm **CHỌN CLIP…** chọn một video hoặc hình ảnh trong máy → clip hiện ở khung **Preview** nhỏ (chạy lặp, tắt tiếng; **chưa lên LED**). Rồi:
  - **CUT**: lên LED ngay lập tức.
  - **FADE**: lên LED bằng chuyển cảnh đang chọn (mặc định Fade 0,8 giây). Nút nhỏ ngay bên phải ghi thời gian hiện tại; bấm vào mở menu **KIỂU** (Fade · Merge · Wipe ← → ↑ ↓) và **THỜI GIAN** (0,3 · 0,5 · 1 · 2 · 3 giây).
  - **QUICK PLAY**: như FADE nhưng dùng hiệu ứng và thời gian đặt riêng trong ⚙ (không đổi nút FADE). Khoá khi chưa có clip soi trước hoặc clip đó đang chiếu rồi. Rê chuột vào nút để xem đang đặt gì.
  - **T-BAR**: thanh kéo tay. Kéo dần từ hình đang chiếu sang clip đang soi trước (theo kiểu đã chọn); kéo hết cỡ = lên LED hẳn, kéo về 0 = huỷ, hình đang chiếu giữ nguyên. Bấm CUT, FADE hoặc KARAOKE ↔ LED giữa chừng thì T-Bar bị huỷ.
  - **FTB** (Fade To Black): màn LED tối dần và nhạc nhỏ dần trong thời gian đặt ở ⚙ (mặc định 1 giây); bấm lại để sáng lại (cùng thời gian). Clip và karaoke bên dưới không bị gỡ.
  - **KARAOKE ↔ LED**: đang chiếu clip thì về Karaoke (dùng kiểu chuyển cảnh đã chọn), đang ở Karaoke thì đưa clip đang soi trước lên lại.
- **Karaoke vẫn chạy bên dưới:** Bàn LED chỉ quyết định hình nào hiện lên trên. Bài đang hát, hàng đợi, âm lượng và vị trí phát không bị đụng. Khung phát nhỏ trên máy tính chính là khung Program (chiếu giống hệt màn TV/LED).
- **⚙ Quick Play** (khoá `quickPlayFx`, `quickPlaySec` trong `settings.json`): chọn **Quick Play dùng** một trong **Theo T-Bar** (mặc định: theo kiểu đang chọn ở nút FADE, kể cả hướng Wipe) · **Cut** · **Fade** · **Merge** · **Wipe** (hướng theo kiểu đang chọn, mặc định sang trái); và **thời gian** 0,5 · 1 (mặc định) · 2 · 3 · 5 giây (cài đặt hợp lệ là 0,2–5 giây, giá trị lạ về 1 giây). Cut luôn tức thì nên không dùng thời gian.
- **⚙ Thời gian FTB** (khoá `ftbSec`): 0,5 · 1 (mặc định) · 2 · 3 · 5 · 10 giây (cài đặt hợp lệ là 0,2–10 giây, giá trị lạ về 1 giây). Rê chuột vào nút FTB để xem đang đặt bao lâu.
- **⚙ "Tự về Karaoke khi có bài mới"** (mặc định **BẬT**): bài karaoke mới bắt đầu thì Bàn LED tự về Karaoke để ca sĩ thấy lời. Tắt đi nếu muốn giữ hình LED qua các bài. Nạp lại cùng một bài (thử lại, đổi nguồn phát) không tính là bài mới. Lưu trong `settings.json`, khoá `ledAutoK`.
- **Clip:** video hoặc hình ảnh trong máy, đường dẫn tuyệt đối. Clip mặc định **tắt tiếng**; tiếng clip (nếu bật) đi theo âm lượng đang dùng. File bị mất hoặc sai định dạng thì app báo "Không mở được clip này" và không đổi gì.
- **Cửa sổ TV/HDMI mở sau** (vừa cắm màn hình) tự hiện đúng cảnh đang chiếu.
- **Bàn phím:** mọi nút có `nav` nên đi được bằng mũi tên; menu Kiểu/Thời gian và menu ⚙: ↑/↓ chuyển mục (chạy vòng), Home/End, Enter hoặc Space chọn, Escape chỉ đóng menu (không đóng ngăn) và trả con trỏ về nút mở nó; bấm ra ngoài cũng đóng. **T-Bar** bằng phím: ←/→ nhích 5% · PageUp/PageDown 20% · Home = huỷ · End = lên LED · Escape = huỷ khi đang kéo dở; ↑/↓ vẫn đi sang nút khác. Kéo chuột gần sát hai đầu (dưới 3% hoặc trên 97%) thì thanh tự hít về 0 hoặc 100. Bấm Space trên nút/menu của Bàn LED **không** làm nhạc tạm dừng.
- **⚙ Stinger** (khoá `stingers` trong `settings.json`): video chạy **che màn LED** lúc chuyển cảnh, tới điểm cắt thì hình bên dưới được đổi, hết video thì tự ẩn. Có 2 ô. Trong ⚙, mục **STINGER** có mỗi ô một hàng: bấm tên ô để **chọn file video**, ô **Cắt … ms** (lúc đổi hình, tính từ đầu video stinger; 0–10000, mặc định 500; gõ số lạ thì ép về khoảng cho phép), nút **✕** để bỏ file (thời điểm cắt vẫn giữ). Muốn dùng, chọn **Stinger 1** hoặc **Stinger 2** ở mục **Quick Play dùng**, rồi bấm **QUICK PLAY** như thường; số giây của Quick Play không áp dụng cho stinger (video dài bao lâu thì chạy bấy lâu).
  - **Nên dùng file `.webm`** (VP8/VP9 có kênh trong suốt). File `.mp4`/`.mov` không có nền trong suốt nên nền sẽ đen kín che hết màn; chọn file loại đó app sẽ báo "có thể không trong suốt" nhưng vẫn cho dùng.
  - Chưa chọn file, file bị mất hoặc không phải video thì Quick Play tự chạy **Fade** (không bao giờ kẹt); trong ⚙ ô đó ghi "File bị mất".
  - Stinger chạy **không tiếng**, chỉ ở khung Program (TV/HDMI và khung phát nhỏ), **không** chạy ở Preview. Clip mới được tải sẵn trong lúc stinger chạy nên đổi hình đúng điểm cắt. Bấm CUT, FADE, T-BAR, KARAOKE ↔ LED hoặc có bài karaoke mới (khi bật "Tự về Karaoke") giữa chừng thì stinger dừng ngay; FTB và Preview không làm stinger dừng. Chế độ màn hình đen/chờ che cả stinger.
  - Khi gõ vào ô **Cắt … ms**, các phím tắt (1–9 hiệu ứng, M, O, W, F, +/−, Space) không hoạt động, nên gõ số thoải mái. Trong menu ⚙, mũi tên ↑/↓ bỏ qua nút đang khoá (✕ của ô chưa có file).
- **Sẽ có ở các bước sau của GĐ13:** 4 ô T-Bar. Lưới 12 clip ở GĐ14.

## Karaoke thông minh: chip lọc, thể loại gợi ý, câu tìm thật
- **Chip lọc** nằm ngay dưới ô tìm kiếm, một hàng duy nhất (cửa sổ chật thì cuộn ngang, lăn chuột cũng cuộn): **Tone nam · Tone nữ · Song ca · Beat chuẩn · Nhạc sống · Remix**. Bấm để bật/tắt, chip đang bật đổi màu. Bật tối đa **3 chip** cùng lúc (bấm chip thứ 4 thì app báo, không đổi). Nút **Bỏ lọc** chỉ hiện khi có chip đang bật.
- Bật/tắt chip thì app **tự tìm lại câu đang xem** (giống nút Karaoke). Đang xem Yêu thích hoặc bài của một kênh thì không bị đá ra: chip áp dụng cho lần tìm sau. Tìm theo tên kênh không ghép chip. Chip không lưu qua lần mở lại app (giống nút Karaoke).
- **Trên điện thoại** có cùng 6 chip, cùng thứ tự, dùng chung với máy tính (bật ở máy nào thì máy kia đổi theo). Dải chip ẩn khi đang tìm theo Kênh. Cho người làm tích hợp: `POST /api/search-filters` với `{"ids":["tone_nam","remix"]}` ghi đè cả danh sách (id lạ/trùng bị bỏ, tối đa 3; thiếu `ids` trả lỗi 400 `INVALID_FILTERS`); `/api/state` có trường `searchFilters`.
- **Câu tìm thật** = câu bạn gõ + từ khoá các chip + chữ "karaoke" (nếu Karaoke đang bật và câu chưa có "karaoke" hay "beat"). Dòng trạng thái dưới ô tìm kiếm ghi rõ, ví dụ: `Kết quả cho “bolero” · câu tìm thật: “bolero tone nam karaoke”`. Không có chip và không bật Karaoke thì dòng giữ y như cũ.
- **Cuộn tải thêm không bị lẫn:** các trang cuộn của một lần tìm luôn dùng đúng chip và Karaoke của lần tìm đó, đổi chip giữa chừng không làm lẫn kết quả.
- **Ưu tiên bản có lời:** khi Karaoke bật, kết quả có "karaoke / lyrics / beat" trong tiêu đề được đưa lên trước. Chỉ đổi thứ tự, không bỏ kết quả nào.
- **Thể loại gợi ý** nằm chung trong menu **Danh Mục** (không có khu riêng): Bolero, Nhạc Trịnh, Nhạc Trẻ, Cưới Hỏi, Thiếu Nhi, Nhạc Xuân, Quê Hương, Cách Mạng, và 7 nút nhanh **Hot · TikTok · AI · DJ · Chill · Instrumental · Nền LED**. Người dùng mới có sẵn. Người dùng cũ **không bị ghi đè**: bấm **Thêm thể loại gợi ý** trong menu Danh Mục để nối phần còn thiếu vào cuối (bấm lại thì báo đã đủ; tối đa 60 thể loại).
- **Thể loại tự bật/tắt Karaoke:** thể loại có trường `kar` (`on` = bật, `off` = tắt) sẽ đặt Karaoke trước khi tìm. "Nền LED" là `off` (nền động không cần chữ karaoke) nên chọn nó thì Karaoke tự tắt và app báo; thể loại không có `kar` giữ nguyên trạng thái hiện tại. Trường `kar` được lưu cùng thể loại trong `settings.json` (khoá `cats2`) và không mất khi sửa tên, di chuyển hay xoá mục khác.

## Chẩn đoán lỗi phát video
Mỗi lần lấy link video, app ghi nhật ký vào `%APPDATA%\youtube-player-windows\youtube-player.log` (OK/FAIL, thời gian, lý do). Khi báo "Không phát được bài này", lý do ngắn cũng hiện ngay dưới dòng báo lỗi trong khung phát.

## Micro (tìm bằng giọng nói) trên máy tính
Electron không có dịch vụ nhận giọng nói của Google, nên nút micro mở **Nhập bằng giọng nói của Windows (Win+H)** vào ô tìm kiếm: nói xong bấm Enter. Cần Windows 10/11, bật "Nhận dạng giọng nói trực tuyến" và có micro. Trên điện thoại: dùng phím micro của bàn phím.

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
- Muốn bớt tuyển tập (tuỳ chọn, mặc định TẮT): mở file `settings.json` trong thư mục dữ liệu app (`%APPDATA%\\youtube-player-windows`), thêm `"searchMaxMin": 10` để chỉ giữ video tối đa 10 phút (số phút tuỳ ý, `0` = không giới hạn) và/hoặc `"searchStrict": true` để bỏ video có tiêu đề kiểu tuyển tập (playlist, tuyển tập, nonstop, top 10, 1 giờ, mix...), rồi mở lại app.
- Mỗi lần cuộn gần cuối, app gom thêm ít nhất khoảng 12 bài (tối đa 4 lô của YouTube). Tối đa 300 bài cho mỗi từ khoá.
- Nếu cuộn mà không ra thêm, xem **Cài đặt → Báo cáo lỗi / nhật ký phát video**, các dòng bắt đầu bằng "TÌM KIẾM" cho biết app lấy kết quả từ nguồn nào và còn trang tiếp hay không.

## Vị trí các nút trên màn hình máy tính
- Hai nút **MC nói** (hạ nhạc) và **Fade out** nằm ở thanh trên cùng, ngay bên trái biểu tượng wifi / Online. Phím tắt **M** và **O** vẫn dùng như cũ.
- Dưới khung đang phát, hai nút cuối hàng điều khiển giờ là **giảm âm lượng** và **tăng âm lượng** (mỗi lần bấm 5%, giống phím **-** và **+**).

## Tìm kiếm cuộn không giới hạn
Kết quả tìm kiếm tự tải thêm khi cuộn gần cuối (cả điện thoại và máy tính), giống YouTube; trên điện thoại còn có nút **Tải thêm ⌄** (và **thử lại** khi rớt mạng giữa chừng). Chỉ dừng khi YouTube hết kết quả (trần an toàn 5000 bài).

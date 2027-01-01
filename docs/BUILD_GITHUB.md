# Build SLED Control Center trên GitHub

1. **Khoá phiên bản thư viện (một lần):** trên máy có mạng chạy `npm install`, commit `package-lock.json`. Workflow tự chuyển sang `npm ci`.
2. **Build:** tự chạy khi push lên `main` (bỏ qua thay đổi chỉ ở file `.md`), hoặc Actions → *Build va phat hanh* → Run workflow. `bundle_ffmpeg`, `check_blocking` bật sẵn.
3. **Tải:** Releases, tag `win-v1.N`, file `SLED-Control-Center.exe` (phiên bản `1.N.0`); hoặc mục Artifacts.
4. **Cảnh báo:** app chưa ký mã nên SmartScreen sẽ hỏi (Thông tin thêm → Vẫn chạy). Antivirus có thể báo nhầm `yt-dlp.exe`. ffmpeg đi kèm là bản GPL.
6. **macOS (đang tắt, bật bằng biến repo `BUILD_MAC` = `true`):** `.dmg` cho arm64 và x64, ký ad-hoc (chưa notarize): nếu không mở được, chạy `xattr -cr "/Applications/SLED Control Center.app"`. Chưa kèm ffmpeg, chưa tự cập nhật.
5. **Khi build lỗi:** mở bước màu đỏ xem log. "Sai SHA-256" hoặc lỗi tải: chạy lại sau vài phút. Bản Release cũ vẫn giữ nguyên.

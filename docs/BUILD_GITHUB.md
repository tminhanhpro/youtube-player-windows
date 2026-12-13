# Build SLED Control Center trên GitHub

1. **Khoá phiên bản thư viện (một lần):** trên máy có mạng chạy `npm install`, commit `package-lock.json`. Workflow tự chuyển sang `npm ci`.
2. **Build:** GitHub → Actions → *Build EXE (Windows)* → Run workflow. `bundle_ffmpeg` bật sẵn; `check_blocking` tắt sẵn.
3. **Tải:** Releases, tag `win-v1.N`, file `SLED-Control-Center.exe` (phiên bản `1.N.0`); hoặc mục Artifacts.
4. **Cảnh báo:** app chưa ký mã nên SmartScreen sẽ hỏi (Thông tin thêm → Vẫn chạy). Antivirus có thể báo nhầm `yt-dlp.exe`. ffmpeg đi kèm là bản GPL.
5. **Khi build lỗi:** mở bước màu đỏ xem log. "Sai SHA-256" hoặc lỗi tải: chạy lại sau vài phút. Bản Release cũ vẫn giữ nguyên.

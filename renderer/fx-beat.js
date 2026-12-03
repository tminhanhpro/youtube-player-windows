'use strict';
// GĐ19.5 — nền LED FX bật "theo nhịp" (khung soi trước của Bàn LED) chớp theo đồng hồ BPM của KMIX. Không có giao diện; chỉ nghe kênh nhịp và chuyển cho bộ vẽ.
(function () { if (window.ytp && window.createMixer && window.createMixer.beat) window.ytp.on('kmix-beat', info => window.createMixer.beat(info)); })();

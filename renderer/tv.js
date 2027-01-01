'use strict';
// Cửa sổ chiếu lên màn hình lớn (HDMI): chỉ có khung phát toàn màn hình, không có giao diện điều khiển.
const $ = id => document.getElementById(id);
const bridge = window.ytp; // KHÔNG đặt tên trùng "ytp": contextBridge đã khai báo window.ytp, khai báo lại bằng const sẽ gây SyntaxError
const player = window.createPlayer($('vbox'), (kind, key, a, b) => bridge.send('player-event', { kind, key, a, b }));
// Bàn LED (GĐ13): hộp clip nằm trên karaoke, dưới hiệu ứng; trạng thái ở main, cửa sổ chỉ vẽ theo lệnh 'mixer'. Cửa sổ TV là cửa sổ "chủ" nên clip có tiếng (nếu clip bật audio).
const led = window.createLedOut({ mixbox: $('mixbox'), ftb: $('ftb'), stinger: $('stingerVid'), player, role: 'program', onEnded: clip => { if (clip && typeof clip.id === 'string') bridge.send('mixer-ended', { clipId: clip.id }); } });   // 21A.2: Tự chạy chờ video chạy hết (main chỉ nhận từ cửa sổ chủ)
bridge.on('player', c => player.command(led.onPlayer(c)));
// Phát lại (GĐ21R.4): lệnh `mixer` {type:'replay'} đi vào lớp riêng, KHÔNG qua Bàn LED (không đụng trạng thái clip/FTB). Hết thì tự ẩn, hình cũ hiện lại.
const replay = window.createReplayLayer({ box: $('replaybox') });
bridge.on('mixer', c => { if (c && c.type === 'replay') replay.handle(c); else led.onMixer(c); });
bridge.on('player', c => { if (c && c.type === 'screen') $('fx').style.visibility = c.mode === 'TEST' ? 'hidden' : ''; });
bridge.on('player', c => { if (c && c.type === 'screen') replay.setScreenHidden(c.mode === 'BLACK' || c.mode === 'STANDBY' || c.mode === 'TEST'); });
// SMIX (GĐ18.4): nhiều lớp clip + độ mờ + chế độ trộn. Main gửi kế hoạch vẽ qua kênh 'kmix-render'; cửa sổ chỉ vẽ theo kế hoạch (không giữ trạng thái riêng). Rời chế độ SMIX thì kế hoạch rỗng -> dọn hết lớp.
const kx = window.createKmixLayers($('kmixbox'), { muted: false });
led.attach(kx);
bridge.on('kmix-render', p => kx.apply(p));
 bridge.on('kmix-beat', info => window.createMixer.beat(info));   // 19.5: nền LED FX bật "theo nhịp" chớp theo đồng hồ BPM của SMIX
bridge.on('mode', () => { bridge.call('kmixRender').then(p => kx.apply(p), () => {}); });   // đổi chế độ: hỏi lại kế hoạch (rời SMIX thì rỗng)
// Đồng hồ FPS (GĐ18.8): chỉ đo khi cửa sổ SMIX đang mở (main gửi 'kmix-fps-watch'); mỗi giây báo 'kmix-fps' về main. Tắt thì không hẹn khung nào, không tốn máy.
const fpsm = window.createFpsMeter({});
let fpsT = null;
function fpsWatch(on) {
  if (on) { if (fpsT) return; fpsm.start(); fpsT = setInterval(() => { fpsm.sync(kx.videos()); bridge.send('kmix-fps', fpsm.measure()); }, 1000); }
  else { clearInterval(fpsT); fpsT = null; fpsm.stop(); }
}
bridge.on('kmix-fps-watch', on => fpsWatch(on === true));
// U4.4: lệnh phát riêng từng lớp (chạy lại/tua) + báo ngược giờ phát mỗi ~500 ms, CHỈ khi cửa sổ SMIX đang mở (main gửi 'kmix-tp-watch'); tắt thì không hẹn khung nào.
bridge.on('kmix-transport', c => kx.command(c));
let tpT = null;
bridge.on('kmix-tp-watch', on => { if (on === true) { if (!tpT) tpT = setInterval(() => bridge.send('kmix-tp', kx.transportInfo()), 500); } else { clearInterval(tpT); tpT = null; } });
// U11.1: lớp phủ LED FX trên Program (main giữ trạng thái, đây chỉ vẽ ≤ 30 khung/giây). Blackout/Màn chờ/Test che và tạm dừng vẽ; FTB nằm trên nên tự che.
const fxov = window.createFxOverlay($('fxovbox'), { fx: window.ytpFx, fpsCap: 30 });
const fxbd = window.createFxOverlay($('fxbdbox'), { fx: window.ytpFx, fpsCap: 30 });   // U11.9: lớp phủ VIỀN riêng (gói 'fxbd'), cùng cách vẽ, trên LED Effect
bridge.on('fxov', st => fxov.apply(st));
bridge.on('fxbd', st => fxbd.apply(st));
const fxsc = window.createFxOverlay($('fxscbox'), { fx: window.ytpFx, fpsCap: 30 });   // U11.10: lớp «Hiệu ứng màn»
bridge.on('fxsc', st => fxsc.apply(st));
bridge.on('player', c => { if (c && c.type === 'screen') fxov.setScreenHidden(c.mode === 'BLACK' || c.mode === 'STANDBY' || c.mode === 'TEST'); });
bridge.on('player', c => { if (c && c.type === 'screen') fxbd.setScreenHidden(c.mode === 'BLACK' || c.mode === 'STANDBY' || c.mode === 'TEST'); });   // U11.9: viền cũng bị che
bridge.call('fxovGet').then(st => fxov.apply(st), () => {});   // cửa sổ vừa mở: phủ lại hiệu ứng đang chạy
bridge.call('fxbdGet').then(st => fxbd.apply(st), () => {});
bridge.call('fxscGet').then(st => fxsc.apply(st), () => {});
bridge.on('player', c => { if (c && c.type === 'screen') fxsc.setScreenHidden(c.mode === 'BLACK' || c.mode === 'STANDBY' || c.mode === 'TEST'); });
bridge.on('player', c => { if (c && c.type === 'screen') kx.setScreenHidden(c.mode === 'BLACK' || c.mode === 'STANDBY' || c.mode === 'TEST'); });   // như hộp clip: màn đen/chờ/TEST che các lớp, clip vẫn chạy bên dưới   // GĐ17.5: màn TEST sạch, không có hiệu ứng cổ vũ/chữ chạy đè lên mẫu
// Khung LED (GĐ17.3): canvas Tự động (cả cửa sổ) hoặc đúng W×H điểm ảnh sát góc trên-trái; main gửi 'led-output' khi đổi cài đặt và khi cửa sổ vừa mở. Chỉ đổi kích thước #stage.
const stage = window.createStage($('stage'), () => window.devicePixelRatio, () => ({ w: window.innerWidth, h: window.innerHeight }));
// U6.3: lưới căn chỉnh do hộp Mapping bật/tắt (bật/tắt trực tiếp qua 'layermap-grid'; lúc cửa sổ vừa mở thì lấy từ gói 'led-output' — TV không gọi thêm lệnh nào). Chỉ là lớp vẽ phủ, tự tắt khi đóng hộp Mapping.
bridge.on('layermap-grid', on => { $('lmgrid').hidden = !on; });
bridge.on('led-output', i => { $('lmgrid').hidden = !(i && i.lmGrid); stage.apply(i && i.effective); led.mixer().setZones(i && i.effective); kx.setZones(i && i.effective); });   // 17.4: vùng cho các lớp clip

// hiệu ứng cổ vũ + tin nhắn chạy phủ lên video
const fx = window.createFx($('fx'));
bridge.on('reaction', id => fx.react(id));
bridge.on('message', m => fx.message(m.sender, m.text));
// chữ chào mừng gõ trên máy tính (null = ẩn)
const welcome = window.createBanner($('fx'));
bridge.on('banner', b => { if (b) welcome.show(b); else welcome.hide(); });
// hiệu ứng âm thanh riêng (file của bạn): phát trên màn lớn
const sfx = window.createSfx({ onChange: n => bridge.send('sfx-playing', { n }) }); // báo để app tự hạ nhạc nền (nếu bật tuỳ chọn)
bridge.on('sfx', m => sfx.play(m));
bridge.on('sfx-stop', () => sfx.stopAll());

bridge.on('state', ({ snap }) => {
  const st = snap.state;
  const playing = st === 'PLAYING' || st === 'PAUSED';
  $('idle').classList.toggle('off', playing);
  $('idleText').textContent = playing ? '' : (
    snap.netWait ? 'Mất kết nối mạng, đang thử lại…' :
    st === 'ERROR' ? 'Không phát được bài này, đang chuyển bài…' :
    st === 'IDLE' ? 'Chọn bài trên máy tính hoặc điện thoại' : 'Đang tải bài hát…');
});

let volT = null;
bridge.on('volume', v => {
  $('voltext').textContent = 'Âm lượng: ' + v + '%'; $('volfill').style.width = v + '%'; $('volbox').hidden = false;
  clearTimeout(volT); volT = setTimeout(() => { $('volbox').hidden = true; }, 1800);
});

// Loa ra (GĐ15.6): 'default' = Tự động (ưu tiên HDMI/Display nếu Windows cho biết tên, không thì thiết bị mặc định); chọn tay (deviceId) thì thắng tự động.
// Áp cho nhạc (player), hiệu ứng riêng (sfx) và video Bàn LED. Thiết bị chọn tay biến mất (rút tai nghe) -> báo main, main trả về 'default'.
const sinkApply = window.ytpSinks.createSinkApplier([player, sfx, led], { allowHdmi: true, holdOnMissing: true, onBack: id => bridge.send('audio-sink-back', { id }), onMissing: id => bridge.send('audio-sink-missing', { id }) });
bridge.on('audio-silence', () => led.silence());   // T2.1
bridge.on('audio-hold', on => { if (on === false) sinkApply.release(); });
bridge.on('audio-sink', id => sinkApply.apply(id));
sinkApply.apply('default');

// Đồng hồ mức tiếng (GĐ15.3): chỉ đo khi popup Master đang mở; main chỉ nhận 'level' từ cửa sổ chủ
const levelFeed = window.createLevelFeed(player, d => bridge.send('level', d));
bridge.on('level-watch', on => levelFeed.set(!!on));

bridge.call('kmixRender').then(p => kx.apply(p), () => {});   // cửa sổ vừa mở: dựng lại các lớp SMIX đang chạy
bridge.send('player-ready');

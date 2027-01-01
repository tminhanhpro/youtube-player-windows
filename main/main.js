'use strict';
const { app, BrowserWindow, ipcMain, Menu, shell, screen, dialog, session, desktopCapturer, safeStorage, clipboard, powerSaveBlocker, globalShortcut } = require('electron');
const userFonts = () => require('./fontstore').createFontStore(require('path').join(require('electron').app.getPath('userData'), 'fonts'));
// U12.2b.d: kho ảnh cho lớp «Hình ảnh» của mẫu Template. Ảnh có cạnh dài > 1920 px được thu nhỏ bằng nativeImage; ảnh nhỏ hơn giữ NGUYÊN byte (id ổn định khi đi cùng gói dự án).
const userImages = () => {
  const IS = require('./imagestore'), { nativeImage, app } = require('electron');
  const shrink = (buf, ext) => {
    const img = nativeImage.createFromBuffer(buf); if (img.isEmpty()) return null;
    const { width: w, height: h } = img.getSize(), k = IS.MAX_SIDE / Math.max(w, h);
    if (k >= 1) return { buf, ext };
    const small = img.resize({ width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)), quality: 'best' });
    return ext === 'png' ? { buf: small.toPNG(), ext } : { buf: small.toJPEG(90), ext };
  };
  return IS.createImageStore(require('path').join(app.getPath('userData'), 'tplimg'), { shrink });
};
const path = require('path');
const fs = require('fs');
const QRCode = require('qrcode');

const { Store, Settings, tbarIndex, normQuickFx } = require('./store');
const { Controller } = require('./controller');
const { KaraokeServer } = require('./server');
const { Cats, Favs } = require('./data');
const { lanIp, newToken, netInfo, parseVideoId, clean } = require('./util');
const remotecfg = require('./remotecfg');   // U16.3a
const netbt = require('./netbt');   // U16.4
const remoteauthMod = require('./remoteauth');
const searchSvc = require('./search');
const resolver = require('./resolver');
const chanSearch = require('./chansearch');
const chanVideos = require('./chanvideos');
const REACT_IDS = require('./react-ids');
const { StreamProxy } = require('./proxy');
const { TvManager } = require('./tv');
const tvpickMod = require('./tvpick');
const { Banners, COLORS: BANNER_COLORS } = require('./banner');
const { Soundboard } = require('./sfx');
const { Decks } = require('./decks');
const { Clips } = require('./clips');
const { ClipDownloads } = require('./clipdl');
const { Thumbs, LIB_ID_OK } = require('./thumbs');
const { runAndMark, runNext, queueDeck, makeEnv } = require('./deckrun');
const { LocalLibrary, MEDIA, BG_IMAGE, BG_VIDEO, bgKindOf, bgMimeOf, isMedia, idFor } = require('./localfiles');
const { DownloadService } = require('./dlservice');
const { createModeApi } = require('./modes');
const { Mixer, prepClip, normClip, tplClip, fxClip, camClip, colorClip, sameGridClip } = require('./mixer');
const CFX = require('./clipfx');   // U8.1
const recorderMod = require('./recorder');   // GĐ21G.2: bộ ghi file của Ghi hình (nối từng mảnh 1 giây thẳng vào file)
const replaycmdMod = require('./replaycmd');   // GĐ21R.4: lệnh Phát lại gửi riêng cho cửa sổ TV
const replayconfMod = require('./replayconf');   // GĐ21R.3: cài đặt Phát lại (số giây bộ đệm, tốc độ)
const liveconfMod = require('./liveconf');   // GĐ21P.1: cài đặt Phát trực tiếp + khoá luồng mã hoá
const livecmdMod = require('./livecmd');   // GĐ21P.2: tìm ffmpeg + dựng dòng lệnh phát
const livesinkMod = require('./livesink');   // GĐ21P.3: bộ phát (tiến trình ffmpeg, stdin, Dừng, nối lại)
const recconfMod = require('./recconf');   // GĐ21G.3: cài đặt Ghi hình (chất lượng, tự cắt file, thư mục lưu)
const captureMod = require('./capture');   // GĐ21R.1: nguồn capture dùng chung (Ghi hình / Phát lại / Phát trực tiếp): CHỈ cửa sổ TV + tiếng loa
const { createAutoRunCtl } = require('./autorunctl');   // GĐ21A.2: Tự chạy (bộ chạy thuần ở autorun.js, phần nối ở autorunctl.js)
const FXGEN = require('../renderer/fx-gen');   // GĐ19.4: danh sách hiệu ứng (logic thuần) để kiểm id khi đặt clip fx vào lưới
// U11.4+: các LÔ mẫu LED FX (renderer/fx-lot-*.js) đăng ký vào cùng sổ hiệu ứng để main kiểm id khi phủ lên Program (cửa sổ vẽ tự nạp cùng file). Thêm lô mới = thêm tên vào mảng.
for (const lot of ['fx-lot-cuoi', 'fx-lot-letet', 'fx-lot-sankhau', 'fx-lot-anhsang', 'fx-lot-thiennhien', 'fx-lot-vuinhon', 'fx-lot-congnghe']) require('../renderer/' + lot).register(FXGEN, require('../renderer/fx-particles'));
require('../renderer/fx-lot-vien').register(FXGEN, require('../renderer/fx-border'));
require('../renderer/fx-lot-man').register(FXGEN, require('../renderer/fx-screen'));   // U11.10: lô «Hiệu ứng màn» (30 mẫu, tab Hiệu ứng màn) — lớp phủ toàn khung riêng   // U11.9: lô «LED viền» (30 mẫu, tab LED viền) — lớp phủ viền riêng
const { Kmix } = require('./kmix');
const { filterTransportReport } = require('./kmix');   // U4.4: lọc số liệu giờ phát từng lớp báo từ cửa sổ Output
const { createKmixClock } = require('./kmixclock');
const { createKmixFps } = require('./kmixfps');
const outputs = require('./outputs');
const { MediaLibCtl } = require('./medialibctl');   // U10.2a: kho «Thư viện Video & Nhóm» (logic thuần ở medialib.js; lưu khoá `mediaLib`, thuộc về máy)
const mapexport = require('./mapexport');   // U7.7: xuất/nhập sơ đồ Map LED (logic thuần)
const settingsWin = require('./settingswin');
const statusBarConf = require('./statusbarconf');   // U3.2
const HOTKEYS = require('./hotkeys');   // U17.1/U17.2: phím tắt tuỳ chỉnh (logic thuần)
const HKGLOBAL = require('./hotkeysglobal');   // U17.3a/b: phím toàn cục (globalShortcut) — mặc định TẮT
const onboard = require('../renderer/onboard');   // UX.12b: hướng dẫn lần đầu (logic thuần)
const SECTIONS = require('../renderer/sections');   // UX.2c
const USAGE = require('../renderer/usage');   // UX.9
const LAYOUT = require('../renderer/layout');   // UX.10
const aboutInfo = require('./aboutinfo');   // U3.3
const { Templates } = require('./templates');
const lunar = require('./lunar');
const projectundo = require('./projectundo');   // GĐ20.4: tên file sao lưu để hoàn tác mở dự án
const settingsreset = require('./settingsreset');   // GĐ20.6: Về mặc định (chỉ một danh sách khoá cố định)
const projectdirty = require('./projectdirty');   // U2.1: dấu * "chưa lưu"
const projectflow = require('./projectflow');   // U2.2: Mới/Lưu/Mở có hỏi Yes/No/Cancel
const projectMod = require('./project');
const projectio = require('./projectio');   // GĐ20.2: Lưu / Mở dự án (logic thuần; hộp thoại và file nối ở projectIO() bên dưới)

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
try { require('dns').setDefaultResultOrder('ipv4first'); } catch (e) { /* ignore */ } // link googlevideo gắn với IP lúc lấy link (yt-dlp -4) -> proxy cũng dùng IPv4

// Đổi tên app sang SLED Control Center: máy đã dùng bản cũ (thư mục dữ liệu %APPDATA%\Youtube Player) thì giữ nguyên thư mục đó,
// để không mất cài đặt, bộ bài, lưới clip, Map LED... Máy mới hoàn toàn thì dùng thư mục theo tên mới.
try {
  const legacyData = path.join(app.getPath('appData'), 'Youtube Player');
  if (fs.existsSync(legacyData)) app.setPath('userData', legacyData);
} catch (e) { /* bỏ qua: dùng thư mục mặc định */ }

if (!app.requestSingleInstanceLock()) { app.quit(); }

// U18.2: ưu tiên GPU. Cờ Chromium phải đặt TRƯỚC app.ready nên đọc thẳng settings.json (Store chưa tạo); registry do gpuPrefCtl ghi khi người dùng bấm áp dụng.
const gpuprefMod = require('./gpupref');
const gpuStartPref = gpuprefMod.readPrefFile(path.join(app.getPath('userData'), 'settings.json'));
for (const sw of gpuprefMod.startupSwitches(gpuStartPref)) { try { app.commandLine.appendSwitch(sw); } catch (e) { /* bỏ qua */ } }

let mediaLib;   // U10.2a: kho «Thư viện Video & Nhóm» (khai báo riêng để không đổi dòng khai báo cũ mà các test cũ dò)
let multiWin = null;
function tv2Info() {   // U15.4b-a
  return { ...require('./tv2conf').info({ outputs: store.get('outputs', []), maps: store.get('ledMaps', []), hostId: tv.hostId(), busy: tv.tv ? tv.displayId : null,
    displays: screen.getAllDisplays().map(d => ({ id: d.id, w: d.bounds.width, h: d.bounds.height })) }), open: !!(multiWin && multiWin.isOpen('B')) };
}
let mp4Note = '';   // U14.2b: tình trạng đổi MP4 gần nhất
let captureCtl, recConf, replayConf, liveConf, liveCmd, liveSink, liveSweep, replayPlayer, recSink, recSweep, store, settings, ctl, server, proxy, tv, banners, library, soundboard, decks, clips, thumbs, libThumbs, dl, clipdl, modeApi, mixer, autorunCtl, templates, kmix, kmixClock, kmixFps, kmixFpsOn = false, win = null, tplWin = null, mapWin = null, mapForce = false, kmixWin = null, lmWin = null, lmGrid = false, mlWin = null;
let lastQrUrl = null, qrData = null;

// T6: cân độ to — chỉ khi bật và không ở KARAOKE; chỉ file trong máy (bài YouTube trực tuyến không đo được).
let loudCacheObj = null;
const loudCache = () => loudCacheObj || (loudCacheObj = new (require('./loudcache').LoudCache)(store));
const loudOn = () => settings.loudNorm && settings.uiMode !== 'KARAOKE';
const loudFiles = () => [...[ctl.current, ...ctl.queue].filter(i => i && i.local).map(i => i.local), ...soundboard.list().filter(s => !s.missing).map(s => s.file)];   // T6.4: cả hiệu ứng riêng
/** T6.4: hiệu ứng riêng: hạ âm lượng của nút theo hệ số đã đo (chưa đo thì giữ nguyên). */
function loudSfx(msg) {
  if (!msg || !loudOn()) return msg;
  const s = soundboard.get(msg.id);
  return require('./loudsfx').apply(msg, s && loudCache().gain(s.file));
}
function loudNext() {
  if (!loudOn()) return null;
  const job = loudCache().next(loudFiles());
  return job ? { key: job.key, url: proxy.localFile(job.file) } : null;
}
/** T6.3 + T7: hệ số của bài đang phát = âm lượng riêng × cân độ to (1 khi không phải file trong máy). */
function loudGain() {
  const c = ctl.current;
  if (!c || !c.local) return 1;
  const own = c.vol == null ? 1 : c.vol / 100;
  return Math.round(own * (loudOn() ? loudCache().gain(c.local) || 1 : 1) * 1000) / 1000;
}
/** Áp (êm) cho bài đang phát: đo xong giữa bài, hoặc bật/tắt công tắc, đổi chế độ. */
function loudApply(ms) {
  const last = tv && tv.lastLoad;
  if (!last || !ctl.current) return;
  const v = loudGain();
  if ((last.norm == null ? 1 : last.norm) === v) return;
  tv.lastLoad = { ...last, norm: v };
  tv.broadcastPlayer({ type: 'norm', key: last.key, v, ms: ms == null ? 1500 : ms });
}
function loudDone(key, gain) { const ok = loudCache().done(String(key || ''), gain); if (ok) loudApply(); return ok; }

/** Đẩy danh sách hiệu ứng mới tới mọi cửa sổ (giao diện quản lý tự cập nhật). */
function sfxPush() { try { broadcast('sfx-list', soundboard.list()); } catch (e) { /* bỏ qua */ } }
const sfxLast = new Map(); // chống bấm dội: cùng một nút trong 150ms chỉ tính một lần
function playSfx(id) {
  const now = Date.now();
  if (now - (sfxLast.get(id) || 0) < 150) return false;
  sfxLast.set(id, now);
  const msg = loudSfx(soundboard.playPayload(id, f => proxy.localFile(f)));
  if (!msg) return false;
  broadcast('sfx', msg);
  return true;
}
/** Clip từ giao diện -> clip cho bàn LED (GĐ13.2): đường dẫn tuyệt đối, đúng định dạng hình/video, file có thật; URL do proxy cục bộ cấp (không dùng file://). */
function ledClip(c) {
  return prepClip(c, { isAbs: p => path.isAbsolute(p), kindOf: bgKindOf, isFile: p => fs.statSync(p).isFile(), urlFor: (p) => proxy.localFile(p, bgMimeOf(p)) });
}
/** U2.5: ghi cỡ canvas mới nhưng GIỮ lệch (x,y) (và cách chiếu U7.9) đang đặt nếu nơi gọi không nói tới x,y (đổi cỡ ở Bàn LED/Map LED không làm mất lệch). */
function keepOffset(v) {
  let n = outputs.normCanvas(v);
  if (n.mode !== 'custom') return n;
  const cur = settings.ledCanvas;
  if (!(v && typeof v === 'object' && v.fit !== undefined) && cur.mode === 'custom' && cur.fit) n = outputs.withFit(n, cur.fit);   // U7.9: đổi cỡ ở nơi khác không làm mất cách chiếu «Lấp đầy»
  if (v && typeof v === 'object' && (v.x !== undefined || v.y !== undefined)) return n;
  return cur.mode === 'custom' ? outputs.withOffset(n, cur.x || 0, cur.y || 0) : n;
}
/** Output LED (GĐ17.2): canvas + Map LED + vùng đang dùng cho giao diện/cửa sổ TV. Chỉ đọc cài đặt (R11: không đụng nhạc). */
/** U3.3: bộ gom thông tin ứng dụng (logic ở aboutinfo.js). Phiên bản yt-dlp/deno/ffmpeg đọc một lần rồi nhớ. */
let aboutCache = null;
function aboutGet() {
  if (!aboutCache) {
    const pkg = require('../package.json'), os = require('os');
    const runVer = (file, args) => new Promise(res => { try { require('child_process').execFile(file, args, { timeout: 5000, windowsHide: true, maxBuffer: 200000 }, (e, out) => res(e ? '' : String(out))); } catch (e) { res(''); } });
    aboutCache = aboutInfo.createAbout({
      app: { name: app.getName ? app.getName() : pkg.name, version: app.getVersion(), author: typeof pkg.author === 'string' ? pkg.author : (pkg.author && pkg.author.name) || '' },
      electron: process.versions.electron, os: os.type() + ' ' + os.release() + ' ' + os.arch(), home: os.homedir(),
      tool: async name => {
        if (name === 'ffmpeg') { const c = await liveCmd.check(); return { found: !!c.path && c.why !== 'usermissing' && c.why !== 'none', version: c.version || '', source: c.source || '' }; }
        const f = resolver.exe(name); if (!f) return { found: false, version: '' };
        return { found: true, version: aboutInfo.parseToolVersion(name, await runVer(f, ['--version'])), source: 'bin' };
      },
      project: () => projectFlow().state(),
      output: () => { const i = tv.info(), eff = ledOutputInfo(); return { state: i.chip ? i.chip.text : (i.active ? 'Đang xuất' : 'Chưa xuất'), display: i.target ? i.target.label + ' ' + i.target.pw + '×' + i.target.ph : '', canvas: eff.size ? eff.size.label : '' }; },
      gpus: () => { const s = sysmon ? sysmon.get() : null; return s && Array.isArray(s.gpus) ? s.gpus.map(g => g.name) : []; },
      logDir: () => { const p = resolver.logPath(); return p ? path.dirname(p) : ''; }
    });
  }
  return aboutCache.get();
}
function ledOutputInfo() {
  const eff = outputs.effective(settings.ledCanvas, settings.ledMaps, settings.ledMapActive), scale = ledScaleInfo();
  const crop = eff.canvas.mode === 'custom' ? outputs.cropWarning({ w: eff.canvas.w, h: eff.canvas.h, x: eff.canvas.x || 0, y: eff.canvas.y || 0 }, scale.display) : null;   // 17.10: canvas lớn hơn màn LED -> bị cắt
  const pre = outputs.preflight({ canvas: eff.canvas, zones: eff.zones, display: scale.display, scaleFactor: scale.scaleFactor });   // U7.9: «Kiểm tra trước khi chiếu» (logic thuần ở outputs.js)
  return { canvas: settings.ledCanvas, fit: outputs.normFit(eff.canvas.fit), preflight: pre, offset: { x: eff.canvas.x || 0, y: eff.canvas.y || 0 }, display: scale.display, maps: settings.ledMaps, active: settings.ledMapActive, effective: eff, presets: outputs.PRESETS, minZone: outputs.MIN_ZONE, scale, crop,
    size: outputs.sizeSource(settings.ledCanvas, settings.ledMaps, settings.ledMapActive), presetId: outputs.presetIdOf(settings.ledCanvas), ...(lmGrid ? { lmGrid: true } : {}) };   // U6.3: lưới căn chỉnh của hộp Mapping đang bật (chỉ có khi bật, nên gói cũ không đổi)   // 17.8: nhãn cỡ + mẫu đang khớp, để Cài đặt hiện được mà không cần tự tính
}
/** Windows Scale của màn LED (GĐ17.3): màn đang chứa cửa sổ TV, chưa mở thì màn ngoài; không có màn ngoài thì 1. warn = câu cảnh báo khi ≠ 100%. */
function ledScaleInfo() {
  let f = 1, display = null;
  try {
    const d = tv.tv ? screen.getDisplayMatching(tv.tv.getBounds()) : tv.external();
    if (d && d.scaleFactor > 0) f = d.scaleFactor;
    if (d && d.size && d.size.width > 0 && d.size.height > 0) display = { w: Math.round(d.size.width * f), h: Math.round(d.size.height * f) };   // 17.10: điểm ảnh vật lý = cỡ màn × Scale
  } catch (e) { /* bỏ qua */ }
  return { scaleFactor: f, warn: outputs.scaleWarning(f), display };
}
/** Ghi xong thì báo mọi cửa sổ (Map LED, cửa sổ TV ở 17.3) để vẽ lại. Không gọi controller/player/mixer (R11). */
function ledOutputPush() {
  const i = ledOutputInfo(); try { broadcast('led-output', i); } catch (e) { /* bỏ qua */ }
  if (screenMode === 'TEST') { try { tv.broadcastPlayer(screenCmd()); } catch (e) { /* bỏ qua */ } }   // đang hiện test pattern: vẽ lại đúng cỡ canvas mới
  return i;
}
/** UX.7: gom dữ kiện kiểm trước giờ diễn. Mỗi phần bọc riêng: phần nào không đọc được thì bỏ trống (renderer coi là «không biết»), không ném lỗi (R4). Không đưa khoá luồng/PIN ra ngoài. */
async function preflightFacts() {
  const f = {};
  try {
    const ti = tv.info(), o = ledOutputInfo(), c = (o.effective && o.effective.canvas) || {};
    f.output = {
      external: (ti.displays || []).filter(d => !d.host).length, active: !!ti.active,
      canvasMode: c.mode === 'custom' ? 'custom' : 'auto', canvasW: c.w, canvasH: c.h,
      displayW: o.display ? o.display.w : (ti.target ? ti.target.pw : 0), displayH: o.display ? o.display.h : (ti.target ? ti.target.ph : 0), crop: !!o.crop
    };
  } catch (e) { /* không đọc được: để trống */ }
  let clipList = null, deckList = [];
  try { clipList = clips.list(); deckList = decks.list(); f.missing = projectio.countMissing(clipList, deckList); } catch (e) { /* bỏ qua */ }
  try {   // bài YouTube trong hàng đợi + Kịch Bản mà chưa có bản tải sẵn
    const ids = new Set();
    for (const i of [ctl.current, ...ctl.queue]) if (i && i.videoId && !i.local) ids.add(i.videoId);
    for (const d of deckList) for (const x of (Array.isArray(d.cards) ? d.cards : [])) if (x && x.type === 'yt' && x.videoId) ids.add(x.videoId);
    f.net = { remoteYt: dl.library.missing([...ids].slice(0, 2000)).length };
  } catch (e) { /* bỏ qua */ }
  try {
    const needed = !!liveConf.get().hasKey; f.ffmpeg = { needed };   // hasKey = đã có khoá của đích ĐANG CHỌN (U14.1c)
    if (needed) { const r = await liveCmd.check(); f.ffmpeg.found = !!(r && r.ok); f.ffmpeg.why = r && !r.ok ? String(r.why || '') : ''; }
  } catch (e) { /* bỏ qua */ }
  try {   // dung lượng trống của ổ chứa thư mục Ghi hình (thư mục chưa tạo thì xét thư mục cha còn tồn tại gần nhất)
    let d = recConf.get().dir;
    while (d && !fs.existsSync(d)) { const up = path.dirname(d); if (up === d) break; d = up; }
    const s = await fs.promises.statfs(d);
    f.disk = { freeBytes: Number(s.bavail) * Number(s.bsize) };
  } catch (e) { /* bỏ qua */ }
  try {
    let used = false;
    for (const t of (clipList && clipList.tabs) || []) for (const x of (t && t.slots) || []) if (x && x.type === 'tpl') used = true;
    for (const d of deckList) for (const x of (Array.isArray(d.cards) ? d.cards : [])) if (x && x.type === 'tpl') used = true;
    const ev = templates.getEvent().event || {};
    f.wedding = { used, chuRe: ev.chuRe || '', coDau: ev.coDau || '' };
  } catch (e) { /* bỏ qua */ }
  return f;
}
let sysmon = null;   // U3.1
let gpuListCtl = null;   // U18.1
let gpuPrefCtl = null;   // U18.2
let relaunchOnQuit = false;   // U18.2: bật ngay trước app.quit() của «Khởi động lại»; will-quit mới gọi app.relaunch()
/** UX.6: chế độ ĐANG DIỄN — chống ngủ màn hình khi (ĐANG DIỄN ∧ Output mở). Logic thuần ở main/showguard.js; ở đây chỉ nối Electron + báo mọi cửa sổ. Không lưu qua lần mở app (mở lại luôn ở CHUẨN BỊ). */
let _showGuard = null;
// U11.1: lớp phủ LED FX trên Program — một nguồn trạng thái ở main (main/fxov.js); gói 'fxov' broadcast tới cửa sổ TV + bảng điều khiển (chỉ vẽ). Tạo lười khi cần.
let _fxOv = null;
// U11.9: lớp phủ VIỀN riêng (một mẫu viền chạy cùng lúc với một mẫu LED Effect); cùng logic main/fxov.js, gói 'fxbd'. Hai lớp không lẫn id: fxovOn chỉ nhận mẫu thường, fxbdOn chỉ nhận mẫu tab «LED viền».
let _fxBd = null;
function fxBd() { if (!_fxBd) _fxBd = require('./fxov').createFxOv({ fxDef: id => FXGEN.get(id), mode: fxMode, send: st => broadcast('fxbd', st) }); return _fxBd; }
// U11.10: lớp «Hiệu ứng màn» thứ ba (gói 'fxsc'), cùng logic; mỗi lớp chỉ nhận mẫu đúng tab của nó.
let _fxSc = null;
function fxSc() { if (!_fxSc) _fxSc = require('./fxov').createFxOv({ fxDef: id => FXGEN.get(id), mode: fxMode, send: st => broadcast('fxsc', st) }); return _fxSc; }
const isScreenFx = id => { const d = FXGEN.get(typeof id === 'string' ? id : ''); return !!d && d.tab === 'Hiệu ứng màn'; };
const isBorderFx = id => { const d = FXGEN.get(typeof id === 'string' ? id : ''); return !!d && d.tab === 'LED viền'; };
// U11.11b: kho «Của tôi» (userData/fxmine, lõi main/fxmine.js — U11.11a). Chỉ lớp LED Effect (fxov) nhận mẫu «Của tôi»; viền/màn vẫn chỉ nhận mẫu có sẵn. URL do proxy cục bộ cấp (không file://); file mất thì không phủ được.
let _fxMine = null;
function fxMine() { if (!_fxMine) _fxMine = require('./fxmine').create(path.join(app.getPath('userData'), 'fxmine')); return _fxMine; }
const MINE_ID = /^m[0-9a-f]{12}$/;
function mineItem(id) { if (typeof id !== 'string' || !MINE_ID.test(id)) return null; try { return fxMine().list().find(i => i.id === id) || null; } catch (e) { return null; } }
function mineDef(id) {
  const it = mineItem(id); if (!it || it.missing) return null;
  return { overlay: true, color: '#ffffff', mine: { url: proxy.localFile(it.path, bgMimeOf(it.path)), type: it.type, blend: it.blend } };
}
/** Mẫu «Của tôi» cho bảng LED FX (cùng dạng overlayList + cờ mine/type/blend/missing + url để vẽ ô xem trước). Lỗi đọc kho -> không có mẫu nào. */
function mineList() {
  try {
    return fxMine().list().map(it => ({ id: it.id, name: it.name, group: 'Của tôi', color: '#ffffff', mine: true, type: it.type, blend: it.blend, missing: it.missing, ...(it.missing ? {} : { url: proxy.localFile(it.path, bgMimeOf(it.path)) }) }));
  } catch (e) { return []; }
}
/** Sau khi sửa/xoá mẫu đang phủ: xoá -> tắt lớp phủ; đổi cách bỏ nền/tên -> bật lại cùng mẫu với tuỳ chọn hiện có để cửa sổ vẽ nhận gói mới. */
function mineAfterChange(id, removed) {
  if (!_fxOv) return; const st = _fxOv.get(); if (!st.on || st.fx !== id) return;
  if (removed) _fxOv.off(); else _fxOv.on(id, { density: st.density, speed: st.speed, color: st.color });
}
/** U11.12: nền «Visual LED» (đục) phủ lên Program qua lớp LED Effect — lớp phủ coi như overlay (cửa sổ vẽ tự hoà «screen»). */
const visualDef = id => { const d = FXGEN.get(id); return d && d.visual ? { ...d, overlay: true } : null; };
// S9.2c: KARAOKE bố cục mới được phủ LED FX; cờ do cửa sổ chính báo (karNewSet), mặc định tắt = như cũ (R15).
let karNew = null;   // null = đọc từ cài đặt khi cần (lúc nạp file thì `settings` chưa có)
const fxMode = () => (settings.uiMode === 'KARAOKE' && (karNew ?? settings.karLayout !== 'classic') ? 'FULL' : settings.uiMode);
const mineBlock = () => (fxMode() === 'KARAOKE' ? { ok: false, why: 'nomode' } : null);
function fxOv() { if (!_fxOv) _fxOv = require('./fxov').createFxOv({ fxDef: id => visualDef(id) || FXGEN.get(id) || mineDef(id), mode: fxMode, send: st => broadcast('fxov', st) }); return _fxOv; }
function showGuard() { if (!_showGuard) _showGuard = require('./showguard').createShowGuard({ blocker: powerSaveBlocker }); return _showGuard; }
function showModePush() { const s = showGuard().state(); try { broadcast('show-mode', { live: s.live, blocking: s.blocking }); } catch (e) { /* bỏ qua */ } return s; }
/** U2.6: Esc trên Output -> TẮT Output (như nút «Tắt Output»), huỷ phủ màn điều khiển, trả tiêu điểm về giao diện điều khiển. Công tắc «Toàn màn hình» vẫn được nhớ. */
function tvEscape() {
  try {
    if (!tv || !tv.tv) return;   // Output không mở: bỏ qua
    settings.tvOutput = 'OFF'; tv.disarm(); tv.sync(); ledOutputPush(); pushState();
    if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.focus(); }
  } catch (e) { /* bỏ qua: không làm hỏng luồng phát */ }
}
/** U2.6: cửa sổ Output vừa đặt lên màn. Ở màn điều khiển thì lấy tiêu điểm ngay để Esc dùng được; ở màn ngoài thì KHÔNG cướp phím của laptop. */
function tvAfterPlace(w, onHost) {
  try { if (w && !w.isDestroyed() && onHost) { w.setFocusable(true); w.once('show', () => { try { w.focus(); } catch (e) { /* bỏ qua */ } }); if (w.isVisible()) w.focus(); } } catch (e) { /* bỏ qua */ }
}
/** U2.6: hộp xác nhận khi BẬT «Toàn màn hình». Một hộp một lúc. Mặc định nút Cancel (che giao diện là việc không nên bấm nhầm). */
let fsAsking = false;
async function tvFullscreenSet(on) {
  if (on !== true) return tv.setFullscreen(false);   // tắt: không hỏi
  if (fsAsking) return { ok: false, reason: 'BUSY', info: tv.info() };
  fsAsking = true;
  try {
    const parent = win && !win.isDestroyed() ? win : undefined;
    const r = await dialog.showMessageBox(parent, { type: 'warning', buttons: ['OK', 'Cancel'], defaultId: 1, cancelId: 1, noLink: true, title: 'Output toàn màn hình', message: tvpickMod.FULLSCREEN_MSG, detail: tvpickMod.FULLSCREEN_DETAIL });
    if (r.response !== 0) return { ok: false, reason: 'CANCEL', info: tv.info() };
    const res = tv.setFullscreen(true); ledOutputPush(); pushState();
    return res;
  } catch (e) { return { ok: false, reason: 'ERR', info: tv.info() }; } finally { fsAsking = false; }
}
/** U2.4: hộp hướng dẫn khi bấm Mở TV/LED mà chỉ có một màn hình. Một hộp một lúc; không chờ kết quả (không chặn luồng phát). */
let noScreenAsking = false;
function noScreenDialog() {
  if (noScreenAsking) return;
  noScreenAsking = true;
  const parent = win && !win.isDestroyed() ? win : undefined;
  Promise.resolve().then(() => dialog.showMessageBox(parent, { type: 'info', buttons: ['OK'], defaultId: 0, noLink: true, title: 'SLED Control Center', message: tvpickMod.NO_SCREEN_MSG, detail: tvpickMod.NO_SCREEN_DETAIL }))
    .catch(() => {}).then(() => { noScreenAsking = false; });
}
/** Ô T-Bar đang chọn (GĐ13.16): { fx, ms, dir } — cần T-Bar kéo tay và Quick Play "Theo T-Bar" dùng kiểu này. */
function activeTbarSlot() { return settings.tbarSlots[settings.tbarActive]; }
/** 4 ô T-Bar + ô đang chọn cho giao diện. Chỉ đọc cài đặt (R11: không đụng nhạc). */
function tbarInfo() { return { active: settings.tbarActive, slots: settings.tbarSlots }; }
/** Stinger (GĐ13.14): ô 1/2 có video dùng được (đường dẫn tuyệt đối, đuôi video, file có thật)? */
function stingerOk(s) { try { return !!(s && s.file && path.isAbsolute(s.file) && bgKindOf(s.file) === 'video' && fs.statSync(s.file).isFile()); } catch (e) { return false; } }
/** Quick Play hỏi ô stinger -> { url (proxy cục bộ), cutMs } hoặc null (chưa chọn/file mất: Quick Play tự chạy Fade). */
function stingerFor(slot) {
  const s = settings.stingers[slot === 2 ? 1 : 0];
  return stingerOk(s) ? { url: proxy.localFile(s.file, bgMimeOf(s.file)), cutMs: s.cutMs } : null;
}
/** Thông tin 2 ô stinger cho giao diện: không gửi URL; `warn` = không phải .webm (có thể không trong suốt); `ok` = file còn dùng được. */
function stingerInfo() {
  return settings.stingers.map((s, i) => ({ slot: i + 1, file: s.file, name: s.file ? path.basename(s.file) : '', cutMs: s.cutMs, ok: stingerOk(s), warn: !!s.file && path.extname(s.file).toLowerCase() !== '.webm' }));
}
/** Clip LED còn dùng được cho lá bài kịch bản (GĐ14.9): còn trong lưới, là video/hình, file còn. */
function clipPlayable(clipId) { const f = clips.find(clipId); return !!(f && !f.clip.missing && (f.clip.type === 'tpl' || f.clip.type === 'fx' || f.clip.type === 'cam' || f.clip.type === 'color' || (f.clip.file && (f.clip.type === 'local' || f.clip.type === 'image')))); }
/** Clip loại `tpl` trong lưới (GĐ16.10) -> clip Bàn LED: lúc bấm mới tra mẫu theo id rồi điền thông tin lễ HIỆN CÓ (sửa thông tin lễ thì lần GO sau ra chữ mới). Mẫu mất/hỏng -> null. */
/** K15: mẫu này có được đưa lên LED / màn chờ không. Không được thì báo lên màn điều khiển. Mọi đường đưa mẫu lên đều hỏi ở đây. */
function tplAllowed(tplId) {
  const G = require('./licensegate'), ok = freeLimit('freeTemplates') === Infinity || G.FREE_TEMPLATES.includes(String(tplId));
  if (!ok) broadcast('limit', G.freeMsg('freeTemplates'));
  return ok;
}
const tplRefusal = () => ({ ok: false, reason: 'FREE', message: require('./licensegate').freeMsg('freeTemplates') });
/** Bản nháp từ giao diện: bản Free chỉ nhận id mẫu Free và luôn dựng theo mẫu GỐC (sửa nội dung là tính năng Pro). */
const tplDraft = draft => (freeLimit('freeTemplates') === Infinity || !draft || !require('./licensegate').FREE_TEMPLATES.includes(String(draft.id)) ? draft : templates.get(draft.id));
function tplLedClip(clip) { if (!tplAllowed(clip.tplId)) return null; const r = templates.resolved(clip.tplId); return r ? tplClip(r, clip.name) : null; }
/** Clip loại `fx` trong lưới (GĐ19.4) -> clip Bàn LED: không có file/URL, cửa sổ tự vẽ bằng renderer/fx-gen.js. Hiệu ứng không còn trong app -> null. */
function fxLedClip(clip) { return fxClip(clip, clip.name); }
/** U10.5: clip `cam` trong lưới -> clip Bàn LED: không file/URL, cửa sổ Output/Preview tự mở camera. deviceId hỏng -> null. */
function camLedClip(clip) { return camClip(clip, clip.name); }
/** U10.6b: clip `color` trong lưới -> clip Bàn LED: không file/URL, cửa sổ tô một màu. hex hỏng -> null. */
function colorLedClip(clip) { return colorClip(clip, clip.name); }
/** Clip của lưới -> clip dùng được cho Bàn LED: mẫu Template (điền Thông tin lễ lúc này), nền fx (vẽ bằng code), còn lại video/hình qua ledClip (kiểm file thật, URL cục bộ do proxy cấp). Lỗi/mất -> null. */
function gridLedClip(c) {
  if (!c) return null;
  try {
    const lc = c.type === 'tpl' ? tplLedClip(c) : c.type === 'fx' ? fxLedClip(c) : c.type === 'cam' ? camLedClip(c) : c.type === 'color' ? colorLedClip(c) : ledClip({ id: c.id, name: c.name, path: c.file || '', loop: c.loop, audio: c.audio, trim: c.type === 'local' ? c.trim : undefined });   // U10.3: trim đi cùng clip video
    const cfx = lc ? CFX.render(c) : null;   // U8.1: cài đặt nguồn của ô (fit/âm lượng/màu/vị trí/cắt) đi cùng clip tới cửa sổ vẽ; mặc định hết = không thêm khoá
    return cfx ? { ...lc, cfx } : lc;
  } catch (e) { return null; }
}
/** Lá bài clip chạy: đưa clip lên Bàn LED như bấm GO. KARAOKE không có Bàn LED nên từ chối (giống điện thoại). */
function playClip(clipId) {
  if (settings.uiMode === 'KARAOKE') return 'nomode';
  if (!clipPlayable(clipId)) return 'missing';
  const f = clips.find(clipId); if (f && f.clip.type === 'tpl' && !tplAllowed(f.clip.tplId)) return 'free';
  return methods.clipTake(clipId, 'take') ? 'ok' : 'missing';
}
/** Lá bài Template chạy (GĐ16.10c): tra mẫu theo id, điền Thông tin lễ HIỆN CÓ rồi đưa lên Bàn LED bằng kiểu chuyển cảnh ở nút FADE (như GO). KARAOKE không có Bàn LED nên từ chối. Không đụng nhạc (R11). */
function playTpl(tplId) {
  if (settings.uiMode === 'KARAOKE') return 'nomode';
  if (!tplAllowed(tplId)) return 'free';
  const r = templates.resolved(tplId), c = r && tplClip(r);
  return c && mixer.take(c, null) ? 'ok' : 'missing';
}
function deckEnv() { return makeEnv({ ctl, soundboard, banners, checkedLocal, playSfx, playClip, playTpl }); }
function sfxChanged(res) { if (res && res.added && res.added.length) sfxPush(); if (res && res.limited) broadcast('limit', require('./licensegate').freeMsg('customSfx')); return res; }
/** Đẩy danh sách bộ bài mới tới mọi cửa sổ (cửa sổ Kịch Bản tự cập nhật). */
function decksPush() { try { broadcast('decks-list', decks.list()); } catch (e) { /* bỏ qua */ } }
/** Đẩy trạng thái chế độ dùng (bộ đang dùng + lá đã chạy) tới mọi cửa sổ. */
function livePush() { try { broadcast('decks-live', decks.getLive()); } catch (e) { /* bỏ qua */ } }
/** Đẩy lưới clip LED mới (GĐ14.2) tới mọi cửa sổ. Chỉ là dữ liệu lưới: không đụng nhạc/hàng đợi/Bàn LED đang chiếu (R11). */
function clipsPush() {
  try { const l = clips.list(); broadcast('clips-list', l); pruneThumbs(l); } catch (e) { /* bỏ qua */ }
  decksPush();   // GĐ14.9: lá bài clip trong Kịch bản đổi trạng thái "Bị mất" theo lưới clip
  kmixPush();    // GĐ18.3: ô SMIX trỏ clip đã xoá thì được dọn
}
/** Xoá ảnh thu nhỏ của clip không còn trong lưới (GĐ14.4). */
function pruneThumbs(l) { try { if (thumbs) thumbs.prune(new Set([].concat(...(l || clips.list()).tabs.map(t => t.slots.filter(Boolean).map(c => c.id))))); } catch (e) { /* bỏ qua */ } }
/** URL cục bộ (proxy, không file://) của ảnh thu nhỏ một clip, hoặc null nếu chưa có. */
function thumbUrl(id) { return thumbs && thumbs.has(id) ? proxy.localFile(thumbs.file(id), 'image/jpeg') : null; }
/** U10.2a: kho thư viện đổi -> báo mọi cửa sổ (hộp thư viện tự tải lại). Chỉ là dữ liệu kho: không đụng nhạc/Bàn LED/lưới clip. */
/** U10.2c-2: ảnh thu nhỏ mục thư viện (userData/libthumbs/<mục>.jpg, tách khỏi ảnh clip). Mục bị bỏ khỏi kho thì ảnh bị dọn; kho không phải là lưới clip nên không đụng pruneThumbs. */
function pruneLibThumbs() { try { if (libThumbs && mediaLib) libThumbs.prune(new Set(mediaLib.lib().items.map(i => i.id))); } catch (e) { /* bỏ qua */ } }
function libThumbUrl(id) { return libThumbs && libThumbs.has(id) ? proxy.localFile(libThumbs.file(id), 'image/jpeg') : null; }
function mediaLibPush() { try { broadcast('medialib', { at: Date.now() }); } catch (e) { /* bỏ qua */ } }
/** U10.2a: kho chỉ có ở FULL/SMIX (R1: KARAOKE không thêm gì) — ở KARAOKE mọi lệnh ml* bị từ chối bằng reason NOMODE. Đổi kho (reason === null) thì phát sự kiện. */
function mlDo(fn, changed) {
  if (settings.uiMode === 'KARAOKE') return { reason: 'NOMODE' };
  const r = fn(); if (r && r.reason === null && (changed ? changed(r) : true)) { pruneLibThumbs(); mediaLibPush(); } return r;
}
function clipsChanged(res, key) { if (res && res.reason === null && (key ? res[key] : true)) clipsPush(); return res; }
/** U8.6: sửa ô xong -> clip đó đang lên sóng ở Program thì áp cài đặt nguồn mới tại chỗ (SMIX tự áp qua kmixPush trong clipsPush). Lỗi bỏ qua; luôn trả nguyên kết quả. */
function clipRestyle(res) {
  try {
    if (res && res.reason === null && res.clip && mixer) { const f = clips.find(res.clip.id), lc = f && !f.clip.missing ? gridLedClip(f.clip) : null; if (lc) mixer.restyle(lc); }
  } catch (e) { /* bỏ qua */ }
  return res;
}
function decksChanged(res) { if (res && (res.deck || res.card)) decksPush(); if (res && res.reason === 'FREE') broadcast('limit', res.message); return res; }
/** GĐ18.3: đẩy trạng thái SMIX (lớp, bộ, ô, phần đang chạy) tới mọi cửa sổ. Chỉ là dữ liệu SMIX: không đụng nhạc/hàng đợi/Bàn LED (R11). */
function kmixPush() { try { if (kmix) broadcast('kmix', kmix.view()); } catch (e) { /* bỏ qua */ } kmixRenderPush(); }
/** GĐ18.6: sửa lớp; gán vùng LED chỉ nhận vùng có trong Map LED/canvas đang dùng (NOZONE nếu không), '' = toàn khung. Các trường khác đi thẳng vào Kmix. */
function kmixLayerPatch(id, patch) {
  const z = patch && typeof patch === 'object' ? patch.zoneId : undefined;
  if (typeof z === 'string' && z !== '' && !outputs.effective(settings.ledCanvas, settings.ledMaps, settings.ledMapActive).zones.some(x => x.id === z)) return { reason: 'NOZONE' };
  return kmix.layerSet(id, patch);
}
/** GĐ18.4: clip trong lưới -> clip dùng được cho Bàn LED (qua gridLedClip: video/hình kiểm file thật, nền fx vẽ bằng code, mẫu điền Thông tin lễ), hoặc null (mất file, mẫu/hiệu ứng đã xoá). */
function kmixClip(clipId) {
  const f = clips.find(clipId); if (!f || f.clip.missing) return null;
  return gridLedClip(f.clip);
}
/** GĐ18.4: kế hoạch vẽ các lớp SMIX cho cửa sổ TV. Không ở chế độ SMIX thì rỗng (dọn hết lớp, trạng thái vẫn giữ ở main). */
function kmixPlan() { return kmix.plan(kmixClip, settings.uiMode === 'SMIX'); }
function kmixRenderPush() { try { if (kmix) broadcast('kmix-render', kmixPlan()); } catch (e) { /* bỏ qua */ } }
/** Ghi xong (reason === null) thì báo cửa sổ; luôn trả nguyên kết quả cho giao diện (reason: 'RANGE' | 'EMPTY' | ...). */
/** U17.2: gói kết quả sửa danh sách phím tắt kèm bản mới cho giao diện + báo mọi cửa sổ (kênh 'hotkeys-conf'). Không ném lỗi. */
/** U17.3b: phím toàn cục. hkGlobal tạo ở app.whenReady (sau cửa sổ chủ). Đồng bộ mỗi khi đổi danh sách / công tắc / cửa sổ được chọn hoặc mất chọn. Không ném lỗi. */
let hkGlobal = null;
const HK_GLOBAL_EMPTY = { enabled: false, focused: false, active: false, registered: [], failed: [], skipped: [] };
function hotkeysAppFocused() { try { const f = BrowserWindow.getFocusedWindow(); return HKGLOBAL.isAppFocused(f, win, f ? f.webContents.getURL() : ''); } catch (e) { return false; } }
function hotkeysGlobalSync() { if (!hkGlobal) return; try { hkGlobal.sync(settings.hotkeys, settings.hotkeysGlobal, hotkeysAppFocused()); } catch (e) { /* bỏ qua */ } }
function hotkeysGlobalFire(accel) { try { if (win && !win.isDestroyed()) win.webContents.send('hotkeys-fire', { accel }); } catch (e) { /* bỏ qua */ } }
/** Bản gửi cho giao diện: view() của lõi + `global` (công tắc luôn lấy từ cài đặt; phần còn lại từ trạng thái đăng ký thật). */
function hotkeysView() { return Object.assign(HOTKEYS.view(settings.hotkeys), { global: Object.assign({}, hkGlobal ? hkGlobal.status() : HK_GLOBAL_EMPTY, { enabled: settings.hotkeysGlobal === true }) }); }
function hotkeysAfter(r) {
  hotkeysGlobalSync();
  const view = hotkeysView();
  try { broadcast('hotkeys-conf', view); } catch (e) { /* bỏ qua */ }
  const out = { ok: r.ok === true, view };
  if (!r.ok) { out.why = r.why; if (r.with) out.with = r.with; if (r.text) out.text = r.text; }
  return out;
}
function kmixDone(res) { if (res && res.reason === null) kmixPush(); return res; }
/** U4.2: đổi cấu trúc lớp thành công (xoá/đổi chỗ/nhân bản) -> huỷ lệnh đang chờ nhịp (chúng nhớ lớp theo số thứ tự). */
function kmixStruct(res) { if (res && res.reason === null) { try { kmixClock.cancelPending(); } catch (e) { /* bỏ qua */ } } return res; }
/** S9.4: ma trận SMIX nhúng trong dashboard cũng được tính là «SMIX đang mở» và nhận cùng số liệu như cửa sổ riêng. */
let kmixDock = false;
const kmixViewOpen = () => !!(kmixDock || (kmixWin && !kmixWin.isDestroyed()));
function kmixViewSend(channel, data) { for (const w of [kmixWin, kmixDock ? win : null]) if (w && !w.isDestroyed()) { try { w.webContents.send(channel, data); } catch (e) { /* bỏ qua */ } } }
/** GĐ18.8: đồng hồ FPS chỉ chạy khi cửa sổ SMIX đang mở ở chế độ SMIX. Đổi trạng thái thì báo cửa sổ TV (bật/tắt bộ đo); tắt thì xoá số liệu cũ. */
function kmixFpsWatchOn() { return !!((kmixViewOpen() && settings.uiMode === 'SMIX') || statusBarConf.isOn(settings.statusBar, settings.uiMode)); }   // U3.2: thanh trạng thái đang bật ở chế độ này cũng cần số FPS của cửa sổ Output
/** U4.4: báo ngược giờ phát từng lớp (~500 ms) chỉ chạy khi cửa sổ SMIX đang mở ở chế độ SMIX; tắt thì cửa sổ Output ngừng hẹn giờ và cửa sổ SMIX xoá số liệu cũ. */
let kmixTpOn = false;
function kmixTpWatchPush() {
  try {
    const on = !!(kmixViewOpen() && settings.uiMode === 'SMIX'); if (on === kmixTpOn) return; kmixTpOn = on;
    broadcast('kmix-tp-watch', on);
    if (!on) kmixViewSend('kmix-tp', null);
  } catch (e) { /* bỏ qua */ }
}
function kmixFpsWatchPush() {
  kmixTpWatchPush();
  try {
    const on = kmixFpsWatchOn(); if (on === kmixFpsOn) return; kmixFpsOn = on;
    broadcast('kmix-fps-watch', on);
    if (!on) { if (kmixFps) kmixFps.reset(); kmixViewSend('kmix-fps', null); }
  } catch (e) { /* bỏ qua */ }
}

/** Chỉ nhận đường dẫn tuyệt đối, đúng định dạng nhạc/video, file có thật. */
function checkedLocal(p) {
  if (typeof p !== 'string' || !path.isAbsolute(p) || !isMedia(p)) return null;
  try { return fs.statSync(p).isFile() ? p : null; } catch (e) { return null; }
}
/** Hình/video nền đang chọn (null nếu chưa chọn hoặc file đã mất). */
function bgInfo() {
  const f = store.get('bgFile', '');
  if (typeof f !== 'string' || !f || !path.isAbsolute(f)) return null;
  const kind = bgKindOf(f);
  try { if (!kind || !fs.statSync(f).isFile()) return null; } catch (e) { return null; }
  return { type: kind, file: f, name: path.basename(f) };
}
/** Dạng gửi cho trình phát: { type, url } hoặc null. */
function bgPayload() {
  const b = bgInfo();
  return b ? { type: b.type, url: proxy.localFile(b.file, bgMimeOf(b.file)) } : null;
}
/** Đổi nền: lưu lại rồi báo cả cửa sổ laptop lẫn màn hình lớn (đang phát nhạc thì đổi ngay). */
// Chế độ màn hình TV/LED: LIVE (hiện hình đang phát) | STANDBY (hiện video/hình chờ) | BLACK (tối đen). Nhạc luôn tiếp tục phát.
let screenMode = 'LIVE';
const speaker = require('./speaker').createSpeaker({ settings: { get audioSink() { return settings.audioSink; }, set audioSink(v) { settings.audioSink = v; }, get sinkLostMode() { return settings.sinkLostMode; } }, ctl: () => ctl, broadcast: (c, d) => broadcast(c, d), pushState: () => pushState() });
let testPattern = outputs.DEFAULT_PATTERN;   // GĐ17.5: mẫu test pattern gần nhất (chỉ nhớ trong phiên, không lưu file)
let testCalib = null;   // U7.6: lớp hiệu chuẩn + Soi vùng đang bật (chỉ trong phiên, không lưu file/dự án — R2); null = không có
// GĐ16.9e: màn chờ có thể là một mẫu Template (ảnh chụp chữ đã điền lúc đặt), lưu ở 'standbyTpl' = { name, tpl }. Ưu tiên hơn video/hình chờ khi ở chế độ STANDBY; đặt/bỏ video/hình chờ (bgApply) thì bỏ luôn mẫu.
function standbyTplGet() {
  const o = store.get('standbyTpl', null); if (!o || typeof o !== 'object') return null;
  const c = normClip({ id: 'tpl:standby', kind: 'tpl', tpl: o.tpl, name: o.name }); return c ? { name: c.name, tpl: c.tpl } : null;
}
/** Nhãn nền/màn chờ cho giao diện: mẫu Template nếu có, không thì video/hình chờ. */
function bgLabel() { const t = standbyTplGet(); return t ? { type: 'tpl', file: '', name: t.name } : bgInfo(); }
function standbyTplSet(o) {
  store.set('standbyTpl', o);
  if (screenMode === 'STANDBY') tv.broadcastPlayer(screenCmd());   // đang hiện màn chờ: đổi ngay
  broadcast('bg', bgLabel());
}
function screenCmd() {
  const t = standbyTplGet();
  return { type: 'screen', mode: screenMode, bg: bgPayload(), tpl: t ? t.tpl : null, test: screenMode === 'TEST' ? outputs.testPayload(testPattern, settings.ledTestCab, outputs.effective(settings.ledCanvas, settings.ledMaps, settings.ledMapActive).canvas, testCalib) : null };
}
/** Đổi chế độ màn hình. Danh sách trắng: LIVE | STANDBY | BLACK | TEST (giá trị lạ -> LIVE). TEST kèm `pattern` (tên trong outputs.PATTERNS; tên lạ/thiếu -> giữ mẫu gần nhất). Không đụng nhạc/hàng đợi (R11). */
function screenApply(mode, pattern) {
  screenMode = mode === 'STANDBY' || mode === 'BLACK' || mode === 'TEST' ? mode : 'LIVE';
  if (screenMode === 'TEST') testPattern = outputs.normPattern(pattern) || testPattern;
  tv.broadcastPlayer(screenCmd());
  broadcast('screen', screenMode);
  return screenMode;
}
function bgApply(file) {
  store.set('bgFile', file || '');
  store.set('standbyTpl', null);   // 16.9e: chọn/bỏ video-hình chờ thì mẫu Template làm màn chờ cũng bỏ
  const bg = bgPayload();
  tv.broadcastPlayer({ type: 'bg', bg });
  if (tv.lastLoad && tv.lastLoad.src && tv.lastLoad.src.audioOnly) tv.lastLoad = { ...tv.lastLoad, bg };
  if (screenMode === 'STANDBY') tv.broadcastPlayer(screenCmd()); // đang hiện màn hình chờ: đổi theo nền mới
  const info = bgLabel();
  broadcast('bg', info);
  return info;
}
function enqueueLocal(paths, priority) {
  const res = { played: 0, added: 0, dup: 0, full: 0, bad: 0 };
  for (const p of Array.isArray(paths) ? paths.slice(0, 200) : []) {
    const f = checkedLocal(p);
    if (!f) { res.bad++; continue; }
    const c = ctl.addLocalFromTv(f, !!priority);
    if (c === 0) res.played++; else if (c === 1) res.added++; else if (c === 2) res.dup++; else res.full++;
  }
  return res;
}

function windows() { return BrowserWindow.getAllWindows().filter(w => !w.isDestroyed()); }
function broadcast(channel, data) { for (const w of windows()) w.webContents.send(channel, data); }

// U16.3a: Remote bật/tắt, địa chỉ LAN, cổng. Máy chủ chính luôn ở 127.0.0.1 (cửa sổ của app); điện thoại vào qua máy chủ LAN do remoteApply() mở/đóng.
let remoteErr = '';   // '' | 'NO_NETWORK' | 'PORT_BUSY' | 'ERROR' — hiện trong mục Cài đặt
const remoteAdapters = () => remotecfg.listAdapters(require('os').networkInterfaces());
// U19.2b: hộp Chat máy chủ ⇄ điện thoại (lõi main/chatcore.js). Chỉ trong RAM; tắt Remote / «Ngắt tất cả» thì xoá sạch. Cửa sổ chủ nhận kênh 'chat-msg' { unread, msg }.
const chatCore = require('./chatcore').createChat();
const supportUrl = require('./supporturl');   // U19.3
const updateCheck = require('./updatecheck');   // U20.3
const updateApply = require('./updateapply');   // U20.4
const tplStore = require('./tplstore');   // U20.5
let licWin = null, licCode = '';
const LIC_CONTACT = 'tanvodlk@gmail.com';   // U21.1: liên hệ bán key; để trống thì dòng liên hệ bị ẩn
const licState = () => {
  const L = require('./licensekey'), file = path.join(app.getPath('userData'), 'license.json'), pub = require('./license-pub');
  if (!pub) return { locked: false, label: '' };
  const key = L.status(file, machine(), pub);
  return require('./licensegate').state({ pub, licensed: key.ok, reason: key.reason, trial: L.trial(file) });
};
// K10+: giới hạn Free đang áp. Nhớ trạng thái 2 giây vì snapshot gọi rất dày.
let licMemo = null, licMemoAt = 0;
const freeLimit = name => {
  const G = require('./licensegate');
  try {
    if (!licMemo || Math.abs(Date.now() - licMemoAt) > 2000) { licMemo = licState(); licMemoAt = Date.now(); }
    return G.limit(licMemo, name);
  } catch (e) { return G.LIMITS[name]; }
};
const machine = () => licCode || (licCode = require('./license').readMachine(path.join(app.getPath('userData'), 'license.json')));
// U21.1c.b: đăng ký dùng thử (họ tên + SĐT). Chỉ chạy khi trial-endpoint.js đã điền; không ghi nội dung vào log.
const regFile = () => path.join(app.getPath('userData'), 'trial-reg.json');
const regPost = (url, body) => require('./trialpost').post(url, body);
let regTimer = null;
const regFlush = () => require('./trialreg').flush(regFile(), require('./trial-endpoint'), regPost).catch(() => ({ sent: 0 }));
const regSchedule = () => { if (regTimer) return; regTimer = setInterval(async () => { const r = await regFlush(); if (!r.pending && regTimer) { clearInterval(regTimer); regTimer = null; } }, 10 * 60 * 1000); if (regTimer.unref) regTimer.unref(); };
let tplItems = [];
const tplBusy = new Set();
const tplDir = () => require('path').join(app.getPath('videos'), 'SLED Control Center', 'Thư viện Mẫu');
let updateFound = null, updating = false;
const chatView = msg => ({ unread: chatCore.hostUnread(), seq: chatCore.lastSeq(), msg: msg || null });
const chatApi = {
  since: n => chatCore.since(n), lastSeq: () => chatCore.lastSeq(),
  post: (text, key, name) => { const r = chatCore.post('phone', text, key, name); if (r.ok) broadcast('chat-msg', chatView(r.msg)); return r; }
};
function chatReset() { chatCore.clear(); broadcast('chat-msg', chatView(null)); }
async function remoteApply() {
  const cfg = settings.remote;
  remoteErr = '';
  if (!cfg.enabled) { await server.stopRemote(); chatReset(); return; }
  const ads = remoteAdapters(), addr = remotecfg.pickAddress(ads, cfg.host), bt = netbt.extraHosts(ads, addr.ip);
  // U16.4: máy chỉ có Bluetooth (không Wi-Fi/LAN) thì dùng chính địa chỉ Bluetooth làm địa chỉ chính
  const main = addr.ip || bt[0] || null;
  if (!main) { await server.stopRemote(); remoteErr = 'NO_NETWORK'; return; }
  try { await server.startRemote(main, cfg.port, bt.filter(h => h !== main)); }
  catch (e) { remoteErr = e && e.code === 'EADDRINUSE' ? 'PORT_BUSY' : e && e.code === 'EADDRNOTAVAIL' ? 'NO_NETWORK' : 'ERROR'; try { await server.stopRemote(); } catch (x) { /* bỏ qua */ } }
}
const btQr = new Map();   // url -> data URL (tối đa 8)
async function qrFor(url) {
  if (!url) return null;
  if (!btQr.has(url)) { if (btQr.size >= 8) btQr.delete(btQr.keys().next().value); btQr.set(url, await QRCode.toDataURL(url, { margin: 4, width: 600, errorCorrectionLevel: 'M' })); }
  return btQr.get(url);
}
async function qrOf(url) {
  if (url !== lastQrUrl) { lastQrUrl = url; qrData = url ? await QRCode.toDataURL(url, { margin: 4, width: 600, errorCorrectionLevel: 'M' }) : null; }
  return qrData;
}

async function info() {
  const rs = server.remoteState();
  const ip = rs.on ? rs.host : null, port = rs.on ? rs.port : 0;
  const url = remotecfg.qrUrl(ip, port, settings.token) || null;
  await qrOf(url);
  return {
    ip, port, token: settings.token, qr: qrData,
    host: remotecfg.hostUrl(ip, port),
    remoteOn: rs.on, remoteClients: rs.clients,
    remoteConnected: Date.now() - server.lastRemoteSeen < 8000,
    who: ctl.lastActorName(),
    progress: ctl.progress(),
    net: netInfo(), cfg: methods.getSettings()
  };
}

async function remoteSnapshot() {
  const cfg = settings.remote, rs = server.remoteState(), adapters = remoteAdapters();
  const picked = remotecfg.pickAddress(adapters, cfg.host);
  const url = remotecfg.qrUrl(rs.on ? rs.host : null, rs.on ? rs.port : 0, settings.token);
  const qr = url ? await qrOf(url) : null;
  return {
    cfg, on: rs.on, host: rs.host, port: rs.port, clients: rs.clients, error: remoteErr,
    adapters: adapters.map(a => ({ id: a.id, ip: a.ip, name: a.name, kind: a.kind, virtual: a.virtual, label: a.label })),
    picked: { ip: picked.ip, auto: picked.auto, lost: picked.lost },
    url: remotecfg.hostUrl(rs.host, rs.port), qr, pins: settings.pins,
    // U16.4: Bluetooth — địa chỉ riêng + QR cho từng bộ điều hợp Bluetooth (kể cả khi nó là địa chỉ chính); guide = 4 bước ghép đôi/chia sẻ/tham gia mạng cá nhân
    bt: { items: await Promise.all(netbt.describe(adapters, rs.port, settings.token, rs.on ? [rs.host, ...rs.extra] : []).map(async x => ({ name: x.name, ip: x.ip, listening: x.listening, url: x.url, qr: rs.on && x.listening ? await qrFor(x.qrUrl) : null }))), guide: netbt.GUIDE }
  };
}

async function pushState() {
  if (!windows().length) return;
  try { broadcast('state', { snap: ctl.snapshot(), info: await info(), ui: ctl.ui }); } catch (e) { /* bỏ qua */ }
}

let searchTok = 0;
let chanMode = null;   // { q, name }: khi kết quả trên máy tính đang là "bài của một kênh" (không tải thêm, không lẫn bài kênh khác)
async function tvSearch(q) {
  const t = ++searchTok;
  stopChanJob();
  chanMode = null;
  ctl.searchBegin(q, 'tv');
  try {
    const r = await ctl.runSearch(q, 0, 'tv');
    if (t === searchTok) ctl.searchDone(q, 'tv', 0, r.hits, r.hasMore);
  } catch (e) {
    if (t === searchTok) ctl.searchFail(q, 'tv', String(e && e.message || 'lỗi mạng').slice(0, 100));
  }
}
let chanJob = null;   // việc đang tải danh sách video của kênh (yt-dlp): dừng khi người dùng tìm cái khác
function stopChanJob() { if (chanJob) { try { chanJob.kill(); } catch (e) { /* ignore */ } chanJob = null; } }
process.on('exit', stopChanJob);
const CHAN_CAP = chanVideos.MAX_VIDEOS;
// "Xem bài của kênh này": tải TẤT CẢ video của kênh (đổ dần về lưới). Không lấy được link kênh / yt-dlp lỗi thì lọc theo tên kênh từ kết quả tìm kiếm như cũ.
async function tvSearchChannel(name, videoId) {
  const t = ++searchTok, alive = () => t === searchTok;
  stopChanJob();
  chanMode = { q: name, name };
  ctl.searchBegin(name, 'tv');
  try {
    const url = videoId ? await channelUrlOf(videoId) : null;
    if (!alive()) return;
    let list = [];
    if (url) {
      try {
        const job = chanVideos.listChannelVideos(url, all => { if (alive()) ctl.searchSet(name, 'tv', all, true, CHAN_CAP); }, { channelName: name });
        chanJob = job;
        list = await job.done;
        if (chanJob === job) chanJob = null;
      } catch (e) { list = []; resolver.log('KÊNH tải danh sách video lỗi: ' + (e && e.message)); }
    }
    if (!alive()) return;
    if (!list.length) list = await chanSearch.searchByChannel(p => ctl.runSearch(name, p, 'tv', { noFilters: true }), name);
    if (alive()) ctl.searchSet(name, 'tv', list, false, CHAN_CAP);
  } catch (e) {
    if (alive()) ctl.searchFail(name, 'tv', String(e && e.message || 'lỗi mạng').slice(0, 100));
  }
}
async function tvLoadMore() {
  const s = ctl.search;
  if (s.loading || !s.hasMore || !s.query) return;
  const t = searchTok, q = s.query, page = s.page + 1, src = s.source;
  ctl.searchLoadingMore();
  try {
    const r = await ctl.runSearch(q, page, src);
    if (t === searchTok) ctl.searchDone(q, src, page, r.hits, r.hasMore);
  } catch (e) {
    if (t === searchTok) ctl.searchFail(q, src, String(e && e.message || 'lỗi mạng').slice(0, 100));
  }
}
function searchPayload(s) {
  return { version: s.version, query: s.query, source: s.source, results: s.results.slice(0, chanMode && s.source === 'tv' && s.query === chanMode.q ? CHAN_CAP : 5000), hasMore: s.hasMore, page: s.page, loading: s.loading, error: s.error, real: s.real || s.query,
    channel: chanMode && s.source === 'tv' && s.query === chanMode.q ? chanMode.name : '' };
}
function saveFavs(list) { Favs.save(store, list); ctl.bumpFavVersion(); ctl.emit('favs'); }

/** Các lệnh cửa sổ được phép gọi. */
const SETTING_KEYS = { loudNorm: 'bool', sinkLostMode: ['pause', 'auto'], backend: ['AUTO', 'STREAM', 'IFRAME'], seedAutoplay: 'bool', gridCols: [1, 2, 3], fullscreenSec: 'int', qrHidden: 'bool', tvOutput: ['AUTO', 'OFF'], theme: ['dark', 'light'],
  sfxDuck: 'bool', duckLevel: [10, 20, 30, 40, 50], fadeInSec: [0, 1, 2, 3, 5], fadeOutSec: [2, 3, 5, 8, 10] };
const sinks = require('../renderer/sinks');
const previewState = () => ({ on: settings.previewMonitor, sink: settings.previewSink });
/** Chạy một lệnh đổi âm lượng; nếu Master đang khoá thì trả null và báo 'volume-locked' (không ném lỗi lên giao diện). */
let levelWatchOn = false;
function volumeGuard(fn) {
  try { return fn(); } catch (e) {
    if (e && e.code === 'LOCKED') { broadcast('volume-locked'); return null; }
    throw e;
  }
}
const maskIp = t => String(t).replace(/(\bip=|cho IP )(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}/g, '$1$2.$3.x.x');
function buildReport() {
  const os = require('os');
  const lines = resolver.readLog(400);
  const ok = [], fails = {}; let nFail = 0, nPlayFail = 0, nProxy = 0, nRetry = 0, nUi = 0;
  for (const l of lines) {
    let m;
    if ((m = / OK \S+ (\d+)ms/.exec(l))) ok.push(Number(m[1]));
    else if (/ FAIL /.test(l) && !/ PROXY FAIL /.test(l)) { nFail++; const r = (l.split('ms: ')[1] || l.split(' FAIL ')[1] || '').slice(0, 90); fails[r] = (fails[r] || 0) + 1; }
    else if (/ PLAYFAIL /.test(l)) { nPlayFail++; const r = (l.split('] ')[1] || '').slice(0, 90); fails['(phát) ' + r] = (fails['(phát) ' + r] || 0) + 1; }
    else if (/ PROXY FAIL /.test(l)) { nProxy++; }
    else if (/ RETRY /.test(l)) nRetry++;
    else if (/ (UI|MEDIA|JS) /.test(l)) nUi++;
  }
  const avg = ok.length ? Math.round(ok.reduce((a, b) => a + b, 0) / ok.length / 100) / 10 : 0;
  const max = ok.length ? Math.round(Math.max(...ok) / 100) / 10 : 0;
  const bin = resolver.binDir();
  const head = [
    '=== TỔNG HỢP ===',
    'Phiên bản app ' + app.getVersion() + ' · Electron ' + process.versions.electron + ' · ' + os.type() + ' ' + os.release() + ' · ' + os.arch(),
    'yt-dlp: ' + (resolver.exe('yt-dlp') ? 'có' : 'THIẾU') + ' · deno: ' + (resolver.exe('deno') ? 'có' : 'THIẾU') + (bin ? '' : ' (không thấy thư mục bin)'),
    'Cài đặt: ' + settings.backend + ' · tối đa ' + settings.maxHeight + 'p',
    'Lấy link OK: ' + ok.length + ' lần (TB ' + avg + ' giây, chậm nhất ' + max + ' giây) · lấy link LỖI: ' + nFail,
    'Bài phát lỗi: ' + nPlayFail + ' · proxy lỗi mạng: ' + nProxy + ' · tự thử lại: ' + nRetry + ' · lỗi giao diện/media: ' + nUi
  ];
  const top = Object.entries(fails).sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (top.length) { head.push('Lỗi hay gặp:'); top.forEach(([r, c]) => head.push('  ' + c + ' lần: ' + r)); }
  head.push('', '=== NHẬT KÝ (60 dòng gần nhất, mới nhất ở dưới) ===');
  return { text: maskIp(head.concat(lines.slice(-60)).join('\n')) || '(chưa có nhật ký)', path: resolver.logPath() };
}
const chanUrlCache = new Map();
/** Link kênh của một bài (nhớ lại theo bài để lần sau có ngay). null nếu không lấy được. */
async function channelUrlOf(id) {
  let url = chanUrlCache.get(id) || null;
  if (!url) { try { url = chanSearch.safeChannelUrl(await resolver.channelUrl(id)); } catch (e) { url = null; } }
  if (url) { chanUrlCache.set(id, url); if (chanUrlCache.size > 200) chanUrlCache.delete(chanUrlCache.keys().next().value); }
  return url;
}
const methods = {
  getReport: () => buildReport(),
  netTest: async () => {
    // Mở 8 kết nối MỚI ra internet và xem IP công cộng mỗi lần: nếu khác nhau, link YouTube (gắn với IP) sẽ hay bị 403.
    const https = require('https');
    const HOSTS = ['api.ipify.org', 'checkip.amazonaws.com', 'ipv4.icanhazip.com'];
    const one = host => new Promise(resolve => {
      const t0 = Date.now();
      const req = https.get({ host, path: '/', agent: false, family: 4, headers: { Connection: 'close', 'User-Agent': 'curl/8.0' }, timeout: 8000 }, r => {
        let b = ''; r.on('data', d => { b += d; });
        r.on('end', () => { const ip = (/\b(\d{1,3}\.){3}\d{1,3}\b/.exec(b) || [''])[0]; resolve({ host, ip, st: r.statusCode, ms: Date.now() - t0, note: ip ? '' : 'trả về không có IP (HTTP ' + r.statusCode + ', ' + b.length + ' byte)' }); });
      });
      req.on('timeout', () => req.destroy(new Error('timeout')));
      req.on('error', e => resolve({ host, ip: '', st: 0, ms: Date.now() - t0, note: 'lỗi ' + (e.code || e.message) }));
    });
    const list = [];
    for (let i = 0; i < 8; i++) {
      let r = null;
      for (const h of HOSTS) { r = await one(h); if (r.ip) break; }
      list.push(r);
    }
    const ips = [...new Set(list.map(x => x.ip).filter(Boolean))];
    const label = ip => 'IP-' + String.fromCharCode(65 + ips.indexOf(ip)); // A, B, C... (không lộ IP thật)
    const mask = ip => ip ? ip.split('.').slice(0, 2).join('.') + '.x.x' : '';
    const lines = ['KIỂM TRA IP RA INTERNET (8 kết nối mới; IP được che, chỉ giữ nhãn A/B/...)'].concat(list.map((x, i) => '  #' + (i + 1) + ': ' + (x.ip ? label(x.ip) + ' (' + mask(x.ip) + ')' : '(không lấy được)') + '  [' + x.host + ', ' + x.ms + ' ms]' + (x.note ? ' ' + x.note : '')));
    lines.push('');
    if (!ips.length) lines.push('KẾT LUẬN: KHÔNG ĐO ĐƯỢC (không dịch vụ nào trả về IP) -> chưa kết luận gì về IP.');
    else if (ips.length > 1) lines.push('KẾT LUẬN: IP THAY ĐỔI giữa các kết nối (' + ips.length + ' IP khác nhau) -> mạng có nhiều đường ra (cân bằng tải/CGNAT/VPN).');
    else lines.push('KẾT LUẬN: IP ổn định (cả ' + list.filter(x => x.ip).length + '/8 lần đo cùng một IP).');
    resolver.log('NETTEST ' + (ips.length ? ips.length + ' IP khác nhau' : 'không đo được'));
    return lines.join('\n');
  },
  clearLog: () => { resolver.clearLog(); return true; },
  openLogFolder: () => { const p = resolver.logPath(); if (p) shell.showItemInFolder(p); return !!p; },
  logRenderer: msg => { resolver.log('UI ' + String(msg).slice(0, 400)); return true; },
  setWindowFullscreen: on => {
    if (!win || win.isDestroyed()) return false;
    if (on) { if (win.isFullScreen()) return false; win.setFullScreen(true); return true; } // true = do app tự vào, app sẽ tự thoát
    if (win.isFullScreen()) win.setFullScreen(false);
    return false;
  },
  voiceTyping: () => new Promise(resolve => {
    if (process.platform !== 'win32') return resolve(false);
    // Bấm Win+H (Nhập bằng giọng nói của Windows) vào ô đang được chọn
    const ps = "Add-Type -Namespace W -Name K -MemberDefinition '[DllImport(\"user32.dll\")] public static extern void keybd_event(byte b, byte s, uint f, UIntPtr e);';" +
      '[W.K]::keybd_event(0x5B,0,0,[UIntPtr]::Zero);[W.K]::keybd_event(0x48,0,0,[UIntPtr]::Zero);Start-Sleep -Milliseconds 60;' +
      '[W.K]::keybd_event(0x48,0,2,[UIntPtr]::Zero);[W.K]::keybd_event(0x5B,0,2,[UIntPtr]::Zero)';
    const p = require('child_process').spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-EncodedCommand', Buffer.from(ps, 'utf16le').toString('base64')], { windowsHide: true });
    p.on('error', () => resolve(false));
    p.on('close', code => resolve(code === 0));
  }),
  skip: () => ctl.skip(),
  // UX.7b: mất mạng giữa bài YouTube → «Chuyển sang bài đã tải sẵn». alertOffline(false) chỉ ĐẾM bài trong hàng đợi đã có file tải sẵn; alertOffline(true) phát ngay bài đầu tiên như vậy (playNow, không đụng việc khác).
  alertOffline: go => {
    const q = Array.isArray(ctl.queue) ? ctl.queue : [], hit = q.filter(it => it && !it.local && ctl.hasOffline(it));
    if (go !== true) return { count: hit.length };
    if (!hit.length) return { ok: false, count: 0 };
    const it = hit[0]; ctl.playNow(it.itemId); return { ok: true, count: hit.length, title: String(it.title || '').slice(0, 60) };
  },
  pause: () => ctl.pause(),
  resume: () => ctl.resume(),
  restart: () => ctl.restart(),
  previous: () => ctl.previous(),
  halt: () => ctl.halt(),
  setRepeat: on => ctl.setRepeat(on),
  setRepeatList: on => ctl.setRepeatList(on),
  setStopAtEnd: on => (settings.uiMode === 'KARAOKE' ? ctl.setStopAtEnd(false) : ctl.setStopAtEnd(on)),   // T3.2: chỉ FULL/SMIX
  seekTo: (p, d) => ctl.seekTo(p, d),
  playNow: id => ctl.playNow(id),
  remove: id => ctl.remove(id),
  undoRemove: id => ctl.undoRemove(String(id || '')),   // T4: chỉ cửa sổ chủ
  // U13.1c: đặt/bỏ đoạn cần phát của bài trong máy (raw = { in?, out? } giây; null = phát cả bài). Chỉ cửa sổ chủ gọi được (không có đường từ điện thoại — R3)
  setTrim: (id, raw) => ctl.setTrim(String(id || ''), raw),
  setTrack: (id, raw) => ctl.setTrack(String(id || ''), raw),   // T7
  // U13.2: danh sách «Đã hát» (100 bài vừa phát). Xem/thêm lại: cửa sổ chủ + điện thoại; xoá một dòng / xoá hết: chỉ cửa sổ chủ.
  sungList: () => ctl.sungList(),
  sungAdd: (id, next) => ctl.sungAdd(String(id || ''), next ? 'next' : 'end', 'Đã hát'),
  sungRemove: id => ctl.sungRemove(String(id || '')),
  sungClear: () => ctl.sungClear(),
  react: id => { id = String(id || ''); if (!REACT_IDS.has(id)) return false; return ctl.react(id); },
  cheerLeft: () => ctl.cheerLeft(),
  // Dán link: thêm bài theo link/mã video. -1 link sai · 0 đang phát · 1 đã thêm · 2 đã có · 3 đầy
  addLink: async url => {
    const id = parseVideoId(String(url || ''));
    if (!id) return -1;
    let m = null; try { m = await resolver.meta(id); } catch (e) { /* không lấy được tên: dùng tạm mã video */ }
    return ctl.addFromTv(id, m && m.title ? m.title : 'YouTube · ' + id, m && m.channel ? m.channel : '', m ? (Number(m.durationSec) | 0) : 0, false);
  },
  prioritize: id => ctl.prioritize(id),
  moveTo: (id, index) => { ctl.reorder(String(id), Number(index) | 0); },
  moveItem: (id, delta) => { const i = ctl.findQ(id); ctl.reorder(id, i + (Number(delta) < 0 ? -1 : 1)); },
  // GĐ15.1: đang khoá Master thì không đổi âm lượng; báo cho giao diện hiện thông báo thay vì ném lỗi
  setVolume: v => volumeGuard(() => ctl.setVolumeAbs(v)),
  setMasterLock: on => ctl.setMasterLock(on === true),
  // GĐ15.3: popup Master mở thì bật đo mức tiếng ở các cửa sổ phát; đóng thì tắt (không đo khi không ai xem)
  levelWatch: on => { levelWatchOn = on === true; broadcast('level-watch', levelWatchOn); if (!levelWatchOn) broadcast('level', { peak: -90, rms: -90, ok: false }); return levelWatchOn; },
  setDuck: (on, momentary) => ctl.setDuck(on, !!momentary),
  fadeOut: () => ctl.fadeOut(),
  audioStopAll: () => require('./audiostop').stopAllAudio({ ctl, autorun: autorunCtl, broadcast }),   // T2.1
  changeVolume: d => volumeGuard(() => ctl.changeVolume(d)),
  setKaraoke: on => ctl.setKaraoke(on),
  setSearchFilters: ids => ctl.setSearchFilters(ids),   // GĐ12: chip lọc Karaoke (Tone nam/nữ, Song ca...). Trả về danh sách đã làm sạch.
  // nhạc / video có sẵn trong máy (không cần mạng)
  localList: async () => ({ folders: library.folders, items: await library.list() }),
  localPickFiles: async () => {
    const r = await dialog.showOpenDialog(win, {
      title: 'Chọn nhạc / video trong máy', properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Nhạc và video', extensions: Object.keys(MEDIA) }, { name: 'Tất cả file', extensions: ['*'] }]
    });
    return r.canceled ? 0 : library.addFiles(r.filePaths);
  },
  localPickFolder: async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Chọn thư mục nhạc / video', properties: ['openDirectory'] });
    return !r.canceled && r.filePaths[0] ? library.addFolder(r.filePaths[0]) : false;
  },
  // hình nền / video nền khi phát nhạc không có hình
  bgGet: () => bgLabel(),
  bgPick: async kind => {
    const img = kind === 'image';
    const r = await dialog.showOpenDialog(win, {
      title: img ? 'Chọn hình nền' : 'Chọn video nền', properties: ['openFile'],
      filters: [{ name: img ? 'Hình ảnh' : 'Video', extensions: img ? Object.keys(BG_IMAGE) : BG_VIDEO }]
    });
    if (r.canceled || !r.filePaths[0] || bgKindOf(r.filePaths[0]) !== (img ? 'image' : 'video')) return bgLabel();
    return bgApply(r.filePaths[0]);
  },
  bgUse: p => (typeof p === 'string' && path.isAbsolute(p) && bgKindOf(p) ? bgApply(p) : bgLabel()),
  bgClear: () => bgApply(''),
  // chế độ giao diện KARAOKE | FULL | SMIX (GĐ11): lưu vào cài đặt, báo mọi cửa sổ qua kênh 'mode'
  getMode: () => modeApi.get(),
  setMode: m => modeApi.set(m),
  // ngăn Bàn LED nhớ mở/đóng (GĐ11.7a); ngăn thật làm ở GĐ13
  getLedDrawer: () => settings.ledDrawerOpen,
  setLedDrawer: v => { settings.ledDrawerOpen = v === true; return settings.ledDrawerOpen; },
  // Bàn LED (GĐ13.2): chỉ quyết định cái gì hiện trên LED; KHÔNG đụng nhạc/hàng đợi (R11). Clip hỏng -> trả null, không phát lệnh.
  mixerPreview: clip => { const c = ledClip(clip); return c ? mixer.doPreview(c) : null; },
  mixerTake: (clip, trans) => { const c = clip == null ? null : ledClip(clip); if (clip != null && !c) return null; return mixer.take(c, trans); },
  mixerCut: clip => { const c = clip == null ? null : ledClip(clip); if (clip != null && !c) return null; return mixer.cut(c); },
  mixerToK: trans => mixer.toK(trans),
  getLedAutoK: () => settings.ledAutoK,
  setLedAutoK: v => { settings.ledAutoK = v !== false; return settings.ledAutoK; },   // GĐ13.8: chỉ ghi tuỳ chọn, không đụng nhạc
  mixerTbar: (p, clip) => { const c = clip == null ? null : ledClip(clip); if (clip != null && !c) return null; return mixer.tbar(p, c, activeTbarSlot()); },   // GĐ13.7: cần T-bar kéo tay
  // Quick Play (GĐ13.12): kiểu + thời gian lấy từ Settings; chỉ đổi cảnh LED, không đụng nhạc (R11)
  mixerQuickPlay: clip => { const c = clip == null ? null : ledClip(clip); if (clip != null && !c) return null; return mixer.quickPlay(c, settings.quickPlayFx, settings.quickPlaySec, stingerFor, activeTbarSlot()); },
  // Lưới clip -> Bàn LED (GĐ14.5): giao diện chỉ gửi clipId; main tự tra clip trong lưới rồi đi qua ledClip (kiểm file, URL cục bộ, không tin đường dẫn từ cửa sổ).
  // how: 'take' (hiệu ứng đang chọn ở nút FADE) | 'cut' (cắt thẳng) | 'preview' (chỉ soi trước). File mất, mẫu tpl đã xoá hoặc hiệu ứng fx không còn -> null, không phát lệnh. Không đụng nhạc (R11).
  // S4.4b: «Tạm dừng» riêng một ô (video / nền động) đang ở Program hoặc Preview. Tra clip trong lưới, không tin id mixer từ giao diện.
  clipHold: (clipId, on) => {
    const f = clips.find(clipId); if (!f) return null;
    for (const c of [mixer.state().onAir === 'CLIP' ? mixer.programClip : null, mixer.previewClip]) if (c && sameGridClip(f.clip, c)) return mixer.holdClip(c.id, on === true);
    return null;
  },
  clipTake: (clipId, how) => {
    const f = clips.find(clipId); if (!f) return null;
    const c = gridLedClip(f.clip); if (!c) return null;
    return how === 'cut' ? mixer.cut(c) : how === 'preview' ? mixer.doPreview(c) : how === 'live' ? mixer.quickPlay(c, settings.quickPlayFx, settings.quickPlaySec, stingerFor, activeTbarSlot()) : mixer.take(c, null);   // U8.2: 'live' = Quick Play lên LED (kiểu + thời gian lấy từ Cài đặt), như Tự chạy
  },
  // Output LED (GĐ17.2): canvas + Map LED. Chỉ ghi cài đặt rồi báo cửa sổ; không đụng nhạc/hàng đợi/cảnh đang chiếu (R11). Bản Map hỏng/quá nhiều trả lỗi trong `error` nhưng vẫn trả trạng thái hiện tại.
  getLedOutput: () => ledOutputInfo(),
  setLedCanvas: v => { settings.ledCanvas = keepOffset(v); return ledOutputPush(); },
  // GĐ17.8: đặt cỡ xuất ra LED từ chữ gõ ("Tự động" / "1280 × 384"). Chỉ ghi ledCanvas rồi báo cửa sổ (R11). Lạ -> error 'BAD', không ghi gì. clamped = số nhập đã bị ép lại.
  setLedSize: t => {
    const r = outputs.parseSizeText(t);
    if (!r.ok) return { ...ledOutputInfo(), error: r.error };
    settings.ledCanvas = keepOffset(r.canvas);
    return { ...ledOutputPush(), error: null, clamped: r.clamped };
  },
  // U2.5: lệch X/Y của canvas (chỉ khi canvas có cỡ cụ thể) + "Lấy theo màn hình Output" (cỡ = điểm ảnh thật của màn đang xuất, lệch 0). Chỉ ghi cài đặt rồi báo cửa sổ (R11); cửa sổ chủ mới gọi được.
  setLedOffset: (x, y) => {
    const cur = settings.ledCanvas;
    if (cur.mode !== 'custom') return { ...ledOutputInfo(), error: 'AUTO' };
    const o = outputs.normOffset(x, y);
    if (!o) return { ...ledOutputInfo(), error: 'BAD' };
    const clamped = o.x !== Math.round(Number(x)) || o.y !== Math.round(Number(y));
    settings.ledCanvas = outputs.withOffset(cur, o.x, o.y);
    return { ...ledOutputPush(), error: null, clamped };
  },
  // U7.9: cách chiếu canvas lên màn LED — 'pixel' (đúng điểm ảnh 1:1, mặc định) | 'fill' (co giãn X/Y cho đầy màn). Chỉ có nghĩa khi canvas có cỡ cụ thể; Khóa show chặn ở maplock (R3).
  setLedFit: fit => {
    const cur = settings.ledCanvas;
    if (cur.mode !== 'custom') return { ...ledOutputInfo(), error: 'AUTO' };
    if (fit !== 'pixel' && fit !== 'fill') return { ...ledOutputInfo(), error: 'BAD' };
    settings.ledCanvas = outputs.withFit(cur, fit);
    return { ...ledOutputPush(), error: null };
  },
  // U7.9: «Kiểm tra trước khi chiếu» cho BẢN NHÁP đang soạn trong Map LED ({ canvas:{w,h}, zones }) — chỉ đọc, không ghi gì, không bị Khóa show chặn. Cách chiếu + lệch lấy từ cài đặt; màn LED + Scale lấy từ màn thật.
  ledPreflight: d => {
    const dr = d && typeof d === 'object' ? d : {}, cv = dr.canvas && typeof dr.canvas === 'object' ? dr.canvas : {}, cur = settings.ledCanvas;
    const canvas = outputs.normCanvas({ mode: 'custom', w: cv.w, h: cv.h, x: cur.x || 0, y: cur.y || 0, fit: cur.fit });
    const sc = ledScaleInfo();
    return outputs.preflight({ canvas, zones: Array.isArray(dr.zones) ? dr.zones.slice(0, 64) : [], display: sc.display, scaleFactor: sc.scaleFactor });
  },
  ledFitDisplay: () => {
    const d = ledScaleInfo().display;
    if (!d) return { ...ledOutputInfo(), error: 'NOSCREEN' };
    const s = outputs.normSize(d.w, d.h);
    settings.ledCanvas = outputs.withFit({ mode: 'custom', w: s.w, h: s.h }, settings.ledCanvas.fit);   // U7.9: giữ cách chiếu
    return { ...ledOutputPush(), error: null, clamped: s.w !== d.w || s.h !== d.h };
  },
  ledMapSave: v => {
    const r = outputs.upsertMap(settings.ledMaps, v);
    if (!r.ok) return { ...ledOutputInfo(), error: r.error };
    settings.ledMaps = r.maps;
    return { ...ledOutputPush(), error: null, saved: r.map.id };
  },
  ledMapRemove: id => {
    const r = outputs.removeMap(settings.ledMaps, id);
    if (!r.removed) return { ...ledOutputInfo(), error: 'NOTFOUND' };
    settings.ledMaps = r.maps;
    if (settings.ledMapActive === id) settings.ledMapActive = '';   // xoá đúng Map đang dùng -> về canvas trong cài đặt
    return { ...ledOutputPush(), error: null };
  },
  // U7.7: xuất/nhập sơ đồ Map LED. CHỈ cửa sổ máy tính gọi được (server.js không biết các lệnh này). Nhập chỉ trả bản nháp, không ghi cấu hình.
  ledMapExportJson: async v => mapExportFile('json', v),
  ledMapExportPng: async (v, png) => mapExportFile('png', v, png),
  ledMapImportJson: async () => {
    const parent = mapWin && !mapWin.isDestroyed() ? mapWin : win;
    const r = await dialog.showOpenDialog(parent, { title: 'Nhập sơ đồ Map LED', defaultPath: app.getPath('documents'), properties: ['openFile'], filters: [{ name: 'Sơ đồ Map LED (*' + mapexport.EXT + ')', extensions: ['json'] }] });
    if (r.canceled || !r.filePaths[0]) return { ok: false, reason: 'CANCEL' };
    try {
      const st = await fs.promises.stat(r.filePaths[0]);
      if (st.size > mapexport.MAX_BYTES) return { ok: false, reason: 'TOO_BIG' };
      return mapexport.parse(await fs.promises.readFile(r.filePaths[0], 'utf8'), settings.ledMaps);
    } catch (e) { return { ok: false, reason: 'READ' }; }
  },
  setLedMapActive: id => {
    if (id !== '' && id != null && !outputs.activeMap(settings.ledMaps, id)) return { ...ledOutputInfo(), error: 'NOTFOUND' };
    settings.ledMapActive = id == null ? '' : id;
    return { ...ledOutputPush(), error: null };
  },
  // Tự chạy (GĐ21A.2): các ô clip lần lượt lên LED. CHỈ các cửa sổ máy tính gọi được (điện thoại không có đường vào: server.js không biết các lệnh này). Chỉ đổi cảnh LED, không đụng nhạc/hàng đợi (R11).
  // start: { ok } | { ok:false, reason:'empty'|'running'|'nomode'|'mc' } · next: { ok } | { ok:false, reason:'idle'|'mc' } · stop luôn dùng được khi đang chạy.
  getAutoRun: () => autorunCtl.get(),
  setAutoRun: cfg => autorunCtl.set(cfg),
  autoRunStart: deckId => (typeof deckId === 'string' && deckId ? autorunCtl.startDeck(deckId) : autorunCtl.start()),   // 21A.4: có deckId = chạy các lá clip/tpl của bộ bài đó
  autoRunStop: () => autorunCtl.stop('stopped'),
  autoRunNext: () => autorunCtl.next(),
  // Nguồn capture dùng chung (GĐ21R.1). CHỈ các cửa sổ máy tính gọi được (điện thoại không có đường vào: server.js không biết các lệnh này).
  // captureOpen: { ok } | { ok:false, why:'notv' } — mở "cổng" 10 giây, dùng một lần, ngay trước getDisplayMedia ở bảng điều khiển. captureState: { armed, lastWhy } để báo lý do khi bị từ chối.
  captureOpen: () => captureCtl.open(),
  captureState: () => captureCtl.state(),
  // Ghi hình (GĐ21G.2). Renderer chỉ chọn đuôi file ('mp4'|'webm'); thư mục và tên file do main đặt (không nhận đường dẫn từ ngoài).
  // recStart({ext}) -> { ok, id, file, name } | { ok:false, why } · recChunk(id, ArrayBuffer) -> { ok, bytes } · recStop(id) -> { ok, file, bytes, removed } · recState() -> { active, file, bytes, startedAt }
  recStart: o => recSink.start(o),
  recChunk: (id, data) => recSink.chunk(id, data),
  recStop: id => recSink.stop(id),
  recState: () => { const s = recSink.state(); return { active: s.active, file: s.file, bytes: s.bytes, startedAt: s.startedAt }; },
  // Cài đặt Ghi hình (GĐ21G.3): chất lượng (Mbps), tự cắt file mỗi N phút, thư mục lưu. Thư mục CHỈ đổi qua hộp chọn của main (không nhận đường dẫn từ ngoài); đang ghi thì không đổi thư mục.
  // getRec() -> { rec:{mbps,cutMin,dir}, bps, dir, defaultDir, custom, limits } · setRec({mbps?,cutMin?}) -> như getRec · recPickDir() / recResetDir() -> { ok, ...getRec } | { ok:false, why }
  // Cài đặt Phát lại (GĐ21R.3): getReplay() -> { bufSec, rate, limits } · setReplay({bufSec?, rate?}) -> như getReplay (ép khoảng; số giây áp dụng từ lần bật bộ đệm sau). Bộ đệm nằm ở bảng điều khiển, main chỉ giữ cài đặt.
  getReplay: () => replayConf.get(),
  setReplay: o => replayConf.set(o),
  // Phát lại (GĐ21R.4): replayPlay({ src:[ArrayBuffer…], mime, rate }) -> { ok, segs, bytes, rate } | { ok:false, why:'nomode'|'notv'|'args'|'empty'|'toomany'|'toobig'|'badseg'|'nosend' } · replayStop() -> { ok } | { ok:false, why:'notv' }.
  // Lệnh đi bằng kênh `mixer` {type:'replay'} nhưng CHỈ tới cửa sổ TV (không broadcast, main/mixer.js không giữ trạng thái). Điện thoại không có đường vào.
  replayPlay: o => replayPlayer.play(o),
  replayStop: () => replayPlayer.stop(),
  // Phát trực tiếp (GĐ21P.1): getLive() -> { kbps, mbps, fps, ffmpeg, hasKey, canEncrypt, server, limits } (KHÔNG BAO GIỜ có khoá) · setLive({mbps?, fps?}) · liveSetKey(text) -> { ok } | { ok:false, why:'busy'|'empty'|'bad'|'nosafe'|'fail' }
  // · liveClearKey() · livePickFfmpeg() · liveResetFfmpeg(). Việc lấy khoá chữ rõ CHỈ dành cho bộ phát ở main (bước 21P.3), không có lệnh nào trong `methods`. Điện thoại không có đường vào.
  getLive: () => liveConf.get(),
  setLive: o => liveConf.set(o),
  liveSetKey: t => liveConf.setKey(t),
  liveClearKey: () => liveConf.clearKey(),
  livePickFfmpeg: () => liveConf.pickFfmpeg(),
  liveResetFfmpeg: () => liveConf.resetFfmpeg(),
  // U14.1c: đích phát. liveSetTarget('youtube'|'facebook'|'custom') -> { ok, ...getLive() } | { ok:false, why:'busy'|'bad' } · liveSetCustomUrl(text) -> { ok, ... } | { ok:false, why:'busy'|'empty'|'bad' } · liveClearCustomUrl().
  // Khoá luồng đã lưu LÀ khoá của đích đang chọn (liveSetKey/liveClearKey/hasKey). Việc lấy máy chủ và khoá chữ rõ CHỈ dành cho bộ phát ở main, không có lệnh nào trong `methods`.
  liveSetTarget: id => liveConf.setTarget(id),
  liveSetCustomUrl: t => liveConf.setCustomUrl(t),
  liveClearCustomUrl: () => liveConf.clearCustomUrl(),
  // GĐ21P.2: liveCheck() -> { ok, why?, path, source:'user'|'bin'|'path', version, h264, aac } (why: none|usermissing|run|noh264|noaac). Chỉ dò ffmpeg, KHÔNG đụng khoá luồng; dòng lệnh đầy đủ (có khoá) chỉ do bộ phát ở main dựng (liveCmd.prepare), không có lệnh nào trong `methods`.
  liveCheck: () => liveCmd.check(),
  // GĐ21P.3: liveStart({audio:'input'|'silent'}) -> { ok, id, gen, audio } | { ok:false, why } · liveChunk(id, gen, ArrayBuffer) -> { ok, gen, wait?, stale? } | { ok:false, why:'noid'|'ended'|'data'|'toobig', end? }
  // · liveStop(id, why) -> { ok, why, ms } · liveState() -> { active, status:'idle'|'connecting'|'live'|'retrying', gen, ms, liveMs, retries, retryInMs, stats:{fps,kbps,speed}, load, lastError, lastEnd... } (KHÔNG có dòng lệnh, KHÔNG có khoá) · liveLog() -> các dòng ffmpeg gần nhất (đã che khoá).
  liveStart: o => liveSink.start(o),
  liveChunk: (id, gen, data) => liveSink.chunk(id, gen, data),
  liveStop: (id, why) => liveSink.stop(id, why),
  liveState: () => liveSink.state(),
  liveLog: () => liveSink.log(),
  getRec: () => ({ ...recConf.get(), mp4Note }),
  setRec: o => recConf.set(o),
  recPickDir: () => recConf.pickDir(),
  recResetDir: () => recConf.resetDir(),
  recOpenFolder: async () => {
    const d = recConf.dirNow();
    try { require('fs').mkdirSync(d, { recursive: true }); } catch (e) { /* ignore */ }
    return (await shell.openPath(d)) === '';
  },
  getLedQuick: () => ({ fx: settings.quickPlayFx, sec: settings.quickPlaySec, ftb: settings.ftbSec }),
  setLedQuick: o => { o = o && typeof o === 'object' ? o : {}; if (o.fx !== undefined) settings.quickPlayFx = o.fx; if (o.sec !== undefined) settings.quickPlaySec = o.sec; if (o.ftb !== undefined) settings.ftbSec = o.ftb; return { fx: settings.quickPlayFx, sec: settings.quickPlaySec, ftb: settings.ftbSec }; },
  // Stinger (GĐ13.14): 2 ô video che màn LED lúc chuyển cảnh. Chỉ ghi cài đặt, không đụng nhạc/hàng đợi (R11).
  // 4 ô T-Bar (GĐ13.16): chỉ ghi cài đặt, không đụng nhạc/hàng đợi/cảnh đang chiếu. Cần T-Bar đang kéo dở giữ kiểu đã chốt ở lần kéo đầu.
  getTbarSlots: () => tbarInfo(),
  setTbarActive: i => { settings.tbarActive = i; return tbarInfo(); },
  setTbarSlot: (i, o) => {
    i = tbarIndex(i); if (i < 0) return tbarInfo();   // null/''/true/[] không bị ép thành ô 1
    o = o && typeof o === 'object' && !Array.isArray(o) ? o : {};
    const a = settings.tbarSlots, cur = a[i];
    a[i] = { fx: o.fx !== undefined ? o.fx : cur.fx, ms: o.ms !== undefined ? o.ms : cur.ms, dir: o.dir !== undefined ? o.dir : cur.dir };
    settings.tbarSlots = a; return tbarInfo();
  },
  getLedStingers: () => stingerInfo(),
  ledPickStinger: async slot => {
    slot = slot === 2 ? 2 : 1;
    const r = await dialog.showOpenDialog(win, { title: 'Chọn video Stinger ' + slot + ' (nên là .webm có nền trong suốt)', properties: ['openFile'], filters: [{ name: 'Video (.webm có nền trong suốt là tốt nhất)', extensions: BG_VIDEO }] });
    if (r.canceled || !r.filePaths[0] || bgKindOf(r.filePaths[0]) !== 'video') return stingerInfo();
    const a = settings.stingers; a[slot - 1] = { ...a[slot - 1], file: r.filePaths[0] }; settings.stingers = a;
    return stingerInfo();
  },
  setLedStinger: (slot, o) => {
    slot = slot === 2 ? 2 : 1; o = o && typeof o === 'object' ? o : {};
    const a = settings.stingers, cur = a[slot - 1];
    a[slot - 1] = { file: o.file === '' ? '' : cur.file, cutMs: o.cutMs !== undefined ? o.cutMs : cur.cutMs };   // chỉ cho đổi thời điểm cắt hoặc bỏ file; chọn file mới phải qua hộp chọn file
    settings.stingers = a;
    return stingerInfo();
  },
  mixerFtb: (on, ms) => mixer.ftb(on, ms == null ? Math.round(settings.ftbSec * 1000) : ms),   // GĐ13.13: không nói thời gian thì dùng ftbSec trong cài đặt; ai nói rõ thì theo người đó
  mixerSetTrans: t => mixer.setTrans(t),
  mixerState: () => mixer.state(),
  mixerSync: () => mixer.syncCmd(),   // cửa sổ vừa mở hỏi cảnh hiện tại (kể cả clip đang soi trước) để vẽ lại ngăn Bàn LED
  // Chọn một video/hình làm clip soi trước (GĐ13.6; lưới clip 12 ô ở GĐ14 sẽ thay cách chọn này). Chỉ đổi Preview, không lên sóng, không đụng nhạc (R11).
  ledPickClip: async () => {
    const r = await dialog.showOpenDialog(win, {
      title: 'Chọn clip cho Bàn LED (video hoặc hình ảnh)', properties: ['openFile'],
      filters: [{ name: 'Video và hình ảnh', extensions: [...BG_VIDEO, ...Object.keys(BG_IMAGE)] }]
    });
    if (r.canceled || !r.filePaths[0]) return null;
    const p = r.filePaths[0];
    const c = ledClip({ id: 'k_' + idFor(p), name: path.basename(p, path.extname(p)), path: p });
    return c ? mixer.doPreview(c) : null;
  },
  getScreen: () => screenMode,
  setScreen: (m, p) => screenApply(m, p),
  // Test pattern (GĐ17.5): danh sách mẫu + mẫu gần nhất + kích thước cabinet. Chỉ đọc/ghi cài đặt cabinet, không đụng nhạc (R11).
  getLedTest: () => ({ on: screenMode === 'TEST', pattern: testPattern, cab: settings.ledTestCab, patterns: outputs.PATTERNS, cabMin: outputs.CAB_MIN, cabMax: outputs.CAB_MAX }),
  // U7.6: hiệu chuẩn nhiều lớp + Soi vùng. Chỉ đổi dữ liệu vẽ của màn TEST (không lưu, không đụng nhạc/hàng đợi — R11); giá trị lạ được ép an toàn (R4).
  getLedCalib: () => ({ calib: testCalib, on: screenMode === 'TEST', live: showGuard().state().live === true, layers: outputs.CALIB_LAYERS, nums: outputs.NUM_STYLES }),
  // Bật/tắt chiếu mẫu hiệu chuẩn từ cửa sổ Map LED. Đang ĐANG DIỄN thì KHÔNG bật (khỏi chen mẫu test lên màn LED giữa show); tắt chỉ về LIVE khi đang TEST (không đổi Blackout/Màn chờ).
  ledCalibShow: on => {
    if (on === true) { if (showGuard().state().live === true) return { on: screenMode === 'TEST', reason: 'LIVE' }; screenApply('TEST'); return { on: true }; }
    if (screenMode === 'TEST') screenApply('LIVE');
    return { on: screenMode === 'TEST' };
  },
  setLedCalib: v => {
    testCalib = outputs.normCalib(v);
    if (screenMode === 'TEST') { try { tv.broadcastPlayer(screenCmd()); } catch (e) { /* bỏ qua */ } }
    return testCalib;
  },
  setLedTestCab: v => {
    settings.ledTestCab = v;
    if (screenMode === 'TEST') { try { tv.broadcastPlayer(screenCmd()); } catch (e) { /* bỏ qua */ } }   // đang hiện lưới cabinet: đổi ngay
    return settings.ledTestCab;
  },
  // chọn một file nhạc/video rồi phát ngay (không cần thêm vào thư viện)
  localPlayPick: async () => {
    const r = await dialog.showOpenDialog(win, {
      title: 'Chọn nhạc / video để phát ngay', properties: ['openFile'],
      filters: [{ name: 'Nhạc và video', extensions: Object.keys(MEDIA) }, { name: 'Tất cả file', extensions: ['*'] }]
    });
    const f = r.canceled ? null : checkedLocal(r.filePaths[0]);
    return f ? ctl.playLocalNow(f) : -1;
  },
  localRemove: p => library.remove(String(p)),
  localAdd: (paths, priority) => enqueueLocal(paths, priority),
  localPlayNow: p => { const f = checkedLocal(p); return f ? ctl.playLocalNow(f) : 3; },
  /** Kéo thả: nhớ vào thư viện rồi cho vào hàng đợi (file đầu phát ngay nếu đang rảnh). */
  localDrop: async paths => {
    const r = await library.resolveDropped(Array.isArray(paths) ? paths.slice(0, 500) : []);
    const q = enqueueLocal(r.files.slice(0, 200), false);
    return { ...q, found: r.files.length, folders: r.folders, singles: r.singles };
  },
  // tải sẵn bài YouTube về máy (hộp thoại "Tải Sẵn Về Máy"). Tiến độ đẩy qua kênh 'dl-update' / 'dl-removed' / 'dl-library'.
  dlState: () => dl.state(),
  dlIds: () => dl.library.ids(),
  dlList: () => dl.library.entries(),
  // bài đã tải sẵn: 'phát ngay' / 'thêm vào hàng đợi' (controller tự dùng file trong máy cho mã này)
  dlPlayNow: id => { const e = dl.library.entries().find(x => x.videoId === String(id)); return e ? ctl.playYoutubeNow(e.videoId, e.title, '', 0) : 3; },
  dlAddQueue: (id, priority) => { const e = dl.library.entries().find(x => x.videoId === String(id)); return e ? ctl.addFromTv(e.videoId, e.title, '', 0, !!priority) : 3; },
  dlStart: scope => dl.start(scope && typeof scope === 'object' ? scope : {}),
  dlCancel: id => dl.cancel(String(id)),
  dlCancelAll: () => dl.cancelAll(),
  dlClear: id => dl.clear(String(id)),
  dlClearFinished: () => dl.clearFinished(),
  dlSetMode: m => dl.setMode(m),
  dlRescan: () => dl.rescan(),
  dlPickDir: async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Chọn thư mục lưu bài đã tải', defaultPath: dl.dir(), properties: ['openDirectory', 'createDirectory'] });
    return !r.canceled && r.filePaths[0] ? dl.setDir(r.filePaths[0]) : false;
  },
  dlResetDir: () => dl.resetDir(),
  dlOpenFolder: async () => {
    const d = dl.dir();
    try { require('fs').mkdirSync(d, { recursive: true }); } catch (e) { /* ignore */ }
    return (await shell.openPath(d)) === '';   // openPath trả chuỗi rỗng nếu thành công
  },
  // bảng hiệu ứng âm thanh riêng (file mp3 của bạn). Mọi thay đổi đều đẩy danh sách mới tới các cửa sổ qua kênh 'sfx-list'.
  loudNext: () => loudNext(),   // T6.2
  loudDone: (key, gain) => loudDone(key, gain),
  sfxList: () => soundboard.list(),
  sfxPickFiles: async () => {
    const r = await dialog.showOpenDialog(win, {
      title: 'Chọn file âm thanh làm hiệu ứng', properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Âm thanh', extensions: Object.keys(MEDIA).filter(e => MEDIA[e][0] === 'audio') }]
    });
    return r.canceled ? { added: [], skipped: 0, full: false } : sfxChanged(soundboard.addFiles(r.filePaths));
  },
  sfxAdd: paths => sfxChanged(soundboard.addFiles(Array.isArray(paths) ? paths.slice(0, 100) : [])),
  sfxPlay: id => playSfx(id),
  // nghe thử: trả gói phát về cho cửa sổ quản lý tự phát trên máy tính này (không gửi ra TV, không bị chống bấm dội)
  sfxPreview: id => loudSfx(soundboard.playPayload(id, f => proxy.localFile(f))),
  sfxStopAll: () => { ctl.sfxStop(); return true; },
  sfxUpdate: (id, patch) => { const r = soundboard.update(id, patch); if (r) sfxPush(); return r; },
  sfxRemove: id => { const r = soundboard.remove(id); if (r) sfxPush(); return r; },
  sfxMove: (id, to) => { const r = soundboard.move(id, to); if (r) sfxPush(); return r; },
  // kịch bản (bộ bài): đọc danh sách và chạy lá bài / nạp cả bộ vào hàng đợi
  decksList: () => decks.list(),
  deckRunCard: (deckId, cardId) => { const r = runAndMark(decks, deckId, cardId, deckEnv()); if (r.marked) livePush(); return r; },
  // chế độ dùng khi diễn ra buổi tiệc: bộ đang dùng, lá đã chạy, chạy lá kế tiếp (Space / Enter), đặt lại
  deckLive: () => decks.getLive(),
  deckSetActive: id => { const ok = decks.setActive(id); if (ok) livePush(); return ok; },
  deckRunNext: deckId => { const r = runNext(decks, deckId, deckEnv()); if (r.marked) livePush(); return r; },
  deckResetPlayed: deckId => { const ok = decks.resetPlayed(deckId); if (ok) livePush(); return ok; },
  deckBack: deckId => { const r = decks.stepBack(deckId); if (r) livePush(); return r; },                                       // UX.2b: lùi một lá (không chạy gì)
  deckSkip: deckId => { const c = decks.skipNext(deckId); if (c) livePush(); return c ? { id: c.id, label: c.label } : null; },    // UX.2b: bỏ qua lá kế (không chạy)
  deckQueueAll: deckId => queueDeck(decks.get(String(deckId)), deckEnv()),
  // kịch bản: quản lý bộ bài và lá bài (mọi thay đổi đều đẩy danh sách mới qua kênh 'decks-list')
  decksTemplates: () => Decks.templates(),
  deckCreate: (name, icon) => decksChanged(decks.create(name, icon)),
  deckFromTemplate: (key, name) => decksChanged(decks.createFromTemplate(String(key), name)),
  deckDuplicate: id => decksChanged(decks.duplicate(id)),
  deckUpdate: (id, patch) => { const r = decks.updateDeck(id, patch); if (r) decksPush(); return r; },
  deckRemove: id => { const r = decks.removeDeck(id); if (r) { decksPush(); livePush(); } return r; },
  deckMove: (id, to) => { const r = decks.moveDeck(id, to); if (r) decksPush(); return r; },
  cardAdd: (deckId, src, index) => decksChanged(decks.addCard(deckId, src, index)),
  deckAddCards: (deckId, srcs) => { const r = decks.addCards(deckId, Array.isArray(srcs) ? srcs.slice(0, 200) : []); if (r.added.length) decksPush(); return r; },
  cardAssign: (deckId, cardId, src) => { const r = decks.assignCard(deckId, cardId, src); if (r) decksPush(); return r; },
  // lưu hàng đợi hiện tại (cả bài đang phát nếu do người dùng thêm) thành bộ bài mới
  deckFromQueue: name => {
    const items = [];
    if (ctl.current && ctl.current.source === 'USER') items.push(ctl.current);
    for (const i of ctl.queue) items.push(i);
    return decksChanged(decks.createFromQueue(name, items.map(i => ({ videoId: i.videoId, title: i.title, channel: i.channel, durationSec: i.durationSec, local: i.local, vol: i.vol, note: i.note }))));
  },
  cardUpdate: (deckId, cardId, patch) => { const r = decks.updateCard(deckId, cardId, patch); if (r) decksPush(); return r; },
  cardRemove: (deckId, cardId) => { const r = decks.removeCard(deckId, cardId); if (r) { decksPush(); livePush(); } return r; },
  cardMove: (deckId, cardId, to) => { const r = decks.moveCard(deckId, cardId, to); if (r) decksPush(); return r; },
  // lưới clip LED 12 ô × 8 tab (GĐ14.2): mọi thay đổi đều đẩy lưới mới qua kênh 'clips-list'; chỉ sửa dữ liệu, không đưa clip lên sóng
  // Template cưới (GĐ16.6): Thông tin lễ nhập một lần, lưu ở main; mọi mẫu tự điền từ đây. Chỉ ghi dữ liệu, không đụng nhạc/hàng đợi/cảnh đang chiếu (R11).
  // GĐ16.7: trình soạn mẫu (cửa sổ riêng). Chỉ đọc mẫu và mở cửa sổ; chưa ghi gì (Lưu mẫu ở 16.9).
  tplList: () => templates.list(),
  tplGet: id => templates.get(id),
  tplResolve: draft => templates.resolveDraft(draft),
  tplEditorOpen: () => openTplEditor(),
  // SMIX (GĐ18.3): cửa sổ riêng + ma trận lớp × cột. Chỉ đọc/ghi dữ liệu SMIX (main/kmix.js) rồi báo cửa sổ qua kênh 'kmix'. KHÔNG đụng nhạc/hàng đợi/Bàn LED (R11);
  // vẽ lên màn LED làm ở 18.4. Chỉ mở được khi đang ở chế độ SMIX (KARAOKE/FULL giữ nguyên như cũ, R1).
  kmixOpen: () => (settings.uiMode === 'SMIX' ? openKmix() : false),
  kmixGet: () => kmix.view(),
  kmixRender: () => kmixPlan(),
  // U11.1 Lớp phủ LED FX trên Program: fxovGet() -> state · fxovList() -> [{id,name,group,color}] (chỉ hiệu ứng nền trong suốt) · fxovOn(fxId, {density?,speed?,color?}) -> {ok,state}|{ok:false,why:'nomode'|'fx'}
  // · fxovSet({density?,speed?,color?}) -> {ok,state}|{ok:false,why:'nomode'|'off'} · fxovOff() -> {ok,state}. Chỉ cửa sổ máy tính gọi (không có đường từ điện thoại — R3); không đụng nhạc/Bàn LED/SMIX; không lưu dự án (R9).
  fxovGet: () => fxOv().get(),
  getKarLayout: () => settings.karLayout || 'new',   // S9.2f: chưa chọn thì dùng bố cục mới (R17)
  karNewSet: v => { karNew = v === true; settings.karLayout = karNew ? 'new' : 'classic'; for (const o of [_fxOv, _fxBd, _fxSc]) if (o) o.onMode(fxMode()); broadcast('kar-layout', settings.karLayout); return karNew; },
  fxovList: () => (fxMode() === 'KARAOKE' ? FXGEN.visualList().concat(FXGEN.overlayList()) : FXGEN.visualList().concat(FXGEN.overlayList(), mineList())),   // U11.11b: thêm mẫu «Của tôi» (nhóm 'Của tôi') · U11.12: 5 nền tab «Visual LED»
  fxovOn: (id, o) => (isBorderFx(id) || isScreenFx(id) ? { ok: false, why: 'fx' } : fxOv().on(id, o)),
  fxovSet: o => fxOv().set(o),
  fxovOff: () => fxOv().off(),
  // U11.11b «Của tôi» (chỉ FULL/SMIX; KARAOKE -> {ok:false, why:'nomode'}; chỉ cửa sổ máy tính gọi — R3; không vào dự án/cài đặt ở bước này, kèm gói dự án là U11.11c):
  // fxminePick() mở hộp chọn nhiều file PNG/GIF/WebP/MP4/WebM -> {ok, added[], skipped[{name,reason}]} (huỷ -> {ok:false, why:'cancel'}) · fxmineAdd(paths) cho kéo thả từ Explorer (tối đa 20 file/lần)
  // · fxmineUpdate(id, {name?, blend?}) · fxmineRemove(id) (chỉ xoá bản chép trong fxmine; đang phủ mẫu đó thì tự tắt lớp phủ).
  fxminePick: async () => {
    const b = mineBlock(); if (b) return b;
    const r = await dialog.showOpenDialog(win, { title: 'Chọn ảnh hoặc video cho LED FX «Của tôi»', properties: ['openFile', 'multiSelections'], filters: [{ name: 'PNG, GIF, WebP, MP4, WebM', extensions: ['png', 'gif', 'webp', 'mp4', 'webm'] }] });
    if (r.canceled || !r.filePaths.length) return { ok: false, why: 'cancel' };
    return { ok: true, ...fxMine().add(r.filePaths.slice(0, 20)) };
  },
  fxmineAdd: paths => { const b = mineBlock(); if (b) return b; return { ok: true, ...fxMine().add(Array.isArray(paths) ? paths.slice(0, 20).map(String) : []) }; },
  fxmineUpdate: (id, patch) => { const b = mineBlock(); if (b) return b; const ok = typeof id === 'string' && fxMine().update(id, patch); if (ok) mineAfterChange(id, false); return { ok }; },
  fxmineRemove: id => { const b = mineBlock(); if (b) return b; const ok = typeof id === 'string' && fxMine().remove(id); if (ok) mineAfterChange(id, true); return { ok }; },
  // U11.9 Lớp phủ VIỀN: fxbdGet() · fxbdOn(fxId, {speed?,color?}) -> {ok,state}|{ok:false,why:'nomode'|'fx'} · fxbdSet(opts) -> {ok,state}|{ok:false,why:'nomode'|'off'} · fxbdOff(). Chỉ cửa sổ máy tính gọi (R3); không lưu dự án (R9); sang KARAOKE tự tắt (R15).
  fxbdGet: () => fxBd().get(),
  fxbdOn: (id, o) => (isBorderFx(id) ? fxBd().on(id, o) : { ok: false, why: 'fx' }),
  fxbdSet: o => fxBd().set(o),
  fxbdOff: () => fxBd().off(),
  // U11.10 Lớp «Hiệu ứng màn»: fxscGet/fxscOn(fxId,{speed?,color?})/fxscSet(opts)/fxscOff — như fxbd*; chỉ nhận mẫu tab «Hiệu ứng màn».
  fxscGet: () => fxSc().get(),
  fxscOn: (id, o) => (isScreenFx(id) ? fxSc().on(id, o) : { ok: false, why: 'fx' }),
  fxscSet: o => fxSc().set(o),
  fxscOff: () => fxSc().off(),   // GĐ18.4: cửa sổ TV (vừa mở / vừa đổi chế độ) hỏi kế hoạch vẽ; chỉ đọc
  kmixLayerSet: (id, patch) => kmixDone(kmixLayerPatch(id, patch)),
  // U6.3: hộp Mapping từng lớp (cửa sổ riêng, chỉ mở ở chế độ SMIX; ghi qua kmixLayerSet({ map })). Lưới căn chỉnh trên Output là lớp vẽ phủ, nhớ ở main, tự tắt khi đóng hộp. Chỉ cửa sổ chủ gọi được (không có đường từ điện thoại, R3).
  layerMapOpen: id => (settings.uiMode === 'SMIX' ? openLayerMap(id) : false),
  layerMapGrid: () => lmGrid,
  layerMapGridSet: on => layerMapGridSet(on),
  // U4.2: quản lý lớp (menu chuột phải tên lớp + nút ＋ Thêm Layer). Đổi tên / ẩn / khoá đi qua kmixLayerSet. Chỉ cửa sổ chủ gọi được (không có đường từ điện thoại).
  kmixLayerAdd: () => kmixDone(kmix.layerAdd()),
  kmixLayerRemove: id => kmixDone(kmixStruct(kmix.layerRemove(id))),
  kmixLayerMove: (id, to) => kmixDone(kmixStruct(kmix.layerMove(id, to))),
  kmixLayerDuplicate: id => kmixDone(kmixStruct(kmix.layerDuplicate(id))),
  kmixSetAb: v => kmixDone(kmix.setAb(v)),   // GĐ18.5: thanh trượt A/B (0 = chỉ thấy bus A, 1 = chỉ thấy bus B; xem busFactor)
  kmixCellSet: (deckId, L, C, clipId) => kmixDone(kmix.cellSet(deckId, L, C, clipId)),
  kmixRunCell: (L, C) => kmixClock.runCell(L, C),   // GĐ18.7: qua đồng hồ nhịp (bám nhịp thì xếp hàng chờ nhịp; lỗi báo ngay). Ghi xong đồng hồ tự báo cửa sổ.
  kmixRunCol: C => kmixClock.runCol(C),
  kmixStopLayer: id => kmixDone(kmix.stopLayer(id)),
  // U4.4: điều khiển phát RIÊNG từng lớp (tạm dừng/lặp = trạng thái đi theo kế hoạch vẽ; chạy lại/tua = lệnh một lần tới cửa sổ Output; trước/kế = chạy clip kế trong hàng). Chỉ cửa sổ chủ gọi được (không có đường từ điện thoại).
  kmixTransportSet: (id, patch) => kmixDone(kmix.transportSet(id, patch)),
  kmixTransportCmd: (id, op, arg) => { const r = kmix.transportCmd(id, op, arg); if (r.reason) return { reason: r.reason }; broadcast('kmix-transport', r.cmd); return { reason: null }; },
  kmixDockSet: on => { kmixDock = !!on; kmixFpsWatchPush(); return kmixDock; },
  kmixStepClip: (id, dir) => kmixDone(kmix.stepClip(id, dir)),
  // U4.6: Pause tất cả · Master opacity · Resync (chỉ cửa sổ chủ gọi được; không có đường từ điện thoại). Nút A của lớp đi qua kmixLayerSet({ audio }).
  kmixPauseAll: paused => kmixDone(kmix.transportAll(paused)),
  kmixMasterSet: v => kmixDone(kmix.setMaster(v)),
  kmixBypassSet: on => kmixDone(kmix.setBypass(on)),   // S9.5b: tắt hình ra của cả SMIX; chỉ cửa sổ chủ, không có đường từ điện thoại
  kmixCompFxSet: v => kmixDone(kmix.setCompFx(v)),   // U9.6: hiệu ứng toàn composition (nhóm Màu, ≤ 8) — chỉ cửa sổ chủ; không có đường từ điện thoại
  kmixResync: () => { const r = kmix.resyncCmds(); if (r.reason) return { reason: r.reason }; for (const c of r.cmds) broadcast('kmix-transport', c); return { reason: null, count: r.cmds.length }; },
  kmixWingModeSet: v => kmixDone(kmix.setWingMode(v)),   // U5.3: Cài đặt → Chế độ cánh gà (Độc lập / Nhân đôi / Chia). Chỉ cửa sổ chủ gọi được; không có đường từ điện thoại. Đổi chế độ KHÔNG đụng Mapping/ô và không tự phát.
  kmixEmptyModeSet: v => kmixDone(kmix.setEmptyMode(v)),   // U4.5: ô "Giữ lớp / Xoá lớp" khi clip hết (chỉ cửa sổ chủ gọi được)
  kmixStopAll: () => kmixClock.stopAll(),   // dừng mọi lớp + huỷ lệnh đang chờ nhịp
  kmixDeckUse: id => kmixDone(kmix.deckUse(id)),
  kmixDeckAdd: name => kmixDone(kmix.deckAdd(name)),
  kmixColAdd: deckId => kmixDone(kmix.colAdd(deckId)),
  // GĐ18.7: hàng BPM của cửa sổ SMIX. Đồng hồ nằm ở main (main/kmixclock.js + beat.js), cửa sổ chỉ gửi lệnh và vẽ lại theo kênh 'kmix-beat'. KHÔNG đụng nhạc/hàng đợi/Bàn LED (R11).
  kmixFpsGet: () => (kmixFps ? kmixFps.info() : null),   // GĐ18.8: số liệu FPS mới nhất (null nếu chưa có/đã cũ)
  kmixBeatGet: () => kmixClock.info(),
  kmixBpmSet: v => kmixClock.setBpm(v),
  kmixTap: () => kmixClock.tap(),
  kmixBpmHalf: () => kmixClock.half(),
  kmixBpmDouble: () => kmixClock.double(),
  kmixBeatReset: () => kmixClock.resetTo1(),
  kmixBeatRun: on => kmixClock.run(!!on),
  kmixAutoSet: v => kmixClock.setAuto(v),
  kmixQuantSet: v => kmixClock.setQuant(v),
  // GĐ17.6: cửa sổ Map LED (soạn vùng, lưu nhiều cấu hình). Chỉ mở cửa sổ, không đụng nhạc/hàng đợi/Bàn LED (R11).
  ledMapOpen: () => openMapLed(),
  // S10.8: chuyển cửa sổ Map LED (đã mở) sang tab chỉ định; đang tải dở thì gửi khi tải xong. Không tự mở cửa sổ.
  ledMapTab: tab => {
    if (!['map', 'cal', '3d', 'out'].includes(tab) || !mapWin || mapWin.isDestroyed()) return false;
    mapTab = tab; if (!mapWin.webContents.isLoading()) { mapWin.webContents.send('map-tab', tab); mapTab = ''; }
    return true;
  },
  // U1.1: cửa sổ Cài đặt (menu trái). Chỉ mở cửa sổ; mục nhận id tuỳ chọn. Không đụng nhạc/hàng đợi/Bàn LED (R11), không có đường từ điện thoại (R3).
  settingsOpen: sectionId => settingsMgr.open(sectionId),
  // UX.4c: Cài đặt → «Ghi hình & Phát trực tiếp» nhờ cửa sổ chính mở hộp Ghi hình… / Phát lại… / Phát trực tiếp…. Danh sách đóng ('rec'|'replay'|'live', settingswin.normDialog); KARAOKE không có các hộp này nên không làm gì. Cài đặt là cửa sổ modal của cửa sổ chính nên phải đóng Cài đặt trước thì hộp mới bấm được. Chỉ mở hộp, không bắt đầu ghi/phát (R3, không có đường từ điện thoại).
  uiOpenDialog: name => {
    const d = settingsWin.normDialog(name);
    if (!d || !win || win.isDestroyed() || settings.uiMode === 'KARAOKE') return false;
    settingsMgr.close();
    if (win.isMinimized()) win.restore();
    win.show(); win.focus();
    win.webContents.send('open-dialog', d);
    return true;
  },
  // UX.12b-3: Cài đặt → Thông tin → «Xem lại hướng dẫn». Nhờ cửa sổ chính chạy lại 5 bước (ytpOnboardUI.start('replay')). KHÔNG ghi trạng thái hướng dẫn ở đây (việc ghi do onboardingFinish); KARAOKE không làm gì (R15); không có đường từ điện thoại (R3). Cài đặt là cửa sổ modal nên phải đóng trước.
  uiOnboardReplay: () => {
    if (!win || win.isDestroyed() || settings.uiMode === 'KARAOKE') return false;
    settingsMgr.close();
    if (win.isMinimized()) win.restore();
    win.show(); win.focus();
    win.webContents.send('onboard-replay');
    return true;
  },
  // UX.5c: Cài đặt → Dự án nhờ cửa sổ chính chạy «Hoàn tác mở dự án» hoặc «mở lại dự án gần đây» (settingswin.normProjectRun). Mở lại chỉ nhận SỐ THỨ TỰ; đường dẫn do main tra trong danh sách gần đây (không tin đường dẫn từ cửa sổ Cài đặt). Đóng Cài đặt (modal) trước để hộp xác nhận/tiến độ bấm được. KARAOKE → false. Không có đường từ điện thoại (R3).
  uiProjectRun: (kind, index) => {
    const r = settingsWin.normProjectRun(kind, index);
    if (!r || !win || win.isDestroyed() || settings.uiMode === 'KARAOKE') return false;
    let payload = { kind: 'undo' };
    if (r.kind === 'open') {
      let list = null; try { list = projectIO().recent(); } catch (e) { list = null; }
      const it = Array.isArray(list) ? list[r.index] : null;
      if (!it || typeof it.path !== 'string' || !it.path) return false;
      payload = { kind: 'open', path: it.path };
    }
    settingsMgr.close();
    if (win.isMinimized()) win.restore();
    win.show(); win.focus();
    win.webContents.send('project-run', payload);
    return true;
  },
  // GĐ16.9a: Lưu mẫu / Xoá mẫu của tôi. Chỉ ghi kho mẫu (tplUser); không đụng nhạc, hàng đợi, cảnh đang chiếu (R11).
  tplUserSave: draft => templates.userSave(draft),
  // U12.2c: font nạp từ máy (chỉ cửa sổ máy tính gọi được)
  fontList: () => ({ fonts: userFonts().list() }),
  fontAdd: async () => {
    const r = await dialog.showOpenDialog(BrowserWindow.getFocusedWindow() || win, { title: 'Nạp font từ máy', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Font', extensions: ['ttf', 'otf', 'woff'] }] });
    const store = userFonts(); let added = 0, error = '';
    for (const p of r.canceled ? [] : r.filePaths) { const x = store.add(p); if (x.ok) added++; else error = x.error; }
    return { fonts: store.list(), added, error };
  },
  // U12.2b.d: kho ảnh cho lớp «Hình ảnh» (chỉ cửa sổ máy tính gọi được; không nhận đường dẫn từ giao diện, đường dẫn do hộp chọn file của hệ thống cấp)
  tplImgList: () => ({ images: userImages().list().map(f => ({ id: f.id, name: f.name, bytes: f.bytes })) }),
  tplImgPick: async () => {
    const r = await dialog.showOpenDialog(BrowserWindow.getFocusedWindow() || win, { title: 'Chọn hình ảnh', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Ảnh PNG/JPG', extensions: ['png', 'jpg', 'jpeg'] }] });
    const store = userImages(), ids = []; let error = '';
    for (const p of r.canceled ? [] : r.filePaths.slice(0, 20)) { const x = store.add(p); if (x.ok) ids.push({ id: x.image.id, name: x.image.name }); else error = x.error; }
    return { images: ids, error };
  },
  tplUserRemove: id => { const r = templates.userRemove(id); if (r && r.ok) clipsPush(); return r; },   // 16.10: clip/lá bài trỏ mẫu này đổi sang "Bị mất" (clipsPush cũng đẩy lại bộ bài)
  // GĐ16.10a: đặt một mẫu (có sẵn hoặc của tôi) vào ô lưới clip. Chỉ lưu id mẫu (không chép nội dung) nên sửa mẫu/thông tin lễ thì lần GO sau theo ngay. Không lên sóng, không đụng nhạc (R11).
  clipSetTpl: (tabId, index, tplId) => {
    const t = templates.get(tplId); if (!t) return { clip: null, reason: 'NO_TPL' };
    return clipsChanged(clips.clipSet(tabId, index, { type: 'tpl', tplId: t.id, name: t.name }), 'clip');
  },
  // GĐ19.4: đặt một nền động LED FX (tạo bằng code, không cần file) vào ô lưới clip. Chỉ lưu id hiệu ứng + màu/tốc độ; không lên sóng, không đụng nhạc (R11).
  // fxList: danh sách hiệu ứng cho hộp chọn [{ id, name, group, color }] (không có hàm vẽ, chỉ dữ liệu).
  // U11.12: fxList = 8 nền cũ + mọi mẫu LED Effect (không gồm LED viền / Hiệu ứng màn) — ytpFx.clipList()
  fxList: () => FXGEN.clipList().map(x => ({ ...x, color: FXGEN.get(x.id).color })),
  clipSetFx: (tabId, index, fxId, params) => {
    const d = FXGEN.get(typeof fxId === 'string' ? fxId : '');
    if (!d || !FXGEN.canClip(d.id)) return { clip: null, reason: 'NO_FX' };   // U11.12: mẫu viền / hiệu ứng màn không làm clip
    return clipsChanged(clips.clipSet(tabId, index, { type: 'fx', fxId: d.id, name: d.name, params }), 'clip');
  },
  // GĐ16.9b: Xuất PNG. tplExportPng(bản nháp, chỉ số cảnh) -> { ok, path, w, h } | { ok:false, reason }; tplRenderData(token) chỉ để cửa sổ ẩn tpl-render.html lấy mẫu (một lần).
  tplExportPng: (draft, scene) => tplExporter().run(draft, scene),
  // GĐ20.2: Lưu / Mở dự án (*.ytp.json). projectSave(tên?) -> { ok, path, name, bytes, counts } | { ok:false, reason }; projectOpen() -> { ok, path, name, counts, dropped, droppedTotal, reid } | { ok:false, reason }. Chỉ từ cửa sổ chủ (IPC), KHÔNG có đường nào từ điện thoại.
  projectSave: () => projectFlow().save(),   // 20.3: có gói file hay không do tuỳ chọn đã lưu quyết định (giao diện không gửi tham số). U2.2: tên lấy từ tên dự án hiện tại (giao diện không gửi tên)
  // U15.4a: nút «TV 2» (chỉ cửa sổ chủ)
  tv2State: () => !!(multiWin && multiWin.isOpen('B')),
  // U15.4b-a: ô chọn nguồn + màn cho TV 2 (tab Output của Map LED). Chỉ cửa sổ máy tính gọi được.
  tv2Get: () => tv2Info(),
  tv2Set: patch => {
    const tc = require('./tv2conf'), cur = tv2Info();
    const r = tc.apply(store.get('outputs', []), store.get('ledMaps', []), patch, cur.displays.map(d => d.id));
    if (!r.ok) return { ...cur, error: r.error };
    store.set('outputs', r.outputs); if (multiWin) multiWin.sync();   // đổi màn lúc TV 2 đang mở thì cửa sổ chuyển sang màn mới
    return { ...tv2Info(), error: null };
  },
  tv2Toggle: async () => {
    if (!multiWin) return { ok: false, open: false, why: 'ready' };
    if (multiWin.isOpen('B')) { multiWin.setWanted('B', false); return { ok: true, open: false }; }
    const { normOutputs } = require('./multiout');
    const busy = tv.tv ? tv.displayId : null;
    const list = screen.getAllDisplays().filter(d => d.id !== tv.hostId() && d.id !== busy);
    if (!list.length) { noScreenDialog(); return { ok: false, open: false, why: 'noscreen' }; }   // S2.8: cùng hộp với «Mở LED»
    const all = normOutputs(store.get('outputs', [])), b = all.find(x => x.id === 'B');
    let id = b && list.some(d => d.id === b.displayId) ? b.displayId : null;
    if (id === null) {
      const r = await dialog.showMessageBox(win, { title: 'TV 2', message: 'Chọn màn hình cho TV 2', buttons: [...list.map((d, i) => 'Màn ' + (i + 1) + ' (' + d.bounds.width + '×' + d.bounds.height + ')'), 'Huỷ'], cancelId: list.length, noLink: true });
      if (r.response >= list.length) return { ok: false, open: false, why: 'cancel' };
      id = list[r.response].id;
      store.set('outputs', normOutputs([...all.filter(x => x.id !== 'B'), { ...(b || {}), id: 'B', displayId: id }]));
    }
    return { ok: true, open: multiWin.setWanted('B', true) };
  },
  projectOpen: p => projectFlow().open(p),   // 20.5: có đường dẫn = mở một mục trong "Dự án gần đây" (chỉ nhận đường dẫn đang có trong danh sách). U2.2: đang chưa lưu thì hỏi Yes/No/Cancel trước
  projectNew: () => projectFlow().newProject(),   // U2.2: nạp dự án trống (hỏi lưu trước nếu đang chưa lưu; sao lưu để Hoàn tác được). Chỉ từ cửa sổ chủ (IPC), không có đường từ điện thoại
  projectState: () => projectFlow().state(),   // U2.2: { name, dirty } cho thanh "Dự án: tên *"
  projectRecent: () => projectIO().recent(),   // 20.5: [{ path, name }] tối đa 5, mới nhất trước
  projectCancel: () => projectIO().cancel(),
  // GĐ20.4: hoàn tác mở dự án. projectUndoInfo() -> { has, name?, savedAt?, counts? }; projectUndo() -> { ok:true, name, counts, undone } | { ok:false, reason }. Cũng chỉ từ cửa sổ chủ (IPC).
  projectUndoInfo: () => projectIO().undoInfo(),
  projectUndo: () => projectFlow().undo(),   // 20.3: dừng việc gói media đang chạy (không có gì đang chạy thì false)
  // GĐ20.6: Về mặc định. settingsReset() -> { ok:true, changed, backup } | { ok:true, changed:0, nothing:true } | { ok:false, reason:'CANCEL'|'BUSY'|'BACKUP' }. Chỉ bỏ các khoá trong settingsreset.KEYS; KHÔNG đụng bộ bài/clip/mẫu/SMIX/Map LED. Chỉ từ cửa sổ chủ (IPC).
  settingsReset: () => settingsResetter().run(),
  getLongViewWarn: () => settings.longViewWarn,
  setLongViewWarn: v => { settings.longViewWarn = v !== false; return settings.longViewWarn; },   // GĐ21L.3: chỉ ghi tuỳ chọn hiển thị, không đụng nhạc
  getProjectPack: () => settings.projectPack,
  setProjectPack: v => { settings.projectPack = v === true; return settings.projectPack; },
  tplRenderData: k => tplRenderData.take(k),
  // GĐ16.9c: Lên Preview. Giao diện gửi bản nháp, main điền chữ rồi đưa lên ô Preview của Bàn LED (chưa lên sóng; không đụng nhạc, R11). KARAOKE -> { ok:false, reason:'NOMODE' }.
  tplToPreview: draft => tplStager().toPreview(draft),
  // GĐ16.9d: Lên LED = lên thẳng màn LED bằng kiểu chuyển cảnh của nút FADE (Preview giữ nguyên). Không đụng nhạc/hàng đợi (R11).
  tplToLed: draft => tplStager().toLed(draft),
  // GĐ16.9e: Đặt làm màn chờ = lưu mẫu (đã điền chữ) làm nội dung chế độ STANDBY của màn TV/LED. Không tự bật màn chờ, không đụng nhạc/hàng đợi (R11).
  tplToStandby: draft => tplStager().setStandby(draft),
  // U12.13c: Kho màn chờ — danh sách mẫu đã điền chữ có tên để chọn lại nhanh làm màn chờ. Không đụng nhạc/hàng đợi (R11).
  tplKhoList: () => standbyKhoSvc().list(),
  tplKhoSave: (draft, name) => standbyKhoSvc().save(draft, name),
  tplKhoUse: id => standbyKhoSvc().use(id),
  tplKhoRemove: id => standbyKhoSvc().remove(id),
  tplEventGet: () => templates.getEvent(),
  tplEventSet: patch => templates.setEvent(patch),
  tplEventClear: () => templates.clearEvent(),
  tplDescribe: iso => { const d = lunar.describeIso(iso); return d ? { thu: d.thu, ngayDL: d.ngayDL, amLich: d.amLich, canChi: d.canChi } : null; },   // xem trước thứ + âm lịch khi đang chọn ngày (chưa lưu)
  clipsList: () => clips.list(),
  clipFind: id => clips.find(id),
  clipSet: (tabId, index, src) => clipsChanged(clips.clipSet(tabId, index, src), 'clip'),
  clipUpdate: (tabId, index, patch) => clipRestyle(clipsChanged(clips.clipUpdate(tabId, index, patch), 'clip')),
  clipClear: (tabId, index) => clipsChanged(clips.clipClear(tabId, index), 'ok'),
  clipMove: (tabId, from, toTabId, to) => clipsChanged(clips.clipMove(tabId, from, toTabId, to), 'ok'),
  // S4.3: đặt camera vào ô (cùng kiểm tra như nguồn camera của Thư viện)
  clipSetCam: (tabId, index, deviceId, label) => { const name = String(label || '').slice(0, 60) || 'Camera'; const r = clips.clipFillSrcs(tabId, index, [{ type: 'cam', deviceId: String(deviceId), label: name, name }]); if (r.reason === null && r.added.length) clipsPush(); return r; },
  clipFill: (tabId, index, paths) => { const r = clips.clipFill(tabId, index, Array.isArray(paths) ? paths.slice(0, 12).map(String) : []); if (r.added.length) clipsPush(); return r; },   // kéo thả file Explorer vào ô
  clipPick: async (tabId, index) => {   // ô trống bấm "+": chọn một hoặc nhiều video/hình, vào ô này rồi các ô trống kế tiếp
    const r = await dialog.showOpenDialog(win, {
      title: 'Chọn video hoặc hình ảnh cho lưới clip', properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Video và hình ảnh', extensions: [...BG_VIDEO, ...Object.keys(BG_IMAGE)] }]
    });
    if (r.canceled || !r.filePaths.length) return null;
    const res = clips.clipFill(tabId, index, r.filePaths.slice(0, 12));
    if (res.added.length) clipsPush();
    return res;
  },
  // ảnh thu nhỏ (GĐ14.4): dashboard vẽ rồi gửi lên; main lưu file jpg trong userData/thumbs (không nhét vào settings.json)
  // Tải bài YouTube làm clip LED (GĐ14.10). Ở KARAOKE không có Bàn LED nên từ chối (R1). tabId = tab đang mở trên lưới; giao diện không gửi đường dẫn, main tự tìm file đã tải.
  clipFromYoutube: (hit, tabId) => settings.uiMode === 'KARAOKE' ? { ok: false, state: null, reason: 'NOMODE' } : clipdl.request({ videoId: hit && hit.videoId, title: hit && hit.title }, tabId),
  clipThumbs: () => { const out = {}; for (const t of clips.list().tabs) for (const c of t.slots) { if (!c) continue; const u = thumbUrl(c.id); if (u) out[c.id] = u; } return out; },
  clipMedia: clipId => {   // nguồn để dashboard vẽ ảnh thu nhỏ: URL cục bộ do proxy cấp, chỉ cho clip có file thật trong lưới
    const f = clips.find(clipId); if (!f || !f.clip.file) return null;
    const c = ledClip({ id: f.clip.id, name: f.clip.name, path: f.clip.file });
    return c ? { url: c.url, kind: c.kind } : null;
  },
  saveThumb: (clipId, dataUrl) => {
    if (!clips.find(clipId) || !thumbs.save(clipId, dataUrl)) return null;
    const url = thumbUrl(String(clipId)); if (url) broadcast('clip-thumb', { id: String(clipId), url });
    return url;
  },
  // U10.2a — kho «Thư viện Video & Nhóm». Giao diện không gửi đường dẫn tự do ngoài hộp chọn file/thư mục và kéo thả Explorer (đã qua pathFor); xoá khỏi kho KHÔNG xoá file thật.
  mlOpen: () => (settings.uiMode === 'KARAOKE' ? false : openMediaLib()),   // U10.2b: cửa sổ «Thư viện Video & Nhóm» (chỉ FULL/SMIX; từ LED ▾ và thanh SMIX)
  mlView: opts => (settings.uiMode === 'KARAOKE' ? { reason: 'NOMODE' } : { reason: null, ...mediaLib.view(opts) }),
  mlPick: async (kind, groupId) => {   // kind: 'files' (nhiều video/hình) | 'folder' (dò cả thư mục con)
    if (settings.uiMode === 'KARAOKE') return { reason: 'NOMODE' };
    const dlg = kind === 'folder'
      ? { title: 'Chọn thư mục video/hình để thêm vào thư viện', properties: ['openDirectory'] }
      : { title: 'Chọn video hoặc hình ảnh để thêm vào thư viện', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Video và hình ảnh', extensions: [...BG_VIDEO, ...Object.keys(BG_IMAGE)] }] };
    const r = await dialog.showOpenDialog(win, dlg);
    if (r.canceled || !r.filePaths.length) return { reason: 'CANCEL' };
    return mlDo(() => mediaLib.addPaths(r.filePaths, groupId), x => x.added > 0);
  },
  mlAddPaths: (paths, groupId) => mlDo(() => mediaLib.addPaths(paths, groupId), r => r.added > 0),   // kéo thả file/thư mục từ Explorer vào hộp
  mlAddCam: (devices, groupId) => mlDo(() => mediaLib.addCams(devices, groupId), r => r.added > 0),   // U10.5c: thêm camera (cửa sổ thư viện liệt kê thiết bị; main kiểm lại deviceId, tối đa 8)
  mlRemove: ids => mlDo(() => mediaLib.remove(ids), r => r.removed > 0),
  mlUpdate: (id, patch) => mlDo(() => mediaLib.update(id, patch)),
  mlGroupAdd: name => mlDo(() => mediaLib.groupAdd(name)),
  mlGroupRename: (id, name) => mlDo(() => mediaLib.groupRename(id, name)),
  mlGroupRemove: id => mlDo(() => mediaLib.groupRemove(id)),   // giao diện bắt bấm 2 lần trước khi gọi (như xoá tab)
  mlSetGroup: (ids, groupId) => mlDo(() => mediaLib.setGroup(ids, groupId), r => r.moved > 0),
  // U10.2c-2 — ảnh thu nhỏ trong hộp thư viện: hộp hỏi ảnh đã có (mlThumbs), xin nguồn để vẽ (mlMedia: URL cục bộ do proxy cấp, chỉ video/hình có file thật), rồi gửi ảnh JPEG lên lưu (mlSaveThumb). Không ghi vào kho/settings.json.
  mlThumbs: ids => {
    if (settings.uiMode === 'KARAOKE') return { reason: 'NOMODE' };
    const urls = {}; for (const id of (Array.isArray(ids) ? ids : []).slice(0, 400)) { const u = typeof id === 'string' ? libThumbUrl(id) : null; if (u) urls[id] = u; }
    return { reason: null, urls };
  },
  mlMedia: id => {
    if (settings.uiMode === 'KARAOKE') return { reason: 'NOMODE' };
    const it = typeof id === 'string' ? mediaLib.find(id) : null;
    if (!it || it.missing || (it.type !== 'video' && it.type !== 'image')) return { reason: 'NONE' };
    const c = ledClip({ id: it.id, name: it.name, path: it.file });
    return c ? { reason: null, url: c.url, kind: c.kind } : { reason: 'NONE' };
  },
  mlSaveThumb: (id, dataUrl) => {
    if (settings.uiMode === 'KARAOKE') return { reason: 'NOMODE' };
    const it = typeof id === 'string' ? mediaLib.find(id) : null;
    if (!it || (it.type !== 'video' && it.type !== 'image') || !libThumbs.save(id, dataUrl)) return { reason: 'INVALID' };
    const url = libThumbUrl(id); if (!url) return { reason: 'INVALID' };
    broadcast('ml-thumb', { id, url }); return { reason: null, url };
  },
  // U10.2c-3a — kéo mục thư viện thả vào ô lưới clip: main tự đổi id mục -> nguồn (giao diện không gửi đường dẫn/loại). Ô đầu nhận mục đầu, các mục sau vào ô trống kế tiếp. Không ghi vào kho thư viện, không lên sóng, không đụng nhạc (R11).
  mlToClip: (tabId, index, ids) => {
    if (settings.uiMode === 'KARAOKE') return { reason: 'NOMODE' };
    const m = mediaLib.clipSrcs(ids), extra = { missing: m.missing, unsupported: m.unsupported, unknown: m.unknown };
    if (!m.srcs.length) return { reason: null, added: [], skipped: 0, full: 0, ...extra };
    const r = clips.clipFillSrcs(tabId, index, m.srcs); if (r.reason === null && r.added.length) clipsPush();
    return { ...r, ...extra };
  },
  // U10.2c-3b — kéo mục thư viện thả vào ô SMIX (L:C): main tự đổi id mục -> nguồn; nguồn đã có clip trong lưới thì DÙNG LẠI clip đó, chưa có thì tạo ở ô trống đầu tiên của lưới (ensureSrcs), rồi gán vào ô.
  // Mục đầu vào đúng ô thả (thay clip cũ), các mục sau vào ô TRỐNG kế tiếp của cùng lớp. Lớp khoá/ô sai -> từ chối TRƯỚC khi tạo clip. Chỉ ở SMIX (cửa sổ SMIX chỉ có ở SMIX); không ghi kho, không phát, không đụng nhạc (R11).
  mlToCell: (deckId, L, C, ids) => {
    if (settings.uiMode !== 'SMIX') return { reason: 'NOMODE' };
    const chk = kmix.cellCheck(deckId, L, C); if (chk.reason) return { reason: chk.reason };
    const m = mediaLib.clipSrcs(ids), extra = { missing: m.missing, unsupported: m.unsupported, unknown: m.unknown }, srcs = m.srcs.slice(0, chk.room), over = m.srcs.length - srcs.length;
    if (!srcs.length) return { reason: null, placed: [], created: 0, reused: 0, full: over, skipped: 0, ...extra };
    const e = clips.ensureSrcs(srcs), created = e.items.filter(x => x.created).length; if (created) clipsPush();
    const f = kmix.cellsFill(deckId, L, C, e.items.map(x => x.clipId)); if (f.reason === null && f.placed.length) kmixPush();
    return { reason: f.reason, placed: f.placed, created, reused: e.items.length - created, full: over + e.full + f.full, skipped: e.skipped + f.skipped, ...extra };
  },
  // U10.2c-3b — chuột phải mục thư viện → «Cài đặt nguồn…»: tìm clip trong lưới đang dùng đúng nguồn của mục rồi nhờ cửa sổ chính mở hộp U8 của clip đó (không tạo clip, không ghi kho). Cửa sổ chính chỉ nhận id clip.
  mlClipSrc: id => {
    if (settings.uiMode === 'KARAOKE') return { reason: 'NOMODE' };
    const m = mediaLib.clipSrcs([id]);
    if (m.unknown) return { reason: 'UNKNOWN' };
    if (m.missing) return { reason: 'MISSING' };
    if (!m.srcs.length) return { reason: 'UNSUPPORTED' };
    const f = clips.findBySrc(m.srcs[0]); if (!f) return { reason: 'NOCLIP' };
    if (!win || win.isDestroyed()) return { reason: 'NOWIN' };
    if (win.isMinimized()) win.restore();
    win.show(); win.focus(); win.webContents.send('open-clipsrc', f.clip.id);
    return { reason: null, clipId: f.clip.id };
  },
  mlRelink: async () => {   // tìm lại file mất theo tên trong một thư mục do người dùng chọn
    if (settings.uiMode === 'KARAOKE') return { reason: 'NOMODE' };
    const r = await dialog.showOpenDialog(win, { title: 'Chọn thư mục để tìm lại các file đã mất', properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return { reason: 'CANCEL' };
    return mlDo(() => mediaLib.relink(r.filePaths[0]), x => x.relinked > 0);
  },
  // U10.6c-1 — bảng Browser (Generators · Colors) thả/đưa MỘT nguồn vào ô SMIX (L:C). Giao diện chỉ gửi mô tả ngắn {kind:'fx',id} | {kind:'color',hex} | {kind:'cam',deviceId,label}; main tự kiểm (id nền động có thật, mã màu #rrggbb, deviceId đúng dạng)
  // rồi đổi thành nguồn clip, dùng lại clip đã có trong lưới hoặc tạo ở ô trống đầu tiên, gán vào ô. Chỉ ở SMIX; lớp khoá/ô sai bị từ chối TRƯỚC khi tạo clip; không ghi kho thư viện, không phát, không đụng nhạc/Output.
  brwToCell: (deckId, L, C, specs) => {
    if (settings.uiMode !== 'SMIX') return { reason: 'NOMODE' };
    const chk = kmix.cellCheck(deckId, L, C); if (chk.reason) return { reason: chk.reason };
    const srcs = []; let unknown = 0;
    for (const s of (Array.isArray(specs) ? specs : []).slice(0, 12)) {
      if (s && s.kind === 'fx' && typeof s.id === 'string') { const d = FXGEN.get(s.id); if (d && FXGEN.canClip(d.id)) srcs.push({ type: 'fx', fxId: d.id, name: d.name }); else unknown++; }
      else if (s && s.kind === 'color' && typeof s.hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(s.hex.trim())) srcs.push({ type: 'color', hex: s.hex.trim().toLowerCase() });
      else if (s && s.kind === 'cam' && typeof s.deviceId === 'string' && /^[A-Za-z0-9_\-:.{}@]{1,200}$/.test(s.deviceId)) { const lb = typeof s.label === 'string' ? s.label.trim().slice(0, 60) : ''; srcs.push({ type: 'cam', deviceId: s.deviceId, label: lb, name: lb || 'Camera' }); }   // U10.6c-2: camera (deviceId do cửa sổ liệt kê bằng enumerateDevices)
      else unknown++;
    }
    const use = srcs.slice(0, chk.room), over = srcs.length - use.length;
    if (!use.length) return { reason: null, placed: [], created: 0, reused: 0, full: over, skipped: 0, unknown };
    const e = clips.ensureSrcs(use), created = e.items.filter(x => x.created).length; if (created) clipsPush();
    const f = kmix.cellsFill(deckId, L, C, e.items.map(x => x.clipId)); if (f.reason === null && f.placed.length) kmixPush();
    return { reason: f.reason, placed: f.placed, created, reused: e.items.length - created, full: over + e.full + f.full, skipped: e.skipped + f.skipped, unknown };
  },
  tabAdd: (name, color) => clipsChanged(clips.tabAdd(name, color), 'tab'),
  tabRename: (tabId, name) => clipsChanged(clips.tabRename(tabId, name), 'tab'),
  tabUpdate: (tabId, patch) => clipsChanged(clips.tabUpdate(tabId, patch), 'tab'),
  tabRemove: tabId => clipsChanged(clips.tabRemove(tabId), 'ok'),   // giao diện bắt bấm 2 lần (như bộ bài) trước khi gọi
  tabMove: (tabId, to) => { const r = clips.tabMove(tabId, to); if (r) clipsPush(); return r; },
  // chữ chào mừng (gõ trên máy tính, hiện trên màn hình lớn)
  bannerInit: () => ({ list: banners.list(), cur: banners.current(), colors: BANNER_COLORS }),
  bannerSave: list => banners.saveList(list),
  bannerShow: b => banners.show(b),
  bannerHide: () => banners.hide(),
  getSettings: () => ({
    backend: settings.backend, maxHeight: settings.maxHeight, seedAutoplay: settings.seedAutoplay,
    gridCols: settings.gridCols, fullscreenSec: settings.fullscreenSec, qrHidden: settings.qrHidden,
    tickerMode: settings.tickerMode, tvOutput: settings.tvOutput, tvFullscreen: settings.tvFullscreen, tvActive: !!(tv && tv.active()), sinkLostMode: settings.sinkLostMode, loudNorm: settings.loudNorm, sinkState: speaker.state(),
    duckLevel: settings.duckLevel, fadeInSec: settings.fadeInSec, fadeOutSec: settings.fadeOutSec, sfxDuck: settings.sfxDuck,
    dlDir: dl ? dl.dir() : '', dlMode: settings.dlMode, theme: settings.theme, masterLock: settings.masterLock, audioSink: settings.audioSink, previewSink: settings.previewSink, previewMonitor: settings.previewMonitor
  }),
  // Loa ra (GĐ15.6): deviceId thiết bị âm thanh ('default' = Tự động). Chỉ ghi cài đặt + báo cửa sổ, KHÔNG đụng nhạc đang phát.
  getAudioSink: () => settings.audioSink,
  getSpeakerState: () => speaker.state(),
  speakerFallback: () => speaker.fallback(),   // T1.2: «Phát tạm ra loa máy», giữ nguyên loa đã chọn
  speakerResume: () => speaker.resume(),       // T1.3: sau khi cắm lại loa
  setAudioSink: id => {
    settings.audioSink = id; broadcast('audio-sink', settings.audioSink);
    if (speaker.state()) speaker.clear();   // T1: người dùng tự chọn loa khác
    if (settings.previewMonitor && sinks.previewBlock(settings.previewSink, settings.audioSink)) { settings.previewMonitor = false; broadcast('preview-monitor', previewState()); broadcast('preview-sink-blocked'); }   // loa ra đổi sang đúng tai nghe: tắt nghe trước, không để lọt ra sân khấu
    pushState(); return settings.audioSink;
  },
  // Tai nghe nghe trước (GĐ15.7): { on, sink }. Bật mà chưa chọn tai nghe hoặc trùng loa ra -> không bật, trả `block` để giao diện báo rõ.
  getPreviewMonitor: () => previewState(),
  setPreviewMonitor: o => {
    o = o && typeof o === 'object' ? o : {};
    if (o.sink !== undefined) settings.previewSink = o.sink;
    let on = o.on === undefined ? settings.previewMonitor : o.on === true, block = null;
    if (on) { block = sinks.previewBlock(settings.previewSink, settings.audioSink, typeof o.programId === 'string' ? o.programId : ''); if (block) on = false; }
    settings.previewMonitor = on;
    const st = previewState(); broadcast('preview-monitor', st); pushState();
    return { ...st, block };
  },
  setSetting: (k, v) => {
    const rule = SETTING_KEYS[k];
    if (!rule) throw new Error('Bad setting');
    if (rule === 'bool') settings[k] = !!v;
    else if (rule === 'int') settings[k] = Number(v) | 0;
    else if (rule.includes(v)) settings[k] = v;
    if (k === 'tvOutput') { if (settings.tvOutput === 'OFF') tv.disarm(); tv.sync(); }   // U2.6: tắt Output thì huỷ phủ màn điều khiển
    if (k === 'duckLevel') ctl.refreshGain();
    if (k === 'loudNorm') loudApply();   // T6.3
    if (k === 'theme') settingsSkinPush();
    if (k === 'sfxDuck' && !settings.sfxDuck) ctl.setSfxDuck(false); // tắt tuỳ chọn khi đang hạ: trả nhạc ngay
    pushState();
  },
  // U2.4: chọn màn hình Output. Chỉ cửa sổ chủ gọi được (IPC), không có đường từ điện thoại. Không đụng nhạc/hàng đợi (R11).
  tvInfo: () => tv.info(),
  // UX.7: dữ kiện cho «Kiểm trước giờ G». CHỈ ĐỌC (không ghi, không đụng nhạc/LED); phần mạng/pin/âm lượng do cửa sổ chính tự thêm. Logic phán xanh/vàng/đỏ ở renderer/preflight.js.
  preflightFacts: () => preflightFacts(),
  tvDisplays: () => { tv.sync(); ledOutputPush(); return tv.info(); },   // nút làm mới: dò lại màn hình + báo Scale/cảnh báo cắt theo màn mới
  tvPick: id => { const r = tv.setPick(id); ledOutputPush(); pushState(); return r; },
  sysmon: () => ({ ...(sysmon ? sysmon.get() : { cpu: null, ram: null, gpus: null, at: 0 }), lic: licState().label }),   // U3.1: số đo mới nhất (null = không đọc được)
  // U18.1: mục Cài đặt «Card đồ hoạ (GPU)». gpuList -> { ok, gpus:[{ n, name, mb, capped, memText, pct }], text, reason? } (reason: 'PLATFORM' không phải Windows · 'UNREADABLE' không đọc được). Chỉ ĐỌC, không đổi gì ở máy.
  gpuList: () => (gpuListCtl ? gpuListCtl.get() : Promise.resolve({ ok: false, gpus: [], text: '', reason: 'UNREADABLE' })),
  // U18.2: ưu tiên GPU của Windows. gpuPrefGet -> { pref:{render,decode}, startedWith, needsRestart, canRegistry, registry:'none'|'high'|'saving'|'other'|null, reason? } ·
  // gpuPrefSet({ render?, decode? }) -> { ok, pref, needsRestart, regOk, regReason?, registry, note } (lưu rồi ghi registry; KHÔNG tự khởi động lại) ·
  // gpuPrefRestart -> { ok } | { ok:false, reason:'DIRTY'|'REC'|'LIVE'|'NONE' } (chặn khi đang ghi hình/phát trực tiếp hoặc dự án chưa lưu). Chỉ cửa sổ chủ gọi được (IPC), không có đường từ điện thoại.
  gpuPrefGet: () => (gpuPrefCtl ? gpuPrefCtl.get() : Promise.resolve({ pref: gpuprefMod.normPref(null), startedWith: gpuprefMod.normPref(null), needsRestart: false, canRegistry: false, registry: null, reason: 'DEV' })),
  gpuPrefSet: async o => {
    if (!gpuPrefCtl) return { ok: false, reason: 'NONE' };
    const r = await gpuPrefCtl.set(o);
    return r && r.ok ? { ...r, note: gpuprefMod.describeRestart(r) } : r;
  },
  gpuPrefRestart: () => {
    if (!gpuPrefCtl) return { ok: false, reason: 'NONE' };
    if (recSink && recSink.state().active) return { ok: false, reason: 'REC' };
    if (liveSink && liveSink.state().active) return { ok: false, reason: 'LIVE' };
    try { const st = win && !win.isDestroyed() ? projectFlow().state() : null; if (!st || st.dirty !== false) return { ok: false, reason: 'DIRTY' }; } catch (e) { return { ok: false, reason: 'DIRTY' }; }   // chưa lưu (hoặc không rõ) thì KHÔNG khởi động lại: người dùng lưu xong bấm lại, không có đường «Cancel» làm app tự mở lại về sau
    relaunchOnQuit = true;
    setImmediate(() => { app.quit(); });
    return { ok: true };
  },
  // U3.2: thanh trạng thái dưới đáy. appVersion -> chuỗi · getStatusBar -> { KARAOKE, FULL, SMIX } · setStatusBar(mode, on) -> bản mới (đẩy 'statusbar-conf' cho mọi cửa sổ; bật/tắt bộ đo FPS cho khớp). Chỉ cửa sổ chủ gọi được.
  appVersion: () => app.getVersion(),
  // U3.3: mục «Thông tin». aboutInfo -> { rows:[{id,label,value}], text } (chỉ trường cố định, KHÔNG có khoá luồng/token/PIN) · aboutCopy -> chép `text` do main dựng vào clipboard (giao diện không gửi nội dung lên) · aboutOpenLogDir -> mở thư mục nhật ký. Chỉ cửa sổ chủ gọi được.
  aboutInfo: async () => { const r = await aboutGet(); return { rows: r.rows, text: r.text }; },
  // U19.3: trang hỗ trợ (cài đặt của máy, không nằm trong dự án). Giao diện không gửi địa chỉ lên khi mở — main tự đọc và chuẩn hoá lại.
  supportGet: () => ({ url: supportUrl.normalize(store.get('supportUrl')) }),
  supportSet: text => {
    const url = supportUrl.normalize(text), empty = String(text == null ? '' : text).trim() === '';
    if (!url && !empty) return { ok: false };
    store.set('supportUrl', url); broadcast('support-conf', { url });
    return { ok: true, url };
  },
  supportOpen: async () => {
    const url = supportUrl.normalize(store.get('supportUrl'));
    if (!url) return { ok: false };
    try { await shell.openExternal(url); } catch (e) { return { ok: false }; }
    return { ok: true };
  },
  // U20.3: kiểm tra cập nhật. Địa chỉ latest.json là cài đặt của máy; khoá công khai nằm trong app.
  updateGet: () => ({ version: app.getVersion(), url: updateCheck.address(store.get('updateUrl'), require('../package.json')) }),
  updateCheck: async text => {
    const url = supportUrl.normalize(text);
    if (url || String(text || '').trim() === '') store.set('updateUrl', url);
    const r = await updateCheck.check({ url, current: app.getVersion(), publicKey: require('./updatekey') });
    updateFound = r.state === 'NEW' ? r.file : null;   // chỉ giữ trong main; giao diện không gửi địa chỉ tải lên
    return { state: r.state, version: r.version };
  },
  updateApply: async () => {
    const target = process.env.PORTABLE_EXECUTABLE_FILE;
    const busy = () => !!((recSink && recSink.state().active) || (liveSink && liveSink.state().active));
    if (updating || !updateFound) return { ok: false, why: 'NONE' };
    if (!target || process.platform !== 'win32') return { ok: false, why: 'NOT_PORTABLE' };
    if (busy()) return { ok: false, why: 'BUSY' };
    updating = true;
    try {
      const ask = await dialog.showMessageBox({ type: 'question', buttons: ['Tải và cài', 'Để sau'], defaultId: 1, cancelId: 1, message: 'Tải bản mới? Tải xong app sẽ đóng rồi tự mở lại.' });
      if (ask.response !== 0) return { ok: false, why: 'CANCEL' };
      // để file tải cạnh exe đang chạy: cùng ổ đĩa và biết chắc có quyền ghi
      const file = target + '.new', script = require('path').join(app.getPath('temp'), 'sled-update.ps1');
      const r = await updateApply.download({ ...updateFound, dest: file, onProgress: p => broadcast('update-progress', p) });
      if (!r.ok) return r;
      if (busy()) { require('fs').rmSync(file, { force: true }); return { ok: false, why: 'BUSY' }; }
      require('fs').writeFileSync(script, '\ufeff' + updateApply.SCRIPT);
      require('child_process').spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, '-AppPid', String(process.pid), '-New', file, '-Target', target], { detached: true, stdio: 'ignore', windowsHide: true }).on('error', () => {}).unref();
      setTimeout(() => app.quit(), 500);
      return { ok: true };
    } catch (e) { return { ok: false, why: 'DISK' }; }
    finally { updating = false; }
  },
  // U20.5: Thư viện Mẫu. Giao diện chỉ gửi id; địa chỉ tải lấy từ danh sách đã kiểm chữ ký, giữ trong main.
  tplUrl: () => supportUrl.normalize(store.get('tplUrl')),
  tplStoreList: async text => {
    const url = supportUrl.normalize(text);
    if (url) store.set('tplUrl', url);
    const r = await tplStore.list({ url, publicKey: require('./updatekey') });
    tplItems = r.items;
    return { state: r.state, items: r.items.map(x => ({ id: x.id, ext: x.ext, name: x.name, category: x.category, seconds: x.seconds, width: x.width, height: x.height, thumb: !!x.thumb, have: tplStore.have(tplDir(), x) })) };
  },
  tplStoreThumb: async id => {
    const it = tplItems.find(x => x.id === id);
    return tplStore.thumb({ cacheDir: require('path').join(app.getPath('userData'), 'tplthumbs'), it });
  },
  tplStoreGet: async id => {
    const it = tplItems.find(x => x.id === id);
    if (!it) return { ok: false, why: 'BAD_DATA' };
    if (tplBusy.has(id)) return { ok: false, why: 'BUSY' };
    tplBusy.add(id);
    try {
      const r = await tplStore.get({ dir: tplDir(), it });
      if (r.ok) await mlDo(() => mediaLib.addPaths([r.file]), x => x.added > 0);
      return r.ok ? { ok: true } : r;
    } finally { tplBusy.delete(id); }
  },
  // U21.1: màn hình bản quyền (chưa khoá tính năng nào; việc khoá làm ở U21.3).
  licenseOpen: () => {
    if (licWin && !licWin.isDestroyed()) { licWin.focus(); return { ok: true }; }
    licWin = new BrowserWindow({ width: 500, height: 720, useContentSize: true, backgroundColor: '#070b0e', resizable: false, title: 'Bản quyền phần mềm', autoHideMenuBar: true, webPreferences: { preload: require('path').join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false } });
    licWin.on('closed', () => { licWin = null; });
    licWin.loadFile(require('path').join(__dirname, '..', 'renderer', 'license.html'));
    return { ok: true };
  },
  licenseInfo: () => ({ nopub: !require('./license-pub'), tier: licState().tier || '', reg: require('./trialreg').state(regFile(), require('./trial-endpoint')), code: machine(), contact: LIC_CONTACT, trial: require('./licensekey').trial(path.join(app.getPath('userData'), 'license.json')), transfer: require('./licensekey').read(path.join(app.getPath('userData'), 'license.json')).transfer || '', license: require('./licensekey').status(path.join(app.getPath('userData'), 'license.json'), machine(), require('./license-pub')) }),
  licenseRelease: () => require('./licensekey').release(path.join(app.getPath('userData'), 'license.json'), machine(), require('./license-pub')),
  licenseRegister: async info => {
    const T = require('./trialreg'), cfg = require('./trial-endpoint'), file = path.join(app.getPath('userData'), 'license.json');
    const r = T.enqueue(regFile(), cfg, info, machine()); if (!r.ok) return r;
    const trial = require('./licensekey').startTrial(file);
    const f = await regFlush(); if (f.pending) regSchedule();
    return { ok: true, trial, sent: !f.pending, pending: f.pending || 0 };
  },
  licenseTrial: () => require('./licensekey').startTrial(path.join(app.getPath('userData'), 'license.json')),
  licenseActivate: key => require('./licensekey').activate(path.join(app.getPath('userData'), 'license.json'), key, machine(), require('./license-pub')),
  licenseBadge: () => { const s = licState(); return s.locked ? { ...s, queue: ctl.queue.length, queueMax: require('./licensegate').LIMITS.queue, cheerLeft: ctl.cheerLeft(), freeTemplates: require('./licensegate').FREE_TEMPLATES } : s; },
  licenseCopy: () => { clipboard.writeText(machine()); return { ok: true }; },
  aboutCopy: async () => { const r = await aboutGet(); clipboard.writeText(r.text); return { ok: true, chars: r.text.length }; },
  aboutOpenLogDir: async () => { const p = resolver.logPath(); if (!p) return false; return (await shell.openPath(path.dirname(p))) === ''; },
  // UX.2c: đoạn của buổi tiệc + bảng gợi ý. getSections -> { on, sections:[{id,name,hints}] } · setSections(cfg) -> bản đã chuẩn hoá (đẩy 'sections-conf' cho mọi cửa sổ) · resetSections -> mẫu 7 đoạn (giữ công tắc `on`). Chỉ cửa sổ chủ gọi được.
  getSections: () => settings.sectionsConf,
  setSections: cfg => { settings.sectionsConf = cfg; const v = settings.sectionsConf; try { broadcast('sections-conf', v); } catch (e) { /* bỏ qua */ } return v; },
  resetSections: () => { settings.sectionsConf = SECTIONS.resetSections(settings.sectionsConf); const v = settings.sectionsConf; try { broadcast('sections-conf', v); } catch (e) { /* bỏ qua */ } return v; },
  // UX.9: mức dùng lệnh + nút ghim (chỉ trên máy này, không gửi đi đâu). getUiUsage -> state · setUiUsage(state) -> bản đã chuẩn hoá (đẩy 'ui-usage' cho cửa sổ khác) · clearUiUsage -> xoá đếm + «đã gợi ý» (GIỮ ghim) · setUiUsageOn(bool) -> bật/tắt gợi ý ghim. Chỉ cửa sổ chủ gọi được.
  getUiUsage: () => settings.uiUsage,
  setUiUsage: s => { settings.uiUsage = s; const v = settings.uiUsage; try { broadcast('ui-usage', v); } catch (e) { /* bỏ qua */ } return v; },
  clearUiUsage: () => { settings.uiUsage = USAGE.clearStats(settings.uiUsage); const v = settings.uiUsage; try { broadcast('ui-usage', v); } catch (e) { /* bỏ qua */ } return v; },
  setUiUsageOn: on => { settings.uiUsage = USAGE.setOn(settings.uiUsage, on === true); const v = settings.uiUsage; try { broadcast('ui-usage', v); } catch (e) { /* bỏ qua */ } return v; },
  // UX.10: bố cục giao diện theo chế độ (chỉ trên máy này). getUiLayout -> state · setUiLayout(state) -> bản đã chuẩn hoá (đẩy 'ui-layout' cho cửa sổ khác; KARAOKE không có slot riêng) · resetUiLayout(mode) -> về kích thước mặc định của MỘT chế độ (FULL|SMIX; đang khoá hoặc chế độ lạ -> không đổi). Chỉ cửa sổ chủ gọi được.
  // UX.11: thanh trên (nhãn chữ + cách mở menu). getUiTopbar -> { labels, openBy } · setUiTopbar(state) -> bản đã chuẩn hoá (đẩy 'ui-topbar' cho cửa sổ khác). Chỉ cửa sổ chủ gọi được; không có trên remote.
  // UX.12b: hướng dẫn lần đầu (chỉ FULL/SMIX, KARAOKE không bao giờ — R15). onboardingGet -> { action:'tour'|'ask'|'none', state } (action tính theo chế độ hiện tại) ·
  // onboardingBegin(kind:'tour'|'ask') ghi «đã hiện» NGAY để không hiện lại dù tắt app giữa chừng · onboardingFinish(how, step) ghi kết cục. Chỉ cửa sổ chủ gọi được; không có trên remote (R3).
  onboardingGet: () => ({ action: onboard.decide(settings.onboarding, settings.uiMode), state: settings.onboarding }),
  onboardingBegin: kind => { if (kind !== 'tour' && kind !== 'ask') return settings.onboarding; settings.onboarding = onboard.begin(settings.onboarding, kind); return settings.onboarding; },
  onboardingFinish: (how, step) => { settings.onboarding = onboard.finish(settings.onboarding, how, step); return settings.onboarding; },
  getUiTopbar: () => settings.uiTopbar,
  setUiTopbar: s => { settings.uiTopbar = s; const v = settings.uiTopbar; try { broadcast('ui-topbar', v); } catch (e) { /* bỏ qua */ } return v; },
  getUiLayout: () => settings.uiLayout,
  setUiLayout: s => { settings.uiLayout = s; const v = settings.uiLayout; try { broadcast('ui-layout', v); } catch (e) { /* bỏ qua */ } return v; },
  resetUiLayout: mode => { const r = LAYOUT.reset(settings.uiLayout, mode, { live: showGuard().state().live === true }); if (r.ok) settings.uiLayout = r.state; const v = settings.uiLayout; try { broadcast('ui-layout', v); } catch (e) { /* bỏ qua */ } return v; },   // đang khoá (hoặc KARAOKE/chế độ lạ) -> không đổi
  // UX.10c: Cài đặt → Giao diện (bố cục mẫu). Tất cả theo chế độ HIỆN TẠI (settings.uiMode), logic ở renderer/layout.js; KARAOKE / đang khoá / ĐANG DIỄN -> ok:false, không đổi gì.
  //   uiLayoutInfo -> { mode, live, state } · applyUiLayoutPreset(id) -> { ok, reason?, mode, live, state, preset? } (Cưới / Sân khấu ở FULL: bảo cửa sổ chính mở Bàn LED qua 'led-drawer') · setUiLayoutLock(on) -> { ok, mode, live, state }. Đẩy 'ui-layout' cho mọi cửa sổ.
  uiLayoutInfo: () => ({ mode: settings.uiMode, live: showGuard().state().live === true, state: settings.uiLayout }),
  applyUiLayoutPreset: id => {
    const mode = settings.uiMode, live = showGuard().state().live === true;
    const r = LAYOUT.applyPreset(settings.uiLayout, mode, id, { live });
    if (r.ok) { settings.uiLayout = r.state; try { broadcast('ui-layout', settings.uiLayout); } catch (e) { /* bỏ qua */ } if (r.preset && r.preset.led === true && mode === 'FULL') { settings.ledDrawerOpen = true; try { broadcast('led-drawer', true); } catch (e) { /* bỏ qua */ } } }
    return { ok: r.ok, reason: r.reason, mode, live, state: settings.uiLayout, preset: r.ok ? { id: r.preset.id, label: r.preset.label } : undefined };
  },
  setUiLayoutLock: on => {
    const mode = settings.uiMode, live = showGuard().state().live === true;
    if (mode === 'KARAOKE' || !LAYOUT.MODES.includes(mode)) return { ok: false, reason: 'mode', mode, live, state: settings.uiLayout };
    settings.uiLayout = LAYOUT.setLock(settings.uiLayout, mode, on === true); try { broadcast('ui-layout', settings.uiLayout); } catch (e) { /* bỏ qua */ }
    return { ok: true, mode, live, state: settings.uiLayout };
  },
  // U17.2 Phím tắt tuỳ chỉnh: hotkeysGet() -> { list, conflicts, active, max, actions } · hotkeysAdd({action,arg?,accel}) -> { ok, view } | { ok:false, why, with?, text?, view } · hotkeysRemove(id) -> { ok, view } | { ok:false, why:'NOTFOUND', view } · hotkeysClear() -> { ok, view }.
  // Lưu ở settings.hotkeys (máy này, không vào Dự án, không bị Về mặc định). Mọi thay đổi báo các cửa sổ qua kênh 'hotkeys-conf'. Chỉ cửa sổ máy tính gọi (R3: không có đường từ điện thoại — server.js không có kênh này).
  hotkeysGet: () => hotkeysView(),
  // U17.3b: hotkeysGlobalSet(bool) -> { ok:true, view } — bật/tắt phím toàn cục (mặc định tắt). view.global = { enabled, focused, active, registered:[phím], failed:[{accel,ids,why:'TAKEN'|'INVALID'}], skipped:[{id,accel,why:'NOT_GLOBAL'}] }.
  hotkeysGlobalSet: on => { settings.hotkeysGlobal = on === true; return hotkeysAfter({ ok: true }); },
  hotkeysAdd: spec => { const r = HOTKEYS.add(settings.hotkeys, spec); if (r.ok) settings.hotkeys = r.list; return hotkeysAfter(r); },
  hotkeysRemove: id => { const r = HOTKEYS.remove(settings.hotkeys, id); if (r.ok) settings.hotkeys = r.list; return hotkeysAfter(r); },
  hotkeysClear: () => { settings.hotkeys = HOTKEYS.clear(); return hotkeysAfter({ ok: true }); },
  getStatusBar: () => settings.statusBar,
  setStatusBar: (mode, on) => { settings.statusBar = statusBarConf.setMode(settings.statusBar, mode, on); const v = settings.statusBar; try { broadcast('statusbar-conf', v); } catch (e) { /* bỏ qua */ } kmixFpsWatchPush(); return v; },
  tvFullscreen: on => tvFullscreenSet(on === true),   // U2.6: công tắc «Toàn màn hình» (bật = hộp OK/Cancel). Chỉ cửa sổ chủ gọi được.
  // UX.6: chế độ ĐANG DIỄN / CHUẨN BỊ. showModeGet -> { live, output, blocking } · showModeSet(true|false) -> trạng thái mới. Chỉ `true` đúng nghĩa mới bật; KARAOKE không bật được (R15). Chống ngủ màn hình chỉ khi ĐANG DIỄN và Output đang mở. Chỉ cửa sổ chủ gọi được (R3), không có đường từ điện thoại.
  showModeGet: () => showGuard().state(),
  showModeSet: on => { if (on === true && settings.uiMode === 'KARAOKE') return showGuard().state(); showGuard().setOutput(!!(tv && tv.active())); showGuard().setLive(on === true); return showModePush(); },
  tvOpen: () => { const r = tv.open(); ledOutputPush(); if (r.noScreen) noScreenDialog(); return { ok: r.ok, noScreen: r.noScreen, info: r.info }; },   // bấm Mở TV/LED / Bật Output: không có màn ngoài thì hiện hộp hướng dẫn (không chờ, không chặn)
  setMaxHeight: h => { ctl.setMaxHeight(Number(h) || 720); pushState(); },
  resetPairing: () => { settings.token = newToken(); pushState(); },
  // U16.3a: mục Cài đặt «Điều khiển điện thoại». remoteGet -> trạng thái đầy đủ (kèm PIN, chỉ cho cửa sổ của app) · remoteSet({enabled?,host?,port?}) -> như remoteGet + { ok, error } · remoteRescan · remoteNewPin(role 'operator'|'admin') · remoteDisconnectAll (ngắt kết nối + đổi mã QR + thu hồi phiên Admin).
  // U19.2b: Chat — chỉ cửa sổ chủ gọi qua 'ctl'. chatList -> { msgs, seq, unread } · chatSend(text) -> { ok, msg } | { ok:false, why } · chatRead (đánh dấu đã đọc) · chatClear.
  chatList: () => ({ msgs: chatCore.since(0), seq: chatCore.lastSeq(), unread: chatCore.hostUnread() }),
  chatSend: text => { const r = chatCore.post('host', text, 'host'); if (r.ok) broadcast('chat-msg', chatView(r.msg)); return r; },
  chatRead: () => { chatCore.markHostRead(); broadcast('chat-msg', chatView(null)); return { ok: true }; },
  chatClear: () => { chatReset(); return { ok: true }; },
  remoteGet: async () => remoteSnapshot(),
  remoteSet: async patch => {
    const cur = settings.remote, p = patch && typeof patch === 'object' ? patch : {};
    const next = { enabled: typeof p.enabled === 'boolean' ? p.enabled : cur.enabled, host: 'host' in p ? (remotecfg.isIPv4(p.host) ? p.host : '') : cur.host, port: 'port' in p ? remotecfg.normPort(p.port) : cur.port };
    settings.remote = next;
    await remoteApply(); pushState();
    const r = await remoteSnapshot(); r.ok = !remoteErr; return r;
  },
  remoteRescan: async () => { await remoteApply(); pushState(); const r = await remoteSnapshot(); r.ok = !remoteErr; return r; },
  remoteNewPin: async role => {
    if (role !== 'operator' && role !== 'admin') return { ok: false, reason: 'BAD_ROLE' };
    const cur = settings.pins; let pin = remoteauthMod.newPin();
    while (pin === (role === 'admin' ? cur.operator : cur.admin)) pin = remoteauthMod.newPin();   // hai PIN luôn khác nhau
    settings.pins = { ...cur, [role]: pin };
    server.revokeSessions();   // đổi PIN thì mọi phiên Admin cũ mất hiệu lực; cookie token giữ nguyên (đổi mã ghép nối là việc của «Ngắt tất cả»)
    const r = await remoteSnapshot(); r.ok = true; return r;
  },
  remoteDisconnectAll: async () => { settings.token = newToken(); server.disconnectAll(); chatReset(); pushState(); const r = await remoteSnapshot(); r.ok = true; return r; },
  initial: () => ({ cats: Cats.load(store), favs: Favs.load(store), search: searchPayload(ctl.search) }),
  // tìm kiếm trên máy tính
  tvSearch: q => { q = clean(q, 200); if (q) tvSearch(q); },
  tvLoadMore: () => { tvLoadMore(); },
  tvSearchChannel: (name, videoId) => { name = clean(name, 100); if (name) tvSearchChannel(name, parseVideoId(String(videoId || '')) || ''); },
  // mở trang kênh của bài hát bằng trình duyệt (nhớ link theo bài để lần sau mở ngay; không lấy được thì mở trang tìm kênh)
  openChannel: async h => {
    const id = parseVideoId(h && h.videoId || '');
    if (!id) return { ok: false };
    let url = await channelUrlOf(id);
    const real = !!url;
    if (!url) url = chanSearch.channelSearchUrl(h && h.channel);
    try { await shell.openExternal(url); } catch (e) { return { ok: false }; }
    return { ok: true, fallback: !real };
  },
  doSearch: async raw => {
    const q = clean(raw, 200);
    if (!q) return null;
    if (q.includes('youtu') && parseVideoId(q)) {
      const id = parseVideoId(q);
      const m = await resolver.meta(id);
      ctl.addFromTv(id, m && m.title ? m.title : 'YouTube · ' + id, m ? m.channel : '', m ? m.durationSec : 0, false);
      return { link: true };
    }
    tvSearch(q);
    return { link: false };
  },
  addHit: (h, priority) => ctl.addFromTv(String(h.videoId), String(h.title || ''), String(h.channel || ''), Number(h.durationSec) | 0, !!priority),
  // thể loại
  catAdd: name => {
    const n = clean(name, 40);
    const list = Cats.load(store);
    if (!n || list.some(c => c.name.toLowerCase() === n.toLowerCase())) return -1;
    list.push({ name: n, q: n, custom: true });
    Cats.save(store, list); ctl.catsChanged();
    return list.length - 1;
  },
  catDelete: (idx, oldName) => {
    const list = Cats.load(store);
    if (!list[idx] || (oldName != null && list[idx].name !== oldName)) return false;
    list.splice(idx, 1); Cats.save(store, list); ctl.catsChanged();
    return true;
  },
  // UX.11d: đổi tên thể loại (xem Cats.rename). Trả { ok, changed, reason } — giao diện báo theo reason.
  catRename: (idx, oldName, newName) => {
    const r = Cats.rename(Cats.load(store), idx, oldName == null ? null : String(oldName), clean(newName, 40));
    if (r.ok && r.changed) { Cats.save(store, r.list); ctl.catsChanged(); }
    return { ok: r.ok, changed: r.changed, reason: r.reason || null };
  },
  // GĐ12.6: nối thể loại gợi ý còn thiếu vào cuối danh sách (không ghi đè danh mục của người dùng). Trả về số mục đã thêm.
  catsSuggest: () => {
    const { list, added } = Cats.withSuggested(Cats.load(store));
    if (added) { Cats.save(store, list); ctl.catsChanged(); }
    return added;
  },
  catsReset: () => {
    const list = Cats.load(store);
    const have = list.map(c => c.name);
    const miss = Cats.defaults().filter(c => !have.includes(c.name));
    miss.reverse().forEach(c => list.unshift(c));
    Cats.save(store, list); ctl.catsChanged();
    return miss.length;   // UX.11d: số mục đã đưa lại (lối cũ trong ⚙ Cài đặt bỏ qua giá trị này)
  },
  // yêu thích (lưu chung, đồng bộ với điện thoại)
  favAdd: h => {
    const id = parseVideoId(h && h.videoId || '');
    if (!id) return false;
    const list = Favs.load(store);
    if (list.some(x => x.videoId === id)) return false;
    list.unshift({ videoId: id, title: clean(h.title, 200), channel: clean(h.channel, 100), durationSec: Math.max(0, Number(h.durationSec) | 0) });
    saveFavs(list);
    return true;
  },
  favMove: (id, delta) => {
    const list = Favs.load(store), i = list.findIndex(x => x.videoId === id);
    if (i < 0) return false;
    const j = i + (Number(delta) < 0 ? -1 : 1);
    if (j < 0 || j >= list.length) return false;
    [list[i], list[j]] = [list[j], list[i]];
    saveFavs(list);
    return true;
  },
  playHitNow: h => ctl.playYoutubeNow(String(h.videoId), String(h.title || ''), String(h.channel || ''), Number(h.durationSec) | 0),
  favRemove: id => { const list = Favs.load(store).filter(x => x.videoId !== id); saveFavs(list); return true; }
};

function createTvWindow(display) {
  const b = display.bounds;
  const w = new BrowserWindow({
    x: b.x, y: b.y, width: b.width, height: b.height, frame: false, show: false, skipTaskbar: true,
    focusable: true, resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false,
    hasShadow: false, backgroundColor: '#000000', title: 'SLED Control Center - TV',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false, backgroundThrottling: false }
  });
  w.setMenu(null);
  w.setAlwaysOnTop(true, 'screen-saver'); // phủ cả thanh taskbar của màn hình ngoài
  w.loadURL('http://127.0.0.1:' + server.port + '/ui/tv.html');
  w.once('ready-to-show', () => { w.setBounds(b); w.showInactive(); }); // showInactive: không cướp phím của laptop
  // U2.6: Esc trên cửa sổ Output = tắt Output (cả khi ở màn ngoài, miễn cửa sổ đang giữ tiêu điểm). Mọi phím khác vẫn bị chặn như cũ.
  w.webContents.on('before-input-event', (e, input) => {
    e.preventDefault();
    if (input && input.type === 'keyDown' && input.key === 'Escape' && !input.isAutoRepeat) setImmediate(tvEscape);
  });
  return w;
}

// ---- GĐ16.9b: xuất PNG (logic thuần ở main/tplexport.js; ở đây chỉ là phần Electron)
const tplexport = require('./tplexport');
const tplRenderData = new tplexport.RenderData(60000);
let _tplExporter = null;
/** Vẽ một cảnh trong cửa sổ ẩn 1920×1080 rồi chụp. Màn hình có tỉ lệ hiển thị > 100% thì ảnh chụp to hơn nên thu về đúng 1920×1080. */
async function renderTplPng(t, idx) {
  const token = tplRenderData.put(t);
  const w = new BrowserWindow({
    show: false, width: tplexport.OUT_W, height: tplexport.OUT_H, useContentSize: true, frame: false, resizable: false, skipTaskbar: true, backgroundColor: '#000000',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false, backgroundThrottling: false }
  });
  try {
    w.setContentSize(tplexport.OUT_W, tplexport.OUT_H);
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    await w.loadURL('http://127.0.0.1:' + server.port + '/ui/tpl-render.html?k=' + token + '&scene=' + idx);
    let timer; const limit = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('Vẽ mẫu quá 15 giây')), 15000); });
    try { await Promise.race([w.webContents.executeJavaScript('window.__tplPromise'), limit]); } finally { clearTimeout(timer); }
    let img = await w.webContents.capturePage();
    const sz = img.getSize();
    if (sz.width !== tplexport.OUT_W || sz.height !== tplexport.OUT_H) img = img.resize({ width: tplexport.OUT_W, height: tplexport.OUT_H, quality: 'best' });
    return img.toPNG();
  } finally { tplRenderData.drop(token); if (!w.isDestroyed()) w.destroy(); }
}
function tplExporter() {
  if (!_tplExporter) _tplExporter = tplexport.createExporter({
    resolve: draft => templates.resolveDraft(draft),
    ask: async name => {
      const parent = tplWin && !tplWin.isDestroyed() ? tplWin : win;
      const r = await dialog.showSaveDialog(parent, { title: 'Xuất ảnh PNG', defaultPath: path.join(app.getPath('pictures'), name), filters: [{ name: 'Ảnh PNG', extensions: ['png'] }] });
      return r.canceled || !r.filePath ? null : r.filePath;
    },
    render: renderTplPng,
    write: (p, buf) => fs.promises.writeFile(p, buf)
  });
  return _tplExporter;
}

// ---- GĐ20.6: Về mặc định (luồng ở main/settingsreset.js; ở đây chỉ nối hộp xác nhận, ghi file sao lưu và việc báo lại mọi cửa sổ)
let _settingsReset = null;
function settingsResetter() {
  if (!_settingsReset) _settingsReset = settingsreset.createReset({
    store,
    backupFile: path.join(path.dirname(store.file), settingsreset.FILE),   // cạnh settings.json; chỉ chứa các khoá sắp bị bỏ
    writeFile: (p, text) => projectio.writeAtomic(fs.promises, p, text),
    confirm: async info => {
      const fw = BrowserWindow.getFocusedWindow(), parent = fw && !fw.isDestroyed() ? fw : (win && !win.isDestroyed() ? win : undefined), t = settingsreset.describe(info);   // UX.5b: nút nằm ở cửa sổ Cài đặt nên hộp gắn vào cửa sổ đang chọn
      const c = await dialog.showMessageBox(parent, { type: 'warning', buttons: ['Về mặc định', 'Huỷ'], defaultId: 1, cancelId: 1, noLink: true, title: 'Về mặc định', message: t.message, detail: t.detail });
      return c.response === 0;
    },
    onApplied: () => {   // khoá đã bỏ: báo lại nơi đang giữ bản sao giá trị cũ. Không đụng nhạc/hàng đợi/âm lượng hiện tại (R11).
      try { ctl.refreshGain(); ctl.setSfxDuck(false); } catch (e) { /* bỏ qua */ }
      try { broadcast('audio-sink', settings.audioSink); broadcast('preview-monitor', previewState()); } catch (e) { /* bỏ qua */ }
      try { ledOutputPush(); } catch (e) { /* bỏ qua */ }
      pushState();
      broadcast('settings-reset', {});   // cửa sổ chủ đọc lại ⚙ Bàn LED (chuyển cảnh, T-Bar, Stinger, gói file...)
    }
  });
  return _settingsReset;
}

// ---- GĐ20.2: Lưu / Mở dự án (luồng ở main/projectio.js; ở đây chỉ nối hộp thoại, file và việc đẩy lại giao diện)
let _projectIO = null;
function projectIO() {
  if (!_projectIO) _projectIO = projectio.createProjectIO({
    store,
    askSave: async name => {
      const parent = win && !win.isDestroyed() ? win : undefined;
      const r = await dialog.showSaveDialog(parent, { title: 'Lưu dự án', defaultPath: path.join(app.getPath('documents'), name + projectio.EXT), filters: [{ name: 'Dự án SLED Control Center (*' + projectio.EXT + ')', extensions: ['json'] }] });
      if (r.canceled || !r.filePath) return null;
      const final = projectio.withExt(r.filePath);   // đổi "a.json" thành "a.ytp.json": Windows chỉ hỏi ghi đè tên cũ, nên tự hỏi lại với tên mới nếu đã có file
      if (final !== r.filePath && fs.existsSync(final)) {
        const c = await dialog.showMessageBox(parent, { type: 'question', buttons: ['Ghi đè', 'Huỷ'], defaultId: 1, cancelId: 1, noLink: true, title: 'Lưu dự án', message: 'File ' + path.basename(final) + ' đã có. Ghi đè?' });
        if (c.response !== 0) return null;
      }
      return r.filePath;
    },
    askOpen: async () => {
      const parent = win && !win.isDestroyed() ? win : undefined;
      const r = await dialog.showOpenDialog(parent, { title: 'Mở dự án', defaultPath: app.getPath('documents'), properties: ['openFile'], filters: [{ name: 'Dự án SLED Control Center (*' + projectio.EXT + ')', extensions: ['json'] }] });
      return r.canceled || !r.filePaths || !r.filePaths[0] ? null : r.filePaths[0];
    },
    confirmOpen: async info => {
      const parent = win && !win.isDestroyed() ? win : undefined, t = projectio.describeOpen(info);
      const c = await dialog.showMessageBox(parent, { type: 'warning', buttons: ['Mở dự án', 'Huỷ'], defaultId: 1, cancelId: 1, noLink: true, title: 'Mở dự án', message: t.message, detail: t.detail });
      return c.response === 0;
    },
    readFile: p => fs.promises.readFile(p),
    statSize: async p => (await fs.promises.stat(p)).size,
    writeFile: (p, text) => projectio.writeAtomic(fs.promises, p, text),
    backupFile: path.join(path.dirname(store.file), projectundo.FILE),   // 20.4: cạnh settings.json; chỉ chứa 6 khoá dữ liệu của dự án (không phải cả cài đặt)
    removeFile: p => fs.promises.unlink(p),
    fxmineList: () => fxMine().list().filter(i => !i.missing).map(i => ({ file: i.path, name: i.name, blend: i.blend })),   // U11.11c: «Của tôi» đi cùng gói file
    fontList: () => { const s = userFonts(); return s.list().map(f => ({ id: f.id, name: f.name, file: s.pathOf(f) })); },   // U12.2d: font nạp từ máy đi cùng gói file (chỉ font mẫu đang dùng)
    imageList: () => { const s = userImages(); return s.list().map(f => ({ id: f.id, name: f.name, file: s.pathOf(f) })); },   // U12.2b.d: ảnh của mẫu đi cùng gói file (chỉ ảnh mẫu đang dùng)
    imageImport: items => userImages().importItems(items),   // U12.2b.d: chỉ THÊM vào kho ảnh
    fontImport: items => userFonts().importItems(items),   // U12.2d: chỉ THÊM vào kho font
    fxmineImport: items => fxMine().importItems(items),   // U11.11c: chỉ THÊM vào kho, không xoá mục đang có
    countMissing: () => projectio.countMissing(clips.list(), decks.list()),   // 20.7: sau khi mở, báo "N ô đang thiếu file" (ô vẫn được giữ lại, hiện \"Bị mất\")
    confirmUndo: async info => {
      const parent = win && !win.isDestroyed() ? win : undefined, t = projectio.describeUndo(info);
      const c = await dialog.showMessageBox(parent, { type: 'warning', buttons: ['Hoàn tác', 'Huỷ'], defaultId: 1, cancelId: 1, noLink: true, title: 'Hoàn tác mở dự án', message: t.message, detail: t.detail });
      return c.response === 0;
    },
    onProgress: info => broadcast('project-progress', info),   // 20.3: thanh tiến độ gói media ở cửa sổ chủ
    onApplied: res => {   // dữ liệu mới đã vào store: đẩy lại lưới clip (kéo theo bộ bài + SMIX), bộ bài đang chạy, khung LED, thông tin lễ; cửa sổ chủ tự đọc lại phần còn lại
      clipsPush(); livePush(); ledOutputPush(); pushState();
      broadcast('project-applied', { name: res.name });
    }
  });
  return _projectIO;
}

// ---- U2.2: trạng thái "chưa lưu" + luồng Mới/Lưu/Mở có hỏi (logic ở main/projectflow.js, main/projectdirty.js; ở đây chỉ nối hộp thoại Yes/No/Cancel)
let _projectFlow = null, _projectTracker = null;
function projectTracker() {
  if (!_projectTracker) _projectTracker = projectdirty.createTracker({ collect: () => projectMod.collect(store), prime: () => { clips.list(); kmix.get(); } });   // prime: store trống thì Clips/Kmix chỉ sinh id ở lần đọc đầu
  return _projectTracker;
}
function projectFlow() {
  if (!_projectFlow) _projectFlow = projectflow.createFlow({
    tracker: projectTracker(),
    io: projectIO(),
    pack: () => settings.projectPack === true,
    // K19: bản Free không ghi/mở file dự án (kiểm cả đường «Lưu (Yes)» trong hộp hỏi). Dữ liệu trong app giữ nguyên.
    locked: () => licState().locked === true,
    askLocked: async ({ name, kind }) => {
      const parent = win && !win.isDestroyed() ? win : undefined;
      const c = await dialog.showMessageBox(parent, { type: 'warning', buttons: [kind === 'quit' ? 'Thoát' : 'Tiếp tục', 'Ở lại'], defaultId: 1, cancelId: 1, noLink: true, title: 'Bản Free không lưu được dự án', message: 'Dự án «' + name + '» có thay đổi chưa lưu ra file.', detail: 'Bản Free không lưu được file dự án. Thoát bây giờ thì file dự án không có các thay đổi này; dữ liệu trong app vẫn còn khi mở lại.\n\nMuốn lưu ra file: chọn Ở lại rồi nhập Key Pro.' });
      return c.response === 0;
    },
    askUnsaved: async ({ name, kind }) => {
      const parent = win && !win.isDestroyed() ? win : undefined;
      const what = kind === 'quit' ? 'thoát' : kind === 'open' ? 'mở dự án khác' : 'tạo dự án mới';
      const c = await dialog.showMessageBox(parent, { type: 'question', buttons: ['Lưu (Yes)', 'Không lưu (No)', 'Huỷ (Cancel)'], defaultId: 0, cancelId: 2, noLink: true, title: 'Dự án chưa lưu', message: 'Dự án «' + name + '» có thay đổi chưa lưu.', detail: 'Lưu trước khi ' + what + '?\n\nYes: lưu rồi tiếp tục.  No: bỏ thay đổi và tiếp tục.  Cancel: ở lại.' });
      return c.response === 0 ? 'yes' : c.response === 1 ? 'no' : 'cancel';
    },
    onState: st => broadcast('project-state', st)
  });
  return _projectFlow;
}

// ---- U2.3: hỏi lưu khi thoát app (logic thuần ở main/quitguard.js; ở đây chỉ nối sự kiện đóng cửa sổ chính / before-quit / session-end)
let _quitGuard = null, quitHeld = false;   // quitHeld: lần before-quit vừa rồi đã bị chặn để hỏi -> các bước dọn dẹp bên dưới phải bỏ qua (app còn sống)
function quitGuard() {
  if (!_quitGuard) _quitGuard = require('./quitguard').createQuitGuard({
    state: () => (win && !win.isDestroyed() ? projectFlow().state() : { dirty: false }),   // không còn cửa sổ chính (hoặc bản chạy thứ hai tự thoát) thì không có gì để hỏi
    confirm: () => projectFlow().confirmLeave('quit'),
    quit: () => app.quit()
  });
  return _quitGuard;
}

// ---- GĐ16.9c: đưa mẫu lên Bàn LED (logic thuần ở main/tplstage.js)
const { createStager } = require('./tplstage');
let _tplStager = null;
function tplStager() {
  if (!_tplStager) _tplStager = createStager({ guard: draft => (tplAllowed(draft && draft.id) ? null : tplRefusal()), resolve: draft => templates.resolveDraft(tplDraft(draft)), mixer: { doPreview: c => mixer.doPreview(c), take: (c, t) => mixer.take(c, t) }, getMode: () => settings.uiMode, getScreen: () => screenMode, getFtb: () => mixer.ftbOn, setStandby: standbyTplSet });
  return _tplStager;
}

let _khoSvc = null;
function standbyKhoSvc() {
  if (!_khoSvc) { const K = require('./standbykho'); _khoSvc = K.createService({ kho: K.create(store, { normClip, newId: () => 'sk_' + require('crypto').randomBytes(4).toString('hex') }), resolveClip: draft => tplStager().clipOf(draft), setStandby: standbyTplSet, getScreen: () => screenMode, refuse: tpl => (tplAllowed(tpl && tpl.id) ? null : tplRefusal()) }); }
  return _khoSvc;
}

/** GĐ16.7: cửa sổ soạn mẫu Template. Chỉ một cửa sổ: mở lần nữa thì đưa cửa sổ cũ lên trước. */
function openTplEditor() {
  if (tplWin && !tplWin.isDestroyed()) { if (tplWin.isMinimized()) tplWin.restore(); tplWin.focus(); return true; }
  tplWin = new BrowserWindow({
    width: 1280, height: 780, minWidth: 980, minHeight: 600, backgroundColor: '#08080c',
    title: 'Template cưới', icon: path.join(__dirname, '..', 'build', 'icon.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false }
  });
  tplWin.setMenuBarVisibility(false);
  tplWin.loadURL('http://127.0.0.1:' + server.port + '/ui/tpl-editor.html');
  tplWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  tplWin.webContents.on('did-finish-load', settingsSkinPush);   // S8.7
  tplWin.on('closed', () => { tplWin = null; });
  return true;
}

/** U7.7: hộp «Lưu» + ghi file xuất của Map LED (kind 'json' | 'png'). Trả { ok, path } | { ok:false, reason: 'CANCEL'|'BAD_MAP'|'BAD_PNG'|'SIZE'|'TOO_BIG'|'WRITE' }. */
async function mapExportFile(kind, v, png) {
  const png_ = kind === 'png';
  let body;
  try { body = png_ ? (() => { const c = mapexport.checkPng(png, v); if (!c.ok) throw Object.assign(new Error(c.reason), { code: c.reason }); return c.buf; })() : mapexport.build(v); }
  catch (e) { return { ok: false, reason: e && e.code ? e.code : 'BAD_MAP' }; }
  const nm = v && typeof v.name === 'string' ? v.name : '';
  const parent = mapWin && !mapWin.isDestroyed() ? mapWin : win;
  const r = await dialog.showSaveDialog(parent, png_
    ? { title: 'Xuất sơ đồ PNG', defaultPath: path.join(app.getPath('pictures'), mapexport.fileName(nm, '.png')), filters: [{ name: 'Ảnh PNG', extensions: ['png'] }] }
    : { title: 'Xuất sơ đồ JSON', defaultPath: path.join(app.getPath('documents'), mapexport.fileName(nm, mapexport.EXT)), filters: [{ name: 'Sơ đồ Map LED (*' + mapexport.EXT + ')', extensions: ['json'] }] });
  if (r.canceled || !r.filePath) return { ok: false, reason: 'CANCEL' };
  try { await projectio.writeAtomic(fs.promises, r.filePath, body); return { ok: true, path: r.filePath }; } catch (e) { return { ok: false, reason: 'WRITE' }; }
}

let mapTab = '';   // S10.8: tab chờ gửi cho cửa sổ Map LED đang tải
/** GĐ17.6: cửa sổ Map LED. Chỉ một cửa sổ: mở lần nữa thì đưa cửa sổ cũ lên trước. Đóng khi còn thay đổi chưa lưu thì hỏi lại (trừ lúc app đang thoát). */
function openMapLed() {
  if (mapWin && !mapWin.isDestroyed()) { if (mapWin.isMinimized()) mapWin.restore(); mapWin.focus(); return true; }
  mapForce = false;
  mapWin = new BrowserWindow({
    width: 1180, height: 760, minWidth: 900, minHeight: 560, backgroundColor: '#08080c',
    title: 'Map LED', icon: path.join(__dirname, '..', 'build', 'icon.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false }
  });
  const w = mapWin;
  w.setMenuBarVisibility(false);
  w.loadURL('http://127.0.0.1:' + server.port + '/ui/mapled.html');
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.on('will-prevent-unload', e => {   // cửa sổ báo còn thay đổi chưa lưu (beforeunload bị chặn)
    if (mapForce) { e.preventDefault(); return; }   // app đang thoát: cứ đóng
    const r = dialog.showMessageBoxSync(w, { type: 'question', buttons: ['Bỏ thay đổi và đóng', 'Ở lại'], defaultId: 1, cancelId: 1, title: 'Map LED', message: 'Cấu hình Map LED có thay đổi chưa lưu.', detail: 'Đóng bây giờ thì các thay đổi chưa lưu sẽ mất.' });
    if (r === 0) e.preventDefault();   // preventDefault ở đây = bỏ qua việc chặn, cho đóng
  });
  w.webContents.on('did-finish-load', () => { if (mapTab) { w.webContents.send('map-tab', mapTab); mapTab = ''; } });
  w.on('closed', () => { if (mapWin === w) { mapWin = null; mapTab = ''; } });
  return true;
}

/** U6.3: bật/tắt lưới căn chỉnh trên cửa sổ Output (chỉ khi hộp Mapping đang mở mới được bật). Trả trạng thái mới. */
function layerMapGridSet(on) {
  const v = !!on && !!(lmWin && !lmWin.isDestroyed());
  if (v !== lmGrid) { lmGrid = v; try { broadcast('layermap-grid', lmGrid); } catch (e) { /* bỏ qua */ } }
  return lmGrid;
}
/** U6.3: hộp Mapping từng lớp. Chỉ một cửa sổ: mở lần nữa thì đưa cửa sổ cũ lên trước và chọn lớp được yêu cầu. Lớp không có thì mở lớp trên cùng. Đóng cửa sổ là tắt lưới. */
function openLayerMap(layerId) {
  const ls = (kmix && kmix.view().layers) || [], id = typeof layerId === 'string' && ls.some(l => l.id === layerId) ? layerId : (ls.length ? ls[ls.length - 1].id : '');
  if (lmWin && !lmWin.isDestroyed()) { if (lmWin.isMinimized()) lmWin.restore(); lmWin.focus(); if (id) lmWin.webContents.send('layermap-select', id); return true; }
  lmWin = new BrowserWindow({
    width: 820, height: 700, minWidth: 640, minHeight: 520, backgroundColor: '#08080c',
    title: 'Mapping layer', icon: path.join(__dirname, '..', 'build', 'icon.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false }
  });
  const w = lmWin;
  w.setMenuBarVisibility(false);
  w.loadURL('http://127.0.0.1:' + server.port + '/ui/layermap.html' + (id ? '?layer=' + encodeURIComponent(id) : ''));
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.on('closed', () => { if (lmWin === w) lmWin = null; layerMapGridSet(false); });
  return true;
}

/** U10.2b: hộp «Thư viện Video & Nhóm». Chỉ một cửa sổ: mở lần nữa thì đưa cửa sổ cũ lên trước. Dữ liệu nằm ở kho của máy (lớp MediaLibCtl), đóng cửa sổ không mất gì. */
function openMediaLib() {
  if (mlWin && !mlWin.isDestroyed()) { if (mlWin.isMinimized()) mlWin.restore(); mlWin.focus(); return true; }
  mlWin = new BrowserWindow({
    width: 1020, height: 660, minWidth: 760, minHeight: 480, backgroundColor: '#08080c',
    title: 'Thư viện Video & Nhóm', icon: path.join(__dirname, '..', 'build', 'icon.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false }
  });
  const w = mlWin;
  w.setMenuBarVisibility(false);
  w.webContents.on('did-finish-load', settingsSkinPush);
  w.loadURL('http://127.0.0.1:' + server.port + '/ui/medialib.html');
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.on('closed', () => { if (mlWin === w) mlWin = null; });
  return true;
}

/** GĐ18.3: cửa sổ SMIX (ma trận lớp × cột). Chỉ một cửa sổ: mở lần nữa thì đưa cửa sổ cũ lên trước. Rời chế độ SMIX thì cửa sổ tự đóng (kmix.js lắng nghe kênh 'mode'); trạng thái SMIX nằm ở main nên không mất. */
function openKmix() {
  if (kmixWin && !kmixWin.isDestroyed()) { if (kmixWin.isMinimized()) kmixWin.restore(); kmixWin.focus(); return true; }
  kmixWin = new BrowserWindow({
    width: 1180, height: 640, minWidth: 860, minHeight: 460, backgroundColor: '#08080c',
    title: 'SMIX', icon: path.join(__dirname, '..', 'build', 'icon.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false }
  });
  const w = kmixWin;
  w.setMenuBarVisibility(false);
  w.webContents.on('did-finish-load', settingsSkinPush);
  w.loadURL('http://127.0.0.1:' + server.port + '/ui/kmix.html');
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.on('closed', () => { if (kmixWin === w) kmixWin = null; kmixFpsWatchPush(); });
  kmixFpsWatchPush();
  return true;
}

/** U1.1: cửa sổ Cài đặt (modal của cửa sổ chính). Chỉ một cửa sổ: mở lần nữa thì đưa cửa sổ cũ lên trước (logic ở settingswin.js). */
// S8.1: cửa sổ Cài đặt theo chế độ + sáng/tối đang dùng.
let settingsBw = null;
function settingsSkinPush() {   // S8.2, S8.3: cả cửa sổ Thư viện Video và SMIX
  for (const w of [settingsBw, mlWin, kmixWin, tplWin]) if (w && !w.isDestroyed()) w.webContents.executeJavaScript(require('./settingsskin').script(settings.uiMode, settings.theme)).catch(() => {});
}
const settingsMgr = settingsWin.createManager({
  createWindow: sectionId => {
    const opts = {
      width: 980, height: 640, minWidth: 720, minHeight: 460, backgroundColor: '#08080c',
      title: 'Cài đặt', icon: path.join(__dirname, '..', 'build', 'icon.png'), autoHideMenuBar: true,
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false }
    };
    if (win && !win.isDestroyed()) { opts.parent = win; opts.modal = true; }
    const w = new BrowserWindow(opts);
    w.setMenuBarVisibility(false);
    settingsBw = w;
    w.webContents.on('did-finish-load', settingsSkinPush);
    w.loadURL(settingsWin.pageUrl(server.port, sectionId));
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    return w;
  },
  selectSection: (w, id) => { w.webContents.executeJavaScript('location.hash=' + JSON.stringify('#' + id)).catch(() => {}); }
});

function createDashboard() {
  win = new BrowserWindow({
    width: 1440, height: 860, minWidth: 1100, minHeight: 640, backgroundColor: '#08080c',
    title: 'SLED Control Center', icon: path.join(__dirname, '..', 'build', 'icon.png'), autoHideMenuBar: true, frame: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false, backgroundThrottling: false }
  });
  win.setMenuBarVisibility(false);
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
  win.loadURL('http://127.0.0.1:' + server.port + '/ui/dashboard.html');
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.on('close', e => { quitGuard().onClose(e); });   // U2.3: dự án chưa lưu thì chặn đóng và hỏi Yes/No/Cancel
  win.on('session-end', () => { quitGuard().sessionEnd(); });   // U2.3: Windows tắt máy/đăng xuất -> không chặn
  win.on('closed', () => { win = null; kmixDock = false; if (multiWin) multiWin.closeAll(); settingsMgr.close(); ctl.attachPlayer(false); if (tplWin && !tplWin.isDestroyed()) tplWin.close(); mapForce = true; if (mapWin && !mapWin.isDestroyed()) mapWin.close(); if (kmixWin && !kmixWin.isDestroyed()) kmixWin.close(); if (lmWin && !lmWin.isDestroyed()) lmWin.close(); });   // đóng dashboard thì đóng luôn cửa sổ soạn mẫu để app thoát được
}

app.whenReady().then(async () => {
  try { if (require('./trialreg').state(regFile(), require('./trial-endpoint')).pending) { regFlush().then(r => { if (r.pending) regSchedule(); }); } } catch (e) { /* bỏ qua */ }
  Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }]) : null);   // Mac cần menu để Cmd+Q/C/V chạy
  require('./perm').install(session.defaultSession);   // GĐ15.8: chỉ trang của app (127.0.0.1) được xin micro để hiện tên thiết bị âm thanh
  store = new Store(app.getPath('userData'));
  resolver.setLogDir(app.getPath('userData'));
  resolver.log('START v' + app.getVersion() + ' electron ' + process.versions.electron + ' ' + process.platform);
  settings = new Settings(store);
  if (store.fresh) settings.uiMode = 'FULL';   // SA.3: máy cài mới mở ở FULL; máy đã dùng giữ nguyên
  if (store.fresh && store.get('onboarding', undefined) === undefined) settings.onboarding = onboard.markFresh(null);   // UX.12b: máy MỚI -> hướng dẫn lần đầu; máy cũ (đã có settings.json) -> chỉ hỏi
  { const sm = require('./licensegate').startMode(licState(), settings.uiMode); if (sm !== settings.uiMode) settings.uiMode = sm; }   // K17: bản Free không mở thẳng vào SMIX
  modeApi = createModeApi(settings, m => { broadcast('mode', m); settingsSkinPush(); });
  { const setM = modeApi.set; modeApi.set = m => { const r = setM(m); kmixFpsWatchPush(); return r; }; }   // GĐ18.8: đổi chế độ (từ mọi nơi) thì bật/tắt đồng hồ FPS theo
  { const setA = modeApi.set; modeApi.set = m => { const r = setA(m); if (autorunCtl) autorunCtl.onMode(settings.uiMode); return r; }; }   // GĐ21A.2: sang KARAOKE (không có Bàn LED) thì Tự chạy tự dừng
  { const setO = modeApi.set; modeApi.set = m => { const r = setO(m); if (_fxOv) _fxOv.onMode(fxMode()); if (_fxBd) _fxBd.onMode(fxMode()); if (_fxSc) _fxSc.onMode(fxMode()); return r; }; }   // U11.1: sang KARAOKE thì lớp phủ LED FX tự tắt (R15)
  { const setS = modeApi.set; modeApi.set = m => { const r = setS(m); if (settings.uiMode === 'KARAOKE' && showGuard().state().live) { showGuard().setLive(false); showModePush(); } return r; }; }   // UX.6: sang KARAOKE thì ĐANG DIỄN tự tắt (KARAOKE giữ nguyên như cũ, R15) và thả chống ngủ
  { const setE = modeApi.set; modeApi.set = m => { const r = setE(m); if (settings.uiMode === 'KARAOKE' && ctl && ctl.stopAtEnd) ctl.setStopAtEnd(false); return r; }; }   // T3.2: sang KARAOKE thì «Hết bài: Dừng» tự tắt
  { const setL = modeApi.set; modeApi.set = m => { const r = setL(m); if (tv && ctl) loudApply(); return r; }; }   // T6.3: KARAOKE không cân độ to
  { const setP = modeApi.set; modeApi.set = m => (require('./licensegate').modeAllowed(licState(), m, settings.uiMode) ? setP(m) : settings.uiMode); }   // K17: chặn vào SMIX từ mọi nguồn (bọc ngoài cùng)
  mixer = new Mixer(cmd => broadcast('mixer', cmd));   // Bàn LED (GĐ13): trạng thái ở main, cửa sổ chỉ vẽ theo lệnh 'mixer'. Không đụng controller (R11).
  // GĐ14.7: tải sẵn clip kế tiếp trong lưới (cùng tab). Chỉ là gợi ý gắn vào lệnh `mixer`; clip hỏng/thiếu file thì bỏ qua, không bao giờ làm hỏng lần lên sóng.
  mixer.nextOf = clipId => { const n = clips.nextAfter(clipId); const c = n && ledClip({ id: n.id, name: n.name, path: n.file || '', loop: n.loop, audio: n.audio }); return c ? [c] : []; };
  // GĐ21A.2: Tự chạy. Mọi thứ ngoài (cài đặt, lưới clip, Bàn LED, MC, chế độ) đi qua đây; tra clip bằng gridLedClip như bấm GO (kiểm file thật), đưa lên LED bằng Quick Play (kiểu `fx` của danh sách).
  autorunCtl = createAutoRunCtl({
    getConfig: () => settings.autoRun, setConfig: v => { settings.autoRun = v; return settings.autoRun; }, normFx: normQuickFx,
    resolve: clipId => { const f = clips.find(clipId); if (!f || f.clip.missing) return null; const c = gridLedClip(f.clip); return c ? { type: f.clip.type, clip: c } : null; },
    onAir: () => { const st = mixer.state(); return st.onAir === 'CLIP' && st.program ? String(st.program.clipId || '') : ''; },
    toK: () => mixer.toK({ type: 'cut', ms: 0 }),
    play: (c, fx) => mixer.quickPlay(c, fx, settings.quickPlaySec, stingerFor, activeTbarSlot()),
    isMcOn: () => !!(ctl && ctl.duck), getMode: () => settings.uiMode,
    // GĐ21A.4: chạy cả bộ bài. Lá clip -> như danh sách (gridLedClip); lá tpl -> mẫu điền Thông tin lễ HIỆN CÓ (tplClip, như playTpl). Lá khác loại không bao giờ tới đây (autorun.itemsFromDeck đã lọc).
    getDeck: id => decks.get(id),
    resolveCard: c => {
      if (c.type === 'clip') { const f = clips.find(c.clipId); if (!f || f.clip.missing) return null; const lc = gridLedClip(f.clip); return lc ? { type: f.clip.type, clip: lc } : null; }
      if (c.type === 'tpl') { const r = templates.resolved(c.tplId), lc = r && tplClip(r); return lc && tplAllowed(c.tplId) ? { type: 'tpl', clip: lc } : null; }
      return null;
    },
    onCard: (deckId, cardId) => { if (decks.markPlayed(deckId, cardId)) livePush(); },   // lá đã lên LED thì đánh dấu \"đã chạy\" như bấm lá (phím Space của MC đi tiếp từ đó)
    onState: v => broadcast('autorun', v),
    onSkip: o => { const f = o.cardId ? null : clips.find(o.clipId); broadcast('autorun-skip', { clipId: o.clipId, cardId: o.cardId || '', name: o.name || (f ? f.clip.name : ''), why: o.why }); }
  });
  searchSvc.setMaxMinutes(store.get('searchMaxMin', 0));   // 0 = không giới hạn thời lượng
  searchSvc.setStrictTitles(store.get('searchStrict', false));
  ctl = new Controller(settings, store, path.join(__dirname, 'seed.json'));
  ctl.queueLimit = () => freeLimit('queue');   // K10
  ctl.cheerLimit = () => freeLimit('cheerPerDay');   // K11
  ctl.on('limit', name => broadcast('limit', require('./licensegate').freeMsg(name)));
  banners = new Banners(store, b => broadcast('banner', b));
  banners.basic = () => freeLimit('bannerColors') !== Infinity;   // K16
  banners.onBasic = () => broadcast('limit', require('./licensegate').freeMsg('bannerColors'));
  library = new LocalLibrary(store);
  soundboard = new Soundboard(store);
  soundboard.limit = () => freeLimit('customSfx');   // K13
  decks = new Decks(store, { sfxHas: id => !!soundboard.get(id), clipOk: clipPlayable, tplOk: id => !!templates.get(id) });   // GĐ16.10c: lá Template "Bị mất" khi mẫu bị xoá
  decks.limit = () => freeLimit('scripts');   // K14
  clips = new Clips(store, { tplHas: id => !!templates.get(id) });   // GĐ16.10: clip tpl "Bị mất" khi mẫu bị xoá
  templates = new Templates(store);   // GĐ16: mẫu Template + Thông tin lễ
  mediaLib = new MediaLibCtl(store, { hasTpl: id => !!templates.get(id) });   // U10.2a: hiệu ứng (fx) chưa có danh sách chung nên chưa đánh dấu mất — nối ở U11.12
  kmix = new Kmix(store, { clipHas: id => !!clips.find(id), companionsOf: id => { const f = clips.find(id); return f && f.clip && Array.isArray(f.clip.companions) ? f.clip.companions : []; } });   // U10.4b: clip kèm đọc từ lưới Bàn LED   // GĐ18.3: dữ liệu SMIX; clip bị xoá khỏi lưới thì ô tự trống
  // GĐ18.7: đồng hồ nhịp (BPM, gõ nhịp, tự chuyển cột, bám nhịp). Không ở chế độ SMIX thì tự dừng; mở lại app là đồng hồ đang dừng.
  kmixFps = createKmixFps({ layerIds: () => kmix.view().layers.map(l => l.id) });   // GĐ18.8: lọc số liệu FPS từ cửa sổ TV
  kmixClock = createKmixClock({ kmix, active: () => settings.uiMode === 'SMIX', onKmix: kmixPush, onBeat: info => broadcast('kmix-beat', info) });
  thumbs = new Thumbs(path.join(app.getPath('userData'), 'thumbs'));
  pruneThumbs();
  libThumbs = new Thumbs(path.join(app.getPath('userData'), 'libthumbs'), LIB_ID_OK); pruneLibThumbs();   // U10.2c-2
  dl = new DownloadService({
    settings, musicDir: app.getPath('music'),
    getFavs: () => Favs.load(store), getDecks: () => decks.list(),
    getLimit: () => freeLimit('downloads'),   // K12
    getQueueItems: () => [ctl.current, ...ctl.queue].filter(Boolean).map(i => ({ videoId: i.videoId, title: i.title, local: i.local }))
  });
  ctl.setDownloads(dl.library);
  // quét thư mục đã tải: chờ tối đa 1,2 giây rồi mở cửa sổ luôn; quét xong sẽ tự cập nhật (trước đây chờ quét xong mới mở app nên chậm)
  const scanP = dl.library.scan().catch(e => { resolver.log('QUÉT THƯ MỤC TẢI LỖI ' + (e && e.message)); });
  await Promise.race([scanP, new Promise(r => setTimeout(r, 1200))]);
  scanP.then(() => { try { ctl.noteDownloadsChanged(); pushState(); } catch (e) { /* app đang đóng */ } });
  dl.on('update', j => broadcast('dl-update', j));
  dl.on('limit', name => broadcast('limit', require('./licensegate').freeMsg(name)));
  dl.on('removed', id => broadcast('dl-removed', id));
  // GĐ14.10: tải bài YouTube làm clip LED — tải xong tự đặt vào ô trống đầu tiên của tab đang mở; chỉ đổi lưới clip + báo toast, không đụng nhạc/Bàn LED (R11)
  clipdl = new ClipDownloads({
    clips, library: dl.library, start: it => dl.startVideo(it),
    onResult: r => { if (r.placed) clipsPush(); broadcast('clip-dl', r); }
  });
  dl.queue.on('done', j => clipdl.onDone(j));
  dl.on('update', j => { if (j && j.status === 'error') clipdl.onFail(j); else if (j && j.status === 'canceled') clipdl.onCancel(j); });
  dl.on('removed', id => clipdl.onCancel({ id }));
  dl.on('library', info => { ctl.noteDownloadsChanged(); broadcast('dl-library', info); pushState(); });
  proxy = new StreamProxy(() => 'http://127.0.0.1:' + server.port);
  server = new KaraokeServer({
    ctl, settings, store,
    modeApi,   // GĐ11.6: điện thoại đọc/đổi chế độ giao diện (dùng chung modeApi với cửa sổ máy tính)
    chatApi,   // U19.2b: chat với máy chủ
    fontsDir: path.join(app.getPath('userData'), 'fonts'),
    imageFile: id => userImages().fileOf(id),   // U12.2b.d: /ui/tplimg/<id>
    // GĐ14.8: điện thoại xem lưới clip và đưa clip lên LED; dùng lại đúng hàm của cửa sổ máy tính (clipTake/mixerToK), nên cảnh đổi ngay ở mọi cửa sổ
    mixerApi: { list: () => clips.list(), find: id => clips.find(id), state: () => mixer.state(), take: (id, how) => methods.clipTake(id, how), toK: () => methods.mixerToK(null) },
    // điện thoại remote: xem và chạy bộ bài; dùng lại đúng các hàm của cửa sổ máy tính nên dấu "đã chạy" cũng hiện bên đó ngay
    decksApi: {
      list: () => decks.list(), get: id => decks.get(id), live: () => decks.getLive(), liveOf: id => decks.liveOf(id),
      play: (deckId, cardId) => methods.deckRunCard(deckId, cardId),
      next: deckId => methods.deckRunNext(deckId),
      reset: deckId => methods.deckResetPlayed(deckId)
    },
    // U16.5: trang Admin trên điện thoại (cần PIN Admin ở server.js). Dùng lại đúng lệnh của cửa sổ máy tính nên mọi cửa sổ cập nhật ngay; ĐANG DIỄN thì sửa Map/Mapping bị chặn (SHOW_LOCK)
    adminApi: require('./remoteadmin').createAdmin({
      layers: () => (kmix ? kmix.view().layers : []),
      eff: () => outputs.effective(settings.ledCanvas, settings.ledMaps, settings.ledMapActive),
      maps: () => settings.ledMaps, active: () => settings.ledMapActive,
      live: () => showGuard().state().live === true,
      free: () => licState().locked === true,   // K21: trang Admin gắn nhãn PRO
      layerSet: (id, patch) => adminPro('kmixLayerSet', [id, patch], { reason: 'LICENSE' }),
      mapSave: v => adminPro('ledMapSave', [v], { error: 'LICENSE' }),
      mapActive: id => adminPro('setLedMapActive', [id], { error: 'LICENSE' })
    }),
    downloadedIds: () => dl.library.ids(),
    extraRoutes: (req, res, url) => proxy.route(req, res, url),
    webDir: path.join(__dirname, '..', 'web'),
    uiDir: path.join(__dirname, '..', 'renderer')
  });
  await server.listen({ host: '127.0.0.1' });   // U16.3a: máy chủ chính chỉ cho cửa sổ của app; điện thoại vào qua startRemote
  await remoteApply();

  const recContinue = require('./licensegate').createRecContinue();   // K17
  // K18: Admin trên điện thoại gọi thẳng methods (không qua IPC) nên phải kiểm ở đây (R3).
  const adminPro = (method, args, denied) => (require('./licensegate').isPro(method, args) && licState().locked ? denied : methods[method](...args));
  ipcMain.handle('ctl', async (e, method, args) => {
    const wr = require('./winctl').handle(method, e && e.sender, win); // S2.1
    if (wr !== undefined) return wr;
    const fn = methods[method];
    if (!fn) throw new Error('Unknown method ' + method);
    const a = Array.isArray(args) ? args : [];
    // U7.8 Khóa show: ĐANG DIỄN thì cửa sổ Map LED / hộp Mapping không ghi được (kiểm ở main, không chỉ ở giao diện — R3). Logic thuần ở main/maplock.js.
    const wc = e && e.sender, from = wc && mapWin && !mapWin.isDestroyed() && wc === mapWin.webContents ? 'map' : wc && lmWin && !lmWin.isDestroyed() && wc === lmWin.webContents ? 'mapping' : '';
    if (from) { const g = require('./maplock').verdict(method, { live: showGuard().state().live === true, from, args: a }); if (g) return from === 'map' ? { ...ledOutputInfo(), error: g.reason } : { reason: g.reason }; }
    // U21.3: chặn lệnh Pro ở main (R3), mở cửa sổ Bản quyền; không xoá dữ liệu.
    const G = require('./licensegate');
    if (G.isPro(method, a, { tv2Open: !!(multiWin && multiWin.isOpen('B')) }) && licState().locked && !(method === 'recStart' && recContinue.take(a[0]))) {
      methods.licenseOpen();
      if (method === 'setMode') return methods.setMode(settings.uiMode);
      // Trả đúng dạng mà cửa sổ gọi đang đọc
      if (method === 'kmixOpen' || method === 'ledMapOpen' || method === 'tplEditorOpen') return false;
      if (method === 'tplImgPick') return { images: [], error: G.WHY };
      if (method === 'tplKhoSave') return { ok: false, reason: 'LICENSE', message: G.WHY };
      if (method === 'layerMapGridSet') return lmGrid;
      if (method === 'ledMapSave' || method === 'setLedMapActive') return { ...ledOutputInfo(), error: 'LICENSE' };
      if (method === 'tv2Set') return { ...tv2Info(), error: 'LICENSE' };
      return { ok: false, why: 'license', reason: 'LICENSE', error: G.WHY };
    }
    if (method === 'recStop') return Promise.resolve(fn(...a)).then(r => { if (r && r.ok) recContinue.stopped(); return r; });
    return fn(...a);
  });

  for (const ev of ['ui', 'karaoke', 'searchFilters']) ctl.on(ev, () => pushState());
  ctl.on('search', s => broadcast('search', searchPayload(s)));
  ctl.on('cats', () => broadcast('cats', Cats.load(store)));
  ctl.on('favs', () => { broadcast('favs', Favs.load(store)); pushState(); });
  ctl.on('reaction', id => broadcast('reaction', id));
  ctl.on('sfx', id => playSfx(id));
  ctl.on('sfx-stop', () => broadcast('sfx-stop'));
  ctl.on('message', m => broadcast('message', m));
  ctl.on('volume', v => broadcast('volume', v));
  ctl.on('masterLock', () => pushState());
  tv = new TvManager({
    screen, makeWindow: createTvWindow, getDash: () => win, ctl, getMode: () => settings.tvOutput,
    getPick: () => settings.outputDisplay, setPick: rec => { settings.outputDisplay = rec; },   // U2.4: màn Output chọn tay (nhớ id + vị trí để nhận lại khi đổi cổng)
    getFullscreen: () => settings.tvFullscreen, setFullscreen: on => { settings.tvFullscreen = on; }, afterPlace: tvAfterPlace, onActive: a => { try { showGuard().setOutput(a === true); showModePush(); } catch (e) { /* bỏ qua */ } }   // U2.6: công tắc Toàn màn hình (nhớ, mặc định tắt) + lấy tiêu điểm khi phủ màn điều khiển
  });
  // GĐ21R.1: getDisplayMedia ở bảng điều khiển được trả về ĐÚNG cửa sổ TV (id nguồn của chính nó) + tiếng loa; chỗ khác xin thì bị từ chối (logic ở main/capture.js)
  captureCtl = captureMod.createCapture({
    hasTv: () => !!(tv && tv.active()),
    tvSourceId: () => { const w = tv && tv.tv; if (!w || w.isDestroyed()) return ''; try { return w.getMediaSourceId(); } catch (e) { return ''; } },
    listWindows: () => desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 0, height: 0 }, fetchWindowIcons: false })
  });
  captureMod.install(session.defaultSession, captureCtl);
  // GĐ21R.4: đưa đoạn phát lại lên lớp riêng ở cửa sổ TV (chỉ khi màn LED đang mở và không ở KARAOKE)
  replayPlayer = replaycmdMod.createReplayPlay({
    hasTv: () => !!(tv && tv.active()), mode: () => settings.uiMode,
    send: c => { const w = tv && tv.tv; if (!w || w.isDestroyed()) return false; w.webContents.send('mixer', c); return true; }
  });
  // GĐ21G.3: cài đặt Ghi hình. Thư mục mặc định Videos\SLED Control Center, đổi bằng hộp chọn thư mục (chỉ khi không đang ghi).
  replayConf = replayconfMod.createReplayConfig({ getBufSec: () => settings.replayBufSec, setBufSec: v => { settings.replayBufSec = v; }, getRate: () => settings.replayRate, setRate: v => { settings.replayRate = v; } });
  // GĐ21P.1: khoá luồng mã hoá bằng safeStorage của Electron (DPAPI trên Windows). Không mã hoá được thì từ chối lưu, KHÔNG lưu chữ rõ.
  liveConf = liveconfMod.createLiveConfig({
    get: () => settings.live, set: v => { settings.live = v; },
    crypt: { available: () => safeStorage.isEncryptionAvailable(), encrypt: t => safeStorage.encryptString(t).toString('base64'), decrypt: b => safeStorage.decryptString(Buffer.from(b, 'base64')) },
    pickFile: async defaultPath => { const r = await dialog.showOpenDialog(win, { title: 'Chọn ffmpeg.exe', defaultPath: defaultPath || undefined, properties: ['openFile'], filters: [{ name: 'ffmpeg', extensions: ['exe'] }, { name: 'Tất cả', extensions: ['*'] }] }); return !r.canceled && r.filePaths[0] ? r.filePaths[0] : ''; },
    exists: p => { try { return fs.statSync(p).isFile(); } catch (e) { return false; } },
    isLive: () => !!(liveSink && liveSink.state().active)   // đang phát thì khoá đổi khoá luồng / ffmpeg
  });
  // GĐ21P.2: tìm ffmpeg (file đã chọn > bin\ > PATH) + dựng dòng lệnh. Chạy ffmpeg không qua shell, không hiện cửa sổ console.
  liveCmd = livecmdMod.createLiveCmd({
    conf: liveConf, isWin: process.platform === 'win32',
    binDir: () => resolver.binDir(), pathDirs: () => String(process.env.PATH || '').split(path.delimiter),
    exists: p => { try { return fs.statSync(p).isFile(); } catch (e) { return false; } },
    run: (file, args, ms) => new Promise(resolve => {
      let out = '', err = '', done = false, p = null;
      const end = r => { if (done) return; done = true; clearTimeout(t); resolve(r); };
      const t = setTimeout(() => { try { p && p.kill(); } catch (e) { /* bỏ qua */ } end({ code: -1, stdout: out, stderr: err }); }, ms);
      try { p = require('child_process').spawn(file, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { return end({ code: -1, stdout: '', stderr: String(e && e.message || e) }); }
      p.stdout.on('data', d => { if (out.length < 400000) out += d; }); p.stderr.on('data', d => { if (err.length < 20000) err += d; });
      p.on('error', e => end({ code: -1, stdout: out, stderr: String(e && e.message || e) })); p.on('close', c => end({ code: c == null ? -1 : c, stdout: out, stderr: err }));
    })
  });
  // GĐ21P.3: bộ phát. ffmpeg chạy không qua shell, không hiện cửa sổ; stdout bỏ qua; khoá chỉ nằm trong dòng lệnh (do liveCmd.prepare dựng) và mọi chuỗi ghi/trả ra đều qua liveConf.redact.
  liveSink = livesinkMod.createLiveSink({
    prepare: o => liveCmd.prepare(o),
    spawn: (file, args) => require('child_process').spawn(file, args, { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] }),
    kill: proc => { try { if (process.platform === 'win32' && proc.pid) require('child_process').spawn('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { windowsHide: true }).on('error', () => { try { proc.kill(); } catch (e) { /* bỏ qua */ } }); else proc.kill('SIGKILL'); } catch (e) { /* bỏ qua */ } },
    redact: t => liveConf.redact(t),
    log: t => { try { resolver.log(t); } catch (e) { /* bỏ qua */ } },
    onEnd: info => { try { broadcast('live-end', { why: info.why, msg: info.msg, ms: info.ms }); } catch (e) { /* bỏ qua */ } }
  });
  liveSweep = setInterval(() => { liveSink.sweep().catch(() => {}); }, 5000); if (liveSweep.unref) liveSweep.unref();
  recConf = recconfMod.createRecConfig({
    get: () => settings.rec, set: v => { settings.rec = v; },
    defaultDir: () => require('./names').mediaDir(app.getPath('videos')),
    pick: async defaultPath => { const r = await dialog.showOpenDialog(win, { title: 'Chọn thư mục lưu video ghi hình', defaultPath, properties: ['openDirectory', 'createDirectory'] }); return !r.canceled && r.filePaths[0] ? r.filePaths[0] : ''; },
    writable: async d => { try { await fs.promises.mkdir(d, { recursive: true }); await fs.promises.access(d, fs.constants.W_OK); return true; } catch (e) { return false; } },
    isRecording: () => !!(recSink && recSink.state().active)
  });
  // GĐ21G.2: bộ ghi file. Thư mục do recConf quyết định mỗi lần mở file mới. Bảng điều khiển biến mất giữa chừng thì tự đóng file sau 15 giây.
  recSink = recorderMod.createRecorderSink({
    dir: () => recConf.dirNow(),
    mkdir: d => fs.promises.mkdir(d, { recursive: true }),
    createWriteStream: f => fs.createWriteStream(f, { flags: 'wx' }),
    unlink: f => fs.promises.unlink(f),
    join: path.join,
    closed: f => {   // U14.2b: đổi sang MP4, xếp hàng từng file; WebM luôn giữ
      if (!recConf.get().rec.mp4) return;
      mp4Queue = mp4Queue.then(async () => {
        const name = path.basename(f); mp4Note = 'Đang đổi sang MP4: ' + name;
        const r = await toMp4.convert(f);
        mp4Note = r.ok ? 'Đã đổi xong: ' + path.basename(r.file) : (r.why === 'noffmpeg' ? 'Không có ffmpeg' : 'Đổi MP4 lỗi') + ', giữ file ' + name;
      }).catch(() => { mp4Note = 'Đổi MP4 lỗi, file WebM vẫn còn'; });
    }
  });
  let mp4Queue = Promise.resolve();
  const toMp4 = require('./rec2mp4').createToMp4({
    ffmpeg: async () => { const c = await liveCmd.check(); return c.source ? c.path : ''; },
    run: (file, args, ms) => new Promise(res => require('child_process').execFile(file, args, { timeout: ms, windowsHide: true, maxBuffer: 1024 * 1024 }, (e, _o, stderr) => res({ code: e ? 1 : 0, stderr: String(stderr || '') }))),
    exists: p => fs.existsSync(p), size: p => fs.statSync(p).size, unlink: p => fs.promises.unlink(p)
  });
  recSweep = setInterval(() => { recSink.sweep().catch(() => {}); }, 5000); if (recSweep.unref) recSweep.unref();
  ctl.on('track', () => loudApply(0));   // T7: đổi âm lượng riêng của bài đang phát thì áp ngay
  ctl.on('player', c => {
    speaker.onPlayer(c);   // T1.3
    let r = proxy.rewrite(c);
    if (r && r.type === 'load' && r.mode === 'stream') r = { ...r, norm: loudGain() };   // T6.3: nhân vào âm lượng của bộ phát
    if (r && r.type === 'load' && r.src && r.src.audioOnly) r = { ...r, bg: bgPayload() }; // nhạc không hình: kèm nền đã chọn
    tv.onCtlPlayer(r); tv.broadcastPlayer(r);
    if (c && c.type === 'load') { autorunCtl.onNewSong(c.key, settings.ledAutoK); mixer.onNewSong(c.key, settings.ledAutoK); }   // 21A.2: bài mới thì Tự chạy dừng trước (cùng quy tắc 13.8), rồi Bàn LED mới về Karaoke   // GĐ13.8: bài karaoke mới bắt đầu -> (nếu bật) Bàn LED về Karaoke; chỉ đổi cảnh LED
  });
  // Cửa sổ giữ trình phát báo trạng thái về bộ não
  // cửa sổ đang phát hiệu ứng báo số hiệu ứng còn chạy: >0 thì hạ nhạc (nếu bật tuỳ chọn), về 0 thì trả nhạc
  ipcMain.on('sfx-playing', (_e, d) => { if (settings.sfxDuck) ctl.setSfxDuck(Number(d && d.n) > 0); });
  // mức tiếng (GĐ15.3): chỉ nhận từ cửa sổ chủ (cùng quy tắc với player-event), đẩy cho giao diện; không đang xem thì bỏ
  ipcMain.on('level', (e, d) => {
    if (!levelWatchOn || !d || e.sender.id !== tv.masterId()) return;
    const n = v => { v = Number(v); return Number.isFinite(v) ? Math.min(0, Math.max(-90, Math.round(v * 10) / 10)) : -90; };
    broadcast('level', { peak: n(d.peak), rms: n(d.rms), ok: d.ok === true });
  });
  // GĐ18.8: số FPS của các lớp SMIX, chỉ nhận từ cửa sổ chủ và chỉ khi đang xem (cửa sổ SMIX mở); lọc lại rồi chỉ đẩy cho cửa sổ SMIX
  ipcMain.on('kmix-fps', (e, d) => {
    if (!kmixFpsOn || !kmixFps || !d || e.sender.id !== tv.masterId()) return;
    const info = kmixFps.ingest(d);
    if (info) kmixViewSend('kmix-fps', info);
  });
  // U4.4: giờ phát từng lớp SMIX (t/d/state) — chỉ nhận từ cửa sổ chủ và chỉ khi đang xem; lọc lại (lớp có thật, số hợp lệ) rồi chỉ đẩy cho cửa sổ SMIX
  ipcMain.on('kmix-tp', (e, d) => {
    if (!kmixTpOn || !kmix || e.sender.id !== tv.masterId()) return;
    const rows = filterTransportReport(d, kmix.get().layers.map(l => l.id));
    kmixViewSend('kmix-tp', rows);
    // U4.5: chế độ "Xoá lớp" — clip một-lần chạy hết thì dừng lớp (chỉ khi cửa sổ SMIX đang mở, vì chỉ lúc đó mới có báo ngược)
    if (kmix.autoEnded(rows).length) kmixPush();   // U4.7: Autopilot «khi clip hết» đi TRƯỚC (chuyển clip kế; lớp đã đổi clip thì «Xoá lớp» bên dưới bỏ qua)
    if (kmix.endedLayers(rows).length) kmixPush();
  });
  ipcMain.on('player-event', (e, d) => { if (d && d.kind) tv.onPlayerEvent(e.sender.id, d); });
  // GĐ21A.2: clip video (không lặp) đang lên sóng đã chạy hết -> Tự chạy sang mục kế. Chỉ nhận từ cửa sổ chủ (cùng quy tắc với player-event); id lạ/không phải chuỗi thì bỏ.
  ipcMain.on('mixer-ended', (e, d) => { if (!d || typeof d.clipId !== 'string' || e.sender.id !== tv.masterId()) return; autorunCtl.ended(d.clipId); });
  // Thiết bị âm thanh chọn tay đã biến mất (rút tai nghe/HDMI): về Tự động và báo giao diện. Chỉ xử lý khi báo đúng thiết bị đang chọn (nhiều cửa sổ cùng báo cũng chỉ xử lý một lần).
  // T1: loa chọn tay biến mất (cửa sổ phát đã tự im lặng) / được cắm lại. Logic ở main/speaker.js.
  ipcMain.on('audio-sink-missing', (e, d) => speaker.missing(d && typeof d.id === 'string' ? d.id : ''));
  ipcMain.on('audio-sink-back', (e, d) => speaker.back(d && typeof d.id === 'string' ? d.id : ''));
  // Tai nghe nghe trước biến mất (rút tai nghe): tắt nghe trước, về chưa chọn, báo giao diện.
  ipcMain.on('preview-sink-missing', (e, d) => {
    const id = d && typeof d.id === 'string' ? d.id : '';
    if (!id || settings.previewSink !== id) return;
    settings.previewSink = 'default'; settings.previewMonitor = false; broadcast('preview-monitor', previewState()); broadcast('preview-sink-lost', id); pushState();
  });
  ipcMain.on('player-ready', e => {
    if (win && e.sender.id === win.webContents.id) ctl.attachPlayer(true);
    tv.onPlayerReady(e.sender.id);
    if (screenMode !== 'LIVE') { try { e.sender.send('player', screenCmd()); } catch (x) { /* ignore */ } } // cửa sổ vừa mở (vd. mới cắm HDMI) giữ đúng chế độ màn hình
    // cửa sổ vừa mở (vd. mới cắm HDMI) phải hiện đúng chữ chào mừng đang bật
    if (levelWatchOn) { try { e.sender.send('level-watch', true); } catch (x) { /* ignore */ } }
    const b = banners.current();
    if (b) { try { e.sender.send('banner', b); } catch (x) { /* ignore */ } }
    // cửa sổ vừa mở phải hiện đúng cảnh Bàn LED đang chiếu (chỉ gửi khi khác mặc định: Karaoke, không FTB)
    { const st = mixer.state(); if (st.onAir !== 'K' || st.ftb) { try { e.sender.send('mixer', mixer.syncCmd()); } catch (x) { /* ignore */ } } }
    if (kmixFpsOn) { try { e.sender.send('kmix-fps-watch', true); } catch (x) { /* ignore */ } }   // 18.8: cửa sổ TV vừa mở khi SMIX đang xem thì đo ngay
    if (kmixTpOn) { try { e.sender.send('kmix-tp-watch', true); } catch (x) { /* ignore */ } }   // U4.4: như trên cho giờ phát từng lớp
    { const o = ledOutputInfo(); if (o.effective.canvas.mode !== 'auto') { try { e.sender.send('led-output', o); } catch (x) { /* ignore */ } } }   // cửa sổ vừa mở đúng khung LED đã đặt (Tự động thì giữ mặc định)
    if (speaker.effective() !== 'default') { try { e.sender.send('audio-sink', speaker.effective()); } catch (x) { /* ignore */ } }   // cửa sổ vừa mở (vd. mới cắm HDMI) ra đúng loa đã chọn
  });
  // Màn hình thay đổi (cắm/rút HDMI, đổi độ phân giải...) -> đồng bộ cửa sổ TV (đợi 0,8 giây cho Windows ổn định)
  let syncT = null;
  const syncSoon = () => { clearTimeout(syncT); syncT = setTimeout(() => { tv.sync(); if (multiWin) multiWin.sync(); ledOutputPush(); }, 800); };   // đổi màn/Scale thì báo lại để cảnh báo Scale cập nhật (17.3)
  for (const ev of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(ev, syncSoon);
  // U15.2b: cửa sổ TV 2 (chưa có nút mở, làm ở U15.4). Trang đen: nội dung làm ở U15.3, KHÔNG nạp tv.html để khỏi có trình phát thứ hai.
  multiWin = require('./multiwin').createMultiWin({
    outputs: () => store.get('outputs', []), busy: () => (tv.tv ? tv.displayId : null),
    displays: () => screen.getAllDisplays().filter(d => d.id !== tv.hostId()),
    create: d => {
      const w = new BrowserWindow({ ...d.bounds, frame: false, skipTaskbar: true, backgroundColor: '#000000', title: 'SLED Control Center - TV 2', webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
      w.setMenu(null); w.setAlwaysOnTop(true, 'screen-saver'); w.loadURL('http://127.0.0.1:' + server.port + '/ui/mirror.html');
      w.webContents.on('before-input-event', (e, input) => { e.preventDefault(); if (input.type === 'keyDown' && input.key === 'Escape') setImmediate(() => multiWin.setWanted('B', false)); });
      return w;
    }
  });
  app.on('before-quit', () => multiWin.closeAll());
  // U15.3a: nguồn 'program' thì nhân bản cửa sổ LED chính; cửa sổ đó mở lại thì id đổi nên kiểm tra mỗi 2 giây
  const mirrorTimer = setInterval(() => {
    multiWin.sync();   // LED chính vừa mở / dự án vừa mở có thể đổi màn của TV 2
    const w = multiWin.get('B'); if (!w || w.isDestroyed() || w.webContents.isLoading()) return;
    const o = require('./multiout').normOutputs(store.get('outputs', [])).find(x => x.id === 'B');
    let id = ''; try { if (o && tv.tv && !tv.tv.isDestroyed()) id = tv.tv.getMediaSourceId(); } catch (e) { id = ''; }
    const view = require('./mirrorview').viewFor(o, store.get('ledMaps', []));   // U15.3b-b: nguồn 'map:<id>' thì vẽ theo Map (Map đã xoá -> Program)
    const hash = !id ? '' : '#' + encodeURIComponent(view.kind === 'map' ? JSON.stringify({ id, view }) : id);
    w.webContents.executeJavaScript('(h => { if (location.hash !== h) location.hash = h; })(' + JSON.stringify(hash) + ')').catch(() => {});
  }, 2000); if (mirrorTimer.unref) mirrorTimer.unref();
  app.on('before-quit', () => { if (!quitHeld) tv.destroy(); });   // U2.3: đang hỏi lưu (chưa thoát) thì giữ cửa sổ TV
  ctl.on('token', () => pushState());
  setInterval(pushState, 1000);

  ctl.start();
  createDashboard();
  // U17.3b: phím toàn cục (mặc định tắt). Chỉ đăng ký khi không có cửa sổ chủ/Cài đặt nào đang được chọn; thoát thật thì gỡ hết.
  hkGlobal = HKGLOBAL.createGlobal({ gs: globalShortcut, fire: hotkeysGlobalFire });
  hotkeysGlobalSync();
  app.on('browser-window-focus', () => hotkeysGlobalSync());
  app.on('browser-window-blur', () => { const t = setTimeout(hotkeysGlobalSync, 80); if (t.unref) t.unref(); });   // chờ chuyển focus giữa hai cửa sổ của app xong rồi mới quyết
  app.on('will-quit', () => { try { if (hkGlobal) hkGlobal.release(); globalShortcut.unregisterAll(); } catch (e) { /* bỏ qua */ } });
  win.on('move', syncSoon);
  win.on('moved', syncSoon);
  tv.sync();
  // U3.1: bộ đo CPU/RAM/GPU (chỉ đo khi cửa sổ chính đang hiện). Giao diện đọc qua IPC `sysmon` hoặc sự kiện 'sysmon' (U3.2 sẽ vẽ).
  const runPS = script => new Promise(res => require('child_process').execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { timeout: 6000, windowsHide: true, maxBuffer: 2 * 1024 * 1024 }, (err, out) => res(err ? null : String(out))));
  // U18.1: mục Cài đặt «Card đồ hoạ» — tên + dung lượng card (đọc một lần rồi nhớ) ghép với % tải của sysmon. Chỉ ĐỌC.
  gpuListCtl = require('./gpulist').createGpuList({ platform: process.platform, runPS, usage: () => { const s = sysmon ? sysmon.get() : null; return s && Array.isArray(s.gpus) ? s.gpus : null; } });
  gpuPrefCtl = gpuprefMod.createGpuPref({   // U18.2
    platform: process.platform, packaged: app.isPackaged, execPath: process.execPath, startup: gpuStartPref,
    load: () => store.get(gpuprefMod.SETTINGS_KEY, null),
    save: v => { store.set(gpuprefMod.SETTINGS_KEY, v); store.flush(); },   // flush ngay: sắp khởi động lại thì không được mất
    runReg: args => new Promise(res => require('child_process').execFile('reg.exe', args, { timeout: 6000, windowsHide: true, maxBuffer: 1024 * 1024 }, (err, out) => res({ code: err ? (typeof err.code === 'number' ? err.code : -1) : 0, out: String(out || '') })))
  });
  sysmon = require('./sysmon').createSysmon({
    os: require('os'), platform: process.platform,
    runPS,
    isVisible: () => !!win && !win.isDestroyed() && win.isVisible() && !win.isMinimized(),
    onChange: snap => { try { if (win && !win.isDestroyed()) win.webContents.send('sysmon', { ...snap, lic: licState().label }); } catch (e) { /* bỏ qua */ } }
  });
  sysmon.start();
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('activate', () => { if (!win) { createDashboard(); win.on('move', syncSoon); } });
});

app.on('window-all-closed', () => { app.quit(); });
app.on('will-quit', () => { if (relaunchOnQuit) { relaunchOnQuit = false; try { const pe = process.env.PORTABLE_EXECUTABLE_FILE; app.relaunch(pe && gpuprefMod.exeOk(pe) ? { execPath: pe } : undefined); } catch (e) { /* bỏ qua */ } } });   // bản portable: mở lại file .exe gốc, không phải file đã bung ở thư mục tạm   // U18.2: chỉ sau khi thoát thật được phép (will-quit không chạy nếu before-quit bị chặn)
app.on('before-quit', e => { quitHeld = quitGuard().onBeforeQuit(e); });
app.on('before-quit', () => { if (!quitHeld && _showGuard) { try { _showGuard.release(); } catch (e) { /* bỏ qua */ } } });   // UX.6: thoát thật thì thả chống ngủ (đang hỏi lưu chưa thoát thì giữ)   // U2.3: phải đăng ký TRƯỚC các before-quit khác
app.on('before-quit', () => { try { if (quitHeld) return; if (recSweep) clearInterval(recSweep); if (liveSweep) clearInterval(liveSweep); if (liveSink) liveSink.closeAll().catch(() => {}); if (recSink) recSink.closeAll().catch(() => {}); if (autorunCtl) autorunCtl.dispose(); if (kmixClock) kmixClock.dispose(); if (sysmon) sysmon.stop(); if (dl) dl.stop(); ctl.stop(); store.flush(); server.close(); } catch (e) { /* ignore */ } });

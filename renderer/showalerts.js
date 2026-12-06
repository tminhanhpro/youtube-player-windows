'use strict';
/**
 * UX.7b — Cảnh báo lỗi lúc đang diễn, kèm nút sửa nhanh một cú bấm. LOGIC THUẦN: không DOM, không Electron, không gọi main
 * (test bằng node). Giao diện nối ở dashboard.js; việc «sửa» là các lệnh đã có (Màn chờ, Bỏ qua lá, Bài kế, Mở lại LED, Ghi/Live).
 *
 *   create() -> eng                      bộ giữ các cảnh báo đang có; MỖI LỖI CHỈ BÁO MỘT LẦN cho tới khi hết lỗi (không nhấp nháy)
 *   eng.set(key, spec|null) -> 'raised' | 'kept' | 'cleared' | 'none'
 *        spec = một kết quả của fileMissing / netLost / outputLost / recFailed / liveFailed.  null = lỗi đã hết.
 *        'raised' = vừa báo lần đầu (chỉ lúc này mới bíp);  'kept' = lỗi vẫn còn, không báo lại (kể cả khi người dùng đã tắt dải);
 *        spec đổi chữ/hành động thì cập nhật tại chỗ, không tính là báo mới.
 *   eng.dismiss(key)  người dùng bấm ✕: ẩn dải, nhưng lỗi vẫn «đang có» → không tự hiện lại cho tới khi hết lỗi rồi lỗi lại
 *   eng.list(max)     -> { items:[spec+{key,seq}], more:n }   nặng trước (bad > warn), cùng mức thì mới trước; tối đa `max` (mặc định 3)
 *   eng.active(key) · eng.size() · eng.keys() · eng.reset()
 *
 *   fileMissing({name, kind:'clip'|'card'|'track', canSkip, canSub}) · netLost({offlineCount, hasNext}) · outputLost({canReopen})
 *   recFailed({why}) · liveFailed({msg})          -> { level:'bad'|'warn', title, detail, actions:[{id,label,primary?}] }
 *   shouldShow(mode)          -> false ở KARAOKE (R15): dải không bao giờ hiện, không bíp
 *   shouldBeep(prefs, raisedCount, mode) -> true khi bật «bíp», có lỗi MỚI và không ở KARAOKE (mặc định TẮT)
 *   outputBackTarget(prefs, screen) -> 'STANDBY' | null    cắm lại màn Output: về Màn chờ (mặc định bật) để khỏi lộ hình cũ
 *   outputFacts(prev, cur) -> { lost, wasActive }          cáp HDMI bị rút? (đang xuất → hết xuất, hết màn ngoài, và KHÔNG phải người dùng bấm Tắt Output)
 *   recWhyBad(why)            -> true với lý do hỏng thật (recorder · write · cut · lost); 'user' / 'mode' là người dùng chủ động dừng
 *   liveWhyBad(why)           -> true với mọi lý do dừng Phát trực tiếp trừ user · mode · quit · idle
 *   normPrefs(p)              -> { beep:false, standbyOnReplug:true }
 * KHÔNG nhận / in ra khoá luồng (R6): mọi chữ đưa vào đều qua clean() và bị cắt địa chỉ rtmp(s)://.
 */
(function (root) {
  const SEV = { bad: 2, warn: 1 };
  const MAX_SHOW = 3;
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const clean = (v, n) => (typeof v === 'string'
    ? v.replace(/rtmps?:\/\/\S+/gi, '…').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n || 100) : '');

  function normPrefs(p) {
    const o = isObj(p) ? p : {};
    return { beep: o.beep === true, standbyOnReplug: o.standbyOnReplug !== false };
  }

  function fileMissing(d) {
    const x = isObj(d) ? d : {}, name = clean(x.name, 60), kind = x.kind === 'card' || x.kind === 'track' ? x.kind : 'clip';
    const what = kind === 'card' ? 'Lá bài' : kind === 'track' ? 'Bài nhạc' : 'Clip';
    const actions = [];
    if (x.canSub !== false) actions.push({ id: 'sub-bg', label: 'Phát nền thay thế', primary: true });
    if (x.canSkip === true) actions.push({ id: 'skip-card', label: 'Bỏ qua lá này' });
    return { level: 'bad', title: what + (name ? ' «' + name + '»' : '') + ' bị mất file',
      detail: 'Không đưa lên LED được. Nhạc vẫn phát. Chọn nền thay thế hoặc bỏ qua rồi sửa lại sau ở Chuẩn bị.', actions };
  }

  function netLost(d) {
    const x = isObj(d) ? d : {}, actions = [];
    if (Number.isFinite(x.offlineCount) && x.offlineCount > 0) actions.push({ id: 'offline-switch', label: 'Chuyển sang bài đã tải sẵn', primary: true });
    if (x.hasNext !== false) actions.push({ id: 'next-track', label: 'Bài kế', primary: actions.length === 0 });
    return { level: 'bad', title: 'Mất mạng giữa bài YouTube',
      detail: actions.some(a => a.id === 'offline-switch') ? 'Có bài đã tải sẵn trong hàng đợi: bấm để phát ngay, không cần mạng.' : 'Chưa có bài nào tải sẵn trong hàng đợi. Chuyển bài kế hoặc chờ mạng nối lại.', actions };
  }

  function outputLost(d) {
    const x = isObj(d) ? d : {};
    return { level: 'bad', title: 'Mất màn hình Output (cáp HDMI?)',
      detail: 'Nhạc vẫn phát. Cắm lại cáp là app tự nhận và về Màn chờ; hoặc bấm «Mở lại LED» sau khi cắm.',
      actions: x.canReopen === false ? [] : [{ id: 'reopen-led', label: 'Mở lại LED', primary: true }] };
  }

  function recFailed(d) {
    const why = isObj(d) ? d.why : '';
    const t = why === 'write' ? 'không ghi được vào ổ đĩa (đầy hoặc bị rút?)' : why === 'lost' ? 'mất nguồn hình LED' : why === 'cut' ? 'lỗi khi cắt sang file mới' : 'bộ ghi hình gặp lỗi';
    return { level: 'bad', title: 'Ghi hình đã dừng vì lỗi', detail: 'Lý do: ' + t + '. File đã ghi được giữ lại.', actions: [{ id: 'rec-retry', label: 'Ghi lại', primary: true }] };
  }

  function liveFailed(d) {
    const msg = clean(isObj(d) ? d.msg : '', 120);
    return { level: 'bad', title: 'Phát trực tiếp bị lỗi', detail: (msg || 'Luồng đã ngắt.') + ' Bấm để thử lại một cú.', actions: [{ id: 'live-retry', label: 'Phát lại', primary: true }] };
  }

  function sameSpec(a, b) { return a.level === b.level && a.title === b.title && a.detail === b.detail && JSON.stringify(a.actions) === JSON.stringify(b.actions); }

  function create() {
    let map = new Map(), seq = 0;
    const eng = {
      set(key, spec) {
        key = String(key || '');
        if (!key) return 'none';
        const cur = map.get(key);
        if (!spec) { if (!cur) return 'none'; map.delete(key); return 'cleared'; }
        const s = {
          level: SEV[spec.level] ? spec.level : 'warn', title: clean(spec.title, 80), detail: clean(spec.detail, 220),
          actions: Array.isArray(spec.actions) ? spec.actions.filter(a => isObj(a) && typeof a.id === 'string' && a.id).slice(0, 3).map(a => ({ id: a.id, label: clean(a.label, 40), primary: a.primary === true })) : []
        };
        if (cur) { if (!sameSpec(cur.spec, s)) cur.spec = s; return 'kept'; }   // đã báo rồi (kể cả đã bị ✕): không báo lại
        map.set(key, { spec: s, seq: ++seq, dismissed: false });
        return 'raised';
      },
      dismiss(key) { const c = map.get(String(key)); if (c) c.dismissed = true; },
      active: key => map.has(String(key)),
      size: () => map.size,
      keys: () => [...map.keys()],
      reset() { map = new Map(); },
      list(max) {
        const m = Number.isInteger(max) && max > 0 ? max : MAX_SHOW;
        const all = [...map.entries()].filter(([, c]) => !c.dismissed)
          .map(([key, c]) => Object.assign({ key, seq: c.seq }, c.spec))
          .sort((a, b) => (SEV[b.level] - SEV[a.level]) || (b.seq - a.seq));
        return { items: all.slice(0, m), more: Math.max(0, all.length - m) };
      }
    };
    return eng;
  }

  const shouldShow = mode => mode === 'FULL' || mode === 'SMIX';
  const shouldBeep = (prefs, raised, mode) => normPrefs(prefs).beep === true && Number(raised) > 0 && shouldShow(mode);
  const outputBackTarget = (prefs, screen) => (normPrefs(prefs).standbyOnReplug && screen !== 'BLACK' && screen !== 'STANDBY' ? 'STANDBY' : null);
  const recWhyBad = why => why === 'recorder' || why === 'write' || why === 'cut' || why === 'lost';
  const liveWhyBad = why => typeof why === 'string' && why !== '' && !['user', 'mode', 'quit', 'idle'].includes(why);   // người dùng / app chủ động dừng thì không báo lỗi

  function outputFacts(prev, cur) {
    const p = isObj(prev) ? prev : {}, c = isObj(cur) ? cur : {};
    const wasActive = p.active === true;
    const lost = wasActive && c.active !== true && c.hasTarget !== true && c.mode !== 'OFF';
    return { lost, wasActive };
  }

  const api = { MAX_SHOW, create, fileMissing, netLost, outputLost, recFailed, liveFailed, shouldShow, shouldBeep, outputBackTarget, outputFacts, recWhyBad, liveWhyBad, normPrefs, clean };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpAlerts = api;
})(typeof window !== 'undefined' ? window : globalThis);

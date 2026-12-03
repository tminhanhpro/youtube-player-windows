'use strict';
// 21L.3 — Long View đổi màu khi sắp hết bài (30 giây cuối cam, 10 giây cuối đỏ) + công tắc trong ⚙ Bàn LED. Không cần Electron/mạng.
const fs = require('fs'), path = require('path'), assert = require('assert'), os = require('os');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const L = require('../renderer/longview'), { Store, Settings } = require('../main/store'), SR = require('../main/settingsreset');

// 1) ngưỡng: đúng 30 s / 10 s, tính cả mốc biên
assert.equal(L.WARN_MS, 30000); assert.equal(L.CRIT_MS, 10000);
const lv = r => L.level(r, true);
assert.equal(lv(300000), 'ok'); assert.equal(lv(30001), 'ok'); assert.equal(lv(30000), 'warn'); assert.equal(lv(10001), 'warn'); assert.equal(lv(10000), 'crit'); assert.equal(lv(1), 'crit'); assert.equal(lv(0), 'crit');
assert.equal(lv(-5), 'crit', 'âm coi như 0'); assert.equal(lv(NaN), 'crit'); assert.equal(L.level(5000, false), 'ok', 'bài live (không biết thời lượng) không bao giờ đổi màu');

// 2) calc: level theo còn lại; tắt công tắc thì luôn ok; không có bài thì ok
const snap = (pos, dur, state) => ({ state: state || 'PLAYING', positionMs: pos, durationMs: dur, nowPlaying: { title: 'x' } });
assert.equal(L.calc(snap(0, 200000)).level, 'ok');
assert.equal(L.calc(snap(170000, 200000)).level, 'warn');   // còn đúng 30 s
assert.equal(L.calc(snap(190000, 200000)).level, 'crit');   // còn đúng 10 s
assert.equal(L.calc(snap(190000, 200000, 'PAUSED')).level, 'crit', 'tạm dừng vẫn giữ màu');
assert.equal(L.calc(snap(190000, 200000), { warn: false }).level, 'ok', 'tắt công tắc: không đổi màu');
assert.equal(L.calc(snap(190000, 200000), { warn: true }).level, 'crit'); assert.equal(L.calc(snap(190000, 200000), {}).level, 'crit', 'không truyền warn: mặc định bật');
assert.equal(L.calc({ state: 'IDLE', positionMs: 190000, durationMs: 200000 }).level, 'ok'); assert.equal(L.calc(null).level, 'ok');
assert.equal(L.calc(snap(190000, 0)).level, 'ok', 'live');

// 3) Settings: mặc định BẬT, đọc không tự ghi, chỉ đúng false mới tắt, nhớ lại, file cũ không có khoá vẫn chạy
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-lvw-'));
{
  const d = tmp(), store = new Store(d), st = new Settings(store);
  assert.equal(st.longViewWarn, true); assert.equal(store.get('longViewWarn', null), null, 'đọc không tự ghi');
  st.longViewWarn = false; store.flush(); assert.equal(new Settings(new Store(d)).longViewWarn, false, 'nhớ qua lần mở sau');
  for (const v of [undefined, null, 0, 'x', true]) { st.longViewWarn = v; assert.equal(st.longViewWarn, true, 'chỉ false mới tắt: ' + String(v)); }
  const old = tmp(); fs.writeFileSync(path.join(old, 'settings.json'), JSON.stringify({ duckLevel: 33 })); assert.equal(new Settings(new Store(old)).longViewWarn, true);
}
// 4) Về mặc định KHÔNG đụng tuỳ chọn hiển thị này (như chế độ giao diện), và danh sách đặt lại vẫn là 19 khoá
assert.ok(SR.KEPT.includes('longViewWarn') && !SR.KEYS.includes('longViewWarn')); assert.equal(SR.KEYS.length, 19);

// 5) nối main + giao diện (kiểm tĩnh)
const main = read('main/main.js'), html = read('renderer/dashboard.html'), js = read('renderer/dashboard.js'), css = read('renderer/dashboard.src.css');
assert.ok(/getLongViewWarn: \(\) => settings\.longViewWarn,/.test(main) && /setLongViewWarn: v => \{ settings\.longViewWarn = v !== false; return settings\.longViewWarn; \}/.test(main), 'main có get/setLongViewWarn');
assert.ok(!/longViewWarn/.test(read('main/server.js')), 'không có đường nào từ điện thoại');
const opts = html.slice(html.indexOf('id="ledOpts"'));
assert.ok(opts.includes('id="ledLvWarn"') && /id="ledLvWarn" class="mitem nav" role="menuitemcheckbox" aria-checked="true" title="[^"]*cam[^"]*đỏ/.test(html), 'công tắc trong ⚙ Bàn LED, class nav, title tiếng Việt, mặc định tích');
assert.ok(js.includes("ledCall('setLongViewWarn', [!lvWarn])") && js.includes("bridge.call('getLongViewWarn')"), 'giao diện gọi get/set');
assert.ok(js.includes('window.LongView.calc(snap, { warn: lvWarn })') && js.includes("$('lvPop').dataset.level = v.level"), 'renderLongView truyền công tắc và gắn data-level');
assert.ok(js.includes('$(\'ledLvWarn\').setAttribute(\'aria-checked\', String(lvWarn))'), 'drawLedOpts cập nhật dấu tích');
assert.ok(/\.lvpop\[data-level=warn\] \.lvrem b\{color:#ff9800\}/.test(css) && /\.lvpop\[data-level=crit\] \.lvrem b\{color:var\(--red\)\}/.test(css), 'CSS: cam ở warn, đỏ ở crit');
assert.ok(/\.lvpop\[data-level=warn\] \.lvbar i\{background:#ff9800\}/.test(css) && /\.lvpop\[data-level=crit\] \.lvbar i\{background:var\(--red\)\}/.test(css), 'thanh tiến trình đổi màu theo');
assert.ok(read('renderer/dashboard.css').includes('data-level=warn'), 'đã chạy px2rem');
// màu không là tín hiệu duy nhất: số đếm ngược vẫn đọc được ở mọi mức (không ẩn/nhấp nháy)
assert.ok(!/@keyframes[^}]*lv|\.lvpop[^{]*animation/.test(css), 'không nhấp nháy (an toàn cho người nhạy ánh sáng)');
console.log('21L.3 Long View đổi màu: ngưỡng 30 s cam / 10 s đỏ (cả mốc biên, live, tạm dừng), công tắc ⚙ mặc định bật + nhớ lại, Về mặc định không đụng, không đường từ điện thoại: đạt');

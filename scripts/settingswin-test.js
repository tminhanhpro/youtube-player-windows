'use strict';
// U1.1 — khung cửa sổ Cài đặt (logic thuần, không cần Electron): danh sách 11 mục, ép giá trị lạ, địa chỉ trang,
// quản lý đúng MỘT cửa sổ (mở/đóng/mở lại/khôi phục khi thu nhỏ/đổi mục), khớp danh sách ở renderer, nối đúng ở main + dashboard, không có đường từ điện thoại (R3).
const fs = require('fs'), path = require('path'), assert = require('assert');
const sw = require('../main/settingswin');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

// 1) đúng 11 mục theo thứ tự (UX.4c thêm «Ghi hình & Phát trực tiếp», UX.5b thêm «Dự án»), id duy nhất, nhãn tiếng Việt
const ids = sw.SECTIONS.map(s => s.id);
assert.deepEqual(sw.SECTIONS.map(s => s.label), ['Kích thước đầu ra', 'Chế độ cánh gà', 'Mapping', 'Card đồ hoạ', 'Điều khiển điện thoại', 'Phím tắt', 'Dự án', 'Ghi hình & Phát trực tiếp', 'Giao diện', 'Cập nhật', 'Thông tin']);
assert.equal(new Set(ids).size, 11, 'id không trùng');
assert.ok(ids.every(i => /^[a-z]+$/.test(i)), 'id chỉ gồm chữ thường (an toàn để đưa vào #hash)');
assert.equal(sw.DEFAULT_SECTION, ids[0]);
assert.deepEqual(sw.listSections().filter(s => s.ready).map(s => s.id), ['size', 'wings', 'mapping', 'gpu', 'remote', 'hotkeys', 'project', 'rec', 'ui', 'about'], 'U18.1 (Card đồ hoạ) + U17.3c (Phím tắt) + U16.3b (Điều khiển điện thoại) + U6.7 (Mapping) + U5.3 (Chế độ cánh gà) + U1.2 + UX.5b + UX.4c + U3.2 + U3.3: có mục Kích thước đầu ra, Ghi hình & Phát trực tiếp, Giao diện và Thông tin; 1 mục còn lại (Cập nhật) hiện \"Sắp có\"');
assert.throws(() => { sw.SECTIONS.push({}); }, TypeError, 'danh sách bị đóng băng');
const copy = sw.listSections(); copy[0].label = 'x'; assert.equal(sw.SECTIONS[0].label, 'Kích thước đầu ra', 'listSections trả bản sao');

// 2) R4: giá trị lạ → mục đầu, không ném lỗi
for (const bad of [undefined, null, 5, {}, '', 'nope', '../x', 'SIZE', '<script>']) assert.equal(sw.normSection(bad), 'size');
assert.equal(sw.normSection('about'), 'about'); assert.equal(sw.hasSection('gpu'), true); assert.equal(sw.hasSection('gpu '), false);

// 3) địa chỉ trang: chỉ 127.0.0.1, cổng hợp lệ, mục đã ép
assert.equal(sw.pageUrl(8080, 'remote'), 'http://127.0.0.1:8080/ui/settings.html#remote');
assert.equal(sw.pageUrl('9000', 'zzz'), 'http://127.0.0.1:9000/ui/settings.html#size');
for (const p of [0, -1, 70000, 1.5, 'abc', null, undefined]) assert.throws(() => sw.pageUrl(p, 'size'), /Cổng/);

// 4) quản lý một cửa sổ
function fakeFactory() {
  const made = [];
  const create = sec => {
    const w = { sec, destroyed: false, min: false, focused: 0, restored: 0, closeCalls: 0, handlers: {},
      isDestroyed() { return this.destroyed; }, isMinimized() { return this.min; }, restore() { this.min = false; this.restored++; }, focus() { this.focused++; },
      close() { this.closeCalls++; this.destroyed = true; (this.handlers.closed || []).forEach(f => f()); },
      on(ev, f) { (this.handlers[ev] = this.handlers[ev] || []).push(f); } };
    made.push(w); return w;
  };
  return { made, create };
}
{
  const f = fakeFactory(), selected = [];
  const m = sw.createManager({ createWindow: f.create, selectSection: (w, id) => selected.push(id) });
  assert.equal(m.isOpen(), false); assert.equal(m.close(), false, 'chưa mở thì đóng = false');
  assert.equal(m.open(), true); assert.equal(f.made.length, 1); assert.equal(f.made[0].sec, 'size', 'không chỉ định mục → mục đầu');
  assert.equal(m.isOpen(), true);
  // mở lần nữa: không tạo cửa sổ thứ hai
  assert.equal(m.open(), true); assert.equal(f.made.length, 1); assert.equal(f.made[0].focused, 1); assert.deepEqual(selected, []);
  // đang thu nhỏ thì khôi phục
  f.made[0].min = true; m.open(); assert.equal(f.made[0].restored, 1); assert.equal(f.made[0].min, false);
  // chỉ định mục khi đã mở: đổi mục (giá trị lạ → mục đầu), vẫn một cửa sổ
  m.open('gpu'); m.open('bậy'); assert.deepEqual(selected, ['gpu', 'size']); assert.equal(f.made.length, 1);
  // đóng → mở lại tạo cửa sổ mới, đúng mục yêu cầu
  assert.equal(m.close(), true); assert.equal(m.isOpen(), false);
  m.open('about'); assert.equal(f.made.length, 2); assert.equal(f.made[1].sec, 'about'); assert.equal(m.isOpen(), true);
  // cửa sổ bị huỷ không qua close() (người dùng bấm X rồi sự kiện closed tới sau)
  f.made[1].destroyed = true; assert.equal(m.isOpen(), false); m.open('ui'); assert.equal(f.made.length, 3);
  // sự kiện closed của cửa sổ CŨ không làm mất cửa sổ mới
  (f.made[1].handlers.closed || []).forEach(h => h()); assert.equal(m.isOpen(), true, 'closed của cửa sổ cũ không đóng cửa sổ mới');
  // không có selectSection vẫn chạy
  const f2 = fakeFactory(), m2 = sw.createManager({ createWindow: f2.create }); m2.open(); assert.doesNotThrow(() => m2.open('gpu')); assert.equal(f2.made.length, 1);
  assert.throws(() => sw.createManager({}), /createWindow/);
}

// 5) renderer/settings.js dùng ĐÚNG cùng danh sách mục (id, nhãn, thứ tự)
{
  const src = read('renderer/settings.js');
  const block = src.slice(src.indexOf('const SECTIONS = ['), src.indexOf('];', src.indexOf('const SECTIONS = [')));
  const rIds = [...block.matchAll(/id: '([a-z]+)'/g)].map(x => x[1]), rLabels = [...block.matchAll(/label: '([^']+)'/g)].map(x => x[1]);
  assert.deepEqual(rIds, ids, 'id ở renderer khớp main/settingswin.js'); assert.deepEqual(rLabels, sw.SECTIONS.map(s => s.label), 'nhãn ở renderer khớp');
}

// 6) nối dây: main.js, dashboard, SMIX; không có đường từ điện thoại (R3)
{
  const main = read('main/main.js');
  assert.ok(/settingsOpen: sectionId => settingsMgr\.open\(sectionId\)/.test(main), 'main.js có lệnh settingsOpen');
  assert.ok(main.includes("require('./settingswin')") && main.includes('settingsMgr.close()'), 'main.js nạp module + đóng khi cửa sổ chính đóng');
  assert.ok(/ledSysSettings/.test(read('renderer/dashboard.html')) && /id="ledSettings"/.test(read('renderer/dashboard.html')), 'menu LED ▾ và menu ⚙ đều có \"Cài đặt…\"');
  assert.ok(read('renderer/kmix.html').includes('id="bSettings"'), 'thanh SMIX có nút Cài đặt');
  for (const f of ['main/server.js', 'web/app.js', 'web/boot.js', 'web/index.html', 'main/controller.js']) assert.ok(!/settingsOpen|settings\.html/.test(read(f)), f + ' không mở được cửa sổ Cài đặt (R3)');
  assert.ok(read('package.json').includes('settingswin-test.js') && read('package.json').includes('settingswin-ui-test.js'), 'đã đưa vào package.json');
}
// 7) U1.2 — mục "Kích thước đầu ra" chỉ dùng IPC có sẵn, không thêm lệnh mới ở main/preload/server (R3), danh sách ready ở renderer khớp main
{
  const src = read('renderer/settings.js');
  const block = src.slice(src.indexOf('const SECTIONS = ['), src.indexOf('];', src.indexOf('const SECTIONS = [')));
  const rReady = [...block.matchAll(/id: '([a-z]+)'[^}]*ready: (true|false)/g)].filter(x => x[2] === 'true').map(x => x[1]);
  assert.deepEqual(rReady, sw.listSections().filter(s => s.ready).map(s => s.id), 'cờ ready ở renderer khớp main/settingswin.js');
  assert.ok(src.includes('CONTENT.size = function'), 'có nội dung mục size');
  const calls = [...src.matchAll(/call\('([A-Za-z]+)'/g)].map(x => x[1]);
  assert.deepEqual([...new Set(calls)].sort(), ['aboutCopy', 'aboutInfo', 'aboutOpenLogDir', 'applyUiLayoutPreset', 'clearUiUsage', 'getKarLayout', 'getLedOutput', 'getProjectPack', 'getSections', 'getStatusBar', 'getUiTopbar', 'getUiUsage', 'gpuList', 'gpuPrefGet', 'gpuPrefRestart', 'gpuPrefSet', 'hotkeysAdd', 'hotkeysClear', 'hotkeysGet', 'hotkeysGlobalSet', 'hotkeysRemove', 'karNewSet', 'kmixGet', 'kmixLayerSet', 'kmixWingModeSet', 'layerMapOpen', 'ledFitDisplay', 'licenseOpen', 'projectRecent', 'projectUndoInfo', 'remoteDisconnectAll', 'remoteGet', 'remoteNewPin', 'remoteRescan', 'remoteSet', 'resetSections', 'resetUiLayout', 'setLedOffset', 'setLedSize', 'setProjectPack', 'setSections', 'setStatusBar', 'setUiLayoutLock', 'setUiTopbar', 'setUiUsage', 'setUiUsageOn', 'settingsReset', 'supportGet', 'supportSet', 'uiLayoutInfo', 'uiOnboardReplay', 'uiOpenDialog', 'uiProjectRun', 'updateApply', 'updateCheck', 'updateGet'], 'settings.js chỉ gọi: mục Phím tắt hotkeysGet / hotkeysAdd / hotkeysRemove / hotkeysClear / hotkeysGlobalSet (U17.3c, IPC có sẵn từ U17.2/U17.3b) + mục Điều khiển điện thoại remoteGet / remoteSet / remoteRescan / remoteNewPin / remoteDisconnectAll (U16.3b) + mục Mapping kmixGet / layerMapOpen / kmixLayerSet (U6.7: chọn lớp, mở hộp Mapping, bỏ Mapping) + mục Chế độ cánh gà kmixGet / kmixWingModeSet (U5.3) + mục Dự án settingsReset (UX.5b, lệnh có sẵn của GĐ20.6) + projectUndoInfo / projectRecent / getProjectPack / setProjectPack (đọc trạng thái, có sẵn từ GĐ20) + uiProjectRun (UX.5c: nhờ cửa sổ chính chạy Hoàn tác / mở lại dự án gần đây); mục Kích thước getLedOutput / setLedSize (U1.2) + setLedOffset / ledFitDisplay (U2.5); mục Giao diện getStatusBar / setStatusBar (U3.2) + getSections / setSections / resetSections (UX.2c) + getUiUsage / setUiUsage / clearUiUsage / setUiUsageOn (UX.9c-2: ghim & mức dùng); uiLayoutInfo / applyUiLayoutPreset / setUiLayoutLock / resetUiLayout (UX.10c: bố cục mẫu); mục Card đồ hoạ gpuList (U18.1: chỉ đọc danh sách card + % tải) + mục Thông tin aboutInfo / aboutCopy / aboutOpenLogDir (U3.3) + supportGet / supportSet (U19.3) + uiOnboardReplay (UX.12b-3: xem lại hướng dẫn)');
  assert.ok(!/setLedCanvas|ledMapSave|ledMapRemove|setLedMapActive/.test(src), 'không đụng Map LED/canvas bằng lệnh khác');
  const main = read('main/main.js');
  assert.ok(/getLedOutput:/.test(main) && /setLedSize:/.test(main), 'main.js vẫn có đúng hai lệnh dùng lại');
  assert.ok(!/settingsSize|setOutputSize|getOutputSize/.test(main + read('main/preload.js')), 'không thêm lệnh IPC mới cho U1.2');
  assert.ok(read('package.json').includes('settingswin-size-ui-test.js'), 'đã đưa test giao diện U1.2 vào package.json');
}

console.log('settingswin-test: OK');

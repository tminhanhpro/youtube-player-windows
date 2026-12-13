'use strict';
// U10.2b — cửa sổ «Thư viện Video & Nhóm» (renderer/medialib.html) trong Chromium, đứng trên bộ điều khiển kho THẬT (main/medialibctl.js + store giả trong RAM)
// nên kiểm cả đường UI → lệnh ml* → kho: danh sách rỗng, thêm file/thư mục (vào nhóm đang chọn), tìm không dấu, lọc loại, sắp theo tên, cây nhóm + đếm,
// tạo/đổi tên/xoá nhóm (xoá bấm hai lần, mục còn lại về «Chưa nhóm»), chọn nhiều (Ctrl/Shift), file mất + «Tìm lại file mất…», xem thêm (phân trang), rời FULL/SMIX thì đóng,
// chuột phải (đổi tên, đưa vào nhóm, xoá khỏi thư viện bấm hai lần) + Delete + thả file từ Explorer (U10.2c-1), ảnh thu nhỏ (U10.2c-2: vẽ lần lượt, lưu JPEG, mục lỗi chỉ thử một lần, mục mất file không bị hỏi, mở lại không vẽ lại), Esc/Xong đóng, đồng bộ khi kho đổi từ nơi khác, chữ chèn HTML không chạy (textContent), không lỗi JS, không tràn ngang ở 760×480 và 1020×660.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { MediaLibCtl } = require('../main/medialibctl');

(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mlui-'));
  const mk = (rel, size) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, Buffer.alloc(size || 4)); return p; };
  const A = mk('Đám cưới/Cô dâu vào.mp4'), B = mk('Đám cưới/Nhẫn cưới.webm'), C = mk('Hoa/hoa hồng.png'), D = mk('Nhạc nền/Biển xanh.mp4'), BAD = mk('ghi chu.txt');
  mk('Lễ/Khai mạc.mp4'); mk('Lễ/Cắt bánh.mp4'); mk('Lễ/sub/Kết thúc.jpg');

  const mem = {}, store = { get: (k, d) => (k in mem ? JSON.parse(JSON.stringify(mem[k])) : d), set: (k, v) => { mem[k] = JSON.parse(JSON.stringify(v)); } };
  const ctl = new MediaLibCtl(store, {});
  const state = { mode: 'FULL', picks: [], pickDir: null, calls: [], thumb: {}, mediaLog: [], inFlight: 0, maxFlight: 0, saved: [] };
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1020, height: 660 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const h = {}; window.__emit = (c, d) => (h[c] || []).forEach(f => f(d)); window.__closed = 0; window.close = () => { window.__closed++; };
    window.__paths = {}; window.ytp = { pathFor: f => window.__paths[f.name] || '', on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: (m, a) => window.__host(m, a || []) };
  });
  await page.exposeFunction('__host', async (m, a) => {
    state.calls.push([m, a]);
    if (m === 'getMode') return state.mode;
    if (state.mode === 'KARAOKE' && m.startsWith('ml')) return { reason: 'NOMODE' };
    const push = r => { if (r && r.reason === null) setTimeout(() => page.evaluate(() => window.__emit('medialib', {})).catch(() => {}), 0); return r; };
    switch (m) {
      case 'mlView': return { reason: null, ...ctl.view(a[0]) };
      case 'mlPick': { const next = state.picks.shift(); if (!next) return { reason: 'CANCEL' }; return push(ctl.addPaths(next, a[1])); }
      case 'mlAddPaths': return push(ctl.addPaths(a[0], a[1]));
      case 'mlUpdate': return push(ctl.update(a[0], a[1]));
      case 'mlSetGroup': return push(ctl.setGroup(a[0], a[1]));
      case 'mlRemove': return push(ctl.remove(a[0]));
      case 'mlGroupAdd': return push(ctl.groupAdd(a[0]));
      case 'mlGroupRename': return push(ctl.groupRename(a[0], a[1]));
      case 'mlGroupRemove': return push(ctl.groupRemove(a[0]));
      case 'mlSetGroup': return push(ctl.setGroup(a[0], a[1]));
      case 'mlThumbs': { const urls = {}; for (const id of a[0]) if (state.thumb[id]) urls[id] = state.thumb[id]; return { reason: null, urls }; }
      case 'mlMedia': {   // thay cho proxy cục bộ: trả data: URL (cùng nguồn nên canvas không bị «nhiễm»); tên có «hỏng» trả ảnh hỏng
        const it = ctl.find(a[0]); state.mediaLog.push(a[0]);
        if (!it || it.missing || (it.type !== 'video' && it.type !== 'image') || !/Thumb/.test(it.file)) return { reason: 'NONE' };   // chỉ các file trong thư mục «Thumb» của test này được vẽ
        state.inFlight++; state.maxFlight = Math.max(state.maxFlight, state.inFlight); await new Promise(r => setTimeout(r, 120)); state.inFlight--;
        return { reason: null, url: /hỏng/.test(it.name) ? 'data:image/png;base64,AAAA' : PNG, kind: 'image' };
      }
      case 'mlSaveThumb': {
        if (typeof a[1] !== 'string' || !a[1].startsWith('data:image/jpeg;base64,')) return { reason: 'INVALID' };
        state.thumb[a[0]] = a[1]; state.saved.push(a[0]);
        setTimeout(() => page.evaluate(d => window.__emit('ml-thumb', d), { id: a[0], url: a[1] }).catch(() => {}), 0);
        return { reason: null, url: a[1] };
      }
      case 'mlClipSrc': return { reason: state.csReason || null };   // U10.2c-3b (giả: main thật tìm clip theo nguồn)
      case 'mlRelink': { if (!state.pickDir) return { reason: 'CANCEL' }; return push(ctl.relink(state.pickDir)); }
      default: return null;
    }
  });
  const url = 'file://' + path.join(__dirname, '..', 'renderer', 'medialib.html');
  const wait = ms => page.waitForTimeout(ms);
  const names = () => page.evaluate(() => [...document.querySelectorAll('#items li .nm')].map(x => x.textContent));
  const text = sel => page.evaluate(s => (document.querySelector(s) || {}).textContent || '', sel);
  const vis = sel => page.evaluate(s => { const e = document.querySelector(s); return !!e && !e.hidden && e.getClientRects().length > 0; }, sel);
  const groupsText = () => page.evaluate(() => [...document.querySelectorAll('#groups .g')].map(g => (g.querySelector('.gn') ? g.querySelector('.gn').textContent : '?') + ':' + ((g.querySelector('.gc') || {}).textContent || '')));
  const idle = async () => { await wait(260); };

  // 1) thư viện trống: có lời nhắc, không có nút «Tìm lại», nhóm cố định «Tất cả»/«Chưa nhóm» = 0
  await page.goto(url); await idle();
  assert.equal((await names()).length, 0, 'trống');
  assert.ok(await vis('#empty') && /trống/.test(await text('#empty')), 'lời nhắc thư viện trống');
  assert.equal(await vis('#relink'), false, 'chưa có file mất thì ẩn «Tìm lại»');
  assert.deepEqual(await groupsText(), ['Tất cả:0', 'Chưa nhóm:0']);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'q', 'focus vào ô tìm');
  assert.ok(/0 mục/.test(await text('#count')));

  // 2) thêm file (menu ＋ Thêm ▾ → Thêm video / hình…): file lạ bị bỏ, thông báo đếm đúng
  await page.click('#add'); await wait(60);
  assert.equal(await page.getAttribute('#add', 'aria-expanded'), 'true'); assert.ok(await vis('#addMenu'));
  assert.equal(await page.evaluate(() => document.activeElement.id), 'addFiles', 'focus vào mục đầu của menu');
  state.picks.push([A, B, C, BAD]);
  await page.click('#addFiles'); await idle();
  assert.equal(await vis('#addMenu'), false, 'chọn xong thì menu đóng');
  assert.deepEqual((await names()).sort(), ['Cô dâu vào', 'Nhẫn cưới', 'hoa hồng'].sort(), 'thêm 3 mục hợp lệ, bỏ file .txt');
  assert.ok(/Đã thêm 3 mục/.test(await text('#msg')) && /1 bỏ qua/.test(await text('#msg')), 'thông báo: ' + await text('#msg'));
  assert.deepEqual(await groupsText(), ['Tất cả:3', 'Chưa nhóm:3']);
  // thêm lại cùng file = trùng, không thêm
  state.picks.push([A]); await page.click('#add'); await page.click('#addFiles'); await idle();
  assert.ok(/Không thêm được mục nào/.test(await text('#msg')) && /1 trùng/.test(await text('#msg')), 'trùng: ' + await text('#msg'));
  assert.equal((await names()).length, 3);
  // mỗi dòng có đủ loại + giờ (hình không có giờ)
  const row = await page.evaluate(() => [...document.querySelectorAll('#items li')].map(li => [li.querySelector('.nm').textContent, li.querySelector('.tp').textContent]));
  assert.deepEqual(row.find(r => r[0] === 'hoa hồng'), ['hoa hồng', 'Hình ảnh']); assert.deepEqual(row.find(r => r[0] === 'Cô dâu vào'), ['Cô dâu vào', 'Video']);

  // 3) nhóm: tạo → thêm vào nhóm đang chọn; trùng tên bị báo; đổi tên; đếm
  await page.click('#groupNew'); await wait(40); assert.ok(await vis('#newGroupRow'));
  await page.fill('#newGroupName', 'Đám cưới'); await page.click('#newGroupOk'); await idle();
  assert.deepEqual(await groupsText(), ['Tất cả:3', 'Chưa nhóm:3', 'Đám cưới:0'], 'nhóm mới + được chọn sẵn');
  assert.equal(await page.evaluate(() => document.querySelector('#groups .g[aria-current=true] .gn').textContent), 'Đám cưới');
  state.picks.push([D]); await page.click('#add'); await page.click('#addFiles'); await idle();   // đang đứng trong nhóm → mục mới vào nhóm đó
  assert.deepEqual(await names(), ['Biển xanh']); assert.deepEqual(await groupsText(), ['Tất cả:4', 'Chưa nhóm:3', 'Đám cưới:1']);
  await page.click('#groupNew'); await page.fill('#newGroupName', 'đám cưới'); await page.press('#newGroupName', 'Enter'); await wait(120);
  assert.ok(/Đã có nhóm tên này/.test(await text('#msg')), 'trùng tên nhóm (không phân biệt hoa/thường)');
  await page.press('#newGroupName', 'Escape'); await wait(60); assert.equal(await vis('#newGroupRow'), false, 'Esc đóng ô tạo nhóm, không đóng cửa sổ');
  assert.equal(await page.evaluate(() => window.__closed), 0);
  await page.click('#groups .g[data-gid] .ren'); await wait(60);
  await page.fill('#groups .gren', 'Lễ cưới'); await page.press('#groups .gren', 'Enter'); await idle();
  assert.deepEqual(await groupsText(), ['Tất cả:4', 'Chưa nhóm:3', 'Lễ cưới:1'], 'đổi tên nhóm');

  // 4) lọc: «Tất cả» + tìm không dấu + loại + sắp theo tên
  await page.click('#groups .gn[data-g=all]'); await idle(); assert.equal((await names()).length, 4);
  await page.fill('#q', 'co dau'); await idle(); assert.deepEqual(await names(), ['Cô dâu vào'], 'tìm không dấu');
  assert.ok(/1 mục khớp/.test(await text('#count')));
  await page.fill('#q', 'khong co gi'); await idle(); assert.equal((await names()).length, 0); assert.ok(await vis('#empty') && /Không có mục nào khớp/.test(await text('#empty')));
  await page.fill('#q', ''); await idle();
  await page.selectOption('#type', 'image'); await idle(); assert.deepEqual(await names(), ['hoa hồng'], 'lọc hình ảnh');
  await page.selectOption('#type', 'video'); await idle(); assert.equal((await names()).length, 3, 'lọc video');
  await page.selectOption('#type', 'all'); await page.click('#sort'); await idle();
  assert.equal(await page.getAttribute('#sort', 'aria-pressed'), 'true');
  const sorted = await names(); assert.deepEqual(sorted, [...sorted].sort((x, y) => x.localeCompare(y, 'vi', { numeric: true, sensitivity: 'base' })), 'sắp theo tên A–Z');
  await page.click('#sort'); await idle();
  await page.click('#groups .gn[data-g=none]'); await idle(); assert.equal((await names()).length, 3, '«Chưa nhóm»');

  // 5) chọn nhiều: bấm, Ctrl, Shift, Ctrl+A
  await page.click('#groups .gn[data-g=all]'); await idle();
  const li = i => `#items li:nth-child(${i})`, selected = () => page.evaluate(() => [...document.querySelectorAll('#items li[aria-selected=true]')].length);
  await page.click(li(1)); assert.equal(await selected(), 1); await page.click(li(3), { modifiers: ['Control'] }); assert.equal(await selected(), 2);
  await page.click(li(1), { modifiers: ['Shift'] }); assert.equal(await selected(), 3, 'Shift từ mục chọn cuối (3) tới 1 → dải 1..3');
  await page.click(li(2)); await page.click(li(4), { modifiers: ['Shift'] }); assert.equal(await selected(), 3, 'Shift: dải 2..4');
  assert.ok(/Đã chọn 3/.test(await text('#selCount')));
  await page.click('#items li:nth-child(1)'); await page.keyboard.press('Control+a'); assert.equal(await selected(), 4, 'Ctrl+A chọn hết');

  // 6) xoá nhóm: bấm hai lần; mục trong nhóm KHÔNG mất, về «Chưa nhóm»
  const delBtn = '#groups .g[data-gid] .del';
  await page.click(delBtn); await wait(60); assert.equal(await text(delBtn), 'Xoá?', 'lần 1 chỉ «lên cò»'); assert.equal((await groupsText()).length, 3, 'nhóm còn nguyên');
  await wait(3200); assert.equal(await text(delBtn), '✕', 'tự rút lại sau 3 giây');
  await page.click(delBtn); await page.click(delBtn); await idle();
  assert.deepEqual(await groupsText(), ['Tất cả:4', 'Chưa nhóm:4'], 'xoá nhóm: mục còn, về Chưa nhóm'); assert.ok(/1 mục về «Chưa nhóm»/.test(await text('#msg')), await text('#msg'));

  // 7) file mất + tìm lại theo tên trong thư mục khác
  const moved = path.join(root, 'DaChuyen'); fs.mkdirSync(moved); fs.renameSync(B, path.join(moved, 'Nhẫn cưới.webm'));
  await page.click('#q'); await page.fill('#q', ' '); await page.fill('#q', ''); await idle();   // tải lại danh sách để kiểm file
  assert.ok(await vis('#relink'), 'có file mất thì hiện «Tìm lại file mất…»');
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('#items li')].filter(l => l.querySelector('.miss').textContent === 'Mất file').length), 1, 'đúng 1 dòng «Mất file»');
  await page.click('#relink'); await idle(); assert.equal(await text('#msg'), '', 'huỷ hộp chọn thư mục thì không báo gì');
  state.pickDir = moved; await page.click('#relink'); await idle();
  assert.ok(/Tìm lại được 1 file/.test(await text('#msg')), await text('#msg')); assert.equal(await vis('#relink'), false, 'tìm lại xong thì ẩn nút');

  // 8) thêm cả thư mục (dò thư mục con) + phân trang «Xem thêm…»
  state.picks.push([path.join(root, 'Lễ')]); await page.click('#add'); await page.click('#addFolder'); await idle();
  assert.ok(/Đã thêm 3 mục/.test(await text('#msg')), 'thư mục Lễ có 3 file (cả thư mục con): ' + await text('#msg'));
  const big = path.join(root, 'big'); fs.mkdirSync(big); for (let i = 0; i < 450; i++) fs.writeFileSync(path.join(big, 'clip ' + String(i).padStart(3, '0') + '.mp4'), 'x');
  state.picks.push([big]); await page.click('#add'); await page.click('#addFolder'); await wait(900);
  assert.equal((await names()).length, 400, 'trang đầu 400 mục'); assert.ok(await vis('#more') && /còn 57/.test(await text('#more')), 'nút Xem thêm: ' + await text('#more'));
  await page.click('#more'); await idle(); assert.equal((await names()).length, 457, 'tải nốt'); assert.equal(await vis('#more'), false);
  assert.ok(/457 mục/.test(await text('#count')) && /kho có 457\//.test(await text('#count')));

  // 9) đồng bộ: kho đổi từ nơi khác (sự kiện medialib) → danh sách tự tải lại
  ctl.remove([...ctl.view({ limit: 5 }).items.map(i => i.id)]); await page.evaluate(() => window.__emit('medialib', {})); await idle();
  assert.ok(/452 mục/.test(await text('#count')), 'tải lại khi nhận sự kiện kho đổi: ' + await text('#count')); assert.equal((await names()).length, 400, 'tải lại về trang đầu');

  // 10) chữ lạ không chạy thành HTML
  ctl.addSpec({ type: 'color', color: '#ff0000', name: '<img src=x onerror="window.__xss=1"><b>đỏ</b>' }); await page.evaluate(() => window.__emit('medialib', {})); await page.fill('#q', 'img'); await idle();
  assert.equal(await page.evaluate(() => window.__xss), undefined, 'không chạy mã trong tên'); assert.equal(await page.evaluate(() => document.querySelectorAll('#items img').length), 0, 'không dựng thẻ img từ tên');
  assert.ok((await names())[0].includes('<img'), 'tên hiện đúng như chữ'); await page.fill('#q', ''); await idle();

  // 10b) U10.2c-1: chuột phải (đổi tên · đưa vào nhóm · xoá khỏi thư viện bấm hai lần), phím Delete, thả file từ Explorer
  const F = mk('Biển/Biển xanh.mp4'); ctl.addPaths([F]); await page.evaluate(() => window.__emit('medialib', {}));
  await page.click('#groups .gn[data-g=all]'); await page.fill('#q', 'Biển'); await idle();
  assert.deepEqual(await names(), ['Biển xanh']);
  await page.click('#groupNew'); await page.fill('#newGroupName', 'Nhóm thử'); await page.click('#newGroupOk'); await idle();
  await page.click('#groups .gn[data-g=all]'); await page.fill('#q', 'Biển'); await idle();
  await page.click(li(1), { button: 'right' }); await wait(60);
  assert.ok(await vis('#ctx'), 'chuột phải mở menu'); assert.equal(await selected(), 1, 'chuột phải chọn luôn mục');
  const ctxTexts = () => page.evaluate(() => [...document.querySelectorAll('#ctx button')].map(b => b.textContent));
  assert.ok((await ctxTexts()).includes('Đổi tên…') && (await ctxTexts()).includes('Nhóm thử') && (await ctxTexts()).includes('Chưa nhóm'), 'menu có đổi tên + nhóm: ' + (await ctxTexts()).join('|'));
  await page.click('#ctx button:text-is("Nhóm thử")'); await idle(); assert.equal(await vis('#ctx'), false);
  assert.ok(/Đã chuyển 1 mục sang «Nhóm thử»/.test(await text('#msg')), await text('#msg'));
  assert.equal(await page.evaluate(() => document.querySelector('#items li .gr').textContent), 'Nhóm thử', 'cột nhóm cập nhật');
  await page.click(li(1), { button: 'right' }); await page.click('#ctx button:text-is("Đổi tên…")'); await wait(60);
  await page.fill('#ctx input', 'Biển đêm'); await page.press('#ctx input', 'Enter'); await idle(); assert.equal(await vis('#ctx'), false);
  await page.fill('#q', 'Biển đêm'); await idle(); assert.deepEqual(await names(), ['Biển đêm'], 'đổi tên');
  await page.click(li(1), { button: 'right' }); await page.keyboard.press('Escape'); await wait(60);
  assert.equal(await vis('#ctx'), false, 'Esc đóng menu'); assert.equal(await page.evaluate(() => window.__closed), 0, 'Esc đóng menu không đóng cửa sổ');
  await page.click(li(1), { button: 'right' }); const rmSel = '#ctx button:last-of-type';
  await page.click(rmSel); await wait(60); assert.ok(await vis('#ctx'), 'lần 1 chỉ lên cò'); assert.ok(/lần nữa/.test(await text(rmSel)));
  assert.equal((await names()).length, 1, 'chưa xoá');
  await page.click(rmSel); await idle(); assert.equal((await names()).length, 0, 'xoá khỏi thư viện'); assert.ok(fs.existsSync(F), 'file thật KHÔNG bị xoá');
  assert.ok(/Đã bỏ 1 mục/.test(await text('#msg')));
  // phím Delete mở menu xoá cho mục đã chọn
  ctl.addPaths([mk('Hoa/hoa sen.png')]); await page.evaluate(() => window.__emit('medialib', {}));
  await page.fill('#q', 'hoa sen'); await idle(); await page.click(li(1)); await page.keyboard.press('Delete'); await wait(60); assert.ok(await vis('#ctx'), 'Delete mở menu'); await page.keyboard.press('Escape'); await wait(40);
  // thả file từ Explorer (vào nhóm đang chọn)
  const E1 = mk('Thả/tiệc tối.mp4'); await page.fill('#q', ''); await page.click('#groups .g[data-gid] .gn'); await idle();
  const gname = await page.evaluate(() => document.querySelector('#groups .g[aria-current=true] .gn').textContent); assert.equal(gname, 'Nhóm thử');
  await page.evaluate(p => { window.__paths['tiệc tối.mp4'] = p; const dt = new DataTransfer(); dt.items.add(new File(['x'], 'tiệc tối.mp4')); const t = document.getElementById('content'); t.dispatchEvent(new DragEvent('dragenter', { dataTransfer: dt, bubbles: true, cancelable: true })); window.__dropCls = t.classList.contains('drop'); t.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }, E1);
  await idle(); assert.equal(await page.evaluate(() => window.__dropCls), true, 'viền gợi ý khi kéo vào'); assert.equal(await vis('#content.drop'), false, 'hết viền sau khi thả');
  assert.deepEqual(await names(), ['tiệc tối'], 'thả file vào nhóm đang chọn'); assert.ok(/Đã thêm 1 mục/.test(await text('#msg')));
  await page.click('#groups .gn[data-g=all]'); await page.fill('#q', ''); await idle();

  // 10c) U10.2c-2: ảnh thu nhỏ — vẽ lần lượt, lưu JPEG, hiện ở cột đầu; mục lỗi chỉ thử một lần; mục mất file không bị hỏi; mở lại không vẽ lại
  const TA = mk('Thumb/ảnh một.png'), TB = mk('Thumb/ảnh hai.png'), TC = mk('Thumb/ảnh hỏng.png'), TM = mk('Thumb/ảnh mất.png'), TX = ['x1', 'x2', 'x3'].map(n => mk('Thumb/ảnh ' + n + '.png'));   // TX: hàng đợi dài hơn để bắt lỗi chạy song song
  ctl.addPaths([TA, TB, TC, TM, ...TX]); fs.unlinkSync(TM);
  const idOf = q => ctl.view({ q }).items[0].id;
  const idA = idOf('anh mot'), idB = idOf('anh hai'), idC = idOf('anh hong'), idM = idOf('anh mat');
  state.mediaLog.length = 0; state.saved.length = 0; state.maxFlight = 0;
  await page.fill('#q', 'ảnh'); await wait(350); await page.evaluate(() => window.__emit('medialib', {}));
  for (let k = 0; k < 3; k++) { await wait(30); await page.evaluate(() => window.__emit('medialib', {})); }   // kho đổi liên tục khi hàng đợi còn dài (bắt lỗi chạy song song)
  await wait(1900);
  const idX = ['x1', 'x2', 'x3'].map(n => idOf('anh ' + n));
  const hasImg = id => page.evaluate(i => { const im = document.querySelector('#items li[data-id="' + i + '"] .ic img'); return im ? im.getAttribute('src').slice(0, 23) : ''; }, id);
  assert.equal(await hasImg(idA), 'data:image/jpeg;base64,', 'ảnh một có ảnh thu nhỏ JPEG');
  assert.equal(await hasImg(idB), 'data:image/jpeg;base64,', 'ảnh hai có ảnh thu nhỏ JPEG');
  assert.equal(await hasImg(idC), '', 'ảnh hỏng: không vẽ được thì giữ biểu tượng loại');
  assert.equal(await page.evaluate(i => document.querySelector('#items li[data-id="' + i + '"] .ic').textContent, idC), '🖼', 'vẫn hiện biểu tượng');
  assert.equal(state.thumb[idA].slice(23, 27), '/9j/', 'gửi lên main đúng JPEG (FFD8FF)');
  assert.deepEqual(state.saved.slice().sort(), [idA, idB, ...idX].sort(), 'chỉ lưu ảnh vẽ được (mỗi ảnh đúng một lần)');
  assert.equal(state.maxFlight, 1, 'vẽ lần lượt từng mục (không chạy song song)');
  assert.ok(!state.mediaLog.includes(idM), 'mục mất file không bị xin nguồn để vẽ');
  assert.equal(state.mediaLog.filter(x => x === idC).length, 1, 'mục lỗi chỉ thử một lần');
  const sz = await page.evaluate(id => { const r = document.querySelector('#items li[data-id="' + id + '"] .ic').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }, idA);
  assert.deepEqual(sz, [64, 36], 'khung ảnh 64×36 (16:9)');
  await page.evaluate(() => window.__emit('medialib', {})); await wait(600);   // kho đổi: tải lại danh sách nhưng không thử lại mục lỗi, không vẽ lại mục đã có
  assert.equal(state.mediaLog.filter(x => x === idC).length, 1, 'tải lại: mục lỗi không thử lại'); assert.equal(state.saved.length, 5, 'tải lại: không vẽ lại');
  assert.equal(await hasImg(idA), 'data:image/jpeg;base64,', 'tải lại vẫn thấy ảnh');
  await page.goto(url); await wait(700); await page.fill('#q', 'ảnh'); await idle();   // mở lại cửa sổ: ảnh lấy từ máy (mlThumbs), không vẽ lại
  assert.equal(await hasImg(idA), 'data:image/jpeg;base64,', 'mở lại vẫn thấy ảnh'); assert.equal(state.saved.length, 5, 'mở lại: không vẽ lại ảnh đã có');
  assert.equal(state.mediaLog.filter(x => x === idA).length, 1, 'mở lại: không xin nguồn của mục đã có ảnh');
  // lệnh lạ từ main không làm hỏng giao diện: ảnh báo về id không có trong danh sách
  await page.evaluate(() => { window.__emit('ml-thumb', { id: 'mZZZZZZ', url: 'data:image/jpeg;base64,/9j/' }); window.__emit('ml-thumb', null); window.__emit('ml-thumb', { id: 5, url: 6 }); });
  await page.fill('#q', ''); await idle();

  // 10d) U10.2c-3a: kéo mục ra khỏi cửa sổ (thả vào ô lưới ở cửa sổ chính): chỉ mang ID (text/x-medialib), mục mất file/màu đơn sắc không kéo được, kéo mục đang chọn thì mang cả nhóm đang chọn theo thứ tự danh sách
  assert.equal(ctl.addSpec({ type: 'color', color: '#ff8800', name: 'ảnh cam sáng' }).reason, null); await page.evaluate(() => window.__emit('medialib', {})); await idle();
  await page.fill('#q', 'ảnh'); await wait(350); await idle();
  const idColor = idOf('anh cam sang');
  const liSel = id => '#items li[data-id="' + id + '"]';
  const dragOf = id => page.evaluate(i => { const el = document.querySelector('#items li[data-id="' + i + '"]'); const dt = new DataTransfer(); const ev = new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }); el.dispatchEvent(ev); return { draggable: el.draggable, prevented: ev.defaultPrevented, data: dt.getData('text/x-medialib'), effect: dt.effectAllowed, plain: dt.getData('text/plain'), files: dt.types.includes('Files') }; }, id);
  const callsBefore = state.calls.length;
  let dg = await dragOf(idA);
  assert.equal(dg.draggable, true, 'mục video/hình còn file thì kéo được');
  assert.deepEqual(JSON.parse(dg.data), [idA], 'chưa chọn gì: chỉ mang mục đang kéo'); assert.equal(dg.plain, '', 'không gửi chữ thường (tránh thả chữ vào ô nhập)'); assert.equal(dg.files, false, 'không giả file Explorer');
  assert.ok(!dg.data.includes(root) && !dg.data.includes('.png'), 'chỉ mang ID, không mang đường dẫn file');
  assert.equal((await dragOf(idM)).draggable, false, 'mục mất file không kéo được'); assert.equal((await dragOf(idColor)).draggable, false, 'màu đơn sắc chưa vào lưới được: không kéo');
  assert.equal((await dragOf(idM)).data, '', 'mục không kéo được thì không mang dữ liệu');
  await page.click(liSel(idB)); await page.click(liSel(idA), { modifiers: ['Control'] }); await page.click(liSel(idColor), { modifiers: ['Control'] }); await page.click(liSel(idM), { modifiers: ['Control'] });
  dg = await dragOf(idB);
  const order = await page.evaluate(() => [...document.querySelectorAll('#items li')].map(l => l.dataset.id));
  assert.deepEqual(JSON.parse(dg.data), order.filter(x => x === idA || x === idB), 'kéo mục đang chọn: mang cả nhóm đang chọn (bỏ mục mất/màu), đúng thứ tự danh sách');
  await page.click(liSel(idA)); dg = await dragOf(idB);
  assert.deepEqual(JSON.parse(dg.data), [idB], 'kéo mục KHÔNG nằm trong vùng chọn: chỉ mang riêng mục đó');
  assert.equal(state.calls.length, callsBefore, 'kéo không gọi lệnh nào của main (main chỉ được gọi khi thả ở cửa sổ chính)');
  await page.fill('#q', ''); await idle();

  // 10e) U10.2c-3b: chuột phải 1 mục → «Cài đặt nguồn…» (chỉ gửi ID mục; mục mất file/màu đơn sắc thì mờ; chọn nhiều mục thì không có; báo lý do khi main từ chối)
  const csBtn = '#ctx button:text-is("Cài đặt nguồn…")';
  await page.fill('#q', 'ảnh'); await wait(350); await idle(); await page.click(liSel(idA), { button: 'right' });
  assert.equal(await page.locator(csBtn).count(), 1, 'menu có «Cài đặt nguồn…»'); assert.equal(await page.$eval(csBtn, b => b.disabled), false, 'video còn file: bấm được');
  const n10 = state.calls.length; await page.click(csBtn); await wait(120);
  const cs1 = state.calls.slice(n10).filter(c => c[0] === 'mlClipSrc'); assert.equal(cs1.length, 1); assert.deepEqual(cs1[0][1], [idA], 'chỉ gửi id mục (không đường dẫn)');
  assert.equal(await vis('#ctx'), false, 'menu đóng sau khi bấm'); assert.ok(/Đã mở «Cài đặt nguồn»/.test(await text('#msg')), 'báo: ' + await text('#msg'));
  for (const [reason, re] of [['NOCLIP', /chưa có clip nào trong lưới/], ['MISSING', /mất file/], ['UNSUPPORTED', /chưa dùng được/], ['UNKNOWN', /không còn trong thư viện/], ['NOWIN', /Không mở được cửa sổ chính/]]) {
    state.csReason = reason; await page.click(liSel(idA), { button: 'right' }); await page.click(csBtn); await wait(100);
    assert.ok(re.test(await text('#msg')), reason + ' -> ' + await text('#msg'));
  }
  state.csReason = null;
  await page.click(liSel(idM), { button: 'right' }); assert.equal(await page.$eval(csBtn, b => b.disabled), true, 'mục mất file: mờ'); const n11 = state.calls.length; await page.click(csBtn, { force: true }).catch(() => {}); await wait(60); assert.equal(state.calls.slice(n11).filter(c => c[0] === 'mlClipSrc').length, 0, 'nút mờ không gọi main'); await page.keyboard.press('Escape');
  await page.click(liSel(idColor), { button: 'right' }); assert.equal(await page.$eval(csBtn, b => b.disabled), true, 'màu đơn sắc: mờ'); await page.keyboard.press('Escape');
  await page.click(liSel(idB)); await page.click(liSel(idA), { modifiers: ['Control'] }); await page.click(liSel(idA), { button: 'right' });
  assert.equal(await page.locator(csBtn).count(), 0, 'chọn nhiều mục: không có «Cài đặt nguồn…»'); await page.keyboard.press('Escape'); await page.click(liSel(idA));
  await page.click(liSel(idM), { button: 'right' }); await page.keyboard.press('ArrowDown'); assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Chưa nhóm', 'mũi tên nhảy qua nút mờ sang mục kế dùng được'); await page.keyboard.press('Escape');
  await page.fill('#q', ''); await idle();

  // 11) bố cục: không tràn ngang ở 1020×660 và 760×480
  for (const [w, h] of [[1020, 660], [760, 480]]) {
    await page.setViewportSize({ width: w, height: h }); await wait(120);
    const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, bw: document.body.scrollWidth, items: (() => { const u = document.getElementById('items'); return u.scrollWidth <= u.clientWidth + 1; })() }));
    assert.ok(m.sw <= m.cw + 1 && m.bw <= m.cw + 1, 'không tràn ngang ở ' + w + '×' + h + ': ' + JSON.stringify(m)); assert.ok(m.items, 'danh sách không cuộn ngang ở ' + w);
  }

  // 12) Esc / Xong đóng; rời FULL/SMIX (sang KARAOKE) thì đóng; ở KARAOKE mở lên cũng tự đóng
  await page.evaluate(() => { window.__closed = 0; });
  await page.click('#add'); await page.keyboard.press('Escape'); await wait(60); assert.equal(await vis('#addMenu'), false, 'Esc đóng menu Thêm trước'); assert.equal(await page.evaluate(() => window.__closed), 0, 'Esc đầu chỉ đóng menu');
  await page.click('#items li:nth-child(1)'); await page.keyboard.press('Escape'); await wait(60); assert.equal(await page.evaluate(() => window.__closed), 1, 'Esc đóng cửa sổ');
  await page.click('#bDone'); await wait(60); assert.equal(await page.evaluate(() => window.__closed), 2, 'Xong đóng cửa sổ');
  await page.evaluate(() => window.__emit('mode', 'SMIX')); await wait(40); assert.equal(await page.evaluate(() => window.__closed), 2, 'đổi sang SMIX thì giữ');
  await page.evaluate(() => window.__emit('mode', 'KARAOKE')); await wait(40); assert.equal(await page.evaluate(() => window.__closed), 3, 'sang KARAOKE thì đóng');
  const before = state.calls.length; state.mode = 'KARAOKE'; await page.goto(url); await idle(); assert.ok(await page.evaluate(() => window.__closed) >= 1, 'mở ở KARAOKE thì tự đóng');
  assert.deepEqual(state.calls.slice(before).filter(c => c[0] !== 'getMode').map(c => c[0]), [], 'KARAOKE: mở lên chỉ hỏi chế độ rồi tự đóng, không đọc/ghi kho');

  // 13) chỉ gọi các lệnh cho phép (R3): không có lệnh nào đụng nhạc/mixer/Output
  const used = [...new Set(state.calls.map(c => c[0]))];
  for (const m of used) assert.ok(['getMode', 'mlView', 'mlPick', 'mlAddCam', 'mlGroupAdd', 'mlGroupRename', 'mlGroupRemove', 'mlRelink', 'mlAddPaths', 'mlUpdate', 'mlSetGroup', 'mlRemove', 'mlThumbs', 'mlMedia', 'mlSaveThumb', 'mlClipSrc'].includes(m), 'lệnh lạ: ' + m);
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close(); fs.rmSync(root, { recursive: true, force: true });
  console.log('U10.2b cửa sổ Thư viện Video & Nhóm (trống · thêm file/thư mục vào nhóm đang chọn · tìm không dấu · lọc loại · sắp tên · nhóm tạo/đổi tên/xoá hai lần · chọn nhiều · file mất + tìm lại · phân trang · đồng bộ · KARAOKE đóng · không tràn): đạt');
})().catch(e => { console.error(e); process.exit(1); });

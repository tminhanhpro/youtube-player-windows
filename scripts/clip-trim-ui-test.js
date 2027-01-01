'use strict';
// U10.3c (Chromium thật + main/clips.js THẬT làm bộ não giả + file .webm dài 8 giây dựng bằng ffmpeg) — tab «Cắt đầu–cuối» của hộp ⚙ Cài đặt nguồn:
//  • logic thuần của core khớp main/cliptrim.js (chuẩn hoá, ô giờ) trên hàng nghìn tổ hợp; luật điểm vào/ra (vào bị chặn ngay trước ra, ra ≥ vào + 0,1, ra ≥ độ dài = tới hết);
//  • tab chỉ có ở clip VIDEO (nền động không có); đo độ dài clip → «Độ dài clip: 0:08.0», thanh trượt 0..8;
//  • kéo nhiều bước chỉ gửi MỘT lần giá trị cuối; gõ giờ «1:23.5» / «83,5» hợp lệ, sai dạng thì báo và giữ giá trị cũ; điểm ra trống = tới hết;
//  • ↺ từng mục, «Bỏ cắt» gỡ khoá `trim`; đổi tab / đóng hộp khi đang kéo vẫn lưu; clip đang ở Preview thì nạp lại một lần.
// Máy không có ffmpeg: phần giao diện ghi chú và bỏ qua (phần logic thuần vẫn chạy).
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert'), { spawnSync } = require('child_process');
const { chromium } = require('playwright');
const { Clips } = require('../main/clips');
const T = require('../main/cliptrim');
const Core = require('../renderer/clipsrc-core');

// --- 1) logic thuần của core so với main (cùng một luật)
const rnd = () => { const k = Math.random(); return k < 0.1 ? undefined : k < 0.15 ? '' : k < 0.2 ? 'x' : k < 0.25 ? -5 : Math.round(Math.random() * 400) / 10 - 5; };
for (let i = 0; i < 4000; i++) {
  const raw = { in: rnd(), out: rnd() }, D = Math.random() < 0.3 ? 0 : Math.round(Math.random() * 600) / 10;
  assert.deepEqual(Core.trimNorm(raw, D), T.normTrim(raw, D), JSON.stringify([raw, D]));
  assert.deepEqual(Core.trimVal({ trim: raw }, D), T.normTrim(raw, D));
  const L = T.length(raw, D); assert.equal(Core.trimLen(raw, D), L, 'độ dài một vòng ' + JSON.stringify([raw, D]));
}
for (const bad of [null, 'lạ', [], 5, undefined]) assert.deepEqual(Core.trimNorm(bad), { in: 0, out: 0 });
for (const s of ['1:23.5', '83.5', '83,5', '1:02:03', '0', '', ' ', 'abc', '1:2:3:4', '-3', '1:75', '12.', '.5', 5, -1, NaN, null]) assert.equal(Core.parseTime(s), T.parseTime(s), 'parseTime ' + JSON.stringify(s));
for (const n of [0, 0.04, 0.05, 1, 59.94, 59.96, 83.5, 600, 3599.9, 3600, 7322.3, -1, NaN]) assert.equal(Core.trimText(n), T.fmtTime(n), 'fmtTime ' + n);
assert.deepEqual(Core.trimSet({ in: 2, out: 10 }, 'in', 20, 60), { in: 9.9, out: 10 }, 'điểm vào bị chặn ngay trước điểm ra');
assert.deepEqual(Core.trimSet({ in: 5, out: 0 }, 'out', 3, 60), { in: 5, out: 5.1 }, 'điểm ra không nhỏ hơn vào + 0,1');
assert.deepEqual(Core.trimSet({ in: 5, out: 9 }, 'out', 60, 60), { in: 5, out: 0 }, 'điểm ra tới cuối clip = tới hết');
assert.deepEqual(Core.trimSet({ in: 5, out: 9 }, 'out', 0, 60), { in: 5, out: 0 }, 'ra = 0 = tới hết');
assert.deepEqual(Core.trimSet({}, 'in', 99, 8), { in: 7.9, out: 0 }, 'điểm vào không vượt độ dài − 0,1');
assert.deepEqual(Core.trimSet({ in: 1, out: 2 }, 'in', 'x', 8), { in: 1, out: 2 }, 'giá trị lạ: giữ nguyên'); assert.deepEqual(Core.trimSet({ in: 1 }, 'zzz', 3, 8), { in: 1, out: 0 });
assert.equal(Core.trimOutText({ out: 0 }), 'Hết clip'); assert.equal(Core.trimOutText({ out: 83.5 }), '1:23.5');
assert.equal(Core.trimIsDefault({}), true); assert.equal(Core.trimIsDefault({ trim: { in: 1 } }), false);
assert.equal(Core.trimPatch({ in: 1, out: 2 }, []), null); assert.deepEqual(Core.trimPatch({ in: 1, out: 2 }, ['in', 'zzz']), { trim: { in: 1 } }); assert.deepEqual(Core.trimPatch({ in: 0, out: 0 }, ['in', 'out']), { trim: { in: 0, out: 0 } });
assert.equal(Core.fieldsFor({ type: 'local' }).trim, true); for (const t of ['image', 'fx', 'tpl']) assert.equal(Core.fieldsFor({ type: t }).trim, false, t);

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cliptrimui-'));
  const file = path.join(dir, 'tam.webm');
  const ff = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=duration=8:size=160x90:rate=15', '-c:v', 'libvpx', '-b:v', '300k', '-g', '15', '-an', file]);
  if (ff.status !== 0 || !fs.existsSync(file)) { console.log('clip-trim-ui-test: logic thuần OK; phần giao diện BỎ QUA (máy kiểm không có ffmpeg/libvpx để dựng video thử)'); return; }
  const url = 'file://' + file.replace(/\\/g, '/');
  const file2 = path.join(dir, 'hai.webm'); fs.copyFileSync(file, file2);
  const m = {}; const clips = new Clips({ get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } });
  const tabId = clips.list().tabs[0].id;
  clips.clipSet(tabId, 0, { type: 'local', file, name: 'Clip video' });
  clips.clipSet(tabId, 1, { type: 'local', file: file2, name: 'Clip hai' });
  clips.clipSet(tabId, 2, { type: 'fx', fxId: 'wave', name: 'Nền sóng' });

  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e)));
  const calls = [];
  const push = () => page.evaluate(d => window.__emit('clips-list', d), clips.list()).catch(() => {});
  await page.exposeFunction('__main', async (mm, a) => {
    calls.push([mm, a]);
    switch (mm) {
      case 'clipsList': return clips.list();
      case 'getLedDrawer': return true;
      case 'setLedDrawer': return a[0] === true;
      case 'clipUpdate': { const r = clips.clipUpdate(a[0], a[1], a[2]); if (r.clip) await push(); return r; }
      case 'clipMedia': return { url, kind: 'video' };
      case 'clipTake': return true;
      default: return null;
    }
  });
  await page.addInitScript(() => {
    const handlers = {};
    window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    const own = ['clipsList', 'getLedDrawer', 'setLedDrawer', 'clipUpdate', 'clipTake', 'clipMedia'];
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {}, pathFor: () => '',
      call: async (mm, a) => {
        if (mm === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (mm === 'getMode') return 'FULL';
        if (mm === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        if (mm === 'sfxList' || mm === 'dlIds') return [];
        if (own.includes(mm)) return window.__main(mm, a || []);
        return null;
      }
    };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
  const wait = ms => page.waitForTimeout(ms);
  const cell = i => page.locator('#clipGrid [data-slot="' + i + '"]');
  const vis = sel => page.locator(sel).isVisible();
  const clipNow = i => clips.list().tabs[0].slots[i];
  const updates = () => calls.filter(c => c[0] === 'clipUpdate').map(c => c[1][2]);
  const trUpdates = () => updates().filter(p => 'trim' in p);
  const previewTakes = () => calls.filter(c => c[0] === 'clipTake' && c[1][1] === 'preview').map(c => c[1][0]);
  const drag = (k, vals) => page.evaluate(([k, vals]) => { const r = document.getElementById('csTr_' + k); for (const v of vals) { r.value = String(v); r.dispatchEvent(new Event('input', { bubbles: true })); } }, [k, vals]);
  const typeIn = async (k, text) => { const t = page.locator('#csTrT_' + k); await t.fill(text); await t.press('Enter'); };
  const txt = k => page.locator('#csTrT_' + k).inputValue();
  const rng = k => page.locator('#csTr_' + k).inputValue();
  const len = () => page.locator('#csTrLen').textContent();
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1);
  const openTrim = async i => { await cell(i).locator('.csrc').click(); await wait(150); await page.click('.cs-tab[data-tab="trim"]'); await wait(100); };

  await wait(200);
  // 2) tab chỉ có ở clip video; nền động không có
  await cell(2).locator('.csrc').click(); await wait(150);
  assert.deepEqual(await page.locator('.clipsrc .cs-tab').allTextContents(), ['Chung', 'Màu sắc', 'Vị trí & cắt', 'Phát kèm'], 'nền động: không có tab cắt đầu–cuối');
  await page.keyboard.press('Escape'); await wait(100);
  await cell(0).locator('.csrc').click(); await wait(150);
  assert.deepEqual(await page.locator('.clipsrc .cs-tab').allTextContents(), ['Chung', 'Màu sắc', 'Vị trí & cắt', 'Tách phông', 'Cắt đầu–cuối', 'Phát kèm']);
  await page.click('.cs-tab[data-tab="trim"]'); await wait(100);
  assert.equal(await page.locator('.cs-tab[aria-selected=true]').getAttribute('data-tab'), 'trim'); assert.equal(await page.locator('#csName').count(), 0, 'không đè tab Chung');

  // 3) đo độ dài clip rồi vẽ lại: «Độ dài clip: 0:08.0», thanh trượt 0..8, mặc định = chưa cắt
  await page.waitForFunction(() => /0:08/.test((document.getElementById('csTrDur') || {}).textContent || ''), null, { timeout: 8000 });
  assert.equal(await page.locator('#csTrDur').textContent(), 'Độ dài clip: 0:08.0');
  for (const k of ['in', 'out']) { const r = page.locator('#csTr_' + k); assert.equal(await r.getAttribute('min'), '0'); assert.ok(Math.abs(Number(await r.getAttribute('max')) - 8) < 0.2, 'max ≈ độ dài clip'); assert.equal(await r.isDisabled(), false); assert.equal(await page.locator('#csTrR_' + k).isDisabled(), true, '↺ ' + k + ' tắt khi mặc định'); }
  assert.equal(await txt('in'), '0:00.0'); assert.equal(await txt('out'), '', 'điểm ra trống = tới hết'); assert.equal(await page.locator('#csTrT_out').getAttribute('placeholder'), 'Hết clip');
  assert.equal(await len(), '0:08.0'); assert.equal(await page.locator('#csTrReset').isDisabled(), true);
  assert.equal(await page.locator('label[for="csTr_in"]').textContent(), 'Điểm vào'); assert.equal(await page.locator('label[for="csTr_out"]').textContent(), 'Điểm ra');
  assert.equal(await overflow(), false, 'không tràn 1920×1080');
  assert.equal(await page.evaluate(() => { const b = document.querySelector('.dlg.clipsrc').getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight && b.right <= innerWidth; }), true, 'hộp nằm gọn trong màn hình');
  assert.equal(await page.evaluate(() => { const t = document.querySelector('.cs-tabs'); return t.scrollWidth <= t.clientWidth + 1; }), true, '6 tab vẫn vừa một hàng');

  // 4) kéo điểm vào nhiều bước: số hiện ngay, chỉ gửi MỘT lần giá trị cuối
  calls.length = 0;
  await drag('in', [1, 2, 3]);
  assert.equal(await txt('in'), '0:03.0', 'số hiện ngay'); assert.equal(await len(), '0:05.0', 'độ dài một vòng cập nhật ngay'); assert.equal(await page.locator('#csTrR_in').isDisabled(), false); assert.equal(await page.locator('#csTrReset').isDisabled(), false);
  await wait(120); assert.equal(trUpdates().length, 0, 'chưa gửi khi còn đang kéo'); await wait(450);
  assert.deepEqual(trUpdates(), [{ trim: { in: 3 } }], 'một lần, giá trị cuối'); assert.deepEqual(clipNow(0).trim, { in: 3 }); assert.equal(await rng('in'), '3', 'thanh giữ vị trí sau khi lưu');

  // 5) gõ giờ: «6.5» → điểm ra 6,5 (lưu cả hai khoá trong clip); dạng «0:07» và «7,2» cũng hiểu
  await typeIn('out', '6.5'); await wait(450);
  assert.deepEqual(clipNow(0).trim, { in: 3, out: 6.5 }); assert.equal(await txt('out'), '0:06.5'); assert.equal(await len(), '0:03.5'); assert.equal(await rng('out'), '6.5');
  await typeIn('out', '0:07'); await wait(450); assert.equal(clipNow(0).trim.out, 7); await typeIn('out', '7,2'); await wait(450); assert.equal(clipNow(0).trim.out, 7.2); assert.equal(await txt('out'), '0:07.2');

  // 6) luật: điểm vào kéo quá điểm ra thì bị chặn ngay (điểm ra đứng yên); điểm ra gõ nhỏ hơn điểm vào thì bị đẩy lên vào + 0,1
  await drag('in', [7.9]); assert.equal(await txt('in'), '0:07.1', 'chặn ngay trước điểm ra (7,2 − 0,1)'); assert.equal(await len(), '0:00.1'); await wait(450);
  assert.deepEqual(clipNow(0).trim, { in: 7.1, out: 7.2 }); assert.deepEqual(trUpdates().slice(-1)[0], { trim: { in: 7.1 } }, 'chỉ khoá đã đổi được gửi: ' + JSON.stringify(trUpdates().slice(-3)));
  await typeIn('out', '1'); await wait(450); assert.deepEqual(clipNow(0).trim, { in: 7.1, out: 7.2 }, 'điểm ra không xuống dưới vào + 0,1'); assert.equal(await txt('out'), '0:07.2');
  await typeIn('in', '1'); await wait(450); assert.deepEqual(clipNow(0).trim, { in: 1, out: 7.2 });

  // 7) gõ sai dạng: báo, giữ giá trị cũ, không gửi gì
  calls.length = 0;
  await typeIn('in', 'abc'); await wait(450);
  assert.equal(await txt('in'), '0:01.0', 'giữ giá trị cũ'); assert.equal(trUpdates().length, 0, 'không gửi gì'); assert.deepEqual(clipNow(0).trim, { in: 1, out: 7.2 });
  assert.equal(await page.evaluate(() => /1:23\.5|phút:giây/.test(document.body.innerText)), true, 'có báo cách gõ giờ');

  // 8) điểm ra gõ trống / lớn hơn độ dài = tới hết (khoá `out` biến mất khỏi clip); ↺ điểm vào về 0 thì khoá `in` cũng biến mất
  await typeIn('out', ''); await wait(450); assert.deepEqual(clipNow(0).trim, { in: 1 }); assert.equal(await txt('out'), ''); assert.equal(await len(), '0:07.0');
  await typeIn('out', '5'); await wait(450); assert.deepEqual(clipNow(0).trim, { in: 1, out: 5 });
  await typeIn('out', '0:30'); await wait(450); assert.deepEqual(clipNow(0).trim, { in: 1 }, 'ra ≥ độ dài clip = tới hết'); assert.equal(await txt('out'), '');
  await page.click('#csTrR_in'); await wait(450); assert.equal('trim' in clipNow(0), false, 'về mặc định hết = gỡ khoá (clip y như cũ, R2)'); assert.equal(await txt('in'), '0:00.0'); assert.equal(await page.locator('#csTrReset').isDisabled(), true);

  // 9) «Bỏ cắt» gỡ cả nhóm một lần
  await drag('in', [2]); await wait(450); await typeIn('out', '6'); await wait(450); assert.deepEqual(clipNow(0).trim, { in: 2, out: 6 });
  await page.click('#csTrReset'); await wait(300);
  assert.equal('trim' in clipNow(0), false); assert.equal(await txt('in'), '0:00.0'); assert.equal(await txt('out'), ''); assert.equal(await page.locator('#csTrReset').isDisabled(), true);
  assert.deepEqual(T.render(clipNow(0)), null);

  // 10) kéo rồi ĐỔI TAB: không mất; kéo rồi ĐÓNG (Esc): không mất; tab Cắt không đè dữ liệu tab khác
  await drag('in', [1.5]); await page.click('.cs-tab[data-tab="mau"]'); await wait(300);
  assert.deepEqual(clipNow(0).trim, { in: 1.5 }, 'đổi tab khi đang kéo vẫn lưu');
  await page.click('.cs-tab[data-tab="trim"]'); await wait(150); assert.equal(await txt('in'), '0:01.5', 'quay lại tab: giữ giá trị'); assert.equal(await rng('in'), '1.5');
  await drag('out', [5]); await page.keyboard.press('Escape'); await wait(300);
  assert.deepEqual(clipNow(0).trim, { in: 1.5, out: 5 }, 'đóng hộp khi đang kéo vẫn lưu'); assert.equal(await vis('.dlg.clipsrc'), false);
  assert.deepEqual(T.render(clipNow(0)), { in: 1.5, out: 5 }, 'bản gửi cho bộ phát (U10.3b) đúng');
  // mở lại: ở tab Chung, vào tab Cắt thấy đúng giá trị đã lưu
  await openTrim(0); assert.equal(await txt('in'), '0:01.5'); assert.equal(await txt('out'), '0:05.0'); assert.equal(await len(), '0:03.5'); await page.keyboard.press('Escape'); await wait(150);

  // 11) Preview: clip đang soi trước thì nạp lại một lần; clip khác thì không; hai clip độc lập
  await page.evaluate(c => window.__emit('mixer', { type: 'preview', clip: { id: c.id, name: c.name } }), clipNow(0)); await wait(100);
  calls.length = 0; await openTrim(0); await drag('in', [2.5]); await wait(450);
  assert.deepEqual(previewTakes(), [clipNow(0).id], 'clip đang soi trước: nạp lại Preview một lần'); await page.keyboard.press('Escape'); await wait(150);
  calls.length = 0; await openTrim(1); await drag('in', [1]); await wait(450);
  assert.deepEqual(previewTakes(), [clipNow(1).id], 'clip không ở Preview: chỉ lên Preview một lần do mở hộp (S5.1)'); assert.deepEqual(clipNow(1).trim, { in: 1 }); assert.deepEqual(clipNow(0).trim, { in: 2.5, out: 5 }, 'hai clip độc lập');
  await page.click('#csDone'); await wait(100);
  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  await browser.close();
  console.log('clip-trim-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });

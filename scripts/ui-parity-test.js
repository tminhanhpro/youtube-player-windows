// S0.3: chấm điểm «giống ảnh mẫu» nhóm A–H (Electron thật, FULL 1920×1080). Chỉ in điểm; thêm --gate để đỏ khi chưa đạt ngưỡng.
// Mục «tay» chưa chấm tự động được nên tính 0 điểm. Nhóm I (18 điểm) chưa đo ở đây.
const path = require('path'), fs = require('fs'), os = require('os');
const { _electron } = require('playwright');
const root = path.join(__dirname, '..'), spec = require('../docs/ui-chuan/ui-parity.json');
(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'sled-'));
  const app = await _electron.launch({ executablePath: require(path.join(root, 'node_modules/electron')), args: [root, '--no-sandbox', '--user-data-dir=' + data] });
  try {
    const win = await app.firstWindow(); await win.waitForSelector('#ledFxBtn', { state: 'visible', timeout: 30000 });
    await win.evaluate(() => window.ytp.call('licenseTrial', []));   // LED FX, soạn mẫu là tính năng Pro (K17/K19): máy mới cài phải bắt đầu dùng thử
    await win.waitForTimeout(1500); await win.evaluate(() => document.getElementById('obRoot')?.remove());
    await app.evaluate(({ BrowserWindow }) => { const x = BrowserWindow.getAllWindows()[0]; x.unmaximize(); x.setContentSize(1920, 1080); });
    await win.evaluate(() => { if (!document.getElementById('ledPrev').offsetParent) document.getElementById('ledToggle').click(); });
    await win.waitForTimeout(1500);
    const got = await win.evaluate(spec => {
      const vis = e => !!e && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().height > 0, out = {};
      for (const [g, d] of Object.entries(spec)) {
        const items = d.vung ? d.vung.map(([ten, sel, x, y, w, h]) => {
          // sel có dấu phẩy = một card gồm nhiều phần tử: đo khung bao chung
          const rs = [...document.querySelectorAll(sel)].filter(vis).map(e => e.getBoundingClientRect());
          const x0 = Math.min(...rs.map(q => q.left)), y0 = Math.min(...rs.map(q => q.top));
          const r = rs.length && { x: x0, y: y0, width: Math.max(...rs.map(q => q.right)) - x0, height: Math.max(...rs.map(q => q.bottom)) - y0 };
          const ok = !!r && Math.abs(r.x - x) <= 77 && Math.abs(r.width - w) <= 77 && Math.abs(r.y - y) <= 43 && Math.abs(r.height - h) <= 43;   // ±4% của 1920×1080
          return { ten, ok, do: r ? [r.x, r.y, r.width, r.height].map(Math.round) : null };
        }) : d.muc.map(m => ({ ten: m.ten, ok: !m.tay && [...document.querySelectorAll(m.sel)].some(e => vis(e) && (!m.chu || e.textContent.includes(m.chu))) }));
        out[g] = { diem: d.diem * items.filter(i => i.ok).length / items.length, toiDa: d.diem, items };
      }
      return out;
    }, spec);
    // Nhóm E: phải mở hộp thoại «Cài đặt nguồn» thật (thêm 1 ảnh thử vào ô đầu) rồi mới chấm được các tab.
    const img = path.join(data, 'mau.png');
    fs.writeFileSync(img, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
    await win.evaluate(async file => { const t = (await window.ytp.call('clipsList')).tabs[0]; await window.ytp.call('clipFill', [t.id, 0, [file]]); }, img);
    await win.waitForTimeout(800);
    await win.evaluate(async () => { const c = (await window.ytp.call('clipsList')).tabs[0].slots[0]; if (c) window.__clipSrc.open(c.id); });
    await win.waitForTimeout(500);
    const tabs = await win.evaluate(muc => muc.map(m => { const e = document.querySelector(m.sel), r = e && e.getBoundingClientRect(); return { ten: m.ten, ok: !!r && r.width > 0 && r.height > 0 }; }), spec.E.muc);
    got.E = { diem: spec.E.diem * tabs.filter(i => i.ok).length / tabs.length, toiDa: spec.E.diem, items: tabs };
    let sum = 0;
    for (const [g, r] of Object.entries(got)) { sum += r.diem; console.log(g, r.diem.toFixed(1) + '/' + r.toiDa, '· đạt:', r.items.filter(i => i.ok).map(i => i.ten).join(', ') || '—'); }
    console.log('TỔNG A–H:', sum.toFixed(1) + '/82');
    if (process.argv.includes('--gate') && (got.A.diem < 16 || got.C.diem < 14)) process.exitCode = 1;
  } finally {
    // đã thêm ảnh vào ô pad nên dự án «chưa lưu»: app.close() sẽ treo ở hộp hỏi lưu -> thoát thẳng app thử (dữ liệu nằm trong thư mục tạm)
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
    await app.close().catch(() => {});
  }
})().catch(e => { console.error(String(e.message || e).split('\n').slice(0, 8).join('\n')); process.exit(1); });

'use strict';
// (công cụ, không nằm trong check) sinh docs/ux-inventory.md từ docs/ux-inventory.json: node scripts/_ux-inventory-md.js
const fs = require('fs'), path = require('path');
const inv = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'ux-inventory.json'), 'utf8')), T = { 0: 'phụ', 1: '1', 2: '2', 3: '3' };
const cell = s => String(s || '').replace(/\|/g, '\\|'), out = ['# Kiểm kê nút & phân tầng giao diện (UX.0)', '',
  '> Sinh tự động từ `docs/ux-inventory.json` (`node scripts/_ux-inventory-md.js`). **Tầng 1** ngoài mặt, dùng lúc đang diễn · **Tầng 2** ngăn "Chuẩn bị" · **Tầng 3** trong Cài đặt · **phụ** = nút đóng/huỷ đi theo hộp cha.',
  '> Bảng là của Claude đề xuất theo thông lệ chạy show; đã chốt 05/12: Template cưới + Map LED ra Tầng 1, Test pattern ở Tầng 2 (giả định). Muốn đổi: nhắn "nút X sang tầng Y".', ''];
const by = (a, f) => a.reduce((m, x) => ((m[f(x)] = m[f(x)] || []).push(x), m), {});
for (const [scope, title] of [['dash', 'Cửa sổ chính (renderer/dashboard.html)'], ['remote', 'Điện thoại (web/index.html)']]) {
  const rows = inv.rows.filter(r => r.scope === scope); out.push('## ' + title, '', 'Tổng: ' + rows.length + ' dòng — Tầng 1: ' + rows.filter(r => r.tier === 1).length + ' · Tầng 2: ' + rows.filter(r => r.tier === 2).length + ' · Tầng 3: ' + rows.filter(r => r.tier === 3).length + ' · phụ: ' + rows.filter(r => r.tier === 0).length, '');
  out.push('| id | Tên hiện tại | Nơi đang đặt | Chế độ | Tầng | Mã lệnh | Ghi chú |', '|---|---|---|---|---|---|---|');
  for (const r of rows) out.push('| `' + r.id + '` | ' + cell(r.label) + ' | ' + cell(r.where) + ' | ' + (r.modes.length === 3 ? 'cả 3' : r.modes.join('+')) + ' | ' + T[r.tier] + ' | ' + (r.cmd ? '`' + r.cmd + '`' : '') + ' | ' + cell(r.note) + ' |');
  out.push('');
  if (scope === 'dash') {
    const dup = Object.entries(by(rows.filter(r => r.cmd && !/^Nút ẩn/.test(r.where)), r => r.cmd)).filter(([, v]) => v.length > 1 && new Set(v.map(x => x.where)).size > 1 && !/^(clip-|tab-)/.test(v[0].cmd) && !/^(vol|mc|fade-music|master-)/.test(v[0].cmd));
    out.push('### Lệnh đang đặt ở nhiều chỗ (cần gộp ở UX.2 / UX.5)', ''); for (const [c, v] of dup) out.push('- `' + c + '`: ' + v.map(x => '`' + x.id + '` (' + x.where + ')').join(' · ')); out.push('');
  }
}
out.push('## Nút sinh bằng mã JS (không có `id` tĩnh, không nằm trong bảng test)', '',
  '- Ô clip trong lưới clip (bấm = đưa lên Preview/LED; chuột phải = menu ô) · tab clip · thẻ lá bài trong Kịch Bản · thẻ bài/hàng đợi/thẻ video kết quả tìm kiếm · nút Hiệu ứng cổ vũ (lưới `fxGrid`) · chip lọc karaoke · mục Danh Mục (`cats`).',
  '- Quy ước phân tầng: ô clip + lá bài + nút cổ vũ = Tầng 1 (ngoài mặt); tab clip/thêm tab = Tầng 2.', '');
fs.writeFileSync(path.join(__dirname, '..', 'docs', 'ux-inventory.md'), out.join('\n'));
console.log('đã sinh docs/ux-inventory.md');

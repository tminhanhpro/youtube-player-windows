'use strict';
/**
 * U12.5 — Bộ sinh mẫu Template cưới: ghép BỐ CỤC × BẢNG MÀU × HOẠ TIẾT (động) × DỊP thành JSON mẫu
 * (cùng định dạng renderer/templates/*.json). Mỗi mẫu sinh ra đều có NỀN ĐỘNG (ambient) + HIỆU ỨNG CHỮ (anim) của U12.4b.
 *
 * Dùng:   node scripts/tpl-gen.js            # in danh sách 12 mẫu thử (không ghi)
 *         node scripts/tpl-gen.js --write    # ghi file vào renderer/templates/ và thêm vào index.json (không đụng mẫu cũ)
 *         node scripts/tpl-gen.js --lot=1 [--write]   # U12.6: lô 1 (20 mẫu Thành Hôn/Tân Hôn); lô 2 (20 mẫu Vu Quy, U12.7); các lô sau --lot=3…
 *         node scripts/tpl-gen.js --all      # (chỉ in) đếm toàn bộ tổ hợp hợp lệ
 * Dùng làm thư viện: require('./tpl-gen') -> { build, generate, TRIAL, fitCheck, layoutsOf… } (test: scripts/tpl-gen-test.js)
 *
 * Kiểm tra mỗi mẫu trước khi cho ra: (1) qua T.problems() (dữ liệu sạch); (2) chữ không tràn khung/không chồng nhau — ước lượng bề rộng chữ
 * theo font (bảng FONT_W, thiên về an toàn) trên bộ dữ liệu «đầy đủ», tên cô dâu chú rể phải vừa 1 dòng; chữ nằm trong khung/elip chứa nó;
 * (3) chữ đủ tương phản với nền; (4) không trùng id / tên / nội dung với mẫu khác (kể cả mẫu có sẵn). Hỏng một điều là KHÔNG ghi mẫu đó.
 * Vẽ thật trong Chromium (đo lại bằng điểm ảnh, 3 khung chuyển động): scripts/templates-builtin-test.js.
 */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const T = require('../main/templates');

const ROOT = path.join(__dirname, '..'), DIR = path.join(ROOT, 'renderer', 'templates');
const W = 1920, H = 1080;   // khung chuẩn để ước lượng: x,w theo % chiều rộng; y,size theo % chiều cao

// ---------------------------------------------------------------- bộ dữ liệu mẫu để đo (giống templates-builtin-test)
const FULL = { loaiLe: 'Lễ Vu Quy', chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', ngay: '2026-12-20', gio: '10:30', diaDiem: 'Nhà hàng tiệc cưới Hoa Sen, 25 Nguyễn Huệ, TP. Bà Rịa',
  nhaTrai: 'Gia đình ông Nguyễn Văn Hùng', boNhaTrai: 'Ông Nguyễn Văn Hùng', meNhaTrai: 'Bà Trần Thị Mai', nhaGai: 'Gia đình ông Lê Văn Bình', boNhaGai: 'Ông Lê Văn Bình', meNhaGai: 'Bà Phạm Thị Hoa',
  loiChuc: 'Chúc đôi uyên ương trăm năm hạnh phúc\nđầu bạc răng long' };

// ---------------------------------------------------------------- ước lượng bề rộng chữ
/** Bề rộng trung bình một ký tự thường theo em, đo thiên về rộng (để không bao giờ báo vừa khi thực tế tràn). */
const FONT_W = { Cormorant: 0.47, GreatVibes: 0.44, PlayfairDisplay: 0.56, DancingScript: 0.47, Montserrat: 0.63, BeVietnamPro: 0.58 };
const isUpper = ch => ch !== ch.toLowerCase() && ch === ch.toUpperCase();
/** Một dòng chữ -> bề rộng px ở khung 1920×1080. */
function lineWidth(l, line) {
  const px = l.size * H / 100, base = (FONT_W[l.font] || 0.6) * (l.bold ? 1.07 : 1);
  let w = 0;
  for (const ch of line) w += px * (base * (isUpper(ch) ? 1.22 : 1) + (l.spacing || 0));
  return w;
}
/** Hộp chữ ước lượng của một lớp chữ ĐÃ điền: { vw (bề rộng nhìn thấy), vh, lines, cx, cy } (px). */
function textBox(l) {
  const boxW = l.w * W / 100, px = l.size * H / 100, lh = (l.lineHeight || 1.2) * px;
  let lines = 0, vw = 0;
  for (const seg of String(l.text).split('\n')) {
    const w = lineWidth(l, seg), n = Math.max(1, Math.ceil(w / (boxW * 0.94)));
    lines += n; vw = Math.max(vw, Math.min(w, boxW));
  }
  return { vw, vh: lines * lh, lines, cx: l.x * W / 100, cy: l.y * H / 100 };
}

// ---------------------------------------------------------------- kiểm tra khung / chồng / tương phản
const hex = c => { c = c.replace('#', ''); if (c.length === 3) c = c.split('').map(x => x + x).join(''); return [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16)); };
const lum = c => { const [r, g, b] = hex(c).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** Màu «nhìn thấy» xấp xỉ của kiểu tô chữ để đo tương phản (bảng ánh kim ở renderer/tpl.js là gradient quanh các màu này). */
const PAINT_SEEN = { gold: '#d9aa3c', silver: '#c8cfd8', rose: '#e0a08c' };
const seenColor = l => l.paint && PAINT_SEEN[l.paint] ? PAINT_SEEN[l.paint] : l.color;

/** Vùng chứa của một lớp chữ: khung/elip (lớp hình có viền, rỗng ruột) mà TÂM chữ nằm trong; không có -> null (chỉ cần nằm trong 1920×1080 chừa lề). */
function clipOf(scene, l) {
  let best = null;
  for (const s of scene.layers) {
    if (s.type !== 'shape' || !(s.shape === 'frame' || (s.shape === 'ellipse' && !s.fill))) continue;
    if (s.w < 40 || s.h < 40) continue;                                    // chấm trang trí nhỏ không phải khung
    const dx = (l.x - s.x) / (s.w / 2), dy = (l.y - s.y) / (s.h / 2);
    const inside = s.shape === 'ellipse' ? dx * dx + dy * dy < 1 : Math.abs(dx) < 1 && Math.abs(dy) < 1;
    if (inside && (!best || s.w * s.h < best.w * best.h)) best = s;         // khung nhỏ nhất bao tâm chữ
  }
  return best;
}
/** Màu đặc nằm DƯỚI tâm chữ (hình chữ nhật/elip có fill, nhỏ nhất bao tâm) hoặc null = nền mẫu. */
function backdrop(scene, l) {
  let best = null;
  for (const s of scene.layers) {
    if (s.type !== 'shape' || !s.fill || (s.shape !== 'rect' && s.shape !== 'ellipse') || s.w < 20 || s.h < 8) continue;
    if (Math.abs(l.x - s.x) <= s.w / 2 && Math.abs(l.y - s.y) <= s.h / 2 && (!best || s.w * s.h < best.w * best.h)) best = s;
  }
  return best ? best.fill : null;
}
/** Hộp chữ nằm trong vùng chứa (chừa lề `pad` px)? Elip: kiểm 4 góc hộp. */
function inside(box, clip) {
  const x0 = box.cx - box.vw / 2, x1 = box.cx + box.vw / 2, y0 = box.cy - box.vh / 2, y1 = box.cy + box.vh / 2;
  if (!clip) return x0 >= 40 && x1 <= W - 40 && y0 >= 60 && y1 <= H - 60;
  const cx = clip.x * W / 100, cy = clip.y * H / 100, rx = clip.w * W / 200, ry = clip.h * H / 200, pad = 14;
  if (clip.shape === 'frame') return x0 >= cx - rx + pad && x1 <= cx + rx - pad && y0 >= cy - ry + pad && y1 <= cy + ry - pad;
  return [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].every(([x, y]) => Math.pow((x - cx) / (rx - pad), 2) + Math.pow((y - cy) / (ry - pad), 2) <= 1);
}

/**
 * Kiểm tra một mẫu (đã làm sạch) với bộ dữ liệu `event` -> mảng lỗi (rỗng = đạt).
 * Tên cô dâu chú rể (lớp id 't3') phải vừa 1 dòng, bề rộng ≤ 88% hộp; mọi chữ trong vùng chứa; không chồng nhau; tương phản ≥ 3 với màu nền giữa.
 */
function fitCheck(tpl, event) {
  const P = [], r = T.resolve(tpl, event || FULL);
  if (!r) return ['mẫu hỏng'];
  const bgMid = tpl.bg.colors[Math.floor(tpl.bg.colors.length / 2)];
  r.scenes.forEach((sc, si) => {
    const boxes = [];
    for (const l of sc.layers) if (l.type === 'text') {
      const b = textBox(l); b.l = l; boxes.push(b);
      const at = `c${si + 1}/${l.id} "${l.text.slice(0, 22)}"`;
      if (l.id === 't3' && (b.lines !== 1 || b.vw > l.w * W / 100 * 0.88)) P.push(`${at}: tên không vừa 1 dòng (ước ${Math.round(b.vw)}px / hộp ${Math.round(l.w * W / 100)}px)`);
      if (!inside(b, clipOf(sc, l))) P.push(`${at}: tràn khung (x ${Math.round(b.cx - b.vw / 2)}..${Math.round(b.cx + b.vw / 2)}, y ${Math.round(b.cy - b.vh / 2)}..${Math.round(b.cy + b.vh / 2)})`);
      const bgc = backdrop(sc, l) || bgMid;   // chữ nằm trên dải màu thì đo với màu dải
      if (contrast(seenColor(l), bgc) < 3) P.push(`${at}: chữ khó đọc, tương phản ${contrast(seenColor(l), bgc).toFixed(1)} < 3`);
    }
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const A = boxes[i], B = boxes[j];
      const ox = Math.min(A.cx + A.vw / 2, B.cx + B.vw / 2) - Math.max(A.cx - A.vw / 2, B.cx - B.vw / 2), oy = Math.min(A.cy + A.vh / 2, B.cy + B.vh / 2) - Math.max(A.cy - A.vh / 2, B.cy - B.vh / 2);
      if (ox > 4 && oy > 4) P.push(`c${si + 1}: "${A.l.text.slice(0, 18)}" chồng "${B.l.text.slice(0, 18)}" ${Math.round(oy)}px`);
    }
  });
  return P;
}

// ---------------------------------------------------------------- bảng màu
// tone: warm | rose | cool | green | light  — chọn nền động hợp màu. namesPaint: kiểu tô tên (U12.4). ink = chữ thông tin; band = dải màu (bố cục banner).
const PALETTES = {
  dovang: { name: 'Đỏ Vàng', tone: 'warm', bg: ['#7a0f1f', '#a31b2e', '#5e0a17'], angle: 160, title: '#f5d98b', sub: '#f8e7b9', ink: '#fbeec8', accent: '#e0b24d', band: '#4a0610', bandText: '#f5d98b', names: { paint: 'gold' } },
  navy: { name: 'Navy Bạc', tone: 'cool', bg: ['#0f1d3a', '#1b2f5c', '#0a1428'], angle: 165, title: '#e8edf7', sub: '#cfd8ea', ink: '#dfe6f3', accent: '#c9d3e6', band: '#08122a', bandText: '#e8edf7', names: { paint: 'silver' } },
  hong: { name: 'Hồng Phấn', tone: 'rose', bg: ['#fde7ee', '#f9cfdc', '#f4b6c8'], angle: 155, title: '#7a2b45', sub: '#8f3e59', ink: '#6b2a40', accent: '#c9728f', band: '#c25675', bandText: '#fff7f9', names: { paint: 'grad', color: '#8a2a4a', color2: '#c2587a', gradAngle: 90 } },
  ngoc: { name: 'Ngọc', tone: 'green', bg: ['#d9f0ec', '#bfe3dd', '#a5d6ce'], angle: 150, title: '#14574f', sub: '#1d6b62', ink: '#124a43', accent: '#2f8f83', band: '#1b7a6e', bandText: '#effaf8', names: { paint: 'grad', color: '#0f5a50', color2: '#8a6a1e', gradAngle: 90 } },
  kem: { name: 'Kem Nâu', tone: 'light', bg: ['#fbf3e4', '#f3e2c3', '#e8cf9f'], angle: 155, title: '#5a3a1a', sub: '#6f4a22', ink: '#5a3a1a', accent: '#b8862f', band: '#8a5a22', bandText: '#fbf3e4', names: { paint: 'grad', color: '#6a3f12', color2: '#a8761f', gradAngle: 90, edge: true } },
  mon: { name: 'Mận', tone: 'rose', bg: ['#3a1240', '#5c1f66', '#2a0b30'], angle: 160, title: '#f3d6e8', sub: '#ecc3dc', ink: '#f6e3ef', accent: '#e7b7c8', band: '#220927', bandText: '#f3d6e8', names: { paint: 'rose' } },
  reu: { name: 'Rêu', tone: 'green', bg: ['#e8efe0', '#cfdcbd', '#b3c79b'], angle: 150, title: '#2f4a26', sub: '#3d5c32', ink: '#2b4222', accent: '#6f8f4f', band: '#4f6f3a', bandText: '#f1f6ea', names: { paint: 'grad', color: '#2f5a2a', color2: '#8a6f1c', gradAngle: 90 } },
  den: { name: 'Đen Vàng', tone: 'warm', bg: ['#141414', '#262015', '#0b0b0b'], angle: 160, title: '#f2d27a', sub: '#e9cf8f', ink: '#ecd9a0', accent: '#d4a73f', band: '#000000', bandText: '#f2d27a', names: { paint: 'gold' } }
};
const isDark = p => lum(p.bg[Math.floor(p.bg.length / 2)]) < 0.2;

// ---------------------------------------------------------------- hoạ tiết (động): nền động theo tông màu + hiệu ứng cho tên + lớp hoạ tiết nền
const MOTIFS = {
  hoaroi: { name: 'Hoa Rơi', fx: { warm: 'cw_canhhoa_champagne', rose: 'cw_canhhoa_hong', cool: 'cw_canhhoa_trang', green: 'cw_canhhoa_trang', light: 'cw_canhhoa_hong' }, pattern: 'none', nameIn: 'zoom', density: 0.8, speed: 0.8 },
  buivang: { name: 'Bụi Vàng', fx: { warm: 'cw_bui_vang', rose: 'cw_bui_vang', cool: 'cw_bui_sao_bac', green: 'cw_bui_vang', light: 'cw_bui_vang' }, pattern: 'diamonds', nameIn: 'shimmer', density: 0.9, speed: 0.8 },
  timbay: { name: 'Tim Bay', fx: { warm: 'cw_tim_vang', rose: 'cw_tim_bay_len', cool: 'cw_tim_bay_len', green: 'cw_tim_vang', light: 'cw_tim_bay_len' }, pattern: 'none', nameIn: 'glow', density: 0.7, speed: 0.8 },
  bokeh: { name: 'Lung Linh', fx: { warm: 'cw_bokeh_vang', rose: 'cw_bokeh_hong', cool: 'cw_bokeh_vang', green: 'cw_bokeh_vang', light: 'cw_bokeh_hong' }, pattern: 'dots', nameIn: 'fade', density: 0.8, speed: 0.7 },
  buom: { name: 'Bướm Bay', fx: { warm: 'cw_buom_vang', rose: 'cw_buom_hong', cool: 'cw_buom_xanh', green: 'cw_buom_vang', light: 'cw_buom_vang' }, pattern: 'none', nameIn: 'slide-up', density: 0.7, speed: 0.8 }
};

// ---------------------------------------------------------------- dịp (nhóm + lời)
const OCCASIONS = {
  'thanh-hon': { group: 'Thành Hôn', label: 'Thành Hôn', title: 'LỄ THÀNH HÔN', sub: 'Trân trọng kính mời', order: ['Trai', 'Gai'] },
  'tan-hon': { group: 'Tân Hôn', label: 'Tân Hôn', title: 'LỄ TÂN HÔN', sub: 'Chúc mừng hạnh phúc', order: ['Trai', 'Gai'] },
  'vu-quy': { group: 'Vu Quy', label: 'Vu Quy', title: 'LỄ VU QUY', sub: 'Chúc mừng hạnh phúc', order: ['Gai', 'Trai'] },
  'an-hoi': { group: 'Ăn Hỏi', label: 'Ăn Hỏi', title: 'LỄ ĂN HỎI', sub: 'Trân trọng kính mời', order: ['Trai', 'Gai'] },
  'dinh-hon': { group: 'Đính Hôn', label: 'Đính Hôn', title: 'LỄ ĐÍNH HÔN', sub: 'Chúc mừng hạnh phúc', order: ['Trai', 'Gai'] },
  // U12.8: nhóm «Đạm Ngõ» giữ đúng chính tả của mẫu viết tay đã có (để cùng một nhóm trong bộ lọc)
  'dam-ngo': { group: 'Đạm Ngõ', label: 'Đạm Ngõ', title: 'LỄ ĐẠM NGÕ', sub: 'Trân trọng kính mời', order: ['Trai', 'Gai'] },
  // U12.9: «Báo Hỷ» (báo tin vui) và «Chào mừng» (chào quý khách; trùng nhóm với mẫu viết tay «Chào mừng quý khách»)
  'bao-hy': { group: 'Báo Hỷ', label: 'Báo Hỷ', title: 'BÁO HỶ', sub: 'Trân trọng báo tin vui', order: ['Trai', 'Gai'], intro: 'Hai họ trân trọng báo tin vui' },
  'chao-mung': { group: 'Chào mừng', label: 'Chào mừng', title: 'CHÀO MỪNG', sub: 'Kính chào quý khách', order: ['Trai', 'Gai'], intro: 'Hai họ xin chân thành cảm ơn' },
  // U12.10: «Save the date», «Thiệp mời», «Cảm ơn» (nhóm «Cảm ơn» chung với mẫu viết tay)
  'save-the-date': { group: 'Save the date', label: 'Hẹn Ngày', title: 'SAVE THE DATE', sub: 'Xin hãy nhớ ngày này', order: ['Trai', 'Gai'], intro: 'Hai họ trân trọng thông báo' },
  'thiep-moi': { group: 'Thiệp mời', label: 'Thiệp mời', title: 'THIỆP MỜI', sub: 'Trân trọng kính mời', order: ['Trai', 'Gai'], intro: 'Hai họ trân trọng kính mời' },
  'cam-on': { group: 'Cảm ơn', label: 'Cảm ơn', title: 'XIN CẢM ƠN', sub: 'Chân thành cảm ơn', order: ['Trai', 'Gai'], intro: 'Hai họ xin chân thành cảm ơn' },
  // U12.11: dịp MỘT người chính (tên lấy từ ô «Chú rể (hoặc tên người chính)»; gia đình lấy từ «Nhà trai»): Sinh nhật, Thôi nôi (nhóm chung với mẫu viết tay), Đầy tháng
  'sinh-nhat': { group: 'Sinh nhật', label: 'Sinh nhật', title: 'SINH NHẬT', sub: 'Chúc mừng tuổi mới', order: ['Trai', 'Gai'], single: true, intro: 'Trân trọng kính mời đến chung vui', fam: 'Gia đình' },
  'thoi-noi': { group: 'Thôi nôi', label: 'Thôi nôi', title: 'MỪNG THÔI NÔI', sub: 'Bé ngoan lớn nhanh', order: ['Trai', 'Gai'], single: true, intro: 'Gia đình trân trọng kính mời dự lễ', fam: 'Gia đình' },
  'day-thang': { group: 'Đầy tháng', label: 'Đầy tháng', title: 'MỪNG ĐẦY THÁNG', sub: 'Bé yêu tròn một tháng', order: ['Trai', 'Gai'], single: true, intro: 'Gia đình xin trân trọng kính mời', fam: 'Gia đình' },
  // U12.12: bốn dịp MỘT người/đơn vị chính (tên lấy từ «Chú rể (hoặc tên người chính)»; đơn vị/gia đình lấy từ «Nhà trai»)
  'tan-gia': { group: 'Tân gia', label: 'Tân gia', title: 'MỪNG TÂN GIA', sub: 'Nhà mới bình an, phúc lộc đầy nhà', order: ['Trai', 'Gai'], single: true, intro: 'Trân trọng kính mời đến chung vui', fam: 'Gia chủ' },
  'khai-truong': { group: 'Khai trương', label: 'Khai trương', title: 'LỄ KHAI TRƯƠNG', sub: 'Khai trương hồng phát', order: ['Trai', 'Gai'], single: true, intro: 'Trân trọng kính mời quý khách', fam: 'Đơn vị' },
  'tat-nien': { group: 'Tất niên', label: 'Tất niên', title: 'TIỆC TẤT NIÊN', sub: 'Tổng kết năm cũ, đón xuân mới', order: ['Trai', 'Gai'], single: true, intro: 'Trân trọng kính mời toàn thể', fam: 'Đơn vị' },
  'hop-mat': { group: 'Họp mặt', label: 'Họp mặt', title: 'TIỆC HỌP MẶT', sub: 'Sum họp đầm ấm, vui vẻ', order: ['Trai', 'Gai'], single: true, intro: 'Trân trọng kính mời đến dự', fam: 'Gia đình' },
  'gia-tien': { group: 'Gia Tiên', label: 'Gia Tiên', title: 'LỄ GIA TIÊN', sub: 'Kính cáo tổ tiên', order: ['Trai', 'Gai'], intro: 'Hai họ kính cáo cùng tổ tiên' }
};

// ---------------------------------------------------------------- dựng lớp
const T_ = (id, text, font, size, color, x, y, w, o) => Object.assign({ id, type: 'text', text, font, size, color, x, y, w, align: 'center' }, o || {});
const S_ = (id, shape, x, y, w, h, o) => Object.assign({ id, type: 'shape', shape, x, y, w, h }, o || {});
const ax = (inn, delay, dur, loop) => ({ in: inn, delay, dur: dur || 900, loop: !!loop });

/** Trang trí khung theo bố cục -> { layers (hình), cw: bề rộng khối chữ cảnh 2 (%), y: các toạ độ chính } */
const LAYOUTS = {
  classic: {
    name: 'Cổ điển',
    decor: P => [
      S_('f1', 'frame', 50, 50, 94, 90, { stroke: P.accent, strokeW: 0.4, anim: ax('fade', 0, 1400) }),
      S_('f2', 'frame', 50, 50, 91.5, 86, { stroke: P.accent, strokeW: 0.15, opacity: 0.75, anim: ax('fade', 200, 1400) }),
      ...[['c1', 3, 5], ['c2', 97, 5], ['c3', 3, 95], ['c4', 97, 95]].map(([id, x, y]) => S_(id, 'diamond', x, y, 1.1, 2, { fill: P.accent, anim: ax('zoom', 400, 800) }))
    ],
    scene1: (P, O) => ({
      layers: [
        T_('t1', O.title, 'PlayfairDisplay', 4.6, P.title, 50, 17, 80, { bold: true, spacing: 0.2 }),
        S_('d1', 'line', 45, 25, 14, 0.2, { stroke: P.accent, strokeW: 0.2 }), S_('d2', 'ellipse', 50, 25, 1.2, 2.1, { fill: P.accent }), S_('d3', 'line', 55, 25, 14, 0.2, { stroke: P.accent, strokeW: 0.2 }),
        T_('t2', O.sub, 'DancingScript', 4, P.sub, 50, 32, 70),
        T_('t3', '{chuRe} & {coDau}', 'GreatVibes', 10.5, P.title, 50, 46.5, 92, { hideIfEmpty: true, spacing: 0.03 }),
        S_('d4', 'line', 50, 57.5, 34, 0.2, { stroke: P.accent, strokeW: 0.2 }),
        T_('t4', '{thu} · {gio}', 'PlayfairDisplay', 3.6, P.ink, 50, 64, 70, { spacing: 0.06, hideIfEmpty: true }),
        T_('t5', '{ngayDL}', 'PlayfairDisplay', 3.3, P.ink, 50, 70.5, 70, { hideIfEmpty: true }),
        T_('t6', '(Tức {amLich})', 'Cormorant', 3, P.sub, 50, 76.5, 70, { italic: true, hideIfEmpty: true })
      ], cw: 70, y0: 14
    })
  },
  banner: {
    name: 'Dải',
    decor: P => [
      S_('b1', 'rect', 50, 11, 100, 22, { fill: P.band, anim: ax('slide-down', 0, 900) }),
      S_('b2', 'rect', 50, 95.5, 100, 9, { fill: P.band, anim: ax('slide-up', 0, 900) }),
      S_('b3', 'line', 50, 22.5, 100, 0.25, { stroke: P.accent, strokeW: 0.25, anim: ax('fade', 400, 900) }),
      S_('f1', 'frame', 50, 57, 90, 64, { stroke: P.accent, strokeW: 0.2, anim: ax('fade', 300, 1200) })
    ],
    scene1: (P, O) => ({
      layers: [
        T_('t1', O.title, 'PlayfairDisplay', 5.2, P.bandText, 50, 9, 80, { bold: true, spacing: 0.18 }),
        T_('t2', O.sub, 'DancingScript', 3.8, P.bandText, 50, 17, 70, { opacity: 0.95 }),
        T_('t3', '{chuRe} & {coDau}', 'GreatVibes', 10, P.title, 50, 40, 84, { hideIfEmpty: true, spacing: 0.03 }),
        S_('d4', 'line', 50, 50, 30, 0.2, { stroke: P.accent, strokeW: 0.2 }),
        T_('t4', '{thu} · {gio}', 'Montserrat', 3.2, P.ink, 50, 58, 70, { spacing: 0.1, hideIfEmpty: true }),
        T_('t5', '{ngayDL}', 'PlayfairDisplay', 3.6, P.ink, 50, 65, 70, { hideIfEmpty: true }),
        T_('t6', '(Tức {amLich})', 'Cormorant', 3, P.sub, 50, 71.5, 70, { italic: true, hideIfEmpty: true })
      ], cw: 78, y0: 27, sp: 0.86
    })
  },
  oval: {
    name: 'Oval',
    decor: P => [
      S_('f1', 'ellipse', 50, 50, 78, 88, { stroke: P.accent, strokeW: 0.5, anim: ax('zoom', 0, 1200) }),
      S_('f2', 'ellipse', 50, 50, 74.5, 83.5, { stroke: P.accent, strokeW: 0.15, opacity: 0.7, anim: ax('zoom', 200, 1200) }),
      S_('c1', 'diamond', 50, 4.2, 1.1, 2.2, { fill: P.accent, anim: ax('glow', 600, 900) }),
      S_('c2', 'diamond', 50, 95.8, 1.1, 2.2, { fill: P.accent, anim: ax('glow', 700, 900) })
    ],
    scene1: (P, O) => ({
      layers: [
        T_('t1', O.title, 'PlayfairDisplay', 4.2, P.title, 50, 20, 52, { bold: true, spacing: 0.18 }),
        S_('d1', 'line', 45, 27, 10, 0.2, { stroke: P.accent, strokeW: 0.2 }), S_('d2', 'ellipse', 50, 27, 1.1, 1.9, { fill: P.accent }), S_('d3', 'line', 55, 27, 10, 0.2, { stroke: P.accent, strokeW: 0.2 }),
        T_('t2', O.sub, 'DancingScript', 3.6, P.sub, 50, 33, 52),
        T_('t3', '{chuRe} & {coDau}', 'GreatVibes', 8.6, P.title, 50, 46.5, 70, { hideIfEmpty: true, spacing: 0.03 }),
        S_('d4', 'line', 50, 56.5, 26, 0.2, { stroke: P.accent, strokeW: 0.2 }),
        T_('t4', '{thu} · {gio}', 'PlayfairDisplay', 3.3, P.ink, 50, 63, 56, { spacing: 0.06, hideIfEmpty: true }),
        T_('t5', '{ngayDL}', 'PlayfairDisplay', 3.1, P.ink, 50, 69, 56, { hideIfEmpty: true }),
        T_('t6', '(Tức {amLich})', 'Cormorant', 2.8, P.sub, 50, 74.5, 56, { italic: true, hideIfEmpty: true })
      ], cw: 54, y0: 18
    })
  }
};

/** Cảnh 2: hai họ + địa điểm + lời chúc (dùng chung mọi bố cục, chỉ khác bề rộng khối chữ `cw` và mốc y đầu `y0`). */
function scene2(P, O, Lo) {
  const cw = Lo.cw, y0 = Lo.y0, sp = Lo.sp || 1, [a, b] = O.order, Y = d => Math.round((y0 + d * sp) * 10) / 10;
  const fam = (k, y) => [
    T_('g' + k, (O.fam || (k === 'Trai' ? 'Nhà trai' : 'Nhà gái')) + ': {nha' + k + '}', 'Cormorant', 3.5, P.title, 50, y, cw, { bold: true, hideIfEmpty: true }),
    T_('p' + k, '{boNha' + k + '} · {meNha' + k + '}', 'BeVietnamPro', 2.7, P.ink, 50, Math.round((y + 5.4 * sp) * 10) / 10, cw, { hideIfEmpty: true })
  ];
  if (O.single) return [   // U12.11: một người chính -> một khối gia đình, địa điểm, lời chúc (bỏ khối nhà còn lại)
    T_('h1', O.intro, 'DancingScript', 3.4, P.sub, 50, Y(3), cw),
    ...fam(a, Y(15)),
    T_('v1', '{diaDiem}', 'PlayfairDisplay', 3, P.ink, 50, Y(34), cw, { hideIfEmpty: true }),
    T_('w1', '{loiChuc}', 'Cormorant', 3.3, P.sub, 50, Y(50), cw, { italic: true, lineHeight: 1.3, hideIfEmpty: true })
  ];
  return [
    T_('h1', O.intro || 'Hai họ trân trọng thông báo', 'DancingScript', 3.4, P.sub, 50, Y(3), cw),
    ...fam(a, Y(13)), S_('d5', 'line', 50, Y(25), 24, 0.2, { stroke: P.accent, strokeW: 0.2 }), ...fam(b, Y(31)),
    T_('v1', '{diaDiem}', 'PlayfairDisplay', 3, P.ink, 50, Y(47.5), cw, { hideIfEmpty: true }),
    T_('w1', '{loiChuc}', 'Cormorant', 3.3, P.sub, 50, Y(62), cw, { italic: true, lineHeight: 1.3, hideIfEmpty: true })
  ];
}

// ---------------------------------------------------------------- dựng một mẫu từ công thức
/** recipe = { occasion, layout, palette, motif } -> mẫu thô (chưa kiểm tra) */
// SA.5c — ba mẫu đứng yên (hạt hoà màu cộng trên nền sáng) dùng hiệu ứng khác hoạ tiết mặc định
const FX_FIX = { 'an-hoi-oval-reu-bokeh': 'cw_canhhoa_hong', 'thiep-moi-oval-ngoc-bokeh': 'cw_tim_doi_mau', 'chao-mung-banner-reu-timbay': 'cw_mua_tim_do' };
function build(r) {
  const O = OCCASIONS[r.occasion], Lo = LAYOUTS[r.layout], P = PALETTES[r.palette], M = MOTIFS[r.motif];
  if (!O || !Lo || !P || !M) throw new Error('công thức lạ: ' + JSON.stringify(r));
  const decor = Lo.decor(P), s1 = Lo.scene1(P, O), s2 = scene2(P, O, s1);
  const names = Object.assign({}, P.names);
  // tên cô dâu chú rể: kiểu tô + hiệu ứng theo hoạ tiết; chữ còn lại: tiêu đề mờ dần, các dòng sau lần lượt trượt/mờ vào
  const tune = (layers, second) => layers.map(l => {
    if (l.type !== 'text') return l;
    const o = Object.assign({}, l);
    if (l.id === 't3') {
      if (names.paint === 'grad') Object.assign(o, { paint: 'grad', color: names.color, color2: names.color2, gradAngle: names.gradAngle });
      else o.paint = names.paint;
      if (names.edge) o.edge = true; else o.shadow = isDark(P);
      o.anim = ax(M.nameIn, 700, M.nameIn === 'shimmer' ? 2600 : 1400, M.nameIn === 'shimmer');
    } else if (l.id === 't1') o.anim = ax('fade', 200, 1100);
    else if (l.id === 't2' || l.id === 'h1') o.anim = ax('slide-up', 450, 900);
    else if (/^[gp]/.test(l.id)) o.anim = ax(l.id[1] === a2(O) ? 'slide-left' : 'slide-right', 500 + (l.id[0] === 'p' ? 250 : 0), 900);
    else o.anim = ax('fade', 1500 + (l.id === 't5' ? 250 : l.id === 't6' ? 500 : 0), 900);
    return o;
  });
  if (O.single) for (const l of s1.layers) if (l.id === 't3') l.text = '{chuRe}';   // U12.11: một người chính
  const lay1 = [...decor, ...tune(s1.layers, false)], lay2 = [...decor.map(d => Object.assign({}, d, { id: d.id })), ...tune(s2, true)];
  const id = [r.occasion, r.layout, r.palette, r.motif].join('-');
  return {
    id, name: `${O.label} · ${Lo.name} ${P.name} · ${M.name}`, group: O.group,
    bg: { type: 'gradient', colors: P.bg.slice(), angle: P.angle, pattern: M.pattern, overlay: 'none' },
    ambient: { fxId: FX_FIX[id] || M.fx[P.tone], params: { density: M.density, speed: M.speed } },
    scenes: [{ ms: 10000, layers: lay1 }, { ms: 10000, layers: lay2 }]
  };
}
const a2 = O => O.order[0];

/** Chữ ký nội dung (bỏ id/tên) để phát hiện mẫu trùng nhau. */
const contentHash = t => crypto.createHash('sha1').update(JSON.stringify({ g: t.group, bg: t.bg, a: t.ambient, s: t.scenes })).digest('hex');

/** Công thức của 12 mẫu thử (dàn đều bố cục × bảng màu × hoạ tiết × dịp). */
const TRIAL = [
  ['thanh-hon', 'classic', 'dovang', 'hoaroi'], ['thanh-hon', 'banner', 'navy', 'buivang'], ['thanh-hon', 'oval', 'kem', 'bokeh'],
  ['tan-hon', 'classic', 'hong', 'timbay'], ['tan-hon', 'oval', 'den', 'buivang'], ['tan-hon', 'banner', 'reu', 'buom'],
  ['vu-quy', 'classic', 'mon', 'hoaroi'], ['vu-quy', 'banner', 'hong', 'bokeh'], ['vu-quy', 'oval', 'dovang', 'timbay'],
  ['an-hoi', 'classic', 'ngoc', 'buom'], ['an-hoi', 'banner', 'dovang', 'bokeh'], ['dinh-hon', 'oval', 'navy', 'hoaroi']
].map(([occasion, layout, palette, motif]) => ({ occasion, layout, palette, motif }));

/** U12.6 — Lô 1 (Thành Hôn + Tân Hôn): 20 mẫu = mỗi dịp 10 mẫu, KHÔNG trùng 12 mẫu thử; mỗi dịp dàn đều 3 bố cục × 8 bảng màu × 5 hoạ tiết. */
const LOT1 = [
  ['thanh-hon', 'classic', 'navy', 'bokeh'], ['thanh-hon', 'classic', 'kem', 'buom'], ['thanh-hon', 'classic', 'den', 'timbay'], ['thanh-hon', 'classic', 'mon', 'buivang'],
  ['thanh-hon', 'banner', 'dovang', 'hoaroi'], ['thanh-hon', 'banner', 'hong', 'timbay'], ['thanh-hon', 'banner', 'ngoc', 'bokeh'],
  ['thanh-hon', 'oval', 'dovang', 'buom'], ['thanh-hon', 'oval', 'navy', 'hoaroi'], ['thanh-hon', 'oval', 'reu', 'timbay'],
  ['tan-hon', 'classic', 'dovang', 'bokeh'], ['tan-hon', 'classic', 'navy', 'buom'], ['tan-hon', 'classic', 'kem', 'hoaroi'], ['tan-hon', 'classic', 'ngoc', 'buivang'],
  ['tan-hon', 'banner', 'hong', 'hoaroi'], ['tan-hon', 'banner', 'den', 'bokeh'], ['tan-hon', 'banner', 'mon', 'timbay'],
  ['tan-hon', 'oval', 'hong', 'buom'], ['tan-hon', 'oval', 'ngoc', 'hoaroi'], ['tan-hon', 'oval', 'mon', 'bokeh']
].map(([occasion, layout, palette, motif]) => ({ occasion, layout, palette, motif }));
/** U12.7 — Lô 2 (Vu Quy): 20 mẫu, KHÔNG trùng 3 mẫu Vu Quy thử (U12.5); dàn đều 3 bố cục (7 + 7 + 6) × 8 bảng màu × 5 hoạ tiết (mỗi hoạ tiết 4 mẫu). */
const LOT2 = [
  ['vu-quy', 'classic', 'dovang', 'timbay'], ['vu-quy', 'classic', 'navy', 'hoaroi'], ['vu-quy', 'classic', 'kem', 'bokeh'], ['vu-quy', 'classic', 'hong', 'buom'],
  ['vu-quy', 'classic', 'den', 'hoaroi'], ['vu-quy', 'classic', 'reu', 'buivang'], ['vu-quy', 'classic', 'ngoc', 'bokeh'],
  ['vu-quy', 'banner', 'dovang', 'buom'], ['vu-quy', 'banner', 'navy', 'timbay'], ['vu-quy', 'banner', 'kem', 'hoaroi'], ['vu-quy', 'banner', 'den', 'buivang'],
  ['vu-quy', 'banner', 'reu', 'bokeh'], ['vu-quy', 'banner', 'mon', 'buom'], ['vu-quy', 'banner', 'ngoc', 'timbay'],
  ['vu-quy', 'oval', 'navy', 'bokeh'], ['vu-quy', 'oval', 'kem', 'buivang'], ['vu-quy', 'oval', 'hong', 'hoaroi'], ['vu-quy', 'oval', 'den', 'buom'],
  ['vu-quy', 'oval', 'reu', 'buivang'], ['vu-quy', 'oval', 'mon', 'timbay']
].map(([occasion, layout, palette, motif]) => ({ occasion, layout, palette, motif }));
/** U12.8 — Lô 3 (Ăn Hỏi 7 · Đính Hôn 5 · Đạm Ngõ 4 · Gia Tiên 4): 20 mẫu, KHÔNG trùng 3 mẫu thử Ăn Hỏi/Đính Hôn (U12.5); mỗi dịp dàn đều bố cục × bảng màu × hoạ tiết. */
const LOT3 = [
  ['an-hoi', 'classic', 'dovang', 'hoaroi'], ['an-hoi', 'classic', 'hong', 'timbay'], ['an-hoi', 'classic', 'kem', 'buivang'],
  ['an-hoi', 'banner', 'hong', 'buom'], ['an-hoi', 'banner', 'mon', 'buivang'],
  ['an-hoi', 'oval', 'dovang', 'buom'], ['an-hoi', 'oval', 'reu', 'bokeh'],
  ['dinh-hon', 'classic', 'navy', 'buivang'], ['dinh-hon', 'classic', 'hong', 'bokeh'],
  ['dinh-hon', 'banner', 'ngoc', 'timbay'], ['dinh-hon', 'banner', 'kem', 'buom'], ['dinh-hon', 'oval', 'den', 'hoaroi'],
  ['dam-ngo', 'classic', 'mon', 'hoaroi'], ['dam-ngo', 'classic', 'ngoc', 'bokeh'], ['dam-ngo', 'banner', 'dovang', 'timbay'], ['dam-ngo', 'oval', 'kem', 'buom'],
  ['gia-tien', 'classic', 'dovang', 'buivang'], ['gia-tien', 'classic', 'navy', 'hoaroi'], ['gia-tien', 'banner', 'den', 'bokeh'], ['gia-tien', 'oval', 'mon', 'buivang']
].map(([occasion, layout, palette, motif]) => ({ occasion, layout, palette, motif }));
/** U12.9 — Lô 4 (Báo Hỷ 10 · Chào mừng 10): 20 mẫu; mỗi dịp dàn đều 3 bố cục × bảng màu × hoạ tiết. */
const LOT4 = [
  ['bao-hy', 'classic', 'dovang', 'timbay'], ['bao-hy', 'classic', 'hong', 'hoaroi'], ['bao-hy', 'classic', 'kem', 'bokeh'], ['bao-hy', 'classic', 'mon', 'buom'],
  ['bao-hy', 'banner', 'dovang', 'buivang'], ['bao-hy', 'banner', 'ngoc', 'hoaroi'], ['bao-hy', 'banner', 'navy', 'timbay'],
  ['bao-hy', 'oval', 'hong', 'buivang'], ['bao-hy', 'oval', 'den', 'bokeh'], ['bao-hy', 'oval', 'reu', 'buom'],
  ['chao-mung', 'classic', 'navy', 'bokeh'], ['chao-mung', 'classic', 'dovang', 'buom'], ['chao-mung', 'classic', 'ngoc', 'timbay'], ['chao-mung', 'classic', 'den', 'buivang'],
  ['chao-mung', 'banner', 'hong', 'bokeh'], ['chao-mung', 'banner', 'kem', 'hoaroi'], ['chao-mung', 'banner', 'reu', 'timbay'],
  ['chao-mung', 'oval', 'mon', 'hoaroi'], ['chao-mung', 'oval', 'dovang', 'bokeh'], ['chao-mung', 'oval', 'navy', 'buom']
].map(([occasion, layout, palette, motif]) => ({ occasion, layout, palette, motif }));
/** U12.10 — Lô 5 (Save the date 7 · Thiệp mời 7 · Cảm ơn 6): 20 mẫu; mỗi dịp dàn đều bố cục × bảng màu × hoạ tiết. */
const LOT5 = [
  ['save-the-date', 'classic', 'kem', 'buivang'], ['save-the-date', 'classic', 'hong', 'bokeh'], ['save-the-date', 'classic', 'navy', 'timbay'],
  ['save-the-date', 'banner', 'den', 'bokeh'], ['save-the-date', 'banner', 'ngoc', 'buom'], ['save-the-date', 'oval', 'mon', 'hoaroi'], ['save-the-date', 'oval', 'dovang', 'buivang'],
  ['thiep-moi', 'classic', 'dovang', 'bokeh'], ['thiep-moi', 'classic', 'reu', 'hoaroi'], ['thiep-moi', 'classic', 'mon', 'timbay'],
  ['thiep-moi', 'banner', 'navy', 'buivang'], ['thiep-moi', 'banner', 'hong', 'hoaroi'], ['thiep-moi', 'oval', 'kem', 'buom'], ['thiep-moi', 'oval', 'ngoc', 'bokeh'],
  ['cam-on', 'classic', 'den', 'hoaroi'], ['cam-on', 'classic', 'hong', 'buom'], ['cam-on', 'banner', 'kem', 'timbay'], ['cam-on', 'banner', 'mon', 'bokeh'],
  ['cam-on', 'oval', 'navy', 'hoaroi'], ['cam-on', 'oval', 'reu', 'buivang']
].map(([occasion, layout, palette, motif]) => ({ occasion, layout, palette, motif }));
/** U12.11 — Lô 6 (Sinh nhật 7 · Thôi nôi 7 · Đầy tháng 6): 20 mẫu một người chính; mỗi dịp dàn đều bố cục × bảng màu × hoạ tiết. */
const LOT6 = [
  ['sinh-nhat', 'classic', 'hong', 'hoaroi'], ['sinh-nhat', 'classic', 'navy', 'buivang'], ['sinh-nhat', 'classic', 'mon', 'timbay'],
  ['sinh-nhat', 'banner', 'ngoc', 'buom'], ['sinh-nhat', 'banner', 'den', 'bokeh'], ['sinh-nhat', 'oval', 'kem', 'hoaroi'], ['sinh-nhat', 'oval', 'dovang', 'buivang'],
  ['thoi-noi', 'classic', 'ngoc', 'hoaroi'], ['thoi-noi', 'classic', 'kem', 'buom'], ['thoi-noi', 'classic', 'dovang', 'bokeh'],
  ['thoi-noi', 'banner', 'hong', 'timbay'], ['thoi-noi', 'banner', 'navy', 'buivang'], ['thoi-noi', 'oval', 'reu', 'buom'], ['thoi-noi', 'oval', 'mon', 'hoaroi'],
  ['day-thang', 'classic', 'dovang', 'timbay'], ['day-thang', 'classic', 'reu', 'bokeh'], ['day-thang', 'banner', 'kem', 'hoaroi'], ['day-thang', 'banner', 'mon', 'buivang'],
  ['day-thang', 'oval', 'hong', 'buom'], ['day-thang', 'oval', 'navy', 'timbay']
].map(([occasion, layout, palette, motif]) => ({ occasion, layout, palette, motif }));
/** U12.12 — Lô 7 (Tân gia 5 · Khai trương 5 · Tất niên 5 · Họp mặt 5): 20 mẫu một người/đơn vị chính; mỗi dịp dàn đều bố cục × bảng màu × hoạ tiết. */
const LOT7 = [
  ['tan-gia', 'classic', 'kem', 'hoaroi'], ['tan-gia', 'classic', 'ngoc', 'buom'], ['tan-gia', 'banner', 'dovang', 'bokeh'], ['tan-gia', 'banner', 'reu', 'timbay'], ['tan-gia', 'oval', 'hong', 'buivang'],
  ['khai-truong', 'classic', 'dovang', 'buivang'], ['khai-truong', 'classic', 'den', 'hoaroi'], ['khai-truong', 'banner', 'navy', 'hoaroi'], ['khai-truong', 'banner', 'mon', 'buom'], ['khai-truong', 'oval', 'ngoc', 'timbay'],
  ['tat-nien', 'classic', 'dovang', 'hoaroi'], ['tat-nien', 'classic', 'navy', 'bokeh'], ['tat-nien', 'banner', 'den', 'buivang'], ['tat-nien', 'banner', 'kem', 'timbay'], ['tat-nien', 'oval', 'mon', 'buom'],
  ['hop-mat', 'classic', 'reu', 'buivang'], ['hop-mat', 'classic', 'hong', 'timbay'], ['hop-mat', 'banner', 'ngoc', 'hoaroi'], ['hop-mat', 'banner', 'navy', 'buom'], ['hop-mat', 'oval', 'kem', 'bokeh']
].map(([occasion, layout, palette, motif]) => ({ occasion, layout, palette, motif }));
/** Các lô đã làm: số lô -> danh sách công thức (U12.6 = lô 1, U12.7 = lô 2, U12.8 = lô 3; các lô sau thêm vào đây). */
const LOTS = { 1: LOT1, 2: LOT2, 3: LOT3, 4: LOT4, 5: LOT5, 6: LOT6, 7: LOT7 };
const recipeId = r => [r.occasion, r.layout, r.palette, r.motif].join('-');

/** Tổ hợp ra mẫu + kiểm tra. `existing` = [{id,name,...}] mẫu đã có (để tránh trùng). Trả { ok:[mẫu đã làm sạch], rejected:[{recipe, why:[…]}] }. */
function generate(recipes, existing) {
  const ok = [], rejected = [], ids = new Set((existing || []).map(t => t.id)), names = new Set((existing || []).map(t => t.name)), hashes = new Set((existing || []).map(contentHash));
  for (const r of recipes) {
    const raw = build(r), why = [];
    if (raw.id.length > 39) why.push('id dài quá 39 ký tự: ' + raw.id);
    why.push(...T.problems(raw));
    const t = T.sanitizeTemplate(raw);
    if (!t) why.push('mẫu hỏng sau khi làm sạch');
    else {
      if (t.scenes.reduce((n, s) => n + s.layers.length, 0) !== raw.scenes.reduce((n, s) => n + s.layers.length, 0)) why.push('làm sạch làm rơi lớp (chữ trống hoặc quá ' + T.MAX_LAYERS + ' lớp)');
      why.push(...fitCheck(t, FULL));
      if (!t.ambient) why.push('thiếu nền động');
      if (!t.scenes.some(s => s.layers.some(l => l.anim && l.type === 'text'))) why.push('thiếu hiệu ứng chữ');
      if (ids.has(t.id)) why.push('trùng id'); if (names.has(t.name)) why.push('trùng tên');
      const h = contentHash(t); if (hashes.has(h)) why.push('trùng nội dung với một mẫu khác');
      if (!why.length) { ids.add(t.id); names.add(t.name); hashes.add(h); ok.push(t); }
    }
    if (why.length) rejected.push({ recipe: r, why });
  }
  return { ok, rejected };
}

/** Mọi tổ hợp hợp lệ (để đếm kho). */
function allRecipes() { const out = []; for (const occasion in OCCASIONS) for (const layout in LAYOUTS) for (const palette in PALETTES) for (const motif in MOTIFS) out.push({ occasion, layout, palette, motif }); return out; }

/** Ghi file mẫu + thêm vào index.json (giữ nguyên các mục cũ, không ghi đè mẫu đã có id). */
function write(list, dir) {
  dir = dir || DIR;
  const ix = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')), have = new Set(ix.templates);
  let wrote = 0;
  for (const t of list) {
    const f = t.id + '.json';
    fs.writeFileSync(path.join(dir, f), JSON.stringify(t, null, 1) + '\n'); wrote++;
    if (!have.has(f)) { ix.templates.push(f); have.add(f); }
  }
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(ix, null, 1) + '\n');
  return wrote;
}
const loadExisting = (dir, skipIds) => T.loadBuiltin(dir || DIR).list.filter(t => !(skipIds && skipIds.has(t.id)));

module.exports = { build, generate, allRecipes, write, fitCheck, textBox, contentHash, contrast, FULL, TRIAL, LOT1, LOT2, LOT3, LOT4, LOT5, LOT6, LOT7, LOTS, recipeId, PALETTES, MOTIFS, LAYOUTS, OCCASIONS, loadExisting };

if (require.main === module) {
  const arg = process.argv.slice(2);
  if (arg.includes('--all')) {
    const r = generate(allRecipes(), loadExisting());
    console.log(`Tổ hợp: ${allRecipes().length} · hợp lệ: ${r.ok.length} · bị loại: ${r.rejected.length}`);
    for (const x of r.rejected.slice(0, 20)) console.log('  ✗ ' + Object.values(x.recipe).join('-') + ': ' + x.why[0]);
  } else if (arg.some(a => /^--lot=\d+$/.test(a))) {
    const n = +arg.find(a => /^--lot=\d+$/.test(a)).slice(6), list = LOTS[n];
    if (!list) { console.error('Chưa có lô ' + n); process.exit(1); }
    const mine = new Set(list.map(recipeId));
    const r = generate(list, loadExisting(DIR, mine));
    for (const t of r.ok) console.log('✓ ' + t.id.padEnd(34) + t.name + '  [' + t.ambient.fxId + ']');
    for (const x of r.rejected) console.log('✗ ' + recipeId(x.recipe) + '\n    ' + x.why.join('\n    '));
    if (arg.includes('--write')) { if (r.rejected.length) { console.error('Có mẫu bị loại: KHÔNG ghi.'); process.exit(1); } console.log('Đã ghi ' + write(r.ok) + ' mẫu của lô ' + n + ' vào ' + DIR); }
    else if (r.rejected.length) process.exit(1);
  } else {
    const trialIds = new Set(TRIAL.map(r => [r.occasion, r.layout, r.palette, r.motif].join('-')));
    const r = generate(TRIAL, loadExisting(DIR, trialIds));
    for (const t of r.ok) console.log('✓ ' + t.id.padEnd(34) + t.name + '  [' + t.ambient.fxId + ']');
    for (const x of r.rejected) console.log('✗ ' + Object.values(x.recipe).join('-') + '\n    ' + x.why.join('\n    '));
    if (arg.includes('--write')) { if (r.rejected.length) { console.error('Có mẫu bị loại: KHÔNG ghi.'); process.exit(1); } console.log('Đã ghi ' + write(r.ok) + ' mẫu vào ' + DIR); }
    else if (r.rejected.length) process.exit(1);
  }
}

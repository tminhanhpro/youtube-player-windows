'use strict';
// GĐ16.1 — Âm lịch Việt Nam (main/lunar.js): mùng 1 Tết, tháng nhuận, can chi, thứ, đi-về dương↔âm, dữ liệu sai. Không cần Electron, không cần mạng.
const assert = require('assert');
const L = require('../main/lunar');

// 1) ca bắt buộc trong kế hoạch: mùng 1 Tết + ngày 20/12/2026
const tet = { '2024-2-10': 'Giáp Thìn', '2025-1-29': 'Ất Tỵ', '2026-2-17': 'Bính Ngọ' };
for (const [k, cc] of Object.entries(tet)) {
  const [y, m, d] = k.split('-').map(Number), l = L.solarToLunar(d, m, y);
  assert.deepEqual(l, { ld: 1, lm: 1, ly: y, leap: false }, 'mùng 1 Tết ' + k);
  assert.equal(L.canChiYear(l.ly), cc, 'can chi ' + y);
}
assert.deepEqual(L.solarToLunar(20, 12, 2026), { ld: 12, lm: 11, ly: 2026, leap: false }, '20/12/2026 = 12 tháng 11 năm Bính Ngọ (ảnh tham khảo)');
const d1 = L.describe(20, 12, 2026);
assert.equal(d1.thu, 'Chủ Nhật'); assert.equal(d1.ngayDL, 'ngày 20 tháng 12 năm 2026'); assert.equal(d1.thuNgay, 'Chủ Nhật, ngày 20 tháng 12 năm 2026');
assert.equal(d1.amLich, 'ngày 12 tháng 11 năm Bính Ngọ'); assert.equal(d1.canChi, 'Bính Ngọ');
console.log('16.1 ca bắt buộc (Tết 2024/2025/2026, 20/12/2026): đạt');

// 2) mùng 1 Tết 2000–2030 (lịch chính thống; bảng này không có 2007 và 2030, hai năm Việt Nam lệch Trung Quốc một ngày, xem ngay dưới)
const TET = { 2000: '2-5', 2001: '1-24', 2002: '2-12', 2003: '2-1', 2004: '1-22', 2005: '2-9', 2006: '1-29', 2008: '2-7', 2009: '1-26', 2010: '2-14', 2011: '2-3', 2012: '1-23', 2013: '2-10', 2014: '1-31', 2015: '2-19', 2016: '2-8', 2017: '1-28', 2018: '2-16', 2019: '2-5', 2020: '1-25', 2021: '2-12', 2022: '2-1', 2023: '1-22', 2024: '2-10', 2025: '1-29', 2026: '2-17', 2027: '2-6', 2028: '1-26', 2029: '2-13' };
for (const [y, md] of Object.entries(TET)) { const [m, d] = md.split('-').map(Number); assert.deepEqual(L.solarToLunar(d, m, Number(y)), { ld: 1, lm: 1, ly: Number(y), leap: false }, 'Tết ' + y); }
// hai năm trăng mới rơi sát nửa đêm giờ Việt Nam (23:14 ngày 17/2/2007 và 23:09 ngày 2/2/2030, múi giờ +7): Tết Việt Nam sớm hơn lịch Trung Quốc một ngày
assert.deepEqual(L.solarToLunar(17, 2, 2007), { ld: 1, lm: 1, ly: 2007, leap: false }, 'Tết 2007 theo giờ Việt Nam');
assert.deepEqual(L.solarToLunar(2, 2, 2030), { ld: 1, lm: 1, ly: 2030, leap: false }, 'Tết 2030 theo giờ Việt Nam');
console.log('16.1 mùng 1 Tết 2000–2030: đạt');

// 3) tháng nhuận: mùng 1 tháng nhuận + ngày kế trước/sau
const LEAP = [[2004, 2, 21, 3], [2006, 7, 24, 8], [2009, 5, 23, 6], [2012, 4, 21, 5], [2014, 9, 24, 10], [2017, 6, 23, 7], [2020, 4, 23, 5], [2023, 2, 22, 3], [2025, 6, 25, 7], [2028, 5, 23, 6]];
const leapStart = { '2023': [22, 3], '2020': [23, 5], '2025': [25, 7] };
for (const [y, [d, m]] of Object.entries(leapStart)) {
  const lm = { 2023: 2, 2020: 4, 2025: 6 }[y];
  assert.deepEqual(L.solarToLunar(d, m, Number(y)), { ld: 1, lm, ly: Number(y), leap: true }, 'mùng 1 tháng ' + lm + ' nhuận năm ' + y);
}
assert.equal(L.describe(22, 3, 2023).amLich, 'ngày 1 tháng 2 nhuận năm Quý Mão');
assert.deepEqual(L.solarToLunar(21, 3, 2023), { ld: 30, lm: 2, ly: 2023, leap: false }, 'ngày trước tháng nhuận là tháng 2 thường');
// với mỗi năm có nhuận: duyệt cả năm, phải có đúng 1 tháng nhuận đúng số tháng
for (const [y, lm] of LEAP.map(x => [x[0], x[1]])) {
  const months = new Set(); let leapCount = 0, prev = null;
  for (let t = Date.UTC(y, 0, 1); t < Date.UTC(y + 1, 0, 1); t += 864e5) { const dt = new Date(t), l = L.solarToLunar(dt.getUTCDate(), dt.getUTCMonth() + 1, y); if (l.leap && l.ly === y) { months.add(l.lm); if (!prev || !prev.leap) leapCount++; } prev = l; }
  assert.deepEqual([...months], [lm], 'năm ' + y + ' nhuận tháng ' + lm); assert.equal(leapCount, 1, 'năm ' + y + ' chỉ một đợt nhuận');
}
console.log('16.1 tháng nhuận 2004–2028: đạt');

// 4) tính nhất quán 1900–2199 (từng ngày): mỗi ngày +1 hoặc sang tháng mới (về 1); tháng dài 29 hoặc 30; không có năm nào > 1 tháng nhuận; đi-về dương↔âm
{
  let prev = null, len = 0, bad = 0, checked = 0;
  const leapPerYear = {};
  for (let t = Date.UTC(1900, 0, 1); t < Date.UTC(2200, 0, 1); t += 864e5) {
    const dt = new Date(t), d = dt.getUTCDate(), m = dt.getUTCMonth() + 1, y = dt.getUTCFullYear(), l = L.solarToLunar(d, m, y);
    assert.ok(l && l.ld >= 1 && l.ld <= 30 && l.lm >= 1 && l.lm <= 12, 'trong khoảng hợp lệ ' + [d, m, y]);
    if (prev) {
      if (l.ld === prev.ld + 1) assert.ok(l.lm === prev.lm && l.leap === prev.leap && l.ly === prev.ly, 'cùng tháng ' + [d, m, y]);
      else { assert.equal(l.ld, 1, 'sang tháng mới phải về mùng 1 ' + [d, m, y]); assert.ok(prev.ld === 29 || prev.ld === 30, 'tháng chỉ dài 29/30 ngày ' + [d, m, y]); if (l.leap) leapPerYear[l.ly] = (leapPerYear[l.ly] || 0) + 1; }
    }
    if ((checked++ % 37) === 0) { const back = L.lunarToSolar(l.ld, l.lm, l.ly, l.leap); if (!back || back[0] !== d || back[1] !== m || back[2] !== y) bad++; }
    prev = l;
  }
  assert.equal(bad, 0, 'âm -> dương trả đúng ngày gốc');
  assert.ok(Object.values(leapPerYear).every(n => n === 1), 'mỗi năm âm tối đa một tháng nhuận');
  assert.ok(Object.keys(leapPerYear).length >= 105 && Object.keys(leapPerYear).length <= 120, 'khoảng 7 năm có 1 tháng nhuận: ' + Object.keys(leapPerYear).length);
}
console.log('16.1 nhất quán 1900–2199 (tháng 29/30 ngày, một tháng nhuận/năm, đi-về dương↔âm): đạt');

// 5) ngày lễ khác để đối chiếu: Trung thu, Rằm tháng Giêng, đầu và cuối năm
assert.deepEqual(L.solarToLunar(17, 9, 2024), { ld: 15, lm: 8, ly: 2024, leap: false }, 'Trung thu 2024');
assert.deepEqual(L.solarToLunar(6, 10, 2025), { ld: 15, lm: 8, ly: 2025, leap: false }, 'Trung thu 2025');
assert.deepEqual(L.solarToLunar(25, 9, 2023), { ld: 11, lm: 8, ly: 2023, leap: false }, '25/9/2023');
assert.deepEqual(L.solarToLunar(1, 1, 2000), { ld: 25, lm: 11, ly: 1999, leap: false }, '1/1/2000 vẫn thuộc năm âm 1999 (Kỷ Mão)');
assert.equal(L.describe(1, 1, 2000).amLich, 'ngày 25 tháng 11 năm Kỷ Mão');
assert.deepEqual(L.solarToLunar(31, 12, 2026), { ld: 23, lm: 11, ly: 2026, leap: false });
assert.equal(L.describe(28, 2, 2027).amLich.endsWith('năm Đinh Mùi'), true, 'sau Tết 2027 là Đinh Mùi');
console.log('16.1 ngày lễ + qua năm: đạt');

// 6) can chi năm
const CC = { 1984: 'Giáp Tý', 1900: 'Canh Tý', 2000: 'Canh Thìn', 2010: 'Canh Dần', 2020: 'Canh Tý', 2024: 'Giáp Thìn', 2025: 'Ất Tỵ', 2026: 'Bính Ngọ', 2027: 'Đinh Mùi', 2028: 'Mậu Thân', 2029: 'Kỷ Dậu', 2030: 'Canh Tuất', 2031: 'Tân Hợi', 2032: 'Nhâm Tý', 2033: 'Quý Sửu' };
for (const [y, cc] of Object.entries(CC)) assert.equal(L.canChiYear(Number(y)), cc, 'can chi ' + y);
assert.equal(L.CAN.length, 10); assert.equal(L.CHI.length, 12);
console.log('16.1 can chi: đạt');

// 7) thứ trong tuần
assert.equal(L.weekday(20, 12, 2026), 0); assert.equal(L.THU[0], 'Chủ Nhật');
assert.equal(L.weekday(1, 1, 2000), 6, '1/1/2000 là Thứ Bảy'); assert.equal(L.weekday(29, 2, 2024), 4, '29/2/2024 là Thứ Năm'); assert.equal(L.weekday(15, 8, 1947), 5);
assert.equal(L.describe(1, 1, 2000).thu, 'Thứ Bảy'); assert.equal(L.describe(10, 2, 2024).thu, 'Thứ Bảy');
assert.equal(L.describe(10, 2, 2024).thuNgay, 'Thứ Bảy, ngày 10 tháng 2 năm 2024');
console.log('16.1 thứ trong tuần: đạt');

// 8) dữ liệu sai -> null, không ném lỗi
const bads = [[31, 4, 2026], [30, 2, 2026], [29, 2, 2025], [0, 1, 2026], [1, 0, 2026], [1, 13, 2026], [1, 1, 1899], [1, 1, 2200], [1.5, 1, 2026], ['1', 1, 2026], [null, null, null], [undefined, 1, 2026], [NaN, 1, 2026]];
for (const b of bads) { assert.equal(L.solarToLunar(...b), null, 'sai: ' + JSON.stringify(b)); assert.equal(L.describe(...b), null); assert.equal(L.weekday(...b), null); }
assert.equal(L.solarToLunar(29, 2, 2024).ld > 0, true, '29/2/2024 hợp lệ (năm nhuận dương)');
for (const b of ['', null, undefined, 5, {}, '2026-13-01', '2026-02-30', '20-12-2026', '2026/12/20', '2026-1-1', 'abc']) assert.equal(L.describeIso(b), null, 'describeIso sai: ' + b);
assert.equal(L.describeIso(' 2026-12-20 ').amLich, 'ngày 12 tháng 11 năm Bính Ngọ');
assert.equal(L.describeIso('2026-12-20').thuNgay, 'Chủ Nhật, ngày 20 tháng 12 năm 2026');
assert.equal(L.lunarToSolar(31, 1, 2026), null); assert.equal(L.lunarToSolar(1, 2, 2026, true), null, 'năm 2026 không nhuận tháng 2');
assert.equal(L.lunarToSolar(1, 1, 1800), null);
assert.deepEqual(L.lunarToSolar(1, 1, 2026), [17, 2, 2026]); assert.deepEqual(L.lunarToSolar(1, 2, 2023, true), [22, 3, 2023]);
console.log('16.1 dữ liệu sai -> null, lunarToSolar: đạt');

// 9) biên: toàn khoảng hỗ trợ chạy được và đủ nhanh
{
  const t0 = Date.now(); let n = 0;
  for (let y = L.MIN_YEAR; y <= L.MAX_YEAR; y += 7) for (let m = 1; m <= 12; m++) { const l = L.solarToLunar(15, m, y); assert.ok(l && l.ld >= 1 && l.ld <= 30); n++; }
  assert.ok(L.solarToLunar(1, 1, L.MIN_YEAR) && L.solarToLunar(31, 12, L.MAX_YEAR), 'hai đầu khoảng');
  assert.ok(Date.now() - t0 < 3000, 'đủ nhanh (' + n + ' ngày)');
}
console.log('16.1 biên 1900–2199: đạt');

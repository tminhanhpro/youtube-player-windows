'use strict';
// GĐ16.1 — Âm lịch Việt Nam (múi giờ +7) từ dương lịch, năm can chi, thứ trong tuần. Logic thuần: không Electron, không mạng.
// Thuật toán: tính điểm sóc (trăng mới) và kinh độ Mặt Trời theo múi giờ +7 (Hồ Ngọc Đức), đúng cho khoảng 1900–2199.
const TZ = 7;
const CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý'];
const CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];
const THU = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const MIN_YEAR = 1900, MAX_YEAR = 2199;
const INT = Math.floor, PI = Math.PI;

/** Số ngày Julian của ngày dương (lịch Gregory). */
function jdFromDate(dd, mm, yy) {
  const a = INT((14 - mm) / 12), y = yy + 4800 - a, m = mm + 12 * a - 3;
  let jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - INT(y / 100) + INT(y / 400) - 32045;
  if (jd < 2299161) jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - 32083;
  return jd;
}
/** Ngược lại: [dd, mm, yy] từ số ngày Julian. */
function jdToDate(jd) {
  let a, b, c;
  if (jd > 2299160) { a = jd + 32044; b = INT((4 * a + 3) / 146097); c = a - INT(b * 146097 / 4); }
  else { b = 0; c = jd + 32082; }
  const d = INT((4 * c + 3) / 1461), e = c - INT(1461 * d / 4), m = INT((5 * e + 2) / 153);
  return [e - INT((153 * m + 2) / 5) + 1, m + 3 - 12 * INT(m / 10), b * 100 + d - 4800 + INT(m / 10)];
}
/** Ngày (số Julian) của lần trăng mới thứ k kể từ 1/1/1900. */
function newMoon(k) {
  const T = k / 1236.85, T2 = T * T, T3 = T2 * T, dr = PI / 180;
  let Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  Jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
  C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr) - 0.0004 * Math.sin(dr * 3 * Mpr);
  C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr)) - 0.0074 * Math.sin(dr * (M - Mpr));
  C1 = C1 + 0.0004 * Math.sin(dr * (2 * F + M)) - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
  C1 = C1 + 0.0010 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
  const deltat = T < -11 ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3 : -0.000278 + 0.000265 * T + 0.000262 * T2;
  return Jd1 + C1 - deltat;
}
/** Kinh độ Mặt Trời (0 … 2π) tại ngày Julian jdn (0h theo múi giờ). */
function sunLongitude(jdn) {
  const T = (jdn - 2451545.5 - TZ / 24) / 36525, T2 = T * T, dr = PI / 180;
  const M = 357.52910 + 35999.05030 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let DL = (1.914600 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
  DL += (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.000290 * Math.sin(dr * 3 * M);
  let L = (L0 + DL) * dr; L -= PI * 2 * INT(L / (PI * 2));
  return L;
}
const sunLongitudeIndex = jdn => INT(sunLongitude(jdn) / PI * 6);            // 0..11: cung 30° của Mặt Trời
const newMoonDay = k => INT(newMoon(k) + 0.5 + TZ / 24);                      // ngày mùng 1 (số Julian, giờ địa phương)

/** Ngày bắt đầu tháng 11 âm lịch (chứa đông chí) của năm dương yy. */
function lunarMonth11(yy) {
  const off = jdFromDate(31, 12, yy) - 2415021;
  const k = INT(off / 29.530588853);
  let nm = newMoonDay(k);
  if (sunLongitudeIndex(nm) >= 9) nm = newMoonDay(k - 1);
  return nm;
}
/** Vị trí tháng nhuận trong 13 tháng kể từ tháng 11 bắt đầu ở a11 (tháng đầu tiên không có trung khí). */
function leapMonthOffset(a11) {
  const k = INT((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let last, i = 1, arc = sunLongitudeIndex(newMoonDay(k + i));
  do { last = arc; i++; arc = sunLongitudeIndex(newMoonDay(k + i)); } while (arc !== last && i < 14);
  return i - 1;
}

const validSolar = (d, m, y) => Number.isInteger(d) && Number.isInteger(m) && Number.isInteger(y) && y >= MIN_YEAR && y <= MAX_YEAR && m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Dương lịch -> { ld, lm, ly, leap } (âm lịch); null nếu ngày không hợp lệ hoặc ngoài 1900–2199. */
function solarToLunar(dd, mm, yy) {
  if (!validSolar(dd, mm, yy)) return null;
  const dayNumber = jdFromDate(dd, mm, yy);
  let k = INT((dayNumber - 2415021.076998695) / 29.530588853);
  while (newMoonDay(k + 1) <= dayNumber) k++;   // k chỉ là ước lượng theo tháng trung bình (lệch tới 1 ngày ở xa 1900): chỉnh cho đúng tháng chứa ngày này
  while (newMoonDay(k) > dayNumber) k--;
  const monthStart = newMoonDay(k);
  let a11 = lunarMonth11(yy), b11 = a11, ly;
  if (a11 >= monthStart) { ly = yy; a11 = lunarMonth11(yy - 1); } else { ly = yy + 1; b11 = lunarMonth11(yy + 1); }
  const ld = dayNumber - monthStart + 1, diff = INT((monthStart - a11) / 29);
  let leap = false, lm = diff + 11;
  if (b11 - a11 > 365) {
    const leapOff = leapMonthOffset(a11);
    if (diff >= leapOff) { lm = diff + 10; if (diff === leapOff) leap = true; }
  }
  if (lm > 12) lm -= 12;
  if (lm >= 11 && diff < 4) ly -= 1;
  return { ld, lm, ly, leap };
}
/** Âm lịch -> dương lịch [dd, mm, yy]; null nếu không có ngày đó. (Dùng để kiểm chéo.) */
function lunarToSolar(ld, lm, ly, leap) {
  if (!Number.isInteger(ld) || !Number.isInteger(lm) || !Number.isInteger(ly) || ly < MIN_YEAR - 1 || ly > MAX_YEAR || lm < 1 || lm > 12 || ld < 1 || ld > 30) return null;
  let a11, b11;
  if (lm < 11) { a11 = lunarMonth11(ly - 1); b11 = lunarMonth11(ly); } else { a11 = lunarMonth11(ly); b11 = lunarMonth11(ly + 1); }
  const k = INT(0.5 + (a11 - 2415021.076998695) / 29.530588853);
  let off = lm - 11; if (off < 0) off += 12;
  if (b11 - a11 > 365) {
    const leapOff = leapMonthOffset(a11); let leapMonth = leapOff - 2; if (leapMonth < 0) leapMonth += 12;
    if (leap && lm !== leapMonth) return null;
    if (leap || off >= leapOff) off += 1;
  } else if (leap) return null;
  // k + off chỉ là ước lượng (có thể lệch 1 tháng ở xa 1900): thử vài tháng quanh đó, nhận ngày nào đổi ngược lại đúng ngày âm đã cho
  for (const delta of [0, -1, 1, -2, 2]) {
    const day = newMoonDay(k + off + delta) + ld - 1, r = solarToLunar(...jdToDate(day));
    if (r && r.ld === ld && r.lm === lm && r.leap === !!leap && r.ly === ly) return jdToDate(day);
  }
  return null;
}

/** Tên năm can chi của năm âm lịch y, ví dụ 2026 -> "Bính Ngọ". */
function canChiYear(y) { return CAN[((y + 6) % 10 + 10) % 10] + ' ' + CHI[((y + 8) % 12 + 12) % 12]; }
/** Thứ trong tuần (0 = Chủ Nhật … 6 = Thứ Bảy) của ngày dương. */
function weekday(dd, mm, yy) { return validSolar(dd, mm, yy) ? new Date(Date.UTC(yy, mm - 1, dd)).getUTCDay() : null; }

/**
 * Mọi chữ cần cho Template từ một ngày dương (dd, mm, yy). Trả null nếu ngày không hợp lệ.
 *  thu     "Chủ Nhật"
 *  ngayDL  "ngày 20 tháng 12 năm 2026"
 *  thuNgay "Chủ Nhật, ngày 20 tháng 12 năm 2026"
 *  amLich  "ngày 12 tháng 11 năm Bính Ngọ"   (tháng nhuận: "ngày 1 tháng 6 nhuận năm Ất Tỵ")
 */
function describe(dd, mm, yy) {
  const l = solarToLunar(dd, mm, yy); if (!l) return null;
  const thu = THU[weekday(dd, mm, yy)], ngayDL = 'ngày ' + dd + ' tháng ' + mm + ' năm ' + yy;
  const canChi = canChiYear(l.ly);
  return { lunar: l, canChi, thu, ngayDL, thuNgay: thu + ', ' + ngayDL, amLich: 'ngày ' + l.ld + ' tháng ' + l.lm + (l.leap ? ' nhuận' : '') + ' năm ' + canChi };
}
/** Đọc chuỗi ngày "YYYY-MM-DD" (ô chọn ngày) -> describe(); null nếu sai định dạng/ngày không có. */
function describeIso(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '').trim()); if (!m) return null;
  return describe(Number(m[3]), Number(m[2]), Number(m[1]));
}

module.exports = { solarToLunar, lunarToSolar, canChiYear, weekday, describe, describeIso, jdFromDate, jdToDate, CAN, CHI, THU, MIN_YEAR, MAX_YEAR };

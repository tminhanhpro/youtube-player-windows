// Bộ nhận đăng ký dùng thử của SLED Control Center (Google Apps Script, gắn với một Google Sheet).
// Mỗi máy một dòng: gửi lại cùng mã máy thì không thêm dòng mới.
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var d = JSON.parse(e.postData.contents);
    var name = safe(d.name, 80), phone = safe(d.phone, 20), machine = safe(d.machine, 40);
    if (!name || !phone || !machine) return reply(false);
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    if (sheet.getLastRow() === 0) sheet.appendRow(['Nhận lúc', 'Họ tên', 'Điện thoại', 'Mã máy']);
    var seen = sheet.getRange(1, 4, sheet.getLastRow(), 1).getDisplayValues().some(function (r) { return r[0] === machine; });
    if (!seen) sheet.appendRow([new Date(), name, "'" + phone, machine]);   // dấu ' giữ số 0 đầu và dấu +
    return reply(true);
  } catch (err) {
    return reply(false);
  } finally {
    lock.releaseLock();
  }
}
// Cắt độ dài và chặn nội dung bị Sheet hiểu thành công thức.
function safe(v, max) {
  var s = String(v == null ? '' : v).trim().slice(0, max);
  return /^[=@\-]/.test(s) ? "'" + s : s;
}
function reply(ok) {
  return ContentService.createTextOutput(JSON.stringify({ ok: ok })).setMimeType(ContentService.MimeType.JSON);
}

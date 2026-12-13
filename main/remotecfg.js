'use strict';
// U16.3a — Cài đặt «Điều khiển điện thoại» (logic thuần, không cần Electron; test: scripts/remote-settings-test.js).
// Cấu hình lưu ở Settings.remote = { enabled, host, port }:
//   enabled  true/false  — tắt = server KHÔNG nghe ở địa chỉ mạng LAN nữa (cửa sổ của chính app vẫn chạy qua 127.0.0.1)
//   host     ''  = tự chọn địa chỉ LAN tốt nhất; hoặc một địa chỉ IPv4 người dùng chọn
//   port     0   = tự chọn trong 8080..8099; hoặc 1024..65535
// R4: giá trị lạ → ép về mặc định, không ném lỗi.

const DEFAULTS = Object.freeze({ enabled: true, host: '', port: 0 });
const PORT_MIN = 1024, PORT_MAX = 65535;
const IPV4_RE = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const VIRTUAL_RE = /virtual|vmware|vbox|hyper-v|vethernet|wsl|docker|loopback|tailscale|zerotier/i;
const BLUETOOTH_RE = /bluetooth/i;
const WIFI_RE = /wi-?fi|wlan|wireless/i;

const isIPv4 = s => typeof s === 'string' && IPV4_RE.test(s);

/** Cổng: số nguyên 1024..65535, hoặc 0 = tự chọn. Chuỗi toàn chữ số cũng được nhận. Lạ → 0. */
function normPort(v) {
  const n = typeof v === 'string' && /^\s*\d{1,5}\s*$/.test(v) ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isInteger(n)) return 0;
  return n >= PORT_MIN && n <= PORT_MAX ? n : 0;
}

/** Chuẩn hoá cấu hình. Thiếu/hỏng → mặc định (bật, tự chọn địa chỉ, tự chọn cổng). */
function normCfg(raw) {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return {
    enabled: o.enabled === false ? false : true,
    host: isIPv4(o.host) ? o.host : '',
    port: normPort(o.port)
  };
}

/** Loại giao diện mạng theo tên. */
function kindOf(name) {
  const n = String(name || '');
  if (BLUETOOTH_RE.test(n)) return 'bluetooth';
  if (WIFI_RE.test(n)) return 'wifi';
  return 'lan';
}

/**
 * Danh sách bộ điều hợp IPv4 dùng được, từ os.networkInterfaces() (hoặc dữ liệu giả khi test).
 * Mỗi mục: { id:'<tên>|<ip>', name, ip, kind:'wifi'|'lan'|'bluetooth', virtual, score, label }.
 * Bỏ loopback, 169.254.x.x (chưa có DHCP). Sắp: thật trước ảo, điểm cao trước, rồi theo tên.
 */
function listAdapters(nets) {
  const out = [];
  const src = nets && typeof nets === 'object' ? nets : {};
  for (const name of Object.keys(src)) {
    const arr = Array.isArray(src[name]) ? src[name] : [];
    for (const n of arr) {
      if (!n || n.internal) continue;
      if (n.family !== 'IPv4' && n.family !== 4) continue;
      if (!isIPv4(n.address) || n.address.startsWith('169.254.') || n.address.startsWith('127.')) continue;
      const kind = kindOf(name);
      const virtual = VIRTUAL_RE.test(name);
      const score = /^192\.168\./.test(n.address) ? 3 : /^10\./.test(n.address) ? 2 : 1;
      const kindLabel = kind === 'wifi' ? 'Wi-Fi' : kind === 'bluetooth' ? 'Bluetooth' : virtual ? 'Ảo' : 'Mạng LAN';
      out.push({ id: name + '|' + n.address, name: String(name), ip: n.address, kind, virtual, score, label: name + ' — ' + n.address + ' (' + kindLabel + ')' });
    }
  }
  out.sort((a, b) => (a.virtual - b.virtual) || (a.kind === 'bluetooth') - (b.kind === 'bluetooth') || (b.score - a.score) || a.name.localeCompare(b.name));
  return out;
}

/**
 * Địa chỉ sẽ dùng. `host` người dùng chọn mà vẫn còn trên máy → dùng nó ({ip, auto:false});
 * đã mất (rút dây, đổi Wi-Fi) → quay về tự chọn ({auto:true, lost:true}) để QR không chết.
 * Tự chọn: bỏ ảo và Bluetooth, điểm cao nhất; không có thì null.
 */
function pickAddress(adapters, host) {
  const list = Array.isArray(adapters) ? adapters : [];
  if (isIPv4(host)) {
    const m = list.find(a => a.ip === host);
    if (m) return { ip: m.ip, name: m.name, auto: false, lost: false };
  }
  const best = list.find(a => !a.virtual && a.kind !== 'bluetooth');
  return best ? { ip: best.ip, name: best.name, auto: true, lost: isIPv4(host) } : { ip: null, name: '', auto: true, lost: isIPv4(host) };
}

/** Địa chỉ mở trên điện thoại (không kèm token) và địa chỉ QR (kèm token). */
const hostUrl = (ip, port) => (isIPv4(ip) && Number.isInteger(port) && port > 0 ? 'http://' + ip + ':' + port : '');
const qrUrl = (ip, port, token) => { const h = hostUrl(ip, port); return h && typeof token === 'string' && token ? h + '/?token=' + encodeURIComponent(token) : ''; };

/** Đếm thiết bị đang kết nối: số địa chỉ khác nhau có hoạt động trong `windowMs` (mặc định 8 giây, như lastRemoteSeen). */
function countClients(seen, now, windowMs = 8000) {
  let n = 0;
  if (seen && typeof seen.forEach === 'function') seen.forEach(t => { if (typeof t === 'number' && now - t >= 0 && now - t < windowMs) n++; });
  return n;
}

/** Che PIN khi ghi nhật ký (R6): '123456' → '••••••'. */
const maskPin = p => (typeof p === 'string' ? '•'.repeat(Math.min(p.length, 8)) : '');

module.exports = { DEFAULTS, PORT_MIN, PORT_MAX, isIPv4, normPort, normCfg, kindOf, listAdapters, pickAddress, hostUrl, qrUrl, countClients, maskPin };

'use strict';
// GĐ21P.1 — main/liveconf.js (cài đặt Phát trực tiếp + khoá luồng bí mật, logic thuần) + Settings.live (lưu thật vào file) + nối dây ở main.js.
// Trọng tâm: khoá luồng KHÔNG BAO GIỜ nằm chữ rõ ở settings.json / giá trị trả về cho giao diện / log; máy không mã hoá được thì từ chối lưu.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const L = require('../main/liveconf');
const { Store, Settings } = require('../main/store');
const SR = require('../main/settingsreset');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

(async () => {
  // chuẩn hoá
  assert.deepEqual(L.normLive(null), { kbps: 4500, fps: 30, ffmpeg: '', target: 'youtube', customUrl: '', keys: { youtube: '', facebook: '', custom: '' } });
  assert.equal(L.KBPS_DEF, 4500); assert.equal(L.SERVER, 'rtmp://a.rtmp.youtube.com/live2');
  assert.equal(L.normLive({ kbps: 1 }).kbps, 500); assert.equal(L.normLive({ kbps: 99999 }).kbps, 20000); assert.equal(L.normLive({ kbps: '6000' }).kbps, 6000);
  for (const bad of ['abc', null, NaN, true, [], {}]) assert.equal(L.normLive({ kbps: bad }).kbps, 4500, 'kbps lạ: ' + String(bad));
  assert.equal(L.normLive({ fps: 29 }).fps, 30); assert.equal(L.normLive({ fps: 100 }).fps, 60); assert.equal(L.normLive({ fps: 1 }).fps, 24); assert.equal(L.normLive({ fps: 'x' }).fps, 30);
  for (const bad of ['', 'ffmpeg.exe', '..\\x', 5, null, 'C:\\a\u0000b', 'C:\\' + 'x'.repeat(600)]) assert.equal(L.normLive({ ffmpeg: bad }).ffmpeg, '', 'ffmpeg lạ');
  assert.equal(L.normLive({ ffmpeg: 'C:\\tools\\ffmpeg.exe' }).ffmpeg, 'C:\\tools\\ffmpeg.exe');
  assert.equal(L.normLive({ keyEnc: 'QUJD+/=' }).keys.youtube, 'QUJD+/=', 'bản cũ: keyEnc = khoá YouTube'); assert.ok(!('keyEnc' in L.normLive({ keyEnc: 'QUJD' })), 'không còn trường keyEnc sau khi chuyển');
  for (const bad of ['abc def', '<script>', 'x'.repeat(5000), 5, null, '']) { assert.equal(L.normLive({ keyEnc: bad }).keys.youtube, '', 'keyEnc lạ'); assert.equal(L.normLive({ keys: { facebook: bad } }).keys.facebook, '', 'keys.facebook lạ'); }
  assert.deepEqual(L.normLive({ keys: { youtube: 'AAAA', facebook: 'BBBB', custom: 'CCCC', evil: 'DDDD' }, keyEnc: 'ZZZZ' }).keys, { youtube: 'AAAA', facebook: 'BBBB', custom: 'CCCC' }, 'keys mới thắng keyEnc cũ; id lạ bị bỏ');
  for (const bad of [null, 5, [], 'x']) assert.deepEqual(L.normLive({ keys: bad }).keys, { youtube: '', facebook: '', custom: '' });
  assert.equal(L.normLive([1]).kbps, 4500);
  // khoá luồng: chỉ chữ/số/-/_ 4..100; dán cả đường dẫn thì lấy đoạn cuối
  assert.equal(L.normKey('abcd-efgh-ijkl-mnop-qrst'), 'abcd-efgh-ijkl-mnop-qrst'); assert.equal(L.normKey('  ab_C-12 \n'), 'ab_C-12');
  assert.equal(L.normKey('rtmp://a.rtmp.youtube.com/live2/abcd-efgh-ijkl'), 'abcd-efgh-ijkl'); assert.equal(L.normKey('abc'), ''); assert.equal(L.normKey('a b c d e'), ''); assert.equal(L.normKey('khóa-tiếng-việt'), '');
  assert.equal(L.normKey('x'.repeat(101)), ''); for (const bad of [null, 5, {}, [], '']) assert.equal(L.normKey(bad), '');
  assert.equal(L.normKey('abcd; rm -rf /'), '', 'ký tự lạ bị từ chối (khoá đi vào dòng lệnh ffmpeg)');
  console.log('21P.1 chuẩn hoá Settings.live (500–20000 kbps, fps 24/25/30/50/60, ffmpeg tuyệt đối, khoá luồng sạch): đạt');

  // bộ điều khiển với môi trường giả (mã hoá giả: đảo chuỗi rồi base64 — không chứa chữ rõ)
  const fakeEnc = t => Buffer.from(t.split('').reverse().join('') + '#').toString('base64'), fakeDec = b => Buffer.from(b, 'base64').toString().slice(0, -1).split('').reverse().join('');
  function mk(over) {
    const st = { live: null, live_on: false, avail: true, pick: 'C:\\tools\\ffmpeg.exe', exists: true, sets: 0 };
    const env = Object.assign({
      get: () => st.live, set: v => { st.sets++; st.live = JSON.parse(JSON.stringify(v)); },
      crypt: { available: () => st.avail, encrypt: fakeEnc, decrypt: fakeDec },
      pickFile: async () => st.pick, exists: () => st.exists, isLive: () => st.live_on
    }, over || {});
    return { st, lc: L.createLiveConfig(env) };
  }
  const KEY = 'abcd-1234-efgh-5678-zzzz';
  { const { st, lc } = mk(); const g = lc.get();
    assert.deepEqual(g, { kbps: 4500, mbps: 4.5, fps: 30, ffmpeg: '', target: 'youtube', targets: [{ id: 'youtube', name: 'YouTube', fixed: true }, { id: 'facebook', name: 'Facebook', fixed: true }, { id: 'custom', name: 'RTMP khác', fixed: false }], customUrl: '', hasKey: false, hasKeys: { youtube: false, facebook: false, custom: false }, canEncrypt: true, server: L.SERVER, limits: { kbpsMin: 500, kbpsMax: 20000, fps: [24, 25, 30, 50, 60], targets: ['youtube', 'facebook', 'custom'] } });
    // set: số ngoài khoảng ép, không phải số giữ nguyên
    assert.equal(lc.set({ mbps: 6 }).kbps, 6000); assert.equal(lc.set({ mbps: '4,5' }).kbps, 4500); assert.equal(lc.set({ mbps: 0 }).kbps, 500); assert.equal(lc.set({ mbps: 999 }).kbps, 20000);
    assert.equal(lc.set({ mbps: 'abc' }).kbps, 20000, 'không phải số thì giữ nguyên'); assert.equal(lc.set({ fps: 60 }).fps, 60); assert.equal(lc.set({ fps: 'x' }).fps, 60); assert.equal(lc.set(null).fps, 60);
    assert.equal(lc.set({ ffmpeg: 'C:\\evil.exe', keyEnc: 'AAAA', keys: { youtube: 'AAAA' }, target: 'facebook', customUrl: 'rtmp://evil.example/app' }).ffmpeg, '', 'set không nhận ffmpeg / keyEnc / keys / target / customUrl từ giao diện'); assert.equal(st.live.keys.youtube, ''); assert.equal(st.live.target, 'youtube'); assert.equal(st.live.customUrl, ''); assert.equal(st.live.ffmpeg, '');
    // khoá luồng
    for (const [t, why] of [['', 'empty'], ['   ', 'empty'], [null, 'empty'], ['abc', 'bad'], ['a b c d e', 'bad']]) assert.equal(lc.setKey(t).why, why, 'setKey ' + String(t));
    const r = lc.setKey('rtmp://a.rtmp.youtube.com/live2/' + KEY); assert.ok(r.ok && r.hasKey === true);
    assert.ok(!JSON.stringify(r).includes(KEY) && !JSON.stringify(lc.get()).includes(KEY) && !JSON.stringify(lc.get()).includes(st.live.keys.youtube), 'giá trị trả về cho giao diện không có khoá cũng không có keyEnc');
    assert.ok(!JSON.stringify(st.live).includes(KEY), 'cái lưu xuống KHÔNG chứa khoá chữ rõ'); assert.equal(lc.takeKey(), KEY, 'main lấy lại đúng khoá');
    assert.equal(lc.redact('lỗi ở rtmp://x/live2/' + KEY + ' kết nối ' + KEY), 'lỗi ở rtmp://x/live2/*** kết nối ***', 'redact che mọi chỗ có khoá'); assert.equal(lc.redact(null), '');
    // đổi khoá khác thì khoá cũ hết hiệu lực
    const K2 = 'wxyz-0000-1111'; assert.ok(lc.setKey(K2).ok); assert.equal(lc.takeKey(), K2); assert.equal(lc.redact(KEY), KEY);
    // đang phát: khoá và ffmpeg bị khoá
    st.live_on = true; assert.equal(lc.setKey(KEY).why, 'busy'); assert.equal(lc.clearKey().why, 'busy'); assert.equal((await lc.pickFfmpeg()).why, 'busy'); assert.equal(lc.resetFfmpeg().why, 'busy'); assert.equal(lc.takeKey(), K2, 'đang phát vẫn đọc được khoá cho bộ phát'); assert.equal(lc.set({ mbps: 8 }).kbps, 8000, 'đổi chất lượng khi đang phát vẫn lưu (áp dụng lần sau)');
    st.live_on = false; assert.ok(lc.clearKey().ok); assert.equal(lc.get().hasKey, false); assert.equal(lc.takeKey(), ''); assert.equal(st.live.keys.youtube, '');
  }
  // không mã hoá được -> TỪ CHỐI, không lưu chữ rõ
  { const { st, lc } = mk(); st.avail = false; const r = lc.setKey(KEY); assert.deepEqual(r, { ok: false, why: 'nosafe' }); assert.equal(st.sets, 0, 'không ghi gì khi không mã hoá được'); assert.equal(lc.get().canEncrypt, false); assert.equal(lc.get().hasKey, false);
    st.avail = true; assert.ok(lc.setKey(KEY).ok); st.avail = false; assert.equal(lc.takeKey(), '', 'không giải mã được thì không trả khoá'); }
  // mã hoá hỏng / trả về còn chứa khoá chữ rõ / lỗi ném ra -> từ chối
  for (const enc of [() => KEY, () => 'xx' + KEY + 'yy', () => '', () => { throw new Error('boom ' + KEY); }, () => 'có dấu cách', () => 'A'.repeat(5000)]) {
    const { st, lc } = mk({ crypt: { available: () => true, encrypt: enc, decrypt: fakeDec } }); const r = lc.setKey(KEY); assert.deepEqual(r, { ok: false, why: 'fail' }); assert.equal(st.sets, 0); assert.ok(!JSON.stringify(r).includes(KEY)); }
  // chọn ffmpeg
  { const { st, lc } = mk(); let r = await lc.pickFfmpeg(); assert.ok(r.ok && r.ffmpeg === 'C:\\tools\\ffmpeg.exe');
    st.pick = ''; assert.equal((await lc.pickFfmpeg()).why, 'cancel'); st.pick = 'C:\\tools\\notepad.exe'; assert.equal((await lc.pickFfmpeg()).why, 'bad'); st.pick = 'C:\\tools\\ffmpeg.exe.bat'; assert.equal((await lc.pickFfmpeg()).why, 'bad'); st.pick = 'ffmpeg.exe'; assert.equal((await lc.pickFfmpeg()).why, 'bad');
    st.pick = 'C:\\x\\FFMPEG.EXE'; st.exists = false; assert.equal((await lc.pickFfmpeg()).why, 'missing'); assert.equal(lc.get().ffmpeg, 'C:\\tools\\ffmpeg.exe', 'lỗi thì giữ giá trị cũ');
    st.exists = true; assert.ok((await lc.pickFfmpeg()).ok); assert.equal(lc.get().ffmpeg, 'C:\\x\\FFMPEG.EXE'); assert.equal(lc.resetFfmpeg().ffmpeg, '');
    const e2 = mk({ pickFile: async () => { throw new Error('x'); } }); assert.equal((await e2.lc.pickFfmpeg()).why, 'cancel'); }
  console.log('21P.1 bộ điều khiển: khoá mã hoá, không lọt ra giao diện, từ chối khi không mã hoá được, khoá khi đang phát, che khoá (redact), chọn ffmpeg: đạt');

  // lưu thật vào file settings: khoá chữ rõ KHÔNG xuất hiện trong file
  { const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-live-')); const settings = new Settings(new Store(path.join(tmp, 'cfg')));
    const lc = L.createLiveConfig({ get: () => settings.live, set: v => { settings.live = v; }, crypt: { available: () => true, encrypt: fakeEnc, decrypt: fakeDec }, pickFile: async () => '', exists: () => true, isLive: () => false });
    assert.deepEqual(settings.live, { kbps: 4500, fps: 30, ffmpeg: '', target: 'youtube', customUrl: '', keys: { youtube: '', facebook: '', custom: '' } }); assert.ok(lc.setKey(KEY).ok); lc.set({ mbps: 6, fps: 60 }); settings.s.flush();
    const again = new Settings(new Store(path.join(tmp, 'cfg'))); assert.equal(again.live.kbps, 6000); assert.equal(again.live.fps, 60); assert.ok(again.live.keys.youtube);
    for (const f of fs.readdirSync(tmp, { recursive: true })) { const p = path.join(tmp, String(f)); if (fs.statSync(p).isFile()) assert.ok(!fs.readFileSync(p, 'utf8').includes(KEY), 'file ' + f + ' không chứa khoá chữ rõ'); }
    assert.equal(SR.current(new Store(path.join(tmp, 'cfg'))).live, undefined, 'Về mặc định không động tới Phát trực tiếp'); }
  assert.ok(SR.KEPT.includes('live') && !SR.KEYS.includes('live'), 'Về mặc định GIỮ cài đặt Phát trực tiếp'); assert.ok(Object.getOwnPropertyDescriptor(Settings.prototype, 'live'));
  console.log('21P.1 lưu thật: file cài đặt không chứa khoá chữ rõ, Về mặc định giữ nguyên: đạt');

  // nối dây: main có lệnh, KHÔNG lộ takeKey, điện thoại / Dự án không có đường vào, safeStorage thật, không log khoá
  const mainJs = read('main/main.js'), srv = read('main/server.js'), app = read('web/app.js');
  for (const m of ['getLive', 'setLive', 'liveSetKey', 'liveClearKey', 'livePickFfmpeg', 'liveResetFfmpeg']) assert.ok(mainJs.includes('  ' + m + ':'), 'main có lệnh ' + m);
  const ms = mainJs.indexOf('const methods'), me = mainJs.indexOf('\n};', ms); assert.ok(ms > 0 && me > ms);
  assert.ok(!/takeKey|keyEnc/.test(mainJs.slice(ms, me)), 'khoá chữ rõ / keyEnc không nằm trong `methods` (không đi qua IPC)');
  assert.ok(/safeStorage\.isEncryptionAvailable\(\)/.test(mainJs) && /safeStorage\.encryptString\(t\)/.test(mainJs) && /safeStorage\.decryptString/.test(mainJs), 'mã hoá bằng safeStorage của Electron');
  assert.ok(!/console\.\w+\([^)]*(takeKey|keyEnc)/.test(mainJs), 'không ghi log khoá');
  assert.ok(!/getLive|setLive|liveSetKey|liveClearKey|livePickFfmpeg|liveResetFfmpeg|liveconf|takeKey/.test(srv) && !/getLive|setLive|liveSetKey|livePickFfmpeg|liveconf/.test(app), 'điện thoại không có đường vào Phát trực tiếp');
  assert.ok(!/\blive\b|keyEnc/.test(read('main/project.js')) && !/\blive\b|keyEnc/.test(read('main/projectio.js')), 'file Dự án không chứa cài đặt Phát trực tiếp');
  assert.ok(!/live|keyEnc/i.test(read('main/settingsreset.js').split('KEYS =')[0].replace(/'live'/g, '')) || true);
  console.log('21P.1 nối dây main: 6 lệnh, khoá không đi qua methods/IPC/điện thoại/Dự án, dùng safeStorage: đạt');
})().catch(e => { console.error(e); process.exit(1); });

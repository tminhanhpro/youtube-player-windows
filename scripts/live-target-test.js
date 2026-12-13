'use strict';
// U14.1a — đích phát trực tiếp (YouTube / Facebook / RTMP khác) ở lõi main/liveconf.js: danh sách đích cho phép (hằng số duy nhất), địa chỉ RTMP tự nhập,
// khoá luồng RIÊNG cho từng đích (không bao giờ chữ rõ, không lọt ra giao diện), đổi đích bị khoá khi đang phát, che khoá của mọi đích.
// U14.1b: dựng tham số ffmpeg theo đích (livecmd.js) + câu báo lỗi nói đúng tên đích + bộ phát nhận tên đích.
// (Lệnh IPC: U14.1c · giao diện: U14.1d.)
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const L = require('../main/liveconf'), C = require('../main/livecmd');
const { Store, Settings } = require('../main/store');

const fakeEnc = t => Buffer.from(t.split('').reverse().join('') + '#').toString('base64'), fakeDec = b => Buffer.from(b, 'base64').toString().slice(0, -1).split('').reverse().join('');
function mk(over) {
  const st = { live: null, busy: false, avail: true, sets: 0 };
  const env = Object.assign({ get: () => st.live, set: v => { st.sets++; st.live = JSON.parse(JSON.stringify(v)); }, crypt: { available: () => st.avail, encrypt: fakeEnc, decrypt: fakeDec }, pickFile: async () => '', exists: () => true, isLive: () => st.busy }, over || {});
  return { st, lc: L.createLiveConfig(env) };
}
const KY = 'yt00-aaaa-bbbb-cccc-dddd', KF = 'FB-1234567890-0-AbCdEfGh', KC = 'custom_key-9876';

(async () => {
  // 1) danh sách đích cho phép: một hằng số, đóng băng, máy chủ ghim sẵn đúng như plan
  assert.deepEqual(L.TARGET_IDS, ['youtube', 'facebook', 'custom']); assert.equal(L.TARGET_DEF, 'youtube');
  assert.equal(L.TARGETS.youtube.server, 'rtmp://a.rtmp.youtube.com/live2'); assert.equal(L.TARGETS.facebook.server, 'rtmps://live-api-s.facebook.com:443/rtmp'); assert.equal(L.TARGETS.custom.server, null);
  assert.equal(L.SERVER, L.TARGETS.youtube.server, 'SERVER cũ = máy chủ YouTube');
  assert.ok(Object.isFrozen(L.TARGETS) && Object.isFrozen(L.TARGETS.youtube) && Object.isFrozen(L.TARGET_IDS), 'danh sách đích bị đóng băng');
  assert.throws(() => { 'use strict'; L.TARGETS.facebook.server = 'rtmp://evil.example/x'; }, TypeError); assert.equal(L.TARGETS.facebook.server, 'rtmps://live-api-s.facebook.com:443/rtmp');
  for (const id of L.TARGET_IDS) assert.ok(/^[a-z]+$/.test(id));
  // đích lạ -> mặc định YouTube (kể cả tên hệ thống của Object)
  for (const bad of ['', 'twitch', 'YouTube', 'constructor', '__proto__', 'toString', 'hasOwnProperty', null, 5, {}, []]) assert.equal(L.normTarget(bad), 'youtube', 'normTarget ' + String(bad));
  for (const ok of L.TARGET_IDS) assert.equal(L.normTarget(ok), ok);
  assert.equal(L.normLive({ target: 'facebook' }).target, 'facebook'); assert.equal(L.normLive({ target: 'twitch' }).target, 'youtube');
  console.log('U14.1a danh sách đích: 3 đích, máy chủ ghim sẵn, đóng băng, đích lạ về YouTube: đạt');

  // 2) địa chỉ RTMP tự nhập: chỉ rtmp/rtmps, ký tự lạ bị cấm
  const good = [
    ['rtmp://live.example.com/app', 'rtmp://live.example.com/app'], ['rtmps://live.example.com:443/app/', 'rtmps://live.example.com:443/app'], ['RTMPS://Host.Example.COM:1936/Live/stream', 'rtmps://host.example.com:1936/Live/stream'],
    ['  rtmp://127.0.0.1:1935/live  ', 'rtmp://127.0.0.1:1935/live'], ['rtmp://192.168.1.20/live', 'rtmp://192.168.1.20/live'], ['rtmp://localhost/live', 'rtmp://localhost/live'], ['rtmp://x.com', 'rtmp://x.com'], ['rtmp://a-b.c.d.e/a_b.c-d/e', 'rtmp://a-b.c.d.e/a_b.c-d/e'], ['rtmp://x.com:0080/a', null]
  ];
  for (const [i, o] of good) { const r = L.normServer(i); if (o === null) assert.equal(r, '', 'cổng có số 0 đầu bị từ chối: ' + i); else assert.equal(r, o, 'hợp lệ: ' + i); }
  const bad = ['', '   ', null, undefined, 5, {}, [], 'live.example.com/app', 'http://x.com/a', 'https://x.com/a', 'ftp://x.com/a', 'rtmpe://x.com/a', 'rtsp://x.com/a', 'file:///c:/x', 'javascript:alert(1)', 'rtmp:/x.com/a', 'rtmp:x.com', 'rtmp://', 'rtmp:///app',
    'rtmp://user@x.com/a', 'rtmp://user:pw@x.com/a', 'rtmp://x.com/a?key=1', 'rtmp://x.com/a#f', 'rtmp://x.com/a b', 'rtmp://x.com/a\tb', 'rtmp://x.com/a\nb', 'rtmp://x.com/a\u0000b', 'rtmp://x.com/a\\b', 'rtmp://x.com\\a', "rtmp://x.com/a'b", 'rtmp://x.com/a"b', 'rtmp://x.com/a;b', 'rtmp://x.com/a|b', 'rtmp://x.com/a&b', 'rtmp://x.com/a`b', 'rtmp://x.com/$(x)', 'rtmp://x.com/a%20b', 'rtmp://x.com/tiếng-việt',
    'rtmp://x.com/../a', 'rtmp://x.com/a/..', 'rtmp://x.com/./a', 'rtmp://x.com/a//b', 'rtmp://x..com/a', 'rtmp://-x.com/a', 'rtmp://x.com-/a', 'rtmp://.x.com/a', 'rtmp://x.com./a', 'rtmp://[::1]/a', 'rtmp://x.com:/a', 'rtmp://x.com:0/a', 'rtmp://x.com:65536/a', 'rtmp://x.com:99999/a', 'rtmp://x.com:abc/a', 'rtmp://x.com:-1/a', 'rtmp://x.com:1:2/a',
    'rtmp://x.com/a/ rtmp://y.com/b', 'rtmp://x_y.com/a', 'rtmp://' + 'a'.repeat(250) + '.com/a', 'rtmp://x.com/' + 'a'.repeat(200)];
  for (const b of bad) assert.equal(L.normServer(b), '', 'phải từ chối: ' + JSON.stringify(b));
  assert.equal(L.serverOf('youtube', 'rtmp://x.com/a'), L.TARGETS.youtube.server, 'đích cố định bỏ qua customUrl'); assert.equal(L.serverOf('facebook', 'rtmp://x.com/a'), L.TARGETS.facebook.server);
  assert.equal(L.serverOf('custom', 'rtmp://x.com/a/'), 'rtmp://x.com/a'); assert.equal(L.serverOf('custom', ''), ''); assert.equal(L.serverOf('custom', 'http://x.com'), ''); assert.equal(L.serverOf('lạ', 'rtmp://x.com/a'), L.TARGETS.youtube.server, 'đích lạ -> YouTube, không bao giờ máy chủ lạ');
  assert.equal(L.normLive({ customUrl: 'http://x.com/a' }).customUrl, '', 'customUrl sai bị bỏ khi đọc từ file'); assert.equal(L.normLive({ customUrl: 'rtmp://X.com/a/' }).customUrl, 'rtmp://x.com/a');
  console.log('U14.1a địa chỉ RTMP khác: chỉ rtmp/rtmps, cấm user@, ?, #, dấu cách, \\, nháy, .., cổng sai, tên máy sai: đạt (' + good.length + ' hợp lệ, ' + bad.length + ' bị từ chối)');

  // 3) bộ điều khiển: đổi đích, nhập địa chỉ
  { const { st, lc } = mk(); let g = lc.get();
    assert.equal(g.target, 'youtube'); assert.equal(g.server, L.TARGETS.youtube.server); assert.equal(lc.takeServer(), L.TARGETS.youtube.server);
    for (const why of [null, 5, 'twitch', '', 'constructor', '__proto__']) assert.deepEqual(lc.setTarget(why), { ok: false, why: 'bad' }, 'setTarget ' + String(why)); assert.equal(st.sets, 0, 'đích lạ không ghi gì');
    g = lc.setTarget('facebook'); assert.ok(g.ok && g.target === 'facebook' && g.server === L.TARGETS.facebook.server); assert.equal(lc.takeServer(), L.TARGETS.facebook.server); assert.equal(st.live.target, 'facebook');
    // custom chưa nhập địa chỉ: server rỗng (bộ phát sẽ từ chối)
    g = lc.setTarget('custom'); assert.ok(g.ok && g.server === '' && lc.takeServer() === '' && g.customUrl === '');
    for (const [t, why] of [['', 'empty'], ['  ', 'empty'], [null, 'empty'], [5, 'empty'], ['http://x.com', 'bad'], ['rtmp://u@x.com/a', 'bad'], ['rtmp://x.com/a?k=1', 'bad']]) assert.equal(lc.setCustomUrl(t).why, why, 'setCustomUrl ' + String(t));
    assert.equal(lc.get().customUrl, '', 'địa chỉ sai không ghi');
    g = lc.setCustomUrl(' RTMP://Live.Example.com:1935/app/ '); assert.ok(g.ok && g.customUrl === 'rtmp://live.example.com:1935/app' && g.server === g.customUrl && lc.takeServer() === g.customUrl);
    assert.equal(lc.setCustomUrl('rtmp://bad host/a').why, 'bad'); assert.equal(lc.get().customUrl, 'rtmp://live.example.com:1935/app', 'lỗi thì giữ địa chỉ cũ');
    // đổi sang đích cố định thì máy chủ là máy chủ ghim sẵn, customUrl vẫn được nhớ
    g = lc.setTarget('youtube'); assert.equal(g.server, L.TARGETS.youtube.server); assert.equal(g.customUrl, 'rtmp://live.example.com:1935/app');
    assert.ok(lc.clearCustomUrl().ok); assert.equal(lc.get().customUrl, ''); assert.equal(st.live.customUrl, '');
    // đang phát: khoá đổi đích / địa chỉ
    st.busy = true; assert.equal(lc.setTarget('facebook').why, 'busy'); assert.equal(lc.setCustomUrl('rtmp://x.com/a').why, 'busy'); assert.equal(lc.clearCustomUrl().why, 'busy'); assert.equal(lc.get().target, 'youtube');
    assert.equal(lc.takeServer(), L.TARGETS.youtube.server, 'đang phát vẫn đọc được máy chủ cho bộ phát'); st.busy = false; }
  console.log('U14.1a bộ điều khiển: đổi đích, nhập/xoá địa chỉ, từ chối đích/địa chỉ lạ, khoá khi đang phát: đạt');

  // 4) khoá luồng riêng từng đích
  { const { st, lc } = mk();
    assert.ok(lc.setKey(KY).ok); assert.ok(lc.setTarget('facebook').ok); let g = lc.get(); assert.equal(g.hasKey, false, 'khoá YouTube không tính cho Facebook'); assert.deepEqual(g.hasKeys, { youtube: true, facebook: false, custom: false }); assert.equal(lc.takeKey(), '', 'Facebook chưa có khoá thì không lấy nhầm khoá YouTube');
    g = lc.setKey('rtmps://live-api-s.facebook.com:443/rtmp/' + KF); assert.ok(g.ok && g.hasKey); assert.equal(lc.takeKey(), KF); assert.deepEqual(g.hasKeys, { youtube: true, facebook: true, custom: false });
    assert.ok(lc.setTarget('custom').ok); assert.equal(lc.takeKey(), ''); assert.ok(lc.setKey(KC).ok); assert.equal(lc.takeKey(), KC);
    assert.ok(lc.setTarget('youtube').ok); assert.equal(lc.takeKey(), KY, 'quay lại YouTube: khoá cũ còn nguyên');
    // xoá chỉ xoá khoá đích đang chọn
    assert.ok(lc.setTarget('facebook').ok); g = lc.clearKey(); assert.ok(g.ok && !g.hasKey); assert.deepEqual(g.hasKeys, { youtube: true, facebook: false, custom: true }); assert.equal(st.live.keys.facebook, ''); assert.ok(st.live.keys.youtube && st.live.keys.custom);
    // không có khoá chữ rõ ở bất kỳ đâu
    const all = JSON.stringify(st.live) + JSON.stringify(lc.get()); for (const k of [KY, KF, KC]) assert.ok(!all.includes(k), 'không lộ khoá chữ rõ'); for (const e of Object.values(st.live.keys)) if (e) assert.ok(!JSON.stringify(lc.get()).includes(e), 'không lộ bản mã hoá ra giao diện');
    assert.ok(!('keys' in lc.get()) && !('keyEnc' in lc.get()));
    // redact che khoá của MỌI đích (kể cả đích không đang chọn)
    assert.ok(lc.setKey(KF).ok); const msg = 'lỗi ' + KY + ' / ' + KF + ' / ' + KC; assert.equal(lc.redact(msg), 'lỗi *** / *** / ***'); assert.equal(lc.redact(null), '');
    // đang phát: khoá bị khoá
    st.busy = true; assert.equal(lc.setKey(KF).why, 'busy'); assert.equal(lc.clearKey().why, 'busy'); assert.equal(lc.takeKey(), KF); st.busy = false;
    // không mã hoá được -> từ chối cho mọi đích, không ghi
    st.avail = false; const n = st.sets; for (const t of ['youtube', 'facebook', 'custom']) { st.live.target = t; assert.deepEqual(lc.setKey('abcd-efgh-ijkl'), { ok: false, why: 'nosafe' }); } assert.equal(st.sets, n); }
  console.log('U14.1a khoá luồng riêng từng đích: không lẫn khoá, xoá chỉ đích đang chọn, không lộ chữ rõ, che khoá mọi đích, khoá khi đang phát, nosafe: đạt');

  // 5) bản cũ (keyEnc) tự chuyển thành khoá YouTube; lưu thật vào file; không lộ khoá chữ rõ
  { const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-live-tg-')), cfg = path.join(tmp, 'cfg');
    const s0 = new Store(cfg); s0.set('live', { kbps: 6000, fps: 60, ffmpeg: '', keyEnc: fakeEnc(KY) }); s0.flush();
    const settings = new Settings(new Store(cfg)); assert.equal(settings.live.keys.youtube, fakeEnc(KY), 'keyEnc cũ -> keys.youtube'); assert.equal(settings.live.target, 'youtube'); assert.equal(settings.live.kbps, 6000);
    const lc = L.createLiveConfig({ get: () => settings.live, set: v => { settings.live = v; }, crypt: { available: () => true, encrypt: fakeEnc, decrypt: fakeDec }, pickFile: async () => '', exists: () => true, isLive: () => false });
    assert.equal(lc.takeKey(), KY, 'giải mã lại đúng khoá của bản cũ'); assert.equal(lc.get().hasKey, true);
    lc.setTarget('facebook'); lc.setKey(KF); lc.setTarget('custom'); lc.setCustomUrl('rtmp://live.example.com/app'); lc.setKey(KC); lc.setTarget('facebook'); settings.s.flush();
    const again = new Settings(new Store(cfg)); assert.equal(again.live.target, 'facebook'); assert.equal(again.live.customUrl, 'rtmp://live.example.com/app'); assert.ok(again.live.keys.youtube && again.live.keys.facebook && again.live.keys.custom); assert.ok(!('keyEnc' in again.live), 'ghi lại thì không còn keyEnc');
    for (const f of fs.readdirSync(tmp, { recursive: true })) { const p = path.join(tmp, String(f)); if (fs.statSync(p).isFile()) { const t = fs.readFileSync(p, 'utf8'); for (const k of [KY, KF, KC]) assert.ok(!t.includes(k), 'file ' + f + ' không chứa khoá chữ rõ'); } }
    // file bị sửa tay: đích lạ / địa chỉ lạ / khoá lạ -> về mặc định an toàn
    const s1 = new Store(cfg); s1.set('live', { target: 'twitch', customUrl: 'http://evil.example', keys: { youtube: '<script>', facebook: 5 } }); s1.flush();
    const bad = new Settings(new Store(cfg)).live; assert.equal(bad.target, 'youtube'); assert.equal(bad.customUrl, ''); assert.deepEqual(bad.keys, { youtube: '', facebook: '', custom: '' }); }
  console.log('U14.1a lưu thật: keyEnc cũ thành khoá YouTube, đích/địa chỉ/khoá lưu lại, file không chứa khoá chữ rõ, file sửa tay hỏng về mặc định: đạt');

  // 6) U14.1b: dựng lệnh theo đích
  { const base = { kbps: 4500, fps: 30, audio: 'input' };
    const last = a => a[a.length - 1];
    assert.equal(last(C.buildArgs({ ...base, key: KY })), L.TARGETS.youtube.server + '/' + KY, 'không truyền server = YouTube như cũ');
    assert.equal(last(C.buildArgs({ ...base, key: KF, server: L.TARGETS.facebook.server })), 'rtmps://live-api-s.facebook.com:443/rtmp/' + KF);
    assert.equal(last(C.buildArgs({ ...base, key: KC, server: 'rtmp://live.example.com:1935/app' })), 'rtmp://live.example.com:1935/app/' + KC);
    for (const bad of ['', 'http://x.com/a', 'rtmp://u@x.com/a', 'rtmp://x.com/a?k=1', 'rtmp://x.com/a b', 'rtmp://x.com/a/', 'RTMP://X.com/a', 'rtmp://x.com/a;calc', 5, {}, []]) assert.throws(() => C.buildArgs({ ...base, key: KY, server: bad }), /máy chủ/, 'server xấu: ' + JSON.stringify(bad));
    assert.throws(() => C.buildArgs({ ...base, key: 'a b', server: L.TARGETS.facebook.server }), /khoá/);
    // describe che khoá cho mọi máy chủ
    for (const [srv, k] of [[L.TARGETS.youtube.server, KY], [L.TARGETS.facebook.server, KF], ['rtmp://live.example.com:1935/app', KC], ['rtmp://x.com', KC]]) { const shown = C.describe(C.buildArgs({ ...base, key: k, server: srv })); assert.ok(!shown.includes(k) && shown.endsWith(srv + '/***'), shown.slice(-70)); }
    assert.ok(!C.describe(['-i', 'rtmps://a.b.com:443/x/y/' + KC]).includes(KC)); assert.equal(C.describe(null), '');
    // câu báo lỗi nói đúng tên đích
    for (const [name, want] of [['Facebook', /Facebook/], ['YouTube', /YouTube/], ['RTMP khác', /RTMP khác/], [undefined, /máy chủ phát/], ['', /máy chủ phát/]]) for (const line of ['Failed to resolve hostname x: Name or service not known', 'av_interleaved_write_frame(): Broken pipe', '[rtmp @ 0] Server returned 403 Forbidden']) { const r = C.classify(line, name); assert.ok(want.test(r.msg) && !/\{n\}/.test(r.msg), r.msg); }
    assert.ok(!/YouTube/.test(C.classify('Broken pipe').msg), 'mặc định không cứng «YouTube»'); assert.equal(C.classify('Unknown encoder \'libx264\'', 'Facebook').code, 'noh264');
    // prepare với cấu hình thật theo từng đích
    const { st, lc } = mk(); const exists = p => p === 'C:\\bin\\ffmpeg.exe', ENC = ' V....D libx264   x\n A....D aac   y\n';
    const cmd = C.createLiveCmd({ conf: lc, binDir: () => 'C:\\bin', pathDirs: () => [], isWin: true, exists, run: async (f, a) => a[0] === '-version' ? { code: 0, stdout: 'ffmpeg version 6.1', stderr: '' } : { code: 0, stdout: ENC, stderr: '' } });
    lc.setKey(KY); lc.setTarget('facebook'); lc.setKey(KF); lc.setTarget('custom'); lc.setKey(KC);
    lc.setTarget('youtube'); let p = await cmd.prepare({ audio: 'input' }); assert.ok(p.ok && last(p.args) === L.TARGETS.youtube.server + '/' + KY && p.name === 'YouTube' && !p.shown.includes(KY));
    lc.setTarget('facebook'); p = await cmd.prepare({ audio: 'input' }); assert.ok(p.ok && last(p.args) === L.TARGETS.facebook.server + '/' + KF && p.name === 'Facebook' && !p.shown.includes(KF), 'Facebook dùng khoá Facebook');
    assert.ok(!p.args.some(a => String(a).includes(KY) || String(a).includes(KC)), 'không lẫn khoá đích khác');
    lc.setTarget('custom'); p = await cmd.prepare({ audio: 'input' }); assert.deepEqual(p, { ok: false, why: 'noserver' }, 'RTMP khác chưa nhập địa chỉ thì không chạy');
    lc.setCustomUrl('rtmp://live.example.com:1935/app'); p = await cmd.prepare({ audio: 'silent' }); assert.ok(p.ok && last(p.args) === 'rtmp://live.example.com:1935/app/' + KC && p.name === 'RTMP khác' && !p.shown.includes(KC));
    lc.clearKey(); assert.deepEqual(await cmd.prepare({}), { ok: false, why: 'nokey' }, 'đích chưa có khoá thì nokey (không mượn khoá đích khác)');
    // file cài đặt bị sửa tay đích/địa chỉ lạ -> vẫn chỉ ra máy chủ hợp lệ (YouTube)
    st.live = { target: 'twitch', customUrl: 'http://evil.example', keys: { youtube: fakeEnc(KY) } }; p = await cmd.prepare({}); assert.ok(p.ok && last(p.args) === L.TARGETS.youtube.server + '/' + KY); }
  // bộ phát nhận tên đích và dùng cho câu báo lỗi
  { const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), sink = read('main/livesink.js');
    assert.ok(/classify\(line, c\.name\)/.test(sink) && /name: typeof p\.name === 'string' \? p\.name : ''/.test(sink), 'livesink truyền tên đích vào classify');
    assert.ok(!/YouTube/.test(sink.split('\n').filter(l => !/^\s*(\*|\/\/)/.test(l)).join('\n')), 'livesink không cứng «YouTube» trong câu báo'); }
  console.log('U14.1b dựng lệnh theo đích: máy chủ chỉ từ danh sách/địa chỉ sạch, che khoá mọi máy chủ, câu báo lỗi nói đúng tên đích, prepare theo từng đích (khoá riêng, noserver, nokey): đạt');

  // 7a) U14.1c: lệnh ở cửa sổ chủ
  { const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), mainJs = read('main/main.js'), ms = mainJs.indexOf('const methods'), me = mainJs.indexOf('\n};', ms), meth = mainJs.slice(ms, me);
    for (const [m, call] of [['liveSetTarget', 'liveConf.setTarget(id)'], ['liveSetCustomUrl', 'liveConf.setCustomUrl(t)'], ['liveClearCustomUrl', 'liveConf.clearCustomUrl()']]) assert.ok(meth.includes('  ' + m + ': ') && meth.includes(call), 'main có lệnh ' + m);
    assert.ok(!/takeKey|takeServer|prepare\(/.test(meth), 'không có lệnh nào lấy khoá/máy chủ chữ rõ');
    const nl = (meth.match(/^  live\w*:/gm) || []).map(x => x.trim().slice(0, -1)); assert.ok(nl.includes('liveSetTarget') && nl.includes('liveSetCustomUrl') && nl.includes('liveClearCustomUrl'));
    for (const f of ['main/server.js', 'web/app.js', 'main/preload.js', 'main/project.js', 'main/projectio.js', 'main/projectpack.js']) assert.ok(!/liveSetTarget|liveSetCustomUrl|liveClearCustomUrl/.test(read(f)), f + ' không có đường vào đổi đích');
    assert.ok(/hasKey/.test(mainJs.slice(mainJs.indexOf('liveConf.get().hasKey') - 40, mainJs.indexOf('liveConf.get().hasKey') + 60)), 'preflight dùng hasKey của đích đang chọn');
    // preflight: chuỗi gọi thật giữa lệnh và liveConf (môi trường giả như main): đổi đích đổi hasKey
    const { st, lc } = mk(); const api = { liveSetTarget: id => lc.setTarget(id), liveSetCustomUrl: t => lc.setCustomUrl(t), liveClearCustomUrl: () => lc.clearCustomUrl(), getLive: () => lc.get(), liveSetKey: t => lc.setKey(t) };
    assert.ok(api.liveSetKey(KY).ok); assert.equal(api.getLive().hasKey, true); assert.equal(api.liveSetTarget('facebook').hasKey, false, 'sang Facebook chưa có khoá: preflight không đòi ffmpeg cho khoá YouTube'); assert.equal(api.liveSetTarget('twitch').why, 'bad'); assert.equal(api.liveSetCustomUrl('rtmp://x.com/a?k=1').why, 'bad'); }
  console.log('U14.1c lệnh cửa sổ chủ: liveSetTarget / liveSetCustomUrl / liveClearCustomUrl có trong methods, không có lệnh lấy khoá/máy chủ, điện thoại/Dự án không có đường vào, hasKey theo đích đang chọn: đạt');

  // 7) nối dây: chưa có lệnh mới trong `methods` (U14.1c), không đụng điện thoại/Dự án
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), mainJs = read('main/main.js'), ms = mainJs.indexOf('const methods'), me = mainJs.indexOf('\n};', ms);
  assert.ok(!/takeKey|takeServer/.test(mainJs.slice(ms, me)), 'khoá / máy chủ chữ rõ không nằm trong `methods`');
  assert.ok(!/liveconf|takeServer|setTarget|setCustomUrl/.test(read('main/server.js')) && !/setTarget|setCustomUrl|takeServer|customUrl/.test(read('web/app.js')), 'điện thoại không có đường vào đích phát');
  assert.ok(!/customUrl|setCustomUrl/.test(read('main/project.js')) && !/customUrl/.test(read('main/projectio.js')) && !/customUrl/.test(read('main/projectpack.js')), 'file Dự án không chứa đích phát');
  console.log('U14.1a nối dây: khoá/máy chủ không đi qua methods, điện thoại và Dự án không có đường vào: đạt');
})().catch(e => { console.error(e); process.exit(1); });

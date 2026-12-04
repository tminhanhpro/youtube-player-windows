'use strict';
// GĐ21G.3 — main/recconf.js (cài đặt Ghi hình, logic thuần) + Settings.rec (lưu thật vào file) + nối dây ở main.js.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const C = require('../main/recconf');
const { Store, Settings } = require('../main/store');
const SR = require('../main/settingsreset');

(async () => {
  // chuẩn hoá: từng trường riêng, dữ liệu lạ về mặc định
  assert.deepEqual(C.normRec(null), { mbps: 8, cutMin: 30, dir: '' });
  assert.deepEqual(C.normRec({}), { mbps: 8, cutMin: 30, dir: '' });
  assert.deepEqual(C.normRec({ mbps: 12, cutMin: 0, dir: 'D:\\Quay' }), { mbps: 12, cutMin: 0, dir: 'D:\\Quay' });
  assert.equal(C.normRec({ mbps: 0 }).mbps, 1); assert.equal(C.normRec({ mbps: 999 }).mbps, 50); assert.equal(C.normRec({ mbps: 7.6 }).mbps, 8); assert.equal(C.normRec({ mbps: '6' }).mbps, 6);
  for (const bad of ['abc', null, NaN, Infinity, true, [], {}]) assert.equal(C.normRec({ mbps: bad }).mbps, 8, 'mbps lạ: ' + String(bad));
  assert.equal(C.normRec({ cutMin: -5 }).cutMin, 0); assert.equal(C.normRec({ cutMin: 9999 }).cutMin, 240); assert.equal(C.normRec({ cutMin: 0 }).cutMin, 0, '0 = không cắt, giữ nguyên'); assert.equal(C.normRec({ cutMin: 'x' }).cutMin, 30);
  for (const bad of ['', 'quay', 'rel/ative', 5, null, '..\\x', 'C:\\a\u0000b', 'D:\\' + 'x'.repeat(600)]) assert.equal(C.normRec({ dir: bad }).dir, '', 'dir lạ: ' + String(bad).slice(0, 20));
  assert.equal(C.normRec({ dir: '/home/u/q' }).dir, '/home/u/q'); assert.equal(C.normRec({ dir: '\\\\NAS\\share\\q' }).dir, '\\\\NAS\\share\\q'); assert.equal(C.normRec([1, 2]).mbps, 8); assert.equal(C.normRec('x').cutMin, 30);
  console.log('21G.3 chuẩn hoá Settings.rec (1–50 Mbps, 0–240 phút, thư mục tuyệt đối): đạt');

  // bộ điều khiển với môi trường giả
  function mk(over) {
    const st = { rec: null, recording: false, picks: [], writable: true, pickResult: '/mnt/q' };
    const env = Object.assign({
      get: () => st.rec, set: v => { st.rec = JSON.parse(JSON.stringify(v)); }, defaultDir: () => '/home/u/Videos/Youtube Player',
      pick: async d => { st.picks.push(d); return st.pickResult; }, writable: async () => st.writable, isRecording: () => st.recording
    }, over || {});
    return { st, rc: C.createRecConfig(env) };
  }
  { const { st, rc } = mk(); const g = rc.get();
    assert.deepEqual(g.rec, { mbps: 8, cutMin: 30, dir: '' }); assert.equal(g.bps, 8000000); assert.equal(g.dir, '/home/u/Videos/Youtube Player'); assert.equal(g.defaultDir, g.dir); assert.equal(g.custom, false);
    assert.deepEqual(g.limits, { mbpsMin: 1, mbpsMax: 50, cutMax: 240 }); assert.equal(st.rec, null, 'đọc không ghi');
    // set: chỉ hai số; ép khoảng; trường không phải số giữ nguyên; KHÔNG nhận dir
    let r = rc.set({ mbps: 12, cutMin: 10 }); assert.deepEqual(r.rec, { mbps: 12, cutMin: 10, dir: '' }); assert.equal(r.bps, 12000000); assert.deepEqual(st.rec, { mbps: 12, cutMin: 10, dir: '' });
    r = rc.set({ mbps: 500 }); assert.equal(r.rec.mbps, 50); assert.equal(r.rec.cutMin, 10, 'trường không gửi thì giữ');
    r = rc.set({ mbps: 'abc', cutMin: null }); assert.deepEqual(r.rec, { mbps: 50, cutMin: 10, dir: '' }, 'không phải số thì giữ nguyên');
    r = rc.set({ cutMin: 0 }); assert.equal(r.rec.cutMin, 0, '0 hợp lệ (tắt cắt)'); r = rc.set({ cutMin: -3 }); assert.equal(r.rec.cutMin, 0); r = rc.set({ cutMin: 1e9 }); assert.equal(r.rec.cutMin, 240);
    r = rc.set({ dir: 'C:\\Windows\\System32', mbps: 9 }); assert.equal(r.rec.dir, '', 'setRec không đổi được thư mục'); assert.equal(r.rec.mbps, 9);
    r = rc.set(null); assert.equal(r.rec.mbps, 9); r = rc.set('x'); assert.equal(r.rec.mbps, 9); r = rc.set(true); assert.equal(r.rec.mbps, 9);
    r = rc.set({ mbps: true, cutMin: '' }); assert.equal(r.rec.mbps, 9, 'true không phải số'); }
  // chọn thư mục
  { const { st, rc } = mk(); let r = await rc.pickDir();
    assert.equal(r.ok, true); assert.equal(r.dir, '/mnt/q'); assert.equal(r.custom, true); assert.equal(st.rec.dir, '/mnt/q'); assert.deepEqual(st.picks, ['/home/u/Videos/Youtube Player'], 'hộp chọn mở ở thư mục đang dùng'); assert.equal(rc.dirNow(), '/mnt/q');
    st.pickResult = '/home/u/Videos/Youtube Player'; r = await rc.pickDir(); assert.equal(r.ok, true); assert.equal(st.rec.dir, '', 'chọn đúng thư mục mặc định thì về mặc định'); assert.equal(r.custom, false); assert.equal(st.picks[1], '/mnt/q', 'đang dùng thư mục tuỳ chọn thì hộp chọn mở ở đó');
    st.pickResult = '/mnt/q'; await rc.pickDir(); st.pickResult = ''; r = await rc.pickDir(); assert.deepEqual(r, { ok: false, why: 'cancel' }); assert.equal(st.rec.dir, '/mnt/q', 'bỏ qua thì giữ nguyên'); assert.equal(st.picks[3], '/mnt/q', 'mở lại ở thư mục tuỳ chọn');
    st.pickResult = 'tuong-doi'; r = await rc.pickDir(); assert.deepEqual(r, { ok: false, why: 'bad' });
    st.pickResult = '/mnt/khong-ghi'; st.writable = false; r = await rc.pickDir(); assert.deepEqual(r, { ok: false, why: 'nowrite' }); assert.equal(st.rec.dir, '/mnt/q', 'không ghi được thì không đổi');
    r = rc.resetDir(); assert.equal(r.ok, true); assert.equal(st.rec.dir, ''); assert.equal(rc.dirNow(), '/home/u/Videos/Youtube Player');
    // giữ nguyên số khi đổi thư mục
    rc.set({ mbps: 20, cutMin: 5 }); st.writable = true; st.pickResult = '/mnt/q'; await rc.pickDir(); assert.deepEqual(st.rec, { mbps: 20, cutMin: 5, dir: '/mnt/q' }); }
  // đang ghi: không đổi thư mục; chất lượng/số phút vẫn lưu được (có hiệu lực lần sau)
  { const { st, rc } = mk(); st.recording = true; const before = JSON.stringify(st.rec);
    assert.deepEqual(await rc.pickDir(), { ok: false, why: 'busy' }); assert.equal(st.picks.length, 0, 'không mở hộp chọn khi đang ghi'); assert.deepEqual(rc.resetDir(), { ok: false, why: 'busy' }); assert.equal(JSON.stringify(st.rec), before);
    assert.equal(rc.set({ mbps: 4 }).rec.mbps, 4);
    st.recording = false; st.pick = null; let started = false;
    const m2 = mk({ pick: async () => { m2.st.recording = true; return '/mnt/q'; } }); assert.deepEqual(await m2.rc.pickDir(), { ok: false, why: 'busy' }, 'bấm Bắt đầu lúc hộp chọn đang mở thì không đổi'); assert.equal(m2.st.rec, null); }
  // môi trường hỏng không làm sập
  { const rc = C.createRecConfig({ get: () => { throw new Error('x'); } }); assert.throws(() => rc.get()); }
  { const { rc } = mk({ pick: async () => { throw new Error('dialog'); } }); assert.deepEqual(await rc.pickDir(), { ok: false, why: 'cancel' }); }
  { const { rc } = mk({ writable: async () => { throw new Error('io'); } }); assert.deepEqual(await rc.pickDir(), { ok: false, why: 'nowrite' }); }
  console.log('21G.3 bộ điều khiển cài đặt: ép khoảng, chọn/đặt lại thư mục, đang ghi thì khoá thư mục: đạt');

  // Settings.rec thật (ghi ra file, đọc lại bằng Store mới)
  { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-rec-')), s1 = new Settings(new Store(dir));
    assert.deepEqual(s1.rec, { mbps: 8, cutMin: 30, dir: '' }); assert.equal(s1.s.get('rec', undefined), undefined, 'đọc không tự ghi');
    s1.rec = { mbps: 14, cutMin: 45, dir: '/mnt/q' }; s1.s.flush();
    const s2 = new Settings(new Store(dir)); assert.deepEqual(s2.rec, { mbps: 14, cutMin: 45, dir: '/mnt/q' }, 'lưu qua lần mở app sau');
    s2.rec = { mbps: 'lạ', cutMin: 'lạ', dir: 'lạ' }; assert.deepEqual(s2.rec, { mbps: 8, cutMin: 30, dir: '' });
    s2.s.set('rec', 'hỏng'); assert.deepEqual(s2.rec, { mbps: 8, cutMin: 30, dir: '' }, 'file cài đặt hỏng vẫn đọc ra mặc định');
    // Về mặc định KHÔNG đụng Ghi hình
    assert.ok(SR.KEPT.includes('rec')); assert.ok(!SR.KEYS.includes('rec'), 'Về mặc định không xoá cài đặt Ghi hình');
    s2.rec = { mbps: 20, cutMin: 5, dir: '/mnt/q' }; const n = SR.reset(s2.s); assert.deepEqual(s2.rec, { mbps: 20, cutMin: 5, dir: '/mnt/q' }); fs.rmSync(dir, { recursive: true, force: true }); }
  console.log('21G.3 Settings.rec lưu/đọc thật, hỏng thì về mặc định, Về mặc định không đụng: đạt');

  // nối dây ở main.js; điện thoại không có đường vào; renderer không gửi được đường dẫn
  { const mainSrc = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8'), srv = fs.readFileSync(path.join(__dirname, '..', 'main', 'server.js'), 'utf8');
    for (const m of ['getRec', 'setRec', 'recPickDir', 'recResetDir', 'recOpenFolder']) { assert.ok(new RegExp('\\b' + m + ': ').test(mainSrc), 'methods.' + m); assert.ok(!srv.includes(m), 'server.js (điện thoại) không biết ' + m); }
    assert.ok(/dir: \(\) => recConf\.dirNow\(\)/.test(mainSrc), 'bộ ghi file hỏi thư mục từ cài đặt'); assert.ok(!/path\.join\(app\.getPath\('videos'\), 'Youtube Player'\),\s*\n\s*mkdir/.test(mainSrc), 'không còn thư mục cố định');
    assert.ok(/isRecording: \(\) => !!\(recSink && recSink\.state\(\)\.active\)/.test(mainSrc), 'đang ghi thì khoá đổi thư mục');
    assert.ok(/setRec: o => recConf\.set\(o\)/.test(mainSrc)); assert.ok(/properties: \['openDirectory', 'createDirectory'\]/.test(mainSrc));
    const rp = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'recorder.js'), 'utf8'); assert.ok(!/setRec|recPickDir/.test(rp), 'bộ ghi ở renderer chỉ ĐỌC cài đặt (getRec)');
    assert.ok(/recorder-test/.test(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'))); }
  console.log('21G.3 nối dây ở main.js, điện thoại không có đường vào: đạt');
  console.log('recconf-test: ĐẠT');
})().catch(e => { console.error(e); process.exit(1); });

'use strict';
// GĐ21P.2 — main/livecmd.js: tìm ffmpeg, dựng dòng lệnh phát YouTube Live, đọc tiến độ / phân loại lỗi, kiểm tra nối dây ở main.js.
// Có thêm một đoạn chạy ffmpeg THẬT (nếu máy có ffmpeg): đẩy WebM vào stdin, mã hoá ra file thay cho RTMP, kiểm tra H.264/AAC/khung chính.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const C = require('../main/livecmd');
const L = require('../main/liveconf');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

(async () => {
  // ---- tìm ffmpeg ----
  const files = new Set();
  const ex = p => files.has(p);
  files.clear(); files.add('C:\\u\\ffmpeg.exe'); files.add('C:\\app\\bin\\ffmpeg.exe'); files.add('D:\\tools\\ffmpeg.exe');
  const base = { binDir: 'C:\\app\\bin', pathDirs: ['C:\\Windows', 'D:\\tools'], isWin: true, exists: ex };
  assert.deepEqual(C.findFfmpeg({ ...base, user: 'C:\\u\\ffmpeg.exe' }), { ok: true, path: 'C:\\u\\ffmpeg.exe', source: 'user' }, 'file người dùng chọn đứng đầu');
  assert.deepEqual(C.findFfmpeg({ ...base, user: '' }), { ok: true, path: 'C:\\app\\bin\\ffmpeg.exe', source: 'bin' });
  files.delete('C:\\app\\bin\\ffmpeg.exe');
  assert.deepEqual(C.findFfmpeg({ ...base }), { ok: true, path: 'D:\\tools\\ffmpeg.exe', source: 'path' });
  files.delete('D:\\tools\\ffmpeg.exe'); assert.deepEqual(C.findFfmpeg({ ...base }), { ok: false, why: 'none' });
  files.add('C:\\app\\bin\\ffmpeg.exe');
  files.delete('C:\\u\\ffmpeg.exe'); assert.deepEqual(C.findFfmpeg({ ...base, user: 'C:\\u\\ffmpeg.exe' }), { ok: false, why: 'usermissing', path: 'C:\\u\\ffmpeg.exe' }, 'file người dùng chọn mà mất: BÁO, không âm thầm dùng cái khác');
  assert.deepEqual(C.findFfmpeg({ binDir: '/x/bin', pathDirs: ['/usr/bin'], isWin: false, exists: p => p === '/usr/bin/ffmpeg' }), { ok: true, path: '/usr/bin/ffmpeg', source: 'path' });
  assert.deepEqual(C.findFfmpeg(null), { ok: false, why: 'none' }); assert.equal(C.findFfmpeg({ ...base, exists: () => { throw new Error('x'); } }).ok, false, 'exists ném lỗi thì coi như không có');
  console.log('21P.2 tìm ffmpeg (file chọn > bin > PATH, file chọn mất thì báo): đạt');

  // ---- đọc kết quả dò ----
  const ENC = ' V....D libx264              libx264 H.264\n A....D aac                  AAC (Advanced Audio Coding)\n A....D libopus              Opus\n';
  assert.deepEqual(C.parseProbe('ffmpeg version 6.1.1-essentials_build-www.gyan.dev Copyright', ENC), { version: '6.1.1-essentials_build-www.gyan.dev', h264: true, aac: true });
  assert.deepEqual(C.parseProbe('ffmpeg version N-1', ' V....D libopenh264  OpenH264\n A....D libfdk_aac  x\n'), { version: 'N-1', h264: false, aac: false }, 'libopenh264 / libfdk_aac không tính là libx264 / aac');
  assert.deepEqual(C.parseProbe(null, null), { version: '', h264: false, aac: false });
  console.log('21P.2 đọc ffmpeg -version / -encoders: đạt');

  // ---- dòng lệnh ----
  const KEY = 'abcd-1234-efgh-5678-zzzz';
  const a = C.buildArgs({ kbps: 4500, fps: 30, key: KEY, audio: 'input' });
  const at = k => a[a.indexOf(k) + 1];
  assert.equal(a[a.length - 1], 'rtmp://a.rtmp.youtube.com/live2/' + KEY, 'khoá là phần tử cuối, máy chủ cố định của YouTube'); assert.deepEqual(a.slice(-3, -1), ['-f', 'flv']);
  assert.equal(a.filter(x => x.includes(KEY)).length, 1, 'khoá chỉ xuất hiện ĐÚNG MỘT lần');
  assert.equal(at('-i'), 'pipe:0'); assert.equal(at('-f'), 'webm'); assert.equal(at('-c:v'), 'libx264'); assert.equal(at('-c:a'), 'aac'); assert.equal(at('-preset'), 'veryfast');
  assert.equal(at('-b:v'), '4500k'); assert.equal(at('-maxrate'), '4500k'); assert.equal(at('-bufsize'), '9000k', 'bufsize = 2 × tốc độ');
  assert.equal(at('-g'), '60'); assert.equal(at('-keyint_min'), '60'); assert.equal(at('-sc_threshold'), '0', 'khung chính mỗi 2 giây (fps × 2)');
  assert.equal(at('-vf'), "fps=30,scale=w='min(1920,iw)':h='min(1080,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,format=yuv420p");
  assert.equal(a.filter(x => x === '-i').length, 1); assert.ok(a.includes('0:a:0?'), 'tiếng trong luồng: có thì lấy, không có thì bỏ qua'); assert.ok(!a.includes('anullsrc=r=44100:cl=stereo'));
  assert.ok(!a.includes('+genpts+nobuffer') && !a.some(x => /nobuffer/.test(x)), 'KHÔNG dùng nobuffer: ffmpeg thật làm rơi khung chính đầu của WebM qua pipe'); assert.equal(at('-thread_queue_size'), '512', 'hàng đợi đọc stdin đủ lớn');
  assert.ok(a.every(x => typeof x === 'string'), 'mọi đối số là chuỗi (không qua shell)');
  const s = C.buildArgs({ kbps: 6000, fps: 60, key: KEY, audio: 'silent' });
  assert.equal(s.filter(x => x === '-i').length, 2); assert.ok(s.includes('anullsrc=r=44100:cl=stereo')); assert.ok(s.includes('1:a:0') && !s.includes('0:a:0?')); assert.ok(s.includes('-shortest'));
  assert.equal(s[s.indexOf('-g') + 1], '120'); assert.equal(s[s.indexOf('-b:v') + 1], '6000k');
  // số lạ bị ép
  const w = C.encodeArgs({ kbps: 'x', fps: 29 }); assert.equal(w[w.indexOf('-b:v') + 1], '4500k'); assert.match(w[w.indexOf('-vf') + 1], /^fps=30,/);
  assert.equal(C.encodeArgs({ kbps: 1 })[C.encodeArgs({ kbps: 1 }).indexOf('-b:v') + 1], '500k'); assert.equal(C.encodeArgs({ kbps: 99999 })[C.encodeArgs({ kbps: 99999 }).indexOf('-b:v') + 1], '20000k');
  assert.ok(!C.encodeArgs({}).some(x => /rtmp/.test(x)), 'encodeArgs không có đích ra');
  // khoá xấu không bao giờ lọt vào dòng lệnh
  for (const bad of ['', 'abc', 'a b c d', 'abcd; calc', 'abcd&&x', 'abcd\nxyz', '../../x1234', null, 5, 'x'.repeat(101), 'khóa-việt-nam']) assert.throws(() => C.buildArgs({ key: bad }), /khoá/, 'khoá xấu: ' + String(bad));
  // log không lộ khoá
  const shown = C.describe(a); assert.ok(!shown.includes(KEY) && shown.endsWith('rtmp://a.rtmp.youtube.com/live2/***'), shown.slice(-60)); assert.equal(C.describe(null), '');
  assert.ok(!C.describe(['-i', 'rtmps://a.rtmps.youtube.com:443/live2/' + KEY]).includes(KEY));
  console.log('21P.2 dòng lệnh (H.264 veryfast, CBR theo kbps, khung chính 2 giây, ≤ 1080p, tiếng im khi cần, khoá chỉ một lần ở cuối, khoá xấu bị từ chối, log che khoá): đạt');

  // ---- tiến độ + phân loại lỗi ----
  assert.deepEqual(C.parseProgress('frame=  120 fps= 30 q=28.0 size=    1024kB time=00:00:04.00 bitrate=2097.2kbits/s speed=1.01x'), { frame: 120, fps: 30, kbps: 2097.2, speed: 1.01 });
  assert.deepEqual(C.parseProgress('frame=    5 fps=0.0 q=0.0 size=N/A time=00:00:00.00 bitrate=N/A speed=   0x'), { frame: 5, fps: 0, kbps: 0, speed: 0 });
  assert.equal(C.parseProgress('Input #0, matroska,webm, from pipe:0:'), null); assert.equal(C.parseProgress(null), null);
  assert.equal(C.load(1.0), 'ok'); assert.equal(C.load(0.95), 'ok'); assert.equal(C.load(0.9), 'slow'); assert.equal(C.load(0.79), 'bad'); assert.equal(C.load(NaN), 'ok');
  const K = (t, code, fatal) => { const r = C.classify(t); assert.ok(r, t); assert.equal(r.code, code, t); assert.equal(r.fatal, fatal, t); assert.ok(r.msg && !/\*\*\*/.test(r.msg)); };
  K("Unknown encoder 'libx264'", 'noh264', true); K('pipe:0: Invalid data found when processing input', 'badin', true);
  K('Failed to resolve hostname a.rtmp.youtube.com: Name or service not known', 'net', true); K('av_interleaved_write_frame(): Broken pipe', 'drop', true);
  K('[rtmp @ 0000] Server returned 403 Forbidden', 'refused', true); K('[tcp @ 0x1] Connection to tcp://a.rtmp.youtube.com:1935 failed: Connection refused', 'refused', true);
  K('Non-monotonous DTS in output stream 0:1; previous: 5, current: 3', 'timing', false); K('Past duration 0.99 too large', 'timing', false);
  assert.equal(C.classify('Stream mapping:'), null); assert.equal(C.classify(''), null); assert.equal(C.classify(null), null);
  console.log('21P.2 đọc tiến độ (speed → ok/chậm/không theo kịp) và phân loại lỗi ffmpeg (tiếng Việt, đã che khoá): đạt');

  // ---- bộ điều phối (env giả) ----
  const okRun = async (file, args) => args[0] === '-version' ? { code: 0, stdout: 'ffmpeg version 6.1.1 x', stderr: '' } : { code: 0, stdout: ENC, stderr: '' };
  function mk(over) {
    const st = { conf: { kbps: 4500, fps: 30, ffmpeg: '', hasKey: true }, key: KEY, runs: [] };
    const env = Object.assign({
      conf: { get: () => st.conf, takeKey: () => st.key }, binDir: () => 'C:\\app\\bin', pathDirs: () => [], isWin: true, exists: p => p === 'C:\\app\\bin\\ffmpeg.exe',
      run: async (f, a, t) => { st.runs.push([f, a, t]); return okRun(f, a); }
    }, over || {});
    return { st, lc: C.createLiveCmd(env) };
  }
  { const { st, lc } = mk(); const c = await lc.check(); assert.deepEqual(c, { ok: true, why: '', path: 'C:\\app\\bin\\ffmpeg.exe', source: 'bin', version: '6.1.1', h264: true, aac: true });
    assert.equal(st.runs.length, 2); assert.ok(st.runs.every(r => r[2] === C.PROBE_MS), 'có giới hạn thời gian');
    const p = await lc.prepare({ audio: 'input' }); assert.ok(p.ok && p.file === 'C:\\app\\bin\\ffmpeg.exe' && p.source === 'bin'); assert.equal(p.args[p.args.length - 1], 'rtmp://a.rtmp.youtube.com/live2/' + KEY);
    assert.ok(!p.shown.includes(KEY), 'chuỗi để hiện/ghi log không có khoá'); assert.ok(p.args.includes('4500k'));
    st.conf = { kbps: 8000, fps: 60, ffmpeg: '' }; const p2 = await lc.prepare({ audio: 'silent' }); assert.ok(p2.args.includes('8000k') && p2.args.includes('120') && p2.args.includes('anullsrc=r=44100:cl=stereo'), 'dùng kbps/fps trong cài đặt'); }
  { const { st, lc } = mk(); st.key = ''; assert.deepEqual(await lc.prepare({}), { ok: false, why: 'nokey' }, 'chưa có khoá thì không chạy'); }
  { const { lc } = mk({ exists: () => false }); assert.equal((await lc.check()).why, 'none'); assert.equal((await lc.prepare({})).why, 'none'); }
  { const { st, lc } = mk(); st.conf = { kbps: 4500, fps: 30, ffmpeg: 'C:\\gone\\ffmpeg.exe' }; const c = await lc.check(); assert.equal(c.why, 'usermissing'); assert.equal(c.path, 'C:\\gone\\ffmpeg.exe'); }
  { const { lc } = mk({ run: async () => ({ code: 1, stdout: '', stderr: 'boom' }) }); assert.equal((await lc.check()).why, 'run'); }
  { const { lc } = mk({ run: async () => { throw new Error('spawn EACCES'); } }); assert.equal((await lc.check()).why, 'run', 'không chạy được thì báo run, không ném lỗi'); }
  { const { lc } = mk({ run: async (f, a) => a[0] === '-version' ? { code: 0, stdout: 'ffmpeg version 5', stderr: '' } : { code: 0, stdout: ' A....D aac  AAC\n', stderr: '' } }); const c = await lc.check(); assert.equal(c.why, 'noh264'); assert.equal(c.ok, false); assert.equal((await lc.prepare({})).why, 'noh264'); }
  { const { lc } = mk({ run: async (f, a) => a[0] === '-version' ? { code: 0, stdout: 'ffmpeg version 5', stderr: '' } : { code: 0, stdout: ' V....D libx264  x\n', stderr: '' } }); assert.equal((await lc.check()).why, 'noaac'); }
  { const lc = C.createLiveCmd({}); assert.equal((await lc.check()).ok, false); assert.equal((await lc.prepare({})).ok, false); }
  console.log('21P.2 bộ điều phối: kiểm tra ffmpeg (không có / file chọn mất / không chạy được / thiếu H.264 / thiếu AAC), prepare cần khoá + ffmpeg đạt: đạt');

  // ---- ffmpeg THẬT (nếu có): WebM vào stdin -> H.264 + AAC, khung chính 2 giây, ≤ 1080p ----
  const probe = cp.spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
  if (probe.error || probe.status !== 0) console.log('21P.2 (bỏ qua đoạn ffmpeg thật: máy này không có ffmpeg)');
  else {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-livecmd-'));
    const real = await C.createLiveCmd({ conf: { get: () => ({ ffmpeg: '' }), takeKey: () => KEY }, binDir: () => null, pathDirs: () => String(process.env.PATH || '').split(path.delimiter), isWin: false, exists: p => { try { return fs.statSync(p).isFile(); } catch (e) { return false; } },
      run: (f, args, ms) => new Promise(res => { const r = cp.spawnSync(f, args, { encoding: 'utf8', timeout: ms }); res({ code: r.status == null ? -1 : r.status, stdout: r.stdout || '', stderr: r.stderr || '' }); }) }).check();
    if (!real.ok) console.log('21P.2 (bỏ qua đoạn ffmpeg thật: ' + real.why + ')');
    else {
      assert.equal(real.h264, true); assert.equal(real.aac, true); assert.ok(real.version);
      const src = path.join(tmp, 'in.webm'), out = path.join(tmp, 'out.mp4');
      // nguồn giả giống MediaRecorder: 2560×1440 (lớn hơn 1080p), vp8 + opus, 6 giây
      let r = cp.spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=2560x1440:r=25', '-f', 'lavfi', '-i', 'sine=f=440:r=48000', '-t', '6', '-c:v', 'libvpx', '-b:v', '2M', '-deadline', 'realtime', '-cpu-used', '8', '-c:a', 'libopus', src], { encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
      const args = C.encodeArgs({ kbps: 2500, fps: 30, audio: 'input' }).concat(['-y', '-f', 'mp4', out]);
      const t0 = Date.now(); r = cp.spawnSync('ffmpeg', args, { input: fs.readFileSync(src), encoding: 'utf8', maxBuffer: 1 << 26 }); assert.equal(r.status, 0, r.stderr);
      const pr = JSON.parse(cp.spawnSync('ffprobe', ['-v', 'error', '-show_streams', '-show_entries', 'stream=codec_name,width,height,r_frame_rate,pix_fmt', '-of', 'json', out], { encoding: 'utf8' }).stdout).streams;
      const v = pr.find(x => x.codec_name === 'h264'), au = pr.find(x => x.codec_name === 'aac');
      assert.ok(v && au, 'có cả H.264 và AAC'); assert.equal(v.width, 1920); assert.equal(v.height, 1080, '2560×1440 thu về 1920×1080'); assert.equal(v.r_frame_rate, '30/1'); assert.equal(v.pix_fmt, 'yuv420p');
      const kf = cp.spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'packet=pts_time,flags', '-of', 'csv=p=0', out], { encoding: 'utf8' }).stdout.split('\n').filter(l => /,K/.test(l)).map(l => Number(l.split(',')[0]));
      assert.ok(kf.length >= 2 && kf.length <= 4, 'khung chính khoảng mỗi 2 giây: ' + kf.join(' '));
      for (let i = 1; i < kf.length; i++) assert.ok(Math.abs(kf[i] - kf[i - 1] - 2) < 0.2, 'khoảng cách khung chính ≈ 2 giây: ' + kf.join(' '));
      // nguồn NHỎ hơn 1080p không bị phóng to: 640×360 giữ 640×360
      const src3 = path.join(tmp, 'in3.webm'), out3 = path.join(tmp, 'out3.mp4');
      r = cp.spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=25', '-t', '2', '-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '8', src3], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr);
      r = cp.spawnSync('ffmpeg', C.encodeArgs({ kbps: 1500, fps: 25, audio: 'silent' }).concat(['-y', '-f', 'mp4', out3]), { input: fs.readFileSync(src3), encoding: 'utf8', maxBuffer: 1 << 26 }); assert.equal(r.status, 0, r.stderr);
      const v3 = JSON.parse(cp.spawnSync('ffprobe', ['-v', 'error', '-show_streams', '-show_entries', 'stream=codec_name,width,height', '-of', 'json', out3], { encoding: 'utf8' }).stdout).streams.find(x => x.codec_name === 'h264'); assert.equal(v3.width, 640); assert.equal(v3.height, 360, 'nguồn nhỏ giữ nguyên, không phóng to');
      // nguồn không có tiếng + audio:'silent' -> vẫn có đường tiếng AAC
      const src2 = path.join(tmp, 'in2.webm'), out2 = path.join(tmp, 'out2.mp4');
      r = cp.spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=641x361:r=25', '-t', '3', '-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '8', src2], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr);
      r = cp.spawnSync('ffmpeg', C.encodeArgs({ kbps: 1500, fps: 25, audio: 'silent' }).concat(['-y', '-f', 'mp4', out2]), { input: fs.readFileSync(src2), encoding: 'utf8', maxBuffer: 1 << 26 }); assert.equal(r.status, 0, r.stderr);
      const pr2 = JSON.parse(cp.spawnSync('ffprobe', ['-v', 'error', '-show_streams', '-show_entries', 'stream=codec_name,width,height', '-of', 'json', out2], { encoding: 'utf8' }).stdout).streams;
      assert.ok(pr2.find(x => x.codec_name === 'aac'), 'nguồn không tiếng vẫn có AAC (tiếng im)'); const v2 = pr2.find(x => x.codec_name === 'h264'); assert.equal(v2.width % 2, 0); assert.equal(v2.height % 2, 0, 'kích thước lẻ bị làm chẵn (' + v2.width + '×' + v2.height + ')');
      // đích RTMP không tới được: ffmpeg báo lỗi mà classify nhận ra, và log không có khoá
      const dead = C.buildArgs({ kbps: 1500, fps: 25, key: KEY, audio: 'input' }); dead[dead.length - 1] = 'rtmp://127.0.0.1:9/live2/' + KEY;
      r = cp.spawnSync('ffmpeg', dead, { input: fs.readFileSync(src2), encoding: 'utf8', timeout: 20000, maxBuffer: 1 << 26 }); assert.notEqual(r.status, 0);
      const lines = String(r.stderr).split(/[\r\n]+/), hit = lines.map(C.classify).find(Boolean); assert.ok(hit && hit.fatal && ['refused', 'drop', 'net'].includes(hit.code), 'lỗi nối RTMP được nhận ra: ' + JSON.stringify(hit) + ' / ' + lines.slice(-3).join(' | '));
      fs.rmSync(tmp, { recursive: true, force: true });
      console.log('21P.2 ffmpeg THẬT (' + real.version + '): WebM → H.264 1920×1080 30 fps + AAC, khung chính 2 giây, nguồn không tiếng vẫn có AAC, kích thước lẻ → chẵn, lỗi nối RTMP nhận ra được: đạt');
    }
  }

  // ---- nối dây main.js ----
  const mainJs = read('main/main.js'), srv = read('main/server.js'), app = read('web/app.js'), pkg = read('package.json');
  assert.ok(/require\('\.\/livecmd'\)/.test(mainJs) && /livecmdMod\.createLiveCmd\(/.test(mainJs), 'main nạp và tạo bộ dựng lệnh');
  assert.ok(/  liveCheck:/.test(mainJs), 'có lệnh liveCheck cho giao diện'); const ms = mainJs.indexOf('const methods'), me = mainJs.indexOf('\n};', ms);
  assert.ok(!/prepare\(|takeKey|buildArgs|keyEnc/.test(mainJs.slice(ms, me)), '`methods` không có prepare/khoá/dòng lệnh (khoá không đi qua IPC)');
  assert.ok(!/livecmd|liveCheck|buildArgs/.test(srv) && !/liveCheck|livecmd/.test(app), 'điện thoại không có đường vào');
  assert.ok(/env\.run\(f\.path, \['-version'\]/.test(read('main/livecmd.js')) && /windowsHide: true/.test(mainJs.slice(mainJs.indexOf('livecmdMod.createLiveCmd('), mainJs.indexOf('livecmdMod.createLiveCmd(') + 1500)), 'chạy ffmpeg không hiện cửa sổ console');
  assert.ok(!/shell:\s*true/.test(read('main/livecmd.js') + mainJs.slice(mainJs.indexOf('livecmdMod.createLiveCmd('), mainJs.indexOf('livecmdMod.createLiveCmd(') + 1500)), 'không dùng shell');
  assert.ok(/node scripts\/livecmd-test\.js/.test(pkg), 'đã thêm vào npm run check');
  assert.ok(!/ffmpeg\.exe|"ffmpeg"/.test(JSON.stringify(JSON.parse(pkg).build.files)), 'không đóng gói ffmpeg kèm app');
  console.log('21P.2 nối dây main: liveCheck, khoá không đi qua methods, không qua shell, không đóng gói ffmpeg, điện thoại không có đường vào: đạt');
})().catch(e => { console.error(e); process.exit(1); });

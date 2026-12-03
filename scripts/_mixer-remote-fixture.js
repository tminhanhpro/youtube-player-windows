'use strict';
// Dựng sẵn "máy tính giả" cho test điện thoại điều khiển Bàn LED (GĐ14.8): server thật + Clips thật + Mixer thật.
// mixerApi dựng đúng như main.js (clipTake/toK), chỉ thay ledClip bằng prepClip với URL giả.
const os = require('os'), path = require('path'), fs = require('fs');
const { Store, Settings } = require('../main/store');
const { Controller } = require('../main/controller');
const { KaraokeServer } = require('../main/server');
const { Clips } = require('../main/clips');
const { Mixer, prepClip, tplClip, fxClip } = require('../main/mixer');
const { Templates } = require('../main/templates');
const { createModeApi } = require('../main/modes');

module.exports = async function setup(opts) {
  opts = opts || {};
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ledr-'));
  const store = new Store(dir), settings = new Settings(store);
  settings.seedAutoplay = false;
  const ctl = new Controller(settings, store, path.join(__dirname, '..', 'main', 'seed.json'));
  const templates = new Templates(store);
  const clips = new Clips(store, { tplHas: id => !!templates.get(id) });
  const sent = [];
  const mixer = new Mixer(c => sent.push(c), () => 1000);
  const modeApi = createModeApi(settings, null);
  const mk = n => { const p = path.join(dir, n); fs.writeFileSync(p, 'x'); return p; };
  const tabs = clips.list().tabs, tab0 = tabs[0].id, tab1 = tabs[1].id;
  const A = mk('rieng_tu_a.mp4'), B = mk('rieng_tu_b.png'), GONE = mk('rieng_tu_gone.mp4');
  const r = clips.clipFill(tab0, 0, [A, B, GONE]);
  const idA = r.added[0].clip.id, idB = r.added[1].clip.id, idGone = r.added[2].clip.id;
  const fx = clips.clipSet(tab0, 5, { type: 'fx', fxId: 'aurora' }); const idFx = fx.clip.id;
  const tp = clips.clipSet(tab0, 6, { type: 'tpl', tplId: 'vuquy-do-hy', name: 'Vu Quy' }), idTpl = tp.clip.id;   // GĐ16.10d: clip mẫu Template
  const tg = clips.clipSet(tab0, 7, { type: 'tpl', tplId: 'khong-co-mau', name: 'Mẫu ma' }), idTplGone = tg.clip.id;
  fs.unlinkSync(GONE);
  const ledClip = c => prepClip(c, { isAbs: p => path.isAbsolute(p), kindOf: p => /\.(png|jpe?g)$/i.test(p) ? 'image' : /\.(mp4|webm)$/i.test(p) ? 'video' : null, isFile: p => fs.statSync(p).isFile(), urlFor: p => 'http://127.0.0.1:1/local/' + path.basename(p) });
  // bản sao trung thành của methods.clipTake / mixerToK trong main.js (test clips-take-test.js đã kiểm thân hàm thật)
  const clipTake = (clipId, how) => {
    const f = clips.find(clipId); if (!f) return null;
    const c = f.clip.type === 'tpl' ? (() => { const r = templates.resolved(f.clip.tplId); return r ? tplClip(r, f.clip.name) : null; })() : f.clip.type === 'fx' ? fxClip(f.clip, f.clip.name) : ledClip({ id: f.clip.id, name: f.clip.name, path: f.clip.file || '', loop: f.clip.loop, audio: f.clip.audio }); if (!c) return null;
    return how === 'cut' ? mixer.cut(c) : how === 'preview' ? mixer.doPreview(c) : mixer.take(c, null);
  };
  const mixerApi = opts.noMixerApi ? undefined : { list: () => clips.list(), find: id => clips.find(id), state: () => mixer.state(), take: clipTake, toK: () => mixer.toK(null) };
  const srv = new KaraokeServer({ ctl, settings, store, modeApi, mixerApi, webDir: path.join(__dirname, '..', 'web'), uiDir: path.join(__dirname, '..', 'renderer') });
  const port = await srv.listen(); ctl.start();
  const base = 'http://127.0.0.1:' + port;
  const H = { 'content-type': 'application/json', authorization: 'Bearer ' + settings.token, 'x-device': 'Test' };
  const j = async (m, p, b, extra) => { const rr = await fetch(base + p, { method: m, headers: { ...H, ...(extra || {}) }, body: b ? JSON.stringify(b) : undefined }); return { s: rr.status, b: await rr.json().catch(() => null) }; };
  return { dir, store, settings, ctl, clips, mixer, sent, modeApi, srv, port, base, H, j, tab0, tab1, A, B, idA, idB, idGone, idFx, idTpl, idTplGone, templates, clipTake };
};

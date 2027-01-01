'use strict';
// K11 — bản Free cổ vũ 50 lần/ngày, gộp máy tính và điện thoại, mở lại app không đếm lại.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { Store, Settings } = require('../main/store');
const { Controller } = require('../main/controller');
const { KaraokeServer } = require('../main/server');
const G = require('../main/licensegate');
const REACT = require('../main/react-ids');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cheer-'));
  const mk = () => { const store = new Store(dir), settings = new Settings(store); settings.seedAutoplay = false; const ctl = new Controller(settings, store, path.join(__dirname, '..', 'main', 'seed.json')); return { store, settings, ctl }; };
  let { store, settings, ctl } = mk();
  let free = true; const got = [], notices = [];
  const hook = () => { ctl.cheerLimit = () => G.limit({ locked: free }, 'cheerPerDay'); ctl.on('reaction', id => got.push(id)); ctl.on('limit', n => notices.push(n)); };
  hook();
  const id = [...REACT][0], today = new Date();
  assert.strictEqual(ctl.cheerLeft(), 50);
  for (let i = 0; i < 30; i++) assert.strictEqual(ctl.react(id), true);
  store.flush(); ({ store, settings, ctl } = mk()); hook();           // tắt mở lại
  assert.strictEqual(ctl.cheerLeft(), 20); assert.strictEqual(ctl.snapshot().cheerLeft, 20);

  const srv = new KaraokeServer({ ctl, settings, store, webDir: path.join(__dirname, '..', 'web'), uiDir: path.join(__dirname, '..', 'renderer') });
  const port = await srv.listen();
  const post = async () => { srv.reactTimes.length = 0; const x = await fetch('http://127.0.0.1:' + port + '/api/react', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + settings.token, 'x-device': 'T' }, body: JSON.stringify({ id }) }); return { s: x.status, b: await x.json() }; };
  let r;
  for (let i = 0; i < 20; i++) { r = await post(); assert.strictEqual(r.s, 200); }
  assert.strictEqual(r.b.left, 0);
  r = await post(); assert.strictEqual(r.s, 409); assert.strictEqual(r.b.error.code, 'FREE_CHEER_LIMIT'); assert.strictEqual(r.b.error.message, G.freeMsg('cheerPerDay'));
  assert.strictEqual(ctl.react(id), false); assert.strictEqual(got.length, 50); assert.deepStrictEqual(notices, ['cheerPerDay', 'cheerPerDay']);

  const day = n => new Date(today.getFullYear(), today.getMonth(), today.getDate() + n, 12);
  assert.strictEqual(ctl.cheerLeft(day(-3)), 0, 'lùi ngày không đếm lại');
  assert.strictEqual(ctl.cheerLeft(day(1)), 50, 'sang ngày mới thì đủ lại');
  free = false; assert.strictEqual(ctl.cheerLeft(), null); assert.strictEqual(ctl.react(id), true); assert.strictEqual(ctl.snapshot().cheerLeft, null);
  assert(/ctl\.cheerLimit = /.test(fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8')));
  srv.close();
  console.log('cheer-limit-test OK');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

'use strict';
const assert = require('assert');
const { createToMp4 } = require('../main/rec2mp4');
(async () => {
  const make = (o = {}) => {
    const files = new Set(['a.webm', ...(o.files || [])]), calls = [];
    const c = createToMp4({ ffmpeg: () => (o.no ? '' : 'ff'), exists: p => files.has(p), size: () => 10, unlink: p => files.delete(p),
      run: async (_f, args) => {
        if (!args.includes('-n')) return { code: 1, stderr: o.info || 'Video: vp9, Audio: opus' };
        calls.push(args); const out = args[args.length - 1]; files.add(out);
        return { code: o.fail && o.fail(args) ? 1 : 0, stderr: '' };
      } });
    return { c, files, calls };
  };
  let t = make(); assert.deepStrictEqual(await t.c.convert('a.webm'), { ok: true, file: 'a.mp4', copied: false }); assert(t.calls[0].includes('libx264'));
  t = make({ info: 'Video: h264, Audio: opus' }); assert.strictEqual((await t.c.convert('a.webm')).copied, true);
  t = make({ info: 'Video: h264', fail: a => !a.includes('libx264') }); assert.strictEqual((await t.c.convert('a.webm')).copied, false);
  t = make({ files: ['a.mp4'] }); assert.strictEqual((await t.c.convert('a.webm')).file, 'a (2).mp4'); assert(t.files.has('a.mp4'));
  t = make({ fail: () => true }); assert.strictEqual((await t.c.convert('a.webm')).why, 'fail'); assert(t.files.has('a.webm') && !t.files.has('a.mp4'));
  assert.strictEqual((await make({ no: true }).c.convert('a.webm')).why, 'noffmpeg');
  assert.strictEqual((await make().c.convert('x.webm')).why, 'input');
  const { normRec } = require('../main/recconf');
  assert.strictEqual(normRec({ mp4: true }).mp4, true); assert(!('mp4' in normRec({ mp4: 'yes' })));
  console.log('rec2mp4-test: OK');
})().catch(e => { console.error(e); process.exit(1); });

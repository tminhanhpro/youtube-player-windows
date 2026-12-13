'use strict';
/** U15.1a — mô hình nhiều Output (tối đa 2), logic thuần.
 *  outputs = [{ id:'A'|'B', name, displayId:number|null, canvas, source:'program'|'map:<id>' }]
 *  Thiếu/rỗng/hỏng -> [] = một Output như cũ (R2, R4). */
const { normCanvas } = require('./outputs');
const IDS = ['A', 'B'];
const MAP_RE = /^map:[A-Za-z0-9_-]{1,24}$/;

function normOutputs(v) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const o of v) {
    if (!o || typeof o !== 'object' || !IDS.includes(o.id) || out.some(x => x.id === o.id)) continue;
    const name = typeof o.name === 'string' ? o.name.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 30) : '';
    let displayId = Number.isSafeInteger(o.displayId) ? o.displayId : null;
    if (out.some(x => x.displayId !== null && x.displayId === displayId)) displayId = null;   // hai Output không chung một màn
    out.push({ id: o.id, name: name || (o.id === 'A' ? 'LED' : 'TV 2'), displayId, canvas: normCanvas(o.canvas),
      source: typeof o.source === 'string' && MAP_RE.test(o.source) ? o.source : 'program' });
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}
module.exports = { IDS, normOutputs };

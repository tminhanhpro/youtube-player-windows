'use strict';
/** U15.3b-a — TV 2 chiếu theo một Map LED: chọn «cách nhìn» cho Output phụ, logic thuần.
 *  viewFor(output, maps) -> { kind:'program' }
 *                         | { kind:'map', mapId, name, canvas:{w,h}, content:'span'|'zones', zones:[{x,y,w,h,shape}] }
 *  Nguồn 'program' (hoặc thiếu) -> nhân bản Program như U15.3a. Nguồn 'map:<id>' mà Map đã bị xoá/hỏng -> quay về 'program' (R4), không ném lỗi. */
const { normMaps, activeMap, normShape } = require('./outputs');

function viewFor(output, maps) {
  const src = output && typeof output.source === 'string' ? output.source : 'program';
  if (!src.startsWith('map:')) return { kind: 'program' };
  const m = activeMap(normMaps(maps), src.slice(4));
  if (!m) return { kind: 'program' };
  return {
    kind: 'map', mapId: m.id, name: m.name, canvas: { w: m.canvas.w, h: m.canvas.h }, content: m.content === 'span' ? 'span' : 'zones',
    zones: m.zones.map(z => ({ x: z.x, y: z.y, w: z.w, h: z.h, shape: normShape(z.shape) }))
  };
}
module.exports = { viewFor };

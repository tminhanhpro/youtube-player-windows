'use strict';
/** U15.4b-a — cấu hình Output B (TV 2): chọn nguồn + màn đã nhớ, logic thuần (không Electron).
 *  info({ outputs, maps, displays:[{id,w,h}], hostId, busy }) -> { source, displayId, sources:[{id,name}], displays:[{id,label}], usable }
 *  apply(outputs, maps, patch, free:[displayId]) -> { ok, outputs, error } ; patch = { source?, displayId? } ; error: 'SOURCE' | 'DISPLAY' | 'EMPTY'
 *  Nguồn: 'program' hoặc 'map:<id>' (id phải là Map đang có). Màn: phải nằm trong danh sách màn trống; null = quên màn đã nhớ (lần mở sau sẽ hỏi lại). */
const { normOutputs } = require('./multiout');
const { normMaps } = require('./outputs');

const PROGRAM = { id: 'program', name: 'Program (nhân bản màn LED chính)' };
const b = list => normOutputs(list).find(o => o.id === 'B') || null;

function info(o) {
  o = o || {};
  const maps = normMaps(o.maps), cur = b(o.outputs);
  const sources = [PROGRAM, ...maps.map(m => ({ id: 'map:' + m.id, name: 'Map: ' + m.name }))];
  const source = cur && sources.some(s => s.id === cur.source) ? cur.source : 'program';   // Map đã xoá -> hiện Program (khớp viewFor)
  const free = (Array.isArray(o.displays) ? o.displays : []).filter(d => d && d.id !== o.hostId && d.id !== o.busy);
  const displays = free.map((d, i) => ({ id: d.id, label: 'Màn ' + (i + 1) + ' (' + d.w + '×' + d.h + ')' }));
  const remembered = cur && cur.displayId !== null && displays.some(d => d.id === cur.displayId) ? cur.displayId : null;
  return { source, displayId: remembered, sources, displays, usable: displays.length > 0 };
}

function apply(outputs, maps, patch, free) {
  if (!patch || typeof patch !== 'object' || (patch.source === undefined && patch.displayId === undefined)) return { ok: false, outputs: normOutputs(outputs), error: 'EMPTY' };
  const all = normOutputs(outputs), cur = all.find(o => o.id === 'B') || { id: 'B' };
  const next = { ...cur };
  if (patch.source !== undefined) {
    const ok = patch.source === 'program' || (typeof patch.source === 'string' && patch.source.startsWith('map:') && normMaps(maps).some(m => 'map:' + m.id === patch.source));
    if (!ok) return { ok: false, outputs: all, error: 'SOURCE' };
    next.source = patch.source;
  }
  if (patch.displayId !== undefined) {
    if (patch.displayId === null) next.displayId = null;
    else if (Array.isArray(free) && free.includes(patch.displayId)) next.displayId = patch.displayId;
    else return { ok: false, outputs: all, error: 'DISPLAY' };
  }
  return { ok: true, outputs: normOutputs([...all.filter(o => o.id !== 'B'), next]), error: null };
}
module.exports = { PROGRAM, info, apply };

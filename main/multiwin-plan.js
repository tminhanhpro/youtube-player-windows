'use strict';
/** U15.2a — việc cần làm với các cửa sổ Output phụ (logic thuần). Output A vẫn do tv.js quản.
 *  plan({ outputs, wanted:['B'], displays:[id], busy:id|null, open:{B:displayId} }) -> [{ op:'open'|'move'|'close', id, displayId? }]
 *  Chỉ mở khi đã chọn màn, màn đang cắm và không trùng màn của Output A; rút cáp thì chỉ đóng cửa sổ đó. */
const { normOutputs } = require('./multiout');

function plan(o) {
  o = o || {};
  const open = o.open || {}, displays = Array.isArray(o.displays) ? o.displays : [], wanted = Array.isArray(o.wanted) ? o.wanted : [];
  const target = {};
  for (const x of normOutputs(o.outputs)) {
    if (x.id === 'A' || !wanted.includes(x.id)) continue;
    if (x.displayId !== null && x.displayId !== o.busy && displays.includes(x.displayId)) target[x.id] = x.displayId;
  }
  const acts = [];
  for (const id of Object.keys(open)) if (!(id in target)) acts.push({ op: 'close', id });
  for (const [id, displayId] of Object.entries(target)) {
    if (!(id in open)) acts.push({ op: 'open', id, displayId });
    else if (open[id] !== displayId) acts.push({ op: 'move', id, displayId });
  }
  return acts;
}
module.exports = { plan };

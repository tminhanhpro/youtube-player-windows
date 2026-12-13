'use strict';
/** U15.2b — giữ cửa sổ Output phụ khớp với plan(). deps: outputs() · displays() -> [{id,bounds}] (không gồm màn điều khiển) · busy() -> id|null · create(display) -> BrowserWindow */
const { plan } = require('./multiwin-plan');

function createMultiWin(deps) {
  const wins = new Map();   // id -> { w, displayId, bounds }
  const wanted = new Set();
  function drop(id) { const c = wins.get(id); wins.delete(id); if (c) try { c.w.destroy(); } catch (e) { /* đã đóng */ } }
  function sync() {
    const displays = deps.displays(), open = {};
    for (const [id, c] of wins) open[id] = c.displayId;
    for (const a of plan({ outputs: deps.outputs(), wanted: [...wanted], displays: displays.map(d => d.id), busy: deps.busy(), open })) {
      if (a.op === 'close') { drop(a.id); continue; }
      const d = displays.find(x => x.id === a.displayId);
      if (a.op === 'move') { const c = wins.get(a.id); c.w.setBounds(d.bounds); c.displayId = d.id; c.bounds = JSON.stringify(d.bounds); continue; }
      const c = { w: deps.create(d), displayId: d.id, bounds: JSON.stringify(d.bounds) };
      wins.set(a.id, c);
      c.w.on('closed', () => { if (wins.get(a.id) === c) { wins.delete(a.id); wanted.delete(a.id); } });
    }
    for (const c of wins.values()) {   // cùng màn nhưng đổi độ phân giải / vị trí
      const d = displays.find(x => x.id === c.displayId);
      if (d && JSON.stringify(d.bounds) !== c.bounds) { c.w.setBounds(d.bounds); c.bounds = JSON.stringify(d.bounds); }
    }
  }
  return {
    sync,
    setWanted(id, on) { if (on) wanted.add(id); else wanted.delete(id); sync(); return wins.has(id); },
    isOpen: id => wins.has(id),
    get: id => (wins.has(id) ? wins.get(id).w : null),
    closeAll() { wanted.clear(); for (const id of [...wins.keys()]) drop(id); }
  };
}
module.exports = { createMultiWin };

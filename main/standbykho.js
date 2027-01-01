'use strict';
/**
 * U12.13b — Kho màn chờ: danh sách mẫu Template ĐÃ ĐIỀN CHỮ, có tên, để chọn lại nhanh làm màn chờ (nối `standbyTpl` hiện có).
 * Logic thuần (không Electron) để test bằng node. Khoá lưu: 'standbyKho' = [ { id:'sk_xxxxxxxx', name, tpl, savedAt } ] (≤ MAX, mới nhất ở đầu).
 *   const k = create(store, { normClip, now, newId });
 *   k.list()            -> [{ id, name, savedAt }]            (không kèm tpl cho nhẹ)
 *   k.save(name, tpl)   -> { ok:true, id, name, replaced } | { ok:false, reason:'INVALID'|'FULL' }   (trùng tên, không phân biệt hoa/thường -> ghi đè mục cũ, đưa lên đầu)
 *   k.get(id)           -> { id, name, tpl } | null
 *   k.remove(id)        -> true | false
 * Mẫu được kiểm bằng `normClip({kind:'tpl'})` của mixer: mẫu hỏng thì không vào kho. Kho không đụng nhạc/hàng đợi (R11).
 */
const KEY = 'standbyKho', MAX = 12, NAME_MAX = 40;
const clone = v => JSON.parse(JSON.stringify(v));
const cleanName = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);

function create(store, deps) {
  const normClip = deps.normClip, now = deps.now || (() => Date.now());
  const newId = deps.newId || (() => 'sk_' + Math.random().toString(16).slice(2, 10).padEnd(8, '0'));
  function read() {
    const raw = store.get(KEY, []); const out = [], seen = new Set();
    for (const o of Array.isArray(raw) ? raw : []) {
      if (out.length >= MAX || !o || typeof o !== 'object') continue;
      const id = typeof o.id === 'string' && /^sk_[0-9a-f]{8}$/.test(o.id) ? o.id : null;
      let c = null; try { c = normClip({ id: 'tpl:standby', kind: 'tpl', tpl: o.tpl, name: o.name }); } catch (e) { c = null; }
      if (!id || seen.has(id) || !c) continue;
      seen.add(id); out.push({ id, name: cleanName(o.name) || c.name, tpl: c.tpl, savedAt: Number.isFinite(o.savedAt) ? o.savedAt : 0 });
    }
    return out;
  }
  const write = a => store.set(KEY, clone(a));
  return {
    list: () => read().map(({ id, name, savedAt }) => ({ id, name, savedAt })),
    save(name, tpl) {
      let c = null; try { c = normClip({ id: 'tpl:standby', kind: 'tpl', tpl, name: cleanName(name) || 'Màn chờ' }); } catch (e) { c = null; }
      if (!c) return { ok: false, reason: 'INVALID' };
      const nm = cleanName(name) || c.name, all = read(), i = all.findIndex(o => o.name.toLowerCase() === nm.toLowerCase());
      if (i < 0 && all.length >= MAX) return { ok: false, reason: 'FULL' };
      const old = i >= 0 ? all.splice(i, 1)[0] : null;
      let id = old ? old.id : newId(); while (!old && all.some(o => o.id === id)) id = newId();
      all.unshift({ id, name: nm, tpl: c.tpl, savedAt: now() }); write(all);
      return { ok: true, id, name: nm, replaced: !!old };
    },
    get(id) { const o = read().find(x => x.id === id); return o ? { id: o.id, name: o.name, tpl: o.tpl } : null; },
    remove(id) { const all = read(), n = all.filter(o => o.id !== id); if (n.length === all.length) return false; write(n); return true; }
  };
}

/**
 * U12.13c — dịch vụ nối kho với IPC (thuần, test bằng node):
 *   const s = createService({ kho, resolveClip(draft)->clip|null, setStandby({name,tpl}), getScreen() });
 *   s.list()                 -> { ok:true, items:[{id,name,savedAt}], max }
 *   s.save(draft, name?)     -> { ok:true, id, name, replaced } | { ok:false, reason:'INVALID'|'FULL'|'ERR' }   (lưu mẫu ĐÃ điền chữ; không đổi màn chờ đang đặt)
 *   s.use(id)                -> { ok:true, id, name, screen } | { ok:false, reason:'NOTFOUND'|'ERR' }           (đặt mục trong kho làm màn chờ ngay; không tự bật màn chờ)
 *   s.remove(id)             -> { ok:true } | { ok:false, reason:'NOTFOUND' }                                   (chỉ xoá khỏi kho; màn chờ đang đặt giữ nguyên)
 */
function createService(deps) {
  const kho = deps.kho, resolveClip = deps.resolveClip, setStandby = deps.setStandby, getScreen = deps.getScreen || (() => 'LIVE');
  return {
    list: () => ({ ok: true, items: kho.list(), max: MAX }),
    save(draft, name) {
      let c = null; try { c = resolveClip(draft); } catch (e) { c = null; }
      if (!c) return { ok: false, reason: 'INVALID' };
      try { return kho.save(name == null || String(name).trim() === '' ? c.name : name, c.tpl); } catch (e) { return { ok: false, reason: 'ERR' }; }
    },
    use(id) {
      const o = typeof id === 'string' ? kho.get(id) : null;
      if (!o) return { ok: false, reason: 'NOTFOUND' };
      const no = deps.refuse ? deps.refuse(o.tpl) : null;   // K15: bản Free không đặt mẫu Pro làm màn chờ
      if (no) return no;
      try { setStandby({ name: o.name, tpl: o.tpl }); } catch (e) { return { ok: false, reason: 'ERR' }; }
      return { ok: true, id: o.id, name: o.name, screen: getScreen() };
    },
    remove: id => (typeof id === 'string' && kho.remove(id) ? { ok: true } : { ok: false, reason: 'NOTFOUND' })
  };
}

module.exports = { KEY, MAX, NAME_MAX, create, createService };

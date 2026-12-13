'use strict';
/**
 * U12.13a — Lọc danh sách mẫu Template theo nhóm (logic thuần, dùng chung cho trình soạn và test).
 *   options(L)        -> [{ key, label, count }]  «Tất cả (n)», từng nhóm có sẵn «Tên (k)» theo thứ tự xuất hiện, «Mẫu của tôi (m)»
 *   valid(L, key)     -> key nếu còn tồn tại, không thì 'all' (nhóm biến mất / giá trị lạ -> Tất cả)
 *   apply(L, key)     -> { groups:[{name, items}], user:[…], showBuiltin, showUser }
 * L = { builtin:[{id,name,group,…}], user:[…] } (kết quả `tplList`). Không đụng dữ liệu mẫu, chỉ chọn cái nào được hiện.
 */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.TplFilter = factory(); })(this, function () {
  const ALL = 'all', USER = 'user', gkey = n => 'g:' + n;
  const arr = v => (Array.isArray(v) ? v : []);
  function groupsOf(builtin) {
    const out = [];
    for (const t of arr(builtin)) { const name = (t && t.group) || 'Khác'; let g = out.find(x => x.name === name); if (!g) out.push(g = { name, items: [] }); g.items.push(t); }
    return out;
  }
  function options(L) {
    const b = arr(L && L.builtin), u = arr(L && L.user), gs = groupsOf(b);
    return [{ key: ALL, label: 'Tất cả (' + (b.length + u.length) + ')', count: b.length + u.length },
      ...gs.map(g => ({ key: gkey(g.name), label: g.name + ' (' + g.items.length + ')', count: g.items.length })),
      { key: USER, label: 'Mẫu của tôi (' + u.length + ')', count: u.length }];
  }
  const valid = (L, key) => (options(L).some(o => o.key === key) ? key : ALL);
  function apply(L, key) {
    const b = arr(L && L.builtin), u = arr(L && L.user), k = valid(L, key), gs = groupsOf(b);
    if (k === ALL) return { groups: gs, user: u, showBuiltin: true, showUser: true };
    if (k === USER) return { groups: [], user: u, showBuiltin: false, showUser: true };
    return { groups: gs.filter(g => gkey(g.name) === k), user: [], showBuiltin: true, showUser: false };
  }
  return { ALL, USER, gkey, options, valid, apply, groupsOf };
});

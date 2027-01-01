'use strict';
/**
 * U13.2b — HỘP «ĐÃ HÁT» (100 bài vừa hát) ở cửa sổ chủ. Chỉ FULL/SMIX (nút có class led-only; KARAOKE không đổi).
 *
 *   sledSung.fmtTime(ms, now?)   «14:05» (hôm nay) · «10/12 21:30» (ngày khác) · «—» (chưa rõ giờ)
 *   sledSung.sourceText(row)     «Trong máy» | tên kênh | «YouTube»  (+ « · ✂ đã cắt» nếu bài trong máy có đoạn cắt)
 *   sledSung.reasonText(reason)  chữ báo lỗi của sungAdd (NOTFOUND / MISSING / DUPLICATE / FULL)
 *   sledSung.build(d, deps)      dựng thân hộp vào `d`; trả { refresh(), count() }
 *       deps: { call(method, args) → Promise, toast(text), onChange?(), doc? }
 * Bấm dòng = thêm CUỐI hàng đợi · «Lên đầu» = thêm lên đầu · 🗑 = xoá dòng · «Xoá hết» (bấm 2 lần) nằm ở nút của hộp (dashboard.js).
 * Danh sách do lõi `main/sung.js` giữ; ở đây không có đường dẫn file (chỉ cờ `local`).
 */
(function (root) {
  const pad = n => (n < 10 ? '0' : '') + n;
  function fmtTime(ms, now) {
    const t = Number(ms);
    if (!(t > 0)) return '—';
    const d = new Date(t), n = new Date(now || Date.now());
    const hm = pad(d.getHours()) + ':' + pad(d.getMinutes());
    return d.toDateString() === n.toDateString() ? hm : pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + ' ' + hm;
  }
  function sourceText(r) {
    if (!r) return '';
    const base = r.local ? 'Trong máy' : (r.channel ? String(r.channel) : 'YouTube');
    const cut = r.local && r.trim && (r.trim.in > 0 || r.trim.out > 0);
    return base + (cut ? ' · ✂ đã cắt' : '');
  }
  const REASONS = {
    NOTFOUND: 'Dòng này không còn trong danh sách',
    MISSING: 'File này không còn trong máy (đã xoá hoặc đổi chỗ)',
    DUPLICATE: 'Bài này đã có trong hàng đợi',
    FULL: 'Hàng đợi đã đầy'
  };
  const reasonText = reason => REASONS[reason] || 'Không thêm được bài này';

  function build(d, deps) {
    const doc = (deps && deps.doc) || root.document;
    const call = deps.call, toast = deps.toast || (() => {});
    const el = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const wrap = el('div', 'sunglist');
    const head = el('div', 'sg-head muted', '');
    const box = el('div', 'sg-list dlist');
    wrap.appendChild(head); wrap.appendChild(box); d.appendChild(wrap);
    let rows = [], busy = false;

    const done = () => { try { deps.onChange && deps.onChange(rows.length); } catch (e) { /* bỏ qua */ } };
    function draw() {
      head.textContent = rows.length ? rows.length + ' bài vừa hát · bấm một dòng để thêm vào cuối hàng đợi' : '';
      box.innerHTML = ''; if (Array.isArray(box.children)) box.children.length = 0;   // chỉ DOM giả trong test mới có mảng; DOM thật báo lỗi khi gán
      if (!rows.length) { box.appendChild(el('div', 'empty', 'Chưa có bài nào được hát.\nBài nào bắt đầu phát sẽ hiện ở đây.')); return; }
      rows.forEach(r => {
        const row = el('div', 'sg-row'); row.dataset.id = r.id;
        const main = el('button', 'sg-main'); main.type = 'button'; main.dataset.k = 'sgAdd';
        main.title = 'Thêm vào cuối hàng đợi';
        main.appendChild(el('span', 'sg-time', fmtTime(r.atEpochMs)));
        const mid = el('span', 'sg-mid');
        mid.appendChild(el('span', 'sg-t ell', r.title || ''));
        mid.appendChild(el('span', 'sg-a ell muted', sourceText(r)));
        main.appendChild(mid);
        main.addEventListener('click', () => add(r, false));
        const top = el('button', 'sg-btn', 'Lên đầu'); top.type = 'button'; top.dataset.k = 'sgNext'; top.title = 'Thêm lên đầu hàng đợi (hát kế tiếp)';
        top.addEventListener('click', () => add(r, true));
        const del = el('button', 'sg-btn sg-del', '✕'); del.type = 'button'; del.dataset.k = 'sgDel'; del.title = 'Xoá dòng này khỏi «Đã hát»';
        del.setAttribute('aria-label', 'Xoá dòng này khỏi Đã hát');
        del.addEventListener('click', () => remove(r));
        row.appendChild(main); row.appendChild(top); row.appendChild(del); box.appendChild(row);
      });
    }
    async function refresh() {
      try { const l = await call('sungList', []); rows = Array.isArray(l) ? l : []; } catch (e) { rows = []; }
      draw(); done();
    }
    async function add(r, next) {
      if (busy) return; busy = true;
      try {
        const res = await call('sungAdd', [r.id, !!next]);
        toast(res && res.ok ? (next ? 'Đã thêm lên đầu hàng đợi: ' : 'Đã thêm vào hàng đợi: ') + r.title : reasonText(res && res.reason));
        if (res && !res.ok && res.reason === 'NOTFOUND') await refresh();
      } catch (e) { toast('Không thêm được bài này'); }
      busy = false;
    }
    async function remove(r) {
      if (busy) return; busy = true;
      try { await call('sungRemove', [r.id]); } catch (e) { toast('Không xoá được dòng này'); }
      busy = false; await refresh();
    }
    refresh();
    return { refresh, count: () => rows.length };
  }

  const api = { fmtTime, sourceText, reasonText, build };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.sledSung = api;
})(typeof window !== 'undefined' ? window : globalThis);

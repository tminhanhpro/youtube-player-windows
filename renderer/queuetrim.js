'use strict';
/**
 * U13.1c — HỘP «CẮT ĐOẠN CẦN PHÁT» của bài TRONG MÁY ở hàng đợi (nhạc/video cục bộ; bài YouTube không có nút này).
 * Dùng lại luật cắt của clip (renderer/clipsrc-core.js: trimVal / trimSet / parseTime / trimText / trimLen — khớp main/cliptrim.js, R2/R4).
 *
 *   sledQueueTrim.badge(item)          «✂ 0:12 → 1:30» / «✂ 0:12 → hết» cho dòng hàng đợi (rỗng khi chưa cắt)
 *   sledQueueTrim.initial(item)        { in, out } đầy đủ lúc mở hộp (out = 0 nghĩa là «tới hết»)
 *   sledQueueTrim.change(work, w, sec, D)  đặt 'in' | 'out' rồi ép luật → { in, out }
 *   sledQueueTrim.payload(work)        giá trị gửi lệnh setTrim: null (= phát cả bài) hoặc { in?, out? } chỉ khoá > 0
 *   sledQueueTrim.build(d, item, deps) dựng thân hộp vào phần tử `d`; trả { get(), isDefault() , reset() }   (deps: { toast, doc? })
 * Hộp thoại do dashboard.js dựng bằng modal({ build }) — nút «Xong» gửi setTrim, «Phát cả bài» gửi setTrim(id, null).
 */
(function (root) {
  const K = () => root.ytpClipSrcCore || (typeof require === 'function' ? require('./clipsrc-core') : null);
  const durOf = item => (item && Number(item.durationSec) > 0 ? Number(item.durationSec) : 0);

  function initial(item) { return K().trimVal({ trim: item && item.trim }, durOf(item)); }
  function badge(item) {
    if (!item || !item.local || !item.trim) return '';
    const t = K().trimVal({ trim: item.trim }, durOf(item));
    if (!(t.in > 0) && !(t.out > 0)) return '';
    return '✂ ' + K().trimText(t.in) + ' → ' + (t.out > 0 ? K().trimText(t.out) : 'hết');
  }
  const change = (work, w, sec, D) => K().trimSet(work, w, sec, D);
  function payload(work) {
    const t = K().trimVal({ trim: work }, 0), o = {};
    if (t.in > 0) o.in = t.in;
    if (t.out > 0) o.out = t.out;
    return Object.keys(o).length ? o : null;
  }

  function build(d, item, deps) {
    deps = deps || {};
    const doc = deps.doc || root.document, D = durOf(item), work = initial(item), ctl = {};
    const h = (tag, cls, txt) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
    const box = h('div', 'qtrim');
    box.appendChild(h('p', 'qt-info', D ? 'Độ dài bài: ' + K().trimText(D) : 'Chưa biết độ dài bài — gõ giờ vào ô để cắt (điểm kết thúc trống = tới hết).'));
    const len = h('output', 'qt-len'); len.id = 'qtLen';
    const sync = () => {
      for (const w of ['in', 'out']) {
        const x = ctl[w], v = work[w];
        if (doc.activeElement !== x.rng) x.rng.value = String(w === 'out' && !(v > 0) ? (D || 0) : v);
        if (doc.activeElement !== x.txt) x.txt.value = w === 'out' && !(v > 0) ? '' : K().trimText(v);
        x.rs.disabled = v === 0;
      }
      const L = K().trimLen(work, D); len.textContent = L == null ? '—' : K().trimText(L);
    };
    const set = (w, sec) => { Object.assign(work, change(work, w, sec, D)); sync(); };
    for (const w of ['in', 'out']) {
      const label = w === 'in' ? 'Bắt đầu' : 'Kết thúc', r = h('div', 'qt-row'), x = ctl[w] = {};
      r.appendChild(h('span', 'qt-l', label));
      const rng = h('input', 'qt-range nav'); rng.id = 'qtR_' + w; rng.type = 'range'; rng.min = '0'; rng.max = String(D || 0); rng.step = '0.1'; rng.disabled = !D;
      rng.addEventListener('input', () => set(w, Number(rng.value)));
      const txt = h('input', 'qt-time nav'); txt.id = 'qtT_' + w; txt.type = 'text'; txt.inputMode = 'decimal'; txt.maxLength = 12;
      txt.setAttribute('aria-label', label + ' (phút:giây)'); txt.placeholder = w === 'out' ? 'Hết bài' : '0:00.0';
      const commit = () => {
        const raw = txt.value.trim();
        if (w === 'out' && raw === '') { set('out', 0); return; }
        const sec = K().parseTime(raw);
        if (sec == null) { txt.value = w === 'out' && !(work.out > 0) ? '' : K().trimText(work[w]); if (deps.toast) deps.toast('Gõ giờ dạng 1:23.5 (phút:giây)'); return; }
        set(w, sec); txt.value = w === 'out' && !(work.out > 0) ? '' : K().trimText(work[w]);
      };
      txt.addEventListener('change', commit);
      txt.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); commit(); } });
      const rs = h('button', 'qt-rs nav', '↺'); rs.type = 'button'; rs.id = 'qtX_' + w; rs.title = 'Đặt lại ' + label.toLowerCase(); rs.setAttribute('aria-label', 'Đặt lại ' + label);
      rs.addEventListener('click', () => set(w, 0));
      x.rng = rng; x.txt = txt; x.rs = rs; r.append(rng, txt, rs); box.appendChild(r);
    }
    const r = h('div', 'qt-row'); r.appendChild(h('span', 'qt-l', 'Độ dài đoạn phát')); r.appendChild(len); box.appendChild(r);
    box.appendChild(h('p', 'qt-hint', 'Bài bắt đầu ở điểm bắt đầu, tới điểm kết thúc thì sang bài kế (đang bật «Lặp lại» thì quay về điểm bắt đầu). Điểm kết thúc trống = tới hết bài; luôn cách điểm bắt đầu ít nhất 0,1 giây.'));
    d.appendChild(box); sync();
    return { get: () => ({ ...work }), isDefault: () => !(work.in > 0) && !(work.out > 0), reset() { work.in = 0; work.out = 0; sync(); } };
  }

  const api = { badge, initial, change, payload, build, durOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.sledQueueTrim = api;
})(typeof window !== 'undefined' ? window : globalThis);

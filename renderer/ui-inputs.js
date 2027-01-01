'use strict';
// S1.3: thành phần nhập dùng chung (window.SUI). Kiểu dáng ở ui-kit.css.
(function () {
  function el(tag, cls, props) {
    const e = document.createElement(tag); if (cls) e.className = cls;
    return Object.assign(e, props || {});
  }
  // Thanh trượt + ô số + nút ↺. onChange(giá trị) chỉ gọi khi người dùng đổi; set() không gọi.
  function slider({ label, min = 0, max = 100, step = 1, value = min, def = value, onChange } = {}) {
    const root = el('div', 's-slider'), name = el('span', 's-label', { textContent: label });
    const range = el('input', 's-range', { type: 'range', min, max, step });
    const num = el('input', 's-input s-num', { type: 'number', min, max, step });
    const reset = el('button', 's-btn s-btn--icon', { type: 'button', textContent: '↺', title: 'Đặt lại ' + label });
    range.setAttribute('aria-label', label); num.setAttribute('aria-label', label + ' (số)'); reset.setAttribute('aria-label', reset.title);
    let cur = def;
    const fix = v => (v === '' || !Number.isFinite(+v)) ? cur : Math.min(max, Math.max(min, +v));
    const set = v => { cur = fix(v); range.value = cur; cur = +range.value; num.value = cur; };
    const user = v => { const old = cur; set(v); if (cur !== old && onChange) onChange(cur); };
    range.addEventListener('input', () => user(range.value));
    // Đang gõ: chỉ nhận số nằm trong khoảng, không ghi đè ô số; rời ô / Enter mới ép về giới hạn.
    num.addEventListener('input', () => {
      const v = +num.value;
      if (num.value === '' || !(v >= min && v <= max)) return;
      const old = cur; range.value = v; cur = +range.value; if (cur !== old && onChange) onChange(cur);
    });
    num.addEventListener('change', () => user(num.value));
    reset.addEventListener('click', () => user(def));
    set(value); root.append(name, range, num, reset);
    return { el: root, get: () => cur, set };
  }
  // Tab phân đoạn; ← → đổi tab.
  function tabs({ label, items, index = 0, onChange } = {}) {
    const root = el('div', 's-tabs'); root.setAttribute('role', 'tablist'); root.setAttribute('aria-label', label);
    let cur = -1;
    const btns = items.map((text, i) => {
      const b = el('button', 's-tab', { type: 'button', textContent: text }); b.setAttribute('role', 'tab');
      b.addEventListener('click', () => user(i)); root.appendChild(b); return b;
    });
    const set = i => {
      if (!btns[i]) return;
      cur = i; btns.forEach((b, k) => { b.setAttribute('aria-selected', String(k === i)); b.tabIndex = k === i ? 0 : -1; });
    };
    const user = i => { if (i === cur) return; set(i); if (onChange) onChange(i); };
    root.addEventListener('keydown', e => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return;
      e.preventDefault(); user((cur + d + btns.length) % btns.length); btns[cur].focus();
    });
    set(index);
    return { el: root, get: () => cur, set };
  }
  window.SUI = { slider, tabs };
})();

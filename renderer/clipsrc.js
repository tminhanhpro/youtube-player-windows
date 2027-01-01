'use strict';
/**
 * U8.2 — Hộp «⚙ Cài đặt nguồn» của clip (Tầng 2). Mở từ nút ⚙ trên ô clip của lưới. Hiện nhãn loại (Video/Ảnh/Nền động/Template).
 * Tab «Chung»: Tên · Nhóm màu · «Bấm chuột / phím tắt vào ô thì» · Khung hình · Âm lượng riêng · Lặp lại · Phát tiếng ra LED.
 * U10.3c: tab «Cắt đầu–cuối» (chỉ clip Video): điểm vào / điểm ra bằng thanh trượt + ô giờ «m:ss.s», đo độ dài clip qua `deps.duration(clipId)->Promise<giây|0>` (không có = thanh trượt tắt, vẫn gõ giờ được).
 * U10.4c: tab «Phát kèm» (mọi loại clip): tới 4 clip kèm, mỗi mục = «Lớp n» + «clip» trong lưới (deps.list() -> [{id,name,type,missing,tab,slot}]); bấm clip này ở SMIX thì các clip kèm tự chạy trên lớp đã chọn. Vòng lặp (A kèm B kèm A) bị chặn ngay trong danh sách chọn.
 * Mọi thay đổi TỰ LƯU ngay (clipUpdate); đóng bằng «Xong» hoặc Esc. Các tab Màu sắc / Vị trí & cắt / Tách phông (U8.3–U8.5) cắm vào `PANELS` (tab có `show(c, f)` thì chỉ hiện khi đúng loại clip — Tách phông chỉ cho Video/Ảnh).
 *   ytpClipSrc.create({ doc, root, find(clipId)->{c}|null, update(clipId, patch)->Promise, onOpen, onClose, onChange(clipId, keys[]), list()->[{id,name,type,missing,tab,slot}] })
 *     -> { open(clipId), close(), isOpen(), refresh() }
 * Không gọi main trực tiếp: dashboard.js nối `update`/`find` (giữ R3). Không có trong KARAOKE (lưới clip chỉ ở FULL/SMIX).
 */
(function (root) {
  const K = () => root.ytpClipSrcCore;

  function create(deps) {
    const doc = deps.doc, host = deps.root;
    let el = null, clipId = '', trT = 0, trWork = null, trDirty = new Set(), trDur = {}, volT = 0, volV = null, colT = 0, colPend = {}, xfT = 0, xfWork = null, xfDirty = new Set(), keyT = 0, keyPend = {}, onKey = null, prevFocus = null, tab = 'chung';
    const h = (tag, cls, txt) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

    async function send(patch) {
      const keys = Object.keys(patch), id = clipId;   // giữ id lúc gửi: đóng hộp rồi mới có kết quả thì clipId đã rỗng
      let r = null; try { r = await deps.update(id, patch); } catch (e) { r = null; }
      if (r && r.clip) { draw(); if (deps.onChange) deps.onChange(id, keys); } else if (deps.toast) deps.toast('Không lưu được cài đặt của clip');
      return r;
    }
    function volFlush() { clearTimeout(volT); volT = 0; if (volV == null) return; const v = volV; volV = null; send({ vol: v }); }
    // U8.3: màu kéo liên tục -> gom các khoá đang chờ, gửi MỘT lần sau 250 ms ngừng kéo (đóng hộp / đổi tab / bấm ↺ cũng gửi nốt)
    function colFlush() { clearTimeout(colT); colT = 0; const p = K().colorPatch(colPend); colPend = {}; if (p) return send(p); return null; }

    // U8.5: tách phông kéo/chọn màu liên tục -> gom các khoá đang chờ, gửi MỘT lần sau 250 ms (đóng hộp / đổi tab / ↺ cũng gửi nốt)
    function keyFlush() { clearTimeout(keyT); keyT = 0; const p = K().keyPatch(keyPend); keyPend = {}; if (p) return send(p); return null; }

    // U10.3c: cắt đầu–cuối kéo liên tục -> giữ bản làm việc `trWork`, gửi MỘT lần sau 250 ms ngừng kéo (đóng hộp / đổi tab / ↺ cũng gửi nốt)
    function trFlush() {
      clearTimeout(trT); trT = 0; if (!trWork) return null;
      const x = deps.find(clipId), base = K().trimVal(x && x.c), keys = [...trDirty].filter(k => !x || !x.c || trWork[k] !== base[k]);   // chỉ gửi khoá THỰC SỰ khác giá trị đang lưu (gõ lại cùng giờ thì không gửi gì)
      const p = K().trimPatch(trWork, keys); trWork = null; trDirty = new Set();
      return p ? send(p) : null;
    }

    function row(label, forId) { const r = h('div', 'cs-row'); const l = h('label', 'cs-l', label); if (forId) l.htmlFor = forId; r.appendChild(l); return r; }
    function radios(name, opts, cur, onPick) {
      const g = h('div', 'cs-radios'); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', name);
      for (const [v, t] of opts) {
        const b = h('button', 'cs-r nav', t); b.type = 'button'; b.dataset.v = v; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(v === cur));
        b.onclick = () => onPick(v); g.appendChild(b);
      }
      return g;
    }
    function check(id, text, on, onPick) {
      const b = h('button', 'cs-chk nav'); b.type = 'button'; b.id = id; b.setAttribute('role', 'checkbox'); b.setAttribute('aria-checked', String(on));
      b.append(h('span', 'cs-box', on ? '✓' : ''), h('span', null, text)); b.onclick = () => onPick(!on); return b;
    }

    // U8.4: vị trí & cắt kéo liên tục -> giữ bản làm việc `xfWork` (đã ép tổng mép), nhớ khoá đã đổi, gửi MỘT lần sau 250 ms ngừng kéo
    function xfFlush() {
      clearTimeout(xfT); xfT = 0; if (!xfWork) return null;
      const p = K().xfPatch(xfWork, [...xfDirty]); xfWork = null; xfDirty = new Set();
      return p ? send(p) : null;
    }

    function panelChung(c, f) {
      const p = h('div', 'cs-panel'); p.id = 'csPanelChung'; p.setAttribute('role', 'tabpanel');
      let r = row('Tên', 'csName');
      const nm = h('input', 'cs-in nav'); nm.id = 'csName'; nm.type = 'text'; nm.maxLength = 60; nm.value = c.name || ''; nm.setAttribute('aria-label', 'Tên clip');
      const saveName = () => { const v = nm.value.trim(); if (!v) { nm.value = c.name || ''; if (deps.toast) deps.toast('Tên clip không được để trống'); return; } if (v !== c.name) send({ name: v }); };
      nm.addEventListener('change', saveName); nm.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); saveName(); nm.blur(); } });
      r.appendChild(nm); p.appendChild(r);

      r = row('Nhóm màu'); const tg = h('div', 'cs-tags'); tg.setAttribute('role', 'radiogroup'); tg.setAttribute('aria-label', 'Nhóm màu');
      const cur = Number(c.tag) || 0;
      for (const t of [{ n: 0, color: '', name: 'Không nhóm' }, ...K().TAGS]) {
        const b = h('button', 'cs-tag nav' + (t.n === 0 ? ' none' : '')); b.type = 'button'; b.dataset.n = String(t.n); b.title = t.name; b.setAttribute('aria-label', t.name);
        b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(t.n === cur)); if (t.color) b.style.setProperty('--tg', t.color); else b.textContent = '∅';
        b.onclick = () => send({ tag: t.n }); tg.appendChild(b);
      }
      r.appendChild(tg); p.appendChild(r);

      r = row('Bấm chuột / phím tắt vào ô thì');
      r.appendChild(radios('Bấm chuột / phím tắt vào ô thì', K().ONCLICK_OPTIONS, c.onClick || 'preview', v => send({ onClick: v })));
      p.appendChild(r);
      p.appendChild(h('p', 'cs-hint', 'Áp dụng cho cả bấm chuột lẫn phím Alt+1–8, Alt+Q–I. Muốn chuyển cảnh theo nút FADE thì bấm nút GO trên ô.'));

      if (f.fit) { r = row('Khung hình'); r.appendChild(radios('Khung hình', K().FIT_OPTIONS, c.fit || 'cover', v => send({ fit: v }))); p.appendChild(r); }
      if (f.vol) {
        r = row('Âm lượng riêng của ô', 'csVol');
        const v = h('input', 'cs-range nav'); v.id = 'csVol'; v.type = 'range'; v.min = '0'; v.max = '100'; v.step = '1'; v.value = String(c.vol == null ? 100 : c.vol);
        const o = h('output', 'cs-vo', K().volText(v.value)); o.htmlFor = 'csVol';
        v.addEventListener('input', () => { volV = Number(v.value); o.textContent = K().volText(volV); clearTimeout(volT); volT = setTimeout(volFlush, 250); });   // gửi giá trị cuối sau 250 ms ngừng kéo (không gửi từng bước)
        r.append(v, o); p.appendChild(r);
        p.appendChild(h('p', 'cs-hint', 'Nhân với âm lượng chung; chỉ có tác dụng khi bật «Phát tiếng ra LED».'));
      }
      if (f.loop || f.audio) {
        r = h('div', 'cs-row cs-checks');
        if (f.loop) r.appendChild(check('csLoop', 'Lặp lại', c.loop !== false, on => send({ loop: on })));
        if (f.audio) r.appendChild(check('csAudio', 'Phát tiếng ra LED', c.audio === true, on => send({ audio: on })));
        p.appendChild(r);
      }
      return p;
    }

    // U8.3 — tab «Màu sắc»: Độ sáng · Tương phản · Bão hoà màu · Sắc độ, mỗi mục có ↺; «Đặt lại màu» gỡ cả nhóm khỏi dữ liệu.
    function panelMau(c) {
      const p = h('div', 'cs-panel'); p.id = 'csPanelMau'; p.setAttribute('role', 'tabpanel');
      for (const f of K().COLOR_FIELDS) {
        const r = row(f.label, 'csCol_' + f.k);
        const cur = colPend[f.k] !== undefined ? colPend[f.k] : K().colorVal(c, f.k);
        const v = h('input', 'cs-range nav'); v.id = 'csCol_' + f.k; v.type = 'range'; v.min = String(f.min); v.max = String(f.max); v.step = '1'; v.value = String(cur); v.dataset.k = f.k;
        const o = h('output', 'cs-vo', K().colorText(f.k, cur)); o.htmlFor = v.id; o.id = 'csColV_' + f.k;
        v.addEventListener('input', () => { colPend[f.k] = Number(v.value); o.textContent = K().colorText(f.k, v.value); rs.disabled = false; clearTimeout(colT); colT = setTimeout(colFlush, 250); });
        const rs = h('button', 'cs-rs nav', '↺'); rs.type = 'button'; rs.id = 'csColR_' + f.k; rs.title = 'Đặt lại ' + f.label.toLowerCase(); rs.setAttribute('aria-label', 'Đặt lại ' + f.label);
        rs.disabled = Number(cur) === f.def;
        rs.onclick = () => { delete colPend[f.k]; const rest = colPend; colPend = {}; clearTimeout(colT); colT = 0; send({ color: { ...(K().colorPatch(rest) || { color: {} }).color, [f.k]: f.def } }); };
        r.append(v, o, rs); p.appendChild(r);
      }
      const r = h('div', 'cs-row cs-checks'); const all = h('button', 'dbtn nav', 'Đặt lại màu'); all.id = 'csColReset'; all.type = 'button';
      all.disabled = K().colorIsDefault(c) && !Object.keys(colPend).length;
      all.onclick = () => { colPend = {}; clearTimeout(colT); colT = 0; send({ color: null }); };
      r.appendChild(all); p.appendChild(r);
      p.appendChild(h('p', 'cs-hint', 'Chỉnh tới đâu thấy ở khung Preview tới đó (Program đang lên sóng không bị đổi giữa chừng).'));
      return p;
    }

    // U8.4 — tab «Vị trí & cắt»: Phóng to · Dời ngang/dọc · Xoay · Cắt mép trái/phải/trên/dưới; mỗi mục có ↺, «Đặt lại vị trí & cắt» gỡ cả nhóm.
    function panelVt(c) {
      const p = h('div', 'cs-panel'); p.id = 'csPanelVt'; p.setAttribute('role', 'tabpanel');
      const cur = xfWork || K().xfVal(c), rs = {}, vs = {}, ins = {};
      const sync = () => { for (const f of K().XF_FIELDS) { const v = cur[f.k]; ins[f.k].value = String(v); vs[f.k].textContent = K().xfText(f.k, v); rs[f.k].disabled = v === f.def; } all.disabled = K().XF_FIELDS.every(f => cur[f.k] === f.def) && !xfDirty.size; };
      let all = null;
      for (const grp of [['pos', 'Vị trí'], ['crop', 'Cắt mép']]) {
        p.appendChild(h('h3', 'cs-sub', grp[1]));
        for (const f of K().XF_FIELDS.filter(x => x.group === grp[0])) {
          const r = row(f.label, 'csXf_' + f.k);
          const v = h('input', 'cs-range nav'); v.id = 'csXf_' + f.k; v.type = 'range'; v.min = String(f.min); v.max = String(f.max); v.step = '1'; v.value = String(cur[f.k]); v.dataset.k = f.k;
          const o = h('output', 'cs-vo', K().xfText(f.k, cur[f.k])); o.htmlFor = v.id; o.id = 'csXfV_' + f.k;
          const b = h('button', 'cs-rs nav', '↺'); b.type = 'button'; b.id = 'csXfR_' + f.k; b.title = 'Đặt lại ' + f.label.toLowerCase(); b.setAttribute('aria-label', 'Đặt lại ' + f.label);
          ins[f.k] = v; vs[f.k] = o; rs[f.k] = b;
          v.addEventListener('input', () => {
            const before = { ...cur }, next = K().xfSet(cur, f.k, v.value);
            Object.assign(cur, next); xfWork = cur; K().xfDiff(before, next).forEach(k => xfDirty.add(k)); xfDirty.add(f.k);   // kéo mép trái làm mép phải co lại thì cả hai được lưu
            sync(); clearTimeout(xfT); xfT = setTimeout(xfFlush, 250);
          });
          b.onclick = () => { const w = xfWork; const keys = new Set(xfDirty); xfWork = null; xfDirty = new Set(); clearTimeout(xfT); xfT = 0; const base = w || K().xfVal(c); const patch = K().xfPatch({ ...base, [f.k]: f.def }, [...keys, f.k]); send(patch); };
          r.append(v, o, b); p.appendChild(r);
        }
      }
      const r = h('div', 'cs-row cs-checks'); all = h('button', 'dbtn nav', 'Đặt lại vị trí & cắt'); all.id = 'csXfReset'; all.type = 'button';
      all.onclick = () => { xfWork = null; xfDirty = new Set(); clearTimeout(xfT); xfT = 0; send({ xf: null }); };
      r.appendChild(all); p.appendChild(r);
      p.appendChild(h('p', 'cs-hint', 'Cắt mép cắt bớt hình nguồn rồi mới phóng to/dời/xoay. Hai mép đối nhau cộng lại tối đa 95 %. Thấy ngay ở khung Preview.'));
      sync();
      return p;
    }
    // U8.5 — tab «Tách phông» (chroma key): Bật · kiểu «tách theo màu (phông xanh)» · màu phông (+ nút Xanh lá / Xanh dương) · Ngưỡng tách · Độ mềm viền · Khử ám màu.
    // Làm bằng WebGL2 (renderer/chromakey.js). Máy không có WebGL: các ô vẫn lưu được nhưng hình hiện bình thường + dòng báo.
    function panelKey(c) {
      const p = h('div', 'cs-panel'); p.id = 'csPanelKey'; p.setAttribute('role', 'tabpanel');
      const v = K().keyVal(c), pv = k => (keyPend[k] !== undefined ? keyPend[k] : v[k]);
      const glOk = !!(root.sledChroma && root.sledChroma.supported && root.sledChroma.supported());
      if (!glOk) { const w = h('p', 'cs-warn', 'Máy không có WebGL, chưa tách phông được. Hình vẫn hiện bình thường.'); w.id = 'csKeyNoGl'; w.setAttribute('role', 'status'); p.appendChild(w); }
      let r = h('div', 'cs-row cs-checks');
      r.appendChild(check('csKeyOn', 'Bật tách phông', keyPend.on !== undefined ? keyPend.on : v.on, on => { keyPend.on = on; keyFlush(); }));
      p.appendChild(r);
      r = row('Kiểu'); r.appendChild(radios('Kiểu tách phông', [['color', 'Tách theo màu (phông xanh)']], 'color', () => {})); p.appendChild(r);

      r = row('Màu phông', 'csKeyColor');
      const col = h('input', 'cs-color nav'); col.id = 'csKeyColor'; col.type = 'color'; col.value = pv('color'); col.setAttribute('aria-label', 'Màu phông');
      const hex = h('output', 'cs-vo cs-hex', pv('color')); hex.id = 'csKeyHex'; hex.htmlFor = 'csKeyColor';
      col.addEventListener('input', () => { keyPend.color = col.value.toLowerCase(); hex.textContent = keyPend.color; clearTimeout(keyT); keyT = setTimeout(keyFlush, 250); });
      r.append(col, hex);
      for (const [hx, name] of K().KEY_COLORS) {
        const b = h('button', 'cs-r nav', name); b.type = 'button'; b.dataset.color = hx; b.title = 'Màu phông ' + name.toLowerCase();
        b.onclick = () => { keyPend.color = hx; keyFlush(); }; r.appendChild(b);
      }
      p.appendChild(r);

      for (const f of K().KEY_FIELDS) {
        const rr = row(f.label, 'csKey_' + f.k), cur = pv(f.k);
        const inp = h('input', 'cs-range nav'); inp.id = 'csKey_' + f.k; inp.type = 'range'; inp.min = String(f.min); inp.max = String(f.max); inp.step = '0.01'; inp.value = String(cur); inp.dataset.k = f.k;
        const o = h('output', 'cs-vo', K().keyText(cur)); o.htmlFor = inp.id; o.id = 'csKeyV_' + f.k;
        const rs = h('button', 'cs-rs nav', '↺'); rs.type = 'button'; rs.id = 'csKeyR_' + f.k; rs.title = 'Đặt lại ' + f.label.toLowerCase(); rs.setAttribute('aria-label', 'Đặt lại ' + f.label); rs.disabled = Number(cur) === f.def;
        inp.addEventListener('input', () => { keyPend[f.k] = Number(inp.value); o.textContent = K().keyText(inp.value); rs.disabled = Number(inp.value) === f.def; clearTimeout(keyT); keyT = setTimeout(keyFlush, 250); });
        rs.onclick = () => { keyPend[f.k] = f.def; keyFlush(); };
        rr.append(inp, o, rs); p.appendChild(rr);
      }
      r = h('div', 'cs-row cs-checks'); const all = h('button', 'dbtn nav', 'Đặt lại tách phông'); all.id = 'csKeyReset'; all.type = 'button';
      all.disabled = K().keyIsDefault(c) && !Object.keys(keyPend).length;
      all.onclick = () => { keyPend = {}; clearTimeout(keyT); keyT = 0; send({ key: null }); };
      r.appendChild(all); p.appendChild(r);
      p.appendChild(h('p', 'cs-hint', 'Dùng cho clip quay trước phông xanh lá / xanh dương: phần giống màu phông thành trong suốt. Tăng «Ngưỡng tách» nếu còn sót phông; tăng «Độ mềm viền» cho viền mượt; «Khử ám màu» bớt ánh xanh ở mép người. Thấy ngay ở khung Preview.'));
      return p;
    }
    // U10.3c — tab «Cắt đầu–cuối»: Điểm vào · Điểm ra (thanh trượt + ô giờ «m:ss.s» + ↺) · «Độ dài một vòng» · «Bỏ cắt».
    // Độ dài clip đo bằng deps.duration (thẻ video ẩn). Chưa đo xong / không đo được: thanh trượt tắt, vẫn gõ giờ được (điểm ra trống = tới hết).
    function panelTrim(c) {
      const p = h('div', 'cs-panel'); p.id = 'csPanelTrim'; p.setAttribute('role', 'tabpanel');
      const D = trDur[c.id] > 0 ? trDur[c.id] : 0, cur = trWork || K().trimVal(c, D), ctl = {};
      const info = h('p', 'cs-info', D ? 'Độ dài clip: ' + K().trimText(D) : (c.id in trDur ? 'Không đọc được độ dài clip — gõ giờ vào ô để cắt.' : 'Đang đọc độ dài clip…')); info.id = 'csTrDur'; info.setAttribute('role', 'status'); p.appendChild(info);
      const len = h('output', 'cs-vo cs-len'); len.id = 'csTrLen';
      const all = h('button', 'dbtn nav', 'Bỏ cắt (phát cả clip)'); all.id = 'csTrReset'; all.type = 'button';
      const sync = () => {
        for (const w of ['in', 'out']) {
          const x = ctl[w], v = cur[w];
          if (doc.activeElement !== x.rng) x.rng.value = String(w === 'out' && !(v > 0) ? (D || 0) : v);
          if (doc.activeElement !== x.txt) x.txt.value = w === 'out' && !(v > 0) ? '' : K().trimText(v);
          x.rs.disabled = v === 0;
        }
        const L = K().trimLen(cur, D); len.textContent = L == null ? '—' : K().trimText(L);
        all.disabled = cur.in === 0 && cur.out === 0 && !trDirty.size;
      };
      const change = (w, sec) => {   // nhận giây mới -> ép theo luật -> đánh dấu khoá đã đổi (điểm vào bị chặn bởi điểm ra, hoặc ngược lại)
        const before = { ...cur }, next = K().trimSet(cur, w, sec, D);
        Object.assign(cur, next); trWork = cur; trDirty.add(w); if (before.in !== next.in) trDirty.add('in'); if (before.out !== next.out) trDirty.add('out');
        sync(); clearTimeout(trT); trT = setTimeout(trFlush, 250);
      };
      for (const w of ['in', 'out']) {
        const label = w === 'in' ? 'Điểm vào' : 'Điểm ra', r = row(label, 'csTr_' + w);
        const x = ctl[w] = {};
        const rng = h('input', 'cs-range nav'); rng.id = 'csTr_' + w; rng.type = 'range'; rng.min = '0'; rng.max = String(D || 0); rng.step = '0.1'; rng.dataset.k = w; rng.disabled = !D;
        rng.value = String(w === 'out' && !(cur.out > 0) ? (D || 0) : cur[w]);
        rng.addEventListener('input', () => change(w, Number(rng.value)));
        const txt = h('input', 'cs-in cs-time nav'); txt.id = 'csTrT_' + w; txt.type = 'text'; txt.inputMode = 'decimal'; txt.maxLength = 12; txt.dataset.k = w;
        txt.setAttribute('aria-label', label + ' (phút:giây)'); txt.placeholder = w === 'out' ? 'Hết clip' : '0:00.0';
        const commit = () => {
          const raw = txt.value.trim();
          if (w === 'out' && raw === '') { change('out', 0); return; }
          const sec = K().parseTime(raw);
          if (sec == null) { txt.value = w === 'out' && !(cur.out > 0) ? '' : K().trimText(cur[w]); if (deps.toast) deps.toast('Gõ giờ dạng 1:23.5 (phút:giây)'); return; }
          change(w, sec); txt.value = w === 'out' && !(cur.out > 0) ? '' : K().trimText(cur[w]);
        };
        txt.addEventListener('change', commit); txt.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); commit(); } });
        const rs = h('button', 'cs-rs nav', '↺'); rs.type = 'button'; rs.id = 'csTrR_' + w; rs.title = 'Đặt lại ' + label.toLowerCase(); rs.setAttribute('aria-label', 'Đặt lại ' + label);
        rs.onclick = () => change(w, 0);
        x.rng = rng; x.txt = txt; x.rs = rs; r.append(rng, txt, rs); p.appendChild(r);
      }
      let r = row('Độ dài một vòng'); r.appendChild(len); p.appendChild(r);
      r = h('div', 'cs-row cs-checks'); all.onclick = () => { trWork = null; trDirty = new Set(); clearTimeout(trT); trT = 0; send({ trim: null }); }; r.appendChild(all); p.appendChild(r);
      p.appendChild(h('p', 'cs-hint', 'Clip bắt đầu ở điểm vào, tới điểm ra thì lặp lại (nếu bật «Lặp lại») hoặc dừng và Tự chạy sang mục kế. Điểm ra trống = tới hết clip; điểm ra luôn cách điểm vào ít nhất 0,1 giây. Thấy ngay ở khung Preview.'));
      sync();
      if (D === 0 && !(c.id in trDur) && deps.duration) {   // đo độ dài rồi vẽ lại đúng tab này (không đè tab khác đang xem)
        const id = c.id;
        Promise.resolve(deps.duration(id)).then(v => v, () => 0).then(v => { trDur[id] = Number.isFinite(v) && v > 0 ? v : 0; if (el && clipId === id && tab === 'trim' && !trWork) draw(); });
      }
      return p;
    }

    // U10.4c — tab «Phát kèm»: danh sách ≤ 4 mục «Lớp n» + «clip kèm». Mỗi thao tác lưu NGAY một lần (không kéo liên tục nên không cần gom).
    // Danh sách chọn clip bỏ chính clip này; clip làm thành vòng (A kèm B kèm A) hiện mờ «— tạo vòng lặp» và không chọn được.
    function panelComp(c) {
      const p = h('div', 'cs-panel'); p.id = 'csPanelComp'; p.setAttribute('role', 'tabpanel');
      const cur = K().compNorm(c.companions), all = (deps.list ? deps.list() : []) || [], byId = new Map(all.map(x => [x.id, x]));
      const listOf = id => (id === c.id ? cur : K().compNorm((byId.get(id) || {}).companions));
      const wouldLoop = id => K().compWouldLoop(listOf, c.id, id);
      const cands = all.filter(x => x.id !== c.id && !wouldLoop(x.id));
      const label = x => (x.tab ? x.tab + ' · ' : '') + 'Ô ' + ((x.slot | 0) + 1) + ' · ' + (x.name || '(không tên)') + (x.missing ? ' (mất file)' : '');
      const sv = list => { const q = K().compPatch(list); return send(q).then(r => { if (r && r.companionsDropped && r.companionsDropped.length && deps.toast) deps.toast('Bỏ ' + r.companionsDropped.length + ' clip kèm (' + [...new Set(r.companionsDropped.map(d => K().compWhyText(d.why)))].join(', ') + ')'); return r; }); };
      p.appendChild(h('p', 'cs-info', 'Bấm clip này ở SMIX thì chạy thêm các clip sau (từ đầu, mỗi lớp một clip).'));
      if (!cur.length) { const e = h('p', 'cs-empty', 'Chưa có clip kèm.'); e.id = 'csCompEmpty'; p.appendChild(e); }
      cur.forEach((m, i) => {
        const r = h('div', 'cs-row cs-comp'); r.dataset.n = String(i);
        const ls = h('select', 'cs-in cs-lsel nav'); ls.id = 'csCompL_' + i; ls.setAttribute('aria-label', 'Lớp của clip kèm ' + (i + 1));
        for (let L = 0; L < K().COMP_LAYERS; L++) { const o = h('option', null, K().compLayerText(L)); o.value = String(L); o.disabled = L !== m.layer && cur.some(x => x.layer === L); if (L === m.layer) o.selected = true; ls.appendChild(o); }
        ls.onchange = () => sv(K().compSetLayer(cur, i, Number(ls.value)));
        const cs = h('select', 'cs-in cs-csel nav'); cs.id = 'csCompC_' + i; cs.setAttribute('aria-label', 'Clip kèm ' + (i + 1));
        const known = byId.get(m.clipId);
        if (!known || !cands.some(x => x.id === m.clipId)) { const o = h('option', null, known ? label(known) : '(clip không còn)'); o.value = m.clipId; o.selected = true; cs.appendChild(o); }
        for (const x of cands) { const o = h('option', null, label(x)); o.value = x.id; if (x.id === m.clipId) o.selected = true; cs.appendChild(o); }
        cs.onchange = () => sv(K().compSetClip(cur, i, cs.value));
        const rm = h('button', 'cs-rs nav', '✕'); rm.type = 'button'; rm.id = 'csCompX_' + i; rm.title = 'Bỏ clip kèm này'; rm.setAttribute('aria-label', 'Bỏ clip kèm ' + (i + 1));
        rm.onclick = () => sv(K().compRemove(cur, i));
        r.append(ls, cs, rm); p.appendChild(r);
      });
      const r = h('div', 'cs-row cs-checks');
      const add = h('button', 'dbtn nav', '＋ Thêm clip kèm'); add.id = 'csCompAdd'; add.type = 'button';
      const firstFree = cands.find(x => !x.missing) || cands[0];
      add.disabled = cur.length >= K().COMP_MAX || K().compFreeLayer(cur) < 0 || !firstFree;
      add.onclick = () => sv(K().compAdd(cur, firstFree.id));
      const rs = h('button', 'dbtn nav', 'Bỏ hết clip kèm'); rs.id = 'csCompReset'; rs.type = 'button'; rs.disabled = !cur.length; rs.onclick = () => sv([]);
      r.append(add, rs); p.appendChild(r);
      if (!cands.length) { const w = h('p', 'cs-hint', 'Lưới chưa có clip nào khác để làm clip kèm.'); w.id = 'csCompNone'; p.appendChild(w); }
      p.appendChild(h('p', 'cs-hint', 'Tối đa 4 clip kèm, mỗi lớp một clip. Lớp không có trong SMIX thì bỏ qua. Dừng clip chính không dừng clip kèm. Không thể kèm vòng lặp (A kèm B, B kèm A).'));
      return p;
    }

    // U8.5 thêm tab ở đây: { id, label, build(c, f, api) }
    const PANELS = [{ id: 'chung', label: 'Chung', build: panelChung }, { id: 'mau', label: 'Màu sắc', build: panelMau }, { id: 'vt', label: 'Vị trí & cắt', build: panelVt },
      { id: 'key', label: 'Tách phông', build: panelKey, show: (c, f) => !!f.key },
      { id: 'trim', label: 'Cắt đầu–cuối', build: panelTrim, show: (c, f) => !!f.trim },
      { id: 'comp', label: 'Phát kèm', build: panelComp, show: (c, f) => !!f.comp }];
    const panelsFor = c => PANELS.filter(p => !p.show || p.show(c, K().fieldsFor(c)));

    function draw() {
      if (!el) return;
      const x = deps.find(clipId); if (!x || !x.c) { close(); return; }
      const c = x.c, f = K().fieldsFor(c), keepFocus = doc.activeElement && el.contains(doc.activeElement) ? doc.activeElement : null;
      const key = keepFocus ? (keepFocus.id ? '#' + keepFocus.id : keepFocus.dataset && keepFocus.dataset.v ? '[data-v="' + keepFocus.dataset.v + '"]' : keepFocus.dataset && keepFocus.dataset.n ? '[data-n="' + keepFocus.dataset.n + '"]' : '') : '';
      const body = el.querySelector('.cs-body'); body.textContent = '';
      el.querySelector('.cs-type').textContent = K().typeLabel(c);
      el.querySelector('.cs-title').textContent = c.name || '';
      const pl = panelsFor(c), pn = pl.find(p => p.id === tab) || pl[0]; tab = pn.id; body.appendChild(pn.build(c, f));
      if (key) { const n = body.querySelector(key); if (n) n.focus({ preventScroll: true }); }
    }

    function open(id) {
      if (el) close();
      const x = deps.find(id); if (!x || !x.c) return false;
      clipId = id; tab = 'chung'; trDur = {}; trWork = null; trDirty = new Set(); prevFocus = doc.activeElement;
      el = h('div', 'dlg clipsrc'); el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Cài đặt nguồn'); el.tabIndex = -1;
      const hd = h('h2', 'cs-h'); const xb = h('button', 'cs-x nav', '✕'); xb.id = 'csClose'; xb.type = 'button'; xb.title = 'Đóng (Esc)'; xb.setAttribute('aria-label', 'Đóng'); xb.onclick = close;
      hd.append(h('span', null, '⚙ Cài đặt nguồn'), h('span', 'cs-type', ''), xb);
      const nameLine = h('p', 'cs-title', '');
      const tabs = h('div', 'cs-tabs'); tabs.setAttribute('role', 'tablist');
      panelsFor(x.c).forEach(p => { const b = h('button', 'cs-tab nav', p.label); b.type = 'button'; b.dataset.tab = p.id; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(p.id === tab)); b.onclick = () => { colFlush(); xfFlush(); keyFlush(); trFlush(); volFlush(); tab = p.id; tabs.querySelectorAll('.cs-tab').forEach(t => t.setAttribute('aria-selected', String(t.dataset.tab === tab))); draw(); }; tabs.appendChild(b); });
      const body = h('div', 'cs-body');
      const btns = h('div', 'dbtns'); const ok = h('button', 'dbtn primary', 'Xong'); ok.id = 'csDone'; ok.type = 'button'; ok.onclick = close; btns.appendChild(ok);
      el.append(hd, nameLine, tabs, body, btns);
      host.innerHTML = ''; host.appendChild(el); host.hidden = false;
      if (deps.onOpen) deps.onOpen();
      onKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
      doc.addEventListener('keydown', onKey, true);
      draw();
      setTimeout(() => { const f0 = el && el.querySelector('#csName'); if (f0) f0.focus({ preventScroll: true }); }, 0);
      return true;
    }
    function close() {
      if (!el) return;
      volFlush(); colFlush(); xfFlush(); keyFlush(); trFlush();
      doc.removeEventListener('keydown', onKey, true); onKey = null;
      host.hidden = true; host.innerHTML = ''; el = null; clipId = '';
      if (deps.onClose) deps.onClose();
      if (prevFocus && prevFocus.isConnected) prevFocus.focus({ preventScroll: true }); prevFocus = null;
    }
    return { open, close, isOpen: () => !!el, refresh: draw, current: () => clipId };
  }

  const api = { create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ytpClipSrc = api;
})(typeof window !== 'undefined' ? window : globalThis);

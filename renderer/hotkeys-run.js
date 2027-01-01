'use strict';
/**
 * U17.2 — Bộ phân phối phím tắt tuỳ chỉnh (LOGIC THUẦN + vỏ nối DOM mỏng; test bằng node với `env` giả).
 * Danh sách phím có hiệu lực do main/hotkeys.js tính sẵn (view().active: đã bỏ mục trùng phím cố định / trùng nhau) — ở đây KHÔNG kiểm lại xung đột.
 * Mỗi hành động gọi lại ĐÚNG lệnh có sẵn (sổ lệnh, hàm GO của lưới clip, kênh kmix* / autoRun* của main), không viết lại logic.
 *
 *   eventToAccel(e)               -> 'Ctrl+Alt+Shift+Phím' (đúng dạng main/hotkeys.js normAccel) | null (chỉ bấm phím bổ trợ, phím Windows, AltGr, phím lạ)
 *   find(active, accel, mode)     -> mục đầu tiên trùng phím VÀ dùng được ở chế độ này | null
 *   isTyping(target)              -> đang gõ chữ vào ô nhập/vùng văn bản/ô chọn
 *   createRunner(env)             -> { run(entry) -> Promise<{ ok, reason? }> }
 *   createHandler(o)              -> hàm keydown: (e) => true nếu phím đã được xử lý (đã chặn mặc định)
 * env: { mode(), call(method,args), toast(text,ms), cmdRun(id,ctx)->{ok,reason?}, blocked?(cmdId)->bool, longView(), clipPlay(n)->{ok,reason?}, autoFail?(reason)->text }
 * o:   { active()->[mục], mode(), blocked()->bool (hộp thoại đang mở), run(entry) }
 */
(function (root) {
  const CODE_KEY = {
    Space: 'Space', Enter: 'Enter', NumpadEnter: 'Enter', Escape: 'Escape', Tab: 'Tab', Backspace: 'Backspace', Delete: 'Delete', Insert: 'Insert',
    Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
    Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: '\'', Comma: ',', Period: '.', Slash: '/', Backquote: '`',
    NumpadAdd: 'NumAdd', NumpadSubtract: 'NumSub', NumpadMultiply: 'NumMult', NumpadDivide: 'NumDiv', NumpadDecimal: 'NumDec'
  };

  /** Sự kiện bàn phím -> chuỗi phím chuẩn. Chữ cái lấy theo ký tự gõ ra (đúng với mọi bố cục Latin), phần còn lại theo vị trí phím (e.code) nên Shift+1 vẫn là «Shift+1». */
  function eventToAccel(e) {
    if (!e || e.metaKey) return null;                                                     // phím Windows: dành cho hệ điều hành
    if (typeof e.getModifierState === 'function' && e.getModifierState('AltGraph')) return null;   // AltGr (= Ctrl+Alt ảo) dùng để gõ ký tự, không phải tổ hợp phím tắt
    const code = String(e.code || ''), k = typeof e.key === 'string' ? e.key : '';
    if (k === 'Dead' || k === 'Process' || k === 'Unidentified') return null;                // phím «chết» / bộ gõ (IME) đang soạn chữ: không phải phím tắt
    let key = null, m;
    if (/^[a-z]$/i.test(k)) key = k.toUpperCase();
    else if ((m = /^Key([A-Z])$/.exec(code))) key = m[1];
    else if ((m = /^Digit([0-9])$/.exec(code))) key = m[1];
    else if ((m = /^Numpad([0-9])$/.exec(code))) key = 'Num' + m[1];
    else if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) key = code;
    else if (Object.prototype.hasOwnProperty.call(CODE_KEY, code)) key = CODE_KEY[code];
    if (!key) return null;
    return [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', key].filter(Boolean).join('+');
  }

  function find(active, accel, mode) {
    if (!Array.isArray(active) || typeof accel !== 'string') return null;
    for (const e of active) if (e && e.accel === accel && Array.isArray(e.modes) && e.modes.includes(mode)) return e;
    return null;
  }

  const NON_TEXT = ['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file', 'image'];
  function isTyping(t) {
    if (!t) return false;
    const tag = String(t.tagName || '').toUpperCase();
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT') return !NON_TEXT.includes(String(t.type || 'text').toLowerCase());
    return t.isContentEditable === true;
  }

  const REASON = {
    LICENSE: 'SMIX là tính năng Pro. Hãy dùng thử hoặc nhập Key.',
    NOTFOUND: 'Không tìm thấy lớp hoặc bộ này.', RANGE: 'Không có lớp hoặc cột đó.', EMPTY: 'Ô này đang trống.', LOCKED: 'Lớp đang khoá: mở khoá trước.',
    INVALID: 'Giá trị không hợp lệ.', NOTRUNNING: 'Lớp này chưa chạy clip.'
  };
  const reasonText = r => REASON[r] || 'Không thực hiện được.';
  const isNum = v => typeof v === 'number' && Number.isFinite(v);

  function createRunner(env) {
    const busy = new Set();
    const say = (m, ms) => { try { env.toast(m, ms); } catch (e) { /* bỏ qua */ } };
    const call = async (m, a) => { try { return await env.call(m, a || []); } catch (e) { return null; } };
    const smix = async () => { const v = await call('kmixGet'); return v && Array.isArray(v.layers) ? v : null; };
    const layerOf = async n => { const v = await smix(); if (!v) { say('Chưa đọc được SMIX.'); return {}; } const l = v.layers[n - 1]; if (!l) { say('Không có lớp ' + n + '.'); return { v }; } return { v, l }; };
    const fail = reason => ({ ok: false, reason });

    const actions = {
      async 'smix-cell'(en) {
        const a = en.arg, r = await call('kmixRunCell', [a.layer - 1, a.col - 1]);
        if (!r) { say('Không chạy được ô.'); return fail('nocall'); }
        if (r.reason) { say(reasonText(r.reason)); return fail(r.reason); }
        if (r.queued) say('Chờ nhịp kế: lớp ' + a.layer + ' ← cột ' + a.col);
        return { ok: true };
      },
      async 'smix-col'(en) {
        const c = en.arg.col, r = await call('kmixRunCol', [c - 1]);
        if (!r) { say('Không chạy được cột.'); return fail('nocall'); }
        if (r.reason === 'EMPTY') { say('Cột ' + c + ' chưa có clip nào.'); return fail('EMPTY'); }
        if (r.reason) { say(reasonText(r.reason)); return fail(r.reason); }
        if (r.queued) say('Chờ nhịp kế: chạy cột ' + c);
        return { ok: true };
      },
      async 'layer-hide'(en) {
        const { l } = await layerOf(en.arg.layer); if (!l) return fail('nolayer');
        const r = await call('kmixLayerSet', [l.id, { hidden: !l.hidden }]);
        if (!r) { say('Không đổi được lớp.'); return fail('nocall'); }
        if (r.reason) { say(reasonText(r.reason)); return fail(r.reason); }
        say((l.hidden ? 'Đã hiện ' : 'Đã ẩn ') + l.name);
        return { ok: true };
      },
      async 'layer-play'(en) {   // R9: «Phát/Dừng» = tạm dừng / chạy tiếp lớp (không xoá clip đang chạy)
        const { v, l } = await layerOf(en.arg.layer); if (!l) return fail('nolayer');
        if (!(Array.isArray(v.running) ? v.running : []).some(x => x && x.layerId === l.id)) { say(l.name + ' chưa chạy clip.'); return fail('NOTRUNNING'); }
        const tp = v.transport && v.transport[l.id], paused = !!(tp && tp.paused);
        const r = await call('kmixTransportSet', [l.id, { paused: !paused }]);
        if (!r) { say('Không đổi được lớp.'); return fail('nocall'); }
        if (r.reason) { say(reasonText(r.reason)); return fail(r.reason); }
        say((paused ? 'Chạy tiếp ' : 'Tạm dừng ') + l.name);
        return { ok: true };
      },
      async 'master-up'(en) { return master(en, 1); },
      async 'master-down'(en) { return master(en, -1); },
      async 'auto-next'() { return auto('autoRunNext', 'Không sang mục kế được.'); },
      async 'auto-stop'() { return auto('autoRunStop', 'Không dừng được Tự chạy.'); },
      async 'clip-play'(en) { const r = await env.clipPlay(en.arg.n); return r && typeof r === 'object' ? r : { ok: true }; },
      async 'rail'() { if (env.rail && env.rail()) return { ok: true }; say('Phím này chỉ dùng khi đang thấy bố cục FULL hoặc SMIX.'); return fail('rail'); },
      async 'longview'() { env.longView(); return { ok: true }; }
    };
    async function master(en, dir) {   // R9: «Master» = độ mờ tổng của SMIX (0–100%), mỗi lần đổi `step`%
      const v = await smix(); if (!v) { say('Chưa đọc được SMIX.'); return fail('nocall'); }
      const m = isNum(v.master) ? v.master : 1, nm = Math.min(1, Math.max(0, Math.round((m + dir * en.arg.step / 100) * 100) / 100));
      if (nm !== m) { const r = await call('kmixMasterSet', [nm]); if (!r || r.reason) { say(reasonText(r && r.reason)); return fail(r && r.reason || 'nocall'); } }
      say('Master ' + Math.round(nm * 100) + '%', 900);
      return { ok: true };
    }
    async function auto(method, msg) {
      const r = await call(method);
      if (r && r.ok === false) { say(typeof env.autoFail === 'function' ? env.autoFail(r.reason) : msg); return fail(r.reason || 'fail'); }
      if (!r) { say(msg); return fail('nocall'); }
      return { ok: true };
    }

    return {
      async run(en) {
        if (!en || typeof en.action !== 'string') return fail('bad');
        if (Array.isArray(en.modes) && !en.modes.includes(env.mode())) return fail('mode');
        if (busy.has(en.action)) return fail('busy');                                  // một hành động đang chạy dở: bỏ lần bấm dồn (chống bắn lặp/đua ghi)
        busy.add(en.action);
        try {
          if (actions[en.action]) return await actions[en.action](en);
          if (en.cmd) {                                                                // lệnh có sẵn trong sổ lệnh (Cut, Fade, Quick Play, FTB, Blackout, Màn chờ)
            if (typeof env.blocked === 'function' && env.blocked(en.cmd)) { say('Nút này đang khoá lúc ĐANG DIỄN.'); return fail('live'); }
            const r = env.cmdRun(en.cmd, { mode: env.mode() });
            if (!r || !r.ok) { say('Không chạy được lệnh này ở chế độ hiện tại.'); return fail(r && r.reason || 'cmd'); }
            return { ok: true };
          }
          return fail('unknown');
        } catch (e) { say('Phím tắt gặp lỗi, thử lại.'); return fail('error'); }
        finally { busy.delete(en.action); }
      }
    };
  }

  function createHandler(o) {
    return function onKeyDown(e) {
      const list = typeof o.active === 'function' ? o.active() : null;
      if (!Array.isArray(list) || !list.length) return false;                           // chưa gán phím nào: app y như cũ, không đụng tới sự kiện
      if (e.isComposing || (typeof o.blocked === 'function' && o.blocked())) return false;
      if (isTyping(e.target)) return false;
      const accel = eventToAccel(e); if (!accel) return false;
      const en = find(list, accel, o.mode()); if (!en) return false;
      e.preventDefault(); e.stopPropagation();
      if (e.repeat && !en.repeat) return true;                                           // giữ phím không bắn lặp (trừ chỉnh Master)
      Promise.resolve().then(() => o.run(en)).catch(() => {});
      return true;
    };
  }

  const api = { CODE_KEY, eventToAccel, find, isTyping, reasonText, createRunner, createHandler };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpHotkeysRun = api;
})(typeof window !== 'undefined' ? window : globalThis);

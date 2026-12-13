'use strict';
// U20.5b — cửa sổ «Thư viện Mẫu» (hộp nổi trong Thư viện Video). Chữ từ danh sách chỉ gắn bằng textContent.
(function () {
  const call = (m, a) => window.ytp.call(m, a || []);
  const mk = (tag, props, text) => { const e = Object.assign(document.createElement(tag), props || {}); if (text != null) e.textContent = text; return e; };
  const open = mk('button', { type: 'button', id: 'tplStoreOpen' }, 'Thư viện Mẫu');
  const dlg = mk('dialog', { id: 'tplStore' }), url = mk('input', { type: 'text', id: 'tplUrl', placeholder: 'https://…/templates.json', size: 48 });
  const refresh = mk('button', { type: 'button', id: 'tplRefresh' }, 'Cập nhật danh sách'), cat = mk('select', { id: 'tplCat' });
  const state = mk('p', { id: 'tplState' }), list = mk('div', { id: 'tplList' }), close = mk('button', { type: 'button', id: 'tplClose' }, 'Đóng');
  dlg.append(mk('h2', null, 'Thư viện Mẫu'), url, refresh, cat, state, list, close);
  (document.querySelector('header, .toolbar, .bar') || document.body).appendChild(open);
  document.body.appendChild(dlg);
  const MSG = { NO_URL: 'Nhập địa chỉ https của templates.json.', NO_KEY: 'Bản này chưa cài khoá công khai.', NET: 'Không tải được. Kiểm tra mạng và địa chỉ.', BIG: 'File quá lớn.', BAD_SIG: 'Chữ ký không đúng, đã bỏ qua.', BAD_DATA: 'Dữ liệu không hợp lệ.', BAD_HASH: 'File tải về không khớp, đã xoá.', DISK: 'Không ghi được vào thư mục Video.', BUSY: 'Đang tải mẫu này.' };
  let items = [];
  function draw() {
    list.textContent = '';
    for (const x of items.filter(x => !cat.value || x.category === cat.value)) {
      const card = mk('div', { className: 'tplcard' }), get = mk('button', { type: 'button', disabled: x.have }, x.have ? 'Đã tải' : 'Tải về');
      const info = [x.category, x.seconds ? Math.round(x.seconds) + ' giây' : '', x.width && x.height ? x.width + '×' + x.height : '', x.have ? 'Đã tải' : 'Chưa tải'].filter(Boolean).join(' · ');
      get.onclick = async () => {
        get.disabled = true; get.textContent = 'Đang tải…';
        let r = null; try { r = await call('tplGet', [x.id]); } catch (e) { r = null; }
        if (r && r.ok) { x.have = true; state.textContent = 'Đã tải và thêm vào Thư viện: ' + x.name; } else state.textContent = (r && MSG[r.why]) || MSG.NET;
        draw();
      };
      card.append(mk('b', null, x.name), mk('span', null, ' ' + info + ' '), get); list.appendChild(card);
    }
  }
  async function load() {
    refresh.disabled = true; state.textContent = 'Đang tải danh sách…';
    let r = null; try { r = await call('tplList', [url.value]); } catch (e) { r = null; }
    refresh.disabled = false; items = (r && r.items) || [];
    state.textContent = r && r.state === 'OK' ? items.length + ' mẫu' : (r && MSG[r.state]) || MSG.NET;
    cat.textContent = ''; cat.appendChild(mk('option', { value: '' }, 'Tất cả danh mục'));
    for (const c of [...new Set(items.map(x => x.category))]) cat.appendChild(mk('option', { value: c }, c));
    draw();
  }
  refresh.onclick = load; cat.onchange = draw; close.onclick = () => dlg.close();
  open.onclick = async () => { dlg.showModal(); try { url.value = (await call('tplUrl')) || ''; } catch (e) { /* để trống */ } };
})();

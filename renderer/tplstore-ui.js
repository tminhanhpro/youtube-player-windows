'use strict';
// U20.5b — cửa sổ «Thư viện Mẫu» (hộp nổi trong Thư viện Video). Chữ từ danh sách chỉ gắn bằng textContent.
(function () {
  const call = (m, a) => window.ytp.call(m, a || []);
  const mk = (tag, props, text) => { const e = Object.assign(document.createElement(tag), props || {}); if (text != null) e.textContent = text; return e; };
  const open = mk('button', { type: 'button', id: 'tplStoreOpen' }, 'Thư viện Mẫu');
  const dlg = mk('dialog', { id: 'tplStore' }), url = mk('input', { type: 'text', id: 'tplUrl', placeholder: 'https://…/templates.json', size: 48 });
  const refresh = mk('button', { type: 'button', id: 'tplRefresh' }, 'Cập nhật danh sách'), cat = mk('select', { id: 'tplCat', ariaLabel: 'Loại mẫu' });
  const state = mk('p', { id: 'tplState' }), list = mk('div', { id: 'tplList' }), close = mk('button', { type: 'button', id: 'tplClose' }, 'Đóng');
  dlg.append(mk('h2', null, 'Thư viện Mẫu'), url, refresh, cat, state, list, close);
  (document.querySelector('header, .toolbar, .row') || document.body).appendChild(open);
  document.body.appendChild(dlg);
  const MSG = { NO_URL: 'Nhập địa chỉ https của templates.json.', NO_KEY: 'Bản này chưa cài khoá công khai.', NET: 'Không tải được. Kiểm tra mạng và địa chỉ.', BIG: 'File quá lớn.', BAD_SIG: 'Chữ ký không đúng, đã bỏ qua.', BAD_DATA: 'Dữ liệu không hợp lệ.', BAD_HASH: 'File tải về không khớp, đã xoá.', DISK: 'Không ghi được vào thư mục Video.', BUSY: 'Đang tải mẫu này.' };
  let items = [];
  // Ảnh xem trước: chỉ tải thẻ đang (sắp) nhìn thấy, tối đa 4 ảnh một lúc; mỗi mẫu tải một lần cho mỗi danh sách.
  let pics = new Map(), queue = [], running = 0, seen = null;
  function show(pic, data) {
    if (!/^data:image\/(jpeg|png|webp);base64,/.test(data || '')) return;
    const img = mk('img', { alt: '', src: data }); img.onerror = () => img.remove(); pic.appendChild(img);
  }
  function pump() {
    while (running < 4 && queue.length) {
      const { id, pic } = queue.shift(), cache = pics;
      if (cache.has(id)) continue;
      running++; cache.set(id, '');
      call('tplStoreThumb', [id]).then(r => (r && r.ok && r.data) || '', () => '').then(data => {
        running--;
        if (cache === pics) {   // danh sách chưa bị tải lại
          if (data) cache.set(id, data); else cache.delete(id);
          const now = [...list.querySelectorAll('.tplpic')].find(e => e.dataset.id === id);
          if (now && !now.querySelector('img')) show(now, data);
        }
        pump();
      });
    }
  }
  function picture(x) {
    const pic = mk('div', { className: 'tplpic' }, x.ext === 'jpg' || x.ext === 'png' ? '🖼' : '🎬');
    pic.dataset.id = x.id;
    if (pics.get(x.id)) show(pic, pics.get(x.id));
    else if (x.thumb) seen.observe(pic);
    return pic;
  }
  function draw() {
    list.textContent = ''; queue = [];
    if (seen) seen.disconnect();
    seen = new IntersectionObserver(es => {
      for (const e of es) if (e.isIntersecting) { seen.unobserve(e.target); queue.push({ id: e.target.dataset.id, pic: e.target }); }
      pump();
    }, { root: list, rootMargin: '150px' });
    for (const x of items.filter(x => !cat.value || x.category === cat.value)) {
      const card = mk('div', { className: 'tplcard' }), get = mk('button', { type: 'button' }), meta = mk('span');
      const paint = () => {
        meta.textContent = [x.category, x.seconds ? Math.round(x.seconds) + ' giây' : '', x.width && x.height ? x.width + '×' + x.height : '', x.have ? 'Đã tải' : 'Chưa tải'].filter(Boolean).join(' · ');
        get.disabled = x.have || x.busy; get.textContent = x.have ? 'Đã tải' : x.busy ? 'Đang tải…' : 'Tải về';
      };
      x.paint = paint; paint();   // tải xong chỉ sửa đúng thẻ này: giữ chỗ cuộn và nút của thẻ khác
      get.onclick = async () => {
        x.busy = true; x.paint();
        let r = null; try { r = await call('tplStoreGet', [x.id]); } catch (e) { r = null; }
        x.busy = false;
        if (r && r.ok) { x.have = true; state.textContent = 'Đã tải và thêm vào Thư viện: ' + x.name; } else state.textContent = (r && MSG[r.why]) || MSG.NET;
        x.paint();
      };
      card.append(picture(x), mk('b', { title: x.name }, x.name), meta, get); list.appendChild(card);
    }
  }
  async function load() {
    refresh.disabled = true; state.textContent = 'Đang tải danh sách…';
    let r = null; try { r = await call('tplStoreList', [url.value]); } catch (e) { r = null; }
    refresh.disabled = false; items = (r && r.items) || []; pics = new Map();
    state.textContent = r && r.state === 'OK' ? items.length + ' mẫu' : (r && MSG[r.state]) || MSG.NET;
    cat.textContent = ''; cat.appendChild(mk('option', { value: '' }, 'Tất cả danh mục'));
    for (const c of [...new Set(items.map(x => x.category))]) cat.appendChild(mk('option', { value: c }, c));
    draw();
  }
  refresh.onclick = load; cat.onchange = draw; close.onclick = () => dlg.close();
  open.onclick = async () => { dlg.showModal(); try { url.value = (await call('tplUrl')) || ''; } catch (e) { /* để trống */ } };
})();

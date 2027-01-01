'use strict';
// U7.10 — giao diện «MINH HOẠ 3D (chỉ xem)» trong Map LED. Chỉ vẽ hình minh hoạ lắp đặt bằng CSS 3D từ cấu hình cabin đang soạn;
// không đổi canvas/Map/pixel xuất, không gọi IPC (R11). Lựa chọn nhớ theo máy (localStorage, bọc try/catch), không vào dự án.
(function () {
  const S3 = window.sledStage3d, CB = window.sledCabin, $ = id => document.getElementById(id);
  if (!S3 || !CB || !$('st3dWorld')) return;
  const KEY = 'sledStage3d';
  let shape = S3.normShape(null), last = CB.normState(null), pitch = -14; // S10.6: góc ngửa chỉ để xem, không lưu
  try { shape = S3.normShape(JSON.parse(localStorage.getItem(KEY))); } catch (e) { /* trống */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(shape)); } catch (e) { /* bỏ qua */ } };
  function render() {
    const p = S3.plan(last, shape), c = CB.normCabin(last.cabin), box = $('st3dBox');
    const bw = Math.max(200, box.clientWidth || 280), bh = box.clientHeight || 190;
    const k = Math.max(0.5, Math.min(bw * 0.8 / Math.max(p.widthM, p.chordM, 0.01), bh * 0.7 / Math.max(p.heightM, 0.01)));
    const world = $('st3dWorld'), hpx = p.heightM * k, cabW = c.mmw / 1000 * k, cabH = c.mmh / 1000 * k;
    world.textContent = '';
    for (const g of p.groups) {
      const d = document.createElement('div'), wpx = g.widthM * k;
      d.className = 'st3dcol';
      d.style.cssText = 'position:absolute;left:' + (-wpx / 2) + 'px;top:' + (-hpx / 2) + 'px;width:' + wpx + 'px;height:' + hpx + 'px;'
        + 'transform:translate3d(' + (g.x * k) + 'px,0,' + ((g.z - p.depthM / 2) * k) + 'px) rotateY(' + (-g.headingDeg) + 'deg);'
        + 'background-color:#1b3a5c;outline:1px solid #6fa8dc;'
        + 'background-image:linear-gradient(to right,rgba(255,255,255,.28) 1px,transparent 1px),linear-gradient(to bottom,rgba(255,255,255,.28) 1px,transparent 1px);'
        + 'background-size:' + (cabW > 3 ? cabW : wpx / g.span) + 'px ' + (cabH > 3 ? cabH : hpx) + 'px;';
      d.dataset.span = g.span; d.dataset.h = g.headingDeg;
      world.appendChild(d);
    }
    world.style.transform = 'rotateX(' + pitch + 'deg) rotateY(' + shape.view + 'deg)';
    $('st3dInfo').textContent = p.text + ' (hình minh hoạ, không đổi cỡ canvas)';
    $('st3dShape').value = shape.shape; $('st3dJoint').value = shape.joint; $('st3dView').value = shape.view;
    $('st3dJoint').disabled = shape.shape !== 'curve';
    box.dispatchEvent(new CustomEvent('st3d', { detail: p }));
  }
  const read = () => { shape = S3.normShape({ shape: $('st3dShape').value, joint: $('st3dJoint').value, view: $('st3dView').value }); save(); render(); };
  ['st3dShape', 'st3dJoint', 'st3dView'].forEach(id => { $(id).addEventListener('input', read); $(id).addEventListener('change', read); });
  S3.update = state => { last = CB.normState(state); render(); };
  S3.view = () => ({ shape, last });
  // S10.6 — đặt góc nhìn (ngang, ngửa) và kéo chuột để xoay
  S3.orbit = (yaw, p) => { if (Number.isFinite(p)) pitch = Math.max(-90, Math.min(10, Math.round(p))); shape = S3.normShape({ shape: shape.shape, joint: shape.joint, view: yaw }); save(); render(); };
  S3.redraw = render;
  let from = null;
  const box = $('st3dBox');
  box.addEventListener('pointerdown', e => { from = [e.clientX, e.clientY, shape.view, pitch]; box.setPointerCapture(e.pointerId); });
  box.addEventListener('pointermove', e => { if (from) S3.orbit(from[2] + (e.clientX - from[0]) / 2, from[3] - (e.clientY - from[1]) / 2); });
  box.addEventListener('pointerup', () => { from = null; });
  box.addEventListener('pointercancel', () => { from = null; });
  render();
})();

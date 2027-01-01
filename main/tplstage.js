'use strict';
/**
 * GĐ16.9c — đưa Template cưới lên Bàn LED. Logic thuần (không Electron) để test bằng node.
 *   const st = createStager({ resolve(draft) -> mẫu đã điền | null, mixer, getMode() -> 'KARAOKE'|'FULL'|'SMIX' });
 *   st.toPreview(draft) / st.toLed(draft) -> { ok:true, id, name } | { ok:false, reason }   reason: 'NOMODE' | 'INVALID'
 * Chỉ đổi ô Preview (soi trước) của Bàn LED, KHÔNG lên sóng, không đụng nhạc/hàng đợi (R11). Mẫu đã điền chữ ở main (resolve), giao diện chỉ gửi bản nháp.
 */
const { tplClip } = require('./mixer');

function createStager(deps) {
  const resolve = deps.resolve, mixer = deps.mixer, getMode = deps.getMode || (() => 'FULL'), getScreen = deps.getScreen || (() => 'LIVE'), getFtb = deps.getFtb || (() => false), setStandby = deps.setStandby || (() => {});
  const guard = deps.guard || (() => null);   // K15: trả lời từ chối (bản Free, mẫu Pro) hoặc null
  function clipOf(draft) {
    let t = null; try { t = resolve(draft); } catch (e) { t = null; }
    return t ? tplClip(t) : null;
  }
  return {
    clipOf,
    toPreview(draft) {
      if (getMode() === 'KARAOKE') return { ok: false, reason: 'NOMODE' };   // KARAOKE không có Bàn LED (R1)
      const no = guard(draft); if (no) return no;
      const c = clipOf(draft); if (!c) return { ok: false, reason: 'INVALID' };
      const r = mixer.doPreview(c); if (!r) return { ok: false, reason: 'INVALID' };
      return { ok: true, id: r.id, name: r.name };
    },
    /**
     * 16.9d: lên thẳng LED (không qua Preview, Preview giữ nguyên) bằng kiểu chuyển cảnh đang chọn ở nút FADE.
     * -> { ok:true, id, name, screen:'LIVE'|'STANDBY'|'BLACK', ftb:bool } (screen/ftb để giao diện cảnh báo màn đang bị che) | { ok:false, reason }
     */
    /**
     * 16.9e: đặt mẫu làm màn chờ (nội dung chế độ STANDBY của màn TV/LED). Dùng được ở mọi chế độ giao diện (màn chờ có cả ở KARAOKE).
     * Không tự bật màn chờ. -> { ok:true, id, name, screen } (screen = chế độ màn hình hiện tại: 'STANDBY' nghĩa là đã đổi ngay) | { ok:false, reason:'INVALID' }
     */
    setStandby(draft) {
      const no = guard(draft); if (no) return no;
      const c = clipOf(draft); if (!c) return { ok: false, reason: 'INVALID' };
      try { setStandby({ name: c.name, tpl: c.tpl }); } catch (e) { return { ok: false, reason: 'ERR' }; }
      return { ok: true, id: c.id, name: c.name, screen: getScreen() };
    },
    toLed(draft) {
      if (getMode() === 'KARAOKE') return { ok: false, reason: 'NOMODE' };
      const no = guard(draft); if (no) return no;
      const c = clipOf(draft); if (!c) return { ok: false, reason: 'INVALID' };
      const r = mixer.take(c, null); if (!r) return { ok: false, reason: 'INVALID' };
      return { ok: true, id: r.clip.id, name: r.clip.name, screen: getScreen(), ftb: !!getFtb() };
    }
  };
}

module.exports = { createStager };

'use strict';
// T1: trạng thái loa ra. null = bình thường · 'lost' = mất loa chọn tay (đang tạm dừng, im) · 'temp' = phát tạm ra loa máy · 'back' = đã cắm lại, chờ bấm Phát.
function createSpeaker({ settings, ctl, broadcast, pushState }) {
  let state = null;
  const set = s => { state = s; broadcast('speaker-state', s); pushState(); };
  const release = () => { broadcast('audio-hold', false); };
  const clear = () => { ctl().unblockOutput(); release(); set(null); };
  // Bấm Phát (hoặc chọn bài mới) sau khi cắm lại loa -> mở tiếng
  const onPlayer = c => { if (state === 'back' && c && (c.type === 'resume' || (c.type === 'load' && !c.paused))) { release(); set(null); } };
  return {
    state: () => state, clear, onPlayer,
    /** Loa dùng cho cửa sổ vừa mở. */
    effective: () => (state === 'temp' ? 'default' : settings.audioSink),
    missing(id) {
      if (!id || id === 'default' || settings.audioSink !== id) { release(); return; }
      if (settings.sinkLostMode === 'auto') {
        settings.audioSink = 'default'; broadcast('audio-sink', 'default'); release(); broadcast('audio-sink-lost', id); pushState(); return;
      }
      if (state === 'lost') return;   // nhiều cửa sổ cùng báo: chỉ xử lý một lần
      ctl().blockOutput(); broadcast('sfx-stop'); set('lost');
    },
    /** Đúng loa đã chọn được cắm lại: chọn lại loa đó, KHÔNG tự phát. */
    back(id) {
      if (!id || settings.audioSink !== id) return;
      if (state === 'lost') { broadcast('audio-sink', id); ctl().unblockOutput(); set('back'); }
      else if (state === 'temp') { broadcast('audio-sink', id); set(null); }
    },
    fallback() {
      if (state !== 'lost') return state;
      broadcast('audio-sink', 'default'); release(); ctl().unblockOutput(); set('temp');
      if (ctl().softResume) ctl().resume();
      return state;
    },
    resume() {
      if (state !== 'back') return state;
      release(); set(null); ctl().resume(); return state;
    }
  };
}
module.exports = { createSpeaker };

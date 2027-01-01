'use strict';
/**
 * T6.2 — đo nền độ to file trong máy, mỗi lần một file. Chỉ chạy khi on() đúng.
 *   const scan = window.createLoudScan({ call: (method, args) => Promise, on: () => bool });
 *   scan.tick()  -> Promise (xong một việc hoặc không có việc)
 */
(function () {
  const RATE = 22050;   // đủ để đo độ to, tốn ít bộ nhớ
  window.createLoudScan = function (o) {
    let busy = false;
    async function measure(url) {
      const res = await fetch(url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const bytes = await res.arrayBuffer();
      let audio;
      try { audio = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(bytes); }
      catch (e) { return 1; }   // không giải mã được (video không tiếng, định dạng lạ): để nguyên, khỏi đo lại
      const chs = [];
      for (let i = 0; i < audio.numberOfChannels; i++) chs.push(audio.getChannelData(i));
      return window.sledLoudness.measure(chs, audio.sampleRate);
    }
    async function tick() {
      if (busy || !o.on()) return false;
      busy = true;
      try {
        const job = await o.call('loudNext', []);
        if (!job || !job.url) return false;
        let gain = null;
        try { gain = await measure(job.url); } catch (e) { gain = null; }
        await o.call('loudDone', [job.key, gain]);
        return true;
      } catch (e) { return false; } finally { busy = false; }
    }
    return { tick };
  };
})();

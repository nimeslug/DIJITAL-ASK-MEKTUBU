/* ══════════════════════════════════════════
   MUSIC — Köşedeki ♪ butonu ile fon müziği
   Dosya yolu: audio/the-safest-place.mp3  (index.html içindeki <audio> etiketinden değiştirilebilir)
   Tarayıcılar sesi kendiliğinden başlatmaya izin vermez; bu yüzden bir dokunuş gerekir.
   ══════════════════════════════════════════ */
(function () {
  const btn = document.getElementById('musicBtn');
  const audio = document.getElementById('bgMusic');
  if (!btn || !audio) return;
  const label = btn.querySelector('.music-label');
  const TARGET = 0.6;
  let fadeRaf = null;

  function fadeTo(to, ms, done) {
    cancelAnimationFrame(fadeRaf);
    const from = audio.volume, start = performance.now();
    (function tick(now) {
      const t = Math.min(1, (now - start) / ms);
      audio.volume = from + (to - from) * t;
      if (t < 1) fadeRaf = requestAnimationFrame(tick); else if (done) done();
    })(start);
  }

  function showLabel(text, ms) {
    label.textContent = text; btn.classList.add('show-label');
    clearTimeout(showLabel.t);
    showLabel.t = setTimeout(() => btn.classList.remove('show-label'), ms || 3500);
  }

  btn.addEventListener('click', () => {
    if (audio.paused) {
      audio.volume = 0;
      audio.play().then(() => {
        btn.classList.remove('invite');   // ilk çalıştan sonra davet animasyonu biter
        btn.classList.add('playing'); btn.setAttribute('aria-label', 'Şarkıyı durdur');
        fadeTo(TARGET, 2500);
        showLabel('SADE — The Safest Place');
      }).catch(() => showLabel('Müzik dosyası bulunamadı', 4000));
    } else {
      fadeTo(0, 900, () => audio.pause());
      btn.classList.remove('playing'); btn.setAttribute('aria-label', 'Şarkıyı çal');
    }
  });
  audio.addEventListener('error', () => { btn.classList.remove('playing'); showLabel('Müzik dosyası bulunamadı', 4000); });
})();

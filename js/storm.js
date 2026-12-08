/* ════════════════════════════════════════
   CONCEPT 1 — Fırtınayı Dindiren Liman
   ════════════════════════════════════════ */
(function () {
  const canvas = document.getElementById('stormCanvas');
  const fill = document.getElementById('shieldFill');
  const ring = document.getElementById('shieldRing');
  const quote = document.getElementById('stormQuote');
  const btn = document.getElementById('stormBtn');
  if (!canvas || !btn) return;
  const btnLabel = btn.textContent;   // butonun orijinal yazısı (bırakınca geri gelir)
  const particles = [];

  /* Generate 60 chaotic storm particles */
  for (let i = 0; i < 60; i++) {
    const p = document.createElement('div');
    p.classList.add('sp');
    const size = .8 + Math.random() * 2.5;
    const tx = (Math.random() - 0.5) * window.innerWidth * 1.4;
    const ty = (Math.random() - 0.5) * window.innerHeight * 1.4;
    const tr = (Math.random() * 720 - 360) + 'deg';
    p.style.cssText = `
      width:${size}px;height:${size}px;
      left:${Math.random() * 100}%;top:${Math.random() * 100}%;
      --tx:${tx}px;--ty:${ty}px;--tr:${tr};
      animation-duration:${1.5 + Math.random() * 3}s;
      animation-delay:${Math.random() * 2}s;
      opacity:0;
    `;
    canvas.appendChild(p);
    particles.push(p);
  }

  let holding = false;

  function hold(e) {
    e.preventDefault(); if (holding) return; holding = true;
    fill.classList.add('on'); ring.classList.add('on'); if (quote) quote.classList.add('calm');
    btn.classList.add('holding'); btn.textContent = 'Bırakma...';
    particles.forEach(p => p.classList.add('calm'));
  }
  function release(e) {
    e.preventDefault(); if (!holding) return; holding = false;
    fill.classList.remove('on'); ring.classList.remove('on'); if (quote) quote.classList.remove('calm');
    btn.classList.remove('holding'); btn.textContent = btnLabel;
    particles.forEach(p => p.classList.remove('calm'));
  }

  btn.addEventListener('mousedown', hold); btn.addEventListener('mouseup', release); btn.addEventListener('mouseleave', release);
  btn.addEventListener('touchstart', hold, { passive: false }); btn.addEventListener('touchend', release, { passive: false }); btn.addEventListener('touchcancel', release, { passive: false });
})();

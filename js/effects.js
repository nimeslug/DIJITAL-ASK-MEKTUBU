/* ── Rose rain & hearts ── */
function triggerRoseRain() {
  const c = document.getElementById('roseRain');
  c.classList.add('active');
  const p = ['🌸', '🤍', '💗', '🌷', '🤍', '✨'];
  for (let i = 0; i < 50; i++) {
    const el = document.createElement('div');
    el.classList.add('falling-rose');
    el.textContent = p[Math.floor(Math.random() * p.length)];
    el.style.left = Math.random() * 100 + '%';
    el.style.animationDuration = (3 + Math.random() * 4) + 's';
    el.style.animationDelay = Math.random() * 2 + 's';
    el.style.fontSize = (1 + Math.random() * 1.5) + 'rem';
    c.appendChild(el);
  }
  setTimeout(() => { c.classList.remove('active'); c.innerHTML = ''; }, 7000);
}

function triggerHearts() {
  const c = document.getElementById('heartsBurst');
  c.classList.add('active');
  const h = ['💗', '🤍', '💕', '♡', '💖'];
  for (let i = 0; i < 20; i++) {
    const el = document.createElement('div');
    el.style.position = 'absolute';
    el.style.fontSize = '2rem';
    el.textContent = h[Math.floor(Math.random() * h.length)];
    const a = (Math.PI * 2 / 20) * i, d = 100 + Math.random() * 200;
    el.animate([
      { transform: 'translate(0,0) scale(0)', opacity: 0 },
      { transform: 'translate(0,0) scale(1.3)', opacity: 1, offset: .2 },
      { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px) scale(0.4)`, opacity: 0 }
    ], { duration: 2000, easing: 'ease-out', fill: 'forwards', delay: i * 50 });
    c.appendChild(el);
  }
  setTimeout(() => { c.classList.remove('active'); c.innerHTML = ''; }, 3500);
}

function triggerMagic() {
  const b = document.getElementById('acceptBtn');
  b.innerHTML = '<span>Teşekkür ederim ♥</span>';
  b.classList.add('accepted');
  b.onclick = null;
  /* 3D taç yaprakları; WebGL yoksa eski emoji yağmuru */
  const fallback = () => { triggerRoseRain(); setTimeout(triggerHearts, 800); };
  if (window.startPetalRain) window.startPetalRain(b).catch(fallback);
  else fallback();
}

/* ════════════════════════════════════════
   CONCEPT 2 — Buzları Eritmek
   ════════════════════════════════════════ */
(function () {
  const overlay = document.getElementById('frostOverlay');
  const warm = document.getElementById('frostWarm');
  const btn = document.getElementById('frostBtn');
  const hint = document.getElementById('frostHint');
  const barFill = document.getElementById('frostBarFill');
  const DURATION = 4000;
  let holding = false, startTime = null, raf = null, done = false;

  function frame() {
    if (!holding || done) return;
    const p = Math.min((Date.now() - startTime) / DURATION, 1);
    /* Gradually reduce blur */
    const blur = 14 * (1 - p);
    overlay.style.backdropFilter = `blur(${blur}px) brightness(${.85 + p * .15}) saturate(${.4 + p * .6})`;
    overlay.style.webkitBackdropFilter = overlay.style.backdropFilter;
    overlay.style.opacity = (1 - p * .9) + '';
    barFill.style.width = (p * 100) + '%';
    if (p >= 1) {
      done = true; overlay.classList.add('melted');
      warm.classList.add('on'); hint.style.opacity = '0'; btn.style.display = 'none'; barFill.parentElement.style.opacity = '0';
      /* buz eridi → mektup yazılmaya başlasın */
      if (window.startLetterTypewriter) window.startLetterTypewriter();
      return;
    }
    raf = requestAnimationFrame(frame);
  }

  function hold(e) {
    e.preventDefault(); if (done || holding) return; holding = true; startTime = Date.now();
    warm.classList.add('on'); btn.classList.add('holding'); hint.textContent = 'Tutmaya devam et...';
    raf = requestAnimationFrame(frame);
  }
  function release(e) {
    e.preventDefault(); if (done || !holding) return; holding = false;
    cancelAnimationFrame(raf);
    /* Snap blur back on release */
    const p = Math.min((Date.now() - startTime) / DURATION, .99);
    if (p < .5) {
      overlay.style.backdropFilter = 'blur(14px) brightness(.85) saturate(.4)';
      overlay.style.webkitBackdropFilter = overlay.style.backdropFilter;
      overlay.style.opacity = '1'; barFill.style.width = '0%';
      warm.classList.remove('on'); btn.classList.remove('holding'); hint.textContent = 'Elimi Tut — Basılı Tut';
    }
  }

  btn.addEventListener('mousedown', hold); btn.addEventListener('mouseup', release); btn.addEventListener('mouseleave', release);
  btn.addEventListener('touchstart', hold, { passive: false }); btn.addEventListener('touchend', release, { passive: false }); btn.addEventListener('touchcancel', release, { passive: false });
})();

/* ════════════════════════════════════════
   CONCEPT 3 — Kintsugi
   ════════════════════════════════════════ */
(function () {
  const btn = document.getElementById('kinBtn');
  const svg = document.getElementById('kinSvg');
  const msg = document.getElementById('kinMsg');
  const cracks = Array.from({ length: 11 }, (_, i) => document.getElementById('cg' + (i + 1)));
  const DURATION = 3000;
  let holding = false, startTime = null, raf = null, done = false;

  /* Get total dasharray lengths */
  const lengths = cracks.map(c => parseFloat(c.getAttribute('stroke-dasharray')));

  function frame() {
    if (!holding || done) return;
    const p = Math.min((Date.now() - startTime) / DURATION, 1);
    cracks.forEach((c, i) => {
      /* Stagger: each crack starts a bit after the previous */
      const delay = i * 0.045;
      const cp = Math.max(0, Math.min((p - delay) / (1 - delay * .7), 1));
      c.style.strokeDashoffset = lengths[i] * (1 - cp) + '';
    });
    if (p >= 1) {
      done = true;
      svg.classList.add('lit');
      msg.classList.add('lit');
      msg.textContent = 'Tüm kırıkların altınla onandı. ✦';
      btn.style.display = 'none';
      return;
    }
    raf = requestAnimationFrame(frame);
  }

  function hold(e) {
    e.preventDefault(); if (done || holding) return; holding = true; startTime = Date.now();
    btn.classList.add('holding'); btn.textContent = 'Tutmaya devam et...';
    raf = requestAnimationFrame(frame);
  }
  function release(e) {
    e.preventDefault(); if (done || !holding) return; holding = false;
    cancelAnimationFrame(raf);
    const p = Math.min((Date.now() - startTime) / DURATION, .99);
    if (p < .95) {
      /* Reset if let go early */
      cracks.forEach((c, i) => { c.style.strokeDashoffset = lengths[i] + ''; });
      svg.classList.remove('lit');
      btn.classList.remove('holding'); btn.textContent = 'Basılı Tut — 3 Saniye';
    }
  }

  btn.addEventListener('mousedown', hold); btn.addEventListener('mouseup', release); btn.addEventListener('mouseleave', release);
  btn.addEventListener('touchstart', hold, { passive: false }); btn.addEventListener('touchend', release, { passive: false }); btn.addEventListener('touchcancel', release, { passive: false });
})();

/* ════════════════════════════════════════
   CONCEPT 4 — Nabız & Senkronizasyon
   ════════════════════════════════════════ */
(function () {
  const wrap = document.getElementById('pulseWrap');
  const btn = document.getElementById('acceptBtn');
  let syncing = false, syncTimer = null;

  function startSync() {
    if (syncing) return; syncing = true;
    wrap.classList.add('syncing');
    /* After 2.5s of holding → calm achieved → trigger magic */
    syncTimer = setTimeout(() => {
      wrap.classList.remove('syncing');
      triggerMagic();
    }, 2500);
  }
  function stopSync() {
    if (!syncing) return; syncing = false;
    clearTimeout(syncTimer);
    wrap.classList.remove('syncing');
  }

  btn.addEventListener('mousedown', e => { if (btn.onclick) startSync(); });
  btn.addEventListener('mouseup', stopSync);
  btn.addEventListener('mouseleave', stopSync);
  btn.addEventListener('touchstart', e => { if (btn.onclick) startSync(); }, { passive: true });
  btn.addEventListener('touchend', stopSync, { passive: true });
})();

/* ── Fashion ticker tape ── */
(function () {
  const words = ['Haute Couture', 'Élégance', 'Style', 'Mode', 'Atelier', 'Vogue', 'Chic', 'Savoir-faire', 'Tendance', 'Création', 'Raffine', 'Prestige'];
  const tape = document.getElementById('fashionTape');
  if (!tape) return;
  const all = [...words, ...words]; // doubled for seamless loop
  all.forEach((w, i) => {
    const span = document.createElement('span'); span.className = 'tape-word'; span.textContent = w;
    tape.appendChild(span);
    if (i < all.length - 1) { const dot = document.createElement('div'); dot.className = 'tape-dot'; tape.appendChild(dot); }
  });
})();

/* ── Bouquet sparkles ── */
(function () {
  const wrap = document.getElementById('sparkleWrap');
  if (!wrap) return;
  const positions = [
    { x: '22%', y: '38%' }, { x: '58%', y: '22%' }, { x: '72%', y: '45%' },
    { x: '38%', y: '18%' }, { x: '48%', y: '55%' }, { x: '18%', y: '55%' },
    { x: '82%', y: '30%' }, { x: '30%', y: '68%' }
  ];
  positions.forEach((pos, i) => {
    const star = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    star.setAttribute('class', 'sp-star');
    star.setAttribute('viewBox', '0 0 12 12');
    star.style.cssText = `position:absolute;left:${pos.x};top:${pos.y};width:${8 + Math.random() * 6}px;height:${8 + Math.random() * 6}px;animation-duration:${2 + Math.random() * 2.5}s;animation-delay:${Math.random() * 3}s;`;
    star.innerHTML = `<path d="M6 0 L6.8 4.5 L11 6 L6.8 7.5 L6 12 L5.2 7.5 L1 6 L5.2 4.5Z" fill="rgba(246,214,224,0.75)"/>`;
    wrap.appendChild(star);
  });
})();

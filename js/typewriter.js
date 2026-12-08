/* ══════════════════════════════════════════
   TYPEWRITER — Mektup, buz eridikten sonra harf harf yazılır
   - Yazılmamış kısım görünmez ama yer kaplar; böylece mektubun boyu zıplamaz.
   - Noktalarda ve virgüllerde kısa duraklamalar: sanki o an düşünülerek yazılıyor.
   - Yazı sürerken mektuba dokunmak tamamını hemen gösterir.
   - Başlatmak için: window.startLetterTypewriter()
   ══════════════════════════════════════════ */
(function () {
  const letter = document.getElementById('letter');
  if (!letter) return;
  const sign = letter.querySelector('.letter-sign');
  const items = Array.from(letter.querySelectorAll('p')).map(p => {
    const text = p.textContent.trim();
    const shown = document.createElement('span'); shown.className = 'tw-shown';
    const rest = document.createElement('span'); rest.className = 'tw-rest'; rest.textContent = text;
    p.textContent = ''; p.append(shown, rest);
    return { p, text, shown, rest };
  });
  if (sign) sign.classList.add('tw-sign');

  let started = false, skip = false;
  const wait = ms => new Promise(r => setTimeout(r, skip ? 0 : ms));
  function pause(ch) {
    if ('.!?…'.includes(ch)) return 480;
    if (',;:—'.includes(ch)) return 220;
    if (ch === ' ') return 28;
    return 34 + Math.random() * 34;
  }

  async function run() {
    for (const it of items) {
      it.p.classList.add('tw-active');
      for (let i = 1; i <= it.text.length && !skip; i++) {
        it.shown.textContent = it.text.slice(0, i);
        it.rest.textContent = it.text.slice(i);
        await wait(pause(it.text[i - 1]));
      }
      it.shown.textContent = it.text; it.rest.textContent = '';
      it.p.classList.remove('tw-active');
      await wait(600);
    }
    if (sign) sign.classList.add('tw-show');
    letter.classList.add('tw-done');
  }

  window.startLetterTypewriter = function () {
    if (started) return; started = true;
    letter.classList.add('tw-started');
    setTimeout(run, 900);   // görünmez metnin solması için kısa bekleme
  };
  letter.addEventListener('click', () => { if (started) skip = true; });
})();

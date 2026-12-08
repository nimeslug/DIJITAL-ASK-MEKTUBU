/* ── Scroll reveal ── */
const obs = new IntersectionObserver(e => {
  e.forEach(x => { if (x.isIntersecting) x.target.classList.add('visible') });
}, { threshold: .15 });

obs.observe(document.getElementById('bouquetContainer'));
obs.observe(document.getElementById('letter'));
document.querySelectorAll('.card').forEach(c => {
  c.style.transitionDelay = c.dataset.delay + 'ms';
  obs.observe(c);
});
const cl = document.getElementById('cardsLabel');
if (cl) obs.observe(cl);
const sig = document.getElementById('signature');   // sondaki gül imza kendini çizsin
if (sig) obs.observe(sig);

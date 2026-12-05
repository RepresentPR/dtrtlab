/* Taller homepage: star stamp + plate press, letter-width breathing on scroll.
   Off under prefers-reduced-motion. External file (CSP script-src 'self'). */
(function () {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var star = document.querySelector('.t-h1 .period');
  var plate = document.getElementById('plate');
  function replay(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  function stamp() {
    if (reduce) return;
    if (star) replay(star, 'is-stamp');
    if (plate) replay(plate, 'is-press');
  }
  if (star) {
    star.addEventListener('click', stamp);
    star.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); stamp(); }
    });
  }
  if (plate) plate.addEventListener('click', stamp);
  if (reduce) return;
  var i = document.querySelector('.t-h1 .i');
  var a = document.querySelector('.t-h1 .a');
  var n = document.querySelector('.t-h1 .n');
  var fig = plate && plate.querySelector('figure');
  if (!i || !a || !n) return;
  var ticking = false;
  function set() {
    var y = Math.min(1, Math.max(0, window.scrollY / 420));
    i.style.fontVariationSettings = '"wdth" ' + (50 + y * 4) + ', "wght" 800';
    a.style.fontVariationSettings = '"wdth" ' + (150 - y * 6) + ', "wght" 800';
    n.style.fontVariationSettings = '"wdth" ' + (90 + y * 6) + ', "wght" 800';
    if (fig) fig.style.transform = 'rotate(-1.6deg) translateY(' + (y * 6) + 'px)';
    ticking = false;
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; requestAnimationFrame(set); }
  }, { passive: true });
})();

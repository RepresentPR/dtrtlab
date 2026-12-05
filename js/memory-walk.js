/* Memory Walk: reveal each stop as it scrolls into view and keep the "now walking" chip in step.
   External file (CSP script-src 'self'). Without JS the page is fully readable. */
(function () {
  'use strict';
  var root = document.documentElement;
  root.classList.add('js');
  var stops = Array.prototype.slice.call(document.querySelectorAll('.mw-stop'));
  if (!stops.length) return;
  var label = document.getElementById('mw-now-l');
  var count = document.getElementById('mw-now-n');
  var bar = document.getElementById('mw-bar');
  var total = stops.length;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function reveal(el) { el.classList.add('in'); }
  if (!('IntersectionObserver' in window) || reduce) { stops.forEach(reveal); }
  else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { reveal(e.target); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.08 });
    stops.forEach(function (s) { io.observe(s); });
  }
  var ticking = false;
  function update() {
    ticking = false;
    var mid = window.innerHeight * 0.45, cur = 0;
    for (var i = 0; i < stops.length; i++) {
      if (stops[i].getBoundingClientRect().top <= mid) cur = i;
    }
    if (label) label.textContent = stops[cur].getAttribute('data-label');
    if (count) count.textContent = pad(cur + 1) + ' / ' + pad(total).replace(/^0/, '');
    if (bar) {
      var first = stops[0].getBoundingClientRect().top + window.scrollY;
      var last = stops[total - 1].getBoundingClientRect().bottom + window.scrollY - window.innerHeight * 0.5;
      var p = (window.scrollY - first + mid) / Math.max(1, last - first);
      bar.style.transform = 'scaleX(' + Math.min(1, Math.max(0, p)).toFixed(3) + ')';
    }
  }
  function onScroll() { if (!ticking) { ticking = true; window.requestAnimationFrame(update); } }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  update();
})();

/* Reading view: progress bar + text size (A-/A+), remembered on this device only. External file (CSP). */
(function () {
  'use strict';
  var root = document.documentElement;
  var KEY = 'dtrt-reader-fs';
  var size = 2;
  try { var s = parseInt(localStorage.getItem(KEY), 10); if (s >= 1 && s <= 4) size = s; } catch (e) {}
  function apply() {
    root.classList.remove('fs-1', 'fs-2', 'fs-3', 'fs-4');
    root.classList.add('fs-' + size);
    try { localStorage.setItem(KEY, String(size)); } catch (e) {}
  }
  apply();
  var tools = document.getElementById('rd-tools');
  if (tools) tools.hidden = false;
  var sm = document.getElementById('rd-smaller'), lg = document.getElementById('rd-larger');
  if (sm) sm.addEventListener('click', function () { if (size > 1) { size--; apply(); } });
  if (lg) lg.addEventListener('click', function () { if (size < 4) { size++; apply(); } });
  var bar = document.getElementById('rd-bar');
  var text = document.querySelector('.rd-text');
  if (!bar || !text) return;
  var ticking = false;
  function update() {
    ticking = false;
    var r = text.getBoundingClientRect();
    var total = r.height - window.innerHeight * 0.6;
    var p = (-r.top + window.innerHeight * 0.2) / Math.max(1, total);
    bar.style.transform = 'scaleX(' + Math.min(1, Math.max(0, p)).toFixed(3) + ')';
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; window.requestAnimationFrame(update); } }, { passive: true });
  window.addEventListener('resize', update);
  update();
})();

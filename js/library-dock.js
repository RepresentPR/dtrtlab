/* Library homepage: keep the Instagram/Shop dock from covering links, 988,
   New/Nuevo pills, or other badges.
   Hides (slides away) the dock while #community is in view, while a form field
   is focused, or while any link, button, pill or badge would sit under the dock band.
   The rest band is computed from layout (offset size + CSS bottom/right), never
   from a mid-transition getBoundingClientRect. External file (CSP script-src 'self'). */
(function () {
  var body = document.body;
  if (!body || !body.classList.contains('lib')) return;
  var dock = document.querySelector('nav.dock');
  if (!dock) return;

  var community = document.getElementById('community');
  var form = document.getElementById('community-form');
  var formInView = false;
  var fieldFocus = false;
  var scheduled = false;

  function intersects(a, b) {
    return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
  }

  function restingBand() {
    // Layout box at rest: offsetWidth/Height ignore transforms. bottom/right
    // come from the stylesheet (fixed positioning), not the sliding rect.
    var vh = window.innerHeight || 0;
    var vw = window.innerWidth || 0;
    var h = dock.offsetHeight;
    var w = dock.offsetWidth;
    if (h < 2 || w < 2) return { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 };
    var cs = window.getComputedStyle(dock);
    var bottom = parseFloat(cs.bottom);
    if (!isFinite(bottom)) bottom = 0;
    var right = parseFloat(cs.right);
    if (!isFinite(right)) right = 0;
    if (window.matchMedia('(min-width: 900px)').matches) {
      return { left: vw - right - w, right: vw - right, top: vh - bottom - h, bottom: vh - bottom, width: w, height: h };
    }
    return { left: 0, right: vw, top: vh - bottom - h, bottom: vh - bottom, width: vw, height: h };
  }

  function wouldCover() {
    if (formInView || fieldFocus) return true;
    var band = restingBand();
    if (band.width < 2 || band.height < 2) return false;
    var nodes = document.querySelectorAll('a[href], button, [role="button"], .dtrt-crisis-field, .dtrt-crisis-line, #dtrt-crisis-root, .new, .rm-st, .j-entry time');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (dock.contains(el)) continue;
      var r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      if (r.bottom < 0 || r.top > (window.innerHeight || 0) || r.right < 0 || r.left > (window.innerWidth || 0)) continue;
      if (intersects(r, band)) return true;
    }
    return false;
  }

  function apply() {
    scheduled = false;
    var hide = wouldCover();
    body.classList.toggle('dock-away', hide);
    // Same-tick pointer-events so a hit test in this frame already misses the dock.
    dock.style.pointerEvents = hide ? 'none' : '';
    if (hide) {
      dock.setAttribute('aria-hidden', 'true');
      try { dock.inert = true; } catch (e) {}
    } else {
      dock.removeAttribute('aria-hidden');
      try { dock.inert = false; } catch (e) {}
    }
  }

  function request() {
    // Hide in this tick (pointer-events:none before the next hit test). Showing can wait a frame.
    if (wouldCover()) {
      apply();
      return;
    }
    if (scheduled) return;
    scheduled = true;
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(apply);
    else setTimeout(apply, 16);
  }

  if (community && typeof IntersectionObserver === 'function') {
    var io = new IntersectionObserver(function (entries) {
      formInView = entries.some(function (e) { return e.isIntersecting; });
      request();
    }, { root: null, threshold: 0, rootMargin: '0px' });
    io.observe(community);
  }

  if (form) {
    form.addEventListener('focusin', function () {
      fieldFocus = true;
      request();
    });
    form.addEventListener('focusout', function () {
      setTimeout(function () {
        fieldFocus = form.contains(document.activeElement);
        request();
      }, 0);
    });
  }

  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', request, { passive: true });
  dock.addEventListener('transitionend', request);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', request);
    window.visualViewport.addEventListener('scroll', request);
  }
  if (typeof MutationObserver === 'function') {
    new MutationObserver(request).observe(body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', request);
  else request();
})();

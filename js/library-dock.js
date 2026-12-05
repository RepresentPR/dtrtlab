/* Library homepage: keep the Instagram/Shop dock from covering links or 988.
   Hides (slides away) the dock while #community is in view, while a form field
   is focused, or while any other link/button would sit under the dock band.
   External file (CSP script-src 'self'). */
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
    // Measure the dock where it sits when visible. The hide transform would
    // otherwise move the box off-screen and we'd show the dock again.
    var hidden = body.classList.contains('dock-away');
    if (hidden) body.classList.remove('dock-away');
    var band = dock.getBoundingClientRect();
    if (hidden) body.classList.add('dock-away');
    return band;
  }

  function wouldCover() {
    if (formInView || fieldFocus) return true;
    var band = restingBand();
    if (band.width < 2 || band.height < 2) return false;
    var nodes = document.querySelectorAll('a[href], button, [role="button"], .dtrt-crisis-field, .dtrt-crisis-line, #dtrt-crisis-root');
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
    if (hide) {
      dock.setAttribute('aria-hidden', 'true');
      try { dock.inert = true; } catch (e) {}
    } else {
      dock.removeAttribute('aria-hidden');
      try { dock.inert = false; } catch (e) {}
    }
  }

  function request() {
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

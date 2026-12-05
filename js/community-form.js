/* Share form: one send per 10 minutes per browser (spam brake), plus the
   _honey field that FormSubmit drops. No outside service beyond the existing
   contact-form endpoint. External file (CSP script-src 'self'). */
(function () {
  var form = document.getElementById('community-form');
  if (!form) return;
  var KEY = 'dtrt_share_sent';
  var WAIT = 10 * 60 * 1000;
  var msg = document.getElementById('community-msg');
  var btn = form.querySelector('button[type="submit"]');
  function last() { try { return Number(localStorage.getItem(KEY)) || 0; } catch (e) { return 0; } }
  function blocked() { return Date.now() - last() < WAIT; }
  function hold() {
    if (btn) btn.disabled = true;
    if (msg) msg.textContent = form.getAttribute('data-wait') || '';
  }
  if (blocked()) hold();
  form.addEventListener('submit', function (e) {
    var honey = form.querySelector('input[name="_honey"]');
    if ((honey && honey.value) || blocked()) { e.preventDefault(); hold(); return; }
    try { localStorage.setItem(KEY, String(Date.now())); } catch (err) {}
  });
})();

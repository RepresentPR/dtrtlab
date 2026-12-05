/* Library homepage: honest "New" marks. A mark shows only when the journal entry's own
   date is within the last 14 days. No date, no mark. Without JS nothing is shown.
   The top bar text is the newest journal entry (kept in sync by scripts/library-new.test.cjs).
   External file (CSP script-src 'self'). */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (root && root.document) api.run(root.document, new Date());
})(typeof window !== 'undefined' ? window : this, function () {
  var DAYS = 14;
  var DAY_MS = 86400000;

  // iso is "YYYY-MM-DD" (the entry's real date). now is a Date. True only for 0..DAYS days ago.
  function isNew(iso, now) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m || !now || isNaN(now.getTime())) return false;
    var entry = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    var today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    var age = Math.round((today - entry) / DAY_MS);
    return age >= 0 && age <= DAYS;
  }

  function word(doc) {
    var lang = ((doc.documentElement && doc.documentElement.lang) || 'en').toLowerCase();
    return lang.indexOf('es') === 0 ? 'Nuevo' : 'New';
  }

  function run(doc, now) {
    var label = word(doc);
    var bar = doc.querySelector('a.latest[data-latest]');
    if (bar && isNew(bar.getAttribute('data-latest'), now)) {
      var pill = bar.querySelector('.new');
      if (pill) { pill.textContent = label; pill.hidden = false; }
    }
    var times = doc.querySelectorAll('.j-entry time[datetime]');
    for (var i = 0; i < times.length; i++) {
      var t = times[i];
      if (!isNew(t.getAttribute('datetime'), now)) continue;
      if (t.parentNode.querySelector('.new')) continue;
      var s = doc.createElement('span');
      s.className = 'new';
      s.textContent = label;
      t.parentNode.insertBefore(s, t.nextSibling);
    }
  }

  return { isNew: isNew, run: run, DAYS: DAYS };
});

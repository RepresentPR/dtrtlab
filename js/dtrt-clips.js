/* DTRT Clips feed. Static first: every official clip is plain HTML with a native <video>.
   This file adds swipe autoplay (muted), tap for sound, auto-advance, a stamp card,
   a "next up" peek, lazy loading, and (only when the optional API answers) community clips.
   No inline script or style, so it fits the CSP (script-src 'self'). */
(function () {
  'use strict';
  var stage = document.getElementById('cf-stage');
  var feed = document.getElementById('cf');
  if (!stage || !feed) return;
  var T = stage.dataset;
  var rm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var saveData = !!(navigator.connection && navigator.connection.saveData);
  var KEY = 'dtrtClips.seen.v1';
  var seen = {};
  try { (JSON.parse(localStorage.getItem(KEY) || '[]') || []).forEach(function (id) { seen[id] = 1; }); } catch (e) {}
  var soundOn = false, cur = -1, slides = [], timer = 0;
  var stamps = document.getElementById('cf-stamps');
  var countEl = document.getElementById('cf-count');
  var barEl = document.querySelector('#cf-bar i');
  var nextBtn = document.getElementById('cf-next');
  var rail = document.getElementById('cf-rail');
  var tpl = document.getElementById('cf-tpl');
  var STAR = '<svg viewBox="0 0 80 80" aria-hidden="true" focusable="false"><path fill="currentColor" d="M40.00,12.00 45.17,26.88 60.92,27.20 48.37,36.72 52.93,51.80 40.00,42.80 27.07,51.80 31.63,36.72 19.08,27.20 34.83,26.88Z"/></svg>';

  function clipSlides() { return slides.filter(function (s) { return s.dataset.id && !s.classList.contains('cf-community'); }); }
  function vid(s) { return s && s.querySelector('video'); }
  function saveSeen() { try { localStorage.setItem(KEY, JSON.stringify(Object.keys(seen))); } catch (e) {} }

  function lazyify(s) {
    var v = vid(s); if (!v) return;
    var src = v.getAttribute('src');
    if (src) { v.dataset.src = src; v.removeAttribute('src'); }
    v.removeAttribute('controls');
    v.preload = 'none';
    v.muted = true;
    v.addEventListener('timeupdate', function () { if (slides[cur] === s && v.duration) { barEl.style.transform = 'scaleX(' + (v.currentTime / v.duration) + ')'; if (v.currentTime / v.duration > 0.85) markSeen(s); } });
    v.addEventListener('ended', function () { markSeen(s); if (slides[cur] === s) { clearTimeout(timer); timer = setTimeout(function () { if (slides[cur] === s) go(cur + 1); }, 300); } });
    v.addEventListener('playing', function () { s.classList.add('is-live'); s.classList.remove('is-paused', 'is-error'); });
    v.addEventListener('pause', function () { if (slides[cur] === s && !v.ended && !document.hidden) s.classList.add('is-paused'); });
    v.addEventListener('error', function () { if (v.getAttribute('src')) s.classList.add('is-error'); });
    var tap = s.querySelector('.cf-tap');
    if (tap) tap.addEventListener('click', function () { toggle(s); });
    var snd = s.querySelector('.cf-snd');
    if (snd) snd.addEventListener('click', function () { setSound(!soundOn); });
    var rep = s.querySelector('.cf-rep');
    if (rep) rep.addEventListener('click', function () { openReport(s); });
    var retry = s.querySelector('.cf-retry');
    if (retry) retry.addEventListener('click', function () { s.classList.remove('is-error'); v.removeAttribute('src'); prep(v, 'auto'); play(v); });
  }
  function prep(v, mode) {
    if (!v) return;
    if (!v.getAttribute('src') && v.dataset.src) v.setAttribute('src', v.dataset.src);
    v.preload = (mode === 'metadata' && saveData) ? 'none' : mode;
  }
  function release(v) { if (!v || !v.getAttribute('src')) return; v.pause(); v.removeAttribute('src'); v.load(); v.closest('.cf-slide').classList.remove('is-live', 'is-paused'); }
  function play(v) {
    if (!v) return;
    v.muted = !soundOn;
    if (rm) { v.closest('.cf-slide').classList.add('is-paused'); return; }
    var p = v.play();
    if (p && p.catch) p.catch(function () { v.muted = true; v.play().catch(function () { v.closest('.cf-slide').classList.add('is-paused'); }); });
  }
  function toggle(s) {
    var v = vid(s); if (!v) return;
    if (v.paused) { s.classList.remove('is-paused'); v.muted = !soundOn; v.play().catch(function () {}); } else { v.pause(); }
  }
  function setSound(on) {
    soundOn = on;
    slides.forEach(function (s) { var b = s.querySelector('.cf-snd'); if (b) { b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.setAttribute('aria-label', on ? T.soundOff : T.soundOn); } });
    var v = vid(slides[cur]); if (v) { v.muted = !on; if (v.paused && on && !rm) v.play().catch(function () {}); }
  }
  function go(i) {
    i = Math.max(0, Math.min(slides.length - 1, i));
    if (!slides[i]) return;
    feed.scrollTo({ top: slides[i].offsetTop, behavior: rm ? 'auto' : 'smooth' });
  }
  function markSeen(s) {
    var id = s.dataset.id; if (!id || seen[id]) return;
    seen[id] = 1; saveSeen(); hud(true);
  }
  function hud(pop) {
    var cs = clipSlides();
    stamps.querySelectorAll('.cf-st').forEach(function (b, k) {
      var id = cs[k] && cs[k].dataset.id;
      var isSeen = !!seen[id];
      var was = b.classList.contains('is-seen');
      b.classList.toggle('is-seen', isSeen);
      b.classList.toggle('is-cur', slides[cur] === cs[k]);
      if (pop && isSeen && !was) { b.classList.add('pop'); setTimeout(function () { b.classList.remove('pop'); }, 700); }
    });
    var n = cs.filter(function (s) { return seen[s.dataset.id]; }).length;
    countEl.querySelector('b').textContent = n + '/' + cs.length;
    if (rail) rail.querySelectorAll('button').forEach(function (b, k) {
      b.classList.toggle('is-cur', slides[cur] === cs[k]);
      b.classList.toggle('is-seen', !!(cs[k] && seen[cs[k].dataset.id]));
    });
    var nx = slides[cur + 1];
    var isEnd = slides[cur] && slides[cur].classList.contains('cf-end');
    nextBtn.hidden = isEnd || !nx;
    if (nx && !isEnd) {
      var im = nx.querySelector('.cf-poster');
      nextBtn.querySelector('img').src = im ? im.getAttribute('src') : '';
      nextBtn.querySelector('img').hidden = !im;
    }
    var end = feed.querySelector('.cf-end');
    if (end) { var e = end.querySelector('[data-seen]'); if (e) e.textContent = n + '/' + cs.length; }
  }
  function buildStamps() {
    var cs = clipSlides();
    stamps.textContent = '';
    cs.forEach(function (s, k) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'cf-st';
      b.setAttribute('aria-label', (k + 1) + '/' + cs.length); b.innerHTML = STAR;
      b.addEventListener('click', function () { go(slides.indexOf(s)); });
      stamps.appendChild(b);
    });
    if (rail) {
      rail.textContent = '';
      cs.forEach(function (s) {
        var li = document.createElement('li'), b = document.createElement('button'), im = document.createElement('img');
        b.type = 'button'; b.setAttribute('aria-label', s.dataset.title || '');
        var p = s.querySelector('.cf-poster'); im.src = p ? p.getAttribute('src') : ''; im.alt = ''; im.loading = 'lazy'; im.width = 90; im.height = 160;
        b.appendChild(im); b.addEventListener('click', function () { go(slides.indexOf(s)); });
        li.appendChild(b); rail.appendChild(li);
      });
    }
  }
  function activate(i) {
    if (i === cur || !slides[i]) return;
    var prev = cur; cur = i; clearTimeout(timer);
    slides.forEach(function (s, j) {
      var v = vid(s); if (!v) return;
      if (j === i) { prep(v, 'auto'); try { v.currentTime = 0; } catch (e) {} play(v); }
      else { v.pause(); if (Math.abs(j - i) > 1) release(v); else if (j === i + 1) prep(v, 'metadata'); }
    });
    barEl.style.transform = 'scaleX(0)';
    hud();
    if (prev !== -1) stage.classList.add('moved');
  }
  var io = ('IntersectionObserver' in window) ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting && e.intersectionRatio >= 0.6) { var i = slides.indexOf(e.target); whenLoaded(function () { activate(i); }); } });
  }, { root: feed, threshold: [0.6] }) : null;

  function whenLoaded(fn) { if (document.readyState === 'complete') setTimeout(fn, 0); else window.addEventListener('load', function () { setTimeout(fn, 150); }, { once: true }); }
  function register() {
    slides = [].slice.call(feed.querySelectorAll('.cf-slide'));
    slides.forEach(function (s) { if (!s.dataset.ready) { s.dataset.ready = '1'; lazyify(s); if (io) io.observe(s); } });
    buildStamps(); hud();
  }
  register();
  if (!io) whenLoaded(function () { activate(0); });
  feed.addEventListener('scroll', function () { if (feed.scrollTop > 24) stage.classList.add('moved'); }, { passive: true });
  nextBtn.addEventListener('click', function () { go(cur + 1); });
  var again = feed.querySelector('.cf-again'); if (again) again.addEventListener('click', function () { go(0); });
  document.addEventListener('visibilitychange', function () { var v = vid(slides[cur]); if (!v) return; if (document.hidden) v.pause(); else if (!rm) play(v); });
  document.addEventListener('keydown', function (e) {
    if (e.target && /input|textarea|select/i.test(e.target.tagName) || document.querySelector('dialog[open]')) return;
    var k = e.key;
    if (k === 'ArrowDown' || k === 'PageDown' || k === 'j') { e.preventDefault(); go(cur + 1); }
    else if (k === 'ArrowUp' || k === 'PageUp' || k === 'k') { e.preventDefault(); go(cur - 1); }
    else if (k === ' ' && !/button|a/i.test(e.target.tagName)) { e.preventDefault(); toggle(slides[cur]); }
    else if (k === 'm') setSound(!soundOn);
  });

  /* report */
  var dlg = document.getElementById('cf-dlg'), repId = '', msg = dlg && dlg.querySelector('.msg');
  function openReport(s) {
    if (!dlg || !dlg.showModal || T.api !== 'on') { location.href = T.contact; return; }
    repId = s.dataset.id; msg.textContent = ''; dlg.showModal(); var v = vid(slides[cur]); if (v) v.pause();
  }
  if (dlg) {
    dlg.querySelector('.x').addEventListener('click', function () { dlg.close(); var v = vid(slides[cur]); if (v && !rm) play(v); });
    dlg.querySelectorAll('[data-r]').forEach(function (b) {
      b.addEventListener('click', function () {
        msg.textContent = '…';
        fetch('/api/clips/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: repId, reason: b.dataset.r }) })
          .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
          .then(function (x) { msg.textContent = x.ok ? T.thanks : T.reportOff; if (x.ok) setTimeout(function () { dlg.close(); }, 900); })
          .catch(function () { msg.textContent = T.reportOff; });
      });
    });
  }

  /* community clips: only if the optional API answers; otherwise the static feed is the whole feed */
  if (T.api === 'on' && window.fetch) {
    fetch('/api/clips/approved', { headers: { accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (j) {
        var list = (j && j.clips) || []; if (!list.length || !tpl) return;
        var base = (j.mediaBase || '/api/clips/media').replace(/\/$/, '');
        var end = feed.querySelector('.cf-end');
        list.slice(0, 40).forEach(function (c) {
          var s = tpl.content.firstElementChild.cloneNode(true);
          s.dataset.id = 'u-' + c.id; s.classList.add('cf-community'); s.dataset.title = c.title;
          s.querySelector('.cf-poster').src = base + '/' + c.id + '.jpg';
          s.querySelector('video').setAttribute('src', base + '/' + c.id);
          s.querySelector('.cf-name').textContent = c.title;
          s.querySelector('.cf-by span').textContent = c.credit || c.by;
          s.querySelector('.cf-new span').textContent = T.community;
          feed.insertBefore(s, end);
        });
        register();
      }).catch(function () {});
  }
})();

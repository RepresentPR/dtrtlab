(function () {
  var dest = document.body && document.body.getAttribute("data-redirect");
  if (!dest) {
    var canonical = document.querySelector('link[rel="canonical"]');
    dest = canonical ? canonical.getAttribute("href") : "/story.html";
  }
  var u = new URL(dest, location.href);
  var src = new URLSearchParams(location.search);
  var dst = new URLSearchParams(u.search);
  src.forEach(function (v, k) { if (!dst.has(k)) dst.set(k, v); });
  var search = dst.toString();
  u.search = search ? "?" + search : "";
  u.hash = location.hash || u.hash;
  var links = document.querySelectorAll("a[data-keep-search]");
  for (var i = 0; i < links.length; i++) {
    var lu = new URL(links[i].getAttribute("href"), location.href);
    var ld = new URLSearchParams(lu.search);
    src.forEach(function (v, k) { if (!ld.has(k)) ld.set(k, v); });
    var ls = ld.toString();
    links[i].setAttribute("href", lu.pathname + (ls ? "?" + ls : "") + (location.hash || lu.hash));
  }
  location.replace(u.pathname + u.search + u.hash);
})();

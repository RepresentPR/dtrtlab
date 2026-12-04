(function () {
  var ASSET_V = "20261204bake1";
  var here = (location.pathname || "").toLowerCase();
  var parts = here.replace(/\\/g, "/").split("/").filter(Boolean);
  if (parts.length && /\.[a-z0-9]+$/i.test(parts[parts.length - 1])) parts.pop();
  var root = parts.length ? "../".repeat(parts.length) : "";
  var file = (location.pathname.split("/").pop() || "index.html").toLowerCase();
  var aboutOn = file === "about.html";
  var companyOn = file === "company.html";
  var contactOn = file === "contact.html";
  var afterlightOn =
    file === "afterlight.html" ||
    file === "game.html" ||
    file === "story.html" ||
    file === "worlds.html" ||
    file === "training.html" ||
    file === "media.html" ||
    file === "news.html" ||
    file === "radio.html" ||
    here.indexOf("/stories/") !== -1;

  function link(href, label, on) {
    var cur = on ? ' aria-current="page"' : "";
    return '<a href="' + addLang(root + href, lang === "es" ? "es" : "") + '"' + cur + ">" + label + "</a>";
  }

  function isEsDirPath(p) {
    p = String(p || "").toLowerCase();
    return p === "/es" || p === "/es/" || p.indexOf("/es/") === 0;
  }
  function enPath(p) {
    p = String(p || "/").split("?")[0].split("#")[0];
    if (p === "/es" || p === "/es/") return "/";
    if (p.toLowerCase().indexOf("/es/") === 0) {
      p = p.slice(3);
      if (p.charAt(0) !== "/") p = "/" + p;
    }
    return p || "/";
  }
  function esPath(p) {
    p = enPath(p);
    if (p === "/" || p === "/index.html") return "/es/";
    return "/es" + (p.charAt(0) === "/" ? p : "/" + p);
  }
  function resolvePath(href) {
    var raw = String(href || "");
    var hash = "";
    var hashAt = raw.indexOf("#");
    if (hashAt !== -1) {
      hash = raw.slice(hashAt);
      raw = raw.slice(0, hashAt);
    }
    var qAt = raw.indexOf("?");
    if (qAt !== -1) raw = raw.slice(0, qAt);
    if (/^https?:\/\//i.test(raw)) {
      try { raw = new URL(raw).pathname; } catch (e) {}
    } else if (raw && raw.charAt(0) !== "/") {
      try { raw = new URL(raw, "https://dtrtlab.com" + (location.pathname || "/")).pathname; } catch (e) {}
    }
    return { path: raw || "/", hash: hash };
  }
  var lang = isEsDirPath(here) || /(?:\?|&)lang=es(?:&|$)/.test(location.search) || document.documentElement.lang === "es" || /\.es\.html$/.test(here) ? "es" : "en";
  document.documentElement.lang = lang;
  if (lang === "es" && document.body && document.body.getAttribute("lang") === "en") {
    document.body.removeAttribute("lang");
  }
  var ui = lang === "es"
    ? { primary: "Principal", free: "Abrir la tienda", company: "Empresa", contact: "Contacto", shop: "Tienda", hobby: "Lab / Pasatiempo", press: "Prensa", brand: "Marca", privacy: "Privacidad", terms: "Términos", cookies: "Cookies", refunds: "Reembolsos", home: "Inicio", menu: "Menú", close: "Cerrar", credit: "Ian | DTRT Lab · trabaja en remoto" }
    : { primary: "Primary", free: "Open the shop", company: "Company", contact: "Contact", shop: "Shop", hobby: "Lab / Hobby", press: "Press", brand: "Brand", privacy: "Privacy", terms: "Terms", cookies: "Cookies", refunds: "Refunds", home: "Home", menu: "Menu", close: "Close", credit: "Ian | DTRT Lab · works remotely" };
  function addLang(href, code) {
    if (!href) return href;
    if (href.charAt(0) === "#") return href;
    if (/^[a-z][a-z0-9+.-]*:/i.test(href) && !/^(https?:)?\/\/([^/]*\.)?dtrtlab\.com([/:?]|$)/i.test(href)) return href;
    var parts = resolvePath(href);
    if (isAssetHref(parts.path) || isAssetHref(href)) return parts.path + parts.hash;
    if (code === "es") return esPath(parts.path) + parts.hash;
    var path = enPath(parts.path);
    if (path === "/index.html") path = "/";
    return path + parts.hash;
  }
  function langHref(code) {
    var p = enPath(location.pathname || "/");
    if (code === "es") return esPath(p) + (location.hash || "");
    if (p === "/index.html") p = "/";
    return p + (location.hash || "");
  }

  var html =
    '<div class="wrap nav-row">' +
    '<a class="brand" href="' + addLang(root + 'index.html', lang === "es" ? "es" : "") + '"><img class="brand-mark" src="' +
    root +
    'img/brand/mark.svg" alt="DTRT Lab" width="36" height="36"><span>Ian | DTRT Lab</span></a>' +
    '<nav class="links" id="site-links" aria-label="' + ui.primary + '">' +
    link("mercado/", lang === "es" ? "Mercado" : "Shop", here.indexOf("/mercado") !== -1) +
    link("mercado/#motion", "MOTION", false) +
    link("mercado/#candles", "Candles", false) +
    link("mercado/#jafra", "Jafra", false) +
    link("ask/", lang === "es" ? "Preguntar (IA)" : "Ask (AI)", here.indexOf("/ask") !== -1) +
    link("links/", lang === "es" ? "Enlaces" : "Links", here.indexOf("/links") !== -1) +
    link("contact.html", ui.contact, contactOn) +
    '<a href="' + langHref("en") + '" lang="en" hreflang="en"' + (lang === "en" ? ' aria-current="page"' : "") + '>EN</a>' +
    '<a href="' + langHref("es") + '" lang="es" hreflang="es"' + (lang === "es" ? ' aria-current="page"' : "") + '>ES</a>' +
    '<div class="nav-socials nav-socials-menu" data-social-slot="menu"></div>' +
    "</nav>" +
    '<div class="nav-end">' +
    '<div class="nav-socials nav-socials-desktop" data-social-slot="nav"></div>' +
    '<a class="nav-cta" id="nav-start" href="' + addLang(root + 'mercado/', lang === "es" ? "es" : "") + '">' + (lang === "es" ? "Mercado" : "Shop") + '</a>' +
    '<button class="menu-btn" type="button" aria-expanded="false" aria-controls="site-links">' + ui.menu + '</button>' +
    "</div>" +
    "</div>";

  var officialHost = document.getElementById("site-nav");
  // Showcase and other pages without #site-nav historically received
  // adapt/identity/donate. Dropping them was a side effect of protecting
  // native-chrome blog/thanks (header.header / header.top). Restore for
  // everyone except those native-chrome pages.
  var nativeChrome = !officialHost && !!(document.querySelector("header.header, header.top"));
  if (!nativeChrome) {
    if (!document.querySelector('link[href*="css/adapt.css"]')) {
      var adapt = document.createElement("link");
      adapt.rel = "stylesheet";
      adapt.href = root + "css/adapt.css?v=20261204bake1";
      document.head.appendChild(adapt);
    }
    var identity = document.createElement("link"); identity.rel="stylesheet"; identity.href=root+"css/identity.css?v=20261015-theme-a"; document.head.appendChild(identity);
    if (!window.__donateInit) { var ds = document.createElement("script"); ds.src = root + "js/donate.js?v=20261009"; ds.defer = true; document.head.appendChild(ds); }
    if (!document.querySelector('script[src*="js/biz-lang.js"]')) {
      var bizLang = document.createElement("script");
      bizLang.src = root + "js/biz-lang.js?v=20261127r8d";
      bizLang.defer = true;
      document.head.appendChild(bizLang);
    }
  }
  if (officialHost) {
    officialHost.innerHTML = html;
  }

  var foot = document.getElementById("site-foot");
  if (foot && officialHost) {
    foot.innerHTML =
      '<div class="wrap">' +
      "<span>" + ui.credit + "</span>" +
      '<a href="' + addLang(root + 'mercado/', lang === 'es' ? 'es' : '') + '">Mercado</a>' +
      '<a href="' + addLang(root + 'contact.html', lang === "es" ? "es" : "") + '">' + ui.contact + '</a>' +
      '<a href="' + addLang(root + 'brand.html', lang === "es" ? "es" : "") + '">' + ui.brand + '</a>' +
      '<a href="' + addLang(root + 'links/', lang === "es" ? "es" : "") + '">X · Instagram</a>' +
      '<a href="' + addLang(root + 'legal/privacy.html', lang === "es" ? "es" : "") + '">' + ui.privacy + '</a>' +
      '<a href="' + addLang(root + 'legal/terms.html', lang === "es" ? "es" : "") + '">' + ui.terms + '</a>' +
      '<a href="' + addLang(root + 'legal/cookies.html', lang === "es" ? "es" : "") + '">' + ui.cookies + '</a>' +
      '<a href="' + addLang(root + 'legal/refunds.html', lang === "es" ? "es" : "") + '">' + ui.refunds + '</a>' +
      "</div>" +
      '<div class="wrap socials" data-social-slot="footer"></div>';
  }

  // Pages that keep their own header/footer: swap only chrome text under ES.
  // data-es values may include allowlisted markup (<a href>, <b>, <strong>, <em>).
  // Never use textContent for those (it would show raw tags) and never assign innerHTML.
  function applyDataEs(el, raw) {
    raw = String(raw || "");
    if (!/[<>]/.test(raw)) {
      el.textContent = raw;
      return;
    }
    el.textContent = "";
    var re = /<a\s+href\s*=\s*(['"])([^'"]*)\1\s*>([\s\S]*?)<\/a>|<b>([\s\S]*?)<\/b>|<strong>([\s\S]*?)<\/strong>|<em>([\s\S]*?)<\/em>/gi;
    var last = 0, m;
    while ((m = re.exec(raw))) {
      if (m.index > last) el.appendChild(document.createTextNode(raw.slice(last, m.index)));
      if (m[2] != null) {
        var href = m[2];
        var text = m[3];
        if (/^(?:javascript|data|vbscript):/i.test(String(href).trim())) {
          el.appendChild(document.createTextNode(text));
        } else {
          var a = document.createElement("a");
          a.setAttribute("href", addLang(href, lang === "es" ? "es" : ""));
          a.textContent = text;
          el.appendChild(a);
        }
      } else if (m[4] != null) {
        var b = document.createElement("b");
        b.textContent = m[4];
        el.appendChild(b);
      } else if (m[5] != null) {
        var s = document.createElement("strong");
        s.textContent = m[5];
        el.appendChild(s);
      } else if (m[6] != null) {
        var em = document.createElement("em");
        em.textContent = m[6];
        el.appendChild(em);
      }
      last = m.index + m[0].length;
    }
    if (last < raw.length) el.appendChild(document.createTextNode(raw.slice(last).replace(/<[^>]*>/g, "")));
  }
  if (!officialHost && lang === "es") {
    var esNodes = document.querySelectorAll("[data-es]");
    for (var ei = 0; ei < esNodes.length; ei++) applyDataEs(esNodes[ei], esNodes[ei].getAttribute("data-es"));
    var esArias = document.querySelectorAll("[data-es-aria]");
    for (var ea = 0; ea < esArias.length; ea++) esArias[ea].setAttribute("aria-label", esArias[ea].getAttribute("data-es-aria"));
    var chromeLinks = document.querySelectorAll("header a[href], footer a[href]");
    for (var cl = 0; cl < chromeLinks.length; cl++) {
      var href = chromeLinks[cl].getAttribute("href") || "";
      if (!href || href.charAt(0) === "#" || /^[a-z][a-z0-9+.-]*:/i.test(href)) continue;
      chromeLinks[cl].setAttribute("href", addLang(href, "es"));
    }
  }
  function isEnglishOnlyHobbyPath(p) {
    p = String(p || "").toLowerCase();
    if (p === "/lab.html" || p === "/" || p === "/index.html") return false;
    if (/^\/(mercado|links|contact|legal|ask)(\/|$)/.test(p)) return false;
    return /(\/(cs2|afterlight|game|story|worlds|training|catalog|radio|media|news|tab|stats|proof)(\.|$|\/)|\/clips\/|\/watch\/|\/live\/|\/stories\/|\/versions\/|\/blog\/|\/hq\/|\/bug(\.|\/|$))/.test(p);
  }
  var mainEl = document.querySelector("main") || document.getElementById("main");
  if (lang === "es" && isEnglishOnlyHobbyPath(here)) {
    if (!mainEl && document.body) {
      // Keep English content marked on #main, never put lang=en back on body
      // (story, island, people, catalog historically had no <main>).
      mainEl = document.createElement("main");
      mainEl.id = "main";
      var headerEl = document.querySelector("header");
      var footerEl = document.querySelector("footer");
      var kids = Array.prototype.slice.call(document.body.childNodes);
      for (var ki = 0; ki < kids.length; ki++) {
        var node = kids[ki];
        if (node === headerEl || node === footerEl) continue;
        if (node.nodeType === 1) {
          var tagName = node.tagName;
          var nid = node.id || "";
          if (tagName === "SCRIPT" || tagName === "LINK" || tagName === "STYLE") continue;
          if (nid === "dtrt-crisis-root") continue;
          if (node.classList && node.classList.contains("skip")) continue;
        } else if (node.nodeType === 3 && !String(node.textContent).trim()) {
          continue;
        }
        mainEl.appendChild(node);
      }
      if (footerEl) document.body.insertBefore(mainEl, footerEl);
      else document.body.appendChild(mainEl);
    }
    if (mainEl && mainEl !== document.body) mainEl.setAttribute("lang", "en");
    if (document.body && document.body.getAttribute("lang") === "en") document.body.removeAttribute("lang");
    ["HEADER", "FOOTER"].forEach(function (tag) {
      var nodes = document.getElementsByTagName(tag);
      for (var i = 0; i < nodes.length; i++) {
        if (!nodes[i].getAttribute("lang")) nodes[i].setAttribute("lang", "es");
      }
    });
    if (!document.querySelector(".en-only-notice")) {
      var notice = document.createElement("p");
      notice.className = "en-only-notice";
      notice.setAttribute("role", "status");
      notice.lang = "es";
      notice.textContent = "Esta página está disponible solo en inglés por ahora.";
      var reader = document.querySelector(".al-reader");
      if (reader) reader.setAttribute("lang", "en");
      // Prefer a <main> that contains the reader chrome, not an inner main after the controls.
      var wrapMain = document.querySelector("main");
      var host = null;
      if (wrapMain && reader && wrapMain.contains(reader) && !reader.contains(wrapMain)) host = wrapMain;
      else if (reader) host = reader;
      else if (mainEl) host = mainEl;
      if (host) host.insertBefore(notice, host.firstChild);
    }
    // Keep the ES notice above the short English chapter-hook / hero
    // (experience.js may prepend the hook after this script runs).
    function placeNoticeAboveHook() {
      var n = document.querySelector(".en-only-notice");
      if (!n) return;
      var rootEl = n.parentNode || document.querySelector("main") || document.getElementById("main");
      if (!rootEl || !rootEl.querySelector) return;
      var hook = rootEl.querySelector(":scope > .chapter-hook");
      if (hook && hook.parentNode) hook.parentNode.insertBefore(n, hook);
    }
    placeNoticeAboveHook();
    setTimeout(placeNoticeAboveHook, 0);
    var readerEl = document.querySelector(".al-reader");
    if (readerEl) readerEl.setAttribute("lang", "en");
    var opening = document.getElementById("opening");
    if (opening) opening.setAttribute("lang", "en");
    var skips = document.querySelectorAll("a.skip, .skip");
    for (var s = 0; s < skips.length; s++) {
      var skip = skips[s];
      if (!skip.getAttribute("data-en")) skip.setAttribute("data-en", skip.textContent);
      var raw = String(skip.textContent || "").toLowerCase();
      skip.textContent = /texto|text/.test(raw) ? "Saltar al texto" : "Saltar al contenido";
      skip.lang = "es";
    }
  }
  var hobbyPath = /(\/(cs2|afterlight|game|story|worlds|training|catalog|radio|media|news|tab|stats|proof)(\.|$)|\/clips\/|\/watch\/|\/live\/|\/stories\/|\/versions\/|\/blog\/|\/hq\/|\/bug(\.|$|\/))/.test(here);
  var esHobbyHtml = 'Esto es Lab / Pasatiempo, no la tienda. <a href="' + addLang(root + 'lab.html', 'es') + '">Lab / Pasatiempo</a> · <a href="' + addLang(root + 'mercado/', 'es') + '">Tienda</a>';
  var enHobbyHtml = 'This is Lab / Hobby, not the shop. <a href="' + root + 'lab.html">Lab / Hobby</a> · <a href="' + root + 'mercado/">Shop</a>';
  var existingBanner = document.querySelector(".hobby-banner");
  if (existingBanner && lang === "es") {
    existingBanner.innerHTML = esHobbyHtml;
  } else if (hobbyPath && mainEl && !existingBanner && (officialHost || lang === "es")) {
    var banner = document.createElement("p");
    banner.className = "hobby-banner wrap";
    banner.innerHTML = lang === "es" ? esHobbyHtml : enHobbyHtml;
    var noticeEl = document.querySelector(".en-only-notice");
    if (noticeEl && noticeEl.parentNode) {
      noticeEl.parentNode.insertBefore(banner, noticeEl.nextSibling);
    } else {
      var afterNotice = mainEl.querySelector(":scope > .en-only-notice");
      if (afterNotice) mainEl.insertBefore(banner, afterNotice.nextSibling);
      else mainEl.insertBefore(banner, mainEl.firstChild);
    }
  }

  var ICONS = {
    youtube:
      '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M23 12.2s0-3.2-.4-4.6c-.2-.9-.9-1.6-1.8-1.8C19.2 5.4 12 5.4 12 5.4s-7.2 0-8.8.4c-.9.2-1.6.9-1.8 1.8C1 9 1 12.2 1 12.2s0 3.2.4 4.6c.2.9.9 1.6 1.8 1.8 1.6.4 8.8.4 8.8.4s7.2 0 8.8-.4c.9-.2 1.6-.9 1.8-1.8.4-1.4.4-4.6.4-4.6zM9.8 15.5v-6.6l6.2 3.3-6.2 3.3z"/></svg>',
    x:
      '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M17.6 3H20.4l-6.6 7.5L21.5 21h-6.2l-4.8-6.3L5.4 21H2.6l7.1-8.1L2.2 3h6.3l4.4 5.8L17.6 3zm-1.1 16.2h1.7L7.6 4.7H5.8l10.7 14.5z"/></svg>',
    tiktok:
      '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M14 3h2.2a5.4 5.4 0 0 0 3.6 3.4v2.3a7.6 7.6 0 0 1-3.6-1v6.6a5.8 5.8 0 1 1-5.8-5.8c.3 0 .6 0 .9.1v2.4a3.4 3.4 0 1 0 2.4 3.3V3z"/></svg>',
    instagram:
      '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M8 3h8a5 5 0 0 1 5 5v8a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5zm8 1.8H8A3.2 3.2 0 0 0 4.8 8v8A3.2 3.2 0 0 0 8 19.2h8a3.2 3.2 0 0 0 3.2-3.2V8A3.2 3.2 0 0 0 16 4.8zM12 8.2A3.8 3.8 0 1 1 8.2 12 3.8 3.8 0 0 1 12 8.2zm0 1.6A2.2 2.2 0 1 0 14.2 12 2.2 2.2 0 0 0 12 9.8zM17.4 6.4a1 1 0 1 1-1 1 1 1 0 0 1 1-1z"/></svg>',
    website:
      '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm6.93 6h-2.6a15.65 15.65 0 0 0-1.23-3.24A8.03 8.03 0 0 1 18.93 8zM12 4.06c1.04 0 2.46 1.86 3.12 3.94H8.88C9.54 5.92 10.96 4.06 12 4.06zM4.26 14a13.2 13.2 0 0 1 0-4h3.02a16.6 16.6 0 0 0 0 4H4.26zM5.07 16h2.6a15.65 15.65 0 0 0 1.23 3.24A8.03 8.03 0 0 1 5.07 16zM12 19.94c-1.04 0-2.46-1.86-3.12-3.94h6.24c-.66 2.08-2.08 3.94-3.12 3.94zM16.07 16h2.86a8.03 8.03 0 0 1-3.83 3.24A15.65 15.65 0 0 0 16.07 16zM16.72 14H7.28a13.5 13.5 0 0 1 0-4h9.44a13.5 13.5 0 0 1 0 4zM16.07 8h2.86A8.03 8.03 0 0 0 15.1 4.76 15.65 15.65 0 0 1 16.07 8zM8.07 8A15.65 15.65 0 0 1 9.3 4.76 8.03 8.03 0 0 0 5.07 8h3z"/></svg>'
  };

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }


  function isAssetHref(href) {
    var path = String(href || "").split("#")[0].split("?")[0];
    if (path.toLowerCase().indexOf("/es/") === 0) path = path.slice(3);
    if (/^\/(css|js|img|fonts|content|media|assets)\//i.test(path)) return true;
    return /\.(css|js|mjs|png|svg|ico|webmanifest|woff2|jpe?g|gif|webp|avif|mp4|epub|pdf|json|txt|xml|csv|woff|ttf|map)$/i.test(path);
  }
  function decorateEsLinks(rootEl) {
    if (lang !== "es") return;
    var nodes = (rootEl || document).querySelectorAll("a[href]");
    for (var i = 0; i < nodes.length; i++) {
      var a = nodes[i];
      if ((a.getAttribute("hreflang") || "").toLowerCase() === "en") continue;
      var href = a.getAttribute("href");
      if (!href || href.charAt(0) === "#" || href.charAt(0) === "?") continue;
      if (isAssetHref(href)) continue;
      if (/^(mailto|tel|sms|javascript):/i.test(href)) continue;
      if (/^[a-z][a-z0-9+.-]*:/i.test(href) && !/^(https?:)?\/\/([^/]*\.)?dtrtlab\.com([/:?]|$)/i.test(href)) continue;
      a.setAttribute("href", addLang(href, "es"));
    }
  }

  function networks() {
    var data = window.DTRT_SOCIALS;
    var list = data && data.networks ? data.networks : [];
    return list.filter(function (item) {
      return item && item.enabled && item.url;
    });
  }

  function network(id) {
    var list = networks();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return null;
  }

  function icon(id) {
    return ICONS[id] || "";
  }

  function external(url, inner, extra) {
    var href = escapeHtml(url);
    var isSite = String(url || "").charAt(0) === "/" && String(url || "").charAt(1) !== "/";
    if (isSite) {
      href = escapeHtml(addLang(url, lang === "es" ? "es" : ""));
      return "<a href=\"" + href + "\"" + (extra || "") + ">" + inner + "</a>";
    }
    return (
      '<a href="' +
      href +
      '" rel="me noopener noreferrer" target="_blank"' +
      (extra || "") +
      ">" +
      inner +
      "</a>"
    );
  }

  var SHOW = ["instagram", "website", "x", "tiktok", "youtube"];

  function websiteCopy(item, forAria) {
    var es = (document.documentElement.lang || "").toLowerCase() === "es";
    if (item && item.id === "website") {
      return es ? "Sitio web" : (item.handle || "dtrtlab.com");
    }
    if (forAria) {
      var label = item.label || "";
      var handle = item.handle ? escapeHtml(item.handle) : "";
      return label + (handle ? ", " + handle : "");
    }
    return item.label || "";
  }

  function shown() {
    var byId = {};
    networks().forEach(function (item) { byId[item.id] = item; });
    return SHOW.map(function (id) { return byId[id]; }).filter(Boolean);
  }

  function renderSlot(el) {
    var kind = el.getAttribute("data-social-slot") || "footer";
    var items = shown();
    var htmlOut = items
      .map(function (item) {
        var label = escapeHtml(item.label);
        var handle = item.handle ? escapeHtml(item.handle) : "";
        var svg = icon(item.id);
        if (kind === "nav" || kind === "menu") {
          var name = item.id === "website" ? websiteCopy(item, true) : (label + (handle ? ", " + handle : ""));
          if (item.unverified) name += ", handle not confirmed";
          var main = item.id === "instagram" || item.id === "website" ? ' class="social-main"' : "";
          return external(item.url, svg, main + ' aria-label="' + name + '"');
        }
        if (kind === "hero") {
          return external(item.url, svg + "<span>" + (item.id === "website" ? websiteCopy(item) : label) + "</span>", ' class="hero-social"');
        }
        if (kind === "find") {
          var note = item.unverified
            ? '<span class="find-note">' + escapeHtml(item.note || "Handle not confirmed.") + "</span>"
            : "";
          return external(
            item.url,
            svg +
              '<span class="find-label">' +
              (item.id === "website" ? websiteCopy(item) : label) +
              "</span>" +
              (handle ? '<span class="find-handle">' + handle + "</span>" : "") +
              note,
            ' class="find-card"'
          );
        }
        var flag = item.unverified ? " (unconfirmed)" : "";
        var mainClass = item.id === "instagram" || item.id === "website" ? ' class="social-main"' : "";
        return external(item.url, (item.id === "website" ? websiteCopy(item) : label) + flag, mainClass);
      })
      .join("");
    el.innerHTML = htmlOut;
    if (kind === "nav" || kind === "menu" || kind === "footer") {
      el.setAttribute("aria-label", "Social");
    }
    if (kind === "nav") el.setAttribute("role", "navigation");
  }

  function applySocials() {
    document.querySelectorAll("nav.site-socials").forEach(function (el) {
      if (!el.getAttribute("data-social-slot")) el.setAttribute("data-social-slot", "footer");
    });
    document.querySelectorAll("[data-social-slot]").forEach(renderSlot);
    decorateEsLinks(document);
    document.querySelectorAll("[data-social-href]").forEach(function (el) {
      var item = network(el.getAttribute("data-social-href"));
      if (item && item.url) el.href = item.url;
    });
    document.querySelectorAll("[data-schedule-link]").forEach(function (el) {
      el.removeAttribute("href");
    });
  }

  function whenSocialsReady(done) {
    if (window.DTRT_SOCIALS) {
      done();
      return;
    }
    var script = document.createElement("script");
    script.src = root + "content/socials.js?v=" + ASSET_V;
    script.onload = done;
    script.onerror = done;
    document.head.appendChild(script);
  }

  whenSocialsReady(applySocials);

  var host = officialHost;
  var btn = host && host.querySelector(".menu-btn");
  function setOpen(open, restoreFocus) {
    if (!host || !btn) return;
    host.classList.toggle("open", open);
    document.body.classList.toggle("nav-open", open);
    document.documentElement.style.setProperty("--dtrt-nav-h", host.getBoundingClientRect().height + "px");
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    btn.textContent = open ? ui.close : ui.menu;
    if (open) {
      var first = host.querySelector("nav.links a");
      if (first) first.focus({ preventScroll: true });
    } else if (restoreFocus !== false) {
      btn.focus({ preventScroll: true });
    }
  }
  if (btn && host) {
    btn.addEventListener("click", function () {
      setOpen(!host.classList.contains("open"));
    });
    host.addEventListener("click", function (event) {
      var anchor = event.target.closest ? event.target.closest("a") : null;
      if (!anchor || !host.contains(anchor)) return;
      if (window.innerWidth <= 1100) setOpen(false, false);
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && host.classList.contains("open")) setOpen(false);
    });
    window.addEventListener("resize", function () {
      if (window.innerWidth > 1100) setOpen(false, false);
    });
  }

  function onScroll() {
    if (!host) return;
    host.classList.toggle("scrolled", window.scrollY > 12);
  }
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  if (!document.querySelector('meta[name="referrer"]')) {
    var ref = document.createElement("meta");
    ref.name = "referrer";
    ref.content = "strict-origin-when-cross-origin";
    document.head.appendChild(ref);
  }
  fetch(root + "content/site.json", { cache: "no-store" })
    .then(function (response) {
      return response.ok ? response.json() : null;
    })
    .then(function (site) {
      if (!site || !site.googleSiteVerification) return;
      if (document.querySelector('meta[name="google-site-verification"]')) return;
      var meta = document.createElement("meta");
      meta.name = "google-site-verification";
      meta.content = site.googleSiteVerification;
      document.head.appendChild(meta);
    })
    .catch(function () {});


  var seen = Object.create(null);
  function prefetch(href) {
    if (!href || seen[href]) return;
    var url;
    try {
      url = new URL(href, location.href);
    } catch (error) {
      return;
    }
    if (url.origin !== location.origin) return;
    if (url.pathname === location.pathname && url.search === location.search) return;
    if (url.protocol !== "http:" && url.protocol !== "https:") return;
    seen[href] = 1;
    var link = document.createElement("link");
    link.rel = "prefetch";
    link.href = url.href;
    link.as = "document";
    document.head.appendChild(link);
  }

  document.addEventListener(
    "mouseover",
    function (event) {
      var anchor = event.target && event.target.closest && event.target.closest("a[href]");
      if (anchor) prefetch(anchor.href);
    },
    { passive: true, capture: true }
  );
  document.addEventListener(
    "touchstart",
    function (event) {
      var anchor = event.target && event.target.closest && event.target.closest("a[href]");
      if (anchor) prefetch(anchor.href);
    },
    { passive: true, capture: true }
  );

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register(root + "sw.js?v=20261204bake3").catch(function () {});
    });
  }
})();

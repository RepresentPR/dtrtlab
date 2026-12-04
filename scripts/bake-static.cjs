// Bake every former worker HTML transform into the staged static tree so the
// site is correct when Functions are down (988 must never depend on Functions).
// Official hook: stage-site.cjs calls bake() after the copy. Do not delete git
// sources; only the destination tree is rewritten.
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {
  isWorkerBlocked,
  isRetiredPath,
  blockedServedIn,
  walkFiles
} = require('./worker-blocklist.cjs');

const ROOT = path.resolve(__dirname, '..');
const OG_IMG = 'https://dtrtlab.com/img/brand/og-mercado.png';
const OG_ALT = 'DTRT LAB / Do the right thing.';
const CRISIS_INNER = 'If you\'re thinking about suicide or in crisis: <a href="tel:988">call</a> or <a href="sms:988">text 988</a> (US) · Si estás en crisis: llama o textea al <a href="tel:988">988</a> · <a href="https://findahelpline.com" rel="noopener" target="_blank">findahelpline.com</a> (outside US)';
const CRISIS_ROOT = '<link rel="stylesheet" href="/css/crisis-line.css?v=20261127r8d"><div id="dtrt-crisis-root" role="note"><p class="site-crisis dtrt-crisis-line">' + CRISIS_INNER + '</p></div><script src="/js/crisis-line.js?v=20261127r8d"></script>';
const NAV_V = '20261204bake1';

// Tiny ?lang=es → /es/... redirect. CSP-hashed. Keep this string stable.
const LANG_REDIRECT_JS = '(function(){try{var q=location.search||"";if(!/(?:^|[?&])lang=es(?:&|$)/.test(q))return;var p=location.pathname||"/";if(p==="/es"||p==="/es/"||p.indexOf("/es/")===0)return;var dest=(p==="/"||p==="/index.html")?"/es/":"/es"+(p.charAt(0)==="/"?p:"/"+p);location.replace(dest+(location.hash||""))}catch(e){}})();';
const LANG_REDIRECT_HASH = 'sha256-' + crypto.createHash('sha256').update(LANG_REDIRECT_JS, 'utf8').digest('base64');
const LANG_REDIRECT_TAG = '<script>' + LANG_REDIRECT_JS + '</script>';

function sha256(text) {
  return 'sha256-' + crypto.createHash('sha256').update(String(text), 'utf8').digest('base64');
}

function swapMeta(html, attr, key, value) {
  const a = attr, k = key, v = value;
  html = html.replace(new RegExp('(' + a + '\\s*=\\s*([\\x22\\x27])' + k + '\\2\\s+content\\s*=\\s*([\\x22\\x27]))([\\s\\S]*?)(\\3)', 'gi'), '$1' + v + '$5');
  html = html.replace(new RegExp('(content\\s*=\\s*([\\x22\\x27]))([\\s\\S]*?)(\\2\\s+' + a + '\\s*=\\s*([\\x22\\x27])' + k + '\\5)', 'gi'), '$1' + v + '$4');
  return html;
}
function hasMeta(html, attr, key) {
  return new RegExp(attr + '\\s*=\\s*[\\x22\\x27]' + key + '[\\x22\\x27]', 'i').test(html);
}
function withOgFix(html) {
  let out = String(html);
  out = swapMeta(out, 'property', 'og:image', OG_IMG);
  out = swapMeta(out, 'property', 'og:image:width', '1200');
  out = swapMeta(out, 'property', 'og:image:height', '630');
  out = swapMeta(out, 'property', 'og:image:alt', OG_ALT);
  out = swapMeta(out, 'name', 'twitter:image', OG_IMG);
  out = swapMeta(out, 'name', 'twitter:card', 'summary_large_image');
  out = swapMeta(out, 'name', 'twitter:image:alt', OG_ALT);
  const inject = [];
  if (!hasMeta(out, 'property', 'og:image')) inject.push('<meta property="og:image" content="' + OG_IMG + '">');
  if (!hasMeta(out, 'property', 'og:image:width')) inject.push('<meta property="og:image:width" content="1200">');
  if (!hasMeta(out, 'property', 'og:image:height')) inject.push('<meta property="og:image:height" content="630">');
  if (!hasMeta(out, 'property', 'og:image:alt')) inject.push('<meta property="og:image:alt" content="' + OG_ALT + '">');
  if (!hasMeta(out, 'name', 'twitter:card')) inject.push('<meta name="twitter:card" content="summary_large_image">');
  if (!hasMeta(out, 'name', 'twitter:image')) inject.push('<meta name="twitter:image" content="' + OG_IMG + '">');
  if (!hasMeta(out, 'name', 'twitter:image:alt')) inject.push('<meta name="twitter:image:alt" content="' + OG_ALT + '">');
  if (inject.length) {
    if (/<\/head>/i.test(out)) out = out.replace(/<\/head>/i, inject.join('') + '</head>');
    else out = inject.join('') + out;
  }
  out = out.replace(/https?:\/\/dtrtlab\.com\/img\/brand\/og-job-desk-2026-10-15\.png[^"'\s>]*/gi, OG_IMG);
  out = out.replace(/\/img\/brand\/og-job-desk-2026-10-15\.png[^"'\s>]*/gi, '/img/brand/og-mercado.png');
  out = out.replace(/https?:\/\/dtrtlab\.com\/img\/brand\/og-owner-dashboard\.png[^"'\s>]*/gi, OG_IMG);
  out = out.replace(/\/img\/brand\/og-owner-dashboard\.png[^"'\s>]*/gi, '/img/brand/og-mercado.png');
  out = out.replace(/https?:\/\/dtrtlab\.com\/img\/brand\/(?:dtrt-banner|dtrt-youtube-banner)\.png[^"'\s>]*/gi, OG_IMG);
  out = out.replace(/\/img\/brand\/(?:dtrt-banner|dtrt-youtube-banner)\.png[^"'\s>]*/gi, '/img/brand/og-mercado.png');
  out = out.replace(/https?:\/\/dtrtlab\.com\/img\/brand\/(?:dtrt-social|og-theme-a|avatar-a)\.png[^"'\s>]*/gi, OG_IMG);
  out = out.replace(/\/img\/brand\/(?:dtrt-social|og-theme-a|avatar-a)\.png[^"'\s>]*/gi, '/img/brand/og-mercado.png');
  return out;
}

function withVisitorRewrites(html) {
  let out = String(html);
  out = out.replace(/(?<![A-Za-z0-9_-])nav\.js\?v=[^"'&\s>]+/g, 'nav.js?v=' + NAV_V);
  out = out.replace(/(?<![A-Za-z0-9_-])scene-nav\.js\?v=[^"'&\s>]+/g, 'scene-nav.js?v=' + NAV_V);
  out = out.replace(/(adapt\.css)\?v=[^"'&\s>]+/g, 'adapt.css?v=' + NAV_V);
  out = out.replace(/(content\/socials\.js)(?![^\s"']*\?v=)/g, 'content/socials.js?v=20261203es6');
  out = out.replace(/<a\b[^>]*href=["']https?:\/\/(?:www\.)?(?:kick\.com|twitch\.tv|clips\.twitch\.tv|player\.twitch\.tv)[^"']*["'][^>]*>[\s\S]*?<\/a>/gi, '');
  out = out.replace(/crisis-line\.(js|css)\?v=20261127h5/g, 'crisis-line.$1?v=20261127h8');
  out = out.replace(/crisis-line\.(js|css)\?v=20261127h8/g, 'crisis-line.$1?v=20261127r8d');
  out = out.replace(/href\s*=\s*(["'])\/partners\.html\1/gi, 'href="/mercado/"');
  out = out.replace(/href\s*=\s*(["'])\/partners\/?\1/gi, 'href="/mercado/"');
  out = out.replace(/href\s*=\s*(["'])\/partner\/?\1/gi, 'href="/mercado/"');
  out = out.replace(/href\s*=\s*(["'])\/shop\.html\1/gi, 'href="/mercado/"');
  out = out.replace(/url=\/shop\.html/gi, 'url=/mercado/');
  out = out.replace(/url=\/find\.html/gi, 'url=/mercado/');
  out = out.replace(/href\s*=\s*(["'])\/preorder\.html\1/gi, 'href="/mercado/"');
  out = out.replace(/href\s*=\s*(["'])\/preorder\/?\1/gi, 'href="/mercado/"');
  out = out.replace(/href\s*=\s*(["'])\/find\.html\1/gi, 'href="/mercado/"');
  out = out.replace(/href\s*=\s*(["'])\/faq\.html\1/gi, 'href="/mercado/"');
  out = out.replace(/href\s*=\s*(["'])\/#prices\1/gi, 'href="/mercado/"');
  out = out.replace(/href\s*=\s*(["'])\/#job-desk\1/gi, 'href="/mercado/"');
  out = out.replace(/href\s*=\s*(["'])#prices\1/gi, 'href="/mercado/"');
  out = out.replace(/href\s*=\s*(["'])#job-desk\1/gi, 'href="/mercado/"');
  out = out.replace(/href\s*=\s*(["'])\/map\/?[^"']*\1/gi, 'href="/mercado/"');
  out = out.replace(/href\s*=\s*(["'])\/job-desk\/?[^"']*\1/gi, 'href="/mercado/"');
  out = out.replace(/href\s*=\s*(["'])\/demo\/?[^"']*\1/gi, 'href="/mercado/"');
  out = out.replace(/href\s*=\s*(["'])\/about\.html\1/gi, 'href="/mercado/"');
  out = out.replace(/href\s*=\s*(["'])\/company\.html\1/gi, 'href="/mercado/"');
  out = out.replace(/href\s*=\s*(["'])\/press\.html\1/gi, 'href="/contact.html"');
  out = out.replace(/href\s*=\s*(["'])\/history\.html\1/gi, 'href="/mercado/"');
  out = out.replace(/href\s*=\s*(["'])\/sample-plan\.html\1/gi, 'href="/mercado/"');
  out = out.replace(/<a\b[^>]*href=["'][^"']*\/job-desk\/how-it-works\/?[^"']*["'][^>]*>[\s\S]*?<\/a>/gi, '');
  out = out.replace(/<a\b[^>]*href=["']\/notebook\/?["'][^>]*>[\s\S]*?<\/a>/gi, '');
  return out;
}

function withProductCopy(text, p) {
  if (/campaign\.json|live-performance\.json|growth-ledger\.json/.test(String(p || ''))) return text;
  let out = String(text);
  out = out.replace(/DTRT Job Desk/g, 'DTRT Lab shop');
  out = out.replace(/the AI Visibility Fix/gi, 'the shop');
  out = out.replace(/AI Visibility Fix/g, 'Ask (early test)');
  out = out.replace(/AI office manager for small service businesses/g, 'shop for Jafra, MOTION, and Candles');
  out = out.replace(/AI office manager for service businesses/g, 'shop for Jafra, MOTION, and Candles');
  out = out.replace(/AI office systems business/g, 'independent shop');
  out = out.replace(/AI office systems/g, 'product links');
  out = out.replace(/Get my free office map/g, 'Open the shop');
  out = out.replace(/Get a free office map[^<"]*/g, 'Open the shop');
  out = out.replace(/Get a free written office map[^<"]*/g, 'Open the shop');
  out = out.replace(/free written office map/g, 'product shop');
  out = out.replace(/free office map/g, 'shop');
  out = out.replace(/The form on \/map\//g, 'The contact form');
  out = out.replace(/>Job Desk</g, '>Shop<');
  out = out.replace(/>Prices</g, '>Shop<');
  out = out.replace(/>Precios</g, '>Mercado<');
  return out;
}

function withTwitchParents(html) {
  return String(html)
    .replace(/<iframe\b[^>]*(?:src|data-src)=["']https?:\/\/(?:(?:www|player|clips)\.)?twitch\.tv[^"']*["'][^>]*>[\s\S]*?<\/iframe>/gi, '')
    .replace(/https:\/\/(?:player\.twitch\.tv|www\.twitch\.tv\/embed|clips\.twitch\.tv\/embed)[^"'\s>]*/g, '');
}

function httpsGoatcounter(html) {
  return String(html)
    .replace(/(\s(?:src|href)=["']?)\/\/gc\.zgo\.at/gi, '$1https://gc.zgo.at')
    .replace(/(\s(?:src|href)=["']?)http:\/\/gc\.zgo\.at/gi, '$1https://gc.zgo.at');
}

function igFix(text) {
  return String(text)
    .replaceAll('https://www.instagram.com/officiallydtrt/', 'https://www.instagram.com/dtrt.xyng/')
    .replaceAll('instagram.com/officiallydtrt', 'instagram.com/dtrt.xyng')
    .replaceAll('instagram.com\\u002fofficiallydtrt', 'instagram.com\\u002fdtrt.xyng')
    .replaceAll('@officiallydtrt', '@dtrt.xyng');
}

function isEnglishOnlyHobbyPath(p) {
  p = String(p || '').toLowerCase();
  if (p.indexOf('/es/') === 0) p = p.slice(3) || '/';
  if (p === '/es') p = '/';
  if (p === '/lab.html' || p === '/' || p === '/index.html') return false;
  if (/^\/(mercado|links|contact|legal|ask|brand|careers|donate)(\/|$|\.html)/.test(p)) return false;
  return /(\/(cs2|afterlight|game|story|worlds|training|catalog|radio|media|news|tab|stats|proof)(\.|$|\/)|\/clips\/|\/watch\/|\/live\/|\/stories\/|\/versions\/|\/blog\/|\/hq\/|\/bug(\.|\/|$))/.test(p);
}

function withEnglishOnlyNotice(html, enPath) {
  if (!isEnglishOnlyHobbyPath(enPath)) return html;
  let out = String(html);
  const notice = '<p class="en-only-notice" role="status" lang="es">Esta página está disponible solo en inglés por ahora.</p>';
  const withLang = (tag, attrs) => {
    if (/\blang\s*=/.test(attrs)) attrs = attrs.replace(/\blang\s*=\s*(["'])[\s\S]*?\1/i, 'lang="en"');
    else attrs += ' lang="en"';
    return '<' + tag + attrs + '>';
  };
  const stripBodyEn = (attrs) => String(attrs || '').replace(/\s*\blang\s*=\s*(["']?)en\1/i, '');
  if (/<main\b/i.test(out)) {
    out = out.replace(/<main\b([^>]*)>/i, (m, attrs) => withLang('main', attrs));
  } else if (/<[a-zA-Z][a-zA-Z0-9]*\s[^>]*\bid\s*=\s*["']main["'][^>]*>/i.test(out)) {
    out = out.replace(/<([a-zA-Z][a-zA-Z0-9]*)(\s[^>]*\bid\s*=\s*["']main["'][^>]*)>/i, (m, tag, attrs) => withLang(tag, attrs));
  } else if (/<body\b/i.test(out)) {
    const hasHeader = /<\/header>/i.test(out);
    const hasFooter = /<footer\b/i.test(out);
    if (hasHeader && hasFooter) {
      out = out.replace(/<body\b([^>]*)>/i, (m, attrs) => '<body' + stripBodyEn(attrs) + '>');
      out = out.replace(/<\/header>/i, (m) => m + '<main id="main" lang="en">');
      out = out.replace(/<footer\b/i, (m) => '</main>' + m);
    } else {
      out = out.replace(/<body\b([^>]*)>/i, (m, attrs) => '<body' + stripBodyEn(attrs) + '><main id="main" lang="en">');
      out = out.replace(/<\/body>/i, '</main></body>');
    }
  }
  out = out.replace(/<body\b([^>]*)>/i, (m, attrs) => '<body' + stripBodyEn(attrs) + '>');
  out = out.replace(/<(header|footer|nav)\b([^>]*)>/gi, (m, tag, attrs) => {
    if (/\blang\s*=/.test(attrs)) return m;
    return '<' + tag + attrs + ' lang="es">';
  });
  if (!/\ben-only-notice\b/.test(out)) {
    if (/<main\b/i.test(out)) out = out.replace(/<main\b[^>]*>/i, (m) => m + notice);
    else if (/<[a-zA-Z][a-zA-Z0-9]*\s[^>]*\bid\s*=\s*["']main["'][^>]*>/i.test(out))
      out = out.replace(/(<[a-zA-Z][a-zA-Z0-9]*\s[^>]*\bid\s*=\s*["']main["'][^>]*>)/i, (m) => m + notice);
    else out = notice + out;
  }
  return out;
}

function setHtmlLang(html, lang) {
  return String(html).replace(/<html\b([^>]*)>/i, (m, attrs) => {
    if (/lang\s*=/.test(attrs)) return '<html' + attrs.replace(/lang\s*=\s*(["'][^"']*["']|\S+)/i, 'lang="' + lang + '"') + '>';
    return '<html lang="' + lang + '"' + attrs + '>';
  });
}

function enPathOf(p) {
  p = String(p || '/');
  if (p === '/es' || p === '/es/') return '/';
  if (p.indexOf('/es/') === 0) {
    p = p.slice(3);
    if (p.charAt(0) !== '/') p = '/' + p;
  }
  return p || '/';
}

function esPathOf(p) {
  p = enPathOf(p);
  if (p === '/' || p === '/index.html') return '/es/';
  return '/es' + (p.charAt(0) === '/' ? p : '/' + p);
}

function isAssetHref(href) {
  const pathOnly0 = String(href || '').split('#')[0].split('?')[0];
  const pathOnly = pathOnly0.toLowerCase().indexOf('/es/') === 0 ? pathOnly0.slice(3) : pathOnly0;
  if (/^\/(css|js|img|fonts|content|media|assets)\//i.test(pathOnly)) return true;
  return /\.(css|js|mjs|png|svg|ico|webmanifest|woff2|jpe?g|gif|webp|avif|mp4|epub|pdf|json|txt|xml|csv|woff|ttf|map)$/i.test(pathOnly);
}

function toEsHref(href, currentPath) {
  if (!href) return href;
  if (href.charAt(0) === '#') return href;
  if (/^(mailto|tel|sms|javascript):/i.test(href)) return href;
  const hashAt = href.indexOf('#');
  const hash = hashAt === -1 ? '' : href.slice(hashAt);
  let raw = hashAt === -1 ? href : href.slice(0, hashAt);
  const qAt = raw.indexOf('?');
  if (qAt !== -1) raw = raw.slice(0, qAt);
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^(https?:)?\/\/([^/]*\.)?dtrtlab\.com([/:?]|$)/i.test(raw)) return href;
  if (isAssetHref(raw)) return href;
  let pathname = raw;
  if (/^https?:\/\//i.test(raw)) {
    try { pathname = new URL(raw).pathname; } catch (e) { return href; }
  } else if (pathname.charAt(0) !== '/') {
    try { pathname = new URL(pathname, 'https://dtrtlab.com' + (currentPath || '/')).pathname; } catch (e) { return href; }
  }
  return esPathOf(pathname) + hash;
}

function dirOf(p) {
  p = enPathOf(p);
  if (p.endsWith('/')) return p;
  const i = p.lastIndexOf('/');
  return i <= 0 ? '/' : p.slice(0, i + 1);
}

function shouldLeaveUrl(url) {
  if (!url) return true;
  if (url.charAt(0) === '#') return true;
  if (/^(mailto|tel|sms|javascript|data):/i.test(url)) return true;
  if (url.startsWith('//')) return true;
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return true;
  return false;
}

function resolveAgainst(url, dir) {
  const hashAt = url.indexOf('#');
  const hash = hashAt === -1 ? '' : url.slice(hashAt);
  const raw = hashAt === -1 ? url : url.slice(0, hashAt);
  try {
    const u = new URL(raw, 'https://dtrtlab.com' + dir);
    return u.pathname + u.search + hash;
  } catch (e) {
    return url;
  }
}

function absolutizeUrls(html, dir) {
  html = String(html).replace(/\b(href|src|poster|data-src|action)=(["'])([^"']+)\2/gi, (m, attr, q, url) => {
    if (shouldLeaveUrl(url) || url.charAt(0) === '/') return m;
    return attr + '=' + q + resolveAgainst(url, dir) + q;
  });
  html = html.replace(/\bsrcset=(["'])([^"']+)\1/gi, (m, q, val) => {
    const next = val.split(',').map((part) => {
      const bits = part.trim().split(/\s+/);
      if (!bits[0] || shouldLeaveUrl(bits[0]) || bits[0].charAt(0) === '/') return part.trim();
      bits[0] = resolveAgainst(bits[0], dir);
      return bits.join(' ');
    }).join(', ');
    return 'srcset=' + q + next + q;
  });
  return html;
}

function rewriteEsAnchors(html, currentPath) {

  return String(html).replace(/<a\b([^>]*?)>/gi, (tag, attrs) => {
    if (/\bhreflang\s*=\s*(["']?)en\1/i.test(attrs)) return tag;
    const m = attrs.match(/\bhref\s*=\s*(["'])([^"']*)\1/i);
    if (!m) return tag;
    const next = toEsHref(m[2], currentPath);
    if (next === m[2]) return tag;
    const newAttrs = attrs.replace(/\bhref\s*=\s*(["'])([^"']*)\1/i, 'href=' + m[1] + next + m[1]);
    return '<a' + newAttrs + '>';
  });
}

function withCrisisBody(html, opts) {
  const isEs = !!(opts && opts.isEs);
  const pathname = (opts && opts.pathname) || '/';
  html = igFix(html);
  html = httpsGoatcounter(html);
  html = withOgFix(html);
  html = withVisitorRewrites(html);
  if (isEs) html = withEnglishOnlyNotice(html, enPathOf(pathname));
  html = withProductCopy(html, enPathOf(pathname));
  html = withTwitchParents(html);
  html = setHtmlLang(html, isEs ? 'es' : (/<html\b[^>]*lang\s*=\s*["']es["']/i.test(html) ? 'es' : 'en'));
  if (isEs) html = setHtmlLang(html, 'es');
  if (isEs) html = absolutizeUrls(html, dirOf(enPathOf(pathname)));
  if (isEs) html = rewriteEsAnchors(html, pathname);
  if (isEs && !/<base\b/i.test(html)) {
    html = html.replace(/<head\b[^>]*>/i, (m) => m + '<base href="/">');
  }
  if (!isEs && !/^\/es(\/|$)/.test(pathname) && !html.includes(LANG_REDIRECT_JS)) {
    if (/<\/head>/i.test(html)) html = html.replace(/<\/head>/i, LANG_REDIRECT_TAG + '</head>');
    else html = LANG_REDIRECT_TAG + html;
  }
  if (/id="dtrt-crisis-root"/.test(html) && /crisis-line\.js/.test(html)) {
    /* already present */
  } else if (html.includes('</body>')) html = html.replace(/<\/body>/i, CRISIS_ROOT + '</body>');
  else if (html.includes('</BODY>')) html = html.replace('</BODY>', CRISIS_ROOT + '</BODY>');
  else html = html + CRISIS_ROOT;
  return html;
}

function collectInlineHashes(html) {
  const hashes = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    const attrs = m[1] || '';
    if (/\bsrc\s*=/.test(attrs)) continue;
    const body = m[2];
    if (!body || !String(body).trim()) continue;
    hashes.push(sha256(body));
  }
  return hashes;
}

function addHashesToMetaCsp(html, hashes) {
  if (!hashes.length) return html;
  return String(html).replace(/<meta\b[^>]*http-equiv\s*=\s*(["']?)Content-Security-Policy\1[^>]*>/gi, (tag) => {
    const cm = tag.match(/\bcontent\s*=\s*(["'])([\s\S]*?)\1/i);
    if (!cm) return tag;
    let csp = cm[2];
    if (!/\bscript-src\b/i.test(csp)) {
      csp = csp.replace(/\s*;\s*$/, '');
      csp += "; script-src 'self'";
    }
    const missing = hashes.map(quoteHash).filter((h) => csp.indexOf(h) === -1);
    if (!missing.length) return tag;
    csp = csp.replace(/script-src\s+([^;]*)/i, (m, rest) => {
      return 'script-src ' + rest + ' ' + missing.join(' ');
    });
    return tag.replace(cm[0], 'content=' + cm[1] + csp + cm[1]);
  });
}

function readWorkerCsp(root) {
  const src = fs.readFileSync(path.join(root, 'cloudflare/_worker.js'), 'utf8');
  const m = src.match(/const CSP = "([^"]+)"/);
  if (!m) throw new Error('could not read worker CSP');
  return m[1].replace(/\\"/g, '"');
}

function quoteHash(h) {
  h = String(h).trim();
  if (!h) return h;
  if (h.charAt(0) !== "'") h = "'" + h + "'";
  return h;
}

function mergeCsp(base, hashes) {
  let csp = String(base);
  const missing = hashes.map(quoteHash).filter((h) => csp.indexOf(h) === -1);
  if (!missing.length) return csp;
  if (!/\bscript-src\b/i.test(csp)) csp += "; script-src 'self'";
  return csp.replace(/script-src\s+([^;]*)/i, (m, rest) => 'script-src ' + rest + ' ' + missing.join(' '));
}

function writeHeaders(dest, csp, preview) {
  const lines = [
    '/*',
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '  X-Frame-Options: DENY',
    '  Permissions-Policy: interest-cohort=(), browsing-topics=()',
    '  Cross-Origin-Opener-Policy: same-origin-allow-popups',
    '  Strict-Transport-Security: max-age=31536000',
    '  Content-Security-Policy: ' + csp,
    '',
    '/',
    '  Cache-Control: no-cache, must-revalidate',
    '/*.html',
    '  Cache-Control: no-cache, must-revalidate',
    '/es/',
    '  Cache-Control: no-cache, must-revalidate'
  ];
  if (preview) {
    lines.push('', '/*', '  X-Robots-Tag: noindex, nofollow');
  }
  fs.writeFileSync(path.join(dest, '_headers'), lines.join('\n') + '\n');
}

function injectPreviewNoindex(site) {
  const p = path.join(site, '_headers');
  const text = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
  if (/X-Robots-Tag:\s*noindex/i.test(text)) return;
  const trimmed = text.replace(/\s*$/, '\n\n');
  fs.writeFileSync(p, trimmed + '/*\n  X-Robots-Tag: noindex, nofollow\n');
}

function relToUrlPath(rel) {
  let p = '/' + String(rel).replace(/\\/g, '/');
  if (p.endsWith('/index.html')) p = p.slice(0, -10) || '/';
  return p;
}

function esRelFromEsHtml(rel) {
  // legal/privacy.es.html -> es/legal/privacy.html
  const noExt = rel.replace(/\.es\.html$/i, '.html');
  return 'es/' + noExt;
}

function esRelFromEn(rel) {
  return 'es/' + rel;
}

function rmEmptyDirs(dir) {
  if (!fs.existsSync(dir)) return;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.isDirectory()) rmEmptyDirs(path.join(dir, ent.name));
  }
  if (fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
}

function stripBlockedAndRetired(dest) {
  for (const rel of walkFiles(dest, '')) {
    const asFile = '/' + rel.replace(/\\/g, '/');
    const asUrl = relToUrlPath(rel);
    if (isWorkerBlocked(asFile) || isWorkerBlocked(asUrl) || isRetiredPath(asUrl) || isRetiredPath(asFile)) {
      fs.unlinkSync(path.join(dest, rel));
    }
  }
  rmEmptyDirs(dest);
}

function bakeHtmlFile(dest, rel, opts) {
  const file = path.join(dest, rel);
  let html = fs.readFileSync(file, 'utf8');
  html = withCrisisBody(html, opts);
  html = addHashesToMetaCsp(html, collectInlineHashes(html));
  fs.writeFileSync(file, html);
}

function bake(dest, root, opts) {
  dest = path.resolve(dest);
  root = path.resolve(root || ROOT);
  opts = opts || {};
  const preview = opts.preview === true || process.env.DTRT_PREVIEW === '1';

  // Drop blocked / retired sources first, but keep *.es.html until we copy them.
  for (const rel of walkFiles(dest, '')) {
    const asFile = '/' + rel.replace(/\\/g, '/');
    const asUrl = relToUrlPath(rel);
    if (/\.es\.html$/i.test(rel)) continue;
    if (isWorkerBlocked(asFile) || isWorkerBlocked(asUrl) || isRetiredPath(asUrl) || isRetiredPath(asFile)) {
      fs.unlinkSync(path.join(dest, rel));
    }
  }

  const all = walkFiles(dest, '');
  const esHtml = all.filter((r) => /\.es\.html$/i.test(r));
  const enHtml = all.filter((r) => /\.html$/i.test(r) && !/\.es\.html$/i.test(r) && !r.startsWith('es/'));

  for (const rel of esHtml) {
    const outRel = esRelFromEsHtml(rel);
    const from = path.join(dest, rel);
    const to = path.join(dest, outRel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
    bakeHtmlFile(dest, outRel, { isEs: true, pathname: relToUrlPath(outRel), translated: true });
    fs.unlinkSync(from);
  }

  const haveEs = new Set(walkFiles(dest, '').filter((r) => r.startsWith('es/') && r.endsWith('.html')));
  for (const rel of enHtml) {
    const outRel = esRelFromEn(rel);
    if (haveEs.has(outRel)) continue;
    if (rel === '404.html') {
      // Still publish an ES 404 so /es/* misses stay in Spanish chrome.
    }
    const from = path.join(dest, rel);
    const to = path.join(dest, outRel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
    bakeHtmlFile(dest, outRel, { isEs: true, pathname: relToUrlPath(outRel) });
    haveEs.add(outRel);
  }

  for (const rel of walkFiles(dest, '').filter((r) => r.endsWith('.html') && !r.startsWith('es/'))) {
    bakeHtmlFile(dest, rel, { isEs: false, pathname: relToUrlPath(rel) });
  }

  stripBlockedAndRetired(dest);

  const hashes = new Set([LANG_REDIRECT_HASH]);
  for (const rel of walkFiles(dest, '').filter((r) => r.endsWith('.html'))) {
    for (const h of collectInlineHashes(fs.readFileSync(path.join(dest, rel), 'utf8'))) hashes.add(h);
  }
  const csp = mergeCsp(readWorkerCsp(root), [...hashes]);
  writeHeaders(dest, csp, preview);

  const leaked = blockedServedIn(dest);
  if (leaked.length) {
    throw new Error('bake-static left previously blocked files in the artifact: ' + leaked.join(', '));
  }
  return { dest, leaked, langRedirectHash: LANG_REDIRECT_HASH, csp };
}

module.exports = {
  bake,
  injectPreviewNoindex,
  LANG_REDIRECT_JS,
  LANG_REDIRECT_HASH,
  CRISIS_ROOT,
  OG_IMG,
  withCrisisBody,
  collectInlineHashes,
  sha256,
  esPathOf,
  enPathOf,
  ROOT
};

if (require.main === module) {
  const dest = path.resolve(process.argv[2] || path.join(ROOT, '_site'));
  const result = bake(dest);
  process.stdout.write('baked ' + dest + ' lang-redirect ' + result.langRedirectHash + '\n');
}

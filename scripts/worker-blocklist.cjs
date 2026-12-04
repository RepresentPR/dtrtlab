// Paths the worker 404'd (or that must stay off the static site). Never delete
// the git copies; staging and bake-static drop them from the published tree.
'use strict';

const GONE = [
  '/__key', '/__mood', '/__logout', '/__bids', '/__bids/', '/__signout.css',
  '/__gate/auction', '/__gate/auction.html', '/__gate/key', '/__gate/key.html',
  '/ask/ask.js', '/ask/ui.js', '/ask/passages.js', '/ask/passages.json',
  '/js/home-lang.js', '/js/find-me.js', '/js/stats.js', '/js/mercado-allowlist.js'
];

const DMV_GONE = [
  '/img/brand/og-job-desk-2026-10-15.png',
  '/img/brand/dtrt-banner.png',
  '/img/brand/dtrt-youtube-banner.png',
  '/img/brand/og-owner-dashboard.png',
  '/img/brand/dtrt-social.png',
  '/img/brand/og-theme-a.png'
];

const EXTRA_404 = [
  '/vercel.json',
  '/content/sponsors.json',
  '/live/owner.enc.json',
  '/live/dashboard.js',
  '/live/dashboard.css',
  '/netlify.toml',
  '/.nojekyll',
  '/private',
  '/private/',
  '/private/index.html'
];

const RETIRED_EXACT = [
  '/shop.html', '/shop', '/find.html', '/find',
  '/support.html', '/support',
  '/faq.html', '/faq',
  '/partners.html', '/partners', '/partner', '/partner/', '/partner/index.html',
  '/about.html', '/about', '/company.html', '/company',
  '/press.html', '/press', '/history.html', '/history',
  '/sample-plan.html', '/sample-plan',
  '/map', '/job-desk', '/demo', '/notebook',
  '/inside-the-lab', '/inside-the-lab/index.html'
];

const RETIRED_PREFIXES = ['/map/', '/job-desk/', '/demo/', '/partner/', '/notebook/', '/inside-the-lab/'];

const CONFIG_EXCLUDE_EXTRAS = [
  'img/company',
  'live/owner.enc.json',
  'live/dashboard.js',
  'live/dashboard.css',
  'netlify.toml',
  '.nojekyll',
  'vercel.json',
  'content/sponsors.json',
  'shop.html',
  'find.html',
  'support.html',
  'faq.html',
  'partners.html',
  'partner',
  'about.html',
  'company.html',
  'press.html',
  'history.html',
  'sample-plan.html',
  'map',
  'job-desk',
  'demo',
  'notebook',
  'inside-the-lab',
  'img/brand/og-job-desk-2026-10-15.png',
  'img/brand/dtrt-banner.png',
  'img/brand/dtrt-youtube-banner.png',
  'img/brand/og-owner-dashboard.png',
  'img/brand/dtrt-social.png',
  'img/brand/og-theme-a.png',
  'ask/ask.js',
  'ask/ui.js',
  'ask/passages.js',
  'ask/passages.json',
  'js/home-lang.js',
  'js/find-me.js',
  'js/stats.js',
  'js/mercado-allowlist.js'
];

function normPath(p) {
  let s = String(p || '');
  if (!s.startsWith('/')) s = '/' + s;
  return s.replace(/\\/g, '/');
}

function isRetiredPath(p) {
  p = normPath(p).toLowerCase();
  if (p.length > 1 && p.endsWith('/')) {
    const trimmed = p.replace(/\/+$/, '');
    if (RETIRED_EXACT.includes(p) || RETIRED_EXACT.includes(trimmed)) return true;
  }
  if (RETIRED_EXACT.includes(p)) return true;
  return RETIRED_PREFIXES.some((pre) => p.startsWith(pre));
}

// True when the *worker* would 404 this path (plus owner.enc / company headshots
// that must not be published). Redirects are not 404s.
function isWorkerBlocked(p) {
  p = normPath(p);
  const lower = p.toLowerCase();
  if (GONE.includes(lower) || DMV_GONE.includes(lower) || EXTRA_404.includes(lower)) return true;
  if (/\.es\.html$/i.test(lower)) return true;
  if (lower === '/img/company' || lower.startsWith('/img/company/')) return true;
  if (lower === '/private' || lower.startsWith('/private/')) return true;
  return false;
}

function urlPathForRel(rel) {
  let p = '/' + String(rel || '').replace(/\\/g, '/');
  if (p.endsWith('/index.html')) p = p.slice(0, -10) || '/';
  return p;
}

function walkFiles(dir, base, out) {
  const fs = require('fs');
  const path = require('path');
  out = out || [];
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? base + '/' + ent.name : ent.name;
    if (ent.isDirectory()) walkFiles(path.join(dir, ent.name), rel, out);
    else out.push(rel);
  }
  return out;
}

function blockedServedIn(dest) {
  const hits = [];
  for (const rel of walkFiles(dest, '')) {
    const asFile = '/' + rel.replace(/\\/g, '/');
    const asUrl = urlPathForRel(rel);
    if (isWorkerBlocked(asFile) || isWorkerBlocked(asUrl)) hits.push(rel);
  }
  return hits;
}

module.exports = {
  GONE,
  DMV_GONE,
  EXTRA_404,
  RETIRED_EXACT,
  RETIRED_PREFIXES,
  CONFIG_EXCLUDE_EXTRAS,
  isWorkerBlocked,
  isRetiredPath,
  blockedServedIn,
  walkFiles,
  urlPathForRel,
  normPath
};

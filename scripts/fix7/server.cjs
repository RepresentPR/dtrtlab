// Tiny static server that serves a site tree the way Pages does for this repo
// ( /dir/ -> dir/index.html, /page -> page.html, 404.html for misses,
// _redirects 302s). Pass a staged/baked root so /es/ and worker transforms exist.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./lib.cjs');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.webmanifest': 'application/manifest+json', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.txt': 'text/plain', '.xml': 'application/xml', '.md': 'text/markdown' };
const REDIRECTS = { '/donate': '/donate.html' };

function loadRedirects(root) {
  const file = path.join(root, '_redirects');
  const rules = [];
  if (!fs.existsSync(file)) return rules;
  for (const line of fs.readFileSync(file, 'utf8').split(/\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const parts = t.split(/\s+/);
    if (parts.length >= 3) rules.push({ from: parts[0], to: parts[1], status: Number(parts[2]) || 302 });
  }
  return rules;
}

function matchRedirect(rules, pathname) {
  if (REDIRECTS[pathname]) return { from: pathname, to: REDIRECTS[pathname], status: 302 };
  for (const r of rules) {
    if (r.from.endsWith('*')) {
      const pre = r.from.slice(0, -1);
      if (pathname.startsWith(pre)) return r;
    } else if (pathname === r.from) return r;
  }
  return null;
}

function resolve(urlPath, root = ROOT) {
  let p = decodeURIComponent(urlPath.split('?')[0].split('#')[0]);
  if (p.includes('\0')) return null;
  const abs = path.join(root, path.normalize(p));
  if (!abs.startsWith(root) || /(^|\/)\.git(\/|$)/.test(p)) return null;
  const tries = [abs];
  if (p.endsWith('/')) tries.unshift(path.join(abs, 'index.html'));
  else tries.push(path.join(abs, 'index.html'), abs + '.html');
  for (const t of tries) if (fs.existsSync(t) && fs.statSync(t).isFile()) return t;
  return null;
}

function start(root = ROOT) {
  root = path.resolve(root);
  const rules = loadRedirects(root);
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    const redir = matchRedirect(rules, u.pathname);
    if (redir) { res.writeHead(redir.status || 302, { location: redir.to }); return res.end(); }
    let file = resolve(u.pathname, root);
    // "/dir" without slash -> redirect so relative links resolve
    if (file && file.endsWith(path.sep + 'index.html') && !u.pathname.endsWith('/') && !u.pathname.endsWith('.html')) {
      res.writeHead(301, { location: u.pathname + '/' + u.search }); return res.end();
    }
    let status = 200;
    if (!file) { status = 404; file = path.join(root, '404.html'); }
    res.writeHead(status, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({ server, origin: `http://127.0.0.1:${server.address().port}`, root })));
}
module.exports = { start, resolve, loadRedirects, matchRedirect };

// Local preview server: static files + the clips API on mock storage. No network, no Cloudflare.
//   DTRT_CLIPS_PORT=8788 DTRT_CLIPS_DEV_THUMBS=<account id,...> DTRT_CLIPS_ADMIN_THUMBS=<...> node tools/clips-dev-server.mjs
// DTRT_CLIPS_UPLOADS=0 simulates "Functions off": the API answers 404 and the static feed still works.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleClipsApi } from '../cloudflare/clips-api.mjs';
import { localEnv } from './clips-local.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.DTRT_CLIPS_PORT || 8788);
const DATA = process.env.DTRT_CLIPS_DATA || path.join(ROOT, '.clips-dev');
const API_ON = process.env.DTRT_CLIPS_UPLOADS !== '0';
const env = localEnv(DATA, { CLIPS_DEV_THUMBS: process.env.DTRT_CLIPS_DEV_THUMBS || '', CLIPS_ADMIN_THUMBS: process.env.DTRT_CLIPS_ADMIN_THUMBS || '' });
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.ico': 'image/x-icon', '.txt': 'text/plain' };

http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://' + (req.headers.host || 'localhost:' + PORT));
    if (u.pathname.startsWith('/api/clips')) {
      if (!API_ON) { res.writeHead(404); return res.end('off'); }
      const chunks = []; let n = 0;
      if (req.method === 'POST') for await (const c of req) { n += c.length; if (n > 48e6) { res.writeHead(413); return res.end(); } chunks.push(c); }
      const hdrs = new Headers(req.headers); hdrs.set('content-length', String(n));
      const r = await handleClipsApi(new Request(u, { method: req.method, headers: hdrs, body: req.method === 'POST' ? Buffer.concat(chunks) : undefined }), env);
      const out = r || new Response('not found', { status: 404 });
      res.writeHead(out.status, Object.fromEntries(out.headers));
      return res.end(Buffer.from(await out.arrayBuffer()));
    }
    let p = decodeURIComponent(u.pathname);
    if (p.startsWith('/es/')) p = p.slice(3);
    const lang = u.searchParams.get('lang') === 'es' || u.pathname.startsWith('/es/');
    let f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || f.includes('/.git')) { res.writeHead(403); return res.end(); }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, lang && fs.existsSync(path.join(f, 'index.es.html')) ? 'index.es.html' : 'index.html');
    if (!fs.existsSync(f)) { res.writeHead(404); return res.end('404'); }
    if (f.endsWith('.html') && API_ON && p.startsWith('/dtrt-clips')) { const html = fs.readFileSync(f, 'utf8').replace(/data-api="off"/g, 'data-api="on"'); res.writeHead(200, { 'content-type': TYPES['.html'] }); return res.end(html); }
    const size = fs.statSync(f).size, type = TYPES[path.extname(f)] || 'application/octet-stream';
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m) {
      const s = m[1] ? +m[1] : 0, e = m[2] ? Math.min(+m[2], size - 1) : size - 1;
      res.writeHead(206, { 'content-type': type, 'content-range': `bytes ${s}-${e}/${size}`, 'accept-ranges': 'bytes', 'content-length': e - s + 1 });
      return fs.createReadStream(f, { start: s, end: e }).pipe(res);
    }
    res.writeHead(200, { 'content-type': type, 'content-length': size, 'accept-ranges': 'bytes' });
    fs.createReadStream(f).pipe(res);
  } catch (e) { res.writeHead(500); res.end('error'); }
}).listen(PORT, '127.0.0.1', () => console.log('clips preview on http://127.0.0.1:' + PORT));

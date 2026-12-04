// Build the Cloudflare Pages upload for project "dtrtlab" from a staged site.
//   node scripts/stage-site.cjs _site && node scripts/cf-pages-bundle.cjs _site
// Adds the advanced-mode worker (cloudflare/_worker.js -> _site/_worker.js),
// auction static assets (cloudflare/__gate/* -> _site/__gate/), and _routes.json
// so only dynamic paths invoke Functions. Static hits do not count against the
// Workers Free 100k/day quota. If Functions are skipped (quota exhausted,
// fail_open), Pages still serves the static site instead of an empty 404.
// The 1-of-1 key auction (/auction, /bid) stays on the worker. /private stays a
// 404 via missing static path + 404.html (and the worker rule if Functions run).
// Bindings (KV BIDS, env vars) live in the Pages project settings, so there must be
// no wrangler.toml / wrangler.json here: one would replace those bindings.
// Preview noindex: _headers cannot vary by host, so production must not ship
// X-Robots-Tag noindex. The deploy-cloudflare workflow sets DTRT_PREVIEW=1 for
// non-main / preview deploys so those artifacts get X-Robots-Tag noindex.
// The production pages.dev alias is covered by a host-aware robots script in
// the baked HTML (canonical dtrtlab.com / www stay indexable).
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const REQUIRED_GATE = ['auction-ui.js', 'figtree.woff2'];
const ROUTES_NAME = '_routes.json';
const REQUIRED_ROUTES_INCLUDE = ['/auction', '/auction/', '/bid', '/live/owner.enc.json', '/es/live/owner.enc.json'];
const FORBIDDEN_ROUTES_INCLUDE = ['/*', '/private', '/private/', '/private/*', '/live/*', '/es/live/*'];

function parseWorkerObject(src, name) {
  const needle = 'const ' + name + ' = ';
  const i = src.indexOf(needle);
  if (i < 0) return null;
  const start = src.indexOf('{', i);
  if (start < 0) return null;
  let depth = 0;
  for (let j = start; j < src.length; j++) {
    const ch = src[j];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return JSON.parse(src.slice(start, j + 1));
    }
  }
  return null;
}

function extractGateFromWorker(workerSrc, filename) {
  const embed = parseWorkerObject(workerSrc, 'EMBED') || {};
  const rec = embed['/__gate/' + filename];
  if (!rec || typeof rec.b64 !== 'string') return null;
  return Buffer.from(rec.b64, 'base64');
}

function ensureGateFiles(root) {
  const cf = path.join(root, 'cloudflare');
  const workerPath = path.join(cf, '_worker.js');
  if (!fs.existsSync(workerPath)) return;
  const src = fs.readFileSync(workerPath, 'utf8');
  fs.mkdirSync(path.join(cf, '__gate'), { recursive: true });
  for (const f of REQUIRED_GATE) {
    const dest = path.join(cf, '__gate', f);
    if (fs.existsSync(dest)) continue;
    const buf = extractGateFromWorker(src, f);
    if (buf) fs.writeFileSync(dest, buf);
  }
}


function readRoutes(root = ROOT) {
  const p = path.join(root, ROUTES_NAME);
  if (!fs.existsSync(p)) return { path: p, data: null, err: `${ROUTES_NAME} is missing` };
  try {
    return { path: p, data: JSON.parse(fs.readFileSync(p, 'utf8')), err: null };
  } catch (e) {
    return { path: p, data: null, err: `${ROUTES_NAME} is not valid JSON: ${e.message}` };
  }
}

function routesErrors(data, label = ROUTES_NAME) {
  const errs = [];
  if (!data || data.version !== 1) errs.push(`${label} must have version 1`);
  const include = (data && data.include) || [];
  const exclude = (data && data.exclude) || [];
  if (!Array.isArray(include) || include.length < 1) errs.push(`${label} must have at least one include rule`);
  if (!Array.isArray(exclude)) errs.push(`${label} exclude must be an array`);
  const n = include.length + exclude.length;
  if (n > 100) errs.push(`${label} has ${n} include/exclude rules (max 100)`);
  for (const rule of [...include, ...exclude]) {
    if (typeof rule !== 'string' || rule.length > 100) errs.push(`${label} rule is missing or longer than 100 characters`);
  }
  for (const need of REQUIRED_ROUTES_INCLUDE) {
    const why = need.includes('owner.enc.json')
      ? 'so retired ciphertext 404s on Functions and never falls through to asset preservation'
      : 'so the auction stays on Functions';
    if (!include.includes(need)) errs.push(`${label} must include ${need} ${why}`);
  }
  for (const bad of FORBIDDEN_ROUTES_INCLUDE) {
    if (include.includes(bad)) errs.push(`${label} must not include ${bad} (static pages must not invoke Functions)`);
  }
  if (include.some((r) => r === '/__key' || r.startsWith('/__gate') || r === '/__logout' || r === '/__mood' || r === '/__bids')) {
    errs.push(`${label} must not send retired lock paths to Functions; they 404 as static files`);
  }
  return errs;
}

function check(site, root = ROOT) {
  const errs = [];
  const cf = path.join(root, 'cloudflare');
  const worker = path.join(cf, '_worker.js');
  for (const name of ['wrangler.toml', 'wrangler.json', 'wrangler.jsonc']) {
    if (fs.existsSync(path.join(root, name))) errs.push(`${name} must not exist: it would replace the dashboard bindings (KV BIDS)`);
  }
  if (!fs.existsSync(worker)) {
    errs.push('cloudflare/_worker.js is missing: the auction (/auction, /bid) and the /private 404 live in it');
  } else {
    const src = fs.readFileSync(worker, 'utf8');
    if (!/['"]\/auction['"]/.test(src)) errs.push('cloudflare/_worker.js has no /auction route');
    if (!/['"]\/bid['"]/.test(src)) errs.push('cloudflare/_worker.js has no /bid route');
    if (!/['"]\/private['"]/.test(src) || !/404/.test(src)) errs.push('cloudflare/_worker.js has no /private 404 rule');
    if (!/env\.BIDS/.test(src)) errs.push('cloudflare/_worker.js does not use the BIDS KV binding');
  }
  ensureGateFiles(root);
  for (const f of REQUIRED_GATE) {
    if (!fs.existsSync(path.join(cf, '__gate', f))) errs.push(`cloudflare/__gate/${f} is missing (auction page asset)`);
  }
  const routes = readRoutes(root);
  if (routes.err) errs.push(routes.err);
  else errs.push(...routesErrors(routes.data));
  if (!fs.existsSync(path.join(site, 'index.html'))) errs.push(`${site}/index.html missing: run scripts/stage-site.cjs first`);
  if (!fs.existsSync(path.join(site, '404.html'))) errs.push(`${site}/404.html missing: Pages would serve index.html (200) for unknown paths`);
  for (const ent of fs.existsSync(site) ? fs.readdirSync(site) : []) {
    if (/^private(\.|$)/i.test(ent)) errs.push(`${site}/${ent} must not be published (/private stays 404)`);
  }
  if (fs.existsSync(path.join(site, 'cloudflare'))) errs.push(`${site}/cloudflare must not be published (add it to _config.yml exclude)`);
  return errs;
}

function bundle(site, root = ROOT) {
  const errs = check(site, root);
  if (errs.length) return errs;
  const cf = path.join(root, 'cloudflare');
  fs.copyFileSync(path.join(cf, '_worker.js'), path.join(site, '_worker.js'));
  const headersFile = path.join(site, '_headers');
  if (fs.existsSync(headersFile)) {
    const bake = require('./bake-static.cjs');
    bake.writeWorkerCsp(path.join(site, '_worker.js'), bake.cspFromHeadersFile(headersFile));
  }
  fs.mkdirSync(path.join(site, '__gate'), { recursive: true });
  for (const f of REQUIRED_GATE) {
    fs.copyFileSync(path.join(cf, '__gate', f), path.join(site, '__gate', f));
  }
  fs.copyFileSync(path.join(root, ROUTES_NAME), path.join(site, ROUTES_NAME));
  if (process.env.DTRT_PREVIEW === '1') {
    require('./bake-static.cjs').injectPreviewNoindex(site);
  }
  return [];
}

if (require.main === module) {
  const site = path.resolve(process.argv[2] || '_site');
  const errs = bundle(site);
  if (errs.length) {
    for (const e of errs) console.log(`::error title=cloudflare bundle refused::${e}`);
    process.exit(1);
  }
  console.log(`cloudflare bundle ready in ${site} (_worker.js + __gate/ + ${ROUTES_NAME})`);
}

module.exports = { check, bundle, REQUIRED_GATE, REQUIRED_ROUTES_INCLUDE, routesErrors, readRoutes };

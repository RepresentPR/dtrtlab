// Gate: every CSP (repo + staged _headers, worker, and every HTML meta)
// must tokenize cleanly. Unbalanced quotes or invalid script-src / other
// sources fail the run. Bake-static generates the header CSP line.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { stage, ROOT } = require('./stage-site.cjs');
const {
  auditCsp,
  normalizeCsp,
  tokenizeCspSources,
  isValidCspSource,
  readWorkerCsp
} = require('./bake-static.cjs');

const BROKEN = "default-src 'self'; script-src 'self' 'sha256-duy948QgcdRwtr9oZlr/zpDTE4RwK8GzYwwl5PbPFVw= 'sha256-u+Ir5srpOjB5YVEKYDQ0YSqmuuWj5ibAvxH5tdVjMGk='' 'sha256-9BUuuyZOhl2kghF/af/cZBj45vNwFXk6E+BM1VXF3t8='; style-src 'self'";

function cspFromHeaders(text) {
  const lines = String(text || '').split(/\n/);
  const found = [];
  for (const line of lines) {
    const m = line.match(/^\s*Content-Security-Policy:\s*(.+)$/i);
    if (m) found.push(m[1].trim());
  }
  return found;
}

function metaCsps(html) {
  const out = [];
  const re = /<meta\b[^>]*http-equiv\s*=\s*(["']?)Content-Security-Policy\1[^>]*>/gi;
  let m;
  while ((m = re.exec(html))) {
    const cm = m[0].match(/\bcontent\s*=\s*(["'])([\s\S]*?)\1/i);
    if (cm) out.push(cm[2]);
  }
  return out;
}

function walkHtml(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walkHtml(p, out);
    else if (ent.name.endsWith('.html')) out.push(p);
  }
  return out;
}

test('the typo that dropped the showcase hashes fails the CSP audit', () => {
  const audit = auditCsp(BROKEN, 'planted');
  assert.equal(audit.ok, false);
  assert.ok(audit.errors.length > 0, 'expected errors on the planted typo');
  assert.ok(audit.errors.some((e) => /invalid source|unbalanced/i.test(e)), audit.errors.join('\n'));
});

test('normalizeCsp repairs the planted typo and quotes both showcase hashes', () => {
  const fixed = normalizeCsp(BROKEN);
  const audit = auditCsp(fixed, 'normalized');
  assert.deepEqual(audit.errors, []);
  const src = (fixed.match(/script-src\s+([^;]+)/i) || [null, ''])[1];
  assert.match(src, /'sha256-duy948QgcdRwtr9oZlr\/zpDTE4RwK8GzYwwl5PbPFVw='/);
  assert.match(src, /'sha256-u\+Ir5srpOjB5YVEKYDQ0YSqmuuWj5ibAvxH5tdVjMGk='/);
  assert.doesNotMatch(src, /=''/);
  const tok = tokenizeCspSources(src);
  assert.deepEqual(tok.errors, []);
  assert.ok(tok.tokens.every(isValidCspSource), JSON.stringify(tok.tokens));
});

test('repo worker CSP and _headers tokenize with no invalid sources', () => {
  const worker = readWorkerCsp(ROOT);
  assert.deepEqual(auditCsp(worker, 'worker').errors, []);
  const headerCsps = cspFromHeaders(fs.readFileSync(path.join(ROOT, '_headers'), 'utf8'));
  assert.ok(headerCsps.length > 0, 'repo _headers must declare CSP');
  for (const csp of headerCsps) {
    assert.deepEqual(auditCsp(csp, 'repo _headers').errors, []);
    assert.equal(worker, csp, 'repo worker CSP must match repo _headers CSP');
    assert.doesNotMatch(csp, /sha256-duy948QgcdRwtr9oZlr\/zpDTE4RwK8GzYwwl5PbPFVw/);
    assert.match(csp, /'sha256-u\+Ir5srpOjB5YVEKYDQ0YSqmuuWj5ibAvxH5tdVjMGk='/);
    assert.match(csp, /script-src[^;]*https:\/\/static\.cloudflareinsights\.com/);
    assert.match(csp, /connect-src[^;]*https:\/\/cloudflareinsights\.com/);
  }
});

test('staged _headers and every HTML meta CSP tokenize with no invalid sources', () => {
  const staged = fs.mkdtempSync(path.join(os.tmpdir(), 'dtrt-csp-syntax-'));
  try {
    stage(staged);
    const headerCsps = cspFromHeaders(fs.readFileSync(path.join(staged, '_headers'), 'utf8'));
    assert.ok(headerCsps.length > 0, 'staged _headers must declare CSP');
    const errors = [];
    for (const csp of headerCsps) {
      const a = auditCsp(csp, 'staged _headers');
      errors.push(...a.errors);
      const src = (csp.match(/script-src\s+([^;]+)/i) || [null, ''])[1];
      assert.match(src, /'sha256-u\+Ir5srpOjB5YVEKYDQ0YSqmuuWj5ibAvxH5tdVjMGk='/);
      assert.doesNotMatch(src, /sha256-duy948QgcdRwtr9oZlr\/zpDTE4RwK8GzYwwl5PbPFVw/);
      assert.match(csp, /script-src[^;]*https:\/\/static\.cloudflareinsights\.com/);
      assert.match(csp, /connect-src[^;]*https:\/\/cloudflareinsights\.com/);
    }
    const { bundle } = require('./cf-pages-bundle.cjs');
    const berrs = bundle(staged);
    assert.deepEqual(berrs, []);
    const workerCsp = readWorkerCsp(staged);
    for (const csp of headerCsps) {
      assert.equal(workerCsp, csp, 'bundled worker CSP must match staged _headers CSP');
    }
    const html = walkHtml(staged);
    assert.ok(html.length > 10, 'expected a full staged site');
    let metas = 0;
    for (const file of html) {
      const rel = path.relative(staged, file).split(path.sep).join('/');
      const csps = metaCsps(fs.readFileSync(file, 'utf8'));
      for (const csp of csps) {
        metas += 1;
        const a = auditCsp(csp, rel + ' meta');
        errors.push(...a.errors);
        const scriptSrc = (csp.match(/script-src\s+([^;]*)/i) || [null, ''])[1] || '';
        const firstPartyOnly = scriptSrc && !/https?:/.test(scriptSrc);
        if (scriptSrc && !firstPartyOnly) {
          assert.match(csp, /script-src[^;]*https:\/\/static\.cloudflareinsights\.com/, rel + ' meta must allow the Cloudflare insights beacon');
          assert.match(csp, /connect-src[^;]*https:\/\/cloudflareinsights\.com/, rel + ' meta must allow Cloudflare insights connects');
        }
        if (firstPartyOnly) {
          assert.doesNotMatch(csp, /cloudflareinsights/, rel + ' first-party CSP must stay first-party');
        }
      }
    }
    assert.ok(metas > 10, 'expected meta CSPs on staged HTML');
    const live = fs.readFileSync(path.join(staged, 'live/index.html'), 'utf8');
    assert.match(live, /http-equiv=["']Content-Security-Policy["']/i);
    assert.deepEqual(errors, [], errors.join('\n'));
  } finally {
    fs.rmSync(staged, { recursive: true, force: true });
  }
});

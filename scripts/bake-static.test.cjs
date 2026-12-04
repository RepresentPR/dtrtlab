const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { stage, loadExclude, ROOT } = require('./stage-site.cjs');
const { bundle } = require('./cf-pages-bundle.cjs');
const { blockedServedIn } = require('./worker-blocklist.cjs');
const { LANG_REDIRECT_HASH, LANG_REDIRECT_JS, injectPreviewNoindex } = require('./bake-static.cjs');

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

test.describe('baked static site', () => {
  let staged;
  let rels;
  test.before(() => {
    staged = fs.mkdtempSync(path.join(os.tmpdir(), 'dtrt-bake-'));
    stage(staged);
    const errs = bundle(staged);
    assert.deepEqual(errs, []);
    rels = walk(staged).map((f) => path.relative(staged, f).split(path.sep).join('/'));
  });
  test.after(() => {
    fs.rmSync(staged, { recursive: true, force: true });
  });

  test('config exclude lists company, owner.enc, retired og, and retired stubs', () => {
    const ex = loadExclude();
    for (const need of ['img/company', 'live/owner.enc.json', 'shop.html', 'job-desk', 'img/brand/og-owner-dashboard.png', 'vercel.json']) {
      assert.ok(ex.includes(need), 'exclude missing ' + need);
    }
  });

  test('blocklist diff is empty', () => {
    assert.deepEqual(blockedServedIn(staged), []);
  });

  test('owner-only and retired assets are not published', () => {
    const banned = [
      'live/owner.enc.json',
      'img/company/ian-headshot.svg',
      'img/company/company-showcase-poster.jpg',
      'img/brand/og-job-desk-2026-10-15.png',
      'img/brand/og-owner-dashboard.png',
      'img/brand/dtrt-banner.png',
      'img/brand/dtrt-youtube-banner.png',
      'img/brand/dtrt-social.png',
      'img/brand/og-theme-a.png',
      'vercel.json',
      'content/sponsors.json',
      'shop.html',
      'about.html',
      'index.es.html',
      'legal/privacy.es.html'
    ];
    for (const rel of banned) {
      assert.equal(rels.includes(rel), false, rel);
    }
    assert.ok(!rels.some((r) => r.startsWith('img/company/')), 'img/company leaked');
    assert.ok(!rels.some((r) => r.endsWith('.es.html')), '.es.html leaked');
  });

  test('every HTML page includes the 988 crisis block', () => {
    const html = rels.filter((r) => r.endsWith('.html'));
    assert.ok(html.length > 10, 'expected a full staged site');
    const missing = [];
    for (const rel of html) {
      const text = fs.readFileSync(path.join(staged, rel), 'utf8');
      if (!/id="dtrt-crisis-root"/.test(text) || !/tel:988/.test(text) || !/crisis-line\.js/.test(text)) missing.push(rel);
    }
    assert.deepEqual(missing, []);
  });

  test('ES pages exist, are lang=es, and do not keep ?lang=es as the only ES path', () => {
    assert.ok(rels.includes('es/index.html'), 'es/index.html');
    assert.ok(rels.includes('es/contact.html') || rels.includes('es/contact/index.html'), 'es contact');
    assert.ok(rels.includes('es/legal/privacy.html'), 'es privacy');
    assert.ok(rels.includes('es/clips/index.html'), 'es clips hobby copy');
    const esPages = rels.filter((r) => r.startsWith('es/') && r.endsWith('.html'));
    const bad = [];
    for (const rel of esPages) {
      const text = fs.readFileSync(path.join(staged, rel), 'utf8');
      if (!/<html\b[^>]*lang="es"/i.test(text)) bad.push(rel + ' lang');
      if (!/id="dtrt-crisis-root"/.test(text)) bad.push(rel + ' 988');
    }
    assert.deepEqual(bad, []);
    const homeEs = fs.readFileSync(path.join(staged, 'es/index.html'), 'utf8');
    assert.match(homeEs, /Sitio web|Inicio|Español|Mercado|Contacto|Haz lo correcto/i);
  });

  test('EN pages include the hashed lang=es redirect and no retired OG images', () => {
    const home = fs.readFileSync(path.join(staged, 'index.html'), 'utf8');
    assert.ok(home.includes(LANG_REDIRECT_JS), 'redirect script in home');
    const headers = fs.readFileSync(path.join(staged, '_headers'), 'utf8');
    assert.ok(headers.includes("'" + LANG_REDIRECT_HASH + "'"), 'quoted redirect hash in _headers');
    const html = rels.filter((r) => r.endsWith('.html') && !r.startsWith('es/'));
    const bad = [];
    for (const rel of html) {
      const text = fs.readFileSync(path.join(staged, rel), 'utf8');
      if (!text.includes(LANG_REDIRECT_JS)) bad.push(rel + ' missing redirect');
      if (/avatar-a\.png|og-job-desk-2026-10-15|og-owner-dashboard|og-theme-a|dtrt-banner|dtrt-social|dtrt-youtube-banner/.test(text)) {
        bad.push(rel + ' retired og');
      }
    }
    assert.deepEqual(bad, []);
    assert.match(home, /img\/brand\/og-mercado\.png/);
    assert.doesNotMatch(home, /avatar-a\.png/);
  });

  test('_headers carries CSP, HSTS, and the rest of the worker header set', () => {
    const headers = fs.readFileSync(path.join(staged, '_headers'), 'utf8');
    for (const need of [
      'Content-Security-Policy:',
      "script-src",
      'Strict-Transport-Security: max-age=31536000',
      'X-Content-Type-Options: nosniff',
      'Referrer-Policy: strict-origin-when-cross-origin',
      'X-Frame-Options: DENY',
      'Permissions-Policy:',
      'Cross-Origin-Opener-Policy: same-origin-allow-popups'
    ]) {
      assert.ok(headers.includes(need), 'missing ' + need);
    }
    assert.ok(!/X-Robots-Tag:\s*noindex/i.test(headers), 'production artifact must not noindex');
    // hq / upnext / stats inline hashes must be present if those pages have inline scripts
    for (const rel of ['hq/index.html', 'hq.html', 'live/upnext.html', 'stats.html']) {
      if (!rels.includes(rel)) continue;
      const text = fs.readFileSync(path.join(staged, rel), 'utf8');
      const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
      let m;
      while ((m = re.exec(text))) {
        if (/\bsrc\s*=/.test(m[1] || '')) continue;
        if (!m[2] || !m[2].trim()) continue;
        const hash = 'sha256-' + require('crypto').createHash('sha256').update(m[2], 'utf8').digest('base64');
        assert.ok(headers.includes(hash), rel + ' hash missing from _headers: ' + hash);
      }
    }
  });

  test('workshop-guide goatcounter is https and _redirects send retired paths to /mercado/', () => {
    const wg = rels.includes('watch/workshop-guide.html')
      ? fs.readFileSync(path.join(staged, 'watch/workshop-guide.html'), 'utf8')
      : '';
    if (wg) {
      assert.match(wg, /https:\/\/gc\.zgo\.at\/count\.js/);
      assert.doesNotMatch(wg, /src=["']\/\/gc\.zgo\.at/);
      assert.doesNotMatch(wg, /http:\/\/gc\.zgo\.at/);
    }
    const redir = fs.readFileSync(path.join(staged, '_redirects'), 'utf8');
    assert.match(redir, /\/shop(?:\.html)?\s+\/mercado\/\s+302/);
    assert.match(redir, /\/job-desk\/\*\s+\/mercado\/\s+302/);
  });

  test('preview deploy injects noindex without changing the production _headers default', () => {
    const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'dtrt-headers-'));
    const src = fs.readFileSync(path.join(staged, '_headers'), 'utf8');
    fs.writeFileSync(path.join(copy, '_headers'), src);
    injectPreviewNoindex(copy);
    const preview = fs.readFileSync(path.join(copy, '_headers'), 'utf8');
    assert.match(preview, /X-Robots-Tag:\s*noindex, nofollow/);
    assert.ok(!/X-Robots-Tag:\s*noindex/i.test(src));
    fs.rmSync(copy, { recursive: true, force: true });
  });
});

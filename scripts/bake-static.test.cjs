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
    for (const need of ['img/company', 'live/owner.enc.json', 'shop.html', 'job-desk', 'img/brand/og-owner-dashboard.png', 'vercel.json', 'netlify.toml', 'live/dashboard.js', 'live/dashboard.css']) {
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
      'legal/privacy.es.html',
      'netlify.toml',
      '.nojekyll',
      'live/dashboard.js',
      'live/dashboard.css'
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
    assert.ok(rels.includes('es/gallery/index.html'), 'es gallery');
    assert.ok(rels.includes('es/books/index.html'), 'es books');
    assert.ok(rels.includes('es/books/afterlight/01/index.html'), 'es afterlight ch1');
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

  test('ES pages have no base href, keep hash anchors, and legal pages have an icon', () => {
    const esPages = rels.filter((r) => r.startsWith('es/') && r.endsWith('.html'));
    assert.ok(esPages.length >= 47, 'expected 47 ES pages, got ' + esPages.length);
    const bad = [];
    for (const rel of esPages) {
      const text = fs.readFileSync(path.join(staged, rel), 'utf8');
      if (/<base\b/i.test(text)) bad.push(rel + ' has <base>');
      const hashes = [];
      const re = /\bhref=(["'])(#[^"']*)\1/gi;
      let m;
      while ((m = re.exec(text))) hashes.push(m[2]);
      for (const h of hashes) {
        if (h.startsWith('/#') || (h.startsWith('/') && !h.startsWith('/es/'))) bad.push(rel + ' hash left page: ' + h);
      }
    }
    assert.deepEqual(bad, []);
    for (const rel of ['es/legal/privacy.html', 'es/legal/terms.html', 'es/legal/cookies.html', 'es/legal/refunds.html', 'es/legal/dmca.html']) {
      const text = fs.readFileSync(path.join(staged, rel), 'utf8');
      assert.match(text, /rel=["']icon["']/, rel + ' missing icon');
    }
  });

  test('ES redirect stubs stay on /es/ and lab is not forced into English-only', () => {
    const afterlight = fs.readFileSync(path.join(staged, 'es/stories/afterlight/index.html'), 'utf8');
    assert.match(afterlight, /data-redirect=["']\/es\/story\.html["']/);
    assert.doesNotMatch(afterlight, /data-redirect=["']\/story\.html["']/);
    assert.match(afterlight, /url=\/es\/story\.html/);
    const hq = fs.readFileSync(path.join(staged, 'es/hq/index.html'), 'utf8');
    assert.match(hq, /location\.replace\(["']\/es\/live\//);
    assert.doesNotMatch(hq, /location\.replace\(["']\/live\//);
    const stats = fs.readFileSync(path.join(staged, 'es/stats.html'), 'utf8');
    assert.match(stats, /location\.replace\(['"]\/es\/live\//);
    assert.doesNotMatch(stats, /url=\/live\//);
    const lab = fs.readFileSync(path.join(staged, 'es/lab.html'), 'utf8');
    assert.doesNotMatch(lab, /Esta página está disponible solo en inglés/);
    assert.match(lab, /data-es=/);
  });

  test('public build drops Diversia promo, the owner-dashboard prompt, and .nojekyll/netlify.toml', () => {
    const promoSrc = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/promo.json'), 'utf8'));
    assert.ok((promoSrc.entries || []).some((e) => /diversia/i.test(String(e.name || ''))), 'source promo.json still holds Diversia');
    const promo = JSON.parse(fs.readFileSync(path.join(staged, 'content/promo.json'), 'utf8'));
    assert.ok(!(promo.entries || []).some((e) => /diversia/i.test(String((e && e.name) || ''))), 'Diversia leaked into public promo.json');
    const live = fs.readFileSync(path.join(staged, 'live/index.html'), 'utf8');
    assert.doesNotMatch(live, /HQ password|id=["']lock["']|owner\.enc/i);
    assert.match(live, /lab\.html#public-results/);
    assert.match(live, /css\/fonts\.css/);
    assert.match(live, /css\/lab\.css/);
    assert.match(live, /css\/adapt\.css/);
    assert.match(live, /css\/identity\.css/);
    assert.match(live, /css\/company-theme\.css/);
    assert.match(live, /class="skip"/);
    assert.match(live, /header class="nav" id="site-nav"/);
    const esLive = fs.readFileSync(path.join(staged, 'es/live/index.html'), 'utf8');
    assert.match(esLive, /css\/lab\.css/);
    assert.match(esLive, /css\/adapt\.css/);
    assert.ok(fs.existsSync(path.join(ROOT, 'scripts/unserved/live-owner-dashboard.html')), 'dashboard source archived');
    assert.ok(fs.existsSync(path.join(ROOT, 'live/index.html')), 'git source of /live/ was not deleted');
    assert.equal(rels.includes('.nojekyll'), false);
    assert.equal(rels.includes('netlify.toml'), false);
    assert.ok(fs.existsSync(path.join(ROOT, 'netlify.toml')), 'netlify.toml stays in git');
  });

});
